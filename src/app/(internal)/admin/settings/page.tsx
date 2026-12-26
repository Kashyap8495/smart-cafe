import { requireStaff } from '@/server/guard';
import { SettingsScreen } from '@/components/admin/settings';

export const metadata = { title: 'Settings' };
export const dynamic = 'force-dynamic';

export default async function Page() {
  await requireStaff('settings.manage');
  return <SettingsScreen />;
}
