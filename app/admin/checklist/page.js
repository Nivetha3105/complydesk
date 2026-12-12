'use client';

import { useEffect, useState } from 'react';
import { Plus, Trash2, ClipboardList, Save, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { SkeletonGrid, EmptyState, ErrorState } from '@/components/shared/States';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { adminApi } from '@/lib/api/client';
import { useAuth } from '@/lib/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { Breadcrumbs } from '@/components/shell/Breadcrumbs';

export default function ChecklistEditor() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [dirty, setDirty] = useState(false);
  const [newName, setNewName] = useState('');
  const [removeTarget, setRemoveTarget] = useState(null);
  const [saving, setSaving] = useState(false);

  const load = () => {
    setLoading(true);
    setError(null);
    adminApi
      .getChecklist(user)
      .then((res) => (res.ok ? setItems(res.data) : setError(res.error)))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };

  useEffect(load, [user]); // eslint-disable-line react-hooks/exhaustive-deps

  const mutate = (next) => {
    setItems(next);
    setDirty(true);
  };

  const addItem = (e) => {
    e.preventDefault();
    const name = newName.trim();
    if (name.length < 3) return;
    if (items.some((i) => i.name.toLowerCase() === name.toLowerCase())) {
      toast({ title: 'Already on the checklist', description: name, variant: 'destructive' });
      return;
    }
    mutate([
      ...items,
      {
        id: `CHK-NEW-${Date.now()}`,
        name,
        mandatory: true,
        applicationType: 'New Approval',
        requiredFields: ['Institution name', 'Issue date', 'Signature'],
      },
    ]);
    setNewName('');
    toast({ title: 'Document added to checklist (unsaved)' });
  };

  const removeItem = () => {
    mutate(items.filter((i) => i.id !== removeTarget.id));
    setRemoveTarget(null);
    toast({ title: 'Document removed (unsaved)' });
  };

  const toggleMandatory = (id, mandatory) => {
    mutate(items.map((i) => (i.id === id ? { ...i, mandatory } : i)));
  };

  const updateField = (id, field, value) => {
    mutate(items.map((i) => (i.id === id ? { ...i, requiredFields: i.requiredFields.map((f) => (f === field ? value : f)) } : i)));
  };

  const addField = (id) => {
    mutate(items.map((i) => (i.id === id ? { ...i, requiredFields: [...i.requiredFields, ''] } : i)));
  };

  const removeField = (id, field) => {
    mutate(items.map((i) => (i.id === id ? { ...i, requiredFields: i.requiredFields.filter((f) => f !== field) } : i)));
  };

  const save = async () => {
    setSaving(true);
    const cleaned = items.map((i) => ({ ...i, requiredFields: i.requiredFields.map((f) => f.trim()).filter(Boolean) }));
    const res = await adminApi.saveChecklist(user, cleaned);
    setSaving(false);
    if (res.ok) {
      setItems(res.data);
      setDirty(false);
      toast({ title: 'Checklist saved' });
    } else {
      toast({ title: 'Save failed', description: res.error, variant: 'destructive' });
    }
  };

  if (loading) return <SkeletonGrid count={4} />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  return (
    <div className="space-y-4">
      <Breadcrumbs />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">Checklist & Rules Editor</h1>
          <p className="text-sm text-muted-foreground">Required documents and fields per application type.</p>
        </div>
        <Button onClick={save} disabled={!dirty || saving} className="min-h-[44px]">
          <Save className="mr-1 h-4 w-4" aria-hidden /> {saving ? 'Saving…' : dirty ? 'Save changes' : 'Saved'}
        </Button>
      </div>

      <form onSubmit={addItem} className="flex gap-2 rounded-xl border border-border bg-card p-3">
        <div className="flex-1">
          <Label htmlFor="new-doc" className="sr-only">New required document</Label>
          <Input
            id="new-doc"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Add a required document, e.g. NAAC Certificate"
            className="min-h-[44px]"
            minLength={3}
            required
          />
        </div>
        <Button type="submit" className="min-h-[44px]">
          <Plus className="mr-1 h-4 w-4" aria-hidden /> Add
        </Button>
      </form>

      {items.length === 0 ? (
        <EmptyState icon={ClipboardList} title="Checklist is empty" description="Add the documents colleges must upload." />
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <div key={item.id} className="rounded-xl border border-border bg-card p-4">
              <div className="mb-3 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold">{item.name}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <Badge variant="outline" className="font-mono text-[10px]">{item.applicationType}</Badge>
                    <span className="text-xs text-muted-foreground">{item.mandatory ? 'Mandatory' : 'Optional'}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Label htmlFor={`mand-${item.id}`} className="text-xs text-muted-foreground">Mandatory</Label>
                  <Switch
                    id={`mand-${item.id}`}
                    checked={item.mandatory}
                    onCheckedChange={(v) => toggleMandatory(item.id, v)}
                  />
                  <Button
                    variant="ghost"
                    size="sm"
                    className="min-h-[44px] text-destructive"
                    aria-label={`Remove ${item.name}`}
                    onClick={() => setRemoveTarget(item)}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </Button>
                </div>
              </div>
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-muted-foreground">Required fields</p>
                {item.requiredFields.map((field) => (
                  <div key={field} className="flex items-center gap-2">
                    <Input
                      value={field}
                      onChange={(e) => updateField(item.id, field, e.target.value)}
                      aria-label={`Required field for ${item.name}`}
                      className="min-h-[40px] text-sm"
                    />
                    <Button
                      variant="ghost"
                      size="sm"
                      className="min-h-[40px]"
                      aria-label={`Remove field ${field}`}
                      onClick={() => removeField(item.id, field)}
                    >
                      <X className="h-4 w-4" aria-hidden />
                    </Button>
                  </div>
                ))}
                <Button variant="ghost" size="sm" className="min-h-[40px]" onClick={() => addField(item.id)}>
                  <Plus className="mr-1 h-3.5 w-3.5" aria-hidden /> Add field
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={!!removeTarget}
        onOpenChange={(o) => !o && setRemoveTarget(null)}
        title="Remove required document?"
        description={`"${removeTarget?.name}" will be removed from the checklist when you save. Colleges will no longer be asked for it.`}
        confirmLabel="Remove"
        destructive
        onConfirm={removeItem}
      />
    </div>
  );
}
