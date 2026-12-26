import { AdminShell } from '@/components/admin/shell';
import { hasAdminAccess } from '@/constants/permissions';
import { requireStaff } from '@/server/guard';

export const dynamic = 'force-dynamic';

/** One layout for admin, kitchen and floor pages, so the sidebar stays put while moving between them. */
export default async function Layout({ children }: { children: React.ReactNode }) {
  const user = await requireStaff();
  // Kitchen and floor staff without admin pages keep the full-screen view.
  return hasAdminAccess(user.permissions) ? <AdminShell user={user}>{children}</AdminShell> : children;
}
