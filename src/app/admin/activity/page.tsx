import { requireStaff } from '@/server/guard';
import { ActivityLog } from '@/components/admin/records';

export const metadata = { title: 'Activity log' };
export const dynamic = 'force-dynamic';

export default async function Page() {
  await requireStaff('audit.view');
  return <ActivityLog />;
}
