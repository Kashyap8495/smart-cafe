import { createHmac, randomUUID } from 'node:crypto';
import pg from 'pg';
import { io, type Socket } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client } from '../helpers/client';
import { startServers, TEST_PASSWORD, WEBHOOK_SECRET } from '../helpers/server';

const APP = 'http://localhost:3101';
const SOCKET = 'http://localhost:4001';

/* eslint-disable @typescript-eslint/no-explicit-any -- API responses are asserted field by field */
type Any = any;

let server: Awaited<ReturnType<typeof startServers>>;
let db: pg.Client;
const staff: Record<'owner' | 'manager' | 'kitchen' | 'staff', Client> = {} as never;

async function signIn(role: keyof typeof staff) {
  const c = new Client(APP);
  await c.ok('POST', '/auth/login', { email: `${role}@dailybrew.example`, password: TEST_PASSWORD });
  return c;
}

/** Every scenario gets its own new table, so runs never interfere with each other. */
async function newTable() {
  const { rows } = await staff.owner.ok<Any>('GET', '/admin/r/tables?pageSize=500');
  const number = Math.max(...rows.map((t: Any) => t.number)) + 1;
  const { id } = await staff.owner.ok<Any>('POST', '/admin/r/tables', { number, name: `Test table ${number}`, capacity: 4 });
  const after = await staff.owner.ok<Any>('GET', '/admin/r/tables?pageSize=500');
  return after.rows.find((t: Any) => t.id === id) as { id: string; qrToken: string; name: string };
}

async function guest(token: string, mobile = `9${Math.floor(Math.random() * 1e9).toString().padStart(9, '0')}`) {
  const c = new Client(APP);
  await c.ok('POST', '/public/session', { token });
  await c.ok('PUT', '/guest/details', { name: 'Test Guest', mobile });
  return c;
}

let menu: Any;
const simpleItem = (skip = 0) =>
  menu.items.filter((i: Any) => i.available && !i.variants.length && i.addonGroups.every((g: Any) => g.minSelect === 0))[skip];
const line = (item: Any, quantity = 1) => ({ menuItemId: item.id, quantity, addonIds: [] });
const place = (c: Client, items: unknown[], key: string = randomUUID()) => c.call<Any>('POST', '/guest/orders', { items, idempotencyKey: key });
const tableStatus = async (id: string) => (await staff.owner.ok<Any>('GET', '/admin/r/tables?pageSize=500')).rows.find((t: Any) => t.id === id).status;

async function serve(orderId: string) {
  for (const to of ['accepted', 'preparing', 'ready']) await staff.kitchen.ok('POST', `/orders/${orderId}/status`, { to });
  await staff.staff.ok('POST', `/orders/${orderId}/status`, { to: 'served' });
}

beforeAll(async () => {
  server = await startServers(3101, 4001);
  db = new pg.Client({ connectionString: server.env.DATABASE_URL });
  await db.connect();
  for (const role of ['owner', 'manager', 'kitchen', 'staff'] as const) staff[role] = await signIn(role);
  // Keep the cafe open whatever time the tests run.
  await staff.owner.ok('PATCH', '/settings', {
    hours: Array.from({ length: 7 }, (_, dayOfWeek) => ({ dayOfWeek, opensAt: '00:00', closesAt: '23:59', isClosed: false })),
    holidays: [],
    minOrderAmount: 0,
  });
  menu = await new Client(APP).ok('GET', '/public/menu');
}, 240_000);

afterAll(async () => {
  await db?.end();
  server?.stop();
});

