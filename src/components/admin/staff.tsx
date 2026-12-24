'use client';

/** Staff accounts, permissions, table and kitchen assignments. */
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, Pencil, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Busy, ErrorState, Field, Loading, NativeSelect, StatusBadge } from '@/components/shared/ui';
import { api } from '@/lib/api-client';
import type { Permission, RoleKey } from '@/constants/permissions';
import { Card, DataTable, FormDialog, PageHeader, useOptions } from './data';

interface Member {
  id: string;
  name: string;
  email: string;
  mobile: string;
  role: RoleKey;
  isActive: boolean;
  joiningDate: string | null;
  tableIds: string[];
  sectionIds: string[];
  grants: string[];
  revokes: string[];
  lastLogin: string | null;
}
interface Data {
  rows: Member[];
  permissions: Record<Permission, string>;
  defaults: Record<RoleKey, Permission[]>;
  grantable: Record<RoleKey, Permission[]>;
}

const toggle = (list: string[], value: string) => (list.includes(value) ? list.filter((x) => x !== value) : [...list, value]);

function MemberForm({ member, data, onDone }: { member: Member | null; data: Data; onDone: () => Promise<unknown> }) {
  const tables = useOptions('tables');
  const sections = useOptions('kitchen-sections');
  const [f, setF] = useState({
    name: member?.name ?? '', email: member?.email ?? '', mobile: member?.mobile ?? '', role: (member?.role ?? 'staff') as RoleKey,
    isActive: member?.isActive ?? true, joiningDate: member?.joiningDate ?? '', password: '',
  });
  const [tableIds, setTables] = useState(member?.tableIds ?? []);
  const [sectionIds, setSections] = useState(member?.sectionIds ?? []);
  const effective = () => {
    const set = new Set<string>(data.defaults[member?.role ?? 'staff']);
    member?.revokes.forEach((p) => set.delete(p));
    member?.grants.forEach((p) => set.add(p));
    return [...set];
  };
  const [allowed, setAllowed] = useState<string[]>(effective);
  const [busy, setBusy] = useState(false);
  const available = [...new Set([...data.defaults[f.role], ...data.grantable[f.role]])];

  return (
    <form
      className="grid gap-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        const { password, ...rest } = f;
        const body = {
          ...rest,
          tableIds,
          sectionIds,
          grants: allowed.filter((p) => available.includes(p as Permission) && !data.defaults[f.role].includes(p as Permission)),
          revokes: data.defaults[f.role].filter((p) => !allowed.includes(p)),
          ...(member ? {} : { password }),
        };
        try {
          await api(member ? `/staff/${member.id}` : '/staff', { method: member ? 'PUT' : 'POST', body });
          toast.success('Staff account saved');
          await onDone();
        } catch (error) {
          toast.error((error as Error).message);
        }
        setBusy(false);
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name"><Input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Email (sign-in)"><Input required type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        <Field label="Mobile"><Input inputMode="numeric" maxLength={10} value={f.mobile} onChange={(e) => setF({ ...f, mobile: e.target.value })} /></Field>
        <Field label="Role">
          <NativeSelect value={f.role} onChange={(e) => { const role = e.target.value as RoleKey; setF({ ...f, role }); setAllowed(data.defaults[role]); }}>
            <option value="manager">Manager</option><option value="kitchen">Kitchen</option><option value="staff">Staff (waiter and cashier)</option>
          </NativeSelect>
        </Field>
        <Field label="Joining date"><Input type="date" value={f.joiningDate ?? ''} onChange={(e) => setF({ ...f, joiningDate: e.target.value })} /></Field>
        {!member && <Field label="Temporary password" hint="At least 8 characters with letters and numbers"><Input required type="password" minLength={8} autoComplete="new-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field>}
        <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={f.isActive} onChange={(e) => setF({ ...f, isActive: e.target.checked })} /> Account active</label>
      </div>
      <fieldset className="rounded-lg border p-3">
        <legend className="px-1 text-sm font-semibold">Permissions</legend>
        <div className="grid gap-1 sm:grid-cols-2">
          {available.map((p) => (
            <label key={p} className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={allowed.includes(p)} onChange={() => setAllowed(toggle(allowed, p))} /> {data.permissions[p]}</label>
          ))}
        </div>
      </fieldset>
      {f.role === 'kitchen' ? (
        <fieldset className="rounded-lg border p-3">
          <legend className="px-1 text-sm font-semibold">Kitchen sections</legend>
          <div className="flex flex-wrap gap-3">{sections.map((s) => <label key={s.value} className="flex items-center gap-1.5 text-sm"><input type="checkbox" checked={sectionIds.includes(s.value)} onChange={() => setSections(toggle(sectionIds, s.value))} />{s.label}</label>)}</div>
        </fieldset>
      ) : (
        <fieldset className="rounded-lg border p-3">
          <legend className="px-1 text-sm font-semibold">Assigned tables</legend>
          <div className="flex flex-wrap gap-3">{tables.map((t) => <label key={t.value} className="flex items-center gap-1.5 text-sm"><input type="checkbox" checked={tableIds.includes(t.value)} onChange={() => setTables(toggle(tableIds, t.value))} />{t.label}</label>)}</div>
        </fieldset>
      )}
      <Busy type="submit" busy={busy}>Save account</Busy>
    </form>
  );
}

export function Staff() {
  const client = useQueryClient();
  const [editing, setEditing] = useState<Member | 'new' | null>(null);
  const [reset, setReset] = useState<Member | null>(null);
  const [password, setPassword] = useState('');
  const q = useQuery({ queryKey: ['staff'], queryFn: () => api<Data>('/staff') });
  return (
    <>
      <PageHeader title="Staff" description="Accounts are deactivated, never deleted, so history stays intact">
        <Button onClick={() => setEditing('new')}><Plus /> Add staff</Button>
      </PageHeader>
      <Card>
        {q.isLoading ? <Loading /> : q.error || !q.data ? <ErrorState error={q.error} /> : (
          <DataTable<Member>
            rows={q.data.rows}
            columns={[
              { key: 'name', label: 'Name' },
              { key: 'email', label: 'Email' },
              { key: 'mobile', label: 'Mobile' },
              { key: 'role', label: 'Role', render: (m) => <span className="capitalize">{m.role}</span> },
              { key: 'joiningDate', label: 'Joined', type: 'date' },
              { key: 'lastLogin', label: 'Last sign-in', type: 'datetime' },
              { key: 'isActive', label: 'Status', render: (m) => <StatusBadge status={m.isActive ? 'available' : 'cancelled'} /> },
            ]}
            actions={(m) => (m.role === 'owner' ? <span className="text-xs text-muted-foreground">Full access</span> : (
              <>
                <Button variant="ghost" size="icon" aria-label={`Edit ${m.name}`} onClick={() => setEditing(m)}><Pencil /></Button>
                <Button variant="ghost" size="icon" aria-label={`Reset password of ${m.name}`} onClick={() => { setReset(m); setPassword(''); }}><KeyRound /></Button>
              </>
            ))}
          />
        )}
      </Card>
      <FormDialog open={editing !== null} onClose={() => setEditing(null)} title={editing === 'new' ? 'Add staff account' : 'Edit staff account'}>
        {editing !== null && q.data && <MemberForm member={editing === 'new' ? null : editing} data={q.data} onDone={async () => { setEditing(null); await client.invalidateQueries({ queryKey: ['staff'] }); }} />}
      </FormDialog>
      <FormDialog open={!!reset} onClose={() => setReset(null)} title={`Reset password for ${reset?.name ?? ''}`} description="They will be signed out everywhere.">
        <form
          className="grid gap-3"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await api(`/staff/${reset!.id}/password`, { body: { password } });
              toast.success('Password reset');
              setReset(null);
            } catch (error) {
              toast.error((error as Error).message);
            }
          }}
        >
          <Field label="New password"><Input type="password" required minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
          <Button type="submit">Reset password</Button>
        </form>
      </FormDialog>
    </>
  );
}
