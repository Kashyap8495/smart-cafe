import { db, sql, tx, type Transaction } from '@/database';
import { AppError, conflict, forbidden, notFound } from '@/lib/errors';
import { computeBill } from '@/lib/pricing';
import { canTransitionItem, deriveOrderStatus, isDead, STATUS_LABEL, type ItemStatus, type OrderStatus } from '@/lib/status';
import { getCafe, openingStatus, type Cafe } from '@/modules/cafe/service';
import { consumeStock, releaseStock, reserveStock, alertLowStock } from '@/modules/inventory/service';
import { getMenu, unitPriceOf } from '@/modules/menu/service';
import { openSessionForTable } from '@/modules/tables/sessions';
import { audit } from '@/server/audit';
import { ALL_INTERNAL, notify, publish } from '@/server/events';

export interface OrderLineInput {
  menuItemId: string;
  variantId?: string | null;
  addonIds?: string[];
  quantity: number;
  instructions?: string;
}

export interface CreateOrderInput {
  tableId: string;
  items: OrderLineInput[];
  notes?: string;
  idempotencyKey: string;
  source: 'qr' | 'staff';
  userId?: string;
  guest?: { sessionId: string; tableSessionId: string | null; customerId: string; joinCode?: string };
}

/** Validates the selection against the live menu and returns server-side price snapshots. */
async function priceLines(cafe: Cafe, lines: OrderLineInput[]) {
  const menu = await getMenu(cafe);
  const items = new Map(menu.items.map((i) => [i.id, i]));
  const categories = new Map(menu.categories.map((c) => [c.id, c]));
  const meta = await db().MenuItems.findAll({ where: { id: lines.map((l) => l.menuItemId) } });
  const categoryRows = await db().Categories.findAll({ where: { cafeId: cafe.id } });

  return lines.map((line) => {
    const item = items.get(line.menuItemId);
    if (!item) throw new AppError('An item in your cart is no longer on the menu', 409, 'ITEM_UNAVAILABLE', { menuItemId: line.menuItemId });
    if (!item.available) throw new AppError(`${item.name} is currently unavailable`, 409, 'ITEM_UNAVAILABLE', { menuItemId: item.id });

    let variant = null;
    if (item.variants.length) {
      variant = item.variants.find((v) => v.id === line.variantId) ?? null;
      if (!variant) throw new AppError(`Choose a size for ${item.name}`, 422, 'VALIDATION_ERROR');
      if (!variant.isAvailable) throw new AppError(`${item.name} (${variant.name}) is unavailable`, 409, 'ITEM_UNAVAILABLE');
    } else if (line.variantId) {
      throw new AppError(`${item.name} has no size options`, 422, 'VALIDATION_ERROR');
    }

    const chosen = new Set(line.addonIds ?? []);
    if (chosen.size !== (line.addonIds ?? []).length) throw new AppError('The same add-on was selected twice', 422, 'VALIDATION_ERROR');
    const addons: { id: string; name: string; price: number }[] = [];
    for (const group of item.addonGroups) {
      const picked = group.addons.filter((a) => chosen.has(a.id));
      const max = group.selection === 'single' ? 1 : group.maxSelect;
      if (picked.length < group.minSelect) throw new AppError(`${item.name}: choose at least ${group.minSelect} from ${group.name}`, 422, 'VALIDATION_ERROR');
      if (picked.length > max) throw new AppError(`${item.name}: choose at most ${max} from ${group.name}`, 422, 'VALIDATION_ERROR');
      for (const a of picked) {
        if (!a.isAvailable) throw new AppError(`${a.name} is currently unavailable`, 409, 'ITEM_UNAVAILABLE');
        addons.push(a);
        chosen.delete(a.id);
      }
    }
    if (chosen.size) throw new AppError(`An add-on does not belong to ${item.name}`, 422, 'VALIDATION_ERROR');

    const addonsTotal = addons.reduce((n, a) => n + a.price, 0);
    const unitPrice = unitPriceOf(item, variant);
    const row = meta.find((r) => r.id === item.id)!;
    const category = categoryRows.find((c) => c.id === item.categoryId);
    return {
      menuItemId: item.id,
      variantId: variant?.id ?? null,
      categoryId: item.categoryId,
      kitchenSectionId: row.kitchenSectionId ?? category?.kitchenSectionId ?? null,
      name: item.name,
      variantName: variant?.name ?? null,
      categoryName: categories.get(item.categoryId)?.name ?? '',
      imageUrl: item.images[0]?.url ?? null,
      unitPrice,
      addonsTotal,
      quantity: line.quantity,
      lineTotal: (unitPrice + addonsTotal) * line.quantity,
      taxRateBps: item.taxRateBps,
      instructions: (line.instructions ?? '').trim(),
      prepMinutes: variant?.prepMinutes ?? item.prepMinutes,
      addons,
    };
  });
}

