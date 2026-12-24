import { db, sql } from '@/database';
import { inWindow, localParts } from '@/lib/time';
import type { Cafe } from '@/modules/cafe/service';

export interface MenuAddonGroup {
  id: string;
  name: string;
  selection: 'single' | 'multi';
  minSelect: number;
  maxSelect: number;
  addons: { id: string; name: string; price: number; isAvailable: boolean }[];
}

export interface MenuItem {
  id: string;
  categoryId: string;
  name: string;
  slug: string;
  shortDescription: string;
  description: string;
  price: number;
  discountPrice: number | null;
  foodType: 'veg' | 'non_veg' | 'egg';
  prepMinutes: number;
  servingSize: string;
  spicyLevel: number;
  taxRateBps: number;
  isBestseller: boolean;
  isChefSpecial: boolean;
  isFeatured: boolean;
  isRecommended: boolean;
  isCombo: boolean;
  available: boolean;
  unavailableReason: string | null;
  images: { id: string; url: string; alt: string; isCover: boolean; isPlaceholder: boolean }[];
  variants: { id: string; name: string; price: number; prepMinutes: number | null; servingSize: string; isAvailable: boolean; isDefault: boolean }[];
  addonGroups: MenuAddonGroup[];
  ingredients: { name: string; imageUrl: string | null; description: string }[];
  allergens: string[];
}

export interface MenuCategory {
  id: string;
  parentId: string | null;
  name: string;
  slug: string;
  description: string;
  imageUrl: string | null;
  available: boolean;
}

/** Items (and variants) whose recipe cannot currently be made from non-expired, unreserved stock. */
async function outOfStockByRecipe(cafeId: string) {
  const rows = await sql<{ itemId: string; variantId: string | null }>(
    `SELECT r.menu_item_id AS "itemId", r.variant_id AS "variantId"
     FROM recipe_items r JOIN ingredients i ON i.id = r.ingredient_id
     LEFT JOIN (SELECT ingredient_id, SUM(quantity_remaining) AS expired FROM stock_batches
                WHERE expiry_date < CURRENT_DATE GROUP BY ingredient_id) x ON x.ingredient_id = i.id
     WHERE i.cafe_id = :cafeId AND r.menu_item_id IS NOT NULL
       AND i.quantity_on_hand - i.quantity_reserved - COALESCE(x.expired, 0) < r.quantity`,
    { cafeId },
  );
  return new Set(rows.map((r) => `${r.itemId}:${r.variantId ?? ''}`));
}

