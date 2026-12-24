'use client';

import { useState } from 'react';
import { Check, ChefHat, Clock, Flame, Leaf, Minus, Plus, Sparkles, Star, Users, X, ZoomIn } from 'lucide-react';
import { Swiper, SwiperSlide } from 'swiper/react';
import { FreeMode, Pagination, Thumbs, Zoom } from 'swiper/modules';
import type { Swiper as SwiperType } from 'swiper';
import 'swiper/css';
import 'swiper/css/pagination';
import 'swiper/css/zoom';
import 'swiper/css/free-mode';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { FoodMark, Img } from '@/components/shared/ui';
import { formatMoney } from '@/lib/money';
import { cn } from '@/lib/utils';
import type { MenuItem } from '@/modules/menu/service';
import { describeLine, type CartLine } from './cart-store';

interface Props {
  item: MenuItem;
  items: MenuItem[];
  currency: string;
  /** Present when editing a line already in the cart. */
  editing?: CartLine;
  onSubmit: (line: Omit<CartLine, 'key'>) => void;
  onOpenItem: (item: MenuItem) => void;
  onClose: () => void;
}

/** Category-based suggestions; not presented as purchasing statistics. */
function suggestions(item: MenuItem, items: MenuItem[]) {
  const pool = items.filter((i) => i.id !== item.id && i.available);
  const similar = pool.filter((i) => i.categoryId === item.categoryId).slice(0, 3);
  const goesWith = pool.filter((i) => i.categoryId !== item.categoryId && i.isRecommended).concat(pool.filter((i) => i.categoryId !== item.categoryId && i.isBestseller)).filter((v, n, a) => a.indexOf(v) === n).slice(0, 4);
  return [
    { title: 'Goes well with this', list: goesWith },
    { title: 'Similar items', list: similar },
  ].filter((g) => g.list.length);
}

