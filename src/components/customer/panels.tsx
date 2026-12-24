'use client';

/** My Orders, Call Staff and Bill screens. */
import { useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Banknote, BellRing, CheckCircle2, ChefHat, Circle, CreditCard, Droplets, ExternalLink, FileText, HandHelping, Receipt, Sparkles, Star, UtensilsCrossed, Wind } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Busy, Empty, ErrorState, Loading, StatusBadge } from '@/components/shared/ui';
import { api } from '@/lib/api-client';
import { formatMoney } from '@/lib/money';
import { REQUEST_LABEL } from '@/lib/status';
import { cn } from '@/lib/utils';
import type { BillView } from '@/modules/billing/service';
import type { OrderView } from '@/modules/orders/queries';
import type { GuestState } from './cart-sheet';
import type { MenuData } from './menu-view';

const STEPS = [
  { label: 'Placed', match: ['placed'] },
  { label: 'Accepted', match: ['accepted'] },
  { label: 'Preparing', match: ['preparing', 'partially_ready'] },
  { label: 'Ready', match: ['ready'] },
  { label: 'Served', match: ['served', 'completed', 'partially_cancelled'] },
];

function Timeline({ status }: { status: string }) {
  const current = STEPS.findIndex((s) => s.match.includes(status));
  if (current < 0) return null;
  return (
    <ol className="flex items-start" aria-label={`Order progress: ${STEPS[current].label}`}>
      {STEPS.map((s, i) => (
        <li key={s.label} className="relative flex-1 text-center">
          {i > 0 && <span className={cn('absolute right-1/2 top-2.5 h-0.5 w-full', i <= current ? 'bg-primary' : 'bg-border')} />}
          <span className="relative z-10 inline-block rounded-full bg-card">
            {i <= current ? <CheckCircle2 className="size-5 text-primary" /> : <Circle className="size-5 text-border" />}
          </span>
          <span className={cn('block text-[11px]', i === current ? 'font-bold' : 'text-muted-foreground')}>{s.label}</span>
        </li>
      ))}
    </ol>
  );
}

