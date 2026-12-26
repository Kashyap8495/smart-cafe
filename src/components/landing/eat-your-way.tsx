'use client';

import Image from 'next/image';
import Link from 'next/link';
import { MotionConfig, motion } from 'framer-motion';
import { ArrowRight, Phone } from 'lucide-react';
import { BRAND } from '@/config/brand';
import { cn } from '@/lib/utils';
import { Reveal } from './reveal';

const forever = (duration: number, delay = 0) => ({ duration, delay, repeat: Infinity, ease: 'easeInOut' as const });
const action = 'relative z-10 mt-4 inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-bold transition hover:scale-105';
const [DINE, TAKE, DELIVER, CARDS] = BRAND.services;

/** A tile with a soft light that follows the pointer. */
function Tile({ children, className, delay = 0, glow = 'rgb(255 214 150 / 0.28)' }: { children: React.ReactNode; className: string; delay?: number; glow?: string }) {
  const follow = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--x', `${e.clientX - box.left}px`);
    e.currentTarget.style.setProperty('--y', `${e.clientY - box.top}px`);
  };
  return (
    <Reveal delay={delay} from="zoom" className={cn('flex', className)}>
      <div onPointerMove={follow} className="group relative isolate flex w-full flex-col overflow-hidden rounded-[2rem] shadow-[0_18px_40px_rgb(60_40_20/0.16)] transition duration-300 hover:-translate-y-1.5">
        <div aria-hidden className="pointer-events-none absolute inset-0 z-[5] opacity-0 transition-opacity duration-300 group-hover:opacity-100" style={{ background: `radial-gradient(22rem circle at var(--x, 50%) var(--y, 50%), ${glow}, transparent 60%)` }} />
        {children}
      </div>
    </Reveal>
  );
}

/** A scooter riding through town: the road and the buildings slide past while it bobs. */
function Ride() {
  return (
    <div aria-hidden className="absolute inset-x-0 bottom-0 h-40 overflow-hidden">
      <motion.div className="absolute bottom-10 left-0 flex w-max items-end gap-3 opacity-25" animate={{ x: ['0%', '-50%'] }} transition={{ duration: 14, repeat: Infinity, ease: 'linear' }}>
        {[0, 1].flatMap((copy) => [56, 88, 40, 72, 100, 52, 80, 44, 92, 60, 76, 48].map((h, i) => <span key={`${copy}-${i}`} className="w-12 rounded-t-md bg-[#faf7f2]" style={{ height: h }} />))}
      </motion.div>
      <div className="absolute inset-x-0 bottom-0 h-10 bg-[#14100b]" />
      <motion.div className="absolute bottom-4 left-0 flex w-max gap-8" animate={{ x: ['0rem', '-5rem'] }} transition={{ duration: 0.6, repeat: Infinity, ease: 'linear' }}>
        {Array.from({ length: 24 }, (_, i) => <span key={i} className="h-1 w-12 rounded-full bg-[#e0a96d]" />)}
      </motion.div>
      <motion.svg viewBox="0 0 140 100" className="absolute bottom-5 right-[8%] w-40" animate={{ y: [0, -3, 0], x: [0, -10, 0] }} transition={{ y: forever(0.45), x: forever(5) }}>
        {/* box with the food, rider, scooter */}
        <rect x="8" y="30" width="34" height="30" rx="5" fill="#e0a96d" />
        <path d="M16 45h18M25 37v16" stroke="#2b2118" strokeWidth="3" strokeLinecap="round" />
        <path d="M36 72h54l12-30h10l6 30" fill="none" stroke="#c2410c" strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M62 62 56 40l18-8 24 14" fill="none" stroke="#faf7f2" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="72" cy="20" r="11" fill="#faf7f2" />
        <path d="M61 19a11 11 0 0 1 22 0z" fill="#c2410c" />
        {[32, 116].map((cx) => (
          <motion.g key={cx} style={{ originX: '50%', originY: '50%', transformBox: 'fill-box' }} animate={{ rotate: 360 }} transition={{ duration: 0.7, repeat: Infinity, ease: 'linear' }}>
            <circle cx={cx} cy="80" r="14" fill="#14100b" stroke="#faf7f2" strokeWidth="4" />
            <path d={`M${cx - 9} 80h18M${cx} 71v18`} stroke="#faf7f2" strokeWidth="2" />
          </motion.g>
        ))}
      </motion.svg>
    </div>
  );
}

