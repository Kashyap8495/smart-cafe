import Link from 'next/link';
import { PageHero } from '@/components/landing/page-hero';
import { Reveal } from '@/components/landing/reveal';
import { SiteFooter } from '@/components/landing/site-footer';
import { SiteHeader } from '@/components/landing/site-header';
import { Img } from '@/components/shared/ui';
import { BRAND, CUISINES } from '@/config/brand';

export const metadata = { title: 'About us' };

const NUMBERS = [
  { big: `${BRAND.googleRating.value} ★`, small: 'rating on Google' },
  { big: `${BRAND.googleRating.count}`, small: 'Google reviews' },
  { big: `${CUISINES.length}`, small: 'kitchens under one roof' },
  { big: '7', small: 'evenings a week' },
];

export default function AboutPage() {
  return (
    <>
      <SiteHeader />
      <main className="overflow-x-clip">
        <PageHero note="Come, sit with us" title={`About ${BRAND.name}`} text={BRAND.tagline} photo="/photos/indian.webp" />

        <section className="mx-auto grid max-w-[80rem] items-center gap-12 px-5 py-16 sm:px-8 lg:grid-cols-2">
          <Reveal from="left">
            <h2 className="font-display text-4xl font-semibold sm:text-5xl">One table, every craving</h2>
            <p className="mt-5 max-w-xl text-lg text-muted-foreground">
              {BRAND.name} is a restaurant on VIP Road in Vesu, Surat. We cook North Indian, Chinese, Italian and Mexican food fresh, and serve it at your table.
            </p>
            <p className="mt-4 max-w-xl text-lg text-muted-foreground">We are open every day, {BRAND.hoursLabel}, for dine-in, takeaway and delivery.</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/menu" className="rounded-full bg-primary px-6 py-3 font-semibold text-primary-foreground transition hover:-translate-y-0.5">See the menu</Link>
              <Link href="/contact" className="rounded-full border border-primary/40 px-6 py-3 font-semibold text-primary transition hover:-translate-y-0.5">Contact us</Link>
            </div>
          </Reveal>
          {/* two prints laid on top of each other */}
          <Reveal from="right" className="relative mx-auto w-full max-w-xl pb-20">
            <figure className="w-[85%] rotate-[-4deg] bg-white p-3 shadow-xl transition hover:rotate-0">
              <Img src="/photos/cafe-interior.webp" alt="Dining room" className="aspect-[4/3] w-full" sizes="(max-width: 1024px) 85vw, 480px" priority />
            </figure>
            <figure className="absolute bottom-0 right-0 w-[55%] rotate-[6deg] bg-white p-3 shadow-2xl transition hover:rotate-0">
              <Img src="/photos/chinese.webp" alt="Noodles from our wok" className="aspect-[4/3] w-full" sizes="(max-width: 1024px) 55vw, 320px" />
            </figure>
          </Reveal>
        </section>

        <section aria-label="In numbers" className="bg-primary px-5 py-14 text-primary-foreground sm:px-8">
          <ul className="mx-auto grid max-w-[80rem] grid-cols-2 gap-8 text-center lg:grid-cols-4">
            {NUMBERS.map((n, i) => (
              <li key={n.small}>
                <Reveal from="zoom" delay={i * 0.12}>
                  <p className="font-display text-5xl font-bold text-[#e0a96d] sm:text-6xl">{n.big}</p>
                  <p className="mt-1 text-primary-foreground/80">{n.small}</p>
                </Reveal>
              </li>
            ))}
          </ul>
        </section>

        <section className="mx-auto max-w-[80rem] px-5 py-20 sm:px-8">
          <Reveal className="text-center">
            <h2 className="font-display text-4xl font-semibold">What we cook</h2>
            <p className="mt-2 text-lg text-muted-foreground">Point at a card, or tap it, to turn it over.</p>
          </Reveal>
          <ul className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {CUISINES.map((c, i) => (
              <li key={c.slug}>
                <Reveal delay={i * 0.12}>
                  <div tabIndex={0} className="group h-80 outline-none [perspective:1200px]">
                    <div className="relative size-full rounded-3xl shadow-lg transition-transform duration-700 [transform-style:preserve-3d] group-hover:[transform:rotateY(180deg)] group-focus:[transform:rotateY(180deg)] motion-reduce:transition-none">
                      <div className="absolute inset-0 overflow-hidden rounded-3xl [backface-visibility:hidden]">
                        <Img src={`/photos/${c.photo}.webp`} alt="" className="size-full" sizes="(max-width: 640px) 100vw, 320px" />
                        <h3 className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent p-5 pt-14 font-display text-3xl font-semibold text-white">{c.name}</h3>
                      </div>
                      <div className="absolute inset-0 flex flex-col justify-center gap-4 rounded-3xl bg-[#8a2f16] p-6 text-center text-[#faf7f2] [backface-visibility:hidden] [transform:rotateY(180deg)]">
                        <p className="font-display text-xl">{c.blurb}</p>
                        <ul className="flex flex-wrap justify-center gap-2 text-sm">
                          {c.dishes.map((d) => <li key={d} className="rounded-full border border-white/40 px-3 py-1">{d}</li>)}
                        </ul>
                      </div>
                    </div>
                  </div>
                </Reveal>
              </li>
            ))}
          </ul>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
