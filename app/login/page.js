'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, LogIn, GraduationCap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api } from '@/lib/api/client';
import { useAuth } from '@/lib/AuthContext';
import { ROLE_LABELS, APP_NAME, DEMO_ACCOUNTS } from '@/lib/constants';
import { USE_MOCK } from '@/lib/api/transport';
import { useToast } from '@/hooks/use-toast';

export default function LoginPage() {
  const router = useRouter();
  const { login } = useAuth();
  const { toast } = useToast();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);

  const doLogin = async (em, pw, roleHint) => {
    setBusy(true);
    const res = await api.login(em || email, pw || password, roleHint);
    setBusy(false);
    if (!res || !res.ok) {
      toast({ title: 'Login failed', description: res?.error || 'Check your credentials.', variant: 'destructive' });
      return;
    }
    const role = res.user.role;
    login(res.user, res.token);
    toast({ title: `Welcome back — ${ROLE_LABELS[role] || role} portal` });
    router.push(`/${role}`);
  };

  return (
    <main className="page-fade flex min-h-dvh items-center justify-center bg-background p-4">
      <div className="w-full max-w-md">
        <Link href="/" className="mb-6 flex items-center justify-center gap-2 font-heading text-xl font-bold">
          <span className="flex h-8 w-8 items-center justify-center rounded-md bg-primary font-mono text-xs font-bold text-primary-foreground">
            CD
          </span>
          {APP_NAME}
        </Link>
        <div className="rounded-xl border border-border bg-card p-6">
          <h1 className="mb-1 text-2xl font-bold">Sign in</h1>
          <p className="mb-6 text-sm text-muted-foreground">
            {USE_MOCK ? 'Use a quick demo account or your own credentials.' : 'Sign in with your registered account.'}
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              doLogin();
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password">Password</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={show ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShow((s) => !s)}
                  aria-label={show ? 'Hide password' : 'Show password'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
                >
                  {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <div className="flex justify-end">
              <Link href="/forgot-password" className="text-sm text-primary hover:underline">
                Forgot password?
              </Link>
            </div>
            <Button type="submit" disabled={busy} className="w-full min-h-[44px]">
              {busy ? 'Signing in…' : (<><LogIn className="mr-1 h-4 w-4" aria-hidden /> Login</>)}
            </Button>
          </form>

          {USE_MOCK && (
            <>
              <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
                <span className="h-px flex-1 bg-border" />
                Quick demo login
                <span className="h-px flex-1 bg-border" />
              </div>
              <div className="grid grid-cols-3 gap-2">
                {DEMO_ACCOUNTS.map((acc) => (
                  <Button
                    key={acc.role}
                    type="button"
                    variant="outline"
                    disabled={busy}
                    onClick={() => doLogin(acc.email, acc.password, acc.role)}
                    className="min-h-[44px] flex-col gap-0.5 text-xs"
                  >
                    <GraduationCap className="mb-1 h-4 w-4" aria-hidden />
                    {ROLE_LABELS[acc.role]}
                  </Button>
                ))}
              </div>
            </>
          )}
          <p className="mt-5 text-center text-sm text-muted-foreground">
            New institution?{' '}
            <Link href="/register" className="text-primary hover:underline">
              Register your college
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}
