import { db, sql, tx, type Transaction } from '@/database';
import { AppError, notFound } from '@/lib/errors';
import { audit } from '@/server/audit';
import { notify, publish, STAFF_ROOMS } from '@/server/events';

interface Actor {
  id: string;
  cafeId: string;
}

/** Ingredient quantities needed for one order line (item or variant recipe, plus add-on recipes). */
async function requirements(orderItemId: string, t: Transaction) {
  return sql<{ ingredientId: string; quantity: number }>(
    `WITH line AS (SELECT menu_item_id, variant_id, quantity FROM order_items WHERE id = :orderItemId)
     SELECT ingredient_id AS "ingredientId", SUM(qty) AS quantity FROM (
       SELECT r.ingredient_id, r.quantity * l.quantity AS qty FROM line l
       JOIN recipe_items r ON r.menu_item_id = l.menu_item_id
        AND r.variant_id IS NOT DISTINCT FROM
            (CASE WHEN EXISTS (SELECT 1 FROM recipe_items v WHERE v.menu_item_id = l.menu_item_id AND v.variant_id = l.variant_id)
                  THEN l.variant_id END)
       UNION ALL
       SELECT r.ingredient_id, r.quantity * l.quantity FROM line l
       JOIN order_item_addons a ON a.order_item_id = :orderItemId
       JOIN recipe_items r ON r.addon_id = a.addon_id
     ) x GROUP BY ingredient_id ORDER BY ingredient_id`,
    { orderItemId },
    t,
  );
}

const expiredQuantity = async (ingredientId: string, t: Transaction) => {
  const [row] = await sql<{ q: number }>(
    `SELECT COALESCE(SUM(quantity_remaining), 0) AS q FROM stock_batches WHERE ingredient_id = :ingredientId AND expiry_date < CURRENT_DATE`,
    { ingredientId },
    t,
  );
  return row.q;
};

const bump = (ingredientId: string, onHand: number, reserved: number, t: Transaction) =>
  sql(
    `UPDATE ingredients SET quantity_on_hand = quantity_on_hand + :onHand,
       quantity_reserved = GREATEST(0, quantity_reserved + :reserved), updated_at = now() WHERE id = :ingredientId RETURNING id`,
    { ingredientId, onHand, reserved },
    t,
  );

/** Takes from non-expired batches, earliest expiry first. */
async function drawBatches(ingredientId: string, quantity: number, t: Transaction, includeExpired = false) {
  const batches = await sql<{ id: string; remaining: number }>(
    `SELECT id, quantity_remaining AS remaining FROM stock_batches
     WHERE ingredient_id = :ingredientId AND quantity_remaining > 0 ${includeExpired ? '' : 'AND (expiry_date IS NULL OR expiry_date >= CURRENT_DATE)'}
     ORDER BY expiry_date NULLS LAST, created_at FOR UPDATE`,
    { ingredientId },
    t,
  );
  let left = quantity;
  for (const b of batches) {
    if (left <= 0) break;
    const take = Math.min(left, b.remaining);
    await sql(`UPDATE stock_batches SET quantity_remaining = quantity_remaining - :take, updated_at = now() WHERE id = :id RETURNING id`, { id: b.id, take }, t);
    left -= take;
  }
}

export async function reserveStock(cafe: { id: string; allowNegativeStock: boolean }, orderItemId: string, t: Transaction) {
  const item = await db().OrderItems.findByPk(orderItemId, { transaction: t });
  if (!item || item.stockState !== 'none') return;
  for (const need of await requirements(orderItemId, t)) {
    const ing = await db().Ingredients.findByPk(need.ingredientId, { transaction: t, lock: t.LOCK.UPDATE });
    if (!ing || !ing.isActive) continue;
    const free = ing.quantityOnHand - ing.quantityReserved - (await expiredQuantity(ing.id, t));
    if (free < need.quantity && !cafe.allowNegativeStock) {
      throw new AppError(`Not enough ${ing.name} in stock to prepare ${item.name}`, 409, 'INSUFFICIENT_STOCK');
    }
    await db().StockReservations.create({ orderItemId, ingredientId: ing.id, quantity: need.quantity }, { transaction: t });
    await bump(ing.id, 0, need.quantity, t);
  }
  await item.update({ stockState: 'reserved' }, { transaction: t });
}