async function nextOrderNumber(cafeId: string, t: Transaction) {
  const [row] = await sql<{ n: number }>(
    `INSERT INTO order_counters (cafe_id, next_value) VALUES (:cafeId, 1002)
     ON CONFLICT (cafe_id) DO UPDATE SET next_value = order_counters.next_value + 1, updated_at = now()
     RETURNING next_value - 1 AS n`,
    { cafeId },
    t,
  );
  return row.n;
}

export async function createOrder(input: CreateOrderInput) {
  const cafe = await getCafe();
  if (input.source === 'qr') {
    const status = await openingStatus(cafe);
    if (!status.orderingEnabled) throw new AppError('Ordering is paused right now. Please ask our staff.', 409, 'ORDERING_DISABLED');
    if (!status.isOpen) throw new AppError('We are closed right now, so new orders cannot be placed.', 409, 'CAFE_CLOSED');
  }

  // A retry of an order that already succeeded must return it even if the menu has changed since.
  const duplicate = async (t?: Transaction) => {
    const [row] = await sql<{ id: string; orderNumber: number }>(
      `SELECT o.id, o.order_number AS "orderNumber" FROM orders o
       WHERE o.table_id = :tableId AND o.idempotency_key = :key
         AND COALESCE(o.customer_session_id::text, o.created_by::text) = :actor`,
      { tableId: input.tableId, key: input.idempotencyKey, actor: input.guest?.sessionId ?? input.userId },
      t,
    );
    return row;
  };
  const before = await duplicate();
  if (before) return { ...before, duplicate: true };

  const lines = await priceLines(cafe, input.items);
  const bill = computeBill({
    lines: lines.map((l, i) => ({ key: String(i), menuItemId: l.menuItemId, categoryId: l.categoryId, unitPrice: l.unitPrice + l.addonsTotal, quantity: l.quantity, taxRateBps: l.taxRateBps })),
    taxInclusive: cafe.settings.taxInclusive,
    rounding: 'none',
  });
  if (input.source === 'qr' && bill.subtotal < cafe.settings.minOrderAmount) {
    throw new AppError(`The minimum order is ₹${cafe.settings.minOrderAmount / 100}`, 422, 'MIN_ORDER');
  }

  const result = await tx(async (t) => {
    const table = await db().CafeTables.findOne({ where: { id: input.tableId, cafeId: cafe.id }, transaction: t, lock: t.LOCK.UPDATE });
    if (!table || !table.isActive || table.status === 'maintenance') throw new AppError('This table is not accepting orders', 409, 'TABLE_UNAVAILABLE');

    const again = await duplicate(t);
    if (again) return { ...again, duplicate: true, sessionId: '' };

    const session = await openSessionForTable(cafe, table, t, { userId: input.userId, guest: input.guest });
    if (session.status !== 'active') {
      throw conflict('The bill for this table is being settled, so new orders are paused. Please ask our staff to reopen it.', 'CHECKOUT_IN_PROGRESS');
    }

    const order = await db().Orders.create(
      {
        cafeId: cafe.id,
        orderNumber: await nextOrderNumber(cafe.id, t),
        tableId: table.id,
        tableSessionId: session.id,
        customerSessionId: input.guest?.sessionId ?? null,
        customerId: input.guest?.customerId ?? null,
        source: input.source,
        subtotal: bill.subtotal,
        taxTotal: bill.taxTotal,
        total: bill.total,
        notes: (input.notes ?? '').trim(),
        estimatedMinutes: Math.max(cafe.settings.defaultPrepMinutes ? 1 : 1, ...lines.map((l) => l.prepMinutes)),
        idempotencyKey: input.idempotencyKey,
        createdBy: input.userId ?? null,
      },
      { transaction: t },
    );

    for (const { addons, prepMinutes, ...line } of lines) {
      void prepMinutes;
      const item = await db().OrderItems.create({ orderId: order.id, ...line }, { transaction: t });
      if (addons.length) {
        await db().OrderItemAddons.bulkCreate(addons.map((a) => ({ orderItemId: item.id, addonId: a.id, name: a.name, price: a.price })), { transaction: t });
      }
      await db().OrderItemStatusHistory.create({ orderItemId: item.id, toStatus: 'placed', userId: input.userId ?? null }, { transaction: t });
    }
    await db().OrderStatusHistory.create({ orderId: order.id, toStatus: 'placed', userId: input.userId ?? null }, { transaction: t });
    await table.update({ status: 'occupied' }, { transaction: t });
    await notify(cafe.id, { roles: ['owner', 'manager', 'kitchen'] }, { type: 'order', title: `New order #${order.orderNumber}`, body: `${table.name} · ${lines.length} item(s)` }, t);
    return { id: order.id, orderNumber: order.orderNumber, duplicate: false, sessionId: session.id };
  });

  if (!result.duplicate) {
    await publish([...ALL_INTERNAL, `tsession:${result.sessionId}`], 'order:created', { orderId: result.id });
    await publish(ALL_INTERNAL, 'table:updated', { tableId: input.tableId });
  }
  return { id: result.id, orderNumber: result.orderNumber, duplicate: result.duplicate };
}

