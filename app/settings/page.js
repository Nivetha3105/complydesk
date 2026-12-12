'use client';

import { useAuth } from '@/lib/AuthContext';
import { AppShell } from '@/components/shell/AppShell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Breadcrumbs } from '@/components/shell/Breadcrumbs';
import { useToast } from '@/hooks/use-toast';
import { ROLE_LABELS } from '@/lib/constants';
import { useState } from 'react';

export default function SettingsPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [prefs, setPrefs] = useState({ deadlines: true, queries: true, status: false, email: true });

  return (
    <AppShell>
      <Breadcrumbs />
      <h1 className="mb-1 text-2xl font-bold">Profile & settings</h1>
      <p className="mb-6 text-sm text-muted-foreground">
        Signed in as {user?.name} · {ROLE_LABELS[user?.role]}
      </p>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-border bg-card p-5" aria-labelledby="pw-heading">
          <h2 id="pw-heading" className="mb-4 text-base font-semibold">Change password</h2>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              toast({ title: 'Password updated', description: 'Demo only — nothing was changed.' });
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="current">Current password</Label>
              <Input id="current" type="password" required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="new">New password</Label>
              <Input id="new" type="password" required minLength={6} />
            </div>
            <Button type="submit" className="min-h-[44px]">Update password</Button>
          </form>
        </section>

        <section className="rounded-xl border border-border bg-card p-5" aria-labelledby="notif-heading">
          <h2 id="notif-heading" className="mb-4 text-base font-semibold">Notification preferences</h2>
          <div className="space-y-3">
            {[
              ['deadlines', 'Deadline reminders'],
              ['queries', 'New queries'],
              ['status', 'Status changes'],
              ['email', 'Email notifications'],
            ].map(([key, label]) => (
              <div key={key} className="flex items-center justify-between">
                <Label htmlFor={`pref-${key}`} className="text-sm">{label}</Label>
                <Switch
                  id={`pref-${key}`}
                  checked={prefs[key]}
                  onCheckedChange={(v) => setPrefs((p) => ({ ...p, [key]: v }))}
                />
              </div>
            ))}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
