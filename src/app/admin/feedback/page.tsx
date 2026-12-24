import { requireStaff } from '@/server/guard';
import { Feedback } from '@/components/admin/records';

export const metadata = { title: 'Feedback' };
export const dynamic = 'force-dynamic';

export default async function Page() {
  await requireStaff('feedback.view');
  return <Feedback />;
}
