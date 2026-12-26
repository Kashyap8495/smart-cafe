'use client';

import { Logo } from '@/components/shared/logo';
import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { motion, useMotionValue, useMotionValueEvent, useScroll, useSpring, useTransform, type MotionValue } from 'framer-motion';
import { ArrowRight, Dices, Phone } from 'lucide-react';
import { FoodMark, Img } from '@/components/shared/ui';
import { BRAND, CUISINES } from '@/config/brand';
import { formatMoney } from '@/lib/money';
import { PHOTOS } from '@/lib/photos';
import type { Dish } from '@/modules/menu/public';
import { Reveal } from './reveal';

const GUESTS = ['the friend who is always hungry', 'the family that cannot agree', 'and the one who only wants “a little bite”'];

/** Photos that land on the table as the invitation is read. */
const SNAPS = [
  { photo: '/photos/college-table.webp', note: 'Bring your people', at: 0.3, tilt: -7, from: -1, place: 'left-[3%] top-[var(--near)] lg:left-[6%] lg:top-[14%]' },
  { photo: PHOTOS.chinese, note: 'Wok, still hot', at: 0.45, tilt: 8, from: 1, place: 'right-[3%] top-[var(--near)] lg:right-[6%] lg:top-[18%]' },
  { photo: PHOTOS.indian, note: 'Kulcha, coming', at: 0.6, tilt: -4, from: 1, place: 'bottom-[var(--near)] right-[6%] lg:bottom-[10%] lg:right-[12%]' },
  { photo: PHOTOS.pizza, note: 'Just a little bite', at: 0.68, tilt: 6, from: -1, place: 'bottom-[var(--near)] left-[4%] lg:bottom-[9%] lg:left-[11%]' },
];

/** Fades and lifts its content in over one stretch of the scroll. */
function Appear({ progress, at, className, children }: { progress: MotionValue<number>; at: number; className?: string; children: React.ReactNode }) {
  const opacity = useTransform(progress, [at, at + 0.08], [0, 1]);
  const y = useTransform(progress, [at, at + 0.08], [18, 0]);
  return <motion.div style={{ opacity, y }} className={`motion-reduce:!transform-none motion-reduce:!opacity-100 ${className ?? ''}`}>{children}</motion.div>;
}

function Snap({ snap, progress }: { snap: (typeof SNAPS)[number]; progress: MotionValue<number> }) {
  const range = [snap.at, snap.at + 0.14];
  const x = useTransform(progress, range, [`${snap.from * 60}vw`, '0vw']);
  const rotate = useTransform(progress, range, [snap.tilt + snap.from * 40, snap.tilt]);
  return (
    <motion.figure style={{ x, rotate }} className={`absolute w-[min(36vw,19svh)] max-w-[17rem] sm:w-[29vw] bg-white p-2 pb-1 shadow-[0_24px_40px_rgb(0_0_0/0.5)] sm:p-3 sm:pb-1 lg:w-[19vw] ${snap.place}`}>
      <span className="relative block aspect-[4/3]">
        <Image src={snap.photo} alt="" fill sizes="(max-width: 1024px) 34vw, 272px" className="object-cover" />
      </span>
      <figcaption className="py-1.5 text-center font-display text-xs italic text-[#2b2118] sm:text-base">{snap.note}</figcaption>
    </motion.figure>
  );
}