describe('access control', () => {
  it('rejects an invalid QR token', async () => {
    const r = await new Client(APP).call('POST', '/public/session', { token: 'not-a-real-table-token' });
    expect([r.status, r.errorCode]).toEqual([404, 'INVALID_TABLE']);
  });
  it('rejects anonymous and wrong-role requests on the server', async () => {
    expect((await new Client(APP).call('GET', '/orders')).status).toBe(401);
    expect((await staff.kitchen.call('GET', '/dashboard')).status).toBe(403);
    expect((await staff.staff.call('GET', '/settings')).status).toBe(403);
    expect((await staff.manager.call('GET', '/staff')).status).toBe(403);
    expect((await staff.kitchen.call('GET', `/sessions/${randomUUID()}/bill`)).status).toBe(403);
  });
  it('lets the kitchen mark a ready order as completed', async () => {
    const c = await guest((await newTable()).qrToken);
    const order = (await place(c, [line(simpleItem())])).data;
    for (const to of ['accepted', 'preparing', 'ready', 'served']) await staff.kitchen.ok('POST', `/orders/${order.id}/status`, { to });
    const board = await staff.kitchen.ok<Any>('GET', '/kitchen/board');
    expect(board.done.map((o: Any) => o.id)).toContain(order.id);
  });
  it('blocks cross-site writes', async () => {
    const res = await staff.owner.raw('/api/v1/auth/logout', { method: 'POST', headers: { origin: 'https://evil.example' } });
    expect(res.status).toBe(403);
  });
  it('does not accept a wrong password', async () => {
    const r = await new Client(APP).call('POST', '/auth/login', { email: 'staff@dailybrew.example', password: 'nope' });
    expect(r.success).toBe(false);
  });
});

describe('ordering', () => {
  let table: Awaited<ReturnType<typeof newTable>>;
  let first: Client;
  let second: Client;

  beforeAll(async () => {
    table = await newTable();
    first = await guest(table.qrToken);
    second = await guest(table.qrToken);
  });

  it('does not occupy the table until something is ordered', async () => expect(await tableStatus(table.id)).toBe('available'));

  it('puts concurrent first orders from two phones into one table session', async () => {
    const [a, b] = await Promise.all([place(first, [line(simpleItem(0))]), place(second, [line(simpleItem(1))])]);
    expect([a.success, b.success]).toEqual([true, true]);
    const { rows } = await db.query("SELECT COUNT(*)::int AS n FROM table_sessions WHERE table_id = $1 AND status <> 'closed'", [table.id]);
    expect(rows[0].n).toBe(1);
    expect(await tableStatus(table.id)).toBe('occupied');
    expect((await first.ok<Any>('GET', '/guest/orders')).length).toBe(2);
  });

  it('creates one order when the same submission is sent twice at once', async () => {
    const key = randomUUID();
    const before = (await first.ok<Any>('GET', '/guest/orders')).length;
    await Promise.all([place(first, [line(simpleItem(2))], key), place(first, [line(simpleItem(2))], key)]);
    expect((await first.ok<Any>('GET', '/guest/orders')).length).toBe(before + 1);
  });

  it('prices from the database and ignores anything the browser claims', async () => {
    const item = simpleItem(3);
    const r = await place(first, [{ ...line(item, 2), price: 1, unitPrice: 1 }]);
    expect(r.success).toBe(true);
    const orders = await first.ok<Any>('GET', '/guest/orders');
    const placed = orders.find((o: Any) => o.id === r.data.id);
    expect(placed.items[0].unitPrice).toBe(item.discountPrice ?? item.price);
  });

  it('hides prices and customer details from the kitchen', async () => {
    const board = await staff.kitchen.ok<Any>('GET', '/kitchen/board');
    const ticket = board.open.find((o: Any) => o.tableId === table.id);
    expect(ticket).toBeTruthy();
    expect(JSON.stringify(ticket)).not.toMatch(/"(total|unitPrice|lineTotal|customerMobile|customerName|price)"/);
  });
});

