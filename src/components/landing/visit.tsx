'use client';

import { useEffect, useState } from 'react';
import { MapPin, Navigation, Phone } from 'lucide-react';
import { BRAND } from '@/config/brand';
import { Reveal } from './reveal';
import { TileMap } from './tile-map';

const span = (mins: number) => (mins >= 60 ? `${Math.floor(mins / 60)} h ${mins % 60} min` : `${mins} min`);

/** Minutes after midnight at the café, whatever the visitor's own clock says. Null until the page is live. */
function useCafeMinutes() {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const read = () => {
      const [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone: BRAND.timezone, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date()).split(':').map(Number);
      setNow(h * 60 + m);
    };
    read();
    const id = setInterval(read, 30_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

/** The sign on the door, and how far through the evening we are. */
function DoorSign() {
  const now = useCafeMinutes();
  const { opensAt, closesAt } = BRAND;
  const open = now !== null && now >= opensAt && now < closesAt;
  const title = now === null ? 'Every evening' : open ? 'We are open' : 'Closed for now';
  const note = now === null ? BRAND.hoursLabel : open ? `We close in ${span(closesAt - now)}` : `Doors open in ${span((opensAt - now + 1440) % 1440)}`;
  const done = open ? ((now - opensAt) / (closesAt - opensAt)) * 100 : 0;
  const [from, to] = BRAND.hoursLabel.split(' – ');

  return (
    <>
      <div className="mx-auto mt-6 w-full max-w-sm origin-top animate-[sway_6s_ease-in-out_infinite] motion-reduce:animate-none lg:mx-0">
        <svg aria-hidden viewBox="0 0 200 46" className="mx-auto block h-12 w-52 text-[#2b2118]">
          <path d="M30 46 L100 6 L170 46" fill="none" stroke="currentColor" strokeWidth="2" />
          <circle cx="100" cy="6" r="5" fill="currentColor" />
        </svg>
        <div role="status" className={`rounded-3xl border-4 border-[#e0a96d] px-6 py-6 text-center text-[#faf7f2] shadow-xl ${now === null || open ? 'bg-[#263a29]' : 'bg-[#8a2f16]'}`}>
          <p className="flex items-center justify-center gap-3 font-display text-3xl font-semibold sm:text-4xl">
            {open && <span aria-hidden className="size-3 animate-pulse rounded-full bg-emerald-300 motion-reduce:animate-none" />}
            {title}
          </p>
          <p className="mt-1 text-[#faf7f2]/85">{note}</p>
        </div>
      </div>

      <div className="mx-auto mt-6 max-w-sm lg:mx-0">
        <div aria-hidden className="relative h-3 rounded-full bg-[#2b2118]/10">
          <div className="h-full rounded-full bg-gradient-to-r from-[#e0a96d] to-[#c2410c]" style={{ width: `${done}%` }} />
          {open && <span className="absolute top-1/2 size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-[#c2410c] bg-white" style={{ left: `${done}%` }} />}
        </div>
        <p className="mt-2 flex justify-between text-sm font-semibold"><span>{from}</span><span className="font-normal text-muted-foreground">all 7 days</span><span>{to}</span></p>
      </div>
    </>
  );
}

/** Address, hours and map, shared by the home and contact pages. */
export function Visit({ title }: { title: string }) {
  return (
    <section id="visit" className="scroll-mt-6 bg-secondary px-5 py-20 sm:px-8 lg:px-14">
      <div className="mx-auto grid max-w-[88rem] gap-10 lg:grid-cols-[1fr_1.2fr]">
        <Reveal from="left">
          <h2 className="font-display text-4xl font-semibold sm:text-5xl">{title}</h2>
          <DoorSign />
          <address className="mt-8 flex gap-3 text-lg not-italic">
            <MapPin className="mt-1 size-5 shrink-0 text-primary" />
            <span>{BRAND.name}<br />{BRAND.address.map((l) => <span key={l} className="block text-muted-foreground">{l}</span>)}</span>
          </address>
          <div className="mt-6 flex flex-wrap gap-3">
            <a href={BRAND.directionsUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 font-semibold text-primary-foreground transition hover:opacity-90"><Navigation className="size-4" /> Get directions</a>
            <a href={BRAND.phoneHref} className="inline-flex items-center gap-2 rounded-full border border-primary/40 px-6 py-3 font-semibold text-primary transition hover:bg-primary/5"><Phone className="size-4" /> {BRAND.phone}</a>
          </div>
        </Reveal>
        <Reveal from="right" className="relative min-h-80 overflow-hidden rounded-3xl border bg-card shadow-lg md:max-lg:min-h-[26rem]">
          <iframe title={`Map showing ${BRAND.name}`} src={BRAND.mapEmbedUrl} loading="lazy" referrerPolicy="no-referrer-when-downgrade" className="absolute inset-0 size-full border-0 max-lg:hidden" />
          <TileMap className="lg:hidden" />
        </Reveal>
      </div>
    </section>
  );
}