export async function consumeStock(cafeId: string, orderItemId: string, userId: string | null, t: Transaction) {
  const item = await db().OrderItems.findByPk(orderItemId, { transaction: t });
  if (!item || item.stockState !== 'reserved') return;
  const reservations = await db().StockReservations.findAll({ where: { orderItemId, status: 'reserved' }, order: [['ingredientId', 'ASC']], transaction: t });
  for (const r of reservations) {
    const ing = await db().Ingredients.findByPk(r.ingredientId, { transaction: t, lock: t.LOCK.UPDATE });
    if (!ing) continue;
    await bump(ing.id, -r.quantity, -r.quantity, t);
    await drawBatches(ing.id, r.quantity, t);
    await db().InventoryMovements.create(
      { cafeId, ingredientId: ing.id, type: 'consumption', quantity: -r.quantity, value: Math.round(r.quantity * ing.costPerUnit), orderItemId, userId },
      { transaction: t },
    );
    await r.update({ status: 'consumed' }, { transaction: t });
  }
  await item.update({ stockState: 'consumed' }, { transaction: t });
}

/**
 * Cancellation: reserved stock is released. Stock already consumed stays deducted and is reclassified as
 * wastage so it appears in the wastage report without being deducted twice.
 */
export async function releaseStock(cafeId: string, orderItemId: string, reason: string, userId: string | null, t: Transaction) {
  const item = await db().OrderItems.findByPk(orderItemId, { transaction: t });
  if (!item) return;
  if (item.stockState === 'reserved') {
    const reservations = await db().StockReservations.findAll({ where: { orderItemId, status: 'reserved' }, transaction: t });
    for (const r of reservations) {
      await bump(r.ingredientId, 0, -r.quantity, t);
      await r.update({ status: 'released' }, { transaction: t });
    }
    await item.update({ stockState: 'released' }, { transaction: t });
  } else if (item.stockState === 'consumed') {
    const used = await db().InventoryMovements.findAll({ where: { orderItemId, type: 'consumption' }, transaction: t });
    for (const m of used) {
      await db().WastageRecords.create(
        { cafeId, ingredientId: m.ingredientId, quantity: -m.quantity, reason: `Cancelled after preparation: ${reason}`, cost: m.value, orderItemId, userId },
        { transaction: t },
      );
    }
    await item.update({ stockState: 'wasted' }, { transaction: t });
  }
}

export async function purchaseStock(
  actor: Actor,
  input: { supplierId?: string | null; reference: string; purchasedOn: string; paymentMethod: string; lines: { ingredientId: string; quantity: number; totalCost: number; expiryDate?: string | null }[] },
) {
  return tx(async (t) => {
    const m = db();
    const purchase = await m.StockPurchases.create(
      { cafeId: actor.cafeId, supplierId: input.supplierId ?? null, reference: input.reference, purchasedOn: input.purchasedOn, paymentMethod: input.paymentMethod, totalCost: input.lines.reduce((n, l) => n + l.totalCost, 0), createdBy: actor.id },
      { transaction: t },
    );
    for (const line of input.lines) {
      const ing = await m.Ingredients.findOne({ where: { id: line.ingredientId, cafeId: actor.cafeId }, transaction: t, lock: t.LOCK.UPDATE });
      if (!ing) throw notFound('Ingredient');
      const unitCost = line.totalCost / line.quantity;
      const held = Math.max(0, ing.quantityOnHand);
      const average = (held * ing.costPerUnit + line.totalCost) / (held + line.quantity);
      const pi = await m.StockPurchaseItems.create({ purchaseId: purchase.id, ...line, expiryDate: line.expiryDate ?? null }, { transaction: t });
      await m.StockBatches.create({ ingredientId: ing.id, purchaseItemId: pi.id, quantityRemaining: line.quantity, expiryDate: line.expiryDate ?? null, costPerUnit: Number(unitCost.toFixed(4)) }, { transaction: t });
      await bump(ing.id, line.quantity, 0, t);
      await ing.update({ costPerUnit: Number(average.toFixed(4)) }, { transaction: t });
      await m.InventoryMovements.create({ cafeId: actor.cafeId, ingredientId: ing.id, type: 'purchase', quantity: line.quantity, value: line.totalCost, userId: actor.id, note: input.reference }, { transaction: t });
    }
    await audit(actor, 'inventory.purchase', 'stock_purchase', purchase.id, { total: purchase.totalCost }, t);
    return purchase;
  });
}

export type StockOperation = 'adjustment' | 'wastage' | 'expired' | 'return';

