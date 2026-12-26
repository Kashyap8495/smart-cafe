'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import jsQR from 'jsqr';
import { Camera, CheckCircle2, ImageUp, RefreshCw, X } from 'lucide-react';
import { BRAND } from '@/config/brand';

/** Minimal typing for the browser's built-in QR detector (Chrome, Edge, Android). Safari falls back to jsQR. */
interface Detector {
  detect(source: CanvasImageSource): Promise<{ rawValue: string }[]>;
}
declare global {
  interface Window {
    BarcodeDetector?: new (options: { formats: string[] }) => Detector;
  }
}

/** Only our own table links are accepted, and we always navigate on our own origin. */
function tablePath(raw: string): string | null {
  try {
    const url = new URL(raw, window.location.origin);
    return /^\/menu\/table\/[A-Za-z0-9_-]{8,}$/.test(url.pathname) ? url.pathname : null;
  } catch {
    return null;
  }
}

type State = 'starting' | 'scanning' | 'found' | 'denied' | 'unavailable';

/** Mounted only while open, so every opening starts from a clean state. */
export function QrScanner({
  open,
  picked,
  onClose,
}: {
  open: boolean;
  picked?: string;
  onClose: () => void;
}) {
  return <AnimatePresence>{open && <ScannerPanel picked={picked} onClose={onClose} />}</AnimatePresence>;
}

