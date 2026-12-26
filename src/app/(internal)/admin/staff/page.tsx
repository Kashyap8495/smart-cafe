import { requireStaff } from '@/server/guard';
import { Staff } from '@/components/admin/staff';

export const metadata = { title: 'Staff' };
export const dynamic = 'force-dynamic';

export default async function Page() {
  await requireStaff('staff.manage');
  return <Staff />;
}
