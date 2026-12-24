'use client';

/** Data table and form engine used by the management screens. */
import { useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { Busy, Confirm, Empty, ErrorState, Field, Img, Loading, NativeSelect } from '@/components/shared/ui';
import { api, ApiError, qs } from '@/lib/api-client';
import { formatMoney, fromPaise, toPaise } from '@/lib/money';
import { cn } from '@/lib/utils';

export type Row = Record<string, unknown> & { id: string };

export interface Column<T> {
  key: string;
  label: string;
  render?: (row: T) => React.ReactNode;
  type?: 'money' | 'date' | 'datetime' | 'number';
  sortable?: boolean;
}

export function cell(value: unknown, type?: Column<unknown>['type']): React.ReactNode {
  if (value === null || value === undefined || value === '') return <span className="text-muted-foreground">—</span>;
  if (type === 'money') return formatMoney(Number(value));
  if (type === 'date') return new Date(String(value)).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  if (type === 'datetime') return new Date(String(value)).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  return String(value);
}

export function DataTable<T extends object>({ columns, rows, actions, empty = 'Nothing to show', onRow }: { columns: Column<T>[]; rows: T[]; actions?: (row: T) => React.ReactNode; empty?: string; onRow?: (row: T) => void }) {
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 } | null>(null);
  if (!rows.length) return <Empty title={empty} />;
  const value = (row: T, key: string) => (row as Record<string, unknown>)[key];
  const sorted = sort
    ? [...rows].sort((a, b) => {
        const x = value(a, sort.key) ?? '';
        const y = value(b, sort.key) ?? '';
        return sort.dir * (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true }));
      })
    : rows;
  const right = (c: Column<T>) => (c.type === 'money' || c.type === 'number' ? 'text-right' : '');
  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            {columns.map((c) => (
              <TableHead key={c.key} className={cn('whitespace-nowrap', right(c))} aria-sort={sort?.key === c.key ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined}>
                {c.sortable === false ? c.label : (
                  <button className="inline-flex items-center gap-1 font-medium" onClick={() => setSort(sort?.key === c.key ? { key: c.key, dir: sort.dir === 1 ? -1 : 1 } : { key: c.key, dir: 1 })}>
                    {c.label}
                    {sort?.key === c.key ? sort.dir === 1 ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" /> : <ArrowUpDown className="size-3 opacity-40" />}
                  </button>
                )}
              </TableHead>
            ))}
            {actions && <TableHead className="text-right">Actions</TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody>
          {sorted.map((row, i) => (
            <TableRow key={(row as { id?: string }).id ?? i} className={cn(onRow && 'cursor-pointer')} onClick={onRow ? () => onRow(row) : undefined}>
              {columns.map((c) => <TableCell key={c.key} className={cn('max-w-72 truncate', right(c))}>{c.render ? c.render(row) : cell(value(row, c.key), c.type)}</TableCell>)}
              {actions && <TableCell className="text-right" onClick={(e) => e.stopPropagation()}><div className="flex justify-end gap-1">{actions(row)}</div></TableCell>}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

export function Pager({ page, pageSize, total, onPage }: { page: number; pageSize: number; total: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  return (
    <div className="flex items-center justify-between border-t px-3 py-2 text-sm text-muted-foreground">
      <span>{total} record{total === 1 ? '' : 's'}</span>
      <span className="flex items-center gap-2">
        <Button variant="outline" size="icon" aria-label="Previous page" disabled={page <= 1} onClick={() => onPage(page - 1)}><ChevronLeft /></Button>
        Page {page} of {pages}
        <Button variant="outline" size="icon" aria-label="Next page" disabled={page >= pages} onClick={() => onPage(page + 1)}><ChevronRight /></Button>
      </span>
    </div>
  );
}

export function Card({ title, action, children, className }: { title?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn('rounded-xl border bg-card', className)}>
      {(title || action) && (
        <header className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
          <h2 className="font-sans text-sm font-semibold tracking-normal">{title}</h2>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

export function PageHeader({ title, description, children }: { title: string; description?: string; children?: React.ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold">{title}</h1>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}

export interface FormField {
  name: string;
  label: string;
  type?: 'text' | 'textarea' | 'number' | 'money' | 'date' | 'datetime' | 'time' | 'switch' | 'select' | 'multi' | 'image' | 'receipt' | 'password' | 'color' | 'email';
  options?: { value: string; label: string }[];
  required?: boolean;
  hint?: string;
  wide?: boolean;
  /** Show only when this returns true for the current values. */
  when?: (values: Record<string, unknown>) => boolean;
  /** Convert between the stored value and what is typed (e.g. basis points shown as percent). */
  scale?: number | ((values: Record<string, unknown>) => number);
}

const pad = (n: number) => String(n).padStart(2, '0');
const toLocalInput = (v: unknown) => {
  if (!v) return '';
  const d = new Date(String(v));
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export async function uploadFile(file: File, kind: 'image' | 'receipt' = 'image') {
  const form = new FormData();
  form.set('file', file);
  form.set('kind', kind);
  return (await api<{ url: string }>('/uploads', { form })).url;
}

export function RecordForm({ fields, initial, submitLabel = 'Save', onSubmit }: { fields: FormField[]; initial: Record<string, unknown>; submitLabel?: string; onSubmit: (values: Record<string, unknown>) => Promise<void> }) {
  const [values, setValues] = useState<Record<string, unknown>>(() => {
    const out: Record<string, unknown> = {};
    for (const f of fields) {
      const v = initial[f.name];
      const scale = typeof f.scale === 'function' ? f.scale(initial) : f.scale;
      if (f.type === 'money') out[f.name] = typeof v === 'number' ? fromPaise(v) : '';
      else if (f.type === 'switch') out[f.name] = v ?? false;
      else if (f.type === 'multi') out[f.name] = v ?? [];
      else if (f.type === 'datetime') out[f.name] = toLocalInput(v);
      else if (f.type === 'time') out[f.name] = typeof v === 'string' ? v.slice(0, 5) : '';
      else if (scale && typeof v === 'number') out[f.name] = String(v / scale);
      else out[f.name] = v ?? (f.type === 'select' && f.required ? (f.options?.[0]?.value ?? '') : '');
    }
    return out;
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const set = (name: string, v: unknown) => setValues((c) => ({ ...c, [name]: v }));
  const visible = fields.filter((f) => !f.when || f.when(values));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const problems: Record<string, string> = {};
    const payload: Record<string, unknown> = {};
    for (const f of visible) {
      let v = values[f.name];
      if (f.required && (v === '' || v === null || v === undefined || (Array.isArray(v) && !v.length))) problems[f.name] = 'Required';
      const scale = typeof f.scale === 'function' ? f.scale(values) : f.scale;
      try {
        if (f.type === 'money') v = v === '' ? (f.required ? 0 : null) : toPaise(v as string);
        else if (f.type === 'number' || scale) v = v === '' ? null : Math.round(Number(v) * (scale ?? 1) * 10000) / 10000;
        else if (f.type === 'datetime') v = v ? new Date(v as string).toISOString() : null;
        else if (f.type === 'image' || f.type === 'receipt') v = v || null;
      } catch (error) {
        problems[f.name] = (error as Error).message;
      }
      // Empty optional numbers are left out so server defaults apply.
      if (!(v === null && (f.type === 'number' || f.type === 'money') && !(f.name in initial && initial[f.name] !== null))) payload[f.name] = v;
    }
    setErrors(problems);
    if (Object.keys(problems).length) return;
    setBusy(true);
    try {
      await onSubmit(payload);
    } catch (error) {
      if (error instanceof ApiError && error.details) {
        setErrors(Object.fromEntries(Object.entries(error.details as Record<string, string[]>).map(([k, m]) => [k, m[0]])));
      }
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2" noValidate>
      {visible.map((f) => {
        const v = values[f.name];
        const wide = f.wide || f.type === 'textarea' || f.type === 'multi' ? 'sm:col-span-2' : '';
        const error = errors[f.name];
        if (f.type === 'switch') {
          return (
            <label key={f.name} className={cn('flex items-center justify-between gap-3 rounded-lg border p-3 text-sm font-medium', wide)}>
              <span>{f.label}{f.hint && <span className="block text-xs font-normal text-muted-foreground">{f.hint}</span>}</span>
              <Switch checked={!!v} onCheckedChange={(c) => set(f.name, c)} />
            </label>
          );
        }
        if (f.type === 'multi') {
          const selected = v as string[];
          return (
            <fieldset key={f.name} className={cn('text-sm', wide)}>
              <legend className="mb-1.5 font-medium">{f.label}</legend>
              <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto rounded-md border p-2">
                {f.options?.map((o) => (
                  <button type="button" key={o.value} aria-pressed={selected.includes(o.value)} onClick={() => set(f.name, selected.includes(o.value) ? selected.filter((x) => x !== o.value) : [...selected, o.value])} className={cn('rounded-full border px-3 py-1', selected.includes(o.value) && 'border-primary bg-primary text-primary-foreground')}>
                    {o.label}
                  </button>
                ))}
                {!f.options?.length && <span className="text-muted-foreground">No options yet</span>}
              </div>
              {(error || f.hint) && <p className={cn('mt-1 text-xs', error ? 'text-destructive' : 'text-muted-foreground')}>{error || f.hint}</p>}
            </fieldset>
          );
        }
        return (
          <Field key={f.name} label={f.label + (f.required ? ' *' : '')} error={error} hint={f.hint} className={wide}>
            {f.type === 'textarea' ? (
              <Textarea value={String(v)} onChange={(e) => set(f.name, e.target.value)} />
            ) : f.type === 'select' ? (
              <NativeSelect value={String(v ?? '')} onChange={(e) => set(f.name, e.target.value)}>
                {!f.required && <option value="">None</option>}
                {f.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </NativeSelect>
            ) : f.type === 'image' || f.type === 'receipt' ? (
              <span className="flex items-center gap-2">
                {f.type === 'image' && !!v && <Img src={String(v)} alt="" className="size-11 shrink-0 rounded-md" sizes="44px" />}
                {f.type === 'receipt' && !!v && <a href={String(v)} target="_blank" rel="noreferrer" className="shrink-0 text-sm underline">View</a>}
                <Input
                  type="file"
                  accept={f.type === 'receipt' ? 'image/*,application/pdf' : 'image/jpeg,image/png,image/webp,image/avif'}
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    try {
                      set(f.name, await uploadFile(file, f.type === 'receipt' ? 'receipt' : 'image'));
                      toast.success('Uploaded. Save to keep it.');
                    } catch (err) {
                      toast.error((err as Error).message);
                    }
                  }}
                />
              </span>
            ) : (
              <Input
                type={f.type === 'money' || f.type === 'number' ? 'text' : f.type === 'datetime' ? 'datetime-local' : (f.type ?? 'text')}
                inputMode={f.type === 'money' || f.type === 'number' ? 'decimal' : undefined}
                value={String(v ?? '')}
                onChange={(e) => set(f.name, e.target.value)}
              />
            )}
          </Field>
        );
      })}
      <div className="flex justify-end sm:col-span-2">
        <Busy type="submit" busy={busy}>{submitLabel}</Busy>
      </div>
    </form>
  );
}

export function FormDialog({ open, onClose, title, description, children }: { open: boolean; onClose: () => void; title: string; description?: string; children: React.ReactNode }) {
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className={description ? undefined : 'sr-only'}>{description ?? title}</DialogDescription>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}

export interface ResourceProps {
  resource: string;
  title: string;
  singular: string;
  columns: Column<Row>[];
  fields?: FormField[];
  filters?: { name: string; label: string; options: { value: string; label: string }[] }[];
  defaults?: Record<string, unknown>;
  canCreate?: boolean;
  deletion?: 'delete' | 'cancel' | 'none';
  rowActions?: (row: Row) => React.ReactNode;
  pageSize?: number;
  dateRange?: boolean;
  toolbar?: React.ReactNode;
}

/** Search, filter, paginate, create, edit and delete for one `/admin/r/:resource` collection. */
export function ResourceManager(p: ResourceProps) {
  const client = useQueryClient();
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<Row | 'new' | null>(null);
  const pageSize = p.pageSize ?? 20;
  const query = useQuery({
    queryKey: ['resource', p.resource, page, q, filters, pageSize],
    queryFn: () => api<{ rows: Row[]; total: number }>(`/admin/r/${p.resource}${qs({ page, pageSize, q, ...filters })}`),
    placeholderData: keepPreviousData,
  });
  const refresh = () => client.invalidateQueries({ queryKey: ['resource', p.resource] });

  async function remove(row: Row, reason: string) {
    try {
      await api(`/admin/r/${p.resource}/${row.id}${qs({ reason })}`, { method: 'DELETE' });
      toast.success(p.deletion === 'cancel' ? `${p.singular} cancelled` : `${p.singular} deleted`);
      await refresh();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <Card
      title={p.title}
      action={
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input aria-label={`Search ${p.title}`} placeholder="Search" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} className="h-9 w-44 pl-8" />
          </div>
          {p.filters?.map((f) => (
            <NativeSelect key={f.name} aria-label={f.label} className="h-9" value={filters[f.name] ?? ''} onChange={(e) => { setFilters({ ...filters, [f.name]: e.target.value }); setPage(1); }}>
              <option value="">{f.label}: all</option>
              {f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </NativeSelect>
          ))}
          {p.dateRange && (['from', 'to'] as const).map((k) => (
            <Input key={k} type="date" aria-label={k === 'from' ? 'From date' : 'To date'} className="h-9 w-36" value={filters[k] ?? ''} onChange={(e) => { setFilters({ ...filters, [k]: e.target.value }); setPage(1); }} />
          ))}
          {p.toolbar}
          {p.fields && p.canCreate !== false && <Button size="sm" onClick={() => setEditing('new')}><Plus /> Add {p.singular.toLowerCase()}</Button>}
        </div>
      }
    >
      {query.isLoading ? <Loading /> : query.error ? <ErrorState error={query.error} retry={() => query.refetch()} /> : (
        <>
          <DataTable
            columns={p.columns}
            rows={query.data?.rows ?? []}
            empty={`No ${p.title.toLowerCase()} found`}
            actions={p.fields || p.rowActions ? (row) => (
              <>
                {p.rowActions?.(row)}
                {p.fields && <Button variant="ghost" size="icon" aria-label={`Edit ${p.singular}`} onClick={() => setEditing(row)}><Pencil /></Button>}
                {p.deletion !== 'none' && p.fields && row.status !== 'cancelled' && (
                  <Confirm
                    destructive
                    title={`${p.deletion === 'cancel' ? 'Cancel' : 'Delete'} this ${p.singular.toLowerCase()}?`}
                    reason={p.deletion === 'cancel' ? 'Reason' : undefined}
                    confirmLabel={p.deletion === 'cancel' ? `Cancel ${p.singular.toLowerCase()}` : 'Delete'}
                    onConfirm={(reason) => remove(row, reason)}
                    trigger={<Button variant="ghost" size="icon" aria-label={`Remove ${p.singular}`} className="text-destructive"><Trash2 /></Button>}
                  />
                )}
              </>
            ) : undefined}
          />
          <Pager page={page} pageSize={pageSize} total={query.data?.total ?? 0} onPage={setPage} />
        </>
      )}
      {p.fields && (
        <FormDialog open={editing !== null} onClose={() => setEditing(null)} title={editing === 'new' ? `Add ${p.singular.toLowerCase()}` : `Edit ${p.singular.toLowerCase()}`}>
          {editing !== null && (
            <RecordForm
              key={editing === 'new' ? 'new' : editing.id}
              fields={p.fields}
              initial={editing === 'new' ? (p.defaults ?? {}) : editing}
              onSubmit={async (values) => {
                await api(`/admin/r/${p.resource}${editing === 'new' ? '' : `/${editing.id}`}`, { method: editing === 'new' ? 'POST' : 'PATCH', body: values });
                toast.success(`${p.singular} saved`);
                setEditing(null);
                await refresh();
              }}
            />
          )}
        </FormDialog>
      )}
    </Card>
  );
}

export function useOptions(resource: string, label: (r: Row) => string = (r) => String(r.name), enabled = true) {
  const q = useQuery({ queryKey: ['resource', resource, 'options'], queryFn: () => api<{ rows: Row[] }>(`/admin/r/${resource}?pageSize=500`), enabled });
  return (q.data?.rows ?? []).map((r) => ({ value: r.id, label: label(r) }));
}
