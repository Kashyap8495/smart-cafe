/** Customer-facing endpoints. Everything is scoped by the guest cookie issued when the table QR is scanned. */
import { cookies } from 'next/headers';
import { z } from 'zod';
import { env } from '@/config/env';
import { db, sql, tx } from '@/database';
import { AppError, conflict, notFound } from '@/lib/errors';
import { applyCoupon, getBill, reopenBill } from '@/modules/billing/service';
import { getCafe, openingStatus, publicCafe } from '@/modules/cafe/service';
import { getMenu } from '@/modules/menu/service';
import { cached } from '@/lib/ttl-cache';
import { listOrders } from '@/modules/orders/queries';
import { createOrder } from '@/modules/orders/service';
import { cancelPayment, createCashPayment, createOnlinePayment, simulatePayment, verifyOnlinePayment } from '@/modules/payments/service';
import { createServiceRequest } from '@/modules/requests/service';
import { openSessionForTable, requestCheckout, startGuestSession } from '@/modules/tables/sessions';
import { cookieOptions, GUEST_COOKIE, type Guest } from '@/server/auth';
import { notify } from '@/server/events';
import { route } from '@/server/router';
import { socketToken } from '@/server/socket-token';

export const mobileSchema = z.string().trim().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit mobile number');
export const nameSchema = z.string().trim().min(2, 'Enter your name').max(60).regex(/^[\p{L}\p{M}' .-]+$/u, 'Use letters only');

export const orderLines = z
  .array(
    z.object({
      menuItemId: z.uuid(),
      variantId: z.uuid().nullish(),
      addonIds: z.array(z.uuid()).max(20).default([]),
      quantity: z.number().int().min(1).max(20),
      instructions: z.string().max(200).default(''),
    }),
  )
  .min(1, 'Your cart is empty')
  .max(40);

function sessionOf(guest: Guest) {
  if (!guest.tableSessionId) throw new AppError('There is no bill for your table yet', 409, 'NO_SESSION');
  return guest.tableSessionId;
}

const amount = z.object({ amount: z.number().int().positive().optional() });

export const guestRoutes = [
  route('POST', '/public/session', { summary: 'Start a guest session from a table QR token', auth: 'public', body: z.object({ token: z.string().min(10).max(100) }), limit: [40, 60] }, async ({ body }) => {
    const jar = await cookies();
    const { token, table, cafe, id } = await startGuestSession(body.token, jar.get(GUEST_COOKIE)?.value);
    jar.set(GUEST_COOKIE, token, cookieOptions(cafe.settings.guestSessionHours * 3600));
    return { guestId: id, tableName: table.name, tableNumber: table.number, cafeId: cafe.id };
  }),

  route('GET', '/public/menu', { summary: 'Cafe branding, opening status, menu and live offers', auth: 'public' }, () => cached('public-menu', 20_000, async () => {
    const cafe = await getCafe();
    const now = new Date();
    const [menu, status, offers] = await Promise.all([
      getMenu(cafe, now),
      openingStatus(cafe, now),
      db().Offers.findAll({ where: { cafeId: cafe.id, isActive: true }, order: [['endsAt', 'ASC']] }),
    ]);
    return {
      cafe: publicCafe(cafe),
      status,
      ...menu,
      offers: offers
        .filter((o) => o.startsAt <= now && o.endsAt >= now && (o.usageLimit === null || o.usedCount < o.usageLimit))
        .map((o) => ({ id: o.id, name: o.name, description: o.description, couponCode: o.couponCode, itemIds: o.itemIds, categoryIds: o.categoryIds })),
      paymentSimulation: env().simulationEnabled && !env().razorpayConfigured,
      onlineAvailable: env().razorpayConfigured || env().simulationEnabled,
    };
  })),

  route('GET', '/guest/me', { summary: 'Current guest session state', auth: 'guest', allowRevokedGuest: true }, async ({ guest }) => {
    const [table, customer, session, cafe] = await Promise.all([
      db().CafeTables.findByPk(guest.tableId),
      guest.customerId ? db().Customers.findByPk(guest.customerId) : null,
      guest.tableSessionId ? db().TableSessions.findByPk(guest.tableSessionId) : null,
      getCafe(),
    ]);
    const feedback = await db().CustomerFeedback.findOne({ where: { customerSessionId: guest.id } });
    return {
      id: guest.id,
      tableName: table!.name,
      ended: guest.revoked,
      sessionStatus: session?.status ?? null,
      customer: customer ? { name: guest.customerName ?? customer.name, mobile: customer.mobile } : null,
      needsCode: cafe.settings.requireSessionActivation && !guest.tableSessionId,
      canGiveFeedback: !!session && ['paid', 'cleaning', 'closed'].includes(session.status) && !feedback,
    };
  }),

  route('GET', '/guest/socket-token', { summary: 'Short-lived realtime token for the guest', auth: 'guest' }, async ({ guest }) => ({
    token: await socketToken([`guest:${guest.id}`, ...(guest.tableSessionId ? [`tsession:${guest.tableSessionId}`] : [])]),
  })),

  route(
    'PUT',
    '/guest/details',
    { summary: 'Save the guest name and mobile number', auth: 'guest', body: z.object({ name: nameSchema, mobile: mobileSchema, marketingConsent: z.boolean().default(false) }), limit: [20, 300] },
    async ({ guest, body }) => {
      // Mobile numbers are unverified, so a guest can never read or rename an existing customer record.
      const [customer] = await db().Customers.findOrCreate({
        where: { cafeId: guest.cafeId, mobile: body.mobile },
        defaults: { cafeId: guest.cafeId, mobile: body.mobile, name: body.name, marketingConsent: body.marketingConsent },
      });
      if (body.marketingConsent && !customer.marketingConsent) await customer.update({ marketingConsent: true });
      await db().CustomerSessions.update({ customerId: customer.id, customerName: body.name }, { where: { id: guest.id } });
      return { name: body.name, mobile: body.mobile };
    },
  ),

  route(
    'POST',
    '/guest/orders',
    { summary: 'Place an order', auth: 'guest', body: z.object({ items: orderLines, notes: z.string().max(200).default(''), idempotencyKey: z.uuid(), joinCode: z.string().regex(/^\d{4}$/).optional() }), limit: [15, 60] },
    async ({ guest, body }) => {
      if (!guest.customerId) throw new AppError('Please add your name and mobile number first', 409, 'DETAILS_REQUIRED');
      return createOrder({
        tableId: guest.tableId,
        items: body.items,
        notes: body.notes,
        idempotencyKey: body.idempotencyKey,
        source: 'qr',
        guest: { sessionId: guest.id, tableSessionId: guest.tableSessionId, customerId: guest.customerId, joinCode: body.joinCode },
      });
    },
  ),

  route('GET', '/guest/orders', { summary: 'Orders of the guest table session', auth: 'guest', allowRevokedGuest: true }, async ({ guest }) => {
    if (!guest.tableSessionId) return [];
    return (await listOrders({ cafeId: guest.cafeId, sessionId: guest.tableSessionId, limit: 100 }, 'guest', guest.id)).rows;
  }),

  route('GET', '/guest/bill', { summary: 'Running or final bill', auth: 'guest', allowRevokedGuest: true }, async ({ guest }) => (guest.tableSessionId ? getBill(guest.tableSessionId) : null)),

  route('POST', '/guest/bill/coupon', { summary: 'Apply or remove a coupon', auth: 'guest', body: z.object({ code: z.string().max(30).nullable() }), limit: [15, 60] }, async ({ guest, body }) => {
    await applyCoupon(guest.cafeId, sessionOf(guest), body.code);
  }),

  route('POST', '/guest/bill/request', { summary: 'Ask for the final bill', auth: 'guest', limit: [6, 60] }, async ({ guest }) => {
    await requestCheckout(guest.cafeId, sessionOf(guest));
    await createServiceRequest(guest, { type: 'bill' }).catch((e) => {
      if (!(e instanceof AppError && e.code === 'DUPLICATE_REQUEST')) throw e;
    });
  }),

  route('POST', '/guest/bill/reopen', { summary: 'Unlock an unpaid bill to order more', auth: 'guest', limit: [6, 60] }, async ({ guest }) => {
    await reopenBill(null, guest.cafeId, sessionOf(guest));
  }),

  route('POST', '/guest/payments/cash', { summary: 'Request to pay cash at the table', auth: 'guest', body: amount, limit: [10, 60] }, ({ guest, body }) =>
    createCashPayment(sessionOf(guest), { amount: body.amount, guestSessionId: guest.id }),
  ),
  route('POST', '/guest/payments/online', { summary: 'Start an online payment', auth: 'guest', body: amount, limit: [10, 60] }, ({ guest, body }) =>
    createOnlinePayment(sessionOf(guest), { amount: body.amount, guestSessionId: guest.id }),
  ),
  route(
    'POST',
    '/guest/payments/verify',
    { summary: 'Verify a Razorpay checkout result', auth: 'guest', body: z.object({ orderId: z.string().max(60), paymentId: z.string().max(60), signature: z.string().max(128) }), limit: [20, 60] },
    ({ guest, body }) => verifyOnlinePayment(sessionOf(guest), body),
  ),
  route('POST', '/guest/payments/:id/simulate', { summary: 'Demo-only payment simulation', auth: 'guest', body: z.object({ outcome: z.enum(['success', 'failure']) }) }, ({ guest, params, body }) =>
    simulatePayment(params.id, sessionOf(guest), body.outcome),
  ),
  route('POST', '/guest/payments/:id/cancel', { summary: 'Cancel a pending payment', auth: 'guest' }, async ({ guest, params }) => {
    await cancelPayment(guest.cafeId, params.id, sessionOf(guest));
  }),

  route('GET', '/guest/requests', { summary: 'Service requests of this guest', auth: 'guest' }, ({ guest }) =>
    db().ServiceRequests.findAll({ where: { customerSessionId: guest.id }, order: [['createdAt', 'DESC']], limit: 20 }),
  ),
  route(
    'POST',
    '/guest/requests',
    { summary: 'Call staff', auth: 'guest', body: z.object({ type: z.enum(['call_staff', 'water', 'tissue', 'cutlery', 'cleaning', 'bill', 'other']), note: z.string().max(150).default(''), joinCode: z.string().regex(/^\d{4}$/).optional() }), limit: [12, 60] },
    async ({ guest, body }) => {
      if (body.type === 'bill' && guest.tableSessionId) await requestCheckout(guest.cafeId, guest.tableSessionId);
      return createServiceRequest(guest, body);
    },
  ),
  route('POST', '/guest/requests/:id/cancel', { summary: 'Cancel a pending request', auth: 'guest' }, async ({ guest, params }) => {
    await db().ServiceRequests.update({ status: 'cancelled' }, { where: { id: params.id, customerSessionId: guest.id, status: 'pending' } });
  }),

  route('POST', '/guest/join', { summary: 'Join an activated table with its code', auth: 'guest', body: z.object({ joinCode: z.string().regex(/^\d{4}$/) }), limit: [6, 300] }, async ({ guest, body }) => {
    const cafe = await getCafe();
    await tx(async (t) => {
      const table = (await db().CafeTables.findByPk(guest.tableId, { transaction: t, lock: t.LOCK.UPDATE }))!;
      await openSessionForTable(cafe, table, t, { guest: { sessionId: guest.id, tableSessionId: guest.tableSessionId, joinCode: body.joinCode } });
    });
  }),

  route(
    'POST',
    '/guest/feedback',
    {
      summary: 'Submit feedback after payment',
      auth: 'guest',
      allowRevokedGuest: true,
      body: z.object({
        overall: z.number().int().min(1).max(5),
        food: z.number().int().min(1).max(5).optional(),
        service: z.number().int().min(1).max(5).optional(),
        cleanliness: z.number().int().min(1).max(5).optional(),
        comment: z.string().trim().max(500).default(''),
      }),
      limit: [5, 300],
    },
    async ({ guest, body }) => {
      const session = guest.tableSessionId ? await db().TableSessions.findByPk(guest.tableSessionId) : null;
      const recent = session && (!session.closedAt || Date.now() - session.closedAt.getTime() < 24 * 3600_000);
      if (!session || !['paid', 'cleaning', 'closed'].includes(session.status) || !recent || session.mergedIntoId) {
        throw conflict('Feedback opens after your bill is paid');
      }
      const [already] = await sql(`SELECT 1 AS x FROM customer_feedback WHERE customer_session_id = :id`, { id: guest.id });
      if (already) throw conflict('Thank you, we already have your feedback', 'DUPLICATE');
      await db().CustomerFeedback.create({ cafeId: guest.cafeId, tableSessionId: session.id, customerSessionId: guest.id, customerId: guest.customerId, ...body });
      await notify(guest.cafeId, { roles: ['owner'] }, { type: 'feedback', title: `New ${body.overall}★ feedback`, body: body.comment.slice(0, 120), link: '/admin/feedback' });
    },
  ),

  route('GET', '/guest/invoice', { summary: 'Invoice link for this visit', auth: 'guest', allowRevokedGuest: true }, async ({ guest }) => {
    const invoice = guest.tableSessionId ? await db().Invoices.findOne({ where: { tableSessionId: guest.tableSessionId, status: ['paid', 'partially_refunded', 'refunded'] } }) : null;
    if (!invoice) throw notFound('Invoice');
    return { shareToken: invoice.shareToken, number: invoice.invoiceNumber };
  }),
];