describe('kitchen and stock', () => {
  it('reserves stock on accept, deducts it on preparing and pushes a realtime event', async () => {
    const table = await newTable();
    const g = await guest(table.qrToken);
    const { rows: recipe } = await db.query(
      `SELECT r.menu_item_id, r.ingredient_id, r.quantity::float AS quantity FROM recipe_items r WHERE r.variant_id IS NULL AND r.menu_item_id IS NOT NULL`,
    );
    const item = menu.items.find((i: Any) => i.available && !i.variants.length && i.addonGroups.every((x: Any) => x.minSelect === 0) && recipe.some((r) => r.menu_item_id === i.id));
    const used = recipe.find((r) => r.menu_item_id === item.id)!;
    const stock = async () => (await db.query('SELECT quantity_on_hand::float AS hand, quantity_reserved::float AS held FROM ingredients WHERE id = $1', [used.ingredient_id])).rows[0];

    const order = await place(g, [line(item)]);
    const { token } = await g.ok<Any>('GET', '/guest/socket-token');
    let socket!: Socket;
    const event = new Promise<Any>((resolve) => {
      socket = io(SOCKET, { auth: { token }, transports: ['websocket'] });
      socket.on('event', resolve);
    });
    await new Promise<void>((resolve) => socket.on('connect', () => resolve()));

    const before = await stock();
    await staff.kitchen.ok('POST', `/orders/${order.data.id}/status`, { to: 'accepted' });
    const accepted = await stock();
    expect(accepted.held).toBeCloseTo(before.held + used.quantity, 3);
    expect(accepted.hand).toBeCloseTo(before.hand, 3);

    await staff.kitchen.ok('POST', `/orders/${order.data.id}/status`, { to: 'preparing' });
    const preparing = await stock();
    expect(preparing.hand).toBeCloseTo(before.hand - used.quantity, 3);
    expect(preparing.held).toBeCloseTo(before.held, 3);

    expect((await event).event).toBeTruthy();
    socket.disconnect();
  });

  it('rejects a skipped step and releases stock when an accepted item is cancelled', async () => {
    const table = await newTable();
    const g = await guest(table.qrToken);
    const order = await place(g, [line(simpleItem())]);
    const skipped = await staff.kitchen.call('POST', `/orders/${order.data.id}/status`, { to: 'ready' });
    expect(skipped.success).toBe(false);
    await staff.kitchen.ok('POST', `/orders/${order.data.id}/status`, { to: 'accepted' });
    await staff.manager.ok('POST', `/orders/${order.data.id}/status`, { to: 'cancelled', reason: 'Guest changed mind' });
    const { rows } = await db.query(
      `SELECT COUNT(*)::int AS n FROM stock_reservations r JOIN order_items i ON i.id = r.order_item_id WHERE i.order_id = $1 AND r.status = 'reserved'`,
      [order.data.id],
    );
    expect(rows[0].n).toBe(0);
  });
});

describe('billing, payment and closing', () => {
  let table: Awaited<ReturnType<typeof newTable>>;
  let g: Client;
  let sessionId: string;
  let paymentId: string;
  let total: number;

  beforeAll(async () => {
    table = await newTable();
    g = await guest(table.qrToken);
    const a = await place(g, [line(simpleItem(0), 2)]);
    const b = await place(g, [line(simpleItem(1))]);
    await serve(a.data.id);
    await serve(b.data.id);
    sessionId = (await db.query("SELECT id FROM table_sessions WHERE table_id = $1 AND status <> 'closed'", [table.id])).rows[0].id;
  });

  it('consolidates both orders into one bill', async () => {
    const bill = await g.ok<Any>('GET', '/guest/bill');
    expect(bill.lines.length).toBe(2);
    expect(bill.total).toBeGreaterThan(0);
    total = bill.total;
  });

  it('lets the guest ask for cash but not confirm it', async () => {
    paymentId = (await g.ok<Any>('POST', '/guest/payments/cash', {})).paymentId;
    expect((await g.call('POST', `/payments/${paymentId}/confirm-cash`, { amountReceived: total })).status).toBe(401);
    expect(await tableStatus(table.id)).toBe('payment_pending');
  });

  it('refuses new orders while the bill is being paid', async () => expect((await place(g, [line(simpleItem())])).success).toBe(false));

  it('refuses less cash than is due', async () => {
    expect((await staff.staff.call('POST', `/payments/${paymentId}/confirm-cash`, { amountReceived: total - 100 })).success).toBe(false);
  });

  it('records the money once when two people confirm at the same time', async () => {
    const results = await Promise.all([
      staff.staff.call<Any>('POST', `/payments/${paymentId}/confirm-cash`, { amountReceived: total + 5000 }),
      staff.manager.call<Any>('POST', `/payments/${paymentId}/confirm-cash`, { amountReceived: total + 5000 }),
    ]);
    expect(results.some((r) => r.success)).toBe(true);
    const { rows } = await db.query(
      `SELECT i.amount_paid::int AS paid, i.invoice_number AS number, i.status,
         (SELECT COUNT(*)::int FROM payments p WHERE p.invoice_id = i.id AND p.status = 'successful') AS payments
       FROM invoices i WHERE i.table_session_id = $1`,
      [sessionId],
    );
    expect(rows).toHaveLength(1);
    expect([rows[0].paid, rows[0].payments, rows[0].status]).toEqual([total, 1, 'paid']);
  });

  it('serves the invoice and PDF only by its secret link', async () => {
    const link = await g.ok<Any>('GET', '/guest/invoice');
    const pdf = await new Client(APP).raw(`/api/v1/public/invoices/${link.shareToken}/pdf`);
    expect(pdf.headers.get('content-type')).toBe('application/pdf');
    expect(Buffer.from(await pdf.arrayBuffer()).subarray(0, 4).toString()).toBe('%PDF');
    expect((await new Client(APP).call('GET', '/public/invoices/wrong-token')).status).toBe(404);
  });

  it('does not free the table until staff has cleaned it', async () => {
    expect((await staff.staff.call('POST', `/sessions/${sessionId}/close`)).success).toBe(false);
    await staff.staff.ok('POST', `/sessions/${sessionId}/cleaning`);
    await staff.staff.ok('POST', `/sessions/${sessionId}/close`);
    expect(await tableStatus(table.id)).toBe('available');
  });

  it('ends the guest session but still accepts feedback', async () => {
    const late = await place(g, [line(simpleItem())]);
    expect([late.status, late.errorCode]).toEqual([401, 'GUEST_SESSION_EXPIRED']);
    await g.ok('POST', '/guest/feedback', { overall: 4, comment: 'Integration test' });
    expect((await g.call('POST', '/guest/feedback', { overall: 4 })).success).toBe(false);
  });
});

