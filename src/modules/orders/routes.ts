/** Orders, kitchen display, staff table service, billing and payments for signed-in users. */
import { z } from 'zod';
import { db, sql } from '@/database';
import { forbidden, notFound } from '@/lib/errors';
import { ITEM_STATUSES } from '@/lib/status';
import { addDiscount, applyCoupon, getBill, removeDiscount, reopenBill, finalizeInvoice } from '@/modules/billing/service';
import { getCafe } from '@/modules/cafe/service';
import { orderLines } from '@/modules/guest/routes';
import { getMenu } from '@/modules/menu/service';
import { cancelPayment, confirmCash, createCashPayment, createOnlinePayment, refundPayment, simulatePayment } from '@/modules/payments/service';
import { listServiceRequests, updateServiceRequest } from '@/modules/requests/service';
import { closeSession, mergeSessions, requestCheckout, startCleaning, transferSession } from '@/modules/tables/sessions';
import { audit } from '@/server/audit';
import { can, type StaffUser } from '@/server/auth';
import { publish, ALL_INTERNAL, notify } from '@/server/events';
import { route } from '@/server/router';
import { tx } from '@/database';
import { listOrders } from './queries';
import { createOrder, flagDelayedOrders, modifyItem, transitionItems, updateOrder } from './service';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const page = z.coerce.number().int().min(1).default(1);

const audienceOf = (u: StaffUser) => (can(u, 'orders.manage') ? 'manage' : can(u, 'tables.service') ? 'service' : 'kitchen') as 'manage' | 'service' | 'kitchen';

/** Which permission each status change needs. */
function assertMayTransition(user: StaffUser, to: string) {
  const ok =
    to === 'served' || to === 'completed'
      ? // The kitchen may also close out a ready ticket once it has been picked up.
        can(user, 'tables.service') || can(user, 'orders.manage') || can(user, 'kitchen.operate')
      : to === 'cancelled'
        ? can(user, 'orders.cancel')
        : can(user, 'kitchen.operate');
  if (!ok) throw forbidden();
}

