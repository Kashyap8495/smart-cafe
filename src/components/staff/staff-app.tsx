'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BellRing, ChefHat, ClipboardList, Grid2X2, History, Minus, Plus, Wallet, WifiOff } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Empty, ErrorState, Loading, NativeSelect, StatusBadge, Img } from '@/components/shared/ui';
import { Notifications, ThemeToggle, UserMenu } from '@/components/admin/shell';
import { BillManager } from '@/components/shared/bill-manager';
import { ItemSheet } from '@/components/customer/item-sheet';
import { describeLine, type CartLine } from '@/components/customer/cart-store';
import { useRealtime } from '@/hooks/use-realtime';
import { api } from '@/lib/api-client';
import { formatMoney } from '@/lib/money';
import { REQUEST_LABEL, STATUS_LABEL } from '@/lib/status';
import { cn } from '@/lib/utils';
import type { MenuCategory, MenuItem } from '@/modules/menu/service';
import type { OrderView } from '@/modules/orders/queries';
import type { StaffUser } from '@/server/auth';
import { hasAdminAccess } from '@/constants/permissions';

interface TableRow {
  id: string;
  name: string;
  number: number;
  capacity: number;
  status: string;
  isActive: boolean;
  sessionId: string | null;
  sessionStatus: string | null;
  mine: boolean;
  runningTotal: number;
  readyItems: number | null;
}
interface Home {
  tables: TableRow[];
  orders: OrderView[];
  requests: { id: string; type: string; note: string; status: string; tableName: string; createdAt: string; assignedName: string | null }[];
  cash: { id: string; amount: number; sessionId: string; tableName: string }[];
  done: { kind: string; label: string; tableName: string; at: string }[];
  menu: { categories: MenuCategory[]; items: MenuItem[] } | null;
}

const TABLE_TONE: Record<string, string> = {
  available: 'border-t-emerald-600 bg-card',
  occupied: 'border-t-brand-accent bg-orange-50 dark:bg-orange-950/30',
  payment_pending: 'border-t-amber-500 bg-amber-50 dark:bg-amber-950/30',
  cleaning: 'border-t-cyan-600 bg-cyan-50 dark:bg-cyan-950/30',
  maintenance: 'border-t-stone-400 bg-muted',
};

const clock = (iso: string) => new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });

