'use client';

import { useRef, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Minus, Pencil, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Busy, Empty, Field, Img } from '@/components/shared/ui';
import { api, ApiError } from '@/lib/api-client';
import { formatMoney } from '@/lib/money';
import { computeBill } from '@/lib/pricing';
import type { MenuItem } from '@/modules/menu/service';
import { describeLine, type Cart, type CartLine } from './cart-store';
import type { MenuData } from './menu-view';

export interface GuestState {
  id: string;
  tableName: string;
  ended: boolean;
  sessionStatus: string | null;
  customer: { name: string; mobile: string } | null;
  needsCode: boolean;
  canGiveFeedback: boolean;
}

const details = z.object({
  name: z.string().trim().min(2, 'Enter your name').max(60),
  mobile: z.string().trim().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit mobile number'),
  marketingConsent: z.boolean(),
});

interface Props {
  open: boolean;
  onClose: () => void;
  cart: Cart;
  data: MenuData;
  guest: GuestState;
  onEdit: (item: MenuItem, line: CartLine) => void;
  onPlaced: (orderNumber: number) => void;
}

export function CartSheet({ open, onClose, cart, data, guest, onEdit, onPlaced }: Props) {
  const [step, setStep] = useState<'cart' | 'details'>('cart');
  const [notes, setNotes] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  // One key per cart attempt: retries after a lost response return the same order instead of a duplicate.
  const attempt = useRef<{ fingerprint: string; key: string } | null>(null);
  const form = useForm<z.infer<typeof details>>({ resolver: zodResolver(details), defaultValues: { name: '', mobile: '', marketingConsent: false } });

  const items = new Map(data.items.map((i) => [i.id, i]));
  const rows = cart.lines.map((line) => ({ line, item: items.get(line.menuItemId), ...describeLine(items.get(line.menuItemId), line) }));
  const bill = computeBill({
    lines: rows.filter((r) => !r.missing).map((r) => ({ key: r.line.key, menuItemId: r.line.menuItemId, categoryId: r.item!.categoryId, unitPrice: r.unit, quantity: r.line.quantity, taxRateBps: r.item!.taxRateBps })),
    taxInclusive: data.cafe.taxInclusive,
    rounding: 'none',
  });
  const savings = rows.reduce((n, r) => (r.item && r.item.discountPrice !== null ? n + (r.item.price - r.item.discountPrice) * r.line.quantity : n), 0);
  const money = (p: number) => formatMoney(p, data.cafe.currency);
  const invalid = rows.some((r) => r.missing);
  const closed = !data.status.isOpen || !data.status.orderingEnabled;

  async function place() {
    const fingerprint = JSON.stringify([cart.lines, notes]);
    if (attempt.current?.fingerprint !== fingerprint) attempt.current = { fingerprint, key: crypto.randomUUID() };
    setBusy(true);
    try {
      const order = await api<{ orderNumber: number }>('/guest/orders', {
        body: { items: cart.lines.map(({ key: _key, ...l }) => (void _key, l)), notes, idempotencyKey: attempt.current.key, ...(guest.needsCode ? { joinCode: code } : {}) },
      });
      cart.clear();
      setNotes('');
      attempt.current = null;
      setStep('cart');
      onPlaced(order.orderNumber);
    } catch (e) {
      if (e instanceof ApiError && e.code === 'DETAILS_REQUIRED') setStep('details');
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const saveDetails = async (values: z.infer<typeof details>) => {
    setBusy(true);
    try {
      await api('/guest/details', { method: 'PUT', body: values });
      await place();
    } catch (e) {
      toast.error((e as Error).message);
      setBusy(false);
    }
  };

  const startDetails = () => {
    form.reset({ name: guest.customer?.name ?? '', mobile: guest.customer?.mobile ?? '', marketingConsent: false });
    setStep('details');
  };

  return (
    <Sheet open={open} onOpenChange={(v) => { if (!v) { setStep('cart'); onClose(); } }}>
      <SheetContent side="bottom" className="mx-auto flex max-h-[92dvh] max-w-xl flex-col gap-0 rounded-t-3xl p-0">
        <SheetHeader className="border-b">
          <SheetTitle className="font-display text-xl">{step === 'cart' ? `Your cart · ${guest.tableName}` : 'Your details'}</SheetTitle>
          <SheetDescription>{step === 'cart' ? 'Prices are confirmed by the café when you place the order.' : 'So our team can find you. No account or password needed.'}</SheetDescription>
        </SheetHeader>

        {step === 'details' ? (
          <form onSubmit={(e) => void form.handleSubmit(saveDetails)(e)} className="grid gap-4 overflow-y-auto p-4" noValidate>
            <Field label="Name" error={form.formState.errors.name?.message}>
              <Input autoComplete="name" className="h-11 bg-card" {...form.register('name')} />
            </Field>
            <Field label="Mobile number" error={form.formState.errors.mobile?.message}>
              <Input inputMode="numeric" autoComplete="tel-national" maxLength={10} className="h-11 bg-card" {...form.register('mobile')} />
            </Field>
            <label className="flex items-start gap-2 text-sm text-muted-foreground">
              <input type="checkbox" className="mt-0.5 size-4" {...form.register('marketingConsent')} />
              Send me offers from {data.cafe.name} (optional)
            </label>
            <div className="safe-bottom flex gap-2">
              <Button type="button" variant="outline" className="h-12 rounded-full" onClick={() => setStep('cart')}>Back</Button>
              <Busy type="submit" busy={busy} className="h-12 flex-1 rounded-full text-base">Place order</Busy>
            </div>
          </form>
        ) : rows.length === 0 ? (
          <Empty icon={ShoppingBag} title="Your cart is empty" hint="Add something delicious from the menu." action={<Button onClick={onClose}>Browse menu</Button>} />
        ) : (
          <>
            <div className="flex-1 overflow-y-auto">
              <ul className="divide-y">
                {rows.map(({ line, item, variant, addons, unit, missing }) => (
                  <li key={line.key} className="flex gap-3 p-4">
                    <Img src={item?.images[0]?.url} alt="" className="size-16 shrink-0 rounded-xl" sizes="64px" />
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold leading-snug">{item?.name ?? 'Item no longer on the menu'}</p>
                      <p className="text-sm text-muted-foreground">{[variant?.name, ...addons.map((a) => a.name)].filter(Boolean).join(' · ')}</p>
                      {line.instructions && <p className="text-sm italic text-muted-foreground">“{line.instructions}”</p>}
                      {missing && <p role="alert" className="text-sm font-medium text-destructive">No longer available. Please remove it.</p>}
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <div className="flex items-center rounded-full border bg-card">
                          <button aria-label="Decrease quantity" className="flex size-8 items-center justify-center" onClick={() => cart.setQuantity(line.key, line.quantity - 1)}><Minus className="size-4" /></button>
                          <span className="w-6 text-center text-sm font-bold">{line.quantity}</span>
                          <button aria-label="Increase quantity" className="flex size-8 items-center justify-center" onClick={() => cart.setQuantity(line.key, line.quantity + 1)}><Plus className="size-4" /></button>
                        </div>
                        {item && <Button variant="ghost" size="sm" onClick={() => onEdit(item, line)}><Pencil className="size-3.5" /> Edit</Button>}
                        <Button variant="ghost" size="sm" className="text-destructive" onClick={() => cart.setQuantity(line.key, 0)}><Trash2 className="size-3.5" /> Remove</Button>
                      </div>
                    </div>
                    <p className="whitespace-nowrap font-semibold">{money(unit * line.quantity)}</p>
                  </li>
                ))}
              </ul>
              <div className="space-y-3 border-t p-4">
                <Field label="Note for the whole order (optional)">
                  <Input value={notes} maxLength={200} onChange={(e) => setNotes(e.target.value)} className="bg-card" />
                </Field>
                <dl className="space-y-1 text-sm">
                  <div className="flex justify-between"><dt>Subtotal</dt><dd>{money(bill.subtotal)}</dd></div>
                  {savings > 0 && <div className="flex justify-between text-success"><dt>You save on offers</dt><dd>{money(savings)}</dd></div>}
                  <div className="flex justify-between text-muted-foreground"><dt>{data.cafe.taxInclusive ? 'GST included' : 'GST (estimated)'}</dt><dd>{money(bill.taxTotal)}</dd></div>
                  <div className="flex justify-between border-t pt-2 text-base font-bold"><dt>Estimated total</dt><dd>{money(bill.total)}</dd></div>
                </dl>
              </div>
            </div>
            <div className="safe-bottom space-y-2 border-t bg-card p-4">
              {guest.needsCode && (
                <Field label="Table code (ask our staff)">
                  <Input inputMode="numeric" maxLength={4} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} className="h-11 text-center text-lg tracking-[0.5em]" />
                </Field>
              )}
              {guest.customer && (
                <p className="text-sm text-muted-foreground">
                  Ordering as <strong>{guest.customer.name}</strong> · {guest.customer.mobile}{' '}
                  <button className="underline" onClick={startDetails}>Change</button>
                </p>
              )}
              <Busy busy={busy} disabled={invalid || closed || (guest.needsCode && code.length !== 4)} className="h-12 w-full rounded-full text-base" onClick={() => (guest.customer ? place() : startDetails())}>
                {closed ? (data.status.isOpen ? 'Ordering is paused' : 'The café is closed') : `Place order · ${money(bill.total)}`}
              </Busy>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
