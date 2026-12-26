'use client';

import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, BellOff, Clock, Flag, Star, Utensils, Wifi, WifiOff } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Confirm, ErrorState, Loading, NativeSelect, StatusBadge } from '@/components/shared/ui';
import { UserMenu } from '@/components/admin/shell';
import { useRealtime } from '@/hooks/use-realtime';
import { api, qs } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import type { OrderItemView, OrderView } from '@/modules/orders/queries';
import type { StaffUser } from '@/server/auth';
import { hasAdminAccess } from '@/constants/permissions';

interface Board {
  open: OrderView[];
  done: OrderView[];
  sections: { id: string; name: string }[];
  delayedMinutes: number;
  sound: boolean;
}

const COLUMNS = [
  { key: 'placed', title: 'New', accent: 'border-sky-400' },
  { key: 'accepted', title: 'Accepted', accent: 'border-indigo-400' },
  { key: 'preparing', title: 'Preparing', accent: 'border-amber-400' },
  { key: 'ready', title: 'Ready', accent: 'border-emerald-400' },
  { key: 'done', title: 'Completed', accent: 'border-zinc-600' },
] as const;
const NEXT: Record<string, { to: string; label: string }> = {
  placed: { to: 'accepted', label: 'Accept' },
  accepted: { to: 'preparing', label: 'Start preparing' },
  preparing: { to: 'ready', label: 'Mark ready' },
  ready: { to: 'served', label: 'Completed' },
};
const RANK: Record<string, number> = { placed: 0, accepted: 1, preparing: 2, ready: 3 };
const minutesSince = (iso: string, now: number) => Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60_000));

/** A ticket sits in the column of its least advanced item still in the kitchen. */
function columnOf(items: OrderItemView[]) {
  const live = items.filter((i) => i.status in RANK);
  return live.length ? live.reduce((a, b) => (RANK[b.status] < RANK[a.status] ? b : a)).status : 'done';
}

function beep() {
  const audio = new AudioContext();
  for (const [at, frequency] of [[0, 880], [0.18, 1175]]) {
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.25, audio.currentTime + at);
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + at + 0.16);
    oscillator.connect(gain).connect(audio.destination);
    oscillator.start(audio.currentTime + at);
    oscillator.stop(audio.currentTime + at + 0.17);
  }
  setTimeout(() => void audio.close(), 800);
}

