'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { FileText, AlertTriangle, CalendarClock, CheckCircle2, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { AnimatedCounter } from '@/components/shared/AnimatedCounter';
import { CountdownRing } from '@/components/shared/CountdownRing';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { SkeletonGrid, EmptyState, ErrorState } from '@/components/shared/States';
import { api } from '@/lib/api/client';
import { Breadcrumbs } from '@/components/shell/Breadcrumbs';

export default function CollegeDashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    setError(null);
    api
      .getDashboard('college')
      .then((res) => (res.ok ? setData(res.data) : setError(res.error)))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };

  useEffect(load, []);

  if (loading) return <SkeletonGrid count={4} />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  const stats = [
    { label: 'Active applications', value: data.stats.activeApplications, icon: FileText, href: '/college/applications' },
    { label: 'Open deficiencies', value: data.stats.openDeficiencies, icon: AlertTriangle, href: '/college/deficiencies' },
    { label: 'Due this week', value: data.stats.dueThisWeek, icon: CalendarClock, href: '/college/applications' },
    { label: 'Approved', value: data.stats.approved, icon: CheckCircle2, href: '/college/applications' },
  ];

  return (
    <div className="space-y-6">
      <Breadcrumbs />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">College Dashboard</h1>
          <p className="text-sm text-muted-foreground">Compliance snapshot for your institution.</p>
        </div>
        <Button asChild size="lg" className="min-h-[48px]">
          <Link href="/college/applications/new">
            <Plus className="mr-1 h-5 w-5" aria-hidden /> New Application
          </Link>
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <Link key={s.label} href={s.href} className="card-hover rounded-xl border border-border bg-card p-4">
            <s.icon className="mb-2 h-5 w-5 text-primary" aria-hidden />
            <p className="font-mono text-2xl font-bold">
              <AnimatedCounter value={s.value} />
            </p>
            <p className="text-xs text-muted-foreground">{s.label}</p>
          </Link>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="text-base">Next deadlines</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {data.deadlines.length === 0 && <EmptyState title="No upcoming deadlines" />}
            {data.deadlines.map((d) => (
              <div key={d.id} className="flex items-center gap-4 rounded-lg border border-border p-3">
                <CountdownRing deadline={d.deadline} />
                <div className="min-w-0">
                  <p className="font-mono text-sm font-semibold">{d.label}</p>
                  <p className="truncate text-sm text-muted-foreground">{d.sub}</p>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base">Recent notifications</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {data.notifications.length === 0 && <EmptyState title="All caught up" />}
            {data.notifications.map((n) => (
              <div key={n.id} className="flex items-start justify-between gap-3 rounded-lg border border-border p-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium">{n.title}</p>
                  <p className="truncate text-sm text-muted-foreground">{n.body}</p>
                </div>
                {!n.read && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary" aria-label="Unread" />}
              </div>
            ))}
            <Button asChild variant="ghost" className="w-full">
              <Link href="/college/notifications">View all</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
