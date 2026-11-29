'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  Users,
  Layers,
  Wallet,
  BarChart3,
  Settings,
  GraduationCap,
  LogOut,
  Moon,
  Sun,
  Menu,
  X,
  Calendar,
  Plus,
  ReceiptText,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useTheme } from './theme-provider';
import { Badge } from '@/components/ui/badge';
import { getTodayBS } from '@/lib/nepali-date';
import { STAFF_ROLES, type UserProfile, type UserRole } from '@/types/database';

interface NavItem {
  href: string;
  label: string;
  group: 'Overview' | 'Academics' | 'Finance & Reports' | 'Administration';
  icon: React.ComponentType<{ className?: string }>;
  roles: readonly UserRole[];
}

const ALL_ROLES = STAFF_ROLES;

const NAV_ITEMS: NavItem[] = [
  { href: '/', label: 'Dashboard', group: 'Overview', icon: LayoutDashboard, roles: ALL_ROLES },
  { href: '/students', label: 'Students', group: 'Academics', icon: Users, roles: ALL_ROLES },
  {
    href: '/classes',
    label: 'Classes & Sessions',
    group: 'Academics',
    icon: Layers,
    roles: ['Administrator', 'Principal', 'Coordinator', 'Receptionist', 'Teacher'],
  },
  {
    href: '/fees',
    label: 'Billing & Ledger',
    group: 'Finance & Reports',
    icon: Wallet,
    roles: ['Administrator', 'Principal', 'Accountant', 'Receptionist'],
  },
  { href: '/reports', label: 'Reports', group: 'Finance & Reports', icon: BarChart3, roles: ALL_ROLES },
  {
    href: '/settings',
    label: 'Settings & Staff',
    group: 'Administration',
    icon: Settings,
    roles: ['Administrator', 'Principal'],
  },
];

const GROUPS: NavItem['group'][] = ['Overview', 'Academics', 'Finance & Reports', 'Administration'];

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
  const canAccessBilling = ['Administrator', 'Principal', 'Accountant', 'Receptionist'].includes(user.role);
  const canAddStudent = ['Administrator', 'Principal', 'Receptionist'].includes(user.role);
  const todayBs = getTodayBS();

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push('/login');
    router.refresh();
  }

  const NavLinks = () => (
    <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
      {GROUPS.map((group) => {
        const items = visibleNav.filter((i) => i.group === group);
        if (items.length === 0) return null;
        return (
          <div key={group}>
            <p className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">
              {group}
            </p>
            <div className="space-y-0.5">
              {items.map((item) => {
                const Icon = item.icon;
                const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={`group flex items-center gap-3 rounded-xl px-3 py-2 text-[13px] font-semibold transition-all ${
                      active
                        ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/20'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-white'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        active ? 'text-white' : 'text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-300'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        );
      })}
    </nav>
  );

  return (
    <div className="flex min-h-screen bg-slate-50/70 dark:bg-slate-950">
      {/* Desktop Sidebar */}
      <aside className="no-print sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900 lg:flex">
        <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-4 dark:border-slate-800">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm">
            <GraduationCap className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-extrabold tracking-tight text-slate-900 dark:text-white">
              {schoolName}
            </p>
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Montessori Management
            </p>
          </div>
        </div>

        <NavLinks />

        <div className="border-t border-slate-100 p-3 dark:border-slate-800">
          <div className="mb-2 rounded-xl border border-slate-100 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-800/50">
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-xs font-bold text-slate-900 dark:text-white">{user.full_name}</p>
              <Badge className="shrink-0 text-[10px] px-2 py-0">{user.role}</Badge>
            </div>
            <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">{user.email}</p>
          </div>
          <button
            onClick={handleSignOut}
            className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-rose-600 transition hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="no-print sticky top-0 z-30 flex h-14 items-center justify-between border-b border-slate-200/80 bg-white/85 px-4 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/85 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(!mobileOpen)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden cursor-pointer"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <div className="hidden items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 sm:inline-flex">
              <Calendar className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
              <span>{todayBs.readable} BS</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {canAddStudent && (
              <Link
                href="/students"
                className="hidden items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 sm:inline-flex"
              >
                <Plus className="h-3.5 w-3.5 text-indigo-600" />
                Students
              </Link>
            )}
            {canAccessBilling && (
              <Link
                href="/fees"
                className="hidden items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-700 sm:inline-flex"
              >
                <ReceiptText className="h-3.5 w-3.5" />
                Billing &amp; Ledger
              </Link>
            )}
            <button
              onClick={toggleTheme}
              title="Toggle light/dark mode"
              className="rounded-xl border border-slate-200 p-2 text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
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

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:p-7">{children}</main>
      </div>
    </div>
  );
}
