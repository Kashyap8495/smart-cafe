import { sql } from '@/database';

export interface OrderItemView {
  id: string;
  name: string;
  variantName: string | null;
  quantity: number;
  status: string;
  instructions: string;
  kitchenSectionId: string | null;
  isComplimentary: boolean;
  cancelReason: string | null;
  unitPrice?: number;
  lineTotal?: number;
  imageUrl: string | null;
  addons: { name: string; price?: number }[];
}

export interface OrderView {
  id: string;
  orderNumber: number;
  status: string;
  source: 'qr' | 'staff';
  priority: boolean;
  notes: string;
  estimatedMinutes: number;
  createdAt: string;
  tableId: string;
  tableName: string;
  tableSessionId: string;
  sessionStatus: string;
  mine?: boolean;
  total?: number;
  customerName?: string | null;
  customerMobile?: string | null;
  paymentStatus?: string;
  items: OrderItemView[];
}

export interface OrderFilters {
  cafeId: string;
  ids?: string[];
  sessionId?: string;
  statuses?: string[];
  tableId?: string;
  staffId?: string;
  from?: string;
  to?: string;
  timezone?: string;
  search?: string;
  paymentStatus?: 'paid' | 'unpaid';
  openSessionsOnly?: boolean;
  sectionId?: string;
  limit?: number;
  offset?: number;
  oldestFirst?: boolean;
}

/** `kitchen` views carry no prices and no customer details; `guest` views carry no customer details. */
export async function listOrders(filters: OrderFilters, audience: 'manage' | 'service' | 'kitchen' | 'guest', guestId?: string) {
  const where = ['o.cafe_id = :cafeId'];
  if (filters.ids) where.push('o.id::text IN (:ids)');
  if (filters.sessionId) where.push('o.table_session_id = :sessionId');
  if (filters.statuses?.length) where.push('o.status IN (:statuses)');
  if (filters.tableId) where.push('o.table_id = :tableId');
  if (filters.from) where.push('o.created_at >= (CAST(:from AS date)::timestamp AT TIME ZONE :timezone)');
  if (filters.to) where.push("o.created_at < ((CAST(:to AS date) + 1)::timestamp AT TIME ZONE :timezone)");
  if (filters.search) where.push("(o.order_number::text ILIKE :search OR t.name ILIKE :search OR EXISTS (SELECT 1 FROM order_items si WHERE si.order_id = o.id AND si.name ILIKE :search))");
  if (filters.staffId) where.push('(o.created_by = :staffId OR EXISTS (SELECT 1 FROM order_items si WHERE si.order_id = o.id AND si.served_by = :staffId))');
  if (filters.paymentStatus) where.push(`${filters.paymentStatus === 'paid' ? '' : 'NOT '}(s.status IN ('paid','cleaning','closed') AND s.merged_into_id IS NULL)`);
  if (filters.openSessionsOnly) where.push("s.status <> 'closed'");
  if (filters.sectionId) where.push('EXISTS (SELECT 1 FROM order_items si WHERE si.order_id = o.id AND si.kitchen_section_id = :sectionId)');

  const money = audience !== 'kitchen';
  const rows = await sql<OrderView & { fullCount: number; guestSessionId: string | null }>(
    `SELECT o.id, o.order_number AS "orderNumber", o.status, o.source, o.priority, o.notes, o.estimated_minutes AS "estimatedMinutes",
       o.created_at AS "createdAt", o.table_id AS "tableId", t.name AS "tableName", o.table_session_id AS "tableSessionId",
       s.status AS "sessionStatus", o.customer_session_id AS "guestSessionId", COUNT(*) OVER()::int AS "fullCount"
       ${money ? ', o.total' : ''}
       ${audience === 'manage' || audience === 'service' ? `, c.name AS "customerName", c.mobile AS "customerMobile",
         CASE WHEN s.status IN ('paid','cleaning','closed') THEN 'paid' ELSE 'unpaid' END AS "paymentStatus"` : ''},
       (SELECT json_agg(json_build_object(
            'id', i.id, 'name', i.name, 'variantName', i.variant_name, 'quantity', i.quantity, 'status', i.status,
            'instructions', i.instructions, 'kitchenSectionId', i.kitchen_section_id, 'isComplimentary', i.is_complimentary,
            'cancelReason', i.cancel_reason, 'imageUrl', i.image_url,
            ${money ? "'unitPrice', i.unit_price + i.addons_total, 'lineTotal', i.line_total," : ''}
            'addons', COALESCE((SELECT json_agg(json_build_object('name', a.name ${money ? ", 'price', a.price" : ''})) FROM order_item_addons a WHERE a.order_item_id = i.id), '[]'::json)
          ) ORDER BY i.created_at, i.id)
        FROM order_items i WHERE i.order_id = o.id) AS items
     FROM orders o
     JOIN cafe_tables t ON t.id = o.table_id
     JOIN table_sessions s ON s.id = o.table_session_id
     LEFT JOIN customers c ON c.id = o.customer_id
     WHERE ${where.join(' AND ')}
     ORDER BY ${filters.oldestFirst ? 'o.priority DESC, o.created_at ASC' : 'o.created_at DESC'}
     LIMIT :limit OFFSET :offset`,
    {
      ...filters,
      ids: filters.ids?.length ? filters.ids : [''],
      search: filters.search ? `%${filters.search}%` : null,
      timezone: filters.timezone ?? 'Asia/Kolkata',
      limit: filters.limit ?? 50,
      offset: filters.offset ?? 0,
    },
  );
  const total = rows[0]?.fullCount ?? 0;
  return {
    total,
    rows: rows.map(({ fullCount, guestSessionId, ...o }) => {
      void fullCount;
      return audience === 'guest' ? { ...o, mine: guestSessionId === guestId } : o;
    }) as OrderView[],
  };
}
