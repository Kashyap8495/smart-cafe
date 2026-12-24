import { redirect } from 'next/navigation';
import { env } from '@/config/env';
import { HOME_PATH } from '@/constants/permissions';
import { getStaff } from '@/server/auth';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const user = await getStaff();
  if (user) redirect(HOME_PATH[user.role]);
  redirect(env().demoEnabled ? '/demo' : '/auth/login');
}