/** Recomputes the aggregate status, timestamps and totals of an order from its items. */
export async function refreshOrder(orderId: string, userId: string | null, t: Transaction, taxInclusive: boolean) {
  const order = await db().Orders.findByPk(orderId, { transaction: t, lock: t.LOCK.UPDATE });
  if (!order) throw notFound('Order');
  const items = await db().OrderItems.findAll({ where: { orderId }, transaction: t });
  const status = deriveOrderStatus(items.map((i) => i.status as ItemStatus));
  const bill = computeBill({
    lines: items
      .filter((i) => !isDead(i.status as ItemStatus))
      .map((i) => ({ key: i.id, menuItemId: i.menuItemId, categoryId: i.categoryId, unitPrice: i.unitPrice + i.addonsTotal, quantity: i.quantity, taxRateBps: i.taxRateBps, complimentary: i.isComplimentary })),
    taxInclusive,
    rounding: 'none',
  });
  const now = new Date();
  const stamp: Partial<Record<OrderStatus, 'acceptedAt' | 'preparingAt' | 'readyAt' | 'servedAt' | 'completedAt'>> = {
    accepted: 'acceptedAt',
    preparing: 'preparingAt',
    partially_ready: 'preparingAt',
    ready: 'readyAt',
    served: 'servedAt',
    completed: 'completedAt',
    partially_cancelled: 'completedAt',
  };
  const column = stamp[status];
  if (status !== order.status) {
    await db().OrderStatusHistory.create({ orderId, fromStatus: order.status, toStatus: status, userId }, { transaction: t });
  }
  await order.update(
    { status, subtotal: bill.subtotal - bill.discountTotal, taxTotal: bill.taxTotal, total: bill.total, ...(column && !order[column] ? { [column]: now } : {}) },
    { transaction: t },
  );
  return order;
}

interface Actor {
  id: string;
  cafeId: string;
}

