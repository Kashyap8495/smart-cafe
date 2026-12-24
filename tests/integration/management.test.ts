import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client } from '../helpers/client';
import { startServers, TEST_PASSWORD } from '../helpers/server';

const APP = 'http://localhost:3101';
/* eslint-disable @typescript-eslint/no-explicit-any -- API responses are asserted field by field */
type Any = any;

let server: Awaited<ReturnType<typeof startServers>>;
let db: pg.Client;
let owner: Client;
let menu: Any;

async function newTable() {
  const { rows } = await owner.ok<Any>('GET', '/admin/r/tables?pageSize=500');
  const number = Math.max(...rows.map((t: Any) => t.number)) + 1;
  const { id } = await owner.ok<Any>('POST', '/admin/r/tables', { number, name: `Test table ${number}`, capacity: 4 });
  return (await owner.ok<Any>('GET', '/admin/r/tables?pageSize=500')).rows.find((t: Any) => t.id === id) as { id: string; qrToken: string };
}
const item = () => menu.items.find((i: Any) => i.available && !i.variants.length && i.addonGroups.every((g: Any) => g.minSelect === 0));
const sessionOf = async (tableId: string) => (await db.query("SELECT id FROM table_sessions WHERE table_id = $1 AND status <> 'closed'", [tableId])).rows[0]?.id as string;
const staffOrder = async (tableId: string, menuItemId = item().id) =>
  owner.ok<Any>('POST', '/orders', { tableId, items: [{ menuItemId, quantity: 1 }], idempotencyKey: randomUUID() });

beforeAll(async () => {
  server = await startServers(3101, 4001);
  db = new pg.Client({ connectionString: server.env.DATABASE_URL });
  await db.connect();
  owner = new Client(APP);
  await owner.ok('POST', '/auth/login', { email: 'owner@dailybrew.example', password: TEST_PASSWORD });
  await owner.ok('PATCH', '/settings', { requireSessionActivation: false });
  menu = await owner.ok('GET', '/public/menu');
}, 240_000);

afterAll(async () => {
  await db?.end();
  server?.stop();
});

describe('tables', () => {
  it('downloads QR codes and invalidates the old code when regenerated', async () => {
    const table = await newTable();
    const png = await owner.raw(`/api/v1/tables/${table.id}/qr`);
    expect(png.headers.get('content-type')).toBe('image/png');
    for (const path of [`/api/v1/tables/${table.id}/qr-pdf`, '/api/v1/table-qr-sheet']) {
      expect((await owner.raw(path)).headers.get('content-type')).toBe('application/pdf');
    }
    const g = new Client(APP);
    await g.ok('POST', '/public/session', { token: table.qrToken });
    await owner.ok('POST', `/tables/${table.id}/regenerate-qr`);
    expect((await new Client(APP).call('POST', '/public/session', { token: table.qrToken })).status).toBe(404);
    expect((await g.call('GET', '/guest/requests')).status).toBe(401);
  });

  it('transfers a session to a free table and merges two bills', async () => {
    const [a, b, c] = [await newTable(), await newTable(), await newTable()];
    await staffOrder(a.id);
    const first = await sessionOf(a.id);
    await owner.ok('POST', `/sessions/${first}/transfer`, { tableId: b.id });
    expect(await sessionOf(a.id)).toBeUndefined();
    expect(await sessionOf(b.id)).toBe(first);

    await staffOrder(c.id);
    await owner.ok('POST', `/sessions/${await sessionOf(c.id)}/merge`, { targetSessionId: first });
    expect(await sessionOf(c.id)).toBeUndefined();
    expect((await owner.ok<Any>('GET', `/sessions/${first}/bill`)).lines).toHaveLength(2);
  });
});

