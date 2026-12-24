'use client';

/** Categories (drag to reorder), add-on groups, allergens and kitchen sections. */
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, GripVertical, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Busy, Confirm, Empty, ErrorState, Field, Img, Loading, NativeSelect } from '@/components/shared/ui';
import { api } from '@/lib/api-client';
import { formatMoney, fromPaise, toPaise } from '@/lib/money';
import { cn } from '@/lib/utils';
import { Card, FormDialog, PageHeader, RecordForm, ResourceManager, useOptions, type FormField, type Row } from './data';

function Categories() {
  const client = useQueryClient();
  const [editing, setEditing] = useState<Row | 'new' | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const q = useQuery({ queryKey: ['resource', 'categories', 'all'], queryFn: () => api<{ rows: Row[] }>('/admin/r/categories?pageSize=500') });
  const sections = useOptions('kitchen-sections');
  const rows = q.data?.rows ?? [];
  const refresh = () => client.invalidateQueries({ queryKey: ['resource', 'categories'] });

  const reorder = async (from: number, to: number) => {
    if (to < 0 || to >= rows.length || from === to) return;
    const ids = rows.map((r) => r.id);
    ids.splice(to, 0, ...ids.splice(from, 1));
    client.setQueryData(['resource', 'categories', 'all'], { rows: ids.map((id) => rows.find((r) => r.id === id)!) });
    try {
      await api('/admin/categories/order', { method: 'PUT', body: { ids } });
      toast.success('Order saved');
    } catch (e) {
      toast.error((e as Error).message);
    }
    await refresh();
  };

  const fields: FormField[] = [
    { name: 'name', label: 'Name', required: true },
    { name: 'parentId', label: 'Parent category', type: 'select', options: rows.filter((r) => !r.parentId && r.id !== (editing as Row | null)?.id).map((r) => ({ value: r.id, label: String(r.name) })) },
    { name: 'kitchenSectionId', label: 'Kitchen section', type: 'select', options: sections },
    { name: 'imageUrl', label: 'Image', type: 'image' },
    { name: 'availableFrom', label: 'Served from', type: 'time', hint: 'Leave both empty for all day' },
    { name: 'availableTo', label: 'Served until', type: 'time' },
    { name: 'description', label: 'Description', type: 'textarea' },
    { name: 'isActive', label: 'Visible on menu', type: 'switch' },
  ];

  return (
    <Card title="Categories" action={<Button size="sm" onClick={() => setEditing('new')}><Plus /> Add category</Button>}>
      {q.isLoading ? <Loading /> : q.error ? <ErrorState error={q.error} retry={() => q.refetch()} /> : !rows.length ? <Empty title="No categories yet" /> : (
        <ul className="divide-y">
          {rows.map((r, i) => (
            <li
              key={r.id}
              draggable
              onDragStart={() => setDragging(r.id)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => { void reorder(rows.findIndex((x) => x.id === dragging), i); setDragging(null); }}
              onDragEnd={() => setDragging(null)}
              className={cn('flex items-center gap-3 px-3 py-2', dragging === r.id && 'opacity-40')}
            >
              <GripVertical className="size-4 cursor-grab text-muted-foreground" aria-hidden />
              <Img src={r.imageUrl as string} alt="" className="size-10 rounded-md" sizes="40px" />
              <span className="min-w-0 flex-1">
                <span className="font-medium">{r.parentId ? '↳ ' : ''}{String(r.name)}</span>
                <span className="block text-xs text-muted-foreground">
                  {r.isActive ? 'Visible' : 'Hidden'}{r.availableFrom ? ` · ${String(r.availableFrom).slice(0, 5)}–${String(r.availableTo ?? '').slice(0, 5)}` : ''}
                </span>
              </span>
              <Button variant="ghost" size="icon" aria-label={`Move ${r.name} up`} disabled={i === 0} onClick={() => reorder(i, i - 1)}><ArrowUp /></Button>
              <Button variant="ghost" size="icon" aria-label={`Move ${r.name} down`} disabled={i === rows.length - 1} onClick={() => reorder(i, i + 1)}><ArrowDown /></Button>
              <Button variant="ghost" size="icon" aria-label={`Edit ${r.name}`} onClick={() => setEditing(r)}><Pencil /></Button>
              <Confirm
                destructive
                title={`Delete ${r.name}?`}
                description="Only empty categories can be deleted."
                confirmLabel="Delete"
                onConfirm={async () => {
                  try {
                    await api(`/admin/r/categories/${r.id}`, { method: 'DELETE' });
                    toast.success('Category deleted');
                  } catch (e) {
                    toast.error((e as Error).message);
                  }
                  await refresh();
                }}
                trigger={<Button variant="ghost" size="icon" aria-label={`Delete ${r.name}`} className="text-destructive"><Trash2 /></Button>}
              />
            </li>
          ))}
        </ul>
      )}
      <FormDialog open={editing !== null} onClose={() => setEditing(null)} title={editing === 'new' ? 'Add category' : 'Edit category'}>
        {editing !== null && (
          <RecordForm
            fields={fields}
            initial={editing === 'new' ? { isActive: true, sortOrder: rows.length } : editing}
            onSubmit={async (values) => {
              await api(editing === 'new' ? '/admin/r/categories' : `/admin/r/categories/${editing.id}`, { method: editing === 'new' ? 'POST' : 'PATCH', body: editing === 'new' ? { ...values, sortOrder: rows.length } : values });
              toast.success('Category saved');
              setEditing(null);
              await refresh();
            }}
          />
        )}
      </FormDialog>
    </Card>
  );
}

