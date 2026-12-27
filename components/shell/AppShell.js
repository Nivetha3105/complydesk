'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  LayoutDashboard, FileText, AlertTriangle, MessageSquare, Bell, Users,
  ShieldCheck, ScrollText, BarChart3, Settings, ClipboardList, ChevronLeft,
  Search, Moon, Sun, LogOut, User, RefreshCcw, Menu, X, BellRing,
} from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import { useTheme } from '@/lib/ThemeContext';
import { ROLES, ROLE_LABELS, APP_NAME, DEMO_ACCOUNTS } from '@/lib/constants';
import { cn } from '@/lib/utils';
import { CommandPalette } from './CommandPalette';
import { NotificationBell } from './NotificationBell';
import { useToast } from '@/hooks/use-toast';
import { USE_MOCK } from '@/lib/api/transport';

const NAV = [
  { href: '/college', label: 'Dashboard', icon: LayoutDashboard, roles: [ROLES.COLLEGE] },
  { href: '/college/applications', label: 'My Applications', icon: FileText, roles: [ROLES.COLLEGE] },
  { href: '/college/deficiencies', label: 'Deficiencies', icon: AlertTriangle, roles: [ROLES.COLLEGE] },
  { href: '/college/queries', label: 'Queries', icon: MessageSquare, roles: [ROLES.COLLEGE] },
  { href: '/college/notifications', label: 'Notifications', icon: Bell, roles: [ROLES.COLLEGE] },
  { href: '/reviewer', label: 'Dashboard', icon: LayoutDashboard, roles: [ROLES.REVIEWER] },
  { href: '/reviewer/queue', label: 'Review Queue', icon: ClipboardList, roles: [ROLES.REVIEWER] },
  { href: '/reviewer/workspace', label: 'Review Workspace', icon: FileText, roles: [ROLES.REVIEWER] },
  { href: '/admin', label: 'Dashboard', icon: LayoutDashboard, roles: [ROLES.ADMIN] },
  { href: '/admin/monitor', label: 'Compliance Monitor', icon: ShieldCheck, roles: [ROLES.ADMIN] },
  { href: '/admin/alert-rules', label: 'Alert Rules', icon: BellRing, roles: [ROLES.ADMIN] },
  { href: '/admin/checklist', label: 'Checklist Editor', icon: ClipboardList, roles: [ROLES.ADMIN] },
  { href: '/admin/users', label: 'User Management', icon: Users, roles: [ROLES.ADMIN] },
  { href: '/admin/audit-log', label: 'Audit Log', icon: ScrollText, roles: [ROLES.ADMIN] },
  { href: '/admin/reports', label: 'Reports', icon: BarChart3, roles: [ROLES.ADMIN] },
  { href: '/settings', label: 'Profile & Settings', icon: Settings, roles: [ROLES.COLLEGE, ROLES.REVIEWER, ROLES.ADMIN] },
];

function isNavItemActive(pathname, role, item) {
  return item.href === `/${role}`
    ? pathname === item.href
    : pathname === item.href || pathname.startsWith(item.href + '/');
}