/** The complete customer menu in one payload, so search, filters and item details are instant on the phone. */
export async function getMenu(cafe: Cafe, now = new Date()): Promise<{ categories: MenuCategory[]; items: MenuItem[] }> {
  const m = db();
  const local = localParts(now, cafe.settings.timezone);
  const where = { cafeId: cafe.id };
  const [categories, items, groups, links, allergens, itemAllergens, shortages] = await Promise.all([
    m.Categories.findAll({ where: { ...where, isActive: true }, order: [['sortOrder', 'ASC'], ['name', 'ASC']] }),
    m.MenuItems.findAll({ where: { ...where, isActive: true }, order: [['sortOrder', 'ASC'], ['name', 'ASC']] }),
    m.AddonGroups.findAll({ where, include: [{ model: m.Addons, as: 'addons' }] }),
    sql<{ menuItemId: string; addonGroupId: string }>(
      `SELECT menu_item_id AS "menuItemId", addon_group_id AS "addonGroupId" FROM menu_item_addon_groups ORDER BY sort_order`,
    ),
    m.Allergens.findAll({ where }),
    m.MenuItemAllergens.findAll(),
    cafe.settings.autoMenuAvailability ? outOfStockByRecipe(cafe.id) : Promise.resolve(new Set<string>()),
  ]);

  const ids = items.map((i) => i.id);
  const [images, variants, ingredients] = await Promise.all([
    m.MenuItemImages.findAll({ where: { menuItemId: ids }, order: [['isCover', 'DESC'], ['sortOrder', 'ASC']] }),
    m.MenuItemVariants.findAll({ where: { menuItemId: ids }, order: [['sortOrder', 'ASC']] }),
    m.MenuItemIngredients.findAll({ where: { menuItemId: ids, isPublic: true }, order: [['sortOrder', 'ASC']] }),
  ]);

  const byItem = <T extends { menuItemId: string }>(rows: T[]) => {
    const map = new Map<string, T[]>();
    for (const r of rows) map.set(r.menuItemId, [...(map.get(r.menuItemId) ?? []), r]);
    return map;
  };
  const imageMap = byItem(images);
  const variantMap = byItem(variants);
  const ingredientMap = byItem(ingredients);
  const groupMap = new Map(
    groups.map((g) => {
      const addons = ((g as unknown as { addons: { id: string; name: string; price: number; isAvailable: boolean; sortOrder: number }[] }).addons ?? [])
        .slice()
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((a) => ({ id: a.id, name: a.name, price: a.price, isAvailable: a.isAvailable }));
      return [g.id, { id: g.id, name: g.name, selection: g.selection as 'single' | 'multi', minSelect: g.minSelect, maxSelect: g.maxSelect, addons }];
    }),
  );
  const allergenName = new Map(allergens.map((a) => [a.id, a.name]));
  const categoryAvailable = new Map(categories.map((c) => [c.id, inWindow(local.time, c.availableFrom, c.availableTo)]));

  return {
    categories: categories.map((c) => ({
      id: c.id,
      parentId: c.parentId,
      name: c.name,
      slug: c.slug,
      description: c.description,
      imageUrl: c.imageUrl,
      available: categoryAvailable.get(c.id)!,
    })),
    items: items
      .filter((i) => categoryAvailable.has(i.categoryId))
      .map((i) => {
        const vs = (variantMap.get(i.id) ?? []).map((v) => ({
          id: v.id,
          name: v.name,
          price: v.price,
          prepMinutes: v.prepMinutes,
          servingSize: v.servingSize,
          isAvailable: v.isAvailable && !shortages.has(`${i.id}:${v.id}`),
          isDefault: v.isDefault,
        }));
        let reason: string | null = null;
        if (i.availabilityStatus === 'out_of_stock') reason = 'Out of stock';
        else if (i.availabilityStatus === 'unavailable') reason = 'Temporarily unavailable';
        else if (!categoryAvailable.get(i.categoryId) || !inWindow(local.time, i.availableFrom, i.availableTo)) reason = 'Not served at this time';
        else if (shortages.has(`${i.id}:`) || (vs.length && vs.every((v) => !v.isAvailable))) reason = 'Out of stock';
        return {
          id: i.id,
          categoryId: i.categoryId,
          name: i.name,
          slug: i.slug,
          shortDescription: i.shortDescription,
          description: i.description,
          price: i.basePrice,
          discountPrice: i.discountPrice,
          foodType: i.foodType as MenuItem['foodType'],
          prepMinutes: i.prepMinutes,
          servingSize: i.servingSize,
          spicyLevel: i.spicyLevel,
          taxRateBps: i.taxRateBps ?? cafe.settings.cgstBps + cafe.settings.sgstBps,
          isBestseller: i.isBestseller,
          isChefSpecial: i.isChefSpecial,
          isFeatured: i.isFeatured,
          isRecommended: i.isRecommended,
          isCombo: i.isCombo,
          available: reason === null,
          unavailableReason: reason,
          images: (imageMap.get(i.id) ?? []).map((x) => ({ id: x.id, url: x.url, alt: x.alt, isCover: x.isCover, isPlaceholder: x.isPlaceholder })),
          variants: vs,
          addonGroups: links.filter((l) => l.menuItemId === i.id).flatMap((l) => groupMap.get(l.addonGroupId) ?? []),
          ingredients: (ingredientMap.get(i.id) ?? []).map((x) => ({ name: x.name, imageUrl: x.imageUrl, description: x.description })),
          allergens: itemAllergens.filter((a) => a.menuItemId === i.id).flatMap((a) => allergenName.get(a.allergenId) ?? []),
        };
      }),
  };
}

/** Variant price replaces the base price; a percentage item discount carries over to variants. */
export function unitPriceOf(item: { price: number; discountPrice: number | null }, variant?: { price: number } | null) {
  const base = variant?.price ?? item.price;
  if (item.discountPrice === null) return base;
  return Math.max(0, base - (item.price - item.discountPrice));
}
