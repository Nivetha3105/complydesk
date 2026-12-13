'use client';

import { useEffect, useMemo, useState } from 'react';
import { User, KeyRound, BellRing, Palette, Save, Monitor, Sun, Moon, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Spinner } from '@/components/shared/States';
import { accountApi } from '@/lib/api/client';
import { useAuth } from '@/lib/AuthContext';
import { useTheme } from '@/lib/ThemeContext';
import { useToast } from '@/hooks/use-toast';
import { Breadcrumbs } from '@/components/shell/Breadcrumbs';
import { ROLE_LABELS, ROLES } from '@/lib/constants';
import { cn } from '@/lib/utils';

function passwordScore(pw) {
  if (!pw) return 0;
  let score = 0;
  if (pw.length >= 8) score += 1;
  if (pw.length >= 12) score += 1;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 1;
  if (/\d/.test(pw)) score += 1;
  if (/[^A-Za-z0-9]/.test(pw)) score += 1;
  return Math.min(score, 5);
}

const SCORE_META = [
  { label: 'Too short', cls: 'bg-destructive', text: 'text-destructive' },
  { label: 'Weak', cls: 'bg-destructive', text: 'text-destructive' },
  { label: 'Fair', cls: 'bg-warning', text: 'text-warning' },
  { label: 'Good', cls: 'bg-warning', text: 'text-warning' },
  { label: 'Strong', cls: 'bg-success', text: 'text-success' },
  { label: 'Very strong', cls: 'bg-success', text: 'text-success' },
];

function PasswordStrength({ pw }) {
  const score = passwordScore(pw);
  const meta = SCORE_META[score];
  return (
    <div className="space-y-1" aria-live="polite">
      <div className="flex gap-1" aria-hidden>
        {[0, 1, 2, 3, 4].map((i) => (
          <span
            key={i}
            className={cn('h-1.5 flex-1 rounded-full transition-colors', i < score ? meta.cls : 'bg-muted')}
          />
        ))}
      </div>
      {pw && <p className={cn('text-xs font-medium', meta.text)}>{meta.label}</p>}
    </div>
  );
}

const THEME_OPTIONS = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
];

