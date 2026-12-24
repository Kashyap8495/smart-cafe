'use client';

import { useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { Gift } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Confirm, ErrorState, Loading, NativeSelect, StatusBadge } from '@/components/shared/ui';
import { BillManager } from '@/components/shared/bill-manager';
import { api, qs } from '@/lib/api-client';
import { formatMoney } from '@/lib/money';
import { STATUS_LABEL } from '@/lib/status';
import type { Permission } from '@/constants/permissions';
import type { OrderView } from '@/modules/orders/queries';
import { Card, DataTable, PageHeader, Pager, useOptions } from './data';

const money = (p = 0) => formatMoney(p);

function OrderDetail({ id, permissions, onClose }: { id: string; permissions: Permission[]; onClose: () => void }) {
  const client = useQueryClient();
  const q = useQuery({
    queryKey: ['orders', 'detail', id],
    queryFn: () => api<{ order: OrderView; history: { toStatus: string; at: string; by: string | null; note: string | null; item: string | null }[] }>(`/orders/${id}`),
  });
  const can = (p: Permission) => permissions.includes(p);
  const run = async (action: () => Promise<unknown>, message: string) => {
    try {
      await action();
      toast.success(message);
    } catch (e) {
      toast.error((e as Error).message);
    }
    await client.invalidateQueries({ queryKey: ['orders'] });
  };
  const o = q.data?.order;
  const openBill = o && ['active', 'checkout_requested'].includes(o.sessionStatus);

  return (
    <Sheet open onOpenChange={(v) => !v && onClose()}>
      <SheetContent className="w-full overflow-y-auto p-0 sm:max-w-xl">
        <SheetHeader className="border-b">
          <SheetTitle>{o ? `Order #${o.orderNumber}` : 'Order'}</SheetTitle>
          <SheetDescription>{o ? `${o.tableName} · ${o.source === 'qr' ? 'QR order' : 'Entered by staff'} · ${o.customerName ?? 'Walk-in'} ${o.customerMobile ?? ''}` : 'Loading'}</SheetDescription>
        </SheetHeader>
        {!o ? <Loading /> : (
          <div className="space-y-4 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={o.status} />
              <StatusBadge status={o.paymentStatus === 'paid' ? 'paid' : 'pending'} />
              <span className="ml-auto font-bold">{money(o.total)}</span>
            </div>
            <ul className="divide-y rounded-lg border">
              {o.items.map((i) => (
                <li key={i.id} className="space-y-1 p-3 text-sm">
                  <div className="flex items-start justify-between gap-2">
                    <span>
                      <strong>{i.quantity}× {i.name}</strong>
                      <span className="block text-muted-foreground">{[i.variantName, ...i.addons.map((a) => a.name)].filter(Boolean).join(' · ')}</span>
                      {i.instructions && <span className="block italic">“{i.instructions}”</span>}
                      {i.cancelReason && <span className="block text-destructive">Reason: {i.cancelReason}</span>}
                    </span>
                    <span className="text-right"><StatusBadge status={i.status} /><span className="mt-1 block">{i.isComplimentary ? 'Complimentary' : money(i.lineTotal)}</span></span>
                  </div>
                  {!['cancelled', 'rejected'].includes(i.status) && openBill && (
                    <div className="flex flex-wrap gap-1.5">
                      {i.status === 'placed' && can('orders.manage') && (
                        <NativeSelect aria-label={`Quantity of ${i.name}`} className="h-8" value={i.quantity} onChange={(e) => run(() => api(`/orders/${id}/items/${i.id}`, { method: 'PATCH', body: { quantity: Number(e.target.value) } }), 'Quantity updated')}>
                          {Array.from({ length: 20 }, (_, n) => <option key={n + 1} value={n + 1}>Qty {n + 1}</option>)}
                        </NativeSelect>
                      )}
                      {can('discounts.apply') && (
                        <Button size="sm" variant="outline" onClick={() => run(() => api(`/orders/${id}/items/${i.id}`, { method: 'PATCH', body: { complimentary: !i.isComplimentary } }), 'Bill updated')}>
                          <Gift /> {i.isComplimentary ? 'Charge for this' : 'Make complimentary'}
                        </Button>
                      )}
                      {can('orders.cancel') && i.status !== 'served' && i.status !== 'completed' && (
                        <Confirm destructive title={`Cancel ${i.name}?`} reason="Cancellation reason" confirmLabel="Cancel item" onConfirm={(reason) => run(() => api(`/orders/${id}/status`, { body: { to: 'cancelled', itemIds: [i.id], reason } }), 'Item cancelled')} trigger={<Button size="sm" variant="ghost" className="text-destructive">Cancel item</Button>} />
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ul>
            {openBill && can('orders.cancel') && o.items.some((i) => ['placed', 'accepted', 'preparing', 'ready'].includes(i.status)) && (
              <Confirm destructive title={`Cancel order #${o.orderNumber}?`} reason="Cancellation reason" confirmLabel="Cancel order" onConfirm={(reason) => run(() => api(`/orders/${id}/status`, { body: { to: 'cancelled', reason } }), 'Order cancelled')} trigger={<Button variant="destructive" className="w-full">Cancel complete order</Button>} />
            )}
            <section>
              <h3 className="mb-2 text-sm font-semibold">Table bill and payments</h3>
              <BillManager sessionId={o.tableSessionId} permissions={permissions} />
            </section>
            <section>
              <h3 className="mb-2 text-sm font-semibold">Status history</h3>
              <ol className="space-y-1 border-l pl-3 text-xs">
                {q.data!.history.map((h, n) => (
                  <li key={n}>
                    <strong>{h.item ?? 'Order'}</strong> → {STATUS_LABEL[h.toStatus]} <span className="text-muted-foreground">· {new Date(h.at).toLocaleString('en-IN')} · {h.by ?? 'Customer'}{h.note ? ` · ${h.note}` : ''}</span>
                  </li>
                ))}
              </ol>
            </section>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

export function Orders({ permissions }: { permissions: Permission[] }) {
  const [live, setLive] = useState(true);
  const [page, setPage] = useState(1);
  const [f, setF] = useState({ search: '', status: '', tableId: '', staffId: '', payment: '', from: '', to: '' });
  const [selected, setSelected] = useState<string | null>(null);
  const tables = useOptions('tables');
  const set = (patch: Partial<typeof f>) => { setF({ ...f, ...patch }); setPage(1); };
  const staff = useQuery({ queryKey: ['staff'], queryFn: () => api<{ rows: { id: string; name: string }[] }>('/staff'), enabled: permissions.includes('staff.manage') });
  const q = useQuery({
    queryKey: ['orders', live, page, f],
    queryFn: () => api<{ rows: OrderView[]; total: number }>(`/orders${qs({ ...f, page, pageSize: 20, live: live ? 'true' : '' })}`),
    refetchInterval: 30_000,
    placeholderData: keepPreviousData,
  });

  return (
    <>
      <PageHeader title="Orders" description="Live and historical orders">
        <Tabs value={live ? 'live' : 'all'} onValueChange={(v) => { setLive(v === 'live'); setPage(1); }}>
          <TabsList><TabsTrigger value="live">Live tables</TabsTrigger><TabsTrigger value="all">History</TabsTrigger></TabsList>
        </Tabs>
        {permissions.includes('orders.create') && <Button asChild><a href="/staff">Manual order</a></Button>}
      </PageHeader>
      <Card>
        <div className="flex flex-wrap gap-2 border-b p-3">
          <Input aria-label="Search orders" placeholder="Order no, table or item" className="h-10 w-52" value={f.search} onChange={(e) => set({ search: e.target.value })} />
          <NativeSelect aria-label="Order status" value={f.status} onChange={(e) => set({ status: e.target.value })}>
            <option value="">Any status</option>
            {['placed', 'accepted', 'preparing', 'partially_ready', 'ready', 'served', 'completed', 'rejected', 'cancelled', 'partially_cancelled'].map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
          </NativeSelect>
          <NativeSelect aria-label="Table" value={f.tableId} onChange={(e) => set({ tableId: e.target.value })}>
            <option value="">Any table</option>
            {tables.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </NativeSelect>
          <NativeSelect aria-label="Payment status" value={f.payment} onChange={(e) => set({ payment: e.target.value })}>
            <option value="">Any payment</option><option value="paid">Paid</option><option value="unpaid">Unpaid</option>
          </NativeSelect>
          {staff.data && (
            <NativeSelect aria-label="Staff" value={f.staffId} onChange={(e) => set({ staffId: e.target.value })}>
              <option value="">Any staff</option>
              {staff.data.rows.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </NativeSelect>
          )}
          <Input type="date" aria-label="From date" className="h-10 w-38" value={f.from} onChange={(e) => set({ from: e.target.value })} />
          <Input type="date" aria-label="To date" className="h-10 w-38" value={f.to} onChange={(e) => set({ to: e.target.value })} />
        </div>
        {q.isLoading ? <Loading /> : q.error ? <ErrorState error={q.error} retry={() => q.refetch()} /> : (
          <>
            <DataTable<OrderView>
              rows={q.data?.rows ?? []}
              empty="No orders match"
              onRow={(o) => setSelected(o.id)}
              columns={[
                { key: 'orderNumber', label: 'Order', render: (o) => <strong>#{o.orderNumber}</strong> },
                { key: 'createdAt', label: 'Time', type: 'datetime' },
                { key: 'tableName', label: 'Table' },
                { key: 'items', label: 'Items', sortable: false, render: (o) => o.items.map((i) => `${i.quantity}× ${i.name}`).join(', ') },
                { key: 'customerName', label: 'Customer' },
                { key: 'status', label: 'Status', render: (o) => <StatusBadge status={o.status} /> },
                { key: 'paymentStatus', label: 'Payment', render: (o) => <StatusBadge status={o.paymentStatus === 'paid' ? 'paid' : 'pending'} /> },
                { key: 'total', label: 'Total', type: 'money' },
              ]}
              actions={(o) => <Button size="sm" variant="outline" onClick={() => setSelected(o.id)}>Open</Button>}
            />
            <Pager page={page} pageSize={20} total={q.data?.total ?? 0} onPage={setPage} />
          </>
        )}
      </Card>
      {selected && <OrderDetail id={selected} permissions={permissions} onClose={() => setSelected(null)} />}
    </>
  );
}
