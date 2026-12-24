import { randomInt } from 'node:crypto';
import { db, sql, tx, type Transaction } from '@/database';
import type { CafeTablesCreate, CafeTablesRow, Instance } from '@/database/models/generated';
import { AppError, conflict, notFound } from '@/lib/errors';
import type { SessionStatus } from '@/lib/status';
import { getCafe, type Cafe } from '@/modules/cafe/service';
import { audit } from '@/server/audit';
import { randomToken, sha256 } from '@/server/auth';
import { ALL_INTERNAL, publish, STAFF_ROOMS } from '@/server/events';

interface Actor {
  id: string;
  cafeId: string;
}
type Table = Instance<CafeTablesRow, CafeTablesCreate>;

export const openSessionOf = (tableId: string, transaction?: Transaction, lock = false) =>
  db().TableSessions.findOne({
    where: sessionWhere(tableId),
    transaction,
    ...(lock && transaction ? { lock: transaction.LOCK.UPDATE } : {}),
  });

function sessionWhere(tableId: string) {
  return { tableId, status: ['active', 'checkout_requested', 'payment_pending', 'paid', 'cleaning'] };
}

const newJoinCode = () => String(randomInt(1000, 10000));

/**
 * Finds or creates the single open session of a table and attaches the guest to it.
 * The caller must hold a row lock on the table, which serialises concurrent first orders.
 */
export async function openSessionForTable(
  cafe: Cafe,
  table: Table,
  t: Transaction,
  who: { userId?: string; guest?: { sessionId: string; tableSessionId: string | null; joinCode?: string } },
) {
  let session = await openSessionOf(table.id, t, true);
  if (session && ['paid', 'cleaning'].includes(session.status)) {
    throw conflict('This table is being cleared. Please ask our staff before ordering again.', 'TABLE_CLEARING');
  }
  if (who.guest?.tableSessionId && who.guest.tableSessionId !== session?.id) {
    throw new AppError('Your table session has ended. Please scan the QR code again.', 401, 'GUEST_SESSION_EXPIRED');
  }
  if (who.guest && !who.guest.tableSessionId && cafe.settings.requireSessionActivation) {
    if (!session) throw new AppError('Please ask our staff to activate your table', 403, 'ACTIVATION_REQUIRED');
    if (who.guest.joinCode !== session.joinCode) throw new AppError('Enter the 4-digit table code from our staff', 403, 'ACTIVATION_REQUIRED');
  }
  session ??= await db().TableSessions.create(
    { cafeId: cafe.id, tableId: table.id, openedBy: who.userId ?? null, joinCode: newJoinCode() },
    { transaction: t },
  );
  if (who.guest && !who.guest.tableSessionId) {
    await db().CustomerSessions.update({ tableSessionId: session.id }, { where: { id: who.guest.sessionId }, transaction: t });
  }
  if (table.status === 'available') await table.update({ status: 'occupied' }, { transaction: t });
  return session;
}

/** Called when a QR code is scanned. Does not occupy the table: that happens with the first order. */
export async function startGuestSession(qrToken: string, previousToken?: string) {
  const cafe = await getCafe();
  const table = await db().CafeTables.findOne({ where: { qrToken, cafeId: cafe.id } });
  if (!table) throw new AppError('This QR code is not valid. Please ask our staff for help.', 404, 'INVALID_TABLE');
  if (!table.isActive || table.status === 'maintenance') throw new AppError('This table is not available right now. Please ask our staff.', 409, 'TABLE_DISABLED');

  const session = await openSessionOf(table.id);
  const joinable = session && ['active', 'checkout_requested', 'payment_pending'].includes(session.status) ? session : null;

  if (previousToken) {
    const existing = await db().CustomerSessions.findOne({ where: { tokenHash: sha256(previousToken) } });
    if (existing && !existing.revokedAt && existing.expiresAt > new Date() && existing.tableId === table.id) {
      if (!existing.tableSessionId && joinable && !cafe.settings.requireSessionActivation) await existing.update({ tableSessionId: joinable.id });
      return { token: previousToken, table, cafe, id: existing.id };
    }
  }

  const token = randomToken(32);
  const guest = await db().CustomerSessions.create({
    cafeId: cafe.id,
    tableId: table.id,
    tableSessionId: cafe.settings.requireSessionActivation ? null : (joinable?.id ?? null),
    tokenHash: sha256(token),
    expiresAt: new Date(Date.now() + cafe.settings.guestSessionHours * 3600_000),
  });
  return { token, table, cafe, id: guest.id };
}

