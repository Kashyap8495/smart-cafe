import { createHash, randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import { SignJWT, jwtVerify } from 'jose';
import { env } from '@/config/env';
import { db, sql } from '@/database';
import { effectivePermissions, type Permission, type RoleKey } from '@/constants/permissions';

export const STAFF_COOKIE = 'sc_session';
export const REFRESH_COOKIE = 'sc_refresh';
export const GUEST_COOKIE = 'sc_guest';
const ACCESS_SECONDS = 30 * 60;
const REFRESH_SECONDS = 7 * 24 * 3600;

export interface StaffUser {
  id: string;
  cafeId: string;
  sessionId: string;
  name: string;
  email: string;
  role: RoleKey;
  permissions: Permission[];
}

export interface Guest {
  id: string;
  cafeId: string;
  tableId: string;
  tableSessionId: string | null;
  customerId: string | null;
  customerName: string | null;
  revoked: boolean;
  expiresAt: Date;
}

const key = (secret: string) => new TextEncoder().encode(secret);
export const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');
export const randomToken = (bytes = 24) => randomBytes(bytes).toString('base64url');

export const cookieOptions = (maxAge: number) => ({
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: env().secureCookies,
  path: '/',
  maxAge,
});

async function sign(payload: Record<string, string>, secret: string, seconds: number) {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${seconds}s`)
    .sign(key(secret));
}

async function verify(token: string | undefined, secret: string) {
  if (!token) return null;
  try {
    return (await jwtVerify(token, key(secret), { algorithms: ['HS256'] })).payload as { sid?: string };
  } catch {
    return null;
  }
}

export async function startStaffSession(userId: string, ip: string, userAgent: string) {
  const session = await db().UserSessions.create({
    userId,
    expiresAt: new Date(Date.now() + REFRESH_SECONDS * 1000),
    ip,
    userAgent: userAgent.slice(0, 300),
  });
  const jar = await cookies();
  jar.set(STAFF_COOKIE, await sign({ sid: session.id }, env().JWT_SECRET, ACCESS_SECONDS), cookieOptions(ACCESS_SECONDS));
  jar.set(REFRESH_COOKIE, await sign({ sid: session.id }, env().JWT_REFRESH_SECRET, REFRESH_SECONDS), cookieOptions(REFRESH_SECONDS));
}

export async function endStaffSession(sessionId: string) {
  await db().UserSessions.update({ revokedAt: new Date() }, { where: { id: sessionId } });
  const jar = await cookies();
  jar.delete(STAFF_COOKIE);
  jar.delete(REFRESH_COOKIE);
}

/** The signed cookie only identifies the session; role, status and permissions are always read from the database. */
export async function getStaff(): Promise<StaffUser | null> {
  const jar = await cookies();
  let claims = await verify(jar.get(STAFF_COOKIE)?.value, env().JWT_SECRET);
  const refreshed = !claims;
  claims ??= await verify(jar.get(REFRESH_COOKIE)?.value, env().JWT_REFRESH_SECRET);
  if (!claims?.sid) return null;

  const [row] = await sql<{ id: string; cafeId: string; name: string; email: string; role: RoleKey; overrides: { key: string; granted: boolean }[] }>(
    `SELECT u.id, u.cafe_id AS "cafeId", u.name, u.email, r.key AS role,
       COALESCE((SELECT json_agg(json_build_object('key', p.key, 'granted', up.granted))
                 FROM user_permissions up JOIN permissions p ON p.id = up.permission_id WHERE up.user_id = u.id), '[]') AS overrides
     FROM user_sessions s JOIN users u ON u.id = s.user_id JOIN roles r ON r.id = u.role_id
     WHERE s.id = :sid AND s.revoked_at IS NULL AND s.expires_at > now() AND u.is_active AND u.deleted_at IS NULL`,
    { sid: claims.sid },
  );
  if (!row) return null;

  if (refreshed) {
    try {
      jar.set(STAFF_COOKIE, await sign({ sid: claims.sid }, env().JWT_SECRET, ACCESS_SECONDS), cookieOptions(ACCESS_SECONDS));
    } catch {
      // Server Components cannot write cookies; the next API call will renew the access cookie.
    }
  }
  const { overrides, ...user } = row;
  return { ...user, sessionId: claims.sid, permissions: effectivePermissions(row.role, overrides) };
}

export const can = (user: StaffUser, permission: Permission) => user.permissions.includes(permission);

/** Returns the guest even when revoked so that post-payment screens (receipt, feedback) can still be served. */
export async function getGuest(): Promise<Guest | null> {
  const token = (await cookies()).get(GUEST_COOKIE)?.value;
  if (!token) return null;
  const s = await db().CustomerSessions.findOne({ where: { tokenHash: sha256(token) } });
  if (!s) return null;
  return {
    id: s.id,
    cafeId: s.cafeId,
    tableId: s.tableId,
    tableSessionId: s.tableSessionId,
    customerId: s.customerId,
    customerName: s.customerName,
    revoked: s.revokedAt !== null || s.expiresAt < new Date(),
    expiresAt: s.expiresAt,
  };
}
