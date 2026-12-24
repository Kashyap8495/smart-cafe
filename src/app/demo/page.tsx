import Link from 'next/link';
import { notFound } from 'next/navigation';
import QRCode from 'qrcode';
import { env } from '@/config/env';
import { db } from '@/database';
import { getCafe } from '@/modules/cafe/service';

export const metadata = { title: 'Demo access', robots: { index: false } };
export const dynamic = 'force-dynamic';

const ROLES = [
  { email: 'owner@dailybrew.example', title: 'Owner dashboard', text: 'Analytics, menu, inventory, staff, settings' },
  { email: 'manager@dailybrew.example', title: 'Manager dashboard', text: 'Daily operations with owner-assigned permissions' },
  { email: 'kitchen@dailybrew.example', title: 'Kitchen monitor', text: 'Live ticket board' },
  { email: 'staff@dailybrew.example', title: 'Staff dashboard', text: 'Tables, service requests and payments' },
];

/** Development and demo only. It does not exist in production. */
export default async function DemoPage() {
  const e = env();
  if (!e.demoEnabled) notFound();
  const cafe = await getCafe();
  const table = await db().CafeTables.findOne({ where: { cafeId: cafe.id, isActive: true, status: 'available' }, order: [['number', 'ASC']] });
  const path = table ? `/menu/table/${table.qrToken}` : null;
  const qr = path ? await QRCode.toDataURL(`${e.NEXT_PUBLIC_APP_URL.replace(/\/$/, '')}${path}`, { width: 320, margin: 1 }) : null;

  return (
    <main className="mx-auto max-w-3xl space-y-5 p-4 py-8">
      <header>
        <p className="inline-block rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900">DEMONSTRATION MODE</p>
        <h1 className="mt-2 font-display text-3xl font-semibold">{cafe.name}</h1>
        <p className="text-muted-foreground">Try the whole flow: order as a guest, cook it in the kitchen, serve and collect payment.</p>
      </header>
      {path && qr && (
        <section className="flex flex-col items-center gap-4 rounded-2xl border bg-card p-5 sm:flex-row">
          {/* eslint-disable-next-line @next/next/no-img-element -- generated data URL */}
          <img src={qr} alt={`Sample QR code for ${table!.name}`} className="size-40 rounded-lg border bg-white p-1" />
          <div className="space-y-2 text-center sm:text-left">
            <h2 className="font-display text-xl font-semibold">Customer menu · {table!.name}</h2>
            <p className="text-sm text-muted-foreground">Scan with a phone on the same network, or open it here.</p>
            <a href={path} target="_blank" rel="noreferrer" className="inline-block rounded-full bg-primary px-5 py-2.5 font-semibold text-primary-foreground">Open customer menu</a>
          </div>
        </section>
      )}
      <section className="grid gap-3 sm:grid-cols-2">
        {ROLES.map((r) => (
          <Link key={r.email} href="/auth/login" className="rounded-2xl border bg-card p-4 hover:shadow-md">
            <h2 className="font-semibold">{r.title}</h2>
            <p className="text-sm text-muted-foreground">{r.text}</p>
            <p className="mt-2 font-mono text-xs">{r.email}</p>
          </Link>
        ))}
      </section>
      <p className="rounded-xl border border-dashed p-3 text-sm">
        The password for every demo account is the <code>SEED_PASSWORD</code> value set in <code>.env</code> when the demo data was seeded. It is not shown here.
      </p>
    </main>
  );
}
