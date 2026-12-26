import { requireStaff } from '@/server/guard';
import { Dashboard } from '@/components/admin/dashboard';

export const metadata = { title: 'Dashboard' };
export const dynamic = 'force-dynamic';

export default async function Page() {
  await requireStaff('dashboard.view');
  return <Dashboard />;
}
