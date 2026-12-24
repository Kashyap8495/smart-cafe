'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Busy, ErrorState, Loading } from '@/components/shared/ui';
import { api } from '@/lib/api-client';
import { Card, PageHeader, RecordForm, type FormField } from './data';

interface Settings extends Record<string, unknown> {
  social: Record<string, string>;
  hours: { dayOfWeek: number; opensAt: string; closesAt: string; isClosed: boolean }[];
  holidays: { date: string; reason: string }[];
  integrations: { razorpay: string; webhook: boolean; storage: string; simulation: boolean };
}

const bool = (name: string, label: string, hint?: string): FormField => ({ name, label, type: 'switch', hint });
const num = (name: string, label: string, hint?: string): FormField => ({ name, label, type: 'number', required: true, hint });

const GROUPS: Record<string, FormField[]> = {
  general: [
    { name: 'name', label: 'Café name', required: true },
    { name: 'tagline', label: 'Tagline' },
    { name: 'logoUrl', label: 'Logo', type: 'image' },
    { name: 'coverUrl', label: 'Cover image', type: 'image' },
    { name: 'welcomeMessage', label: 'Welcome message', wide: true },
    { name: 'description', label: 'Description', type: 'textarea' },
    { name: 'address', label: 'Address', wide: true },
    { name: 'city', label: 'City' },
    { name: 'state', label: 'State' },
    { name: 'phone', label: 'Phone' },
    { name: 'email', label: 'Email', type: 'email' },
    { name: 'supportInfo', label: 'Support information', type: 'textarea' },
  ],
  business: [
    bool('orderingEnabled', 'Accept QR orders'),
    bool('requireSessionActivation', 'Require staff to activate tables', 'Guests need the 4-digit code before their first order'),
    { name: 'minOrderAmount', label: 'Minimum order (₹)', type: 'money' },
    num('defaultPrepMinutes', 'Default preparation minutes'),
    num('delayedOrderMinutes', 'Mark orders delayed after (minutes)'),
    num('requestCooldownSeconds', 'Service request cooldown (seconds)'),
    num('guestSessionHours', 'Guest session length (hours)'),
    bool('autoMenuAvailability', 'Hide items when stock runs out'),
    bool('allowNegativeStock', 'Allow negative stock'),
  ],
  tax: [
    { name: 'cgstBps', label: 'CGST %', type: 'number', scale: 100, required: true },
    { name: 'sgstBps', label: 'SGST %', type: 'number', scale: 100, required: true },
    bool('taxInclusive', 'Menu prices include tax'),
    { name: 'gstin', label: 'GSTIN' },
    { name: 'invoicePrefix', label: 'Invoice number prefix', required: true },
    { name: 'billRounding', label: 'Bill rounding', type: 'select', required: true, options: [{ value: 'none', label: 'No rounding' }, { value: 'nearest_rupee', label: 'Nearest rupee' }] },
  ],
  payment: [bool('onlinePaymentEnabled', 'Online payment'), bool('cashPaymentEnabled', 'Cash payment'), bool('splitPaymentEnabled', 'Part and split payments')],
  notification: [
    bool('kitchenSound', 'Kitchen new-order sound'),
    bool('staffNotifications', 'Staff notifications'),
    bool('customerNotifications', 'Guest status notifications'),
    bool('lowStockAlerts', 'Low stock alerts'),
    { name: 'googleReviewUrl', label: 'Google review link', wide: true, hint: 'Offered to every guest after feedback, whatever rating they give' },
  ],
  appearance: [
    { name: 'primaryColor', label: 'Primary colour', type: 'color' },
    { name: 'secondaryColor', label: 'Secondary colour', type: 'color' },
    { name: 'accentColor', label: 'Accent colour', type: 'color' },
    { name: 'backgroundColor', label: 'Background colour', type: 'color' },
    { name: 'menuLayout', label: 'Menu layout', type: 'select', required: true, options: [{ value: 'grid', label: 'Grid' }, { value: 'list', label: 'List' }] },
    { name: 'featuredSections', label: 'Homepage sections', type: 'multi', options: [{ value: 'bestsellers', label: 'Bestsellers' }, { value: 'chef', label: "Chef's specials" }, { value: 'offers', label: 'Offers' }, { value: 'recommended', label: 'Recommended' }, { value: 'combos', label: 'Combos' }] },
    { name: 'bannerText', label: 'Homepage banner text', wide: true },
  ],
};

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function Hours({ data, save }: { data: Settings; save: (body: unknown) => Promise<void> }) {
  const [hours, setHours] = useState(() => DAYS.map((_, d) => data.hours.find((h) => h.dayOfWeek === d) ?? { dayOfWeek: d, opensAt: '10:00', closesAt: '23:00', isClosed: false }));
  const [holidays, setHolidays] = useState(data.holidays);
  const [social, setSocial] = useState(data.social ?? {});
  const [busy, setBusy] = useState(false);
  const patch = (i: number, v: Partial<(typeof hours)[number]>) => setHours(hours.map((h, n) => (n === i ? { ...h, ...v } : h)));
  return (
    <form
      className="space-y-5 p-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        await save({ hours, holidays: holidays.filter((h) => h.date), social }).catch((err) => toast.error(err.message));
        setBusy(false);
      }}
    >
      <fieldset className="space-y-2">
        <legend className="mb-1 font-semibold">Opening hours</legend>
        {hours.map((h, i) => (
          <div key={h.dayOfWeek} className="flex flex-wrap items-center gap-2 text-sm">
            <span className="w-24">{DAYS[h.dayOfWeek]}</span>
            <Input type="time" aria-label={`${DAYS[i]} opens`} className="w-32" disabled={h.isClosed} value={h.opensAt} onChange={(e) => patch(i, { opensAt: e.target.value })} />
            <Input type="time" aria-label={`${DAYS[i]} closes`} className="w-32" disabled={h.isClosed} value={h.closesAt} onChange={(e) => patch(i, { closesAt: e.target.value })} />
            <label className="flex items-center gap-1"><input type="checkbox" checked={h.isClosed} onChange={(e) => patch(i, { isClosed: e.target.checked })} />Closed</label>
          </div>
        ))}
      </fieldset>
      <fieldset className="space-y-2">
        <legend className="mb-1 font-semibold">Holidays</legend>
        {holidays.map((h, i) => (
          <div key={i} className="flex gap-2">
            <Input type="date" aria-label="Holiday date" className="w-40" value={h.date} onChange={(e) => setHolidays(holidays.map((x, n) => (n === i ? { ...x, date: e.target.value } : x)))} />
            <Input aria-label="Holiday reason" placeholder="Reason" value={h.reason} onChange={(e) => setHolidays(holidays.map((x, n) => (n === i ? { ...x, reason: e.target.value } : x)))} />
            <Button type="button" variant="ghost" size="icon" aria-label="Remove holiday" onClick={() => setHolidays(holidays.filter((_, n) => n !== i))}><Trash2 /></Button>
          </div>
        ))}
        <Button type="button" variant="outline" size="sm" onClick={() => setHolidays([...holidays, { date: '', reason: '' }])}><Plus /> Add holiday</Button>
      </fieldset>
      <fieldset className="grid gap-2 sm:grid-cols-3">
        <legend className="mb-1 font-semibold">Social links</legend>
        {['instagram', 'facebook', 'website'].map((k) => <Input key={k} aria-label={k} placeholder={k} value={social[k] ?? ''} onChange={(e) => setSocial({ ...social, [k]: e.target.value })} />)}
      </fieldset>
      <Busy type="submit" busy={busy}>Save hours and links</Busy>
    </form>
  );
}

