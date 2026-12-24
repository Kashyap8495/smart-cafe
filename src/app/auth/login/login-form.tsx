'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Busy, Field, Img } from '@/components/shared/ui';
import { api } from '@/lib/api-client';

export function LoginForm({ cafeName, logoUrl, demo }: { cafeName: string; logoUrl: string | null; demo: boolean }) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      <div className="w-full max-w-sm space-y-5 rounded-2xl border bg-card p-6 shadow-sm">
        <div className="text-center">
          <Img src={logoUrl} alt="" className="mx-auto size-16 rounded-2xl" sizes="64px" />
          <h1 className="mt-3 font-display text-2xl font-semibold">{cafeName}</h1>
          <p className="text-sm text-muted-foreground">Staff sign in</p>
        </div>
        <form
          className="grid gap-4"
          onSubmit={async (e) => {
            e.preventDefault();
            setError('');
            setBusy(true);
            try {
              const r = await api<{ redirect: string }>('/auth/login', { body: { email, password } });
              router.replace(r.redirect);
              router.refresh();
            } catch (err) {
              setError((err as Error).message);
              setBusy(false);
            }
          }}
        >
          <Field label="Email"><Input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <Field label="Password"><Input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Busy type="submit" busy={busy}>Sign in</Busy>
        </form>
        <p className="text-center text-xs text-muted-foreground">Guests do not need an account: scan the QR code on your table.</p>
        {demo && <Button asChild variant="outline" className="w-full"><Link href="/demo">Open demo access page</Link></Button>}
      </div>
    </main>
  );
}
