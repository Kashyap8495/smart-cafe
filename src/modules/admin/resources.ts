/** One CRUD engine for the straightforward records; each resource declares its permission and validation. */
import { Op, type ModelStatic, type Model, type Order, type WhereOptions } from 'sequelize';
import { z } from 'zod';
import type { Permission } from '@/constants/permissions';
import { db, sql, tx, type Transaction } from '@/database';
import { AppError, conflict, forbidden, notFound } from '@/lib/errors';
import { audit } from '@/server/audit';
import { can, randomToken, type StaffUser } from '@/server/auth';
import { ALL_INTERNAL, publish } from '@/server/events';
import { route } from '@/server/router';

type Data = Record<string, unknown>;

interface Resource {
  model: () => ModelStatic<Model>;
  permission: Permission;
  /** Extra permissions allowed to read (e.g. menu editors reading ingredients). */
  readPermission?: Permission[];
  schema?: z.ZodObject;
  search: string[];
  order: Order;
  filters?: string[];
  softDelete?: boolean;
  /** Set to false for records that are never hard-deleted. */
  canDelete?: boolean;
  canCreate?: boolean;
  defaults?: (user: StaffUser, body: Data) => Data | Promise<Data>;
  decorate?: (rows: Data[], user: StaffUser) => Promise<Data[]>;
  afterWrite?: (id: string, body: Data, t: Transaction) => Promise<void>;
  remove?: (row: Model, user: StaffUser, reason: string | null, t: Transaction) => Promise<void>;
}

const text = (max = 120) => z.string().trim().max(max);
const name = z.string().trim().min(1, 'Required').max(100);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a valid date');
const time = z.union([z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/), z.literal(''), z.null()]).transform((v) => v || null);
const optionalId = z.union([z.uuid(), z.literal(''), z.null()]).transform((v) => v || null);
const paise = z.number().int().min(0).max(1_000_000_000);
const slug = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80) || randomToken(6).toLowerCase();
export { slug };

