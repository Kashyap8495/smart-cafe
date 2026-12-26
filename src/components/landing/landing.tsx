'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { MotionConfig, motion } from 'framer-motion';
import { ArrowRight, Banknote, CalendarClock, Clock, CreditCard, MapPin, Navigation, Phone, QrCode, Star, Store, Truck, UtensilsCrossed } from 'lucide-react';
import { Img } from '@/components/shared/ui';
import { BRAND, CUISINES } from '@/config/brand';
import { formatMoney } from '@/lib/money';
import { PHOTOS } from '@/lib/photos';
import { Hero } from './hero';
import { QrScanner } from './qr-scanner';

const rise = { hidden: { opacity: 0, y: 28 }, show: { opacity: 1, y: 0, transition: { duration: 0.6, ease: [0.22, 1, 0.36, 1] as const } } };
const stagger = { hidden: {}, show: { transition: { staggerChildren: 0.09 } } };
const inView = { initial: 'hidden', whileInView: 'show', viewport: { once: true, margin: '-80px' } } as const;

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const SERVICE_ICONS = [Store, CalendarClock, Truck, CreditCard];
const STEPS = [
  { icon: QrCode, title: 'Scan', text: 'Every table has its own QR code. Point your phone camera at it.' },
  { icon: UtensilsCrossed, title: 'Order', text: 'Browse the menu and place your order from your seat. No app needed.' },
  { icon: Banknote, title: 'Pay at your table', text: 'The kitchen starts right away, and you settle the bill when you are done.' },
];

