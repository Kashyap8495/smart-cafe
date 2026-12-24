/** Menu item editor: details, variants, ingredients, recipes, allergens, add-ons and images. */
import { Op } from 'sequelize';
import { z } from 'zod';
import { db, sql, tx, type Transaction } from '@/database';
import { AppError, conflict, notFound } from '@/lib/errors';
import { slug } from '@/modules/admin/resources';
import { audit } from '@/server/audit';
import { ALL_INTERNAL, publish } from '@/server/events';
import { route } from '@/server/router';
import { deleteStored, saveUpload } from '@/server/storage';

const changed = () => publish([...ALL_INTERNAL, 'public'], 'menu:updated');
const paise = z.number().int().min(0).max(100_000_000);
const optionalId = z.union([z.uuid(), z.literal(''), z.null()]).transform((v) => v || null);
const time = z.union([z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/), z.literal(''), z.null()]).transform((v) => v || null);

const itemSchema = z
  .object({
    name: z.string().trim().min(2).max(100),
    categoryId: z.uuid('Choose a category'),
    kitchenSectionId: optionalId.default(null),
    shortDescription: z.string().trim().max(160).default(''),
    description: z.string().trim().max(1500).default(''),
    basePrice: paise,
    discountPrice: paise.nullable().default(null),
    taxRateBps: z.number().int().min(0).max(10000).nullable().default(null),
    foodType: z.enum(['veg', 'non_veg', 'egg']),
    prepMinutes: z.number().int().min(0).max(240),
    servingSize: z.string().trim().max(40).default(''),
    spicyLevel: z.number().int().min(0).max(3).default(0),
    availabilityStatus: z.enum(['available', 'out_of_stock', 'unavailable']).default('available'),
    isActive: z.boolean().default(true),
    availableFrom: time.default(null),
    availableTo: time.default(null),
    isBestseller: z.boolean().default(false),
    isChefSpecial: z.boolean().default(false),
    isFeatured: z.boolean().default(false),
    isRecommended: z.boolean().default(false),
    isCombo: z.boolean().default(false),
    sortOrder: z.number().int().min(0).default(0),
    variants: z
      .array(z.object({ id: z.uuid().optional(), name: z.string().trim().min(1).max(40), price: paise, prepMinutes: z.number().int().min(0).max(240).nullable().default(null), servingSize: z.string().max(40).default(''), isAvailable: z.boolean().default(true), isDefault: z.boolean().default(false) }))
      .max(8),
    addonGroupIds: z.array(z.uuid()).max(10),
    allergenIds: z.array(z.uuid()).max(20),
    ingredients: z
      .array(z.object({ ingredientId: optionalId.default(null), name: z.string().trim().min(1).max(60), description: z.string().max(200).default(''), imageUrl: z.string().max(400).nullable().default(null), isPublic: z.boolean().default(true) }))
      .max(30),
  })
  .refine((i) => i.discountPrice === null || i.discountPrice < i.basePrice, { message: 'Discounted price must be lower than the base price', path: ['discountPrice'] });

/** `variantName` ties a recipe line to a variant, including variants created in the same request. */
const recipeSchema = z
  .array(z.object({ ingredientId: z.uuid(), quantity: z.number().positive().max(100000), variantName: z.string().nullable().default(null) }))
  .max(80);

async function assertOwned(cafeId: string, input: z.output<typeof itemSchema>, t: Transaction) {
  if (!(await db().Categories.count({ where: { id: input.categoryId, cafeId }, transaction: t }))) throw notFound('Category');
}

