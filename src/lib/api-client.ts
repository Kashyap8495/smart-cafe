export class ApiError extends Error {
  constructor(
    message: string,
    public code: string,
    public status: number,
    public details?: unknown,
  ) {
    super(message);
  }
}

export async function api<T = void>(path: string, options: { method?: string; body?: unknown; form?: FormData } = {}): Promise<T> {
  const method = options.method ?? (options.body !== undefined || options.form ? 'POST' : 'GET');
  let res: Response;
  try {
    res = await fetch(`/api/v1${path}`, {
      method,
      headers: options.body !== undefined ? { 'content-type': 'application/json' } : undefined,
      body: options.form ?? (options.body !== undefined ? JSON.stringify(options.body) : undefined),
      cache: 'no-store',
    });
  } catch {
    // Never assume a write succeeded when the network failed.
    throw new ApiError('You appear to be offline. Check your connection and try again.', 'OFFLINE', 0);
  }
  const json = (await res.json().catch(() => null)) as { success: boolean; data: T; message: string; errorCode?: string; details?: unknown } | null;
  if (!res.ok || !json?.success) {
    throw new ApiError(json?.message ?? 'Something went wrong. Please try again.', json?.errorCode ?? 'ERROR', res.status, json?.details);
  }
  return json.data;
}

export const qs = (params: Record<string, string | number | boolean | null | undefined>) => {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') s.set(k, String(v));
  const out = s.toString();
  return out ? `?${out}` : '';
};