export function ItemSheet({ item, items, currency, editing, onSubmit, onOpenItem, onClose }: Props) {
  const firstAvailable = item.variants.find((v) => v.isDefault && v.isAvailable) ?? item.variants.find((v) => v.isAvailable);
  const [variantId, setVariantId] = useState<string | null>(editing?.variantId ?? firstAvailable?.id ?? null);
  const [addonIds, setAddonIds] = useState<string[]>(editing?.addonIds ?? []);
  const [instructions, setInstructions] = useState(editing?.instructions ?? '');
  const [quantity, setQuantity] = useState(editing?.quantity ?? 1);
  const [thumbs, setThumbs] = useState<SwiperType | null>(null);
  const [index, setIndex] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const [showErrors, setShowErrors] = useState(false);

  const draft = { key: '', menuItemId: item.id, variantId, addonIds, instructions, quantity };
  const { variant, unit } = describeLine(item, draft);
  const listUnit = (variant?.price ?? item.price) + (unit - Math.max(0, (variant?.price ?? item.price) - (item.discountPrice !== null ? item.price - item.discountPrice : 0)));
  const unmet = item.addonGroups.filter((g) => g.addons.filter((a) => addonIds.includes(a.id)).length < g.minSelect);
  const format = (p: number) => formatMoney(p, currency);

  const toggle = (groupId: string, addonId: string) => {
    const group = item.addonGroups.find((g) => g.id === groupId)!;
    const inGroup = new Set(group.addons.map((a) => a.id));
    setAddonIds((current) => {
      if (current.includes(addonId)) return current.filter((id) => id !== addonId);
      if (group.selection === 'single') return [...current.filter((id) => !inGroup.has(id)), addonId];
      return current.filter((id) => inGroup.has(id)).length >= group.maxSelect ? current : [...current, addonId];
    });
  };

  const submit = () => {
    if (unmet.length) {
      setShowErrors(true);
      document.getElementById(`group-${unmet[0].id}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }
    onSubmit({ menuItemId: item.id, variantId, addonIds, instructions: instructions.trim(), quantity });
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent showCloseButton={false} className="flex h-dvh max-h-dvh w-full max-w-full flex-col gap-0 overflow-hidden rounded-none border-0 p-0 sm:h-[92dvh] sm:max-w-xl sm:rounded-2xl">
        <button onClick={onClose} aria-label="Close" className="absolute right-3 top-3 z-20 flex size-10 items-center justify-center rounded-full bg-card/95 shadow-md">
          <X className="size-5" />
        </button>

        <div className="flex-1 overflow-y-auto overscroll-contain">
          <div className="relative">
            <Swiper modules={[Thumbs, Pagination]} thumbs={{ swiper: thumbs && !thumbs.destroyed ? thumbs : null }} pagination={{ type: 'fraction' }} onSlideChange={(s) => setIndex(s.activeIndex)} className="[--swiper-pagination-color:#fff] [&_.swiper-pagination]:!bottom-3 [&_.swiper-pagination]:!left-3 [&_.swiper-pagination]:!w-auto [&_.swiper-pagination]:rounded-full [&_.swiper-pagination]:bg-black/55 [&_.swiper-pagination]:px-2.5 [&_.swiper-pagination]:text-xs [&_.swiper-pagination]:font-medium [&_.swiper-pagination]:text-white">
              {(item.images.length ? item.images : [{ id: 'none', url: '', alt: item.name }]).map((image, i) => (
                <SwiperSlide key={image.id}>
                  <button type="button" className="block w-full" onClick={() => setFullscreen(true)} aria-label={`View ${image.alt} full screen`}>
                    <Img src={image.url} alt={image.alt || item.name} className="aspect-[4/3] w-full" sizes="(max-width: 640px) 100vw, 576px" priority={i === 0} />
                  </button>
                </SwiperSlide>
              ))}
            </Swiper>
            <span className="pointer-events-none absolute bottom-3 right-3 z-10 flex size-8 items-center justify-center rounded-full bg-black/55 text-white">
              <ZoomIn className="size-4" aria-hidden />
            </span>
          </div>
          {item.images.length > 1 && (
            <Swiper modules={[FreeMode, Thumbs]} onSwiper={setThumbs} watchSlidesProgress freeMode slidesPerView="auto" spaceBetween={8} className="!px-4 !pt-3">
              {item.images.map((image, i) => (
                <SwiperSlide key={image.id} className="!w-16">
                  <button type="button" aria-label={`Image ${i + 1}`} className={cn('block rounded-lg border-2', i === index ? 'border-brand-accent' : 'border-transparent')}>
                    <Img src={image.url} alt="" className="size-[60px] rounded-md" sizes="60px" />
                  </button>
                </SwiperSlide>
              ))}
            </Swiper>
          )}

          <div className="space-y-6 p-4 pb-8 sm:p-6">
            <header className="space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                <FoodMark type={item.foodType} />
                {item.isBestseller && <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-amber-900"><Star className="size-3" /> Bestseller</span>}
                {item.isChefSpecial && <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-emerald-900"><ChefHat className="size-3" /> Chef&apos;s special</span>}
                {!item.available && <span className="rounded-full bg-red-100 px-2 py-0.5 text-red-900">{item.unavailableReason}</span>}
              </div>
              <DialogTitle className="font-display text-2xl leading-tight">{item.name}</DialogTitle>
              <p className="flex items-baseline gap-2">
                <span className="text-xl font-bold">{format(unit)}</span>
                {listUnit > unit && <span className="text-sm text-muted-foreground line-through">{format(listUnit)}</span>}
              </p>
              <DialogDescription className="text-[15px] leading-relaxed text-foreground/80">{item.description}</DialogDescription>
              <ul className="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-sm text-muted-foreground">
                <li className="flex items-center gap-1.5"><Clock className="size-4" /> {variant?.prepMinutes ?? item.prepMinutes} min</li>
                {(variant?.servingSize || item.servingSize) && <li className="flex items-center gap-1.5"><Users className="size-4" /> {variant?.servingSize || item.servingSize}</li>}
                {item.spicyLevel > 0 && <li className="flex items-center gap-1.5 text-red-700"><Flame className="size-4" /> {['', 'Mild', 'Spicy', 'Extra spicy'][item.spicyLevel]}</li>}
              </ul>
            </header>

            {item.ingredients.length > 0 && (
              <section>
                <h3 className="flex items-center gap-2 font-display text-lg font-semibold">
                  What&apos;s Inside <span className="text-sm font-normal text-muted-foreground">— {item.ingredients.length} {item.ingredients.length === 1 ? 'ingredient' : 'ingredients'}</span>
                </h3>
                <ul className="mt-3 flex flex-wrap gap-2">
                  {item.ingredients.map((ing) => (
                    <li key={ing.name} title={ing.description || undefined} className="flex items-center gap-1.5 rounded-full border bg-card py-1.5 pl-2 pr-3 text-sm">
                      {ing.imageUrl ? <Img src={ing.imageUrl} alt="" className="size-5 rounded-full" sizes="20px" /> : <Leaf className="size-3.5 text-green-700" aria-hidden />}
                      {ing.name}
                    </li>
                  ))}
                </ul>
                {item.allergens.length > 0 && (
                  <p className="mt-3 rounded-xl bg-accent px-3 py-2 text-sm">
                    <strong>Contains allergens:</strong> {item.allergens.join(', ')}. Please tell our staff about any allergy.
                  </p>
                )}
              </section>
            )}

            {item.variants.length > 0 && (
              <fieldset>
                <legend className="font-display text-lg font-semibold">Choose size</legend>
                <div className="mt-2 grid gap-2">
                  {item.variants.map((v) => (
                    <label key={v.id} className={cn('flex cursor-pointer items-center gap-3 rounded-xl border bg-card p-3', variantId === v.id && 'border-primary ring-1 ring-primary', !v.isAvailable && 'cursor-not-allowed opacity-50')}>
                      <input type="radio" name="variant" className="accent-[var(--brand-primary)]" checked={variantId === v.id} disabled={!v.isAvailable} onChange={() => setVariantId(v.id)} />
                      <span className="flex-1">
                        <span className="font-medium">{v.name}</span>
                        <span className="ml-2 text-sm text-muted-foreground">{v.servingSize}{!v.isAvailable && ' · unavailable'}</span>
                      </span>
                      <span className="font-semibold">{format(Math.max(0, v.price - (item.discountPrice !== null ? item.price - item.discountPrice : 0)))}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            )}

            {item.addonGroups.map((g) => (
              <fieldset key={g.id} id={`group-${g.id}`}>
                <legend className="font-display text-lg font-semibold">
                  {g.name}{' '}
                  <span className={cn('text-sm font-normal', showErrors && unmet.includes(g) ? 'text-destructive' : 'text-muted-foreground')}>
                    {g.minSelect > 0 ? 'Required' : 'Optional'}{g.selection === 'multi' ? ` · up to ${g.maxSelect}` : ''}
                  </span>
                </legend>
                <div className="mt-2 grid gap-2">
                  {g.addons.map((a) => {
                    const checked = addonIds.includes(a.id);
                    return (
                      <button type="button" key={a.id} role={g.selection === 'single' ? 'radio' : 'checkbox'} aria-checked={checked} disabled={!a.isAvailable} onClick={() => toggle(g.id, a.id)} className={cn('flex items-center gap-3 rounded-xl border bg-card p-3 text-left disabled:opacity-50', checked && 'border-primary ring-1 ring-primary')}>
                        <span className={cn('flex size-5 items-center justify-center border-2 border-input', g.selection === 'single' ? 'rounded-full' : 'rounded-md', checked && 'border-primary bg-primary text-primary-foreground')}>
                          {checked && <Check className="size-3.5" />}
                        </span>
                        <span className="flex-1">{a.name}{!a.isAvailable && ' (unavailable)'}</span>
                        {a.price > 0 && <span className="text-sm font-medium">+ {format(a.price)}</span>}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            ))}

            <label className="block">
              <span className="font-display text-lg font-semibold">Special instructions</span>
              <textarea value={instructions} onChange={(e) => setInstructions(e.target.value)} maxLength={200} rows={2} placeholder="Less spicy, no onion, less sugar..." className="mt-2 w-full rounded-xl border border-input bg-card p-3 text-base" />
              <span className="block text-right text-xs text-muted-foreground">{instructions.length}/200</span>
            </label>

            {suggestions(item, items).map((group) => (
              <section key={group.title}>
                <h3 className="flex items-center gap-2 font-display text-lg font-semibold"><Sparkles className="size-4 text-brand-accent" /> {group.title}</h3>
                <ul className="no-scrollbar -mx-4 mt-2 flex gap-3 overflow-x-auto px-4">
                  {group.list.map((r) => (
                    <li key={r.id} className="w-32 shrink-0">
                      <button type="button" onClick={() => onOpenItem(r)} className="w-full text-left">
                        <Img src={r.images[0]?.url} alt={r.name} className="aspect-square w-full rounded-xl" sizes="128px" />
                        <span className="mt-1 line-clamp-1 text-sm font-medium">{r.name}</span>
                        <span className="text-sm text-muted-foreground">{format(r.discountPrice ?? r.price)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </div>

        <div className="safe-bottom border-t bg-card px-4 pt-3">
          <div className="mb-3 flex items-center gap-3">
            <div className="flex items-center rounded-full border">
              <Button variant="ghost" size="icon" className="rounded-full" aria-label="Decrease quantity" disabled={quantity <= 1} onClick={() => setQuantity(quantity - 1)}><Minus /></Button>
              <span className="w-7 text-center font-semibold" aria-live="polite">{quantity}</span>
              <Button variant="ghost" size="icon" className="rounded-full" aria-label="Increase quantity" disabled={quantity >= 20} onClick={() => setQuantity(quantity + 1)}><Plus /></Button>
            </div>
            <Button size="lg" className="h-12 flex-1 rounded-full text-base" disabled={!item.available || (item.variants.length > 0 && !variant)} onClick={submit}>
              {item.available ? `${editing ? 'Update' : 'Add to cart'} · ${format(unit * quantity)}` : item.unavailableReason}
            </Button>
          </div>
        </div>

        {fullscreen && (
          <div className="absolute inset-0 z-30 bg-black" role="dialog" aria-label="Image preview">
            <button onClick={() => setFullscreen(false)} aria-label="Close preview" className="absolute right-3 top-3 z-10 flex size-10 items-center justify-center rounded-full bg-white/90 text-black"><X /></button>
            <Swiper modules={[Zoom, Pagination]} zoom pagination={{ clickable: true }} initialSlide={index} className="h-full [--swiper-pagination-color:#fff]">
              {item.images.map((image) => (
                <SwiperSlide key={image.id}>
                  <div className="swiper-zoom-container">
                    {/* eslint-disable-next-line @next/next/no-img-element -- Swiper zoom needs a plain img */}
                    <img src={image.url} alt={image.alt} className="max-h-full object-contain" />
                  </div>
                </SwiperSlide>
              ))}
            </Swiper>
            <p className="absolute inset-x-0 bottom-10 text-center text-xs text-white/70">Pinch or double-tap to zoom</p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
