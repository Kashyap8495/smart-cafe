'use client';

import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ErrorState, Loading, NativeSelect } from '@/components/shared/ui';
import { api, qs } from '@/lib/api-client';
import { formatMoney } from '@/lib/money';
import type { ColumnType } from '@/modules/reports/definitions';
import { Card, DataTable, PageHeader, Pager, cell } from './data';
import { DateRange, presetRange } from './dashboard';

interface Meta { key: string; title: string; group: string; description: string }
interface Report {
  title: string;
  description: string;
  columns: { key: string; label: string; type: ColumnType }[];
  rows: Record<string, unknown>[];
  summary: { key: string; label: string; type: ColumnType; value: number }[];
  chart: { x: string; y: string; kind: 'bar' | 'line' } | null;
}
const PAGE = 25;

export function Reports() {
  const [key, setKey] = useState('daily-sales');
  const [[from, to], setRange] = useState<[string, string]>(() => presetRange('Last 30 days'));
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const list = useQuery({ queryKey: ['reports'], queryFn: () => api<Meta[]>('/reports') });
  const q = useQuery({ queryKey: ['report', key, from, to], queryFn: () => api<Report>(`/reports/${key}${qs({ from, to })}`), placeholderData: keepPreviousData });
  const r = q.data;
  const rows = r?.rows.filter((row) => !search || Object.values(row).some((v) => String(v ?? '').toLowerCase().includes(search.toLowerCase()))) ?? [];
  const groups = [...new Set(list.data?.map((m) => m.group) ?? [])];
  const money = r?.columns.find((c) => c.key === r.chart?.y)?.type === 'money';
  const chartData = r?.chart ? [...r.rows].slice(0, 40).reverse() : [];
  const format = (v: unknown) => (money ? formatMoney(Number(v)) : String(v));

  return (
    <>
      <PageHeader title="Reports" description={r?.description}>
        <NativeSelect aria-label="Report" value={key} onChange={(e) => { setKey(e.target.value); setPage(1); setSearch(''); }}>
          {groups.map((g) => (
            <optgroup key={g} label={g}>
              {list.data!.filter((m) => m.group === g).map((m) => <option key={m.key} value={m.key}>{m.title}</option>)}
            </optgroup>
          ))}
        </NativeSelect>
        <DateRange from={from} to={to} onChange={(f, t) => { setRange([f, t]); setPage(1); }} />
      </PageHeader>
      {q.isLoading ? <Loading /> : q.error || !r ? <ErrorState error={q.error} retry={() => q.refetch()} /> : (
        <div className="space-y-3">
          {r.summary.length > 0 && (
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {r.summary.map((s) => (
                <div key={s.key} className="rounded-xl border bg-card p-4">
                  <p className="text-xs font-medium text-muted-foreground">Total {s.label.toLowerCase()}</p>
                  <p className="text-xl font-bold tabular-nums">{s.type === 'money' ? formatMoney(s.value) : s.value.toLocaleString('en-IN')}</p>
                </div>
              ))}
            </div>
          )}
          {r.chart && chartData.length > 0 && (
            <Card title={r.title}>
              <div className="h-64 p-3">
                <ResponsiveContainer>
                  {r.chart.kind === 'line' ? (
                    <LineChart data={chartData}>
                      <CartesianGrid stroke="var(--border)" vertical={false} />
                      <XAxis dataKey={r.chart.x} fontSize={11} /><YAxis fontSize={11} width={60} tickFormatter={(v: number) => (money ? `₹${Math.round(v / 100)}` : String(v))} />
                      <Tooltip formatter={format} /><Line dataKey={r.chart.y} stroke="#7B8B52" strokeWidth={2} dot={false} />
                    </LineChart>
                  ) : (
                    <BarChart data={chartData}>
                      <CartesianGrid stroke="var(--border)" vertical={false} />
                      <XAxis dataKey={r.chart.x} fontSize={11} /><YAxis fontSize={11} width={60} tickFormatter={(v: number) => (money ? `₹${Math.round(v / 100)}` : String(v))} />
                      <Tooltip formatter={format} cursor={{ fill: 'var(--muted)' }} /><Bar dataKey={r.chart.y} fill="#7B8B52" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  )}
                </ResponsiveContainer>
              </div>
            </Card>
          )}
          <Card
            title={`${rows.length} rows`}
            action={
              <div className="flex flex-wrap gap-2">
                <Input aria-label="Search report" placeholder="Search rows" className="h-9 w-44" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
                {(['xlsx', 'csv', 'pdf'] as const).map((f) => (
                  <Button key={f} asChild size="sm" variant="outline"><a href={`/api/v1/reports/${key}/export${qs({ format: f, from, to })}`}><Download /> {f === 'xlsx' ? 'Excel' : f.toUpperCase()}</a></Button>
                ))}
              </div>
            }
          >
            <DataTable<Record<string, unknown>>
              key={key}
              rows={rows.slice((page - 1) * PAGE, page * PAGE)}
              empty="No data for this period"
              columns={r.columns.map((c) => ({ key: c.key, label: c.label, type: c.type === 'text' ? undefined : c.type, render: (row) => cell(row[c.key], c.type === 'text' ? undefined : c.type) }))}
            />
            <Pager page={page} pageSize={PAGE} total={rows.length} onPage={setPage} />
          </Card>
        </div>
      )}
    </>
  );
}
