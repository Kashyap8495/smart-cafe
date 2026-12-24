import { requireStaff } from '@/server/guard';
import { Inventory } from '@/components/admin/inventory';

export const metadata = { title: 'Inventory' };
export const dynamic = 'force-dynamic';

export default async function Page() {
  await requireStaff('inventory.manage');
  return <Inventory />;
}
