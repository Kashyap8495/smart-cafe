'use client';

import Image from 'next/image';
import { motion, useScroll, useTransform } from 'framer-motion';
import { ArrowRight, QrCode } from 'lucide-react';
import { BRAND } from '@/config/brand';
import { PHOTOS } from '@/lib/photos';

const rise = { hidden: { opacity: 0, y: 30 }, show: { opacity: 1, y: 0, transition: { duration: 0.7, ease: [0.22, 1, 0.36, 1] as const } } };
const stagger = { hidden: {}, show: { transition: { staggerChildren: 0.1, delayChildren: 0.15 } } };

/** A real photo in a round frame that springs in and then drifts. */
function Photo({ src, alt, label, className, delay, drift, position = 'center', priority = false }: { priority?: boolean; src: string; alt: string; label: string; className: string; delay: number; drift: number; position?: string }) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.4, rotate: -30 }}
      animate={{ opacity: 1, scale: 1, rotate: 0 }}
      transition={{ type: 'spring', stiffness: 110, damping: 14, delay }}
      className={`absolute ${className}`}
    >
      <motion.div animate={{ y: [0, drift, 0] }} transition={{ duration: 6 + delay, repeat: Infinity, ease: 'easeInOut' }} className="relative size-full">
        <span className="relative block size-full overflow-hidden rounded-full border-[6px] border-[#faf7f2] shadow-[0_24px_44px_rgba(0,0,0,0.55)]">
          <Image src={src} alt={alt} fill sizes="(max-width: 1024px) 60vw, 380px" className="object-cover" style={{ objectPosition: position }} priority={priority} />
        </span>
        <span className="absolute -bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#faf7f2] px-3 py-1 text-xs font-bold text-[#6b4226] shadow-md">{label}</span>
      </motion.div>
    </motion.div>
  );
}

export function Hero({ onScan }: { onScan: () => void }) {
  const { scrollY } = useScroll();
  const sceneY = useTransform(scrollY, [0, 600], [0, 60]);
  const bgY = useTransform(scrollY, [0, 600], [0, 120]);

  return (
    <section className="relative isolate overflow-hidden bg-[#1d1812] flex min-h-svh items-center px-5 pb-32 pt-24 sm:px-8 lg:px-14 text-[#faf7f2]">
      {/* real café photo, slowly drifting, with a dark wash so the text stays readable */}
      <motion.div aria-hidden style={{ y: bgY }} className="absolute inset-x-0 -top-10 -z-20 h-[120%]">
        <Image src="/photos/cafe-interior.webp" alt="" fill priority sizes="100vw" className="scale-110 object-cover object-[50%_65%]" />
      </motion.div>
      <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-r from-[#14100b]/95 via-[#14100b]/80 to-[#14100b]/35" />
      <div aria-hidden className="absolute inset-x-0 bottom-0 -z-10 h-40 bg-gradient-to-t from-[#14100b]/80 to-transparent" />

      <div className="mx-auto grid w-full max-w-[88rem] items-center gap-14 lg:grid-cols-[1fr_1.1fr]">
        <motion.div variants={stagger} initial="hidden" animate="show">
          <motion.p variants={rise} className="mb-5 inline-flex items-center gap-2 rounded-md border border-dashed border-[#e7d3b0]/50 bg-black/30 px-3 py-1.5 font-display text-sm italic text-[#e7d3b0] backdrop-blur">
            <span className="relative flex size-2"><span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400/70" /><span className="relative size-2 rounded-full bg-emerald-400" /></span>
            {BRAND.locality} · Open daily {BRAND.hoursLabel}
          </motion.p>
          <motion.h1 variants={rise} className="font-display text-[clamp(2.5rem,5.2vw,6rem)] font-semibold leading-[1.04]">
            <span className="block whitespace-nowrap">Smoky flavours.</span>
            <span className="block whitespace-nowrap italic text-[#e0a96d]">Four cuisines.</span>
            <span className="block whitespace-nowrap">One table.</span>
          </motion.h1>
          <motion.p variants={rise} className="mt-6 max-w-lg text-lg xl:text-xl text-[#faf7f2]/80">{BRAND.tagline}</motion.p>
          <motion.div variants={rise} className="mt-8 flex flex-wrap items-center gap-3">
            <button type="button" onClick={onScan} className="group inline-flex items-center gap-2 rounded-full bg-[#e0a96d] px-7 py-3.5 font-bold text-[#2b2118] shadow-[0_8px_0_#9a6a3a] transition active:translate-y-1 active:shadow-[0_4px_0_#9a6a3a]">
              <QrCode className="size-5" /> Scan &amp; order <ArrowRight className="size-4 transition group-hover:translate-x-1" />
            </button>
            <a href={BRAND.directionsUrl} target="_blank" rel="noreferrer" className="rounded-full border border-[#faf7f2]/35 px-6 py-3.5 font-semibold backdrop-blur transition hover:bg-white/10">Get directions</a>
          </motion.div>
          <motion.p variants={rise} className="mt-8 text-sm text-[#faf7f2]/60">Dine in · Takeaway · Delivery</motion.p>
        </motion.div>

        {/* floating real food photos */}
        <motion.div style={{ y: sceneY }} className="relative mx-auto aspect-square w-full max-w-[min(44rem,74svh)]">
          <Photo src={PHOTOS.indian} alt="Paneer with butter naan and vegetables" priority label="North Indian" className="left-[8%] top-[14%] size-[56%]" delay={0.2} drift={-8} position="60% 50%" />
          <Photo src={PHOTOS.pizza} alt="Margherita pizza with fresh basil" label="Italian" className="right-[0%] top-[0%] size-[36%]" delay={0.5} drift={10} position="50% 50%" />
          <Photo src={PHOTOS.chinese} alt="Stir-fried noodles with spring onion" label="Chinese" className="bottom-[4%] right-[4%] size-[40%]" delay={0.75} drift={-12} position="50% 50%" />
          <Photo src={PHOTOS.mexican} alt="Tacos, chips, salsa and guacamole" label="Mexican" className="bottom-[0%] left-[4%] size-[32%]" delay={1} drift={9} position="50% 38%" />
        </motion.div>
      </div>

      <svg aria-hidden viewBox="0 0 1440 40" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-6 w-full text-background"><path fill="currentColor" d="M0 40V18l40 8 40-10 40 9 40-12 40 10 40-8 40 11 40-10 40 8 40-9 40 12 40-10 40 8 40-11 40 9 40-8 40 10 40-12 40 9 40-8 40 11 40-10 40 8 40-9 40 12 40-10 40 8 40-11 40 9 40-8 40 10 40-12 40 9 40-8 40 11 40-10 40 8V40Z" /></svg>
    </section>
  );
}
