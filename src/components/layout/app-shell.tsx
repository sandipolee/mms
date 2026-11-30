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
  CalendarDays,
  ShieldCheck,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { cn } from '@/lib/utils';
import { getTodayBS } from '@/lib/nepali-date';
import { useTheme } from './theme-provider';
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
    label: 'Fees & Ledger',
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
  const { theme, toggleTheme } = useTheme();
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
    <div className="flex h-full flex-col bg-[#18294a] text-[#f6f2e9] dark:bg-[#0b1220]">
      <div className="border-b border-white/15 px-5 py-6 text-center">
        <div className="mx-auto mb-3 flex justify-center">
          <SchoolCrest size="md" logoUrl={schoolLogoUrl} />
        </div>
        <p className="font-display text-sm font-semibold leading-snug tracking-tight text-[#fffdf8]">
          {schoolName}
        </p>
        <p className="mt-1 text-[11px] font-medium tracking-wide text-[#c7d2e5]">
          Learn • Grow • Excel
        </p>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Primary Navigation">
        {visibleNav.map((item) => {
          const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={cn(
                'flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors',
                active
                  ? 'bg-[#b84a32] text-[#fffdf8] shadow-xs'
                  : 'text-[#d5def0] hover:bg-white/10 hover:text-[#fffdf8]'
              )}
            >
              <Icon className={cn('h-4 w-4 shrink-0', active ? 'text-[#fffdf8]' : 'text-[#b8c7e0]')} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-white/15 bg-[#101d36] px-4 py-3.5 text-xs dark:bg-[#070d18]">
        <div className="flex items-center justify-between text-[#c7d2e5]">
          <span className="font-medium">Tulsipur-6, Dang</span>
          <span className="font-mono text-[11px] text-[#e7c986]">{todayBs.year} BS</span>
        </div>
        <button
          type="button"
          onClick={handleSignOut}
          className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-[#f6f2e9] transition-colors hover:bg-[#b84a32] hover:border-[#b84a32]"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#f6f2e9] text-[#1f2a3e] dark:bg-[#0e1626] dark:text-[#e6dfd1]">
      {/* Fixed Left Indigo Rail (Desktop) */}
      <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-64 border-r-2 border-[#b84a32] lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#101d36]/65 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-68 max-w-[82vw] border-r-2 border-[#b84a32] shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation"
              className="absolute top-3 right-3 rounded-lg p-1.5 text-[#d5def0] hover:bg-white/10"
            >
              <X className="h-4 w-4" />
            </button>
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Lokta Paper Workspace */}
      <div className="flex min-h-screen flex-col lg:pl-64">
        <header className="no-print sticky top-0 z-20 border-b border-[#ddd4c2] bg-[#fbf8f1]/95 backdrop-blur-xs dark:border-[#2a3a59] dark:bg-[#152036]/95">
          <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Open menu"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#c5b9a2] bg-[#fffdf8] text-[#18294a] hover:bg-[#efe9db] lg:hidden dark:border-[#3a4e73] dark:bg-[#101a2e] dark:text-[#f4efe4]"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                <span className="hidden sm:inline-flex items-center gap-1.5 rounded-md border border-[#ddd4c2] bg-[#fffdf8] px-2.5 py-1 text-xs font-semibold text-[#18294a] dark:border-[#2a3a59] dark:bg-[#101a2e] dark:text-[#f4efe4]">
                  <CalendarDays className="h-3.5 w-3.5 text-[#b84a32]" />
                  {todayBs.readable} BS
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-md border border-[#b84a32]/60 bg-[#fae6e1]/50 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[#942e1b] dark:border-[#c8563d]/60 dark:bg-[#3b1812]/60 dark:text-[#fca5a5]">
                  Official Counter
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={toggleTheme}
                aria-label="Toggle color theme"
                title={theme === 'dark' ? 'Switch to Lokta Paper Light' : 'Switch to Indigo Night Dark'}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#c5b9a2] bg-[#fffdf8] text-[#18294a] transition-colors hover:bg-[#efe9db] dark:border-[#3a4e73] dark:bg-[#101a2e] dark:text-[#f4efe4] dark:hover:bg-[#1c2a45]"
              >
                {theme === 'dark' ? <Sun className="h-4 w-4 text-[#e7c986]" /> : <Moon className="h-4 w-4" />}
              </button>

              <div className="flex items-center gap-2 rounded-lg border border-[#ddd4c2] bg-[#fffdf8] px-3 py-1.5 dark:border-[#2a3a59] dark:bg-[#101a2e]">
                <ShieldCheck className="h-4 w-4 text-[#1f7a5c] dark:text-[#6ee7b7]" />
                <div className="hidden sm:block text-left leading-tight">
                  <p className="text-xs font-semibold text-[#18294a] dark:text-[#f4efe4]">
                    {user.full_name}
                  </p>
                  <p className="text-[11px] text-[#4e5a70] dark:text-[#a8b3c7]">{user.role}</p>
                </div>
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