export function KitchenBoard({ user }: { user: StaffUser }) {
  const client = useQueryClient();
  const [sectionId, setSectionId] = useState('');
  const [sound, setSound] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [availability, setAvailability] = useState(false);
  const seen = useRef<Set<string> | null>(null);
  const operate = user.permissions.includes('kitchen.operate');
  // Inside the admin shell, its header already has the account menu and the way back.
  const embedded = hasAdminAccess(user.permissions);

  const { connected, pollMs } = useRealtime('/auth/socket-token', ['kitchen', 'notifications']);
  const q = useQuery({ queryKey: ['kitchen', sectionId], queryFn: () => api<Board>(`/kitchen/board${qs({ sectionId })}`), refetchInterval: pollMs });

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!q.data) return;
    const fresh = q.data.open.flatMap((o) => o.items.filter((i) => i.status === 'placed').map((i) => i.id));
    if (seen.current && sound && q.data.sound && fresh.some((id) => !seen.current!.has(id))) beep();
    seen.current = new Set([...(seen.current ?? []), ...fresh]);
  }, [q.data, sound]);

  const run = async (action: () => Promise<unknown>) => {
    try {
      await action();
    } catch (e) {
      toast.error((e as Error).message);
    }
    await client.invalidateQueries({ queryKey: ['kitchen'] });
  };
  const move = (order: OrderView, to: string, items: OrderItemView[], reason?: string) =>
    run(() => api(`/orders/${order.id}/status`, { body: { to, itemIds: items.map((i) => i.id), reason } }));

  const tickets = [...(q.data?.open ?? []), ...(q.data?.done ?? [])].map((order) => {
    const items = order.items.filter((i) => !sectionId || i.kitchenSectionId === sectionId);
    return { order, items, column: columnOf(items) };
  });

  return (
    <div className={cn('dark bg-zinc-950 text-zinc-50', embedded ? 'min-h-[calc(100dvh-6rem)] rounded-xl' : 'min-h-dvh')}>
      <header className={cn('sticky z-20 flex flex-wrap items-center gap-2 border-b border-zinc-800 bg-zinc-950/95 px-3 py-2', embedded ? 'top-14 rounded-t-xl' : 'top-0')}>
        <h1 className="mr-2 text-xl font-bold">Kitchen</h1>
        <NativeSelect aria-label="Kitchen section" value={sectionId} onChange={(e) => setSectionId(e.target.value)}>
          <option value="">All sections</option>
          {q.data?.sections.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </NativeSelect>
        <Button variant={sound ? 'secondary' : 'outline'} onClick={() => { if (!sound) beep(); setSound(!sound); }} aria-pressed={sound}>
          {sound ? <Bell /> : <BellOff />} {sound ? 'Sound on' : 'Enable sound'}
        </Button>
        <Button variant="outline" onClick={() => setAvailability(true)}><Utensils /> Item availability</Button>
        <span className="flex-1" />
        <span className={cn('flex items-center gap-1.5 text-sm font-semibold', connected ? 'text-emerald-400' : 'text-amber-400')} role="status">
          {connected ? <Wifi className="size-4" /> : <WifiOff className="size-4" />} {connected ? 'Live' : 'Reconnecting, refreshing every 5s'}
        </span>
        {!embedded && <UserMenu user={user} />}
      </header>

      {q.isLoading ? <Loading rows={5} /> : q.error ? <ErrorState error={q.error} retry={() => q.refetch()} /> : (
        <div className="grid auto-cols-[minmax(270px,1fr)] grid-flow-col gap-3 overflow-x-auto p-3">
          {COLUMNS.map((column) => {
            const list = tickets.filter((t) => t.column === column.key && t.items.length);
            return (
              <section key={column.key} aria-label={column.title} className="min-h-[60dvh] rounded-xl bg-zinc-900/60 p-2">
                <h2 className={cn('mb-2 flex justify-between border-b-4 pb-1 text-base font-bold uppercase', column.accent)}>
                  {column.title} <span>{list.length}</span>
                </h2>
                <ul className="space-y-2">
                  {list.map(({ order, items }) => {
                    const minutes = minutesSince(order.createdAt, now);
                    const late = column.key !== 'done' && column.key !== 'ready' && minutes >= (q.data?.delayedMinutes ?? 20);
                    return (
                      <li key={order.id} data-order={order.orderNumber} className={cn('rounded-lg border-2 bg-zinc-900 p-3', late ? 'border-red-500 bg-red-950/50' : order.priority ? 'border-amber-400' : 'border-zinc-700')}>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-2xl font-black leading-none">{order.tableName}</p>
                            <p className="text-sm text-zinc-400">#{order.orderNumber}</p>
                          </div>
                          <div className="text-right">
                            {column.key !== 'done' && (
                              <p className={cn('flex items-center justify-end gap-1 text-lg font-bold', late && 'text-red-400')}>
                                <Clock className="size-4" /> {minutes}m {late && <span className="text-xs uppercase">late</span>}
                              </p>
                            )}
                            {operate && column.key !== 'done' && (
                              <button className={cn('mt-1 inline-flex items-center gap-1 text-xs', order.priority ? 'text-amber-400' : 'text-zinc-500')} aria-pressed={order.priority} onClick={() => run(() => api(`/orders/${order.id}`, { method: 'PATCH', body: { priority: !order.priority } }))}>
                                <Star className={cn('size-3.5', order.priority && 'fill-current')} /> Priority
                              </button>
                            )}
                          </div>
                        </div>
                        {order.notes && <p className="mt-2 rounded bg-amber-400/15 px-2 py-1 text-sm font-medium text-amber-200">{order.notes}</p>}
                        <ul className="mt-2 divide-y divide-zinc-800">
                          {items.map((i) => (
                            <li key={i.id} className="py-1.5">
                              <div className="flex items-start justify-between gap-2">
                                <p className={cn('text-base font-semibold', ['cancelled', 'rejected'].includes(i.status) && 'text-zinc-500 line-through')}>
                                  {i.quantity}× {i.name}{i.variantName && <span className="font-normal text-zinc-300"> ({i.variantName})</span>}
                                </p>
                                <StatusBadge status={i.status} />
                              </div>
                              {i.addons.length > 0 && <p className="text-sm text-zinc-300">+ {i.addons.map((a) => a.name).join(', ')}</p>}
                              {i.instructions && <p className="flex items-center gap-1 text-sm font-semibold text-amber-300"><Flag className="size-3.5" /> {i.instructions}</p>}
                              {i.cancelReason && <p className="text-xs text-red-300">{i.cancelReason}</p>}
                              {operate && NEXT[i.status] && items.filter((x) => x.status in RANK).length > 1 && (
                                <button className="mt-1 text-xs font-semibold text-sky-300 underline" onClick={() => move(order, NEXT[i.status].to, [i])}>{i.status === 'ready' ? 'Complete' : NEXT[i.status].label} this item</button>
                              )}
                            </li>
                          ))}
                        </ul>
                        {operate && NEXT[column.key] && (
                          <div className="mt-2 flex gap-2">
                            <Button className="h-11 flex-1 text-base font-bold" onClick={() => move(order, NEXT[column.key].to, items.filter((i) => i.status === column.key))}>{NEXT[column.key].label}</Button>
                            {column.key === 'placed' && (
                              <Confirm destructive title={`Reject items of order #${order.orderNumber}?`} reason="Reason (shown to the guest)" confirmLabel="Reject" onConfirm={(reason) => move(order, 'rejected', items.filter((i) => i.status === 'placed'), reason)} trigger={<Button variant="outline" className="h-11">Reject</Button>} />
                            )}
                          </div>
                        )}
                        {operate && (column.key === 'accepted' || column.key === 'preparing') && (
                          <label className="mt-2 flex items-center justify-between text-xs text-zinc-400">
                            Estimated minutes
                            <NativeSelect aria-label="Estimated preparation minutes" className="h-8" value={order.estimatedMinutes} onChange={(e) => run(() => api(`/orders/${order.id}`, { method: 'PATCH', body: { estimatedMinutes: Number(e.target.value) } }))}>
                              {[...new Set([5, 10, 15, 20, 25, 30, 45, 60, order.estimatedMinutes])].sort((a, b) => a - b).map((m) => <option key={m} value={m}>{m}</option>)}
                            </NativeSelect>
                          </label>
                        )}
                      </li>
                    );
                  })}
                  {!list.length && <li className="py-8 text-center text-sm text-zinc-500">Nothing here</li>}
                </ul>
              </section>
            );
          })}
        </div>
      )}
      {availability && <Availability operate={operate} onClose={() => setAvailability(false)} />}
    </div>
  );
}

