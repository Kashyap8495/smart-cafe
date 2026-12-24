import pg from 'pg';
import { Sequelize, QueryTypes, type Transaction } from 'sequelize';
import { env } from '@/config/env';
import { defineModels } from './models/generated';

// BIGINT (money, counters) and NUMERIC (stock quantities) are well inside the safe integer range here.
pg.types.setTypeParser(20, Number);
pg.types.setTypeParser(1700, Number);
pg.defaults.parseInt8 = true;

function create() {
  const e = env();
  const sequelize = new Sequelize(e.DATABASE_URL, {
    dialect: 'postgres',
    dialectModule: pg,
    logging: false,
    pool: { max: e.DATABASE_POOL_MAX, min: 0, idle: 10_000, acquire: 30_000 },
    dialectOptions: e.DATABASE_SSL ? { ssl: { require: true } } : {},
  });
  const models = defineModels(sequelize);
  const m = models;
  m.MenuItems.hasMany(m.MenuItemImages, { as: 'images', foreignKey: 'menuItemId' });
  m.MenuItems.hasMany(m.MenuItemVariants, { as: 'variants', foreignKey: 'menuItemId' });
  m.MenuItems.hasMany(m.MenuItemIngredients, { as: 'ingredients', foreignKey: 'menuItemId' });
  m.AddonGroups.hasMany(m.Addons, { as: 'addons', foreignKey: 'addonGroupId' });
  m.Orders.hasMany(m.OrderItems, { as: 'items', foreignKey: 'orderId' });
  m.OrderItems.hasMany(m.OrderItemAddons, { as: 'addons', foreignKey: 'orderItemId' });
  return { sequelize, models };
}

// Survive hot reloads in development without opening a new pool each time.
const globalDb = globalThis as unknown as { smartCafeDb?: ReturnType<typeof create> };
const instance = () => (globalDb.smartCafeDb ??= create());

export const db = () => instance().models;
export const sequelize = () => instance().sequelize;

export function tx<T>(work: (t: Transaction) => Promise<T>): Promise<T> {
  return sequelize().transaction(work);
}

/** Parameterised SQL (named `:params`); values are always escaped by Sequelize. */
export function sql<T extends object = Record<string, unknown>>(
  query: string,
  replacements: Record<string, unknown> = {},
  transaction?: Transaction,
): Promise<T[]> {
  return sequelize().query<T>(query, { replacements, transaction, type: QueryTypes.SELECT });
}

export type { Transaction };
