'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Search, UserPlus, X, ClipboardList } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { RiskStrip } from '@/components/shared/RiskStrip';
import { SLATimer } from '@/components/shared/SLATimer';
import { Spinner, EmptyState, ErrorState } from '@/components/shared/States';
import { reviewerApi } from '@/lib/api/client';
import { useAuth } from '@/lib/AuthContext';
import { useOffline } from '@/lib/useOffline';
import { useToast } from '@/hooks/use-toast';
import { Breadcrumbs } from '@/components/shell/Breadcrumbs';
import {
  APPLICATION_STATUS, RISK_LEVELS, INDIAN_STATES,
} from '@/lib/constants';
import { cn } from '@/lib/utils';

const PAGE_SIZE = 8;

const priorityRank = { High: 0, Medium: 1, Low: 2 };

export default function ReviewQueue() {
  const { user } = useAuth();
  const offline = useOffline();
  const { toast } = useToast();
  const router = useRouter();
  const searchParams = useSearchParams();

  const [rows, setRows] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [state, setState] = useState('all');
  const [risk, setRisk] = useState('all');
  const [assignment, setAssignment] = useState('all');
  const [sortBy, setSortBy] = useState('priority');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState([]);
  const [assigning, setAssigning] = useState(false);

  const load = () => {
    setLoading(true);
    setError(null);
    reviewerApi
      .getReviewQueue(user, { search, status, state, risk, assignment })
      .then((res) => (res.ok ? setRows(res.data) : setError(res.error)))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };

  // debounce search a little
  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [search, status, state, risk, assignment]); // eslint-disable-line react-hooks/exhaustive-deps

  const sorted = useMemo(() => {
    if (!rows) return [];
    const copy = [...rows];
    if (sortBy === 'priority') {
      copy.sort((a, b) => {
        const aOver = new Date(a.slaDueAt).getTime() < Date.now();
        const bOver = new Date(b.slaDueAt).getTime() < Date.now();
        if (aOver !== bOver) return aOver ? -1 : 1;
        if (a.risk !== b.risk) {
          const rOrder = { High: 0, Medium: 1, Low: 2 };
          return rOrder[a.risk] - rOrder[b.risk];
        }
        return priorityRank[a.priority] - priorityRank[b.priority];
      });
    } else if (sortBy === 'submitted') {
      copy.sort((a, b) => new Date(b.submittedAt) - new Date(a.submittedAt));
    } else if (sortBy === 'sla') {
      copy.sort((a, b) => new Date(a.slaDueAt) - new Date(b.slaDueAt));
    }
    return copy;
  }, [rows, sortBy]);

  const pageCount = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const visible = sorted.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  useEffect(() => setPage(1), [search, status, state, risk, assignment, sortBy]);

  const allVisibleSelected = visible.length > 0 && visible.every((r) => selected.includes(r.id));
  const toggleAll = () => {
    setSelected(allVisibleSelected ? [] : visible.map((r) => r.id));
  };
  const toggleRow = (id) => {
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  };

  const assignSelected = async () => {
    if (offline) {
      toast({ title: 'You are offline', description: 'Reconnect to assign applications.', variant: 'destructive' });
      return;
    }
    setAssigning(true);
    const res = await reviewerApi.assignToMe(user, selected);
    setAssigning(false);
    if (res.ok) {
      toast({ title: `Assigned ${res.data.updated.length} application(s) to you` });
      setSelected([]);
      load();
    } else {
      toast({ title: 'Could not assign', description: res.error, variant: 'destructive' });
    }
  };

  if (error) return <ErrorState message={error} onRetry={load} />;

  return (
    <div className="space-y-4">
      <Breadcrumbs />
      <div>
        <h1 className="text-2xl font-bold">Review Queue</h1>
        <p className="text-sm text-muted-foreground">Assign and prioritize applications awaiting review.</p>
      </div>
      {offline && <p role="status" className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm">Offline — queue data is read-only. Reconnect to assign applications.</p>}

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5" role="search">
        <div className="relative sm:col-span-2 lg:col-span-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ID, college, state…"
            aria-label="Search queue"
            className="min-h-[44px] pl-9"
          />
        </div>
        <div>
          <Label className="sr-only" htmlFor="f-status">Status filter</Label>
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger id="f-status" className="min-h-[44px]"><SelectValue placeholder="Status" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              {Object.values(APPLICATION_STATUS).map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className="sr-only" htmlFor="f-state">State filter</Label>
          <Select value={state} onValueChange={setState}>
            <SelectTrigger id="f-state" className="min-h-[44px]"><SelectValue placeholder="State" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All states</SelectItem>
              {INDIAN_STATES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className="sr-only" htmlFor="f-risk">Risk filter</Label>
          <Select value={risk} onValueChange={setRisk}>
            <SelectTrigger id="f-risk" className="min-h-[44px]"><SelectValue placeholder="Risk" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All risk</SelectItem>
              {Object.values(RISK_LEVELS).map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className="sr-only" htmlFor="f-assign">Assignment filter</Label>
          <Select value={assignment} onValueChange={setAssignment}>
            <SelectTrigger id="f-assign" className="min-h-[44px]"><SelectValue placeholder="Assignment" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Everyone</SelectItem>
              <SelectItem value="mine">Assigned to me</SelectItem>
              <SelectItem value="unassigned">Unassigned</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-12"><Spinner className="h-6 w-6" /></div>
      ) : visible.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="Queue is clear"
          description="No applications match the current filters."
        />
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden overflow-x-auto rounded-xl border border-border md:block">
            <table className="w-full text-sm">
              <thead className="bg-muted/60 text-left text-xs text-muted-foreground">
                <tr>
                  <th className="p-3"><Checkbox checked={allVisibleSelected} onCheckedChange={toggleAll} aria-label="Select all visible" /></th>
                  <th className="p-3 font-medium">Application</th>
                  <th className="p-3 font-medium">College</th>
                  <th className="p-3 font-medium">Status</th>
                  <th className="p-3 font-medium">Risk</th>
                  <th className="p-3 font-medium">Priority</th>
                  <th className="p-3 font-medium">Submitted</th>
                  <th className="p-3 font-medium">SLA</th>
                  <th className="p-3 font-medium">Assigned to</th>
                  <th className="p-3 font-medium sr-only">Actions</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((r) => (
                  <tr key={r.id} className="border-t border-border">
                    <td className="p-3"><Checkbox checked={selected.includes(r.id)} onCheckedChange={() => toggleRow(r.id)} aria-label={`Select ${r.id}`} /></td>
                    <td className="p-3 font-mono text-xs font-semibold">{r.id}</td>
                    <td className="p-3">
                      <p className="max-w-[180px] truncate">{r.collegeName}</p>
                      <p className="text-xs text-muted-foreground">{r.state}</p>
                    </td>
                    <td className="p-3"><StatusBadge status={r.status} /></td>
                    <td className="p-3"><span className="flex items-center gap-2"><RiskStrip risk={r.risk} /> {r.risk}</span></td>
                    <td className="p-3 text-xs font-medium">{r.priority}</td>
                    <td className="p-3 font-mono text-xs">{new Date(r.submittedAt).toLocaleDateString('en-IN')}</td>
                    <td className="p-3"><SLATimer dueAt={r.slaDueAt} /></td>
                    <td className="p-3 text-xs">{r.assignedTo || <span className="text-muted-foreground">Unassigned</span>}</td>
                    <td className="p-3">
                      <div className="flex justify-end gap-2">
                        {r.assignedTo !== user?.name && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="min-h-[44px]"
                            disabled={offline}
                            title={offline ? 'Reconnect to assign applications.' : undefined}
                            onClick={async () => {
                              if (offline) return;
                              const res = await reviewerApi.assignToMe(user, [r.id]);
                              if (res.ok) { toast({ title: `Assigned ${r.id} to you` }); load(); }
                            }}
                          >
                            <UserPlus className="h-4 w-4" aria-hidden />
                            <span className="sr-only">Assign {r.id} to me</span>
                          </Button>
                        )}
                        <Button size="sm" className="min-h-[44px]" onClick={() => router.push(`/reviewer/workspace/${r.id}`)}>
                          Open review
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile stacked cards */}
          <div className="space-y-3 md:hidden">
            {visible.map((r) => (
              <div key={r.id} className="rounded-xl border border-border bg-card p-4">
                <div className="mb-2 flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2">
                    <Checkbox checked={selected.includes(r.id)} onCheckedChange={() => toggleRow(r.id)} aria-label={`Select ${r.id}`} />
                    <div>
                      <p className="font-mono text-sm font-semibold">{r.id}</p>
                      <p className="text-sm text-muted-foreground">{r.collegeName}</p>
                      <p className="text-xs text-muted-foreground">{r.state} · {r.priority} priority</p>
                    </div>
                  </div>
                  <StatusBadge status={r.status} />
                </div>
                <div className="mb-3 flex items-center justify-between text-xs">
                  <span className="flex items-center gap-2"><RiskStrip risk={r.risk} /> Risk: {r.risk}</span>
                  <SLATimer dueAt={r.slaDueAt} />
                </div>
                <div className="flex gap-2">
                  <Button size="sm" className="min-h-[44px] flex-1" onClick={() => router.push(`/reviewer/workspace/${r.id}`)}>
                    Open review
                  </Button>
                  {r.assignedTo !== user?.name && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="min-h-[44px] flex-1"
                      onClick={async () => {
                        const res = await reviewerApi.assignToMe(user, [r.id]);
                        if (res.ok) { toast({ title: `Assigned ${r.id} to you` }); load(); }
                      }}
                    >
                      <UserPlus className="mr-1 h-4 w-4" aria-hidden /> Assign to me
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {pageCount > 1 && (
            <nav aria-label="Pagination" className="flex items-center justify-center gap-2">
              <Button variant="outline" size="sm" className="min-h-[44px]" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                Previous
              </Button>
              <span className="font-mono text-sm">{page} / {pageCount}</span>
              <Button variant="outline" size="sm" className="min-h-[44px]" disabled={page >= pageCount} onClick={() => setPage((p) => p + 1)}>
                Next
              </Button>
            </nav>
          )}
        </>
      )}

      {/* Sticky bulk action bar */}
      {selected.length > 0 && (
        <div
          className="safe-bottom fixed inset-x-0 bottom-16 z-30 flex items-center justify-between gap-3 border-t border-border bg-card p-3 md:bottom-0"
          role="toolbar"
          aria-label="Bulk actions"
        >
          <span className="text-sm font-medium">{selected.length} selected</span>
          <div className="flex gap-2">
            <Button variant="ghost" className="min-h-[44px]" onClick={() => setSelected([])}>
              <X className="mr-1 h-4 w-4" aria-hidden /> Clear selection
            </Button>
            <Button className="min-h-[44px]" onClick={assignSelected} disabled={assigning || offline} title={offline ? 'Unavailable offline' : undefined} aria-disabled={offline}>
              {assigning ? <Spinner /> : (<><UserPlus className="mr-1 h-4 w-4" aria-hidden /> Assign to me</>)}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
