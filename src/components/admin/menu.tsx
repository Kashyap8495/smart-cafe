'use client';

/** Menu items: searchable list and the full editor. */
import { useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, Copy, Pencil, Plus, Star, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Textarea } from '@/components/ui/textarea';
import { Busy, Confirm, ErrorState, Field, FoodMark, Img, Loading, NativeSelect, StatusBadge } from '@/components/shared/ui';
import { api, ApiError, qs } from '@/lib/api-client';
import { formatMoney, fromPaise, toPaise } from '@/lib/money';
import { cn } from '@/lib/utils';
import type { Permission } from '@/constants/permissions';
import { Card, DataTable, PageHeader, Pager, useOptions } from './data';

interface ListRow {
  id: string;
  name: string;
  category: string;
  basePrice: number;
  discountPrice: number | null;
  foodType: string;
  availabilityStatus: string;
  isActive: boolean;
  isBestseller: boolean;
  imageUrl: string | null;
}

interface Variant { id?: string; name: string; price: string; prepMinutes: string; servingSize: string; isAvailable: boolean; isDefault: boolean }
interface Ingredient { ingredientId: string | null; name: string; description: string; imageUrl: string | null; isPublic: boolean }
interface RecipeLine { ingredientId: string; quantity: string; variantName: string | null }
interface Image { id: string; url: string; isCover: boolean; isPlaceholder: boolean; alt: string }

interface Full {
  id: string;
  name: string;
  categoryId: string;
  kitchenSectionId: string | null;
  shortDescription: string;
  description: string;
  basePrice: number;
  discountPrice: number | null;
  taxRateBps: number | null;
  foodType: string;
  prepMinutes: number;
  servingSize: string;
  spicyLevel: number;
  availabilityStatus: string;
  isActive: boolean;
  availableFrom: string | null;
  availableTo: string | null;
  isBestseller: boolean;
  isChefSpecial: boolean;
  isFeatured: boolean;
  isRecommended: boolean;
  isCombo: boolean;
  sortOrder: number;
  variants: { id: string; name: string; price: number; prepMinutes: number | null; servingSize: string; isAvailable: boolean; isDefault: boolean }[];
  images: Image[];
  ingredients: Ingredient[];
  addonGroupIds: string[];
  allergenIds: string[];
  recipe: { ingredientId: string; quantity: number; variantName: string | null }[];
}

const blank = {
  name: '', categoryId: '', kitchenSectionId: '', shortDescription: '', description: '', basePrice: '', discountPrice: '', taxPercent: '',
  foodType: 'veg', prepMinutes: '10', servingSize: '', spicyLevel: '0', availabilityStatus: 'available', isActive: true,
  availableFrom: '', availableTo: '', isBestseller: false, isChefSpecial: false, isFeatured: false, isRecommended: false, isCombo: false, sortOrder: 0,
};

const fromItem = (i: Full): typeof blank => ({
  name: i.name, categoryId: i.categoryId, kitchenSectionId: i.kitchenSectionId ?? '', shortDescription: i.shortDescription, description: i.description,
  basePrice: fromPaise(i.basePrice), discountPrice: i.discountPrice === null ? '' : fromPaise(i.discountPrice), taxPercent: i.taxRateBps === null ? '' : String(i.taxRateBps / 100),
  foodType: i.foodType, prepMinutes: String(i.prepMinutes), servingSize: i.servingSize, spicyLevel: String(i.spicyLevel), availabilityStatus: i.availabilityStatus,
  isActive: i.isActive, availableFrom: i.availableFrom?.slice(0, 5) ?? '', availableTo: i.availableTo?.slice(0, 5) ?? '',
  isBestseller: i.isBestseller, isChefSpecial: i.isChefSpecial, isFeatured: i.isFeatured, isRecommended: i.isRecommended, isCombo: i.isCombo, sortOrder: i.sortOrder,
});