async function saveItem(cafeId: string, id: string | null, input: z.output<typeof itemSchema>, t: Transaction) {
  await assertOwned(cafeId, input, t);
  const { variants, addonGroupIds, allergenIds, ingredients, ...fields } = input;
  let item;
  if (id) {
    item = await db().MenuItems.findOne({ where: { id, cafeId }, transaction: t, lock: t.LOCK.UPDATE });
    if (!item) throw notFound('Menu item');
    await item.update({ ...fields, slug: slug(fields.name) }, { transaction: t });
  } else {
    item = await db().MenuItems.create({ ...fields, cafeId, slug: slug(fields.name) }, { transaction: t });
  }
  const menuItemId = item.id;

  const keep = variants.flatMap((v) => (v.id ? [v.id] : []));
  // Soft delete keeps old order lines pointing at the variant they were sold with.
  await db().MenuItemVariants.destroy({ where: { menuItemId, ...(keep.length ? { id: { [Op.notIn]: keep } } : {}) }, transaction: t });
  for (const [sortOrder, { id: variantId, ...v }] of variants.entries()) {
    if (variantId) await db().MenuItemVariants.update({ ...v, sortOrder }, { where: { id: variantId, menuItemId }, transaction: t });
    else await db().MenuItemVariants.create({ ...v, sortOrder, menuItemId }, { transaction: t });
  }
  for (const [table, column, ids] of [
    [db().MenuItemAddonGroups, 'addonGroupId', addonGroupIds],
    [db().MenuItemAllergens, 'allergenId', allergenIds],
  ] as const) {
    const model = table as unknown as { destroy: (o: object) => Promise<number>; bulkCreate: (rows: object[], o: object) => Promise<unknown> };
    await model.destroy({ where: { menuItemId }, transaction: t });
    await model.bulkCreate(ids.map((value, sortOrder) => ({ menuItemId, [column]: value, ...(column === 'addonGroupId' ? { sortOrder } : {}) })), { transaction: t });
  }
  await db().MenuItemIngredients.destroy({ where: { menuItemId }, transaction: t });
  await db().MenuItemIngredients.bulkCreate(ingredients.map((x, sortOrder) => ({ ...x, sortOrder, menuItemId })), { transaction: t });
  return item;
}

const itemParams = async (cafeId: string, id: string) => {
  const item = await db().MenuItems.findOne({ where: { id, cafeId } });
  if (!item) throw notFound('Menu item');
  return item;
};

