'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  FileText, Hourglass, AlertTriangle, CalendarX2, BadgeCheck, Bell,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend, BarChart, Bar,
} from 'recharts';
import { KPICard } from '@/components/shared/KPICard';
import { RiskHeatmap } from '@/components/shared/RiskHeatmap';
import { ExportButton } from '@/components/shared/ExportButton';
import { SkeletonGrid, EmptyState, ErrorState } from '@/components/shared/States';
import { adminApi } from '@/lib/api/client';
import { useAuth } from '@/lib/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { Breadcrumbs } from '@/components/shell/Breadcrumbs';

const RANGES = [
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
  { value: '90d', label: 'Last 90 days' },
  { value: 'all', label: 'All time' },
];

export default function AdminDashboard() {
  const { user } = useAuth();
  const { toast } = useToast();
  const router = useRouter();
  const [range, setRange] = useState('all');
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    setError(null);
    adminApi
      .getAdminDashboard(user, range)
      .then((res) => (res.ok ? setData(res.data) : setError(res.error)))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };

  useEffect(load, [user, range]); // eslint-disable-line react-hooks/exhaustive-deps

  const sendReminder = async (collegeId, name) => {
    const res = await adminApi.sendReminder(user, collegeId);
    if (res.ok) toast({ title: 'Reminder sent', description: `${name} will receive a compliance nudge.` });
    else toast({ title: 'Could not send reminder', description: res.error, variant: 'destructive' });
  };

  if (loading) return <SkeletonGrid count={4} />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  const { kpis } = data;
  const exportColumns = [
    { header: 'Metric', accessor: 'label' },
    { header: 'Value', accessor: 'value' },
  ];
  const exportRows = [
    { label: 'Total applications', value: kpis.totalApplications },
    { label: 'Pending review', value: kpis.pendingReview },
    { label: 'Open deficiencies', value: kpis.openDeficiencies },
    { label: 'Overdue deficiencies', value: kpis.overdueDeficiencies },
    { label: 'Approval rate %', value: kpis.approvalRate },
  ];

  return (
    <div className="space-y-6">
      <Breadcrumbs />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">Admin Dashboard</h1>
          <p className="text-sm text-muted-foreground">System-wide compliance health.</p>
        </div>
        <div className="flex items-center gap-2">
          <div>
            <Label htmlFor="dash-range" className="sr-only">Date range</Label>
            <Select value={range} onValueChange={setRange}>
              <SelectTrigger id="dash-range" className="min-h-[44px] w-40"><SelectValue /></SelectTrigger>
              <SelectContent>
                {RANGES.map((r) => (
                  <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <ExportButton rows={exportRows} columns={exportColumns} filename="complydesk-dashboard" />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <KPICard label="Total applications" value={kpis.totalApplications} icon={FileText} />
        <KPICard label="Pending review" value={kpis.pendingReview} icon={Hourglass} />
        <KPICard label="Open deficiencies" value={kpis.openDeficiencies} icon={AlertTriangle} tone="warning" />
        <KPICard label="Overdue deficiencies" value={kpis.overdueDeficiencies} icon={CalendarX2} tone="danger" />
        <KPICard label="Approval rate" value={kpis.approvalRate} suffix="%" icon={BadgeCheck} tone="success" />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="text-base">Applications per month</CardTitle></CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.trend}>
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Line type="monotone" dataKey="applications" stroke="hsl(var(--chart-1))" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base">Status distribution</CardTitle></CardHeader>
          <CardContent className="h-64">
            {data.statusDistribution.length === 0 ? (
              <EmptyState title="No applications in this range" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={data.statusDistribution} dataKey="count" nameKey="status" innerRadius={45} outerRadius={75} paddingAngle={2}>
                    {data.statusDistribution.map((_, i) => (
                      <Cell key={i} fill={`hsl(var(--chart-${(i % 5) + 1}))`} />
                    ))}
                  </Pie>
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base">Deficiencies by category</CardTitle></CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.deficiencyByCategory} layout="vertical">
                <XAxis type="number" allowDecimals={false} />
                <YAxis dataKey="category" width={140} tick={{ fontSize: 10 }} />
                <Tooltip />
                <Bar dataKey="count" fill="hsl(var(--chart-2))" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base">Risk heatmap — states × risk level</CardTitle></CardHeader>
          <CardContent>
            <RiskHeatmap
              heat={data.heatmap}
              onCellClick={(state, risk) => router.push(`/admin/monitor?state=${encodeURIComponent(state)}&risk=${risk}`)}
            />
            <p className="mt-2 text-xs text-muted-foreground">Tip: click a cell to open the Compliance Monitor filtered by that state and risk.</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">Top overdue colleges</CardTitle>
          <Bell className="h-4 w-4 text-muted-foreground" aria-hidden />
        </CardHeader>
        <CardContent className="space-y-2">
          {data.topOverdue.length === 0 && <EmptyState title="No overdue items" />}
          {data.topOverdue.map((c) => (
            <div key={c.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-border p-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{c.name}</p>
                <p className="text-xs text-muted-foreground">{c.state} · {c.overdueDeficiencies} overdue of {c.openDeficiencies} open</p>
              </div>
              <Button
                variant="outline"
                size="sm"
                className="min-h-[44px]"
                onClick={() => sendReminder(c.id, c.name)}
                aria-label={`Send reminder to ${c.name}`}
              >
                <Bell className="mr-1 h-4 w-4" aria-hidden /> Send reminder
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
