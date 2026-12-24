import { db, sql, tx, type Transaction } from '@/database';
import { AppError, conflict, notFound } from '@/lib/errors';
import { computeBill, offerIsLive, type Bill, type OfferRule } from '@/lib/pricing';
import { getCafe, type Cafe } from '@/modules/cafe/service';
import { audit } from '@/server/audit';
import { randomToken } from '@/server/auth';
import { ALL_INTERNAL, publish, STAFF_ROOMS } from '@/server/events';

interface BillSourceLine {
  orderItemId: string;
  orderNumber: number;
  menuItemId: string | null;
  categoryId: string | null;
  name: string;
  variantName: string | null;
  addons: string;
  quantity: number;
  unitPrice: number;
  taxRateBps: number;
  complimentary: boolean;
  status: string;
  orderedAt: Date;
}

export const sessionLines = (sessionId: string, transaction?: Transaction) =>
  sql<BillSourceLine>(
    `SELECT i.id AS "orderItemId", o.order_number AS "orderNumber", i.menu_item_id AS "menuItemId", i.category_id AS "categoryId",
       i.name, i.variant_name AS "variantName",
       COALESCE((SELECT string_agg(a.name, ', ' ORDER BY a.name) FROM order_item_addons a WHERE a.order_item_id = i.id), '') AS addons,
       i.quantity, i.unit_price + i.addons_total AS "unitPrice", i.tax_rate_bps AS "taxRateBps",
       i.is_complimentary AS complimentary, i.status, o.created_at AS "orderedAt"
     FROM order_items i JOIN orders o ON o.id = i.order_id
     WHERE o.table_session_id = :sessionId AND i.status NOT IN ('cancelled','rejected')
     ORDER BY o.order_number, i.created_at, i.id`,
    { sessionId },
    transaction,
  );

export async function loadOffers(cafeId: string, transaction?: Transaction): Promise<OfferRule[]> {
  const rows = await db().Offers.findAll({ where: { cafeId, isActive: true }, transaction });
  return rows.map((o) => o.get({ plain: true }) as unknown as OfferRule);
}

async function calculate(cafe: Cafe, sessionId: string, couponCode: string | null, t?: Transaction) {
  // Sequential on purpose: inside a transaction all queries share one connection.
  const lines = await sessionLines(sessionId, t);
  const offers = await loadOffers(cafe.id, t);
  const discounts = await db().Discounts.findAll({ where: { tableSessionId: sessionId }, order: [['createdAt', 'ASC']], transaction: t });
  const bill = computeBill({
    lines: lines.map((l) => ({ ...l, key: l.orderItemId, orderedAt: new Date(l.orderedAt) })),
    offers,
    couponCode,
    manualDiscounts: discounts.map((d) => ({ id: d.id, type: d.type as 'fixed' | 'percentage', value: d.value, reason: d.reason })),
    taxInclusive: cafe.settings.taxInclusive,
    rounding: cafe.settings.billRounding as 'none' | 'nearest_rupee',
    timeZone: cafe.settings.timezone,
  });
  return { lines, bill, discounts };
}

const liveInvoice = (sessionId: string, t?: Transaction) =>
  db().Invoices.findOne({
    where: { tableSessionId: sessionId, status: ['open', 'partially_paid', 'paid', 'partially_refunded', 'refunded'] },
    transaction: t,
    ...(t ? { lock: t.LOCK.UPDATE } : {}),
  });

