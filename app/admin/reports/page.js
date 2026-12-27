'use client';

import { useEffect, useState } from 'react';
import { BarChart3, Printer } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { ExportButton } from '@/components/shared/ExportButton';
import { Spinner, EmptyState, ErrorState } from '@/components/shared/States';
import { adminApi } from '@/lib/api/client';
import { useAuth } from '@/lib/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { Breadcrumbs } from '@/components/shell/Breadcrumbs';

const TYPES = [
  { value: 'applications', label: 'Applications report' },
  { value: 'deficiencies', label: 'Deficiencies report' },
];

export default function Reports() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [type, setType] = useState('applications');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [rows, setRows] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  const preview = () => {
    setLoading(true);
    setError(null);
    adminApi
      .getReports(user, { type, from, to })
      .then((res) => (res.ok ? setRows(res.data) : setError(res.error)))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };

  useEffect(preview, [user, type, from, to]); // eslint-disable-line react-hooks/exhaustive-deps

  if (error) return <ErrorState message={error} onRetry={preview} />;

  const columns =
    type === 'applications'
      ? [
          { header: 'Application ID', accessor: 'id' },
          { header: 'College', accessor: 'collegeName' },
          { header: 'State', accessor: 'state' },
          { header: 'Course', accessor: 'course' },
          { header: 'Intake', accessor: 'intake' },
          { header: 'Status', accessor: 'status' },
          { header: 'Submitted', accessor: (r) => new Date(r.submittedAt).toLocaleDateString('en-IN') },
          { header: 'Deadline', accessor: (r) => new Date(r.deadline).toLocaleDateString('en-IN') },
        ]
      : [
          { header: 'Deficiency ID', accessor: 'id' },
          { header: 'Application', accessor: 'applicationId' },
          { header: 'Title', accessor: 'title' },
          { header: 'Severity', accessor: 'severity' },
          { header: 'Status', accessor: 'status' },
          { header: 'Deadline', accessor: (r) => new Date(r.deadline).toLocaleDateString('en-IN') },
        ];

  return (
    <div className="report-page space-y-4">
      <div className="no-print space-y-4">
        <Breadcrumbs />
        <div>
          <h1 className="text-2xl font-bold">Reports</h1>
          <p className="text-sm text-muted-foreground">Pick a report type and range, preview it, then export.</p>
        </div>
      </div>

      <div className="no-print grid gap-2 rounded-xl border border-border bg-card p-4 sm:grid-cols-2 lg:grid-cols-4" role="search">
        <div>
          <Label htmlFor="rep-type">Report type</Label>
          <select
            id="rep-type"
            value={type}
            onChange={(e) => setType(e.target.value)}
            className="mt-1 min-h-[44px] w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {TYPES.map((t) => (
              <option key={t.value} value={t.value}>{t.label}</option>
            ))}
          </select>
        </div>
        <div>
          <Label htmlFor="rep-from">From</Label>
          <Input id="rep-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="mt-1 min-h-[44px]" />
        </div>
        <div>
          <Label htmlFor="rep-to">To</Label>
          <Input id="rep-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} className="mt-1 min-h-[44px]" />
        </div>
        <div className="flex items-end gap-2">
          <Button onClick={preview} variant="outline" className="min-h-[44px] flex-1">
            {loading ? <Spinner /> : 'Preview'}
          </Button>
          <Button type="button" variant="outline" className="min-h-[44px] flex-1" onClick={() => window.print()} disabled={!rows?.length}>
            <Printer className="mr-2 h-4 w-4" aria-hidden /> Print
          </Button>
          <ExportButton rows={rows || []} columns={columns} filename={`${type}-report`} className="flex-1" />
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-12"><Spinner className="h-6 w-6" /></div>
      ) : !rows || rows.length === 0 ? (
        <EmptyState
          icon={BarChart3}
          title="Nothing to preview"
          description="No rows in the selected range. Adjust the filters and try again."
        />
      ) : (
        <section className="report-print-area">
          <div className="mb-4">
            <h1 className="text-2xl font-bold">ComplyDesk {type === 'applications' ? 'Applications' : 'Deficiencies'} Report</h1>
            <p className="text-sm text-muted-foreground">
              Generated {new Date().toLocaleDateString('en-IN')} · {rows.length} rows
            </p>
          </div>
          <p className="no-print text-xs text-muted-foreground">Preview — first 50 of {rows.length} rows.</p>
          <div className="hidden overflow-x-auto rounded-xl border border-border md:block print:block">
            <table className="w-full text-sm">
              <thead className="bg-muted/60 text-left text-xs text-muted-foreground">
                <tr>
                  {columns.map((c) => (
                    <th key={c.header} className="whitespace-nowrap p-3 font-medium">{c.header}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={r.id || i} className={`border-t border-border ${i >= 50 ? 'report-extra-row' : ''}`}>
                    {columns.map((c) => {
                      const v = typeof c.accessor === 'function' ? c.accessor(r) : r[c.accessor];
                      return <td key={c.header} className="whitespace-nowrap p-3">{v}</td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="space-y-3 md:hidden print:hidden" aria-label="Report preview cards">
            {rows.slice(0, 50).map((row, index) => (
              <article key={row.id || index} className="rounded-xl border border-border bg-card p-4">
                {columns.map((column) => {
                  const value = typeof column.accessor === 'function' ? column.accessor(row) : row[column.accessor];
                  return (
                    <div key={column.header} className="grid grid-cols-[minmax(0,7rem)_minmax(0,1fr)] gap-3 py-1.5 text-sm">
                      <span className="text-muted-foreground">{column.header}</span>
                      <span className="break-words font-medium">{value ?? '—'}</span>
                    </div>
                  );
                })}
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
