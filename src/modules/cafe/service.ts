import { db, type Transaction } from '@/database';
import { notFound } from '@/lib/errors';
import { cached } from '@/lib/ttl-cache';
import { inWindow, localParts } from '@/lib/time';

/** This release runs a single cafe; every query is still scoped by cafe id so more can be added later. */
async function loadCafe(transaction?: Transaction) {
  const cafe = await db().Cafes.findOne({ order: [['createdAt', 'ASC']], transaction });
  if (!cafe) throw notFound('Cafe (run the seeders first)');
  const settings = await db().CafeSettings.findOne({ where: { cafeId: cafe.id }, transaction });
  if (!settings) throw notFound('Cafe settings');
  return { id: cafe.id, name: cafe.name, isDemo: cafe.isDemo, settings: settings.get({ plain: true }) };
}

/** Read on nearly every request but rarely changed, so reads outside a transaction are cached for a few seconds. */
export function getCafe(transaction?: Transaction) {
  return transaction ? loadCafe(transaction) : cached('cafe', 15_000, () => loadCafe());
}

export type Cafe = Awaited<ReturnType<typeof loadCafe>>;

export async function openingStatus(cafe: Cafe, now = new Date()) {
  const local = localParts(now, cafe.settings.timezone);
  const [holiday, hours] = await Promise.all([
    db().Holidays.findOne({ where: { cafeId: cafe.id, date: local.date } }),
    db().BusinessHours.findOne({ where: { cafeId: cafe.id, dayOfWeek: local.dow } }),
  ]);
  const open = !holiday && !!hours && !hours.isClosed && inWindow(local.time, hours.opensAt, hours.closesAt);
  return {
    isOpen: open,
    holiday: holiday?.reason ?? null,
    opensAt: hours?.opensAt.slice(0, 5) ?? null,
    closesAt: hours?.closesAt.slice(0, 5) ?? null,
    orderingEnabled: cafe.settings.orderingEnabled,
  };
}

/** Public-safe subset of the settings. */
export function publicCafe(cafe: Cafe) {
  const s = cafe.settings;
  return {
    id: cafe.id,
    name: cafe.name,
    isDemo: cafe.isDemo,
    tagline: s.tagline,
    description: s.description,
    welcomeMessage: s.welcomeMessage,
    logoUrl: s.logoUrl,
    coverUrl: s.coverUrl,
    address: [s.address, s.city, s.state].filter(Boolean).join(', '),
    phone: s.phone,
    email: s.email,
    supportInfo: s.supportInfo,
    social: (s.social ?? {}) as Record<string, string>,
    currency: s.currency,
    menuLayout: s.menuLayout as 'grid' | 'list',
    featuredSections: s.featuredSections as string[],
    bannerText: s.bannerText,
    googleReviewUrl: s.googleReviewUrl,
    taxInclusive: s.taxInclusive,
    taxBps: s.cgstBps + s.sgstBps,
    onlinePaymentEnabled: s.onlinePaymentEnabled,
    cashPaymentEnabled: s.cashPaymentEnabled,
    splitPaymentEnabled: s.splitPaymentEnabled,
    customerNotifications: s.customerNotifications,
    colors: { primary: s.primaryColor, secondary: s.secondaryColor, accent: s.accentColor, background: s.backgroundColor },
  };
}

export type PublicCafe = ReturnType<typeof publicCafe>;
