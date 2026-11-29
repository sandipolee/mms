'use client';

import { useEffect, useState } from 'react';
import {
  Users,
  Wallet,
  CheckCircle2,
  AlertCircle,
  Receipt,
  ArrowRight,
  Printer,
  UserPlus,
} from 'lucide-react';
import { api, formatMoney, formatMonthLabel, CLASS_BADGE_COLORS } from '../api';

export default function Dashboard({ settings, onNavigate, onPrintReceipt }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const currency = settings?.currency || 'Rs.';

  useEffect(() => {
    api
      .getDashboard()
      .then(setData)
      .finally(() => setLoading(false));
  }, []);

  if (loading || !data) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-slate-500">
        Loading Montessori dashboard...
      </div>
    );
  }

  const maxTrend = Math.max(...(data.monthlyTrend || []).map((m) => m.total), 1);

  return (
    <div className="space-y-6">
      {/* Header + Quick Actions */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Welcome to {settings?.school_name || 'MMS'}
          </h2>
          <p className="text-sm text-slate-500">
            Overview for {formatMonthLabel(data.currentMonth)} • Classes: PG, LKG, UKG & Class 1
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => onNavigate('students', { openNew: true })}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-xs hover:bg-slate-50 cursor-pointer"
          >
            <UserPlus className="h-4 w-4 text-indigo-600" />
            New Admission
          </button>
          <button
            onClick={() => onNavigate('receipts')}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700 cursor-pointer"
          >
            <Receipt className="h-4 w-4" />
            Generate Receipt
          </button>
        </div>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">Active Students</span>
            <div className="rounded-xl bg-indigo-50 p-2.5 text-indigo-600">
              <Users className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-extrabold text-slate-900">{data.activeStudents}</p>
          <p className="mt-1 text-xs text-slate-500">{data.totalStudents} total enrolled</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">This Month Collected</span>
            <div className="rounded-xl bg-emerald-50 p-2.5 text-emerald-600">
              <Wallet className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-extrabold text-slate-900">
            {formatMoney(data.currentMonthCollected, currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {data.currentMonthReceipts} receipts in {formatMonthLabel(data.currentMonth)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">Fee Status (This Month)</span>
            <div className="rounded-xl bg-amber-50 p-2.5 text-amber-600">
              {data.pendingThisMonth > 0 ? (
                <AlertCircle className="h-5 w-5" />
              ) : (
                <CheckCircle2 className="h-5 w-5" />
              )}
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-emerald-600">{data.paidThisMonth}</span>
            <span className="text-sm font-medium text-slate-500">paid</span>
            <span className="text-slate-300">/</span>
            <span className="text-2xl font-bold text-rose-600">{data.pendingThisMonth}</span>
            <span className="text-sm font-medium text-slate-500">pending</span>
          </div>
          <button
            onClick={() => onNavigate('reports', { tab: 'dues' })}
            className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline cursor-pointer"
          >
            View pending dues <ArrowRight className="h-3 w-3" />
          </button>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">Total Revenue</span>
            <div className="rounded-xl bg-violet-50 p-2.5 text-violet-600">
              <Receipt className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-extrabold text-slate-900">
            {formatMoney(data.totalCollected, currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500">{data.totalReceipts} total receipts issued</p>
        </div>
      </div>

      {/* Class Breakdown & Monthly Trend */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-2">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-900">Class-wise Overview</h3>
              <p className="text-xs text-slate-500">Enrollment capacity & fee collection by grade</p>
            </div>
            <button
              onClick={() => onNavigate('reports', { tab: 'classes' })}
              className="text-xs font-semibold text-indigo-600 hover:underline cursor-pointer"
            >
              Manage Fee Structure
            </button>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
            {data.classBreakdown.map((cls) => {
              const pct = Math.min(100, Math.round((cls.active_students / (cls.capacity || 30)) * 100));
              return (
                <div
                  key={cls.class_name}
                  className="rounded-xl border border-slate-200 bg-slate-50/60 p-4"
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`rounded-lg border px-2.5 py-0.5 text-xs font-bold ${
                        CLASS_BADGE_COLORS[cls.class_name] || 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {cls.display_name}
                    </span>
                    <span className="text-xs font-semibold text-slate-500">
                      Tuition: {formatMoney(cls.tuition_fee, currency)}/mo
                    </span>
                  </div>
                  <div className="mt-3 flex items-baseline justify-between">
                    <span className="text-xl font-extrabold text-slate-900">
                      {cls.active_students}{' '}
                      <span className="text-xs font-medium text-slate-500">/ {cls.capacity} seats</span>
                    </span>
                    <span className="text-sm font-bold text-emerald-700">
                      {formatMoney(cls.total_collected, currency)}
                    </span>
                  </div>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full rounded-full bg-indigo-600 transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Monthly Trend */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <h3 className="text-base font-bold text-slate-900">Monthly Collection Trend</h3>
          <p className="text-xs text-slate-500">Recent billing periods</p>
          <div className="mt-6 space-y-4">
            {(data.monthlyTrend || []).length === 0 ? (
              <p className="text-sm text-slate-400">No receipts recorded yet.</p>
            ) : (
              data.monthlyTrend.map((m) => (
                <div key={m.billing_month}>
                  <div className="flex justify-between text-xs font-semibold">
                    <span className="text-slate-700">{formatMonthLabel(m.billing_month)}</span>
                    <span className="text-slate-900">{formatMoney(m.total, currency)}</span>
                  </div>
                  <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-emerald-500"
                      style={{ width: `${Math.max(8, Math.round((m.total / maxTrend) * 100))}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Recent Receipts */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900">Recent Fee Receipts</h3>
          <button
            onClick={() => onNavigate('receipts', { tab: 'history' })}
            className="text-xs font-semibold text-indigo-600 hover:underline cursor-pointer"
          >
            View all receipts
          </button>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 pr-4">Receipt No</th>
                <th className="py-3 pr-4">Student</th>
                <th className="py-3 pr-4">Class</th>
                <th className="py-3 pr-4">Billing Month</th>
                <th className="py-3 pr-4">Mode</th>
                <th className="py-3 pr-4 text-right">Amount</th>
                <th className="py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.recentReceipts.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50/80">
                  <td className="py-3 pr-4 font-semibold text-indigo-700">{r.receipt_no}</td>
                  <td className="py-3 pr-4 font-medium text-slate-900">{r.student_name}</td>
                  <td className="py-3 pr-4">
                    <span
                      className={`rounded-md border px-2 py-0.5 text-xs font-semibold ${
                        CLASS_BADGE_COLORS[r.class_name] || 'bg-slate-100'
                      }`}
                    >
                      {r.class_name}
                    </span>
                  </td>
                  <td className="py-3 pr-4 text-slate-600">{formatMonthLabel(r.billing_month)}</td>
                  <td className="py-3 pr-4 text-slate-600">{r.payment_method}</td>
                  <td className="py-3 pr-4 text-right font-bold text-slate-900">
                    {formatMoney(r.total_amount, currency)}
                  </td>
                  <td className="py-3 text-right">
                    <button
                      onClick={() => onPrintReceipt(r.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      Print
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
