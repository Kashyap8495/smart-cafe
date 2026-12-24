import { db, type Transaction } from '@/database';

export async function audit(
  actor: { id: string; cafeId: string },
  action: string,
  entity: string,
  entityId: string | null,
  details: Record<string, unknown> = {},
  transaction?: Transaction,
) {
  await db().AuditLogs.create({ cafeId: actor.cafeId, userId: actor.id, action, entity, entityId, details }, { transaction });
}
