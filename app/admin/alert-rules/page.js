'use client';

import { useEffect, useState } from 'react';
import { BellRing, Plus, Pencil, Send, FlaskConical } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { SkeletonGrid, EmptyState, ErrorState } from '@/components/shared/States';
import { adminApi } from '@/lib/api/client';
import { useAuth } from '@/lib/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { Breadcrumbs } from '@/components/shell/Breadcrumbs';

const BLANK = { id: null, name: '', trigger: 'Deadline approaching', offsetDays: 7, enabled: true, channels: { inApp: true, email: false } };

function RuleModal({ open, onOpenChange, initial, onSave, busy }) {
  const [form, setForm] = useState(BLANK);

  useEffect(() => {
    if (open) setForm(initial ? { ...initial, channels: { ...initial.channels } } : { ...BLANK });
  }, [open, initial]);

  const submit = (e) => {
    e.preventDefault();
    if (form.name.trim().length < 3) return;
    onSave({
      ...form,
      name: form.name.trim(),
      offsetDays: form.offsetDays === '' ? null : Number(form.offsetDays),
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{initial ? 'Edit rule' : 'Add rule'}</DialogTitle>
          <DialogDescription>Define when the alert fires and on which channels.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="rule-name">Rule name</Label>
            <Input
              id="rule-name"
              required
              minLength={3}
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="e.g. Remind 3 days before deadline"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="rule-trigger">Trigger</Label>
            <select
              id="rule-trigger"
              value={form.trigger}
              onChange={(e) => setForm((f) => ({ ...f, trigger: e.target.value }))}
              className="min-h-[44px] w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {['Deadline approaching', 'Overdue escalation', 'Status change', 'Weekly digest'].map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="rule-offset">Days offset (blank = immediate)</Label>
            <Input
              id="rule-offset"
              type="number"
              min={0}
              value={form.offsetDays ?? ''}
              onChange={(e) => setForm((f) => ({ ...f, offsetDays: e.target.value === '' ? null : e.target.value }))}
            />
          </div>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Channels</legend>
            <label className="flex min-h-[44px] items-center gap-2 text-sm">
              <Checkbox
                checked={form.channels.inApp}
                onCheckedChange={(v) => setForm((f) => ({ ...f, channels: { ...f.channels, inApp: !!v } }))}
              />
              In-app
            </label>
            <label className="flex min-h-[44px] items-center gap-2 text-sm">
              <Checkbox
                checked={form.channels.email}
                onCheckedChange={(v) => setForm((f) => ({ ...f, channels: { ...f.channels, email: !!v } }))}
              />
              Email
            </label>
          </fieldset>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} className="min-h-[44px]">Cancel</Button>
            <Button type="submit" disabled={busy} className="min-h-[44px]">{busy ? 'Saving…' : 'Save rule'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function AlertRules() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [rules, setRules] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = () => {
    setLoading(true);
    setError(null);
    adminApi
      .getAlertRules(user)
      .then((res) => (res.ok ? setRules(res.data) : setError(res.error)))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };

  useEffect(load, [user]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async (rule) => {
    setBusy(true);
    const res = await adminApi.saveAlertRule(user, rule);
    setBusy(false);
    if (res.ok) {
      setRules(res.data);
      setEditorOpen(false);
      toast({ title: editing ? 'Rule updated' : 'Rule created', description: rule.name });
    } else {
      toast({ title: 'Save failed', description: res.error, variant: 'destructive' });
    }
  };

  const toggle = async (rule, enabled) => {
    const res = await adminApi.saveAlertRule(user, { ...rule, enabled });
    if (res.ok) {
      setRules(res.data);
      toast({ title: enabled ? 'Rule enabled' : 'Rule disabled', description: rule.name });
    }
  };

  const sendTest = async (rule) => {
    const res = await adminApi.sendTestAlert(user, rule.id);
    if (res.ok) toast({ title: 'Test alert sent', description: `"${rule.name}" fired a test notification.` });
    else toast({ title: 'Test failed', description: res.error, variant: 'destructive' });
  };

  if (loading) return <SkeletonGrid count={4} />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  return (
    <div className="space-y-4">
      <Breadcrumbs />
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Alert Rules</h1>
          <p className="text-sm text-muted-foreground">Automatic reminders and escalations.</p>
        </div>
        <Button
          className="min-h-[44px]"
          onClick={() => {
            setEditing(null);
            setEditorOpen(true);
          }}
        >
          <Plus className="mr-1 h-4 w-4" aria-hidden /> Add rule
        </Button>
      </div>

      {rules.length === 0 ? (
        <EmptyState icon={BellRing} title="No rules yet" description="Create a rule to automate reminders and escalations." />
      ) : (
        <div className="space-y-3">
          {rules.map((rule) => (
            <div key={rule.id} className="rounded-xl border border-border bg-card p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">{rule.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {rule.trigger}
                    {rule.offsetDays !== null ? ` · offset ${rule.offsetDays} day(s)` : ' · immediate'}
                    {' · '}
                    {[rule.channels.inApp && 'In-app', rule.channels.email && 'Email'].filter(Boolean).join(', ') || 'no channels'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Switch
                    checked={rule.enabled}
                    onCheckedChange={(v) => toggle(rule, v)}
                    aria-label={`${rule.enabled ? 'Disable' : 'Enable'} ${rule.name}`}
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    className="min-h-[44px]"
                    aria-label={`Edit ${rule.name}`}
                    onClick={() => {
                      setEditing(rule);
                      setEditorOpen(true);
                    }}
                  >
                    <Pencil className="h-4 w-4" aria-hidden />
                    <span className="sr-only">Edit</span>
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="min-h-[44px]"
                    aria-label={`Send test alert for ${rule.name}`}
                    onClick={() => sendTest(rule)}
                  >
                    <FlaskConical className="h-4 w-4" aria-hidden />
                    <span className="sr-only">Send test alert</span>
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <RuleModal
        open={editorOpen}
        onOpenChange={setEditorOpen}
        initial={editing}
        onSave={save}
        busy={busy}
      />
    </div>
  );
}
