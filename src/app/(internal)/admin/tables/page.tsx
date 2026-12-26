import { requireStaff } from '@/server/guard';
import { Tables } from '@/components/admin/tables';

export const metadata = { title: 'Tables & QR' };
export const dynamic = 'force-dynamic';

export default async function Page() {
  const user = await requireStaff('tables.manage');
  return <Tables permissions={user.permissions} />;
}