export function OrdersPanel({ currency, pollMs, onBrowse, onBill, onHelp }: { currency: string; pollMs: number; onBrowse: () => void; onBill: () => void; onHelp: () => void }) {
  const q = useQuery({ queryKey: ['guest-orders'], queryFn: () => api<OrderView[]>('/guest/orders'), refetchInterval: pollMs });
  if (q.isLoading) return <Loading />;
  if (q.error) return <ErrorState error={q.error} retry={() => q.refetch()} />;
  if (!q.data?.length) return <Empty icon={UtensilsCrossed} title="No orders yet" hint="Your orders will appear here with live preparation status." action={<Button onClick={onBrowse}>Browse menu</Button>} />;
  const money = (p: number) => formatMoney(p, currency);
  return (
    <div className="mx-auto max-w-xl space-y-4 p-4">
      {q.data.map((o) => (
        <article key={o.id} className="rounded-2xl border bg-card p-4">
          <header className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold">Order #{o.orderNumber}</h2>
              <p className="text-sm text-muted-foreground">
                {o.tableName} · {new Date(o.createdAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}
                {!o.mine && ' · from your table'}
              </p>
            </div>
            <StatusBadge status={o.status} />
          </header>
          <div className="my-4">
            <Timeline status={o.status} />
            {['placed', 'accepted', 'preparing', 'partially_ready'].includes(o.status) && (
              <p className="mt-2 flex items-center justify-center gap-1.5 text-sm text-muted-foreground"><ChefHat className="size-4" /> Usually about {o.estimatedMinutes} minutes</p>
            )}
          </div>
          <ul className="divide-y text-sm">
            {o.items.map((i) => (
              <li key={i.id} className="flex items-start gap-3 py-2">
                <span className="font-semibold">{i.quantity}×</span>
                <span className="flex-1">
                  <span className={cn(['cancelled', 'rejected'].includes(i.status) && 'line-through')}>{i.name}</span>
                  <span className="block text-muted-foreground">{[i.variantName, ...i.addons.map((a) => a.name)].filter(Boolean).join(' · ')}</span>
                  {i.instructions && <span className="block italic text-muted-foreground">“{i.instructions}”</span>}
                  {i.cancelReason && <span className="block text-destructive">{i.cancelReason}</span>}
                </span>
                <span className="text-right">
                  <StatusBadge status={i.status} />
                  <span className="mt-1 block">{i.isComplimentary ? 'Free' : money((i.unitPrice ?? 0) * i.quantity)}</span>
                </span>
              </li>
            ))}
          </ul>
          <p className="flex justify-between border-t pt-2 font-bold"><span>Order total (incl. GST)</span><span>{money(o.total ?? 0)}</span></p>
        </article>
      ))}
      <div className="grid grid-cols-3 gap-2">
        <Button variant="outline" onClick={onBrowse}>Order more</Button>
        <Button variant="outline" onClick={onHelp}>Call staff</Button>
        <Button onClick={onBill}>View bill</Button>
      </div>
    </div>
  );
}

const REQUESTS = [
  ['call_staff', HandHelping],
  ['water', Droplets],
  ['tissue', Wind],
  ['cutlery', UtensilsCrossed],
  ['cleaning', Sparkles],
  ['bill', Receipt],
  ['other', BellRing],
] as const;

export function ServicePanel({ guest, pollMs }: { guest: GuestState; pollMs: number }) {
  const client = useQueryClient();
  const [note, setNote] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const q = useQuery({ queryKey: ['guest-requests'], queryFn: () => api<{ id: string; type: string; status: string; createdAt: string }[]>('/guest/requests'), refetchInterval: pollMs });

  async function send(type: string) {
    setBusy(type);
    try {
      await api('/guest/requests', { body: { type, note, ...(code.length === 4 ? { joinCode: code } : {}) } });
      setNote('');
      toast.success(`${REQUEST_LABEL[type]}: our team has been told`);
      await client.invalidateQueries({ queryKey: ['guest-requests'] });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="mx-auto max-w-xl space-y-4 p-4">
      <h2 className="text-xl font-semibold">How can we help?</h2>
      {guest.needsCode && (
        <form
          className="flex gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await api('/guest/join', { body: { joinCode: code } });
              await client.invalidateQueries({ queryKey: ['guest-me'] });
              toast.success('Table verified');
            } catch (error) {
              toast.error((error as Error).message);
            }
          }}
        >
          <Input inputMode="numeric" maxLength={4} aria-label="Table code" placeholder="Table code from our staff" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
          <Button type="submit" disabled={code.length !== 4}>Verify</Button>
        </form>
      )}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {REQUESTS.map(([type, Icon]) => (
          <Busy key={type} variant="outline" busy={busy === type} onClick={() => send(type)} className="h-20 flex-col gap-1.5 rounded-2xl bg-card">
            <Icon className="size-6 text-brand-accent" />
            {REQUEST_LABEL[type]}
          </Busy>
        ))}
      </div>
      <Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={150} aria-label="Note for staff" placeholder="Add a note before tapping a request (optional)" className="bg-card" />
      {!!q.data?.length && (
        <section>
          <h3 className="mb-2 font-semibold">Your requests</h3>
          <ul className="divide-y rounded-2xl border bg-card">
            {q.data.map((r) => (
              <li key={r.id} className="flex items-center gap-3 p-3 text-sm">
                <span className="flex-1">
                  {REQUEST_LABEL[r.type]}
                  <span className="block text-muted-foreground">{new Date(r.createdAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}</span>
                </span>
                <StatusBadge status={r.status} />
                {r.status === 'pending' && (
                  <Button size="sm" variant="ghost" onClick={async () => { await api(`/guest/requests/${r.id}/cancel`, { method: 'POST' }); await client.invalidateQueries({ queryKey: ['guest-requests'] }); }}>Cancel</Button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

const loadRazorpay = () =>
  new Promise<void>((resolve, reject) => {
    if (window.Razorpay) return resolve();
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Could not load the payment window. Check your connection.'));
    document.body.appendChild(script);
  });

interface Started {
  paymentId: string;
  amount: number;
  simulated: boolean;
  orderId?: string;
  keyId?: string;
  name?: string;
  currency?: string;
}

function Feedback({ googleUrl }: { googleUrl: string }) {
  const [ratings, setRatings] = useState<Record<string, number>>({});
  const [comment, setComment] = useState('');
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const review = googleUrl && (
    <Button asChild variant="outline"><a href={googleUrl} target="_blank" rel="noopener noreferrer">Review us on Google <ExternalLink className="size-4" /></a></Button>
  );
  if (done) return <div className="rounded-2xl border bg-card p-5 text-center"><p className="font-semibold">Thank you for your feedback!</p><div className="mt-3">{review}</div></div>;
  return (
    <form
      className="space-y-3 rounded-2xl border bg-card p-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
          await api('/guest/feedback', { body: { ...ratings, comment } });
          setDone(true);
        } catch (error) {
          toast.error((error as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <h3 className="text-lg font-semibold">How was your visit?</h3>
      {([['overall', 'Overall'], ['food', 'Food quality'], ['service', 'Staff service'], ['cleanliness', 'Cleanliness']] as const).map(([key, label]) => (
        <fieldset key={key} className="flex items-center justify-between">
          <legend className="float-left text-sm font-medium">{label}{key === 'overall' && ' *'}</legend>
          <div className="flex">
            {[1, 2, 3, 4, 5].map((n) => (
              <button type="button" key={n} aria-label={`${label}: ${n} star${n > 1 ? 's' : ''}`} aria-pressed={ratings[key] === n} className="p-1" onClick={() => setRatings({ ...ratings, [key]: n })}>
                <Star className={cn('size-6', n <= (ratings[key] ?? 0) ? 'fill-amber-500 text-amber-500' : 'text-input')} />
              </button>
            ))}
          </div>
        </fieldset>
      ))}
      <Textarea value={comment} onChange={(e) => setComment(e.target.value)} maxLength={500} aria-label="Written feedback" placeholder="Tell us more (optional)" />
      <Busy type="submit" busy={busy} disabled={!ratings.overall} className="w-full">Send feedback</Busy>
      <div className="text-center">{review}</div>
    </form>
  );
}

export function BillPanel({ data, guest, pollMs, onBrowse }: { data: MenuData; guest: GuestState; pollMs: number; onBrowse: () => void }) {
  const client = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);
  const [coupon, setCoupon] = useState('');
  const [split, setSplit] = useState(1);
  const [sim, setSim] = useState<Started | null>(null);
  const bill = useQuery({ queryKey: ['guest-bill'], queryFn: () => api<BillView | null>('/guest/bill'), refetchInterval: pollMs });
  const paid = ['paid', 'cleaning', 'closed'].includes(bill.data?.sessionStatus ?? '');
  const invoice = useQuery({ queryKey: ['guest-invoice'], queryFn: () => api<{ shareToken: string; number: string }>('/guest/invoice'), enabled: paid });
  const money = (p: number) => formatMoney(p, data.cafe.currency);

  const refresh = () => Promise.all(['guest-bill', 'guest-me', 'guest-invoice'].map((k) => client.invalidateQueries({ queryKey: [k] })));
  async function run(name: string, action: () => Promise<unknown>) {
    setBusy(name);
    try {
      await action();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      await refresh();
      setBusy(null);
    }
  }

  if (bill.isLoading) return <Loading />;
  if (bill.error) return <ErrorState error={bill.error} retry={() => bill.refetch()} />;
  const b = bill.data;
  if (!b || b.lines.length === 0) return <Empty icon={Receipt} title="Nothing to pay yet" hint="Your running bill will appear here after your first order." action={<Button onClick={onBrowse}>Browse menu</Button>} />;

  const share = Math.max(100, Math.ceil(b.remaining / split));
  const openCash = b.payments.find((p) => p.provider === 'cash' && p.status === 'pending');

  const payOnline = () =>
    run('online', async () => {
      const started = await api<Started>('/guest/payments/online', { body: split > 1 ? { amount: share } : {} });
      if (started.simulated) return setSim(started);
      await loadRazorpay();
      new window.Razorpay!({
        key: started.keyId,
        order_id: started.orderId,
        amount: started.amount,
        currency: started.currency,
        name: started.name,
        prefill: { name: guest.customer?.name, contact: guest.customer?.mobile },
        theme: { color: data.cafe.colors.primary },
        // The server verifies the signature and asks Razorpay for the real status; this callback is not trusted.
        handler: (r: Record<string, string>) =>
          void run('verify', async () => {
            const result = await api<{ paid: boolean; pending?: boolean }>('/guest/payments/verify', { body: { orderId: r.razorpay_order_id, paymentId: r.razorpay_payment_id, signature: r.razorpay_signature } });
            toast.success(result.pending ? 'Payment is being confirmed' : 'Payment received. Thank you!');
          }),
      }).open();
    });

  return (
    <div className="mx-auto max-w-xl space-y-4 p-4">
      <section className="rounded-2xl border bg-card p-4">
        <header className="flex items-start justify-between">
          <div>
            <h2 className="text-xl font-semibold">{b.locked ? 'Final bill' : 'Running bill'}</h2>
            <p className="text-sm text-muted-foreground">{b.tableName}{b.invoice ? ` · ${b.invoice.number}` : ''}</p>
          </div>
          <StatusBadge status={b.sessionStatus} />
        </header>
        <ul className="my-3 divide-y text-sm">
          {b.lines.map((l) => (
            <li key={l.id} className="flex gap-3 py-2">
              <span className="font-semibold">{l.quantity}×</span>
              <span className="flex-1">
                {l.name}
                <span className="block text-muted-foreground">{[l.variantName, l.addons].filter(Boolean).join(' · ')} · #{l.orderNumber} · {money(l.unitPrice)} each</span>
              </span>
              <span>{l.complimentary ? 'Free' : money(l.subtotal)}</span>
            </li>
          ))}
        </ul>
        <dl className="space-y-1 border-t pt-3 text-sm">
          <div className="flex justify-between"><dt>Subtotal</dt><dd>{money(b.subtotal)}</dd></div>
          {b.discountLines.map((d) => <div key={d.label} className="flex justify-between text-success"><dt>{d.label}</dt><dd>−{money(d.amount)}</dd></div>)}
          <div className="flex justify-between text-muted-foreground"><dt>CGST{b.taxInclusive ? ' (included)' : ''}</dt><dd>{money(b.cgst)}</dd></div>
          <div className="flex justify-between text-muted-foreground"><dt>SGST{b.taxInclusive ? ' (included)' : ''}</dt><dd>{money(b.sgst)}</dd></div>
          {b.rounding !== 0 && <div className="flex justify-between text-muted-foreground"><dt>Rounding</dt><dd>{money(b.rounding)}</dd></div>}
          <div className="flex justify-between border-t pt-2 text-lg font-bold"><dt>Total payable</dt><dd>{money(b.total)}</dd></div>
          {b.amountPaid > 0 && (
            <>
              <div className="flex justify-between"><dt>Paid</dt><dd>{money(b.amountPaid)}</dd></div>
              <div className="flex justify-between font-bold"><dt>Remaining</dt><dd>{money(b.remaining)}</dd></div>
            </>
          )}
        </dl>
      </section>

      {!paid && !b.locked && !guest.ended && (
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void run('coupon', () => api('/guest/bill/coupon', { body: { code: coupon || null } })); }}>
          <Input value={coupon} onChange={(e) => setCoupon(e.target.value.toUpperCase())} aria-label="Coupon code" placeholder={b.couponCode ? `Applied: ${b.couponCode} (leave empty to remove)` : 'Coupon code'} className="bg-card" />
          <Button type="submit" variant="outline" disabled={busy === 'coupon' || (!coupon && !b.couponCode)}>{!coupon && b.couponCode ? 'Remove' : 'Apply'}</Button>
        </form>
      )}

      {!paid && !guest.ended && (
        <section className="space-y-3 rounded-2xl border bg-card p-4">
          {b.sessionStatus === 'active' && (
            <Busy variant="outline" className="w-full" busy={busy === 'request'} onClick={() => run('request', async () => { await api('/guest/bill/request', { method: 'POST' }); toast.success('Final bill requested'); })}>
              <Receipt className="size-4" /> Request final bill
            </Busy>
          )}
          {data.cafe.splitPaymentEnabled && (
            <label className="flex items-center justify-between text-sm font-medium">
              Split the bill
              <select className="h-10 rounded-md border border-input bg-card px-2" value={split} onChange={(e) => setSplit(Number(e.target.value))}>
                <option value={1}>Pay in full</option>
                {[2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>My share of {n} · {money(Math.ceil(b.remaining / n))}</option>)}
              </select>
            </label>
          )}
          {data.cafe.onlinePaymentEnabled && data.onlineAvailable && (
            <Busy className="h-12 w-full rounded-full text-base" busy={busy === 'online' || busy === 'verify'} onClick={payOnline}>
              <CreditCard className="size-4" /> Pay online · {money(split > 1 ? share : b.remaining)}
            </Busy>
          )}
          {data.cafe.cashPaymentEnabled &&
            (openCash ? (
              <div className="rounded-xl bg-accent p-3 text-center text-sm">
                <p className="font-semibold">Please pay {money(openCash.amount)} in cash</p>
                <p>Our staff has been told and will collect it at your table.</p>
                <Button variant="link" size="sm" onClick={() => run('cancel', () => api(`/guest/payments/${openCash.id}/cancel`, { method: 'POST' }))}>Cancel cash request</Button>
              </div>
            ) : (
              <Busy variant="outline" className="h-12 w-full rounded-full text-base" busy={busy === 'cash'} onClick={() => run('cash', () => api('/guest/payments/cash', { body: split > 1 ? { amount: share } : {} }))}>
                <Banknote className="size-4" /> Pay cash at table
              </Busy>
            ))}
          {sim && (
            <div className="rounded-xl border-2 border-dashed border-warning p-3 text-sm">
              <p className="font-bold text-warning">DEMO PAYMENT SIMULATION</p>
              <p>No money moves. This is not included in business revenue.</p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <Button onClick={() => run('sim', async () => { await api(`/guest/payments/${sim.paymentId}/simulate`, { body: { outcome: 'success' } }); setSim(null); toast.success('Simulated payment successful'); })}>Succeed {money(sim.amount)}</Button>
                <Button variant="outline" onClick={() => run('sim', async () => { await api(`/guest/payments/${sim.paymentId}/simulate`, { body: { outcome: 'failure' } }); setSim(null); toast.error('Simulated payment failed. You can retry.'); })}>Fail payment</Button>
              </div>
            </div>
          )}
          {b.locked && b.amountPaid === 0 && (
            <Button variant="link" className="w-full" onClick={() => run('reopen', () => api('/guest/bill/reopen', { method: 'POST' }))}>Want to order more? Reopen the bill</Button>
          )}
        </section>
      )}

      {paid && (
        <section className="rounded-2xl border bg-card p-5 text-center">
          <CheckCircle2 className="mx-auto size-10 text-success" />
          <p className="mt-2 text-lg font-semibold">Paid in full. Thank you!</p>
          {invoice.data && (
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              <Button asChild><Link href={`/invoice/${invoice.data.shareToken}`}><FileText className="size-4" /> View invoice</Link></Button>
              <Button asChild variant="outline"><a href={`/api/v1/public/invoices/${invoice.data.shareToken}/pdf`}>Download PDF</a></Button>
            </div>
          )}
        </section>
      )}
      {guest.canGiveFeedback && <Feedback googleUrl={data.cafe.googleReviewUrl} />}
    </div>
  );
}
