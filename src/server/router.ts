import { randomUUID } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { UniqueConstraintError, ForeignKeyConstraintError } from 'sequelize';
import { z, ZodError } from 'zod';
import type { Permission } from '@/constants/permissions';
import { env } from '@/config/env';
import { AppError, forbidden, unauthorized } from '@/lib/errors';
import { getGuest, getStaff, can, type Guest, type StaffUser } from './auth';
import { rateLimit } from './rate-limit';

type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
type Auth = 'public' | 'guest' | 'staff';

export interface Context<B, Q, A extends Auth> {
  req: NextRequest;
  params: Record<string, string>;
  body: B;
  query: Q;
  ip: string;
  user: A extends 'staff' ? StaffUser : null;
  guest: A extends 'guest' ? Guest : null;
}

export interface Route {
  method: Method;
  path: string;
  summary: string;
  auth: Auth;
  /** Any one of these grants access. */
  permission?: Permission[];
  body?: z.ZodType;
  query?: z.ZodType;
  limit?: [max: number, windowSeconds: number];
  /** Webhooks are authenticated by signature, not by browser origin. */
  external?: boolean;
  /** Lets revoked guest sessions through (receipt and feedback after the table is closed). */
  allowRevokedGuest?: boolean;
  handler: (ctx: Context<never, never, never>) => Promise<unknown>;
}

interface Options<B extends z.ZodType, Q extends z.ZodType, A extends Auth> {
  summary: string;
  auth: A;
  permission?: Permission | Permission[];
  body?: B;
  query?: Q;
  limit?: [number, number];
  external?: boolean;
  allowRevokedGuest?: boolean;
}

export function route<A extends Auth, B extends z.ZodType = z.ZodUndefined, Q extends z.ZodType = z.ZodUndefined>(
  method: Method,
  path: string,
  options: Options<B, Q, A>,
  handler: (ctx: Context<z.output<B>, z.output<Q>, A>) => Promise<unknown>,
): Route {
  const permission = options.permission ? [options.permission].flat() : undefined;
  return { method, path, ...options, permission, handler: handler as unknown as Route['handler'] };
}

export function match(routes: Route[], method: string, segments: string[]) {
  // Static segments win over parameters, so sort by the number of parameters.
  const found = routes
    .filter((r) => r.method === method)
    .map((r) => {
      const parts = r.path.split('/').filter(Boolean);
      if (parts.length !== segments.length) return null;
      const params: Record<string, string> = {};
      for (let i = 0; i < parts.length; i++) {
        if (parts[i].startsWith(':')) params[parts[i].slice(1)] = segments[i];
        else if (parts[i] !== segments[i]) return null;
      }
      return { route: r, params };
    })
    .filter((x) => x !== null)
    .sort((a, b) => Object.keys(a.params).length - Object.keys(b.params).length);
  return found[0] ?? null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function sameOrigin(req: NextRequest) {
  const origin = req.headers.get('origin');
  if (!origin) return req.headers.get('sec-fetch-site') !== 'cross-site';
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host');
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export async function dispatch(routes: Route[], req: NextRequest, segments: string[]) {
  const requestId = randomUUID();
  const fail = (status: number, message: string, errorCode: string, details?: unknown) =>
    NextResponse.json(
      { success: false, message, errorCode, details },
      { status, headers: { 'X-Request-Id': requestId, 'Cache-Control': 'no-store' } },
    );

  try {
    const found = match(routes, req.method, segments);
    if (!found) return fail(404, 'Endpoint not found', 'NOT_FOUND');
    const { route: r, params } = found;
    for (const [name, value] of Object.entries(params)) {
      if ((name === 'id' || name.endsWith('Id')) && !UUID.test(value)) return fail(404, 'Not found', 'NOT_FOUND');
    }

    const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
    if (req.method !== 'GET' && !r.external && !sameOrigin(req)) throw forbidden('Cross-site request blocked');
    if (r.limit) rateLimit(`${r.method}:${r.path}:${ip}`, ...r.limit);

    let user: StaffUser | null = null;
    let guest: Guest | null = null;
    if (r.auth === 'staff') {
      user = await getStaff();
      if (!user) throw unauthorized();
      if (r.permission && !r.permission.some((p) => can(user!, p))) throw forbidden();
    } else if (r.auth === 'guest') {
      guest = await getGuest();
      if (!guest) throw new AppError('Scan the QR code on your table to continue', 401, 'GUEST_SESSION_REQUIRED');
      if (guest.revoked && !r.allowRevokedGuest) {
        throw new AppError('Your table session has ended. Please scan the QR code again.', 401, 'GUEST_SESSION_EXPIRED');
      }
    }

    let body: unknown;
    if (r.body) {
      let raw: unknown;
      try {
        raw = await req.json();
      } catch {
        throw new AppError('Request body must be valid JSON', 400, 'VALIDATION_ERROR');
      }
      body = r.body.parse(raw);
    }
    const query = r.query ? r.query.parse(Object.fromEntries(req.nextUrl.searchParams)) : undefined;

    const result = await r.handler({ req, params, body, query, ip, user, guest } as never);
    if (result instanceof Response) return result;
    return NextResponse.json(
      { success: true, message: 'Operation completed successfully', data: result ?? null },
      { status: req.method === 'POST' ? 201 : 200, headers: { 'X-Request-Id': requestId, 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    if (error instanceof AppError) return fail(error.status, error.message, error.code, error.details);
    if (error instanceof ZodError) {
      const first = error.issues[0];
      const where = first?.path.join('.');
      return fail(422, where ? `${where}: ${first.message}` : (first?.message ?? 'Invalid input'), 'VALIDATION_ERROR', z.flattenError(error).fieldErrors);
    }
    if (error instanceof UniqueConstraintError) return fail(409, 'That value is already in use', 'DUPLICATE');
    if (error instanceof ForeignKeyConstraintError) return fail(409, 'This record is in use and cannot be removed', 'IN_USE');
    console.error(JSON.stringify({ level: 'error', requestId, path: req.nextUrl.pathname, error: String(error), stack: (error as Error).stack }));
    return fail(500, env().isProduction ? 'Something went wrong. Please try again.' : String((error as Error).message), 'INTERNAL_ERROR');
  }
}
