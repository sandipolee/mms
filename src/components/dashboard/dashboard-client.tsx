'use client';

import {
  Users,
  UserCheck,
  Layers,
  CalendarCheck,
  Wallet,
  AlertCircle,
  Calendar,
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

export interface DashboardProps {
  currency: string;
  stats: {
    totalStudents: number;
    activeStudents: number;
    totalClasses: number;
    todayAttendance: { present: number; absent: number; late: number; leave: number; total: number };
    monthlyFeeCollection: number;
    outstandingFees: number;
    currentBsMonthLabel: string;
  };
  enrollmentByClass: { name: string; students: number; capacity: number }[];
  monthlyCollectionChart: { month: string; amount: number }[];
  recentStudents: { id: string; student_code: string; full_name: string; status: string; admission_date_ad: string }[];
  recentPayments: { id: string; receipt_number: string; amount_paid: number; payment_date: string; payment_method: string; student_name: string }[];
  upcomingExams: { id: string; name: string; start_date: string; class_name: string }[];
}

export function DashboardClient({
  currency,
  stats,
  enrollmentByClass,
  monthlyCollectionChart,
  recentStudents,
  recentPayments,
  upcomingExams,
}: DashboardProps) {
  const attendancePct =
    stats.activeStudents > 0
      ? Math.round((stats.todayAttendance.present / stats.activeStudents) * 100)
      : 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
          School Dashboard
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Live overview for {stats.currentBsMonthLabel} • Bikram Sambat
        </p>
      </div>

      {/* 6 Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Total Students</p>
              <p className="mt-2 text-3xl font-extrabold">{stats.totalStudents}</p>
              <p className="mt-1 text-xs text-slate-500">{stats.activeStudents} active enrolled</p>
            </div>
            <div className="rounded-2xl bg-indigo-50 p-3 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
              <Users className="h-6 w-6" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Active Students</p>
              <p className="mt-2 text-3xl font-extrabold text-emerald-600">{stats.activeStudents}</p>
              <p className="mt-1 text-xs text-slate-500">Currently attending</p>
            </div>
            <div className="rounded-2xl bg-emerald-50 p-3 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
              <UserCheck className="h-6 w-6" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Total Classes</p>
              <p className="mt-2 text-3xl font-extrabold">{stats.totalClasses}</p>
              <p className="mt-1 text-xs text-slate-500">PG to Grade One</p>
            </div>
            <div className="rounded-2xl bg-violet-50 p-3 text-violet-600 dark:bg-violet-950/60 dark:text-violet-400">
              <Layers className="h-6 w-6" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Today&apos;s Attendance</p>
              <p className="mt-2 text-3xl font-extrabold">
                {stats.todayAttendance.present} <span className="text-sm font-medium text-slate-400">({attendancePct}%)</span>
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Absent: {stats.todayAttendance.absent} • Late: {stats.todayAttendance.late} • Leave: {stats.todayAttendance.leave}
              </p>
            </div>
            <div className="rounded-2xl bg-amber-50 p-3 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
              <CalendarCheck className="h-6 w-6" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Monthly Fee Collection</p>
              <p className="mt-2 text-2xl font-extrabold text-emerald-600">
                {formatNPR(stats.monthlyFeeCollection, currency)}
              </p>
              <p className="mt-1 text-xs text-slate-500">{stats.currentBsMonthLabel}</p>
            </div>
            <div className="rounded-2xl bg-emerald-50 p-3 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
              <Wallet className="h-6 w-6" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Outstanding Fees</p>
              <p className="mt-2 text-2xl font-extrabold text-rose-600">
                {formatNPR(stats.outstandingFees, currency)}
              </p>
              <p className="mt-1 text-xs text-slate-500">Total unpaid &amp; partial invoices</p>
            </div>
            <div className="rounded-2xl bg-rose-50 p-3 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
              <AlertCircle className="h-6 w-6" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Student Enrollment by Class</CardTitle>
            <CardDescription>Current active enrollment vs. class capacity</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={enrollmentByClass}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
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
          <CardHeader>
            <CardTitle>Monthly Fee Collection (NPR)</CardTitle>
            <CardDescription>Payments collected by Bikram Sambat month</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthlyCollectionChart}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="month" fontSize={12} />
                <YAxis fontSize={12} />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="amount"
                  name="Collected (Rs.)"
                  stroke="#10b981"
                  fill="#10b981"
                  fillOpacity={0.2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Recent Activity & Upcoming Exams */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Recent Registrations</CardTitle>
            <CardDescription>Latest admitted students</CardDescription>
          </CardHeader>
          <CardContent>
            {recentStudents.length === 0 ? (
              <p className="text-sm text-slate-400">No students registered yet.</p>
            ) : (
              <div className="space-y-3">
                {recentStudents.map((s) => (
                  <div key={s.id} className="flex items-center justify-between border-b border-slate-100 pb-2.5 last:border-0 dark:border-slate-800">
                    <div>
                      <p className="text-sm font-bold">{s.full_name}</p>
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
          <CardHeader>
            <CardTitle>Recent Fee Payments</CardTitle>
            <CardDescription>Latest issued receipts</CardDescription>
          </CardHeader>
          <CardContent>
            {recentPayments.length === 0 ? (
              <p className="text-sm text-slate-400">No fee payments recorded yet.</p>
            ) : (
              <div className="space-y-3">
                {recentPayments.map((p) => (
                  <div key={p.id} className="flex items-center justify-between border-b border-slate-100 pb-2.5 last:border-0 dark:border-slate-800">
                    <div>
                      <p className="text-sm font-bold">{p.student_name}</p>
                      <p className="text-xs text-slate-500">
                        {p.receipt_number} • {adToBs(p.payment_date).readable} BS
                      </p>
                    </div>
                    <span className="text-sm font-extrabold text-emerald-600">
                      {formatNPR(p.amount_paid, currency)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Upcoming Examinations</CardTitle>
            <CardDescription>Scheduled assessments</CardDescription>
          </CardHeader>
          <CardContent>
            {upcomingExams.length === 0 ? (
              <p className="text-sm text-slate-400">No upcoming examinations scheduled.</p>
            ) : (
              <div className="space-y-3">
                {upcomingExams.map((ex) => (
                  <div key={ex.id} className="flex items-start gap-3 border-b border-slate-100 pb-2.5 last:border-0 dark:border-slate-800">
                    <div className="rounded-lg bg-indigo-50 p-2 text-indigo-600 dark:bg-indigo-950/60">
                      <Calendar className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-sm font-bold">{ex.name}</p>
                      <p className="text-xs text-slate-500">
                        {ex.class_name} • {adToBs(ex.start_date).readable} BS
                      </p>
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
