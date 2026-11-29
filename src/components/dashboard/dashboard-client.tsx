'use client';

import Link from 'next/link';
import {
  Users,
  Wallet,
  AlertCircle,
  Award,
  ArrowRight,
  UserPlus,
  BookOpenCheck,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  AreaChart,
  Area,
} from 'recharts';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { formatNPR } from '@/lib/utils';
import { adToBs } from '@/lib/nepali-date';
import type { DiscountType } from '@/types/database';

export interface DashboardProps {
  currency: string;
  stats: {
    totalStudents: number;
    activeStudents: number;
    totalClasses: number;
    monthlyFeeCollection: number;
    outstandingFees: number;
    pendingInvoicesCount: number;
    scholarshipStudentsCount: number;
    totalDiscountsGranted: number;
    currentBsMonthLabel: string;
  };
  enrollmentByClass: { name: string; students: number; capacity: number }[];
  monthlyCollectionChart: { month: string; amount: number }[];
  recentStudents: {
    id: string;
    student_code: string;
    full_name: string;
    status: string;
    admission_date_ad: string;
    scholarship_name: string | null;
    discount_type: DiscountType;
    discount_value: number;
  }[];
  recentPayments: {
    id: string;
    student_id: string;
    receipt_number: string;
    amount_paid: number;
    payment_date: string;
    payment_method: string;
    student_name: string;
  }[];
}

export function DashboardClient({
  currency,
  stats,
  enrollmentByClass,
  monthlyCollectionChart,
  recentStudents,
  recentPayments,
}: DashboardProps) {
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Dashboard Overview
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Live school metrics for {stats.currentBsMonthLabel} BS • {stats.totalClasses} active grades
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href="/students"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 shadow-xs transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <UserPlus className="h-4 w-4 text-indigo-600" />
            Manage Students
          </Link>
          <Link
            href="/fees?tab=ledger"
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-indigo-700"
          >
            <BookOpenCheck className="h-4 w-4" />
            Open Student Ledger
          </Link>
        </div>
      </div>

      {/* 4 Elevated KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="relative overflow-hidden border-slate-200/90">
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Active Students</span>
              <div className="rounded-xl bg-indigo-50 p-2.5 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
                <Users className="h-5 w-5" />
              </div>
            </div>
            <p className="mt-3 text-3xl font-extrabold tracking-tight">{stats.activeStudents}</p>
            <p className="mt-1 text-xs text-slate-500">
              {stats.totalStudents} total registered • {stats.totalClasses} classes
            </p>
          </CardContent>
        </Card>

        <Card className="relative overflow-hidden border-slate-200/90">
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Monthly Collection</span>
              <div className="rounded-xl bg-emerald-50 p-2.5 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
                <Wallet className="h-5 w-5" />
              </div>
            </div>
            <p className="mt-3 text-2xl font-extrabold tracking-tight text-emerald-600">
              {formatNPR(stats.monthlyFeeCollection, currency)}
            </p>
            <p className="mt-1 text-xs text-slate-500">Collected in {stats.currentBsMonthLabel} BS</p>
          </CardContent>
        </Card>

        <Card className="relative overflow-hidden border-slate-200/90">
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Outstanding Dues</span>
              <div className="rounded-xl bg-rose-50 p-2.5 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
                <AlertCircle className="h-5 w-5" />
              </div>
            </div>
            <p className="mt-3 text-2xl font-extrabold tracking-tight text-rose-600">
              {formatNPR(stats.outstandingFees, currency)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {stats.pendingInvoicesCount} unpaid or partial invoice{stats.pendingInvoicesCount === 1 ? '' : 's'}
            </p>
          </CardContent>
        </Card>

        <Card className="relative overflow-hidden border-slate-200/90">
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Scholarships Active</span>
              <div className="rounded-xl bg-amber-50 p-2.5 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
                <Award className="h-5 w-5" />
              </div>
            </div>
            <p className="mt-3 text-3xl font-extrabold tracking-tight text-amber-600">
              {stats.scholarshipStudentsCount}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {formatNPR(stats.totalDiscountsGranted, currency)} total discounts billed
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Interactive Recharts Analytics */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle>Class Enrollment vs Capacity</CardTitle>
            <CardDescription>Active students enrolled across Montessori grades</CardDescription>
          </CardHeader>
          <CardContent className="h-72 pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={enrollmentByClass}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.18} />
                <XAxis dataKey="name" fontSize={12} />
                <YAxis fontSize={12} allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="students" name="Enrolled" fill="#4f46e5" radius={[6, 6, 0, 0]} />
                <Bar dataKey="capacity" name="Capacity" fill="#cbd5e1" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle>Monthly Fee Collection Trend</CardTitle>
            <CardDescription>Net payments collected by Bikram Sambat month</CardDescription>
          </CardHeader>
          <CardContent className="h-72 pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthlyCollectionChart}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.18} />
                <XAxis dataKey="month" fontSize={12} />
                <YAxis fontSize={12} />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="amount"
                  name={`Collected (${currency})`}
                  stroke="#10b981"
                  fill="#10b981"
                  fillOpacity={0.18}
                />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Live Activity Feeds */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Recent Admissions</CardTitle>
              <CardDescription>Latest registered students &amp; scholarship status</CardDescription>
            </div>
            <Link href="/students" className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 hover:underline">
              View all <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent>
            {recentStudents.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-400">No students registered yet.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {recentStudents.map((s) => (
                  <div key={s.id} className="flex items-center justify-between py-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-sm font-bold">{s.full_name}</p>
                        {s.discount_type !== 'None' && s.discount_value > 0 && (
                          <Badge variant="warning" className="text-[10px]">
                            {s.discount_type === 'Percentage'
                              ? `${s.discount_value}%`
                              : formatNPR(s.discount_value, currency)}{' '}
                            {s.scholarship_name || 'Discount'}
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-slate-500">
                        {s.student_code} • {adToBs(s.admission_date_ad).readable} BS
                      </p>
                    </div>
                    <Badge variant={s.status === 'Active' ? 'success' : 'secondary'}>{s.status}</Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Recent Fee Payments</CardTitle>
              <CardDescription>Latest receipts &amp; quick student ledger links</CardDescription>
            </div>
            <Link href="/fees" className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 hover:underline">
              Billing <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent>
            {recentPayments.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-400">No fee payments recorded yet.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {recentPayments.map((p) => (
                  <div key={p.id} className="flex items-center justify-between py-3">
                    <div>
                      <p className="text-sm font-bold">{p.student_name}</p>
                      <p className="text-xs text-slate-500">
                        {p.receipt_number} • {adToBs(p.payment_date).readable} BS • {p.payment_method}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-extrabold text-emerald-600">
                        {formatNPR(p.amount_paid, currency)}
                      </span>
                      <Link
                        href={`/fees?tab=ledger&studentId=${p.student_id}`}
                        className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
                      >
                        Ledger
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
