'use client';

import { useState, useSyncExternalStore } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { BellRing, CheckCircle2, Receipt, Search, ShoppingBag, UtensilsCrossed, ClipboardList } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { ErrorState, Img, Loading } from '@/components/shared/ui';
import { useRealtime } from '@/hooks/use-realtime';
import { api } from '@/lib/api-client';
import { formatMoney } from '@/lib/money';
import { STATUS_LABEL } from '@/lib/status';
import { cn } from '@/lib/utils';
import type { MenuItem } from '@/modules/menu/service';
import { CartSheet, type GuestState } from './cart-sheet';
import { describeLine, useCart, type CartLine } from './cart-store';
import { ItemSheet } from './item-sheet';
import { MenuView, type MenuData } from './menu-view';
import { BillPanel, OrdersPanel, ServicePanel } from './panels';

const TABS = [
  ['menu', 'Menu', UtensilsCrossed],
  ['orders', 'My Orders', ClipboardList],
  ['service', 'Call Staff', BellRing],
  ['bill', 'Bill', Receipt],
] as const;
type Tab = (typeof TABS)[number][0];

const subscribeHash = (cb: () => void) => {
  window.addEventListener('hashchange', cb);
  window.addEventListener('popstate', cb);
  return () => {
    window.removeEventListener('hashchange', cb);
    window.removeEventListener('popstate', cb);
  };
};

