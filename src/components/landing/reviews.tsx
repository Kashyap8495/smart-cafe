'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, Quote, Star } from 'lucide-react';
import { BRAND } from '@/config/brand';
import type { Review } from '@/config/reviews';

const control = 'rounded-full border border-white/25 p-2.5 transition hover:bg-white/10';
const EVERY_MS = 3500;

export function Reviews({ reviews }: { reviews: Review[] }) {
  const track = useRef<HTMLUListElement>(null);
  const [paused, setPaused] = useState(false);
  // Moving cards would be hard to read, so hovering, tabbing or touching them holds them still.
  const [held, setHeld] = useState(false);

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
        {reviews.length > 0 && (
          <ul
            ref={track}
            onPointerEnter={() => setHeld(true)}
            onPointerLeave={() => setHeld(false)}
            onFocus={() => setHeld(true)}
            onBlur={() => setHeld(false)}
            className="flex snap-x snap-mandatory gap-5 overflow-x-auto pt-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {reviews.map((r, i) => (
              <li key={i} className="shrink-0 basis-full snap-start sm:basis-[calc(50%-0.625rem)] lg:basis-[calc(33.333%-0.834rem)]">
                <figure className="relative flex h-full flex-col gap-4 rounded-3xl bg-card p-7 text-card-foreground shadow-xl">
                  <span aria-hidden className="absolute -top-5 left-6 flex size-11 items-center justify-center rounded-full bg-[#e0a96d] text-[#2b2118]"><Quote className="size-5 fill-current" /></span>
                  <div className="mt-3 flex items-center gap-1" role="img" aria-label={`${r.rating} out of 5 stars`}>
                    {[1, 2, 3, 4, 5].map((n) => <Star key={n} className={n <= r.rating ? 'size-5 fill-[#e0a96d] text-[#e0a96d]' : 'size-5 text-border'} />)}
                  </div>
                  <blockquote className="font-display text-xl leading-relaxed">{r.text}</blockquote>
                  <figcaption className="mt-auto flex items-center gap-3 border-t pt-4">
                    <span aria-hidden className="flex size-10 items-center justify-center rounded-full bg-primary font-bold text-primary-foreground">{r.name[0]}</span>
                    <span className="font-semibold">{r.name}</span>
                    {r.sample && <span className="ml-auto rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-900">Sample review</span>}
                  </figcaption>
                </figure>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
