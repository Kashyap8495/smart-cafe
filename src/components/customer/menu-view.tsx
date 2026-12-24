'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ChefHat, Clock, Minus, Plus, Search, SlidersHorizontal, Star, Tag, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Empty, FoodMark, Img, NativeSelect } from '@/components/shared/ui';
import { formatMoney } from '@/lib/money';
import { cn } from '@/lib/utils';
import type { PublicCafe } from '@/modules/cafe/service';
import type { MenuCategory, MenuItem } from '@/modules/menu/service';
import type { Cart } from './cart-store';

export interface MenuData {
  cafe: PublicCafe;
  status: { isOpen: boolean; holiday: string | null; opensAt: string | null; closesAt: string | null; orderingEnabled: boolean };
  categories: MenuCategory[];
  items: MenuItem[];
  offers: { id: string; name: string; description: string; couponCode: string | null; itemIds: string[]; categoryIds: string[] }[];
  paymentSimulation: boolean;
  onlineAvailable: boolean;
}

const priceOf = (i: MenuItem) => i.discountPrice ?? i.price;
const startingPrice = (i: MenuItem) => Math.max(0, (i.variants.length ? Math.min(...i.variants.map((v) => v.price)) : i.price) - (i.discountPrice !== null ? i.price - i.discountPrice : 0));

function Card({ item, layout, currency, cart, onOpen }: { item: MenuItem; layout: 'grid' | 'list'; currency: string; cart: Cart; onOpen: (i: MenuItem) => void }) {
  const mine = cart.lines.filter((l) => l.menuItemId === item.id);
  const quantity = mine.reduce((n, l) => n + l.quantity, 0);
  const customisable = item.variants.length > 0 || item.addonGroups.length > 0;
  const add = () => (customisable ? onOpen(item) : cart.add({ menuItemId: item.id, variantId: null, addonIds: [], instructions: '', quantity: 1 }));
  const badge = item.isBestseller ? { icon: Star, text: 'Bestseller', cls: 'bg-amber-100 text-amber-900' } : item.isChefSpecial ? { icon: ChefHat, text: "Chef's special", cls: 'bg-emerald-100 text-emerald-900' } : null;

  const control =
    quantity > 0 ? (
      <div className="flex h-9 items-center rounded-full bg-primary text-primary-foreground shadow-md">
        <button aria-label={`Remove one ${item.name}`} className="flex size-9 items-center justify-center" onClick={() => cart.setQuantity(mine.at(-1)!.key, mine.at(-1)!.quantity - 1)}><Minus className="size-4" /></button>
        <span className="min-w-5 text-center text-sm font-bold">{quantity}</span>
        <button aria-label={`Add one ${item.name}`} className="flex size-9 items-center justify-center" onClick={add}><Plus className="size-4" /></button>
      </div>
    ) : (
      <button onClick={add} disabled={!item.available} aria-label={`Add ${item.name}`} className="flex h-9 items-center gap-1 rounded-full border border-primary bg-card px-4 text-sm font-bold text-primary shadow-md disabled:border-input disabled:text-muted-foreground">
        <Plus className="size-4" /> Add
      </button>
    );

  return (
    <article className={cn('rounded-2xl border bg-card shadow-[0_2px_12px_rgb(60_40_20/0.05)]', layout === 'list' ? 'flex gap-3 p-3' : 'flex flex-col overflow-hidden', !item.available && 'opacity-70')}>
      <button onClick={() => onOpen(item)} className={cn('relative shrink-0', layout === 'list' ? 'order-2 w-28 self-start sm:w-32' : 'w-full')} aria-label={`View ${item.name}`}>
        <Img src={item.images[0]?.url} alt={item.name} className={cn('aspect-square w-full', layout === 'list' ? 'rounded-xl' : 'aspect-[4/3]', !item.available && 'grayscale')} sizes={layout === 'list' ? '128px' : '(max-width: 640px) 50vw, 300px'} />
        {!item.available && <span className="absolute inset-x-1 bottom-1 rounded-md bg-black/70 py-1 text-[11px] font-semibold text-white">{item.unavailableReason}</span>}
      </button>
      <div className={cn('flex min-w-0 flex-1 flex-col gap-1', layout === 'grid' && 'p-3')}>
        <div className="flex items-center gap-2">
          <FoodMark type={item.foodType} />
          {badge && <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold', badge.cls)}><badge.icon className="size-3" /> {badge.text}</span>}
        </div>
        <button onClick={() => onOpen(item)} className="text-left">
          <h3 className="line-clamp-2 font-semibold leading-snug">{item.name}</h3>
          <p className={cn('mt-0.5 line-clamp-2 text-sm text-muted-foreground', layout === 'grid' && 'hidden sm:[display:-webkit-box]')}>{item.shortDescription}</p>
        </button>
        <p className="flex items-center gap-1 text-xs text-muted-foreground"><Clock className="size-3" /> {item.prepMinutes} min</p>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1">
          <p className="whitespace-nowrap">
            <span className="font-bold">{formatMoney(startingPrice(item), currency)}</span>
            {item.discountPrice !== null && <span className="ml-1.5 text-xs text-muted-foreground line-through">{formatMoney(item.variants.length ? Math.min(...item.variants.map((v) => v.price)) : item.price, currency)}</span>}
          </p>
          {control}
        </div>
      </div>
    </article>
  );
}

const RECENT_KEY = 'sc-recent-searches';
const readRecent = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]') as string[];
  } catch {
    return [];
  }
};

