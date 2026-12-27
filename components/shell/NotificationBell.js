'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Bell, CheckCheck, CalendarClock, MessageSquare, RefreshCcw, Megaphone } from 'lucide-react';
import { accountApi } from '@/lib/api/client';
import { useToast } from '@/hooks/use-toast';
import { NOTIFICATION_TYPES } from '@/lib/constants';
import { cn } from '@/lib/utils';
import { useOffline } from '@/lib/useOffline';

const TYPE_ICONS = {
  [NOTIFICATION_TYPES.DEADLINE]: CalendarClock,
  [NOTIFICATION_TYPES.QUERY]: MessageSquare,
  [NOTIFICATION_TYPES.STATUS]: RefreshCcw,
  [NOTIFICATION_TYPES.SYSTEM]: Megaphone,
};

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const { toast } = useToast();
  const offline = useOffline();
  const rootRef = useRef(null);

  const refresh = useCallback(() => {
    accountApi.getNotifications().then((res) => {
      if (res.ok) setItems(res.data);
    });
  }, []);

  useEffect(() => {
    const refreshWhenVisible = () => {
      if (!document.hidden) refresh();
    };
    refreshWhenVisible();
    const timer = setInterval(refreshWhenVisible, 30000);
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, [refresh]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    const onClick = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClick);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClick);
    };
  }, [open]);

  const unread = items.filter((n) => !n.read).length;
  const latest = items.slice(0, 5);

  const markAll = async () => {
    if (offline) return;
    const res = await accountApi.markAllNotificationsRead();
    if (res.ok) {
      setItems(res.data);
      toast({ title: 'All notifications marked as read' });
    }
  };

  const targetHref = (n) => {
    if (n.type === NOTIFICATION_TYPES.QUERY) return '/college/queries';
    if (n.type === NOTIFICATION_TYPES.DEADLINE) return '/college/deficiencies';
    return '/college/applications';
  };

  return (
    <div className="relative" ref={rootRef}>
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}
        aria-expanded={open}
        aria-haspopup="menu"
        className="relative min-h-[44px] min-w-[44px] rounded-md p-2 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Bell className="h-5 w-5" aria-hidden />
        {unread > 0 && (
          <span
            className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 font-mono text-[9px] font-bold text-destructive-foreground"
            aria-hidden
          >
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Notifications"
          className="fixed inset-x-2 top-16 z-50 rounded-xl border border-border bg-card p-2 shadow-lg sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-80"
        >
          <div className="flex items-center justify-between px-2 py-1">
            <p className="text-sm font-semibold">Notifications</p>
            <button
              onClick={markAll}
              disabled={offline}
              className="flex min-h-[44px] items-center gap-1 rounded px-1.5 text-xs text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
            >
              <CheckCheck className="h-3.5 w-3.5" aria-hidden /> {offline ? 'Offline' : 'Mark all read'}
            </button>
          </div>
          <div className="max-h-80 overflow-y-auto">
            {latest.length === 0 && (
              <p className="px-2 py-6 text-center text-sm text-muted-foreground">Nothing here yet.</p>
            )}
            {latest.map((n) => {
              const Icon = TYPE_ICONS[n.type] || Megaphone;
              return (
                <Link
                  key={n.id}
                  href={targetHref(n)}
                  role="menuitem"
                  onClick={() => setOpen(false)}
                  className={cn(
                    'flex min-h-[52px] items-start gap-2.5 rounded-lg px-2 py-2 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    !n.read && 'bg-primary/5'
                  )}
                >
                  <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', !n.read ? 'text-primary' : 'text-muted-foreground')} aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{n.title}</span>
                    <span className="block truncate text-xs text-muted-foreground">{n.body}</span>
                  </span>
                  {!n.read && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-primary" aria-label="Unread" />}
                </Link>
              );
            })}
          </div>
          <Link
            href="/college/notifications"
            onClick={() => setOpen(false)}
            className="block border-t border-border px-2 py-2 text-center text-sm font-medium text-primary hover:underline"
          >
            View all
          </Link>
        </div>
      )}
    </div>
  );
}
