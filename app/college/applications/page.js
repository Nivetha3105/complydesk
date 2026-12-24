'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Eye, FilePlus2, Search, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { EmptyState, ErrorState } from '@/components/shared/States';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { Breadcrumbs } from '@/components/shell/Breadcrumbs';
import { Pagination, PagerSkeleton, SelectField, formatCollegeDate } from '@/components/college/CollegeControls';
import { collegeApi } from '@/lib/api/college';
import { APPLICATION_STATUS } from '@/lib/constants';
import { useToast } from '@/hooks/use-toast';

const STATUSES = ['All', ...Object.values(APPLICATION_STATUS)];

export default function CollegeApplicationsPage() {
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('All');
  const [sort, setSort] = useState('-submittedAt');
  const [page, setPage] = useState(1);
  const [withdrawTarget, setWithdrawTarget] = useState(null);
  const [withdrawing, setWithdrawing] = useState(false);
  const { toast } = useToast();

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const response = await collegeApi.getApplications({
      page,
      page_size: 10,
      search,
      status: status === 'All' ? undefined : status,
      sort,
    });
    if (response.ok) setResult(response.data);
    else setError(response.error || 'Unable to load applications.');
    setLoading(false);
  }, [page, search, sort, status]);

  useEffect(() => { load(); }, [load]);

  const withdraw = async () => {
    if (!withdrawTarget) return;
    setWithdrawing(true);
    const response = await collegeApi.withdrawDraft(withdrawTarget.id);
    setWithdrawing(false);
    if (!response.ok) {
      toast({ title: 'Could not withdraw draft', description: response.error, variant: 'destructive' });
      return;
    }
    setWithdrawTarget(null);
    toast({ title: 'Draft withdrawn' });
    load();
  };

  const items = result?.items || [];
  const actions = (application) => (
    <div className="flex flex-wrap gap-2">
      <Button asChild variant="outline" size="sm">
        <Link href={`/college/applications/${encodeURIComponent(application.id)}`}>
          <Eye className="mr-1.5 h-4 w-4" aria-hidden /> View
        </Link>
      </Button>
      {application.status === APPLICATION_STATUS.DRAFT && (
        <Button variant="destructive" size="sm" onClick={() => setWithdrawTarget(application)}>
          <Trash2 className="mr-1.5 h-4 w-4" aria-hidden /> Withdraw draft
        </Button>
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      <Breadcrumbs />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">My Applications</h1>
          <p className="text-sm text-muted-foreground">Track applications and continue saved drafts.</p>
        </div>
        <Button asChild className="min-h-[44px]">
          <Link href="/college/applications/new"><FilePlus2 className="mr-2 h-4 w-4" /> New application</Link>
        </Button>
      </div>

      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_12rem_12rem]">
          <label className="relative">
            <span className="sr-only">Search applications</span>
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              value={search}
              onChange={(event) => { setSearch(event.target.value); setPage(1); }}
              className="pl-9"
              placeholder="Search ID, course, or status"
            />
          </label>
          <SelectField
            label="Status"
            value={status}
            onChange={(value) => { setStatus(value); setPage(1); }}
            options={STATUSES.map((value) => ({ value, label: value === 'All' ? 'All statuses' : value }))}
          />
          <SelectField
            label="Sort"
            value={sort}
            onChange={(value) => { setSort(value); setPage(1); }}
            options={[
              { value: '-submittedAt', label: 'Newest first' },
              { value: 'submittedAt', label: 'Oldest first' },
              { value: '-id', label: 'Application ID (Z–A)' },
              { value: 'id', label: 'Application ID (A–Z)' },
            ]}
          />
        </CardContent>
      </Card>

      {loading ? <PagerSkeleton /> : error ? <ErrorState message={error} onRetry={load} /> : items.length === 0 ? (
        <EmptyState
          title="No applications found"
          description="Try changing your search or filters, or start a new application."
          action={<Button asChild><Link href="/college/applications/new">Start application</Link></Button>}
        />
      ) : (
        <>
          <div className="space-y-3 md:hidden">
            {items.map((application) => (
              <Card key={application.id}>
                <CardContent className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-mono text-sm font-semibold">{application.id}</p>
                      <p className="mt-1 truncate text-sm text-muted-foreground">{application.course || application.type}</p>
                    </div>
                    <StatusBadge status={application.status} />
                  </div>
                  <div className="text-sm text-muted-foreground">
                    <p>Intake: {application.intake || application.academic_year || '—'}</p>
                    <p>Updated: {formatCollegeDate(application.updatedAt || application.updated_at || application.submittedAt)}</p>
                  </div>
                  {actions(application)}
                </CardContent>
              </Card>
            ))}
          </div>
          <div className="hidden overflow-hidden rounded-xl border border-border bg-card md:block">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">Application</th>
                    <th className="px-4 py-3">Course</th>
                    <th className="px-4 py-3">Intake</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Updated</th>
                    <th className="px-4 py-3">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {items.map((application) => (
                    <tr key={application.id}>
                      <td className="px-4 py-3 font-mono font-medium">{application.id}</td>
                      <td className="px-4 py-3">{application.course || application.type || '—'}</td>
                      <td className="px-4 py-3">{application.intake || application.academic_year || '—'}</td>
                      <td className="px-4 py-3"><StatusBadge status={application.status} /></td>
                      <td className="px-4 py-3">{formatCollegeDate(application.updatedAt || application.updated_at || application.submittedAt)}</td>
                      <td className="px-4 py-3">{actions(application)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <Pagination pagination={result?.pagination} onPageChange={setPage} />
        </>
      )}

      <ConfirmDialog
        open={Boolean(withdrawTarget)}
        onOpenChange={(open) => !open && setWithdrawTarget(null)}
        title="Withdraw this draft?"
        description={`This permanently removes draft ${withdrawTarget?.id || ''} and its uploaded documents.`}
        confirmLabel="Withdraw draft"
        destructive
        busy={withdrawing}
        onConfirm={withdraw}
      />
    </div>
  );
}
