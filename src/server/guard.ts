import 'server-only';
import { redirect } from 'next/navigation';
import { HOME_PATH, type Permission } from '@/constants/permissions';
import { getStaff } from './auth';

/** Page guard. API routes enforce the same permissions independently. */
export async function requireStaff(permission?: Permission) {
  const user = await getStaff();
  if (!user) redirect('/auth/login');
  if (permission && !user.permissions.includes(permission)) {
    redirect(user.permissions.includes('dashboard.view') && permission !== 'dashboard.view' ? '/admin' : HOME_PATH[user.role] === '/admin' ? '/staff' : HOME_PATH[user.role]);
  }
  return user;
}
