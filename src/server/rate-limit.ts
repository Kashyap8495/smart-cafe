import { AppError } from '@/lib/errors';

// Per-process fixed window. Put a shared store (e.g. Redis) behind this if you run several app instances.
const buckets = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(key: string, max: number, windowSeconds: number) {
  if (process.env.RATE_LIMIT_DISABLED === 'true' && process.env.APP_ENV !== 'production') return;
  const now = Date.now();
  if (buckets.size > 10_000) for (const [k, v] of buckets) if (v.resetAt < now) buckets.delete(k);
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt < now) {
    buckets.set(key, { count: 1, resetAt: now + windowSeconds * 1000 });
    return;
  }
  if (++bucket.count > max) throw new AppError('Too many attempts. Please wait a moment and try again.', 429, 'RATE_LIMITED');
}
