'use client';

import { Logo } from '@/components/shared/logo';
import { useEffect, useState } from 'react';
import Image from 'next/image';
import { Caveat } from 'next/font/google';
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from 'framer-motion';
import { BRAND } from '@/config/brand';
import { PHOTOS } from '@/lib/photos';

const SLIDES = ['/photos/cafe-interior.webp', PHOTOS.indian, PHOTOS.pizza, PHOTOS.chinese];
const SLIDE_MS = 1000;
const TEXT_MS = 3500;
const TOTAL_MS = 4000;

const script = Caveat({ subsets: ['latin'], weight: '700' });
const WORDS = BRAND.name.split(' ');
const DISHES = ['Hot wok', 'Fresh kulcha', 'Cheesy pizza'];
// fixed spots, so the server and the browser draw the same sparks
const EMBERS = [8, 17, 24, 33, 41, 47, 55, 62, 69, 76, 84, 92].map((left, i) => ({ left, size: 3 + (i % 3) * 2, delay: (i * 0.37) % 2, time: 2.4 + (i % 4) * 0.5 }));

/** Each letter of the name drops in out of the smoke, then burns. */
const line = { hidden: {}, show: { transition: { staggerChildren: 0.05, delayChildren: 0.6 } }, gone: { transition: { staggerChildren: 0.01 } } };
const letter = {
  hidden: { opacity: 0, y: -60, rotate: -16, scale: 1.7, filter: 'blur(14px)' },
  show: { opacity: 1, y: 0, rotate: 0, scale: 1, filter: 'blur(0px)', transition: { type: 'spring' as const, stiffness: 260, damping: 16, filter: { duration: 0.4, ease: 'easeOut' as const } } },
  gone: { opacity: 0, y: -50, rotate: 10, scale: 1.3, filter: 'blur(12px)', transition: { duration: 0.3 } },
};

/** Lasts until the page is reloaded, so coming back to the homepage from the menu does not replay it. */
let seen = false;

