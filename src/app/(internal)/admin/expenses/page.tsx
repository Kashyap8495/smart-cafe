import { requireStaff } from '@/server/guard';
import { Expenses } from '@/components/admin/records';

export const metadata = { title: 'Expenses' };
export const dynamic = 'force-dynamic';

export default async function Page() {
  await requireStaff('expenses.manage');
  return <Expenses />;
}
