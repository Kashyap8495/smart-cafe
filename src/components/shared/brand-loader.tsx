import { BRAND } from '@/config/brand';
import { cn } from '@/lib/utils';

/**
 * The Smokey Chilly loading screen. Pure CSS (no client JS), so it paints the instant a page starts loading.
 * `fullscreen` covers the viewport; otherwise it fills the space it is placed in (inside dashboards).
 */
export function BrandLoader({ fullscreen = true, label = 'Firing up the kitchen' }: { fullscreen?: boolean; label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn('flex flex-col items-center justify-center gap-6 bg-[#14100b] px-6 text-center text-[#faf7f2]', fullscreen ? 'fixed inset-0 z-50' : 'min-h-[60vh] w-full rounded-2xl')}
    >
      <div className="relative flex size-28 items-center justify-center">
        <span className="absolute inset-0 animate-spin rounded-full border-[3px] border-[#e0a96d]/20 border-t-[#e0a96d] [animation-duration:1.1s]" />
        <span className="absolute inset-3 animate-spin rounded-full border-2 border-[#faf7f2]/10 border-b-[#faf7f2]/60 [animation-direction:reverse] [animation-duration:1.8s]" />
        <span className="font-display text-3xl font-semibold text-[#e0a96d]">SC</span>
        {/* rising smoke */}
        <span aria-hidden className="loader-smoke absolute -top-9 left-[38%] h-9 w-1.5 rounded-full bg-[#faf7f2]/40" />
        <span aria-hidden className="loader-smoke absolute -top-9 left-[56%] h-9 w-1.5 rounded-full bg-[#faf7f2]/30 [animation-delay:0.7s]" />
      </div>
      <div>
        <p className="font-display text-2xl font-semibold tracking-tight">{BRAND.name}</p>
        <p className="mt-1 flex items-center justify-center gap-1 text-sm text-[#faf7f2]/65">
          {label}
          <span className="inline-flex gap-0.5" aria-hidden>
            <span className="size-1 animate-bounce rounded-full bg-[#e0a96d]" />
            <span className="size-1 animate-bounce rounded-full bg-[#e0a96d] [animation-delay:0.15s]" />
            <span className="size-1 animate-bounce rounded-full bg-[#e0a96d] [animation-delay:0.3s]" />
          </span>
        </p>
      </div>
    </div>
  );
}

/** Small inline version for panels and lists. */
export function BrandSpinner({ className }: { className?: string }) {
  return (
    <div role="status" aria-label="Loading" className={cn('flex items-center justify-center gap-3 py-10 text-sm text-muted-foreground', className)}>
      <span className="size-6 animate-spin rounded-full border-2 border-primary/20 border-t-primary" />
      Loading…
    </div>
  );
}