function Chips({ options, value, onChange }: { options: { value: string; label: string }[]; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button type="button" key={o.value} aria-pressed={value.includes(o.value)} onClick={() => onChange(value.includes(o.value) ? value.filter((x) => x !== o.value) : [...value, o.value])} className={cn('rounded-full border px-3 py-1 text-sm', value.includes(o.value) && 'border-primary bg-primary text-primary-foreground')}>
          {o.label}
        </button>
      ))}
      {!options.length && <span className="text-sm text-muted-foreground">None set up yet</span>}
    </div>
  );
}

const Section = ({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) => (
  <section className="space-y-3 rounded-xl border p-3">
    <div>
      <h3 className="text-sm font-semibold">{title}</h3>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
    {children}
  </section>
);

function Editor({ item, permissions, onSaved }: { item: Full | null; permissions: Permission[]; onSaved: (id: string) => Promise<unknown> }) {
  const canRecipe = permissions.includes('inventory.manage');
  const categories = useOptions('categories');
  const sections = useOptions('kitchen-sections');
  const groups = useOptions('addon-groups');
  const allergens = useOptions('allergens');
  const ingredientQuery = useQuery({ queryKey: ['resource', 'ingredients', 'options'], queryFn: () => api<{ rows: { id: string; name: string; unit: string }[] }>('/admin/r/ingredients?pageSize=500') });
  const stock = ingredientQuery.data?.rows ?? [];

  const [f, setF] = useState(item ? fromItem(item) : blank);
  const [variants, setVariants] = useState<Variant[]>(item?.variants.map((v) => ({ id: v.id, name: v.name, price: fromPaise(v.price), prepMinutes: v.prepMinutes?.toString() ?? '', servingSize: v.servingSize, isAvailable: v.isAvailable, isDefault: v.isDefault })) ?? []);
  const [ingredients, setIngredients] = useState<Ingredient[]>(item?.ingredients.map(({ ingredientId, name, description, imageUrl, isPublic }) => ({ ingredientId, name, description, imageUrl, isPublic })) ?? []);
  const [recipe, setRecipe] = useState<RecipeLine[]>(item?.recipe.map((r) => ({ ...r, quantity: String(r.quantity) })) ?? []);
  const [addonGroupIds, setGroups] = useState(item?.addonGroupIds ?? []);
  const [allergenIds, setAllergens] = useState(item?.allergenIds ?? []);
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof typeof blank>(k: K, v: (typeof blank)[K]) => setF((c) => ({ ...c, [k]: v }));
  const patch = <T,>(list: T[], index: number, value: Partial<T>) => list.map((x, i) => (i === index ? { ...x, ...value } : x));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const body = {
        ...f,
        taxPercent: undefined,
        basePrice: toPaise(f.basePrice),
        discountPrice: f.discountPrice === '' ? null : toPaise(f.discountPrice),
        taxRateBps: f.taxPercent === '' ? null : Math.round(Number(f.taxPercent) * 100),
        prepMinutes: Number(f.prepMinutes),
        spicyLevel: Number(f.spicyLevel),
        variants: variants.map((v) => ({ ...v, price: toPaise(v.price), prepMinutes: v.prepMinutes === '' ? null : Number(v.prepMinutes) })),
        addonGroupIds,
        allergenIds,
        ingredients,
      };
      const saved = await api<{ id: string }>(item ? `/admin/menu-items/${item.id}` : '/admin/menu-items', { method: item ? 'PUT' : 'POST', body });
      if (canRecipe) {
        await api(`/admin/menu-items/${saved.id}/recipe`, { method: 'PUT', body: { lines: recipe.filter((r) => r.ingredientId && Number(r.quantity) > 0).map((r) => ({ ...r, quantity: Number(r.quantity) })) } });
      }
      if (files.length) {
        const form = new FormData();
        files.forEach((file) => form.append('files', file));
        await api(`/admin/menu-items/${saved.id}/images`, { form });
        setFiles([]);
      }
      toast.success('Item saved');
      await onSaved(saved.id);
    } catch (err) {
      const message = err instanceof ApiError || err instanceof Error ? err.message : 'Could not save';
      setError(message);
      toast.error(message);
    }
    setBusy(false);
  }

  const images = item?.images ?? [];
  const arrange = async (order: string[], coverId: string) => {
    try {
      await api(`/admin/menu-items/${item!.id}/images`, { method: 'PUT', body: { order, coverId } });
      await onSaved(item!.id);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };
  const move = (index: number, by: number) => {
    const order = images.map((i) => i.id);
    [order[index], order[index + by]] = [order[index + by], order[index]];
    return arrange(order, images.find((i) => i.isCover)?.id ?? order[0]);
  };

  return (
    <form onSubmit={save} className="space-y-3 px-4 pb-8">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name *"><Input required value={f.name} onChange={(e) => set('name', e.target.value)} /></Field>
        <Field label="Category *">
          <NativeSelect required value={f.categoryId} onChange={(e) => set('categoryId', e.target.value)}>
            <option value="">Choose…</option>
            {categories.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </NativeSelect>
        </Field>
        <Field label="Short description" className="sm:col-span-2"><Input maxLength={160} value={f.shortDescription} onChange={(e) => set('shortDescription', e.target.value)} /></Field>
        <Field label="Full description" className="sm:col-span-2"><Textarea maxLength={1500} value={f.description} onChange={(e) => set('description', e.target.value)} /></Field>
        <Field label="Base price (₹) *"><Input required inputMode="decimal" value={f.basePrice} onChange={(e) => set('basePrice', e.target.value)} /></Field>
        <Field label="Discounted price (₹)" hint="Leave empty for no discount"><Input inputMode="decimal" value={f.discountPrice} onChange={(e) => set('discountPrice', e.target.value)} /></Field>
        <Field label="GST %" hint="Empty uses the café rate"><Input inputMode="decimal" value={f.taxPercent} onChange={(e) => set('taxPercent', e.target.value)} /></Field>
        <Field label="Food type">
          <NativeSelect value={f.foodType} onChange={(e) => set('foodType', e.target.value)}><option value="veg">Vegetarian</option><option value="non_veg">Non-vegetarian</option><option value="egg">Contains egg</option></NativeSelect>
        </Field>
        <Field label="Preparation minutes"><Input type="number" min={0} max={240} value={f.prepMinutes} onChange={(e) => set('prepMinutes', e.target.value)} /></Field>
        <Field label="Serving size"><Input value={f.servingSize} onChange={(e) => set('servingSize', e.target.value)} /></Field>
        <Field label="Spice level">
          <NativeSelect value={f.spicyLevel} onChange={(e) => set('spicyLevel', e.target.value)}>{['Not spicy', 'Mild', 'Spicy', 'Extra spicy'].map((l, i) => <option key={l} value={i}>{l}</option>)}</NativeSelect>
        </Field>
        <Field label="Kitchen section" hint="Empty uses the category's section">
          <NativeSelect value={f.kitchenSectionId} onChange={(e) => set('kitchenSectionId', e.target.value)}>
            <option value="">From category</option>
            {sections.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </NativeSelect>
        </Field>
        <Field label="Availability">
          <NativeSelect value={f.availabilityStatus} onChange={(e) => set('availabilityStatus', e.target.value)}><option value="available">Available</option><option value="out_of_stock">Out of stock</option><option value="unavailable">Temporarily unavailable</option></NativeSelect>
        </Field>
        <Field label="Served from – to">
          <span className="flex gap-2"><Input type="time" aria-label="Served from" value={f.availableFrom} onChange={(e) => set('availableFrom', e.target.value)} /><Input type="time" aria-label="Served to" value={f.availableTo} onChange={(e) => set('availableTo', e.target.value)} /></span>
        </Field>
      </div>
      <div className="flex flex-wrap gap-3 text-sm">
        {([['isActive', 'Visible on menu'], ['isBestseller', 'Bestseller'], ['isChefSpecial', "Chef's special"], ['isFeatured', 'Featured'], ['isRecommended', 'Recommended'], ['isCombo', 'Combo']] as const).map(([k, label]) => (
          <label key={k} className="flex items-center gap-1.5"><input type="checkbox" checked={f[k]} onChange={(e) => set(k, e.target.checked)} /> {label}</label>
        ))}
      </div>

      <Section title="Images" hint="JPG, PNG or WebP up to 5 MB, at most 8. The first upload replaces demo illustrations.">
        {images.length > 0 && (
          <ul className="flex flex-wrap gap-2">
            {images.map((image, i) => (
              <li key={image.id} className="w-28 space-y-1">
                <Img src={image.url} alt={image.alt} className={cn('aspect-square w-full rounded-lg border-2', image.isCover ? 'border-brand-accent' : 'border-transparent')} sizes="112px" />
                <div className="flex justify-between">
                  <button type="button" aria-label="Move left" disabled={i === 0} className="disabled:opacity-30" onClick={() => move(i, -1)}><ArrowLeft className="size-4" /></button>
                  <button type="button" aria-label="Use as cover" onClick={() => arrange(images.map((x) => x.id), image.id)}><Star className={cn('size-4', image.isCover && 'fill-amber-500 text-amber-500')} /></button>
                  <button type="button" aria-label="Delete image" className="text-destructive" onClick={async () => { await api(`/admin/menu-items/${item!.id}/images/${image.id}`, { method: 'DELETE' }).catch((e) => toast.error(e.message)); await onSaved(item!.id); }}><Trash2 className="size-4" /></button>
                  <button type="button" aria-label="Move right" disabled={i === images.length - 1} className="disabled:opacity-30" onClick={() => move(i, 1)}><ArrowRight className="size-4" /></button>
                </div>
              </li>
            ))}
          </ul>
        )}
        <Input type="file" multiple accept="image/jpeg,image/png,image/webp,image/avif" aria-label="Add images" onChange={(e) => setFiles([...(e.target.files ?? [])])} />
        {files.length > 0 && <p className="text-xs text-muted-foreground">{files.length} image(s) will upload when you save.</p>}
      </Section>

      <Section title="Sizes / variants" hint="When present, the variant price replaces the base price.">
        {variants.map((v, i) => (
          <div key={v.id ?? i} className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_90px_80px_1fr_auto]">
            <Input aria-label="Size name" placeholder="Name" required value={v.name} onChange={(e) => setVariants(patch(variants, i, { name: e.target.value }))} />
            <Input aria-label="Size price" placeholder="Price ₹" required inputMode="decimal" value={v.price} onChange={(e) => setVariants(patch(variants, i, { price: e.target.value }))} />
            <Input aria-label="Size preparation minutes" placeholder="Mins" type="number" value={v.prepMinutes} onChange={(e) => setVariants(patch(variants, i, { prepMinutes: e.target.value }))} />
            <Input aria-label="Size serving" placeholder="Serving size" value={v.servingSize} onChange={(e) => setVariants(patch(variants, i, { servingSize: e.target.value }))} />
            <span className="flex items-center gap-2 text-xs">
              <label className="flex items-center gap-1"><input type="radio" name="defaultVariant" checked={v.isDefault} onChange={() => setVariants(variants.map((x, n) => ({ ...x, isDefault: n === i })))} />Default</label>
              <label className="flex items-center gap-1"><input type="checkbox" checked={v.isAvailable} onChange={(e) => setVariants(patch(variants, i, { isAvailable: e.target.checked }))} />On</label>
              <Button type="button" variant="ghost" size="icon" aria-label="Remove size" onClick={() => setVariants(variants.filter((_, n) => n !== i))}><Trash2 /></Button>
            </span>
          </div>
        ))}
        <Button type="button" variant="outline" size="sm" onClick={() => setVariants([...variants, { name: '', price: f.basePrice, prepMinutes: '', servingSize: '', isAvailable: true, isDefault: !variants.length }])}><Plus /> Add size</Button>
      </Section>

      <Section title="What's inside (shown to guests)">
        {ingredients.map((x, i) => (
          <div key={i} className="flex flex-wrap items-center gap-2">
            <Input aria-label="Ingredient name" className="w-40" required value={x.name} onChange={(e) => setIngredients(patch(ingredients, i, { name: e.target.value }))} />
            <Input aria-label="Ingredient note" placeholder="Short note" className="min-w-32 flex-1" value={x.description} onChange={(e) => setIngredients(patch(ingredients, i, { description: e.target.value }))} />
            <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={x.isPublic} onChange={(e) => setIngredients(patch(ingredients, i, { isPublic: e.target.checked }))} />Public</label>
            <Button type="button" variant="ghost" size="icon" aria-label="Remove ingredient" onClick={() => setIngredients(ingredients.filter((_, n) => n !== i))}><Trash2 /></Button>
          </div>
        ))}
        <Button type="button" variant="outline" size="sm" onClick={() => setIngredients([...ingredients, { ingredientId: null, name: '', description: '', imageUrl: null, isPublic: true }])}><Plus /> Add ingredient</Button>
      </Section>

      {canRecipe && (
        <Section title="Recipe (confidential, drives stock)" hint="Quantity used per serving. Lines for “All sizes” apply to every variant unless a size has its own lines.">
          {recipe.map((r, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2">
              <NativeSelect aria-label="Stock ingredient" className="min-w-40 flex-1" value={r.ingredientId} onChange={(e) => setRecipe(patch(recipe, i, { ingredientId: e.target.value }))}>
                <option value="">Choose stock item…</option>
                {stock.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.unit})</option>)}
              </NativeSelect>
              <Input aria-label="Quantity" inputMode="decimal" className="w-24" value={r.quantity} onChange={(e) => setRecipe(patch(recipe, i, { quantity: e.target.value }))} />
              <NativeSelect aria-label="Size" value={r.variantName ?? ''} onChange={(e) => setRecipe(patch(recipe, i, { variantName: e.target.value || null }))}>
                <option value="">All sizes</option>
                {variants.filter((v) => v.name).map((v) => <option key={v.name} value={v.name}>{v.name}</option>)}
              </NativeSelect>
              <Button type="button" variant="ghost" size="icon" aria-label="Remove recipe line" onClick={() => setRecipe(recipe.filter((_, n) => n !== i))}><Trash2 /></Button>
            </div>
          ))}
          <Button type="button" variant="outline" size="sm" onClick={() => setRecipe([...recipe, { ingredientId: '', quantity: '', variantName: null }])}><Plus /> Add recipe line</Button>
        </Section>
      )}

      <Section title="Add-on groups"><Chips options={groups} value={addonGroupIds} onChange={setGroups} /></Section>
      <Section title="Allergens"><Chips options={allergens} value={allergenIds} onChange={setAllergens} /></Section>

      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Busy type="submit" busy={busy} className="w-full">{item ? 'Save changes' : 'Create item'}</Busy>
    </form>
  );
}

