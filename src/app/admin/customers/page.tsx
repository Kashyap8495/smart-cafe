import { requireStaff } from '@/server/guard';
import { Customers } from '@/components/admin/records';

export const metadata = { title: 'Customers' };
export const dynamic = 'force-dynamic';

export default async function Page() {
  const user = await requireStaff('customers.view');
  return <Customers permissions={user.permissions} />;
}
