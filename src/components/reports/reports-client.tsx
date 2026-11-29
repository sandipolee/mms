'use client';

import { useMemo, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { adToBs, getBSMonthName } from '@/lib/nepali-date';
import { exportToCsv, formatNPR } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Select, Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import type { AcademicSession, DiscountType, SchoolClass } from '@/types/database';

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
  }[];
}) {
  const [reportType, setReportType] = useState<ReportType>('students_by_class');
  const [classFilter, setClassFilter] = useState('ALL');
  const [sessionFilter, setSessionFilter] = useState('ALL');
  const [studentFilter, setStudentFilter] = useState('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const filteredStudents = useMemo(
    () =>
      students.filter((s) => {
        if (classFilter !== 'ALL' && s.class_id !== classFilter) return false;
        if (sessionFilter !== 'ALL' && s.session_id !== sessionFilter) return false;
        if (studentFilter !== 'ALL' && s.id !== studentFilter) return false;
        if (reportType === 'scholarships' && (s.discount_type === 'None' || s.discount_value <= 0)) return false;
        if (fromDate && s.admission_date_ad < fromDate) return false;
        if (toDate && s.admission_date_ad > toDate) return false;
        return true;
      }),
    [students, classFilter, sessionFilter, studentFilter, fromDate, toDate, reportType]
  );

  const filteredInvoices = useMemo(
    () =>
      invoices.filter((i) => {
        if (classFilter !== 'ALL' && i.class_id !== classFilter) return false;
        if (studentFilter !== 'ALL' && i.student_id !== studentFilter) return false;
        if (reportType === 'outstanding_fees' && i.balance_amount <= 0) return false;
        return true;
      }),
    [invoices, classFilter, studentFilter, reportType]
  );

  const filteredPayments = useMemo(
    () =>
      payments.filter((p) => {
        if (studentFilter !== 'ALL' && p.student_id !== studentFilter) return false;
        if (fromDate && p.payment_date < fromDate) return false;
        if (toDate && p.payment_date > toDate) return false;
        return true;
      }),
    [payments, studentFilter, fromDate, toDate]
  );

  function handleExport() {
    if (reportType === 'students_by_class' || reportType === 'admissions' || reportType === 'scholarships') {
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
    } else if (reportType === 'outstanding_fees') {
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

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">School Reports</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Student, scholarship, billing, and collection reports with Print/PDF &amp; CSV export
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={handleExport}>
            <Download className="h-4 w-4" /> Export CSV
          </Button>
          <Button onClick={() => window.print()}>
            <Printer className="h-4 w-4" /> Print / PDF
          </Button>
        </div>
      </div>

      {/* Filters */}
      <Card className="no-print grid grid-cols-1 gap-3 p-4 md:grid-cols-6">
        <Select value={reportType} onChange={(e) => setReportType(e.target.value as ReportType)} className="md:col-span-2">
          <option value="students_by_class">1. Student List by Class</option>
          <option value="admissions">2. Admission Report</option>
          <option value="scholarships">3. Scholarship &amp; Discount Report</option>
          <option value="monthly_collection">4. Monthly Fee Collection</option>
          <option value="outstanding_fees">5. Outstanding Fee Report</option>
          <option value="payment_history">6. Student Payment History</option>
        </Select>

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

        <div className="flex gap-1">
          <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} title="From (AD)" />
          <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} title="To (AD)" />
        </div>
      </Card>

      {/* Printable Report Table */}
      <Card id="printable-document" className="overflow-hidden p-6">
        <div className="mb-4 border-b border-slate-200 pb-3 dark:border-slate-800">
          <h2 className="text-lg font-extrabold">{schoolName}</h2>
          <p className="text-xs uppercase tracking-wider text-slate-500">
            Report: {reportType.replace(/_/g, ' ')}
          </p>
        </div>

        {(reportType === 'students_by_class' || reportType === 'admissions' || reportType === 'scholarships') && (
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-bold uppercase text-slate-500">
                <th className="py-2">ID</th>
                <th className="py-2">Student Name</th>
                <th className="py-2">Class</th>
                <th className="py-2">Admission (BS)</th>
                <th className="py-2">Scholarship / Discount</th>
                <th className="py-2">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredStudents.length === 0 ? (
                <tr><td colSpan={6} className="py-8 text-center text-slate-400">No matching records.</td></tr>
              ) : (
                filteredStudents.map((s) => (
                  <tr key={s.id}>
                    <td className="py-2 font-semibold">{s.student_code}</td>
                    <td className="py-2 font-bold">{s.full_name}</td>
                    <td className="py-2">{s.class_name}</td>
                    <td className="py-2">{adToBs(s.admission_date_ad).readable} BS</td>
                    <td className="py-2">
                      {s.discount_type !== 'None' && s.discount_value > 0 ? (
                        <Badge variant="warning">
                          {s.discount_type === 'Percentage' ? `${s.discount_value}%` : formatNPR(s.discount_value, currency)}{' '}
                          • {s.scholarship_name || 'Discount'}
                        </Badge>
                      ) : (
                        <span className="text-xs text-slate-400">Standard</span>
                      )}
                    </td>
                    <td className="py-2"><Badge>{s.status}</Badge></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}

        {reportType === 'outstanding_fees' && (
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-bold uppercase text-slate-500">
                <th className="py-2">Invoice</th>
                <th className="py-2">Student</th>
                <th className="py-2">Class</th>
                <th className="py-2">BS Month</th>
                <th className="py-2 text-right">Discount</th>
                <th className="py-2 text-right">Net Total</th>
                <th className="py-2 text-right">Paid</th>
                <th className="py-2 text-right">Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredInvoices.length === 0 ? (
                <tr><td colSpan={8} className="py-8 text-center text-slate-400">No outstanding invoices.</td></tr>
              ) : (
                filteredInvoices.map((i) => (
                  <tr key={i.id}>
                    <td className="py-2 font-semibold">{i.invoice_number}</td>
                    <td className="py-2 font-bold">{i.student_name}</td>
                    <td className="py-2">{i.class_name}</td>
                    <td className="py-2">{getBSMonthName(i.billing_month_bs)} {i.billing_year_bs}</td>
                    <td className="py-2 text-right text-amber-600">{i.discount_amount > 0 ? formatNPR(i.discount_amount, currency) : '-'}</td>
                    <td className="py-2 text-right">{formatNPR(i.total_amount, currency)}</td>
                    <td className="py-2 text-right">{formatNPR(i.paid_amount, currency)}</td>
                    <td className="py-2 text-right font-bold text-rose-600">{formatNPR(i.balance_amount, currency)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}

        {(reportType === 'monthly_collection' || reportType === 'payment_history') && (
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-bold uppercase text-slate-500">
                <th className="py-2">Receipt</th>
                <th className="py-2">Student</th>
                <th className="py-2">Date (BS)</th>
                <th className="py-2">Method</th>
                <th className="py-2 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredPayments.length === 0 ? (
                <tr><td colSpan={5} className="py-8 text-center text-slate-400">No payments found.</td></tr>
              ) : (
                filteredPayments.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2 font-semibold">{p.receipt_number}</td>
                    <td className="py-2 font-bold">{p.student_name}</td>
                    <td className="py-2">{adToBs(p.payment_date).readable} BS</td>
                    <td className="py-2">{p.payment_method}</td>
                    <td className="py-2 text-right font-bold text-emerald-600">{formatNPR(p.amount_paid, currency)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