/** A real invitation: the envelope opens as you scroll, the card is written line by line and the table fills up. */
export function Invitation() {
  const section = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: section, offset: ['start start', 'end end'] });
  const p = useSpring(scrollYProgress, { stiffness: 160, damping: 30 });
  const flap = useTransform(p, [0.02, 0.14], [0, 180]);
  const flapLayer = useTransform(p, (v) => (v > 0.08 ? 0 : 30));
  const envelopeY = useTransform(p, [0.13, 0.24], ['0%', '90%']);
  const envelopeFade = useTransform(p, [0.16, 0.24], [1, 0]);
  const cardScale = useTransform(p, [0.12, 0.26], [0.45, 1]);
  const cardFade = useTransform(p, [0.12, 0.2], [0, 1]);
  const stampScale = useTransform(p, [0.8, 0.86], [3, 1]);
  const stampFade = useTransform(p, [0.8, 0.84], [0, 1]);
  const clickable = useTransform(p, (v) => (v > 0.76 ? 'auto' : 'none'));
  const sealFade = useTransform(p, [0.01, 0.06], [1, 0]);

  return (
    <section ref={section} aria-label="Your invitation" className="relative h-[320svh] bg-[#3a2416] motion-reduce:h-auto">
      <div className="sticky top-0 flex h-svh items-center justify-center overflow-clip bg-[repeating-linear-gradient(92deg,#3a2416_0_90px,#412919_90px_180px,#352014_180px_270px)] px-5 [--near:max(0.5rem,calc(50%_-_17.5rem_-_27vw))] sm:[--near:max(0.5rem,calc(50%_-_20rem_-_22vw))] motion-reduce:static motion-reduce:h-auto motion-reduce:min-h-svh motion-reduce:py-40">
        {/* warm lamp light over the table */}
        <div aria-hidden className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgb(255_200_130/0.22),transparent_55%,rgb(0_0_0/0.55))]" />

        {SNAPS.map((snap) => <div key={snap.note} className="contents motion-reduce:hidden"><Snap snap={snap} progress={p} /></div>)}

        <motion.div style={{ scale: cardScale, opacity: cardFade }} className="relative z-10 w-full max-w-md rounded-md bg-[#fbf5e9] p-2 text-center text-[#2b2118] shadow-[0_30px_60px_rgb(0_0_0/0.55)] motion-reduce:!transform-none motion-reduce:!opacity-100 sm:max-w-lg">
          <div className="rounded border-[3px] border-double border-[#c9974f] px-5 py-6 sm:px-10 sm:py-8 max-lg:[@media(max-height:700px)]:py-3">
            <h2 className="font-display text-3xl font-semibold italic text-[#8a4b1f] sm:text-4xl max-lg:[@media(max-height:700px)]:text-2xl">You are invited</h2>
            <p className="mt-2 text-sm sm:text-base">Come as you are, and bring</p>
            <ul className="mt-3 space-y-2 max-lg:[@media(max-height:700px)]:mt-2 max-lg:[@media(max-height:700px)]:space-y-1">
              {GUESTS.map((guest, i) => (
                <li key={guest}><Appear progress={p} at={0.3 + i * 0.13} className="font-display text-lg font-semibold leading-snug sm:text-2xl max-lg:[@media(max-height:700px)]:text-base">{guest}</Appear></li>
              ))}
            </ul>
            <Appear progress={p} at={0.68}>
              <p className="mx-auto mt-4 max-w-sm border-t border-[#c9974f]/50 pt-4 text-sm sm:text-base max-lg:[@media(max-height:700px)]:mt-2 max-lg:[@media(max-height:700px)]:pt-2 max-lg:[@media(max-height:700px)]:text-xs">We will keep the wok hot, the kulcha coming and your table ready.</p>
            </Appear>
            <Appear progress={p} at={0.76} className="mt-5 max-lg:[@media(max-height:700px)]:mt-3">
              <motion.a href={BRAND.phoneHref} style={{ pointerEvents: clickable }} className="inline-flex items-center gap-2 rounded-full bg-[#8a2f16] px-6 py-3 text-sm font-bold text-[#fbf5e9] max-lg:[@media(max-height:700px)]:py-2 transition hover:brightness-125 motion-reduce:!pointer-events-auto"><Phone className="size-4" /> Say you are coming</motion.a>
              <p className="mt-2 text-xs text-[#6b5a48]">{BRAND.locality} · Every day, {BRAND.hoursLabel}</p>
            </Appear>
          </div>
          <motion.p aria-hidden style={{ scale: stampScale, opacity: stampFade }} className="absolute -right-3 -top-4 -rotate-12 rounded-md border-4 border-[#8a2f16] bg-[#fbf5e9]/90 px-3 py-1 font-display text-lg font-semibold text-[#8a2f16] sm:text-xl max-lg:[@media(max-height:700px)]:-top-7 max-lg:[@media(max-height:700px)]:text-sm">Table ready</motion.p>
        </motion.div>

        {/* the sealed envelope it arrives in */}
        <motion.div aria-hidden style={{ y: envelopeY, opacity: envelopeFade }} className="pointer-events-none absolute z-20 aspect-[8/5] w-[min(86vw,34rem)] [perspective:1200px] motion-reduce:hidden">
          <div className="absolute inset-0 rounded-lg bg-[#c99a66] shadow-[0_30px_60px_rgb(0_0_0/0.5)]" />
          <div className="absolute inset-0 z-10 rounded-lg bg-[#d8ad79] [clip-path:polygon(0_0,50%_55%,100%_0,100%_100%,0_100%)]" />
          <motion.div style={{ rotateX: flap, zIndex: flapLayer }} className="absolute inset-x-0 top-0 h-[62%] origin-top bg-[#b98752] [clip-path:polygon(0_0,100%_0,50%_100%)]" />
          <motion.div style={{ opacity: sealFade }} className="absolute left-1/2 top-[62%] z-40 flex size-24 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full shadow-lg"><Logo size={96} alt="" /></motion.div>
          <p className="absolute inset-x-0 -bottom-12 text-center font-display text-lg italic text-[#f3d3a4]">A letter for you. Scroll to open it.</p>
        </motion.div>
      </div>
    </section>
  );
}

