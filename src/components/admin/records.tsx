'use client';

/** Expenses, customers, offers, feedback and the activity log. */
import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Download, History, Star } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Empty, ErrorState, Loading, NativeSelect, StatusBadge } from '@/components/shared/ui';
import { api, qs } from '@/lib/api-client';
import { formatMoney } from '@/lib/money';
import { cn } from '@/lib/utils';
import type { Permission } from '@/constants/permissions';
import { Card, DataTable, PageHeader, Pager, ResourceManager, useOptions, type Row } from './data';

const options = (values: string[]) => values.map((v) => ({ value: v, label: v.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()) }));
const METHODS = options(['cash', 'upi', 'card', 'bank_transfer']);
const today = () => new Date().toLocaleDateString('en-CA');

export function Expenses() {
  const categories = useOptions('expense-categories');
  const name = new Map(categories.map((c) => [c.value, c.label]));
  return (
    <>
      <PageHeader title="Expenses" description="Operating costs. Cancelled entries stay on record with their reason." />
      <Tabs defaultValue="expenses">
        <TabsList><TabsTrigger value="expenses">Expenses</TabsTrigger><TabsTrigger value="categories">Categories</TabsTrigger></TabsList>
        <TabsContent value="expenses">
          <ResourceManager
            resource="expenses"
            title="Expenses"
            singular="Expense"
            deletion="cancel"
            dateRange
            defaults={{ spentOn: today(), paymentMethod: 'cash' }}
            filters={[{ name: 'categoryId', label: 'Category', options: categories }, { name: 'paymentMethod', label: 'Method', options: METHODS }, { name: 'status', label: 'Status', options: options(['active', 'cancelled']) }]}
            columns={[
              { key: 'spentOn', label: 'Date', type: 'date' },
              { key: 'title', label: 'Title' },
              { key: 'categoryId', label: 'Category', render: (r) => name.get(String(r.categoryId)) ?? '—' },
              { key: 'paymentMethod', label: 'Method' },
              { key: 'amount', label: 'Amount', type: 'money' },
              { key: 'receiptUrl', label: 'Receipt', sortable: false, render: (r) => (r.receiptUrl ? <a className="underline" href={String(r.receiptUrl)} target="_blank" rel="noreferrer">View</a> : '—') },
              { key: 'status', label: 'Status', render: (r) => (r.status === 'cancelled' ? <span title={String(r.cancelReason ?? '')}><StatusBadge status="cancelled" /></span> : 'Active') },
            ]}
            fields={[
              { name: 'title', label: 'Title', required: true },
              { name: 'categoryId', label: 'Category', type: 'select', required: true, options: categories },
              { name: 'amount', label: 'Amount (₹)', type: 'money', required: true },
              { name: 'spentOn', label: 'Date', type: 'date', required: true },
              { name: 'paymentMethod', label: 'Payment method', type: 'select', required: true, options: METHODS },
              { name: 'receiptUrl', label: 'Receipt (image or PDF)', type: 'receipt' },
              { name: 'description', label: 'Description', type: 'textarea' },
            ]}
          />
        </TabsContent>
        <TabsContent value="categories">
          <ResourceManager resource="expense-categories" title="Expense categories" singular="Category" columns={[{ key: 'name', label: 'Name' }, { key: 'isCogs', label: 'Ingredient purchases', render: (r) => (r.isCogs ? 'Yes' : 'No') }]} fields={[{ name: 'name', label: 'Name', required: true }, { name: 'isCogs', label: 'Counts as ingredient purchase', type: 'switch', hint: 'Excluded from profit, which already counts stock used' }]} />
        </TabsContent>
      </Tabs>
    </>
  );
}