export function CustomerApp({ token }: { token: string }) {
  const client = useQueryClient();
  // Keeping the tab in the URL hash makes the phone's back button behave.
  const hash = useSyncExternalStore(subscribeHash, () => location.hash.slice(1), () => '');
  const tab: Tab = TABS.some((t) => t[0] === hash) ? (hash as Tab) : 'menu';
  const go = (next: Tab) => {
    // pushState keeps the Next router's history state, so Back from the invoice page works.
    history.pushState(null, '', `#${next}`);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    window.scrollTo({ top: 0 });
  };

  const [searchOpen, setSearchOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [detail, setDetail] = useState<{ item: MenuItem; editing?: CartLine } | null>(null);
  const [placed, setPlaced] = useState<number | null>(null);

  const session = useQuery({
    queryKey: ['guest-session', token],
    queryFn: () => api<{ guestId: string; tableName: string; cafeId: string }>('/public/session', { body: { token } }),
    staleTime: Infinity,
    retry: false,
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
  });
  const ready = !!session.data;
  const menu = useQuery({ queryKey: ['menu'], queryFn: () => api<MenuData>('/public/menu'), refetchInterval: 60_000 });
  const me = useQuery({ queryKey: ['guest-me'], queryFn: () => api<GuestState>('/guest/me'), enabled: ready, refetchInterval: 30_000 });
  const cart = useCart(session.data ? `${session.data.cafeId}:${session.data.guestId}` : null);

  const { pollMs } = useRealtime(
    ready ? '/guest/socket-token' : null,
    ['guest-orders', 'guest-bill', 'guest-requests', 'guest-me', 'menu', 'guest-invoice'],
    (e) => {
      if (!menu.data?.cafe.customerNotifications) return;
      const messages: Record<string, string> = {
        'order:accepted': 'The kitchen accepted your order',
        'order:item:ready': 'Your food is ready',
        'order:cancelled': 'An item was cancelled. See My Orders.',
        'payment:completed': 'Payment received',
        'payment:failed': 'A payment did not go through',
      };
      if (messages[e.event]) toast(messages[e.event], { id: e.event });
    },
    // Rejoin rooms once this guest is attached to a table session.
    me.data?.sessionStatus ? 'attached' : 'new',
  );

  if (session.error) return <Blocked title="We could not open your table" message={(session.error as Error).message} />;
  if (menu.error) return <ErrorState error={menu.error} retry={() => menu.refetch()} />;
  if (!session.data || !menu.data || !me.data) return <Loading rows={6} className="mx-auto max-w-xl pt-16" />;
  if (me.data.ended && !['paid', 'cleaning', 'closed'].includes(me.data.sessionStatus ?? '')) {
    return <Blocked title="Your table session has ended" message="Please scan the QR code on your table again to start a new order." />;
  }

  const data = menu.data;
  const guest = me.data;
  const items = new Map(data.items.map((i) => [i.id, i]));
  const total = cart.lines.reduce((n, l) => n + describeLine(items.get(l.menuItemId), l).unit * l.quantity, 0);
  const showCartBar = cart.count > 0 && tab === 'menu' && !guest.ended;
  const colors = data.cafe.colors;

  return (
    <div className={cn('min-h-dvh', showCartBar ? 'pb-40' : 'pb-24')}>
      {/* Brand colours come from the owner's settings (validated as hex on save). */}
      <style>{`:root:not(.dark){--brand-primary:${colors.primary};--brand-secondary:${colors.secondary};--brand-accent:${colors.accent};--brand-background:${colors.background}}`}</style>

      <header className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4">
          <Img src={data.cafe.logoUrl} alt="" className="size-9 rounded-lg" sizes="36px" priority />
          <div className="min-w-0 flex-1">
            <p className="truncate font-display font-semibold leading-tight">{data.cafe.name}</p>
            <p className="text-xs font-medium text-brand-secondary">{session.data.tableName}</p>
          </div>
          <Button variant="ghost" size="icon" aria-label="Search the menu" onClick={() => { go('menu'); setSearchOpen(true); }}><Search className="size-5" /></Button>
          <Button variant="ghost" size="icon" aria-label={`Cart, ${cart.count} items`} className="relative" onClick={() => setCartOpen(true)}>
            <ShoppingBag className="size-5" />
            {cart.count > 0 && <span className="absolute -right-0.5 -top-0.5 flex min-w-5 items-center justify-center rounded-full bg-brand-accent px-1 text-[11px] font-bold text-white">{cart.count}</span>}
          </Button>
        </div>
      </header>

      <main>
        {tab === 'menu' && <MenuView data={data} cart={cart} searchOpen={searchOpen} onCloseSearch={() => setSearchOpen(false)} onOpen={(item) => setDetail({ item })} />}
        {tab === 'orders' && <OrdersPanel currency={data.cafe.currency} pollMs={pollMs} onBrowse={() => go('menu')} onBill={() => go('bill')} onHelp={() => go('service')} />}
        {tab === 'service' && <ServicePanel guest={guest} pollMs={pollMs} />}
        {tab === 'bill' && <BillPanel data={data} guest={guest} pollMs={pollMs} onBrowse={() => go('menu')} />}
      </main>

      {showCartBar && (
        <motion.div initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="fixed inset-x-0 bottom-[4.5rem] z-30 px-3">
          <button onClick={() => setCartOpen(true)} className="mx-auto flex h-14 w-full max-w-md items-center justify-between rounded-2xl bg-primary px-5 text-primary-foreground shadow-xl">
            <span className="text-left">
              <span className="block text-xs opacity-80">{cart.count} item{cart.count > 1 ? 's' : ''}</span>
              <span className="font-bold">{formatMoney(total, data.cafe.currency)}</span>
            </span>
            <span className="flex items-center gap-2 font-semibold">View Cart <ShoppingBag className="size-4" /></span>
          </button>
        </motion.div>
      )}

      <nav aria-label="Table" className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t bg-card">
        <ul className="mx-auto grid h-16 max-w-xl grid-cols-4">
          {TABS.map(([key, label, Icon]) => (
            <li key={key}>
              <button onClick={() => go(key)} aria-current={tab === key ? 'page' : undefined} className={cn('flex h-full w-full flex-col items-center justify-center gap-0.5 text-xs font-medium', tab === key ? 'text-primary' : 'text-muted-foreground')}>
                <span className={cn('rounded-full px-4 py-0.5', tab === key && 'bg-accent')}><Icon className="size-5" /></span>
                {label}
              </button>
            </li>
          ))}
        </ul>
      </nav>

      {detail && (
        <ItemSheet
          key={detail.item.id}
          item={items.get(detail.item.id) ?? detail.item}
          items={data.items}
          currency={data.cafe.currency}
          editing={detail.editing}
          onClose={() => setDetail(null)}
          onOpenItem={(item) => setDetail({ item })}
          onSubmit={(line) => {
            if (detail.editing) cart.replace(detail.editing.key, line);
            else cart.add(line);
            toast.success(detail.editing ? 'Cart updated' : `${detail.item.name} added`);
            setDetail(null);
          }}
        />
      )}

      <CartSheet
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        cart={cart}
        data={data}
        guest={guest}
        onEdit={(item, editing) => { setCartOpen(false); setDetail({ item, editing }); }}
        onPlaced={(number) => {
          setCartOpen(false);
          setPlaced(number);
          void Promise.all(['guest-orders', 'guest-bill', 'guest-me'].map((k) => client.invalidateQueries({ queryKey: [k] })));
        }}
      />

      <Dialog open={placed !== null} onOpenChange={(v) => !v && setPlaced(null)}>
        <DialogContent className="max-w-sm text-center">
          <motion.div initial={{ scale: 0.6 }} animate={{ scale: 1 }} className="mx-auto"><CheckCircle2 className="size-16 text-success" /></motion.div>
          <DialogTitle className="font-display text-2xl">Order placed!</DialogTitle>
          <DialogDescription>Order #{placed} has been sent to the kitchen. {STATUS_LABEL.placed} just now.</DialogDescription>
          <Button className="h-12 rounded-full" onClick={() => { setPlaced(null); go('orders'); }}>Track my order</Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Blocked({ title, message }: { title: string; message: string }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-3 px-8 text-center">
      <UtensilsCrossed className="size-12 text-brand-accent" />
      <h1 className="text-2xl font-semibold">{title}</h1>
      <p className="max-w-sm text-muted-foreground">{message}</p>
      <Button onClick={() => location.reload()}>Try again</Button>
    </div>
  );
}