/** The bill as the guest or staff should see it: the locked invoice if one exists, otherwise a live estimate. */
export async function getBill(sessionId: string) {
  const cafe = await getCafe();
  const session = await db().TableSessions.findOne({ where: { id: sessionId, cafeId: cafe.id } });
  if (!session) throw notFound('Table session');
  const [table, invoice, payments] = await Promise.all([
    db().CafeTables.findByPk(session.tableId),
    liveInvoice(sessionId),
    db().Payments.findAll({ where: { tableSessionId: sessionId }, order: [['createdAt', 'ASC']] }),
  ]);
  const base = {
    sessionId,
    sessionStatus: session.status,
    tableName: table!.name,
    couponCode: session.couponCode,
    payments: payments.map((p) => ({ id: p.id, method: p.method, provider: p.provider, status: p.status, amount: p.amount, isSimulated: p.isSimulated, providerOrderId: p.providerOrderId })),
  };

  if (invoice) {
    const items = await db().InvoiceItems.findAll({ where: { invoiceId: invoice.id }, order: [['orderNumber', 'ASC'], ['createdAt', 'ASC']] });
    return {
      ...base,
      locked: true,
      invoice: { id: invoice.id, number: invoice.invoiceNumber, status: invoice.status, shareToken: invoice.shareToken },
      lines: items.map((i) => ({ id: i.orderItemId, orderNumber: i.orderNumber, name: i.name, variantName: i.variantName, addons: i.addons, quantity: i.quantity, unitPrice: i.unitPrice, subtotal: i.lineSubtotal, complimentary: i.isComplimentary })),
      subtotal: invoice.subtotal,
      discountLines: invoice.discountLines as Bill['discountLines'],
      discountTotal: invoice.discountTotal,
      cgst: invoice.cgst,
      sgst: invoice.sgst,
      taxTotal: invoice.taxTotal,
      taxInclusive: invoice.taxInclusive,
      rounding: invoice.rounding,
      total: invoice.total,
      amountPaid: invoice.amountPaid,
      remaining: Math.max(0, invoice.total - invoice.amountPaid),
      manualDiscounts: [] as { id: string; label: string }[],
    };
  }

  const { lines, bill, discounts } = await calculate(cafe, sessionId, session.couponCode);
  return {
    ...base,
    locked: false,
    invoice: null,
    lines: lines.map((l, i) => ({ id: l.orderItemId, orderNumber: l.orderNumber, name: l.name, variantName: l.variantName, addons: l.addons, quantity: l.quantity, unitPrice: l.unitPrice, subtotal: bill.lines[i].subtotal, complimentary: l.complimentary })),
    subtotal: bill.subtotal,
    discountLines: bill.discountLines,
    discountTotal: bill.discountTotal,
    cgst: bill.cgst,
    sgst: bill.sgst,
    taxTotal: bill.taxTotal,
    taxInclusive: cafe.settings.taxInclusive,
    rounding: bill.rounding,
    total: bill.total,
    amountPaid: 0,
    remaining: bill.total,
    manualDiscounts: discounts.map((d) => ({ id: d.id, label: `${d.reason} (${d.type === 'percentage' ? `${d.value / 100}%` : `₹${d.value / 100}`})` })),
  };
}

export type BillView = Awaited<ReturnType<typeof getBill>>;

async function nextInvoiceNumber(cafe: Cafe, t: Transaction) {
  const [row] = await sql<{ n: number }>(
    `INSERT INTO invoice_counters (cafe_id, next_value) VALUES (:cafeId, 2)
     ON CONFLICT (cafe_id) DO UPDATE SET next_value = invoice_counters.next_value + 1, updated_at = now()
     RETURNING next_value - 1 AS n`,
    { cafeId: cafe.id },
    t,
  );
  return `${cafe.settings.invoicePrefix}-${String(row.n).padStart(6, '0')}`;
}

/**
 * Locks the bill: snapshots it into a numbered invoice and stops further orders on the session.
 * Idempotent. The caller must already hold the table and session locks via `lockForBilling`.
 */
export async function finalizeInvoice(cafe: Cafe, sessionId: string, t: Transaction) {
  const { session, table } = await lockForBilling(cafe.id, sessionId, t);
  const existing = await liveInvoice(sessionId, t);
  if (existing) return { invoice: existing, session, table };
  if (!['active', 'checkout_requested'].includes(session.status)) throw conflict('This bill cannot be prepared now', 'INVALID_TRANSITION');

  const { lines, bill } = await calculate(cafe, sessionId, session.couponCode, t);
  if (!lines.length) throw new AppError('There is nothing to bill yet', 409, 'EMPTY_BILL');
  if (lines.some((l) => l.status === 'placed')) {
    throw conflict('An order is still waiting for the kitchen to accept it. Please try again in a moment.', 'ORDER_PENDING');
  }

  const [customer] = await sql<{ name: string; mobile: string }>(
    `SELECT c.name, c.mobile FROM orders o JOIN customers c ON c.id = o.customer_id
     WHERE o.table_session_id = :sessionId ORDER BY o.order_number LIMIT 1`,
    { sessionId },
    t,
  );
  const s = cafe.settings;
  const invoice = await db().Invoices.create(
    {
      cafeId: cafe.id,
      tableSessionId: sessionId,
      invoiceNumber: await nextInvoiceNumber(cafe, t),
      subtotal: bill.subtotal,
      discountTotal: bill.discountTotal,
      taxableTotal: bill.taxableTotal,
      cgst: bill.cgst,
      sgst: bill.sgst,
      taxTotal: bill.taxTotal,
      rounding: bill.rounding,
      total: bill.total,
      taxInclusive: s.taxInclusive,
      tableLabel: table.name,
      customerName: customer?.name ?? null,
      customerMobile: customer?.mobile ?? null,
      cafeSnapshot: { name: cafe.name, address: [s.address, s.city, s.state].filter(Boolean).join(', '), phone: s.phone, email: s.email, gstin: s.gstin },
      discountLines: bill.discountLines,
      shareToken: randomToken(24),
      billVersion: session.billVersion,
    },
    { transaction: t },
  );
  await db().InvoiceItems.bulkCreate(
    lines.map((l, i) => ({
      invoiceId: invoice.id,
      orderItemId: l.orderItemId,
      orderNumber: l.orderNumber,
      name: l.name,
      variantName: l.variantName,
      addons: l.addons,
      quantity: l.quantity,
      unitPrice: l.unitPrice,
      lineSubtotal: bill.lines[i].subtotal,
      discount: bill.lines[i].discount,
      taxRateBps: l.taxRateBps,
      taxAmount: bill.lines[i].tax,
      lineTotal: bill.lines[i].total,
      isComplimentary: l.complimentary,
    })),
    { transaction: t },
  );
  await session.update({ status: 'payment_pending' }, { transaction: t });
  await table.update({ status: 'payment_pending' }, { transaction: t });
  return { invoice, session, table };
}