/** Moves order items to a new status. Without `itemIds`, every item that can legally make the move does. */
export async function transitionItems(actor: Actor, orderId: string, to: ItemStatus, options: { itemIds?: string[]; reason?: string } = {}) {
  const cafe = await getCafe();
  if ((to === 'cancelled' || to === 'rejected') && !options.reason?.trim()) throw new AppError('A reason is required', 422, 'VALIDATION_ERROR');

  const outcome = await tx(async (t) => {
    const order = await db().Orders.findOne({ where: { id: orderId, cafeId: actor.cafeId }, transaction: t, lock: t.LOCK.UPDATE });
    if (!order) throw notFound('Order');
    const session = await db().TableSessions.findByPk(order.tableSessionId, { transaction: t });
    if ((to === 'cancelled' || to === 'rejected') && session && !['active', 'checkout_requested'].includes(session.status)) {
      throw conflict('This bill is locked for payment or already paid. Reopen the bill or record a refund instead.', 'BILL_LOCKED');
    }

    const items = await db().OrderItems.findAll({ where: { orderId }, order: [['id', 'ASC']], transaction: t, lock: t.LOCK.UPDATE });
    let targets = options.itemIds ? items.filter((i) => options.itemIds!.includes(i.id)) : items.filter((i) => canTransitionItem(i.status as ItemStatus, to));
    // Repeating an action that already happened is a no-op, so double taps do not raise errors.
    targets = targets.filter((i) => i.status !== to);
    if (!targets.length) {
      if (items.some((i) => i.status === to)) return { changed: [] as string[], order };
      throw conflict(`No item in this order can be marked ${STATUS_LABEL[to].toLowerCase()}`, 'INVALID_TRANSITION');
    }

    for (const item of targets) {
      const from = item.status as ItemStatus;
      if (!canTransitionItem(from, to)) throw conflict(`${item.name} cannot go from ${STATUS_LABEL[from]} to ${STATUS_LABEL[to]}`, 'INVALID_TRANSITION');
      if (to === 'accepted') await reserveStock({ id: cafe.id, allowNegativeStock: cafe.settings.allowNegativeStock }, item.id, t);
      if (to === 'preparing') await consumeStock(cafe.id, item.id, actor.id, t);
      if (to === 'cancelled' || to === 'rejected') await releaseStock(cafe.id, item.id, options.reason!, actor.id, t);
      const now = new Date();
      // A served item on an already-paid table is finished.
      const next: ItemStatus = to === 'served' && session && ['paid', 'cleaning', 'closed'].includes(session.status) ? 'completed' : to;
      await db().OrderItems.update(
        {
          status: next,
          ...(to === 'preparing' ? { preparingAt: now } : {}),
          ...(to === 'ready' ? { readyAt: now } : {}),
          ...(to === 'served' ? { servedAt: now, servedBy: actor.id } : {}),
          ...(to === 'cancelled' || to === 'rejected' ? { cancelReason: options.reason!.trim() } : {}),
        },
        { where: { id: item.id }, transaction: t },
      );
      await db().OrderItemStatusHistory.create({ orderItemId: item.id, fromStatus: from, toStatus: next, userId: actor.id, note: options.reason ?? null }, { transaction: t });
    }

    const updated = await refreshOrder(orderId, actor.id, t, cafe.settings.taxInclusive);
    if (to === 'rejected') await updated.update({ rejectionReason: options.reason! }, { transaction: t });
    if (to === 'cancelled' || to === 'rejected') {
      await audit(actor, `order.${to}`, 'order', orderId, { items: targets.map((i) => i.name), reason: options.reason }, t);
      await notify(cafe.id, { roles: ['owner', 'manager'] }, { type: 'order_cancelled', title: `Order #${order.orderNumber} ${to}`, body: options.reason! }, t);
    }
    if (to === 'ready') {
      const assigned = await db().TableAssignments.findAll({ where: { tableId: order.tableId }, transaction: t });
      const table = await db().CafeTables.findByPk(order.tableId, { transaction: t });
      await notify(
        cafe.id,
        assigned.length ? { userIds: assigned.map((a) => a.userId) } : { roles: ['staff'] },
        { type: 'ready', title: `Food ready for ${table?.name}`, body: targets.map((i) => `${i.quantity}× ${i.name}`).join(', '), link: '/staff' },
        t,
      );
    }
    return { changed: targets.map((i) => i.id), order: updated };
  });

  if (outcome.changed.length) {
    const event: Record<string, string> = { accepted: 'order:accepted', preparing: 'order:item:preparing', ready: 'order:item:ready', served: 'order:item:served', cancelled: 'order:cancelled', rejected: 'order:cancelled' };
    const sectionRooms = await db().OrderItems.findAll({ where: { id: outcome.changed } });
    await publish(
      [...ALL_INTERNAL, `tsession:${outcome.order.tableSessionId}`, ...sectionRooms.flatMap((i) => (i.kitchenSectionId ? [`section:${i.kitchenSectionId}`] : []))],
      event[to] ?? 'order:updated',
      { orderId },
    );
    if (to === 'accepted') await alertLowStock(cafe.id, outcome.changed);
  }
  return { id: orderId, status: outcome.order.status, changed: outcome.changed.length };
}

