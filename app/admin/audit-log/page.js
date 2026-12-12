'use client';

import { useEffect, useState } from 'react';
import { ScrollText } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { FilterBar } from '@/components/shared/FilterBar';
import { ExportButton } from '@/components/shared/ExportButton';
import { Spinner, EmptyState, ErrorState } from '@/components/shared/States';
import { adminApi } from '@/lib/api/client';
import { useAuth } from '@/lib/AuthContext';
import { Breadcrumbs } from '@/components/shell/Breadcrumbs';
import { ROLE_LABELS } from '@/lib/constants';

const ACTIONS = [
  'all',
  'Approved application',
  'Rejected application',
  'Raised query',
  'Uploaded document',
  'Added deficiency',
  'Changed alert rule',
  'Logged in',
  'Exported report',
  'Sent reminder',
  'Added user',
  'Changed role',
  'Updated checklist',
  'Sent test alert',
];

export default function AuditLog() {
  const { user } = useAuth();
  const [rows, setRows] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [userFilter, setUserFilter] = useState('all');
  const [action, setAction] = useState('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const load = () => {
    setLoading(true);
    setError(null);
    adminApi
      .getAuditLog(user, { user: userFilter, action, from, to })
      .then((res) => (res.ok ? setRows(res.data) : setError(res.error)))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };

  useEffect(load, [user, userFilter, action, from, to]); // eslint-disable-line react-hooks/exhaustive-deps

  if (error) return <ErrorState message={error} onRetry={load} />;

  const users = [...new Set((rows || []).map((r) => r.user))].sort();
  const exportColumns = [
    { header: 'When', accessor: (r) => new Date(r.createdAt).toLocaleString('en-IN') },
    { header: 'User', accessor: 'user' },
    { header: 'Role', accessor: (r) => ROLE_LABELS[r.role] || r.role },
    { header: 'Action', accessor: 'action' },
    { header: 'Target', accessor: 'target' },
  ];

  return (
    <div className="space-y-4">
      <Breadcrumbs />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">Audit Log</h1>
          <p className="text-sm text-muted-foreground">Every sensitive action, recorded.</p>
        </div>
        <ExportButton rows={rows || []} columns={exportColumns} filename="audit-log" />
      </div>

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4" role="search">
        <div>
          <Label className="sr-only" htmlFor="al-user">Filter by user</Label>
          <select
            id="al-user"
            value={userFilter}
            onChange={(e) => setUserFilter(e.target.value)}
            className="min-h-[44px] w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="all">All users</option>
            {users.map((u) => (
              <option key={u} value={u}>{u}</option>
            ))}
          </select>
        </div>
        <div>
          <Label className="sr-only" htmlFor="al-action">Filter by action</Label>
          <select
            id="al-action"
            value={action}
            onChange={(e) => setAction(e.target.value)}
            className="min-h-[44px] w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {ACTIONS.map((a) => (
              <option key={a} value={a}>{a === 'all' ? 'All actions' : a}</option>
            ))}
          </select>
        </div>
        <div>
          <Label htmlFor="al-from" className="sr-only">From date</Label>
          <Input id="al-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From date" className="min-h-[44px]" />
        </div>
        <div>
          <Label htmlFor="al-to" className="sr-only">To date</Label>
          <Input id="al-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To date" className="min-h-[44px]" />
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-12"><Spinner className="h-6 w-6" /></div>
      ) : !rows || rows.length === 0 ? (
        <EmptyState icon={ScrollText} title="No log entries" description="No activity matches these filters." />
      ) : (
        <>
          <div className="hidden overflow-x-auto rounded-xl border border-border md:block">
            <table className="w-full text-sm">
              <thead className="bg-muted/60 text-left text-xs text-muted-foreground">
                <tr>
                  <th className="p-3 font-medium">When</th>
                  <th className="p-3 font-medium">User</th>
                  <th className="p-3 font-medium">Action</th>
                  <th className="p-3 font-medium">Target</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-t border-border">
                    <td className="p-3 font-mono text-xs">{new Date(r.createdAt).toLocaleString('en-IN')}</td>
                    <td className="p-3">
                      <p className="font-medium">{r.user}</p>
                      <Badge variant="outline" className="mt-0.5 text-[10px]">{ROLE_LABELS[r.role] || r.role}</Badge>
                    </td>
                    <td className="p-3">{r.action}</td>
                    <td className="p-3 font-mono text-xs">{r.target}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="space-y-3 md:hidden">
            {rows.map((r) => (
              <div key={r.id} className="rounded-xl border border-border bg-card p-4">
                <p className="text-sm font-medium">{r.action}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {r.user} · {ROLE_LABELS[r.role] || r.role} · target <span className="font-mono">{r.target}</span>
                </p>
                <p className="mt-1 font-mono text-xs text-muted-foreground">{new Date(r.createdAt).toLocaleString('en-IN')}</p>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