/** Staff verification: opens the table and returns the code guests must enter. */
export async function activateTable(actor: Actor, tableId: string) {
  const cafe = await getCafe();
  const session = await tx(async (t) => {
    const table = await db().CafeTables.findOne({ where: { id: tableId, cafeId: actor.cafeId }, transaction: t, lock: t.LOCK.UPDATE });
    if (!table || !table.isActive) throw notFound('Table');
    const s = await openSessionForTable(cafe, table, t, { userId: actor.id });
    await audit(actor, 'table.activate', 'table', tableId, {}, t);
    return s;
  });
  await publish(ALL_INTERNAL, 'table:updated', { tableId });
  return { sessionId: session.id, joinCode: session.joinCode };
}

async function lockSession(cafeId: string, sessionId: string, t: Transaction) {
  const found = await db().TableSessions.findOne({ where: { id: sessionId, cafeId }, transaction: t });
  if (!found) throw notFound('Table session');
  // Always lock the table before the session so concurrent operations cannot deadlock.
  const table = await db().CafeTables.findByPk(found.tableId, { transaction: t, lock: t.LOCK.UPDATE });
  await found.reload({ transaction: t, lock: t.LOCK.UPDATE });
  return { session: found, table: table! };
}

export async function revokeGuests(tableId: string, t: Transaction) {
  await db().CustomerSessions.update({ revokedAt: new Date() }, { where: { tableId, revokedAt: null }, transaction: t });
}

export async function startCleaning(actor: Actor, sessionId: string) {
  const tableId = await tx(async (t) => {
    const { session, table } = await lockSession(actor.cafeId, sessionId, t);
    if (session.status === 'cleaning') return table.id;
    if (session.status !== 'paid') throw conflict('The bill must be paid before the table is cleaned', 'INVALID_TRANSITION');
    await session.update({ status: 'cleaning' }, { transaction: t });
    await table.update({ status: 'cleaning' }, { transaction: t });
    await audit(actor, 'table.cleaning', 'table_session', sessionId, {}, t);
    return table.id;
  });
  await publish(ALL_INTERNAL, 'table:updated', { tableId });
}

/**
 * Closes a session and frees the table. Allowed after cleaning, or for an unpaid session with nothing to
 * bill (guests who left without ordering, or whose orders were all cancelled).
 */
export async function closeSession(actor: Actor, sessionId: string) {
  const tableId = await tx(async (t) => {
    const { session, table } = await lockSession(actor.cafeId, sessionId, t);
    if (session.status === 'closed') return table.id;
    const [pending] = await sql<{ billable: number; kitchen: number }>(
      `SELECT COUNT(*) FILTER (WHERE i.status NOT IN ('cancelled','rejected'))::int AS billable,
              COUNT(*) FILTER (WHERE i.status IN ('placed','accepted','preparing','ready'))::int AS kitchen
       FROM order_items i JOIN orders o ON o.id = i.order_id WHERE o.table_session_id = :sessionId`,
      { sessionId },
      t,
    );
    if (session.status === 'cleaning') {
      if (pending.kitchen > 0) throw conflict('Some items have not been served yet. Serve or resolve them first.', 'ITEMS_PENDING');
    } else if (!['active', 'checkout_requested'].includes(session.status) || pending.billable > 0) {
      throw conflict('Collect payment and clean the table before closing it', 'INVALID_TRANSITION');
    }
    await db().ServiceRequests.update({ status: 'cancelled' }, { where: { tableSessionId: sessionId, status: ['pending', 'acknowledged', 'in_progress'] }, transaction: t });
    await session.update({ status: 'closed', closedAt: new Date() }, { transaction: t });
    await table.update({ status: 'available' }, { transaction: t });
    await revokeGuests(table.id, t);
    await audit(actor, 'table.close', 'table_session', sessionId, {}, t);
    return table.id;
  });
  await publish([...ALL_INTERNAL, `tsession:${sessionId}`], 'table:updated', { tableId });
}