function ScannerPanel({ picked, onClose }: { picked?: string; onClose: () => void }) {
  const router = useRouter();
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const done = useRef(false);
  const [state, setState] = useState<State>('starting');
  const [hint, setHint] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  const stop = useCallback(() => {
    clearTimeout(timer.current);
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  }, []);

  const accept = useCallback(
    (raw: string) => {
      const path = tablePath(raw);
      if (!path) {
        setHint('That QR code is not a table code for this restaurant. Try the one on your table.');
        return false;
      }
      if (done.current) return true;
      done.current = true;
      stop();
      setState('found');
      navigator.vibrate?.(60);
      setTimeout(() => router.push(path), 600);
      return true;
    },
    [router, stop],
  );

  // Camera + decode loop.
  useEffect(() => {
    let cancelled = false;

    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) return setState('unavailable');
      try {
        const media = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        if (cancelled) return media.getTracks().forEach((t) => t.stop());
        stream.current = media;
        const el = video.current!;
        el.srcObject = media;
        await el.play();
        setState('scanning');

        const detector = window.BarcodeDetector ? new window.BarcodeDetector({ formats: ['qr_code'] }) : null;
        const ctx = canvas.current!.getContext('2d', { willReadFrequently: true })!;
        const tick = async () => {
          if (cancelled || done.current) return;
          if (el.readyState >= 2 && el.videoWidth) {
            try {
              let value: string | undefined;
              if (detector) {
                value = (await detector.detect(el))[0]?.rawValue;
              } else {
                const scale = Math.min(1, 640 / el.videoWidth);
                canvas.current!.width = Math.round(el.videoWidth * scale);
                canvas.current!.height = Math.round(el.videoHeight * scale);
                ctx.drawImage(el, 0, 0, canvas.current!.width, canvas.current!.height);
                const img = ctx.getImageData(0, 0, canvas.current!.width, canvas.current!.height);
                value = jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' })?.data;
              }
              if (value) accept(value);
            } catch {
              /* a bad frame is not fatal; try the next one */
            }
          }
          timer.current = setTimeout(tick, 150);
        };
        tick();
      } catch (e) {
        setState(
          e instanceof DOMException && (e.name === 'NotAllowedError' || e.name === 'SecurityError')
            ? 'denied'
            : 'unavailable',
        );
      }
    })();

    return () => {
      cancelled = true;
      stop();
    };
  }, [attempt, accept, stop]);

  // Esc closes, and the page behind does not scroll.
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', key);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', key);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  /** For desktops without a camera, or guests who would rather use a screenshot or photo of the code. */
  async function fromPhoto(file: File | undefined) {
    if (!file) return;
    try {
      const bmp = await createImageBitmap(file);
      const c = document.createElement('canvas');
      c.width = bmp.width;
      c.height = bmp.height;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(bmp, 0, 0);
      const img = ctx.getImageData(0, 0, c.width, c.height);
      const code = jsQR(img.data, img.width, img.height);
      if (code) accept(code.data);
      else setHint('We could not find a QR code in that photo. Try a clearer one.');
    } catch {
      setHint('We could not read that image.');
    }
  }

  const blocked = state === 'denied' || state === 'unavailable';

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label="Scan your table QR code"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[60] flex flex-col bg-[#0d0a07] text-[#faf7f2]"
    >
      <video
        ref={video}
        playsInline
        muted
        className={`absolute inset-0 size-full object-cover transition-opacity duration-500 ${state === 'scanning' || state === 'found' ? 'opacity-100' : 'opacity-0'}`}
      />
      <canvas ref={canvas} className="hidden" />
      <div
        aria-hidden
        className="absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_30%,rgba(13,10,7,0.78)_75%)]"
      />

      <header className="relative z-10 flex items-center justify-between p-5">
        <span className="font-display text-lg font-semibold">{BRAND.name}</span>
        <button
          onClick={onClose}
          aria-label="Close scanner"
          className="flex size-10 items-center justify-center rounded-full bg-white/10 backdrop-blur transition hover:bg-white/20"
        >
          <X className="size-5" />
        </button>
      </header>

      <div className="relative z-10 flex flex-1 flex-col items-center justify-center gap-6 px-6 text-center">
        {!blocked && (
          <>
            <div>
              <h2 className="font-display text-3xl font-semibold">Scan your table&apos;s QR</h2>
              <p className="mt-1 text-[#faf7f2]/75">
                {picked ? (
                  <>
                    Looking for <strong className="text-[#e0a96d]">{picked}</strong>? Scan the code on your
                    table to see it on the menu.
                  </>
                ) : (
                  'Point your camera at the code on your table.'
                )}
              </p>
            </div>

            <div className="relative size-64 sm:size-72">
              {[
                ['left-0 top-0 border-l-4 border-t-4 rounded-tl-2xl'],
                ['right-0 top-0 border-r-4 border-t-4 rounded-tr-2xl'],
                ['left-0 bottom-0 border-l-4 border-b-4 rounded-bl-2xl'],
                ['right-0 bottom-0 border-r-4 border-b-4 rounded-br-2xl'],
              ].map(([c]) => (
                <span
                  key={c}
                  className={`absolute size-10 ${c} ${state === 'found' ? 'border-emerald-400' : 'border-[#e0a96d]'} transition-colors`}
                />
              ))}
              {state === 'scanning' && (
                <motion.span
                  className="absolute inset-x-3 h-0.5 rounded-full bg-[#e0a96d] shadow-[0_0_14px_3px_rgba(224,169,109,0.7)]"
                  animate={{ top: ['6%', '94%', '6%'] }}
                  transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
                />
              )}
              {state === 'starting' && (
                <span className="absolute inset-0 flex items-center justify-center text-sm text-[#faf7f2]/70">
                  <Camera className="mr-2 size-4 animate-pulse" /> Starting camera…
                </span>
              )}
              {state === 'found' && (
                <motion.span
                  initial={{ scale: 0.5, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  className="absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-2xl bg-emerald-950/70 backdrop-blur-sm"
                >
                  <CheckCircle2 className="size-14 text-emerald-400" />
                  <span className="font-semibold">Got it! Opening your menu…</span>
                </motion.span>
              )}
            </div>
            {hint && (
              <p
                role="alert"
                className="max-w-sm rounded-xl bg-amber-500/15 px-4 py-2 text-sm text-amber-200"
              >
                {hint}
              </p>
            )}
          </>
        )}

        {blocked && (
          <div className="max-w-sm space-y-4">
            <span className="mx-auto flex size-16 items-center justify-center rounded-full bg-white/10">
              <Camera className="size-7" />
            </span>
            <h2 className="font-display text-2xl font-semibold">
              {state === 'denied' ? 'Camera access is off' : 'No camera found'}
            </h2>
            <p className="text-[#faf7f2]/75">
              {state === 'denied'
                ? 'Allow camera access in your browser, then try again. Or upload a photo of the QR code instead.'
                : 'We could not start a camera on this device. You can upload a photo or screenshot of the QR code instead.'}
            </p>
            {hint && (
              <p role="alert" className="rounded-xl bg-amber-500/15 px-4 py-2 text-sm text-amber-200">
                {hint}
              </p>
            )}
            {state === 'denied' && (
              <button
                onClick={() => {
                  done.current = false;
                  setState('starting');
                  setHint(null);
                  setAttempt((n) => n + 1);
                }}
                className="inline-flex items-center gap-2 rounded-full border border-white/30 px-5 py-2.5 font-semibold hover:bg-white/10"
              >
                <RefreshCw className="size-4" /> Try again
              </button>
            )}
          </div>
        )}
      </div>

      <footer className="relative z-10 flex flex-col items-center gap-3 p-6 pb-8">
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-white/10 px-5 py-2.5 text-sm font-semibold backdrop-blur transition hover:bg-white/20">
          <ImageUp className="size-4" /> Upload a photo of the QR
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(e) => {
              void fromPhoto(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </label>
        <p className="text-xs text-[#faf7f2]/50">
          Your camera is only used to read the code. Nothing is recorded.
        </p>
      </footer>
    </motion.div>
  );
}
