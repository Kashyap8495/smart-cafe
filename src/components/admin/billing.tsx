'use client';

/** Open table bills, invoice history, refunds. */
import { useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Busy, Empty, ErrorState, Field, Loading, NativeSelect, StatusBadge } from '@/components/shared/ui';
import { BillManager } from '@/components/shared/bill-manager';
import { api, qs } from '@/lib/api-client';
import { formatMoney, toPaise } from '@/lib/money';
import type { Permission } from '@/constants/permissions';
import type { InvoiceView } from '@/modules/invoices/service';
import { Card, DataTable, FormDialog, PageHeader, Pager } from './data';

interface InvoiceRow {
  id: string;
  number: string;
  tableLabel: string;
  customerName: string | null;
  total: number;
  amountPaid: number;
  status: string;
  createdAt: string;
  shareToken: string;
}
type Payment = InvoiceView['payments'][number];

function RefundForm({ payment, onDone }: { payment: Payment; onDone: () => Promise<unknown> }) {
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="grid gap-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
          await api(`/payments/${payment.id}/refund`, { body: { amount: toPaise(amount), reason } });
          toast.success('Refund recorded');
          await onDone();
        } catch (error) {
          toast.error((error as Error).message);
        }
        setBusy(false);
      }}
    >
      <p className="text-sm text-muted-foreground">
        {formatMoney(payment.amount - payment.amountRefunded)} can be refunded. {payment.method === 'cash' ? 'Hand the cash back to the guest.' : 'Online refunds go back through the payment provider.'}
      </p>
      <Field label="Refund amount (₹)"><Input inputMode="decimal" required value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
      <Field label="Reason"><Input required minLength={3} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
      <Busy type="submit" variant="destructive" busy={busy}>Refund</Busy>
    </form>
  );
}

function InvoiceSheet({ id, permissions, onClose }: { id: string; permissions: Permission[]; onClose: () => void }) {
  const client = useQueryClient();
  const [refund, setRefund] = useState<Payment | null>(null);
  const q = useQuery({ queryKey: ['invoices', 'detail', id], queryFn: () => api<InvoiceView>(`/invoices/${id}`) });
  const i = q.data;
  return (
    <Sheet open onOpenChange={(v) => !v && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>{i?.invoiceNumber ?? 'Invoice'}</SheetTitle>
          <SheetDescription>{i ? `${i.tableLabel} · orders ${i.orderRefs.map((n) => `#${n}`).join(', ')}` : 'Loading'}</SheetDescription>
        </SheetHeader>
        {!i ? q.error ? <ErrorState error={q.error} /> : <Loading /> : (
          <div className="space-y-3 px-4 pb-8 text-sm">
            <div className="flex items-center justify-between"><StatusBadge status={i.status} /><Button asChild size="sm" variant="outline"><a href={`/invoice/${i.shareToken}`} target="_blank" rel="noreferrer"><ExternalLink /> View / print / share</a></Button></div>
            <ul className="divide-y rounded-lg border">
              {i.items.map((l) => (
                <li key={l.id} className="flex justify-between gap-2 px-3 py-1.5"><span>{l.quantity}× {l.name} {l.variantName && `(${l.variantName})`}</span><span>{formatMoney(l.lineSubtotal)}</span></li>
              ))}
            </ul>
            <p className="flex justify-between font-bold"><span>Total</span><span>{formatMoney(i.total)}</span></p>
            <p className="flex justify-between"><span>Paid</span><span>{formatMoney(i.amountPaid)}</span></p>
            <h3 className="font-semibold">Payments</h3>
            <ul className="divide-y rounded-lg border">
              {i.payments.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-2 px-3 py-2">
                  <span className="capitalize">{p.method}{p.isSimulated && ' (simulated)'} · {formatMoney(p.amount)}{p.amountRefunded > 0 && <span className="block text-destructive">Refunded {formatMoney(p.amountRefunded)}</span>}</span>
                  {permissions.includes('payments.refund') && p.amount > p.amountRefunded && <Button size="sm" variant="outline" onClick={() => setRefund(p)}>Refund</Button>}
                </li>
              ))}
              {!i.payments.length && <li className="px-3 py-2 text-muted-foreground">No payments yet</li>}
            </ul>
          </div>
        )}
        <FormDialog open={!!refund} onClose={() => setRefund(null)} title="Refund payment">
          {refund && <RefundForm payment={refund} onDone={async () => { setRefund(null); await client.invalidateQueries({ queryKey: ['invoices'] }); }} />}
        </FormDialog>
      </SheetContent>
    </Sheet>
  );
}