describe('online payments', () => {
  async function billed() {
    const table = await newTable();
    const g = await guest(table.qrToken);
    const order = await place(g, [line(simpleItem())]);
    await serve(order.data.id);
    const sessionId = (await db.query("SELECT id FROM table_sessions WHERE table_id = $1 AND status <> 'closed'", [table.id])).rows[0].id as string;
    return { g, sessionId };
  }
  const revenue = async () => (await staff.owner.ok<Any>('GET', '/dashboard')).metrics.revenue as number;

  it('keeps simulated payments out of revenue and allows retry after a failure', async () => {
    const { g } = await billed();
    const before = await revenue();
    const failed = await g.ok<Any>('POST', '/guest/payments/online', {});
    await g.ok('POST', `/guest/payments/${failed.paymentId}/simulate`, { outcome: 'failure' });
    const retry = await g.ok<Any>('POST', '/guest/payments/online', {});
    await g.ok('POST', `/guest/payments/${retry.paymentId}/simulate`, { outcome: 'success' });
    expect((await g.ok<Any>('GET', '/guest/bill')).remaining).toBe(0);
    expect(await revenue()).toBe(before);
  });

  it('accepts a signed webhook once and rejects a forged one', async () => {
    const { g, sessionId } = await billed();
    const { paymentId, amount } = await g.ok<Any>('POST', '/guest/payments/online', {});
    const orderId = `order_${randomUUID().slice(0, 12)}`;
    // No Razorpay account in tests: turn the pending attempt into the record a real checkout would create.
    await db.query("UPDATE payments SET provider = 'razorpay', is_simulated = false, provider_order_id = $1 WHERE id = $2", [orderId, paymentId]);
    const raw = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: `pay_${randomUUID().slice(0, 12)}`, order_id: orderId, amount, status: 'captured', method: 'upi' } } } });
    const send = (signature: string, eventId: string) =>
      new Client(APP).raw('/api/v1/payments/webhook', { method: 'POST', body: raw, headers: { 'x-razorpay-signature': signature, 'x-razorpay-event-id': eventId } });

    expect((await send('0'.repeat(64), 'evt_forged')).status).toBe(400);
    const signature = createHmac('sha256', WEBHOOK_SECRET).update(raw).digest('hex');
    const eventId = `evt_${randomUUID()}`;
    expect((await send(signature, eventId)).ok).toBe(true);
    const again = (await (await send(signature, eventId)).json()) as Any;
    expect(again.data.duplicate).toBe(true);
    const { rows } = await db.query('SELECT amount_paid::int AS paid, total::int FROM invoices WHERE table_session_id = $1', [sessionId]);
    expect(rows[0].paid).toBe(rows[0].total);
  });
});
