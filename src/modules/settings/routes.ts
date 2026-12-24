/** Settings, staff, inventory operations, invoices, feedback, activity log, uploads and file serving. */
import bcrypt from 'bcryptjs';
import { NextResponse } from 'next/server';
import { Op } from 'sequelize';
import { z } from 'zod';
import { env } from '@/config/env';
import { GRANTABLE, PERMISSIONS, ROLE_DEFAULTS, type Permission, type RoleKey } from '@/constants/permissions';
import { db, sql, tx, type Transaction } from '@/database';
import { AppError, conflict, forbidden, notFound } from '@/lib/errors';
import { passwordSchema } from '@/modules/auth/routes';
import { getCafe } from '@/modules/cafe/service';
import { purchaseStock, stockAlerts, stockOperation } from '@/modules/inventory/service';
import { getInvoice, invoicePdf } from '@/modules/invoices/service';
import { audit } from '@/server/audit';
import { can, getStaff } from '@/server/auth';
import { ALL_INTERNAL, publish } from '@/server/events';
import { route } from '@/server/router';
import { readStored, saveUpload } from '@/server/storage';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const hhmm = z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/);
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use a hex colour like #263A29');
const assetUrl = z.string().max(400).regex(/^(\/demo\/|\/api\/v1\/files\/images\/|https:\/\/)/, 'Upload an image first').nullable();
const link = z.union([z.url({ protocol: /^https$/ }), z.literal('')]);
const page = z.coerce.number().int().min(1).default(1);

const settingsSchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    tagline: z.string().max(140),
    description: z.string().max(600),
    welcomeMessage: z.string().max(160),
    logoUrl: assetUrl,
    coverUrl: assetUrl,
    address: z.string().max(200),
    city: z.string().max(60),
    state: z.string().max(60),
    phone: z.string().max(30),
    email: z.union([z.email(), z.literal('')]),
    supportInfo: z.string().max(300),
    social: z.record(z.string().max(30), z.string().max(200)),
    currency: z.enum(['INR']),
    timezone: z.string().refine((tz) => Intl.supportedValuesOf('timeZone').includes(tz) || tz === 'Asia/Kolkata', 'Unknown timezone'),
    orderingEnabled: z.boolean(),
    requireSessionActivation: z.boolean(),
    minOrderAmount: z.number().int().min(0),
    defaultPrepMinutes: z.number().int().min(1).max(240),
    requestCooldownSeconds: z.number().int().min(0).max(3600),
    delayedOrderMinutes: z.number().int().min(1).max(240),
    guestSessionHours: z.number().int().min(1).max(24),
    taxInclusive: z.boolean(),
    cgstBps: z.number().int().min(0).max(5000),
    sgstBps: z.number().int().min(0).max(5000),
    gstin: z.string().max(20),
    invoicePrefix: z.string().regex(/^[A-Z0-9-]{1,10}$/, 'Capital letters, numbers and hyphens'),
    billRounding: z.enum(['none', 'nearest_rupee']),
    onlinePaymentEnabled: z.boolean(),
    cashPaymentEnabled: z.boolean(),
    splitPaymentEnabled: z.boolean(),
    kitchenSound: z.boolean(),
    staffNotifications: z.boolean(),
    customerNotifications: z.boolean(),
    lowStockAlerts: z.boolean(),
    autoMenuAvailability: z.boolean(),
    allowNegativeStock: z.boolean(),
    primaryColor: color,
    secondaryColor: color,
    accentColor: color,
    backgroundColor: color,
    menuLayout: z.enum(['grid', 'list']),
    featuredSections: z.array(z.enum(['bestsellers', 'chef', 'offers', 'recommended', 'combos'])),
    bannerText: z.string().max(160),
    googleReviewUrl: link,
    hours: z.array(z.object({ dayOfWeek: z.number().int().min(0).max(6), opensAt: hhmm, closesAt: hhmm, isClosed: z.boolean() })).length(7),
    holidays: z.array(z.object({ date: day, reason: z.string().max(80) })).max(60),
  })
  .partial();

const staffSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.email().trim().toLowerCase(),
  mobile: z.union([z.string().regex(/^[6-9]\d{9}$/, 'Enter a 10-digit mobile number'), z.literal('')]),
  role: z.enum(['manager', 'kitchen', 'staff']),
  isActive: z.boolean().default(true),
  joiningDate: z.union([day, z.literal(''), z.null()]).transform((v) => v || null),
  tableIds: z.array(z.uuid()).default([]),
  sectionIds: z.array(z.uuid()).default([]),
  grants: z.array(z.string()).default([]),
  revokes: z.array(z.string()).default([]),
});

async function saveAssignments(userId: string, role: RoleKey, input: z.output<typeof staffSchema>, t: Transaction) {
  await db().TableAssignments.destroy({ where: { userId }, transaction: t });
  await db().TableAssignments.bulkCreate(input.tableIds.map((tableId) => ({ tableId, userId })), { transaction: t });
  await db().UserKitchenSections.destroy({ where: { userId }, transaction: t });
  await db().UserKitchenSections.bulkCreate(input.sectionIds.map((kitchenSectionId) => ({ kitchenSectionId, userId })), { transaction: t });
  const permissions = await db().Permissions.findAll({ transaction: t });
  const idOf = new Map(permissions.map((p) => [p.key, p.id]));
  const rows = [
    ...input.grants.filter((k) => GRANTABLE[role].includes(k as Permission)).map((k) => ({ userId, permissionId: idOf.get(k)!, granted: true })),
    ...input.revokes.filter((k) => ROLE_DEFAULTS[role].includes(k as Permission)).map((k) => ({ userId, permissionId: idOf.get(k)!, granted: false })),
  ];
  await db().UserPermissions.destroy({ where: { userId }, transaction: t });
  await db().UserPermissions.bulkCreate(rows, { transaction: t });
}

const roleId = async (key: string) => (await db().Roles.findOne({ where: { key } }))!.id;

