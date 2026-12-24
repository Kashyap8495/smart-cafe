'use client';

import { useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Activity, BarChart3, Bell, Boxes, ChefHat, ChevronRight, ClipboardList, Grid2X2, HandHelping, LayoutDashboard, ListTree, LogOut, Menu, MessageSquare, Moon, PanelLeftClose, PanelLeftOpen, PlusCircle, Receipt, Settings, Sun, Tag, Users, UtensilsCrossed, Wallet, UserRound, KeyRound } from 'lucide-react';
import { useTheme } from 'next-themes';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { Input } from '@/components/ui/input';
import { Field, Img } from '@/components/shared/ui';
import { useRealtime } from '@/hooks/use-realtime';
import { api } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import type { Permission } from '@/constants/permissions';
import type { StaffUser } from '@/server/auth';

export const NAV: { href: string; label: string; icon: React.ElementType; any: Permission[] }[] = [
  { href: '/admin', label: 'Dashboard', icon: LayoutDashboard, any: ['dashboard.view'] },
  { href: '/admin/orders', label: 'Orders', icon: ClipboardList, any: ['orders.manage'] },
  { href: '/admin/tables', label: 'Tables & QR', icon: Grid2X2, any: ['tables.manage'] },
  { href: '/kitchen', label: 'Kitchen monitor', icon: ChefHat, any: ['kitchen.view'] },
  { href: '/staff', label: 'Floor & service', icon: HandHelping, any: ['tables.service'] },
  { href: '/admin/menu', label: 'Menu items', icon: UtensilsCrossed, any: ['menu.manage'] },
  { href: '/admin/categories', label: 'Categories & add-ons', icon: ListTree, any: ['menu.manage'] },
  { href: '/admin/billing', label: 'Billing & payments', icon: Receipt, any: ['billing.manage'] },
  { href: '/admin/inventory', label: 'Inventory', icon: Boxes, any: ['inventory.manage'] },
  { href: '/admin/expenses', label: 'Expenses', icon: Wallet, any: ['expenses.manage'] },
  { href: '/admin/customers', label: 'Customers', icon: UserRound, any: ['customers.view'] },
  { href: '/admin/offers', label: 'Offers', icon: Tag, any: ['offers.manage'] },
  { href: '/admin/feedback', label: 'Feedback', icon: MessageSquare, any: ['feedback.view'] },
  { href: '/admin/reports', label: 'Reports', icon: BarChart3, any: ['reports.view'] },
  { href: '/admin/staff', label: 'Staff', icon: Users, any: ['staff.manage'] },
  { href: '/admin/activity', label: 'Activity log', icon: Activity, any: ['audit.view'] },
  { href: '/admin/settings', label: 'Settings', icon: Settings, any: ['settings.manage'] },
];

interface Note {
  id: string;
  title: string;
  body: string;
  link: string | null;
  readAt: string | null;
  createdAt: string;
}

