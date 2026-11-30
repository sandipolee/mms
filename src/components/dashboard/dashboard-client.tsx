'use client';

import Link from 'next/link';
import {
  Home,
  Users,
  Banknote,
  CheckCircle2,
  Gift,
  Zap,
  UserPlus,
  FileSpreadsheet,
  Upload,
  Download,
  Printer,
  BookOpenCheck,
  ArrowRight,
  Calendar,
  Receipt,
  Award,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { Card } from '@/components/ui/card';
import { formatNPR } from '@/lib/utils';

export interface ActivityItem {
  id: string;
  sortIso: string;
  dateBs: string;
  type: 'payment' | 'invoice' | 'student' | 'scholarship';
  title: string;
  subtitle: string;
  href: string;
}

export interface DashboardProps {
  currency: string;
  userFirstName: string;
  sessions: { id: string; name: string; is_current: boolean }[];
  currentSessionName: string;
  stats: {
    totalStudents: number;
    activeStudents: number;
    totalClasses: number;
    totalFeesBilled: number;
    totalFeesCollected: number;
    monthlyFeeCollection: number;
    outstandingFees: number;
    pendingInvoicesCount: number;
    scholarshipStudentsCount: number;
    totalDiscountsGranted: number;
    currentBsMonthLabel: string;
  };
  feeCollectionChart: { month: string; target: number; collected: number }[];
  recentActivities: ActivityItem[];
}

const QUICK_ACTIONS = [
  {
    label: 'Add Student',
    href: '/students?action=new',
    icon: UserPlus,
    tint: 'bg-blue-50 text-[#1d4ed8] group-hover:bg-[#1d4ed8] group-hover:text-white dark:bg-blue-950/60 dark:text-blue-300',
  },
  {
    label: 'Generate Monthly Bills',
    href: '/fees?action=generate',
    icon: Receipt,
    tint: 'bg-indigo-50 text-indigo-700 group-hover:bg-indigo-600 group-hover:text-white dark:bg-indigo-950/60 dark:text-indigo-300',
  },
  {
    label: 'Import Students (Excel)',
    href: '/students?action=import',
    icon: Upload,
    tint: 'bg-emerald-50 text-emerald-700 group-hover:bg-emerald-600 group-hover:text-white dark:bg-emerald-950/60 dark:text-emerald-300',
  },
  {
    label: 'Export Data (Excel)',
    href: '/students?action=export',
    icon: Download,
    tint: 'bg-sky-50 text-sky-700 group-hover:bg-sky-600 group-hover:text-white dark:bg-sky-950/60 dark:text-sky-300',
  },
  {
    label: 'Print Receipt',
    href: '/fees?tab=payments',
    icon: Printer,
    tint: 'bg-amber-50 text-amber-700 group-hover:bg-amber-600 group-hover:text-white dark:bg-amber-950/60 dark:text-amber-300',
  },
  {
    label: 'View Ledger',
    href: '/fees?tab=ledger',
    icon: BookOpenCheck,
    tint: 'bg-purple-50 text-purple-700 group-hover:bg-purple-600 group-hover:text-white dark:bg-purple-950/60 dark:text-purple-300',
  },
];

export function DashboardClient({
  currency,
  userFirstName,
  currentSessionName,
  stats,
  feeCollectionChart,
  recentActivities,
}: DashboardProps) {
  const collectionPct =
    stats.totalFeesBilled > 0
      ? Math.min(100, Math.round((stats.totalFeesCollected / stats.totalFeesBilled) * 100))
      : 0;

  return (
    <div className="space-y-6">
      {/* Top Greeting & Academic Session Pill */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1d4ed8] text-white shadow-sm">
            <Home className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-[#0d2a5c] dark:text-white">
              Dashboard
            </h1>
            <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
              Welcome back, {userFirstName}! 👋
            </p>
          </div>
        </div>

        <Link
          href="/classes"
          className="inline-flex w-fit items-center gap-2 rounded-xl border border-[#d5e2f4] bg-white px-3.5 py-2 text-xs font-bold text-[#0d2a5c] shadow-2xs transition hover:border-blue-300 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
        >
          <Calendar className="h-4 w-4 text-[#1d4ed8]" />
          <span>Academic Year: {currentSessionName}</span>
        </Link>
      </div>

      {/* 4 Pastel KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* Card 1: Total Students (Sky Blue) */}
        <div className="rounded-2xl border border-[#cde0fd] bg-gradient-to-br from-[#e7f1ff] via-[#f0f6ff] to-white p-5 shadow-2xs dark:border-blue-900/60 dark:from-blue-950/50 dark:to-slate-900">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#2563eb] text-white shadow-sm">
              <Users className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <p className="text-2xl font-extrabold tracking-tight text-[#0d2a5c] dark:text-white">
                {stats.activeStudents}
              </p>
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">Total Students</p>
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between text-[11px] font-bold">
            <span className="text-emerald-600">↑ {stats.totalClasses} Classes Active</span>
            <span className="text-slate-400">{stats.totalStudents} registered</span>
          </div>
        </div>

        {/* Card 2: Total Fees Billed (Mint Green) */}
        <div className="rounded-2xl border border-[#bfead3] bg-gradient-to-br from-[#e6f9ef] via-[#f1fcf6] to-white p-5 shadow-2xs dark:border-emerald-900/60 dark:from-emerald-950/50 dark:to-slate-900">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-500 text-white shadow-sm">
              <Banknote className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-2xl font-extrabold tracking-tight text-[#0d2a5c] dark:text-white">
                {formatNPR(stats.totalFeesBilled, currency)}
              </p>
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">Total Fees (This Year)</p>
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between text-[11px] font-bold">
            <span className="text-emerald-600">Net billed amount</span>
            <span className="text-rose-600">{formatNPR(stats.outstandingFees, currency)} due</span>
          </div>
        </div>

        {/* Card 3: Collected Fees (Soft Peach / Amber) */}
        <div className="rounded-2xl border border-[#fadab5] bg-gradient-to-br from-[#fff2e2] via-[#fff8f0] to-white p-5 shadow-2xs dark:border-amber-900/60 dark:from-amber-950/50 dark:to-slate-900">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-500 text-white shadow-sm">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-2xl font-extrabold tracking-tight text-[#0d2a5c] dark:text-white">
                {formatNPR(stats.totalFeesCollected, currency)}
              </p>
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">Collected Fees</p>
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between text-[11px] font-bold">
            <span className="text-amber-700 dark:text-amber-400">↑ {collectionPct}% collected</span>
            <span className="text-slate-500">{formatNPR(stats.monthlyFeeCollection, currency)} this mo.</span>
          </div>
        </div>

        {/* Card 4: Scholarship Given (Soft Lavender) */}
        <div className="rounded-2xl border border-[#dcd0fd] bg-gradient-to-br from-[#f1ebff] via-[#f8f5ff] to-white p-5 shadow-2xs dark:border-purple-900/60 dark:from-purple-950/50 dark:to-slate-900">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-purple-600 text-white shadow-sm">
              <Gift className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-2xl font-extrabold tracking-tight text-[#0d2a5c] dark:text-white">
                {formatNPR(stats.totalDiscountsGranted, currency)}
              </p>
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">Scholarship Given</p>
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between text-[11px] font-bold">
            <span className="text-purple-700 dark:text-purple-300">{stats.scholarshipStudentsCount} scholarship students</span>
            <span className="text-slate-400">Active</span>
          </div>
        </div>
      </div>

      {/* 3-Column Main Section: Fee Collection Overview | Quick Actions | Recent Activities */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: Fee Collection Overview Dual-Bar Chart */}
        <Card className="flex flex-col p-5 lg:col-span-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-[#0d2a5c] dark:text-white">
                Fee Collection Overview
              </h2>
              <p className="text-xs text-slate-500">Bikram Sambat monthly target vs collected</p>
            </div>
            <div className="flex items-center gap-3 text-xs font-semibold text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#93c5fd]" />
                Target
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#1d4ed8]" />
                Collected
              </span>
            </div>
          </div>

          <div className="h-64 w-full flex-1">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={feeCollectionChart} barGap={4}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.22} />
                <XAxis dataKey="month" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis fontSize={11} tickLine={false} axisLine={false} />
                <Tooltip
                  formatter={(value) => formatNPR(Number(value || 0), currency)}
                  contentStyle={{ borderRadius: '12px', borderColor: '#dde7f5', fontSize: '12px' }}
                />
                <Bar dataKey="target" name="Target (Billed)" fill="#93c5fd" radius={[5, 5, 0, 0]} maxBarSize={22} />
                <Bar dataKey="collected" name="Collected" fill="#1d4ed8" radius={[5, 5, 0, 0]} maxBarSize={22} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        {/* Center: Quick Actions 2x3 Tile Grid */}
        <Card className="flex flex-col p-5 lg:col-span-3">
          <div className="mb-4 flex items-center gap-1.5">
            <Zap className="h-4 w-4 text-[#1d4ed8]" />
            <h2 className="text-base font-extrabold text-[#0d2a5c] dark:text-white">Quick Actions</h2>
          </div>

          <div className="grid flex-1 grid-cols-2 gap-3">
            {QUICK_ACTIONS.map((action) => {
              const Icon = action.icon;
              return (
                <Link
                  key={action.label}
                  href={action.href}
                  className="group flex flex-col items-center justify-center rounded-2xl border border-[#e3ecfa] bg-[#f8faff] p-3 text-center transition-all hover:-translate-y-0.5 hover:border-blue-300 hover:bg-white hover:shadow-md dark:border-slate-800 dark:bg-slate-800/50 dark:hover:border-blue-800"
                >
                  <div className={`mb-2 flex h-10 w-10 items-center justify-center rounded-xl transition-colors ${action.tint}`}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="text-[11.5px] leading-tight font-bold text-slate-700 group-hover:text-[#0d2a5c] dark:text-slate-200 dark:group-hover:text-white">
                    {action.label}
                  </span>
                </Link>
              );
            })}
          </div>
        </Card>

        {/* Right: Recent Activities Feed */}
        <Card className="flex flex-col p-5 lg:col-span-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-extrabold text-[#0d2a5c] dark:text-white">Recent Activities</h2>
            <Link
              href="/reports"
              className="inline-flex items-center gap-1 text-xs font-bold text-[#1d4ed8] hover:underline dark:text-blue-400"
            >
              View All <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {recentActivities.length === 0 ? (
            <div className="flex flex-1 items-center justify-center py-10 text-center text-xs text-slate-400">
              No recent school activity yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {recentActivities.map((act) => {
                const iconWrap =
                  act.type === 'payment'
                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                    : act.type === 'invoice'
                      ? 'bg-blue-100 text-[#1d4ed8] dark:bg-blue-950 dark:text-blue-300'
                      : act.type === 'scholarship'
                        ? 'bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300'
                        : 'bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300';

                const IconComp =
                  act.type === 'payment'
                    ? CheckCircle2
                    : act.type === 'invoice'
                      ? FileSpreadsheet
                      : act.type === 'scholarship'
                        ? Award
                        : Users;

                return (
                  <Link
                    key={act.id}
                    href={act.href}
                    className="flex items-start gap-3 py-2.5 transition hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                  >
                    <div className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${iconWrap}`}>
                      <IconComp className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[10.5px] font-semibold text-slate-400">{act.dateBs}</p>
                      <p className="truncate text-xs font-bold text-slate-800 dark:text-slate-100">{act.title}</p>
                      <p className="truncate text-[11px] text-slate-500">{act.subtitle}</p>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
