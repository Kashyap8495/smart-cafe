'use client';

import { useCallback, useSyncExternalStore } from 'react';
import type { MenuItem } from '@/modules/menu/service';

export interface CartLine {
  key: string;
  menuItemId: string;
  variantId: string | null;
  addonIds: string[];
  instructions: string;
  quantity: number;
}

const lineKey = (l: Omit<CartLine, 'key' | 'quantity'>) => [l.menuItemId, l.variantId ?? '', [...l.addonIds].sort().join('+'), l.instructions.trim().toLowerCase()].join('|');

const EMPTY: CartLine[] = [];
const cache = new Map<string, { raw: string | null; lines: CartLine[] }>();
const listeners = new Set<() => void>();
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  window.addEventListener('storage', cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener('storage', cb);
  };
};

function read(key: string): CartLine[] {
  const raw = localStorage.getItem(key);
  const hit = cache.get(key);
  if (hit && hit.raw === raw) return hit.lines;
  let lines = EMPTY;
  try {
    lines = raw ? (JSON.parse(raw) as CartLine[]) : EMPTY;
  } catch {
    localStorage.removeItem(key);
  }
  cache.set(key, { raw, lines });
  return lines;
}

/** The cart lives only on the phone and is keyed by cafe and guest session, so it can never cross tables. */
export function useCart(scope: string | null) {
  const key = scope ? `sc-cart:${scope}` : null;
  const lines = useSyncExternalStore(subscribe, () => (key ? read(key) : EMPTY), () => EMPTY);

  const write = useCallback(
    (update: (current: CartLine[]) => CartLine[]) => {
      if (!key) return;
      const next = update(read(key)).filter((l) => l.quantity > 0);
      localStorage.setItem(key, JSON.stringify(next));
      listeners.forEach((l) => l());
    },
    [key],
  );

  return {
    lines,
    count: lines.reduce((n, l) => n + l.quantity, 0),
    add: (line: Omit<CartLine, 'key'>) =>
      write((all) => {
        const k = lineKey(line);
        return all.some((l) => l.key === k)
          ? all.map((l) => (l.key === k ? { ...l, quantity: Math.min(20, l.quantity + line.quantity) } : l))
          : [...all, { ...line, key: k }];
      }),
    replace: (oldKey: string, line: Omit<CartLine, 'key'>) =>
      write((all) => {
        const k = lineKey(line);
        const rest = all.filter((l) => l.key !== oldKey);
        const merged = rest.find((l) => l.key === k);
        if (merged) return rest.map((l) => (l.key === k ? { ...l, quantity: Math.min(20, l.quantity + line.quantity) } : l));
        return all.map((l) => (l.key === oldKey ? { ...line, key: k } : l));
      }),
    setQuantity: (k: string, quantity: number) => write((all) => all.map((l) => (l.key === k ? { ...l, quantity: Math.min(20, quantity) } : l))),
    clear: () => write(() => []),
  };
}

export type Cart = ReturnType<typeof useCart>;

export function describeLine(item: MenuItem | undefined, line: CartLine) {
  const variant = item?.variants.find((v) => v.id === line.variantId) ?? null;
  const addons = item?.addonGroups.flatMap((g) => g.addons).filter((a) => line.addonIds.includes(a.id)) ?? [];
  const base = variant?.price ?? item?.price ?? 0;
  const off = item && item.discountPrice !== null ? item.price - item.discountPrice : 0;
  const unit = Math.max(0, base - off) + addons.reduce((n, a) => n + a.price, 0);
  const missing =
    !item || !item.available || (item.variants.length > 0 && !variant?.isAvailable) || addons.length !== line.addonIds.length || addons.some((a) => !a.isAvailable);
  return { variant, addons, unit, missing };
}
