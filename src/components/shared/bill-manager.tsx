'use client';

/** Staff view of a table session's consolidated bill: discounts, coupons, checkout, payments, cleaning. */
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Confirm, ErrorState, Loading, NativeSelect, StatusBadge } from '@/components/shared/ui';
import { api } from '@/lib/api-client';
import { formatMoney, fromPaise, toPaise } from '@/lib/money';
import type { Permission } from '@/constants/permissions';
import type { BillView } from '@/modules/billing/service';

const money = (p: number) => formatMoney(p);

function CashConfirm({ id, amount, onDone }: { id: string; amount: number; onDone: () => Promise<unknown> }) {
  const [received, setReceived] = useState(fromPaise(amount));
  const [busy, setBusy] = useState(false);
  let value = 0;
  try {
    value = toPaise(received);
  } catch {
    value = 0;
  }
  return (
    <form
      className="space-y-2 rounded-lg border-2 border-warning p-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
          const r = await api<{ changeDue: number }>(`/payments/${id}/confirm-cash`, { body: { amountReceived: value } });
          toast.success(r.changeDue ? `Payment confirmed. Return ${money(r.changeDue)} change.` : 'Payment confirmed');
        } catch (error) {
          toast.error((error as Error).message);
        }
        await onDone();
        setBusy(false);
      }}
    >
      <p className="font-semibold">Cash to collect: {money(amount)}</p>
      <label className="grid gap-1 text-sm">
        Amount received (₹)
        <Input inputMode="decimal" value={received} onChange={(e) => setReceived(e.target.value)} />
      </label>
      <p className="text-sm" aria-live="polite">Change to return: <strong>{money(Math.max(0, value - amount))}</strong></p>
      <div className="flex gap-2">
        <Button type="submit" className="flex-1" disabled={busy || value < amount}>Confirm cash received</Button>
        <Button type="button" variant="outline" onClick={async () => { await api(`/payments/${id}/cancel`, { method: 'POST' }).catch((e) => toast.error(e.message)); await onDone(); }}>Cancel request</Button>
      </div>
    </form>
  );
}