/** Scrolling down slides the dishes sideways while the section stays in place. Without motion it is a normal swipe row. */
export function DishRail({ dishes }: { dishes: Dish[] }) {
  const section = useRef<HTMLElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLUListElement>(null);
  const [distance, setDistance] = useState(0);
  const travel = useMotionValue(0);
  const { scrollYProgress } = useScroll({ target: section, offset: ['start start', 'end end'] });
  const x = useTransform(() => -scrollYProgress.get() * travel.get());

  useEffect(() => {
    const view = viewport.current;
    const list = track.current;
    if (!view || !list) return;
    const measure = () => {
      // short screens and reduced motion keep the ordinary swipe row
      const pin = window.innerHeight >= 600 && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const next = pin ? Math.max(0, list.scrollWidth - view.clientWidth) : 0;
      travel.set(next);
      setDistance(next);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(view);
    observer.observe(list);
    return () => observer.disconnect();
  }, [travel]);

  return (
    <section ref={section} aria-label="Popular dishes" style={distance ? { height: `calc(100svh + ${distance}px)` } : undefined}>
      <div className={distance ? 'sticky top-0 flex h-svh flex-col justify-center overflow-clip' : 'py-16'}>
        <div className="mx-auto mb-8 flex w-full max-w-[88rem] flex-wrap items-end justify-between gap-4 px-5 sm:px-8 lg:px-14">
          <div>
            <h2 className="font-display text-4xl font-semibold sm:text-5xl">Popular right now</h2>
            <p className="mt-2 text-lg text-muted-foreground">Keep scrolling and the plates come to you.</p>
          </div>
          <Link href="/menu" className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 font-semibold text-primary-foreground transition hover:opacity-90">Show all items <ArrowRight className="size-4" /></Link>
        </div>
        <div ref={viewport} className={distance ? '' : 'overflow-x-auto'}>
          <motion.ul ref={track} style={{ x: distance ? x : 0 }} className="flex w-max gap-6 px-5 pb-4 sm:px-8 lg:px-14">
            {dishes.map((d) => (
              <li key={d.id} className="group w-[78vw] max-w-[24rem] shrink-0 overflow-hidden rounded-[2rem] border bg-card shadow-[0_18px_40px_rgb(60_40_20/0.14)]">
                <div className="overflow-hidden">
                  <Img src={d.image} alt="" className="h-[36svh] min-h-44 w-full transition duration-700 group-hover:scale-110" sizes="(max-width: 640px) 80vw, 384px" />
                </div>
                <div className="p-6">
                  <h3 className="flex items-start gap-2 font-display text-2xl font-semibold"><span className="mt-2"><FoodMark type={d.foodType} /></span>{d.name}</h3>
                  {d.description && <p className="mt-2 line-clamp-3 text-muted-foreground">{d.description}</p>}
                  <p className="mt-4 font-display text-xl font-semibold text-[#9a6a3a]">{formatMoney(d.price)}</p>
                </div>
              </li>
            ))}
            <li className="flex w-[70vw] max-w-[20rem] shrink-0 flex-col items-center justify-center gap-4 rounded-[2rem] bg-primary p-8 text-center text-primary-foreground">
              <p className="font-display text-3xl font-semibold">There is a lot more where that came from.</p>
              <Link href="/menu" tabIndex={-1} className="rounded-full bg-[#e0a96d] px-6 py-3 font-bold text-[#2b2118]">Open the full menu</Link>
            </li>
          </motion.ul>
        </div>
      </div>
    </section>
  );
}

const [NORTH, CHINESE, ITALIAN, MEXICAN] = CUISINES;
// the courses in the order you would eat them
const COURSES = [
  { title: 'Walk in', text: 'Leave the traffic on VIP Road behind. Pull up a chair and let the smell from the kitchen do the talking.', photo: '/photos/friends-table.webp', tags: ['Dine in', 'From 5:45 PM'], color: '#2b2118' },
  { title: 'Start from the wok', text: CHINESE.blurb, photo: PHOTOS.chinese, tags: CHINESE.dishes, color: '#263a29' },
  { title: 'Pass the kulcha', text: NORTH.blurb, photo: PHOTOS.indian, tags: NORTH.dishes, color: '#6b2a12' },
  { title: 'One more slice', text: ITALIAN.blurb, photo: PHOTOS.pizza, tags: ITALIAN.dishes, color: '#5c3b12' },
  { title: 'Turn up the heat', text: MEXICAN.blurb, photo: PHOTOS.mexican, tags: MEXICAN.dishes, color: '#4c1d24' },
];
const TURNS = COURSES.length - 1;
const STEP = 360 / COURSES.length;

/** Scroll position to course number, resting on each course before the table turns to the next. */
function settle(progress: number) {
  const at = progress * TURNS;
  const k = Math.floor(at);
  const t = Math.min(1, Math.max(0, (at - k - 0.2) / 0.6));
  return k + t * t * (3 - 2 * t);
}

/** One plate on the table. It travels round with the wheel but stays the right way up, and grows as it arrives in front. */
function Plate({ index, position, onPick }: { index: number; position: MotionValue<number>; onPick: () => void }) {
  const course = COURSES[index];
  const base = index * STEP;
  const upright = useTransform(position, (p) => p * STEP - base);
  const scale = useTransform(position, (p) => 1 + 0.45 * Math.max(0, 1 - Math.abs(p - index)));
  // food shot from above spins like a real plate; the photo of people does not
  const spin = useTransform(position, (p) => (index === 0 ? 0 : (p - index) * 120));
  return (
    <div className="pointer-events-none absolute inset-0" style={{ transform: `rotate(${base}deg)` }}>
      <div className="absolute left-full top-1/2 aspect-square w-[37.5%] -translate-x-1/2 -translate-y-1/2 lg:w-[30%]">
        <motion.div style={{ rotate: upright }} className="size-full">
          {/* the table's front is at the bottom on phones and on the right on wide screens */}
          <div className="size-full -rotate-90 lg:rotate-0">
            <motion.button type="button" onClick={onPick} aria-label={course.title} style={{ scale }} className="pointer-events-auto relative block size-full overflow-hidden rounded-full border-[6px] border-[#faf7f2] shadow-[0_18px_40px_rgb(0_0_0/0.5)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#e0a96d]">
              <motion.span style={{ rotate: spin }} className="absolute inset-0 scale-110">
                <Image src={course.photo} alt="" fill sizes="(max-width: 1024px) 40vw, 440px" className="object-cover" />
              </motion.span>
            </motion.button>
          </div>
        </motion.div>
      </div>
    </div>
  );
}

/** The kitchen order slip: every course the table turns to gets written down. */
function OrderSlip({ active }: { active: number }) {
  return (
    <div aria-hidden className="relative hidden w-72 shrink-0 rotate-2 xl:block min-[1800px]:mr-12 min-[1800px]:w-96 min-[1800px]:text-lg">
      {/* the steel clip it hangs from */}
      <div className="absolute -top-4 left-1/2 z-10 h-7 w-24 -translate-x-1/2 rounded-md bg-gradient-to-b from-[#e9e9e9] to-[#8d8d8d] shadow-md" />
      <div className="bg-[#fbf7ee] px-6 pb-8 pt-7 text-[#2b2118] shadow-[0_30px_60px_rgb(0_0_0/0.45)] [clip-path:polygon(0_0,100%_0,100%_98%,95%_100%,90%_98%,85%_100%,80%_98%,75%_100%,70%_98%,65%_100%,60%_98%,55%_100%,50%_98%,45%_100%,40%_98%,35%_100%,30%_98%,25%_100%,20%_98%,15%_100%,10%_98%,5%_100%,0_98%)]">
        <Logo size={56} alt="" className="mx-auto mb-1" />
        <p className="text-center font-display text-xl font-semibold">{BRAND.name}</p>
        <p className="border-b border-dashed border-[#2b2118]/40 pb-3 text-center text-sm italic text-[#6b5a48]">Your evening, so far</p>
        <ol>
          {COURSES.map((c, i) => (
            <motion.li key={c.title} initial={false} animate={i <= active ? { height: 'auto', opacity: 1 } : { height: 0, opacity: 0 }} transition={{ duration: 0.5 }} className="overflow-hidden">
              <div className="border-b border-dashed border-[#2b2118]/20 py-2.5">
                <p className="flex justify-between gap-2 font-semibold">{c.title}<span className="text-[#8a2f16]">✓</span></p>
                <p className="text-sm text-[#6b5a48]">{c.tags.join(', ')}</p>
              </div>
            </motion.li>
          ))}
        </ol>
        <p className="pt-4 text-center font-display text-lg font-semibold text-[#8a2f16]">{active === TURNS ? 'Now come and eat it' : 'Still cooking…'}</p>
      </div>
    </div>
  );
}

/** The evening as a spinning table: scrolling turns it and brings each course round to you. */
export function Evening() {
  const section = useRef<HTMLElement>(null);
  const [active, setActive] = useState(0);
  const { scrollYProgress } = useScroll({ target: section, offset: ['start start', 'end end'] });
  const target = useTransform(scrollYProgress, settle);
  const position = useSpring(target, { stiffness: 140, damping: 26 });
  const turn = useTransform(position, (p) => -p * STEP);
  const background = useTransform(position, COURSES.map((_, i) => i), COURSES.map((c) => c.color));
  const slide = useTransform(position, [0, TURNS], ['5%', '-70%']);
  useMotionValueEvent(position, 'change', (p) => setActive(Math.min(TURNS, Math.max(0, Math.round(p)))));

  const go = (i: number) => {
    const el = section.current;
    if (!el) return;
    window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY + (i / TURNS) * (el.offsetHeight - window.innerHeight), behavior: 'smooth' });
  };

  return (
    <>
      <section id="cuisines" ref={section} aria-label="An evening with us" className="relative h-[460svh] motion-reduce:hidden">
        <motion.div style={{ backgroundColor: background }} className="sticky top-0 flex h-svh flex-col overflow-clip text-[#faf7f2]">
          <motion.p aria-hidden style={{ x: slide }} className="pointer-events-none absolute bottom-0 left-0 whitespace-nowrap font-display text-[22svh] font-semibold leading-none text-white/[0.06]">
            Walk in · Wok · Kulcha · Pizza · Heat
          </motion.p>
          <h2 className="relative px-5 pt-8 text-center font-display text-2xl italic text-[#e0a96d] sm:text-3xl">An evening at our table</h2>
          <div className="relative flex w-full flex-1 flex-col items-center justify-center gap-4 px-5 [--table:min(94svh,48vw)] lg:flex-row lg:justify-start lg:gap-10 lg:pl-[calc(var(--table)*0.76)] lg:pr-12">
            <div className="relative aspect-square w-[min(112vw,calc(100svh_-_24rem))] shrink-0 max-lg:-mt-[min(12vw,3rem)] lg:absolute lg:left-0 lg:top-1/2 lg:w-[var(--table)] lg:-translate-x-1/2 lg:-translate-y-[55%]">
              <div className="absolute inset-[18%] rotate-90 lg:inset-0 lg:rotate-0">
                {/* the wooden turntable */}
                <motion.div style={{ rotate: turn }} className="absolute inset-0">
                  <div aria-hidden className="absolute inset-0 rounded-full bg-[repeating-radial-gradient(circle,#7a4a24_0_9px,#6b3f1e_9px_18px)] shadow-[0_30px_60px_rgb(0_0_0/0.45),inset_0_0_40px_rgb(0_0_0/0.45)]" />
                  <div aria-hidden className="absolute inset-[30%] rounded-full border border-[#e0a96d]/50" />
                  {COURSES.map((c, i) => <Plate key={c.title} index={i} position={position} onPick={() => go(i)} />)}
                </motion.div>
              </div>
              <div aria-hidden className="pointer-events-none absolute inset-0 flex items-center justify-center font-display text-4xl font-semibold text-[#e0a96d] sm:text-6xl lg:hidden">{active + 1}</div>
            </div>
            <ol className="grid w-full max-w-xl text-center lg:mr-auto lg:text-left min-[1800px]:max-w-3xl">
              {COURSES.map((c, i) => (
                <motion.li key={c.title} aria-hidden={i !== active} initial={false} animate={i === active ? { opacity: 1, y: 0, filter: 'blur(0px)' } : { opacity: 0, y: i < active ? -40 : 40, filter: 'blur(8px)' }} transition={{ duration: 0.45 }} className={`col-start-1 row-start-1 ${i === active ? '' : 'pointer-events-none'}`}>
                  <h3 className="font-display text-4xl font-semibold sm:text-5xl xl:text-6xl min-[1800px]:text-7xl text-balance">{c.title}</h3>
                  <p className="mx-auto mt-3 max-w-md text-[17px] text-[#faf7f2]/85 sm:text-xl lg:mx-0 min-[1800px]:max-w-xl min-[1800px]:text-2xl">{c.text}</p>
                  <ul className="mt-4 flex flex-wrap justify-center gap-2 lg:justify-start">
                    {c.tags.map((t, n) => (
                      <motion.li key={t} initial={false} animate={{ opacity: i === active ? 1 : 0, scale: i === active ? 1 : 0.4 }} transition={{ type: 'spring', stiffness: 300, damping: 18, delay: i === active ? 0.15 + n * 0.08 : 0 }} className="rounded-full border border-white/30 bg-white/10 px-3 py-1 text-sm">{t}</motion.li>
                    ))}
                  </ul>
                </motion.li>
              ))}
            </ol>
            <OrderSlip active={active} />
          </div>
          <p className="relative pb-6 text-center text-sm text-[#faf7f2]/60">{active < TURNS ? 'Scroll to turn the table' : 'Keep scrolling'}</p>
        </motion.div>
      </section>

      {/* with reduced motion the courses are simply listed */}
      <section aria-label="An evening with us" className="mx-auto hidden max-w-6xl px-5 py-20 motion-reduce:block">
        <h2 className="mb-10 text-center font-display text-4xl font-semibold">An evening at our table</h2>
        <ol className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {COURSES.map((c) => (
            <li key={c.title}>
              <Img src={c.photo} alt="" className="aspect-[4/3] w-full rounded-2xl" sizes="(max-width: 640px) 100vw, 360px" />
              <h3 className="mt-3 font-display text-2xl font-semibold">{c.title}</h3>
              <p className="text-muted-foreground">{c.text}</p>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}

const SLICES = ['#263a29', '#e0a96d', '#8a2f16', '#fdfbf6'];
const SPIN_MS = 3200;
/** A point on the wheel: degrees run clockwise from the top. */
const at = (deg: number, r: number) => `${(r * Math.sin((deg * Math.PI) / 180)).toFixed(2)} ${(-r * Math.cos((deg * Math.PI) / 180)).toFixed(2)}`;

/** For the table that cannot decide: spin for a part of the menu and get one dish from it. */
export function Surprise({ sections }: { sections: { name: string; dishes: Dish[] }[] }) {
  const [turn, setTurn] = useState(0);
  const [result, setResult] = useState<{ section: string; dish: Dish } | null>(null);
  const [spinning, setSpinning] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  if (sections.length < 2) return null;
  const slice = 360 / sections.length;
  const shown = result ?? { section: sections[0].name, dish: sections[0].dishes[0] };

  const spin = () => {
    if (spinning) return;
    const w = Math.floor(Math.random() * sections.length);
    const { name, dishes } = sections[w];
    const next = { section: name, dish: dishes[Math.floor(Math.random() * dishes.length)] };
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // five whole turns, then on to where the chosen slice sits under the pointer
    setTurn((t) => t + (still ? 0 : 1800) + ((360 - (w + 0.5) * slice - (t % 360) + 720) % 360));
    if (still) return setResult(next);
    setSpinning(true);
    timer.current = setTimeout(() => {
      setResult(next);
      setSpinning(false);
    }, SPIN_MS);
  };

  return (
    <section className="bg-secondary px-5 py-20 sm:px-8">
      <div className="mx-auto grid max-w-[80rem] items-center gap-10 md:grid-cols-2 lg:grid-cols-[minmax(0,4fr)_minmax(0,6fr)_minmax(0,5fr)]">
        <Reveal from="left" className="text-center md:col-span-2 lg:col-span-1 lg:text-left">
          <h2 className="font-display text-4xl font-semibold sm:text-5xl">Cannot decide?</h2>
          <p className="mt-3 text-lg text-muted-foreground">Spin the wheel and order whatever it lands on.</p>
          <button type="button" onClick={spin} disabled={spinning} className="mt-6 inline-flex items-center gap-2 rounded-full bg-primary px-7 py-3.5 font-bold text-primary-foreground transition hover:-translate-y-0.5 active:translate-y-0 disabled:opacity-70">
            <Dices className={spinning ? 'size-5 animate-spin' : 'size-5'} /> {spinning ? 'Spinning…' : 'Spin the wheel'}
          </button>
        </Reveal>

        <Reveal from="zoom" delay={0.15} className="w-full">
        <div aria-hidden onClick={spin} className="relative mx-auto aspect-square w-full max-w-[28rem] cursor-pointer">
          <span className="absolute -top-2 left-1/2 z-10 h-0 w-0 -translate-x-1/2 border-x-[14px] border-t-[26px] border-x-transparent border-t-[#c2410c] drop-shadow-md" />
          <svg viewBox="-100 -100 200 200" className="size-full drop-shadow-[0_18px_24px_rgb(0_0_0/0.22)]" style={{ transform: `rotate(${turn}deg)`, transition: `transform ${SPIN_MS}ms cubic-bezier(0.12, 0.8, 0.18, 1)` }}>
            {sections.map((s, i) => {
              // the last slice must not share a colour with the first
              const colour = i === sections.length - 1 && i % SLICES.length === 0 ? 1 : i % SLICES.length;
              return (
                <g key={s.name}>
                  <path d={`M0 0 L${at(i * slice, 98)} A98 98 0 0 1 ${at((i + 1) * slice, 98)} Z`} fill={SLICES[colour]} />
                  <text transform={`rotate(${(i + 0.5) * slice - 90})`} x="90" y="2.5" textAnchor="end" fontSize="7.5" fontWeight="700" fill={colour === 0 || colour === 2 ? '#faf7f2' : '#2b2118'}>{s.name}</text>
                </g>
              );
            })}
            <circle r="98" fill="none" stroke="#2b2118" strokeWidth="3" />
          </svg>
          <span className="absolute left-1/2 top-1/2 flex size-20 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-4 border-[#2b2118] bg-[#faf7f2] shadow-lg">
            <Logo variant="mark" size={44} alt="" />
          </span>
        </div>
        </Reveal>

        <Reveal from="right" delay={0.3} className="mx-auto w-full max-w-sm">
        <div aria-live="polite" className="[perspective:900px]">
          <p className="mb-3 text-center font-semibold text-[#8a2f16]">{spinning ? 'Round it goes…' : result ? `It landed on ${shown.section}` : 'Waiting for your spin'}</p>
          <motion.div key={shown.dish.id} initial={{ rotateX: -70, opacity: 0.4 }} animate={{ rotateX: 0, opacity: 1 }} transition={{ duration: 0.45 }} className="overflow-hidden rounded-[2rem] border bg-card shadow-xl">
            <Img src={shown.dish.image} alt="" className="aspect-[4/3] w-full" sizes="(max-width: 768px) 100vw, 384px" />
            <div className="p-5">
              <h3 className="flex items-center gap-2 font-display text-2xl font-semibold"><FoodMark type={shown.dish.foodType} />{shown.dish.name}</h3>
              <p className="mt-1 line-clamp-2 min-h-12 text-muted-foreground">{shown.dish.description}</p>
              <p className="mt-2 font-display text-xl font-semibold text-[#9a6a3a]">{formatMoney(shown.dish.price)}</p>
            </div>
          </motion.div>
        </div>
        </Reveal>
      </div>
    </section>
  );
}

/** The closing invitation: the photo and the big line move at their own pace as you pass. */
export function TableWaiting() {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] });
  const y = useTransform(scrollYProgress, [0, 1], ['-12%', '12%']);
  const x = useTransform(scrollYProgress, [0, 1], ['8%', '-38%']);
  return (
    <section ref={ref} className="relative isolate flex min-h-[80svh] flex-col items-center justify-center overflow-hidden bg-[#14100b] py-24 text-center text-[#faf7f2]">
      <motion.div aria-hidden style={{ y }} className="absolute inset-x-0 -inset-y-[15%] -z-20 motion-reduce:!transform-none">
        <Image src={PHOTOS.indian} alt="" fill sizes="100vw" className="object-cover" />
      </motion.div>
      <div aria-hidden className="absolute inset-0 -z-10 bg-[#14100b]/75" />
      <motion.p aria-hidden style={{ x }} className="self-start whitespace-nowrap font-display text-[16vw] font-semibold leading-none text-[#e0a96d]/35 motion-reduce:!transform-none">
        Come hungry, leave happy
      </motion.p>
      <Reveal className="px-5">
        <h2 className="mt-8 font-display text-4xl font-semibold sm:text-6xl">Your table is waiting</h2>
        <p className="mx-auto mt-4 max-w-xl text-lg text-[#faf7f2]/85">Tonight is a good night for it. Call us, tell us how many, and we will see you at the door.</p>
        <a href={BRAND.phoneHref} className="mt-8 inline-flex items-center gap-2 rounded-full bg-[#e0a96d] px-8 py-4 font-bold text-[#2b2118] transition hover:scale-105"><Phone className="size-5" /> Call {BRAND.phone}</a>
      </Reveal>
    </section>
  );
}