export function AppShell({ children }) {
  const { user, logout, switchRole } = useAuth();
  const { resolvedTheme, setTheme } = useTheme();
  const pathname = usePathname();
  const router = useRouter();
  const { toast } = useToast();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);

  const items = NAV.filter((n) => user && n.roles.includes(user.role));
  const mobileItems = items.slice(0, 3);
  const moreIsActive = !mobileItems.some((item) => isNavItemActive(pathname, user?.role, item));

  useEffect(() => setMobileOpen(false), [pathname]);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (!user) return children;

  const doLogout = () => {
    logout();
    toast({ title: 'Logged out', description: 'See you soon.' });
    router.push('/login');
  };

  const currentRoleLabel = ROLE_LABELS[user.role] || user.role;

  const Sidebar = (
    <aside
      className={cn(
        'flex h-full flex-col border-r border-border bg-card transition-all duration-200 ease-soft',
        collapsed ? 'w-full md:w-16' : 'w-full md:w-60'
      )}
    >
      <div className="flex h-14 items-center justify-between px-3">
        {!collapsed && (
          <Link href="/" className="flex items-center gap-2 font-heading text-lg font-bold">
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-primary font-mono text-xs font-bold text-primary-foreground">
              CD
            </span>
            {APP_NAME}
          </Link>
        )}
        <button
          onClick={() => setCollapsed((c) => !c)}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="hidden rounded-md p-1.5 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:block"
        >
          <ChevronLeft className={cn('h-4 w-4 transition-transform', collapsed && 'rotate-180')} />
        </button>
        <button
          onClick={() => setMobileOpen(false)}
          aria-label="Close menu"
          className="min-h-[44px] min-w-[44px] rounded-md p-1.5 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>
      <nav className="flex-1 space-y-1 overflow-y-auto px-2 py-2" aria-label="Main navigation">
        {items.map((item) => {
          const active = isNavItemActive(pathname, user.role, item);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex min-h-[44px] items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                active ? 'bg-primary/15 text-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                collapsed && 'justify-center px-2'
              )}
              title={collapsed ? item.label : undefined}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden />
              {!collapsed && item.label}
            </Link>
          );
        })}
      </nav>
      <div className="border-t border-border p-3">
        {!collapsed && (
          <p className="mb-1 px-1 text-xs text-muted-foreground">
            Signed in as <span className="font-medium text-foreground">{user.name}</span>
            <br />
            Role: {currentRoleLabel}
          </p>
        )}
      </div>
    </aside>
  );

  return (
    <div className="flex h-dvh-safe flex-col md:flex-row">
      <div className="hidden md:block">{Sidebar}</div>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex md:hidden" role="dialog" aria-modal="true" aria-label="Main menu">
          <div className="absolute inset-0 bg-foreground/50" onClick={() => setMobileOpen(false)} aria-hidden />
          <div className="safe-top relative z-50 h-dvh w-full">{Sidebar}</div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="safe-top sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-border bg-background/95 px-3 backdrop-blur max-sm:h-auto max-sm:min-h-[calc(3.5rem+env(safe-area-inset-top))] md:px-6">
          <button
            onClick={() => setMobileOpen(true)}
            aria-label="Open menu"
            className="min-h-[44px] min-w-[44px] rounded-md p-2 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>
          <button
            onClick={() => setPaletteOpen(true)}
            className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2 rounded-lg border border-border bg-card px-3 text-sm text-muted-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:max-w-md"
          >
            <Search className="h-4 w-4" aria-hidden />
            <span className="truncate">Search applications…</span>
            <kbd className="ml-auto hidden rounded border border-border px-1.5 font-mono text-[10px] md:inline">Ctrl K</kbd>
          </button>
          <div className="ml-auto flex items-center gap-1">
            <button
              onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
              aria-label={resolvedTheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="min-h-[44px] min-w-[44px] rounded-md p-2 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {resolvedTheme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
            </button>
            <NotificationBell />
            <div className="group relative">
              <button
                aria-label="Profile menu"
                aria-haspopup="menu"
                className="flex h-11 w-11 items-center justify-center rounded-full bg-primary/20 font-mono text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {(user.name || 'U').slice(0, 2).toUpperCase()}
              </button>
              <div
                role="menu"
                className="invisible absolute right-0 z-50 mt-1 w-52 rounded-lg border border-border bg-card py-1 opacity-0 shadow-md transition-all group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100"
              >
                <Link href="/settings" role="menuitem" className="flex min-h-[44px] items-center gap-2 px-3 text-sm hover:bg-muted">
                  <User className="h-4 w-4" /> My profile
                </Link>
                {USE_MOCK && (
                  <>
                    <div className="border-t border-border px-3 pt-2 pb-1 text-xs text-muted-foreground">Switch demo role</div>
                    {Object.values(ROLES).map((r) => (
                      <button
                        key={r}
                        role="menuitem"
                        onClick={() => {
                          switchRole(r);
                          toast({ title: `Now viewing as ${ROLE_LABELS[r]}` });
                          router.push(`/${r}`);
                        }}
                        className="flex min-h-[44px] w-full items-center gap-2 px-3 text-sm hover:bg-muted"
                      >
                        <RefreshCcw className="h-4 w-4" /> {ROLE_LABELS[r]}
                      </button>
                    ))}
                  </>
                )}
                <button
                  role="menuitem"
                  onClick={doLogout}
                  className="flex min-h-[44px] w-full items-center gap-2 border-t border-border px-3 text-sm text-destructive hover:bg-muted"
                >
                  <LogOut className="h-4 w-4" /> Logout
                </button>
              </div>
            </div>
          </div>
        </header>

        <main className="page-fade flex-1 overflow-y-auto p-4 pb-[calc(6rem+env(safe-area-inset-bottom))] md:p-6 md:pb-6">{children}</main>
      </div>

      <nav
        aria-label="Bottom navigation"
        className="safe-bottom fixed inset-x-0 bottom-0 z-30 flex h-[calc(4rem+env(safe-area-inset-bottom))] items-stretch justify-around border-t border-border bg-card md:hidden"
      >
        {mobileItems.map((item, idx) => {
          if (!item) return null;
          const active = isNavItemActive(pathname, user.role, item);
          const Icon = item.icon;
          return (
            <Link
              key={`${item.href}-${idx}`}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex min-h-[44px] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-1 text-[10px] font-medium',
                active ? 'text-primary' : 'text-muted-foreground'
              )}
            >
              <Icon className="h-5 w-5" aria-hidden />
              <span className="truncate">{item.label.split(' ')[0]}</span>
            </Link>
          );
        })}
        <button
          type="button"
          aria-label="More navigation"
          aria-pressed={moreIsActive}
          onClick={() => setMobileOpen(true)}
          className={cn(
            'flex min-h-[44px] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-1 text-[10px] font-medium',
            moreIsActive ? 'text-primary' : 'text-muted-foreground'
          )}
        >
          <Menu className="h-5 w-5" aria-hidden />
          <span>More</span>
        </button>
      </nav>

      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} navItems={items} />
    </div>
  );
}
