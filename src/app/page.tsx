import { HOME_PATH } from '@/constants/permissions';
import { getStaff } from '@/server/auth';
import { Landing } from '@/components/landing/landing';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const user = await getStaff().catch(() => null);
  return <Landing dashboardHref={user ? HOME_PATH[user.role] : null} />;
}
