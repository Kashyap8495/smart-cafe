'use client';

import { useRef } from 'react';
import { ChevronLeft, ChevronRight, Star } from 'lucide-react';
import { BRAND } from '@/config/brand';
import type { Review } from '@/config/reviews';

const arrow = 'rounded-full border bg-card p-2.5 transition hover:bg-accent';

export function Reviews({ reviews }: { reviews: Review[] }) {
  const track = useRef<HTMLUListElement>(null);
  // Scrolls one card at a time and wraps around at either end.
  const move = (step: 1 | -1) => {
    const el = track.current;
    if (!el?.firstElementChild) return;
    const card = el.firstElementChild.getBoundingClientRect().width + 20;
    const end = el.scrollWidth - el.clientWidth - 5;
    const left = step === 1 && el.scrollLeft >= end ? 0 : step === -1 && el.scrollLeft <= 5 ? end : el.scrollLeft + step * card;
    el.scrollTo({ left, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };

  return (
    <section aria-label="Customer reviews" className="mx-auto max-w-[88rem] px-5 py-20 sm:px-8 lg:px-14">
      <div className="mb-8 flex flex-wrap items-end gap-4">
        <div className="mr-auto">
          <h2 className="font-display text-4xl font-semibold sm:text-5xl">What our guests say</h2>
          <p className="mt-2 text-muted-foreground">
            Rated {BRAND.googleRating.value} out of 5 from {BRAND.googleRating.count} Google reviews.{' '}
            <a href={BRAND.directionsUrl} target="_blank" rel="noreferrer" className="font-semibold text-primary underline underline-offset-4">Read them on Google</a>
          </p>
        </div>
        {reviews.length > 1 && (
          <div className="flex gap-2">
            <button type="button" aria-label="Previous review" onClick={() => move(-1)} className={arrow}><ChevronLeft className="size-5" /></button>
            <button type="button" aria-label="Next review" onClick={() => move(1)} className={arrow}><ChevronRight className="size-5" /></button>
          </div>
        )}
      </div>
      {reviews.length > 0 && (
        <ul ref={track} className="flex snap-x snap-mandatory gap-5 overflow-x-auto pb-3">
          {reviews.map((r, i) => (
            <li key={i} className="shrink-0 basis-full snap-start sm:basis-[calc(50%-0.625rem)] lg:basis-[calc(33.333%-0.834rem)]">
              <figure className="flex h-full flex-col gap-4 rounded-2xl border bg-card p-6">
                <div className="flex items-center gap-1" role="img" aria-label={`${r.rating} out of 5 stars`}>
                  {[1, 2, 3, 4, 5].map((n) => <Star key={n} className={n <= r.rating ? 'size-4 fill-[#e0a96d] text-[#e0a96d]' : 'size-4 text-border'} />)}
                  {r.sample && <span className="ml-auto rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-900">Sample review</span>}
                </div>
                <blockquote className="text-lg leading-relaxed">{r.text}</blockquote>
                <figcaption className="mt-auto font-semibold text-muted-foreground">{r.name}</figcaption>
              </figure>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
