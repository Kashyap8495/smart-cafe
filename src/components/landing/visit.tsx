import { MapPin, Navigation, Phone } from 'lucide-react';
import { BRAND } from '@/config/brand';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** Address, hours and map, shared by the home and contact pages. */
export function Visit({ title, heading: Heading = 'h2' }: { title: string; heading?: 'h1' | 'h2' }) {
  return (
    <section id="visit" className="scroll-mt-6 bg-secondary px-5 py-20 sm:px-8 lg:px-14">
      <div className="mx-auto grid max-w-[88rem] gap-10 lg:grid-cols-[1fr_1.2fr]">
        <div>
          <Heading className="font-display text-4xl font-semibold sm:text-5xl">{title}</Heading>
          <address className="mt-6 flex gap-3 text-lg not-italic">
            <MapPin className="mt-1 size-5 shrink-0 text-primary" />
            <span>{BRAND.name}<br />{BRAND.address.map((l) => <span key={l} className="block text-muted-foreground">{l}</span>)}</span>
          </address>
          <dl className="mt-6 divide-y rounded-2xl border bg-card">
            {DAYS.map((d) => (
              <div key={d} className="flex justify-between px-5 py-2.5 text-sm"><dt className="font-medium">{d}</dt><dd className="text-muted-foreground">{BRAND.hoursLabel}</dd></div>
            ))}
          </dl>
          <div className="mt-6 flex flex-wrap gap-3">
            <a href={BRAND.directionsUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 font-semibold text-primary-foreground transition hover:opacity-90"><Navigation className="size-4" /> Get directions</a>
            <a href={BRAND.phoneHref} className="inline-flex items-center gap-2 rounded-full border border-primary/40 px-6 py-3 font-semibold text-primary transition hover:bg-primary/5"><Phone className="size-4" /> {BRAND.phone}</a>
          </div>
        </div>
        <div className="min-h-80 overflow-hidden rounded-3xl border bg-card shadow-lg">
          <iframe title={`Map showing ${BRAND.name}`} src={BRAND.mapEmbedUrl} loading="lazy" referrerPolicy="no-referrer-when-downgrade" className="size-full min-h-80 border-0" />
        </div>
      </div>
    </section>
  );
}
