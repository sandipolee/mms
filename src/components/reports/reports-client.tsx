'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import {
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  FileSpreadsheet,
  Gift,
  History,
  Layers,
  Printer,
  Receipt,
  RotateCcw,
  Scale,
  Search,
  Trash2,
  UserCheck,
  Wallet,
  CreditCard,
} from 'lucide-react';
import { toast } from 'sonner';
import { createClient } from '@/lib/supabase/client';
import { adToBs, getBSMonthName, getTodayBS } from '@/lib/nepali-date';
import { formatNPR } from '@/lib/utils';
import { exportReportToExcel, type ExcelColumnSpec } from '@/lib/excel-reports';
import { Button } from '@/components/ui/button';
import { Select, Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Dialog } from '@/components/ui/dialog';
import { SchoolCrest } from '@/components/ui/school-crest';
import type {
  PrintableReceiptAllocation,
  PrintableReceiptPayment,
} from '@/components/fees/printable-receipt';

const MonthlyCollectionChart = dynamic(
  () => import('./monthly-collection-chart').then((m) => m.MonthlyCollectionChart),
  {
    ssr: false,
    loading: () => <div className="h-56 w-full animate-pulse rounded-lg bg-[var(--surface-muted)]" />,
  }
);

const PrintableReceipt = dynamic(
  () => import('@/components/fees/printable-receipt').then((m) => m.PrintableReceipt),
  { ssr: false }
);
const ReconciliationModal = dynamic(
  () => import('@/components/fees/reconciliation-modal').then((m) => m.ReconciliationModal),
  { ssr: false }
);
import type { ReconciliationTarget } from '@/components/fees/reconciliation-modal';
import {
  TableColumnToggle,
  useTableCustomization,
  type ColumnDef,
} from '@/components/ui/table-column-toggle';
import type {
  AcademicSession,
  DiscountType,
  FinancialReconciliation,
  InvoiceLineItem,
  InvoiceRecordStatus,
  SchoolClass,
  SchoolSettings,
  UserRole,
} from '@/types/database';

export type ReportSection =
  | 'financial_reports'
  | 'invoice_register'
  | 'receipt_register'
  | 'payment_register'
  | 'outstanding_dues'
  | 'scholarship_reports'
  | 'advance_reports'
  | 'student_history';

type FinancialSubView = 'collection' | 'class_summary' | 'admissions';
type SortDir = 'asc' | 'desc';

export interface ReportStudent {
  id: string;
  student_code: string;
  full_name: string;
  address?: string;
  admission_date_ad: string;
  status: string;
  scholarship_name: string | null;
  discount_type: DiscountType;
  discount_value: number;
  class_id: string | null;
  class_name: string;
  roll_number: number | null;
  session_id: string | null;
  session_name: string;
  guardian_name: string;
  contact_number: string;
}

export interface ReportInvoice {
  id: string;
  invoice_number: string;
  invoice_title: string | null;
  student_id: string;
  student_name: string;
  student_code: string;
  class_id: string | null;
  class_name: string;
  academic_session_id: string | null;
  billing_year_bs: number;
  billing_month_bs: number;
  due_date: string | null;
  created_at: string;
  tuition_amount: number;
  admission_amount: number;
  exam_amount: number;
  other_amount: number;
  custom_charge_label: string | null;
  custom_charge_amount: number;
  line_items: InvoiceLineItem[];
  advance_applied: number;
  discount_amount: number;
  scholarship_label: string | null;
  total_amount: number;
  paid_amount: number;
  balance_amount: number;
  status: string;
  record_status?: InvoiceRecordStatus;
  reconciliation_reason?: string | null;
  reconciled_at?: string | null;
  reconciled_by?: string | null;
  remarks: string | null;
}

export interface ReportPayment extends PrintableReceiptPayment {
  invoice_id: string | null;
  student_id: string;
  created_at: string;
  advance_used: number;
  allocations: PrintableReceiptAllocation[];
}

const SECTION_TABS: { id: ReportSection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'financial_reports', label: 'Financial Reports', icon: BarChart3 },
  { id: 'invoice_register', label: 'Invoice Register', icon: Layers },
  { id: 'receipt_register', label: 'Receipt Register', icon: Receipt },
  { id: 'payment_register', label: 'Payment Register', icon: CreditCard },
  { id: 'outstanding_dues', label: 'Outstanding Dues', icon: Clock },
  { id: 'scholarship_reports', label: 'Scholarship Reports', icon: Gift },
  { id: 'advance_reports', label: 'Advance Reports', icon: Wallet },
  { id: 'student_history', label: 'Student History', icon: UserCheck },
];

const INVOICE_REGISTER_COLUMNS: ColumnDef[] = [
  { key: 'invoice_number', label: 'Invoice No.', defaultVisible: true },
  { key: 'student', label: 'Student', defaultVisible: true },
  { key: 'class', label: 'Class', defaultVisible: true },
  { key: 'month', label: 'Billing Month', defaultVisible: true },
  { key: 'invoice_date', label: 'Invoice Date (BS)', defaultVisible: true },
  { key: 'total', label: 'Total Amount', defaultVisible: true },
  { key: 'paid', label: 'Paid Amount', defaultVisible: true },
  { key: 'outstanding', label: 'Outstanding', defaultVisible: true },
  { key: 'status', label: 'Status', defaultVisible: true },
  { key: 'actions', label: 'Actions', defaultVisible: true },
];

const RECEIPT_REGISTER_COLUMNS: ColumnDef[] = [
  { key: 'receipt_number', label: 'Receipt No.', defaultVisible: true },
  { key: 'student', label: 'Student', defaultVisible: true },
  { key: 'class', label: 'Class', defaultVisible: true },
  { key: 'payment_date', label: 'Payment Date (BS)', defaultVisible: true },
  { key: 'method', label: 'Method', defaultVisible: true },
  { key: 'amount', label: 'Amount Received', defaultVisible: true },
  { key: 'related_invoices', label: 'Related Invoices', defaultVisible: true },
  { key: 'actions', label: 'Actions', defaultVisible: true },
];

const PAYMENT_REGISTER_COLUMNS: ColumnDef[] = [
  { key: 'payment_id', label: 'Payment ID', defaultVisible: false },
  { key: 'receipt_number', label: 'Receipt No.', defaultVisible: true },
  { key: 'student', label: 'Student', defaultVisible: true },
  { key: 'class', label: 'Class', defaultVisible: true },
  { key: 'payment_date', label: 'Payment Date (BS)', defaultVisible: true },
  { key: 'method', label: 'Method', defaultVisible: true },
  { key: 'reference', label: 'Reference No.', defaultVisible: true },
  { key: 'amount', label: 'Amount Received', defaultVisible: true },
  { key: 'advance_used', label: 'Advance Used', defaultVisible: true },
  { key: 'actions', label: 'Actions', defaultVisible: true },
];

const OUTSTANDING_COLUMNS: ColumnDef[] = [
  { key: 'invoice_number', label: 'Invoice No.', defaultVisible: true },
  { key: 'student', label: 'Student', defaultVisible: true },
  { key: 'class', label: 'Class', defaultVisible: true },
  { key: 'month', label: 'Billing Month', defaultVisible: true },
  { key: 'total', label: 'Net Total', defaultVisible: true },
  { key: 'paid', label: 'Paid', defaultVisible: true },
  { key: 'balance', label: 'Outstanding', defaultVisible: true },
  { key: 'status', label: 'Status', defaultVisible: true },
  { key: 'actions', label: 'Actions', defaultVisible: true },
];

const STUDENT_ROSTER_COLUMNS: ColumnDef[] = [
  { key: 'student_code', label: 'Student ID', defaultVisible: true },
  { key: 'student', label: 'Student Name', defaultVisible: true },
  { key: 'class', label: 'Class', defaultVisible: true },
  { key: 'admission', label: 'Admission (BS)', defaultVisible: true },
  { key: 'scholarship', label: 'Scholarship / Discount', defaultVisible: true },
  { key: 'status', label: 'Status', defaultVisible: true },
];

const STUDENT_HISTORY_COLUMNS: ColumnDef[] = [
  { key: 'student', label: 'Student', defaultVisible: true },
  { key: 'class', label: 'Class', defaultVisible: true },
  { key: 'billed', label: 'Total Billed', defaultVisible: true },
  { key: 'discounts', label: 'Scholarships', defaultVisible: true },
  { key: 'paid', label: 'Total Paid', defaultVisible: true },
  { key: 'advance', label: 'Advance Credit', defaultVisible: true },
  { key: 'outstanding', label: 'Outstanding', defaultVisible: true },
  { key: 'status', label: 'Status', defaultVisible: true },
  { key: 'actions', label: 'Actions', defaultVisible: true },
];

function SortableHeader({
  label,
  sortKey,
  activeKey,
  sortDir,
  onToggle,
  align = 'left',
  className = '',
}: {
  label: string;
  sortKey: string;
  activeKey: string;
  sortDir: SortDir;
  onToggle: (key: string) => void;
  align?: 'left' | 'right';
  className?: string;
}) {
  const isActive = activeKey === sortKey;
  return (
    <th className={`${className} ${align === 'right' ? 'text-right' : 'text-left'}`}>
      <button
        type="button"
        onClick={() => onToggle(sortKey)}
        className={`inline-flex items-center gap-1 font-semibold uppercase tracking-wide hover:text-[var(--text-primary)] ${
          align === 'right' ? 'flex-row-reverse' : ''
        }`}
      >
        <span>{label}</span>
        {isActive ? (
          sortDir === 'asc' ? (
            <ArrowUp className="h-3 w-3 text-[#2459C5]" />
          ) : (
            <ArrowDown className="h-3 w-3 text-[#2459C5]" />
          )
        ) : (
          <ArrowUpDown className="h-3 w-3 opacity-45" />
        )}
      </button>
    </th>
  );
}

function PaginationFooter({
  totalItems,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
}: {
  totalItems: number;
  page: number;
  pageSize: number;
  onPageChange: (nextPage: number) => void;
  onPageSizeChange: (nextSize: number) => void;
}) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(page, totalPages);
  const start = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const end = Math.min(totalItems, safePage * pageSize);

  return (
    <div className="no-print flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] px-4 py-3 text-xs text-[var(--text-secondary)]">
      <div className="flex items-center gap-3">
        <span>
          Showing <strong className="tabular-nums text-[var(--text-primary)]">{start}</strong>–
          <strong className="tabular-nums text-[var(--text-primary)]">{end}</strong> of{' '}
          <strong className="tabular-nums text-[var(--text-primary)]">{totalItems}</strong>
        </span>
        <Select
          aria-label="Rows per page"
          value={pageSize}
          onChange={(e) => {
            onPageSizeChange(Number(e.target.value));
            onPageChange(1);
          }}
          className="h-8 w-24 text-xs"
        >
          <option value={25}>25 / pg</option>
          <option value={50}>50 / pg</option>
          <option value={100}>100 / pg</option>
        </Select>
      </div>
      <div className="flex items-center gap-1.5">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={safePage <= 1}
          onClick={() => onPageChange(safePage - 1)}
        >
          <ChevronLeft className="h-3.5 w-3.5" /> Prev
        </Button>
        <span className="px-2 tabular-nums">
          Page {safePage} / {totalPages}
        </span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={safePage >= totalPages}
          onClick={() => onPageChange(safePage + 1)}
        >
          Next <ChevronRight className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}

function getInvoiceItemsSummary(inv: ReportInvoice): { label: string; amount: number }[] {
  if (inv.line_items && inv.line_items.length > 0) {
    return inv.line_items
      .filter((item) => Number(item.amount) > 0)
      .map((item) => ({ label: item.name, amount: Number(item.amount) }));
  }
  const rows: { label: string; amount: number }[] = [];
  if (inv.tuition_amount > 0) rows.push({ label: 'Monthly Fee', amount: inv.tuition_amount });
  if (inv.admission_amount > 0) rows.push({ label: 'Admission Fee', amount: inv.admission_amount });
  if (inv.exam_amount > 0) rows.push({ label: 'Examination Fee', amount: inv.exam_amount });
  if (inv.other_amount > 0) rows.push({ label: 'Other Charges', amount: inv.other_amount });
  if (inv.custom_charge_amount > 0) {
    rows.push({ label: inv.custom_charge_label || 'Custom Charge', amount: inv.custom_charge_amount });
  }
  return rows;
}

