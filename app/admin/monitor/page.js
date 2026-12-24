'use client';

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { ShieldCheck, Bell } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { FilterBar } from '@/components/shared/FilterBar';
import { RiskStrip } from '@/components/shared/RiskStrip';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { Spinner, EmptyState, ErrorState } from '@/components/shared/States';
import { ExportButton } from '@/components/shared/ExportButton';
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
  const [reminderFor, setReminderFor] = useState(null);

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

  const sendReminder = async (college) => {
    const res = await adminApi.sendReminder(user, college.id);
    if (res.ok) {
      toast({ title: 'Reminder sent', description: `${college.name} will receive a compliance nudge.` });
      setReminderFor(null);
    } else {
      toast({ title: 'Could not send reminder', description: res.error, variant: 'destructive' });
    }
  };

  if (error) return <ErrorState message={error} onRetry={load} />;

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
                      <p className="max-w-[220px] truncate font-medium">{c.name}</p>
                      <p className="font-mono text-xs text-muted-foreground">{c.id}</p>
                    </td>
                    <td className="p-3">{c.state}</td>
                    <td className="p-3"><span className="flex items-center gap-2"><RiskStrip risk={c.risk} /> {c.risk}</span></td>
                    <td className="p-3 font-mono">{c.openDeficiencies}</td>
                    <td className={`p-3 font-mono font-semibold ${c.overdueDeficiencies > 0 ? 'text-destructive' : ''}`}>{c.overdueDeficiencies}</td>
                    <td className="p-3 font-mono text-xs">{c.lastActivity ? new Date(c.lastActivity).toLocaleDateString('en-IN') : 'Not available'}</td>
                    <td className="p-3 text-right">
                      <Button variant="outline" size="sm" className="min-h-[44px]" onClick={() => sendReminder(c)} aria-label={`Send reminder to ${c.name}`}>
                        <Bell className="mr-1 h-4 w-4" aria-hidden /> Send reminder
                      </Button>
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
                <Button variant="outline" className="min-h-[44px] w-full" onClick={() => sendReminder(c)}>
                  <Bell className="mr-1 h-4 w-4" aria-hidden /> Send reminder
                </Button>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
