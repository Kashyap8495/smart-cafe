'use client';

/** Small building blocks shared by every surface. */
import Image from 'next/image';
import { useCallback, useState } from 'react';
import { AlertTriangle, Inbox, Loader2 } from 'lucide-react';
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { STATUS_LABEL } from '@/lib/status';
import { cn } from '@/lib/utils';

export function Img({ src, alt, className, sizes = '200px', priority }: { src: string | null | undefined; alt: string; className?: string; sizes?: string; priority?: boolean }) {
  const [failed, setFailed] = useState<string | null>(null);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const bad = !src || failed === src;
  const current = bad ? '/demo/fallback.svg' : src;
  const loaded = loadedSrc === current;
  // A cached or server-rendered image can finish loading before React attaches onLoad, so check on mount too.
  const ref = useCallback((el: HTMLImageElement | null) => { if (el?.complete && el.naturalWidth > 0) setLoadedSrc(current); }, [current]);
  return (
    <span className={cn('relative block overflow-hidden bg-muted', className)}>
      <Image
        ref={ref}
        src={current}
        alt={alt}
        fill
        sizes={sizes}
        priority={priority}
        unoptimized={bad || src?.startsWith('https://')}
        className={cn('object-cover transition-opacity duration-500', loaded ? 'opacity-100' : 'opacity-0')}
        onLoad={() => setLoadedSrc(current)}
        onError={() => setFailed(src ?? null)}
      />
      {!loaded && <span aria-hidden className="shimmer absolute inset-0" />}
    </span>
  );
}

const TONE: Record<string, string> = {
  placed: 'bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200',
  accepted: 'bg-indigo-100 text-indigo-900 dark:bg-indigo-950 dark:text-indigo-200',
  preparing: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200',
  partially_ready: 'bg-lime-100 text-lime-900 dark:bg-lime-950 dark:text-lime-200',
  ready: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200',
  rejected: 'bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-200',
  cancelled: 'bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-200',
  failed: 'bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-200',
  pending: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200',
  payment_pending: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200',
  occupied: 'bg-orange-100 text-orange-900 dark:bg-orange-950 dark:text-orange-200',
  available: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200',
  successful: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200',
  paid: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200',
  cleaning: 'bg-cyan-100 text-cyan-900 dark:bg-cyan-950 dark:text-cyan-200',
};

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  return <span className={cn('inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold', TONE[status] ?? 'bg-muted text-muted-foreground', className)}>{STATUS_LABEL[status] ?? status}</span>;
}

export function FoodMark({ type }: { type: string }) {
  const color = type === 'veg' ? 'border-green-700 text-green-700' : type === 'egg' ? 'border-amber-600 text-amber-600' : 'border-red-700 text-red-700';
  const label = type === 'veg' ? 'Vegetarian' : type === 'egg' ? 'Contains egg' : 'Non-vegetarian';
  return (
    <span role="img" aria-label={label} title={label} className={cn('inline-flex size-4 shrink-0 items-center justify-center rounded-[3px] border-[1.5px] bg-card', color)}>
      {type === 'non_veg' ? <span className="border-x-4 border-b-[7px] border-x-transparent border-b-current" /> : <span className="size-2 rounded-full bg-current" />}
    </span>
  );
}

export function Empty({ title, hint, action, icon: Icon = Inbox }: { title: string; hint?: string; action?: React.ReactNode; icon?: React.ElementType }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
      <Icon className="size-9 text-muted-foreground/60" aria-hidden />
      <p className="font-semibold">{title}</p>
      {hint && <p className="max-w-sm text-sm text-muted-foreground">{hint}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ error, retry }: { error: unknown; retry?: () => void }) {
  return <Empty icon={AlertTriangle} title="Could not load this" hint={(error as Error)?.message} action={retry && <Button variant="outline" onClick={retry}>Try again</Button>} />;
}

export function Loading({ rows = 4, className }: { rows?: number; className?: string }) {
  return (
    <div className={cn('space-y-3 p-4', className)} aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-14 w-full" />
      ))}
    </div>
  );
}

export function Busy({ busy, children, ...props }: React.ComponentProps<typeof Button> & { busy?: boolean }) {
  return (
    <Button {...props} disabled={busy || props.disabled}>
      {busy && <Loader2 className="size-4 animate-spin" />}
      {children}
    </Button>
  );
}

/** Confirmation for destructive or hard-to-undo actions, optionally collecting a reason. */
export function Confirm({ trigger, title, description, confirmLabel = 'Confirm', destructive, reason, onConfirm }: { trigger: React.ReactNode; title: string; description?: string; confirmLabel?: string; destructive?: boolean; reason?: string; onConfirm: (reason: string) => unknown }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  return (
    <AlertDialog open={open} onOpenChange={(v) => { setOpen(v); setText(''); }}>
      <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description ?? 'This action will be recorded in the activity log.'}</AlertDialogDescription>
        </AlertDialogHeader>
        {reason && (
          <label className="grid gap-1.5 text-sm font-medium">
            {reason}
            <input autoFocus className="h-10 rounded-md border border-input bg-background px-3 font-normal" value={text} onChange={(e) => setText(e.target.value)} maxLength={200} />
          </label>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel>Go back</AlertDialogCancel>
          <Button variant={destructive ? 'destructive' : 'default'} disabled={!!reason && text.trim().length < 3} onClick={() => { setOpen(false); void onConfirm(text.trim()); }}>
            {confirmLabel}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function NativeSelect({ className, ...props }: React.ComponentProps<'select'>) {
  return <select {...props} className={cn('h-10 rounded-md border border-input bg-card px-3 text-sm text-foreground disabled:opacity-50', className)} />;
}

export function Field({ label, error, hint, children, className }: { label: string; error?: string; hint?: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={cn('grid content-start gap-1.5 text-sm font-medium', className)}>
      {label}
      {children}
      {hint && !error && <span className="text-xs font-normal text-muted-foreground">{hint}</span>}
      {error && <span role="alert" className="text-xs font-normal text-destructive">{error}</span>}
    </label>
  );
}