interface Filters {
  type: '' | 'veg' | 'non_veg';
  max: number;
  available: boolean;
  best: boolean;
  chef: boolean;
  discounted: boolean;
  sort: '' | 'low' | 'high';
}
const NO_FILTERS: Filters = { type: '', max: 0, available: false, best: false, chef: false, discounted: false, sort: '' };

export function MenuView({ data, cart, searchOpen, onCloseSearch, onOpen }: { data: MenuData; cart: Cart; searchOpen: boolean; onCloseSearch: () => void; onOpen: (i: MenuItem) => void }) {
  const { cafe, items } = data;
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [showFilters, setShowFilters] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);
  const [active, setActive] = useState<string>('');
  const input = useRef<HTMLInputElement>(null);
  const nav = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(query.trim().toLowerCase()), 200);
    return () => clearTimeout(t);
  }, [query]);
  useEffect(() => {
    if (searchOpen) input.current?.focus();
  }, [searchOpen]);

  const categories = useMemo(() => data.categories.filter((c) => items.some((i) => i.categoryId === c.id)), [data.categories, items]);
  const categoryName = useMemo(() => new Map(data.categories.map((c) => [c.id, c.name])), [data.categories]);
  const filtering = debounced !== '' || JSON.stringify(filters) !== JSON.stringify(NO_FILTERS);

  const results = useMemo(() => {
    const list = items.filter((i) => {
      if (debounced) {
        const haystack = [i.name, categoryName.get(i.categoryId), i.description, i.shortDescription, ...i.ingredients.map((x) => x.name)].join(' ').toLowerCase();
        if (!debounced.split(/\s+/).every((w) => haystack.includes(w))) return false;
      }
      if (filters.type === 'veg' && i.foodType !== 'veg') return false;
      if (filters.type === 'non_veg' && i.foodType === 'veg') return false;
      if (filters.max && priceOf(i) > filters.max) return false;
      if (filters.available && !i.available) return false;
      if (filters.best && !i.isBestseller) return false;
      if (filters.chef && !i.isChefSpecial) return false;
      if (filters.discounted && i.discountPrice === null) return false;
      return true;
    });
    if (filters.sort) list.sort((a, b) => (filters.sort === 'low' ? 1 : -1) * (priceOf(a) - priceOf(b)));
    return list;
  }, [items, debounced, filters, categoryName]);

  useEffect(() => {
    if (filtering) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (visible) setActive(visible.target.id.slice(4));
      },
      { rootMargin: '-130px 0px -65% 0px' },
    );
    categories.forEach((c) => {
      const el = document.getElementById(`cat-${c.id}`);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, [categories, filtering]);

  useEffect(() => {
    const chip = nav.current?.querySelector<HTMLElement>(`[data-cat="${active}"]`);
    if (chip && nav.current) nav.current.scrollTo({ left: chip.offsetLeft - nav.current.clientWidth / 2 + chip.clientWidth / 2, behavior: 'smooth' });
  }, [active]);

  const remember = () => {
    if (debounced.length < 2) return;
    const next = [query.trim(), ...readRecent().filter((r) => r.toLowerCase() !== debounced)].slice(0, 5);
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    setRecent(next);
  };

  const sections = cafe.featuredSections;
  const featured = [
    { key: 'bestsellers', title: 'Bestsellers', list: items.filter((i) => i.isBestseller && i.available) },
    { key: 'chef', title: "Chef's specials", list: items.filter((i) => i.isChefSpecial && i.available) },
    { key: 'offers', title: "Today's offers", list: items.filter((i) => i.discountPrice !== null && i.available) },
    { key: 'recommended', title: 'Recommended for you', list: items.filter((i) => i.isRecommended && i.available) },
    { key: 'combos', title: 'Popular combinations', list: items.filter((i) => i.isCombo && i.available) },
  ].filter((s) => sections.includes(s.key) && s.list.length);

  const grid = (list: MenuItem[]) => (
    <div className={cn('grid gap-3', cafe.menuLayout === 'grid' ? 'grid-cols-2 lg:grid-cols-4' : 'md:grid-cols-2 xl:grid-cols-3')}>
      {list.map((i) => <Card key={i.id} item={i} layout={cafe.menuLayout} currency={cafe.currency} cart={cart} onOpen={(x) => { remember(); onOpen(x); }} />)}
    </div>
  );

  const toggle = (key: 'available' | 'best' | 'chef' | 'discounted', label: string) => (
    <button aria-pressed={filters[key]} onClick={() => setFilters({ ...filters, [key]: !filters[key] })} className={cn('rounded-full border bg-card px-3 py-1.5 text-sm font-medium', filters[key] && 'border-primary bg-primary text-primary-foreground')}>{label}</button>
  );

  return (
    <div>
      {!searchOpen && !filtering && (
        <section className="relative">
          <Img src={cafe.coverUrl} alt={`${cafe.name} cover`} className="h-52 w-full sm:h-72" sizes="100vw" priority />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 mx-auto max-w-6xl p-4 text-white">
            <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold', data.status.isOpen ? 'bg-emerald-600' : 'bg-red-700')}>
              <span className="size-1.5 rounded-full bg-white" />
              {data.status.isOpen ? `Open now · till ${data.status.closesAt}` : data.status.holiday ? `Closed: ${data.status.holiday}` : `Closed · opens ${data.status.opensAt ?? 'soon'}`}
            </span>
            <p className="mt-2 text-sm text-white/85">{cafe.welcomeMessage}</p>
            <h1 className="max-w-md text-2xl font-semibold leading-tight sm:text-3xl">{cafe.tagline}</h1>
          </div>
        </section>
      )}

      {!searchOpen && !filtering && (cafe.bannerText || data.offers.length > 0) && (
        <div className="no-scrollbar mx-auto flex max-w-6xl gap-3 overflow-x-auto px-4 pt-4">
          {cafe.bannerText && <p className="flex min-w-[85%] items-center gap-3 rounded-2xl bg-primary p-3.5 text-sm font-medium text-primary-foreground sm:min-w-80"><Tag className="size-5 shrink-0 text-brand-accent" /> {cafe.bannerText}</p>}
          {data.offers.filter((o) => o.couponCode).map((o) => (
            <p key={o.id} className="min-w-64 rounded-2xl border border-dashed border-brand-accent bg-card p-3.5 text-sm">
              <strong className="block">{o.name}</strong>
              <span className="text-muted-foreground">{o.description}</span>
            </p>
          ))}
        </div>
      )}

      <div className="sticky top-14 z-20 border-b bg-background/95 backdrop-blur">
        <div className="mx-auto max-w-6xl">
          {searchOpen && (
            <div className="flex items-center gap-2 px-4 pt-3">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <input ref={input} value={query} onChange={(e) => setQuery(e.target.value)} onFocus={() => setRecent(readRecent())} onKeyDown={(e) => e.key === 'Enter' && remember()} type="search" list="menu-suggestions" aria-label="Search the menu" placeholder="Search food, category or ingredient" className="h-11 w-full rounded-full border border-input bg-card pl-9 pr-10 text-base" />
                <datalist id="menu-suggestions">{items.map((i) => <option key={i.id} value={i.name} />)}</datalist>
                {query && <button aria-label="Clear search" onClick={() => setQuery('')} className="absolute right-2 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center"><X className="size-4" /></button>}
              </div>
              <Button variant="ghost" onClick={() => { setQuery(''); setDebounced(''); setFilters(NO_FILTERS); setShowFilters(false); onCloseSearch(); }}>Cancel</Button>
            </div>
          )}
          {searchOpen && !query && recent.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 px-4 pt-2 text-sm">
              <span className="text-muted-foreground">Recent:</span>
              {recent.map((r) => <button key={r} onClick={() => setQuery(r)} className="rounded-full bg-muted px-3 py-1">{r}</button>)}
              <button className="text-muted-foreground underline" onClick={() => { localStorage.removeItem(RECENT_KEY); setRecent([]); }}>Clear</button>
            </div>
          )}
          <div ref={nav} className="no-scrollbar flex items-center gap-2 overflow-x-auto px-4 py-2.5">
            <button onClick={() => setShowFilters(!showFilters)} aria-expanded={showFilters} className={cn('flex h-10 shrink-0 items-center gap-1.5 rounded-full border bg-card px-3 text-sm font-semibold', filtering && 'border-primary')}>
              <SlidersHorizontal className="size-4" /> Filters
            </button>
            {categories.map((c) => (
              <button key={c.id} data-cat={c.id} onClick={() => { setQuery(''); setDebounced(''); setFilters(NO_FILTERS); requestAnimationFrame(() => document.getElementById(`cat-${c.id}`)?.scrollIntoView({ behavior: 'smooth' })); }} aria-current={active === c.id} className={cn('flex h-10 shrink-0 items-center gap-2 rounded-full border bg-card py-1 pl-1 pr-3.5 text-sm font-semibold transition-colors', active === c.id && !filtering && 'border-primary bg-primary text-primary-foreground')}>
                <Img src={c.imageUrl} alt="" className="size-8 rounded-full" sizes="32px" />
                {c.name}
              </button>
            ))}
          </div>
          {showFilters && (
            <div className="flex flex-wrap items-center gap-2 border-t px-4 py-3">
              <NativeSelect aria-label="Food type" value={filters.type} onChange={(e) => setFilters({ ...filters, type: e.target.value as Filters['type'] })}>
                <option value="">Veg and non-veg</option>
                <option value="veg">Vegetarian only</option>
                <option value="non_veg">Non-veg / egg</option>
              </NativeSelect>
              <NativeSelect aria-label="Price range" value={filters.max} onChange={(e) => setFilters({ ...filters, max: Number(e.target.value) })}>
                <option value={0}>Any price</option>
                {[150, 200, 300].map((p) => <option key={p} value={p * 100}>Under ₹{p}</option>)}
              </NativeSelect>
              <NativeSelect aria-label="Sort" value={filters.sort} onChange={(e) => setFilters({ ...filters, sort: e.target.value as Filters['sort'] })}>
                <option value="">Menu order</option>
                <option value="low">Price: low to high</option>
                <option value="high">Price: high to low</option>
              </NativeSelect>
              {toggle('available', 'Available only')}
              {toggle('best', 'Bestsellers')}
              {toggle('chef', "Chef's special")}
              {toggle('discounted', 'Discounted')}
              {filtering && <Button variant="link" onClick={() => { setFilters(NO_FILTERS); setQuery(''); }}>Reset</Button>}
            </div>
          )}
        </div>
      </div>

      <div className="mx-auto max-w-6xl space-y-8 px-4 py-5">
        {filtering ? (
          <section aria-live="polite">
            <p className="mb-3 text-sm text-muted-foreground">{results.length} item{results.length === 1 ? '' : 's'} found</p>
            {results.length ? grid(results) : <Empty icon={Search} title="Nothing matches that" hint="Try a different word or remove a filter." />}
          </section>
        ) : (
          <>
            {!searchOpen && featured.map((s) => (
              <section key={s.key}>
                <h2 className="mb-3 text-xl font-semibold">{s.title}</h2>
                <ul className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 pb-1">
                  {s.list.slice(0, 10).map((i) => (
                    <li key={i.id} className="w-40 shrink-0">
                      <button onClick={() => onOpen(i)} className="w-full text-left">
                        <Img src={i.images[0]?.url} alt={i.name} className="aspect-square w-full rounded-2xl" sizes="160px" />
                        <span className="mt-2 flex items-start gap-1.5"><FoodMark type={i.foodType} /><span className="line-clamp-2 text-sm font-semibold leading-tight">{i.name}</span></span>
                        <span className="text-sm">{formatMoney(startingPrice(i), cafe.currency)}</span>
                        {i.discountPrice !== null && <span className="ml-1 text-xs text-muted-foreground line-through">{formatMoney(i.price, cafe.currency)}</span>}
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
            {categories.map((c) => (
              <section key={c.id} id={`cat-${c.id}`} className="scroll-mt-32">
                <h2 className="text-xl font-semibold">{c.name}</h2>
                <p className="mb-3 text-sm text-muted-foreground">{c.available ? c.description : 'Not served at this time of day'}</p>
                {grid(items.filter((i) => i.categoryId === c.id))}
              </section>
            ))}
            <footer className="space-y-1 border-t pt-6 text-sm text-muted-foreground">
              <p className="font-display text-base font-semibold text-foreground">{cafe.name}</p>
              <p>{cafe.description}</p>
              <p>{cafe.address}</p>
              <p>{cafe.phone} · {cafe.email}</p>
              <p>{Object.entries(cafe.social).map(([k, v]) => `${k}: ${v}`).join(' · ')}</p>
              <p>{cafe.supportInfo}</p>
              {cafe.isDemo && <p className="font-medium">Demonstration café: all details and images are sample data.</p>}
            </footer>
          </>
        )}
      </div>
    </div>
  );
}