describe('billing', () => {
  it('discounts, takes a split payment and refunds part of it', async () => {
    const table = await newTable();
    const order = await staffOrder(table.id);
    for (const to of ['accepted', 'preparing', 'ready', 'served']) await owner.ok('POST', `/orders/${order.id}/status`, { to });
    const session = await sessionOf(table.id);
    const full = (await owner.ok<Any>('GET', `/sessions/${session}/bill`)).total;
    await owner.ok('POST', `/sessions/${session}/discounts`, { type: 'percentage', value: 1000, reason: 'Test discount' });
    const bill = await owner.ok<Any>('GET', `/sessions/${session}/bill`);
    expect(bill.total).toBeLessThan(full);

    const half = Math.floor(bill.total / 2);
    for (const amount of [half, bill.total - half]) {
      const { paymentId } = await owner.ok<Any>('POST', `/sessions/${session}/cash`, { amount });
      await owner.ok('POST', `/payments/${paymentId}/confirm-cash`, { amountReceived: amount });
    }
    const invoice = (await db.query('SELECT id, status, amount_paid::int AS paid FROM invoices WHERE table_session_id = $1', [session])).rows[0];
    expect([invoice.status, invoice.paid]).toEqual(['paid', bill.total]);

    const payment = (await owner.ok<Any>('GET', `/invoices/${invoice.id}`)).payments[0];
    expect((await owner.call('POST', `/payments/${payment.id}/refund`, { amount: payment.amount + 100, reason: 'Too much' })).success).toBe(false);
    await owner.ok('POST', `/payments/${payment.id}/refund`, { amount: 100, reason: 'Spilled drink' });
    expect((await owner.ok<Any>('GET', `/invoices/${invoice.id}`)).payments[0].amountRefunded).toBe(100);
  });
});

describe('inventory and menu', () => {
  it('records a purchase and wastage in the stock ledger', async () => {
    const { rows } = await owner.ok<Any>('GET', '/admin/r/ingredients?pageSize=1');
    const ingredient = rows[0];
    const stock = async () => Number((await db.query('SELECT quantity_on_hand AS q FROM ingredients WHERE id = $1', [ingredient.id])).rows[0].q);
    const before = await stock();
    await owner.ok('POST', '/inventory/purchases', { purchasedOn: new Date().toISOString().slice(0, 10), lines: [{ ingredientId: ingredient.id, quantity: 500, totalCost: 20000 }] });
    await owner.ok('POST', '/inventory/operations', { ingredientId: ingredient.id, type: 'wastage', quantity: 100, reason: 'Integration test' });
    expect(await stock()).toBeCloseTo(before + 400, 3);
  });

  it('refuses an order for an item flagged out of stock', async () => {
    const table = await newTable();
    const target = item();
    await owner.ok('POST', `/kitchen/items/${target.id}/availability`, { availabilityStatus: 'out_of_stock' });
    const r = await owner.call('POST', '/orders', { tableId: table.id, items: [{ menuItemId: target.id, quantity: 1 }], idempotencyKey: randomUUID() });
    await owner.ok('POST', `/kitchen/items/${target.id}/availability`, { availabilityStatus: 'available' });
    expect(r.success).toBe(false);
  });

  it('duplicates an item as a hidden copy with its own id', async () => {
    const source = item();
    const { id } = await owner.ok<Any>('POST', `/admin/menu-items/${source.id}/duplicate`);
    expect((await owner.ok<Any>('GET', `/admin/menu-items/${id}`)).isActive).toBe(false);
    await owner.ok('DELETE', `/admin/menu-items/${id}`);
  });
});

describe('records and staff', () => {
  it('cancels an expense with a reason instead of deleting it', async () => {
    const category = (await owner.ok<Any>('GET', '/admin/r/expense-categories')).rows[0];
    const { id } = await owner.ok<Any>('POST', '/admin/r/expenses', { title: 'Test expense', categoryId: category.id, amount: 1234, spentOn: '2026-01-15' });
    expect((await owner.call('DELETE', `/admin/r/expenses/${id}`)).success).toBe(false);
    await owner.ok('DELETE', `/admin/r/expenses/${id}?reason=Entered+twice`);
    expect((await db.query('SELECT status FROM expenses WHERE id = $1', [id])).rows[0].status).toBe('cancelled');
  });

  it('creates a staff account, and deactivating it ends the session', async () => {
    const email = `temp-${randomUUID().slice(0, 8)}@dailybrew.example`;
    const body = { name: 'Temp Waiter', email, mobile: '', role: 'staff', isActive: true, joiningDate: null, tableIds: [], sectionIds: [], grants: [], revokes: [] };
    const { id } = await owner.ok<Any>('POST', '/staff', { ...body, password: TEST_PASSWORD });
    const temp = new Client(APP);
    await temp.ok('POST', '/auth/login', { email, password: TEST_PASSWORD });
    expect((await temp.call('GET', '/service/home')).status).toBe(200);
    await owner.ok('PUT', `/staff/${id}`, { ...body, isActive: false });
    expect((await temp.call('GET', '/service/home')).status).toBe(401);
  });
});
