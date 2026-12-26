import Link from 'next/link';
import { PageHero } from '@/components/landing/page-hero';
import { SiteFooter } from '@/components/landing/site-footer';
import { SiteHeader } from '@/components/landing/site-header';
import { Img } from '@/components/shared/ui';
import { BRAND, CUISINES } from '@/config/brand';

export const metadata = { title: 'About us' };

export default function AboutPage() {
  return (
    <>
      <SiteHeader />
      <main>
        <PageHero title={`About ${BRAND.name}`} text={BRAND.tagline} photo="/photos/indian.webp" />
        <section className="mx-auto grid max-w-[88rem] items-center gap-10 px-5 py-14 sm:px-8 lg:grid-cols-2 lg:px-14">
          <div>
            <h2 className="font-display text-3xl font-semibold sm:text-4xl">Who we are</h2>
            <p className="mt-5 max-w-xl text-lg text-muted-foreground">
              {BRAND.name} is a restaurant on VIP Road in Vesu, Surat. We cook North Indian, Chinese, Italian and Mexican food fresh, and serve it at your table.
            </p>
            <p className="mt-4 max-w-xl text-lg text-muted-foreground">We are open every day, {BRAND.hoursLabel}, for dine-in, takeaway and delivery.</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/menu" className="rounded-full bg-primary px-6 py-3 font-semibold text-primary-foreground">See the menu</Link>
              <Link href="/contact" className="rounded-full border border-primary/40 px-6 py-3 font-semibold text-primary">Contact us</Link>
            </div>
          </div>
          <Img src="/photos/cafe-interior.webp" alt="Dining room" className="aspect-[4/3] w-full rounded-3xl" sizes="(max-width: 1024px) 100vw, 640px" priority />
        </section>
        <section className="mx-auto max-w-[88rem] px-5 pb-20 sm:px-8 lg:px-14">
          <h2 className="font-display text-3xl font-semibold">What we cook</h2>
          <ul className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {CUISINES.map((c) => (
              <li key={c.slug}>
                <Img src={`/photos/${c.photo}.webp`} alt="" className="aspect-[4/3] w-full rounded-2xl" sizes="(max-width: 640px) 100vw, 320px" />
                <h3 className="mt-3 font-display text-xl font-semibold">{c.name}</h3>
                <p className="text-muted-foreground">{c.blurb}</p>
              </li>
            ))}
          </ul>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
