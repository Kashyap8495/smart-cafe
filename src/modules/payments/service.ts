import { createHmac, timingSafeEqual } from 'node:crypto';
import { env } from '@/config/env';
import { db, sql, tx, type Transaction } from '@/database';
import { AppError, conflict, notFound } from '@/lib/errors';
import { formatMoney } from '@/lib/money';
import { finalizeInvoice, lockForBilling } from '@/modules/billing/service';
import { getCafe } from '@/modules/cafe/service';
import { refreshOrder } from '@/modules/orders/service';
import { audit } from '@/server/audit';
import { notify, publish, STAFF_ROOMS } from '@/server/events';

interface Actor {
  id: string;
  cafeId: string;
}

export function verifySignature(payload: string, signature: string, secret: string) {
  const expected = Buffer.from(createHmac('sha256', secret).update(payload).digest('hex'));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

async function razorpay<T>(path: string, init?: { method: string; body: unknown; headers?: Record<string, string> }): Promise<T> {
  const e = env();
  const res = await fetch(`https://api.razorpay.com/v1${path}`, {
    method: init?.method ?? 'GET',
    headers: {
      authorization: `Basic ${Buffer.from(`${e.RAZORPAY_KEY_ID}:${e.RAZORPAY_KEY_SECRET}`).toString('base64')}`,
      'content-type': 'application/json',
      ...init?.headers,
    },
    body: init ? JSON.stringify(init.body) : undefined,
    signal: AbortSignal.timeout(15_000),
  }).catch(() => null);
  if (!res?.ok) throw new AppError('The payment provider is not responding. Please try again or pay at the table.', 502, 'PAYMENT_PROVIDER_ERROR');
  return (await res.json()) as T;
}

/** Finalises the bill and validates the amount for a new payment attempt. */
async function prepare(sessionId: string, amount: number | undefined, t: Transaction) {
  const cafe = await getCafe();
  const { invoice, session, table } = await finalizeInvoice(cafe, sessionId, t);
  const remaining = invoice.total - invoice.amountPaid;
  if (remaining <= 0) throw conflict('This bill is already paid', 'ALREADY_PAID');
  const value = amount ?? remaining;
  if (value > remaining) throw new AppError(`Only ${formatMoney(remaining)} is outstanding`, 422, 'VALIDATION_ERROR');
  if (value < remaining && !cafe.settings.splitPaymentEnabled) throw new AppError('Split payments are not enabled', 422, 'VALIDATION_ERROR');
  if (value < 100) throw new AppError('A part payment must be at least ₹1', 422, 'VALIDATION_ERROR');
  return { cafe, invoice, session, table, value };
}

/** Only one payment attempt may be open per bill, which is what stops cash and online settling the same amount. */
async function cancelOpenPayments(invoiceId: string, t: Transaction) {
  await db().Payments.update({ status: 'cancelled' }, { where: { invoiceId, status: ['pending', 'processing'] }, transaction: t });
}

export async function createCashPayment(sessionId: string, options: { amount?: number; guestSessionId?: string }) {
  const result = await tx(async (t) => {
    const { cafe, invoice, table, value } = await prepare(sessionId, options.amount, t);
    if (!cafe.settings.cashPaymentEnabled) throw new AppError('Cash payment is not available', 409, 'PAYMENT_DISABLED');
    const open = await db().Payments.findOne({ where: { invoiceId: invoice.id, status: ['pending', 'processing'] }, transaction: t });
    if (open?.provider === 'cash' && open.amount === value) return { payment: open, table, created: false, cafe };
    await cancelOpenPayments(invoice.id, t);
    const payment = await db().Payments.create(
      { cafeId: cafe.id, invoiceId: invoice.id, tableSessionId: sessionId, provider: 'cash', method: 'cash', amount: value, customerSessionId: options.guestSessionId ?? null },
      { transaction: t },
    );
    if (options.guestSessionId) {
      await db().ServiceRequests.create({ cafeId: cafe.id, tableId: table.id, tableSessionId: sessionId, customerSessionId: options.guestSessionId, type: 'cash_payment', note: formatMoney(value) }, { transaction: t });
    }
    const assigned = await db().TableAssignments.findAll({ where: { tableId: table.id }, transaction: t });
    await notify(cafe.id, { roles: assigned.length ? ['owner'] : ['owner', 'staff'], userIds: assigned.map((a) => a.userId) }, { type: 'cash', title: `Cash payment: ${table.name}`, body: formatMoney(value), link: '/staff' }, t);
    return { payment, table, created: true, cafe };
  });
  if (result.created) await publish([...STAFF_ROOMS, `tsession:${sessionId}`], 'payment:requested', { sessionId });
  return { paymentId: result.payment.id, amount: result.payment.amount };
}

export async function createOnlinePayment(sessionId: string, options: { amount?: number; guestSessionId?: string }) {
  const e = env();
  if (!e.razorpayConfigured && !e.simulationEnabled) throw new AppError('Online payment is not set up yet. Please pay at the table.', 409, 'PAYMENT_DISABLED');

  const draft = await tx(async (t) => {
    const { cafe, invoice, value } = await prepare(sessionId, options.amount, t);
    if (!cafe.settings.onlinePaymentEnabled) throw new AppError('Online payment is not available', 409, 'PAYMENT_DISABLED');
    await cancelOpenPayments(invoice.id, t);
    const simulated = !e.razorpayConfigured;
    const payment = await db().Payments.create(
      { cafeId: cafe.id, invoiceId: invoice.id, tableSessionId: sessionId, provider: simulated ? 'simulation' : 'razorpay', method: 'online', amount: value, isSimulated: simulated, customerSessionId: options.guestSessionId ?? null },
      { transaction: t },
    );
    return { payment, cafe, invoice };
  });

  await publish([...STAFF_ROOMS, `tsession:${sessionId}`], 'payment:requested', { sessionId });
  if (draft.payment.isSimulated) return { paymentId: draft.payment.id, amount: draft.payment.amount, simulated: true as const };

  // The provider call happens outside the transaction so row locks are never held across the network.
  try {
    const order = await razorpay<{ id: string }>('/orders', {
      method: 'POST',
      body: { amount: draft.payment.amount, currency: draft.cafe.settings.currency, receipt: draft.invoice.invoiceNumber, notes: { paymentId: draft.payment.id } },
    });
    await draft.payment.update({ providerOrderId: order.id, status: 'processing' });
    return { paymentId: draft.payment.id, amount: draft.payment.amount, simulated: false as const, orderId: order.id, keyId: e.RAZORPAY_KEY_ID!, name: draft.cafe.name, currency: draft.cafe.settings.currency };
  } catch (error) {
    await draft.payment.update({ status: 'failed', failureReason: 'Could not create the provider order' });
    throw error;
  }
}

/**
 * The single place where money is recorded as received. Safe to call repeatedly and concurrently
 * (client verification and webhook both arrive here).
 */
export async function recordSuccess(
  paymentId: string,
  details: { providerPaymentId?: string; method?: string; confirmedBy?: string; amountReceived?: number },
  outer?: Transaction,
) {
  const run = async (t: Transaction) => {
    const found = await db().Payments.findByPk(paymentId, { transaction: t });
    if (!found) throw notFound('Payment');
    const { session, table } = await lockForBilling(found.cafeId, found.tableSessionId, t);
    const payment = (await db().Payments.findByPk(paymentId, { transaction: t, lock: t.LOCK.UPDATE }))!;
    if (['successful', 'partially_refunded', 'refunded'].includes(payment.status)) return { already: true, payment, session, paid: false };

    const invoice = (await db().Invoices.findByPk(payment.invoiceId, { transaction: t, lock: t.LOCK.UPDATE }))!;
    // Money arrived for a cancelled or voided attempt (e.g. a late capture): keep the record and flag it.
    const overpaid = invoice.status === 'void' || invoice.amountPaid + payment.amount > invoice.total;
    await payment.update(
      {
        status: 'successful',
        paidAt: new Date(),
        needsReview: overpaid,
        providerPaymentId: details.providerPaymentId ?? payment.providerPaymentId,
        method: details.method ?? payment.method,
        confirmedBy: details.confirmedBy ?? null,
        amountReceived: details.amountReceived ?? payment.amount,
        changeDue: details.amountReceived ? details.amountReceived - payment.amount : 0,
      },
      { transaction: t },
    );
    if (overpaid) {
      await notify(payment.cafeId, { roles: ['owner', 'manager'] }, { type: 'payment_review', title: 'A payment needs a refund review', body: `${formatMoney(payment.amount)} received for an already settled bill`, link: '/admin/payments' }, t);
      return { already: false, payment, session, paid: false };
    }

    await db().PaymentAllocations.create({ paymentId: payment.id, invoiceId: invoice.id, amount: payment.amount }, { transaction: t });
    const amountPaid = invoice.amountPaid + payment.amount;
    const paid = amountPaid >= invoice.total;
    await invoice.update({ amountPaid, status: paid ? 'paid' : 'partially_paid', finalizedAt: paid ? new Date() : null }, { transaction: t });

    if (paid) {
      await session.update({ status: 'paid' }, { transaction: t });
      await table.update({ status: 'occupied' }, { transaction: t });
      await completeSession(payment.cafeId, session.id, invoice.id, invoice.discountLines as { offerId?: string; amount: number }[], t);
    }
    await notify(payment.cafeId, { roles: ['owner'] }, { type: 'payment', title: `Payment received: ${table.name}`, body: `${formatMoney(payment.amount)}${payment.isSimulated ? ' (simulated)' : ''}` }, t);
    return { already: false, payment, session, paid };
  };

  const result = outer ? await run(outer) : await tx(run);
  const send = () => publish([...STAFF_ROOMS, 'role:kitchen', `tsession:${result.session.id}`], 'payment:completed', { sessionId: result.session.id });
  if (!result.already) {
    if (outer) outer.afterCommit(() => void send());
    else await send();
  }
  return { paid: result.paid, changeDue: result.payment.changeDue ?? 0 };
}

async function completeSession(cafeId: string, sessionId: string, invoiceId: string, discountLines: { offerId?: string; amount: number }[], t: Transaction) {
  const served = await sql<{ id: string; orderId: string }>(
    `UPDATE order_items SET status = 'completed', updated_at = now()
     WHERE status = 'served' AND order_id IN (SELECT id FROM orders WHERE table_session_id = :sessionId)
     RETURNING id, order_id AS "orderId"`,
    { sessionId },
    t,
  );
  const cafe = await getCafe(t);
  for (const orderId of new Set(served.map((s) => s.orderId))) await refreshOrder(orderId, null, t, cafe.settings.taxInclusive);
  for (const line of discountLines) {
    if (!line.offerId) continue;
    await db().OfferRedemptions.create({ offerId: line.offerId, tableSessionId: sessionId, invoiceId, amount: line.amount }, { transaction: t });
    await sql(`UPDATE offers SET used_count = used_count + 1 WHERE id = :id AND cafe_id = :cafeId RETURNING id`, { id: line.offerId, cafeId }, t);
  }
  await db().ServiceRequests.update({ status: 'completed', completedAt: new Date() }, { where: { tableSessionId: sessionId, type: ['bill', 'cash_payment'], status: ['pending', 'acknowledged', 'in_progress'] }, transaction: t });
}

/** Only authorised staff reach this; a guest can never confirm cash. */
export async function confirmCash(actor: Actor, paymentId: string, amountReceived: number) {
  return tx(async (t) => {
    const payment = await db().Payments.findOne({ where: { id: paymentId, cafeId: actor.cafeId }, transaction: t });
    if (!payment || payment.provider !== 'cash') throw notFound('Cash payment');
    await lockForBilling(actor.cafeId, payment.tableSessionId, t);
    await payment.reload({ transaction: t, lock: t.LOCK.UPDATE });
    if (payment.status !== 'pending') throw conflict(payment.status === 'successful' ? 'This payment is already confirmed' : 'This cash request was cancelled', 'ALREADY_PROCESSED');
    if (amountReceived < payment.amount) throw new AppError(`At least ${formatMoney(payment.amount)} is needed`, 422, 'VALIDATION_ERROR');
    const result = await recordSuccess(paymentId, { confirmedBy: actor.id, amountReceived }, t);
    await audit(actor, 'payment.cash.confirm', 'payment', paymentId, { amount: payment.amount, amountReceived }, t);
    return result;
  });
}

export async function cancelPayment(cafeId: string, paymentId: string, sessionId?: string) {
  const payment = await db().Payments.findOne({ where: { id: paymentId, cafeId, ...(sessionId ? { tableSessionId: sessionId } : {}) } });
  if (!payment) throw notFound('Payment');
  const [count] = await db().Payments.update({ status: 'cancelled' }, { where: { id: paymentId, status: ['pending', 'processing'] } });
  if (count) await publish([...STAFF_ROOMS, `tsession:${payment.tableSessionId}`], 'payment:failed', { sessionId: payment.tableSessionId });
}

export async function markFailed(paymentId: string, reason: string) {
  const [count] = await db().Payments.update({ status: 'failed', failureReason: reason.slice(0, 300) }, { where: { id: paymentId, status: ['pending', 'processing'] } });
  if (!count) return;
  const p = (await db().Payments.findByPk(paymentId))!;
  await publish([...STAFF_ROOMS, `tsession:${p.tableSessionId}`], 'payment:failed', { sessionId: p.tableSessionId });
}

/** Development and demo only. Simulated money is flagged and excluded from revenue. */
export async function simulatePayment(paymentId: string, sessionId: string, outcome: 'success' | 'failure') {
  if (!env().simulationEnabled) throw new AppError('Payment simulation is disabled', 403, 'FORBIDDEN');
  const payment = await db().Payments.findOne({ where: { id: paymentId, tableSessionId: sessionId, provider: 'simulation' } });
  if (!payment) throw notFound('Payment');
  if (!['pending', 'processing'].includes(payment.status) && payment.status !== 'successful') throw conflict('This payment attempt has ended. Start a new one.', 'ALREADY_PROCESSED');
  if (outcome === 'failure') {
    await markFailed(paymentId, 'Simulated failure');
    return { paid: false };
  }
  return recordSuccess(paymentId, { providerPaymentId: `sim_${paymentId}`, method: 'simulated' });
}

interface RazorpayPayment {
  id: string;
  order_id: string;
  amount: number;
  currency: string;
  status: string;
  method: string;
  error_description?: string;
}

/** Client callback: the signature is checked and then the provider is asked for the real status and amount. */
export async function verifyOnlinePayment(sessionId: string, input: { orderId: string; paymentId: string; signature: string }) {
  if (!env().razorpayConfigured) throw new AppError('Online payment is not configured', 409, 'PAYMENT_DISABLED');
  if (!verifySignature(`${input.orderId}|${input.paymentId}`, input.signature, env().RAZORPAY_KEY_SECRET!)) {
    throw new AppError('Payment verification failed', 400, 'BAD_SIGNATURE');
  }
  const payment = await db().Payments.findOne({ where: { providerOrderId: input.orderId, tableSessionId: sessionId } });
  if (!payment) throw notFound('Payment');
  let remote = await razorpay<RazorpayPayment>(`/payments/${encodeURIComponent(input.paymentId)}`);
  if (remote.order_id !== input.orderId || remote.amount !== payment.amount) throw new AppError('Payment details do not match', 400, 'AMOUNT_MISMATCH');
  if (remote.status === 'authorized') {
    remote = await razorpay<RazorpayPayment>(`/payments/${remote.id}/capture`, { method: 'POST', body: { amount: payment.amount, currency: remote.currency } });
  }
  if (remote.status !== 'captured') return { paid: false, pending: true };
  return recordSuccess(payment.id, { providerPaymentId: remote.id, method: remote.method });
}

export async function handleWebhook(raw: string, signature: string, eventId: string) {
  const secret = env().RAZORPAY_WEBHOOK_SECRET;
  if (!secret || !verifySignature(raw, signature, secret)) throw new AppError('Invalid signature', 400, 'BAD_SIGNATURE');
  const body = JSON.parse(raw) as { event: string; payload: { payment?: { entity: RazorpayPayment }; refund?: { entity: { id: string; status: string } } } };

  // The unique event id is claimed once; only events that were fully processed are skipped on redelivery.
  const [event] = await db().PaymentWebhookEvents.findOrCreate({ where: { provider: 'razorpay', eventId }, defaults: { provider: 'razorpay', eventId, eventType: body.event, payload: body } });
  if (event.processedAt) return { duplicate: true };

  const remote = body.payload.payment?.entity;
  if (remote) {
    const payment = await db().Payments.findOne({ where: { providerOrderId: remote.order_id } });
    if (payment) {
      if (body.event === 'payment.captured' || body.event === 'order.paid') {
        if (remote.amount !== payment.amount) await payment.update({ needsReview: true });
        else await recordSuccess(payment.id, { providerPaymentId: remote.id, method: remote.method });
      } else if (body.event === 'payment.failed') {
        // The same provider order can be retried, so the attempt stays open and only the reason is noted.
        await payment.update({ failureReason: remote.error_description?.slice(0, 300) ?? 'Payment failed' });
        await publish([...STAFF_ROOMS, `tsession:${payment.tableSessionId}`], 'payment:failed', { sessionId: payment.tableSessionId });
      }
    }
  }
  const refund = body.payload.refund?.entity;
  if (refund && body.event.startsWith('refund.')) {
    const row = await db().Refunds.findOne({ where: { providerRefundId: refund.id } });
    if (row) await settleRefund(row.id, body.event === 'refund.failed' ? 'failed' : 'successful');
  }
  await event.update({ processedAt: new Date() });
  return { duplicate: false };
}

async function settleRefund(refundId: string, status: 'successful' | 'failed') {
  await tx(async (t) => {
    const refund = await db().Refunds.findByPk(refundId, { transaction: t, lock: t.LOCK.UPDATE });
    if (!refund || refund.status !== 'pending') return;
    await refund.update({ status, processedAt: new Date() }, { transaction: t });
    if (status === 'failed') return;
    const payment = (await db().Payments.findByPk(refund.paymentId, { transaction: t, lock: t.LOCK.UPDATE }))!;
    const refunded = payment.amountRefunded + refund.amount;
    await payment.update({ amountRefunded: refunded, status: refunded >= payment.amount ? 'refunded' : 'partially_refunded' }, { transaction: t });
    const allocation = await db().PaymentAllocations.findOne({ where: { paymentId: payment.id }, transaction: t });
    if (!allocation) return;
    const invoice = (await db().Invoices.findByPk(payment.invoiceId, { transaction: t, lock: t.LOCK.UPDATE }))!;
    const total = invoice.amountRefunded + refund.amount;
    await invoice.update({ amountRefunded: total, status: total >= invoice.amountPaid ? 'refunded' : 'partially_refunded' }, { transaction: t });
  });
}

export async function refundPayment(actor: Actor, paymentId: string, amount: number, reason: string) {
  const { refund, payment } = await tx(async (t) => {
    const p = await db().Payments.findOne({ where: { id: paymentId, cafeId: actor.cafeId }, transaction: t, lock: t.LOCK.UPDATE });
    if (!p || !['successful', 'partially_refunded'].includes(p.status)) throw conflict('Only a successful payment can be refunded');
    const pending = await db().Refunds.sum('amount', { where: { paymentId, status: 'pending' }, transaction: t });
    const available = p.amount - p.amountRefunded - (Number(pending) || 0);
    if (amount > available) throw new AppError(`Only ${formatMoney(available)} can still be refunded`, 422, 'VALIDATION_ERROR');
    const r = await db().Refunds.create({ cafeId: actor.cafeId, paymentId, amount, reason, createdBy: actor.id }, { transaction: t });
    await audit(actor, 'payment.refund', 'payment', paymentId, { amount, reason }, t);
    return { refund: r, payment: p };
  });

  if (payment.provider === 'razorpay') {
    try {
      const remote = await razorpay<{ id: string; status: string }>(`/payments/${payment.providerPaymentId}/refund`, { method: 'POST', body: { amount }, headers: { 'X-Refund-Idempotency': refund.id } });
      await refund.update({ providerRefundId: remote.id });
      if (remote.status === 'processed') await settleRefund(refund.id, 'successful');
    } catch (error) {
      await settleRefund(refund.id, 'failed');
      throw error;
    }
  } else {
    // Cash is handed back at the counter, so the record settles immediately.
    await settleRefund(refund.id, 'successful');
  }
  return { id: refund.id };
}
