'use client';

import Link from 'next/link';
import { MotionConfig, motion } from 'framer-motion';
import { ArrowLeft, Printer } from 'lucide-react';

export interface QrCard {
  id: string;
  name: string;
  seats: number;
  path: string;
  qr: string;
}

export function QrBoard({ cafeName, tables, picked }: { cafeName: string; tables: QrCard[]; picked: string | null }) {
  return (
    <MotionConfig reducedMotion="user">
      <main className="mx-auto max-w-[88rem] px-5 py-8">
        <nav className="mb-8 flex items-center justify-between print:hidden">
          <Link href="/" className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline"><ArrowLeft className="size-4" /> Back</Link>
          <button onClick={() => window.print()} className="inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold hover:bg-secondary"><Printer className="size-4" /> Print</button>
        </nav>

        <motion.header initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} className="mb-8">
          <p className="text-sm font-semibold uppercase tracking-widest text-secondary-foreground/70">{cafeName}</p>
          <h1 className="font-display text-4xl font-semibold">Scan at your table</h1>
          <p className="mt-2 max-w-xl text-muted-foreground">
            {picked ? <>You picked <strong className="capitalize text-foreground">{picked}</strong>. Scan your table&apos;s code to find it on the menu and order.</> : 'Scan your table’s code with your phone camera to open the menu and order.'}
          </p>
        </motion.header>

        {tables.length === 0 ? (
          <p className="rounded-2xl border border-dashed p-8 text-center text-muted-foreground">No tables are set up yet. Run the seed or add tables in the admin dashboard.</p>
        ) : (
          <motion.ul initial="hidden" animate="show" variants={{ show: { transition: { staggerChildren: 0.07 } } }} className="grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4">
            {tables.map((t) => (
              <motion.li key={t.id} variants={{ hidden: { opacity: 0, scale: 0.9, y: 20 }, show: { opacity: 1, scale: 1, y: 0, transition: { type: 'spring', stiffness: 260, damping: 22 } } }} className="break-inside-avoid">
                <motion.a
                  href={t.path}
                  whileHover={{ y: -6, rotate: -1 }}
                  whileTap={{ scale: 0.97 }}
                  aria-label={`Open the menu for ${t.name}`}
                  className="flex flex-col items-center gap-3 rounded-2xl border bg-card p-4 shadow-[0_2px_12px_rgb(60_40_20/0.06)] transition-shadow hover:shadow-[0_14px_34px_rgb(60_40_20/0.16)]"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- generated data URL */}
                  <img src={t.qr} alt={`QR code for ${t.name}`} width={180} height={180} className="aspect-square w-full max-w-44 rounded-lg border bg-white p-1" />
                  <span className="rounded-full bg-primary px-5 py-1.5 font-display text-lg font-semibold tracking-wide text-primary-foreground shadow-sm">{t.name}</span>
                  <span className="text-xs text-muted-foreground">Seats {t.seats} · tap to open</span>
                </motion.a>
              </motion.li>
            ))}
          </motion.ul>
        )}
        <p className="mt-8 text-center text-xs text-muted-foreground print:hidden">On a phone? Use the camera app, or tap a card to open that table&apos;s menu directly.</p>
      </main>
    </MotionConfig>
  );
}
