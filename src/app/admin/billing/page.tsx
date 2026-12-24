import { requireStaff } from '@/server/guard';
import { Billing } from '@/components/admin/billing';

export const metadata = { title: 'Billing' };
export const dynamic = 'force-dynamic';

export default async function Page() {
  const user = await requireStaff('billing.manage');
  return <Billing permissions={user.permissions} />;
}