export const orderRoutes = [
  route(
    'GET',
    '/orders',
    {
      summary: 'Search and filter orders',
      auth: 'staff',
      permission: ['orders.manage', 'tables.service'],
      query: z.object({
        page,
        pageSize: z.coerce.number().int().min(1).max(100).default(20),
        status: z.string().optional(),
        tableId: z.uuid().optional(),
        staffId: z.uuid().optional(),
        sessionId: z.uuid().optional(),
        payment: z.enum(['paid', 'unpaid']).optional(),
        from: day.optional(),
        to: day.optional(),
        search: z.string().max(60).optional(),
        live: z.enum(['true']).optional(),
      }),
    },
    async ({ user, query }) => {
      const cafe = await getCafe();
      return listOrders(
        {
          cafeId: user.cafeId,
          statuses: query.status?.split(','),
          tableId: query.tableId,
          staffId: query.staffId,
          sessionId: query.sessionId,
          paymentStatus: query.payment,
          from: query.from,
          to: query.to,
          timezone: cafe.settings.timezone,
          search: query.search,
          openSessionsOnly: query.live === 'true',
          limit: query.pageSize,
          offset: (query.page - 1) * query.pageSize,
        },
        audienceOf(user),
      );
    },
  ),

  route('GET', '/orders/:id', { summary: 'Order detail with history and payments', auth: 'staff', permission: ['orders.manage', 'tables.service'] }, async ({ user, params }) => {
    const { rows } = await listOrders({ cafeId: user.cafeId, ids: [params.id] }, audienceOf(user));
    if (!rows[0]) throw notFound('Order');
    const [history, payments] = await Promise.all([
      sql(
        `SELECT h.to_status AS "toStatus", h.created_at AS "at", u.name AS "by", h.note, NULL AS item FROM order_status_history h LEFT JOIN users u ON u.id = h.user_id WHERE h.order_id = :id
         UNION ALL
         SELECT h.to_status, h.created_at, u.name, h.note, i.name FROM order_item_status_history h JOIN order_items i ON i.id = h.order_item_id LEFT JOIN users u ON u.id = h.user_id WHERE i.order_id = :id
         ORDER BY "at"`,
        { id: params.id },
      ),
      db().Payments.findAll({ where: { tableSessionId: rows[0].tableSessionId }, order: [['createdAt', 'ASC']] }),
    ]);
    return { order: rows[0], history, payments };
  }),

  route(
    'POST',
    '/orders',
    { summary: 'Create a manual order', auth: 'staff', permission: 'orders.create', body: z.object({ tableId: z.uuid(), items: orderLines, notes: z.string().max(200).default(''), idempotencyKey: z.uuid() }) },
    ({ user, body }) => createOrder({ ...body, source: 'staff', userId: user.id }),
  ),

  route(
    'POST',
    '/orders/:id/status',
    { summary: 'Move items to a new status', auth: 'staff', body: z.object({ to: z.enum(ITEM_STATUSES).exclude(['placed', 'completed']), itemIds: z.array(z.uuid()).min(1).optional(), reason: z.string().trim().max(200).optional() }) },
    async ({ user, params, body }) => {
      assertMayTransition(user, body.to);
      return transitionItems(user, params.id, body.to, body);
    },
  ),

  route('PATCH', '/orders/:id', { summary: 'Set priority or estimated time', auth: 'staff', permission: ['kitchen.operate', 'orders.manage'], body: z.object({ priority: z.boolean().optional(), estimatedMinutes: z.number().int().min(1).max(240).optional() }) }, ({ user, params, body }) =>
    updateOrder(user, params.id, body),
  ),

  route(
    'PATCH',
    '/orders/:id/items/:itemId',
    { summary: 'Change quantity or mark complimentary', auth: 'staff', permission: ['orders.manage', 'discounts.apply'], body: z.object({ quantity: z.number().int().min(1).max(20).optional(), complimentary: z.boolean().optional() }) },
    async ({ user, params, body }) => {
      if (body.quantity !== undefined && !can(user, 'orders.manage')) throw forbidden();
      return modifyItem(user, params.id, params.itemId, { ...body, canDiscount: can(user, 'discounts.apply') });
    },
  ),

  route('GET', '/kitchen/board', { summary: 'Live kitchen tickets', auth: 'staff', permission: 'kitchen.view', query: z.object({ sectionId: z.uuid().optional() }) }, async ({ user, query }) => {
    const cafe = await getCafe();
    await flagDelayedOrders(cafe);
    const base = { cafeId: user.cafeId, sectionId: query.sectionId, oldestFirst: true, limit: 100 };
    const [open, done, sections] = await Promise.all([
      listOrders({ ...base, statuses: ['placed', 'accepted', 'preparing', 'partially_ready', 'ready'] }, 'kitchen'),
      listOrders({ ...base, oldestFirst: false, limit: 20, statuses: ['served', 'completed', 'rejected', 'cancelled', 'partially_cancelled'] }, 'kitchen'),
      db().KitchenSections.findAll({ where: { cafeId: user.cafeId }, order: [['sortOrder', 'ASC']] }),
    ]);
    return { open: open.rows, done: done.rows, sections, delayedMinutes: cafe.settings.delayedOrderMinutes, sound: cafe.settings.kitchenSound, now: new Date() };
  }),

  route('GET', '/kitchen/items', { summary: 'Food availability list', auth: 'staff', permission: ['kitchen.view', 'menu.manage'] }, ({ user }) =>
    sql(
      `SELECT m.id, m.name, m.availability_status AS "availabilityStatus", c.name AS category FROM menu_items m
       JOIN categories c ON c.id = m.category_id WHERE m.cafe_id = :cafeId AND m.deleted_at IS NULL AND m.is_active ORDER BY c.sort_order, m.sort_order`,
      { cafeId: user.cafeId },
    ),
  ),
  route(
    'POST',
    '/kitchen/items/:id/availability',
    { summary: 'Flag an item available or unavailable', auth: 'staff', permission: ['kitchen.operate', 'menu.manage'], body: z.object({ availabilityStatus: z.enum(['available', 'out_of_stock', 'unavailable']) }) },
    async ({ user, params, body }) => {
      const item = await db().MenuItems.findOne({ where: { id: params.id, cafeId: user.cafeId } });
      if (!item) throw notFound('Menu item');
      await item.update(body);
      await audit(user, 'menu.availability', 'menu_item', item.id, body);
      if (body.availabilityStatus !== 'available') await notify(user.cafeId, { roles: ['owner', 'manager'] }, { type: 'unavailable', title: `${item.name} marked unavailable`, body: `By ${user.name}` });
      await publish([...ALL_INTERNAL, 'public'], 'menu:updated');
    },
  ),

  route('GET', '/service/home', { summary: 'Staff dashboard: tables, ready food, requests, cash', auth: 'staff', permission: ['tables.service', 'orders.manage'] }, async ({ user }) => {
    const cafe = await getCafe();
    await flagDelayedOrders(cafe);
    const [tables, orders, requests, cash, done, menu] = await Promise.all([
      sql(
        `SELECT t.id, t.number, t.name, t.capacity, t.status, t.is_active AS "isActive",
           s.id AS "sessionId", s.status AS "sessionStatus", s.opened_at AS "openedAt",
           EXISTS (SELECT 1 FROM table_assignments a WHERE a.table_id = t.id AND a.user_id = :userId) AS mine,
           (SELECT COALESCE(SUM(o.total), 0) FROM orders o WHERE o.table_session_id = s.id) AS "runningTotal",
           (SELECT COUNT(*)::int FROM order_items i JOIN orders o ON o.id = i.order_id WHERE o.table_session_id = s.id AND i.status = 'ready') AS "readyItems"
         FROM cafe_tables t LEFT JOIN table_sessions s ON s.table_id = t.id AND s.status <> 'closed'
         WHERE t.cafe_id = :cafeId ORDER BY t.number`,
        { cafeId: user.cafeId, userId: user.id },
      ),
      listOrders({ cafeId: user.cafeId, openSessionsOnly: true, statuses: ['placed', 'accepted', 'preparing', 'partially_ready', 'ready'], oldestFirst: true, limit: 100 }, 'service'),
      listServiceRequests(user.cafeId, 'open'),
      sql(
        `SELECT p.id, p.amount, p.created_at AS "createdAt", p.table_session_id AS "sessionId", t.name AS "tableName"
         FROM payments p JOIN table_sessions s ON s.id = p.table_session_id JOIN cafe_tables t ON t.id = s.table_id
         WHERE p.cafe_id = :cafeId AND p.status = 'pending' AND p.provider = 'cash' ORDER BY p.created_at`,
        { cafeId: user.cafeId },
      ),
      sql(
        `SELECT 'request' AS kind, r.type AS label, t.name AS "tableName", r.completed_at AS at FROM service_requests r JOIN cafe_tables t ON t.id = r.table_id
           WHERE r.completed_by = :userId AND r.completed_at > now() - interval '24 hours'
         UNION ALL
         SELECT 'served', i.quantity || '× ' || i.name, t.name, i.served_at FROM order_items i JOIN orders o ON o.id = i.order_id JOIN cafe_tables t ON t.id = o.table_id
           WHERE i.served_by = :userId AND i.served_at > now() - interval '24 hours'
         ORDER BY at DESC LIMIT 50`,
        { userId: user.id },
      ),
      can(user, 'orders.create') ? getMenu(cafe) : null,
    ]);
    return { tables, orders: orders.rows, requests, cash: can(user, 'payments.collect') ? cash : [], done, menu };
  }),

  route('GET', '/service/requests', { summary: 'Service request history', auth: 'staff', permission: ['requests.manage'] }, ({ user }) => listServiceRequests(user.cafeId, 'history')),
  route('POST', '/service/requests/:id', { summary: 'Update a service request', auth: 'staff', permission: 'requests.manage', body: z.object({ status: z.enum(['acknowledged', 'in_progress', 'completed', 'cancelled']) }) }, async ({ user, params, body }) => {
    await updateServiceRequest(user, params.id, body.status);
  }),

  route('GET', '/sessions/:id/bill', { summary: 'Consolidated bill of a table session', auth: 'staff', permission: ['tables.service', 'billing.manage', 'payments.collect'] }, ({ params }) => getBill(params.id)),
  route('POST', '/sessions/:id/checkout', { summary: 'Move to checkout', auth: 'staff', permission: ['tables.service', 'billing.manage'] }, async ({ user, params }) => {
    await requestCheckout(user.cafeId, params.id);
  }),
  route('POST', '/sessions/:id/finalize', { summary: 'Lock the bill and issue the invoice', auth: 'staff', permission: ['billing.manage', 'payments.collect'] }, async ({ user, params }) => {
    const cafe = await getCafe();
    await tx(async (t) => {
      const { invoice } = await finalizeInvoice(cafe, params.id, t);
      if (invoice.total === 0) {
        await invoice.update({ status: 'paid', finalizedAt: new Date() }, { transaction: t });
        await db().TableSessions.update({ status: 'paid' }, { where: { id: params.id }, transaction: t });
      }
      await audit(user, 'bill.finalize', 'invoice', invoice.id, { total: invoice.total }, t);
    });
    await publish([...ALL_INTERNAL, `tsession:${params.id}`], 'order:updated', {});
  }),
  route('POST', '/sessions/:id/reopen', { summary: 'Reopen checkout before payment', auth: 'staff', permission: ['billing.manage', 'tables.service'] }, async ({ user, params }) => {
    await reopenBill(user, user.cafeId, params.id);
  }),
  route('POST', '/sessions/:id/discounts', { summary: 'Apply a discount', auth: 'staff', permission: 'discounts.apply', body: z.object({ type: z.enum(['fixed', 'percentage']), value: z.number().int().positive(), reason: z.string().trim().min(3).max(100) }) }, async ({ user, params, body }) => {
    await addDiscount(user, params.id, body);
  }),
  route('DELETE', '/sessions/:id/discounts/:discountId', { summary: 'Remove a discount', auth: 'staff', permission: 'discounts.apply' }, async ({ user, params }) => {
    await removeDiscount(user, params.id, params.discountId);
  }),
  route('POST', '/sessions/:id/coupon', { summary: 'Apply a coupon', auth: 'staff', permission: ['billing.manage', 'discounts.apply', 'payments.collect'], body: z.object({ code: z.string().max(30).nullable() }) }, async ({ user, params, body }) => {
    await applyCoupon(user.cafeId, params.id, body.code);
  }),
  route('POST', '/sessions/:id/cash', { summary: 'Create a cash payment request', auth: 'staff', permission: 'payments.collect', body: z.object({ amount: z.number().int().positive().optional() }) }, ({ params, body }) =>
    createCashPayment(params.id, { amount: body.amount }),
  ),
  route('POST', '/sessions/:id/online', { summary: 'Start an online payment at the counter', auth: 'staff', permission: 'payments.collect', body: z.object({ amount: z.number().int().positive().optional() }) }, ({ params, body }) =>
    createOnlinePayment(params.id, { amount: body.amount }),
  ),
  route('POST', '/sessions/:id/simulate', { summary: 'Demo-only payment simulation', auth: 'staff', permission: 'payments.collect', body: z.object({ paymentId: z.uuid(), outcome: z.enum(['success', 'failure']) }) }, ({ params, body }) =>
    simulatePayment(body.paymentId, params.id, body.outcome),
  ),
  route('POST', '/sessions/:id/cleaning', { summary: 'Start cleaning a paid table', auth: 'staff', permission: 'tables.service' }, async ({ user, params }) => {
    await startCleaning(user, params.id);
  }),
  route('POST', '/sessions/:id/close', { summary: 'Close the session and free the table', auth: 'staff', permission: 'tables.service' }, async ({ user, params }) => {
    await closeSession(user, params.id);
  }),
  route('POST', '/sessions/:id/transfer', { summary: 'Move a session to another table', auth: 'staff', permission: 'tables.manage', body: z.object({ tableId: z.uuid() }) }, async ({ user, params, body }) => {
    await transferSession(user, params.id, body.tableId);
  }),
  route('POST', '/sessions/:id/merge', { summary: 'Merge this session into another', auth: 'staff', permission: 'tables.manage', body: z.object({ targetSessionId: z.uuid() }) }, async ({ user, params, body }) => {
    await mergeSessions(user, params.id, body.targetSessionId);
  }),

  route('POST', '/payments/:id/confirm-cash', { summary: 'Confirm cash received', auth: 'staff', permission: 'payments.collect', body: z.object({ amountReceived: z.number().int().positive() }) }, ({ user, params, body }) => confirmCash(user, params.id, body.amountReceived)),
  route('POST', '/payments/:id/cancel', { summary: 'Cancel a pending payment', auth: 'staff', permission: 'payments.collect' }, async ({ user, params }) => {
    await cancelPayment(user.cafeId, params.id);
  }),
  route('POST', '/payments/:id/refund', { summary: 'Refund a payment', auth: 'staff', permission: 'payments.refund', body: z.object({ amount: z.number().int().positive(), reason: z.string().trim().min(3).max(200) }) }, ({ user, params, body }) =>
    refundPayment(user, params.id, body.amount, body.reason),
  ),
];
