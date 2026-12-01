'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  Users,
  Wallet,
  School,
  BarChart3,
  Settings,
  LogOut,
  Menu,
  X,
  Moon,
  Sun,
  Monitor,
  CalendarDays,
  ChevronRight,
  ChevronDown,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { cn } from '@/lib/utils';
import { getTodayBS } from '@/lib/nepali-date';
import { useTheme, type Theme } from './theme-provider';
import { SchoolCrest } from '@/components/ui/school-crest';
import { NotificationBell } from './notification-bell';
import type { UserProfile, UserRole } from '@/types/database';

interface AppShellProps {
  user: UserProfile;
  schoolName: string;
  schoolLogoUrl?: string | null;
  currency?: string;
  children: React.ReactNode;
}

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: UserRole[];
}

const NAV_ITEMS: NavItem[] = [
  {
    href: '/',
    label: 'Dashboard',
    icon: LayoutDashboard,
    roles: ['Administrator', 'Principal', 'Accountant', 'Teacher', 'Receptionist'],
  },
  {
    href: '/students',
    label: 'Students',
    icon: Users,
    roles: ['Administrator', 'Principal', 'Accountant', 'Teacher', 'Receptionist'],
  },
  {
    href: '/fees',
    label: 'Fees & Billing',
    icon: Wallet,
    roles: ['Administrator', 'Principal', 'Accountant', 'Receptionist'],
  },
  {
    href: '/classes',
    label: 'Classes & Sessions',
    icon: School,
    roles: ['Administrator', 'Principal', 'Accountant', 'Teacher', 'Receptionist'],
  },
  {
    href: '/reports',
    label: 'Reports',
    icon: BarChart3,
    roles: ['Administrator', 'Principal', 'Accountant', 'Receptionist'],
  },
  {
    href: '/settings',
    label: 'Settings',
    icon: Settings,
    roles: ['Administrator', 'Principal', 'Accountant', 'Receptionist'],
  },
];