/** `quantity` is signed for adjustments and a positive amount removed for the other operations. */
export async function stockOperation(actor: Actor, allowNegative: boolean, input: { ingredientId: string; type: StockOperation; quantity: number; reason: string }) {
  await tx(async (t) => {
    const m = db();
    const ing = await m.Ingredients.findOne({ where: { id: input.ingredientId, cafeId: actor.cafeId }, transaction: t, lock: t.LOCK.UPDATE });
    if (!ing) throw notFound('Ingredient');
    const expired = await expiredQuantity(ing.id, t);
    let delta = input.type === 'adjustment' ? input.quantity : -Math.abs(input.quantity);
    if (input.type === 'expired') delta = -Math.min(Math.abs(input.quantity), expired);
    if (delta === 0) throw new AppError(input.type === 'expired' ? 'There is no expired stock to write off' : 'Quantity cannot be zero');
    if (!allowNegative && ing.quantityOnHand + delta < ing.quantityReserved) {
      throw new AppError(`Only ${ing.quantityOnHand - ing.quantityReserved} ${ing.unit} is free; the rest is reserved for open orders`, 409, 'INSUFFICIENT_STOCK');
    }
    await bump(ing.id, delta, 0, t);
    const value = Math.round(Math.abs(delta) * ing.costPerUnit);
    if (delta > 0) {
      await m.StockBatches.create({ ingredientId: ing.id, quantityRemaining: delta, costPerUnit: ing.costPerUnit }, { transaction: t });
    } else if (input.type === 'expired') {
      let left = -delta;
      const batches = await m.StockBatches.findAll({ where: { ingredientId: ing.id }, transaction: t, order: [['expiryDate', 'ASC']] });
      const today = new Date().toISOString().slice(0, 10);
      for (const b of batches) {
        if (left <= 0 || !b.expiryDate || b.expiryDate >= today) continue;
        const take = Math.min(left, b.quantityRemaining);
        await b.update({ quantityRemaining: b.quantityRemaining - take }, { transaction: t });
        left -= take;
      }
    } else {
      await drawBatches(ing.id, -delta, t, true);
    }
    if (input.type === 'adjustment') {
      await m.StockAdjustments.create({ cafeId: actor.cafeId, ingredientId: ing.id, delta, reason: input.reason, userId: actor.id }, { transaction: t });
    }
    if (input.type === 'wastage' || input.type === 'expired') {
      await m.WastageRecords.create({ cafeId: actor.cafeId, ingredientId: ing.id, quantity: -delta, reason: input.reason, cost: value, userId: actor.id }, { transaction: t });
    }
    await m.InventoryMovements.create({ cafeId: actor.cafeId, ingredientId: ing.id, type: input.type, quantity: delta, value, note: input.reason, userId: actor.id }, { transaction: t });
    await audit(actor, `inventory.${input.type}`, 'ingredient', ing.id, { delta, reason: input.reason }, t);
  });
}

export async function stockAlerts(cafeId: string) {
  return sql<{ id: string; name: string; unit: string; available: number; minStock: number; expiryDate: string | null; kind: 'out' | 'low' | 'expired' | 'expiring' }>(
    `WITH b AS (
       SELECT ingredient_id,
         SUM(quantity_remaining) FILTER (WHERE expiry_date < CURRENT_DATE) AS expired,
         MIN(expiry_date) FILTER (WHERE quantity_remaining > 0) AS next_expiry
       FROM stock_batches GROUP BY ingredient_id
     ), s AS (
       SELECT i.id, i.name, i.unit, i.min_stock, b.next_expiry, COALESCE(b.expired, 0) AS expired,
         i.quantity_on_hand - i.quantity_reserved - COALESCE(b.expired, 0) AS available
       FROM ingredients i LEFT JOIN b ON b.ingredient_id = i.id WHERE i.cafe_id = :cafeId AND i.is_active
     )
     SELECT id, name, unit, available, min_stock AS "minStock", next_expiry AS "expiryDate",
       CASE WHEN expired > 0 THEN 'expired' WHEN available <= 0 THEN 'out' WHEN available <= min_stock THEN 'low' ELSE 'expiring' END AS kind
     FROM s WHERE expired > 0 OR available <= min_stock OR next_expiry < CURRENT_DATE + 7
     ORDER BY kind, name`,
    { cafeId },
  );
}

export async function alertLowStock(cafeId: string, orderItemIds: string[]) {
  if (!orderItemIds.length) return;
  const low = await sql<{ name: string }>(
    `SELECT DISTINCT i.name FROM stock_reservations r JOIN ingredients i ON i.id = r.ingredient_id
     WHERE r.order_item_id IN (:ids) AND i.quantity_on_hand - i.quantity_reserved <= i.min_stock
       AND NOT EXISTS (SELECT 1 FROM notifications n WHERE n.type = 'low_stock' AND n.body LIKE '%' || i.name || '%' AND n.created_at > now() - interval '12 hours')`,
    { ids: orderItemIds },
  );
  if (!low.length) return;
  await notify(cafeId, { roles: ['owner', 'manager'] }, { type: 'low_stock', title: 'Low stock', body: low.map((l) => l.name).join(', '), link: '/admin/inventory' });
  await publish(STAFF_ROOMS, 'inventory:low-stock');
}
