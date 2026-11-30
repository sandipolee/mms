'use client';

import { useMemo, useState } from 'react';
import {
  Download,
  Printer,
  Users,
  UserPlus,
  Award,
  Wallet,
  AlertCircle,
  Receipt,
  Search,
  RotateCcw,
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
import { adToBs, getBSMonthName, getTodayBS } from '@/lib/nepali-date';
import { exportToCsv, formatNPR } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Select, Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  TableColumnToggle,
  useTableCustomization,
  type ColumnDef,
} from '@/components/ui/table-column-toggle';
import type { AcademicSession, DiscountType, SchoolClass } from '@/types/database';

const REP_STUDENT_COLUMNS: ColumnDef[] = [
  { key: 'student_code', label: 'Student ID', defaultVisible: false },
  { key: 'student', label: 'Student Name', defaultVisible: true },
  { key: 'class', label: 'Class', defaultVisible: true },
  { key: 'admission', label: 'Admission (BS)', defaultVisible: true },
  { key: 'scholarship', label: 'Scholarship / Discount', defaultVisible: true },
  { key: 'status', label: 'Status', defaultVisible: true },
];

const REP_OUTSTANDING_COLUMNS: ColumnDef[] = [
  { key: 'invoice_number', label: 'Invoice ID', defaultVisible: false },
  { key: 'student', label: 'Student', defaultVisible: true },
  { key: 'class', label: 'Class', defaultVisible: true },
  { key: 'month', label: 'BS Month', defaultVisible: true },
  { key: 'discount', label: 'Discount', defaultVisible: true },
  { key: 'total', label: 'Net Total', defaultVisible: true },
  { key: 'paid', label: 'Paid', defaultVisible: true },
  { key: 'balance', label: 'Balance', defaultVisible: true },
];

const REP_PAYMENT_COLUMNS: ColumnDef[] = [
  { key: 'receipt_number', label: 'Receipt ID', defaultVisible: false },
  { key: 'student', label: 'Student', defaultVisible: true },
  { key: 'date', label: 'Date (BS)', defaultVisible: true },
  { key: 'method', label: 'Method', defaultVisible: true },
  { key: 'amount', label: 'Amount Collected', defaultVisible: true },
];

type ReportType =
  | 'students_by_class'
  | 'admissions'
  | 'scholarships'
  | 'monthly_collection'
  | 'outstanding_fees'
  | 'payment_history';

