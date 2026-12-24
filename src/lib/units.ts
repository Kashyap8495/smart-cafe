/** Stock is stored in a base unit (g, ml, piece, packet). Purchases may be entered in a larger unit. */
export type BaseUnit = 'g' | 'ml' | 'piece' | 'packet';

const FACTORS: Record<BaseUnit, Record<string, number>> = {
  g: { g: 1, kg: 1000 },
  ml: { ml: 1, L: 1000 },
  piece: { piece: 1, dozen: 12 },
  packet: { packet: 1 },
};

export const entryUnits = (base: BaseUnit) => Object.keys(FACTORS[base]);

export function toBaseQuantity(quantity: number, from: string, base: BaseUnit): number {
  const factor = FACTORS[base][from];
  if (!factor) throw new Error(`Cannot convert ${from} to ${base}`);
  // Stock quantities are stored with three decimals.
  return Math.round(quantity * factor * 1000) / 1000;
}