/** A takeaway bag with a little hop and steam coming off it. */
function Bag() {
  return (
    <div aria-hidden className="relative mx-auto mt-auto flex h-36 items-end justify-center">
      {[-22, 0, 22].map((x, i) => (
        <motion.span key={x} className="absolute bottom-24 h-8 w-1.5 rounded-full bg-[#8a4b1f]/40 blur-[2px]" style={{ marginLeft: x * 2 }} animate={{ y: [6, -18], opacity: [0, 1, 0] }} transition={forever(2, i * 0.4)} />
      ))}
      <motion.svg viewBox="0 0 100 110" className="h-28 origin-bottom" animate={{ rotate: [0, -5, 5, -3, 0], y: [0, -8, 0, 0, 0] }} transition={forever(3)}>
        <path d="M33 34V22a17 17 0 0 1 34 0v12" fill="none" stroke="#5c3b12" strokeWidth="5" />
        <path d="M16 30h68l7 76H9z" fill="#c99a66" />
        <path d="M16 30h68l1 12H15z" fill="#b98752" />
        <circle cx="50" cy="70" r="20" fill="#faf7f2" />
        <image href="/brand/mark.png" x="31" y="51" width="38" height="38" />
      </motion.svg>
    </div>
  );
}

/** A bank card that keeps tilting to catch the light. */
function Plastic() {
  return (
    <div aria-hidden className="mx-auto mt-auto flex h-36 items-center justify-center [perspective:700px]">
      <motion.div className="relative h-28 w-44 overflow-hidden rounded-2xl bg-gradient-to-br from-[#e0a96d] via-[#c2410c] to-[#7c2d12] p-3 text-[#faf7f2] shadow-2xl" animate={{ rotateY: [-24, 24, -24], rotateX: [8, -6, 8] }} transition={forever(5)}>
        <span className="block h-6 w-8 rounded-md bg-[#ffe29a]" />
        <p className="mt-5 text-sm tracking-[0.2em]">•••• •••• 2604</p>
        <p className="mt-1 text-xs font-semibold">Smokey Chilly guest</p>
        <motion.span className="absolute inset-y-0 w-10 -skew-x-12 bg-white/35 blur-sm" animate={{ left: ['-30%', '130%'] }} transition={{ duration: 1.4, repeat: Infinity, repeatDelay: 1.8 }} />
      </motion.div>
    </div>
  );
}

export function EatYourWay() {
  return (
    <section aria-labelledby="ways" className="mx-auto max-w-[88rem] px-5 py-24 sm:px-8 lg:px-14">
      <MotionConfig reducedMotion="user">
        <Reveal className="mb-10">
          <h2 id="ways" className="font-display text-4xl font-semibold sm:text-6xl">Eat your way.</h2>
          <p className="mt-3 text-lg text-muted-foreground">Stay with us, carry it home, or let it come to you.</p>
        </Reveal>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <Tile className="min-h-[24rem] sm:col-span-2 lg:row-span-2" glow="rgb(255 214 150 / 0.22)">
            <Image src="/photos/dine-in.webp" alt="" fill sizes="(max-width: 1024px) 100vw, 660px" className="-z-10 object-cover transition duration-700 group-hover:scale-105" />
            <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-[#14100b]/95 via-[#14100b]/35 to-transparent" />
            <div className="mt-auto p-7 text-[#faf7f2] sm:p-9">
              <h3 className="font-display text-3xl font-semibold sm:text-5xl">{DINE.title}</h3>
              <p className="mt-2 max-w-md text-lg text-[#faf7f2]/85">{DINE.text}</p>
              <Link href="/menu" className={`${action} bg-[#e0a96d] text-[#2b2118]`}>See what is cooking <ArrowRight className="size-4" /></Link>
            </div>
          </Tile>

          <Tile className="min-h-[21rem] sm:col-span-2" delay={0.1}>
            <div className="flex h-full min-h-[21rem] flex-col bg-gradient-to-br from-[#4c1d24] to-[#2b2118] p-7 text-[#faf7f2]">
              <Ride />
              <div className="relative z-10">
                <h3 className="font-display text-3xl font-semibold">{DELIVER.title}</h3>
                <p className="mt-1 text-[#faf7f2]/80">{DELIVER.text}</p>
                <a href={BRAND.phoneHref} className={`${action} bg-[#faf7f2] text-[#2b2118]`}><Phone className="size-4" /> Call for delivery</a>
              </div>
            </div>
          </Tile>

          <Tile className="min-h-[21rem]" delay={0.2} glow="rgb(194 65 12 / 0.16)">
            <div className="flex h-full flex-col bg-[#f3e6d0] p-7 text-[#2b2118]">
              <h3 className="font-display text-3xl font-semibold">{TAKE.title}</h3>
              <p className="mt-1 text-[#6b5a48]">{TAKE.text}</p>
              <a href={BRAND.phoneHref} className="relative z-10 mt-3 inline-flex items-center gap-1.5 text-sm font-bold text-[#8a2f16] underline-offset-4 hover:underline">Call ahead <ArrowRight className="size-4" /></a>
              <Bag />
            </div>
          </Tile>

          <Tile className="min-h-[21rem]" delay={0.3}>
            <div className="flex h-full flex-col bg-[#263a29] p-7 text-[#faf7f2]">
              <h3 className="font-display text-3xl font-semibold">{CARDS.title}</h3>
              <p className="mt-1 text-[#faf7f2]/80">{CARDS.text}</p>
              <Plastic />
            </div>
          </Tile>
        </div>
      </MotionConfig>
    </section>
  );
}