function CustomerHistory({ customer, onClose }: { customer: Row; onClose: () => void }) {
  const q = useQuery({
    queryKey: ['customer', customer.id],
    queryFn: () => api<{ orders: { id: string; orderNumber: number; total: number; status: string; createdAt: string; tableName: string; items: string }[]; feedback: { id: string; overall: number; comment: string }[] }>(`/customers/${customer.id}/history`),
  });
  return (
    <Sheet open onOpenChange={(v) => !v && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader><SheetTitle>{String(customer.name)}</SheetTitle><SheetDescription>{String(customer.mobile)} · {Number(customer.visits)} visits · {formatMoney(Number(customer.spent))} spent</SheetDescription></SheetHeader>
        <div className="space-y-3 px-4 pb-8 text-sm">
          {q.isLoading && <Loading />}
          {q.error && <ErrorState error={q.error} />}
          {q.data?.orders.map((o) => (
            <div key={o.id} className="rounded-lg border p-3">
              <p className="flex justify-between gap-2"><strong>#{o.orderNumber} · {o.tableName}</strong><StatusBadge status={o.status} /></p>
              <p className="text-muted-foreground">{o.items}</p>
              <p className="flex justify-between"><span>{new Date(o.createdAt).toLocaleDateString('en-IN', { dateStyle: 'medium' })}</span><span>{formatMoney(o.total)}</span></p>
            </div>
          ))}
          {!!q.data?.feedback.length && <h3 className="font-semibold">Feedback</h3>}
          {q.data?.feedback.map((f) => <p key={f.id} className="rounded-lg border p-3">{f.overall}/5 · {f.comment || 'No comment'}</p>)}
        </div>
      </SheetContent>
    </Sheet>
  );
}

export function Customers({ permissions }: { permissions: Permission[] }) {
  const [selected, setSelected] = useState<Row | null>(null);
  return (
    <>
      <PageHeader title="Customers" description="Guests who shared their name and mobile number" />
      <ResourceManager
        resource="customers"
        title="Customers"
        singular="Customer"
        canCreate={false}
        deletion="none"
        toolbar={permissions.includes('customers.export') && permissions.includes('reports.view') ? (
          <Button asChild variant="outline" size="sm"><a href="/api/v1/reports/customers/export?format=csv&from=2020-01-01" download><Download /> Export CSV</a></Button>
        ) : null}
        columns={[
          { key: 'name', label: 'Name' },
          { key: 'mobile', label: 'Mobile' },
          { key: 'visits', label: 'Visits', type: 'number' },
          { key: 'orders', label: 'Orders', type: 'number' },
          { key: 'spent', label: 'Spent', type: 'money' },
          { key: 'average', label: 'Avg visit', type: 'money' },
          { key: 'lastVisit', label: 'Last visit', type: 'date' },
          { key: 'returning', label: 'Type', render: (r) => (r.returning ? 'Returning' : 'New') },
          { key: 'marketingConsent', label: 'Marketing', render: (r) => (r.marketingConsent ? 'Opted in' : 'No') },
        ]}
        fields={[
          { name: 'notes', label: 'Private notes', type: 'textarea' },
          { name: 'marketingConsent', label: 'Agreed to marketing messages', type: 'switch', wide: true, hint: 'Only tick when the customer has said yes' },
        ]}
        rowActions={(r) => <Button variant="ghost" size="icon" aria-label={`History of ${r.name}`} onClick={() => setSelected(r)}><History /></Button>}
      />
      {selected && <CustomerHistory customer={selected} onClose={() => setSelected(null)} />}
    </>
  );
}

const OFFER_TYPES = [
  { value: 'percentage', label: 'Bill discount (%)' },
  { value: 'fixed', label: 'Bill discount (₹)' },
  { value: 'item', label: 'Item offer' },
  { value: 'category', label: 'Category offer' },
  { value: 'combo', label: 'Combo offer' },
  { value: 'happy_hour', label: 'Happy hour' },
  { value: 'bogo', label: 'Buy one get one' },
];

export function Offers() {
  const [period] = useState(() => ({ startsAt: new Date().toISOString(), endsAt: new Date(Date.now() + 30 * 86_400_000).toISOString() }));
  const categories = useOptions('categories');
  const items = useQuery({ queryKey: ['menu-items', 'options'], queryFn: () => api<{ rows: { id: string; name: string }[] }>('/admin/menu-items?pageSize=200') }).data?.rows.map((i) => ({ value: i.id, label: i.name })) ?? [];
  return (
    <>
      <PageHeader title="Offers & coupons" description="Offers apply automatically, or with a coupon code when one is set. Stackable offers add together; otherwise the best one wins." />
      <ResourceManager
        resource="offers"
        title="Offers"
        singular="Offer"
        deletion="none"
        defaults={{ type: 'percentage', valueType: 'percentage', isActive: true, minOrderAmount: 0, ...period, itemIds: [], categoryIds: [], value: 1000 }}
        filters={[{ name: 'type', label: 'Type', options: OFFER_TYPES }]}
        columns={[
          { key: 'name', label: 'Name' },
          { key: 'type', label: 'Type', render: (r) => OFFER_TYPES.find((t) => t.value === r.type)?.label },
          { key: 'value', label: 'Value', type: 'number', render: (r) => (r.type === 'bogo' ? 'Free item' : r.valueType === 'fixed' ? formatMoney(Number(r.value)) : `${Number(r.value) / 100}%`) },
          { key: 'couponCode', label: 'Coupon' },
          { key: 'endsAt', label: 'Ends', type: 'date' },
          { key: 'usedCount', label: 'Used', render: (r) => `${r.usedCount}${r.usageLimit ? ` / ${r.usageLimit}` : ''}` },
          { key: 'isActive', label: 'Status', render: (r) => (!r.isActive ? 'Off' : new Date(String(r.endsAt)) < new Date() ? 'Expired' : 'Live') },
        ]}
        fields={[
          { name: 'name', label: 'Name', required: true },
          { name: 'type', label: 'Type', type: 'select', required: true, options: OFFER_TYPES },
          { name: 'valueType', label: 'Discount in', type: 'select', required: true, options: [{ value: 'percentage', label: 'Percent' }, { value: 'fixed', label: 'Rupees' }], when: (v) => v.type !== 'bogo' },
          // Stored as paise or basis points: both are the typed number times 100.
          { name: 'value', label: 'Discount value', type: 'number', scale: 100, required: true, when: (v) => v.type !== 'bogo' },
          { name: 'couponCode', label: 'Coupon code', hint: 'Leave empty to apply automatically' },
          { name: 'minOrderAmount', label: 'Minimum bill (₹)', type: 'money' },
          { name: 'maxDiscount', label: 'Maximum discount (₹)', type: 'money' },
          { name: 'usageLimit', label: 'Usage limit (bills)', type: 'number' },
          { name: 'startsAt', label: 'Starts', type: 'datetime', required: true },
          { name: 'endsAt', label: 'Ends', type: 'datetime', required: true },
          { name: 'happyFrom', label: 'Happy hour from', type: 'time', when: (v) => v.type === 'happy_hour' },
          { name: 'happyTo', label: 'Happy hour to', type: 'time', when: (v) => v.type === 'happy_hour' },
          { name: 'itemIds', label: 'Applies to items', type: 'multi', options: items, hint: 'Combos need at least two. Empty means all items.', when: (v) => ['item', 'combo', 'bogo', 'happy_hour'].includes(String(v.type)) },
          { name: 'categoryIds', label: 'Applies to categories', type: 'multi', options: categories, when: (v) => ['category', 'happy_hour'].includes(String(v.type)) },
          { name: 'stackable', label: 'Can combine with other offers', type: 'switch' },
          { name: 'isActive', label: 'Active', type: 'switch' },
          { name: 'description', label: 'Guest-facing description', type: 'textarea' },
        ]}
      />
    </>
  );
}

const Stars = ({ value }: { value: number | null }) => (
  <span className="inline-flex gap-0.5" aria-label={value ? `${value} of 5 stars` : 'Not rated'}>
    {[1, 2, 3, 4, 5].map((n) => <Star key={n} className={cn('size-4', n <= Math.round(value ?? 0) ? 'fill-amber-500 text-amber-500' : 'text-input')} />)}
  </span>
);

interface FeedbackData {
  summary: { count: number; overall: number | null; food: number | null; service: number | null; cleanliness: number | null };
  distribution: { rating: number; count: number }[];
  rows: { id: string; overall: number; food: number | null; service: number | null; cleanliness: number | null; comment: string; createdAt: string; customer: string | null; tableName: string }[];
  total: number;
}

export function Feedback() {
  const [page, setPage] = useState(1);
  const [f, setF] = useState({ rating: '', from: '', to: '' });
  const q = useQuery({ queryKey: ['feedback', page, f], queryFn: () => api<FeedbackData>(`/feedback${qs({ ...f, page })}`), placeholderData: keepPreviousData });
  const set = (patch: Partial<typeof f>) => { setF({ ...f, ...patch }); setPage(1); };
  const s = q.data?.summary;
  return (
    <>
      <PageHeader title="Feedback" description="Every rating guests leave, good and bad">
        <NativeSelect aria-label="Rating" value={f.rating} onChange={(e) => set({ rating: e.target.value })}><option value="">All ratings</option>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} stars</option>)}</NativeSelect>
        <Input type="date" aria-label="From date" className="h-10 w-38" value={f.from} onChange={(e) => set({ from: e.target.value })} />
        <Input type="date" aria-label="To date" className="h-10 w-38" value={f.to} onChange={(e) => set({ to: e.target.value })} />
      </PageHeader>
      {q.isLoading ? <Loading /> : q.error || !q.data ? <ErrorState error={q.error} retry={() => q.refetch()} /> : (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {(['overall', 'food', 'service', 'cleanliness'] as const).map((k) => (
              <div key={k} className="rounded-xl border bg-card p-4">
                <p className="text-xs font-medium capitalize text-muted-foreground">{k}</p>
                <p className="text-2xl font-bold">{s?.[k] ?? '—'}</p>
                <Stars value={s?.[k] ?? null} />
              </div>
            ))}
          </div>
          <Card title={`${s?.count ?? 0} responses`}>
            <ul className="space-y-1 border-b p-4 text-sm">
              {[5, 4, 3, 2, 1].map((n) => {
                const count = q.data.distribution.find((d) => d.rating === n)?.count ?? 0;
                return (
                  <li key={n} className="flex items-center gap-2">
                    <span className="w-6">{n}★</span>
                    <span className="h-2 flex-1 overflow-hidden rounded-full bg-muted"><span className="block h-full bg-brand-accent" style={{ width: `${s?.count ? (count / s.count) * 100 : 0}%` }} /></span>
                    <span className="w-8 text-right tabular-nums">{count}</span>
                  </li>
                );
              })}
            </ul>
            <ul className="divide-y">
              {q.data.rows.map((r) => (
                <li key={r.id} className="px-4 py-3 text-sm">
                  <p className="flex flex-wrap items-center justify-between gap-2"><Stars value={r.overall} /><span className="text-muted-foreground">{r.customer ?? 'Guest'} · {r.tableName} · {new Date(r.createdAt).toLocaleDateString('en-IN', { dateStyle: 'medium' })}</span></p>
                  <p className="mt-1">{r.comment || <span className="text-muted-foreground">No written comment</span>}</p>
                  <p className="text-xs text-muted-foreground">Food {r.food ?? '—'} · Service {r.service ?? '—'} · Cleanliness {r.cleanliness ?? '—'}</p>
                </li>
              ))}
              {!q.data.rows.length && <Empty title="No feedback matches" />}
            </ul>
            <Pager page={page} pageSize={20} total={q.data.total} onPage={setPage} />
          </Card>
        </div>
      )}
    </>
  );
}