export async function lockForBilling(cafeId: string, sessionId: string, t: Transaction) {
  const session = await db().TableSessions.findOne({ where: { id: sessionId, cafeId }, transaction: t });
  if (!session) throw notFound('Table session');
  const table = await db().CafeTables.findByPk(session.tableId, { transaction: t, lock: t.LOCK.UPDATE });
  await session.reload({ transaction: t, lock: t.LOCK.UPDATE });
  return { session, table: table! };
}

/** Unlocks an unpaid bill so more can be ordered or discounts changed. The old invoice number is voided, never reused. */
export async function reopenBill(actor: { id: string; cafeId: string } | null, cafeId: string, sessionId: string) {
  await tx(async (t) => {
    const { session, table } = await lockForBilling(cafeId, sessionId, t);
    if (!['checkout_requested', 'payment_pending'].includes(session.status)) return;
    const invoice = await liveInvoice(sessionId, t);
    if (invoice) {
      if (invoice.amountPaid > 0) throw conflict('Part of this bill has been paid, so it cannot be reopened', 'BILL_LOCKED');
      await db().Payments.update({ status: 'cancelled' }, { where: { invoiceId: invoice.id, status: ['pending', 'processing'] }, transaction: t });
      await invoice.update({ status: 'void' }, { transaction: t });
    }
    await session.update({ status: 'active', billVersion: session.billVersion + 1 }, { transaction: t });
    await table.update({ status: 'occupied' }, { transaction: t });
    if (actor) await audit(actor, 'bill.reopen', 'table_session', sessionId, {}, t);
  });
  await publish([...STAFF_ROOMS, `tsession:${sessionId}`], 'table:updated', {});
}

async function assertEditable(cafeId: string, sessionId: string, t: Transaction) {
  const { session } = await lockForBilling(cafeId, sessionId, t);
  if (!['active', 'checkout_requested'].includes(session.status)) throw conflict('Reopen the bill before changing discounts', 'BILL_LOCKED');
  return session;
}

export async function addDiscount(actor: { id: string; cafeId: string }, sessionId: string, input: { type: 'fixed' | 'percentage'; value: number; reason: string }) {
  if (input.type === 'percentage' && input.value > 10000) throw new AppError('A discount cannot exceed 100%', 422, 'VALIDATION_ERROR');
  await tx(async (t) => {
    await assertEditable(actor.cafeId, sessionId, t);
    const d = await db().Discounts.create({ cafeId: actor.cafeId, tableSessionId: sessionId, appliedBy: actor.id, ...input }, { transaction: t });
    await audit(actor, 'discount.apply', 'discount', d.id, input, t);
  });
  await publish([...ALL_INTERNAL, `tsession:${sessionId}`], 'order:updated', {});
}

export async function removeDiscount(actor: { id: string; cafeId: string }, sessionId: string, discountId: string) {
  await tx(async (t) => {
    await assertEditable(actor.cafeId, sessionId, t);
    await db().Discounts.destroy({ where: { id: discountId, tableSessionId: sessionId }, transaction: t });
    await audit(actor, 'discount.remove', 'discount', discountId, {}, t);
  });
  await publish([...ALL_INTERNAL, `tsession:${sessionId}`], 'order:updated', {});
}

export async function applyCoupon(cafeId: string, sessionId: string, code: string | null) {
  const normalized = code?.trim().toUpperCase() || null;
  await tx(async (t) => {
    const session = await assertEditable(cafeId, sessionId, t);
    if (normalized) {
      const offers = await loadOffers(cafeId, t);
      const offer = offers.find((o) => o.couponCode?.toUpperCase() === normalized);
      if (!offer || !offerIsLive(offer, new Date())) throw new AppError('That coupon code is not valid or has expired', 422, 'INVALID_COUPON');
      const lines = await sessionLines(sessionId, t);
      const spend = lines.reduce((n, l) => n + (l.complimentary ? 0 : l.unitPrice * l.quantity), 0);
      if (spend < offer.minOrderAmount) throw new AppError(`This coupon needs a bill of at least ₹${offer.minOrderAmount / 100}`, 422, 'INVALID_COUPON');
    }
    await session.update({ couponCode: normalized }, { transaction: t });
  });
  await publish([...STAFF_ROOMS, `tsession:${sessionId}`], 'order:updated', {});
}
