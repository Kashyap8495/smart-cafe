'use client';

import Image from 'next/image';
import { MotionConfig, motion } from 'framer-motion';
import { Check, Plus } from 'lucide-react';
import { BRAND } from '@/config/brand';
import { PHOTOS } from '@/lib/photos';
import { Reveal } from './reveal';

const loop = (duration: number, delay = 0) => ({ duration, delay, repeat: Infinity, repeatDelay: 0.6, ease: 'easeInOut' as const });

/** A drawn phone to hold each step's screen. */
function Phone({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative h-72 w-40 overflow-hidden rounded-[2rem] border-[7px] border-[#14100b] bg-[#faf7f2] text-left text-[#2b2118] shadow-[0_24px_40px_rgb(0_0_0/0.45)]">
      <span className="absolute left-1/2 top-1.5 z-10 h-3.5 w-14 -translate-x-1/2 rounded-full bg-[#14100b]" />
      {children}
    </div>
  );
}

// a picture of a QR code, not a working one
const QR = Array.from({ length: 81 }, (_, i) => {
  const [x, y] = [i % 9, Math.floor(i / 9)];
  const corner = (x < 3 || x > 5) && (y < 3 || y > 5) && !(x > 5 && y > 5);
  return corner ? !(x % 6 === 1 && y % 6 === 1) : (i * 7 + x * y) % 3 === 0;
});

function ScanScene() {
  return (
    <>
      {/* the stand on the table */}
      <div className="absolute bottom-8 left-[8%] w-28 -rotate-3 rounded-xl bg-[#faf7f2] p-3 text-center text-[#2b2118] shadow-xl">
        <div className="grid grid-cols-9 gap-px">{QR.map((on, i) => <span key={i} className={on ? 'aspect-square bg-[#2b2118]' : 'aspect-square'} />)}</div>
        <p className="mt-1.5 text-xs font-bold">Table 4</p>
      </div>
      <motion.div className="absolute right-[8%] top-6" animate={{ x: [20, -14, -14, 20], y: [-6, 14, 14, -6], rotate: [12, 4, 4, 12] }} transition={loop(4)}>
        <Phone>
          <div className="flex h-full flex-col items-center justify-center gap-3 bg-[#2b2118] text-center text-[#faf7f2]">
            <div className="relative size-24 overflow-hidden rounded-lg border-2 border-dashed border-[#e0a96d]">
              <div className="grid grid-cols-9 gap-px p-2 opacity-80">{QR.map((on, i) => <span key={i} className={on ? 'aspect-square bg-[#faf7f2]' : 'aspect-square'} />)}</div>
              <motion.span className="absolute inset-x-0 h-0.5 bg-emerald-400 shadow-[0_0_12px_4px_rgb(52_211_153/0.7)]" animate={{ top: ['4%', '94%', '4%'] }} transition={loop(1.8)} />
            </div>
            <p className="text-xs">Point at the code</p>
          </div>
        </Phone>
      </motion.div>
    </>
  );
}

const PICKS = [
  { name: 'Hakka noodles', photo: PHOTOS.chinese },
  { name: 'Paneer tikka', photo: PHOTOS.indian },
  { name: 'Margherita', photo: PHOTOS.pizza },
];

function OrderScene() {
  return (
    <div className="flex h-full items-center justify-center">
      <Phone>
        <div className="flex h-full flex-col px-2 pb-2 pt-7">
          <p className="mb-1.5 font-display text-sm font-semibold">Menu · Table 4</p>
          <ul className="space-y-1.5">
            {PICKS.map((d, i) => (
              <li key={d.name} className="flex items-center gap-1.5 rounded-lg bg-white p-1 shadow-sm">
                <span className="relative size-10 shrink-0 overflow-hidden rounded-md"><Image src={d.photo} alt="" fill sizes="40px" className="object-cover" /></span>
                <span className="flex-1 text-[11px] font-semibold leading-tight">{d.name}</span>
                <motion.span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[#263a29] text-white" animate={{ scale: [1, 1, 1.6, 1], backgroundColor: ['#263a29', '#263a29', '#c2410c', '#263a29'] }} transition={loop(3.2, i * 0.5)}><Plus className="size-3" /></motion.span>
              </li>
            ))}
          </ul>
          <motion.p className="mt-auto rounded-full bg-[#e0a96d] py-2 text-center text-xs font-bold" animate={{ y: [40, 0, 0, 0], opacity: [0, 1, 1, 1] }} transition={loop(3.2, 0.8)}>Place order · 3 items</motion.p>
        </div>
      </Phone>
    </div>
  );
}

function PayScene() {
  return (
    <div className="flex h-full items-center justify-center">
      <Phone>
        <div className="flex h-full flex-col items-center px-3 pb-3 pt-8 text-center">
          <motion.span className="flex size-14 items-center justify-center rounded-full bg-emerald-600 text-white" animate={{ scale: [0, 1.2, 1, 1] }} transition={loop(3.4)}><Check className="size-8" strokeWidth={3} /></motion.span>
          <p className="mt-2 font-display text-base font-semibold">All done!</p>
          <ul className="mt-2 w-full space-y-1 border-y border-dashed border-[#2b2118]/30 py-2 text-left text-[11px]">
            {PICKS.map((d) => <li key={d.name} className="flex justify-between"><span>{d.name}</span><span>× 1</span></li>)}
          </ul>
          <div className="mt-auto grid w-full grid-cols-2 gap-1.5 text-xs font-bold">
            <span className="rounded-full bg-[#263a29] py-2 text-white">Cash</span>
            <span className="rounded-full border border-[#263a29] py-2">Card</span>
          </div>
        </div>
      </Phone>
      {/* coins drop as the bill is settled */}
      {[0, 1, 2].map((i) => (
        <motion.span key={i} className="absolute flex size-8 items-center justify-center rounded-full bg-gradient-to-br from-[#ffe29a] to-[#c9892f] text-sm font-bold text-[#5c3b12] shadow-lg" style={{ left: `${[12, 80, 18][i]}%` }} animate={{ top: ['-10%', '78%'], opacity: [0, 1, 0], rotate: 360 }} transition={loop(2.6, i * 0.6)}>₹</motion.span>
      ))}
    </div>
  );
}

const STEPS = [
  { Scene: ScanScene, title: 'Scan the code', text: 'Sit down and point your phone camera at the code on your table.' },
  { Scene: OrderScene, title: 'Tap your dishes', text: 'The menu opens on your phone. Add what you like. No app to download.' },
  { Scene: PayScene, title: 'Eat, then pay', text: 'The kitchen starts right away. Settle the bill at your table when you are done.' },
];

export function HowItWorks() {
  return (
    <section aria-labelledby="how" className="bg-white px-5 py-24 text-[#2b2118] sm:px-8 lg:px-14">
      <MotionConfig reducedMotion="user">
        <div className="mx-auto max-w-6xl">
          <Reveal className="text-center">
            <h2 id="how" className="font-display text-4xl font-semibold sm:text-6xl">Hungry? Three taps away.</h2>
            <p className="mt-3 text-lg text-[#6b5a48]">No waiting to catch a waiter’s eye. This is how ordering works at {BRAND.name}.</p>
          </Reveal>
          <ol className="mt-14 grid gap-14 md:grid-cols-3 md:gap-6">
            {STEPS.map((s, i) => (
              <li key={s.title} className="relative text-center">
                <Reveal delay={i * 0.2}>
                  <div aria-hidden className="relative mx-auto h-80 w-full max-w-xs overflow-hidden rounded-[2.5rem] bg-[radial-gradient(circle_at_50%_35%,#fbf3e6,#f0e2cc_75%)]">
                    <s.Scene />
                  </div>
                  <span aria-hidden className="relative mx-auto -mt-6 flex size-12 items-center justify-center rounded-full bg-[#e0a96d] font-display text-xl font-bold text-[#2b2118] ring-4 ring-white">{i + 1}</span>
                  <h3 className="mt-4 font-display text-2xl font-semibold">{s.title}</h3>
                  <p className="mx-auto mt-2 max-w-xs text-[#6b5a48]">{s.text}</p>
                </Reveal>
                {/* the dotted path to the next step */}
                {i < STEPS.length - 1 && <span aria-hidden className="absolute -right-10 top-40 hidden w-14 border-t-4 border-dotted border-[#e0a96d] md:block" />}
              </li>
            ))}
          </ol>
        </div>
      </MotionConfig>
    </section>
  );
}
