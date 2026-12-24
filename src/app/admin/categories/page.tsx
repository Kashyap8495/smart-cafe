import { requireStaff } from '@/server/guard';
import { CategoriesScreen } from '@/components/admin/categories';

export const metadata = { title: 'Categories' };
export const dynamic = 'force-dynamic';

export default async function Page() {
  await requireStaff('menu.manage');
  return <CategoriesScreen />;
}