export const menuRoutes = [
  route(
    'GET',
    '/admin/menu-items',
    {
      summary: 'Search menu items',
      auth: 'staff',
      permission: ['menu.manage', 'offers.manage', 'inventory.manage'],
      query: z.object({ q: z.string().max(60).optional(), categoryId: z.uuid().optional(), status: z.enum(['available', 'out_of_stock', 'unavailable', 'inactive']).optional(), page: z.coerce.number().int().min(1).default(1), pageSize: z.coerce.number().int().min(1).max(200).default(20) }),
    },
    async ({ user, query }) => {
      const rows = await sql<{ full: number }>(
        `SELECT m.id, m.name, m.base_price AS "basePrice", m.discount_price AS "discountPrice", m.food_type AS "foodType",
           m.availability_status AS "availabilityStatus", m.is_active AS "isActive", m.is_bestseller AS "isBestseller",
           m.is_chef_special AS "isChefSpecial", c.name AS category,
           (SELECT url FROM menu_item_images i WHERE i.menu_item_id = m.id ORDER BY is_cover DESC, sort_order LIMIT 1) AS "imageUrl",
           COUNT(*) OVER()::int AS "full"
         FROM menu_items m JOIN categories c ON c.id = m.category_id
         WHERE m.cafe_id = :cafeId AND m.deleted_at IS NULL
           ${query.q ? 'AND m.name ILIKE :q' : ''} ${query.categoryId ? 'AND m.category_id = :categoryId' : ''}
           ${query.status === 'inactive' ? 'AND NOT m.is_active' : query.status ? 'AND m.availability_status = :status' : ''}
         ORDER BY c.sort_order, m.sort_order, m.name LIMIT :limit OFFSET :offset`,
        { cafeId: user.cafeId, q: `%${query.q}%`, categoryId: query.categoryId, status: query.status, limit: query.pageSize, offset: (query.page - 1) * query.pageSize },
      );
      return { rows, total: rows[0]?.full ?? 0 };
    },
  ),

  route('GET', '/admin/menu-items/:id', { summary: 'Full menu item for editing', auth: 'staff', permission: ['menu.manage', 'inventory.manage'] }, async ({ user, params }) => {
    const item = await itemParams(user.cafeId, params.id);
    const where = { menuItemId: item.id };
    const [variants, images, ingredients, groups, allergens, recipe] = await Promise.all([
      db().MenuItemVariants.findAll({ where, order: [['sortOrder', 'ASC']] }),
      db().MenuItemImages.findAll({ where, order: [['sortOrder', 'ASC']] }),
      db().MenuItemIngredients.findAll({ where, order: [['sortOrder', 'ASC']] }),
      db().MenuItemAddonGroups.findAll({ where, order: [['sortOrder', 'ASC']] }),
      db().MenuItemAllergens.findAll({ where }),
      db().RecipeItems.findAll({ where }),
    ]);
    return {
      ...item.get({ plain: true }),
      variants,
      images,
      ingredients,
      addonGroupIds: groups.map((g) => g.addonGroupId),
      allergenIds: allergens.map((a) => a.allergenId),
      recipe: recipe.map((r) => ({ ingredientId: r.ingredientId, quantity: r.quantity, variantName: variants.find((v) => v.id === r.variantId)?.name ?? null })),
    };
  }),

  route('POST', '/admin/menu-items', { summary: 'Create a menu item', auth: 'staff', permission: 'menu.manage', body: itemSchema }, async ({ user, body }) => {
    const id = await tx(async (t) => {
      const item = await saveItem(user.cafeId, null, body, t);
      await audit(user, 'menu.create', 'menu_item', item.id, { name: item.name }, t);
      return item.id;
    });
    await changed();
    return { id };
  }),

  route('PUT', '/admin/menu-items/:id', { summary: 'Save a menu item', auth: 'staff', permission: 'menu.manage', body: itemSchema }, async ({ user, params, body }) => {
    await tx(async (t) => {
      const item = await saveItem(user.cafeId, params.id, body, t);
      await audit(user, 'menu.update', 'menu_item', item.id, { price: item.basePrice }, t);
    });
    await changed();
    return { id: params.id };
  }),

  route('PUT', '/admin/menu-items/:id/recipe', { summary: 'Save the internal recipe (confidential)', auth: 'staff', permission: 'inventory.manage', body: z.object({ lines: recipeSchema }) }, async ({ user, params, body }) => {
    await itemParams(user.cafeId, params.id);
    await tx(async (t) => {
      const variants = await db().MenuItemVariants.findAll({ where: { menuItemId: params.id }, transaction: t });
      const owned = await db().Ingredients.count({ where: { cafeId: user.cafeId, id: body.lines.map((l) => l.ingredientId) }, transaction: t });
      if (owned !== new Set(body.lines.map((l) => l.ingredientId)).size) throw notFound('Ingredient');
      await db().RecipeItems.destroy({ where: { menuItemId: params.id }, transaction: t });
      await db().RecipeItems.bulkCreate(
        body.lines.map((l) => {
          const variant = l.variantName ? variants.find((v) => v.name === l.variantName) : null;
          if (l.variantName && !variant) throw new AppError(`Save the item first: no size called ${l.variantName}`, 422, 'VALIDATION_ERROR');
          return { menuItemId: params.id, variantId: variant?.id ?? null, ingredientId: l.ingredientId, quantity: l.quantity };
        }),
        { transaction: t },
      );
      await audit(user, 'menu.recipe', 'menu_item', params.id, { lines: body.lines.length }, t);
    });
    await changed();
  }),

  route('POST', '/admin/menu-items/:id/duplicate', { summary: 'Duplicate a menu item (inactive copy)', auth: 'staff', permission: 'menu.manage' }, async ({ user, params }) => {
    const source = await itemParams(user.cafeId, params.id);
    const copy = await tx(async (t) => {
      const { id, createdAt, updatedAt, deletedAt, ...fields } = source.get({ plain: true });
      for (const unused of [id, createdAt, updatedAt, deletedAt]) void unused;
      const suffix = Date.now().toString(36).slice(-4);
      const item = await db().MenuItems.create({ ...fields, name: `${source.name} (copy)`, slug: `${source.slug}-${suffix}`, isActive: false }, { transaction: t });
      await sql(
        `WITH v AS (INSERT INTO menu_item_variants (menu_item_id, name, price, prep_minutes, serving_size, is_available, is_default, sort_order)
             SELECT :to, name, price, prep_minutes, serving_size, is_available, is_default, sort_order FROM menu_item_variants WHERE menu_item_id = :from AND deleted_at IS NULL),
           g AS (INSERT INTO menu_item_addon_groups (menu_item_id, addon_group_id, sort_order) SELECT :to, addon_group_id, sort_order FROM menu_item_addon_groups WHERE menu_item_id = :from),
           a AS (INSERT INTO menu_item_allergens (menu_item_id, allergen_id) SELECT :to, allergen_id FROM menu_item_allergens WHERE menu_item_id = :from),
           i AS (INSERT INTO menu_item_ingredients (menu_item_id, ingredient_id, name, image_url, description, is_public, sort_order)
             SELECT :to, ingredient_id, name, image_url, description, is_public, sort_order FROM menu_item_ingredients WHERE menu_item_id = :from),
           r AS (INSERT INTO recipe_items (menu_item_id, ingredient_id, quantity) SELECT :to, ingredient_id, quantity FROM recipe_items WHERE menu_item_id = :from AND variant_id IS NULL)
         SELECT 1 AS ok`,
        { from: source.id, to: item.id },
        t,
      );
      // Images are shared by URL; storage_key stays null so deleting the copy never removes the original file.
      await sql(
        `INSERT INTO menu_item_images (menu_item_id, url, alt, sort_order, is_cover, is_placeholder)
         SELECT :to, url, alt, sort_order, is_cover, is_placeholder FROM menu_item_images WHERE menu_item_id = :from RETURNING id`,
        { from: source.id, to: item.id },
        t,
      );
      await audit(user, 'menu.duplicate', 'menu_item', item.id, { from: source.id }, t);
      return item;
    });
    await changed();
    return { id: copy.id };
  }),

  route('DELETE', '/admin/menu-items/:id', { summary: 'Remove a menu item (order history is kept)', auth: 'staff', permission: 'menu.manage' }, async ({ user, params }) => {
    const item = await itemParams(user.cafeId, params.id);
    await item.destroy();
    await audit(user, 'menu.delete', 'menu_item', item.id, { name: item.name });
    await changed();
  }),

  // Multipart upload: handled from the raw request rather than a JSON schema.
  route('POST', '/admin/menu-items/:id/images', { summary: 'Upload images (multipart field "files")', auth: 'staff', permission: 'menu.manage', limit: [30, 60] }, async ({ user, params, req }) => {
    const item = await itemParams(user.cafeId, params.id);
    const files = (await req.formData()).getAll('files').filter((f): f is File => f instanceof File);
    const existing = await db().MenuItemImages.findAll({ where: { menuItemId: item.id } });
    const real = existing.filter((i) => !i.isPlaceholder);
    if (!files.length) throw new AppError('Choose at least one image');
    if (real.length + files.length > 8) throw conflict('An item can have at most 8 images');
    let order = real.length;
    for (const file of files) {
      const { key, url } = await saveUpload(file, 'image');
      // The first real photo replaces the demo illustrations.
      if (order === 0) await db().MenuItemImages.destroy({ where: { menuItemId: item.id, isPlaceholder: true } });
      await db().MenuItemImages.create({ menuItemId: item.id, url, storageKey: key, alt: item.name, sortOrder: order, isCover: order === 0 });
      order++;
    }
    await changed();
  }),

  route('PUT', '/admin/menu-items/:id/images', { summary: 'Reorder images and choose the cover', auth: 'staff', permission: 'menu.manage', body: z.object({ order: z.array(z.uuid()).max(20), coverId: z.uuid() }) }, async ({ user, params, body }) => {
    await itemParams(user.cafeId, params.id);
    await tx(async (t) => {
      await db().MenuItemImages.update({ isCover: false }, { where: { menuItemId: params.id }, transaction: t });
      for (const [sortOrder, id] of body.order.entries()) await db().MenuItemImages.update({ sortOrder }, { where: { id, menuItemId: params.id }, transaction: t });
      await db().MenuItemImages.update({ isCover: true }, { where: { id: body.coverId, menuItemId: params.id }, transaction: t });
    });
    await changed();
  }),

  route('DELETE', '/admin/menu-items/:id/images/:imageId', { summary: 'Delete an image', auth: 'staff', permission: 'menu.manage' }, async ({ user, params }) => {
    await itemParams(user.cafeId, params.id);
    const image = await db().MenuItemImages.findOne({ where: { id: params.imageId, menuItemId: params.id } });
    if (!image) throw notFound('Image');
    await image.destroy();
    if (image.isCover) {
      const next = await db().MenuItemImages.findOne({ where: { menuItemId: params.id }, order: [['sortOrder', 'ASC']] });
      await next?.update({ isCover: true });
    }
    await deleteStored(image.storageKey);
    await changed();
  }),

  route('PUT', '/admin/categories/order', { summary: 'Save the category order', auth: 'staff', permission: 'menu.manage', body: z.object({ ids: z.array(z.uuid()).max(100) }) }, async ({ user, body }) => {
    await tx(async (t) => {
      for (const [sortOrder, id] of body.ids.entries()) await db().Categories.update({ sortOrder }, { where: { id, cafeId: user.cafeId }, transaction: t });
    });
    await changed();
  }),
];