export async function updateOrder(actor: Actor, orderId: string, patch: { priority?: boolean; estimatedMinutes?: number }) {
  const order = await db().Orders.findOne({ where: { id: orderId, cafeId: actor.cafeId } });
  if (!order) throw notFound('Order');
  await order.update(patch);
  await publish([...ALL_INTERNAL, `tsession:${order.tableSessionId}`], 'order:updated', { orderId });
  return { id: orderId };
}

/** Quantity changes and complimentary flags; quantity can only change before the kitchen accepts. */
export async function modifyItem(actor: Actor, orderId: string, itemId: string, patch: { quantity?: number; complimentary?: boolean; canDiscount: boolean }) {
  const cafe = await getCafe();
  if (patch.complimentary !== undefined && !patch.canDiscount) throw forbidden('You cannot mark items as complimentary');
  const sessionId = await tx(async (t) => {
    const order = await db().Orders.findOne({ where: { id: orderId, cafeId: actor.cafeId }, transaction: t, lock: t.LOCK.UPDATE });
    const item = await db().OrderItems.findOne({ where: { id: itemId, orderId }, transaction: t, lock: t.LOCK.UPDATE });
    if (!order || !item) throw notFound('Order item');
    const session = await db().TableSessions.findByPk(order.tableSessionId, { transaction: t });
    if (!session || !['active', 'checkout_requested'].includes(session.status)) throw conflict('This bill can no longer be changed', 'BILL_LOCKED');
    if (isDead(item.status as ItemStatus)) throw conflict('This item was cancelled');
    if (patch.quantity !== undefined) {
      if (item.status !== 'placed') throw conflict('Quantity can only be changed before the kitchen accepts the item');
      await item.update({ quantity: patch.quantity, lineTotal: (item.unitPrice + item.addonsTotal) * patch.quantity }, { transaction: t });
    }
    if (patch.complimentary !== undefined) await item.update({ isComplimentary: patch.complimentary }, { transaction: t });
    await refreshOrder(orderId, actor.id, t, cafe.settings.taxInclusive);
    await audit(actor, 'order.item.modify', 'order_item', itemId, { quantity: patch.quantity, complimentary: patch.complimentary }, t);
    return session.id;
  });
  await publish([...ALL_INTERNAL, `tsession:${sessionId}`], 'order:updated', { orderId });
  return { id: orderId };
}

/** Flags orders that passed the delay threshold; called from board and dashboard reads. */
export async function flagDelayedOrders(cafe: Cafe) {
  const late = await sql<{ id: string; orderNumber: number }>(
    `UPDATE orders SET delayed_notified_at = now()
     WHERE cafe_id = :cafeId AND delayed_notified_at IS NULL AND status IN ('placed','accepted','preparing','partially_ready')
       AND created_at < now() - make_interval(mins => :minutes) AND created_at > now() - interval '1 day'
     RETURNING id, order_number AS "orderNumber"`,
    { cafeId: cafe.id, minutes: cafe.settings.delayedOrderMinutes },
  );
  for (const o of late) await notify(cafe.id, { roles: ['owner', 'manager'] }, { type: 'delayed', title: `Order #${o.orderNumber} is delayed`, link: '/admin/orders' });
}
