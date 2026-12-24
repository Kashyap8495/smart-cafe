/** Pure bill calculation shared by the server (authoritative) and the client (estimates). */
import { allocate, mulDiv } from './money';
import { inWindow, localParts } from './time';

export interface PriceLine {
  key: string;
  menuItemId: string | null;
  categoryId: string | null;
  /** Price of one unit including add-ons. */
  unitPrice: number;
  quantity: number;
  taxRateBps: number;
  complimentary?: boolean;
  orderedAt?: Date;
}

export interface OfferRule {
  id: string;
  name: string;
  type: 'fixed' | 'percentage' | 'item' | 'category' | 'combo' | 'happy_hour' | 'bogo';
  valueType: 'fixed' | 'percentage';
  /** Paise, or basis points when valueType is percentage. */
  value: number;
  couponCode: string | null;
  startsAt: Date;
  endsAt: Date;
  happyFrom: string | null;
  happyTo: string | null;
  minOrderAmount: number;
  maxDiscount: number | null;
  usageLimit: number | null;
  usedCount: number;
  itemIds: string[];
  categoryIds: string[];
  stackable: boolean;
  isActive: boolean;
}

export interface ManualDiscount {
  id: string;
  type: 'fixed' | 'percentage';
  value: number;
  reason: string;
}

export interface BillInput {
  lines: PriceLine[];
  offers?: OfferRule[];
  couponCode?: string | null;
  manualDiscounts?: ManualDiscount[];
  taxInclusive: boolean;
  rounding: 'none' | 'nearest_rupee';
  timeZone?: string;
  now?: Date;
}

export interface BillLine extends PriceLine {
  subtotal: number;
  discount: number;
  taxable: number;
  tax: number;
  total: number;
}

export interface Bill {
  lines: BillLine[];
  subtotal: number;
  discountTotal: number;
  discountLines: { label: string; amount: number; offerId?: string }[];
  taxableTotal: number;
  cgst: number;
  sgst: number;
  taxTotal: number;
  rounding: number;
  total: number;
}

export function offerIsLive(o: OfferRule, now: Date): boolean {
  return o.isActive && o.startsAt <= now && o.endsAt >= now && (o.usageLimit === null || o.usedCount < o.usageLimit);
}

const inScope = (o: OfferRule, l: PriceLine) =>
  (o.itemIds.length === 0 && o.categoryIds.length === 0) ||
  (l.menuItemId !== null && o.itemIds.includes(l.menuItemId)) ||
  (l.categoryId !== null && o.categoryIds.includes(l.categoryId));

/** Discount per line (same order as `lines`) for a single offer. */
function offerDiscounts(o: OfferRule, lines: PriceLine[], gross: number[], tz: string, now: Date): number[] {
  const zero = lines.map(() => 0);
  const subtotal = gross.reduce((a, b) => a + b, 0);
  if (subtotal < o.minOrderAmount) return zero;

  const eligible = lines.map((l, i) => {
    if (gross[i] === 0) return false;
    if (o.type === 'happy_hour') {
      const t = localParts(l.orderedAt ?? now, tz).time;
      return inScope(o, l) && inWindow(t, o.happyFrom, o.happyTo);
    }
    return inScope(o, l);
  });
  const perLine = (i: number) =>
    o.valueType === 'percentage' ? mulDiv(gross[i], o.value, 10000) : Math.min(gross[i], o.value * lines[i].quantity);

  let result = zero.slice();
  if (o.type === 'bogo') {
    const byItem = new Map<string, number[]>();
    lines.forEach((l, i) => {
      if (eligible[i] && l.menuItemId) byItem.set(l.menuItemId, [...(byItem.get(l.menuItemId) ?? []), i]);
    });
    for (const idx of byItem.values()) {
      let free = Math.floor(idx.reduce((n, i) => n + lines[i].quantity, 0) / 2);
      for (const i of [...idx].sort((a, b) => lines[a].unitPrice - lines[b].unitPrice)) {
        const units = Math.min(free, lines[i].quantity);
        result[i] = units * lines[i].unitPrice;
        free -= units;
      }
    }
  } else if (o.type === 'combo') {
    if (o.itemIds.length < 2) return zero;
    const qty = (id: string) => lines.reduce((n, l) => n + (l.menuItemId === id ? l.quantity : 0), 0);
    const sets = Math.min(...o.itemIds.map(qty));
    if (sets < 1) return zero;
    const setValue = lines.map((l, i) => {
      const id = l.menuItemId;
      if (!id || !o.itemIds.includes(id) || gross[i] === 0) return 0;
      return mulDiv(gross[i], sets, qty(id));
    });
    const value = setValue.reduce((a, b) => a + b, 0);
    const amount = o.valueType === 'percentage' ? mulDiv(value, o.value, 10000) : Math.min(value, o.value * sets);
    result = allocate(amount, setValue);
  } else if (o.type === 'item' || o.type === 'category' || o.type === 'happy_hour') {
    result = lines.map((_, i) => (eligible[i] ? perLine(i) : 0));
  } else {
    const weights = lines.map((_, i) => (eligible[i] ? gross[i] : 0));
    const base = weights.reduce((a, b) => a + b, 0);
    const amount = o.valueType === 'percentage' ? mulDiv(base, o.value, 10000) : Math.min(base, o.value);
    result = allocate(amount, weights);
  }

  const total = result.reduce((a, b) => a + b, 0);
  return o.maxDiscount !== null && total > o.maxDiscount ? allocate(o.maxDiscount, result) : result;
}

