import { requireStaff } from '@/server/guard';
import { Reports } from '@/components/admin/reports';

export const metadata = { title: 'Reports' };
export const dynamic = 'force-dynamic';

export default async function Page() {
  await requireStaff('reports.view');
  return <Reports />;
}
