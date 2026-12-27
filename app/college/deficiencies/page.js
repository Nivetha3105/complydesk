'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, FileUp, Upload } from 'lucide-react';
import { Breadcrumbs } from '@/components/shell/Breadcrumbs';
import { CountdownRing } from '@/components/shared/CountdownRing';
import { EmptyState, ErrorState } from '@/components/shared/States';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { Drawer, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { Pagination, PagerSkeleton, SelectField, formatCollegeDate } from '@/components/college/CollegeControls';
import { collegeApi } from '@/lib/api/college';
import { useToast } from '@/hooks/use-toast';
import { useOffline } from '@/lib/useOffline';

const FILTERS = ['All', 'Open', 'Fix Submitted', 'Overdue', 'Closed'];

export default function CollegeDeficienciesPage() {
  const [result, setResult] = useState(null);
  const [status, setStatus] = useState('All');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(null);
  const [file, setFile] = useState(null);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const { toast } = useToast();
  const offline = useOffline();

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const response = await collegeApi.getDeficiencies({
      page,
      page_size: 10,
      status: status === 'All' ? undefined : status,
    });
    if (response.ok) setResult(response.data);
    else setError(response.error || 'Unable to load deficiencies.');
    setLoading(false);
  }, [page, status]);

  useEffect(() => { load(); }, [load]);

  const submitFix = async (event) => {
    event.preventDefault();
    if (offline) {
      toast({ title: 'You are offline', description: 'Reconnect to submit deficiency fixes.', variant: 'destructive' });
      return;
    }
    if (!selected || (!file && !note.trim())) {
      toast({ title: 'Add a file or resolution note before submitting.', variant: 'destructive' });
      return;
    }
    setSaving(true);
    const response = await collegeApi.submitDeficiencyFix(selected, file, note.trim());
    setSaving(false);
    if (!response.ok) {
      toast({ title: 'Could not submit fix', description: response.error, variant: 'destructive' });
      return;
    }
    toast({ title: 'Fix submitted', description: selected.id });
    setSelected(null);
    setFile(null);
    setNote('');
    load();
  };

  const closeDrawer = (open) => {
    if (!open && !saving) {
      setSelected(null);
      setFile(null);
      setNote('');
    }
  };

  const items = result?.items || [];

  return (
    <div className="space-y-6">
      <Breadcrumbs />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">Deficiencies</h1>
          <p className="text-sm text-muted-foreground">Review required actions and submit supporting fixes.</p>
        </div>
        <div className="w-full sm:w-56">
          <SelectField
            label="Status"
            value={status}
            onChange={(value) => { setStatus(value); setPage(1); }}
            options={FILTERS.map((value) => ({ value, label: value === 'All' ? 'All statuses' : value }))}
          />
        </div>
      </div>

      {loading ? <PagerSkeleton /> : error ? <ErrorState message={error} onRetry={load} /> : items.length === 0 ? (
        <EmptyState title="No deficiencies found" description="There are no items matching this status." />
      ) : (
        <>
          <div className="space-y-3">
            {items.map((deficiency) => (
              <Card key={deficiency.id}>
                <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
                  <CountdownRing deadline={deficiency.deadline || deficiency.due_date} size={64} />
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-semibold">{deficiency.title}</h2>
                      <StatusBadge status={deficiency.status} />
                    </div>
                    <p className="text-sm text-muted-foreground">{deficiency.description || deficiency.remarks || 'No additional remarks.'}</p>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      <span>Application <Link className="font-mono text-primary hover:underline" href={`/college/applications/${encodeURIComponent(deficiency.applicationId || deficiency.application_id)}`}>{deficiency.applicationId || deficiency.application_id}</Link></span>
                      <span>Due {formatCollegeDate(deficiency.deadline || deficiency.due_date)}</span>
                      <span>Severity: {deficiency.severity || 'Not provided'}</span>
                    </div>
                  </div>
                  {deficiency.status !== 'Closed' && deficiency.status !== 'Fix Submitted' && (
                    <Button type="button" variant="outline" className="min-h-[44px] shrink-0" onClick={() => setSelected(deficiency)} disabled={offline} title={offline ? 'Reconnect to upload a deficiency fix.' : undefined}>
                      <FileUp className="mr-2 h-4 w-4" /> Upload fix
                    </Button>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
          <Pagination pagination={result?.pagination} onPageChange={setPage} />
        </>
      )}

      <Drawer open={Boolean(selected)} onOpenChange={closeDrawer}>
        <DrawerContent className="mx-auto max-h-[90vh] max-w-xl overflow-y-auto">
          <DrawerHeader>
            <DrawerTitle>Upload deficiency fix</DrawerTitle>
            <DrawerDescription>{selected ? `${selected.id} · ${selected.title}` : 'Add a supporting document or resolution note.'}</DrawerDescription>
          </DrawerHeader>
          <form onSubmit={submitFix} className="space-y-4 px-4 pb-4">
            <label className="grid gap-2 text-sm font-medium">
              Supporting document
              {offline && <p role="status" className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm">Offline — reconnect to upload or submit a deficiency fix.</p>}
              <input
                type="file"
                accept=".pdf,image/png,image/jpeg"
                disabled={offline}
                onChange={(event) => setFile(event.target.files?.[0] || null)}
                className="block min-h-11 w-full rounded-md border border-input bg-background p-2 text-sm file:mr-3 file:rounded file:border-0 file:bg-secondary file:px-3 file:py-1.5"
              />
            </label>
            {file && <p className="text-xs text-muted-foreground">Selected: {file.name}</p>}
            <label className="grid gap-2 text-sm font-medium">
              Resolution note
              <Textarea value={note} onChange={(event) => setNote(event.target.value)} placeholder="Describe the correction or evidence provided." />
            </label>
            <p className="flex items-start gap-2 text-xs text-muted-foreground"><AlertTriangle className="h-4 w-4 shrink-0" /> Submit a file, a note, or both. Submitted fixes are sent to the reviewer.</p>
            <DrawerFooter className="px-0">
              <Button type="submit" disabled={saving || !selected || (!file && !note.trim()) || offline}>
                <Upload className="mr-2 h-4 w-4" /> {saving ? 'Submitting…' : 'Submit fix'}
              </Button>
              <Button type="button" variant="outline" onClick={() => closeDrawer(false)} disabled={saving}>Cancel</Button>
            </DrawerFooter>
          </form>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