export function ReportsClient({
  classes,
  sessions,
  currency,
  schoolName,
  schoolLogoUrl,
  settings,
  userRole = 'Staff',
  initialSection = 'financial_reports',
  students,
  invoices,
  payments,
  reconciliations = [],
}: {
  classes: SchoolClass[];
  sessions: AcademicSession[];
  currency: string;
  schoolName: string;
  schoolLogoUrl?: string | null;
  settings: SchoolSettings | null;
  userRole?: UserRole;
  initialSection?: ReportSection;
  students: ReportStudent[];
  invoices: ReportInvoice[];
  payments: ReportPayment[];
  reconciliations?: FinancialReconciliation[];
}) {
  const router = useRouter();
  const canReconcile = ['Administrator', 'Principal'].includes(userRole);
  const canPermanentDelete = userRole === 'Administrator';
  const [section, setSection] = useState<ReportSection>(initialSection);
  const [financialSubView, setFinancialSubView] = useState<FinancialSubView>('collection');

  // Shared filter states
  const [searchQuery, setSearchQuery] = useState('');
  const [sessionFilter, setSessionFilter] = useState('all');
  const [classFilter, setClassFilter] = useState('all');
  const [studentFilter, setStudentFilter] = useState('all');
  const [monthFilter, setMonthFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [methodFilter, setMethodFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  // Sorting & pagination
  const [sortKey, setSortKey] = useState('date');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [exporting, setExporting] = useState(false);

  // Action modals
  const [detailInvoice, setDetailInvoice] = useState<ReportInvoice | null>(null);
  const [historyInvoice, setHistoryInvoice] = useState<ReportInvoice | null>(null);
  const [relatedInvoicesPayment, setRelatedInvoicesPayment] = useState<ReportPayment | null>(null);
  const [receiptPayment, setReceiptPayment] = useState<ReportPayment | null>(null);
  const [reconcileTarget, setReconcileTarget] = useState<ReconciliationTarget | null>(null);
  const [auditOpen, setAuditOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<
    | { kind: 'invoice'; invoice: ReportInvoice }
    | { kind: 'payment'; payment: ReportPayment }
    | null
  >(null);
  const [deletingRecord, setDeletingRecord] = useState(false);

  async function handlePermanentDelete() {
    if (!deleteTarget || !canPermanentDelete) return;
    setDeletingRecord(true);
    try {
      const supabase = createClient();
      if (deleteTarget.kind === 'invoice') {
        const { error } = await supabase.rpc('delete_invoice_permanently', {
          p_invoice_id: deleteTarget.invoice.id,
        });
        if (error) {
          throw new Error(error.message || 'Failed to permanently delete record');
        }
        toast.success(
          `Invoice ${deleteTarget.invoice.invoice_number} permanently deleted from database.`
        );
      } else {
        const { error } = await supabase.rpc('delete_payment_permanently', {
          p_payment_id: deleteTarget.payment.id,
        });
        if (error) {
          throw new Error(error.message || 'Failed to permanently delete record');
        }
        toast.success(
          `Receipt ${deleteTarget.payment.receipt_number} permanently deleted from database.`
        );
      }
      setDeleteTarget(null);
      router.refresh();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : typeof err === 'object' && err !== null && 'message' in err
          ? String((err as { message: unknown }).message)
          : 'Failed to permanently delete record';
      if (msg.includes('Could not find the function') || msg.includes('PGRST202')) {
        toast.error(
          'Database delete RPCs are not applied yet. Run supabase/migrations/008_admin_permanent_delete_rpcs.sql in your Supabase SQL Editor first.'
        );
      } else {
        toast.error(msg);
      }
    } finally {
      setDeletingRecord(false);
    }
  }

  // Table column toggles
  const invoiceTable = useTableCustomization('rep-invoice-register', INVOICE_REGISTER_COLUMNS);
  const receiptTable = useTableCustomization('rep-receipt-register', RECEIPT_REGISTER_COLUMNS);
  const paymentTable = useTableCustomization('rep-payment-register', PAYMENT_REGISTER_COLUMNS);
  const outstandingTable = useTableCustomization('rep-outstanding-dues', OUTSTANDING_COLUMNS);
  const studentRosterTable = useTableCustomization('rep-student-roster', STUDENT_ROSTER_COLUMNS);
  const studentHistoryTable = useTableCustomization('rep-student-history', STUDENT_HISTORY_COLUMNS);

  useEffect(() => {
    setSection(initialSection);
    setPage(1);
  }, [initialSection]);

  const studentById = useMemo(() => new Map(students.map((s) => [s.id, s])), [students]);

  const currentSession = useMemo(
    () => sessions.find((s) => s.is_current) || sessions[0] || null,
    [sessions]
  );

  const studentAdvanceMap = useMemo(() => {
    const map = new Map<string, { deposited: number; applied: number; available: number }>();
    for (const s of students) {
      map.set(s.id, { deposited: 0, applied: 0, available: 0 });
    }
    for (const p of payments) {
      if (p.payment_type === 'Advance' && (p.record_status || 'Active') === 'Active') {
        const cur = map.get(p.student_id) || { deposited: 0, applied: 0, available: 0 };
        cur.deposited += p.amount_paid;
        map.set(p.student_id, cur);
      }
    }
    for (const inv of invoices) {
      if (inv.advance_applied > 0 && inv.record_status !== 'Voided') {
        const cur = map.get(inv.student_id) || { deposited: 0, applied: 0, available: 0 };
        cur.applied += inv.advance_applied;
        map.set(inv.student_id, cur);
      }
    }
    for (const [sid, val] of map.entries()) {
      val.available = Math.max(0, val.deposited - val.applied);
      map.set(sid, val);
    }
    return map;
  }, [students, payments, invoices]);

  function switchSection(next: ReportSection) {
    setSection(next);
    setPage(1);
    if (next === 'invoice_register' || next === 'outstanding_dues') {
      setSortKey('date');
      setSortDir('desc');
    } else if (next === 'receipt_register' || next === 'payment_register') {
      setSortKey('payment_date');
      setSortDir('desc');
    } else if (next === 'student_history') {
      setSortKey('outstanding');
      setSortDir('desc');
    }
  }

  function resetFilters() {
    setSearchQuery('');
    setSessionFilter('all');
    setClassFilter('all');
    setStudentFilter('all');
    setMonthFilter('all');
    setStatusFilter('all');
    setMethodFilter('all');
    setDateFrom('');
    setDateTo('');
    setPage(1);
  }

  function toggleSort(key: string) {
    setPage(1);
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'student' || key === 'invoice_number' || key === 'receipt_number' ? 'asc' : 'desc');
    }
  }

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    sessionFilter !== 'all' ||
    classFilter !== 'all' ||
    studentFilter !== 'all' ||
    monthFilter !== 'all' ||
    statusFilter !== 'all' ||
    methodFilter !== 'all' ||
    dateFrom !== '' ||
    dateTo !== '';

  // Filtered students
  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return students.filter((s) => {
      if (sessionFilter !== 'all' && s.session_id !== sessionFilter) return false;
      if (classFilter !== 'all' && s.class_id !== classFilter) return false;
      if (studentFilter !== 'all' && s.id !== studentFilter) return false;
      if (section === 'scholarship_reports' && s.discount_type === 'None') return false;
      if (q) {
        const hay = `${s.student_code} ${s.full_name} ${s.class_name} ${s.guardian_name} ${s.scholarship_name || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [students, sessionFilter, classFilter, studentFilter, section, searchQuery]);

  // Filtered invoices
  const filteredInvoices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = invoices.filter((inv) => {
      if (section !== 'invoice_register' && inv.record_status === 'Voided') return false;
      if (sessionFilter !== 'all' && inv.academic_session_id !== sessionFilter) return false;
      if (classFilter !== 'all' && inv.class_id !== classFilter) return false;
      if (studentFilter !== 'all' && inv.student_id !== studentFilter) return false;
      if (monthFilter !== 'all' && String(inv.billing_month_bs) !== monthFilter) return false;
      if (section === 'outstanding_dues' && (inv.balance_amount <= 0 || inv.record_status === 'Voided')) return false;
      if (section === 'scholarship_reports' && (inv.discount_amount <= 0 || inv.record_status === 'Voided')) return false;
      if (statusFilter !== 'all' && inv.status !== statusFilter) return false;
      const invDate = inv.created_at.slice(0, 10);
      if (dateFrom && invDate < dateFrom) return false;
      if (dateTo && invDate > dateTo) return false;
      if (q) {
        const hay = `${inv.invoice_number} ${inv.invoice_title || ''} ${inv.student_name} ${inv.student_code} ${inv.class_name} ${inv.scholarship_label || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      const mul = sortDir === 'asc' ? 1 : -1;
      switch (sortKey) {
        case 'invoice_number':
          return a.invoice_number.localeCompare(b.invoice_number) * mul;
        case 'student':
          return a.student_name.localeCompare(b.student_name) * mul;
        case 'class':
          return a.class_name.localeCompare(b.class_name) * mul;
        case 'total':
          return (a.total_amount - b.total_amount) * mul;
        case 'paid':
          return (a.paid_amount - b.paid_amount) * mul;
        case 'balance':
          return (a.balance_amount - b.balance_amount) * mul;
        case 'discount':
          return (a.discount_amount - b.discount_amount) * mul;
        case 'date':
        default:
          return a.created_at.localeCompare(b.created_at) * mul;
      }
    });
  }, [
    invoices,
    sessionFilter,
    classFilter,
    studentFilter,
    monthFilter,
    section,
    statusFilter,
    dateFrom,
    dateTo,
    searchQuery,
    sortKey,
    sortDir,
  ]);

  // Filtered payments (STRICTLY 1 row per fee_payments record — zero double counting!)
  const filteredPayments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = payments.filter((p) => {
      const isActivePay = (p.record_status || 'Active') === 'Active';
      if ((section === 'financial_reports' || section === 'advance_reports') && !isActivePay) return false;
      const st = studentById.get(p.student_id);
      if (sessionFilter !== 'all' && st?.session_id !== sessionFilter) return false;
      if (classFilter !== 'all' && st?.class_id !== classFilter) return false;
      if (studentFilter !== 'all' && p.student_id !== studentFilter) return false;
      if (methodFilter !== 'all' && p.payment_method !== methodFilter) return false;
      if (section === 'advance_reports' && p.payment_type !== 'Advance') return false;
      if (dateFrom && p.payment_date < dateFrom) return false;
      if (dateTo && p.payment_date > dateTo) return false;
      if (q) {
        const allocNums = p.allocations.map((a) => a.invoice_number).join(' ');
        const hay = `${p.receipt_number} ${p.id} ${p.student_name} ${p.student_code} ${p.payment_method} ${p.reference_number || ''} ${allocNums}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      const mul = sortDir === 'asc' ? 1 : -1;
      switch (sortKey) {
        case 'receipt_number':
          return a.receipt_number.localeCompare(b.receipt_number) * mul;
        case 'student':
          return a.student_name.localeCompare(b.student_name) * mul;
        case 'amount':
          return (a.amount_paid - b.amount_paid) * mul;
        case 'payment_date':
        default:
          return (
            (a.payment_date.localeCompare(b.payment_date) || a.created_at.localeCompare(b.created_at)) *
            mul
          );
      }
    });
  }, [
    payments,
    studentById,
    sessionFilter,
    classFilter,
    studentFilter,
    methodFilter,
    section,
    dateFrom,
    dateTo,
    searchQuery,
    sortKey,
    sortDir,
  ]);

  // Financial Reports: Monthly BS Collection Chart (strictly active fee_payments.amount_paid)
  const monthlyCollectionChart = useMemo(() => {
    const map = new Map<string, { month: string; sortKey: number; amount: number; count: number }>();
    for (const p of filteredPayments) {
      if ((p.record_status || 'Active') !== 'Active') continue;
      const bs = adToBs(p.payment_date);
      const label = `${getBSMonthName(bs.month).slice(0, 3)} ${bs.year}`;
      const cur = map.get(label) || { month: label, sortKey: bs.year * 100 + bs.month, amount: 0, count: 0 };
      cur.amount += p.amount_paid;
      cur.count += 1;
      map.set(label, cur);
    }
    return Array.from(map.values()).sort((a, b) => a.sortKey - b.sortKey);
  }, [filteredPayments]);

  // Financial Reports: Payment method summary (active only)
  const methodBreakdown = useMemo(() => {
    const map = new Map<string, { method: string; total: number; count: number }>();
    for (const p of filteredPayments) {
      if ((p.record_status || 'Active') !== 'Active') continue;
      const cur = map.get(p.payment_method) || { method: p.payment_method, total: 0, count: 0 };
      cur.total += p.amount_paid;
      cur.count += 1;
      map.set(p.payment_method, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [filteredPayments]);

  // Financial Reports: Class-wise summary (active only)
  const classFinancialSummary = useMemo(() => {
    return classes
      .filter((c) => classFilter === 'all' || c.id === classFilter)
      .map((c) => {
        const clsStudents = students.filter(
          (s) => s.class_id === c.id && (sessionFilter === 'all' || s.session_id === sessionFilter)
        );
        const clsStudentIds = new Set(clsStudents.map((s) => s.id));
        const clsInvoices = filteredInvoices.filter(
          (i) => i.record_status !== 'Voided' && (i.class_id === c.id || clsStudentIds.has(i.student_id))
        );
        const clsPayments = filteredPayments.filter(
          (p) => (p.record_status || 'Active') === 'Active' && clsStudentIds.has(p.student_id)
        );
        const billed = clsInvoices.reduce((sum, i) => sum + i.total_amount, 0);
        const discounts = clsInvoices.reduce((sum, i) => sum + i.discount_amount, 0);
        const collected = clsPayments.reduce((sum, p) => sum + p.amount_paid, 0);
        const outstanding = clsInvoices.reduce((sum, i) => sum + i.balance_amount, 0);
        return {
          id: c.id,
          name: c.name,
          studentCount: clsStudents.length,
          invoiceCount: clsInvoices.length,
          billed,
          discounts,
          collected,
          outstanding,
        };
      });
  }, [classes, classFilter, students, sessionFilter, filteredInvoices, filteredPayments]);

  // Advance Reports: Per-student advance summary
  const advanceStudentRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return students
      .filter((s) => {
        if (sessionFilter !== 'all' && s.session_id !== sessionFilter) return false;
        if (classFilter !== 'all' && s.class_id !== classFilter) return false;
        if (studentFilter !== 'all' && s.id !== studentFilter) return false;
        const adv = studentAdvanceMap.get(s.id);
        if (!adv || (adv.deposited <= 0 && adv.applied <= 0)) return false;
        if (q) {
          const hay = `${s.student_code} ${s.full_name} ${s.class_name}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .map((s) => {
        const adv = studentAdvanceMap.get(s.id) || { deposited: 0, applied: 0, available: 0 };
        return {
          ...s,
          deposited: adv.deposited,
          applied: adv.applied,
          available: adv.available,
        };
      })
      .sort((a, b) => b.available - a.available || b.deposited - a.deposited);
  }, [students, sessionFilter, classFilter, studentFilter, studentAdvanceMap, searchQuery]);

  // Student Financial History rollup
  const studentHistoryRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = students
      .filter((s) => {
        if (sessionFilter !== 'all' && s.session_id !== sessionFilter) return false;
        if (classFilter !== 'all' && s.class_id !== classFilter) return false;
        if (studentFilter !== 'all' && s.id !== studentFilter) return false;
        if (q) {
          const hay = `${s.student_code} ${s.full_name} ${s.class_name} ${s.guardian_name}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .map((s) => {
        const stInv = invoices.filter((i) => {
          if (i.student_id !== s.id || i.record_status === 'Voided') return false;
          if (monthFilter !== 'all' && String(i.billing_month_bs) !== monthFilter) return false;
          const d = i.created_at.slice(0, 10);
          if (dateFrom && d < dateFrom) return false;
          if (dateTo && d > dateTo) return false;
          return true;
        });
        const stPay = payments.filter((p) => {
          if (p.student_id !== s.id || (p.record_status || 'Active') !== 'Active') return false;
          if (dateFrom && p.payment_date < dateFrom) return false;
          if (dateTo && p.payment_date > dateTo) return false;
          return true;
        });
        const totalBilled = stInv.reduce((sum, i) => sum + i.total_amount, 0);
        const totalDiscounts = stInv.reduce((sum, i) => sum + i.discount_amount, 0);
        const totalPaid = stPay.reduce((sum, p) => sum + p.amount_paid, 0);
        const outstanding = stInv.reduce((sum, i) => sum + i.balance_amount, 0);
        const advAvailable = studentAdvanceMap.get(s.id)?.available || 0;
        const ledgerStatus =
          outstanding > 0 ? 'Due' : advAvailable > 0 ? 'Advance' : 'Settled';
        return {
          ...s,
          invoiceCount: stInv.length,
          paymentCount: stPay.length,
          totalBilled,
          totalDiscounts,
          totalPaid,
          advAvailable,
          outstanding,
          ledgerStatus,
        };
      })
      .filter((r) => {
        if (statusFilter === 'Unpaid' || statusFilter === 'Partial') return r.outstanding > 0;
        if (statusFilter === 'Paid') return r.outstanding === 0;
        return true;
      });

    return [...list].sort((a, b) => {
      const mul = sortDir === 'asc' ? 1 : -1;
      switch (sortKey) {
        case 'student':
          return a.full_name.localeCompare(b.full_name) * mul;
        case 'class':
          return a.class_name.localeCompare(b.class_name) * mul;
        case 'billed':
          return (a.totalBilled - b.totalBilled) * mul;
        case 'paid':
          return (a.totalPaid - b.totalPaid) * mul;
        case 'advance':
          return (a.advAvailable - b.advAvailable) * mul;
        case 'outstanding':
        default:
          return (a.outstanding - b.outstanding) * mul;
      }
    });
  }, [
    students,
    sessionFilter,
    classFilter,
    studentFilter,
    searchQuery,
    invoices,
    payments,
    monthFilter,
    dateFrom,
    dateTo,
    studentAdvanceMap,
    statusFilter,
    sortKey,
    sortDir,
  ]);

  // Paginated active slices
  function paginate<T>(items: T[]): T[] {
    const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
    const safePage = Math.min(page, totalPages);
    const startIdx = (safePage - 1) * pageSize;
    return items.slice(startIdx, startIdx + pageSize);
  }

  const pagedInvoices = paginate(filteredInvoices);
  const pagedPayments = paginate(filteredPayments);
  const pagedStudents = paginate(filteredStudents);
  const pagedStudentHistory = paginate(studentHistoryRows);

  // Totals (across ALL active filtered rows, never double-counting or summing voided/reversed entries)
  const filteredActiveInvoices = useMemo(
    () => filteredInvoices.filter((i) => i.record_status !== 'Voided'),
    [filteredInvoices]
  );
  const filteredActivePayments = useMemo(
    () => filteredPayments.filter((p) => (p.record_status || 'Active') === 'Active'),
    [filteredPayments]
  );

  const invoiceTotals = useMemo(
    () => ({
      total: filteredActiveInvoices.reduce((s, i) => s + i.total_amount, 0),
      paid: filteredActiveInvoices.reduce((s, i) => s + i.paid_amount, 0),
      advance: filteredActiveInvoices.reduce((s, i) => s + i.advance_applied, 0),
      discount: filteredActiveInvoices.reduce((s, i) => s + i.discount_amount, 0),
      balance: filteredActiveInvoices.reduce((s, i) => s + i.balance_amount, 0),
    }),
    [filteredActiveInvoices]
  );

  const paymentTotals = useMemo(
    () => ({
      amountPaid: filteredActivePayments.reduce((s, p) => s + p.amount_paid, 0),
      advanceUsed: filteredActivePayments.reduce((s, p) => s + p.advance_used, 0),
    }),
    [filteredActivePayments]
  );

  const historyTotals = useMemo(
    () => ({
      billed: studentHistoryRows.reduce((s, r) => s + r.totalBilled, 0),
      discounts: studentHistoryRows.reduce((s, r) => s + r.totalDiscounts, 0),
      paid: studentHistoryRows.reduce((s, r) => s + r.totalPaid, 0),
      advance: studentHistoryRows.reduce((s, r) => s + r.advAvailable, 0),
      outstanding: studentHistoryRows.reduce((s, r) => s + r.outstanding, 0),
    }),
    [studentHistoryRows]
  );

  // Linked payments for Invoice Payment History Modal
  const linkedPaymentsForInvoice = useMemo(() => {
    if (!historyInvoice) return [];
    return payments
      .map((p) => {
        const alloc = p.allocations.find((a) => a.invoice_id === historyInvoice.id);
        if (!alloc && p.invoice_id !== historyInvoice.id) return null;
        return {
          payment: p,
          allocatedCash: alloc ? alloc.allocated_amount : p.amount_paid,
          allocatedAdvance: alloc ? Number(alloc.advance_allocated || 0) : 0,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [historyInvoice, payments]);

  async function handleExportExcel() {
    setExporting(true);
    try {
      const dateStamp = getTodayBS().readable.replace(/\s+/g, '-');
      if (section === 'invoice_register' || section === 'outstanding_dues') {
        const cols: ExcelColumnSpec<ReportInvoice>[] = [
          { header: 'Invoice No.', width: 16, type: 'string', value: (r) => r.invoice_number, totalValue: `Total (${filteredInvoices.length})` },
          { header: 'Student ID', width: 14, type: 'string', value: (r) => r.student_code },
          { header: 'Student Name', width: 24, type: 'string', value: (r) => r.student_name },
          { header: 'Class', width: 14, type: 'string', value: (r) => r.class_name },
          { header: 'Billing Period (BS)', width: 22, type: 'string', value: (r) => r.invoice_title || `${getBSMonthName(r.billing_month_bs)} ${r.billing_year_bs}` },
          { header: 'Invoice Date (BS)', width: 16, type: 'string', value: (r) => adToBs(r.created_at.slice(0, 10)).readable },
          { header: 'Discount', width: 13, type: 'number', value: (r) => r.discount_amount, totalValue: invoiceTotals.discount },
          { header: 'Total Amount', width: 14, type: 'number', value: (r) => r.total_amount, totalValue: invoiceTotals.total },
          { header: 'Paid (Cash)', width: 14, type: 'number', value: (r) => r.paid_amount, totalValue: invoiceTotals.paid },
          { header: 'Advance Applied', width: 15, type: 'number', value: (r) => r.advance_applied, totalValue: invoiceTotals.advance },
          { header: 'Outstanding', width: 14, type: 'number', value: (r) => r.balance_amount, totalValue: invoiceTotals.balance },
          { header: 'Status', width: 12, type: 'string', value: (r) => r.status },
        ];
        await exportReportToExcel(
          `bms-${section}-${dateStamp}.xlsx`,
          section === 'outstanding_dues' ? 'Outstanding Dues' : 'Invoice Register',
          cols,
          filteredInvoices,
          true
        );
      } else if (section === 'receipt_register' || section === 'payment_register' || (section === 'financial_reports' && financialSubView === 'collection')) {
        const cols: ExcelColumnSpec<ReportPayment>[] = [
          { header: 'Receipt No.', width: 18, type: 'string', value: (r) => r.receipt_number, totalValue: `Total (${filteredPayments.length})` },
          { header: 'Payment ID', width: 16, type: 'string', value: (r) => r.id.slice(0, 8) },
          { header: 'Student ID', width: 14, type: 'string', value: (r) => r.student_code },
          { header: 'Student Name', width: 24, type: 'string', value: (r) => r.student_name },
          { header: 'Class', width: 14, type: 'string', value: (r) => studentById.get(r.student_id)?.class_name || '-' },
          { header: 'Payment Date (BS)', width: 16, type: 'string', value: (r) => adToBs(r.payment_date).readable },
          { header: 'Method', width: 15, type: 'string', value: (r) => r.payment_method },
          { header: 'Reference No.', width: 16, type: 'string', value: (r) => r.reference_number || '-' },
          { header: 'Amount Received', width: 16, type: 'number', value: (r) => r.amount_paid, totalValue: paymentTotals.amountPaid },
          { header: 'Advance Used', width: 14, type: 'number', value: (r) => r.advance_used, totalValue: paymentTotals.advanceUsed },
          {
            header: 'Related Invoices',
            width: 30,
            type: 'string',
            value: (r) =>
              r.payment_type === 'Advance'
                ? 'Advance Deposit'
                : r.allocations.map((a) => a.invoice_number).join(', ') || r.invoice_number,
          },
        ];
        await exportReportToExcel(
          `bms-${section}-${dateStamp}.xlsx`,
          section === 'payment_register' ? 'Payment Register' : 'Receipt Register',
          cols,
          filteredPayments,
          true
        );
      } else if (section === 'financial_reports' && financialSubView === 'class_summary') {
        const cols: ExcelColumnSpec<(typeof classFinancialSummary)[number]>[] = [
          { header: 'Class', width: 18, type: 'string', value: (r) => r.name, totalValue: 'Totals' },
          { header: 'Students', width: 12, type: 'number', value: (r) => r.studentCount, totalValue: classFinancialSummary.reduce((s, r) => s + r.studentCount, 0) },
          { header: 'Invoices', width: 12, type: 'number', value: (r) => r.invoiceCount, totalValue: classFinancialSummary.reduce((s, r) => s + r.invoiceCount, 0) },
          { header: 'Total Billed', width: 15, type: 'number', value: (r) => r.billed, totalValue: classFinancialSummary.reduce((s, r) => s + r.billed, 0) },
          { header: 'Scholarships', width: 14, type: 'number', value: (r) => r.discounts, totalValue: classFinancialSummary.reduce((s, r) => s + r.discounts, 0) },
          { header: 'Total Collected', width: 15, type: 'number', value: (r) => r.collected, totalValue: classFinancialSummary.reduce((s, r) => s + r.collected, 0) },
          { header: 'Outstanding', width: 15, type: 'number', value: (r) => r.outstanding, totalValue: classFinancialSummary.reduce((s, r) => s + r.outstanding, 0) },
        ];
        await exportReportToExcel(`bms-class-financial-${dateStamp}.xlsx`, 'Class Financial', cols, classFinancialSummary, true);
      } else if (section === 'scholarship_reports') {
        const cols: ExcelColumnSpec<ReportInvoice>[] = [
          { header: 'Invoice No.', width: 16, type: 'string', value: (r) => r.invoice_number, totalValue: `Total (${filteredInvoices.length})` },
          { header: 'Student', width: 24, type: 'string', value: (r) => r.student_name },
          { header: 'Class', width: 14, type: 'string', value: (r) => r.class_name },
          { header: 'Scholarship Label', width: 22, type: 'string', value: (r) => r.scholarship_label || 'Scholarship' },
          { header: 'Billing Period (BS)', width: 20, type: 'string', value: (r) => `${getBSMonthName(r.billing_month_bs)} ${r.billing_year_bs}` },
          { header: 'Discount Granted', width: 16, type: 'number', value: (r) => r.discount_amount, totalValue: invoiceTotals.discount },
          { header: 'Net Billed', width: 14, type: 'number', value: (r) => r.total_amount, totalValue: invoiceTotals.total },
        ];
        await exportReportToExcel(`bms-scholarships-${dateStamp}.xlsx`, 'Scholarships', cols, filteredInvoices, true);
      } else if (section === 'advance_reports') {
        const cols: ExcelColumnSpec<(typeof advanceStudentRows)[number]>[] = [
          { header: 'Student ID', width: 14, type: 'string', value: (r) => r.student_code, totalValue: `Total (${advanceStudentRows.length})` },
          { header: 'Student Name', width: 24, type: 'string', value: (r) => r.full_name },
          { header: 'Class', width: 14, type: 'string', value: (r) => r.class_name },
          { header: 'Total Deposited', width: 16, type: 'number', value: (r) => r.deposited, totalValue: advanceStudentRows.reduce((s, r) => s + r.deposited, 0) },
          { header: 'Applied to Invoices', width: 18, type: 'number', value: (r) => r.applied, totalValue: advanceStudentRows.reduce((s, r) => s + r.applied, 0) },
          { header: 'Available Credit', width: 16, type: 'number', value: (r) => r.available, totalValue: advanceStudentRows.reduce((s, r) => s + r.available, 0) },
        ];
        await exportReportToExcel(`bms-advance-reports-${dateStamp}.xlsx`, 'Advance Reports', cols, advanceStudentRows, true);
      } else if (section === 'student_history') {
        const cols: ExcelColumnSpec<(typeof studentHistoryRows)[number]>[] = [
          { header: 'Student ID', width: 14, type: 'string', value: (r) => r.student_code, totalValue: `Total (${studentHistoryRows.length})` },
          { header: 'Student Name', width: 24, type: 'string', value: (r) => r.full_name },
          { header: 'Class', width: 14, type: 'string', value: (r) => r.class_name },
          { header: 'Total Billed', width: 15, type: 'number', value: (r) => r.totalBilled, totalValue: historyTotals.billed },
          { header: 'Scholarships', width: 14, type: 'number', value: (r) => r.totalDiscounts, totalValue: historyTotals.discounts },
          { header: 'Total Paid', width: 15, type: 'number', value: (r) => r.totalPaid, totalValue: historyTotals.paid },
          { header: 'Advance Credit', width: 15, type: 'number', value: (r) => r.advAvailable, totalValue: historyTotals.advance },
          { header: 'Outstanding', width: 15, type: 'number', value: (r) => r.outstanding, totalValue: historyTotals.outstanding },
          { header: 'Status', width: 12, type: 'string', value: (r) => r.ledgerStatus },
        ];
        await exportReportToExcel(`bms-student-history-${dateStamp}.xlsx`, 'Student History', cols, studentHistoryRows, true);
      } else {
        const cols: ExcelColumnSpec<ReportStudent>[] = [
          { header: 'Student ID', width: 14, type: 'string', value: (r) => r.student_code },
          { header: 'Student Name', width: 24, type: 'string', value: (r) => r.full_name },
          { header: 'Class', width: 14, type: 'string', value: (r) => r.class_name },
          { header: 'Admission (BS)', width: 16, type: 'string', value: (r) => adToBs(r.admission_date_ad).readable },
          { header: 'Scholarship', width: 20, type: 'string', value: (r) => r.scholarship_name || '-' },
          { header: 'Status', width: 12, type: 'string', value: (r) => r.status },
        ];
        await exportReportToExcel(`bms-student-roster-${dateStamp}.xlsx`, 'Student Roster', cols, filteredStudents, false);
      }
    } finally {
      setExporting(false);
    }
  }

  const showMonthFilter =
    section === 'invoice_register' ||
    section === 'outstanding_dues' ||
    section === 'scholarship_reports' ||
    section === 'student_history';
  const showStatusFilter =
    section === 'invoice_register' || section === 'student_history';
  const showMethodFilter =
    section === 'receipt_register' ||
    section === 'payment_register' ||
    (section === 'financial_reports' && financialSubView === 'collection');

  const activeSectionLabel = SECTION_TABS.find((t) => t.id === section)?.label || 'Reports';

  return (
    <div className="space-y-4">
      {/* Header row — Clean heading with no subtitle */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold tracking-tight text-[var(--text-primary)] sm:text-2xl">
          Reports
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          {reconciliations.length > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setAuditOpen(true)}
            >
              <Scale className="h-4 w-4 text-amber-600" />
              Reconciliation Audit ({reconciliations.length})
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleExportExcel}
            disabled={exporting}
          >
            <FileSpreadsheet className="h-4 w-4" />
            {exporting ? 'Exporting...' : 'Export Excel (.xlsx)'}
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={() => window.print()}
          >
            <Printer className="h-4 w-4" />
            Print Report
          </Button>
        </div>
      </div>

      {/* 8-Section Navigation Bar */}
      <div className="no-print overflow-x-auto pb-1">
        <div className="inline-flex min-w-full gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1">
          {SECTION_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = section === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => switchSection(tab.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-[#123778] text-white shadow-xs dark:bg-[#2459C5]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Sub-navigation when Financial Reports is active */}
      {section === 'financial_reports' && (
        <div className="no-print flex flex-wrap items-center gap-2">
          {[
            { id: 'collection' as FinancialSubView, label: 'Fee Collection & Monthly Chart' },
            { id: 'class_summary' as FinancialSubView, label: 'Class-wise Financial Summary' },
            { id: 'admissions' as FinancialSubView, label: 'Admissions & Student Roster' },
          ].map((sub) => (
            <button
              key={sub.id}
              type="button"
              onClick={() => {
                setFinancialSubView(sub.id);
                setPage(1);
              }}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                financialSubView === sub.id
                  ? 'border-[#2459C5] bg-[#2459C5]/10 text-[#123778] dark:border-[#4F8CFF] dark:bg-[#4F8CFF]/15 dark:text-[#93C5FD]'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {sub.label}
            </button>
          ))}
        </div>
      )}

      {/* Filter Bar */}
      <div className="no-print rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6">
          <div className="relative sm:col-span-2 lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            <Input
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search student, ID, invoice no., receipt no., or ref..."
              className="pl-9 text-xs"
            />
          </div>

          <Select
            aria-label="Filter by academic session"
            value={sessionFilter}
            onChange={(e) => {
              setSessionFilter(e.target.value);
              setPage(1);
            }}
            className="text-xs"
          >
            <option value="all">All Sessions</option>
            {sessions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}{s.is_current ? ' (Current)' : ''}
              </option>
            ))}
          </Select>

          <Select
            aria-label="Filter by class"
            value={classFilter}
            onChange={(e) => {
              setClassFilter(e.target.value);
              setPage(1);
            }}
            className="text-xs"
          >
            <option value="all">All Classes</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>

          <Select
            aria-label="Filter by student"
            value={studentFilter}
            onChange={(e) => {
              setStudentFilter(e.target.value);
              setPage(1);
            }}
            className="text-xs"
          >
            <option value="all">All Students</option>
            {students.map((s) => (
              <option key={s.id} value={s.id}>
                {s.full_name} ({s.student_code})
              </option>
            ))}
          </Select>

          {showMonthFilter && (
            <Select
              aria-label="Filter by billing month"
              value={monthFilter}
              onChange={(e) => {
                setMonthFilter(e.target.value);
                setPage(1);
              }}
              className="text-xs"
            >
              <option value="all">All BS Months</option>
              {Array.from({ length: 12 }, (_, idx) => idx + 1).map((m) => (
                <option key={m} value={String(m)}>
                  {getBSMonthName(m)}
                </option>
              ))}
            </Select>
          )}

          {showStatusFilter && (
            <Select
              aria-label="Filter by invoice status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="text-xs"
            >
              <option value="all">All Statuses</option>
              <option value="Paid">Paid / Settled</option>
              <option value="Partial">Partial</option>
              <option value="Unpaid">Unpaid</option>
            </Select>
          )}

          {showMethodFilter && (
            <Select
              aria-label="Filter by payment method"
              value={methodFilter}
              onChange={(e) => {
                setMethodFilter(e.target.value);
                setPage(1);
              }}
              className="text-xs"
            >
              <option value="all">All Methods</option>
              <option value="Cash">Cash</option>
              <option value="Bank Transfer">Bank Transfer</option>
              <option value="eSewa">eSewa</option>
              <option value="Khalti">Khalti</option>
              <option value="ConnectIPS">ConnectIPS</option>
              <option value="Cheque">Cheque</option>
            </Select>
          )}

          <div className="flex items-center gap-1.5 sm:col-span-2">
            <Input
              type="date"
              aria-label="From date"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setPage(1);
              }}
              className="text-xs"
            />
            <span className="text-xs text-[var(--text-muted)]">to</span>
            <Input
              type="date"
              aria-label="To date"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setPage(1);
              }}
              className="text-xs"
            />
          </div>

          <div className="flex items-center gap-2">
            {hasActiveFilters && (
              <Button type="button" variant="outline" size="sm" onClick={resetFilters}>
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </Button>
            )}

            {section === 'invoice_register' && <TableColumnToggle {...invoiceTable} />}
            {section === 'receipt_register' && <TableColumnToggle {...receiptTable} />}
            {section === 'payment_register' && <TableColumnToggle {...paymentTable} />}
            {section === 'outstanding_dues' && <TableColumnToggle {...outstandingTable} />}
            {section === 'student_history' && <TableColumnToggle {...studentHistoryTable} />}
            {section === 'financial_reports' && financialSubView === 'admissions' && (
              <TableColumnToggle {...studentRosterTable} />
            )}
          </div>
        </div>
      </div>

      {/* Printable Report Surface (hidden from print if Invoice Detail modal is open) */}
      <div
        id={detailInvoice ? undefined : 'printable-document'}
        className={`${detailInvoice ? 'no-print ' : ''}rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-xs`}
      >
        {/* Print-only school header */}
        <div className="hidden border-b-2 border-slate-800 p-4 print:block">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <SchoolCrest logoUrl={schoolLogoUrl} size="sm" />
              <div>
                <h2 className="text-base font-bold text-slate-900">{schoolName}</h2>
                <p className="text-xs text-slate-600">
                  {activeSectionLabel} — Printed {getTodayBS().readable} BS
                </p>
              </div>
            </div>
            <div className="text-right text-xs text-slate-600">
              {currentSession && <div>Session: {currentSession.name}</div>}
            </div>
          </div>
        </div>

        {/* SECTION 1: FINANCIAL REPORTS */}
        {section === 'financial_reports' && (
          <div className="space-y-5 p-4">
            {financialSubView === 'collection' && (
              <>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-3.5">
                    <div className="text-xs font-medium text-[var(--text-secondary)]">
                      Actual Cash Collected
                    </div>
                    <div className="mt-1 text-lg font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                      {formatNPR(paymentTotals.amountPaid, currency)}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                      {filteredPayments.length} receipts (net money received)
                    </div>
                  </div>
                  <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-3.5">
                    <div className="text-xs font-medium text-[var(--text-secondary)]">
                      Total Billed (Filtered)
                    </div>
                    <div className="mt-1 text-lg font-bold tabular-nums text-[var(--text-primary)]">
                      {formatNPR(invoiceTotals.total, currency)}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                      {filteredInvoices.length} invoices
                    </div>
                  </div>
                  <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-3.5">
                    <div className="text-xs font-medium text-[var(--text-secondary)]">
                      Outstanding Receivables
                    </div>
                    <div className="mt-1 text-lg font-bold tabular-nums text-rose-700 dark:text-rose-400">
                      {formatNPR(invoiceTotals.balance, currency)}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                      {filteredInvoices.filter((i) => i.balance_amount > 0).length} open invoices
                    </div>
                  </div>
                  <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-3.5">
                    <div className="text-xs font-medium text-[var(--text-secondary)]">
                      Scholarships & Discounts
                    </div>
                    <div className="mt-1 text-lg font-bold tabular-nums text-amber-700 dark:text-amber-400">
                      {formatNPR(invoiceTotals.discount, currency)}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                      Advance used: {formatNPR(paymentTotals.advanceUsed, currency)}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                  <div className="rounded-lg border border-[var(--border)] p-4 lg:col-span-2">
                    <div className="mb-3 flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                        Monthly Fee Collection (BS)
                      </h3>
                      <span className="text-[11px] text-[var(--text-muted)]">
                        Based on unique receipts
                      </span>
                    </div>
                    {monthlyCollectionChart.length === 0 ? (
                      <div className="flex h-56 items-center justify-center text-xs text-[var(--text-muted)]">
                        No payment collections match current filters.
                      </div>
                    ) : (
                      <MonthlyCollectionChart data={monthlyCollectionChart} currency={currency} />
                    )}
                  </div>

                  <div className="rounded-lg border border-[var(--border)] p-4">
                    <h3 className="mb-3 text-sm font-semibold text-[var(--text-primary)]">
                      Collection by Payment Mode
                    </h3>
                    {methodBreakdown.length === 0 ? (
                      <p className="text-xs text-[var(--text-muted)]">No payments recorded.</p>
                    ) : (
                      <div className="space-y-2.5">
                        {methodBreakdown.map((m) => (
                          <div
                            key={m.method}
                            className="flex items-center justify-between rounded-md border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 text-xs"
                          >
                            <div>
                              <div className="font-semibold text-[var(--text-primary)]">
                                {m.method}
                              </div>
                              <div className="text-[11px] text-[var(--text-muted)]">
                                {m.count} {m.count === 1 ? 'receipt' : 'receipts'}
                              </div>
                            </div>
                            <div className="font-bold tabular-nums text-[var(--text-primary)]">
                              {formatNPR(m.total, currency)}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </>
            )}

            {financialSubView === 'class_summary' && (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-[var(--border)] bg-[var(--surface-muted)] text-xs font-semibold uppercase text-[var(--text-secondary)]">
                      <th className="px-3 py-2.5">Class</th>
                      <th className="px-3 py-2.5 text-right">Students</th>
                      <th className="px-3 py-2.5 text-right">Invoices</th>
                      <th className="px-3 py-2.5 text-right">Total Billed</th>
                      <th className="px-3 py-2.5 text-right">Scholarships</th>
                      <th className="px-3 py-2.5 text-right">Collected</th>
                      <th className="px-3 py-2.5 text-right">Outstanding</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {classFinancialSummary.map((row) => (
                      <tr key={row.id} className="hover:bg-[var(--surface-hover)]">
                        <td className="px-3 py-2.5 font-semibold text-[var(--text-primary)]">
                          {row.name}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{row.studentCount}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{row.invoiceCount}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">
                          {formatNPR(row.billed, currency)}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-amber-600">
                          {formatNPR(row.discounts, currency)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-emerald-600">
                          {formatNPR(row.collected, currency)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-bold tabular-nums text-rose-600">
                          {formatNPR(row.outstanding, currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-slate-700 bg-[var(--surface-muted)] font-bold dark:border-slate-500">
                      <td className="px-3 py-2.5">Totals</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">
                        {classFinancialSummary.reduce((s, r) => s + r.studentCount, 0)}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">
                        {classFinancialSummary.reduce((s, r) => s + r.invoiceCount, 0)}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">
                        {formatNPR(classFinancialSummary.reduce((s, r) => s + r.billed, 0), currency)}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-amber-600">
                        {formatNPR(classFinancialSummary.reduce((s, r) => s + r.discounts, 0), currency)}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-emerald-600">
                        {formatNPR(classFinancialSummary.reduce((s, r) => s + r.collected, 0), currency)}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-rose-600">
                        {formatNPR(classFinancialSummary.reduce((s, r) => s + r.outstanding, 0), currency)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}

            {financialSubView === 'admissions' && (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-[var(--border)] bg-[var(--surface-muted)] text-xs font-semibold uppercase text-[var(--text-secondary)]">
                        {studentRosterTable.isVisible('student_code') && (
                          <th className={studentRosterTable.cellPadClass}>Student ID</th>
                        )}
                        {studentRosterTable.isVisible('student') && (
                          <th className={studentRosterTable.cellPadClass}>Student Name</th>
                        )}
                        {studentRosterTable.isVisible('class') && (
                          <th className={studentRosterTable.cellPadClass}>Class</th>
                        )}
                        {studentRosterTable.isVisible('admission') && (
                          <th className={studentRosterTable.cellPadClass}>Admission (BS)</th>
                        )}
                        {studentRosterTable.isVisible('scholarship') && (
                          <th className={studentRosterTable.cellPadClass}>Scholarship</th>
                        )}
                        {studentRosterTable.isVisible('status') && (
                          <th className={studentRosterTable.cellPadClass}>Status</th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]">
                      {pagedStudents.length === 0 ? (
                        <tr>
                          <td
                            colSpan={Math.max(1, studentRosterTable.visibleCount)}
                            className="py-8 text-center text-[var(--text-secondary)]"
                          >
                            No students match the selected filters.
                          </td>
                        </tr>
                      ) : (
                        pagedStudents.map((s) => (
                          <tr key={s.id} className="hover:bg-[var(--surface-hover)]">
                            {studentRosterTable.isVisible('student_code') && (
                              <td className={`${studentRosterTable.cellPadClass} font-mono text-xs text-[var(--text-muted)]`}>
                                {s.student_code}
                              </td>
                            )}
                            {studentRosterTable.isVisible('student') && (
                              <td className={`${studentRosterTable.cellPadClass} font-semibold text-[var(--text-primary)]`}>
                                {s.full_name}
                              </td>
                            )}
                            {studentRosterTable.isVisible('class') && (
                              <td className={studentRosterTable.cellPadClass}>{s.class_name}</td>
                            )}
                            {studentRosterTable.isVisible('admission') && (
                              <td className={studentRosterTable.cellPadClass}>
                                {adToBs(s.admission_date_ad).readable} BS
                              </td>
                            )}
                            {studentRosterTable.isVisible('scholarship') && (
                              <td className={studentRosterTable.cellPadClass}>
                                {s.discount_type === 'None'
                                  ? '-'
                                  : `${s.scholarship_name || 'Discount'} (${
                                      s.discount_type === 'Percentage'
                                        ? `${s.discount_value}%`
                                        : formatNPR(s.discount_value, currency)
                                    })`}
                              </td>
                            )}
                            {studentRosterTable.isVisible('status') && (
                              <td className={studentRosterTable.cellPadClass}>
                                <Badge variant={s.status === 'Active' ? 'success' : 'secondary'}>
                                  {s.status}
                                </Badge>
                              </td>
                            )}
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
                <PaginationFooter
                  totalItems={filteredStudents.length}
                  page={page}
                  pageSize={pageSize}
                  onPageChange={setPage}
                  onPageSizeChange={setPageSize}
                />
              </>
            )}
          </div>
        )}

        {/* SECTION 2: INVOICE REGISTER */}
        {section === 'invoice_register' && (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[var(--border)] bg-[var(--surface-muted)] text-xs font-semibold uppercase text-[var(--text-secondary)]">
                    {invoiceTable.isVisible('invoice_number') && (
                      <SortableHeader
                        label="Invoice No."
                        sortKey="invoice_number"
                        activeKey={sortKey}
                        sortDir={sortDir}
                        onToggle={toggleSort}
                        className={invoiceTable.cellPadClass}
                      />
                    )}
                    {invoiceTable.isVisible('student') && (
                      <SortableHeader
                        label="Student"
                        sortKey="student"
                        activeKey={sortKey}
                        sortDir={sortDir}
                        onToggle={toggleSort}
                        className={invoiceTable.cellPadClass}
                      />
                    )}
                    {invoiceTable.isVisible('class') && (
                      <SortableHeader
                        label="Class"
                        sortKey="class"
                        activeKey={sortKey}
                        sortDir={sortDir}
                        onToggle={toggleSort}
                        className={invoiceTable.cellPadClass}
                      />
                    )}
                    {invoiceTable.isVisible('month') && (
                      <th className={invoiceTable.cellPadClass}>Billing Month</th>
                    )}
                    {invoiceTable.isVisible('invoice_date') && (
                      <SortableHeader
                        label="Invoice Date (BS)"
                        sortKey="date"
                        activeKey={sortKey}
                        sortDir={sortDir}
                        onToggle={toggleSort}
                        className={invoiceTable.cellPadClass}
                      />
                    )}
                    {invoiceTable.isVisible('total') && (
                      <SortableHeader
                        label="Total Amount"
                        sortKey="total"
                        activeKey={sortKey}
                        sortDir={sortDir}
                        onToggle={toggleSort}
                        align="right"
                        className={invoiceTable.cellPadClass}
                      />
                    )}
                    {invoiceTable.isVisible('paid') && (
                      <SortableHeader
                        label="Paid Amount"
                        sortKey="paid"
                        activeKey={sortKey}
                        sortDir={sortDir}
                        onToggle={toggleSort}
                        align="right"
                        className={invoiceTable.cellPadClass}
                      />
                    )}
                    {invoiceTable.isVisible('outstanding') && (
                      <SortableHeader
                        label="Outstanding"
                        sortKey="balance"
                        activeKey={sortKey}
                        sortDir={sortDir}
                        onToggle={toggleSort}
                        align="right"
                        className={invoiceTable.cellPadClass}
                      />
                    )}
                    {invoiceTable.isVisible('status') && (
                      <th className={invoiceTable.cellPadClass}>Status</th>
                    )}
                    {invoiceTable.isVisible('actions') && (
                      <th className={`${invoiceTable.cellPadClass} no-print text-right`}>Actions</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {pagedInvoices.length === 0 ? (
                    <tr>
                      <td
                        colSpan={Math.max(1, invoiceTable.visibleCount)}
                        className="py-10 text-center text-[var(--text-secondary)]"
                      >
                        No invoices match the selected filters.
                      </td>
                    </tr>
                  ) : (
                    pagedInvoices.map((inv) => {
                      const isVoided = inv.record_status === 'Voided';
                      return (
                      <tr key={inv.id} className={`${isVoided ? 'opacity-60 ' : ''}hover:bg-[var(--surface-hover)]`}>
                        {invoiceTable.isVisible('invoice_number') && (
                          <td className={`${invoiceTable.cellPadClass} font-mono text-xs font-semibold text-[#123778] dark:text-[#93C5FD]`}>
                            <div>{inv.invoice_number}</div>
                            {inv.reconciled_at && (
                              <span className="text-[10px] font-sans font-semibold text-amber-600">
                                {isVoided ? 'Voided' : 'Corrected'}
                              </span>
                            )}
                          </td>
                        )}
                        {invoiceTable.isVisible('student') && (
                          <td className={invoiceTable.cellPadClass}>
                            <div className="font-semibold text-[var(--text-primary)]">{inv.student_name}</div>
                            <div className="text-[11px] text-[var(--text-muted)]">{inv.student_code}</div>
                          </td>
                        )}
                        {invoiceTable.isVisible('class') && (
                          <td className={invoiceTable.cellPadClass}>{inv.class_name}</td>
                        )}
                        {invoiceTable.isVisible('month') && (
                          <td className={invoiceTable.cellPadClass}>
                            <div>{getBSMonthName(inv.billing_month_bs)} {inv.billing_year_bs}</div>
                            {inv.invoice_title && (
                              <div className="max-w-[200px] truncate text-[11px] text-[var(--text-muted)]">
                                {inv.invoice_title}
                              </div>
                            )}
                          </td>
                        )}
                        {invoiceTable.isVisible('invoice_date') && (
                          <td className={`${invoiceTable.cellPadClass} whitespace-nowrap text-xs`}>
                            {adToBs(inv.created_at.slice(0, 10)).readable} BS
                          </td>
                        )}
                        {invoiceTable.isVisible('total') && (
                          <td className={`${invoiceTable.cellPadClass} text-right font-semibold tabular-nums`}>
                            {formatNPR(inv.total_amount, currency)}
                          </td>
                        )}
                        {invoiceTable.isVisible('paid') && (
                          <td className={`${invoiceTable.cellPadClass} text-right tabular-nums text-emerald-600`}>
                            <div>{formatNPR(inv.paid_amount, currency)}</div>
                            {inv.advance_applied > 0 && (
                              <div className="text-[10px] text-teal-600">
                                +{formatNPR(inv.advance_applied, currency)} adv
                              </div>
                            )}
                          </td>
                        )}
                        {invoiceTable.isVisible('outstanding') && (
                          <td className={`${invoiceTable.cellPadClass} text-right font-bold tabular-nums text-rose-600`}>
                            {formatNPR(inv.balance_amount, currency)}
                          </td>
                        )}
                        {invoiceTable.isVisible('status') && (
                          <td className={invoiceTable.cellPadClass}>
                            {isVoided ? (
                              <Badge variant="danger">Voided</Badge>
                            ) : (
                              <Badge
                                variant={
                                  inv.status === 'Paid'
                                    ? 'success'
                                    : inv.status === 'Partial'
                                      ? 'warning'
                                      : 'danger'
                                }
                              >
                                {inv.status}
                              </Badge>
                            )}
                          </td>
                        )}
                        {invoiceTable.isVisible('actions') && (
                          <td className={`${invoiceTable.cellPadClass} no-print text-right`}>
                            <div className="inline-flex items-center gap-1">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => setDetailInvoice(inv)}
                                title="View Invoice Details"
                              >
                                <Eye className="h-3.5 w-3.5" /> View
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => setHistoryInvoice(inv)}
                                title="Payment History for this Invoice"
                              >
                                <History className="h-3.5 w-3.5" /> Payments
                              </Button>
                              {canReconcile && !isVoided && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => setReconcileTarget({ kind: 'invoice', invoice: inv })}
                                  title="Reconcile / Correct Entry"
                                >
                                  <Scale className="h-3.5 w-3.5 text-amber-600" /> Reconcile
                                </Button>
                              )}
                              {canPermanentDelete && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => setDeleteTarget({ kind: 'invoice', invoice: inv })}
                                  title="Permanently Delete Invoice"
                                  className="text-red-600 hover:bg-red-50 hover:text-red-700 dark:text-red-400 dark:hover:bg-red-950/40"
                                >
                                  <Trash2 className="h-3.5 w-3.5" /> Delete
                                </Button>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                    })
                  )}
                </tbody>
                {filteredInvoices.length > 0 && (
                  <tfoot>
                    <tr className="border-t-2 border-slate-700 bg-[var(--surface-muted)] font-bold dark:border-slate-500">
                      <td colSpan={Math.max(1, [
                        invoiceTable.isVisible('invoice_number'),
                        invoiceTable.isVisible('student'),
                        invoiceTable.isVisible('class'),
                        invoiceTable.isVisible('month'),
                        invoiceTable.isVisible('invoice_date'),
                      ].filter(Boolean).length)} className={invoiceTable.cellPadClass}>
                        Filtered Totals ({filteredInvoices.length} invoices)
                      </td>
                      {invoiceTable.isVisible('total') && (
                        <td className={`${invoiceTable.cellPadClass} text-right tabular-nums`}>
                          {formatNPR(invoiceTotals.total, currency)}
                        </td>
                      )}
                      {invoiceTable.isVisible('paid') && (
                        <td className={`${invoiceTable.cellPadClass} text-right tabular-nums text-emerald-600`}>
                          {formatNPR(invoiceTotals.paid, currency)}
                        </td>
                      )}
                      {invoiceTable.isVisible('outstanding') && (
                        <td className={`${invoiceTable.cellPadClass} text-right tabular-nums text-rose-600`}>
                          {formatNPR(invoiceTotals.balance, currency)}
                        </td>
                      )}
                      {invoiceTable.isVisible('status') && <td className={invoiceTable.cellPadClass} />}
                      {invoiceTable.isVisible('actions') && <td className={`${invoiceTable.cellPadClass} no-print`} />}
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
            <PaginationFooter
              totalItems={filteredInvoices.length}
              page={page}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
            />
          </>
        )}

        {/* SECTION 3: RECEIPT REGISTER (Strictly 1 row per official receipt) */}
        {section === 'receipt_register' && (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[var(--border)] bg-[var(--surface-muted)] text-xs font-semibold uppercase text-[var(--text-secondary)]">
                    {receiptTable.isVisible('receipt_number') && (
                      <SortableHeader
                        label="Receipt No."
                        sortKey="receipt_number"
                        activeKey={sortKey}
                        sortDir={sortDir}
                        onToggle={toggleSort}
                        className={receiptTable.cellPadClass}
                      />
                    )}
                    {receiptTable.isVisible('student') && (
                      <SortableHeader
                        label="Student"
                        sortKey="student"
                        activeKey={sortKey}
                        sortDir={sortDir}
                        onToggle={toggleSort}
                        className={receiptTable.cellPadClass}
                      />
                    )}
                    {receiptTable.isVisible('class') && (
                      <th className={receiptTable.cellPadClass}>Class</th>
                    )}
                    {receiptTable.isVisible('payment_date') && (
                      <SortableHeader
                        label="Payment Date (BS)"
                        sortKey="payment_date"
                        activeKey={sortKey}
                        sortDir={sortDir}
                        onToggle={toggleSort}
                        className={receiptTable.cellPadClass}
                      />
                    )}
                    {receiptTable.isVisible('method') && (
                      <th className={receiptTable.cellPadClass}>Method</th>
                    )}
                    {receiptTable.isVisible('amount') && (
                      <SortableHeader
                        label="Amount Received"
                        sortKey="amount"
                        activeKey={sortKey}
                        sortDir={sortDir}
                        onToggle={toggleSort}
                        align="right"
                        className={receiptTable.cellPadClass}
                      />
                    )}
                    {receiptTable.isVisible('related_invoices') && (
                      <th className={receiptTable.cellPadClass}>Related Invoices</th>
                    )}
                    {receiptTable.isVisible('actions') && (
                      <th className={`${receiptTable.cellPadClass} no-print text-right`}>Actions</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {pagedPayments.length === 0 ? (
                    <tr>
                      <td
                        colSpan={Math.max(1, receiptTable.visibleCount)}
                        className="py-10 text-center text-[var(--text-secondary)]"
                      >
                        No receipts match the selected filters.
                      </td>
                    </tr>
                  ) : (
                    pagedPayments.map((p) => {
                      const st = studentById.get(p.student_id);
                      const invCount = p.allocations.length;
                      const isInactivePay = (p.record_status || 'Active') !== 'Active';
                      return (
                        <tr key={p.id} className={`${isInactivePay ? 'opacity-60 ' : ''}hover:bg-[var(--surface-hover)]`}>
                          {receiptTable.isVisible('receipt_number') && (
                            <td className={`${receiptTable.cellPadClass} font-mono text-xs font-semibold text-[#123778] dark:text-[#93C5FD]`}>
                              <div>{p.receipt_number}</div>
                              {isInactivePay && (
                                <Badge variant="danger">{p.record_status}</Badge>
                              )}
                              {p.reconciled_from_payment_id && (
                                <Badge variant="info">Reconciled</Badge>
                              )}
                            </td>
                          )}
                          {receiptTable.isVisible('student') && (
                            <td className={receiptTable.cellPadClass}>
                              <div className="font-semibold text-[var(--text-primary)]">{p.student_name}</div>
                              <div className="text-[11px] text-[var(--text-muted)]">{p.student_code}</div>
                            </td>
                          )}
                          {receiptTable.isVisible('class') && (
                            <td className={receiptTable.cellPadClass}>{st?.class_name || '-'}</td>
                          )}
                          {receiptTable.isVisible('payment_date') && (
                            <td className={`${receiptTable.cellPadClass} whitespace-nowrap text-xs`}>
                              {adToBs(p.payment_date).readable} BS
                            </td>
                          )}
                          {receiptTable.isVisible('method') && (
                            <td className={receiptTable.cellPadClass}>
                              <div className="flex flex-wrap items-center gap-1">
                                <Badge variant="secondary">{p.payment_method}</Badge>
                                {p.payment_type === 'Advance' && (
                                  <Badge variant="info">Advance Deposit</Badge>
                                )}
                                {p.advance_used > 0 && (
                                  <span className="rounded bg-teal-100 px-1.5 py-0.5 text-[10px] font-semibold text-teal-800 dark:bg-teal-950 dark:text-teal-300">
                                    +{formatNPR(p.advance_used, currency)} adv
                                  </span>
                                )}
                              </div>
                            </td>
                          )}
                          {receiptTable.isVisible('amount') && (
                            <td className={`${receiptTable.cellPadClass} text-right font-bold tabular-nums text-emerald-600`}>
                              {formatNPR(p.amount_paid, currency)}
                            </td>
                          )}
                          {receiptTable.isVisible('related_invoices') && (
                            <td className={receiptTable.cellPadClass}>
                              {p.payment_type === 'Advance' ? (
                                <span className="text-xs text-[var(--text-muted)]">Advance Credit</span>
                              ) : invCount > 1 ? (
                                <button
                                  type="button"
                                  onClick={() => setRelatedInvoicesPayment(p)}
                                  className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-0.5 text-xs font-semibold text-[#123778] hover:bg-blue-100 dark:bg-blue-950/60 dark:text-[#93C5FD]"
                                >
                                  <Layers className="h-3 w-3" />
                                  {invCount} Invoices
                                </button>
                              ) : (
                                <span className="font-mono text-xs text-[var(--text-secondary)]">
                                  {p.allocations[0]?.invoice_number || p.invoice_number}
                                </span>
                              )}
                            </td>
                          )}
                          {receiptTable.isVisible('actions') && (
                            <td className={`${receiptTable.cellPadClass} no-print text-right`}>
                              <div className="inline-flex items-center gap-1">
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => setReceiptPayment(p)}
                                >
                                  <Printer className="h-3.5 w-3.5" /> Reprint
                                </Button>
                                {p.payment_type === 'Invoice' && invCount > 0 && (
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => setRelatedInvoicesPayment(p)}
                                  >
                                    <Eye className="h-3.5 w-3.5" /> Invoices
                                  </Button>
                                )}
                                {canReconcile && !isInactivePay && (
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => setReconcileTarget({ kind: 'payment', payment: p })}
                                    title="Reconcile / Correct Entry"
                                  >
                                    <Scale className="h-3.5 w-3.5 text-amber-600" /> Reconcile
                                  </Button>
                                )}
                                {canPermanentDelete && (
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => setDeleteTarget({ kind: 'payment', payment: p })}
                                    title="Permanently Delete Receipt"
                                    className="text-red-600 hover:bg-red-50 hover:text-red-700 dark:text-red-400 dark:hover:bg-red-950/40"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" /> Delete
                                  </Button>
                                )}
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
                {filteredPayments.length > 0 && (
                  <tfoot>
                    <tr className="border-t-2 border-slate-700 bg-[var(--surface-muted)] font-bold dark:border-slate-500">
                      <td
                        colSpan={Math.max(1, [
                          receiptTable.isVisible('receipt_number'),
                          receiptTable.isVisible('student'),
                          receiptTable.isVisible('class'),
                          receiptTable.isVisible('payment_date'),
                          receiptTable.isVisible('method'),
                        ].filter(Boolean).length)}
                        className={receiptTable.cellPadClass}
                      >
                        Filtered Total ({filteredPayments.length} receipts)
                      </td>
                      {receiptTable.isVisible('amount') && (
                        <td className={`${receiptTable.cellPadClass} text-right tabular-nums text-emerald-600`}>
                          {formatNPR(paymentTotals.amountPaid, currency)}
                        </td>
                      )}
                      {receiptTable.isVisible('related_invoices') && <td className={receiptTable.cellPadClass} />}
                      {receiptTable.isVisible('actions') && <td className={`${receiptTable.cellPadClass} no-print`} />}
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
            <PaginationFooter
              totalItems={filteredPayments.length}
              page={page}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
            />
          </>
        )}

        {/* SECTION 4: PAYMENT REGISTER (Transaction audit register, 1 row per fee_payments row) */}
        {section === 'payment_register' && (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[var(--border)] bg-[var(--surface-muted)] text-xs font-semibold uppercase text-[var(--text-secondary)]">
                    {paymentTable.isVisible('payment_id') && (
                      <th className={paymentTable.cellPadClass}>Payment ID</th>
                    )}
                    {paymentTable.isVisible('receipt_number') && (
                      <SortableHeader
                        label="Receipt No."
                        sortKey="receipt_number"
                        activeKey={sortKey}
                        sortDir={sortDir}
                        onToggle={toggleSort}
                        className={paymentTable.cellPadClass}
                      />
                    )}
                    {paymentTable.isVisible('student') && (
                      <SortableHeader
                        label="Student"
                        sortKey="student"
                        activeKey={sortKey}
                        sortDir={sortDir}
                        onToggle={toggleSort}
                        className={paymentTable.cellPadClass}
                      />
                    )}
                    {paymentTable.isVisible('class') && (
                      <th className={paymentTable.cellPadClass}>Class</th>
                    )}
                    {paymentTable.isVisible('payment_date') && (
                      <SortableHeader
                        label="Payment Date (BS)"
                        sortKey="payment_date"
                        activeKey={sortKey}
                        sortDir={sortDir}
                        onToggle={toggleSort}
                        className={paymentTable.cellPadClass}
                      />
                    )}
                    {paymentTable.isVisible('method') && (
                      <th className={paymentTable.cellPadClass}>Method</th>
                    )}
                    {paymentTable.isVisible('reference') && (
                      <th className={paymentTable.cellPadClass}>Reference No.</th>
                    )}
                    {paymentTable.isVisible('amount') && (
                      <SortableHeader
                        label="Amount Received"
                        sortKey="amount"
                        activeKey={sortKey}
                        sortDir={sortDir}
                        onToggle={toggleSort}
                        align="right"
                        className={paymentTable.cellPadClass}
                      />
                    )}
                    {paymentTable.isVisible('advance_used') && (
                      <th className={`${paymentTable.cellPadClass} text-right`}>Advance Used</th>
                    )}
                    {paymentTable.isVisible('actions') && (
                      <th className={`${paymentTable.cellPadClass} no-print text-right`}>Actions</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {pagedPayments.length === 0 ? (
                    <tr>
                      <td
                        colSpan={Math.max(1, paymentTable.visibleCount)}
                        className="py-10 text-center text-[var(--text-secondary)]"
                      >
                        No payment transactions match the selected filters.
                      </td>
                    </tr>
                  ) : (
                    pagedPayments.map((p) => {
                      const st = studentById.get(p.student_id);
                      const isInactivePay = (p.record_status || 'Active') !== 'Active';
                      return (
                        <tr key={p.id} className={`${isInactivePay ? 'opacity-60 ' : ''}hover:bg-[var(--surface-hover)]`}>
                          {paymentTable.isVisible('payment_id') && (
                            <td className={`${paymentTable.cellPadClass} font-mono text-[11px] text-[var(--text-muted)]`}>
                              {p.id.slice(0, 8)}
                            </td>
                          )}
                          {paymentTable.isVisible('receipt_number') && (
                            <td className={`${paymentTable.cellPadClass} font-mono text-xs font-semibold`}>
                              <div>{p.receipt_number}</div>
                              {isInactivePay && <Badge variant="danger">{p.record_status}</Badge>}
                            </td>
                          )}
                          {paymentTable.isVisible('student') && (
                            <td className={`${paymentTable.cellPadClass} font-semibold text-[var(--text-primary)]`}>
                              {p.student_name}
                            </td>
                          )}
                          {paymentTable.isVisible('class') && (
                            <td className={paymentTable.cellPadClass}>{st?.class_name || '-'}</td>
                          )}
                          {paymentTable.isVisible('payment_date') && (
                            <td className={`${paymentTable.cellPadClass} whitespace-nowrap text-xs`}>
                              {adToBs(p.payment_date).readable} BS
                            </td>
                          )}
                          {paymentTable.isVisible('method') && (
                            <td className={paymentTable.cellPadClass}>
                              <Badge variant="secondary">{p.payment_method}</Badge>
                            </td>
                          )}
                          {paymentTable.isVisible('reference') && (
                            <td className={`${paymentTable.cellPadClass} font-mono text-xs text-[var(--text-secondary)]`}>
                              {p.reference_number || '-'}
                            </td>
                          )}
                          {paymentTable.isVisible('amount') && (
                            <td className={`${paymentTable.cellPadClass} text-right font-bold tabular-nums text-emerald-600`}>
                              {formatNPR(p.amount_paid, currency)}
                            </td>
                          )}
                          {paymentTable.isVisible('advance_used') && (
                            <td className={`${paymentTable.cellPadClass} text-right tabular-nums text-teal-600`}>
                              {p.advance_used > 0 ? formatNPR(p.advance_used, currency) : '-'}
                            </td>
                          )}
                          {paymentTable.isVisible('actions') && (
                            <td className={`${paymentTable.cellPadClass} no-print text-right`}>
                              <div className="inline-flex items-center gap-1">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => setReceiptPayment(p)}
                                >
                                  <Printer className="h-3.5 w-3.5" /> Receipt
                                </Button>
                                {canReconcile && !isInactivePay && (
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => setReconcileTarget({ kind: 'payment', payment: p })}
                                    title="Reconcile / Correct Entry"
                                  >
                                    <Scale className="h-3.5 w-3.5 text-amber-600" /> Reconcile
                                  </Button>
                                )}
                                {canPermanentDelete && (
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => setDeleteTarget({ kind: 'payment', payment: p })}
                                    title="Permanently Delete Receipt"
                                    className="text-red-600 hover:bg-red-50 hover:text-red-700 dark:text-red-400 dark:hover:bg-red-950/40"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" /> Delete
                                  </Button>
                                )}
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
                {filteredPayments.length > 0 && (
                  <tfoot>
                    <tr className="border-t-2 border-slate-700 bg-[var(--surface-muted)] font-bold dark:border-slate-500">
                      <td
                        colSpan={Math.max(1, [
                          paymentTable.isVisible('payment_id'),
                          paymentTable.isVisible('receipt_number'),
                          paymentTable.isVisible('student'),
                          paymentTable.isVisible('class'),
                          paymentTable.isVisible('payment_date'),
                          paymentTable.isVisible('method'),
                          paymentTable.isVisible('reference'),
                        ].filter(Boolean).length)}
                        className={paymentTable.cellPadClass}
                      >
                        Filtered Total ({filteredPayments.length} payments)
                      </td>
                      {paymentTable.isVisible('amount') && (
                        <td className={`${paymentTable.cellPadClass} text-right tabular-nums text-emerald-600`}>
                          {formatNPR(paymentTotals.amountPaid, currency)}
                        </td>
                      )}
                      {paymentTable.isVisible('advance_used') && (
                        <td className={`${paymentTable.cellPadClass} text-right tabular-nums text-teal-600`}>
                          {formatNPR(paymentTotals.advanceUsed, currency)}
                        </td>
                      )}
                      {paymentTable.isVisible('actions') && <td className={`${paymentTable.cellPadClass} no-print`} />}
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
            <PaginationFooter
              totalItems={filteredPayments.length}
              page={page}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
            />
          </>
        )}

        {/* SECTION 5: OUTSTANDING DUES */}
        {section === 'outstanding_dues' && (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[var(--border)] bg-[var(--surface-muted)] text-xs font-semibold uppercase text-[var(--text-secondary)]">
                    {outstandingTable.isVisible('invoice_number') && (
                      <SortableHeader
                        label="Invoice No."
                        sortKey="invoice_number"
                        activeKey={sortKey}
                        sortDir={sortDir}
                        onToggle={toggleSort}
                        className={outstandingTable.cellPadClass}
                      />
                    )}
                    {outstandingTable.isVisible('student') && (
                      <SortableHeader
                        label="Student"
                        sortKey="student"
                        activeKey={sortKey}
                        sortDir={sortDir}
                        onToggle={toggleSort}
                        className={outstandingTable.cellPadClass}
                      />
                    )}
                    {outstandingTable.isVisible('class') && (
                      <SortableHeader
                        label="Class"
                        sortKey="class"
                        activeKey={sortKey}
                        sortDir={sortDir}
                        onToggle={toggleSort}
                        className={outstandingTable.cellPadClass}
                      />
                    )}
                    {outstandingTable.isVisible('month') && (
                      <th className={outstandingTable.cellPadClass}>Billing Month</th>
                    )}
                    {outstandingTable.isVisible('total') && (
                      <SortableHeader
                        label="Net Total"
                        sortKey="total"
                        activeKey={sortKey}
                        sortDir={sortDir}
                        onToggle={toggleSort}
                        align="right"
                        className={outstandingTable.cellPadClass}
                      />
                    )}
                    {outstandingTable.isVisible('paid') && (
                      <SortableHeader
                        label="Paid"
                        sortKey="paid"
                        activeKey={sortKey}
                        sortDir={sortDir}
                        onToggle={toggleSort}
                        align="right"
                        className={outstandingTable.cellPadClass}
                      />
                    )}
                    {outstandingTable.isVisible('balance') && (
                      <SortableHeader
                        label="Outstanding"
                        sortKey="balance"
                        activeKey={sortKey}
                        sortDir={sortDir}
                        onToggle={toggleSort}
                        align="right"
                        className={outstandingTable.cellPadClass}
                      />
                    )}
                    {outstandingTable.isVisible('status') && (
                      <th className={outstandingTable.cellPadClass}>Status</th>
                    )}
                    {outstandingTable.isVisible('actions') && (
                      <th className={`${outstandingTable.cellPadClass} no-print text-right`}>Actions</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {pagedInvoices.length === 0 ? (
                    <tr>
                      <td
                        colSpan={Math.max(1, outstandingTable.visibleCount)}
                        className="py-10 text-center text-[var(--text-secondary)]"
                      >
                        No outstanding dues found.
                      </td>
                    </tr>
                  ) : (
                    pagedInvoices.map((inv) => (
                      <tr key={inv.id} className="hover:bg-[var(--surface-hover)]">
                        {outstandingTable.isVisible('invoice_number') && (
                          <td className={`${outstandingTable.cellPadClass} font-mono text-xs font-semibold`}>
                            {inv.invoice_number}
                          </td>
                        )}
                        {outstandingTable.isVisible('student') && (
                          <td className={outstandingTable.cellPadClass}>
                            <div className="font-semibold text-[var(--text-primary)]">{inv.student_name}</div>
                            <div className="text-[11px] text-[var(--text-muted)]">{inv.student_code}</div>
                          </td>
                        )}
                        {outstandingTable.isVisible('class') && (
                          <td className={outstandingTable.cellPadClass}>{inv.class_name}</td>
                        )}
                        {outstandingTable.isVisible('month') && (
                          <td className={outstandingTable.cellPadClass}>
                            {getBSMonthName(inv.billing_month_bs)} {inv.billing_year_bs}
                          </td>
                        )}
                        {outstandingTable.isVisible('total') && (
                          <td className={`${outstandingTable.cellPadClass} text-right tabular-nums`}>
                            {formatNPR(inv.total_amount, currency)}
                          </td>
                        )}
                        {outstandingTable.isVisible('paid') && (
                          <td className={`${outstandingTable.cellPadClass} text-right tabular-nums text-emerald-600`}>
                            {formatNPR(inv.paid_amount + inv.advance_applied, currency)}
                          </td>
                        )}
                        {outstandingTable.isVisible('balance') && (
                          <td className={`${outstandingTable.cellPadClass} text-right font-bold tabular-nums text-rose-600`}>
                            {formatNPR(inv.balance_amount, currency)}
                          </td>
                        )}
                        {outstandingTable.isVisible('status') && (
                          <td className={outstandingTable.cellPadClass}>
                            <Badge variant={inv.status === 'Partial' ? 'warning' : 'danger'}>
                              {inv.status}
                            </Badge>
                          </td>
                        )}
                        {outstandingTable.isVisible('actions') && (
                          <td className={`${outstandingTable.cellPadClass} no-print text-right`}>
                            <div className="inline-flex items-center gap-1.5">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => setDetailInvoice(inv)}
                              >
                                <Eye className="h-3.5 w-3.5" /> View
                              </Button>
                              <Link
                                href={`/fees?tab=ledger&studentId=${inv.student_id}`}
                                className="rounded-md bg-[#123778] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#2459C5]"
                              >
                                Settle
                              </Link>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
                {filteredInvoices.length > 0 && (
                  <tfoot>
                    <tr className="border-t-2 border-slate-700 bg-[var(--surface-muted)] font-bold dark:border-slate-500">
                      <td
                        colSpan={Math.max(1, [
                          outstandingTable.isVisible('invoice_number'),
                          outstandingTable.isVisible('student'),
                          outstandingTable.isVisible('class'),
                          outstandingTable.isVisible('month'),
                        ].filter(Boolean).length)}
                        className={outstandingTable.cellPadClass}
                      >
                        Total Outstanding ({filteredInvoices.length} invoices)
                      </td>
                      {outstandingTable.isVisible('total') && (
                        <td className={`${outstandingTable.cellPadClass} text-right tabular-nums`}>
                          {formatNPR(invoiceTotals.total, currency)}
                        </td>
                      )}
                      {outstandingTable.isVisible('paid') && (
                        <td className={`${outstandingTable.cellPadClass} text-right tabular-nums text-emerald-600`}>
                          {formatNPR(invoiceTotals.paid + invoiceTotals.advance, currency)}
                        </td>
                      )}
                      {outstandingTable.isVisible('balance') && (
                        <td className={`${outstandingTable.cellPadClass} text-right tabular-nums text-rose-600`}>
                          {formatNPR(invoiceTotals.balance, currency)}
                        </td>
                      )}
                      {outstandingTable.isVisible('status') && <td className={outstandingTable.cellPadClass} />}
                      {outstandingTable.isVisible('actions') && <td className={`${outstandingTable.cellPadClass} no-print`} />}
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
            <PaginationFooter
              totalItems={filteredInvoices.length}
              page={page}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
            />
          </>
        )}

        {/* SECTION 6: SCHOLARSHIP REPORTS */}
        {section === 'scholarship_reports' && (
          <div className="space-y-5 p-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-3.5">
                <div className="text-xs font-medium text-[var(--text-secondary)]">
                  Scholarship Beneficiaries
                </div>
                <div className="mt-1 text-lg font-bold tabular-nums text-[var(--text-primary)]">
                  {filteredStudents.length}
                </div>
              </div>
              <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-3.5">
                <div className="text-xs font-medium text-[var(--text-secondary)]">
                  Discounted Invoices
                </div>
                <div className="mt-1 text-lg font-bold tabular-nums text-[var(--text-primary)]">
                  {filteredInvoices.length}
                </div>
              </div>
              <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-3.5">
                <div className="text-xs font-medium text-[var(--text-secondary)]">
                  Total Scholarship Value Granted
                </div>
                <div className="mt-1 text-lg font-bold tabular-nums text-amber-700 dark:text-amber-400">
                  {formatNPR(invoiceTotals.discount, currency)}
                </div>
              </div>
            </div>

            <div>
              <h3 className="mb-2 text-sm font-semibold text-[var(--text-primary)]">
                Students Receiving Scholarships / Discounts
              </h3>
              <div className="overflow-x-auto rounded-lg border border-[var(--border)]">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-[var(--border)] bg-[var(--surface-muted)] text-xs font-semibold uppercase text-[var(--text-secondary)]">
                      <th className="px-3 py-2">Student ID</th>
                      <th className="px-3 py-2">Student Name</th>
                      <th className="px-3 py-2">Class</th>
                      <th className="px-3 py-2">Scholarship Plan</th>
                      <th className="px-3 py-2 text-right">Concession</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {filteredStudents.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-xs text-[var(--text-secondary)]">
                          No scholarship beneficiaries match current filters.
                        </td>
                      </tr>
                    ) : (
                      filteredStudents.map((s) => (
                        <tr key={s.id} className="hover:bg-[var(--surface-hover)]">
                          <td className="px-3 py-2 font-mono text-xs text-[var(--text-muted)]">{s.student_code}</td>
                          <td className="px-3 py-2 font-semibold">{s.full_name}</td>
                          <td className="px-3 py-2">{s.class_name}</td>
                          <td className="px-3 py-2">{s.scholarship_name || 'Fee Concession'}</td>
                          <td className="px-3 py-2 text-right font-semibold tabular-nums text-amber-600">
                            {s.discount_type === 'Percentage'
                              ? `${s.discount_value}%`
                              : formatNPR(s.discount_value, currency)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div>
              <h3 className="mb-2 text-sm font-semibold text-[var(--text-primary)]">
                Invoice-Level Scholarship Deductions
              </h3>
              <div className="overflow-x-auto rounded-lg border border-[var(--border)]">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-[var(--border)] bg-[var(--surface-muted)] text-xs font-semibold uppercase text-[var(--text-secondary)]">
                      <th className="px-3 py-2">Invoice No.</th>
                      <th className="px-3 py-2">Student</th>
                      <th className="px-3 py-2">Class</th>
                      <th className="px-3 py-2">BS Month</th>
                      <th className="px-3 py-2">Scholarship Label</th>
                      <th className="px-3 py-2 text-right">Discount Granted</th>
                      <th className="px-3 py-2 text-right">Net Billed</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {pagedInvoices.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-6 text-center text-xs text-[var(--text-secondary)]">
                          No discounted invoices match current filters.
                        </td>
                      </tr>
                    ) : (
                      pagedInvoices.map((inv) => (
                        <tr key={inv.id} className="hover:bg-[var(--surface-hover)]">
                          <td className="px-3 py-2 font-mono text-xs font-semibold">{inv.invoice_number}</td>
                          <td className="px-3 py-2 font-semibold">{inv.student_name}</td>
                          <td className="px-3 py-2">{inv.class_name}</td>
                          <td className="px-3 py-2">
                            {getBSMonthName(inv.billing_month_bs)} {inv.billing_year_bs}
                          </td>
                          <td className="px-3 py-2">{inv.scholarship_label || 'Scholarship'}</td>
                          <td className="px-3 py-2 text-right font-semibold tabular-nums text-amber-600">
                            {formatNPR(inv.discount_amount, currency)}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums">
                            {formatNPR(inv.total_amount, currency)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                  {filteredInvoices.length > 0 && (
                    <tfoot>
                      <tr className="border-t-2 border-slate-700 bg-[var(--surface-muted)] font-bold dark:border-slate-500">
                        <td colSpan={5} className="px-3 py-2">
                          Filtered Totals ({filteredInvoices.length} invoices)
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums text-amber-600">
                          {formatNPR(invoiceTotals.discount, currency)}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {formatNPR(invoiceTotals.total, currency)}
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
              <PaginationFooter
                totalItems={filteredInvoices.length}
                page={page}
                pageSize={pageSize}
                onPageChange={setPage}
                onPageSizeChange={setPageSize}
              />
            </div>
          </div>
        )}

        {/* SECTION 7: ADVANCE PAYMENT REPORTS */}
        {section === 'advance_reports' && (
          <div className="space-y-5 p-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-3.5">
                <div className="text-xs font-medium text-[var(--text-secondary)]">
                  Total Advance Deposited
                </div>
                <div className="mt-1 text-lg font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                  {formatNPR(advanceStudentRows.reduce((s, r) => s + r.deposited, 0), currency)}
                </div>
              </div>
              <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-3.5">
                <div className="text-xs font-medium text-[var(--text-secondary)]">
                  Advance Applied to Invoices
                </div>
                <div className="mt-1 text-lg font-bold tabular-nums text-[var(--text-primary)]">
                  {formatNPR(advanceStudentRows.reduce((s, r) => s + r.applied, 0), currency)}
                </div>
              </div>
              <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-3.5">
                <div className="text-xs font-medium text-[var(--text-secondary)]">
                  Available Credit Liability
                </div>
                <div className="mt-1 text-lg font-bold tabular-nums text-teal-700 dark:text-teal-400">
                  {formatNPR(advanceStudentRows.reduce((s, r) => s + r.available, 0), currency)}
                </div>
              </div>
            </div>

            <div>
              <h3 className="mb-2 text-sm font-semibold text-[var(--text-primary)]">
                Student Advance Balances
              </h3>
              <div className="overflow-x-auto rounded-lg border border-[var(--border)]">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-[var(--border)] bg-[var(--surface-muted)] text-xs font-semibold uppercase text-[var(--text-secondary)]">
                      <th className="px-3 py-2">Student</th>
                      <th className="px-3 py-2">Class</th>
                      <th className="px-3 py-2 text-right">Deposited</th>
                      <th className="px-3 py-2 text-right">Applied</th>
                      <th className="px-3 py-2 text-right">Available Credit</th>
                      <th className="no-print px-3 py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {advanceStudentRows.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-6 text-center text-xs text-[var(--text-secondary)]">
                          No advance balances match current filters.
                        </td>
                      </tr>
                    ) : (
                      advanceStudentRows.map((row) => (
                        <tr key={row.id} className="hover:bg-[var(--surface-hover)]">
                          <td className="px-3 py-2">
                            <div className="font-semibold">{row.full_name}</div>
                            <div className="text-[11px] text-[var(--text-muted)]">{row.student_code}</div>
                          </td>
                          <td className="px-3 py-2">{row.class_name}</td>
                          <td className="px-3 py-2 text-right tabular-nums">
                            {formatNPR(row.deposited, currency)}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums text-[var(--text-secondary)]">
                            {formatNPR(row.applied, currency)}
                          </td>
                          <td className="px-3 py-2 text-right font-bold tabular-nums text-teal-600">
                            {formatNPR(row.available, currency)}
                          </td>
                          <td className="no-print px-3 py-2 text-right">
                            <Link
                              href={`/fees?tab=ledger&studentId=${row.id}`}
                              className="text-xs font-semibold text-[#2459C5] hover:underline"
                            >
                              Open Ledger
                            </Link>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div>
              <h3 className="mb-2 text-sm font-semibold text-[var(--text-primary)]">
                Advance Deposit Receipts
              </h3>
              <div className="overflow-x-auto rounded-lg border border-[var(--border)]">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-[var(--border)] bg-[var(--surface-muted)] text-xs font-semibold uppercase text-[var(--text-secondary)]">
                      <th className="px-3 py-2">Receipt No.</th>
                      <th className="px-3 py-2">Student</th>
                      <th className="px-3 py-2">Date (BS)</th>
                      <th className="px-3 py-2">Method</th>
                      <th className="px-3 py-2 text-right">Amount</th>
                      <th className="no-print px-3 py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {pagedPayments.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-6 text-center text-xs text-[var(--text-secondary)]">
                          No advance deposit transactions found.
                        </td>
                      </tr>
                    ) : (
                      pagedPayments.map((p) => (
                        <tr key={p.id} className="hover:bg-[var(--surface-hover)]">
                          <td className="px-3 py-2 font-mono text-xs font-semibold">{p.receipt_number}</td>
                          <td className="px-3 py-2 font-semibold">{p.student_name}</td>
                          <td className="px-3 py-2 text-xs">{adToBs(p.payment_date).readable} BS</td>
                          <td className="px-3 py-2">
                            <Badge variant="secondary">{p.payment_method}</Badge>
                          </td>
                          <td className="px-3 py-2 text-right font-bold tabular-nums text-emerald-600">
                            {formatNPR(p.amount_paid, currency)}
                          </td>
                          <td className="no-print px-3 py-2 text-right">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => setReceiptPayment(p)}
                            >
                              <Printer className="h-3.5 w-3.5" /> Reprint
                            </Button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              <PaginationFooter
                totalItems={filteredPayments.length}
                page={page}
                pageSize={pageSize}
                onPageChange={setPage}
                onPageSizeChange={setPageSize}
              />
            </div>
          </div>
        )}

        {/* SECTION 8: STUDENT FINANCIAL HISTORY */}
        {section === 'student_history' && (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[var(--border)] bg-[var(--surface-muted)] text-xs font-semibold uppercase text-[var(--text-secondary)]">
                    {studentHistoryTable.isVisible('student') && (
                      <SortableHeader
                        label="Student"
                        sortKey="student"
                        activeKey={sortKey}
                        sortDir={sortDir}
                        onToggle={toggleSort}
                        className={studentHistoryTable.cellPadClass}
                      />
                    )}
                    {studentHistoryTable.isVisible('class') && (
                      <SortableHeader
                        label="Class"
                        sortKey="class"
                        activeKey={sortKey}
                        sortDir={sortDir}
                        onToggle={toggleSort}
                        className={studentHistoryTable.cellPadClass}
                      />
                    )}
                    {studentHistoryTable.isVisible('billed') && (
                      <SortableHeader
                        label="Total Billed"
                        sortKey="billed"
                        activeKey={sortKey}
                        sortDir={sortDir}
                        onToggle={toggleSort}
                        align="right"
                        className={studentHistoryTable.cellPadClass}
                      />
                    )}
                    {studentHistoryTable.isVisible('discounts') && (
                      <th className={`${studentHistoryTable.cellPadClass} text-right`}>Scholarships</th>
                    )}
                    {studentHistoryTable.isVisible('paid') && (
                      <SortableHeader
                        label="Total Paid"
                        sortKey="paid"
                        activeKey={sortKey}
                        sortDir={sortDir}
                        onToggle={toggleSort}
                        align="right"
                        className={studentHistoryTable.cellPadClass}
                      />
                    )}
                    {studentHistoryTable.isVisible('advance') && (
                      <SortableHeader
                        label="Advance Credit"
                        sortKey="advance"
                        activeKey={sortKey}
                        sortDir={sortDir}
                        onToggle={toggleSort}
                        align="right"
                        className={studentHistoryTable.cellPadClass}
                      />
                    )}
                    {studentHistoryTable.isVisible('outstanding') && (
                      <SortableHeader
                        label="Outstanding"
                        sortKey="outstanding"
                        activeKey={sortKey}
                        sortDir={sortDir}
                        onToggle={toggleSort}
                        align="right"
                        className={studentHistoryTable.cellPadClass}
                      />
                    )}
                    {studentHistoryTable.isVisible('status') && (
                      <th className={studentHistoryTable.cellPadClass}>Status</th>
                    )}
                    {studentHistoryTable.isVisible('actions') && (
                      <th className={`${studentHistoryTable.cellPadClass} no-print text-right`}>Actions</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {pagedStudentHistory.length === 0 ? (
                    <tr>
                      <td
                        colSpan={Math.max(1, studentHistoryTable.visibleCount)}
                        className="py-10 text-center text-[var(--text-secondary)]"
                      >
                        No students match current filters.
                      </td>
                    </tr>
                  ) : (
                    pagedStudentHistory.map((row) => (
                      <tr key={row.id} className="hover:bg-[var(--surface-hover)]">
                        {studentHistoryTable.isVisible('student') && (
                          <td className={studentHistoryTable.cellPadClass}>
                            <div className="font-semibold text-[var(--text-primary)]">{row.full_name}</div>
                            <div className="text-[11px] text-[var(--text-muted)]">
                              {row.student_code} • {row.guardian_name}
                            </div>
                          </td>
                        )}
                        {studentHistoryTable.isVisible('class') && (
                          <td className={studentHistoryTable.cellPadClass}>{row.class_name}</td>
                        )}
                        {studentHistoryTable.isVisible('billed') && (
                          <td className={`${studentHistoryTable.cellPadClass} text-right tabular-nums`}>
                            {formatNPR(row.totalBilled, currency)}
                          </td>
                        )}
                        {studentHistoryTable.isVisible('discounts') && (
                          <td className={`${studentHistoryTable.cellPadClass} text-right tabular-nums text-amber-600`}>
                            {formatNPR(row.totalDiscounts, currency)}
                          </td>
                        )}
                        {studentHistoryTable.isVisible('paid') && (
                          <td className={`${studentHistoryTable.cellPadClass} text-right font-semibold tabular-nums text-emerald-600`}>
                            {formatNPR(row.totalPaid, currency)}
                          </td>
                        )}
                        {studentHistoryTable.isVisible('advance') && (
                          <td className={`${studentHistoryTable.cellPadClass} text-right tabular-nums text-teal-600`}>
                            {row.advAvailable > 0 ? formatNPR(row.advAvailable, currency) : '-'}
                          </td>
                        )}
                        {studentHistoryTable.isVisible('outstanding') && (
                          <td className={`${studentHistoryTable.cellPadClass} text-right font-bold tabular-nums text-rose-600`}>
                            {formatNPR(row.outstanding, currency)}
                          </td>
                        )}
                        {studentHistoryTable.isVisible('status') && (
                          <td className={studentHistoryTable.cellPadClass}>
                            <Badge
                              variant={
                                row.ledgerStatus === 'Due'
                                  ? 'danger'
                                  : row.ledgerStatus === 'Advance'
                                    ? 'info'
                                    : 'success'
                              }
                            >
                              {row.ledgerStatus}
                            </Badge>
                          </td>
                        )}
                        {studentHistoryTable.isVisible('actions') && (
                          <td className={`${studentHistoryTable.cellPadClass} no-print text-right`}>
                            <Link
                              href={`/fees?tab=ledger&studentId=${row.id}`}
                              className="inline-flex items-center rounded-md border border-[var(--border)] px-2.5 py-1 text-xs font-semibold text-[#123778] hover:bg-[var(--surface-hover)] dark:text-[#93C5FD]"
                            >
                              Open Ledger
                            </Link>
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
                {studentHistoryRows.length > 0 && (
                  <tfoot>
                    <tr className="border-t-2 border-slate-700 bg-[var(--surface-muted)] font-bold dark:border-slate-500">
                      <td
                        colSpan={Math.max(1, [
                          studentHistoryTable.isVisible('student'),
                          studentHistoryTable.isVisible('class'),
                        ].filter(Boolean).length)}
                        className={studentHistoryTable.cellPadClass}
                      >
                        Filtered Totals ({studentHistoryRows.length} students)
                      </td>
                      {studentHistoryTable.isVisible('billed') && (
                        <td className={`${studentHistoryTable.cellPadClass} text-right tabular-nums`}>
                          {formatNPR(historyTotals.billed, currency)}
                        </td>
                      )}
                      {studentHistoryTable.isVisible('discounts') && (
                        <td className={`${studentHistoryTable.cellPadClass} text-right tabular-nums text-amber-600`}>
                          {formatNPR(historyTotals.discounts, currency)}
                        </td>
                      )}
                      {studentHistoryTable.isVisible('paid') && (
                        <td className={`${studentHistoryTable.cellPadClass} text-right tabular-nums text-emerald-600`}>
                          {formatNPR(historyTotals.paid, currency)}
                        </td>
                      )}
                      {studentHistoryTable.isVisible('advance') && (
                        <td className={`${studentHistoryTable.cellPadClass} text-right tabular-nums text-teal-600`}>
                          {formatNPR(historyTotals.advance, currency)}
                        </td>
                      )}
                      {studentHistoryTable.isVisible('outstanding') && (
                        <td className={`${studentHistoryTable.cellPadClass} text-right tabular-nums text-rose-600`}>
                          {formatNPR(historyTotals.outstanding, currency)}
                        </td>
                      )}
                      {studentHistoryTable.isVisible('status') && <td className={studentHistoryTable.cellPadClass} />}
                      {studentHistoryTable.isVisible('actions') && <td className={`${studentHistoryTable.cellPadClass} no-print`} />}
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
            <PaginationFooter
              totalItems={studentHistoryRows.length}
              page={page}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
            />
          </>
        )}
      </div>

      {/* INVOICE DETAIL MODAL */}
      <Dialog
        open={detailInvoice !== null}
        onOpenChange={(open) => {
          if (!open) setDetailInvoice(null);
        }}
        title={detailInvoice ? `Invoice ${detailInvoice.invoice_number}` : 'Invoice Details'}
        maxWidthClass="max-w-2xl"
      >
        {detailInvoice && (
          <div id="printable-document" className="space-y-4 text-sm">
            <div className="flex items-start justify-between border-b border-[var(--border)] pb-3">
              <div>
                <div className="text-base font-bold text-[var(--text-primary)]">{schoolName}</div>
                <div className="text-xs text-[var(--text-secondary)]">
                  Student: <strong>{detailInvoice.student_name}</strong> ({detailInvoice.student_code}) •{' '}
                  {detailInvoice.class_name}
                </div>
                <div className="text-xs text-[var(--text-secondary)]">
                  Period: {detailInvoice.invoice_title || `${getBSMonthName(detailInvoice.billing_month_bs)} ${detailInvoice.billing_year_bs} BS`}
                </div>
              </div>
              <div className="text-right">
                <Badge
                  variant={
                    detailInvoice.status === 'Paid'
                      ? 'success'
                      : detailInvoice.status === 'Partial'
                        ? 'warning'
                        : 'danger'
                  }
                >
                  {detailInvoice.status}
                </Badge>
                <div className="mt-1 text-xs text-[var(--text-muted)]">
                  Issued: {adToBs(detailInvoice.created_at.slice(0, 10)).readable} BS
                </div>
              </div>
            </div>

            <div className="overflow-x-auto rounded-lg border border-[var(--border)]">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border)] bg-[var(--surface-muted)] font-semibold uppercase text-[var(--text-secondary)]">
                    <th className="px-3 py-2">Fee Component</th>
                    <th className="px-3 py-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {getInvoiceItemsSummary(detailInvoice).map((item, idx) => (
                    <tr key={`${item.label}-${idx}`}>
                      <td className="px-3 py-2">{item.label}</td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {formatNPR(item.amount, currency)}
                      </td>
                    </tr>
                  ))}
                  {detailInvoice.discount_amount > 0 && (
                    <tr>
                      <td className="px-3 py-2 text-amber-700">
                        Less: {detailInvoice.scholarship_label || 'Scholarship / Discount'}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-amber-700">
                        -{formatNPR(detailInvoice.discount_amount, currency)}
                      </td>
                    </tr>
                  )}
                </tbody>
                <tfoot className="border-t border-[var(--border)] bg-[var(--surface-muted)] font-semibold">
                  <tr>
                    <td className="px-3 py-2">Net Invoice Total</td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {formatNPR(detailInvoice.total_amount, currency)}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 text-emerald-700">Cash Paid</td>
                    <td className="px-3 py-2 text-right tabular-nums text-emerald-700">
                      {formatNPR(detailInvoice.paid_amount, currency)}
                    </td>
                  </tr>
                  {detailInvoice.advance_applied > 0 && (
                    <tr>
                      <td className="px-3 py-2 text-teal-700">Advance Applied</td>
                      <td className="px-3 py-2 text-right tabular-nums text-teal-700">
                        {formatNPR(detailInvoice.advance_applied, currency)}
                      </td>
                    </tr>
                  )}
                  <tr className="font-bold">
                    <td className="px-3 py-2 text-rose-700">Outstanding Balance</td>
                    <td className="px-3 py-2 text-right tabular-nums text-rose-700">
                      {formatNPR(detailInvoice.balance_amount, currency)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {detailInvoice.remarks && (
              <div className="rounded-md bg-[var(--surface-muted)] p-2.5 text-xs text-[var(--text-secondary)]">
                Remarks: {detailInvoice.remarks}
              </div>
            )}

            <div className="no-print flex flex-wrap justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  const target = detailInvoice;
                  setDetailInvoice(null);
                  setHistoryInvoice(target);
                }}
              >
                <History className="h-3.5 w-3.5" /> Payment History
              </Button>
              <Button type="button" variant="primary" size="sm" onClick={() => window.print()}>
                <Printer className="h-3.5 w-3.5" /> Print Invoice
              </Button>
            </div>
          </div>
        )}
      </Dialog>

      {/* INVOICE PAYMENT HISTORY MODAL */}
      <Dialog
        open={historyInvoice !== null}
        onOpenChange={(open) => {
          if (!open) setHistoryInvoice(null);
        }}
        title={historyInvoice ? `Payments for ${historyInvoice.invoice_number}` : 'Invoice Payment History'}
        maxWidthClass="max-w-2xl"
      >
        {historyInvoice && (
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-3 text-xs">
              <div>
                <span className="font-semibold text-[var(--text-primary)]">{historyInvoice.student_name}</span>{' '}
                • {historyInvoice.invoice_title || `${getBSMonthName(historyInvoice.billing_month_bs)} ${historyInvoice.billing_year_bs} BS`}
              </div>
              <div className="tabular-nums">
                Total: <strong>{formatNPR(historyInvoice.total_amount, currency)}</strong> • Due:{' '}
                <strong className="text-rose-600">{formatNPR(historyInvoice.balance_amount, currency)}</strong>
              </div>
            </div>

            {linkedPaymentsForInvoice.length === 0 ? (
              <div className="py-6 text-center text-xs text-[var(--text-secondary)]">
                No cash payments have been allocated to this invoice yet.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-[var(--border)]">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border)] bg-[var(--surface-muted)] font-semibold uppercase text-[var(--text-secondary)]">
                      <th className="px-3 py-2">Receipt No.</th>
                      <th className="px-3 py-2">Date (BS)</th>
                      <th className="px-3 py-2">Method</th>
                      <th className="px-3 py-2 text-right">Applied Here</th>
                      <th className="px-3 py-2 text-right">Receipt Total</th>
                      <th className="px-3 py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {linkedPaymentsForInvoice.map(({ payment, allocatedCash, allocatedAdvance }) => (
                      <tr key={payment.id}>
                        <td className="px-3 py-2 font-mono font-semibold">
                          {payment.receipt_number}
                          {payment.allocations.length > 1 && (
                            <span className="ml-1.5 rounded bg-blue-100 px-1.5 py-0.5 text-[10px] text-[#123778]">
                              Consolidated ({payment.allocations.length})
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2">{adToBs(payment.payment_date).readable} BS</td>
                        <td className="px-3 py-2">{payment.payment_method}</td>
                        <td className="px-3 py-2 text-right font-semibold tabular-nums text-emerald-700">
                          {formatNPR(allocatedCash, currency)}
                          {allocatedAdvance > 0 && (
                            <div className="text-[10px] text-teal-600">
                              +{formatNPR(allocatedAdvance, currency)} adv
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {formatNPR(payment.amount_paid, currency)}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setHistoryInvoice(null);
                              setReceiptPayment(payment);
                            }}
                          >
                            <Printer className="h-3.5 w-3.5" /> Receipt
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </Dialog>

      {/* RELATED INVOICES MODAL (FOR RECEIPTS / CONSOLIDATED PAYMENTS) */}
      <Dialog
        open={relatedInvoicesPayment !== null}
        onOpenChange={(open) => {
          if (!open) setRelatedInvoicesPayment(null);
        }}
        title={
          relatedInvoicesPayment
            ? `Invoices Covered by ${relatedInvoicesPayment.receipt_number}`
            : 'Related Invoices'
        }
        maxWidthClass="max-w-2xl"
      >
        {relatedInvoicesPayment && (
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-3 text-xs">
              <div>
                Student: <strong>{relatedInvoicesPayment.student_name}</strong> • Date:{' '}
                <strong>{adToBs(relatedInvoicesPayment.payment_date).readable} BS</strong>
              </div>
              <div className="tabular-nums">
                Cash Paid: <strong className="text-emerald-700">{formatNPR(relatedInvoicesPayment.amount_paid, currency)}</strong>
                {relatedInvoicesPayment.advance_used > 0 && (
                  <> • Advance Used: <strong className="text-teal-700">{formatNPR(relatedInvoicesPayment.advance_used, currency)}</strong></>
                )}
              </div>
            </div>

            <div className="overflow-x-auto rounded-lg border border-[var(--border)]">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border)] bg-[var(--surface-muted)] font-semibold uppercase text-[var(--text-secondary)]">
                    <th className="px-3 py-2">Invoice No.</th>
                    <th className="px-3 py-2">Description</th>
                    <th className="px-3 py-2 text-right">Invoice Total</th>
                    <th className="px-3 py-2 text-right">Cash Allocated</th>
                    <th className="px-3 py-2 text-right">Adv Used</th>
                    <th className="px-3 py-2 text-right">Current Due</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {relatedInvoicesPayment.allocations.map((alloc) => (
                    <tr key={alloc.invoice_id}>
                      <td className="px-3 py-2 font-mono font-semibold">{alloc.invoice_number}</td>
                      <td className="px-3 py-2">
                        {alloc.invoice_title ||
                          (alloc.billing_month_bs && alloc.billing_year_bs
                            ? `${getBSMonthName(alloc.billing_month_bs)} ${alloc.billing_year_bs} BS`
                            : '-')}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {alloc.invoice_total !== undefined ? formatNPR(alloc.invoice_total, currency) : '-'}
                      </td>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums text-emerald-700">
                        {formatNPR(alloc.allocated_amount, currency)}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-teal-600">
                        {alloc.advance_allocated ? formatNPR(alloc.advance_allocated, currency) : '-'}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-rose-600">
                        {alloc.invoice_balance_after !== undefined
                          ? formatNPR(alloc.invoice_balance_after, currency)
                          : '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => {
                  const target = relatedInvoicesPayment;
                  setRelatedInvoicesPayment(null);
                  setReceiptPayment(target);
                }}
              >
                <Printer className="h-3.5 w-3.5" /> Reprint Official Receipt
              </Button>
            </div>
          </div>
        )}
      </Dialog>

      {/* OFFICIAL RECEIPT REPRINT MODAL */}
      <Dialog
        open={receiptPayment !== null}
        onOpenChange={(open) => {
          if (!open) setReceiptPayment(null);
        }}
        title={receiptPayment ? `Official Receipt ${receiptPayment.receipt_number}` : 'Official Receipt'}
        maxWidthClass="max-w-5xl"
      >
        {receiptPayment && (() => {
          const st = studentById.get(receiptPayment.student_id);
          const advAvail = studentAdvanceMap.get(receiptPayment.student_id)?.available || 0;
          return (
            <PrintableReceipt
              payment={receiptPayment}
              studentMeta={{
                class_name: st?.class_name || '',
                roll_number: st?.roll_number ?? null,
                student_code: receiptPayment.student_code,
                address: st?.address,
                guardian_name: st?.guardian_name,
              }}
              academicYearName={st?.session_name || currentSession?.name || '2083 BS'}
              settings={settings}
              currency={currency}
              currentAdvanceAvailable={advAvail}
            />
          );
        })()}
      </Dialog>

      {/* FINANCIAL RECONCILIATION MODAL */}
      {reconcileTarget && (
        <ReconciliationModal
          open={Boolean(reconcileTarget)}
          onOpenChange={(open) => {
            if (!open) setReconcileTarget(null);
          }}
          target={reconcileTarget}
          studentInvoices={invoices.filter(
            (i) =>
              i.student_id ===
              (reconcileTarget.kind === 'payment'
                ? reconcileTarget.payment.student_id
                : reconcileTarget.invoice.student_id)
          )}
          currency={currency}
          onSuccess={() => {
            router.refresh();
          }}
        />
      )}

      {/* RECONCILIATION AUDIT LOG DIALOG */}
      <Dialog
        open={auditOpen}
        onOpenChange={setAuditOpen}
        title="Financial Reconciliation Audit Trail"
        maxWidthClass="max-w-4xl"
      >
        <div className="max-h-[70vh] overflow-auto rounded-lg border border-[var(--border)]">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--border)] bg-[var(--surface-muted)] font-semibold uppercase text-[var(--text-secondary)]">
                <th className="px-3 py-2">When</th>
                <th className="px-3 py-2">Type</th>
                <th className="px-3 py-2">Original</th>
                <th className="px-3 py-2">Corrected</th>
                <th className="px-3 py-2">Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {reconciliations.map((rec) => (
                <tr key={rec.id}>
                  <td className="px-3 py-2 whitespace-nowrap text-[var(--text-secondary)]">
                    {rec.created_at.slice(0, 10)}
                  </td>
                  <td className="px-3 py-2 font-semibold">{rec.correction_type}</td>
                  <td className="px-3 py-2 font-mono text-[11px]">
                    {String(
                      rec.original_snapshot.receipt_number ||
                        rec.original_snapshot.invoice_number ||
                        rec.original_entity_id.slice(0, 8)
                    )}{' '}
                    ({String(rec.original_snapshot.amount_paid ?? rec.original_snapshot.total_amount ?? '')})
                  </td>
                  <td className="px-3 py-2 font-mono text-[11px] text-[#2459C5]">
                    {String(
                      rec.corrected_snapshot.receipt_number ||
                        rec.corrected_snapshot.record_status ||
                        rec.corrected_snapshot.total_amount ||
                        'Updated'
                    )}
                  </td>
                  <td className="px-3 py-2">{rec.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Dialog>

      {/* PERMANENT DELETE CONFIRMATION DIALOG (SUPER ADMIN ONLY) */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!deletingRecord && !open) setDeleteTarget(null);
        }}
        title={
          deleteTarget?.kind === 'invoice'
            ? 'Permanently Delete Invoice'
            : 'Permanently Delete Receipt / Payment'
        }
        description="This action permanently deletes the record from the Supabase database and cannot be undone."
      >
        {deleteTarget && (
          <div className="space-y-4">
            <div className="rounded-lg border border-red-200 bg-red-50 p-3.5 text-xs text-red-900 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200">
              {deleteTarget.kind === 'invoice' ? (
                <div className="space-y-1">
                  <p className="font-semibold">
                    Invoice: {deleteTarget.invoice.invoice_number}
                  </p>
                  <p>Student: {deleteTarget.invoice.student_name}</p>
                  <p>
                    Total Amount:{' '}
                    {formatNPR(deleteTarget.invoice.total_amount, currency)} (Status:{' '}
                    {deleteTarget.invoice.status}
                    {deleteTarget.invoice.record_status === 'Voided' ? ' / Voided' : ''})
                  </p>
                  <p className="pt-1 text-[11px]">
                    If active receipts are attached to this invoice, delete those receipts in
                    Receipt Register first.
                  </p>
                </div>
              ) : (
                <div className="space-y-1">
                  <p className="font-semibold">
                    Receipt: {deleteTarget.payment.receipt_number}
                  </p>
                  <p>Student: {deleteTarget.payment.student_name}</p>
                  <p>
                    Amount Paid:{' '}
                    {formatNPR(deleteTarget.payment.amount_paid, currency)} (
                    {deleteTarget.payment.payment_type} —{' '}
                    {deleteTarget.payment.record_status || 'Active'})
                  </p>
                  <p className="pt-1 text-[11px]">
                    Deleting an active receipt automatically restores the paid/due balances on
                    any linked invoices.
                  </p>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setDeleteTarget(null)}
                disabled={deletingRecord}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="danger"
                onClick={handlePermanentDelete}
                disabled={deletingRecord}
              >
                <Trash2 className="h-3.5 w-3.5" />
                {deletingRecord ? 'Deleting...' : 'Delete Permanently'}
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}