export function ReportsClient({
  classes,
  sessions,
  currency,
  schoolName,
  students,
  invoices,
  payments,
}: {
  classes: SchoolClass[];
  sessions: AcademicSession[];
  currency: string;
  schoolName: string;
  students: {
    id: string;
    student_code: string;
    full_name: string;
    admission_date_ad: string;
    status: string;
    scholarship_name: string | null;
    discount_type: DiscountType;
    discount_value: number;
    class_id: string | null;
    class_name: string;
    session_id: string | null;
    session_name: string;
  }[];
  invoices: {
    id: string;
    invoice_number: string;
    student_id: string;
    student_name: string;
    class_id: string;
    class_name: string;
    billing_year_bs: number;
    billing_month_bs: number;
    discount_amount: number;
    scholarship_label: string | null;
    total_amount: number;
    paid_amount: number;
    balance_amount: number;
    status: string;
  }[];
  payments: {
    id: string;
    receipt_number: string;
    student_id: string;
    student_name: string;
    payment_date: string;
    amount_paid: number;
    payment_method: string;
    payment_type?: 'Invoice' | 'Advance';
  }[];
}) {
  const todayBs = getTodayBS();
  const [reportType, setReportType] = useState<ReportType>('students_by_class');
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('ALL');
  const [sessionFilter, setSessionFilter] = useState('ALL');
  const [studentFilter, setStudentFilter] = useState('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const repStudentTable = useTableCustomization('mms_cols_rep_students', REP_STUDENT_COLUMNS);
  const repOutstandingTable = useTableCustomization('mms_cols_rep_outstanding', REP_OUTSTANDING_COLUMNS);
  const repPaymentTable = useTableCustomization('mms_cols_rep_payments', REP_PAYMENT_COLUMNS);

  const studentClassMap = useMemo(() => {
    const m = new Map<string, string | null>();
    for (const s of students) m.set(s.id, s.class_id);
    return m;
  }, [students]);

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      if (classFilter !== 'ALL' && s.class_id !== classFilter) return false;
      if (sessionFilter !== 'ALL' && s.session_id !== sessionFilter) return false;
      if (studentFilter !== 'ALL' && s.id !== studentFilter) return false;
      if (reportType === 'scholarships' && (s.discount_type === 'None' || s.discount_value <= 0)) return false;
      if (fromDate && s.admission_date_ad < fromDate) return false;
      if (toDate && s.admission_date_ad > toDate) return false;
      if (q && !s.full_name.toLowerCase().includes(q) && !s.student_code.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [students, classFilter, sessionFilter, studentFilter, fromDate, toDate, reportType, search]);

  const filteredInvoices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return invoices.filter((i) => {
      if (classFilter !== 'ALL' && i.class_id !== classFilter) return false;
      if (studentFilter !== 'ALL' && i.student_id !== studentFilter) return false;
      if (reportType === 'outstanding_fees' && i.balance_amount <= 0) return false;
      if (q && !i.student_name.toLowerCase().includes(q) && !i.invoice_number.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [invoices, classFilter, studentFilter, reportType, search]);

  const filteredPayments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return payments.filter((p) => {
      if (classFilter !== 'ALL' && studentClassMap.get(p.student_id) !== classFilter) return false;
      if (studentFilter !== 'ALL' && p.student_id !== studentFilter) return false;
      if (fromDate && p.payment_date < fromDate) return false;
      if (toDate && p.payment_date > toDate) return false;
      if (q && !p.student_name.toLowerCase().includes(q) && !p.receipt_number.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [payments, classFilter, studentClassMap, studentFilter, fromDate, toDate, search]);

  // Global counts for the 6-card selector
  const selectorCards: {
    id: ReportType;
    title: string;
    metric: string;
    icon: React.ComponentType<{ className?: string }>;
    accent: string;
  }[] = useMemo(() => {
    const schCount = students.filter((s) => s.discount_type !== 'None' && s.discount_value > 0).length;
    const totalCol = payments.reduce((s, p) => s + p.amount_paid, 0);
    const totalDue = invoices.reduce((s, i) => s + i.balance_amount, 0);
    return [
      {
        id: 'students_by_class',
        title: 'Student List',
        metric: `${students.length} students`,
        icon: Users,
        accent: 'text-indigo-600 bg-indigo-50 dark:bg-indigo-950/60',
      },
      {
        id: 'admissions',
        title: 'Admissions',
        metric: `${students.filter((s) => s.status === 'Active').length} active`,
        icon: UserPlus,
        accent: 'text-violet-600 bg-violet-50 dark:bg-violet-950/60',
      },
      {
        id: 'scholarships',
        title: 'Scholarships',
        metric: `${schCount} awarded`,
        icon: Award,
        accent: 'text-amber-600 bg-amber-50 dark:bg-amber-950/60',
      },
      {
        id: 'monthly_collection',
        title: 'Fee Collection',
        metric: formatNPR(totalCol, currency),
        icon: Wallet,
        accent: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/60',
      },
      {
        id: 'outstanding_fees',
        title: 'Outstanding Dues',
        metric: formatNPR(totalDue, currency),
        icon: AlertCircle,
        accent: 'text-rose-600 bg-rose-50 dark:bg-rose-950/60',
      },
      {
        id: 'payment_history',
        title: 'Payment Receipts',
        metric: `${payments.length} receipts`,
        icon: Receipt,
        accent: 'text-sky-600 bg-sky-50 dark:bg-sky-950/60',
      },
    ];
  }, [students, payments, invoices, currency]);

  // Dynamic KPIs + Chart Data for current report
  const isStudentReport =
    reportType === 'students_by_class' || reportType === 'admissions' || reportType === 'scholarships';
  const isOutstanding = reportType === 'outstanding_fees';

  const kpis = useMemo(() => {
    if (isStudentReport) {
      const activeCount = filteredStudents.filter((s) => s.status === 'Active').length;
      const schCount = filteredStudents.filter(
        (s) => s.discount_type !== 'None' && s.discount_value > 0
      ).length;
      return [
        { label: 'Matched Students', value: String(filteredStudents.length), tone: 'text-slate-900 dark:text-white' },
        { label: 'Active Status', value: String(activeCount), tone: 'text-emerald-600' },
        { label: 'With Scholarship', value: String(schCount), tone: 'text-amber-600' },
        { label: 'Classes Covered', value: String(new Set(filteredStudents.map((s) => s.class_name)).size), tone: 'text-indigo-600' },
      ];
    }
    if (isOutstanding) {
      const totalNet = filteredInvoices.reduce((s, i) => s + i.total_amount, 0);
      const totalDisc = filteredInvoices.reduce((s, i) => s + i.discount_amount, 0);
      const totalPaid = filteredInvoices.reduce((s, i) => s + i.paid_amount, 0);
      const totalBal = filteredInvoices.reduce((s, i) => s + i.balance_amount, 0);
      return [
        { label: 'Due Invoices', value: String(filteredInvoices.length), tone: 'text-slate-900 dark:text-white' },
        { label: 'Discounts Applied', value: formatNPR(totalDisc, currency), tone: 'text-amber-600' },
        { label: 'Partial Paid', value: formatNPR(totalPaid, currency), tone: 'text-emerald-600' },
        { label: 'Total Balance Due', value: formatNPR(totalBal, currency), tone: 'text-rose-600' },
      ];
    }
    const totalAmt = filteredPayments.reduce((s, p) => s + p.amount_paid, 0);
    const cashAmt = filteredPayments
      .filter((p) => p.payment_method === 'Cash')
      .reduce((s, p) => s + p.amount_paid, 0);
    const digitalAmt = totalAmt - cashAmt;
    return [
      { label: 'Total Receipts', value: String(filteredPayments.length), tone: 'text-slate-900 dark:text-white' },
      { label: 'Total Collected', value: formatNPR(totalAmt, currency), tone: 'text-emerald-600' },
      { label: 'Cash Payments', value: formatNPR(cashAmt, currency), tone: 'text-indigo-600' },
      { label: 'Digital / Bank / Cheque', value: formatNPR(digitalAmt, currency), tone: 'text-violet-600' },
    ];
  }, [isStudentReport, isOutstanding, filteredStudents, filteredInvoices, filteredPayments, currency]);

  const chartData = useMemo(() => {
    if (isStudentReport) {
      return classes.map((c) => ({
        label: c.short_code,
        value: filteredStudents.filter((s) => s.class_id === c.id).length,
      }));
    }
    if (isOutstanding) {
      return classes.map((c) => ({
        label: c.short_code,
        value: filteredInvoices
          .filter((i) => i.class_id === c.id)
          .reduce((s, i) => s + i.balance_amount, 0),
      }));
    }
    const methods = ['Cash', 'QR / Digital', 'Bank Transfer', 'Cheque'];
    return methods.map((m) => ({
      label: m,
      value: filteredPayments
        .filter((p) => p.payment_method === m)
        .reduce((s, p) => s + p.amount_paid, 0),
    }));
  }, [isStudentReport, isOutstanding, classes, filteredStudents, filteredInvoices, filteredPayments]);

  function resetFilters() {
    setSearch('');
    setClassFilter('ALL');
    setSessionFilter('ALL');
    setStudentFilter('ALL');
    setFromDate('');
    setToDate('');
  }

  function handleExport() {
    if (isStudentReport) {
      exportToCsv(
        `${reportType}.csv`,
        ['Student ID', 'Name', 'Class', 'Session', 'Admission (BS)', 'Scholarship', 'Discount Type', 'Discount Value', 'Status'],
        filteredStudents.map((s) => [
          s.student_code,
          s.full_name,
          s.class_name,
          s.session_name,
          adToBs(s.admission_date_ad).readable,
          s.scholarship_name || '',
          s.discount_type,
          s.discount_value,
          s.status,
        ])
      );
    } else if (isOutstanding) {
      exportToCsv(
        'outstanding-fees.csv',
        ['Invoice', 'Student', 'Class', 'BS Month', 'Discount', 'Net Total', 'Paid', 'Balance'],
        filteredInvoices.map((i) => [
          i.invoice_number,
          i.student_name,
          i.class_name,
          `${getBSMonthName(i.billing_month_bs)} ${i.billing_year_bs}`,
          i.discount_amount,
          i.total_amount,
          i.paid_amount,
          i.balance_amount,
        ])
      );
    } else {
      exportToCsv(
        `${reportType}.csv`,
        ['Receipt', 'Student', 'Date (BS)', 'Method', 'Amount'],
        filteredPayments.map((p) => [
          p.receipt_number,
          p.student_name,
          adToBs(p.payment_date).readable,
          p.payment_method,
          p.amount_paid,
        ])
      );
    }
  }

  const activeCard = selectorCards.find((c) => c.id === reportType)!;
  const activeTable = isStudentReport ? repStudentTable : isOutstanding ? repOutstandingTable : repPaymentTable;
  const outstandingLeadingCount = ['invoice_number', 'student', 'class', 'month'].filter((k) =>
    repOutstandingTable.isVisible(k)
  ).length;
  const paymentLeadingCount = ['receipt_number', 'student', 'date', 'method'].filter((k) =>
    repPaymentTable.isVisible(k)
  ).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="no-print flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Reports &amp; Analytics</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Interactive school, scholarship, and financial reports with visual breakdown &amp; PDF/CSV export
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={handleExport}>
            <Download className="h-4 w-4" /> Export CSV
          </Button>
          <Button onClick={() => window.print()}>
            <Printer className="h-4 w-4" /> Print / Save PDF
          </Button>
        </div>
      </div>

      {/* 6-Card Visual Report Selector */}
      <div className="no-print grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {selectorCards.map((card) => {
          const Icon = card.icon;
          const selected = reportType === card.id;
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => setReportType(card.id)}
              className={`flex flex-col justify-between rounded-2xl border p-4 text-left transition cursor-pointer ${
                selected
                  ? 'border-indigo-600 bg-indigo-50/70 ring-2 ring-indigo-600/20 dark:border-indigo-500 dark:bg-indigo-950/40'
                  : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800/50'
              }`}
            >
              <div className={`w-fit rounded-xl p-2 ${card.accent}`}>
                <Icon className="h-4 w-4" />
              </div>
              <div className="mt-3">
                <p className="text-xs font-bold text-slate-500 dark:text-slate-400">{card.title}</p>
                <p className="mt-0.5 truncate text-sm font-extrabold text-slate-900 dark:text-white">
                  {card.metric}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Filter Bar */}
      <Card className="no-print p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-7">
          <div className="relative md:col-span-2">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search student, ID, invoice, receipt..."
              className="pl-9"
            />
          </div>
          <Select value={classFilter} onChange={(e) => setClassFilter(e.target.value)}>
            <option value="ALL">All Classes</option>
            {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
          <Select value={sessionFilter} onChange={(e) => setSessionFilter(e.target.value)}>
            <option value="ALL">All Sessions</option>
            {sessions.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </Select>
          <Select value={studentFilter} onChange={(e) => setStudentFilter(e.target.value)}>
            <option value="ALL">All Students</option>
            {students.map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}
          </Select>
          <div className="flex gap-1 md:col-span-2">
            <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} title="From Date (AD)" />
            <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} title="To Date (AD)" />
            <Button variant="ghost" size="icon" onClick={resetFilters} title="Reset Filters">
              <RotateCcw className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </Card>

      {/* Dynamic KPI Strip + Chart */}
      <div className="no-print grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="grid grid-cols-2 gap-3 lg:col-span-5">
          {kpis.map((k) => (
            <Card key={k.label} className="flex flex-col justify-center p-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{k.label}</p>
              <p className={`mt-1.5 text-xl font-extrabold ${k.tone}`}>{k.value}</p>
            </Card>
          ))}
        </div>

        <Card className="lg:col-span-7">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">{activeCard.title} Breakdown</CardTitle>
            <CardDescription>
              {isStudentReport
                ? 'Filtered student count by class'
                : isOutstanding
                ? `Outstanding dues (${currency}) by class`
                : `Collected amount (${currency}) by payment mode`}
            </CardDescription>
          </CardHeader>
          <CardContent className="h-44 pt-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.18} />
                <XAxis dataKey="label" fontSize={11} />
                <YAxis fontSize={11} allowDecimals={false} />
                <Tooltip />
                <Bar
                  dataKey="value"
                  fill={isOutstanding ? '#e11d48' : isStudentReport ? '#4f46e5' : '#10b981'}
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Printable Report Table */}
      <Card id="printable-document" className="overflow-hidden p-6">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-2 border-b-2 border-slate-800 pb-3 dark:border-slate-700">
          <div>
            <h2 className="text-lg font-extrabold">{schoolName}</h2>
            <p className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
              {activeCard.title} Report
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="text-right text-xs text-slate-500">
              <p>Generated: {todayBs.readable} BS</p>
              <p>
                Class: {classFilter === 'ALL' ? 'All' : classes.find((c) => c.id === classFilter)?.name}
              </p>
            </div>
            <TableColumnToggle {...activeTable} className="no-print" />
          </div>
        </div>

        {isStudentReport && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-bold uppercase text-slate-500">
                  {repStudentTable.isVisible('student_code') && <th className={repStudentTable.cellPadClass}>ID</th>}
                  {repStudentTable.isVisible('student') && <th className={repStudentTable.cellPadClass}>Student Name</th>}
                  {repStudentTable.isVisible('class') && <th className={repStudentTable.cellPadClass}>Class</th>}
                  {repStudentTable.isVisible('admission') && <th className={repStudentTable.cellPadClass}>Admission (BS)</th>}
                  {repStudentTable.isVisible('scholarship') && <th className={repStudentTable.cellPadClass}>Scholarship / Discount</th>}
                  {repStudentTable.isVisible('status') && <th className={repStudentTable.cellPadClass}>Status</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredStudents.length === 0 ? (
                  <tr>
                    <td colSpan={Math.max(1, repStudentTable.visibleCount)} className="py-8 text-center text-slate-400">
                      No matching records.
                    </td>
                  </tr>
                ) : (
                  filteredStudents.map((s) => (
                    <tr key={s.id}>
                      {repStudentTable.isVisible('student_code') && (
                        <td className={`${repStudentTable.cellPadClass} font-mono text-[11px] text-slate-400`}>
                          {s.student_code}
                        </td>
                      )}
                      {repStudentTable.isVisible('student') && (
                        <td className={`${repStudentTable.cellPadClass} font-bold`}>{s.full_name}</td>
                      )}
                      {repStudentTable.isVisible('class') && (
                        <td className={repStudentTable.cellPadClass}>{s.class_name}</td>
                      )}
                      {repStudentTable.isVisible('admission') && (
                        <td className={repStudentTable.cellPadClass}>{adToBs(s.admission_date_ad).readable} BS</td>
                      )}
                      {repStudentTable.isVisible('scholarship') && (
                        <td className={repStudentTable.cellPadClass}>
                          {s.discount_type !== 'None' && s.discount_value > 0 ? (
                            <Badge variant="warning">
                              {s.discount_type === 'Percentage' ? `${s.discount_value}%` : formatNPR(s.discount_value, currency)}{' '}
                              • {s.scholarship_name || 'Discount'}
                            </Badge>
                          ) : (
                            <span className="text-xs text-slate-400">Standard</span>
                          )}
                        </td>
                      )}
                      {repStudentTable.isVisible('status') && (
                        <td className={repStudentTable.cellPadClass}>
                          <Badge variant={s.status === 'Active' ? 'success' : 'secondary'}>{s.status}</Badge>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {isOutstanding && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-bold uppercase text-slate-500">
                  {repOutstandingTable.isVisible('invoice_number') && <th className={repOutstandingTable.cellPadClass}>Invoice ID</th>}
                  {repOutstandingTable.isVisible('student') && <th className={repOutstandingTable.cellPadClass}>Student</th>}
                  {repOutstandingTable.isVisible('class') && <th className={repOutstandingTable.cellPadClass}>Class</th>}
                  {repOutstandingTable.isVisible('month') && <th className={repOutstandingTable.cellPadClass}>BS Month</th>}
                  {repOutstandingTable.isVisible('discount') && <th className={`${repOutstandingTable.cellPadClass} text-right`}>Discount</th>}
                  {repOutstandingTable.isVisible('total') && <th className={`${repOutstandingTable.cellPadClass} text-right`}>Net Total</th>}
                  {repOutstandingTable.isVisible('paid') && <th className={`${repOutstandingTable.cellPadClass} text-right`}>Paid</th>}
                  {repOutstandingTable.isVisible('balance') && <th className={`${repOutstandingTable.cellPadClass} text-right`}>Balance</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredInvoices.length === 0 ? (
                  <tr>
                    <td colSpan={Math.max(1, repOutstandingTable.visibleCount)} className="py-8 text-center text-slate-400">
                      No outstanding invoices.
                    </td>
                  </tr>
                ) : (
                  filteredInvoices.map((i) => (
                    <tr key={i.id}>
                      {repOutstandingTable.isVisible('invoice_number') && (
                        <td className={`${repOutstandingTable.cellPadClass} font-mono text-[11px] text-slate-400`}>
                          {i.invoice_number}
                        </td>
                      )}
                      {repOutstandingTable.isVisible('student') && (
                        <td className={`${repOutstandingTable.cellPadClass} font-bold`}>{i.student_name}</td>
                      )}
                      {repOutstandingTable.isVisible('class') && (
                        <td className={repOutstandingTable.cellPadClass}>{i.class_name}</td>
                      )}
                      {repOutstandingTable.isVisible('month') && (
                        <td className={repOutstandingTable.cellPadClass}>{getBSMonthName(i.billing_month_bs)} {i.billing_year_bs}</td>
                      )}
                      {repOutstandingTable.isVisible('discount') && (
                        <td className={`${repOutstandingTable.cellPadClass} text-right text-amber-600`}>
                          {i.discount_amount > 0 ? formatNPR(i.discount_amount, currency) : '-'}
                        </td>
                      )}
                      {repOutstandingTable.isVisible('total') && (
                        <td className={`${repOutstandingTable.cellPadClass} text-right`}>{formatNPR(i.total_amount, currency)}</td>
                      )}
                      {repOutstandingTable.isVisible('paid') && (
                        <td className={`${repOutstandingTable.cellPadClass} text-right text-emerald-600`}>{formatNPR(i.paid_amount, currency)}</td>
                      )}
                      {repOutstandingTable.isVisible('balance') && (
                        <td className={`${repOutstandingTable.cellPadClass} text-right font-bold text-rose-600`}>{formatNPR(i.balance_amount, currency)}</td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
              {filteredInvoices.length > 0 && (
                <tfoot>
                  <tr className="border-t-2 border-slate-800 font-extrabold dark:border-slate-600">
                    {outstandingLeadingCount > 0 && (
                      <td colSpan={outstandingLeadingCount} className={repOutstandingTable.cellPadClass}>Totals</td>
                    )}
                    {repOutstandingTable.isVisible('discount') && (
                      <td className={`${repOutstandingTable.cellPadClass} text-right text-amber-600`}>
                        {formatNPR(filteredInvoices.reduce((s, i) => s + i.discount_amount, 0), currency)}
                      </td>
                    )}
                    {repOutstandingTable.isVisible('total') && (
                      <td className={`${repOutstandingTable.cellPadClass} text-right`}>
                        {formatNPR(filteredInvoices.reduce((s, i) => s + i.total_amount, 0), currency)}
                      </td>
                    )}
                    {repOutstandingTable.isVisible('paid') && (
                      <td className={`${repOutstandingTable.cellPadClass} text-right text-emerald-600`}>
                        {formatNPR(filteredInvoices.reduce((s, i) => s + i.paid_amount, 0), currency)}
                      </td>
                    )}
                    {repOutstandingTable.isVisible('balance') && (
                      <td className={`${repOutstandingTable.cellPadClass} text-right text-rose-600`}>
                        {formatNPR(filteredInvoices.reduce((s, i) => s + i.balance_amount, 0), currency)}
                      </td>
                    )}
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}

        {!isStudentReport && !isOutstanding && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-bold uppercase text-slate-500">
                  {repPaymentTable.isVisible('receipt_number') && <th className={repPaymentTable.cellPadClass}>Receipt ID</th>}
                  {repPaymentTable.isVisible('student') && <th className={repPaymentTable.cellPadClass}>Student</th>}
                  {repPaymentTable.isVisible('date') && <th className={repPaymentTable.cellPadClass}>Date (BS)</th>}
                  {repPaymentTable.isVisible('method') && <th className={repPaymentTable.cellPadClass}>Method</th>}
                  {repPaymentTable.isVisible('amount') && <th className={`${repPaymentTable.cellPadClass} text-right`}>Amount Collected</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredPayments.length === 0 ? (
                  <tr>
                    <td colSpan={Math.max(1, repPaymentTable.visibleCount)} className="py-8 text-center text-slate-400">
                      No payments found.
                    </td>
                  </tr>
                ) : (
                  filteredPayments.map((p) => (
                    <tr key={p.id}>
                      {repPaymentTable.isVisible('receipt_number') && (
                        <td className={`${repPaymentTable.cellPadClass} font-mono text-[11px] text-slate-400`}>{p.receipt_number}</td>
                      )}
                      {repPaymentTable.isVisible('student') && (
                        <td className={`${repPaymentTable.cellPadClass} font-bold`}>{p.student_name}</td>
                      )}
                      {repPaymentTable.isVisible('date') && (
                        <td className={repPaymentTable.cellPadClass}>{adToBs(p.payment_date).readable} BS</td>
                      )}
                      {repPaymentTable.isVisible('method') && (
                        <td className={repPaymentTable.cellPadClass}>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge variant="secondary">{p.payment_method}</Badge>
                            {p.payment_type === 'Advance' && (
                              <span className="rounded bg-teal-100 px-1.5 py-0.5 text-[10px] font-bold text-teal-700 dark:bg-teal-950 dark:text-teal-300">
                                Advance
                              </span>
                            )}
                          </div>
                        </td>
                      )}
                      {repPaymentTable.isVisible('amount') && (
                        <td className={`${repPaymentTable.cellPadClass} text-right font-bold text-emerald-600`}>{formatNPR(p.amount_paid, currency)}</td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
              {filteredPayments.length > 0 && (
                <tfoot>
                  <tr className="border-t-2 border-slate-800 font-extrabold dark:border-slate-600">
                    {paymentLeadingCount > 0 && (
                      <td colSpan={paymentLeadingCount} className={repPaymentTable.cellPadClass}>
                        Total Collected ({filteredPayments.length} receipts)
                      </td>
                    )}
                    {repPaymentTable.isVisible('amount') && (
                      <td className={`${repPaymentTable.cellPadClass} text-right text-emerald-600`}>
                        {formatNPR(filteredPayments.reduce((s, p) => s + p.amount_paid, 0), currency)}
                      </td>
                    )}
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