interface AddonDraft { id?: string; name: string; price: string; isAvailable: boolean }

function AddonGroupForm({ row, onDone }: { row: Row | null; onDone: () => Promise<unknown> }) {
  const [name, setName] = useState(String(row?.name ?? ''));
  const [selection, setSelection] = useState(String(row?.selection ?? 'multi'));
  const [minSelect, setMin] = useState(String(row?.minSelect ?? 0));
  const [maxSelect, setMax] = useState(String(row?.maxSelect ?? 3));
  const [addons, setAddons] = useState<AddonDraft[]>(((row?.addons as { id: string; name: string; price: number; isAvailable: boolean }[]) ?? []).map((a) => ({ ...a, price: fromPaise(a.price) })));
  const [busy, setBusy] = useState(false);
  const patch = (i: number, v: Partial<AddonDraft>) => setAddons(addons.map((a, n) => (n === i ? { ...a, ...v } : a)));
  return (
    <form
      className="grid gap-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
          await api(row ? `/admin/r/addon-groups/${row.id}` : '/admin/r/addon-groups', {
            method: row ? 'PATCH' : 'POST',
            body: { name, selection, minSelect: Number(minSelect), maxSelect: selection === 'single' ? 1 : Number(maxSelect), addons: addons.map((a) => ({ ...a, price: toPaise(a.price || '0') })) },
          });
          toast.success('Add-on group saved');
          await onDone();
        } catch (error) {
          toast.error((error as Error).message);
        }
        setBusy(false);
      }}
    >
      <div className="grid gap-3 sm:grid-cols-4">
        <Field label="Group name" className="sm:col-span-2"><Input required value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Selection"><NativeSelect value={selection} onChange={(e) => setSelection(e.target.value)}><option value="single">Choose one</option><option value="multi">Choose many</option></NativeSelect></Field>
        <Field label="Minimum / maximum">
          <span className="flex gap-1"><Input type="number" aria-label="Minimum choices" min={0} max={10} value={minSelect} onChange={(e) => setMin(e.target.value)} /><Input type="number" aria-label="Maximum choices" min={1} max={10} disabled={selection === 'single'} value={selection === 'single' ? 1 : maxSelect} onChange={(e) => setMax(e.target.value)} /></span>
        </Field>
      </div>
      {addons.map((a, i) => (
        <div key={a.id ?? i} className="flex items-center gap-2">
          <Input aria-label="Option name" placeholder="Option" required value={a.name} onChange={(e) => patch(i, { name: e.target.value })} />
          <Input aria-label="Option price" placeholder="₹" inputMode="decimal" className="w-24" value={a.price} onChange={(e) => patch(i, { price: e.target.value })} />
          <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={a.isAvailable} onChange={(e) => patch(i, { isAvailable: e.target.checked })} />On</label>
          <Button type="button" variant="ghost" size="icon" aria-label="Remove option" onClick={() => setAddons(addons.filter((_, n) => n !== i))}><Trash2 /></Button>
        </div>
      ))}
      <Button type="button" variant="outline" size="sm" onClick={() => setAddons([...addons, { name: '', price: '', isAvailable: true }])}><Plus /> Add option</Button>
      <Busy type="submit" busy={busy}>Save group</Busy>
    </form>
  );
}

