'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion, useScroll, useSpring, useTransform, useVelocity } from 'framer-motion';
import { ChevronLeft, ChevronRight, Pause, PenLine, Play, Star } from 'lucide-react';
import { BRAND } from '@/config/brand';
import type { Review } from '@/config/reviews';
import { Reveal } from './reveal';

const control = 'rounded-full border border-white/25 p-2.5 transition hover:bg-white/10';
const EVERY_MS = 3500;
// thermal paper torn off the roll: a zigzag bottom edge
const TORN = '[mask:conic-gradient(from_-45deg_at_bottom,#0000,#000_1deg_89deg,#0000_90deg)_50%/16px_100%]';

/** A ticket clipped to the rail: it sways on its own and swings when the rail is pushed along. */
function Ticket({ i, swing, children }: { i: number; swing: import('framer-motion').MotionValue<number>; children: React.ReactNode }) {
  return (
    <li className="shrink-0 basis-[82%] snap-start first:ml-auto last:mr-auto sm:basis-[16.25rem]">
      <Reveal from="down" delay={(i % 5) * 0.12} className="h-full">
      <motion.div style={{ rotate: swing }} className="h-full origin-top">
        <div style={{ animationDelay: `${i * -1.3}s` }} className="relative h-full origin-top animate-[sway_6s_ease-in-out_infinite] pt-7 transition-transform hover:[animation-play-state:paused] motion-reduce:animate-none">
          <span aria-hidden className="absolute left-1/2 top-0 z-10 h-11 w-9 -translate-x-1/2 rounded-md bg-gradient-to-b from-[#f4f4f5] via-[#a1a1aa] to-[#52525b] shadow-md after:absolute after:inset-x-1.5 after:bottom-2 after:h-1.5 after:rounded-full after:bg-black/30" />
          <div className="h-full drop-shadow-[0_18px_18px_rgb(0_0_0/0.35)]">
            <div className={`flex h-full min-h-72 flex-col bg-[#fdfbf6] px-6 pb-9 pt-8 text-[#2b2118] ${TORN}`}>{children}</div>
          </div>
        </div>
      </motion.div>
      </Reveal>
    </li>
  );
}

export function Reviews({ reviews }: { reviews: Review[] }) {
  const track = useRef<HTMLUListElement>(null);
  const [paused, setPaused] = useState(false);
  // Moving cards would be hard to read, so hovering, tabbing or touching them holds them still.
  const [held, setHeld] = useState(false);

  // the faster the rail moves, the further the tickets swing behind it
  const { scrollX } = useScroll({ container: track });
  const push = useTransform(useVelocity(scrollX), [-1200, 1200], [-9, 9]);
  const spring = useSpring(push, { stiffness: 140, damping: 7 });
  const still = useTransform(spring, () => 0);
  const swing = useReducedMotion() ? still : spring;

  /** Scrolls one card at a time and wraps around at either end. */
  const move = useCallback((step: 1 | -1) => {
    const el = track.current;
    if (!el?.firstElementChild) return;
    const card = el.firstElementChild.getBoundingClientRect().width + 20;
    const end = el.scrollWidth - el.clientWidth - 5;
    const left = step === 1 && el.scrollLeft >= end ? 0 : step === -1 && el.scrollLeft <= 5 ? end : el.scrollLeft + step * card;
    el.scrollTo({ left, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, []);

  useEffect(() => {
    if (paused || held || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = setInterval(() => move(1), EVERY_MS);
    return () => clearInterval(timer);
  }, [paused, held, move]);

  return (
    <section aria-label="Customer reviews" className="mt-4 bg-primary px-5 py-20 text-primary-foreground sm:px-8 lg:px-14">
        <div className="mx-auto max-w-[88rem]">
          <Reveal from="left">
          <div className="mb-10 flex flex-wrap items-end gap-6">
            <div className="mr-auto">
              <h2 className="font-display text-4xl font-semibold sm:text-5xl">What our guests say</h2>
              <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e0a96d] px-3 py-1 font-bold text-[#2b2118]"><Star className="size-4 fill-current" /> {BRAND.googleRating.value}</span>
                <span className="text-primary-foreground/80">from {BRAND.googleRating.count} Google reviews</span>
                <a href={BRAND.directionsUrl} target="_blank" rel="noreferrer" className="font-semibold underline underline-offset-4">Read them on Google</a>
              </p>
            </div>
            {reviews.length > 1 && (
              <div className="flex gap-2">
                <button type="button" aria-label="Previous review" onClick={() => move(-1)} className={control}><ChevronLeft className="size-5" /></button>
                <button type="button" aria-label={paused ? 'Play reviews' : 'Pause reviews'} onClick={() => setPaused(!paused)} className={control}>{paused ? <Play className="size-5" /> : <Pause className="size-5" />}</button>
                <button type="button" aria-label="Next review" onClick={() => move(1)} className={control}><ChevronRight className="size-5" /></button>
              </div>
            )}
          </div>
          </Reveal>
          <div className="relative">
            <div aria-hidden className="absolute -inset-x-5 top-4 h-3 bg-gradient-to-b from-[#e4e4e7] via-[#a1a1aa] to-[#3f3f46] shadow-lg sm:-inset-x-8 lg:-inset-x-14" />
            <ul
              ref={track}
              onPointerEnter={() => setHeld(true)}
              onPointerLeave={() => setHeld(false)}
              onFocus={() => setHeld(true)}
              onBlur={() => setHeld(false)}
              className="relative flex snap-x snap-mandatory scroll-px-3 gap-5 overflow-x-auto px-3 pb-10 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {reviews.map((r, i) => (
                <Ticket key={i} i={i} swing={swing}>
                  <figure className="flex grow flex-col gap-4">
                    <div className="flex items-center justify-center gap-1 border-b-2 border-dashed border-[#2b2118]/20 pb-4" role="img" aria-label={`${r.rating} out of 5 stars`}>
                      {[1, 2, 3, 4, 5].map((n) => <Star key={n} className={n <= r.rating ? 'size-5 fill-[#c2410c] text-[#c2410c]' : 'size-5 text-[#2b2118]/25'} />)}
                    </div>
                    <blockquote className="font-display text-xl leading-relaxed">{r.text}</blockquote>
                    <figcaption className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t-2 border-dashed border-[#2b2118]/20 pt-4">
                      <span className="font-semibold">{r.name}</span>
                      {r.sample && <span className="-rotate-6 rounded border-2 border-[#8a2f16] px-2 py-0.5 text-xs font-bold text-[#8a2f16]">Sample review</span>}
                    </figcaption>
                  </figure>
                </Ticket>
              ))}
              <Ticket i={reviews.length} swing={swing}>
                <a href={BRAND.directionsUrl} target="_blank" rel="noreferrer" className="group flex grow flex-col items-center justify-center gap-4 rounded-xl border-2 border-dashed border-[#c2410c]/50 p-4 text-center transition hover:bg-[#e0a96d]/15">
                  <span className="flex size-14 items-center justify-center rounded-full bg-[#e0a96d] transition group-hover:-rotate-12 group-hover:scale-110"><PenLine className="size-6" /></span>
                  <span className="font-display text-2xl font-semibold">This one is yours</span>
                  <span className="text-sm text-[#2b2118]/70">Had a good meal? Tell the next table about it on Google.</span>
                </a>
              </Ticket>
            </ul>
          </div>
        </div>
    </section>
  );
}