/** Open/closed in the restaurant's own timezone, so it is right wherever the visitor is. */
function useOpenStatus() {
  const [status, setStatus] = useState<{ open: boolean; text: string } | null>(null);
  useEffect(() => {
    const compute = () => {
      const parts = new Intl.DateTimeFormat('en-GB', { timeZone: BRAND.timezone, hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date());
      const now = Number(parts.find((p) => p.type === 'hour')!.value) * 60 + Number(parts.find((p) => p.type === 'minute')!.value);
      const open = now >= BRAND.opensAt && now < BRAND.closesAt;
      setStatus({ open, text: open ? 'Open now · closes 11:00 PM' : now < BRAND.opensAt ? 'Closed · opens today at 5:45 PM' : 'Closed · opens tomorrow at 5:45 PM' });
    };
    compute();
    const id = setInterval(compute, 60_000);
    return () => clearInterval(id);
  }, []);
  return status;
}

export function Landing() {
  const status = useOpenStatus();
  const [scan, setScan] = useState<{ open: boolean; picked?: string }>({ open: false });
  const openScan = (picked?: string) => setScan({ open: true, picked });
  const ticker = [...BRAND.cuisineTicker, ...BRAND.cuisineTicker, ...BRAND.cuisineTicker];

  const info: { icon: typeof Clock; label: string; value: string; tone?: string; href?: string }[] = [
    { icon: Clock, label: 'Today', value: status ? status.text : BRAND.hoursLabel, tone: status ? (status.open ? 'text-emerald-700' : 'text-amber-700') : '' },
    { icon: MapPin, label: 'Find us', value: BRAND.address.join(', '), href: BRAND.directionsUrl },
    { icon: Phone, label: 'Call us', value: BRAND.phone, href: BRAND.phoneHref },
    { icon: Star, label: 'Google rating', value: `${BRAND.googleRating.value} ★ (${BRAND.googleRating.count} reviews) · ${formatMoney(BRAND.costForTwo * 100)} for two` },
  ];

  return (
    <MotionConfig reducedMotion="user">
      <main className="overflow-x-clip bg-background text-foreground">
        <header className="absolute inset-x-0 top-0 z-30 mx-auto flex max-w-[88rem] items-center justify-between px-5 py-5 text-primary-foreground sm:px-8 lg:px-14">
          <span className="font-display text-xl font-semibold tracking-tight">{BRAND.name}</span>
          <nav className="flex items-center gap-2 text-sm font-medium">
            <a href="#cuisines" className="hidden rounded-full px-3 py-1.5 hover:bg-white/10 md:block">Cuisines</a>
            <a href="#visit" className="hidden rounded-full px-3 py-1.5 hover:bg-white/10 md:block">Visit</a>
            <button type="button" onClick={() => openScan()} className="inline-flex items-center gap-1.5 rounded-full bg-accent px-4 py-1.5 font-semibold text-[#1f2a1f] transition hover:brightness-110"><QrCode className="size-4" /> Scan QR</button>
          </nav>
        </header>

        <Hero onScan={() => openScan()} />

        {/* at-a-glance cards, floating over the hero edge */}
        <section className="relative z-10 -mt-24 px-5 sm:px-8 lg:px-14">
          <motion.ul {...inView} variants={stagger} className="mx-auto grid max-w-[88rem] gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:gap-5">
            {info.map((i) => {
              const body = (
                <>
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground"><i.icon className="size-5" /></span>
                  <span className="min-w-0">
                    <span className="block text-xs font-semibold uppercase tracking-widest text-muted-foreground">{i.label}</span>
                    <span className={`block font-semibold leading-snug ${i.tone ?? ''}`}>{i.value}</span>
                  </span>
                </>
              );
              const cls = 'flex h-full items-center gap-4 rounded-2xl border bg-card p-5 shadow-[0_10px_30px_rgb(60_40_20/0.12)] transition hover:-translate-y-1 hover:shadow-[0_18px_40px_rgb(60_40_20/0.18)]';
              return (
                <motion.li key={i.label} variants={rise}>
                  {i.href ? <a href={i.href} target={i.href.startsWith('http') ? '_blank' : undefined} rel="noreferrer" className={cls}>{body}</a> : <div className={cls}>{body}</div>}
                </motion.li>
              );
            })}
          </motion.ul>
        </section>

        <section aria-hidden className="mt-16 overflow-hidden border-y bg-secondary py-3">
          <motion.div className="flex w-max gap-10 whitespace-nowrap font-display text-xl text-secondary-foreground/70" animate={{ x: ['0%', '-33.333%'] }} transition={{ duration: 36, repeat: Infinity, ease: 'linear' }}>
            {ticker.map((t, n) => (
              <span key={n} className="flex items-center gap-10">{t}<span className="text-accent">✦</span></span>
            ))}
          </motion.div>
        </section>

        <section id="cuisines" className="mx-auto max-w-[88rem] scroll-mt-6 px-5 py-24 sm:px-8 lg:px-14">
          <motion.div {...inView} variants={rise} className="mb-12 max-w-2xl">
            <p className="text-sm font-semibold uppercase tracking-widest text-secondary-foreground/70">The kitchen</p>
            <h2 className="mt-2 font-display text-4xl font-semibold sm:text-5xl">Four cuisines, one menu.</h2>
            <p className="mt-3 text-lg text-muted-foreground">Pick a craving, then scan your table&apos;s QR code to see the full menu and order.</p>
          </motion.div>

          <motion.ul {...inView} variants={stagger} className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4 xl:gap-6">
            {CUISINES.map((c) => (
              <motion.li key={c.slug} variants={rise}>
                <motion.div whileHover={{ y: -8 }} transition={{ type: 'spring', stiffness: 300, damping: 22 }} className="h-full">
                  <button type="button" onClick={() => openScan(c.name)} className="group flex h-full w-full flex-col text-left overflow-hidden rounded-3xl border bg-card shadow-[0_2px_12px_rgb(60_40_20/0.06)] transition-shadow hover:shadow-[0_20px_44px_rgb(60_40_20/0.18)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                    <span className="relative block overflow-hidden">
                      <Img src={PHOTOS[c.photo]} alt={`${c.name} food`} className="aspect-[4/3] w-full transition duration-700 group-hover:scale-105" sizes="(max-width: 640px) 100vw, (max-width: 1280px) 50vw, 340px" />
                      <span className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/60 to-transparent" />
                      <span className="absolute bottom-3 left-4 font-display text-2xl font-semibold text-white">{c.name}</span>
                    </span>
                    <span className="flex flex-1 flex-col gap-4 p-5">
                      <span className="text-muted-foreground">{c.blurb}</span>
                      <span className="flex flex-wrap gap-2">
                        {c.dishes.map((d) => <span key={d} className="rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-secondary-foreground">{d}</span>)}
                      </span>
                      <span className="mt-auto inline-flex items-center gap-1.5 pt-2 text-sm font-bold text-primary">Order this <ArrowRight className="size-4 transition group-hover:translate-x-1" /></span>
                    </span>
                  </button>
                </motion.div>
              </motion.li>
            ))}
          </motion.ul>
        </section>

        <section className="bg-primary px-5 py-24 text-primary-foreground sm:px-8 lg:px-14">
          <div className="mx-auto max-w-[88rem]">
            <motion.div {...inView} variants={rise} className="mb-12 max-w-2xl">
              <p className="text-sm font-semibold uppercase tracking-widest text-primary-foreground/60">Ordering made easy</p>
              <h2 className="mt-2 font-display text-4xl font-semibold sm:text-5xl">Sit down. Scan. Eat.</h2>
            </motion.div>
            <motion.ol {...inView} variants={stagger} className="grid gap-6 md:grid-cols-3">
              {STEPS.map((s, i) => (
                <motion.li key={s.title} variants={rise} className="relative rounded-3xl bg-white/[0.07] p-7 ring-1 ring-white/10 backdrop-blur">
                  <span className="absolute right-6 top-4 font-display text-7xl font-semibold text-white/10">{i + 1}</span>
                  <span className="mb-5 flex size-12 items-center justify-center rounded-2xl bg-accent text-[#1f2a1f]"><s.icon className="size-6" /></span>
                  <h3 className="font-display text-2xl font-semibold">{s.title}</h3>
                  <p className="mt-2 text-primary-foreground/75">{s.text}</p>
                </motion.li>
              ))}
            </motion.ol>
            <motion.div {...inView} variants={rise} className="mt-10">
              <button type="button" onClick={() => openScan()} className="inline-flex items-center gap-2 rounded-full bg-accent px-7 py-3.5 font-bold text-[#1f2a1f] transition hover:brightness-110"><QrCode className="size-5" /> Scan your table&apos;s QR <ArrowRight className="size-4" /></button>
            </motion.div>
          </div>
        </section>

        <section className="mx-auto max-w-[88rem] px-5 py-24 sm:px-8 lg:px-14">
          <motion.h2 {...inView} variants={rise} className="mb-10 font-display text-4xl font-semibold sm:text-5xl">Eat your way.</motion.h2>
          <motion.ul {...inView} variants={stagger} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {BRAND.services.map((s, i) => {
              const Icon = SERVICE_ICONS[i];
              return (
                <motion.li key={s.title} variants={rise} className="rounded-2xl border bg-card p-6">
                  <Icon className="mb-4 size-7 text-secondary-foreground" />
                  <h3 className="font-semibold">{s.title}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{s.text}</p>
                </motion.li>
              );
            })}
          </motion.ul>
        </section>

        <section id="visit" className="scroll-mt-6 bg-secondary px-5 py-24 sm:px-8 lg:px-14">
          <div className="mx-auto grid max-w-[88rem] gap-10 lg:grid-cols-[1fr_1.2fr]">
            <motion.div {...inView} variants={stagger}>
              <motion.p variants={rise} className="text-sm font-semibold uppercase tracking-widest text-secondary-foreground/70">Visit us</motion.p>
              <motion.h2 variants={rise} className="mt-2 font-display text-4xl font-semibold sm:text-5xl">Come hungry.</motion.h2>
              <motion.address variants={rise} className="mt-6 flex gap-3 text-lg not-italic">
                <MapPin className="mt-1 size-5 shrink-0 text-primary" />
                <span>{BRAND.name}<br />{BRAND.address.map((l) => <span key={l} className="block text-muted-foreground">{l}</span>)}</span>
              </motion.address>
              <motion.dl variants={rise} className="mt-6 divide-y rounded-2xl border bg-card">
                {DAYS.map((d) => (
                  <div key={d} className="flex justify-between px-5 py-2.5 text-sm"><dt className="font-medium">{d}</dt><dd className="text-muted-foreground">{BRAND.hoursLabel}</dd></div>
                ))}
              </motion.dl>
              <motion.div variants={rise} className="mt-6 flex flex-wrap gap-3">
                <a href={BRAND.directionsUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 font-semibold text-primary-foreground transition hover:opacity-90"><Navigation className="size-4" /> Get directions</a>
                <a href={BRAND.phoneHref} className="inline-flex items-center gap-2 rounded-full border border-primary/40 px-6 py-3 font-semibold text-primary transition hover:bg-primary/5"><Phone className="size-4" /> {BRAND.phone}</a>
              </motion.div>
            </motion.div>
            <motion.div {...inView} variants={rise} className="min-h-80 overflow-hidden rounded-3xl border bg-card shadow-lg lg:min-h-full">
              <iframe title={`Map showing ${BRAND.name}`} src={BRAND.mapEmbedUrl} loading="lazy" referrerPolicy="no-referrer-when-downgrade" className="size-full min-h-80 border-0" />
            </motion.div>
          </div>
        </section>

        <footer className="bg-[#14100b] px-5 py-10 text-[#faf7f2]/70 sm:px-8 lg:px-14">
          <div className="mx-auto flex max-w-[88rem] flex-wrap items-center justify-between gap-4 text-sm">
            <span className="font-display text-lg font-semibold text-[#faf7f2]">{BRAND.name}</span>
            <span>{BRAND.address.join(', ')} · <a href={BRAND.phoneHref} className="underline-offset-4 hover:underline">{BRAND.phone}</a></span>
            <span>© {new Date().getFullYear()} {BRAND.name} · <Link href="/qr" className="underline-offset-4 hover:underline">Print table QRs</Link> · <Link href="/auth/login" className="underline-offset-4 hover:underline">Staff sign in</Link></span>
          </div>
        </footer>
      </main>
      <QrScanner open={scan.open} picked={scan.picked} onClose={() => setScan({ open: false })} />
    </MotionConfig>
  );
}
