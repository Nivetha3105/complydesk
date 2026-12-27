'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  Save, AlertTriangle, MessageSquare, XCircle, CheckCircle2, Brain, Keyboard,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { JourneyTracker } from '@/components/shared/JourneyTracker';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { SLATimer } from '@/components/shared/SLATimer';
import { DocumentViewer } from '@/components/reviewer/DocumentViewer';
import { FindingChecklist } from '@/components/reviewer/FindingChecklist';
import { ReasonModal } from '@/components/reviewer/ReasonModal';
import { AddDeficiencyModal } from '@/components/reviewer/AddDeficiencyModal';
import { RaiseQueryModal } from '@/components/reviewer/RaiseQueryModal';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { Spinner, ErrorState } from '@/components/shared/States';
import { reviewerApi, USE_MOCK } from '@/lib/api/client';
import { useAuth } from '@/lib/AuthContext';
import { useOffline } from '@/lib/useOffline';
import { useToast } from '@/hooks/use-toast';
import { Breadcrumbs } from '@/components/shell/Breadcrumbs';
import { DOCUMENT_CHECK_RESULT } from '@/lib/constants';

export default function ReviewWorkspace() {
  const { id } = useParams();
  const { user } = useAuth();
  const { toast } = useToast();
  const router = useRouter();
  const offline = useOffline();

  const [app, setApp] = useState(null);
  const [findings, setFindings] = useState([]);
  const [deficiencies, setDeficiencies] = useState([]);
  const [activeDocId, setActiveDocId] = useState(null);
  const [notes, setNotes] = useState('');
  const [notesSaved, setNotesSaved] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const [overrideTarget, setOverrideTarget] = useState(null);
  const [deficiencyOpen, setDeficiencyOpen] = useState(false);
  const [queryOpen, setQueryOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [approveOpen, setApproveOpen] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    reviewerApi
      .getApplicationForReview(user, id)
      .then((res) => {
        if (!res.ok) {
          setError(res.error);
          return;
        }
        setApp(res.data);
        setFindings(res.data.findings || []);
        setDeficiencies(res.data.deficiencies || []);
        setNotes(res.data.reviewerNotes || '');
        setActiveDocId(res.data.documents?.[0]?.id || null);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [user, id]);

  useEffect(load, [load]);

  const openDeficiencies = deficiencies.filter((d) => d.status !== 'Closed').length;
  const unreviewedFindings = findings.filter((f) => !f.accepted && !f.overridden).length;

  const run = async (fn, successTitle) => {
    if (offline) {
      toast({
        title: 'You are offline',
        description: 'Reconnect to submit decisions and notes.',
        variant: 'destructive',
      });
      return null;
    }
    setBusy(true);
    const res = await fn();
    setBusy(false);
    if (res.ok) {
      toast({ title: successTitle });
      return res.data;
    }
    toast({ title: 'Action failed', description: res.error, variant: 'destructive' });
    return null;
  };

  const handleAccept = async (finding) => {
    const updated = await run(
      () => reviewerApi.acceptFinding(user, finding.id),
      `Accepted AI finding for ${finding.documentType}`
    );
    if (updated) setFindings((fs) => fs.map((f) => (f.id === updated.id ? updated : f)));
  };

  const handleOverride = async (reason, newResult) => {
    if (!overrideTarget) return;
    const updated = await run(
      () => reviewerApi.overrideFinding(user, overrideTarget.id, reason, newResult || overrideTarget.result),
      `Overrode AI finding for ${overrideTarget.documentType}`
    );
    if (updated) {
      setFindings((fs) => fs.map((f) => (f.id === updated.id ? updated : f)));
      setOverrideTarget(null);
    }
  };

  const handleAddDeficiency = async (payload) => {
    const created = await run(
      () => reviewerApi.addDeficiency(user, id, payload),
      'Deficiency added'
    );
    if (created) {
      setDeficiencies((ds) => [...ds, created]);
      setDeficiencyOpen(false);
    }
  };

  const handleRaiseQuery = async ({ message }) => {
    const created = await run(() => reviewerApi.raiseQuery(user, id, message), 'Query sent to college');
    if (created) setQueryOpen(false);
  };

  const handleSaveNotes = async () => {
    const saved = await run(() => reviewerApi.saveReviewerNotes(user, id, notes), 'Notes saved');
    if (saved) setNotesSaved(true);
  };

  const handleValidate = async () => {
    const result = await run(
      () => reviewerApi.validateApplication(id),
      'Completeness and consistency checks completed'
    );
    if (result) {
      setApp((current) => ({ ...current, ...result.application }));
      setFindings(result.findings);
    }
  };

  const handleApprove = async () => {
    const updated = await run(() => reviewerApi.approveApplication(user, id), 'Application approved');
    if (updated) {
      setApproveOpen(false);
      setApp((a) => ({ ...a, status: updated.status }));
      load();
    }
  };

  const handleReject = async (reason) => {
    const updated = await run(() => reviewerApi.rejectApplication(user, id, reason), 'Application rejected');
    if (updated) {
      setRejectOpen(false);
      setApp((a) => ({ ...a, status: updated.status }));
      load();
    }
  };

  // Keyboard shortcuts (desktop): A = accept first unreviewed finding of the
  // active document, O = open override for it, N = next document.
  useEffect(() => {
    if (window.innerWidth < 1024) return;
    const onKey = (e) => {
      if (e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) return;
      const key = e.key.toLowerCase();
      if (key !== 'a' && key !== 'o' && key !== 'n') return;
      const activeDoc = app?.documents?.find((d) => d.id === activeDocId);
      if (!activeDoc) return;
      const docFindings = findings.filter((f) => f.documentType === activeDoc.documentType);
      const firstOpen = docFindings.find((f) => !f.accepted && !f.overridden) || docFindings[0];
      if (!firstOpen) return;
      if (key === 'a' && !firstOpen.accepted) handleAccept(firstOpen);
      if (key === 'o' && !firstOpen.overridden) setOverrideTarget({ ...firstOpen, newResult: firstOpen.result });
      if (key === 'n') {
        const idx = app.documents.findIndex((d) => d.id === activeDocId);
        const next = app.documents[(idx + 1) % app.documents.length];
        setActiveDocId(next.id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [app, activeDocId, findings]); // eslint-disable-line react-hooks/exhaustive-deps

  if (loading) {
    return (
      <div className="flex min-h-[50dvh] items-center justify-center" aria-busy="true">
        <Spinner className="h-8 w-8" />
      </div>
    );
  }
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!app) return null;

  const activeFindingForDoc = (doc) => findings.find((f) => f.documentType === doc.documentType);

  const actionBar = (
    <div
      className="safe-bottom sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 -mx-4 flex flex-wrap items-center gap-2 border-t border-border bg-background/95 p-3 backdrop-blur md:bottom-0 md:-mx-6 md:px-6"
      role="toolbar"
      aria-label="Review actions"
    >
      {offline && (
        <p role="status" className="w-full text-xs font-medium text-warning">
          Offline — actions are disabled until you reconnect.
        </p>
      )}
      <Button variant="outline" className="min-h-[44px] flex-1 sm:flex-none" onClick={handleSaveNotes} disabled={busy || offline} title={offline ? 'Unavailable offline' : undefined} aria-disabled={offline}>
        <Save className="mr-1 h-4 w-4" aria-hidden /> {notesSaved ? 'Notes saved' : 'Save notes'}
      </Button>
      {!USE_MOCK && (
        <Button variant="outline" className="min-h-[44px] flex-1 sm:flex-none" onClick={handleValidate} disabled={busy || offline} title={offline ? 'Unavailable offline' : undefined} aria-disabled={offline}>
          <Brain className="mr-1 h-4 w-4" aria-hidden /> Run / re-run checks
        </Button>
      )}
      <Button variant="outline" className="min-h-[44px] flex-1 sm:flex-none" onClick={() => setDeficiencyOpen(true)} disabled={busy || offline} title={offline ? 'Unavailable offline' : undefined} aria-disabled={offline}>
        <AlertTriangle className="mr-1 h-4 w-4 text-warning" aria-hidden /> Add deficiency
      </Button>
      <Button variant="outline" className="min-h-[44px] flex-1 sm:flex-none" onClick={() => setQueryOpen(true)} disabled={busy || offline} title={offline ? 'Unavailable offline' : undefined} aria-disabled={offline}>
        <MessageSquare className="mr-1 h-4 w-4" aria-hidden /> Raise query
      </Button>
      <Button variant="destructive" className="min-h-[44px] flex-1 sm:flex-none" onClick={() => setRejectOpen(true)} disabled={busy || offline} title={offline ? 'Unavailable offline' : undefined} aria-disabled={offline}>
        <XCircle className="mr-1 h-4 w-4" aria-hidden /> Reject
      </Button>
      <Button className="min-h-[44px] flex-1 sm:flex-none bg-success hover:opacity-90" onClick={() => setApproveOpen(true)} disabled={busy || offline} title={offline ? 'Unavailable offline' : undefined} aria-disabled={offline}>
        <CheckCircle2 className="mr-1 h-4 w-4" aria-hidden /> Approve
      </Button>
    </div>
  );

  const notesBox = (
    <div className="space-y-1.5">
      <Label htmlFor="reviewer-notes">Private notes</Label>
      <Textarea
        id="reviewer-notes"
        rows={4}
        value={notes}
        onChange={(e) => {
          setNotes(e.target.value);
          setNotesSaved(false);
        }}
        placeholder="Notes are visible only to reviewers."
      />
    </div>
  );

  const aiBanner = (
    <div className="flex items-center gap-2 rounded-lg border border-primary/30 bg-primary/10 px-3 py-2 text-xs font-medium text-foreground" role="note">
      <Brain className="h-4 w-4 shrink-0 text-primary" aria-hidden />
      AI assists. Final decision is yours.
    </div>
  );

  return (
    <div className="space-y-4">
      <Breadcrumbs />
      <header className="rounded-xl border border-border bg-card p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-mono text-lg font-bold">{app.id}</p>
            <p className="text-sm text-muted-foreground">
              {app.collegeName} · {app.state} · {app.course}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <SLATimer dueAt={app.slaDueAt} />
            <StatusBadge status={app.status} />
          </div>
        </div>
        <JourneyTracker status={app.status} />
        <p className="mt-3 hidden items-center gap-1.5 text-xs text-muted-foreground lg:flex">
          <Keyboard className="h-3.5 w-3.5" aria-hidden />
          Shortcuts: <kbd className="rounded border border-border px-1 font-mono">A</kbd> accept ·
          <kbd className="rounded border border-border px-1 font-mono">O</kbd> override ·
          <kbd className="rounded border border-border px-1 font-mono">N</kbd> next document
        </p>
      </header>

      {aiBanner}

      {app.status === 'Approved' || app.status === 'Rejected' ? (
        <div className="rounded-xl border border-border bg-card p-6 text-center">
          <p className="font-heading text-lg font-semibold">Decision recorded: {app.status}</p>
          <p className="mt-1 text-sm text-muted-foreground">This application is closed. The journey tracker above shows the final stage.</p>
          <Button variant="outline" className="mt-4 min-h-[44px]" onClick={() => router.push('/reviewer/queue')}>
            Back to queue
          </Button>
        </div>
      ) : (
        <>
          {/* Desktop split view */}
          <div className="hidden gap-4 lg:grid lg:grid-cols-5">
            <section className="lg:col-span-3" aria-label="Document viewer">
              <DocumentViewer
                documents={app.documents}
                findings={findings}
                activeId={activeDocId}
                onActiveChange={setActiveDocId}
              />
            </section>
            <section className="space-y-3 lg:col-span-2" aria-label="AI findings checklist">
              <FindingChecklist
                findings={findings}
                onAccept={handleAccept}
                onOverride={(f) => setOverrideTarget({ ...f, newResult: f.result })}
                isActive={(f) => f.documentType === app.documents.find((d) => d.id === activeDocId)?.documentType}
                disabled={offline}
              />
              {notesBox}
            </section>
          </div>

          {/* Mobile tabs */}
          <div className="lg:hidden">
            <Tabs defaultValue="document">
              <TabsList className="grid w-full grid-cols-3">
                <TabsTrigger value="document" className="min-h-[44px]">Document</TabsTrigger>
                <TabsTrigger value="findings" className="min-h-[44px]">Findings</TabsTrigger>
                <TabsTrigger value="actions" className="min-h-[44px]">Actions</TabsTrigger>
              </TabsList>
              <TabsContent value="document" className="pt-3">
                <DocumentViewer
                  documents={app.documents}
                  findings={findings}
                  activeId={activeDocId}
                  onActiveChange={setActiveDocId}
                />
              </TabsContent>
              <TabsContent value="findings" className="pt-3">
                <FindingChecklist
                  findings={findings}
                  onAccept={handleAccept}
                  onOverride={(f) => setOverrideTarget({ ...f, newResult: f.result })}
                  disabled={offline}
                />
              </TabsContent>
              <TabsContent value="actions" className="space-y-3 pt-3">
                {aiBanner}
                {notesBox}
              </TabsContent>
            </Tabs>
          </div>

          {actionBar}
        </>
      )}

      {/* Override modal — requires reason (min 10 chars) + new result */}
      <Dialog open={!!overrideTarget} onOpenChange={(o) => !o && setOverrideTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Override AI finding</DialogTitle>
            <DialogDescription>
              Overriding {overrideTarget?.documentType}. A reason of at least 10 characters is required and is recorded in the audit trail.
            </DialogDescription>
          </DialogHeader>
          <OverrideForm
            currentResult={overrideTarget?.result}
            busy={busy}
            disabled={offline}
            onCancel={() => setOverrideTarget(null)}
            onConfirm={handleOverride}
          />
        </DialogContent>
      </Dialog>

      <AddDeficiencyModal open={deficiencyOpen} onOpenChange={setDeficiencyOpen} onSubmit={handleAddDeficiency} busy={busy} disabled={offline} />
      <RaiseQueryModal open={queryOpen} onOpenChange={setQueryOpen} onSubmit={handleRaiseQuery} busy={busy} disabled={offline} />

      <ReasonModal
        open={rejectOpen}
        onOpenChange={setRejectOpen}
        title="Reject application"
        description="The college will be notified with your reason. This cannot be undone."
        confirmLabel="Confirm rejection"
        busy={busy}
        disabled={offline}
        onConfirm={handleReject}
      />

      <Dialog open={approveOpen} onOpenChange={setApproveOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Approve application</DialogTitle>
            <DialogDescription>Confirm the final decision for {app.id}.</DialogDescription>
          </DialogHeader>
          {(openDeficiencies > 0 || unreviewedFindings > 0) && (
            <div role="alert" className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm">
              <p className="mb-1 flex items-center gap-1.5 font-medium text-warning">
                <AlertTriangle className="h-4 w-4" aria-hidden /> Wait — check these first:
              </p>
              <ul className="list-inside list-disc text-xs text-muted-foreground">
                {openDeficiencies > 0 && <li>{openDeficiencies} open deficiency(ies)</li>}
                {unreviewedFindings > 0 && <li>{unreviewedFindings} AI finding(s) neither accepted nor overridden</li>}
              </ul>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setApproveOpen(false)} className="min-h-[44px]">Cancel</Button>
            <Button onClick={handleApprove} disabled={busy || offline} className="min-h-[44px] bg-success hover:opacity-90">
              {busy ? 'Approving…' : 'Confirm approval'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function OverrideForm({ currentResult, busy, disabled = false, onCancel, onConfirm }) {
  const [reason, setReason] = useState('');
  const [result, setResult] = useState(currentResult || DOCUMENT_CHECK_RESULT.MISMATCH);
  const [error, setError] = useState(null);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (reason.trim().length < 10) {
          setError('Reason must be at least 10 characters.');
          return;
        }
        onConfirm(reason.trim(), result);
      }}
      className="space-y-3"
    >
      <div className="space-y-1.5">
        <Label htmlFor="override-result">New result</Label>
        <select
          id="override-result"
          value={result}
          onChange={(e) => setResult(e.target.value)}
          className="min-h-[44px] w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {Object.values(DOCUMENT_CHECK_RESULT).map((r) => (
            <option key={r} value={r}>{r}</option>
          ))}
        </select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="override-reason">Reason (required)</Label>
        <Textarea
          id="override-reason"
          rows={4}
          value={reason}
          onChange={(e) => {
            setReason(e.target.value);
            if (error) setError(null);
          }}
          placeholder="Why is the AI result wrong?"
          aria-invalid={!!error}
          aria-describedby={error ? 'override-error' : undefined}
        />
        {error && <p id="override-error" role="alert" className="text-xs text-destructive">{error}</p>}
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel} className="min-h-[44px]">Cancel</Button>
        <Button type="submit" disabled={busy || disabled} className="min-h-[44px]">{busy ? 'Saving…' : 'Confirm override'}</Button>
      </DialogFooter>
    </form>
  );
}