const RESOURCES: Record<string, Resource> = {
  categories: {
    model: () => db().Categories as unknown as ModelStatic<Model>,
    permission: 'menu.manage',
    schema: z.object({
      name,
      description: text(300).default(''),
      imageUrl: z.string().max(400).nullish(),
      parentId: optionalId.optional(),
      kitchenSectionId: optionalId.optional(),
      sortOrder: z.number().int().min(0).default(0),
      isActive: z.boolean().default(true),
      availableFrom: time.optional(),
      availableTo: time.optional(),
    }),
    search: ['name', 'description'],
    filters: ['isActive', 'parentId'],
    order: [['sortOrder', 'ASC'], ['name', 'ASC']],
    softDelete: true,
    defaults: (_u, body) => (body.name ? { slug: slug(String(body.name)) } : {}),
    remove: async (row, _u, _r, t) => {
      const id = row.getDataValue('id');
      if (await db().MenuItems.count({ where: { categoryId: id }, transaction: t })) throw conflict('Move or delete the items in this category first', 'IN_USE');
      await row.destroy({ transaction: t });
    },
  },
  'kitchen-sections': {
    model: () => db().KitchenSections as unknown as ModelStatic<Model>,
    permission: 'menu.manage',
    readPermission: ['kitchen.view', 'staff.manage'],
    schema: z.object({ name, sortOrder: z.number().int().min(0).default(0) }),
    search: ['name'],
    order: [['sortOrder', 'ASC']],
  },
  allergens: {
    model: () => db().Allergens as unknown as ModelStatic<Model>,
    permission: 'menu.manage',
    schema: z.object({ name }),
    search: ['name'],
    order: [['name', 'ASC']],
  },
  'addon-groups': {
    model: () => db().AddonGroups as unknown as ModelStatic<Model>,
    permission: 'menu.manage',
    schema: z.object({
      name,
      selection: z.enum(['single', 'multi']).default('multi'),
      minSelect: z.number().int().min(0).max(10).default(0),
      maxSelect: z.number().int().min(1).max(10).default(3),
      addons: z.array(z.object({ id: z.uuid().optional(), name, price: paise, isAvailable: z.boolean().default(true) })).max(30).optional(),
    }),
    search: ['name'],
    order: [['name', 'ASC']],
    decorate: async (rows) => {
      const addons = await db().Addons.findAll({ where: { addonGroupId: rows.map((r) => r.id as string) }, order: [['sortOrder', 'ASC']] });
      return rows.map((r) => ({ ...r, addons: addons.filter((a) => a.addonGroupId === r.id).map((a) => ({ id: a.id, name: a.name, price: a.price, isAvailable: a.isAvailable })) }));
    },
    afterWrite: async (id, body, t) => {
      const list = body.addons as { id?: string; name: string; price: number; isAvailable: boolean }[] | undefined;
      if (!list) return;
      const keep = list.flatMap((a) => (a.id ? [a.id] : []));
      await db().Addons.destroy({ where: { addonGroupId: id, ...(keep.length ? { id: { [Op.notIn]: keep } } : {}) }, transaction: t });
      for (const [sortOrder, a] of list.entries()) {
        const values = { name: a.name, price: a.price, isAvailable: a.isAvailable, sortOrder };
        if (a.id) await db().Addons.update(values, { where: { id: a.id, addonGroupId: id }, transaction: t });
        else await db().Addons.create({ ...values, addonGroupId: id }, { transaction: t });
      }
    },
  },
  suppliers: {
    model: () => db().Suppliers as unknown as ModelStatic<Model>,
    permission: 'inventory.manage',
    schema: z.object({ name, contactName: text().default(''), phone: text(20).default(''), email: z.union([z.email(), z.literal('')]).default(''), address: text(300).default(''), isActive: z.boolean().default(true) }),
    search: ['name', 'contactName', 'phone'],
    order: [['name', 'ASC']],
  },
  ingredients: {
    model: () => db().Ingredients as unknown as ModelStatic<Model>,
    permission: 'inventory.manage',
    readPermission: ['menu.manage'],
    schema: z.object({
      name,
      sku: z.string().trim().min(1).max(30),
      category: text(50).default('General'),
      unit: z.enum(['g', 'ml', 'piece', 'packet']),
      minStock: z.number().min(0).max(1e9).default(0),
      costPerUnit: z.number().min(0).max(1e7).default(0),
      supplierId: optionalId.optional(),
      expiryDate: z.union([date, z.literal(''), z.null()]).transform((v) => v || null).optional(),
      isActive: z.boolean().default(true),
    }),
    search: ['name', 'sku', 'category'],
    filters: ['isActive', 'category', 'unit'],
    order: [['name', 'ASC']],
    decorate: async (rows) => {
      const expired = await sql<{ id: string; q: number }>(`SELECT ingredient_id AS id, SUM(quantity_remaining) AS q FROM stock_batches WHERE expiry_date < CURRENT_DATE GROUP BY 1`);
      const map = new Map(expired.map((e) => [e.id, e.q]));
      return rows.map((r) => ({ ...r, available: Number(r.quantityOnHand) - Number(r.quantityReserved) - (map.get(r.id as string) ?? 0), expired: map.get(r.id as string) ?? 0 }));
    },
  },
  'expense-categories': {
    model: () => db().ExpenseCategories as unknown as ModelStatic<Model>,
    permission: 'expenses.manage',
    schema: z.object({ name, isCogs: z.boolean().default(false) }),
    search: ['name'],
    order: [['name', 'ASC']],
  },
  expenses: {
    model: () => db().Expenses as unknown as ModelStatic<Model>,
    permission: 'expenses.manage',
    schema: z.object({
      title: name,
      categoryId: z.uuid('Choose a category'),
      amount: paise.min(1, 'Enter an amount'),
      spentOn: date,
      paymentMethod: z.enum(['cash', 'upi', 'card', 'bank_transfer']).default('cash'),
      description: text(500).default(''),
      receiptUrl: z.string().max(400).regex(/^\/api\/v1\/files\/private\//).nullish(),
    }),
    search: ['title', 'description'],
    filters: ['categoryId', 'status', 'paymentMethod'],
    order: [['spentOn', 'DESC'], ['createdAt', 'DESC']],
    defaults: (user) => ({ createdBy: user.id }),
    remove: async (row, _user, reason, t) => {
      if (!reason) throw new AppError('A cancellation reason is required', 422, 'VALIDATION_ERROR');
      await row.update({ status: 'cancelled', cancelReason: reason }, { transaction: t });
    },
  },
  offers: {
    model: () => db().Offers as unknown as ModelStatic<Model>,
    permission: 'offers.manage',
    schema: z.object({
      name,
      description: text(300).default(''),
      type: z.enum(['fixed', 'percentage', 'item', 'category', 'combo', 'happy_hour', 'bogo']),
      valueType: z.enum(['fixed', 'percentage']).default('percentage'),
      value: z.number().int().min(0).max(100_000_000),
      couponCode: z.string().trim().toUpperCase().max(20).regex(/^[A-Z0-9]*$/, 'Letters and numbers only').nullish().transform((v) => v || null),
      startsAt: z.coerce.date(),
      endsAt: z.coerce.date(),
      happyFrom: time.optional(),
      happyTo: time.optional(),
      minOrderAmount: paise.default(0),
      maxDiscount: paise.nullish(),
      usageLimit: z.number().int().min(1).nullish(),
      itemIds: z.array(z.uuid()).default([]),
      categoryIds: z.array(z.uuid()).default([]),
      stackable: z.boolean().default(false),
      isActive: z.boolean().default(true),
    }),
    search: ['name', 'couponCode'],
    filters: ['type', 'isActive'],
    order: [['createdAt', 'DESC']],
    canDelete: false,
  },
  tables: {
    model: () => db().CafeTables as unknown as ModelStatic<Model>,
    permission: 'tables.manage',
    readPermission: ['orders.create', 'orders.manage', 'staff.manage'],
    schema: z.object({
      number: z.number().int().min(1).max(999),
      name,
      capacity: z.number().int().min(1).max(50),
      isActive: z.boolean().default(true),
      status: z.enum(['available', 'maintenance']).optional(),
      staffIds: z.array(z.uuid()).optional(),
    }),
    search: ['name'],
    filters: ['status', 'isActive'],
    order: [['number', 'ASC']],
    canDelete: false,
    defaults: () => ({ qrToken: randomToken(18) }),
    decorate: async (rows) => {
      const [assignments, sessions] = await Promise.all([
        db().TableAssignments.findAll(),
        sql<{ tableId: string; sessionId: string; status: string; total: number; openedAt: string }>(
          `SELECT s.table_id AS "tableId", s.id AS "sessionId", s.status, s.opened_at AS "openedAt",
             (SELECT COALESCE(SUM(total), 0) FROM orders o WHERE o.table_session_id = s.id) AS total
           FROM table_sessions s WHERE s.status <> 'closed'`,
        ),
      ]);
      return rows.map((r) => ({
        ...r,
        staffIds: assignments.filter((a) => a.tableId === r.id).map((a) => a.userId),
        session: sessions.find((s) => s.tableId === r.id) ?? null,
      }));
    },
    afterWrite: async (id, body, t) => {
      const staffIds = body.staffIds as string[] | undefined;
      if (!staffIds) return;
      await db().TableAssignments.destroy({ where: { tableId: id }, transaction: t });
      await db().TableAssignments.bulkCreate(staffIds.map((userId) => ({ tableId: id, userId })), { transaction: t });
    },
  },
  customers: {
    model: () => db().Customers as unknown as ModelStatic<Model>,
    permission: 'customers.view',
    schema: z.object({ notes: text(500).default(''), marketingConsent: z.boolean().default(false) }),
    search: ['name', 'mobile'],
    order: [['createdAt', 'DESC']],
    canCreate: false,
    canDelete: false,
    decorate: async (rows) => {
      const stats = await sql<{ id: string; visits: number; orders: number; spent: number; lastVisit: string }>(
        `SELECT o.customer_id AS id, COUNT(DISTINCT o.table_session_id)::int AS visits, COUNT(*)::int AS orders,
           COALESCE(SUM(o.total) FILTER (WHERE s.status IN ('paid','cleaning','closed')), 0)::bigint AS spent, MAX(o.created_at) AS "lastVisit"
         FROM orders o JOIN table_sessions s ON s.id = o.table_session_id
         WHERE o.customer_id IN (:ids) AND o.status NOT IN ('cancelled','rejected') GROUP BY 1`,
        { ids: rows.length ? rows.map((r) => r.id) : [null] },
      );
      const map = new Map(stats.map((s) => [s.id, s]));
      return rows.map((r) => {
        const s = map.get(r.id as string);
        const visits = s?.visits ?? 0;
        return { ...r, visits, orders: s?.orders ?? 0, spent: s?.spent ?? 0, average: visits ? Math.round((s?.spent ?? 0) / visits) : 0, lastVisit: s?.lastVisit ?? null, returning: visits > 1 };
      });
    },
  },
};

function resourceFor(key: string, user: StaffUser, write: boolean) {
  const r = Object.hasOwn(RESOURCES, key) ? RESOURCES[key] : undefined;
  if (!r) throw notFound('Resource');
  const allowed = can(user, r.permission) || (!write && r.readPermission?.some((p) => can(user, p)));
  if (!allowed) throw forbidden();
  return r;
}

const scope = (r: Resource, user: StaffUser) => ({ cafeId: user.cafeId }) as WhereOptions;

async function changed(key: string) {
  if (['categories', 'addon-groups', 'ingredients', 'allergens', 'offers'].includes(key)) await publish([...ALL_INTERNAL, 'public'], 'menu:updated');
  if (key === 'tables') await publish(ALL_INTERNAL, 'table:updated');
}

export const resourceRoutes = [
  route(
    'GET',
    '/admin/r/:resource',
    {
      summary: 'List records (categories, tables, ingredients, suppliers, expenses, offers, customers, ...)',
      auth: 'staff',
      query: z.looseObject({ q: z.string().max(60).optional(), page: z.coerce.number().int().min(1).default(1), pageSize: z.coerce.number().int().min(1).max(500).default(20), from: date.optional(), to: date.optional() }),
    },
    async ({ user, params, query }) => {
      const r = resourceFor(params.resource, user, false);
      const conditions: WhereOptions[] = [scope(r, user)];
      if (query.q) conditions.push({ [Op.or]: r.search.map((f) => ({ [f]: { [Op.iLike]: `%${query.q}%` } })) });
      for (const f of r.filters ?? []) {
        const v = (query as Data)[f];
        if (typeof v === 'string' && v) conditions.push({ [f]: v });
      }
      if ((query.from || query.to) && params.resource === 'expenses') {
        conditions.push({ spentOn: { [Op.between]: [query.from ?? '2000-01-01', query.to ?? '2999-12-31'] } });
      }
      const { rows, count } = await r.model().findAndCountAll({
        where: { [Op.and]: conditions },
        order: r.order,
        limit: query.pageSize,
        offset: (query.page - 1) * query.pageSize,
      });
      let data = rows.map((x) => x.get({ plain: true }) as Data);
      // QR tokens are only handed to people who manage tables.
      if (params.resource === 'tables' && !can(user, 'tables.manage')) data = data.map((d) => ({ ...d, qrToken: undefined }));
      if (r.decorate) data = await r.decorate(data, user);
      return { rows: data, total: count };
    },
  ),

  route('POST', '/admin/r/:resource', { summary: 'Create a record', auth: 'staff', body: z.record(z.string(), z.unknown()) }, async ({ user, params, body }) => {
    const r = resourceFor(params.resource, user, true);
    if (r.canCreate === false || !r.schema) throw forbidden('Records of this type cannot be created here');
    const input = r.schema.parse(body) as Data;
    const row = await tx(async (t) => {
      const created = await r.model().create({ ...input, ...(await r.defaults?.(user, input)), cafeId: user.cafeId }, { transaction: t });
      const id = created.getDataValue('id') as string;
      await r.afterWrite?.(id, input, t);
      await audit(user, `${params.resource}.create`, params.resource, id, {}, t);
      return id;
    });
    await changed(params.resource);
    return { id: row };
  }),

  route('PATCH', '/admin/r/:resource/:id', { summary: 'Update a record', auth: 'staff', body: z.record(z.string(), z.unknown()) }, async ({ user, params, body }) => {
    const r = resourceFor(params.resource, user, true);
    if (!r.schema) throw forbidden();
    // Only the submitted fields are written, so schema defaults never overwrite untouched values.
    const parsed = r.schema.partial().parse(body) as Data;
    const input = Object.fromEntries(Object.entries(parsed).filter(([k]) => k in body));
    await tx(async (t) => {
      const row = await r.model().findOne({ where: { id: params.id, ...scope(r, user) }, transaction: t, lock: t.LOCK.UPDATE });
      if (!row) throw notFound();
      if (params.resource === 'tables') {
        const busy = await db().TableSessions.count({ where: { tableId: params.id, status: { [Op.ne]: 'closed' } }, transaction: t });
        if (busy && (input.status || input.isActive === false)) throw conflict('Close the active table session first', 'IN_USE');
      }
      await row.update({ ...input, ...(input.name && params.resource === 'categories' ? { slug: slug(String(input.name)) } : {}) }, { transaction: t });
      await r.afterWrite?.(params.id, input, t);
      await audit(user, `${params.resource}.update`, params.resource, params.id, { fields: Object.keys(input) }, t);
    });
    await changed(params.resource);
    return { id: params.id };
  }),

  route('DELETE', '/admin/r/:resource/:id', { summary: 'Delete or cancel a record', auth: 'staff', query: z.object({ reason: z.string().trim().max(200).optional() }) }, async ({ user, params, query }) => {
    const r = resourceFor(params.resource, user, true);
    if (r.canDelete === false) throw forbidden('These records are kept for history. Deactivate it instead.');
    await tx(async (t) => {
      const row = await r.model().findOne({ where: { id: params.id, ...scope(r, user) }, transaction: t });
      if (!row) throw notFound();
      if (r.remove) await r.remove(row, user, query.reason ?? null, t);
      else await row.destroy({ transaction: t });
      await audit(user, `${params.resource}.delete`, params.resource, params.id, { reason: query.reason }, t);
    });
    await changed(params.resource);
  }),
];