export function AppShell({ user, schoolName, schoolLogoUrl, currency = 'Rs.', children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [collapsed, setCollapsed] = React.useState(false);
  const [profileOpen, setProfileOpen] = React.useState(false);
  const profileRef = React.useRef<HTMLDivElement>(null);

  const visibleNav = NAV_ITEMS.filter((item) => item.roles.includes(user.role));
  const canViewSettings = visibleNav.some((item) => item.href === '/settings');
  const todayBs = getTodayBS();

  React.useEffect(() => {
    try {
      if (localStorage.getItem('mms_sidebar_collapsed') === '1') {
        setCollapsed(true);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  React.useEffect(() => {
    if (!profileOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setProfileOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [profileOpen]);

  function toggleSidebar() {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('mms_sidebar_collapsed', next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }

  async function handleSignOut() {
    setProfileOpen(false);
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push('/login');
    router.refresh();
  }

  const renderNavItems = (isCollapsed: boolean, closeDrawerOnNavigate = false) => (
    <nav
      className={cn('flex-1 space-y-1 px-2.5 py-3', isCollapsed ? 'overflow-visible' : 'overflow-y-auto')}
      aria-label="Main Navigation"
    >
      {visibleNav.map((item) => {
        const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => closeDrawerOnNavigate && setMobileOpen(false)}
            aria-label={item.label}
            title={isCollapsed ? item.label : undefined}
            className={cn(
              'group relative flex items-center rounded-[8px] py-2.5 text-sm font-medium transition-colors',
              isCollapsed ? 'justify-center px-0' : 'justify-between px-3',
              active
                ? 'bg-[#2459C5] text-white shadow-xs dark:bg-[#4F8CFF] dark:text-[#0F172A]'
                : 'text-blue-100 hover:bg-white/10 hover:text-white dark:text-[#B4B4B4] dark:hover:bg-[#262626] dark:hover:text-[#F5F5F5]'
            )}
          >
            <span className={cn('flex items-center', isCollapsed ? 'justify-center' : 'gap-3 min-w-0')}>
              <Icon className="h-[18px] w-[18px] shrink-0" />
              {!isCollapsed && <span className="truncate">{item.label}</span>}
            </span>
            {!isCollapsed && active && <ChevronRight className="h-4 w-4 shrink-0 opacity-80" />}
            {isCollapsed && (
              <span
                role="tooltip"
                className="pointer-events-none invisible absolute top-1/2 left-full z-50 ml-2.5 -translate-y-1/2 whitespace-nowrap rounded-md bg-[#0F172A] px-2.5 py-1.5 text-xs font-medium text-white opacity-0 shadow-md transition-opacity group-hover:visible group-hover:opacity-100 group-focus-visible:visible group-focus-visible:opacity-100 dark:border dark:border-[#555555] dark:bg-[#303030]"
              >
                {item.label}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );

  const desktopSidebarContent = (
    <div className="flex h-full flex-col bg-[#123778] text-white dark:bg-[#171717]">
      <div
        className={cn(
          'border-b border-white/15 dark:border-[#2E2E2E]',
          collapsed ? 'flex flex-col items-center gap-2 px-2 py-3' : 'flex items-center justify-between gap-2 px-3.5 py-3.5'
        )}
      >
        <div className={cn('flex items-center', collapsed ? 'justify-center' : 'min-w-0 gap-2.5')}>
          <SchoolCrest size={collapsed ? 'xs' : 'sm'} logoUrl={schoolLogoUrl} />
          {!collapsed && (
            <p className="text-[13px] font-bold leading-tight tracking-tight text-white">{schoolName}</p>
          )}
        </div>
        <button
          type="button"
          onClick={toggleSidebar}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] text-blue-100 transition-colors hover:bg-white/10 hover:text-white cursor-pointer dark:text-[#B4B4B4] dark:hover:bg-[#262626] dark:hover:text-[#F5F5F5]"
        >
          {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
        </button>
      </div>

      {renderNavItems(collapsed, false)}
    </div>
  );

  const mobileSidebarContent = (
    <div className="flex h-full flex-col bg-[#123778] text-white dark:bg-[#171717]">
      <div className="flex items-center gap-2.5 border-b border-white/15 px-4 py-3.5 pr-11 dark:border-[#2E2E2E]">
        <SchoolCrest size="sm" logoUrl={schoolLogoUrl} />
        <p className="truncate text-xs font-bold leading-snug tracking-tight text-white">{schoolName}</p>
      </div>

      {renderNavItems(false, true)}
    </div>
  );

  return (
    <div className="min-h-screen bg-[var(--background)] text-[var(--text-primary)]">
      {/* Persistent Desktop Sidebar (Expandable 256px / Collapsed 72px) */}
      <aside
        className={cn(
          'no-print fixed inset-y-0 left-0 z-30 hidden overflow-visible border-r border-[#0E2C61] transition-[width] duration-200 lg:block dark:border-[#2E2E2E]',
          collapsed ? 'w-[72px]' : 'w-[256px]'
        )}
      >
        {desktopSidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/55"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-[260px] max-w-[82vw] shadow-xl">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation"
              className="absolute top-3.5 right-3 rounded-lg p-1.5 text-white/80 hover:bg-white/15 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
            {mobileSidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div
        className={cn(
          'flex min-h-screen flex-col transition-[padding] duration-200',
          collapsed ? 'lg:pl-[72px]' : 'lg:pl-[256px]'
        )}
      >
        <header className="no-print sticky top-0 z-20 h-[60px] border-b border-[var(--border)] bg-[var(--header)]">
          <div className="flex h-full items-center justify-between gap-3 px-4 sm:px-6">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Open menu"
                className="inline-flex h-9 w-9 items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--surface)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)] lg:hidden cursor-pointer"
              >
                <Menu className="h-4 w-4" />
              </button>
              <span className="inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)]">
                <CalendarDays className="h-3.5 w-3.5 text-[#2459C5] dark:text-[#4F8CFF]" />
                {todayBs.readable} BS
              </span>
            </div>

            <div className="flex items-center gap-2.5">
              {/* Fee Due Alerts Bell */}
              <NotificationBell userRole={user.role} currency={currency} />

              {/* Light / Dark / System Switcher */}
              <div
                className="flex items-center rounded-[8px] border border-[var(--border)] bg-[var(--surface-muted)] p-0.5"
                role="group"
                aria-label="Theme preference"
              >
                {(
                  [
                    ['light', Sun, 'Light theme'],
                    ['dark', Moon, 'Dark theme'],
                    ['system', Monitor, 'System theme'],
                  ] as Array<[Theme, React.ComponentType<{ className?: string }>, string]>
                ).map(([mode, Icon, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setTheme(mode)}
                    title={label}
                    aria-label={label}
                    className={cn(
                      'inline-flex h-7 w-7 items-center justify-center rounded-[6px] transition-colors cursor-pointer',
                      theme === mode
                        ? 'bg-[var(--surface)] text-[#2459C5] shadow-[var(--shadow-xs)] dark:text-[#4F8CFF]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </button>
                ))}
              </div>

              {/* Profile Dropdown with Sign Out */}
              <div className="relative" ref={profileRef}>
                <button
                  type="button"
                  onClick={() => setProfileOpen((v) => !v)}
                  aria-expanded={profileOpen}
                  aria-haspopup="menu"
                  className="flex items-center gap-2 rounded-[8px] border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-left transition-colors hover:bg-[var(--surface-hover)] cursor-pointer"
                >
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#123778] text-xs font-semibold text-white dark:bg-[#4F8CFF] dark:text-[#0F172A]">
                    {user.full_name.slice(0, 1).toUpperCase()}
                  </div>
                  <div className="hidden sm:block leading-tight">
                    <p className="text-xs font-semibold text-[var(--text-primary)]">{user.full_name}</p>
                    <p className="text-[11px] text-[var(--text-secondary)]">{user.role}</p>
                  </div>
                  <ChevronDown
                    className={cn(
                      'h-3.5 w-3.5 text-[var(--text-secondary)] transition-transform',
                      profileOpen && 'rotate-180'
                    )}
                  />
                </button>

                {profileOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 z-50 mt-2 w-60 rounded-[12px] border border-[var(--border)] bg-[var(--surface-raised)] p-1.5 shadow-[var(--shadow-lg)]"
                  >
                    <div className="border-b border-[var(--border)] px-3 py-2">
                      <p className="truncate text-xs font-semibold text-[var(--text-primary)]">{user.full_name}</p>
                      <p className="truncate text-[11px] text-[var(--text-secondary)]">{user.email}</p>
                      <span className="mt-1 inline-block rounded bg-[var(--surface-muted)] px-1.5 py-0.5 text-[10px] font-semibold text-[#2459C5] dark:text-[#4F8CFF]">
                        {user.role}
                      </span>
                    </div>

                    {canViewSettings && (
                      <Link
                        href="/settings"
                        role="menuitem"
                        onClick={() => setProfileOpen(false)}
                        className="mt-1 flex w-full items-center gap-2 rounded-[8px] px-3 py-2 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)]"
                      >
                        <Settings className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                        Settings
                      </Link>
                    )}

                    <div className="my-1 border-t border-[var(--border)]" />

                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleSignOut}
                      className="flex w-full items-center gap-2 rounded-[8px] px-3 py-2 text-xs font-semibold text-red-600 transition-colors hover:bg-red-50 dark:text-[#F87171] dark:hover:bg-red-950/40 cursor-pointer"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Sign Out
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-5">
          <div className="mx-auto max-w-[1440px]">{children}</div>
        </main>
      </div>
    </div>
  );
}