export function SettingsScreen() {
  const client = useQueryClient();
  const q = useQuery({ queryKey: ['settings'], queryFn: () => api<Settings>('/settings'), refetchOnWindowFocus: false });
  const save = async (body: unknown) => {
    await api('/settings', { method: 'PATCH', body });
    toast.success('Settings saved');
    await client.invalidateQueries({ queryKey: ['settings'] });
  };
  if (q.isLoading) return <Loading />;
  if (q.error || !q.data) return <ErrorState error={q.error} retry={() => q.refetch()} />;
  const data = q.data;
  const i = data.integrations;

  return (
    <>
      <PageHeader title="Settings" description="Branding, hours, tax, payments and notifications" />
      <Tabs defaultValue="general">
        <TabsList className="h-auto flex-wrap">
          {['general', 'hours', 'business', 'tax', 'payment', 'notification', 'appearance'].map((t) => <TabsTrigger key={t} value={t} className="capitalize">{t}</TabsTrigger>)}
        </TabsList>
        {Object.entries(GROUPS).map(([group, fields]) => (
          <TabsContent key={group} value={group}>
            <Card>
              <div className="p-4">
                <RecordForm fields={fields} initial={data} onSubmit={save} />
                {group === 'payment' && (
                  <dl className="mt-4 grid gap-1 rounded-lg bg-muted p-3 text-sm">
                    <div className="flex justify-between"><dt>Razorpay keys</dt><dd>{i.razorpay}</dd></div>
                    <div className="flex justify-between"><dt>Webhook secret</dt><dd>{i.webhook ? 'configured' : 'not configured'}</dd></div>
                    <div className="flex justify-between"><dt>Demo payment simulation</dt><dd>{i.simulation ? 'ON (never in production)' : 'off'}</dd></div>
                    <div className="flex justify-between"><dt>File storage</dt><dd>{i.storage}</dd></div>
                    <p className="text-xs text-muted-foreground">Keys are set in server environment variables and are never shown here.</p>
                  </dl>
                )}
              </div>
            </Card>
          </TabsContent>
        ))}
        <TabsContent value="hours"><Card><Hours data={data} save={save} /></Card></TabsContent>
      </Tabs>
    </>
  );
}