function AddonGroups() {
  const client = useQueryClient();
  const [editing, setEditing] = useState<Row | 'new' | null>(null);
  const q = useQuery({ queryKey: ['resource', 'addon-groups', 'all'], queryFn: () => api<{ rows: Row[] }>('/admin/r/addon-groups?pageSize=500') });
  const refresh = () => client.invalidateQueries({ queryKey: ['resource', 'addon-groups'] });
  return (
    <Card title="Add-on groups" action={<Button size="sm" onClick={() => setEditing('new')}><Plus /> Add group</Button>}>
      {q.isLoading ? <Loading /> : q.error ? <ErrorState error={q.error} /> : !q.data?.rows.length ? <Empty title="No add-on groups" /> : (
        <ul className="divide-y">
          {q.data.rows.map((g) => (
            <li key={g.id} className="flex items-center gap-2 px-4 py-2">
              <span className="min-w-0 flex-1">
                <strong>{String(g.name)}</strong> <span className="text-xs text-muted-foreground">{g.selection === 'single' ? 'choose one' : `up to ${g.maxSelect}`}{Number(g.minSelect) > 0 ? ' · required' : ''}</span>
                <span className="block truncate text-sm text-muted-foreground">{(g.addons as { name: string; price: number }[]).map((a) => `${a.name} ${a.price ? `+${formatMoney(a.price)}` : ''}`).join(', ')}</span>
              </span>
              <Button variant="ghost" size="icon" aria-label={`Edit ${g.name}`} onClick={() => setEditing(g)}><Pencil /></Button>
              <Confirm destructive title={`Delete ${g.name}?`} confirmLabel="Delete" onConfirm={async () => { await api(`/admin/r/addon-groups/${g.id}`, { method: 'DELETE' }).catch((e) => toast.error(e.message)); await refresh(); }} trigger={<Button variant="ghost" size="icon" aria-label={`Delete ${g.name}`} className="text-destructive"><Trash2 /></Button>} />
            </li>
          ))}
        </ul>
      )}
      <FormDialog open={editing !== null} onClose={() => setEditing(null)} title={editing === 'new' ? 'Add add-on group' : 'Edit add-on group'}>
        {editing !== null && <AddonGroupForm row={editing === 'new' ? null : editing} onDone={async () => { setEditing(null); await refresh(); }} />}
      </FormDialog>
    </Card>
  );
}

export function CategoriesScreen() {
  return (
    <>
      <PageHeader title="Categories & add-ons" description="Drag categories to change the order guests see" />
      <Tabs defaultValue="categories">
        <TabsList>
          <TabsTrigger value="categories">Categories</TabsTrigger>
          <TabsTrigger value="addons">Add-on groups</TabsTrigger>
          <TabsTrigger value="allergens">Allergens</TabsTrigger>
          <TabsTrigger value="sections">Kitchen sections</TabsTrigger>
        </TabsList>
        <TabsContent value="categories"><Categories /></TabsContent>
        <TabsContent value="addons"><AddonGroups /></TabsContent>
        <TabsContent value="allergens"><ResourceManager resource="allergens" title="Allergens" singular="Allergen" columns={[{ key: 'name', label: 'Name' }]} fields={[{ name: 'name', label: 'Name', required: true, wide: true }]} /></TabsContent>
        <TabsContent value="sections">
          <ResourceManager resource="kitchen-sections" title="Kitchen sections" singular="Section" columns={[{ key: 'name', label: 'Name' }, { key: 'sortOrder', label: 'Order', type: 'number' }]} fields={[{ name: 'name', label: 'Name', required: true }, { name: 'sortOrder', label: 'Display order', type: 'number' }]} />
        </TabsContent>
      </Tabs>
    </>
  );
}