export default function SettingsPage() {
  const { user } = useAuth();
  const { theme, setTheme } = useTheme();
  const { toast } = useToast();

  const [profile, setProfile] = useState(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const [pw, setPw] = useState({ current: '', next: '', confirm: '' });
  const [pwError, setPwError] = useState(null);
  const [savingPw, setSavingPw] = useState(false);

  const [prefs, setPrefs] = useState(null);
  const [savingPrefs, setSavingPrefs] = useState(false);

  useEffect(() => {
    accountApi.getProfile().then((res) => {
      if (res.ok) {
        setProfile(res.data);
        setName(res.data.name || '');
        setPhone(res.data.phone || '');
      }
    });
    accountApi.getNotificationPrefs().then((res) => {
      if (res.ok) setPrefs(res.data);
    });
  }, []);

  const saveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    const res = await accountApi.updateProfile(user, { name, phone });
    setSavingProfile(false);
    if (res.ok) {
      setProfile(res.data);
      toast({ title: 'Profile updated' });
    } else {
      toast({ title: 'Could not update profile', description: res.error, variant: 'destructive' });
    }
  };

  const pwValidation = useMemo(() => {
    if (pw.next && pw.next.length < 8) return 'New password must be at least 8 characters.';
    if (pw.confirm && pw.next !== pw.confirm) return 'Passwords do not match.';
    return null;
  }, [pw]);

  const changePassword = async (e) => {
    e.preventDefault();
    setPwError(null);
    if (pwValidation) {
      setPwError(pwValidation);
      return;
    }
    setSavingPw(true);
    const res = await accountApi.changePassword(user, { current: pw.current, next: pw.next });
    setSavingPw(false);
    if (res.ok) {
      setPw({ current: '', next: '', confirm: '' });
      toast({ title: 'Password changed', description: 'Use your new password next time you sign in.' });
    } else {
      setPwError(res.error);
    }
  };

  const savePrefs = async (next) => {
    setPrefs(next);
    setSavingPrefs(true);
    const res = await accountApi.saveNotificationPrefs(user, next);
    setSavingPrefs(false);
    if (res.ok) toast({ title: 'Notification preferences saved' });
    else toast({ title: 'Could not save preferences', description: res.error, variant: 'destructive' });
  };

  if (!profile || !prefs) {
    return (
      <div className="flex min-h-[50dvh] items-center justify-center" aria-busy="true">
        <Spinner className="h-6 w-6" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Breadcrumbs />
      <h1 className="text-2xl font-bold">Profile & settings</h1>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Profile */}
        <section className="rounded-xl border border-border bg-card p-5" aria-labelledby="profile-heading">
          <div className="mb-4 flex items-center gap-3">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/20 font-mono text-sm font-bold">
              {profile.name.slice(0, 2).toUpperCase()}
            </span>
            <div className="min-w-0">
              <h2 id="profile-heading" className="flex items-center gap-2 text-base font-semibold">
                <User className="h-4 w-4 text-primary" aria-hidden /> {profile.name}
              </h2>
              <p className="truncate text-xs text-muted-foreground">{profile.email}</p>
            </div>
            <Badge variant="outline" className="ml-auto">{ROLE_LABELS[user?.role] || user?.role}</Badge>
          </div>
          <dl className="mb-4 grid grid-cols-2 gap-2 text-xs text-muted-foreground">
            {user?.role === ROLES.COLLEGE && profile.institution && (
              <div className="col-span-2">
                <dt className="inline">Institution: </dt>
                <dd className="inline font-medium text-foreground">{profile.institution}</dd>
              </div>
            )}
            <div className="col-span-2">
              <dt className="inline">Last login: </dt>
              <dd className="inline font-mono text-foreground">
                {profile.lastLogin ? new Date(profile.lastLogin).toLocaleString('en-IN') : 'First session'}
              </dd>
            </div>
          </dl>
          <form onSubmit={saveProfile} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="set-name">Name</Label>
              <Input id="set-name" value={name} onChange={(e) => setName(e.target.value)} minLength={3} required className="min-h-[44px]" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="set-phone">Phone</Label>
              <Input id="set-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98765 43210" className="min-h-[44px]" />
            </div>
            <Button type="submit" disabled={savingProfile} className="min-h-[44px]">
              <Save className="mr-1 h-4 w-4" aria-hidden /> {savingProfile ? 'Saving…' : 'Save profile'}
            </Button>
          </form>
        </section>

        {/* Password */}
        <section className="rounded-xl border border-border bg-card p-5" aria-labelledby="pw-heading">
          <h2 id="pw-heading" className="mb-4 flex items-center gap-2 text-base font-semibold">
            <KeyRound className="h-4 w-4 text-primary" aria-hidden /> Change password
          </h2>
          <form onSubmit={changePassword} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="pw-current">Current password</Label>
              <Input
                id="pw-current"
                type="password"
                autoComplete="current-password"
                required
                value={pw.current}
                onChange={(e) => setPw((p) => ({ ...p, current: e.target.value }))}
                className="min-h-[44px]"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pw-new">New password</Label>
              <Input
                id="pw-new"
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                value={pw.next}
                onChange={(e) => setPw((p) => ({ ...p, next: e.target.value }))}
                aria-describedby="pw-strength"
                className="min-h-[44px]"
              />
              <div id="pw-strength">
                <PasswordStrength pw={pw.next} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pw-confirm">Confirm new password</Label>
              <Input
                id="pw-confirm"
                type="password"
                autoComplete="new-password"
                required
                value={pw.confirm}
                onChange={(e) => setPw((p) => ({ ...p, confirm: e.target.value }))}
                className="min-h-[44px]"
              />
              {pw.confirm && !pwValidation && (
                <p className="flex items-center gap-1 text-xs text-success">
                  <Check className="h-3.5 w-3.5" aria-hidden /> Passwords match
                </p>
              )}
            </div>
            {pwError && <p role="alert" className="text-xs text-destructive">{pwError}</p>}
            <Button type="submit" disabled={savingPw || !!pwValidation} className="min-h-[44px]">
              {savingPw ? 'Changing…' : 'Change password'}
            </Button>
          </form>
        </section>

        {/* Notification preferences */}
        <section className="rounded-xl border border-border bg-card p-5" aria-labelledby="notif-heading">
          <h2 id="notif-heading" className="mb-4 flex items-center gap-2 text-base font-semibold">
            <BellRing className="h-4 w-4 text-primary" aria-hidden /> Notification preferences
          </h2>
          <div className="space-y-3">
            {[
              ['inApp', 'In-app notifications'],
              ['email', 'Email notifications'],
              ['deadlines', 'Deadline reminders'],
              ['queries', 'Query replies'],
              ['status', 'Status changes'],
            ].map(([key, label]) => (
              <div key={key} className="flex min-h-[44px] items-center justify-between gap-3">
                <Label htmlFor={`pref-${key}`} className="text-sm">{label}</Label>
                <Switch
                  id={`pref-${key}`}
                  checked={prefs[key]}
                  onCheckedChange={(v) => savePrefs({ ...prefs, [key]: v })}
                />
              </div>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            {savingPrefs ? 'Saving…' : 'Changes save automatically.'}
          </p>
        </section>

        {/* Appearance */}
        <section className="rounded-xl border border-border bg-card p-5" aria-labelledby="theme-heading">
          <h2 id="theme-heading" className="mb-4 flex items-center gap-2 text-base font-semibold">
            <Palette className="h-4 w-4 text-primary" aria-hidden /> Appearance
          </h2>
          <div role="radiogroup" aria-label="Theme" className="grid grid-cols-3 gap-2">
            {THEME_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                role="radio"
                aria-checked={theme === opt.value}
                onClick={() => setTheme(opt.value)}
                className={cn(
                  'flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-lg border px-2 py-2 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  theme === opt.value
                    ? 'border-primary bg-primary/10 text-foreground'
                    : 'border-border text-muted-foreground hover:bg-muted'
                )}
              >
                <opt.icon className="h-4 w-4" aria-hidden />
                {opt.label}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">System follows your device setting.</p>
        </section>
      </div>
    </div>
  );
}
