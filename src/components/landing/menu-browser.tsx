'use client';

import Image from 'next/image';
import { useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { Logo } from '@/components/shared/logo';
import { FoodMark } from '@/components/shared/ui';
import { formatMoney } from '@/lib/money';
import { cn } from '@/lib/utils';
import type { MenuSection } from '@/modules/menu/public';
import { Reveal } from './reveal';

/** One real photograph per category, never the same one twice; a category without one gets a painted panel. */
function coverPhotos(sections: MenuSection[]) {
  const used = new Set<string>();
  return new Map(
    sections.map((s) => {
      const photo = s.dishes.map((d) => d.image).find((src) => src?.startsWith('/photos/') && !used.has(src)) ?? null;
      if (photo) used.add(photo);
      return [s.id, photo];
    }),
  );
}

/** The menu as printed cards: pick a category, or search for a dish. */
export function MenuBrowser({ sections }: { sections: MenuSection[] }) {
  const [selected, setSelected] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const list = useRef<HTMLDivElement>(null);
  const covers = coverPhotos(sections);
  const term = query.trim().toLowerCase();
  const shown = sections
    .filter((s) => !selected || s.id === selected)
    .map((s) => ({ ...s, dishes: s.dishes.filter((d) => `${d.name} ${d.description}`.toLowerCase().includes(term)) }))
    .filter((s) => s.dishes.length > 0);

  const backToTop = () => {
    // If the visitor is further down the page, bring the top of the new list into view.
    if (list.current && list.current.getBoundingClientRect().top < 0) list.current.scrollIntoView();
  };

  return (
    <div ref={list} className="scroll-mt-[4.25rem]">
      <div className="sticky top-[4.25rem] z-20 -mx-5 flex flex-col gap-3 border-b bg-background/95 px-5 py-3 backdrop-blur sm:-mx-8 sm:px-8 lg:-mx-14 lg:flex-row lg:items-center lg:px-14">
        <label className="relative shrink-0 lg:w-64">
          <span className="sr-only">Search the menu</span>
          <Search aria-hidden className="absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input type="search" value={query} onChange={(e) => { setQuery(e.target.value); setSelected(null); backToTop(); }} placeholder="Search a dish" className="w-full rounded-full border bg-card py-2.5 pl-11 pr-10 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/30 [&::-webkit-search-cancel-button]:hidden" />
          {query && <button type="button" aria-label="Clear search" onClick={() => setQuery('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground"><X className="size-4" /></button>}
        </label>
        <div role="group" aria-label="Menu categories" className="flex gap-2 overflow-x-auto py-1 [scrollbar-width:none] lg:flex-wrap lg:overflow-visible [&::-webkit-scrollbar]:hidden">
          {[{ id: null, name: 'All items' }, ...sections].map((s) => {
            const photo = s.id ? covers.get(s.id) : null;
            const on = selected === s.id;
            return (
              <button key={s.id ?? 'all'} type="button" aria-pressed={on} onClick={() => { setSelected(s.id); setQuery(''); backToTop(); }} className={cn('flex shrink-0 items-center gap-2 rounded-full border py-1 pl-1 pr-4 text-sm font-semibold transition', on ? 'border-primary bg-primary text-primary-foreground' : 'bg-card hover:-translate-y-0.5 hover:border-primary')}>
                <span aria-hidden className="relative flex size-8 items-center justify-center overflow-hidden rounded-full bg-[#e0a96d]/30">
                  {photo ? <Image src={photo} alt="" fill sizes="32px" className="object-cover" /> : <Logo variant="mark" size={20} alt="" />}
                </span>
                {s.name}
              </button>
            );
          })}
        </div>
      </div>

      {shown.length === 0 && <p className="py-16 text-center text-lg text-muted-foreground">No dish matches “{query}”. Try another word, or call us and ask.</p>}

      {shown.map((s, i) => {
        const photo = covers.get(s.id);
        return (
          <section key={s.id} aria-label={s.name} className="pt-10">
            <div className={cn('grid overflow-hidden rounded-[2rem] border bg-card shadow-[0_18px_40px_rgb(60_40_20/0.10)]', i % 2 ? 'lg:grid-cols-[minmax(0,5fr)_minmax(0,2fr)]' : 'lg:grid-cols-[minmax(0,2fr)_minmax(0,5fr)]')}>
              <Reveal from={i % 2 ? 'right' : 'left'} className={cn('h-full', i % 2 === 1 && 'lg:order-2')}>
                <div className={cn('group relative flex h-full min-h-48 items-end overflow-hidden p-6 text-[#faf7f2]', i % 2 ? 'bg-[#8a2f16]' : 'bg-[#263a29]')}>
                  {photo ? (
                    <>
                      <Image src={photo} alt="" fill sizes="(max-width: 1024px) 100vw, 400px" className="object-cover transition duration-700 group-hover:scale-110" />
                      <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                    </>
                  ) : (
                    <span aria-hidden className="absolute -right-6 -top-6 rotate-12 opacity-25 transition duration-700 group-hover:rotate-0"><Logo variant="mark" size={190} alt="" /></span>
                  )}
                  <div className="relative">
                    <h2 className="font-display text-4xl font-semibold">{s.name}</h2>
                    {s.description && <p className="mt-1 text-[#faf7f2]/85">{s.description}</p>}
                  </div>
                </div>
              </Reveal>
              <ul className="grid content-center gap-x-10 gap-y-5 p-6 sm:p-8 md:grid-cols-2">
                {s.dishes.map((d, n) => (
                  <li key={d.id}>
                    <Reveal delay={(n % 2) * 0.1}>
                      <div className="group/dish rounded-xl p-2 transition hover:bg-[#e0a96d]/15">
                        <h3 className="flex items-baseline gap-2 font-semibold leading-snug">
                          <span className="translate-y-0.5"><FoodMark type={d.foodType} /></span>
                          {d.name}
                          {d.featured && <span className="-rotate-3 rounded border border-[#8a2f16] px-1.5 text-[11px] font-bold text-[#8a2f16]">Popular</span>}
                          {/* the dotted leader of a printed menu */}
                          <span aria-hidden className="min-w-4 flex-1 border-b-2 border-dotted border-[#9a6a3a]/40 transition group-hover/dish:border-[#c2410c]" />
                          <span className="font-display text-lg text-[#8a2f16]">{formatMoney(d.price)}</span>
                        </h3>
                        {d.description && <p className="mt-0.5 pl-6 text-sm text-muted-foreground">{d.description}</p>}
                        {!d.available && <p className="pl-6 text-sm font-medium text-warning">Sold out today</p>}
                      </div>
                    </Reveal>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        );
      })}
    </div>
  );
}
