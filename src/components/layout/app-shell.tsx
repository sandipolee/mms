'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Home,
  Users,
  Layers,
  Wallet,
  BarChart3,
  Settings,
  LogOut,
  Moon,
  Sun,
  Menu,
  X,
  Bell,
  ChevronDown,
  Calendar,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useTheme } from './theme-provider';
import { SchoolCrest } from '@/components/ui/school-crest';
import { getTodayBS } from '@/lib/nepali-date';
import { STAFF_ROLES, type UserProfile, type UserRole } from '@/types/database';

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: readonly UserRole[];
}

const ALL_ROLES = STAFF_ROLES;

const NAV_ITEMS: NavItem[] = [
  { href: '/', label: 'Dashboard', icon: Home, roles: ALL_ROLES },
  { href: '/students', label: 'Students', icon: Users, roles: ALL_ROLES },
  {
    href: '/fees',
    label: 'Fees & Billing',
    icon: Wallet,
    roles: ['Administrator', 'Principal', 'Accountant', 'Receptionist'],
  },
  {
    href: '/classes',
    label: 'Classes & Sessions',
    icon: Layers,
    roles: ['Administrator', 'Principal', 'Coordinator', 'Receptionist', 'Teacher'],
  },
  { href: '/reports', label: 'Reports', icon: BarChart3, roles: ALL_ROLES },
  {
    href: '/settings',
    label: 'Settings',
    icon: Settings,
    roles: ['Administrator', 'Principal'],
  },
];

export function AppShell({
  user,
  schoolName,
  schoolLogoUrl,
  children,
}: {
  user: UserProfile;
  schoolName: string;
  schoolLogoUrl?: string | null;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const visibleNav = NAV_ITEMS.filter((item) => item.roles.includes(user.role));
  const todayBs = getTodayBS();
  const canOpenSettings = ['Administrator', 'Principal'].includes(user.role);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push('/login');
    router.refresh();
  }

  const initials = user.full_name
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const SidebarContent = () => (
    <div className="flex h-full flex-col bg-gradient-to-b from-[#0d2a5c] via-[#123879] to-[#091e44] text-white">
      {/* Centered School Crest & Identity */}
      <div className="flex flex-col items-center border-b border-white/10 px-4 pt-6 pb-5 text-center">
        <SchoolCrest size="lg" logoUrl={schoolLogoUrl} />
        <h2 className="mt-3 line-clamp-2 text-[15px] leading-snug font-extrabold tracking-tight text-white">
          {schoolName}
        </h2>
        <p className="mt-1 text-[11px] font-medium tracking-wide text-blue-200/80">
          Learn • Grow • Excel
        </p>
      </div>

      {/* Flat Navigation List */}
      <nav className="flex-1 space-y-1.5 overflow-y-auto px-3 py-4">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={`group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-[13.5px] font-semibold transition-all ${
                active
                  ? 'bg-[#2563eb] text-white shadow-md shadow-blue-950/40'
                  : 'text-blue-100/85 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Icon
                className={`h-4 w-4 shrink-0 ${
                  active ? 'text-white' : 'text-blue-200/80 group-hover:text-white'
                }`}
              />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {/* Bottom Decorative Silhouette & Footer */}
      <div className="relative overflow-hidden border-t border-white/10 px-4 pt-4 pb-4 text-center">
        <svg
          viewBox="0 0 220 44"
          className="mx-auto mb-1.5 h-9 w-full text-blue-300/20"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          aria-hidden="true"
        >
          <path d="M10 42 H210" />
          <path d="M68 42 V22 L110 8 L152 22 V42" />
          <path d="M96 42 V28 H124 V42" />
          <circle cx="110" cy="17" r="3" />
          <path d="M35 42 V30 L42 22 L49 30 V42" />
          <path d="M171 42 V30 L178 22 L185 30 V42" />
        </svg>
        <p className="truncate text-[10.5px] text-blue-200/65">
          © {todayBs.year} {schoolName}
        </p>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#eef3fb] dark:bg-slate-950">
      {/* Desktop Sidebar */}
      {!sidebarCollapsed && (
        <aside className="no-print sticky top-0 hidden h-screen w-60 shrink-0 shadow-xl shadow-blue-950/10 lg:block">
          <SidebarContent />
        </aside>
      )}

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div className="relative h-full w-64 max-w-[80vw] shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute top-3 right-3 z-10 rounded-lg bg-white/10 p-1.5 text-white hover:bg-white/20"
            >
              <X className="h-4 w-4" />
            </button>
            <SidebarContent />
          </div>
          <div
            className="flex-1 bg-slate-950/50 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top White Header Bar */}
        <header className="no-print sticky top-0 z-30 flex h-15 items-center justify-between border-b border-[#dde7f5] bg-white px-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => {
                if (window.innerWidth >= 1024) {
                  setSidebarCollapsed((v) => !v);
                } else {
                  setMobileOpen((v) => !v);
                }
              }}
              title="Toggle navigation"
              className="rounded-lg p-2 text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="truncate text-base font-extrabold tracking-tight text-[#0d2a5c] dark:text-white sm:text-lg">
              {schoolName}
            </span>
            <span className="hidden items-center gap-1.5 rounded-full border border-blue-100 bg-[#f2f7ff] px-2.5 py-0.5 text-[11px] font-semibold text-[#1d4ed8] dark:border-slate-700 dark:bg-slate-800 dark:text-blue-300 md:inline-flex">
              <Calendar className="h-3 w-3" />
              {todayBs.readable} BS
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <Link
              href="/fees"
              title="Billing & notifications"
              className="relative rounded-full p-2 text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Bell className="h-5 w-5" />
              <span className="absolute top-1.5 right-1.5 flex h-2.5 w-2.5 rounded-full bg-rose-500 ring-2 ring-white dark:ring-slate-900" />
            </Link>

            <button
              type="button"
              onClick={toggleTheme}
              title="Toggle light/dark theme"
              className="rounded-full p-2 text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {/* User Profile Pill + Dropdown */}
            <div ref={menuRef} className="relative">
              <button
                type="button"
                onClick={() => setProfileMenuOpen((o) => !o)}
                className="flex items-center gap-2 rounded-full border border-[#dde7f5] bg-[#f8faff] py-1 pr-2.5 pl-1 text-left transition hover:border-blue-300 dark:border-slate-700 dark:bg-slate-800 cursor-pointer"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-[#1d4ed8] to-[#0d2a5c] text-[11px] font-extrabold text-white">
                  {initials || 'AD'}
                </span>
                <span className="hidden max-w-[110px] truncate text-xs font-bold text-slate-800 dark:text-slate-100 sm:block">
                  {user.role === 'Administrator' ? 'Admin' : user.full_name.split(' ')[0]}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-2xl border border-[#dde7f5] bg-white p-2 shadow-xl dark:border-slate-800 dark:bg-slate-900">
                  <div className="border-b border-slate-100 px-3 py-2 dark:border-slate-800">
                    <p className="truncate text-xs font-bold text-slate-900 dark:text-white">{user.full_name}</p>
                    <p className="truncate text-[11px] text-slate-500">{user.email}</p>
                    <span className="mt-1 inline-block rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-[#1d4ed8] dark:bg-blue-950 dark:text-blue-300">
                      {user.role}
                    </span>
                  </div>
                  {canOpenSettings && (
                    <Link
                      href="/settings"
                      onClick={() => setProfileMenuOpen(false)}
                      className="mt-1 flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <Settings className="h-4 w-4 text-slate-400" />
                      School Settings
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="mt-0.5 flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                  >
                    <LogOut className="h-4 w-4" />
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1380px] flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