export function BillManager({ sessionId, permissions }: { sessionId: string; permissions: Permission[] }) {
  const client = useQueryClient();
  const can = (...p: Permission[]) => p.some((x) => permissions.includes(x));
  const [discount, setDiscount] = useState({ type: 'percentage' as 'percentage' | 'fixed', value: '', reason: '' });
  const [coupon, setCoupon] = useState('');
  const [part, setPart] = useState('');
  const [sim, setSim] = useState<string | null>(null);
  const q = useQuery({ queryKey: ['billing', sessionId], queryFn: () => api<BillView>(`/sessions/${sessionId}/bill`), refetchInterval: 15_000 });
  const refresh = () => Promise.all(['billing', 'service-home', 'orders', 'tables', 'open-bills', 'invoices', 'resource'].map((k) => client.invalidateQueries({ queryKey: [k] })));
  const run = async (action: () => Promise<unknown>, message?: string) => {
    try {
      await action();
      if (message) toast.success(message);
    } catch (e) {
      toast.error((e as Error).message);
    }
    await refresh();
  };
  const post = (path: string, body?: unknown) => api(`/sessions/${sessionId}/${path}`, { method: 'POST', body });

  if (q.isLoading) return <Loading rows={3} />;
  if (q.error || !q.data) return <ErrorState error={q.error} retry={() => q.refetch()} />;
  const b = q.data;
  const editable = ['active', 'checkout_requested'].includes(b.sessionStatus);
  const unpaid = ['active', 'checkout_requested', 'payment_pending'].includes(b.sessionStatus);
  const open = b.payments.filter((p) => ['pending', 'processing'].includes(p.status));
  const partial = () => (part ? { amount: toPaise(part) } : {});

  return (
    <div className="space-y-3 text-sm">
      <div className="flex items-center justify-between">
        <span className="font-semibold">{b.tableName} {b.invoice && <span className="text-muted-foreground">· {b.invoice.number}</span>}</span>
        <StatusBadge status={b.sessionStatus} />
      </div>
      <ul className="divide-y rounded-lg border">
        {b.lines.map((l) => (
          <li key={l.id} className="flex justify-between gap-2 px-3 py-1.5">
            <span>{l.quantity}× {l.name} <span className="text-muted-foreground">{[l.variantName, l.addons].filter(Boolean).join(', ')} #{l.orderNumber}</span></span>
            <span className="whitespace-nowrap">{l.complimentary ? 'Free' : money(l.subtotal)}</span>
          </li>
        ))}
        {!b.lines.length && <li className="px-3 py-3 text-muted-foreground">Nothing ordered yet</li>}
      </ul>
      <dl className="space-y-0.5">
        <div className="flex justify-between"><dt>Subtotal</dt><dd>{money(b.subtotal)}</dd></div>
        {b.discountLines.map((d) => <div key={d.label} className="flex justify-between text-success"><dt>{d.label}</dt><dd>−{money(d.amount)}</dd></div>)}
        <div className="flex justify-between text-muted-foreground"><dt>CGST + SGST{b.taxInclusive ? ' (included)' : ''}</dt><dd>{money(b.cgst)} + {money(b.sgst)}</dd></div>
        {b.rounding !== 0 && <div className="flex justify-between text-muted-foreground"><dt>Rounding</dt><dd>{money(b.rounding)}</dd></div>}
        <div className="flex justify-between text-base font-bold"><dt>Total</dt><dd>{money(b.total)}</dd></div>
        {b.amountPaid > 0 && <div className="flex justify-between font-semibold"><dt>Paid / remaining</dt><dd>{money(b.amountPaid)} / {money(b.remaining)}</dd></div>}
      </dl>

      {b.manualDiscounts.map((d) => (
        <p key={d.id} className="flex items-center justify-between">
          <span>Discount: {d.label}</span>
          {can('discounts.apply') && <Button size="sm" variant="ghost" onClick={() => run(() => api(`/sessions/${sessionId}/discounts/${d.id}`, { method: 'DELETE' }), 'Discount removed')}>Remove</Button>}
        </p>
      ))}

      {editable && b.lines.length > 0 && can('discounts.apply') && (
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              await post('discounts', { type: discount.type, value: discount.type === 'fixed' ? toPaise(discount.value) : Math.round(Number(discount.value) * 100), reason: discount.reason });
              setDiscount({ ...discount, value: '', reason: '' });
            }, 'Discount applied');
          }}
        >
          <NativeSelect aria-label="Discount type" value={discount.type} onChange={(e) => setDiscount({ ...discount, type: e.target.value as 'fixed' })}>
            <option value="percentage">% off</option><option value="fixed">₹ off</option>
          </NativeSelect>
          <Input aria-label="Discount value" placeholder="Value" inputMode="decimal" className="w-24" value={discount.value} onChange={(e) => setDiscount({ ...discount, value: e.target.value })} />
          <Input aria-label="Discount reason" placeholder="Reason" className="min-w-32 flex-1" value={discount.reason} onChange={(e) => setDiscount({ ...discount, reason: e.target.value })} />
          <Button type="submit" variant="outline" disabled={!Number(discount.value) || discount.reason.trim().length < 3}>Apply</Button>
        </form>
      )}
      {editable && b.lines.length > 0 && can('billing.manage', 'discounts.apply', 'payments.collect') && (
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void run(() => post('coupon', { code: coupon || null }), coupon ? 'Coupon applied' : 'Coupon removed'); }}>
          <Input aria-label="Coupon code" placeholder={b.couponCode ?? 'Coupon code'} value={coupon} onChange={(e) => setCoupon(e.target.value.toUpperCase())} />
          <Button type="submit" variant="outline" disabled={!coupon && !b.couponCode}>{!coupon && b.couponCode ? 'Remove' : 'Apply'}</Button>
        </form>
      )}

      {can('payments.collect') && open.filter((p) => p.provider === 'cash').map((p) => <CashConfirm key={p.id} id={p.id} amount={p.amount} onDone={refresh} />)}

      {unpaid && b.lines.length > 0 && can('payments.collect') && (
        <div className="space-y-2 rounded-lg border p-3">
          <label className="grid gap-1">
            Part payment amount in ₹ (leave empty for the full {money(b.remaining)})
            <Input inputMode="decimal" value={part} onChange={(e) => setPart(e.target.value)} />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <Button onClick={() => run(() => post('cash', partial()))}>Collect cash</Button>
            <Button variant="outline" onClick={() => run(async () => { const r = await api<{ simulated: boolean; paymentId: string }>(`/sessions/${sessionId}/online`, { body: partial() }); if (r.simulated) setSim(r.paymentId); else toast.info('Ask the guest to pay from the Bill tab on their phone'); })}>Online payment</Button>
          </div>
          {sim && open.some((p) => p.id === sim) && (
            <Button variant="secondary" className="w-full" onClick={() => run(async () => { await post('simulate', { paymentId: sim, outcome: 'success' }); setSim(null); }, 'Demo payment recorded (not real money)')}>Complete demo simulation</Button>
          )}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {b.sessionStatus === 'active' && b.lines.length > 0 && <Button variant="outline" onClick={() => run(() => post('checkout'), 'Moved to checkout')}>Start checkout</Button>}
        {editable && b.lines.length > 0 && can('billing.manage', 'payments.collect') && <Button variant="outline" onClick={() => run(() => post('finalize'), 'Invoice issued')}>Issue final bill</Button>}
        {['checkout_requested', 'payment_pending'].includes(b.sessionStatus) && b.amountPaid === 0 && can('billing.manage', 'tables.service') && (
          <Button variant="ghost" onClick={() => run(() => post('reopen'), 'Bill reopened')}>Reopen bill</Button>
        )}
        {b.invoice && <Button asChild variant="outline"><a href={`/invoice/${b.invoice.shareToken}`} target="_blank" rel="noreferrer">Invoice</a></Button>}
        {b.sessionStatus === 'paid' && can('tables.service') && <Button onClick={() => run(() => post('cleaning'), 'Cleaning started')}>Guests left: start cleaning</Button>}
        {b.sessionStatus === 'cleaning' && can('tables.service') && <Button onClick={() => run(() => post('close'), 'Table is available again')}>Cleaning done: free table</Button>}
        {editable && !b.lines.length && can('tables.service') && (
          <Confirm title="Close this empty table session?" onConfirm={() => run(() => post('close'), 'Table is available again')} trigger={<Button variant="outline">Close empty session</Button>} />
        )}
      </div>
    </div>
  );
}
