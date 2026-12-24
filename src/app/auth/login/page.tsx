import { env } from '@/config/env';
import { getCafe } from '@/modules/cafe/service';
import { LoginForm } from './login-form';

export const metadata = { title: 'Staff sign in' };
export const dynamic = 'force-dynamic';

export default async function Page() {
  const cafe = await getCafe();
  return <LoginForm cafeName={cafe.name} logoUrl={cafe.settings.logoUrl} demo={env().demoEnabled} />;
}
