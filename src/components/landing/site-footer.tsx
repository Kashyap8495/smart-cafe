import { Logo } from '@/components/shared/logo';
import Link from 'next/link';
import { Clock, MapPin, Navigation, Phone, Star, UtensilsCrossed } from 'lucide-react';
import { BRAND } from '@/config/brand';
import { Reveal } from './reveal';

const link = 'inline-block py-1 transition hover:translate-x-1 hover:text-[#e0a96d]';
const heading = 'mb-4 font-display text-xl font-semibold text-[#faf7f2]';
const pill = 'inline-flex items-center gap-2 rounded-full px-6 py-3 font-bold transition';

export function SiteFooter() {
  return (
    <footer className="relative isolate overflow-hidden bg-[#14100b] px-5 pt-16 text-[#faf7f2]/70 sm:px-8 lg:px-14">
      {/* a low ember glow behind the call to order */}
      <div aria-hidden className="absolute -top-40 left-1/2 -z-10 h-80 w-[60rem] max-w-full -translate-x-1/2 rounded-full bg-[#e0a96d]/15 blur-3xl" />

      <div className="mx-auto max-w-[88rem]">
        <Reveal>
          <div className="flex flex-wrap items-center justify-between gap-6 border-b border-white/10 pb-12">
            <div>
              <p className="font-display text-3xl font-semibold text-[#faf7f2] sm:text-5xl">Hungry already?</p>
              <p className="mt-2 text-lg">Call to order, or see what is cooking tonight.</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <a href={BRAND.phoneHref} className={`${pill} bg-[#e0a96d] text-[#2b2118] hover:bg-[#f0bd82]`}><Phone className="size-4" /> {BRAND.phone}</a>
              <Link href="/menu" className={`${pill} border border-white/25 text-[#faf7f2] hover:bg-white/10`}><UtensilsCrossed className="size-4" /> See the menu</Link>
            </div>
          </div>
        </Reveal>

        <div className="relative isolate">
          {/* the name sits faintly behind the columns as a watermark */}
          <p aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 select-none whitespace-nowrap bg-gradient-to-b from-[#e0a96d]/20 to-[#e0a96d]/[0.07] bg-clip-text text-center font-display text-[clamp(2.75rem,11.5vw,12.5rem)] font-semibold leading-[1.15] text-transparent">
            {BRAND.name}
          </p>
          <Reveal>
            <div className="grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-[1.4fr_0.8fr_1.2fr_1fr]">
              <div>
                <Logo variant="full" size={128} />
                <p className="mt-3 max-w-xs">{BRAND.tagline}</p>
                <p className="mt-5 inline-flex items-center gap-2 rounded-full bg-white/[0.07] px-4 py-2 text-sm">
                  <Star className="size-4 fill-[#e0a96d] text-[#e0a96d]" /> {BRAND.googleRating.value} from {BRAND.googleRating.count} Google reviews
                </p>
              </div>

              <nav aria-label="Footer">
                <p className={heading}>Explore</p>
                <ul>
                  {[['/', 'Home'], ['/menu', 'Menu'], ['/about', 'About us'], ['/contact', 'Contact us']].map(([href, label]) => (
                    <li key={href}><Link href={href} className={link}>{label}</Link></li>
                  ))}
                </ul>
              </nav>

              <div>
                <p className={heading}>Find us</p>
                <address className="flex gap-3 not-italic">
                  <MapPin className="mt-1 size-4 shrink-0 text-[#e0a96d]" />
                  <span>{BRAND.address.map((line) => <span key={line} className="block">{line}</span>)}</span>
                </address>
                <a href={BRAND.directionsUrl} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-2 font-semibold text-[#e0a96d] underline-offset-4 hover:underline">
                  <Navigation className="size-4" /> Get directions
                </a>
              </div>

              <div>
                <p className={heading}>Opening hours</p>
                <p className="flex gap-3">
                  <Clock className="mt-1 size-4 shrink-0 text-[#e0a96d]" />
                  <span>Every day<span className="block font-semibold text-[#faf7f2]">{BRAND.hoursLabel}</span></span>
                </p>
                <p className="mt-4">Dine-in, takeaway and delivery</p>
              </div>
            </div>
          </Reveal>
        </div>

        <div className="flex flex-wrap justify-between gap-3 border-t border-white/10 py-6 text-sm">
          <span>© {new Date().getFullYear()} {BRAND.name}, {BRAND.locality}</span>
          <Link href="/auth/login" className="underline-offset-4 hover:underline">Staff sign in</Link>
        </div>
      </div>
    </footer>
  );
}