export function Notifications({ pollMs }: { pollMs: number }) {
  const client = useQueryClient();
  const q = useQuery({ queryKey: ['notifications'], queryFn: () => api<{ unread: number; rows: Note[] }>('/notifications'), refetchInterval: Math.max(pollMs, 15_000) });
  return (
    <DropdownMenu onOpenChange={async (open) => { if (!open && q.data?.unread) { await api('/notifications/read', { method: 'POST' }); void client.invalidateQueries({ queryKey: ['notifications'] }); } }}>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={`Notifications, ${q.data?.unread ?? 0} unread`} className="relative">
          <Bell className="size-5" />
          {!!q.data?.unread && <span className="absolute right-0 top-0 min-w-4 rounded-full bg-destructive px-1 text-[10px] font-bold text-white">{q.data.unread > 9 ? '9+' : q.data.unread}</span>}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-h-[70vh] w-80 overflow-y-auto">
        <DropdownMenuLabel>Notifications</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {!q.data?.rows.length && <p className="p-4 text-center text-sm text-muted-foreground">Nothing yet</p>}
        {q.data?.rows.map((n) => (
          <DropdownMenuItem key={n.id} asChild>
            <Link href={n.link ?? '#'} className="flex items-start gap-2">
              <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', n.readAt ? 'bg-transparent' : 'bg-primary')} />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium">{n.title}</span>
                {n.body && <span className="block truncate text-xs text-muted-foreground">{n.body}</span>}
                <span className="text-[11px] text-muted-foreground">{new Date(n.createdAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</span>
              </span>
            </Link>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  return (
    <Button variant="ghost" size="icon" aria-label="Toggle dark mode" onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}>
      <Sun className="size-5 dark:hidden" />
      <Moon className="hidden size-5 dark:block" />
    </Button>
  );
}

export function UserMenu({ user }: { user: StaffUser }) {
  const router = useRouter();
  const [password, setPassword] = useState(false);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" className="gap-2 px-2" aria-label="Account menu">
            <span className="flex size-8 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">{user.name[0]}</span>
            <span className="hidden text-left md:block">
              <span className="block text-sm font-medium leading-tight">{user.name}</span>
              <span className="block text-xs capitalize text-muted-foreground">{user.role}</span>
            </span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuLabel>{user.email}</DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setPassword(true)}><KeyRound className="size-4" /> Change password</DropdownMenuItem>
          <DropdownMenuItem onSelect={async () => { await api('/auth/logout', { method: 'POST' }); router.replace('/auth/login'); router.refresh(); }}><LogOut className="size-4" /> Sign out</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog open={password} onOpenChange={setPassword}>
        <DialogContent>
          <DialogHeader><DialogTitle>Change password</DialogTitle></DialogHeader>
          <form
            className="grid gap-4"
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await api('/auth/password', { body: Object.fromEntries(new FormData(e.currentTarget)) });
                toast.success('Password changed');
                setPassword(false);
              } catch (error) {
                toast.error((error as Error).message);
              }
            }}
          >
            <Field label="Current password"><Input name="current" type="password" required autoComplete="current-password" /></Field>
            <Field label="New password" hint="At least 8 characters with letters and numbers"><Input name="next" type="password" required minLength={8} autoComplete="new-password" /></Field>
            <Button type="submit">Update password</Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

const readCollapsed = () => localStorage.getItem('sc-sidebar') === '1';
const listeners = new Set<() => void>();
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};

export function AdminShell({ user, children }: { user: StaffUser; children: React.ReactNode }) {
  const path = usePathname();
  const collapsed = useSyncExternalStore(subscribe, readCollapsed, () => false);
  const [mobile, setMobile] = useState(false);
  const { pollMs } = useRealtime('/auth/socket-token', ['dashboard', 'orders', 'notifications', 'tables', 'billing', 'open-bills', 'menu-items', 'inventory'], (e) => {
    if (e.event === 'order:created') toast('New order received', { id: e.id });
  });

  const items = NAV.filter((n) => n.any.some((p) => user.permissions.includes(p)));
  const current = [...NAV].reverse().find((n) => path === n.href || (n.href !== '/admin' && path.startsWith(n.href)));

  const links = (compact: boolean) => (
    <nav aria-label="Main" className="space-y-0.5 p-2">
      {items.map((n) => {
        const active = current?.href === n.href;
        return (
          <Link key={n.href} href={n.href} onClick={() => setMobile(false)} title={compact ? n.label : undefined} aria-current={active ? 'page' : undefined} className={cn('flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-accent hover:text-foreground', active && 'bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground', compact && 'justify-center px-0')}>
            <n.icon className="size-[18px] shrink-0" />
            <span className={compact ? 'sr-only' : undefined}>{n.label}</span>
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="flex min-h-dvh">
      <aside className={cn('sticky top-0 hidden h-dvh shrink-0 overflow-y-auto border-r bg-card lg:block', collapsed ? 'w-16' : 'w-60')}>
        <div className={cn('flex h-14 items-center gap-2 border-b px-3', collapsed && 'justify-center px-0')}>
          <Img src="/demo/logo.svg" alt="" className="size-8 rounded-md" sizes="32px" />
          {!collapsed && <span className="font-display font-semibold">The Daily Brew</span>}
        </div>
        {links(collapsed)}
      </aside>
      <Sheet open={mobile} onOpenChange={setMobile}>
        <SheetContent side="left" className="w-64 overflow-y-auto p-0">
          <SheetTitle className="border-b p-4 font-display">The Daily Brew</SheetTitle>
          {links(false)}
        </SheetContent>
      </Sheet>
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-card/95 px-3 backdrop-blur sm:px-5">
          <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open navigation" onClick={() => setMobile(true)}><Menu className="size-5" /></Button>
          <Button variant="ghost" size="icon" className="hidden lg:inline-flex" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} onClick={() => { localStorage.setItem('sc-sidebar', collapsed ? '0' : '1'); listeners.forEach((l) => l()); }}>
            {collapsed ? <PanelLeftOpen className="size-5" /> : <PanelLeftClose className="size-5" />}
          </Button>
          <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1 text-sm">
            <Link href="/admin" className="hidden text-muted-foreground hover:underline sm:inline">Home</Link>
            <ChevronRight className="hidden size-4 text-muted-foreground sm:inline" />
            <span className="truncate font-medium">{current?.label ?? 'Dashboard'}</span>
          </nav>
          <div className="flex-1" />
          {user.permissions.includes('orders.create') && (
            <Button asChild size="sm" variant="outline" className="hidden sm:inline-flex"><Link href="/staff"><PlusCircle className="size-4" /> New order</Link></Button>
          )}
          <ThemeToggle />
          <Notifications pollMs={pollMs} />
          <UserMenu user={user} />
        </header>
        <main className="mx-auto max-w-[1600px] p-3 sm:p-5">{children}</main>
      </div>
    </div>
  );
}
