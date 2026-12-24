'use client';

import { useState } from 'react';
import Link from 'next/link';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { AlertTriangle, IndianRupee, Star } from 'lucide-react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Input } from '@/components/ui/input';
import { ErrorState, Loading, NativeSelect, StatusBadge } from '@/components/shared/ui';
import { api, qs } from '@/lib/api-client';
import { formatMoney } from '@/lib/money';
import { REQUEST_LABEL, STATUS_LABEL } from '@/lib/status';
import { addDays, localParts } from '@/lib/time';
import { cn } from '@/lib/utils';
import { Card, PageHeader } from './data';

const COLORS = ['#263A29', '#C58B57', '#7B8B52', '#6B4226', '#B3372F', '#4F7A8C', '#9A6212', '#8D7B68'];
const AXIS = { fontSize: 11, stroke: 'var(--muted-foreground)', tickLine: false, axisLine: false } as const;
const TOOLTIP = { contentStyle: { background: 'var(--popover)', border: '1px solid var(--border)', borderRadius: 8, fontSize: 12 } };
const rupees = (v: number) => (v >= 100_000 ? `₹${Math.round(v / 100_000)}k` : `₹${Math.round(v / 100)}`);
const money = (v: unknown) => formatMoney(Number(v));

interface Data {
  metrics: Record<string, number | null> & { simulated: number };
  charts: {
    daily: { day: string; revenue: number; expenses: number }[];
    monthly: { month: string; revenue: number }[];
    hourly: { hour: number; orders: number }[];
    methods: { method: string; amount: number }[];
    items: { name: string; quantity: number }[];
    categories: { name: string; value: number }[];
    statuses: { status: string; count: number }[];
  };
  recent: { id: string; orderNumber: number; status: string; total: number; createdAt: string; tableName: string }[];
  kitchen: { status: string; count: number }[];
  tables: { id: string; name: string; status: string; capacity: number }[];
  requests: { id: string; type: string; status: string; tableName: string }[];
  feedback: { id: string; overall: number; comment: string }[];
  lowStock: { id: string; name: string; available: number; unit: string; kind: string }[];
}

const today = () => localParts(new Date(), 'Asia/Kolkata').date;
const PRESETS: Record<string, () => [string, string]> = {
  Today: () => [today(), today()],
  Yesterday: () => [addDays(today(), -1), addDays(today(), -1)],
  'Last 7 days': () => [addDays(today(), -6), today()],
  'Last 30 days': () => [addDays(today(), -29), today()],
  'This month': () => [`${today().slice(0, 8)}01`, today()],
};

export function DateRange({ from, to, onChange }: { from: string; to: string; onChange: (from: string, to: string) => void }) {
  const preset = Object.keys(PRESETS).find((k) => PRESETS[k]().join() === [from, to].join()) ?? 'Custom';
  return (
    <>
      <NativeSelect aria-label="Date range" value={preset} onChange={(e) => e.target.value !== 'Custom' && onChange(...PRESETS[e.target.value]())}>
        {[...Object.keys(PRESETS), 'Custom'].map((k) => <option key={k}>{k}</option>)}
      </NativeSelect>
      <Input type="date" aria-label="From" className="h-10 w-38" value={from} max={to} onChange={(e) => e.target.value && onChange(e.target.value, to)} />
      <Input type="date" aria-label="To" className="h-10 w-38" value={to} min={from} onChange={(e) => e.target.value && onChange(from, e.target.value)} />
    </>
  );
}

export const presetRange = (name: keyof typeof PRESETS) => PRESETS[name]();

function Chart({ title, empty, children, className }: { title: string; empty: boolean; children: React.ReactElement; className?: string }) {
  return (
    <Card title={title} className={className}>
      <div className="h-60 p-3">
        {empty ? <p className="flex h-full items-center justify-center text-sm text-muted-foreground">No data for this period</p> : <ResponsiveContainer>{children}</ResponsiveContainer>}
      </div>
    </Card>
  );
}

