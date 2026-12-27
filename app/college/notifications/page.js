'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Bell, CheckCheck, CheckCircle2, Clock3, MessageSquare, RefreshCw } from 'lucide-react';
import { Breadcrumbs } from '@/components/shell/Breadcrumbs';
import { EmptyState, ErrorState } from '@/components/shared/States';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Pagination, PagerSkeleton, formatCollegeDate } from '@/components/college/CollegeControls';
import { collegeApi } from '@/lib/api/college';
import { useToast } from '@/hooks/use-toast';
import { useOffline } from '@/lib/useOffline';

const FILTERS = [
  { value: 'All', label: 'All' },
  { value: 'Unread', label: 'Unread' },
  { value: 'Deadline', label: 'Deadline' },
  { value: 'Query', label: 'Query' },
  { value: 'Status', label: 'Status' },
];

const ICONS = {
  Deadline: Clock3,
  Query: MessageSquare,
  Status: RefreshCw,
  System: Bell,
};

export default function CollegeNotificationsPage() {
  const [filter, setFilter] = useState('All');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const { toast } = useToast();
  const offline = useOffline();

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const response = await collegeApi.getNotifications({
      page,
      page_size: 10,
      unreadOnly: filter === 'Unread',
      type: ['Deadline', 'Query', 'Status'].includes(filter) ? filter : undefined,
    });
    if (response.ok) setResult(response.data);
    else setError(response.error || 'Unable to load notifications.');
    setLoading(false);
  }, [filter, page]);

  useEffect(() => { load(); }, [load]);

  const markRead = async (notification) => {
    if (offline) return;
    const response = await collegeApi.markNotificationRead(notification.id);
    if (!response.ok) {
      toast({ title: 'Could not mark notification as read', description: response.error, variant: 'destructive' });
      return;
    }
    toast({ title: 'Notification marked as read' });
    load();
  };

  const markAll = async () => {
    if (offline) return;
    setSaving(true);
    const response = await collegeApi.markAllNotificationsRead();
    setSaving(false);
    if (!response.ok) {
      toast({ title: 'Could not mark notifications as read', description: response.error, variant: 'destructive' });
      return;
    }
    toast({ title: 'All notifications marked as read' });
    load();
  };

  const hrefFor = (notification) => {
    if (notification.applicationId) return `/college/applications/${encodeURIComponent(notification.applicationId)}`;
    if (notification.type === 'Deadline') return '/college/deficiencies';
    if (notification.type === 'Query') return '/college/queries';
    return '/college/applications';
  };

  const items = result?.items || [];

  return (
    <div className="space-y-6">
      <Breadcrumbs />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">Notifications</h1>
          <p className="text-sm text-muted-foreground">Updates about deadlines, reviewer queries, and application status.</p>
        </div>
        <Button type="button" variant="outline" onClick={markAll} disabled={saving || offline}>
          <CheckCheck className="mr-2 h-4 w-4" /> {saving ? 'Marking…' : 'Mark all as read'}
        </Button>
      </div>
      {offline && <p role="status" className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm">Offline — notifications are read-only until you reconnect.</p>}

      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Notification filters">
        {FILTERS.map((option) => (
          <Button
            type="button"
            key={option.value}
            role="tab"
            aria-selected={filter === option.value}
            variant={filter === option.value ? 'default' : 'outline'}
            className="min-h-[44px] shrink-0"
            onClick={() => { setFilter(option.value); setPage(1); }}
          >
            {option.label}
          </Button>
        ))}
      </div>

      {loading ? <PagerSkeleton /> : error ? <ErrorState message={error} onRetry={load} /> : items.length === 0 ? (
        <EmptyState title="You're all caught up" description="No notifications match this filter." />
      ) : (
        <>
          <div className="space-y-3">
            {items.map((notification) => {
              const Icon = ICONS[notification.type] || Bell;
              return (
                <Card key={notification.id} className={!notification.read ? 'border-primary/30 bg-primary/[0.025]' : ''}>
                  <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-secondary text-primary"><Icon className="h-5 w-5" /></div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-semibold">{notification.title}</h2>
                        {!notification.read && <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">Unread</span>}
                      </div>
                      <p className="mt-1 text-sm text-muted-foreground">{notification.body || notification.message}</p>
                      <p className="mt-2 text-xs text-muted-foreground">{notification.type} · {formatCollegeDate(notification.createdAt || notification.created_at)}</p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button asChild variant="outline" size="sm"><Link href={hrefFor(notification)}>View related item</Link></Button>
                        {!notification.read && (
                          <Button type="button" variant="ghost" size="sm" onClick={() => markRead(notification)} disabled={offline}>
                            <CheckCircle2 className="mr-1.5 h-4 w-4" /> Mark read
                          </Button>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
          <Pagination pagination={result?.pagination} onPageChange={setPage} />
        </>
      )}
    </div>
  );
}
