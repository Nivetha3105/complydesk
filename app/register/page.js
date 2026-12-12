'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { UserPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAuth } from '@/lib/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { INDIAN_STATES, ROLES } from '@/lib/constants';

export default function RegisterCollege() {
  const router = useRouter();
  const { login } = useAuth();
  const { toast } = useToast();
  const [form, setForm] = useState({
    institution: '',
    email: '',
    password: '',
    state: '',
    contact: '',
  });
  const [busy, setBusy] = useState(false);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = (e) => {
    e.preventDefault();
    setBusy(true);
    setTimeout(() => {
      login({ name: form.contact || 'College User', role: ROLES.COLLEGE, email: form.email }, 'demo-jwt-token');
      toast({ title: 'Account created', description: 'Welcome to ComplyDesk (demo).' });
      router.push(`/${ROLES.COLLEGE}`);
    }, 600);
  };

  return (
    <main className="page-fade flex min-h-dvh items-center justify-center bg-background p-4">
      <div className="w-full max-w-md">
        <h1 className="mb-1 text-2xl font-bold">Register your college</h1>
        <p className="mb-6 text-sm text-muted-foreground">
          Create an account to start an approval application. Demo only — no real data is stored.
        </p>
        <form onSubmit={submit} className="space-y-4 rounded-xl border border-border bg-card p-6">
          <div className="space-y-1.5">
            <Label htmlFor="institution">Institution name</Label>
            <Input id="institution" required value={form.institution} onChange={set('institution')} placeholder="e.g. Sunrise Institute of Technology" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" required value={form.email} onChange={set('email')} placeholder="registrar@college.edu" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="password">Password</Label>
            <Input id="password" type="password" required minLength={6} value={form.password} onChange={set('password')} placeholder="At least 6 characters" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="state">State</Label>
            <Select value={form.state} onValueChange={(v) => setForm((f) => ({ ...f, state: v }))}>
              <SelectTrigger id="state" aria-label="State"><SelectValue placeholder="Select state" /></SelectTrigger>
              <SelectContent>
                {INDIAN_STATES.map((s) => (
                  <SelectItem key={s} value={s}>{s}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="contact">Contact person</Label>
            <Input id="contact" required value={form.contact} onChange={set('contact')} placeholder="Full name" />
          </div>
          <Button type="submit" disabled={busy} className="w-full min-h-[44px]">
            {busy ? 'Creating…' : (<><UserPlus className="mr-1 h-4 w-4" aria-hidden /> Create account</>)}
          </Button>
          <p className="text-center text-sm text-muted-foreground">
            Already registered?{' '}
            <Link href="/login" className="text-primary hover:underline">Sign in</Link>
          </p>
        </form>
      </div>
    </main>
  );
}
