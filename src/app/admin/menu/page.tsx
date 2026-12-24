import { requireStaff } from '@/server/guard';
import { MenuItems } from '@/components/admin/menu';

export const metadata = { title: 'Menu items' };
export const dynamic = 'force-dynamic';

export default async function Page() {
  const user = await requireStaff('menu.manage');
  return <MenuItems permissions={user.permissions} />;
}