function NewOrder({ table, menu, onClose, onPlaced }: { table: TableRow; menu: NonNullable<Home['menu']>; onClose: () => void; onPlaced: () => void }) {
  const [lines, setLines] = useState<CartLine[]>([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [detail, setDetail] = useState<MenuItem | null>(null);
  const [busy, setBusy] = useState(false);
  // Kept until the order succeeds so a repeated tap or retry cannot create a second order.
  const [key, setKey] = useState(() => crypto.randomUUID());
  const items = new Map(menu.items.map((i) => [i.id, i]));
  const total = lines.reduce((n, l) => n + describeLine(items.get(l.menuItemId), l).unit * l.quantity, 0);
  const shown = menu.items.filter((i) => (!category || i.categoryId === category) && i.name.toLowerCase().includes(search.toLowerCase()));

  const place = async () => {
    setBusy(true);
    try {
      await api('/orders', { body: { tableId: table.id, items: lines.map(({ key: _key, ...l }) => (void _key, l)), idempotencyKey: key } });
      toast.success(`Order placed for ${table.name}`);
      setKey(crypto.randomUUID());
      onPlaced();
    } catch (e) {
      toast.error((e as Error).message);
    }
    setBusy(false);
  };

  return (
    <Sheet open onOpenChange={(v) => !v && onClose()}>
      <SheetContent side="bottom" className="flex h-[94dvh] flex-col gap-0 p-0">
        <SheetHeader className="border-b">
          <SheetTitle>New order · {table.name}</SheetTitle>
          <SheetDescription>Tap an item to choose size and add-ons.</SheetDescription>
          <div className="flex gap-2">
            <Input aria-label="Search menu" placeholder="Search menu" value={search} onChange={(e) => setSearch(e.target.value)} />
            <NativeSelect aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="">All</option>
              {menu.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </NativeSelect>
          </div>
        </SheetHeader>
        <ul className="grid flex-1 auto-rows-min grid-cols-1 gap-2 overflow-y-auto p-3 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((i) => (
            <li key={i.id}>
              <button className="flex w-full items-center gap-3 rounded-xl border bg-card p-2 text-left disabled:opacity-50" disabled={!i.available} onClick={() => setDetail(i)}>
                <Img src={i.images[0]?.url} alt="" className="size-14 shrink-0 rounded-lg" sizes="56px" />
                <span className="flex-1">
                  <span className="block font-medium">{i.name}</span>
                  <span className="text-sm text-muted-foreground">{i.available ? formatMoney(i.discountPrice ?? i.price) : i.unavailableReason}</span>
                </span>
                <Plus className="size-5" />
              </button>
            </li>
          ))}
          {!shown.length && <li className="col-span-full"><Empty title="No matching items" /></li>}
        </ul>
        {lines.length > 0 && (
          <div className="safe-bottom max-h-[40%] overflow-y-auto border-t bg-card p-3">
            <ul className="mb-2 divide-y text-sm">
              {lines.map((l) => (
                <li key={l.key} className="flex items-center gap-2 py-1">
                  <span className="flex-1">{items.get(l.menuItemId)?.name} <span className="text-muted-foreground">{[describeLine(items.get(l.menuItemId), l).variant?.name, l.instructions].filter(Boolean).join(' · ')}</span></span>
                  <Button size="icon" variant="outline" aria-label="Decrease" onClick={() => setLines(lines.map((x) => (x.key === l.key ? { ...x, quantity: x.quantity - 1 } : x)).filter((x) => x.quantity > 0))}><Minus /></Button>
                  <span className="w-6 text-center font-semibold">{l.quantity}</span>
                  <Button size="icon" variant="outline" aria-label="Increase" disabled={l.quantity >= 20} onClick={() => setLines(lines.map((x) => (x.key === l.key ? { ...x, quantity: x.quantity + 1 } : x)))}><Plus /></Button>
                </li>
              ))}
            </ul>
            <Button className="h-12 w-full text-base" disabled={busy} onClick={place}>Place order · {formatMoney(total)} + tax</Button>
          </div>
        )}
        {detail && (
          <ItemSheet
            key={detail.id}
            item={detail}
            items={menu.items}
            currency="INR"
            onClose={() => setDetail(null)}
            onOpenItem={setDetail}
            onSubmit={(line) => {
              setLines([...lines, { ...line, key: crypto.randomUUID() }]);
              setDetail(null);
            }}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}

function TableSheet({ table, user, menu, onClose, refresh }: { table: TableRow; user: StaffUser; menu: Home['menu']; onClose: () => void; refresh: () => void }) {
  const [ordering, setOrdering] = useState(false);
  const canOrder = user.permissions.includes('orders.create') && menu && (!table.sessionStatus || table.sessionStatus === 'active' || table.sessionStatus === 'checkout_requested');
  return (
    <Sheet open onOpenChange={(v) => !v && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>{table.name}</SheetTitle>
          <SheetDescription>{table.capacity} seats · {STATUS_LABEL[table.status]}</SheetDescription>
        </SheetHeader>
        <div className="space-y-4 px-4 pb-8">
          {canOrder && <Button className="w-full" onClick={() => setOrdering(true)}><Plus /> Add order for this table</Button>}
          {table.sessionId ? <BillManager sessionId={table.sessionId} permissions={user.permissions} /> : <Empty title="No guests at this table" />}
        </div>
        {ordering && menu && <NewOrder table={table} menu={menu} onClose={() => setOrdering(false)} onPlaced={() => { setOrdering(false); refresh(); }} />}
      </SheetContent>
    </Sheet>
  );
}

export function StaffApp({ user }: { user: StaffUser }) {
  // Inside the admin shell, its header already has notifications, theme and account controls.
  const embedded = hasAdminAccess(user.permissions);
  const Content = embedded ? 'div' : 'main';
  const client = useQueryClient();
  const [tab, setTab] = useState<'tables' | 'orders' | 'requests' | 'cash' | 'history'>('tables');
  const [selected, setSelected] = useState<string | null>(null);
  const [mineOnly, setMineOnly] = useState(false);
  const { connected, pollMs } = useRealtime('/auth/socket-token', ['service-home', 'billing', 'notifications'], (e) => {
    if (e.event === 'bill:requested') toast.info('A table asked for the bill', { id: e.id });
    if (e.event === 'service:created') toast.info('New service request', { id: e.id });
  });
  const q = useQuery({ queryKey: ['service-home'], queryFn: () => api<Home>('/service/home'), refetchInterval: pollMs });
  const refresh = () => void client.invalidateQueries({ queryKey: ['service-home'] });
  const run = async (action: () => Promise<unknown>, message: string) => {
    try {
      await action();
      toast.success(message);
    } catch (e) {
      toast.error((e as Error).message);
    }
    refresh();
  };

  const data = q.data;
  const ready = data?.orders.reduce((n, o) => n + o.items.filter((i) => i.status === 'ready').length, 0) ?? 0;
  const assigned = data?.tables.some((t) => t.mine);
  const table = data?.tables.find((t) => t.id === selected);
  const tabs = [
    { key: 'tables', label: 'Tables', icon: Grid2X2, badge: 0 },
    { key: 'orders', label: 'Orders', icon: ClipboardList, badge: ready },
    { key: 'requests', label: 'Requests', icon: BellRing, badge: data?.requests.length ?? 0 },
    ...(user.permissions.includes('payments.collect') ? [{ key: 'cash', label: 'Cash', icon: Wallet, badge: data?.cash.length ?? 0 }] : []),
    { key: 'history', label: 'Done', icon: History, badge: 0 },
  ] as { key: typeof tab; label: string; icon: React.ElementType; badge: number }[];

  return (
    <div className={cn('mx-auto flex w-full max-w-6xl flex-col', embedded ? 'min-h-[calc(100dvh-6rem)]' : 'min-h-dvh md:px-3')}>
      <header className={cn('order-1 flex items-center gap-1 border-b bg-card px-4 py-3 max-md:sticky max-md:z-20 md:rounded-xl md:border', embedded ? 'max-md:top-14' : 'max-md:top-0 md:mt-3')}>
        <div className="flex-1">
          <h1 className="font-display text-xl font-semibold">Floor & service</h1>
          <p className="text-sm text-muted-foreground">{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
          {!connected && <p className="flex items-center gap-1 text-xs text-warning"><WifiOff className="size-3" /> Reconnecting…</p>}
        </div>
        {user.permissions.includes('kitchen.view') && <Button asChild variant="ghost" size="icon" aria-label="Kitchen monitor"><Link href="/kitchen"><ChefHat /></Link></Button>}
        {!embedded && (
          <>
            <ThemeToggle />
            <Notifications pollMs={pollMs} />
            <UserMenu user={user} />
          </>
        )}
      </header>

      <Content className="order-2 flex-1 py-3 max-md:px-3 md:order-3">
        {q.isLoading ? <Loading rows={6} /> : q.error || !data ? <ErrorState error={q.error} retry={() => q.refetch()} /> : (
          <>
            {tab === 'tables' && (
              <>
                {assigned && (
                  <label className="mb-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={mineOnly} onChange={(e) => setMineOnly(e.target.checked)} /> Only my tables</label>
                )}
                <dl className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {[
                    { label: 'Free tables', value: data.tables.filter((t) => t.isActive && t.status === 'available').length, tone: 'text-success' },
                    { label: 'Occupied', value: data.tables.filter((t) => t.isActive && t.status === 'occupied').length, tone: 'text-brand-secondary dark:text-brand-accent' },
                    { label: 'Waiting to pay', value: data.tables.filter((t) => t.isActive && t.status === 'payment_pending').length, tone: 'text-warning' },
                    { label: 'Items ready', value: ready, tone: 'text-success' },
                  ].map((stat) => (
                    <div key={stat.label} className="flex flex-col-reverse rounded-xl border bg-card px-4 py-3">
                      <dt className="text-sm text-muted-foreground">{stat.label}</dt>
                      <dd className={cn('font-display text-2xl font-semibold', stat.tone)}>{stat.value}</dd>
                    </div>
                  ))}
                </dl>
                <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                  {data.tables.filter((t) => t.isActive && (!mineOnly || t.mine)).map((t) => (
                    <li key={t.id}>
                      <button onClick={() => setSelected(t.id)} className={cn('flex h-full min-h-32 w-full flex-col items-start gap-1.5 rounded-xl border border-t-4 p-3 text-left transition-shadow hover:shadow-md', TABLE_TONE[t.status] ?? 'bg-card')}>
                        <span className="flex w-full items-center justify-between gap-1"><strong className="text-lg">{t.name}</strong>{t.mine && <span className="rounded-full bg-primary px-2 py-0.5 text-[11px] font-semibold text-primary-foreground">Mine</span>}</span>
                        <StatusBadge status={t.sessionStatus === 'paid' ? 'paid' : t.status} />
                        <span className={cn('mt-auto', t.sessionId ? 'text-lg font-semibold' : 'text-sm text-muted-foreground')}>{t.sessionId ? formatMoney(t.runningTotal) : `${t.capacity} seats`}</span>
                        {!!t.readyItems && <span className="rounded-md bg-success px-2 py-0.5 text-xs font-bold text-white">{t.readyItems} ready to serve</span>}
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}

            {tab === 'orders' && (
              <ul className="grid items-start gap-3 lg:grid-cols-2">
                {[...data.orders].sort((a, b) => Number(b.items.some((i) => i.status === 'ready')) - Number(a.items.some((i) => i.status === 'ready'))).map((o) => {
                  const readyItems = o.items.filter((i) => i.status === 'ready');
                  return (
                    <li key={o.id} className={cn('rounded-xl border bg-card p-3', readyItems.length && 'border-2 border-success')}>
                      <div className="flex justify-between"><strong>{o.tableName} · #{o.orderNumber}</strong><StatusBadge status={o.status} /></div>
                      <p className="text-xs text-muted-foreground">{clock(o.createdAt)} {o.customerName && `· ${o.customerName} ${o.customerMobile}`}</p>
                      <ul className="mt-1 text-sm">
                        {o.items.map((i) => (
                          <li key={i.id} className="flex items-center justify-between gap-2 py-0.5">
                            <span>{i.quantity}× {i.name} {i.variantName && `(${i.variantName})`}</span>
                            {i.status === 'ready' ? (
                              <Button size="sm" variant="outline" onClick={() => run(() => api(`/orders/${o.id}/status`, { body: { to: 'served', itemIds: [i.id] } }), 'Marked served')}>Serve</Button>
                            ) : <StatusBadge status={i.status} />}
                          </li>
                        ))}
                      </ul>
                      {readyItems.length > 1 && <Button className="mt-2 w-full" onClick={() => run(() => api(`/orders/${o.id}/status`, { body: { to: 'served', itemIds: readyItems.map((i) => i.id) } }), 'All ready items served')}>Serve all ready ({readyItems.length})</Button>}
                    </li>
                  );
                })}
                {!data.orders.length && <li className="col-span-full rounded-xl border bg-card"><Empty title="No orders in progress" /></li>}
              </ul>
            )}

            {tab === 'requests' && (
              <ul className="grid items-start gap-3 lg:grid-cols-2">
                {data.requests.map((r) => (
                  <li key={r.id} className="rounded-xl border bg-card p-3">
                    <div className="flex justify-between"><strong>{r.tableName}: {REQUEST_LABEL[r.type]}</strong><StatusBadge status={r.status} /></div>
                    <p className="text-sm text-muted-foreground">{clock(r.createdAt)} {r.assignedName && `· ${r.assignedName}`} {r.note && `· ${r.note}`}</p>
                    <div className="mt-2 flex gap-2">
                      {r.status === 'pending' && <Button size="sm" variant="outline" onClick={() => run(() => api(`/service/requests/${r.id}`, { body: { status: 'acknowledged' } }), 'Acknowledged')}>I’m on it</Button>}
                      <Button size="sm" onClick={() => run(() => api(`/service/requests/${r.id}`, { body: { status: 'completed' } }), 'Request completed')}>Done</Button>
                      <Button size="sm" variant="ghost" onClick={() => run(() => api(`/service/requests/${r.id}`, { body: { status: 'cancelled' } }), 'Request dismissed')}>Dismiss</Button>
                    </div>
                  </li>
                ))}
                {!data.requests.length && <li className="col-span-full rounded-xl border bg-card"><Empty title="No service requests" /></li>}
              </ul>
            )}

            {tab === 'cash' && (
              <ul className="grid items-start gap-3 lg:grid-cols-2">
                {data.cash.map((c) => (
                  <li key={c.id} className="rounded-xl border bg-card p-3">
                    <BillManager sessionId={c.sessionId} permissions={user.permissions} />
                  </li>
                ))}
                {!data.cash.length && <li className="col-span-full rounded-xl border bg-card"><Empty title="No cash payments waiting" /></li>}
              </ul>
            )}

            {tab === 'history' && (
              <ul className="divide-y rounded-xl border bg-card">
                {data.done.map((d, i) => (
                  <li key={i} className="flex justify-between gap-2 px-3 py-2 text-sm">
                    <span>{d.kind === 'request' ? `Handled: ${REQUEST_LABEL[d.label]}` : `Served ${d.label}`} · {d.tableName}</span>
                    <span className="text-muted-foreground">{clock(d.at)}</span>
                  </li>
                ))}
                {!data.done.length && <Empty title="Nothing completed in the last 24 hours" />}
              </ul>
            )}
          </>
        )}
      </Content>

      <nav aria-label="Staff sections" className={cn('safe-bottom sticky bottom-0 z-20 order-3 border-t bg-card md:order-2 md:mt-3 md:rounded-xl md:border md:p-1', embedded ? 'md:static' : 'md:top-0')}>
        <div className="flex gap-1">
          {tabs.map((t) => (
            <button key={t.key} onClick={() => setTab(t.key)} aria-current={tab === t.key ? 'page' : undefined} className={cn('relative flex flex-1 flex-col items-center gap-0.5 rounded-lg py-2 text-xs font-medium text-muted-foreground md:flex-row md:justify-center md:gap-2 md:text-sm md:hover:bg-accent', tab === t.key && 'text-primary md:bg-primary md:text-primary-foreground md:hover:bg-primary')}>
              <t.icon className="size-5" />
              {t.label}
              {t.badge > 0 && <span className="absolute right-[22%] top-1 min-w-4 rounded-full bg-destructive px-1 text-[10px] font-bold text-white md:static">{t.badge}</span>}
            </button>
          ))}
        </div>
      </nav>
      {table && data && <TableSheet table={table} user={user} menu={data.menu} onClose={() => setSelected(null)} refresh={refresh} />}
    </div>
  );
}
