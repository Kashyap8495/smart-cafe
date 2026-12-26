'use client';

import { useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import type { MenuSection } from '@/modules/menu/public';
import { DishCard } from './dish-card';

/** Category tabs: choosing one shows only its dishes. */
export function MenuBrowser({ sections }: { sections: MenuSection[] }) {
  const [selected, setSelected] = useState<string | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const shown = selected ? sections.filter((s) => s.id === selected) : sections;

  const pick = (id: string | null) => {
    setSelected(id);
    // If the visitor is further down the page, bring the top of the new list into view.
    if (list.current && list.current.getBoundingClientRect().top < 0) list.current.scrollIntoView();
  };

  return (
    <div ref={list} className="scroll-mt-[4.25rem]">
      <div role="group" aria-label="Menu categories" className="sticky top-[4.25rem] z-20 -mx-5 flex gap-2 overflow-x-auto bg-background px-5 py-3 sm:mx-0 sm:px-0">
        {[{ id: null, name: 'All items' }, ...sections].map((s) => (
          <button key={s.id ?? 'all'} type="button" aria-pressed={selected === s.id} onClick={() => pick(s.id)} className={cn('shrink-0 rounded-full border px-4 py-2 text-sm font-semibold transition', selected === s.id ? 'border-primary bg-primary text-primary-foreground' : 'bg-card hover:bg-accent')}>
            {s.name}
          </button>
        ))}
      </div>
      {shown.map((s) => (
        <section key={s.id} className="pt-8">
          <h2 className="font-display text-3xl font-semibold">{s.name}</h2>
          {s.description && <p className="mt-1 text-muted-foreground">{s.description}</p>}
          <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {s.dishes.map((d) => <li key={d.id}><DishCard dish={d} /></li>)}
          </ul>
        </section>
      ))}
    </div>
  );
}
