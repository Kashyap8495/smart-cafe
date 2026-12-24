/** A cookie-keeping HTTP client, one per actor. */
export interface Result<T = never> {
  status: number;
  success: boolean;
  message: string;
  errorCode?: string;
  data: T;
}

export class Client {
  private jar = new Map<string, string>();
  constructor(readonly base: string) {}

  async raw(path: string, init: RequestInit = {}) {
    const headers = new Headers(init.headers);
    if (this.jar.size) headers.set('cookie', [...this.jar].map(([k, v]) => `${k}=${v}`).join('; '));
    const res = await fetch(`${this.base}${path}`, { ...init, headers, redirect: 'manual' });
    for (const c of res.headers.getSetCookie()) {
      const [pair] = c.split(';');
      const at = pair.indexOf('=');
      const value = pair.slice(at + 1);
      if (value) this.jar.set(pair.slice(0, at), value);
      else this.jar.delete(pair.slice(0, at));
    }
    return res;
  }

  async call<T = Record<string, never>>(method: string, path: string, body?: unknown): Promise<Result<T>> {
    const res = await this.raw(`/api/v1${path}`, {
      method,
      headers: body === undefined ? {} : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, ...((await res.json()) as Omit<Result<T>, 'status'>) };
  }

  /** Like `call`, but fails loudly unless the request succeeded. */
  async ok<T = Record<string, never>>(method: string, path: string, body?: unknown): Promise<T> {
    const r = await this.call<T>(method, path, body);
    if (!r.success) throw new Error(`${method} ${path} -> ${r.status} ${r.errorCode}: ${r.message}`);
    return r.data;
  }
}
