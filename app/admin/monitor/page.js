'use client';

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { ShieldCheck, Bell } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { FilterBar } from '@/components/shared/FilterBar';
import { RiskStrip } from '@/components/shared/RiskStrip';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { Spinner, EmptyState, ErrorState } from '@/components/shared/States';
import { ExportButton } from '@/components/shared/ExportButton';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import {
  Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle,
} from '@/components/ui/drawer';
import { adminApi } from '@/lib/api/client';
import { useAuth } from '@/lib/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { Breadcrumbs } from '@/components/shell/Breadcrumbs';
import { RISK_LEVELS, INDIAN_STATES } from '@/lib/constants';

export default function ComplianceMonitor() {
  const { user } = useAuth();
  const { toast } = useToast();
  const searchParams = useSearchParams();

  const [rows, setRows] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [state, setState] = useState('all');
  const [risk, setRisk] = useState('all');
  const [selectedIds, setSelectedIds] = useState([]);
  const [reminderFor, setReminderFor] = useState([]);
  const [reminderMessage, setReminderMessage] = useState(
    'Hello {college}, please review your pending compliance items. Next deadline: {deadline} ({days_left} days left).'
  );
  const [reminderChannels, setReminderChannels] = useState({ in_app: true, email: false });
  const [sendingReminder, setSendingReminder] = useState(false);
  const [collegeToView, setCollegeToView] = useState(null);
  const [collegeDetails, setCollegeDetails] = useState(null);
  const [collegeDetailsError, setCollegeDetailsError] = useState(null);
  const [loadingCollegeDetails, setLoadingCollegeDetails] = useState(false);
  const [collegeDetailsRetry, setCollegeDetailsRetry] = useState(0);
  const collegeToViewId = collegeToView?.id;

  useEffect(() => {
    if (!collegeToViewId) {
      setCollegeDetails(null);
      setCollegeDetailsError(null);
      return undefined;
    }

    let cancelled = false;
    setLoadingCollegeDetails(true);
    setCollegeDetailsError(null);
    adminApi.getCollegeDetails(user, collegeToViewId)
      .then((res) => {
        if (cancelled) return;
        if (res.ok) setCollegeDetails(res.data);
        else setCollegeDetailsError(res.error);
      })
      .catch((requestError) => {
        if (!cancelled) setCollegeDetailsError(requestError.message);
      })
      .finally(() => {
        if (!cancelled) setLoadingCollegeDetails(false);
      });
    return () => { cancelled = true; };
  }, [user, collegeToViewId, collegeDetailsRetry]);

  // Deep link from the Risk Heatmap: ?state=X&risk=Y
  useEffect(() => {
    const qState = searchParams.get('state');
    const qRisk = searchParams.get('risk');
    if (qState) setState(qState);
    if (qRisk && Object.values(RISK_LEVELS).includes(qRisk)) setRisk(qRisk);
  }, [searchParams]);

  const load = () => {
    setLoading(true);
    setError(null);
    adminApi
      .getComplianceMonitor(user, { search, state, risk })
      .then((res) => (res.ok ? setRows(res.data) : setError(res.error)))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [search, state, risk]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => setSelectedIds([]), [search, state, risk]);

  const openReminder = (colleges) => {
    setReminderFor(colleges);
  };

  const sendReminder = async () => {
    if (reminderFor.length === 0 || !Object.values(reminderChannels).some(Boolean)) return;
    setSendingReminder(true);
    const res = await adminApi.sendReminder(
      user,
      reminderFor.map((college) => college.id),
      reminderMessage,
      Object.entries(reminderChannels).filter(([, enabled]) => enabled).map(([channel]) => channel)
    );
    setSendingReminder(false);
    if (res.ok) {
      toast({
        title: res.data.email_skipped && res.data.sent_count === 0 ? 'Reminder not delivered' : 'Reminder sent',
        description: res.data.email_skipped
          ? `Sent in-app to ${res.data.sent_count} college recipient(s). Email was skipped because SMTP is not configured.`
          : `Sent to ${res.data.sent_count} college recipient(s).`,
        variant: res.data.email_skipped && res.data.sent_count === 0 ? 'destructive' : undefined,
      });
      setReminderFor([]);
    } else {
      toast({ title: 'Could not send reminder', description: res.error, variant: 'destructive' });
    }
  };

  const toggleCollege = (id) => {
    setSelectedIds((current) => current.includes(id)
      ? current.filter((selectedId) => selectedId !== id)
      : [...current, id]);
  };

  if (error) return <ErrorState message={error} onRetry={load} />;

  const visibleRows = rows || [];
  const allVisibleSelected = visibleRows.length > 0 && visibleRows.every((college) => selectedIds.includes(college.id));

  const exportColumns = [
    { header: 'College', accessor: 'name' },
    { header: 'State', accessor: 'state' },
    { header: 'Risk', accessor: 'risk' },
    { header: 'Open deficiencies', accessor: 'openDeficiencies' },
    { header: 'Overdue', accessor: 'overdueDeficiencies' },
  ];

  return (
    <div className="space-y-4">
      <Breadcrumbs />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">Compliance Monitor</h1>
          <p className="text-sm text-muted-foreground">Risk posture and activity across all colleges.</p>
        </div>
        <ExportButton rows={rows || []} columns={exportColumns} filename="compliance-monitor" />
      </div>

      <FilterBar
        search={search}
        onSearch={setSearch}
        searchLabel="Search college, state or ID…"
        filters={[
          {
            key: 'state',
            label: 'State',
            value: state,
            onChange: setState,
            options: [{ value: 'all', label: 'All states' }, ...INDIAN_STATES.map((s) => ({ value: s, label: s }))],
          },
          {
            key: 'risk',
            label: 'Risk',
            value: risk,
            onChange: setRisk,
            options: [{ value: 'all', label: 'All risk' }, ...Object.values(RISK_LEVELS).map((r) => ({ value: r, label: r }))],
          },
        ]}
      />

      {loading ? (
        <div className="flex justify-center py-12"><Spinner className="h-6 w-6" /></div>
      ) : !rows || rows.length === 0 ? (
        <EmptyState
          icon={ShieldCheck}
          title="No colleges match"
          description="Try clearing the search or filters."
        />
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden overflow-x-auto rounded-xl border border-border md:block">
            <table className="w-full text-sm">
              <thead className="bg-muted/60 text-left text-xs text-muted-foreground">
                <tr>
                  <th className="p-3">
                    <Checkbox
                      checked={allVisibleSelected}
                      onCheckedChange={() => setSelectedIds(allVisibleSelected ? [] : visibleRows.map((college) => college.id))}
                      aria-label="Select all visible colleges"
                    />
                  </th>
                  <th className="p-3 font-medium">College</th>
                  <th className="p-3 font-medium">State</th>
                  <th className="p-3 font-medium">Risk</th>
                  <th className="p-3 font-medium">Open</th>
                  <th className="p-3 font-medium">Overdue</th>
                  <th className="p-3 font-medium">Last activity</th>
                  <th className="p-3 font-medium sr-only">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.id} className="border-t border-border">
                  <td className="p-3">
                    <Checkbox checked={selectedIds.includes(c.id)} onCheckedChange={() => toggleCollege(c.id)} aria-label={`Select ${c.name}`} />
                  </td>
                    <td className="p-3">
                      <p className="max-w-[220px] truncate font-medium">{c.name}</p>
                      <p className="font-mono text-xs text-muted-foreground">{c.id}</p>
                    </td>
                    <td className="p-3">{c.state}</td>
                    <td className="p-3"><span className="flex items-center gap-2"><RiskStrip risk={c.risk} /> {c.risk}</span></td>
                    <td className="p-3 font-mono">{c.openDeficiencies}</td>
                    <td className={`p-3 font-mono font-semibold ${c.overdueDeficiencies > 0 ? 'text-destructive' : ''}`}>{c.overdueDeficiencies}</td>
                    <td className="p-3 font-mono text-xs">{c.lastActivity ? new Date(c.lastActivity).toLocaleDateString('en-IN') : 'Not available'}</td>
                    <td className="p-3 text-right">
                      <div className="flex justify-end gap-2">
                        <Button variant="outline" size="sm" className="min-h-[44px]" onClick={() => setCollegeToView(c)}>View college</Button>
                        <Button variant="outline" size="sm" className="min-h-[44px]" onClick={() => openReminder([c])} aria-label={`Send reminder to ${c.name}`}>
                          <Bell className="mr-1 h-4 w-4" aria-hidden /> Send reminder
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <div className="space-y-3 md:hidden">
            {rows.map((c) => (
              <div key={c.id} className="rounded-xl border border-border bg-card p-4">
                <div className="mb-2 flex items-start gap-2">
                  <Checkbox checked={selectedIds.includes(c.id)} onCheckedChange={() => toggleCollege(c.id)} aria-label={`Select ${c.name}`} />
                  <RiskStrip risk={c.risk} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{c.name}</p>
                    <p className="font-mono text-xs text-muted-foreground">{c.id} · {c.state}</p>
                  </div>
                  <StatusBadge status={c.risk} />
                </div>
                <div className="mb-3 flex items-center justify-between text-xs text-muted-foreground">
                  <span>Open: <span className="font-mono font-semibold text-foreground">{c.openDeficiencies}</span></span>
                  <span>
                    Overdue: <span className={`font-mono font-semibold ${c.overdueDeficiencies > 0 ? 'text-destructive' : 'text-foreground'}`}>{c.overdueDeficiencies}</span>
                  </span>
                  <span>Active: {c.lastActivity ? new Date(c.lastActivity).toLocaleDateString('en-IN') : 'Not available'}</span>
                </div>
                <div className="flex gap-2">
                  <Button variant="outline" className="min-h-[44px] flex-1" onClick={() => setCollegeToView(c)}>View college</Button>
                  <Button variant="outline" className="min-h-[44px] flex-1" onClick={() => openReminder([c])}>
                    <Bell className="mr-1 h-4 w-4" aria-hidden /> Send reminder
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {selectedIds.length > 0 && (
        <div className="safe-bottom fixed inset-x-0 bottom-16 z-30 flex items-center justify-between gap-3 border-t border-border bg-card p-3 md:bottom-0">
          <span className="text-sm font-medium">{selectedIds.length} selected</span>
          <div className="flex gap-2">
            <Button type="button" variant="ghost" className="min-h-[44px]" onClick={() => setSelectedIds([])}>Clear selection</Button>
            <Button type="button" className="min-h-[44px]" onClick={() => openReminder(visibleRows.filter((college) => selectedIds.includes(college.id)))}>
              <Bell className="mr-2 h-4 w-4" aria-hidden /> Send reminder to selected
            </Button>
          </div>
        </div>
      )}

      <Dialog open={reminderFor.length > 0} onOpenChange={(open) => !open && !sendingReminder && setReminderFor([])}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Send compliance reminder</DialogTitle>
            <DialogDescription>
              Sending to {reminderFor.length === 1 ? reminderFor[0]?.name : `${reminderFor.length} selected colleges`}.
              Placeholders are filled for each recipient.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="reminder-message">Message</Label>
              <Textarea id="reminder-message" rows={5} value={reminderMessage} onChange={(event) => setReminderMessage(event.target.value)} maxLength={1000} />
              <p className="text-xs text-muted-foreground">Available placeholders: {'{college}'}, {'{deadline}'}, {'{days_left}'}.</p>
            </div>
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Channels</legend>
              <label className="flex min-h-10 items-center gap-2 text-sm">
                <Checkbox checked={reminderChannels.in_app} onCheckedChange={(checked) => setReminderChannels((current) => ({ ...current, in_app: Boolean(checked) }))} />
                In-app
              </label>
              <label className="flex min-h-10 items-center gap-2 text-sm">
                <Checkbox checked={reminderChannels.email} onCheckedChange={(checked) => setReminderChannels((current) => ({ ...current, email: Boolean(checked) }))} />
                Email
              </label>
              <p className="text-xs text-muted-foreground">Email delivery requires SMTP settings on the backend.</p>
            </fieldset>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setReminderFor([])} disabled={sendingReminder}>Cancel</Button>
            <Button type="button" onClick={sendReminder} disabled={sendingReminder || !reminderMessage.trim() || !Object.values(reminderChannels).some(Boolean)}>
              {sendingReminder ? <Spinner /> : <Bell className="mr-2 h-4 w-4" aria-hidden />}
              {sendingReminder ? 'Sending…' : 'Send reminder'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Drawer direction="right" open={Boolean(collegeToView)} onOpenChange={(open) => !open && setCollegeToView(null)}>
        <DrawerContent className="ml-auto h-full max-h-none w-full max-w-md rounded-l-xl">
          <DrawerHeader>
            <DrawerTitle>College details</DrawerTitle>
            <DrawerDescription>{collegeToView?.id}</DrawerDescription>
          </DrawerHeader>
          {collegeToView && (
            <div className="space-y-4 overflow-y-auto px-4 pb-6">
              <div>
                <h2 className="text-xl font-semibold">{collegeToView.name}</h2>
                <p className="text-sm text-muted-foreground">{collegeToView.state}</p>
              </div>
              <dl className="grid grid-cols-2 gap-3">
                <div className="rounded-lg border border-border p-3"><dt className="text-xs text-muted-foreground">Risk</dt><dd className="mt-1 font-medium">{collegeToView.risk}</dd></div>
                <div className="rounded-lg border border-border p-3"><dt className="text-xs text-muted-foreground">Applications</dt><dd className="mt-1 font-mono font-medium">{collegeToView.applicationsCount ?? '—'}</dd></div>
                <div className="rounded-lg border border-border p-3"><dt className="text-xs text-muted-foreground">Open deficiencies</dt><dd className="mt-1 font-mono font-medium">{collegeToView.openDeficiencies}</dd></div>
                <div className="rounded-lg border border-border p-3"><dt className="text-xs text-muted-foreground">Overdue</dt><dd className="mt-1 font-mono font-medium">{collegeToView.overdueDeficiencies}</dd></div>
              </dl>
              <p className="text-sm text-muted-foreground">Last activity: {collegeToView.lastActivity ? new Date(collegeToView.lastActivity).toLocaleDateString('en-IN') : 'Not available'}</p>
              <Button type="button" className="w-full" onClick={() => { setCollegeToView(null); openReminder([collegeToView]); }}>
                <Bell className="mr-2 h-4 w-4" aria-hidden /> Send reminder
              </Button>
              {loadingCollegeDetails ? (
                <div className="flex justify-center py-6"><Spinner className="h-6 w-6" /></div>
              ) : collegeDetailsError ? (
                <div className="space-y-2 rounded-lg border border-destructive/40 p-3" role="alert">
                  <p className="text-sm text-destructive">{collegeDetailsError}</p>
                  <Button type="button" variant="outline" className="min-h-[44px]" onClick={() => setCollegeDetailsRetry((value) => value + 1)}>Retry</Button>
                </div>
              ) : collegeDetails && (
                <>
                  <section className="space-y-2">
                    <h3 className="text-sm font-semibold">Applications</h3>
                    {collegeDetails.applications.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No applications found.</p>
                    ) : collegeDetails.applications.map((application) => (
                      <div key={application.id} className="rounded-lg border border-border p-3">
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-mono text-xs font-semibold">{application.id}</p>
                          <StatusBadge status={application.status} />
                        </div>
                        <p className="mt-1 text-sm">{application.course || application.type}</p>
                      </div>
                    ))}
                  </section>
                  <section className="space-y-2">
                    <h3 className="text-sm font-semibold">Deficiencies</h3>
                    {collegeDetails.deficiencies.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No deficiencies found.</p>
                    ) : collegeDetails.deficiencies.map((deficiency) => (
                      <div key={deficiency.id} className="rounded-lg border border-border p-3">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-medium">{deficiency.title}</p>
                          <StatusBadge status={deficiency.status} />
                        </div>
                        <p className="mt-1 font-mono text-xs text-muted-foreground">{deficiency.id} · {deficiency.applicationId}</p>
                      </div>
                    ))}
                  </section>
                  <section className="space-y-2">
                    <h3 className="text-sm font-semibold">Recent timeline</h3>
                    {collegeDetails.timeline.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No status activity yet.</p>
                    ) : (
                      <ol className="space-y-3 border-l border-border pl-4">
                        {collegeDetails.timeline.map((event) => (
                          <li key={event.id} className="relative text-sm">
                            <span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-primary" aria-hidden />
                            <p className="font-medium">{event.fromStatus ? `${event.fromStatus} → ` : ''}{event.toStatus}</p>
                            <p className="text-xs text-muted-foreground">
                              {event.application_id} · {event.createdAt ? new Date(event.createdAt).toLocaleDateString('en-IN') : 'Date unavailable'}
                            </p>
                          </li>
                        ))}
                      </ol>
                    )}
                  </section>
                </>
              )}
            </div>
          )}
        </DrawerContent>
      </Drawer>
    </div>
  );
}
