import { KitchenBoard } from '@/components/kitchen/kitchen-board';
import { requireStaff } from '@/server/guard';

export const metadata = { title: 'Kitchen' };
export const dynamic = 'force-dynamic';

export default async function Page() {
  return <KitchenBoard user={await requireStaff('kitchen.view')} />;
}
