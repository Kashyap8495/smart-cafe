import { StaffApp } from '@/components/staff/staff-app';
import { requireStaff } from '@/server/guard';

export const metadata = { title: 'Floor & service' };
export const dynamic = 'force-dynamic';

export default async function Page() {
  return <StaffApp user={await requireStaff('tables.service')} />;
}
