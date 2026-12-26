import Image from 'next/image';
import { Caveat } from 'next/font/google';
import { Reveal } from './reveal';

const script = Caveat({ subsets: ['latin'], weight: '700' });

/** Photo banner at the top of the inner pages: the photo drifts closer and the bottom edge is torn like a bill. */
export function PageHero({ title, text, photo, note }: { title: string; text: string; photo: string; note: string }) {
  return (
    <section className="relative isolate flex min-h-[22rem] items-center justify-center overflow-hidden bg-[#1d1812] px-5 py-16 text-center text-[#faf7f2] sm:min-h-[26rem]">
      <Image src={photo} alt="" fill priority sizes="100vw" className="-z-20 animate-[drift_18s_ease-in-out_infinite_alternate] object-cover motion-reduce:animate-none" />
      <div aria-hidden className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_center,rgb(20_16_11/0.88),rgb(20_16_11/0.55))]" />
      <Reveal from="zoom">
        <p className={`${script.className} -rotate-3 text-3xl text-[#ffd9a0] sm:text-4xl`}>{note}</p>
        <h1 className="bg-gradient-to-b from-[#fff6d5] via-[#ffc83d] to-[#ff6a00] bg-clip-text pb-2 font-display text-5xl font-bold text-transparent drop-shadow-[0_0_28px_rgb(255_106_0/0.45)] sm:text-7xl">{title}</h1>
        <p className="mx-auto mt-2 max-w-xl text-lg text-[#faf7f2]/85">{text}</p>
      </Reveal>
      <span aria-hidden className="absolute inset-x-0 bottom-0 h-3 bg-background [mask:conic-gradient(from_135deg_at_top,#0000,#000_1deg_89deg,#0000_90deg)_50%/24px_100%]" />
    </section>
  );
}