export function computeBill(input: BillInput): Bill {
  const now = input.now ?? new Date();
  const tz = input.timeZone ?? 'Asia/Kolkata';
  const { lines } = input;
  const listed = lines.map((l) => l.unitPrice * l.quantity);
  const gross = lines.map((l, i) => (l.complimentary ? 0 : listed[i]));
  const discount = lines.map(() => 0);
  const discountLines: Bill['discountLines'] = [];

  const comp = listed.reduce((n, v, i) => n + (lines[i].complimentary ? v : 0), 0);
  if (comp > 0) discountLines.push({ label: 'Complimentary items', amount: comp });

  const code = input.couponCode?.trim().toUpperCase();
  const evaluated = (input.offers ?? [])
    .filter((o) => offerIsLive(o, now) && (!o.couponCode || o.couponCode.toUpperCase() === code))
    .map((o) => {
      const parts = offerDiscounts(o, lines, gross, tz, now);
      return { offer: o, parts, amount: parts.reduce((a, b) => a + b, 0) };
    })
    .filter((e) => e.amount > 0);

  // Stacking rule: the customer gets whichever is larger, all stackable offers together or the best exclusive one.
  const stackable = evaluated.filter((e) => e.offer.stackable);
  const best = evaluated.filter((e) => !e.offer.stackable).sort((a, b) => b.amount - a.amount)[0];
  const stackTotal = stackable.reduce((n, e) => n + e.amount, 0);
  const chosen = best && best.amount > stackTotal ? [best] : stackable;

  for (const { offer, parts } of chosen) {
    let applied = 0;
    parts.forEach((p, i) => {
      const take = Math.min(p, gross[i] - discount[i]);
      discount[i] += take;
      applied += take;
    });
    if (applied > 0) discountLines.push({ label: offer.name, amount: applied, offerId: offer.id });
  }

  for (const d of input.manualDiscounts ?? []) {
    const remaining = gross.map((g, i) => g - discount[i]);
    const base = remaining.reduce((a, b) => a + b, 0);
    const amount = d.type === 'percentage' ? mulDiv(base, d.value, 10000) : Math.min(base, d.value);
    if (amount <= 0) continue;
    allocate(amount, remaining).forEach((p, i) => (discount[i] += p));
    discountLines.push({ label: d.reason || 'Discount', amount });
  }

  const out: BillLine[] = lines.map((l, i) => {
    const net = gross[i] - discount[i];
    const tax = input.taxInclusive
      ? mulDiv(net, l.taxRateBps, 10000 + l.taxRateBps)
      : mulDiv(net, l.taxRateBps, 10000);
    const taxable = input.taxInclusive ? net - tax : net;
    return { ...l, subtotal: listed[i], discount: listed[i] - net, taxable, tax, total: taxable + tax };
  });

  const sum = (f: (l: BillLine) => number) => out.reduce((n, l) => n + f(l), 0);
  const taxTotal = sum((l) => l.tax);
  const cgst = Math.floor(taxTotal / 2);
  const exact = sum((l) => l.total);
  const total = input.rounding === 'nearest_rupee' ? mulDiv(exact, 1, 100) * 100 : exact;

  return {
    lines: out,
    subtotal: sum((l) => l.subtotal),
    discountTotal: sum((l) => l.discount),
    discountLines,
    taxableTotal: sum((l) => l.taxable),
    cgst,
    sgst: taxTotal - cgst,
    taxTotal,
    rounding: total - exact,
    total,
  };
}
