import { requireStaff } from '@/server/guard';
import { Orders } from '@/components/admin/orders';

export const metadata = { title: 'Orders' };
export const dynamic = 'force-dynamic';

export default async function Page() {
  const user = await requireStaff('orders.manage');
  return <Orders permissions={user.permissions} />;
}
