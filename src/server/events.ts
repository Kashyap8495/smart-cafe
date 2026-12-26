import { invalidate } from '@/lib/ttl-cache';
import { env } from '@/config/env';
import { db, sql, type Transaction } from '@/database';
import type { RoleKey } from '@/constants/permissions';

/** Publishes to the realtime server. Call only after the database transaction has committed. */
export async function publish(rooms: string[], event: string, data: Record<string, unknown> = {}) {
  // Staff changed the menu or settings: drop cached copies on this instance so they see it immediately.
  if (event === 'menu:updated') invalidate();
  // A realtime URL that is this site itself means no realtime server exists; do not call ourselves.
  if (new URL(env().SOCKET_INTERNAL_URL).origin === new URL(env().NEXT_PUBLIC_APP_URL).origin) return;
  try {
    await fetch(`${env().SOCKET_INTERNAL_URL}/publish`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-internal-secret': env().SOCKET_INTERNAL_SECRET },
      body: JSON.stringify({ rooms, event, data }),
      signal: AbortSignal.timeout(800),
    });
  } catch {
    // Clients fall back to polling when the realtime service is unavailable.
  }
}

export const STAFF_ROOMS = ['role:owner', 'role:manager', 'role:staff'];
export const ALL_INTERNAL = [...STAFF_ROOMS, 'role:kitchen'];

/** Persists a notification for each recipient and pushes it to their socket room. */
export async function notify(
  cafeId: string,
  target: { roles?: RoleKey[]; userIds?: string[] },
  note: { type: string; title: string; body?: string; link?: string },
  transaction?: Transaction,
) {
  const users = await sql<{ id: string }>(
    `SELECT u.id FROM users u JOIN roles r ON r.id = u.role_id
     WHERE u.cafe_id = :cafeId AND u.is_active AND u.deleted_at IS NULL AND (r.key IN (:roles) OR u.id::text IN (:userIds))`,
    { cafeId, roles: target.roles?.length ? target.roles : [''], userIds: target.userIds?.length ? target.userIds : [''] },
    transaction,
  );
  if (!users.length) return;
  await db().Notifications.bulkCreate(
    users.map((u) => ({ cafeId, userId: u.id, body: '', ...note })),
    { transaction },
  );
  const send = () => void publish(users.map((u) => `user:${u.id}`), 'notification:new', { title: note.title, type: note.type });
  if (transaction) transaction.afterCommit(send);
  else send();
}