export function Billing({ permissions }: { permissions: Permission[] }) {
  const [page, setPage] = useState(1);
  const [f, setF] = useState({ q: '', status: '', from: '', to: '' });
  const [invoice, setInvoice] = useState<string | null>(null);
  const [session, setSession] = useState<string | null>(null);
  const open = useQuery({
    queryKey: ['open-bills'],
    queryFn: () => api<{ tables: { id: string; name: string; sessionId: string | null; sessionStatus: string | null; runningTotal: number }[] }>('/service/home'),
    refetchInterval: 20_000,
  });
  const list = useQuery({ queryKey: ['invoices', page, f], queryFn: () => api<{ rows: InvoiceRow[]; total: number }>(`/invoices${qs({ ...f, page })}`), placeholderData: keepPreviousData });
  const set = (patch: Partial<typeof f>) => { setF({ ...f, ...patch }); setPage(1); };
  const sessions = open.data?.tables.filter((t) => t.sessionId) ?? [];

  return (
    <>
      <PageHeader title="Billing & payments" description="Table bills, invoices and refunds" />
      <Tabs defaultValue="open">
        <TabsList><TabsTrigger value="open">Open bills ({sessions.length})</TabsTrigger><TabsTrigger value="invoices">Invoices</TabsTrigger></TabsList>
        <TabsContent value="open">
          {open.isLoading ? <Loading /> : open.error ? <ErrorState error={open.error} /> : !sessions.length ? <Empty title="No open bills" /> : (
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {sessions.map((t) => (
                <li key={t.id}>
                  <button className="w-full rounded-xl border bg-card p-4 text-left hover:shadow-md" onClick={() => setSession(t.sessionId)}>
                    <span className="flex items-center justify-between"><strong>{t.name}</strong><StatusBadge status={t.sessionStatus!} /></span>
                    <span className="mt-2 block text-xl font-bold">{formatMoney(t.runningTotal)}</span>
                    <span className="text-xs text-muted-foreground">ordered before discounts</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </TabsContent>
        <TabsContent value="invoices">
          <Card>
            <div className="flex flex-wrap gap-2 border-b p-3">
              <Input aria-label="Search invoices" placeholder="Invoice, table, name or mobile" className="h-10 w-64" value={f.q} onChange={(e) => set({ q: e.target.value })} />
              <NativeSelect aria-label="Invoice status" value={f.status} onChange={(e) => set({ status: e.target.value })}>
                <option value="">Any status</option><option value="open">Unpaid</option><option value="partially_paid">Partly paid</option><option value="paid">Paid</option><option value="void">Void</option>
              </NativeSelect>
              <Input type="date" aria-label="From date" className="h-10 w-38" value={f.from} onChange={(e) => set({ from: e.target.value })} />
              <Input type="date" aria-label="To date" className="h-10 w-38" value={f.to} onChange={(e) => set({ to: e.target.value })} />
            </div>
            {list.isLoading ? <Loading /> : list.error ? <ErrorState error={list.error} /> : (
              <>
                <DataTable<InvoiceRow>
                  rows={list.data?.rows ?? []}
                  empty="No invoices match"
                  onRow={(r) => setInvoice(r.id)}
                  columns={[
                    { key: 'number', label: 'Invoice' },
                    { key: 'createdAt', label: 'Date', type: 'datetime' },
                    { key: 'tableLabel', label: 'Table' },
                    { key: 'customerName', label: 'Customer' },
                    { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
                    { key: 'total', label: 'Total', type: 'money' },
                    { key: 'amountPaid', label: 'Paid', type: 'money' },
                  ]}
                  actions={(r) => <Button size="sm" variant="outline" onClick={() => setInvoice(r.id)}>Open</Button>}
                />
                <Pager page={page} pageSize={20} total={list.data?.total ?? 0} onPage={setPage} />
              </>
            )}
          </Card>
        </TabsContent>
      </Tabs>
      {invoice && <InvoiceSheet id={invoice} permissions={permissions} onClose={() => setInvoice(null)} />}
      <Sheet open={!!session} onOpenChange={(v) => !v && setSession(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
          <SheetHeader><SheetTitle>Table bill</SheetTitle><SheetDescription>Discounts, coupons and payments</SheetDescription></SheetHeader>
          <div className="px-4 pb-8">{session && <BillManager sessionId={session} permissions={permissions} />}</div>
        </SheetContent>
      </Sheet>
    </>
  );
}
