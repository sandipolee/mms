'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  Users,
  Layers,
  CalendarCheck,
  Wallet,
  FileSpreadsheet,
  BarChart3,
  Settings,
  GraduationCap,
  LogOut,
  Moon,
  Sun,
  Menu,
  X,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useTheme } from './theme-provider';
import { Badge } from '@/components/ui/badge';
import { getTodayBS } from '@/lib/nepali-date';
import type { UserProfile, UserRole } from '@/types/database';

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: UserRole[];
}

const NAV_ITEMS: NavItem[] = [
  { href: '/', label: 'Dashboard', icon: LayoutDashboard, roles: ['Administrator', 'Teacher', 'Accountant'] },
  { href: '/students', label: 'Students', icon: Users, roles: ['Administrator', 'Teacher', 'Accountant'] },
  { href: '/classes', label: 'Classes & Sessions', icon: Layers, roles: ['Administrator', 'Teacher'] },
  { href: '/attendance', label: 'Attendance', icon: CalendarCheck, roles: ['Administrator', 'Teacher'] },
  { href: '/fees', label: 'Fees & Receipts', icon: Wallet, roles: ['Administrator', 'Accountant'] },
  { href: '/exams', label: 'Exams & Results', icon: FileSpreadsheet, roles: ['Administrator', 'Teacher'] },
  { href: '/reports', label: 'Reports', icon: BarChart3, roles: ['Administrator', 'Teacher', 'Accountant'] },
  { href: '/settings', label: 'Settings & Staff', icon: Settings, roles: ['Administrator'] },
];

export function AppShell({
  user,
  schoolName,
  children,
}: {
  user: UserProfile;
  schoolName: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);

  const visibleNav = NAV_ITEMS.filter((item) => item.roles.includes(user.role));
  const todayBs = getTodayBS();

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push('/login');
    router.refresh();
  }

  const NavLinks = () => (
    <nav className="flex-1 space-y-1 p-3">
      {visibleNav.map((item) => {
        const Icon = item.icon;
        const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setMobileOpen(false)}
            className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
              active
                ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white'
            }`}
          >
            <Icon className={`h-4 w-4 ${active ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-400'}`} />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-950">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:flex">
        <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-4 dark:border-slate-800">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-xs">
            <GraduationCap className="h-6 w-6" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-extrabold text-slate-900 dark:text-white">{schoolName}</p>
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Montessori MS</p>
          </div>
        </div>
        <NavLinks />
        <div className="border-t border-slate-100 p-3 dark:border-slate-800">
          <div className="mb-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
            <p className="truncate text-xs font-bold text-slate-900 dark:text-white">{user.full_name}</p>
            <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">{user.email}</p>
            <Badge className="mt-1.5">{user.role}</Badge>
          </div>
          <button
            onClick={handleSignOut}
            className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="no-print sticky top-0 z-30 flex h-14 items-center justify-between border-b border-slate-200 bg-white/90 px-4 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/90 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(!mobileOpen)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden cursor-pointer"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <span className="hidden text-xs font-semibold text-slate-500 dark:text-slate-400 sm:inline">
              Today: {todayBs.readable} BS
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={toggleTheme}
              title="Toggle light/dark mode"
              className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="no-print border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:hidden">
            <NavLinks />
            <div className="border-t border-slate-100 p-3 dark:border-slate-800">
              <button
                onClick={handleSignOut}
                className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-rose-600"
              >
                <LogOut className="h-4 w-4" />
                Sign Out ({user.full_name})
              </button>
            </div>
          </div>
        )}

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