export async function requestCheckout(cafeId: string, sessionId: string) {
  await tx(async (t) => {
    const { session, table } = await lockSession(cafeId, sessionId, t);
    if (session.status !== 'active') return;
    await session.update({ status: 'checkout_requested' }, { transaction: t });
    await table.update({ status: 'payment_pending' }, { transaction: t });
  });
  await publish([...STAFF_ROOMS, `tsession:${sessionId}`], 'bill:requested', { sessionId });
}

const MOVABLE: SessionStatus[] = ['active', 'checkout_requested'];

async function moveChildren(fromSessionId: string, toSessionId: string, toTableId: string, t: Transaction) {
  const where = { tableSessionId: fromSessionId };
  const set = { tableSessionId: toSessionId, tableId: toTableId };
  await db().Orders.update(set, { where, transaction: t });
  await db().ServiceRequests.update(set, { where, transaction: t });
  await db().CustomerSessions.update(set, { where, transaction: t });
  await db().Discounts.update({ tableSessionId: toSessionId }, { where, transaction: t });
}

export async function transferSession(actor: Actor, sessionId: string, toTableId: string) {
  await tx(async (t) => {
    const source = await db().TableSessions.findOne({ where: { id: sessionId, cafeId: actor.cafeId }, transaction: t });
    if (!source) throw notFound('Table session');
    // Lock both tables in id order to avoid deadlocks between opposite transfers.
    for (const id of [source.tableId, toTableId].sort()) await db().CafeTables.findByPk(id, { transaction: t, lock: t.LOCK.UPDATE });
    await source.reload({ transaction: t, lock: t.LOCK.UPDATE });
    const target = await db().CafeTables.findOne({ where: { id: toTableId, cafeId: actor.cafeId }, transaction: t });
    if (!target || !target.isActive || target.status !== 'available') throw conflict('Choose an available table');
    if (!MOVABLE.includes(source.status as SessionStatus)) throw conflict('A bill that is being paid or has been paid cannot be moved', 'BILL_LOCKED');
    const fromTableId = source.tableId;
    await source.update({ tableId: toTableId }, { transaction: t });
    const where = { tableSessionId: sessionId };
    await db().Orders.update({ tableId: toTableId }, { where, transaction: t });
    await db().ServiceRequests.update({ tableId: toTableId }, { where, transaction: t });
    await db().CustomerSessions.update({ tableId: toTableId }, { where, transaction: t });
    await target.update({ status: source.status === 'active' ? 'occupied' : 'payment_pending' }, { transaction: t });
    await db().CafeTables.update({ status: 'available' }, { where: { id: fromTableId }, transaction: t });
    await audit(actor, 'table.transfer', 'table_session', sessionId, { fromTableId, toTableId }, t);
  });
  await publish([...ALL_INTERNAL, `tsession:${sessionId}`], 'table:updated', { tableId: toTableId });
}

export async function mergeSessions(actor: Actor, sourceId: string, targetId: string) {
  if (sourceId === targetId) throw conflict('Choose two different tables');
  await tx(async (t) => {
    const both = await db().TableSessions.findAll({ where: { id: [sourceId, targetId], cafeId: actor.cafeId }, transaction: t });
    if (both.length !== 2) throw notFound('Table session');
    for (const id of both.map((s) => s.tableId).sort()) await db().CafeTables.findByPk(id, { transaction: t, lock: t.LOCK.UPDATE });
    for (const s of both) await s.reload({ transaction: t, lock: t.LOCK.UPDATE });
    if (both.some((s) => !MOVABLE.includes(s.status as SessionStatus))) {
      throw conflict('Only unpaid bills that are not being paid can be merged', 'BILL_LOCKED');
    }
    const source = both.find((s) => s.id === sourceId)!;
    const target = both.find((s) => s.id === targetId)!;
    await moveChildren(sourceId, targetId, target.tableId, t);
    await source.update({ status: 'closed', closedAt: new Date(), mergedIntoId: targetId }, { transaction: t });
    await db().CafeTables.update({ status: 'available' }, { where: { id: source.tableId }, transaction: t });
    await audit(actor, 'table.merge', 'table_session', targetId, { sourceId }, t);
  });
  await publish([...ALL_INTERNAL, `tsession:${sourceId}`, `tsession:${targetId}`], 'table:updated', {});
}
