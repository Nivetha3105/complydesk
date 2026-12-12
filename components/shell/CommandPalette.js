'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Command } from 'cmdk';
import { Search, Clock } from 'lucide-react';
import { accountApi } from '@/lib/api/client';
import { useAuth } from '@/lib/AuthContext';
import { ROLES } from '@/lib/constants';

const RECENTS_KEY = 'complydesk_recent_nav';

function pushRecent(href, label) {
  try {
    const raw = JSON.parse(window.localStorage.getItem(RECENTS_KEY) || '[]');
    const next = [{ href, label }, ...raw.filter((r) => r.href !== href)].slice(0, 5);
    window.localStorage.setItem(RECENTS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

function readRecent() {
  try {
    return JSON.parse(window.localStorage.getItem(RECENTS_KEY) || '[]');
  } catch {
    return [];
  }
}

export function CommandPalette({ open, onOpenChange, navItems = [] }) {
  const router = useRouter();
  const { user } = useAuth();
  const [apps, setApps] = useState([]);
  const [query, setQuery] = useState('');
  const [recents, setRecents] = useState([]);

  useEffect(() => {
    if (!open) return;
    setRecents(readRecent());
    accountApi.globalSearch(user, '').then((res) => {
      if (res.ok) setApps(res.data);
    });
  }, [open, user]);

  const quickActions = useMemo(() => {
    if (!user) return [];
    if (user.role === ROLES.COLLEGE) {
      return [{ label: 'New Application', href: '/college/applications/new' }];
    }
    if (user.role === ROLES.REVIEWER) {
      return [
        { label: 'Start next review', href: '/reviewer' },
        { label: 'Open review queue', href: '/reviewer/queue' },
      ];
    }
    if (user.role === ROLES.ADMIN) {
      return [
        { label: 'Send reminder (Compliance Monitor)', href: '/admin/monitor' },
        { label: 'Add alert rule', href: '/admin/alert-rules' },
      ];
    }
    return [];
  }, [user]);

  const filteredNav = useMemo(
    () => navItems.filter((n) => !query || n.label.toLowerCase().includes(query.toLowerCase())),
    [navItems, query]
  );

  const filteredApps = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return apps.slice(0, 6);
    return apps
      .filter((a) => a.id.toLowerCase().includes(q) || a.collegeName.toLowerCase().includes(q))
      .slice(0, 6);
  }, [apps, query]);

  if (!open) return null;

  const go = (href, label) => {
    pushRecent(href, label);
    onOpenChange(false);
    router.push(href);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-[12vh]"
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
    >
      <div className="absolute inset-0 bg-foreground/60" onClick={() => onOpenChange(false)} aria-hidden />
      <Command
        loop
        className="relative z-10 w-full max-w-lg overflow-hidden rounded-xl border border-border bg-card shadow-xl"
      >
        <div className="flex items-center gap-2 border-b border-border px-3">
          <Search className="h-4 w-4 text-muted-foreground" aria-hidden />
          <Command.Input
            value={query}
            onValueChange={setQuery}
            autoFocus
            placeholder="Jump to page, search applications, run actions…"
            className="h-12 w-full bg-transparent text-sm outline-none"
            aria-label="Search"
          />
        </div>
        <Command.List className="max-h-80 overflow-y-auto p-2">
          <Command.Empty className="px-3 py-6 text-center text-sm text-muted-foreground">
            No results found.
          </Command.Empty>

          {recents.length > 0 && !query && (
            <Command.Group
              heading="Recent"
              className="px-1 [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:text-muted-foreground"
            >
              {recents.map((r) => (
                <Command.Item
                  key={r.href}
                  value={r.label}
                  onSelect={() => go(r.href, r.label)}
                  className="flex min-h-[40px] cursor-pointer items-center gap-2 rounded-md px-3 text-sm hover:bg-muted"
                >
                  <Clock className="h-4 w-4" aria-hidden /> {r.label}
                </Command.Item>
              ))}
            </Command.Group>
          )}

          {quickActions.length > 0 && (
            <Command.Group
              heading="Quick actions"
              className="px-1 [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:text-muted-foreground"
            >
              {quickActions
                .filter((a) => !query || a.label.toLowerCase().includes(query.toLowerCase()))
                .map((a) => (
                  <Command.Item
                    key={a.href}
                    value={a.label}
                    onSelect={() => go(a.href, a.label)}
                    className="flex min-h-[40px] cursor-pointer items-center gap-2 rounded-md px-3 text-sm hover:bg-muted"
                  >
                    {a.label}
                  </Command.Item>
                ))}
            </Command.Group>
          )}

          {filteredNav.length > 0 && (
            <Command.Group
              heading="Pages"
              className="px-1 [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:text-muted-foreground"
            >
              {filteredNav.map((item) => (
                <Command.Item
                  key={item.href}
                  value={item.label}
                  onSelect={() => go(item.href, item.label)}
                  className="flex min-h-[40px] cursor-pointer items-center gap-2 rounded-md px-3 text-sm hover:bg-muted"
                >
                  <item.icon className="h-4 w-4" aria-hidden />
                  {item.label}
                </Command.Item>
              ))}
            </Command.Group>
          )}

          {filteredApps.length > 0 && (
            <Command.Group
              heading="Applications"
              className="px-1 [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:text-muted-foreground"
            >
              {filteredApps.map((a) => (
                <Command.Item
                  key={a.id}
                  value={`${a.id} ${a.collegeName}`}
                  onSelect={() => go(`/applications/${a.id}`, a.id)}
                  className="flex min-h-[40px] cursor-pointer items-center justify-between rounded-md px-3 text-sm hover:bg-muted"
                >
                  <span className="truncate">{a.collegeName}</span>
                  <span className="ml-2 font-mono text-xs text-muted-foreground">{a.id}</span>
                </Command.Item>
              ))}
            </Command.Group>
          )}
        </Command.List>
      </Command>
    </div>
  );
}