function Availability({ operate, onClose }: { operate: boolean; onClose: () => void }) {
  const client = useQueryClient();
  const q = useQuery({ queryKey: ['kitchen-items'], queryFn: () => api<{ id: string; name: string; category: string; availabilityStatus: string }[]>('/kitchen/items') });
  const [search, setSearch] = useState('');
  return (
    <Sheet open onOpenChange={(v) => !v && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>Item availability</SheetTitle>
          <SheetDescription>Unavailable items cannot be ordered.</SheetDescription>
        </SheetHeader>
        <div className="px-4 pb-6">
          <input aria-label="Search items" placeholder="Search items" value={search} onChange={(e) => setSearch(e.target.value)} className="mb-2 h-10 w-full rounded-md border bg-card px-3" />
          {q.isLoading && <Loading />}
          <ul className="divide-y">
            {q.data?.filter((i) => i.name.toLowerCase().includes(search.toLowerCase())).map((i) => (
              <li key={i.id} className="flex items-center justify-between gap-2 py-2">
                <span>{i.name}<span className="block text-xs text-muted-foreground">{i.category}</span></span>
                <NativeSelect
                  aria-label={`Availability of ${i.name}`}
                  disabled={!operate}
                  value={i.availabilityStatus}
                  onChange={async (e) => {
                    try {
                      await api(`/kitchen/items/${i.id}/availability`, { body: { availabilityStatus: e.target.value } });
                      toast.success(`${i.name} updated`);
                    } catch (error) {
                      toast.error((error as Error).message);
                    }
                    await client.invalidateQueries({ queryKey: ['kitchen-items'] });
                  }}
                >
                  <option value="available">Available</option>
                  <option value="out_of_stock">Out of stock</option>
                  <option value="unavailable">Unavailable</option>
                </NativeSelect>
              </li>
            ))}
          </ul>
        </div>
      </SheetContent>
    </Sheet>
  );
}