export const settingsRoutes = [
  route('GET', '/settings', { summary: 'Cafe settings (no secrets)', auth: 'staff', permission: 'settings.manage' }, async () => {
    const cafe = await getCafe();
    const [hours, holidays] = await Promise.all([
      db().BusinessHours.findAll({ where: { cafeId: cafe.id }, order: [['dayOfWeek', 'ASC']] }),
      db().Holidays.findAll({ where: { cafeId: cafe.id }, order: [['date', 'ASC']] }),
    ]);
    const e = env();
    return {
      ...cafe.settings,
      name: cafe.name,
      hours: hours.map((h) => ({ dayOfWeek: h.dayOfWeek, opensAt: h.opensAt.slice(0, 5), closesAt: h.closesAt.slice(0, 5), isClosed: h.isClosed })),
      holidays: holidays.map((h) => ({ date: h.date, reason: h.reason })),
      integrations: { razorpay: e.razorpayConfigured ? (e.RAZORPAY_KEY_ID!.startsWith('rzp_test') ? 'test' : 'live') : 'not configured', webhook: Boolean(e.RAZORPAY_WEBHOOK_SECRET), storage: e.r2Configured ? 'Cloudflare R2' : 'local disk', simulation: e.simulationEnabled },
    };
  }),

  route('PATCH', '/settings', { summary: 'Update cafe settings', auth: 'staff', permission: 'settings.manage', body: settingsSchema }, async ({ user, req, body }) => {
    void req;
    const { name, hours, holidays, ...settings } = body;
    // Defaults in the schema must not overwrite fields that were not sent, so only provided keys are written.
    await tx(async (t) => {
      if (name) await db().Cafes.update({ name }, { where: { id: user.cafeId }, transaction: t });
      if (Object.keys(settings).length) await db().CafeSettings.update(settings, { where: { cafeId: user.cafeId }, transaction: t });
      if (hours) {
        await db().BusinessHours.destroy({ where: { cafeId: user.cafeId }, transaction: t });
        await db().BusinessHours.bulkCreate(hours.map((h) => ({ ...h, cafeId: user.cafeId })), { transaction: t });
      }
      if (holidays) {
        await db().Holidays.destroy({ where: { cafeId: user.cafeId }, transaction: t });
        await db().Holidays.bulkCreate(holidays.map((h) => ({ ...h, cafeId: user.cafeId })), { transaction: t });
      }
      await audit(user, 'settings.update', 'cafe_settings', null, { fields: Object.keys(body) }, t);
    });
    await publish([...ALL_INTERNAL, 'public'], 'menu:updated');
  }),

  route('GET', '/staff', { summary: 'Staff accounts and permission catalogue', auth: 'staff', permission: 'staff.manage' }, async ({ user }) => {
    const rows = await sql(
      `SELECT u.id, u.name, u.email, u.mobile, r.key AS role, u.is_active AS "isActive", u.joining_date AS "joiningDate",
        COALESCE((SELECT json_agg(table_id) FROM table_assignments a WHERE a.user_id = u.id), '[]') AS "tableIds",
        COALESCE((SELECT json_agg(kitchen_section_id) FROM user_kitchen_sections s WHERE s.user_id = u.id), '[]') AS "sectionIds",
        COALESCE((SELECT json_agg(p.key) FROM user_permissions x JOIN permissions p ON p.id = x.permission_id WHERE x.user_id = u.id AND x.granted), '[]') AS grants,
        COALESCE((SELECT json_agg(p.key) FROM user_permissions x JOIN permissions p ON p.id = x.permission_id WHERE x.user_id = u.id AND NOT x.granted), '[]') AS revokes,
        (SELECT MAX(created_at) FROM user_sessions s WHERE s.user_id = u.id) AS "lastLogin"
       FROM users u JOIN roles r ON r.id = u.role_id WHERE u.cafe_id = :cafeId AND u.deleted_at IS NULL ORDER BY r.key, u.name`,
      { cafeId: user.cafeId },
    );
    return { rows, permissions: PERMISSIONS, defaults: ROLE_DEFAULTS, grantable: GRANTABLE };
  }),

  route('POST', '/staff', { summary: 'Create a staff account', auth: 'staff', permission: 'staff.manage', body: staffSchema.extend({ password: passwordSchema }) }, async ({ user, body }) => {
    const passwordHash = await bcrypt.hash(body.password, 12);
    const id = await roleId(body.role);
    return tx(async (t) => {
      const created = await db().Users.create(
        { cafeId: user.cafeId, roleId: id, name: body.name, email: body.email, mobile: body.mobile, passwordHash, isActive: body.isActive, joiningDate: body.joiningDate },
        { transaction: t },
      );
      await saveAssignments(created.id, body.role, body, t);
      await audit(user, 'staff.create', 'user', created.id, { role: body.role }, t);
      return { id: created.id };
    });
  }),

  route('PUT', '/staff/:id', { summary: 'Edit staff, permissions and assignments', auth: 'staff', permission: 'staff.manage', body: staffSchema }, async ({ user, params, body }) => {
    const id = await roleId(body.role);
    await tx(async (t) => {
      const target = await db().Users.findOne({ where: { id: params.id, cafeId: user.cafeId }, transaction: t, lock: t.LOCK.UPDATE });
      if (!target) throw notFound('Staff member');
      if (target.roleId === (await roleId('owner'))) throw forbidden('The owner account cannot be changed here');
      await target.update({ roleId: id, name: body.name, email: body.email, mobile: body.mobile, isActive: body.isActive, joiningDate: body.joiningDate }, { transaction: t });
      await saveAssignments(target.id, body.role, body, t);
      if (!body.isActive) await db().UserSessions.update({ revokedAt: new Date() }, { where: { userId: target.id, revokedAt: null }, transaction: t });
      await audit(user, 'staff.update', 'user', target.id, { role: body.role, isActive: body.isActive, grants: body.grants, revokes: body.revokes }, t);
    });
  }),

  route('POST', '/staff/:id/password', { summary: "Reset a staff member's password", auth: 'staff', permission: 'staff.manage', body: z.object({ password: passwordSchema }) }, async ({ user, params, body }) => {
    const target = await db().Users.findOne({ where: { id: params.id, cafeId: user.cafeId } });
    if (!target) throw notFound('Staff member');
    if (target.id !== user.id && target.roleId === (await roleId('owner'))) throw forbidden();
    await target.update({ passwordHash: await bcrypt.hash(body.password, 12), failedLogins: 0, lockedUntil: null });
    await db().UserSessions.update({ revokedAt: new Date() }, { where: { userId: target.id, revokedAt: null, id: { [Op.ne]: user.sessionId } } });
    await audit(user, 'staff.password_reset', 'user', target.id);
  }),

  route('GET', '/audit-logs', { summary: 'Activity log', auth: 'staff', permission: ['audit.view', 'staff.manage'], query: z.object({ page, userId: z.uuid().optional(), q: z.string().max(60).optional() }) }, async ({ user, query }) => {
    const rows = await sql<{ full: number }>(
      `SELECT a.id, a.action, a.entity, a.details, a.created_at AS "createdAt", u.name AS "userName", COUNT(*) OVER()::int AS "full"
       FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id
       WHERE a.cafe_id = :cafeId ${query.userId ? 'AND a.user_id = :userId' : ''} ${query.q ? 'AND (a.action ILIKE :q OR u.name ILIKE :q)' : ''}
       ORDER BY a.created_at DESC LIMIT 25 OFFSET :offset`,
      { cafeId: user.cafeId, userId: query.userId, q: `%${query.q}%`, offset: (query.page - 1) * 25 },
    );
    return { rows, total: rows[0]?.full ?? 0 };
  }),

  route('GET', '/inventory/overview', { summary: 'Alerts, purchases and movement ledger', auth: 'staff', permission: 'inventory.manage' }, async ({ user }) => {
    const [alerts, purchases, movements] = await Promise.all([
      stockAlerts(user.cafeId),
      sql(
        `SELECT p.id, p.purchased_on AS "purchasedOn", p.reference, p.total_cost AS "totalCost", p.payment_method AS "paymentMethod", s.name AS supplier,
           (SELECT string_agg(i.name || ' ' || TRIM(TRAILING '.' FROM TRIM(TRAILING '0' FROM x.quantity::text)) || ' ' || i.unit, ', ')
            FROM stock_purchase_items x JOIN ingredients i ON i.id = x.ingredient_id WHERE x.purchase_id = p.id) AS items
         FROM stock_purchases p LEFT JOIN suppliers s ON s.id = p.supplier_id WHERE p.cafe_id = :cafeId ORDER BY p.purchased_on DESC, p.created_at DESC LIMIT 100`,
        { cafeId: user.cafeId },
      ),
      sql(
        `SELECT m.id, m.created_at AS "createdAt", m.type, m.quantity, m.value, m.note, i.name AS ingredient, i.unit, u.name AS "by"
         FROM inventory_movements m JOIN ingredients i ON i.id = m.ingredient_id LEFT JOIN users u ON u.id = m.user_id
         WHERE m.cafe_id = :cafeId ORDER BY m.created_at DESC LIMIT 150`,
        { cafeId: user.cafeId },
      ),
    ]);
    return { alerts, purchases, movements };
  }),

  route(
    'POST',
    '/inventory/purchases',
    {
      summary: 'Record a stock purchase',
      auth: 'staff',
      permission: 'inventory.manage',
      body: z.object({
        supplierId: z.uuid().nullish(),
        reference: z.string().max(60).default(''),
        purchasedOn: day,
        paymentMethod: z.enum(['cash', 'upi', 'card', 'bank_transfer', 'credit']).default('cash'),
        lines: z.array(z.object({ ingredientId: z.uuid(), quantity: z.number().positive().max(1e8), totalCost: z.number().int().min(0), expiryDate: day.nullish() })).min(1).max(40),
      }),
    },
    async ({ user, body }) => {
      const purchase = await purchaseStock(user, body);
      await publish([...ALL_INTERNAL, 'public'], 'menu:updated');
      return { id: purchase.id };
    },
  ),

  route(
    'POST',
    '/inventory/operations',
    { summary: 'Adjust stock, record wastage, expiry or supplier return', auth: 'staff', permission: 'inventory.manage', body: z.object({ ingredientId: z.uuid(), type: z.enum(['adjustment', 'wastage', 'expired', 'return']), quantity: z.number().min(-1e8).max(1e8), reason: z.string().trim().min(3).max(200) }) },
    async ({ user, body }) => {
      const cafe = await getCafe();
      await stockOperation(user, cafe.settings.allowNegativeStock, body);
      await publish([...ALL_INTERNAL, 'public'], 'menu:updated');
    },
  ),

  route('GET', '/invoices', { summary: 'Search invoice history', auth: 'staff', permission: ['billing.manage', 'payments.collect'], query: z.object({ page, q: z.string().max(40).optional(), status: z.string().max(20).optional(), from: day.optional(), to: day.optional() }) }, async ({ user, query }) => {
    const cafe = await getCafe();
    const rows = await sql<{ full: number }>(
      `SELECT i.id, i.invoice_number AS "number", i.table_label AS "tableLabel", i.customer_name AS "customerName", i.total, i.amount_paid AS "amountPaid",
         i.status, i.created_at AS "createdAt", i.share_token AS "shareToken", COUNT(*) OVER()::int AS "full"
       FROM invoices i WHERE i.cafe_id = :cafeId
         ${query.q ? 'AND (i.invoice_number ILIKE :q OR i.table_label ILIKE :q OR i.customer_name ILIKE :q OR i.customer_mobile ILIKE :q)' : ''}
         ${query.status ? 'AND i.status = :status' : ''}
         ${query.from ? 'AND i.created_at >= (CAST(:from AS date)::timestamp AT TIME ZONE :tz)' : ''}
         ${query.to ? 'AND i.created_at < ((CAST(:to AS date) + 1)::timestamp AT TIME ZONE :tz)' : ''}
       ORDER BY i.created_at DESC LIMIT 20 OFFSET :offset`,
      { cafeId: user.cafeId, q: `%${query.q}%`, status: query.status, from: query.from, to: query.to, tz: cafe.settings.timezone, offset: (query.page - 1) * 20 },
    );
    return { rows, total: rows[0]?.full ?? 0 };
  }),
  route('GET', '/invoices/:id', { summary: 'Invoice detail', auth: 'staff', permission: ['billing.manage', 'payments.collect'] }, ({ user, params }) => getInvoice({ id: params.id, cafeId: user.cafeId })),

  route('GET', '/public/invoices/:token', { summary: 'Invoice by its secret share token', auth: 'public', limit: [60, 60] }, ({ params }) => getInvoice({ shareToken: params.token })),
  route('GET', '/public/invoices/:token/pdf', { summary: 'Download an invoice PDF', auth: 'public', limit: [30, 60] }, async ({ params }) => {
    const invoice = await getInvoice({ shareToken: params.token });
    return new NextResponse(new Uint8Array(await invoicePdf(invoice)), {
      headers: { 'content-type': 'application/pdf', 'content-disposition': `attachment; filename="${invoice.invoiceNumber}.pdf"`, 'cache-control': 'private, no-store' },
    });
  }),

  route('GET', '/feedback', { summary: 'Customer feedback with rating summary', auth: 'staff', permission: 'feedback.view', query: z.object({ page, rating: z.coerce.number().int().min(1).max(5).optional(), from: day.optional(), to: day.optional() }) }, async ({ user, query }) => {
    const cafe = await getCafe();
    const where = `f.cafe_id = :cafeId
      ${query.from ? 'AND f.created_at >= (CAST(:from AS date)::timestamp AT TIME ZONE :tz)' : ''}
      ${query.to ? 'AND f.created_at < ((CAST(:to AS date) + 1)::timestamp AT TIME ZONE :tz)' : ''}`;
    const params = { cafeId: user.cafeId, from: query.from, to: query.to, tz: cafe.settings.timezone, rating: query.rating, offset: (query.page - 1) * 20 };
    const [summary, distribution, rows] = await Promise.all([
      sql(`SELECT COUNT(*)::int AS count, ROUND(AVG(overall), 2) AS overall, ROUND(AVG(food), 2) AS food, ROUND(AVG(service), 2) AS service, ROUND(AVG(cleanliness), 2) AS cleanliness FROM customer_feedback f WHERE ${where}`, params),
      sql(`SELECT overall AS rating, COUNT(*)::int AS count FROM customer_feedback f WHERE ${where} GROUP BY 1`, params),
      sql<{ full: number }>(
        `SELECT f.id, f.overall, f.food, f.service, f.cleanliness, f.comment, f.created_at AS "createdAt", c.name AS customer, t.name AS "tableName", COUNT(*) OVER()::int AS "full"
         FROM customer_feedback f JOIN table_sessions s ON s.id = f.table_session_id JOIN cafe_tables t ON t.id = s.table_id LEFT JOIN customers c ON c.id = f.customer_id
         WHERE ${where} ${query.rating ? 'AND f.overall = :rating' : ''} ORDER BY f.created_at DESC LIMIT 20 OFFSET :offset`,
        params,
      ),
    ]);
    return { summary: summary[0], distribution, rows, total: rows[0]?.full ?? 0 };
  }),

  route('GET', '/customers/:id/history', { summary: 'Order and feedback history of a customer', auth: 'staff', permission: 'customers.view' }, async ({ user, params }) => {
    const customer = await db().Customers.findOne({ where: { id: params.id, cafeId: user.cafeId } });
    if (!customer) throw notFound('Customer');
    const [orders, feedback] = await Promise.all([
      sql(
        `SELECT o.id, o.order_number AS "orderNumber", o.total, o.status, o.created_at AS "createdAt", t.name AS "tableName",
           (SELECT string_agg(i.quantity || '× ' || i.name, ', ') FROM order_items i WHERE i.order_id = o.id) AS items
         FROM orders o JOIN cafe_tables t ON t.id = o.table_id WHERE o.customer_id = :id ORDER BY o.created_at DESC LIMIT 50`,
        { id: customer.id },
      ),
      db().CustomerFeedback.findAll({ where: { customerId: customer.id }, order: [['createdAt', 'DESC']] }),
    ]);
    return { orders, feedback };
  }),

  route('POST', '/uploads', { summary: 'Upload a branding image or expense receipt (multipart "file", "kind")', auth: 'staff', permission: ['menu.manage', 'settings.manage', 'expenses.manage'], limit: [30, 60] }, async ({ user, req }) => {
    const form = await req.formData();
    const file = form.get('file');
    const kind = form.get('kind') === 'receipt' ? 'receipt' : 'image';
    if (!(file instanceof File)) throw new AppError('Choose a file');
    if (kind === 'receipt' && !can(user, 'expenses.manage')) throw forbidden();
    if (kind === 'image' && !can(user, 'menu.manage') && !can(user, 'settings.manage')) throw forbidden();
    return saveUpload(file, kind);
  }),

  route('GET', '/files/:folder/:name', { summary: 'Public images', auth: 'public' }, async ({ params }) => serve(params.folder === 'images' ? `images/${params.name}` : null)),
  route('GET', '/files/private/receipts/:name', { summary: 'Expense receipts (authorised users)', auth: 'public' }, async ({ params }) => {
    const user = await getStaff();
    if (!user || !can(user, 'expenses.manage')) throw forbidden();
    return serve(`private/receipts/${params.name}`);
  }),
];

async function serve(key: string | null) {
  if (!key || !/^[\w/-]+\.(webp|pdf)$/.test(key)) throw conflict('Invalid file');
  const { data, contentType } = await readStored(key);
  return new Response(new Uint8Array(data), {
    headers: { 'content-type': contentType, 'cache-control': key.startsWith('private/') ? 'private, no-store' : 'public, max-age=31536000, immutable' },
  });
}
