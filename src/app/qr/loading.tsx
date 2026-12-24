/** Shown while /qr loads the tables and draws the codes. Mirrors the real layout so nothing jumps. */
export default function QrLoading() {
  return (
    <main className="mx-auto max-w-[88rem] px-5 py-8" aria-busy="true" aria-label="Loading table QR codes">
      <div className="mb-8 flex items-center justify-between">
        <span className="shimmer h-5 w-16 rounded-full" />
        <span className="shimmer h-9 w-24 rounded-full" />
      </div>
      <div className="mb-8 space-y-3">
        <span className="shimmer block h-4 w-32 rounded-full" />
        <span className="shimmer block h-10 w-72 max-w-full rounded-xl" />
        <span className="shimmer block h-4 w-full max-w-xl rounded-full" />
      </div>
      <ul className="grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <li key={i} className="flex flex-col items-center gap-3 rounded-2xl border bg-card p-4" style={{ animationDelay: `${i * 80}ms` }}>
            <span className="shimmer aspect-square w-full max-w-44 rounded-lg" style={{ animationDelay: `${i * 120}ms` }} />
            <span className="shimmer h-6 w-24 rounded-full" />
            <span className="shimmer h-3 w-32 rounded-full" />
          </li>
        ))}
      </ul>
      <p className="mt-8 text-center text-sm text-muted-foreground">Getting your table codes ready…</p>
    </main>
  );
}
