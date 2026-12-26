'use client';

import { Logo } from '@/components/shared/logo';
import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, Phone } from 'lucide-react';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { BRAND } from '@/config/brand';
import { cn } from '@/lib/utils';

const LINKS = [
  { href: '/', label: 'Home' },
  { href: '/menu', label: 'Menu' },
  { href: '/about', label: 'About us' },
  { href: '/contact', label: 'Contact us' },
];

/** `overlay` sits on top of the home page's dark photo; other pages get a solid bar. */
export function SiteHeader({ overlay = false }: { overlay?: boolean }) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  return (
    <header className={cn(overlay ? 'absolute inset-x-0 top-0 z-30 text-[#faf7f2]' : 'sticky top-0 z-30 border-b bg-card text-foreground')}>
      <div className="mx-auto flex max-w-[88rem] items-center gap-3 px-5 py-4 sm:px-8 lg:px-14">
        <Link href="/" className="mr-auto flex items-center gap-2.5 font-display text-xl font-semibold tracking-tight"><Logo size={44} alt="" />{BRAND.name}</Link>
        <nav aria-label="Site" className="hidden items-center gap-1 text-sm font-medium md:flex">
          {LINKS.map((l) => <Link key={l.href} href={l.href} aria-current={path === l.href ? 'page' : undefined} className={cn('rounded-full px-3 py-1.5', path !== l.href ? 'hover:bg-current/10' : overlay ? 'bg-[#faf7f2] font-semibold text-[#2b2118]' : 'bg-primary font-semibold text-primary-foreground')}>{l.label}</Link>)}
        </nav>
        <a href={BRAND.phoneHref} aria-label={`Call ${BRAND.phone}`} className="inline-flex items-center gap-1.5 rounded-full bg-[#e0a96d] px-4 py-2 text-sm font-bold text-[#2b2118] transition hover:brightness-110 sm:max-lg:size-10 sm:max-lg:justify-center sm:max-lg:p-0">
          <Phone className="size-4" /> <span className="sm:hidden">Call</span><span className="hidden lg:inline">{BRAND.phone}</span>
        </a>
        <button type="button" aria-label="Open navigation" onClick={() => setOpen(true)} className="rounded-full p-2 md:hidden"><Menu className="size-5" /></button>
      </div>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="right" className="w-64 p-0">
          <SheetTitle className="flex items-center gap-2.5 border-b p-4 font-display"><Logo size={36} alt="" />{BRAND.name}</SheetTitle>
          <nav aria-label="Site" className="grid p-2">
            {LINKS.map((l) => <Link key={l.href} href={l.href} onClick={() => setOpen(false)} aria-current={path === l.href ? 'page' : undefined} className={cn('rounded-lg px-3 py-2.5 font-medium', path === l.href ? 'bg-primary text-primary-foreground' : 'hover:bg-accent')}>{l.label}</Link>)}
          </nav>
        </SheetContent>
      </Sheet>
    </header>
  );
}
