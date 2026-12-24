import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { db, sql } from '@/database';
import { AppError } from '@/lib/errors';
import { HOME_PATH, type RoleKey } from '@/constants/permissions';
import { endStaffSession, startStaffSession } from '@/server/auth';
import { route } from '@/server/router';
import { socketToken } from '@/server/socket-token';

// Compared against when the email is unknown so timing does not reveal which accounts exist.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 12);

export const passwordSchema = z
  .string()
  .min(8, 'Use at least 8 characters')
  .max(72)
  .regex(/(?=.*[A-Za-z])(?=.*\d)/, 'Include letters and numbers');

export const authRoutes = [
  route('POST', '/auth/login', { summary: 'Sign in', auth: 'public', body: z.object({ email: z.string().trim().toLowerCase().max(120), password: z.string().min(1).max(72) }), limit: [10, 60] }, async ({ body, ip, req }) => {
    const [user] = await sql<{ id: string; passwordHash: string; isActive: boolean; lockedUntil: Date | null; failedLogins: number; role: RoleKey }>(
      `SELECT u.id, u.password_hash AS "passwordHash", u.is_active AS "isActive", u.locked_until AS "lockedUntil",
              u.failed_logins AS "failedLogins", r.key AS role
       FROM users u JOIN roles r ON r.id = u.role_id WHERE lower(u.email) = :email AND u.deleted_at IS NULL`,
      { email: body.email },
    );
    if (user?.lockedUntil && new Date(user.lockedUntil) > new Date()) {
      throw new AppError('Too many failed attempts. Try again in a few minutes.', 429, 'ACCOUNT_LOCKED');
    }
    const valid = await bcrypt.compare(body.password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !valid || !user.isActive) {
      if (user) {
        const failed = user.failedLogins + 1;
        await db().Users.update({ failedLogins: failed >= 8 ? 0 : failed, lockedUntil: failed >= 8 ? new Date(Date.now() + 10 * 60_000) : null }, { where: { id: user.id } });
      }
      throw new AppError('Incorrect email or password', 401, 'INVALID_CREDENTIALS');
    }
    await db().Users.update({ failedLogins: 0, lockedUntil: null }, { where: { id: user.id } });
    await startStaffSession(user.id, ip, req.headers.get('user-agent') ?? '');
    return { redirect: HOME_PATH[user.role] };
  }),

  route('POST', '/auth/logout', { summary: 'Sign out', auth: 'staff' }, async ({ user }) => {
    await endStaffSession(user.sessionId);
  }),

  route('GET', '/auth/me', { summary: 'Current user and permissions', auth: 'staff' }, async ({ user }) => user),

  route('POST', '/auth/password', { summary: 'Change own password', auth: 'staff', body: z.object({ current: z.string().max(72), next: passwordSchema }), limit: [6, 300] }, async ({ user, body }) => {
    const row = (await db().Users.findByPk(user.id))!;
    if (!(await bcrypt.compare(body.current, row.passwordHash))) throw new AppError('Your current password is not correct', 422, 'VALIDATION_ERROR');
    await row.update({ passwordHash: await bcrypt.hash(body.next, 12) });
    await sql(`UPDATE user_sessions SET revoked_at = now() WHERE user_id = :id AND id <> :sid AND revoked_at IS NULL RETURNING id`, { id: user.id, sid: user.sessionId });
  }),

  route('GET', '/auth/socket-token', { summary: 'Short-lived realtime token for staff', auth: 'staff' }, async ({ user }) => {
    const sections = await db().UserKitchenSections.findAll({ where: { userId: user.id } });
    return { token: await socketToken([`role:${user.role}`, `user:${user.id}`, ...sections.map((s) => `section:${s.kitchenSectionId}`)]) };
  }),

  route('GET', '/notifications', { summary: 'Recent notifications', auth: 'staff' }, async ({ user }) => {
    const [rows, unread] = await Promise.all([
      db().Notifications.findAll({ where: { userId: user.id }, order: [['createdAt', 'DESC']], limit: 30 }),
      db().Notifications.count({ where: { userId: user.id, readAt: null } }),
    ]);
    return { unread, rows };
  }),
  route('POST', '/notifications/read', { summary: 'Mark notifications as read', auth: 'staff' }, async ({ user }) => {
    await db().Notifications.update({ readAt: new Date() }, { where: { userId: user.id, readAt: null } });
  }),
];