export function MenuItems({ permissions }: { permissions: Permission[] }) {
  const client = useQueryClient();
  const [filters, setFilters] = useState({ q: '', categoryId: '', status: '' });
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<string | 'new' | null>(null);
  const [version, setVersion] = useState(0);
  const categories = useOptions('categories');
  const list = useQuery({ queryKey: ['menu-items', page, filters], queryFn: () => api<{ rows: ListRow[]; total: number }>(`/admin/menu-items${qs({ ...filters, page, pageSize: 20 })}`), placeholderData: keepPreviousData });
  const detail = useQuery({ queryKey: ['menu-item', editing], queryFn: () => api<Full>(`/admin/menu-items/${editing}`), enabled: !!editing && editing !== 'new', refetchOnWindowFocus: false, staleTime: Infinity });
  const refresh = () => client.invalidateQueries({ queryKey: ['menu-items'] });
  const set = (patch: Partial<typeof filters>) => { setFilters({ ...filters, ...patch }); setPage(1); };
  const act = async (action: () => Promise<unknown>, message: string) => {
    try {
      await action();
      toast.success(message);
    } catch (e) {
      toast.error((e as Error).message);
    }
    await refresh();
  };

  return (
    <>
      <PageHeader title="Menu items" description="Prices, sizes, images, recipes and availability">
        <Button onClick={() => setEditing('new')}><Plus /> Add item</Button>
      </PageHeader>
      <Card>
        <div className="flex flex-wrap gap-2 border-b p-3">
          <Input aria-label="Search items" placeholder="Search items" className="h-10 w-52" value={filters.q} onChange={(e) => set({ q: e.target.value })} />
          <NativeSelect aria-label="Category" value={filters.categoryId} onChange={(e) => set({ categoryId: e.target.value })}>
            <option value="">All categories</option>
            {categories.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </NativeSelect>
          <NativeSelect aria-label="Availability" value={filters.status} onChange={(e) => set({ status: e.target.value })}>
            <option value="">Any availability</option><option value="available">Available</option><option value="out_of_stock">Out of stock</option><option value="unavailable">Unavailable</option><option value="inactive">Hidden</option>
          </NativeSelect>
        </div>
        {list.isLoading ? <Loading /> : list.error ? <ErrorState error={list.error} retry={() => list.refetch()} /> : (
          <>
            <DataTable<ListRow>
              rows={list.data?.rows ?? []}
              empty="No items match"
              onRow={(r) => setEditing(r.id)}
              columns={[
                { key: 'name', label: 'Item', render: (r) => (
                  <span className="flex items-center gap-2"><Img src={r.imageUrl} alt="" className="size-10 shrink-0 rounded-md" sizes="40px" /><FoodMark type={r.foodType} /><span className="font-medium">{r.name}</span></span>
                ) },
                { key: 'category', label: 'Category' },
                { key: 'basePrice', label: 'Price', type: 'money', render: (r) => (r.discountPrice !== null ? <span><s className="text-muted-foreground">{formatMoney(r.basePrice)}</s> {formatMoney(r.discountPrice)}</span> : formatMoney(r.basePrice)) },
                { key: 'availabilityStatus', label: 'Status', render: (r) => (!r.isActive ? <StatusBadge status="hidden" /> : <StatusBadge status={r.availabilityStatus === 'available' ? 'available' : 'cancelled'} className="capitalize" />) },
              ]}
              actions={(r) => (
                <>
                  <Button variant="ghost" size="icon" aria-label={`Edit ${r.name}`} onClick={() => setEditing(r.id)}><Pencil /></Button>
                  <Button variant="ghost" size="icon" aria-label={`Duplicate ${r.name}`} onClick={() => act(() => api(`/admin/menu-items/${r.id}/duplicate`, { method: 'POST' }), 'Copy created as a hidden item')}><Copy /></Button>
                  <Confirm destructive title={`Delete ${r.name}?`} description="It disappears from the menu. Past orders keep their record." confirmLabel="Delete" onConfirm={() => act(() => api(`/admin/menu-items/${r.id}`, { method: 'DELETE' }), 'Item deleted')} trigger={<Button variant="ghost" size="icon" aria-label={`Delete ${r.name}`} className="text-destructive"><Trash2 /></Button>} />
                </>
              )}
            />
            <Pager page={page} pageSize={20} total={list.data?.total ?? 0} onPage={setPage} />
          </>
        )}
      </Card>
      <Sheet open={editing !== null} onOpenChange={(v) => !v && setEditing(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
          <SheetHeader>
            <SheetTitle>{editing === 'new' ? 'New menu item' : (detail.data?.name ?? 'Edit item')}</SheetTitle>
            <SheetDescription>Changes appear on guest menus immediately.</SheetDescription>
          </SheetHeader>
          {editing === 'new' ? (
            <Editor key="new" item={null} permissions={permissions} onSaved={async () => { setEditing(null); await refresh(); }} />
          ) : detail.data && detail.data.id === editing ? (
            <Editor
              key={`${detail.data.id}:${version}`}
              item={detail.data}
              permissions={permissions}
              onSaved={async () => {
                await client.refetchQueries({ queryKey: ['menu-item', editing] });
                setVersion((v) => v + 1);
                await refresh();
              }}
            />
          ) : detail.error ? <ErrorState error={detail.error} /> : <Loading />}
        </SheetContent>
      </Sheet>
    </>
  );
}
