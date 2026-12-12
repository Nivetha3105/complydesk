'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ClipboardList, AlertTriangle, CheckCheck, Timer, Play } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { AnimatedCounter } from '@/components/shared/AnimatedCounter';
import { SLATimer } from '@/components/shared/SLATimer';
import { RiskStrip } from '@/components/shared/RiskStrip';
import { SkeletonGrid, EmptyState, ErrorState } from '@/components/shared/States';
import { reviewerApi } from '@/lib/api/client';
import { useAuth } from '@/lib/AuthContext';
import { Breadcrumbs } from '@/components/shell/Breadcrumbs';

export default function ReviewerDashboard() {
  const { user } = useAuth();
  const router = useRouter();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    setError(null);
    reviewerApi
      .getReviewerStats(user)
      .then((res) => (res.ok ? setData(res.data) : setError(res.error)))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };

  useEffect(load, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (loading) return <SkeletonGrid count={4} />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  const stats = [
    { label: 'Assigned to me', value: data.assignedToMe, icon: ClipboardList },
    { label: 'Near SLA breach', value: data.nearSlaBreach, icon: AlertTriangle },
    { label: 'Reviewed this week', value: data.reviewedThisWeek, icon: CheckCheck },
    { label: 'Avg review time', value: data.averageReviewTimeDays, icon: Timer, suffix: ' days' },
  ];

  const startNext = () => {
    if (data.nextReview) {
      router.push(`/reviewer/workspace/${data.nextReview.id}`);
    }
  };

  return (
    <div className="space-y-6">
      <Breadcrumbs />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">Reviewer Dashboard</h1>
          <p className="text-sm text-muted-foreground">Your queue, deadlines and throughput.</p>
        </div>
        <Button size="lg" className="min-h-[48px]" onClick={startNext} disabled={!data.nextReview}>
          <Play className="mr-1 h-5 w-5" aria-hidden /> Start next review
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="rounded-xl border border-border bg-card p-4">
            <s.icon className="mb-2 h-5 w-5 text-primary" aria-hidden />
            <p className="font-mono text-2xl font-bold">
              <AnimatedCounter value={s.value} />
              {s.suffix || ''}
            </p>
            <p className="text-xs text-muted-foreground">{s.label}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="text-base">Items near SLA breach</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {data.nearSlaItems.length === 0 && (
              <EmptyState icon={CheckCheck} title="Nothing at risk" description="No assigned items are close to their SLA deadline." />
            )}
            {data.nearSlaItems.map((item) => (
              <Link
                key={item.id}
                href={`/reviewer/workspace/${item.id}`}
                className="flex items-center gap-3 rounded-lg border border-border p-3 transition-colors hover:bg-muted"
              >
                <RiskStrip risk={item.risk} />
                <div className="min-w-0 flex-1">
                  <p className="font-mono text-sm font-semibold">{item.id}</p>
                  <p className="truncate text-sm text-muted-foreground">{item.collegeName}</p>
                </div>
                <SLATimer dueAt={item.slaDueAt} />
              </Link>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base">Reviews per day (last 7 days)</CardTitle></CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.reviewsPerDay}>
                <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="reviews" fill="hsl(var(--chart-1))" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
