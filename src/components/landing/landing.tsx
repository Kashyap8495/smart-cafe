'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { MotionConfig, motion } from 'framer-motion';
import { Clock, MapPin, Phone, Star } from 'lucide-react';
import { BRAND } from '@/config/brand';
import { formatMoney } from '@/lib/money';
import { PHOTOS } from '@/lib/photos';
import { Hero } from './hero';
import { HowItWorks } from './how-it-works';
import { Reveal } from './reveal';
import { EatYourWay } from './eat-your-way';
import { DishRail, Evening, Invitation, Surprise, TableWaiting } from './scroll-story';
import { Reviews } from './reviews';
import { SiteFooter } from './site-footer';
import { SiteHeader } from './site-header';
import { Visit } from './visit';
import type { Review } from '@/config/reviews';
import type { Dish } from '@/modules/menu/public';

const rise = { hidden: { opacity: 0, y: 28 }, show: { opacity: 1, y: 0, transition: { duration: 0.6, ease: [0.22, 1, 0.36, 1] as const } } };
const stagger = { hidden: {}, show: { transition: { staggerChildren: 0.09 } } };
const inView = { initial: 'hidden', whileInView: 'show', viewport: { once: true, margin: '-80px' } } as const;

const TICKER = [
  { name: 'North Indian', src: PHOTOS.indian },
  { name: 'Chinese', src: PHOTOS.chinese },
  { name: 'Pizza', src: PHOTOS.pizza },
  { name: 'Mexican', src: PHOTOS.mexican },
  { name: 'Burgers', src: PHOTOS.burger },
  { name: 'Pasta', src: PHOTOS.pasta },
  { name: 'Cold drinks', src: PHOTOS.cold },
  { name: 'Coffee', src: PHOTOS.coffee },
  { name: 'Desserts', src: PHOTOS.dessert },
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

export function Landing({ popular, sections, reviews }: { popular: Dish[]; sections: { name: string; dishes: Dish[] }[]; reviews: Review[] }) {
  const status = useOpenStatus();
  // three copies, so the strip can loop by sliding exactly one third
  const ticker = [...TICKER, ...TICKER, ...TICKER];

  // `short` is what fits in the small tiles on a phone or tablet
  const info: { icon: typeof Clock; label: string; value: string; short: string[]; tone?: string; href?: string }[] = [
    { icon: Clock, label: 'Today', value: status ? status.text : BRAND.hoursLabel, short: status ? status.text.split(' · ') : [BRAND.hoursLabel], tone: status ? (status.open ? 'text-emerald-700' : 'text-amber-700') : '' },
    { icon: MapPin, label: 'Find us', value: BRAND.address.join(', '), short: ['VIP Road, Vesu', 'Get directions'], href: BRAND.directionsUrl },
    { icon: Phone, label: 'Call us', value: BRAND.phone, short: [BRAND.phone.replace('+91 ', ''), 'Tap to call'], href: BRAND.phoneHref },
    { icon: Star, label: 'Google rating', value: `${BRAND.googleRating.value} ★ (${BRAND.googleRating.count} reviews) · ${formatMoney(BRAND.costForTwo * 100)} for two`, short: [`${BRAND.googleRating.value} ★ (${BRAND.googleRating.count})`, `${formatMoney(BRAND.costForTwo * 100)} for two`] },
  ];

  return (
    <MotionConfig reducedMotion="user">
      <main className="overflow-x-clip bg-background text-foreground">
        <SiteHeader overlay />

        <Hero />

        {/* at-a-glance cards, floating over the hero edge */}
        <section className="relative z-10 -mt-24 px-5 max-lg:-mt-8 max-sm:px-4 sm:px-8 lg:px-14">
          <motion.ul {...inView} variants={stagger} className="mx-auto grid max-w-[88rem] grid-cols-2 max-lg:gap-px max-lg:overflow-hidden max-lg:rounded-3xl max-lg:border max-lg:bg-border max-lg:shadow-[0_16px_36px_rgb(60_40_20/0.18)] md:grid-cols-4 lg:gap-5">
            {info.map((i) => {
              const body = (
                <>
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground"><i.icon className="size-5" /></span>
                  <span className="min-w-0">
                    <span className="block text-xs font-semibold uppercase tracking-widest text-muted-foreground">{i.label}</span>
                    <span className={`block font-semibold leading-snug max-lg:hidden ${i.tone ?? ''}`}>{i.value}</span>
                    <span className={`block text-[15px] font-bold leading-snug lg:hidden ${i.tone ?? ''}`}>{i.short[0]}</span>
                    {i.short[1] && <span className="mt-0.5 block text-xs text-muted-foreground lg:hidden">{i.short[1]}</span>}
                  </span>
                </>
              );
              const cls = 'flex h-full items-center gap-4 rounded-2xl border bg-card p-5 shadow-[0_10px_30px_rgb(60_40_20/0.12)] transition hover:-translate-y-1 hover:shadow-[0_18px_40px_rgb(60_40_20/0.18)] max-lg:flex-col max-lg:justify-start max-lg:gap-2 max-lg:rounded-none max-lg:border-0 max-lg:px-3 max-lg:py-4 max-lg:text-center max-lg:shadow-none max-lg:hover:translate-y-0';
              return (
                <motion.li key={i.label} variants={rise}>
                  {i.href ? <a href={i.href} target={i.href.startsWith('http') ? '_blank' : undefined} rel="noreferrer" className={cls}>{body}</a> : <div className={cls}>{body}</div>}
                </motion.li>
              );
            })}
          </motion.ul>
        </section>

        <section aria-hidden className="mt-16 overflow-hidden border-y bg-secondary py-4">
          <Reveal from="zoom">
            <div className="marquee flex w-max">
              {ticker.map((t, n) => (
                <span key={n} className="group relative mr-4 block h-28 w-40 shrink-0 overflow-hidden rounded-2xl shadow-md sm:h-36 sm:w-56">
                  <Image src={t.src} alt="" fill sizes="224px" loading="eager" className="scale-110 object-cover blur-[3px] transition duration-500 group-hover:scale-100 group-hover:blur-none" />
                  <span className="absolute inset-0 bg-black/35 transition duration-500 group-hover:bg-transparent" />
                  <span className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/80 to-transparent opacity-0 transition duration-500 group-hover:opacity-100" />
                  {/* the name sits in the middle, then drops to the bottom so the photo is clear to see */}
                  <span className="absolute inset-x-0 top-1/2 -translate-y-1/2 text-center font-display text-lg font-semibold text-white drop-shadow-md transition-all duration-500 group-hover:top-[calc(100%-1.25rem)] group-hover:text-base sm:text-2xl">{t.name}</span>
                </span>
              ))}
            </div>
          </Reveal>
        </section>

        <Invitation />

        {popular.length > 0 && <DishRail dishes={popular} />}

        <Evening />

        <HowItWorks />

        <EatYourWay />

        <Surprise sections={sections} />

        <Reviews reviews={reviews} />

        <TableWaiting />

        <Visit title="Come hungry." />

        <SiteFooter />
      </main>
    </MotionConfig>
  );
}
