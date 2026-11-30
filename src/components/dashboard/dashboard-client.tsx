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
    title: 'Monthly Bills',
    subtitle: 'Bulk BS invoice run',
    icon: FilePlus2,
  },
  {
    href: '/fees?tab=generate&mode=single',
    title: 'Custom Single Bill',
    subtitle: 'Exam / tuition / other',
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
    subtitle: '.xlsx bulk sheet sync',
    icon: FileSpreadsheet,
  },
  {
    href: '/fees?tab=payments',
    title: 'Official Receipts',
    subtitle: 'Print / share A4 slip',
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
      {/* Direct Heading Row (zero kickers/eyebrows) */}
      <div className="flex flex-col gap-4 border-b border-[#ddd4c2] pb-5 sm:flex-row sm:items-end sm:justify-between dark:border-[#2a3a59]">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#18294a] sm:text-3xl dark:text-[#f4efe4]">
            Front-Desk Fee &amp; Student Register
          </h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-[#4e5a70] dark:text-[#a8b3c7]">
            <span>
              Welcome back, <strong className="text-[#18294a] dark:text-[#f4efe4]">{userFirstName}</strong>
            </span>
            <span>•</span>
            <span className="inline-flex items-center gap-1 font-medium">
              <CalendarDays className="h-3.5 w-3.5 text-[#b84a32]" />
              {currentSessionName} ({stats.currentBsMonthLabel})
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link href="/fees?tab=ledger&action=advance">
            <Button variant="indigo" size="md">
              <Coins className="h-4 w-4 text-[#e7c986]" />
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

      {/* 4 Clean Hairline Metric Sheets (no one-sided bars) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardContent className="pt-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-semibold text-[#4e5a70] dark:text-[#a8b3c7]">Active Students</p>
                <p className="font-display mt-2 text-2xl font-semibold tabular-nums text-[#18294a] dark:text-[#f4efe4]">
                  {stats.activeStudents}
                </p>
                <p className="mt-1 text-xs text-[#4e5a70] dark:text-[#a8b3c7]">
                  {stats.totalStudents} total across {stats.totalClasses} classes
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#ddd4c2] bg-[#efe9db] text-[#18294a] dark:border-[#2a3a59] dark:bg-[#1c2a45] dark:text-[#f4efe4]">
                <Users className="h-5 w-5" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-semibold text-[#4e5a70] dark:text-[#a8b3c7]">Collected Fees</p>
                <p className="font-display mt-2 text-2xl font-semibold tabular-nums text-[#1f7a5c] dark:text-[#6ee7b7]">
                  {formatNPR(stats.totalFeesCollected, currency)}
                </p>
                <p className="mt-1 text-xs font-medium text-[#1f7a5c] dark:text-[#6ee7b7]">
                  {collectionRate}% of {formatNPR(stats.totalFeesBilled, currency)} billed
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#b7dfc9] bg-[#e4f3ec] text-[#1f7a5c] dark:border-[#1f5c44] dark:bg-[#133528] dark:text-[#6ee7b7]">
                <Wallet className="h-5 w-5" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-semibold text-[#4e5a70] dark:text-[#a8b3c7]">Outstanding Dues</p>
                <p className="font-display mt-2 text-2xl font-semibold tabular-nums text-[#b84a32] dark:text-[#fca5a5]">
                  {formatNPR(stats.outstandingFees, currency)}
                </p>
                <p className="mt-1 text-xs text-[#4e5a70] dark:text-[#a8b3c7]">
                  {stats.pendingInvoicesCount} pending/partial invoices
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#e8beb5] bg-[#fae6e1] text-[#b84a32] dark:border-[#6e291d] dark:bg-[#3b1812] dark:text-[#fca5a5]">
                <AlertCircle className="h-5 w-5" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-semibold text-[#4e5a70] dark:text-[#a8b3c7]">
                  Discounts &amp; Scholarships
                </p>
                <p className="font-display mt-2 text-2xl font-semibold tabular-nums text-[#8a4f06] dark:text-[#fcd34d]">
                  {formatNPR(stats.totalDiscountsGranted, currency)}
                </p>
                <p className="mt-1 text-xs font-medium text-[#0f766e] dark:text-[#5eead4]">
                  {stats.scholarshipStudentsCount} recipient students • This mo: {formatNPR(stats.monthlyFeeCollection, currency)}
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#e6cb8e] bg-[#f9efd8] text-[#8a4f06] dark:border-[#6e4b10] dark:bg-[#3a280a] dark:text-[#fcd34d]">
                <Award className="h-5 w-5" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Main Split: BS Collection Chart + Counter Quick Actions */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader className="flex flex-row items-center justify-between border-b border-[#ddd4c2] pb-4 dark:border-[#2a3a59]">
            <div>
              <CardTitle>Bikram Sambat Monthly Collection Overview</CardTitle>
              <CardDescription>
                Billed target vs collected receipts across recent BS months
              </CardDescription>
            </div>
            <Link href="/reports">
              <Button variant="outline" size="sm">
                Full Reports <ArrowUpRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </CardHeader>
          <CardContent className="pt-5">
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={feeCollectionChart} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#ddd4c2" vertical={false} />
                  <XAxis
                    dataKey="month"
                    tick={{ fontSize: 11, fill: '#4e5a70' }}
                    axisLine={{ stroke: '#c5b9a2' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#4e5a70' }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => `Rs.${Math.round(Number(v) / 1000)}k`}
                  />
                  <Tooltip
                    formatter={(value) => formatNPR(Number(value), currency)}
                    contentStyle={{
                      backgroundColor: '#fffdf8',
                      borderColor: '#c5b9a2',
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: '#18294a',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                  <Bar dataKey="target" name="Billed Target" fill="#18294a" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="collected" name="Collected" fill="#1f7a5c" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader className="border-b border-[#ddd4c2] pb-4 dark:border-[#2a3a59]">
            <CardTitle>Counter Quick Actions</CardTitle>
            <CardDescription>Jump straight into daily billing and register tasks</CardDescription>
          </CardHeader>
          <CardContent className="pt-4">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {QUICK_ACTIONS.map((act) => {
                const Icon = act.icon;
                return (
                  <Link
                    key={act.title}
                    href={act.href}
                    className="group flex items-start gap-3 rounded-lg border border-[#ddd4c2] bg-[#fbf8f1] p-3 transition-colors hover:border-[#b84a32] hover:bg-[#fffdf8] dark:border-[#2a3a59] dark:bg-[#101a2e] dark:hover:border-[#c8563d] dark:hover:bg-[#1c2a45]"
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[#ddd4c2] bg-[#fffdf8] text-[#18294a] group-hover:border-[#b84a32] group-hover:text-[#b84a32] dark:border-[#2a3a59] dark:bg-[#152036] dark:text-[#f4efe4]">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#18294a] dark:text-[#f4efe4]">{act.title}</p>
                      <p className="mt-0.5 text-[11px] text-[#4e5a70] dark:text-[#a8b3c7]">{act.subtitle}</p>
                    </div>
                  </Link>
                );
              })}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Recent Register Activity Feed */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between border-b border-[#ddd4c2] pb-4 dark:border-[#2a3a59]">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-[#b84a32]" />
            <div>
              <CardTitle>Recent Register Entries</CardTitle>
              <CardDescription>Latest receipts, monthly bills, and new student admissions</CardDescription>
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
            <div className="px-6 py-10 text-center text-sm text-[#4e5a70] dark:text-[#a8b3c7]">
              No recent activity recorded yet for this session.
            </div>
          ) : (
            <div className="divide-y divide-[#ddd4c2] dark:divide-[#2a3a59]">
              {recentActivities.map((act) => (
                <Link
                  key={act.id}
                  href={act.href}
                  className="flex flex-col gap-2 px-5 py-3.5 transition-colors hover:bg-[#fbf8f1] sm:flex-row sm:items-center sm:justify-between dark:hover:bg-[#1c2a45]/60"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-[#18294a] dark:text-[#f4efe4]">{act.title}</p>
                      <Badge variant={ACTIVITY_BADGE[act.type]}>{act.dateBs}</Badge>
                    </div>
                    <p className="mt-0.5 text-xs text-[#4e5a70] dark:text-[#a8b3c7]">{act.subtitle}</p>
                  </div>
                  <span className="shrink-0 text-xs font-semibold text-[#b84a32] dark:text-[#fca5a5]">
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
