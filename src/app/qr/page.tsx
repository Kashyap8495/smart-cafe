import { notFound } from 'next/navigation';
import QRCode from 'qrcode';
import { env } from '@/config/env';
import { db } from '@/database';
import { getCafe } from '@/modules/cafe/service';
import { getStaff } from '@/server/auth';
import { BRAND } from '@/config/brand';
import { QrBoard } from '@/components/landing/qr-board';

export const metadata = { title: 'Table QR codes', robots: { index: false } };
export const dynamic = 'force-dynamic';

const TABLE_COUNT = 8;
const TTL_MS = 60_000;

/** Tables and their QR images change rarely, so a warm server instance reuses them for a minute instead of hitting the database each visit. */
let cache: { at: number; base: string; cards: { id: string; name: string; seats: number; path: string; qr: string }[] } | null = null;

async function tableCards() {
  const base = env().NEXT_PUBLIC_APP_URL.replace(/\/$/, '');
  if (cache && cache.base === base && Date.now() - cache.at < TTL_MS) return cache.cards;
  const cafe = await getCafe();
  const tables = await db().CafeTables.findAll({ where: { cafeId: cafe.id, isActive: true }, order: [['number', 'ASC']], limit: TABLE_COUNT });
  const cards = await Promise.all(
    tables.map(async (t) => {
      const path = `/menu/table/${t.qrToken}`;
      const qr = await QRCode.toDataURL(`${base}${path}`, { width: 360, margin: 1, errorCorrectionLevel: 'M', color: { dark: '#263A29', light: '#FFFFFF' } });
      return { id: t.id, name: t.name, seats: t.capacity, path, qr };
    }),
  );
  cache = { at: Date.now(), base, cards };
  return cards;
}

/**
 * Each QR holds a real table token, so it grants access to that table's ordering session.
 * Like /demo, it is only public in demo/development; in production only signed-in staff can see it.
 */
export default async function QrPage({ searchParams }: { searchParams: Promise<{ item?: string }> }) {
  const e = env();
  if (!e.demoEnabled && !(await getStaff())) notFound();

  const { item } = await searchParams;
  const cards = await tableCards();

  const picked = item ? item.replace(/-/g, ' ') : null;
  return <QrBoard cafeName={BRAND.name} tables={cards} picked={picked} />;
}
