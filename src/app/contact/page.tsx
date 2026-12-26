import { Navigation, Phone, UtensilsCrossed } from 'lucide-react';
import Link from 'next/link';
import { PageHero } from '@/components/landing/page-hero';
import { Reveal } from '@/components/landing/reveal';
import { SiteFooter } from '@/components/landing/site-footer';
import { SiteHeader } from '@/components/landing/site-header';
import { Visit } from '@/components/landing/visit';
import { Logo } from '@/components/shared/logo';
import { BRAND } from '@/config/brand';
import { formatMoney } from '@/lib/money';

export const metadata = { title: 'Contact us' };

const WAYS = [
  { icon: Phone, title: 'Call us', text: `Book a table, or order takeaway and delivery on ${BRAND.phone}.`, action: 'Call now', href: BRAND.phoneHref, colour: 'bg-[#263a29] text-[#faf7f2]' },
  { icon: Navigation, title: 'Drop by', text: BRAND.address.join(', '), action: 'Get directions', href: BRAND.directionsUrl, colour: 'bg-[#8a2f16] text-[#faf7f2]' },
  { icon: UtensilsCrossed, title: 'Decide first', text: 'Look through the dishes and prices before you call.', action: 'See the menu', href: '/menu', colour: 'bg-[#e0a96d] text-[#2b2118]' },
];

const QUESTIONS = [
  ['When are you open?', `Every day, ${BRAND.hoursLabel}.`],
  ['Can I take food away, or have it delivered?', `Yes. Call ${BRAND.phone} to order ahead for pickup or delivery.`],
  ['Can I pay by card?', 'Yes, cards are accepted.'],
  ['What does a meal cost?', `About ${formatMoney(BRAND.costForTwo * 100)} for two people.`],
];

export default function ContactPage() {
  return (
    <>
      <SiteHeader />
      <main className="overflow-x-clip">
        <PageHero note="We would love to hear from you" title="Contact us" text="Call us, or drop by. We are on VIP Road in Vesu." photo="/photos/cafe-interior.webp" />

        <ul className="mx-auto grid max-w-[80rem] gap-6 px-5 py-16 sm:px-8 md:grid-cols-3">
          {WAYS.map((w, i) => (
            <li key={w.title}>
              <Reveal delay={i * 0.15} className="h-full">
                <Link href={w.href} target={w.href.startsWith('http') ? '_blank' : undefined} rel="noreferrer" className={`group relative flex h-full min-h-60 flex-col overflow-hidden rounded-[2rem] p-7 shadow-xl md:max-lg:p-5 transition hover:-translate-y-2 ${w.colour}`}>
                  <w.icon aria-hidden className="absolute -right-6 -top-6 size-36 opacity-15 transition duration-500 group-hover:-rotate-12 group-hover:scale-110" />
                  <h2 className="font-display text-3xl font-semibold">{w.title}</h2>
                  <p className="mb-6 mt-3 text-lg opacity-85 md:max-lg:text-base">{w.text}</p>
                  <span className="mt-auto inline-flex w-fit items-center gap-2 rounded-full border border-current px-5 py-2.5 font-bold md:max-lg:w-full md:max-lg:justify-center md:max-lg:whitespace-nowrap md:max-lg:px-2 md:max-lg:text-sm"><w.icon className="size-4" /> {w.action}</span>
                </Link>
              </Reveal>
            </li>
          ))}
        </ul>

        <Visit title="Find us" />

        {/* the usual questions, answered like a chat: nothing to open */}
        <section className="mx-auto max-w-[70rem] px-5 py-20 sm:px-8">
          <Reveal className="text-center">
            <h2 className="font-display text-4xl font-semibold sm:text-5xl">Before you call</h2>
            <p className="mt-2 text-lg text-muted-foreground">Quick answers to save you a call.</p>
          </Reveal>
          <ul className="mt-12 grid gap-x-10 gap-y-10 md:grid-cols-2">
            {QUESTIONS.map(([q, a], i) => (
              <li key={q} className="flex flex-col gap-3">
                <Reveal from="right" delay={(i % 2) * 0.15} className="self-end">
                  <p className="max-w-sm rounded-3xl rounded-br-md bg-primary px-5 py-3 font-semibold text-primary-foreground shadow-md">{q}</p>
                </Reveal>
                <Reveal from="left" delay={0.3 + (i % 2) * 0.15} className="flex items-end gap-3">
                  <Logo variant="full" size={44} alt={BRAND.name} className="size-11 shrink-0" />
                  <p className="max-w-sm rounded-3xl rounded-bl-md border bg-card px-5 py-3 text-lg shadow-md">{a}</p>
                </Reveal>
              </li>
            ))}
          </ul>
          <Reveal from="zoom" className="mt-12 text-center">
            <a href={BRAND.phoneHref} className="inline-flex items-center gap-2 rounded-full bg-[#e0a96d] px-7 py-3.5 font-bold text-[#2b2118] transition hover:scale-105"><Phone className="size-5" /> Ask us anything else</a>
          </Reveal>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
