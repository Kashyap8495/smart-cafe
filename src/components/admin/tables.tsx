'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Pencil, Plus, Printer, QrCode, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Confirm, ErrorState, Loading, NativeSelect, StatusBadge } from '@/components/shared/ui';
import { BillManager } from '@/components/shared/bill-manager';
import { useRealtime } from '@/hooks/use-realtime';
import { api } from '@/lib/api-client';
import { formatMoney } from '@/lib/money';
import { STATUS_LABEL } from '@/lib/status';
import { cn } from '@/lib/utils';
import type { Permission } from '@/constants/permissions';
import { Card, DataTable, FormDialog, PageHeader, RecordForm, type FormField } from './data';

interface TableRecord {
  id: string;
  number: number;
  name: string;
  capacity: number;
  status: string;
  isActive: boolean;
  qrToken: string;
  staffIds: string[];
  session: { sessionId: string; status: string; total: number; openedAt: string } | null;
}

function TableDetail({ table, all, permissions, onClose, onEdit }: { table: TableRecord; all: TableRecord[]; permissions: Permission[]; onClose: () => void; onEdit: () => void }) {
  const client = useQueryClient();
  const refresh = () => client.invalidateQueries({ queryKey: ['tables'] });
  const run = async (action: () => Promise<unknown>, message: string) => {
    try {
      await action();
      toast.success(message);
    } catch (e) {
      toast.error((e as Error).message);
    }
    await refresh();
  };
  const session = table.session;
  const history = useQuery({
    queryKey: ['orders', 'table', table.id],
    queryFn: () => api<{ rows: { id: string; orderNumber: number; status: string; total: number; createdAt: string }[] }>(`/orders?tableId=${table.id}&pageSize=10`),
    enabled: permissions.includes('orders.manage') || permissions.includes('tables.service'),
  });
  const movable = session && ['active', 'checkout_requested'].includes(session.status);
  const free = all.filter((t) => t.status === 'available' && t.isActive && !t.session);
  const mergeable = all.filter((t) => t.id !== table.id && t.session && ['active', 'checkout_requested'].includes(t.session.status));
  const image = `/api/v1/tables/${table.id}/qr?v=${table.qrToken.slice(0, 8)}`;

  return (
    <Sheet open onOpenChange={(v) => !v && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>{table.name}</SheetTitle>
          <SheetDescription>{table.capacity} seats · {STATUS_LABEL[table.status]}{!table.isActive && ' · disabled'}</SheetDescription>
        </SheetHeader>
        <div className="space-y-4 px-4 pb-8">
          <div className="flex gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element -- authenticated, per-request image */}
            <img src={image} alt={`QR code for ${table.name}`} className="size-36 rounded-lg border bg-white p-1" />
            <div className="flex flex-col gap-2">
              <Button asChild variant="outline" size="sm"><a href={image} download={`table-${table.number}-qr.png`}><Download /> PNG</a></Button>
              <Button asChild variant="outline" size="sm"><a href={`/api/v1/tables/${table.id}/qr-pdf`}><Printer /> Printable PDF</a></Button>
              <Button asChild variant="outline" size="sm"><a href={`/menu/table/${table.qrToken}`} target="_blank" rel="noreferrer"><QrCode /> Open guest menu</a></Button>
              <Confirm
                destructive
                title="Replace this QR code?"
                description="Printed copies of the old code stop working and guests at this table must scan again."
                confirmLabel="Regenerate"
                onConfirm={() => run(() => api(`/tables/${table.id}/regenerate-qr`, { method: 'POST' }), 'New QR code created')}
                trigger={<Button variant="ghost" size="sm"><RefreshCw /> Regenerate</Button>}
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={onEdit}><Pencil /> Edit table and staff</Button>
            {!session && table.isActive && table.status !== 'maintenance' && (
              <Button size="sm" onClick={() => run(async () => { const r = await api<{ joinCode: string }>('/sessions/activate', { body: { tableId: table.id } }); toast.info(`Guest table code: ${r.joinCode}`, { duration: 20_000 }); }, 'Table opened')}>Activate table</Button>
            )}
          </div>
          {movable && (
            <div className="flex flex-wrap gap-2 rounded-lg border p-3">
              <NativeSelect aria-label="Transfer to table" value="" onChange={(e) => e.target.value && run(() => api(`/sessions/${session.sessionId}/transfer`, { body: { tableId: e.target.value } }), 'Guests moved')}>
                <option value="">Transfer to…</option>
                {free.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </NativeSelect>
              <NativeSelect aria-label="Merge with table bill" value="" onChange={(e) => e.target.value && run(() => api(`/sessions/${session.sessionId}/merge`, { body: { targetSessionId: e.target.value } }), 'Bills merged')}>
                <option value="">Merge this bill into…</option>
                {mergeable.map((t) => <option key={t.id} value={t.session!.sessionId}>{t.name}</option>)}
              </NativeSelect>
            </div>
          )}
          {session && <BillManager sessionId={session.sessionId} permissions={permissions} />}
          <section>
            <h3 className="mb-1 text-sm font-semibold">Recent orders at this table</h3>
            <ul className="divide-y rounded-lg border text-sm">
              {history.data?.rows.map((o) => (
                <li key={o.id} className="flex items-center justify-between gap-2 px-3 py-1.5">
                  <span>#{o.orderNumber} · {new Date(o.createdAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</span>
                  <StatusBadge status={o.status} />
                  <span>{formatMoney(o.total)}</span>
                </li>
              ))}
              {!history.data?.rows.length && <li className="px-3 py-2 text-muted-foreground">No orders yet</li>}
            </ul>
          </section>
        </div>
      </SheetContent>
    </Sheet>
  );
}

export function Tables({ permissions }: { permissions: Permission[] }) {
  const client = useQueryClient();
  const [view, setView] = useState<'layout' | 'list'>('layout');
  const [selected, setSelected] = useState<string | null>(null);
  const [editing, setEditing] = useState<TableRecord | 'new' | null>(null);
  const { pollMs } = useRealtime('/auth/socket-token', ['tables', 'billing']);
  const q = useQuery({ queryKey: ['tables'], queryFn: () => api<{ rows: TableRecord[] }>('/admin/r/tables?pageSize=500'), refetchInterval: pollMs });
  const staff = useQuery({ queryKey: ['staff'], queryFn: () => api<{ rows: { id: string; name: string; role: string }[] }>('/staff'), enabled: permissions.includes('staff.manage') });
  const tables = q.data?.rows ?? [];
  const current = tables.find((t) => t.id === selected);

  const fields: FormField[] = [
    { name: 'number', label: 'Table number', type: 'number', required: true },
    { name: 'name', label: 'Name', required: true },
    { name: 'capacity', label: 'Seats', type: 'number', required: true },
    { name: 'status', label: 'Availability', type: 'select', options: [{ value: 'available', label: 'In service' }, { value: 'maintenance', label: 'Maintenance' }], when: () => editing !== null && (editing === 'new' || !editing.session) },
    { name: 'isActive', label: 'Enabled', type: 'switch', hint: 'Disabled tables reject QR scans' },
    ...(staff.data ? [{ name: 'staffIds', label: 'Assigned staff', type: 'multi', options: staff.data.rows.filter((s) => s.role === 'staff' || s.role === 'manager').map((s) => ({ value: s.id, label: s.name })) } as FormField] : []),
  ];

  return (
    <>
      <PageHeader title="Tables & QR codes" description="Floor layout, live sessions and printable codes">
        <Button variant="outline" onClick={() => setView(view === 'layout' ? 'list' : 'layout')}>{view === 'layout' ? 'List view' : 'Layout view'}</Button>
        <Button asChild variant="outline"><a href="/api/v1/table-qr-sheet" download><Printer /> All QR cards (PDF)</a></Button>
        <Button onClick={() => setEditing('new')}><Plus /> Add table</Button>
      </PageHeader>
      {q.isLoading ? <Loading /> : q.error ? <ErrorState error={q.error} retry={() => q.refetch()} /> : view === 'layout' ? (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {tables.map((t) => (
            <li key={t.id}>
              <button onClick={() => setSelected(t.id)} className={cn('w-full rounded-2xl border-2 bg-card p-4 text-left transition hover:shadow-md', t.status === 'occupied' && 'border-brand-accent', t.status === 'payment_pending' && 'border-warning', !t.isActive && 'opacity-50')}>
                <span className="flex items-center justify-between"><strong className="text-lg">{t.name}</strong><span className="text-xs text-muted-foreground">{t.capacity} seats</span></span>
                <StatusBadge status={t.isActive ? (t.session?.status === 'paid' ? 'paid' : t.status) : 'maintenance'} />
                <span className="mt-2 block text-sm text-muted-foreground">{t.session ? `${formatMoney(t.session.total)} · since ${new Date(t.session.openedAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}` : 'Free'}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <Card>
          <DataTable<TableRecord>
            rows={tables}
            onRow={(t) => setSelected(t.id)}
            columns={[
              { key: 'number', label: 'No', type: 'number' },
              { key: 'name', label: 'Name' },
              { key: 'capacity', label: 'Seats', type: 'number' },
              { key: 'status', label: 'Status', render: (t) => <StatusBadge status={t.status} /> },
              { key: 'isActive', label: 'Enabled', render: (t) => (t.isActive ? 'Yes' : 'No') },
            ]}
            actions={(t) => <Button size="sm" variant="outline" onClick={() => setSelected(t.id)}>Open</Button>}
          />
        </Card>
      )}
      {current && <TableDetail table={current} all={tables} permissions={permissions} onClose={() => setSelected(null)} onEdit={() => { setEditing(current); setSelected(null); }} />}
      <FormDialog open={editing !== null} onClose={() => setEditing(null)} title={editing === 'new' ? 'Add table' : 'Edit table'}>
        {editing !== null && (
          <RecordForm
            fields={fields}
            initial={editing === 'new' ? { number: Math.max(0, ...tables.map((t) => t.number)) + 1, name: `Table ${Math.max(0, ...tables.map((t) => t.number)) + 1}`, capacity: 4, isActive: true, status: 'available' } : { ...editing, status: editing.status === 'maintenance' ? 'maintenance' : 'available' }}
            onSubmit={async (values) => {
              await api(editing === 'new' ? '/admin/r/tables' : `/admin/r/tables/${editing.id}`, { method: editing === 'new' ? 'POST' : 'PATCH', body: values });
              toast.success('Table saved');
              setEditing(null);
              await client.invalidateQueries({ queryKey: ['tables'] });
            }}
          />
        )}
      </FormDialog>
    </>
  );
}
