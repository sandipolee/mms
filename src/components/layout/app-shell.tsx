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
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { cn } from '@/lib/utils';
import { getTodayBS } from '@/lib/nepali-date';
import { useTheme, type Theme } from './theme-provider';
import { SchoolCrest } from '@/components/ui/school-crest';
import type { UserProfile, UserRole } from '@/types/database';

interface AppShellProps {
  user: UserProfile;
  schoolName: string;
  schoolLogoUrl?: string | null;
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

export function AppShell({ user, schoolName, schoolLogoUrl, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = React.useState(false);

  const visibleNav = NAV_ITEMS.filter((item) => item.roles.includes(user.role));
  const todayBs = getTodayBS();

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push('/login');
    router.refresh();
  }

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#123778] text-white dark:bg-[#171717]">
      <div className="border-b border-white/15 px-5 py-6 text-center dark:border-[#2E2E2E]">
        <div className="mx-auto mb-3 flex justify-center">
          <SchoolCrest size="lg" logoUrl={schoolLogoUrl} />
        </div>
        <p className="text-sm font-bold leading-snug tracking-tight text-white">{schoolName}</p>
        <p className="mt-1 text-xs font-medium text-blue-100/90 dark:text-[#B4B4B4]">
          Learn • Grow • Excel
        </p>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Main Navigation">
        {visibleNav.map((item) => {
          const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={cn(
                'flex items-center justify-between rounded-[8px] px-3.5 py-2.5 text-sm font-medium transition-colors',
                active
                  ? 'bg-[#2459C5] text-white shadow-xs dark:bg-[#4F8CFF] dark:text-[#0F172A]'
                  : 'text-blue-100 hover:bg-white/10 hover:text-white dark:text-[#B4B4B4] dark:hover:bg-[#262626] dark:hover:text-[#F5F5F5]'
              )}
            >
              <span className="flex items-center gap-3">
                <Icon className="h-[18px] w-[18px] shrink-0" />
                <span>{item.label}</span>
              </span>
              {active && <ChevronRight className="h-4 w-4 opacity-80" />}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-white/15 px-4 py-4 text-xs dark:border-[#2E2E2E]">
        <div className="mb-3 flex items-center justify-between text-blue-100/90 dark:text-[#8A8A8A]">
          <span>Tulsipur-6, Dang</span>
          <span>{todayBs.year} BS</span>
        </div>
        <button
          type="button"
          onClick={handleSignOut}
          className="flex w-full items-center justify-center gap-2 rounded-[8px] border border-white/20 bg-white/10 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/20 cursor-pointer dark:border-[#414141] dark:bg-[#262626] dark:text-[#F5F5F5] dark:hover:bg-[#353535]"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[var(--background)] text-[var(--text-primary)]">
      {/* Persistent Desktop Sidebar (250px) */}
      <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-[250px] border-r border-[#0E2C61] lg:block dark:border-[#2E2E2E]">
        {sidebarContent}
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
              className="absolute top-3 right-3 rounded-lg p-1.5 text-white/80 hover:bg-white/15 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-h-screen flex-col lg:pl-[250px]">
        <header className="no-print sticky top-0 z-20 h-[72px] border-b border-[var(--border)] bg-[var(--header)]">
          <div className="flex h-full items-center justify-between gap-3 px-4 sm:px-6">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Open menu"
                className="inline-flex h-10 w-10 items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--surface)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)] lg:hidden cursor-pointer"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)]">
                  <CalendarDays className="h-3.5 w-3.5 text-[#2459C5] dark:text-[#4F8CFF]" />
                  {todayBs.readable} BS
                </span>
                <span className="hidden md:inline-block truncate text-xs text-[var(--text-secondary)]">
                  {schoolName} • Tulsipur-6, Dang
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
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

              <div className="flex items-center gap-2.5 rounded-[8px] border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5">
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#123778] text-xs font-semibold text-white dark:bg-[#4F8CFF] dark:text-[#0F172A]">
                  {user.full_name.slice(0, 1).toUpperCase()}
                </div>
                <div className="hidden sm:block text-left leading-tight">
                  <p className="text-xs font-semibold text-[var(--text-primary)]">{user.full_name}</p>
                  <p className="text-[11px] text-[var(--text-secondary)]">{user.role}</p>
                </div>
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6">
          <div className="mx-auto max-w-7xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
