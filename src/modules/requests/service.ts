import { db, sql, tx } from '@/database';
import { AppError, conflict, notFound } from '@/lib/errors';
import { REQUEST_LABEL } from '@/lib/status';
import { getCafe } from '@/modules/cafe/service';
import type { Guest } from '@/server/auth';
import { notify, publish, STAFF_ROOMS } from '@/server/events';

export async function createServiceRequest(guest: Guest, input: { type: string; note?: string; joinCode?: string }) {
  const cafe = await getCafe();
  if (cafe.settings.requireSessionActivation && !guest.tableSessionId) {
    throw new AppError('Enter your table code first', 403, 'ACTIVATION_REQUIRED');
  }
  const request = await tx(async (t) => {
    const table = (await db().CafeTables.findByPk(guest.tableId, { transaction: t, lock: t.LOCK.UPDATE }))!;
    const [recent] = await sql(
      `SELECT 1 AS x FROM service_requests WHERE table_id = :tableId AND type = :type AND status <> 'cancelled'
       AND (status <> 'completed' AND created_at > now() - interval '30 minutes' OR created_at > now() - make_interval(secs => :cooldown)) LIMIT 1`,
      { tableId: table.id, type: input.type, cooldown: cafe.settings.requestCooldownSeconds },
      t,
    );
    if (recent) throw conflict('We have already received that request. Someone will be with you shortly.', 'DUPLICATE_REQUEST');
    const assigned = await db().TableAssignments.findAll({ where: { tableId: table.id }, transaction: t });
    const created = await db().ServiceRequests.create(
      { cafeId: cafe.id, tableId: table.id, tableSessionId: guest.tableSessionId, customerSessionId: guest.id, type: input.type, note: input.note ?? '', assignedTo: assigned[0]?.userId ?? null },
      { transaction: t },
    );
    await notify(
      cafe.id,
      { roles: assigned.length ? ['owner'] : ['owner', 'staff'], userIds: assigned.map((a) => a.userId) },
      { type: 'request', title: `${table.name}: ${REQUEST_LABEL[input.type]}`, body: input.note ?? '', link: '/staff' },
      t,
    );
    return created;
  });
  await publish(STAFF_ROOMS, 'service:requested', { requestId: request.id });
  return { id: request.id, status: request.status };
}

const FLOW: Record<string, string[]> = {
  pending: ['acknowledged', 'in_progress', 'completed', 'cancelled'],
  acknowledged: ['in_progress', 'completed', 'cancelled'],
  in_progress: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
};

export async function updateServiceRequest(actor: { id: string; cafeId: string }, id: string, status: string) {
  const request = await tx(async (t) => {
    const r = await db().ServiceRequests.findOne({ where: { id, cafeId: actor.cafeId }, transaction: t, lock: t.LOCK.UPDATE });
    if (!r) throw notFound('Request');
    if (r.status === status) return r;
    if (!FLOW[r.status].includes(status)) throw conflict(`This request is already ${r.status}`);
    await r.update(
      { status, assignedTo: actor.id, acknowledgedAt: r.acknowledgedAt ?? new Date(), ...(status === 'completed' ? { completedAt: new Date(), completedBy: actor.id } : {}) },
      { transaction: t },
    );
    return r;
  });
  await publish([...STAFF_ROOMS, ...(request.customerSessionId ? [`guest:${request.customerSessionId}`] : [])], 'service:updated', { requestId: id });
}

export function listServiceRequests(cafeId: string, scope: 'open' | 'history') {
  return sql(
    `SELECT r.id, r.type, r.note, r.status, r.created_at AS "createdAt", r.completed_at AS "completedAt",
       t.name AS "tableName", r.table_id AS "tableId", u.name AS "assignedName"
     FROM service_requests r JOIN cafe_tables t ON t.id = r.table_id LEFT JOIN users u ON u.id = r.assigned_to
     WHERE r.cafe_id = :cafeId AND r.status ${scope === 'open' ? 'IN' : 'NOT IN'} ('pending','acknowledged','in_progress')
     ORDER BY r.created_at ${scope === 'open' ? 'ASC' : 'DESC'} LIMIT 100`,
    { cafeId },
  );
}