interface LogRow { id: string; action: string; entity: string; details: Record<string, unknown>; createdAt: string; userName: string | null }

export function ActivityLog() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const q = useQuery({ queryKey: ['audit', page, search], queryFn: () => api<{ rows: LogRow[]; total: number }>(`/audit-logs${qs({ page, q: search })}`), placeholderData: keepPreviousData });
  return (
    <>
      <PageHeader title="Activity log" description="Who changed what, and when">
        <Input aria-label="Search activity" placeholder="Search action or person" className="w-64" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
      </PageHeader>
      <Card>
        {q.isLoading ? <Loading /> : q.error ? <ErrorState error={q.error} /> : (
          <>
            <DataTable<LogRow>
              rows={q.data?.rows ?? []}
              empty="No activity recorded"
              columns={[
                { key: 'createdAt', label: 'When', type: 'datetime' },
                { key: 'userName', label: 'Who', render: (r) => r.userName ?? 'System' },
                { key: 'action', label: 'Action' },
                { key: 'entity', label: 'Record' },
                { key: 'details', label: 'Details', sortable: false, render: (r) => <span title={JSON.stringify(r.details)}>{JSON.stringify(r.details)}</span> },
              ]}
            />
            <Pager page={page} pageSize={25} total={q.data?.total ?? 0} onPage={setPage} />
          </>
        )}
      </Card>
    </>
  );
}
