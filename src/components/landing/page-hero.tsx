import Image from 'next/image';

/** Photo banner at the top of the inner pages. */
export function PageHero({ title, text, photo }: { title: string; text: string; photo: string }) {
  return (
    <section className="relative isolate flex min-h-64 items-center overflow-hidden bg-[#1d1812] px-5 py-14 text-[#faf7f2] sm:min-h-80 sm:px-8 lg:px-14">
      <Image src={photo} alt="" fill priority sizes="100vw" className="-z-20 object-cover" />
      <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-r from-[#14100b]/90 via-[#14100b]/70 to-[#14100b]/35" />
      <div className="mx-auto w-full max-w-[88rem]">
        <h1 className="font-display text-4xl font-semibold sm:text-6xl">{title}</h1>
        <p className="mt-3 max-w-xl text-lg text-[#faf7f2]/85">{text}</p>
      </div>
    </section>
  );
}