export function Dashboard() {
  const [[from, to], setRange] = useState<[string, string]>(() => presetRange('Today'));
  const q = useQuery({ queryKey: ['dashboard', from, to], queryFn: () => api<Data>(`/dashboard${qs({ from, to })}`), refetchInterval: 30_000, placeholderData: keepPreviousData });

  const header = (
    <PageHeader title="Dashboard" description="Live figures from your café's records">
      <DateRange from={from} to={to} onChange={(f, t) => setRange([f, t])} />
    </PageHeader>
  );
  if (q.isLoading) return <>{header}<Loading rows={6} /></>;
  if (q.error || !q.data) return <>{header}<ErrorState error={q.error} retry={() => q.refetch()} /></>;
  const { metrics: m, charts: c } = q.data;

  const stat = (label: string, value: number | null, type: 'money' | 'number' | 'minutes' = 'number', hint?: string) =>
    value === null ? null : (
      <div key={label} className="rounded-xl border bg-card p-3.5">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        <p className={cn('mt-1 text-xl font-bold tabular-nums', type === 'money' && value < 0 && 'text-destructive')}>{type === 'money' ? money(value) : type === 'minutes' ? `${value} min` : value}</p>
        {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
      </div>
    );

  const bestDays = c.daily.map((d) => ({ ...d, label: d.day.slice(5) }));
  const weekly = Object.values(
    c.daily.reduce<Record<string, { week: string; revenue: number }>>((acc, d) => {
      const date = new Date(`${d.day}T00:00:00Z`);
      const monday = addDays(d.day, -((date.getUTCDay() + 6) % 7));
      acc[monday] ??= { week: monday.slice(5), revenue: 0 };
      acc[monday].revenue += d.revenue;
      return acc;
    }, {}),
  );

  return (
    <>
      {header}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">
        {stat('Revenue collected', m.revenue, 'money')}
        {stat('Orders', m.orders)}
        {stat('Active orders', m.activeOrders)}
        {stat('Completed', m.completedOrders)}
        {stat('Cancelled', m.cancelledOrders)}
        {stat('Tables occupied', m.occupiedTables, 'number', `${m.availableTables} available`)}
        {stat('Pending payments', m.pendingPayments, 'number', money(m.pendingAmount))}
        {stat('Online collections', m.online, 'money')}
        {stat('Cash collections', m.cash, 'money')}
        {stat('Average order', m.averageOrder, 'money')}
        {stat('Average table bill', m.averageBill, 'money')}
        {stat('Avg preparation', m.prepMinutes, 'minutes')}
        {stat('Expenses', m.expenses, 'money')}
        {stat('Estimated profit', m.profit, 'money', 'Sales ex-GST − usage − operating costs')}
      </div>
      {m.simulated > 0 && (
        <p className="mt-3 flex items-center gap-2 rounded-lg border border-dashed border-warning px-3 py-2 text-sm text-warning">
          <IndianRupee className="size-4" /> {money(m.simulated)} of simulated demo payments in this period. It is excluded from revenue.
        </p>
      )}

      <div className="mt-3 grid gap-3 lg:grid-cols-2 xl:grid-cols-3">
        {m.revenue !== null && (
          <>
            <Chart title="Revenue vs expenses (daily)" className="xl:col-span-2" empty={!c.daily.some((d) => d.revenue || d.expenses)}>
              <AreaChart data={bestDays}>
                <CartesianGrid stroke="var(--border)" vertical={false} />
                <XAxis dataKey="label" {...AXIS} />
                <YAxis tickFormatter={rupees} width={52} {...AXIS} />
                <Tooltip formatter={money} {...TOOLTIP} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Area name="Revenue" dataKey="revenue" stroke="#7B8B52" fill="#7B8B52" fillOpacity={0.25} strokeWidth={2} />
                <Area name="Expenses" dataKey="expenses" stroke="#C58B57" fill="#C58B57" fillOpacity={0.15} strokeWidth={2} />
              </AreaChart>
            </Chart>
            <Chart title="Payment methods" empty={!c.methods.length}>
              <PieChart>
                <Pie data={c.methods} dataKey="amount" nameKey="method" innerRadius={48} outerRadius={78} paddingAngle={2}>
                  {c.methods.map((x, i) => <Cell key={x.method} fill={COLORS[i % COLORS.length]} />)}
                </Pie>
                <Tooltip formatter={money} {...TOOLTIP} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
              </PieChart>
            </Chart>
            <Chart title="Weekly revenue" empty={!weekly.some((w) => w.revenue)}>
              <BarChart data={weekly}>
                <XAxis dataKey="week" {...AXIS} /><YAxis tickFormatter={rupees} width={52} {...AXIS} />
                <Tooltip formatter={money} {...TOOLTIP} cursor={{ fill: 'var(--muted)' }} />
                <Bar name="Revenue" dataKey="revenue" fill="#263A29" radius={[4, 4, 0, 0]} />
              </BarChart>
            </Chart>
            <Chart title="Monthly revenue" empty={!c.monthly.length}>
              <BarChart data={c.monthly}>
                <XAxis dataKey="month" {...AXIS} /><YAxis tickFormatter={rupees} width={52} {...AXIS} />
                <Tooltip formatter={money} {...TOOLTIP} cursor={{ fill: 'var(--muted)' }} />
                <Bar name="Revenue" dataKey="revenue" fill="#C58B57" radius={[4, 4, 0, 0]} />
              </BarChart>
            </Chart>
          </>
        )}
        <Chart title="Orders by hour" empty={!c.hourly.length}>
          <LineChart data={c.hourly.map((h) => ({ ...h, label: `${h.hour}:00` }))}>
            <CartesianGrid stroke="var(--border)" vertical={false} />
            <XAxis dataKey="label" {...AXIS} /><YAxis width={32} allowDecimals={false} {...AXIS} />
            <Tooltip {...TOOLTIP} />
            <Line name="Orders" dataKey="orders" stroke="#7B8B52" strokeWidth={2.5} dot={false} />
          </LineChart>
        </Chart>
        <Chart title="Best sellers (quantity)" empty={!c.items.length}>
          <BarChart data={c.items} layout="vertical" margin={{ left: 8 }}>
            <XAxis type="number" hide /><YAxis type="category" dataKey="name" width={130} {...AXIS} />
            <Tooltip {...TOOLTIP} cursor={{ fill: 'var(--muted)' }} />
            <Bar name="Sold" dataKey="quantity" fill="#6B4226" radius={[0, 4, 4, 0]} />
          </BarChart>
        </Chart>
        {m.revenue !== null && (
          <Chart title="Category sales" empty={!c.categories.length}>
            <BarChart data={c.categories} layout="vertical" margin={{ left: 8 }}>
              <XAxis type="number" hide /><YAxis type="category" dataKey="name" width={100} {...AXIS} />
              <Tooltip formatter={money} {...TOOLTIP} cursor={{ fill: 'var(--muted)' }} />
              <Bar name="Sales" dataKey="value" fill="#263A29" radius={[0, 4, 4, 0]} />
            </BarChart>
          </Chart>
        )}
        <Chart title="Order status" empty={!c.statuses.length}>
          <PieChart>
            <Pie data={c.statuses.map((s) => ({ ...s, name: STATUS_LABEL[s.status] }))} dataKey="count" nameKey="name" outerRadius={76}>
              {c.statuses.map((x, i) => <Cell key={x.status} fill={COLORS[i % COLORS.length]} />)}
            </Pie>
            <Tooltip {...TOOLTIP} /><Legend wrapperStyle={{ fontSize: 12 }} />
          </PieChart>
        </Chart>

        <Card title="Tables" action={<Link href="/admin/tables" className="text-xs underline">Manage</Link>}>
          <ul className="grid grid-cols-3 gap-2 p-3 sm:grid-cols-5">
            {q.data.tables.map((t) => (
              <li key={t.id} className={cn('rounded-lg border p-2 text-center', t.status !== 'available' && 'border-brand-accent bg-accent')}>
                <p className="text-xs font-bold">{t.name.replace('Table ', 'T')}</p>
                <p className="text-[10px] text-muted-foreground">{STATUS_LABEL[t.status]}</p>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Recent orders" action={<Link href="/admin/orders" className="text-xs underline">View all</Link>}>
          <ul className="divide-y text-sm">
            {q.data.recent.map((o) => (
              <li key={o.id} className="flex items-center justify-between gap-2 px-4 py-2">
                <span><strong>#{o.orderNumber}</strong> · {o.tableName}</span>
                <StatusBadge status={o.status} />
                <span className="tabular-nums">{money(o.total)}</span>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Kitchen and service now" action={<Link href="/kitchen" className="text-xs underline">Kitchen</Link>}>
          <div className="flex flex-wrap gap-2 p-3">
            {q.data.kitchen.map((k) => <span key={k.status} className="flex items-center gap-1.5"><StatusBadge status={k.status} /><strong>{k.count}</strong></span>)}
            {!q.data.kitchen.length && <p className="text-sm text-muted-foreground">Kitchen is clear</p>}
          </div>
          <ul className="divide-y border-t text-sm">
            {q.data.requests.map((r) => (
              <li key={r.id} className="flex justify-between px-4 py-2"><span>{r.tableName}: {REQUEST_LABEL[r.type]}</span><StatusBadge status={r.status} /></li>
            ))}
            {!q.data.requests.length && <li className="px-4 py-3 text-muted-foreground">No pending service requests</li>}
          </ul>
        </Card>
        {q.data.lowStock.length > 0 && (
          <Card title="Stock alerts" action={<Link href="/admin/inventory" className="text-xs underline">Inventory</Link>}>
            <ul className="divide-y text-sm">
              {q.data.lowStock.map((s) => (
                <li key={s.id} className="flex items-center gap-2 px-4 py-2">
                  <AlertTriangle className="size-4 text-warning" />
                  <span className="flex-1">{s.name}</span>
                  <span className="text-muted-foreground">{s.available} {s.unit} · {s.kind}</span>
                </li>
              ))}
            </ul>
          </Card>
        )}
        {q.data.feedback.length > 0 && (
          <Card title="Recent feedback" action={<Link href="/admin/feedback" className="text-xs underline">View all</Link>}>
            <ul className="divide-y text-sm">
              {q.data.feedback.map((f) => (
                <li key={f.id} className="px-4 py-2">
                  <span className="flex gap-0.5" aria-label={`${f.overall} of 5 stars`}>{[1, 2, 3, 4, 5].map((n) => <Star key={n} className={cn('size-3.5', n <= f.overall ? 'fill-amber-500 text-amber-500' : 'text-input')} />)}</span>
                  <p className="text-muted-foreground">{f.comment || 'No written comment'}</p>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </>
  );
}
