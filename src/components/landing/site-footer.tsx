import Link from 'next/link';
import { BRAND } from '@/config/brand';

const link = 'underline-offset-4 hover:underline';

export function SiteFooter() {
  return (
    <footer className="bg-[#14100b] px-5 py-10 text-[#faf7f2]/70 sm:px-8 lg:px-14">
      <div className="mx-auto flex max-w-[88rem] flex-wrap items-center justify-between gap-4 text-sm">
        <span className="font-display text-lg font-semibold text-[#faf7f2]">{BRAND.name}</span>
        <nav aria-label="Footer" className="flex flex-wrap gap-4">
          <Link href="/menu" className={link}>Menu</Link>
          <Link href="/about" className={link}>About us</Link>
          <Link href="/contact" className={link}>Contact us</Link>
          <Link href="/auth/login" className={link}>Staff sign in</Link>
        </nav>
        <span>{BRAND.address.join(', ')} · <a href={BRAND.phoneHref} className={link}>{BRAND.phone}</a></span>
        <span>© {new Date().getFullYear()} {BRAND.name}</span>
      </div>
    </footer>
  );
}