/** Full-screen photo intro shown before the homepage when the website is opened. */
export function Splash() {
  // only when the website is opened on the homepage, never when coming to it from another page
  const [open, setOpen] = useState(() => !seen && (typeof window === 'undefined' || new URL(performance.getEntriesByType('navigation')[0]?.name ?? location.href).pathname === '/'));
  const [text, setText] = useState(true);
  const [slide, setSlide] = useState(0);
  const still = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    const next = setInterval(() => setSlide((s) => Math.min(s + 1, SLIDES.length - 1)), SLIDE_MS);
    const hide = setTimeout(() => setText(false), TEXT_MS);
    const done = setTimeout(() => setOpen(false), TOTAL_MS);
    // Hold the page still without hiding the scrollbar: hiding it would shift the homepage sideways on reveal.
    const hold = (e: Event) => e.preventDefault();
    window.addEventListener('wheel', hold, { passive: false });
    window.addEventListener('touchmove', hold, { passive: false });
    return () => {
      seen = true;
      clearInterval(next);
      clearTimeout(hide);
      clearTimeout(done);
      window.removeEventListener('wheel', hold);
      window.removeEventListener('touchmove', hold);
    };
  }, [open]);

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {open && (
          <motion.div id="splash" exit={still ? { opacity: 0 } : { y: '-105%' }} transition={{ duration: 1.1, ease: [0.76, 0, 0.24, 1] }} className="fixed inset-0 z-[100] overflow-hidden rounded-b-[2rem] bg-[#14100b] text-[#faf7f2] shadow-[0_24px_60px_rgba(0,0,0,0.55)] will-change-transform">
            {/* without JavaScript the intro could never close */}
            <noscript><style>{'#splash{display:none}'}</style></noscript>
            {SLIDES.map((src, i) => (
              <motion.div key={src} aria-hidden initial={false} animate={{ opacity: i === slide ? 1 : 0, scale: i > slide ? 1 : 1.1 }} transition={{ opacity: { duration: 0.4 }, scale: { duration: 1.6, ease: 'linear' } }} className="absolute inset-0">
                <Image src={src} alt="" fill priority sizes="100vw" className="object-cover" />
              </motion.div>
            ))}
            <div aria-hidden className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgb(20_16_11/0.92),rgb(20_16_11/0.66))]" />
            <AnimatePresence>
              {text && (
                <motion.div initial="hidden" animate="show" exit="gone" variants={{ gone: { transition: { when: 'afterChildren' } } }} className="absolute inset-0 flex flex-col items-center justify-center gap-[2.5vh] px-5 text-center">
                  {/* sparks off the grill */}
                  {EMBERS.map((e) => (
                    <span key={e.left} aria-hidden style={{ left: `${e.left}%`, width: e.size, height: e.size, animationDelay: `${e.delay}s`, animationDuration: `${e.time}s` }} className="absolute -bottom-2 animate-[ember_3s_ease-out_infinite] rounded-full bg-[#ffb347] opacity-0 shadow-[0_0_10px_3px_#ff6a00] motion-reduce:hidden" />
                  ))}
                  <motion.div variants={{ hidden: { opacity: 0, scale: 0.3, rotate: -120 }, show: { opacity: 1, scale: 1, rotate: 0, transition: { type: 'spring', stiffness: 140, damping: 14 } }, gone: { opacity: 0, scale: 1.4, transition: { duration: 0.3 } } }}>
                    <Logo variant="full" size={160} className="size-[min(9rem,18vh)] shadow-2xl" />
                  </motion.div>
                  <motion.h2 variants={{ hidden: {}, show: {}, gone: {} }} aria-label={`Welcome to ${BRAND.name}`} className="relative flex flex-col items-center">
                    {/* written across the page, left to right */}
                    <motion.span aria-hidden variants={{ hidden: { clipPath: 'inset(-20% 100% -20% 0)' }, show: { clipPath: 'inset(-20% -5% -20% 0)', transition: { delay: 0.2, duration: 0.7, ease: 'easeInOut' } }, gone: { opacity: 0, transition: { duration: 0.3 } } }} className={`${script.className} -rotate-6 text-[min(12vw,8vh,5rem)] leading-none text-[#ffd9a0]`}>
                      Welcome to
                    </motion.span>
                    <span aria-hidden className="relative">
                      {[20, 50, 80].map((left, i) => (
                        <span key={left} style={{ left: `${left}%`, animationDelay: `${1 + i * 0.5}s` }} className="absolute top-0 -z-10 size-32 -translate-x-1/2 animate-[smoke_3s_ease-out_infinite] rounded-full bg-white/20 opacity-0 blur-2xl motion-reduce:hidden" />
                      ))}
                      <motion.span variants={line} className="flex flex-wrap justify-center gap-x-[0.28em] font-display text-[min(15vw,17vh,10rem)] font-bold leading-[1.05] drop-shadow-[0_0_28px_rgb(255_106_0/0.55)]">
                        {WORDS.map((word, w) => (
                          <span key={w} className="inline-flex whitespace-nowrap">
                            {[...word].map((char, c) => (
                              <motion.span key={c} variants={letter} className="inline-block">
                                <span style={{ animationDelay: `${(c + w * 6) * -0.12}s` }} className="-mb-[0.14em] inline-block pb-[0.14em] animate-[flame_1.6s_ease-in-out_infinite] bg-[linear-gradient(180deg,#fff6d5,#ffc83d_30%,#ff6a00_55%,#d7261e_75%,#ffc83d)] bg-[length:100%_220%] bg-clip-text text-transparent motion-reduce:animate-none">{char}</span>
                              </motion.span>
                            ))}
                          </span>
                        ))}
                      </motion.span>
                    </span>
                    <svg aria-hidden viewBox="0 0 400 30" className="mt-1 w-[min(70vw,30rem)] overflow-visible">
                      <motion.path d="M6 18 C 90 4, 220 30, 330 14 S 385 6, 396 2" fill="none" stroke="#d7261e" strokeWidth="7" strokeLinecap="round" variants={{ hidden: { pathLength: 0, opacity: 0 }, show: { pathLength: 1, opacity: 1, transition: { delay: 1.5, duration: 0.6, ease: 'easeOut' } }, gone: { opacity: 0 } }} />
                    </svg>
                  </motion.h2>
                  <motion.ul variants={{ hidden: {}, show: { transition: { delayChildren: 1.7, staggerChildren: 0.18 } }, gone: {} }} className="flex flex-wrap justify-center gap-3">
                    {DISHES.map((dish) => (
                      <motion.li key={dish} variants={{ hidden: { opacity: 0, scale: 0, y: 20 }, show: { opacity: 1, scale: 1, y: 0, transition: { type: 'spring', stiffness: 300, damping: 15 } }, gone: { opacity: 0, transition: { duration: 0.2 } } }} className="rounded-full border border-[#ffc83d]/50 bg-black/40 px-5 py-2 font-semibold text-[#ffd9a0] sm:text-lg">
                        {dish}
                      </motion.li>
                    ))}
                  </motion.ul>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
}
