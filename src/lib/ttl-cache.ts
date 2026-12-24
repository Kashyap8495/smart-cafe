/**
 * Tiny per-instance cache for data that is identical for every visitor (cafe details, the public menu).
 * Concurrent callers share one in-flight load, so a burst of guests costs one database round trip, not hundreds.
 * Entries expire quickly, and `invalidate` clears them as soon as staff change something on this instance.
 */
const store = new Map<string, { at: number; value: Promise<unknown> }>();

export function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const hit = store.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.value as Promise<T>;
  const value = load().catch((error) => {
    store.delete(key); // never keep a failure
    throw error;
  });
  store.set(key, { at: Date.now(), value });
  return value;
}

export function invalidate(prefix = ''): void {
  for (const key of store.keys()) if (key.startsWith(prefix)) store.delete(key);
}
