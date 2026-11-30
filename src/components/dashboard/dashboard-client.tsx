'use client';

import Link from 'next/link';
import {
  Users,
  Wallet,
  AlertCircle,
  Award,
  UserPlus,
  FilePlus2,
  Receipt,
  BookOpenCheck,
  FileSpreadsheet,
  Coins,
  ArrowUpRight,
  Clock,
  CalendarDays,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { formatNPR } from '@/lib/utils';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

export interface ActivityItem {
  id: string;
  sortIso: string;
  dateBs: string;
  type: 'payment' | 'invoice' | 'scholarship' | 'student';
  title: string;
  subtitle: string;
  href: string;
}

export interface DashboardProps {
  currency: string;
  userFirstName: string;
  sessions: Array<{ id: string; name: string; is_current: boolean }>;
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
  feeCollectionChart: Array<{
    month: string;
    target: number;
    collected: number;
  }>;
  recentActivities: ActivityItem[];
}

const ACTIVITY_BADGE: Record<ActivityItem['type'], 'success' | 'info' | 'warning' | 'default'> = {
  payment: 'success',
  invoice: 'info',
  scholarship: 'warning',
  student: 'default',
};

const QUICK_ACTIONS = [
  {
    href: '/students?action=new',
    title: 'Add Student',
    subtitle: 'Register new admission',
    icon: UserPlus,
  },
  {
    href: '/fees?tab=generate',
    title: 'Generate Bills',
    subtitle: 'Bulk monthly fee preview',
    icon: FilePlus2,
  },
  {
    href: '/fees?tab=generate&mode=single',
    title: 'Single Bill',
    subtitle: 'Monthly Fee / exam / other',
    icon: Receipt,
  },
  {
    href: '/fees?tab=ledger',
    title: 'Student Ledger',
    subtitle: 'Collect or review dues',
    icon: BookOpenCheck,
  },
  {
    href: '/students?action=import',
    title: 'Import / Export Excel',
    subtitle: 'Bulk student spreadsheet',
    icon: FileSpreadsheet,
  },
  {
    href: '/fees?tab=payments',
    title: 'Fee Receipts',
    subtitle: 'Print two quarter-A4 copies',
    icon: Coins,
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
  const collectionRate =
    stats.totalFeesBilled > 0
      ? Math.min(100, Math.round((stats.totalFeesCollected / stats.totalFeesBilled) * 100))
      : 0;

  return (
    <div className="space-y-6">
      {/* Page Title & Primary Actions */}
      <div className="flex flex-col gap-4 border-b border-[var(--border)] pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-[28px]">
            Dashboard
          </h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-[var(--text-secondary)]">
            <span>
              Welcome back, <strong className="font-semibold text-[var(--text-primary)]">{userFirstName}</strong>
            </span>
            <span>•</span>
            <span className="inline-flex items-center gap-1.5 font-medium">
              <CalendarDays className="h-3.5 w-3.5 text-[#2459C5] dark:text-[#4F8CFF]" />
              Academic Year: {currentSessionName} ({stats.currentBsMonthLabel} BS)
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link href="/fees?tab=ledger&action=advance">
            <Button variant="secondary" size="md">
              <Coins className="h-4 w-4" />
              Receive Advance
            </Button>
          </Link>
          <Link href="/fees?tab=generate">
            <Button variant="primary" size="md">
              <FilePlus2 className="h-4 w-4" />
              Generate Monthly Bills
            </Button>
          </Link>
        </div>
      </div>

      {/* 4 Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardContent className="pt-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-medium text-[var(--text-secondary)]">Total Students</p>
                <p className="mt-2 text-2xl font-bold tabular-nums text-[var(--text-primary)]">
                  {stats.activeStudents}
                </p>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  {stats.totalStudents} registered across {stats.totalClasses} classes
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-blue-50 text-[#2459C5] dark:bg-blue-950/60 dark:text-[#60A5FA]">
                <Users className="h-5 w-5" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-medium text-[var(--text-secondary)]">Collected Fees</p>
                <p className="mt-2 text-2xl font-bold tabular-nums text-emerald-600 dark:text-[#4ADE80]">
                  {formatNPR(stats.totalFeesCollected, currency)}
                </p>
                <p className="mt-1 text-xs font-medium text-emerald-600 dark:text-[#4ADE80]">
                  {collectionRate}% of {formatNPR(stats.totalFeesBilled, currency)} billed
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-[#4ADE80]">
                <Wallet className="h-5 w-5" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-medium text-[var(--text-secondary)]">Outstanding Fees</p>
                <p className="mt-2 text-2xl font-bold tabular-nums text-red-600 dark:text-[#F87171]">
                  {formatNPR(stats.outstandingFees, currency)}
                </p>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  {stats.pendingInvoicesCount} pending or partial bills
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-red-50 text-red-600 dark:bg-red-950/60 dark:text-[#F87171]">
                <AlertCircle className="h-5 w-5" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-medium text-[var(--text-secondary)]">
                  Scholarships &amp; Discounts
                </p>
                <p className="mt-2 text-2xl font-bold tabular-nums text-amber-600 dark:text-[#FBBF24]">
                  {formatNPR(stats.totalDiscountsGranted, currency)}
                </p>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  {stats.scholarshipStudentsCount} students • Month: {formatNPR(stats.monthlyFeeCollection, currency)}
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-[#FBBF24]">
                <Award className="h-5 w-5" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Main Grid: Fee Collection Chart + Quick Actions */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader className="flex flex-row items-center justify-between border-b border-[var(--border)] pb-4">
            <div>
              <CardTitle>Fee Collection Overview</CardTitle>
              <CardDescription>
                Billed target vs collected amounts across recent BS months
              </CardDescription>
            </div>
            <Link href="/reports">
              <Button variant="outline" size="sm">
                Reports <ArrowUpRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </CardHeader>
          <CardContent className="pt-5">
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={feeCollectionChart} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis
                    dataKey="month"
                    tick={{ fontSize: 12, fill: 'var(--text-secondary)' }}
                    axisLine={{ stroke: 'var(--border)' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 12, fill: 'var(--text-secondary)' }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => `Rs.${Math.round(Number(v) / 1000)}k`}
                  />
                  <Tooltip
                    formatter={(value) => formatNPR(Number(value), currency)}
                    contentStyle={{
                      backgroundColor: 'var(--surface-raised)',
                      borderColor: 'var(--border)',
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: 'var(--text-primary)',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                  <Bar dataKey="target" name="Billed Target" fill="#123778" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="collected" name="Collected" fill="#4F8CFF" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader className="border-b border-[var(--border)] pb-4">
            <CardTitle>Quick Actions</CardTitle>
            <CardDescription>Direct shortcuts for common counter tasks</CardDescription>
          </CardHeader>
          <CardContent className="pt-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {QUICK_ACTIONS.map((act) => {
                const Icon = act.icon;
                return (
                  <Link
                    key={act.title}
                    href={act.href}
                    className="group flex items-start gap-3 rounded-[10px] border border-[var(--border)] bg-[var(--surface-muted)] p-3 transition-colors hover:border-[#2459C5] hover:bg-[var(--surface)] dark:hover:border-[#4F8CFF]"
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--surface)] text-[#123778] group-hover:text-[#2459C5] dark:text-[#60A5FA] dark:group-hover:text-[#4F8CFF]">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[var(--text-primary)]">{act.title}</p>
                      <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">{act.subtitle}</p>
                    </div>
                  </Link>
                );
              })}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Recent Activity */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between border-b border-[var(--border)] pb-4">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-[#2459C5] dark:text-[#4F8CFF]" />
            <div>
              <CardTitle>Recent Activity</CardTitle>
              <CardDescription>Latest payments, monthly fee bills, and student registrations</CardDescription>
            </div>
          </div>
          <Link href="/fees?tab=payments">
            <Button variant="ghost" size="sm">
              View All Receipts
            </Button>
          </Link>
        </CardHeader>
        <CardContent className="p-0">
          {recentActivities.length === 0 ? (
            <div className="px-6 py-10 text-center text-sm text-[var(--text-secondary)]">
              No recent activity recorded yet.
            </div>
          ) : (
            <div className="divide-y divide-[var(--border)]">
              {recentActivities.map((act) => (
                <Link
                  key={act.id}
                  href={act.href}
                  className="flex flex-col gap-2 px-5 py-3.5 transition-colors hover:bg-[var(--surface-hover)] sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-[var(--text-primary)]">{act.title}</p>
                      <Badge variant={ACTIVITY_BADGE[act.type]}>{act.dateBs}</Badge>
                    </div>
                    <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{act.subtitle}</p>
                  </div>
                  <span className="shrink-0 text-xs font-semibold text-[#2459C5] dark:text-[#4F8CFF]">
                    Open →
                  </span>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
