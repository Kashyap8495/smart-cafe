import { requireStaff } from '@/server/guard';
import { Offers } from '@/components/admin/records';

export const metadata = { title: 'Offers' };
export const dynamic = 'force-dynamic';

export default async function Page() {
  await requireStaff('offers.manage');
  return <Offers />;
}
