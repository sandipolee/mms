'use client';

import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  Plus,
  Wallet,
  Printer,
  Save,
  Receipt,
  Settings2,
  BookOpenCheck,
  Award,
  Search,
  Download,
  FilePlus2,
  AlertCircle,
  Trash2,
  Coins,
  Zap,
  Share2,
  FileDown,
  CheckCircle2,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { exportToCsv, formatNPR, numberToWordsNPR } from '@/lib/utils';
import { adToBs, BS_MONTHS, getBSMonthName, getTodayAD, getTodayBS } from '@/lib/nepali-date';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Dialog } from '@/components/ui/dialog';
import { BSDatePicker } from '@/components/ui/bs-date-picker';
import { SchoolCrest } from '@/components/ui/school-crest';
import { SettlementBar } from '@/components/ui/settlement-bar';
import {
  TableColumnToggle,
  useTableCustomization,
  type ColumnDef,
} from '@/components/ui/table-column-toggle';
import type {
  AcademicSession,
  DiscountType,
  FeeStructure,
  SchoolClass,
  SchoolSettings,
  UserRole,
} from '@/types/database';

const LEDGER_COLUMNS: ColumnDef[] = [
  { key: 'date', label: 'Date (BS)', defaultVisible: true },
  { key: 'type', label: 'Type', defaultVisible: true },
  { key: 'ref', label: 'Ref / ID', defaultVisible: false },
  { key: 'particulars', label: 'Description', defaultVisible: true },
  { key: 'gross', label: 'Gross', defaultVisible: false },
  { key: 'discount', label: 'Discount', defaultVisible: true },
  { key: 'debit', label: 'Billed (Dr)', defaultVisible: true },
  { key: 'credit', label: 'Paid (Cr)', defaultVisible: true },
  { key: 'balance', label: 'Balance', defaultVisible: true },
  { key: 'actions', label: 'Actions', defaultVisible: true },
];

const INVOICE_COLUMNS: ColumnDef[] = [
  { key: 'invoice_number', label: 'Invoice ID', defaultVisible: false },
  { key: 'student', label: 'Student', defaultVisible: true },
  { key: 'title', label: 'Bill Title', defaultVisible: true },
  { key: 'month', label: 'BS Month', defaultVisible: true },
  { key: 'discount', label: 'Discount', defaultVisible: true },
  { key: 'total', label: 'Net Total', defaultVisible: true },
  { key: 'paid', label: 'Paid', defaultVisible: true },
  { key: 'balance', label: 'Balance', defaultVisible: true },
  { key: 'status', label: 'Status', defaultVisible: true },
  { key: 'actions', label: 'Actions', defaultVisible: true },
];

const RECEIPT_COLUMNS: ColumnDef[] = [
  { key: 'receipt_number', label: 'Receipt ID', defaultVisible: false },
  { key: 'date', label: 'Date (BS)', defaultVisible: true },
  { key: 'type', label: 'Type', defaultVisible: true },
  { key: 'student', label: 'Student', defaultVisible: true },
  { key: 'invoice_number', label: 'Invoice ID', defaultVisible: false },
  { key: 'method', label: 'Payment Mode', defaultVisible: true },
  { key: 'amount', label: 'Amount Paid', defaultVisible: true },
  { key: 'actions', label: 'Actions', defaultVisible: true },
];

export interface BillingStudent {
  id: string;
  student_code: string;
  full_name: string;
  class_id: string | null;
  class_name: string;
  roll_number?: number | null;
  guardian_name: string;
  contact_number: string;
  scholarship_name: string | null;
  discount_type: DiscountType;
  discount_value: number;
}

interface InvoiceRow {
  id: string;
  invoice_number: string;
  invoice_title: string | null;
  student_id: string;
  student_name: string;
  student_code: string;
  class_id: string;
  class_name: string;
  billing_month_bs: number;
  billing_year_bs: number;
  due_date: string;
  created_at: string;
  tuition_amount: number;
  admission_amount: number;
  exam_amount: number;
  other_amount: number;
  custom_charge_label: string | null;
  custom_charge_amount: number;
  advance_applied: number;
  discount_amount: number;
  scholarship_label: string | null;
  total_amount: number;
  paid_amount: number;
  balance_amount: number;
  status: string;
  remarks: string | null;
}

interface PaymentRow {
  id: string;
  receipt_number: string;
  invoice_id: string | null;
  payment_type: 'Invoice' | 'Advance';
  invoice_number: string;
  invoice_title: string | null;
  billing_month_bs: number | null;
  billing_year_bs: number | null;
  tuition_amount: number;
  admission_amount: number;
  exam_amount: number;
  other_amount: number;
  custom_charge_label: string | null;
  custom_charge_amount: number;
  invoice_advance_applied: number;
  excess_advance_credited?: number;
  discount_amount: number;
  scholarship_label: string | null;
  invoice_total: number;
  invoice_balance: number;
  student_id: string;
  student_name: string;
  student_code: string;
  payment_date: string;
  created_at: string;
  amount_paid: number;
  payment_method: string;
  reference_number: string | null;
  remarks: string | null;
}

function computeStudentDiscount(
  student: Pick<BillingStudent, 'discount_type' | 'discount_value' | 'scholarship_name'>,
  tuition: number,
  grossTotal: number
): { discountAmount: number; label: string | null } {
  if (student.discount_type === 'None' || !student.discount_value || grossTotal <= 0) {
    return { discountAmount: 0, label: null };
  }
  let rawDiscount = 0;
  let autoTag = '';
  if (student.discount_type === 'Percentage') {
    const pct = Math.min(100, Math.max(0, Number(student.discount_value)));
    rawDiscount = Math.round((tuition * pct) / 100);
    autoTag = `${pct}%`;
  } else {
    rawDiscount = Math.max(0, Number(student.discount_value));
    autoTag = `Rs. ${rawDiscount}`;
  }
  const discountAmount = Math.min(grossTotal, rawDiscount);
  const label = student.scholarship_name ? `${student.scholarship_name} (${autoTag})` : `Discount (${autoTag})`;
  return { discountAmount, label };
}

export function FeesClient({
  classes,
  currentSession,
  initialStructures,
  students,
  initialInvoices,
  initialPayments,
  settings,
  userId,
  userRole,
  initialTab = 'ledger',
  initialStudentId = '',
  initialGenMode = 'bulk',
  initialAction = '',
}: {
  classes: SchoolClass[];
  currentSession: AcademicSession | null;
  initialStructures: FeeStructure[];
  students: BillingStudent[];
  initialInvoices: InvoiceRow[];
  initialPayments: PaymentRow[];
  settings: SchoolSettings | null;
  userId: string;
  userRole: UserRole;
  initialTab?: 'ledger' | 'generate' | 'invoices' | 'payments' | 'structures';
  initialStudentId?: string;
  initialGenMode?: 'bulk' | 'single';
  initialAction?: string;
}) {
  const supabase = createClient();
  const currency = settings?.currency_symbol || 'Rs.';
  const schoolTitle = settings?.school_name || 'Bal Batika Montessori School';
  const todayBs = getTodayBS();
  const canEditStructures = ['Administrator', 'Principal', 'Accountant'].includes(userRole);
  const canDeleteBilling = ['Administrator', 'Principal', 'Accountant'].includes(userRole);

  const [tab, setTab] = useState<'ledger' | 'generate' | 'invoices' | 'payments' | 'structures'>(initialTab);
  const [genMode, setGenMode] = useState<'bulk' | 'single'>(initialGenMode);
  const [structures, setStructures] = useState<FeeStructure[]>(initialStructures);
  const [invoices, setInvoices] = useState<InvoiceRow[]>(initialInvoices);
  const [payments, setPayments] = useState<PaymentRow[]>(initialPayments);

  // Ledger state
  const [ledgerStudentId, setLedgerStudentId] = useState(
    initialStudentId && students.some((s) => s.id === initialStudentId)
      ? initialStudentId
      : students[0]?.id || ''
  );
  const [ledgerSubTab, setLedgerSubTab] = useState<'transactions' | 'summary'>('transactions');
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [ledgerClassFilter, setLedgerClassFilter] = useState('ALL');
  const [ledgerDueOnly, setLedgerDueOnly] = useState(false);
  const [ledgerAdvanceOnly, setLedgerAdvanceOnly] = useState(false);
  const [printMode, setPrintMode] = useState<'receipt' | 'ledger'>('receipt');
  const [ledgerPrintOpen, setLedgerPrintOpen] = useState(false);

  // Invoice filters
  const [invSearch, setInvSearch] = useState('');
  const [invClassFilter, setInvClassFilter] = useState('ALL');
  const [invStatusFilter, setInvStatusFilter] = useState('ALL');

  // Bulk invoice generation state
  const [genClassId, setGenClassId] = useState('ALL');
  const [genYearBs, setGenYearBs] = useState(todayBs.year);
  const [genMonthBs, setGenMonthBs] = useState(todayBs.month);
  const [genDueDate, setGenDueDate] = useState(getTodayAD());
  const [genTitle, setGenTitle] = useState(`Monthly Fee — ${getBSMonthName(todayBs.month)} ${todayBs.year} BS`);
  const [genTitleEdited, setGenTitleEdited] = useState(false);
  const [includeTuition, setIncludeTuition] = useState(true);
  const [fallbackTuition, setFallbackTuition] = useState(0);
  const [includeExam, setIncludeExam] = useState(false);
  const [genExamOverride, setGenExamOverride] = useState(0);
  const [includeAdmission, setIncludeAdmission] = useState(false);
  const [includeOther, setIncludeOther] = useState(true);
  const [genCustomLabel, setGenCustomLabel] = useState('');
  const [genCustomAmount, setGenCustomAmount] = useState(0);
  const [genApplyDiscount, setGenApplyDiscount] = useState(true);
  const [genApplyAdvance, setGenApplyAdvance] = useState(true);
  const [genSkipExisting, setGenSkipExisting] = useState(true);
  const [saving, setSaving] = useState(false);

  // Single bill state (inline in Generate tab + optional modal shortcut)
  const [singleOpen, setSingleOpen] = useState(false);
  const [sbStudentId, setSbStudentId] = useState(initialStudentId || students[0]?.id || '');
  const [sbYearBs, setSbYearBs] = useState(todayBs.year);
  const [sbMonthBs, setSbMonthBs] = useState(todayBs.month);
  const [sbDueDate, setSbDueDate] = useState(getTodayAD());
  const [sbTitle, setSbTitle] = useState(`Monthly Fee — ${getBSMonthName(todayBs.month)} ${todayBs.year} BS`);
  const [sbTuition, setSbTuition] = useState(0);
  const [sbAdmission, setSbAdmission] = useState(0);
  const [sbExam, setSbExam] = useState(0);
  const [sbOther, setSbOther] = useState(0);
  const [sbCustomLabel, setSbCustomLabel] = useState('');
  const [sbCustomAmount, setSbCustomAmount] = useState(0);
  const [sbDiscount, setSbDiscount] = useState(0);
  const [sbScholarshipLabel, setSbScholarshipLabel] = useState('');
  const [sbApplyAdvance, setSbApplyAdvance] = useState(true);
  const [sbRemarks, setSbRemarks] = useState('');

  // Receive advance payment modal
  const [advOpen, setAdvOpen] = useState(false);
  const [advStudentId, setAdvStudentId] = useState('');
  const [advAmount, setAdvAmount] = useState(0);
  const [advDate, setAdvDate] = useState(getTodayAD());
  const [advMethod, setAdvMethod] = useState<'Cash' | 'QR / Digital' | 'Bank Transfer' | 'Cheque'>('Cash');
  const [advRef, setAdvRef] = useState('');
  const [advRemarks, setAdvRemarks] = useState('');
  const [advAutoSettle, setAdvAutoSettle] = useState(true);

  // Payment modal
  const [payInvoice, setPayInvoice] = useState<InvoiceRow | null>(null);
  const [payAmount, setPayAmount] = useState(0);
  const [payExtraDiscount, setPayExtraDiscount] = useState(0);
  const [payDiscountNote, setPayDiscountNote] = useState('');
  const [payAdvanceUse, setPayAdvanceUse] = useState(0);
  const [payDate, setPayDate] = useState(getTodayAD());
  const [payMethod, setPayMethod] = useState<'Cash' | 'QR / Digital' | 'Bank Transfer' | 'Cheque'>('Cash');
  const [payRef, setPayRef] = useState('');
  const [payRemarks, setPayRemarks] = useState('');

  // Receipt print modal
  const [printPayment, setPrintPayment] = useState<PaymentRow | null>(null);

  // Payment search
  const [paySearch, setPaySearch] = useState('');

  // Table column & density customization
  const ledgerTable = useTableCustomization('mms_cols_ledger', LEDGER_COLUMNS);
  const invoiceTable = useTableCustomization('mms_cols_invoices', INVOICE_COLUMNS);
  const receiptTable = useTableCustomization('mms_cols_receipts', RECEIPT_COLUMNS);

  function getStructureForClass(cid: string) {
    return (
      structures.find((s) => s.class_id === cid) || {
        id: '',
        class_id: cid,
        academic_session_id: currentSession?.id || '',
        monthly_tuition_fee: 0,
        admission_fee: 0,
        examination_fee: 0,
        other_charges: 0,
      }
    );
  }

  // Prefill single bill amounts when switching to single mode or student
  useEffect(() => {
    const target = sbStudentId || initialStudentId || students[0]?.id || '';
    if (target) {
      const st = students.find((s) => s.id === target);
      if (st && st.class_id) {
        const fs = getStructureForClass(st.class_id);
        const tuition = Number(fs.monthly_tuition_fee || 0);
        const other = Number(fs.other_charges || 0);
        const { discountAmount, label } = computeStudentDiscount(st, tuition, tuition + other);
        setSbTuition(tuition);
        setSbOther(other);
        setSbDiscount(discountAmount);
        setSbScholarshipLabel(label || '');
      }
    }
    if (initialAction === 'advance') {
      openAdvanceModal(initialStudentId || undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function updateStructureField(cid: string, field: keyof FeeStructure, val: number) {
    setStructures((prev) => {
      const exists = prev.some((s) => s.class_id === cid);
      if (exists) {
        return prev.map((s) => (s.class_id === cid ? { ...s, [field]: val } : s));
      }
      return [...prev, { ...getStructureForClass(cid), [field]: val }];
    });
  }

  async function saveStructure(cid: string) {
    if (!currentSession) return;
    const st = getStructureForClass(cid);
    setSaving(true);
    try {
      const { error } = await supabase.from('fee_structures').upsert(
        {
          class_id: cid,
          academic_session_id: currentSession.id,
          monthly_tuition_fee: Number(st.monthly_tuition_fee),
          admission_fee: Number(st.admission_fee),
          examination_fee: Number(st.examination_fee),
          other_charges: Number(st.other_charges),
        },
        { onConflict: 'class_id,academic_session_id' }
      );
      if (error) throw error;
      toast.success('Fee structure saved');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save fee structure');
    } finally {
      setSaving(false);
    }
  }

  async function reloadInvoicesAndPayments() {
    const [{ data: invData }, { data: payData }] = await Promise.all([
      supabase
        .from('fee_invoices')
        .select('*, students(student_code, full_name), classes(name)')
        .order('created_at', { ascending: false }),
      supabase
        .from('fee_payments')
        .select('*, students(student_code, full_name), fee_invoices(invoice_number, invoice_title, billing_month_bs, billing_year_bs, total_amount, discount_amount, scholarship_label, tuition_amount, admission_amount, exam_amount, other_amount, custom_charge_label, custom_charge_amount, advance_applied, balance_amount)')
        .order('created_at', { ascending: false }),
    ]);

    setInvoices(
      (invData || []).map((i) => {
        const st = i.students as unknown as { student_code: string; full_name: string } | null;
        const cl = i.classes as unknown as { name: string } | null;
        return {
          id: i.id,
          invoice_number: i.invoice_number,
          invoice_title: i.invoice_title || null,
          student_id: i.student_id,
          student_name: st?.full_name || '',
          student_code: st?.student_code || '',
          class_id: i.class_id,
          class_name: cl?.name || '',
          billing_month_bs: i.billing_month_bs,
          billing_year_bs: i.billing_year_bs,
          due_date: i.due_date,
          created_at: i.created_at,
          tuition_amount: Number(i.tuition_amount),
          admission_amount: Number(i.admission_amount),
          exam_amount: Number(i.exam_amount),
          other_amount: Number(i.other_amount),
          custom_charge_label: i.custom_charge_label || null,
          custom_charge_amount: Number(i.custom_charge_amount || 0),
          advance_applied: Number(i.advance_applied || 0),
          discount_amount: Number(i.discount_amount),
          scholarship_label: i.scholarship_label || null,
          total_amount: Number(i.total_amount),
          paid_amount: Number(i.paid_amount),
          balance_amount: Number(i.balance_amount),
          status: i.status,
          remarks: i.remarks || null,
        };
      })
    );

    setPayments(
      (payData || []).map((p) => {
        const st = p.students as unknown as { student_code: string; full_name: string } | null;
        const inv = p.fee_invoices as unknown as {
          invoice_number?: string;
          invoice_title?: string | null;
          billing_month_bs?: number;
          billing_year_bs?: number;
          total_amount?: number;
          discount_amount?: number;
          scholarship_label?: string | null;
          tuition_amount?: number;
          admission_amount?: number;
          exam_amount?: number;
          other_amount?: number;
          custom_charge_label?: string | null;
          custom_charge_amount?: number;
          advance_applied?: number;
          balance_amount?: number;
        } | null;
        const paymentType = (p.payment_type === 'Advance' ? 'Advance' : 'Invoice') as 'Invoice' | 'Advance';
        return {
          id: p.id,
          receipt_number: p.receipt_number,
          invoice_id: p.invoice_id || null,
          payment_type: paymentType,
          invoice_number: paymentType === 'Advance' ? 'ADVANCE' : inv?.invoice_number || '-',
          invoice_title: inv?.invoice_title || null,
          billing_month_bs: inv?.billing_month_bs || null,
          billing_year_bs: inv?.billing_year_bs || null,
          tuition_amount: Number(inv?.tuition_amount || 0),
          admission_amount: Number(inv?.admission_amount || 0),
          exam_amount: Number(inv?.exam_amount || 0),
          other_amount: Number(inv?.other_amount || 0),
          custom_charge_label: inv?.custom_charge_label || null,
          custom_charge_amount: Number(inv?.custom_charge_amount || 0),
          invoice_advance_applied: Number(inv?.advance_applied || 0),
          discount_amount: Number(inv?.discount_amount || 0),
          scholarship_label: inv?.scholarship_label || null,
          invoice_total: Number(inv?.total_amount || 0),
          invoice_balance: Number(inv?.balance_amount || 0),
          student_id: p.student_id,
          student_name: st?.full_name || '',
          student_code: st?.student_code || '',
          payment_date: p.payment_date,
          created_at: p.created_at,
          amount_paid: Number(p.amount_paid),
          payment_method: p.payment_method,
          reference_number: p.reference_number,
          remarks: p.remarks,
        };
      })
    );
  }

  // Advance balance tracking per student
  const studentAdvanceMap = useMemo(() => {
    const map = new Map<string, { deposited: number; applied: number; available: number }>();
    for (const s of students) {
      map.set(s.id, { deposited: 0, applied: 0, available: 0 });
    }
    for (const p of payments) {
      if (p.payment_type === 'Advance') {
        const cur = map.get(p.student_id) || { deposited: 0, applied: 0, available: 0 };
        cur.deposited += p.amount_paid;
        map.set(p.student_id, cur);
      }
    }
    for (const inv of invoices) {
      if (inv.advance_applied > 0) {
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

  function openBulkGenerateTab() {
    setGenTitleEdited(false);
    setGenTitle(`Monthly Fee — ${getBSMonthName(genMonthBs)} ${genYearBs} BS`);
    setGenMode('bulk');
    setTab('generate');
  }

  function openAdvanceModal(preselectedId?: string) {
    const targetId = preselectedId || ledgerStudentId || students[0]?.id || '';
    setAdvStudentId(targetId);
    setAdvAmount(0);
    setAdvDate(getTodayAD());
    setAdvMethod('Cash');
    setAdvRef('');
    setAdvRemarks('');
    setAdvAutoSettle(true);
    setAdvOpen(true);
  }

  async function handleReceiveAdvance(e: React.FormEvent) {
    e.preventDefault();
    if (!advStudentId) return;
    const amt = Math.max(0, Number(advAmount) || 0);
    if (amt <= 0) {
      toast.error('Enter an advance deposit amount greater than 0');
      return;
    }

    const st = students.find((s) => s.id === advStudentId);
    setSaving(true);
    try {
      const prefix = settings?.receipt_prefix || 'BMS-REC';
      const nextNum = (payments.length + 1).toString().padStart(4, '0');
      const receiptNo = `${prefix}-ADV-${nextNum}-${Date.now().toString().slice(-3)}`;

      const { data: createdPay, error: pErr } = await supabase
        .from('fee_payments')
        .insert({
          receipt_number: receiptNo,
          invoice_id: null,
          payment_type: 'Advance',
          student_id: advStudentId,
          payment_date: advDate,
          amount_paid: amt,
          payment_method: advMethod,
          reference_number: advRef || null,
          remarks: advRemarks.trim() || 'Parent Advance Deposit',
          received_by: userId,
        })
        .select('*, students(student_code, full_name)')
        .single();
      if (pErr) throw pErr;

      let settledTotal = 0;
      let settledCount = 0;

      if (advAutoSettle) {
        const unpaidList = invoices
          .filter((i) => i.student_id === advStudentId && i.balance_amount > 0)
          .sort((a, b) => {
            if (a.billing_year_bs !== b.billing_year_bs) return a.billing_year_bs - b.billing_year_bs;
            if (a.billing_month_bs !== b.billing_month_bs) return a.billing_month_bs - b.billing_month_bs;
            return a.created_at.localeCompare(b.created_at);
          });

        let remaining = amt;
        for (const inv of unpaidList) {
          if (remaining <= 0) break;
          const applyNow = Math.min(remaining, inv.balance_amount);
          if (applyNow <= 0) continue;
          const newAdvApplied = inv.advance_applied + applyNow;
          const newPaid = inv.paid_amount + applyNow;
          const newStatus = newPaid >= inv.total_amount ? 'Paid' : 'Partial';
          const { error: uErr } = await supabase
            .from('fee_invoices')
            .update({
              advance_applied: newAdvApplied,
              paid_amount: newPaid,
              status: newStatus,
            })
            .eq('id', inv.id);
          if (uErr) throw uErr;
          remaining -= applyNow;
          settledTotal += applyNow;
          settledCount++;
        }
      }

      toast.success(
        settledCount > 0
          ? `Advance ${formatNPR(amt, currency)} received (${receiptNo}); settled ${formatNPR(settledTotal, currency)} across ${settledCount} invoice(s)`
          : `Advance ${formatNPR(amt, currency)} received (${receiptNo})`
      );

      setAdvOpen(false);
      await reloadInvoicesAndPayments();

      const stuInfo = createdPay.students as unknown as { student_code: string; full_name: string } | null;
      setPrintMode('receipt');
      setPrintPayment({
        id: createdPay.id,
        receipt_number: createdPay.receipt_number,
        invoice_id: null,
        payment_type: 'Advance',
        invoice_number: 'ADVANCE',
        invoice_title: null,
        billing_month_bs: null,
        billing_year_bs: null,
        tuition_amount: 0,
        admission_amount: 0,
        exam_amount: 0,
        other_amount: 0,
        custom_charge_label: null,
        custom_charge_amount: 0,
        invoice_advance_applied: settledTotal,
        discount_amount: 0,
        scholarship_label: null,
        invoice_total: 0,
        invoice_balance: 0,
        student_id: createdPay.student_id,
        student_name: stuInfo?.full_name || st?.full_name || '',
        student_code: stuInfo?.student_code || st?.student_code || '',
        payment_date: createdPay.payment_date,
        created_at: createdPay.created_at,
        amount_paid: Number(createdPay.amount_paid),
        payment_method: createdPay.payment_method,
        reference_number: createdPay.reference_number,
        remarks: createdPay.remarks,
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to record advance payment');
    } finally {
      setSaving(false);
    }
  }

  function openSingleBillModal(preselectedId?: string, useModal = false) {
    const targetId = preselectedId || ledgerStudentId || students[0]?.id || '';
    setSbStudentId(targetId);
    setSbTitle(`Monthly Fee — ${getBSMonthName(sbMonthBs)} ${sbYearBs} BS`);
    setSbExam(0);
    setSbCustomLabel('');
    setSbCustomAmount(0);
    setSbApplyAdvance(true);
    const st = students.find((s) => s.id === targetId);
    if (st && st.class_id) {
      const fs = getStructureForClass(st.class_id);
      const tuition = Number(fs.monthly_tuition_fee || 0);
      const other = Number(fs.other_charges || 0);
      const { discountAmount, label } = computeStudentDiscount(st, tuition, tuition + other);
      setSbTuition(tuition);
      setSbAdmission(0);
      setSbOther(other);
      setSbDiscount(discountAmount);
      setSbScholarshipLabel(label || '');
    } else {
      setSbTuition(0);
      setSbAdmission(0);
      setSbOther(0);
      setSbDiscount(0);
      setSbScholarshipLabel('');
    }
    setSbRemarks('');
    if (useModal) {
      setSingleOpen(true);
    } else {
      setGenMode('single');
      setTab('generate');
    }
  }

  function handleSingleBillStudentChange(nextId: string) {
    setSbStudentId(nextId);
    const st = students.find((s) => s.id === nextId);
    if (st && st.class_id) {
      const fs = getStructureForClass(st.class_id);
      const tuition = Number(fs.monthly_tuition_fee || 0);
      const other = Number(fs.other_charges || 0);
      const exam = Number(sbExam || 0);
      const custom = Number(sbCustomAmount || 0);
      const admission = Number(sbAdmission || 0);
      const gross = tuition + admission + exam + other + custom;
      const { discountAmount, label } = computeStudentDiscount(st, tuition, gross);
      setSbTuition(tuition);
      setSbOther(other);
      setSbDiscount(discountAmount);
      setSbScholarshipLabel(label || '');
    }
  }

  function applySingleBillPreset(preset: 'monthly' | 'exam' | 'admission' | 'books' | 'transport') {
    const st = students.find((s) => s.id === sbStudentId);
    const fs = st?.class_id ? getStructureForClass(st.class_id) : null;
    if (preset === 'monthly') {
      const tuition = Number(fs?.monthly_tuition_fee || 0);
      const other = Number(fs?.other_charges || 0);
      setSbTitle(`Monthly Fee — ${getBSMonthName(sbMonthBs)} ${sbYearBs} BS`);
      setSbTuition(tuition);
      setSbAdmission(0);
      setSbExam(0);
      setSbOther(other);
      setSbCustomLabel('');
      setSbCustomAmount(0);
      if (st) {
        const { discountAmount, label } = computeStudentDiscount(st, tuition, tuition + other);
        setSbDiscount(discountAmount);
        setSbScholarshipLabel(label || '');
      }
    } else if (preset === 'exam') {
      setSbTitle(`Examination Fee — ${getBSMonthName(sbMonthBs)} ${sbYearBs} BS`);
      setSbTuition(0);
      setSbAdmission(0);
      setSbExam(Number(fs?.examination_fee || 0));
      setSbOther(0);
      setSbCustomLabel('');
      setSbCustomAmount(0);
      setSbDiscount(0);
      setSbScholarshipLabel('');
    } else if (preset === 'admission') {
      setSbTitle(`Admission Fee — ${sbYearBs} BS`);
      setSbTuition(0);
      setSbAdmission(Number(fs?.admission_fee || 0));
      setSbExam(0);
      setSbOther(0);
      setSbCustomLabel('');
      setSbCustomAmount(0);
      setSbDiscount(0);
      setSbScholarshipLabel('');
    } else if (preset === 'books') {
      setSbTitle(`Books & Uniform — ${getBSMonthName(sbMonthBs)} ${sbYearBs} BS`);
      setSbTuition(0);
      setSbAdmission(0);
      setSbExam(0);
      setSbOther(0);
      setSbCustomLabel('Books & Uniform');
      setSbDiscount(0);
      setSbScholarshipLabel('');
    } else if (preset === 'transport') {
      setSbTitle(`Transport Fee — ${getBSMonthName(sbMonthBs)} ${sbYearBs} BS`);
      setSbTuition(0);
      setSbAdmission(0);
      setSbExam(0);
      setSbOther(0);
      setSbCustomLabel('School Transport');
      setSbDiscount(0);
      setSbScholarshipLabel('');
    }
  }

  async function createSingleBill(e: React.FormEvent) {
    e.preventDefault();
    if (!currentSession || !sbStudentId) return;
    const st = students.find((s) => s.id === sbStudentId);
    if (!st || !st.class_id) {
      toast.error('Student must be enrolled in a class first');
      return;
    }

    const tuition = Math.max(0, Number(sbTuition) || 0);
    const admission = Math.max(0, Number(sbAdmission) || 0);
    const exam = Math.max(0, Number(sbExam) || 0);
    const other = Math.max(0, Number(sbOther) || 0);
    const customAmt = Math.max(0, Number(sbCustomAmount) || 0);
    const gross = tuition + admission + exam + other + customAmt;
    const disc = Math.min(gross, Math.max(0, Number(sbDiscount) || 0));
    const total = Math.max(0, gross - disc);

    if (gross <= 0) {
      toast.error('Enter at least one fee charge greater than 0');
      return;
    }

    const availAdv = studentAdvanceMap.get(st.id)?.available || 0;
    const advApplied = sbApplyAdvance ? Math.min(availAdv, total) : 0;
    const status =
      total === 0 || advApplied >= total ? 'Paid' : advApplied > 0 ? 'Partial' : 'Unpaid';

    const effectiveTitle =
      sbTitle.trim() || `${getBSMonthName(sbMonthBs)} ${sbYearBs} BS Fee Bill`;

    setSaving(true);
    try {
      const invNo = `INV-${sbYearBs}-${String(sbMonthBs).padStart(2, '0')}-${st.student_code.slice(-4)}-${Date.now().toString().slice(-5)}`;
      const { error } = await supabase.from('fee_invoices').insert({
        invoice_number: invNo,
        invoice_title: effectiveTitle,
        student_id: st.id,
        class_id: st.class_id,
        academic_session_id: currentSession.id,
        billing_month_bs: sbMonthBs,
        billing_year_bs: sbYearBs,
        due_date: sbDueDate,
        tuition_amount: tuition,
        admission_amount: admission,
        exam_amount: exam,
        other_amount: other,
        custom_charge_label: customAmt > 0 ? (sbCustomLabel.trim() || 'Custom Charge') : null,
        custom_charge_amount: customAmt,
        advance_applied: advApplied,
        discount_amount: disc,
        scholarship_label: disc > 0 ? sbScholarshipLabel || 'Discount' : null,
        total_amount: total,
        paid_amount: advApplied,
        status,
        remarks: sbRemarks || null,
      });
      if (error) throw error;
      toast.success(
        advApplied > 0
          ? `Bill "${effectiveTitle}" created for ${st.full_name} (${formatNPR(advApplied, currency)} settled from Advance)`
          : `Bill "${effectiveTitle}" created for ${st.full_name}`
      );
      setSingleOpen(false);
      setLedgerStudentId(st.id);
      await reloadInvoicesAndPayments();
      setTab('ledger');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create bill');
    } finally {
      setSaving(false);
    }
  }

  // Live Bulk Preview + Per-Class Breakdown Table (Matches Panel 4 Mockup!)
  const bulkPreview = useMemo(() => {
    const classFiltered = students.filter((s) => genClassId === 'ALL' || s.class_id === genClassId);
    const unassignedCount = classFiltered.filter((s) => !s.class_id).length;
    const enrolledStudents = classFiltered.filter((s) => Boolean(s.class_id));

    const alreadyBilledStudentIds = new Set(
      invoices
        .filter((inv) => inv.billing_year_bs === genYearBs && inv.billing_month_bs === genMonthBs)
        .map((inv) => inv.student_id)
    );

    let alreadyBilledCount = 0;
    let readyCount = 0;
    let zeroFeeCount = 0;
    let advanceStudentsCount = 0;
    let advanceAutoAppliedTotal = 0;
    const missingMap = new Map<string, { name: string; count: number }>();

    const classBreakdownMap = new Map<
      string,
      { classId: string; className: string; studentCount: number; grossSum: number; discountSum: number; netSum: number }
    >();

    for (const c of classes) {
      if (genClassId === 'ALL' || genClassId === c.id) {
        classBreakdownMap.set(c.id, {
          classId: c.id,
          className: c.name,
          studentCount: 0,
          grossSum: 0,
          discountSum: 0,
          netSum: 0,
        });
      }
    }

    for (const st of enrolledStudents) {
      if (genSkipExisting && alreadyBilledStudentIds.has(st.id)) {
        alreadyBilledCount++;
        continue;
      }
      const fs =
        structures.find((s) => s.class_id === st.class_id) || {
          monthly_tuition_fee: 0,
          admission_fee: 0,
          examination_fee: 0,
          other_charges: 0,
        };
      const structTuition = Number(fs.monthly_tuition_fee || 0);
      const tuition = includeTuition
        ? structTuition > 0
          ? structTuition
          : Math.max(0, Number(fallbackTuition) || 0)
        : 0;
      const exam = includeExam
        ? Number(genExamOverride) > 0
          ? Number(genExamOverride)
          : Number(fs.examination_fee || 0)
        : 0;
      const admission = includeAdmission ? Number(fs.admission_fee || 0) : 0;
      const other = includeOther ? Number(fs.other_charges || 0) : 0;
      const customAmt = Math.max(0, Number(genCustomAmount) || 0);
      const gross = tuition + exam + admission + other + customAmt;

      if (includeTuition && structTuition <= 0 && (Number(fallbackTuition) || 0) <= 0) {
        const cur = missingMap.get(st.class_id!) || { name: st.class_name, count: 0 };
        cur.count++;
        missingMap.set(st.class_id!, cur);
      }

      const { discountAmount } = genApplyDiscount
        ? computeStudentDiscount(st, tuition, gross)
        : { discountAmount: 0 };
      const total = Math.max(0, gross - discountAmount);

      const bucket = classBreakdownMap.get(st.class_id!) || {
        classId: st.class_id!,
        className: st.class_name,
        studentCount: 0,
        grossSum: 0,
        discountSum: 0,
        netSum: 0,
      };
      bucket.studentCount++;
      bucket.grossSum += gross;
      bucket.discountSum += discountAmount;
      bucket.netSum += total;
      classBreakdownMap.set(st.class_id!, bucket);

      if (gross > 0) {
        readyCount++;
        if (genApplyAdvance) {
          const avail = studentAdvanceMap.get(st.id)?.available || 0;
          const autoAdv = Math.min(avail, total);
          if (autoAdv > 0) {
            advanceStudentsCount++;
            advanceAutoAppliedTotal += autoAdv;
          }
        }
      } else {
        zeroFeeCount++;
      }
    }

    return {
      totalMatching: classFiltered.length,
      enrolledCount: enrolledStudents.length,
      unassignedCount,
      alreadyBilledStudentIds,
      alreadyBilledCount,
      readyCount,
      zeroFeeCount,
      advanceStudentsCount,
      advanceAutoAppliedTotal,
      missingStructureClasses: Array.from(missingMap.values()),
      classBreakdown: Array.from(classBreakdownMap.values()),
    };
  }, [
    classes,
    students,
    genClassId,
    invoices,
    genYearBs,
    genMonthBs,
    genSkipExisting,
    structures,
    includeTuition,
    fallbackTuition,
    includeExam,
    genExamOverride,
    includeAdmission,
    includeOther,
    genCustomAmount,
    genApplyDiscount,
    genApplyAdvance,
    studentAdvanceMap,
  ]);

  async function generateMonthlyInvoices(e: React.FormEvent) {
    e.preventDefault();
    if (!currentSession) return;

    const targetStudents = students.filter(
      (s) => s.class_id && (genClassId === 'ALL' || s.class_id === genClassId)
    );

    if (targetStudents.length === 0) {
      toast.error('No enrolled students found for the selected class');
      return;
    }

    const effectiveTitle =
      genTitle.trim() || `Monthly Fee — ${getBSMonthName(genMonthBs)} ${genYearBs} BS`;
    const customLabel = genCustomLabel.trim() || 'Custom Charge';
    const customAmt = Math.max(0, Number(genCustomAmount) || 0);
    const batchSuffix = Date.now().toString().slice(-4);

    const remainingAdvMap = new Map<string, number>();
    for (const st of targetStudents) {
      remainingAdvMap.set(st.id, studentAdvanceMap.get(st.id)?.available || 0);
    }

    setSaving(true);
    try {
      const rows = [];
      let skippedExisting = 0;
      let skippedZero = 0;
      let advSettledCount = 0;

      for (let i = 0; i < targetStudents.length; i++) {
        const st = targetStudents[i];
        if (genSkipExisting && bulkPreview.alreadyBilledStudentIds.has(st.id)) {
          skippedExisting++;
          continue;
        }

        const fs = getStructureForClass(st.class_id!);
        const structTuition = Number(fs.monthly_tuition_fee || 0);
        const tuition = includeTuition
          ? structTuition > 0
            ? structTuition
            : Math.max(0, Number(fallbackTuition) || 0)
          : 0;
        const exam = includeExam
          ? Number(genExamOverride) > 0
            ? Number(genExamOverride)
            : Number(fs.examination_fee || 0)
          : 0;
        const admission = includeAdmission ? Number(fs.admission_fee || 0) : 0;
        const other = includeOther ? Number(fs.other_charges || 0) : 0;
        const gross = tuition + exam + admission + other + customAmt;

        if (gross <= 0) {
          skippedZero++;
          continue;
        }

        const { discountAmount, label } = genApplyDiscount
          ? computeStudentDiscount(st, tuition, gross)
          : { discountAmount: 0, label: null };
        const total = Math.max(0, gross - discountAmount);

        const availAdv = remainingAdvMap.get(st.id) || 0;
        const advApplied = genApplyAdvance ? Math.min(availAdv, total) : 0;
        if (advApplied > 0) {
          remainingAdvMap.set(st.id, availAdv - advApplied);
          advSettledCount++;
        }

        const status =
          total === 0 || advApplied >= total ? 'Paid' : advApplied > 0 ? 'Partial' : 'Unpaid';

        rows.push({
          invoice_number: `INV-${genYearBs}-${String(genMonthBs).padStart(2, '0')}-${String(i + 1).padStart(3, '0')}-${st.id.slice(0, 4).toUpperCase()}-${batchSuffix}`,
          invoice_title: effectiveTitle,
          student_id: st.id,
          class_id: st.class_id!,
          academic_session_id: currentSession.id,
          billing_month_bs: genMonthBs,
          billing_year_bs: genYearBs,
          due_date: genDueDate,
          tuition_amount: tuition,
          admission_amount: admission,
          exam_amount: exam,
          other_amount: other,
          custom_charge_label: customAmt > 0 ? customLabel : null,
          custom_charge_amount: customAmt,
          advance_applied: advApplied,
          discount_amount: discountAmount,
          scholarship_label: label,
          total_amount: total,
          paid_amount: advApplied,
          status,
        });
      }

      if (rows.length === 0) {
        if (skippedExisting > 0 && skippedZero === 0) {
          toast.error(
            `All ${skippedExisting} student(s) already have a bill for ${getBSMonthName(genMonthBs)} ${genYearBs} BS. Uncheck "Skip already billed" to generate an additional bill.`
          );
        } else {
          toast.error('No bills generated: configure Fee Structures or enter a Fallback Tuition / Custom Charge above 0.');
        }
        return;
      }

      const { error } = await supabase.from('fee_invoices').insert(rows);

      if (error) throw error;
      const notes = [
        advSettledCount > 0 ? `${advSettledCount} settled via advance` : '',
        skippedExisting > 0 ? `${skippedExisting} already billed skipped` : '',
        skippedZero > 0 ? `${skippedZero} missing fee structure skipped` : '',
      ].filter(Boolean);
      toast.success(
        `Generated ${rows.length} bill(s) for "${effectiveTitle}"${
          notes.length > 0 ? ` (${notes.join(', ')})` : ''
        }`
      );
      await reloadInvoicesAndPayments();
      setTab('invoices');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to generate bills');
    } finally {
      setSaving(false);
    }
  }

  async function handleRecordPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!payInvoice) return;
    const extraDisc = Math.min(payInvoice.balance_amount, Math.max(0, Number(payExtraDiscount) || 0));
    const afterDisc = Math.max(0, payInvoice.balance_amount - extraDisc);
    const availAdv = studentAdvanceMap.get(payInvoice.student_id)?.available || 0;
    const advUse = Math.min(availAdv, afterDisc, Math.max(0, Number(payAdvanceUse) || 0));
    const remainingCashDue = Math.max(0, afterDisc - advUse);
    const cashEntered = Math.max(0, Number(payAmount) || 0);
    const cashForInvoice = Math.min(remainingCashDue, cashEntered);
    const excessAsAdvance = Math.max(0, cashEntered - remainingCashDue);

    if (cashForInvoice <= 0 && advUse <= 0 && extraDisc <= 0 && excessAsAdvance <= 0) {
      toast.error('Enter a payment amount, advance balance usage, or discount');
      return;
    }

    setSaving(true);
    try {
      const updatedDiscount = payInvoice.discount_amount + extraDisc;
      const updatedTotal = Math.max(0, payInvoice.total_amount - extraDisc);
      const updatedLabel =
        extraDisc > 0
          ? [payInvoice.scholarship_label, payDiscountNote.trim() || `Spot Discount (Rs. ${extraDisc})`]
              .filter(Boolean)
              .join(' + ')
          : payInvoice.scholarship_label;

      const newAdvanceApplied = payInvoice.advance_applied + advUse;
      const newPaid = payInvoice.paid_amount + advUse + cashForInvoice;
      const newStatus = newPaid >= updatedTotal ? 'Paid' : newPaid > 0 ? 'Partial' : 'Unpaid';
      const newBalance = Math.max(0, updatedTotal - newPaid);

      const { error: iErr } = await supabase
        .from('fee_invoices')
        .update({
          discount_amount: updatedDiscount,
          total_amount: updatedTotal,
          scholarship_label: updatedLabel,
          advance_applied: newAdvanceApplied,
          paid_amount: newPaid,
          status: newStatus,
        })
        .eq('id', payInvoice.id);
      if (iErr) throw iErr;

      const prefix = settings?.receipt_prefix || 'BMS-REC';
      const baseNum = payments.length + 1;
      let createdInvoicePay: Record<string, unknown> | null = null;
      let createdAdvancePay: Record<string, unknown> | null = null;

      if (cashForInvoice > 0) {
        const receiptNo = `${prefix}-${String(baseNum).padStart(4, '0')}-${Date.now().toString().slice(-3)}`;
        const { data: cp, error: pErr } = await supabase
          .from('fee_payments')
          .insert({
            receipt_number: receiptNo,
            invoice_id: payInvoice.id,
            payment_type: 'Invoice',
            student_id: payInvoice.student_id,
            payment_date: payDate,
            amount_paid: cashForInvoice,
            payment_method: payMethod,
            reference_number: payRef || null,
            remarks: payRemarks || null,
            received_by: userId,
          })
          .select('*, students(student_code, full_name)')
          .single();
        if (pErr) throw pErr;
        createdInvoicePay = cp;
      }

      if (excessAsAdvance > 0) {
        const advReceiptNo = `${prefix}-ADV-${String(baseNum + (cashForInvoice > 0 ? 1 : 0)).padStart(4, '0')}-${Date.now().toString().slice(-3)}`;
        const { data: ap, error: aErr } = await supabase
          .from('fee_payments')
          .insert({
            receipt_number: advReceiptNo,
            invoice_id: null,
            payment_type: 'Advance',
            student_id: payInvoice.student_id,
            payment_date: payDate,
            amount_paid: excessAsAdvance,
            payment_method: payMethod,
            reference_number: payRef || null,
            remarks: payRemarks
              ? `${payRemarks} (Overpayment from ${payInvoice.invoice_number})`
              : `Overpayment from ${payInvoice.invoice_number}`,
            received_by: userId,
          })
          .select('*, students(student_code, full_name)')
          .single();
        if (aErr) throw aErr;
        createdAdvancePay = ap;
      }

      const invSnapshot = payInvoice;
      setPayInvoice(null);
      setPayExtraDiscount(0);
      setPayDiscountNote('');
      setPayAdvanceUse(0);
      setPayRef('');
      setPayRemarks('');
      await reloadInvoicesAndPayments();

      if (createdInvoicePay) {
        const st = createdInvoicePay.students as unknown as { student_code: string; full_name: string } | null;
        toast.success(
          excessAsAdvance > 0
            ? `Payment recorded! ${formatNPR(excessAsAdvance, currency)} excess credited to Advance Balance.`
            : `Payment recorded! Receipt ${createdInvoicePay.receipt_number as string}`
        );
        setPrintMode('receipt');
        setPrintPayment({
          id: createdInvoicePay.id as string,
          receipt_number: createdInvoicePay.receipt_number as string,
          invoice_id: (createdInvoicePay.invoice_id as string) || null,
          payment_type: 'Invoice',
          invoice_number: invSnapshot.invoice_number,
          invoice_title: invSnapshot.invoice_title,
          billing_month_bs: invSnapshot.billing_month_bs,
          billing_year_bs: invSnapshot.billing_year_bs,
          tuition_amount: invSnapshot.tuition_amount,
          admission_amount: invSnapshot.admission_amount,
          exam_amount: invSnapshot.exam_amount,
          other_amount: invSnapshot.other_amount,
          custom_charge_label: invSnapshot.custom_charge_label,
          custom_charge_amount: invSnapshot.custom_charge_amount,
          invoice_advance_applied: newAdvanceApplied,
          excess_advance_credited: excessAsAdvance,
          discount_amount: updatedDiscount,
          scholarship_label: updatedLabel,
          invoice_total: updatedTotal,
          invoice_balance: newBalance,
          student_id: createdInvoicePay.student_id as string,
          student_name: st?.full_name || invSnapshot.student_name,
          student_code: st?.student_code || invSnapshot.student_code,
          payment_date: createdInvoicePay.payment_date as string,
          created_at: createdInvoicePay.created_at as string,
          amount_paid: Number(createdInvoicePay.amount_paid),
          payment_method: createdInvoicePay.payment_method as string,
          reference_number: (createdInvoicePay.reference_number as string | null) || null,
          remarks: (createdInvoicePay.remarks as string | null) || null,
        });
      } else if (createdAdvancePay) {
        const st = createdAdvancePay.students as unknown as { student_code: string; full_name: string } | null;
        toast.success(`Advance deposit recorded! Receipt ${createdAdvancePay.receipt_number as string}`);
        setPrintMode('receipt');
        setPrintPayment({
          id: createdAdvancePay.id as string,
          receipt_number: createdAdvancePay.receipt_number as string,
          invoice_id: null,
          payment_type: 'Advance',
          invoice_number: 'ADVANCE',
          invoice_title: null,
          billing_month_bs: null,
          billing_year_bs: null,
          tuition_amount: 0,
          admission_amount: 0,
          exam_amount: 0,
          other_amount: 0,
          custom_charge_label: null,
          custom_charge_amount: 0,
          invoice_advance_applied: 0,
          discount_amount: 0,
          scholarship_label: null,
          invoice_total: 0,
          invoice_balance: 0,
          student_id: createdAdvancePay.student_id as string,
          student_name: st?.full_name || invSnapshot.student_name,
          student_code: st?.student_code || invSnapshot.student_code,
          payment_date: createdAdvancePay.payment_date as string,
          created_at: createdAdvancePay.created_at as string,
          amount_paid: Number(createdAdvancePay.amount_paid),
          payment_method: createdAdvancePay.payment_method as string,
          reference_number: (createdAdvancePay.reference_number as string | null) || null,
          remarks: (createdAdvancePay.remarks as string | null) || null,
        });
      } else {
        toast.success(
          advUse > 0
            ? `Settled ${formatNPR(advUse, currency)} from student advance balance`
            : 'Discount applied to invoice'
        );
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Payment failed');
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteInvoice(inv: InvoiceRow) {
    if (
      !confirm(
        `Delete invoice ${inv.invoice_number} for ${inv.student_name}? Any linked payment receipts will be deleted and any applied advance balance (${formatNPR(inv.advance_applied, currency)}) will be returned to the student's advance credit.`
      )
    ) {
      return;
    }
    setSaving(true);
    try {
      const { error } = await supabase.from('fee_invoices').delete().eq('id', inv.id);
      if (error) throw error;
      toast.success(`Invoice ${inv.invoice_number} deleted`);
      await reloadInvoicesAndPayments();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete invoice');
    } finally {
      setSaving(false);
    }
  }

  async function handleDeletePayment(p: PaymentRow) {
    if (p.payment_type === 'Advance') {
      const avail = studentAdvanceMap.get(p.student_id)?.available || 0;
      if (avail < p.amount_paid) {
        toast.error(
          `Cannot delete advance receipt ${p.receipt_number} because ${formatNPR(p.amount_paid - avail, currency)} of it is already applied to invoices. Delete or adjust those invoices first.`
        );
        return;
      }
      if (!confirm(`Delete advance receipt ${p.receipt_number} (${formatNPR(p.amount_paid, currency)})?`)) {
        return;
      }
      setSaving(true);
      try {
        const { error: delErr } = await supabase.from('fee_payments').delete().eq('id', p.id);
        if (delErr) throw delErr;
        toast.success(`Advance receipt ${p.receipt_number} deleted`);
        await reloadInvoicesAndPayments();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Failed to delete advance receipt');
      } finally {
        setSaving(false);
      }
      return;
    }

    if (
      !confirm(
        `Delete receipt ${p.receipt_number} (${formatNPR(p.amount_paid, currency)})? The invoice balance will be restored automatically.`
      )
    ) {
      return;
    }
    setSaving(true);
    try {
      const { error: delErr } = await supabase.from('fee_payments').delete().eq('id', p.id);
      if (delErr) throw delErr;

      if (p.invoice_id) {
        const [{ data: invRow }, { data: remainingPays }] = await Promise.all([
          supabase.from('fee_invoices').select('total_amount, advance_applied').eq('id', p.invoice_id).maybeSingle(),
          supabase.from('fee_payments').select('amount_paid').eq('invoice_id', p.invoice_id),
        ]);

        if (invRow) {
          const directPaid = (remainingPays || []).reduce((sum, r) => sum + Number(r.amount_paid || 0), 0);
          const newPaid = Number(invRow.advance_applied || 0) + directPaid;
          const total = Number(invRow.total_amount || 0);
          const newStatus = newPaid >= total && total > 0 ? 'Paid' : newPaid > 0 ? 'Partial' : 'Unpaid';
          const { error: upErr } = await supabase
            .from('fee_invoices')
            .update({ paid_amount: newPaid, status: newStatus })
            .eq('id', p.invoice_id);
          if (upErr) throw upErr;
        }
      }

      toast.success(`Receipt ${p.receipt_number} deleted and invoice balance updated`);
      await reloadInvoicesAndPayments();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete receipt');
    } finally {
      setSaving(false);
    }
  }

  async function handleShareReceipt(p: PaymentRow) {
    const summary = `${schoolTitle}\nReceipt: ${p.receipt_number}\nStudent: ${p.student_name} (${p.student_code})\nDate: ${adToBs(p.payment_date).readable} BS\nPaid: ${formatNPR(p.amount_paid, currency)} via ${p.payment_method}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: `Receipt ${p.receipt_number}`, text: summary });
      } else {
        await navigator.clipboard.writeText(summary);
        toast.success('Receipt summary copied to clipboard!');
      }
    } catch {
      // Ignore user cancel
    }
  }

  // Overall financial KPIs
  const totalBilled = useMemo(() => invoices.reduce((s, i) => s + i.total_amount, 0), [invoices]);
  const totalDiscounts = useMemo(() => invoices.reduce((s, i) => s + i.discount_amount, 0), [invoices]);
  const totalCollected = useMemo(() => payments.reduce((s, p) => s + p.amount_paid, 0), [payments]);
  const totalOutstanding = useMemo(() => invoices.reduce((s, i) => s + i.balance_amount, 0), [invoices]);
  const totalAdvanceHeld = useMemo(
    () => Array.from(studentAdvanceMap.values()).reduce((s, v) => s + v.available, 0),
    [studentAdvanceMap]
  );

  // Student Ledger computations
  const studentBalanceMap = useMemo(() => {
    const map = new Map<string, { billed: number; paid: number; discount: number; balance: number }>();
    for (const s of students) {
      map.set(s.id, { billed: 0, paid: 0, discount: 0, balance: 0 });
    }
    for (const inv of invoices) {
      const cur = map.get(inv.student_id) || { billed: 0, paid: 0, discount: 0, balance: 0 };
      cur.billed += inv.total_amount;
      cur.discount += inv.discount_amount;
      cur.balance += inv.balance_amount;
      map.set(inv.student_id, cur);
    }
    for (const pay of payments) {
      const cur = map.get(pay.student_id) || { billed: 0, paid: 0, discount: 0, balance: 0 };
      cur.paid += pay.amount_paid;
      map.set(pay.student_id, cur);
    }
    return map;
  }, [students, invoices, payments]);

  const ledgerStudentsFiltered = useMemo(() => {
    const q = ledgerSearch.trim().toLowerCase();
    return students.filter((s) => {
      if (ledgerClassFilter !== 'ALL' && s.class_id !== ledgerClassFilter) return false;
      if (ledgerDueOnly && (studentBalanceMap.get(s.id)?.balance || 0) <= 0) return false;
      if (ledgerAdvanceOnly && (studentAdvanceMap.get(s.id)?.available || 0) <= 0) return false;
      if (q) {
        const hit =
          s.full_name.toLowerCase().includes(q) ||
          s.student_code.toLowerCase().includes(q) ||
          s.class_name.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [students, ledgerSearch, ledgerClassFilter, ledgerDueOnly, ledgerAdvanceOnly, studentBalanceMap, studentAdvanceMap]);

  const activeLedgerStudent = students.find((s) => s.id === ledgerStudentId) || null;
  const activeStudentAdvance = activeLedgerStudent
    ? studentAdvanceMap.get(activeLedgerStudent.id) || { deposited: 0, applied: 0, available: 0 }
    : { deposited: 0, applied: 0, available: 0 };
  const studentInvoices = useMemo(
    () => invoices.filter((i) => i.student_id === ledgerStudentId),
    [invoices, ledgerStudentId]
  );
  const studentPayments = useMemo(
    () => payments.filter((p) => p.student_id === ledgerStudentId),
    [payments, ledgerStudentId]
  );

  const ledgerEntries = useMemo(() => {
    type RawEntry = {
      id: string;
      sortDate: string;
      dateAd: string;
      ref: string;
      particulars: string;
      gross: number;
      discount: number;
      advanceApplied: number;
      scholarshipLabel: string | null;
      debit: number;
      credit: number;
      invoiceRef?: InvoiceRow;
      paymentRef?: PaymentRow;
    };

    const raw: RawEntry[] = [];

    for (const inv of studentInvoices) {
      const gross =
        inv.tuition_amount +
        inv.admission_amount +
        inv.exam_amount +
        inv.other_amount +
        inv.custom_charge_amount;
      raw.push({
        id: `inv-${inv.id}`,
        sortDate: inv.created_at || inv.due_date,
        dateAd: inv.created_at ? inv.created_at.slice(0, 10) : inv.due_date,
        ref: inv.invoice_number,
        particulars:
          inv.invoice_title ||
          `${getBSMonthName(inv.billing_month_bs)} ${inv.billing_year_bs} BS Fee Bill`,
        gross,
        discount: inv.discount_amount,
        advanceApplied: inv.advance_applied,
        scholarshipLabel: inv.scholarship_label,
        debit: inv.total_amount,
        credit: 0,
        invoiceRef: inv,
      });
    }

    for (const pay of studentPayments) {
      const isAdv = pay.payment_type === 'Advance';
      raw.push({
        id: `pay-${pay.id}`,
        sortDate: pay.payment_date + 'T23:59:59',
        dateAd: pay.payment_date,
        ref: pay.receipt_number,
        particulars: isAdv
          ? `Advance Payment (${pay.payment_method})${pay.remarks ? ` — ${pay.remarks}` : ''}`
          : `Payment (${pay.payment_method})${pay.invoice_number ? ` against ${pay.invoice_number}` : ''}`,
        gross: 0,
        discount: 0,
        advanceApplied: 0,
        scholarshipLabel: null,
        debit: 0,
        credit: pay.amount_paid,
        paymentRef: pay,
      });
    }

    raw.sort((a, b) => a.sortDate.localeCompare(b.sortDate));

    let running = 0;
    return raw.map((e) => {
      running += e.debit - e.credit;
      return { ...e, balance: running };
    });
  }, [studentInvoices, studentPayments]);

  const ledgerTotals = useMemo(() => {
    const dr = studentInvoices.reduce((s, i) => s + i.total_amount, 0);
    const disc = studentInvoices.reduce((s, i) => s + i.discount_amount, 0);
    const cr = studentPayments.reduce((s, p) => s + p.amount_paid, 0);
    const unpaidDues = studentInvoices.reduce((s, i) => s + i.balance_amount, 0);
    return { dr, disc, cr, balance: dr - cr, unpaidDues };
  }, [studentInvoices, studentPayments]);

  const oldestUnpaidInvoice = studentInvoices.find((i) => i.balance_amount > 0) || null;

  const filteredInvoices = useMemo(() => {
    const q = invSearch.trim().toLowerCase();
    return invoices.filter((i) => {
      if (invClassFilter !== 'ALL' && i.class_id !== invClassFilter) return false;
      if (invStatusFilter !== 'ALL' && i.status !== invStatusFilter) return false;
      if (q) {
        const hit =
          i.invoice_number.toLowerCase().includes(q) ||
          (i.invoice_title || '').toLowerCase().includes(q) ||
          i.student_name.toLowerCase().includes(q) ||
          i.student_code.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [invoices, invSearch, invClassFilter, invStatusFilter]);

  const filteredPayments = useMemo(() => {
    const q = paySearch.trim().toLowerCase();
    if (!q) return payments;
    return payments.filter(
      (p) =>
        p.receipt_number.toLowerCase().includes(q) ||
        p.student_name.toLowerCase().includes(q) ||
        p.student_code.toLowerCase().includes(q)
    );
  }, [payments, paySearch]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#18294a] text-[#fffdf8] dark:bg-[#233963]">
            <Wallet className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-[#18294a] dark:text-[#f4efe4]">
              Fees &amp; Billing
            </h1>
            <p className="text-sm text-[#4e5a70] dark:text-[#a8b3c7]">
              Student ledgers, scholarships, parent advance payments, and printable fee receipts
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="indigo" onClick={() => openAdvanceModal()}>
            <Coins className="h-4 w-4 text-[#e7c986]" />
            Add Advance
          </Button>
          <Button variant="secondary" onClick={() => openSingleBillModal(undefined, false)}>
            <FilePlus2 className="h-4 w-4" />
            Single Bill
          </Button>
          <Button onClick={openBulkGenerateTab}>
            <Plus className="h-4 w-4" />
            Generate Monthly Bills
          </Button>
        </div>
      </div>

      {/* Lokta Financial Summary Strip */}
      <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-5">
        <div className="rounded-xl border border-[#ddd4c2] bg-[#fffdf8] p-4 shadow-sheet dark:border-[#2a3a59] dark:bg-[#152036]">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#4e5a70] dark:text-[#a8b3c7]">Total Billed</p>
          <p className="font-display mt-1 text-xl font-semibold tabular-nums text-[#18294a] dark:text-[#f4efe4]">{formatNPR(totalBilled, currency)}</p>
        </div>
        <div className="rounded-xl border border-[#e6cb8e] bg-[#fbf6ea] p-4 shadow-sheet dark:border-[#6e4b10] dark:bg-[#2a1f0a]">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#8a4f06] dark:text-[#fcd34d]">Scholarships Given</p>
          <p className="font-display mt-1 text-xl font-semibold tabular-nums text-[#8a4f06] dark:text-[#fcd34d]">{formatNPR(totalDiscounts, currency)}</p>
        </div>
        <div className="rounded-xl border border-[#b7dfc9] bg-[#eef7f2] p-4 shadow-sheet dark:border-[#1f5c44] dark:bg-[#102b20]">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#185c45] dark:text-[#6ee7b7]">Total Collected</p>
          <p className="font-display mt-1 text-xl font-semibold tabular-nums text-[#1f7a5c] dark:text-[#6ee7b7]">{formatNPR(totalCollected, currency)}</p>
        </div>
        <div className="rounded-xl border border-[#b2deda] bg-[#ebf7f6] p-4 shadow-sheet dark:border-[#1c5e58] dark:bg-[#0e2d2b]">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#0d5d56] dark:text-[#5eead4]">Advance Held</p>
          <p className="font-display mt-1 text-xl font-semibold tabular-nums text-[#0f766e] dark:text-[#5eead4]">{formatNPR(totalAdvanceHeld, currency)}</p>
        </div>
        <div className="col-span-2 rounded-xl border border-[#e8beb5] bg-[#fcf0ed] p-4 shadow-sheet lg:col-span-1 dark:border-[#6e291d] dark:bg-[#2f1410]">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#942e1b] dark:text-[#fca5a5]">Outstanding Dues</p>
          <p className="font-display mt-1 text-xl font-semibold tabular-nums text-[#b84a32] dark:text-[#fca5a5]">{formatNPR(totalOutstanding, currency)}</p>
        </div>
      </div>

      {/* Clean Underline Navigation Tabs */}
      <div className="flex flex-wrap gap-1 border-b border-[#ddd4c2] dark:border-[#2a3a59]">
        {(
          [
            ['ledger', 'Student Ledger', BookOpenCheck],
            ['generate', 'Generate Bills', Zap],
            ['invoices', `Invoices (${invoices.length})`, Wallet],
            ['payments', `Receipts (${payments.length})`, Receipt],
            ['structures', 'Fee Structures', Settings2],
          ] as const
        ).map(([key, label, Icon]) => {
          const active = tab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-bold transition cursor-pointer ${
                active
                  ? 'border-[#b84a32] text-[#b84a32] dark:border-[#fca5a5] dark:text-[#fca5a5]'
                  : 'border-transparent text-[#4e5a70] hover:text-[#18294a] dark:text-[#a8b3c7] dark:hover:text-[#f4efe4]'
              }`}
            >
              <Icon className="h-4 w-4" />
              {label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: STUDENT LEDGER (Matches Panel 5 Mockup!) */}
      {tab === 'ledger' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left Pane: Student Accounts Directory */}
          <Card className="flex flex-col overflow-hidden lg:col-span-4 lg:max-h-[780px]">
            <div className="space-y-3 border-b border-[#ddd4c2] p-4 dark:border-[#2a3a59]">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-sm font-semibold tracking-tight text-[#18294a] dark:text-[#f4efe4]">
                  Student Accounts
                </h3>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setLedgerAdvanceOnly((v) => !v)}
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold transition cursor-pointer ${
                      ledgerAdvanceOnly
                        ? 'bg-[#0f766e] text-[#fffdf8]'
                        : 'bg-[#efe9db] text-[#4e5a70] hover:bg-[#e5dcc9] dark:bg-[#1c2a45] dark:text-[#a8b3c7]'
                    }`}
                  >
                    {ledgerAdvanceOnly ? 'Advance ✓' : 'Advance'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setLedgerDueOnly((v) => !v)}
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold transition cursor-pointer ${
                      ledgerDueOnly
                        ? 'bg-[#b84a32] text-[#fffdf8]'
                        : 'bg-[#efe9db] text-[#4e5a70] hover:bg-[#e5dcc9] dark:bg-[#1c2a45] dark:text-[#a8b3c7]'
                    }`}
                  >
                    {ledgerDueOnly ? 'Due ✓' : 'Due'}
                  </button>
                </div>
              </div>
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#68738a]" />
                <Input
                  value={ledgerSearch}
                  onChange={(e) => setLedgerSearch(e.target.value)}
                  placeholder="Search student name or class..."
                  className="h-9 pl-9 text-xs"
                />
              </div>
              <div className="flex flex-wrap gap-1">
                <button
                  type="button"
                  onClick={() => setLedgerClassFilter('ALL')}
                  className={`rounded-lg px-2 py-1 text-[11px] font-bold cursor-pointer ${
                    ledgerClassFilter === 'ALL'
                      ? 'bg-[#18294a] text-[#fffdf8]'
                      : 'bg-[#efe9db] text-[#4e5a70] hover:bg-[#e5dcc9] dark:bg-[#1c2a45] dark:text-[#a8b3c7]'
                  }`}
                >
                  All
                </button>
                {classes.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setLedgerClassFilter(c.id)}
                    className={`rounded-lg px-2 py-1 text-[11px] font-bold cursor-pointer ${
                      ledgerClassFilter === c.id
                        ? 'bg-[#18294a] text-[#fffdf8]'
                        : 'bg-[#efe9db] text-[#4e5a70] hover:bg-[#e5dcc9] dark:bg-[#1c2a45] dark:text-[#a8b3c7]'
                    }`}
                  >
                    {c.short_code}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 divide-y divide-[#ddd4c2] overflow-y-auto dark:divide-[#2a3a59]">
              {ledgerStudentsFiltered.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400">
                  No students match your filters.
                </div>
              ) : (
                ledgerStudentsFiltered.map((s) => {
                  const bal = studentBalanceMap.get(s.id)?.balance || 0;
                  const adv = studentAdvanceMap.get(s.id)?.available || 0;
                  const active = s.id === ledgerStudentId;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setLedgerStudentId(s.id)}
                      className={`flex w-full items-center justify-between gap-2 px-4 py-3 text-left transition cursor-pointer ${
                        active
                          ? 'bg-[#fae6e1]/60 ring-1 ring-inset ring-[#b84a32]/50 dark:bg-[#3b1812]/60 dark:ring-[#c8563d]/50'
                          : 'hover:bg-[#fbf8f1] dark:hover:bg-[#1c2a45]/60'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-[#18294a] dark:text-[#f4efe4]">
                          {s.full_name}
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#4e5a70] dark:text-[#a8b3c7]">
                          <span>{s.class_name}</span>
                          {s.discount_type !== 'None' && s.discount_value > 0 && (
                            <span className="rounded bg-amber-100 px-1.5 py-0.2 text-[10px] font-bold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                              {s.discount_type === 'Percentage' ? `${s.discount_value}%` : `Rs.${s.discount_value}`}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1 text-right">
                        {bal > 0 ? (
                          <Badge variant="destructive" className="text-[10px]">
                            {formatNPR(bal, currency)}
                          </Badge>
                        ) : adv > 0 ? (
                          <span className="rounded-full bg-teal-100 px-2 py-0.5 text-[10px] font-bold text-teal-800 dark:bg-teal-950 dark:text-teal-300">
                            Adv {formatNPR(adv, currency)}
                          </span>
                        ) : (
                          <Badge variant="success" className="text-[10px]">
                            Settled
                          </Badge>
                        )}
                        {bal > 0 && adv > 0 && (
                          <span className="text-[10px] font-bold text-teal-600">
                            +{formatNPR(adv, currency)} Adv
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </Card>

          {/* Right Pane: Student Ledger Statement + Payment Actions Rail */}
          <div className="space-y-4 lg:col-span-8">
            {activeLedgerStudent ? (
              <Card className="p-5 sm:p-6">
                {/* Ledger Title Row */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#ddd4c2] pb-4 dark:border-[#2a3a59]">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display text-lg font-semibold text-[#18294a] dark:text-[#f4efe4] sm:text-xl">
                        Student Ledger — {activeLedgerStudent.full_name}
                      </h2>
                      <Badge>{activeLedgerStudent.class_name}</Badge>
                      {activeLedgerStudent.discount_type !== 'None' && activeLedgerStudent.discount_value > 0 && (
                        <Badge variant="warning">
                          <Award className="mr-1 h-3 w-3" />
                          {activeLedgerStudent.discount_type === 'Percentage'
                            ? `${activeLedgerStudent.discount_value}%`
                            : formatNPR(activeLedgerStudent.discount_value, currency)}{' '}
                          • {activeLedgerStudent.scholarship_name || 'Scholarship'}
                        </Badge>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Guardian: {activeLedgerStudent.guardian_name} • Contact: {activeLedgerStudent.contact_number}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        exportToCsv(
                          `ledger-${activeLedgerStudent.student_code}.csv`,
                          ['Date (BS)', 'Reference', 'Description', 'Gross', 'Discount', 'Billed (Dr)', 'Paid (Cr)', 'Balance'],
                          ledgerEntries.map((e) => [
                            adToBs(e.dateAd).formatted,
                            e.ref,
                            e.particulars,
                            e.gross,
                            e.discount,
                            e.debit,
                            e.credit,
                            e.balance,
                          ])
                        );
                      }}
                    >
                      <Download className="h-3.5 w-3.5" /> CSV
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setPrintMode('ledger');
                        setLedgerPrintOpen(true);
                      }}
                    >
                      <Printer className="h-3.5 w-3.5" /> Print
                    </Button>
                  </div>
                </div>

                {/* Lokta Summary Cards + Payment Actions Rail */}
                <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-12">
                  <div className="space-y-3 xl:col-span-8">
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <div className="rounded-xl border border-[#ddd4c2] bg-[#fbf8f1] p-3.5 dark:border-[#2a3a59] dark:bg-[#101a2e]">
                        <p className="text-[11px] font-bold text-[#4e5a70] dark:text-[#a8b3c7]">Total Billed</p>
                        <p className="mt-1 text-lg font-bold tabular-nums text-[#18294a] dark:text-[#f4efe4]">
                          {formatNPR(ledgerTotals.dr, currency)}
                        </p>
                      </div>
                      <div className="rounded-xl border border-[#b7dfc9] bg-[#eef7f2] p-3.5 dark:border-[#1f5c44] dark:bg-[#102b20]">
                        <p className="text-[11px] font-bold text-[#185c45] dark:text-[#6ee7b7]">Total Paid</p>
                        <p className="mt-1 text-lg font-bold tabular-nums text-[#1f7a5c] dark:text-[#6ee7b7]">
                          {formatNPR(ledgerTotals.cr, currency)}
                        </p>
                      </div>
                      <div className="rounded-xl border border-[#b2deda] bg-[#ebf7f6] p-3.5 dark:border-[#1c5e58] dark:bg-[#0e2d2b]">
                        <p className="text-[11px] font-bold text-[#0d5d56] dark:text-[#5eead4]">Advance Credit</p>
                        <p className="mt-1 text-lg font-bold tabular-nums text-[#0f766e] dark:text-[#5eead4]">
                          {formatNPR(activeStudentAdvance.available, currency)}
                        </p>
                      </div>
                      <div className="rounded-xl border border-[#e8beb5] bg-[#fcf0ed] p-3.5 dark:border-[#6e291d] dark:bg-[#2f1410]">
                        <p className="text-[11px] font-bold text-[#942e1b] dark:text-[#fca5a5]">Outstanding</p>
                        <p className="mt-1 text-lg font-bold tabular-nums text-[#b84a32] dark:text-[#fca5a5]">
                          {formatNPR(ledgerTotals.unpaidDues, currency)}
                        </p>
                      </div>
                    </div>

                    <SettlementBar
                      gross={ledgerTotals.dr + ledgerTotals.disc}
                      discount={ledgerTotals.disc}
                      paidCash={Math.max(
                        0,
                        ledgerTotals.dr -
                          ledgerTotals.unpaidDues -
                          studentInvoices.reduce((s, i) => s + i.advance_applied, 0)
                      )}
                      advanceApplied={studentInvoices.reduce((s, i) => s + i.advance_applied, 0)}
                      balanceDue={ledgerTotals.unpaidDues}
                      advanceCreditHeld={activeStudentAdvance.available}
                    />
                  </div>

                  {/* Payment Actions Rail */}
                  <div className="rounded-xl border border-[#ddd4c2] bg-[#fbf8f1] p-3.5 dark:border-[#2a3a59] dark:bg-[#101a2e] xl:col-span-4">
                    <p className="mb-2 text-xs font-bold text-[#18294a] dark:text-[#f4efe4]">Payment Actions</p>
                    <div className="space-y-2">
                      <Button
                        size="sm"
                        className="w-full"
                        disabled={!oldestUnpaidInvoice}
                        onClick={() => {
                          if (!oldestUnpaidInvoice) return;
                          setPayInvoice(oldestUnpaidInvoice);
                          setPayAmount(oldestUnpaidInvoice.balance_amount);
                          setPayExtraDiscount(0);
                          setPayDiscountNote('');
                          setPayAdvanceUse(0);
                          setPayDate(getTodayAD());
                        }}
                      >
                        <Wallet className="h-3.5 w-3.5" />
                        {oldestUnpaidInvoice ? 'Record Payment' : 'All Bills Settled'}
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        className="w-full"
                        onClick={() => openSingleBillModal(activeLedgerStudent.id, true)}
                      >
                        <Award className="h-3.5 w-3.5" />
                        Create Bill / Scholarship
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="w-full"
                        onClick={() => openAdvanceModal(activeLedgerStudent.id)}
                      >
                        <Coins className="h-3.5 w-3.5 text-[#0f766e]" />
                        Add Advance
                      </Button>
                    </div>
                  </div>
                </div>

                {/* Transactions | Summary Sub-Tabs */}
                <div className="mt-5 flex items-center justify-between border-b border-[#ddd4c2] dark:border-[#2a3a59]">
                  <div className="flex gap-4">
                    <button
                      type="button"
                      onClick={() => setLedgerSubTab('transactions')}
                      className={`border-b-2 pb-2.5 text-xs font-bold transition cursor-pointer ${
                        ledgerSubTab === 'transactions'
                          ? 'border-[#b84a32] text-[#b84a32] dark:text-[#fca5a5]'
                          : 'border-transparent text-[#4e5a70] hover:text-[#18294a] dark:text-[#a8b3c7]'
                      }`}
                    >
                      Transactions ({ledgerEntries.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setLedgerSubTab('summary')}
                      className={`border-b-2 pb-2.5 text-xs font-bold transition cursor-pointer ${
                        ledgerSubTab === 'summary'
                          ? 'border-[#b84a32] text-[#b84a32] dark:text-[#fca5a5]'
                          : 'border-transparent text-[#4e5a70] hover:text-[#18294a] dark:text-[#a8b3c7]'
                      }`}
                    >
                      Summary
                    </button>
                  </div>
                  {ledgerSubTab === 'transactions' && (
                    <div className="pb-2">
                      <TableColumnToggle {...ledgerTable} />
                    </div>
                  )}
                </div>

                {ledgerSubTab === 'summary' ? (
                  <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="rounded-xl border border-slate-200 p-4 text-xs space-y-2 dark:border-slate-800">
                      <p className="font-extrabold uppercase text-slate-500">Billing &amp; Scholarship Summary</p>
                      <div className="flex justify-between"><span>Invoices Issued:</span><strong>{studentInvoices.length}</strong></div>
                      <div className="flex justify-between"><span>Scholarships / Discounts Granted:</span><strong className="text-amber-600">{formatNPR(ledgerTotals.disc, currency)}</strong></div>
                      <div className="flex justify-between"><span>Net Billed Total:</span><strong>{formatNPR(ledgerTotals.dr, currency)}</strong></div>
                      <div className="flex justify-between"><span>Unpaid Invoice Dues:</span><strong className="text-rose-600">{formatNPR(ledgerTotals.unpaidDues, currency)}</strong></div>
                    </div>
                    <div className="rounded-xl border border-slate-200 p-4 text-xs space-y-2 dark:border-slate-800">
                      <p className="font-extrabold uppercase text-slate-500">Payments &amp; Advance Summary</p>
                      <div className="flex justify-between"><span>Receipts Recorded:</span><strong>{studentPayments.length}</strong></div>
                      <div className="flex justify-between"><span>Total Advance Deposited:</span><strong className="text-teal-600">{formatNPR(activeStudentAdvance.deposited, currency)}</strong></div>
                      <div className="flex justify-between"><span>Advance Applied to Bills:</span><strong>{formatNPR(activeStudentAdvance.applied, currency)}</strong></div>
                      <div className="flex justify-between"><span>Remaining Advance Credit:</span><strong className="text-teal-700">{formatNPR(activeStudentAdvance.available, currency)}</strong></div>
                    </div>
                  </div>
                ) : (
                  <div className="mt-3 overflow-x-auto rounded-xl border border-[#ddd4c2] dark:border-[#2a3a59]">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-[#ddd4c2] bg-[#efe9db] text-xs font-bold uppercase text-[#18294a] dark:border-[#2a3a59] dark:bg-[#1c2a45] dark:text-[#e6dfd1]">
                          {ledgerTable.isVisible('date') && <th className={ledgerTable.cellPadClass}>Date (BS)</th>}
                          {ledgerTable.isVisible('type') && <th className={ledgerTable.cellPadClass}>Type</th>}
                          {ledgerTable.isVisible('ref') && <th className={ledgerTable.cellPadClass}>Ref / ID</th>}
                          {ledgerTable.isVisible('particulars') && <th className={ledgerTable.cellPadClass}>Description</th>}
                          {ledgerTable.isVisible('gross') && <th className={`${ledgerTable.cellPadClass} text-right`}>Gross</th>}
                          {ledgerTable.isVisible('discount') && <th className={`${ledgerTable.cellPadClass} text-right`}>Discount</th>}
                          {ledgerTable.isVisible('debit') && <th className={`${ledgerTable.cellPadClass} text-right`}>Billed (Dr)</th>}
                          {ledgerTable.isVisible('credit') && <th className={`${ledgerTable.cellPadClass} text-right`}>Paid (Cr)</th>}
                          {ledgerTable.isVisible('balance') && <th className={`${ledgerTable.cellPadClass} text-right`}>Balance</th>}
                          {ledgerTable.isVisible('actions') && <th className={`${ledgerTable.cellPadClass} text-right`}>Actions</th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {ledgerEntries.length === 0 ? (
                          <tr>
                            <td colSpan={Math.max(1, ledgerTable.visibleCount)} className="px-4 py-12 text-center text-slate-400">
                              No ledger transactions yet for {activeLedgerStudent.full_name}. Use Payment Actions above to create a bill or add advance.
                            </td>
                          </tr>
                        ) : (
                          ledgerEntries.map((entry) => (
                            <tr key={entry.id} className="hover:bg-[#fbf8f1] dark:hover:bg-[#1c2a45]/50">
                              {ledgerTable.isVisible('date') && (
                                <td className={`${ledgerTable.cellPadClass} text-xs font-medium text-[#4e5a70] dark:text-[#a8b3c7]`}>
                                  {adToBs(entry.dateAd).readable} BS
                                </td>
                              )}
                              {ledgerTable.isVisible('type') && (
                                <td className={ledgerTable.cellPadClass}>
                                  <span
                                    className={`inline-block w-fit rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                                      entry.paymentRef?.payment_type === 'Advance'
                                        ? 'bg-[#e1f3f1] text-[#0d5d56] dark:bg-[#103835] dark:text-[#5eead4]'
                                        : entry.paymentRef
                                          ? 'bg-[#e4f3ec] text-[#185c45] dark:bg-[#133528] dark:text-[#6ee7b7]'
                                          : 'bg-[#e8edf6] text-[#18294a] dark:bg-[#1b2c4d] dark:text-[#93c5fd]'
                                    }`}
                                  >
                                    {entry.paymentRef?.payment_type === 'Advance'
                                      ? 'Advance'
                                      : entry.paymentRef
                                        ? 'Paid'
                                        : entry.invoiceRef?.status || 'Bill'}
                                  </span>
                                </td>
                              )}
                              {ledgerTable.isVisible('ref') && (
                                <td className={`${ledgerTable.cellPadClass} font-mono text-[11px] text-slate-400`}>
                                  {entry.ref}
                                </td>
                              )}
                              {ledgerTable.isVisible('particulars') && (
                                <td className={ledgerTable.cellPadClass}>
                                  <div className="font-semibold text-slate-800 dark:text-slate-100">{entry.particulars}</div>
                                  {entry.scholarshipLabel && (
                                    <div className="text-[11px] font-semibold text-amber-600">
                                      Scholarship: {entry.scholarshipLabel}
                                    </div>
                                  )}
                                  {entry.advanceApplied > 0 && (
                                    <div className="text-[11px] font-semibold text-teal-600">
                                      Adjusted from Advance: {formatNPR(entry.advanceApplied, currency)}
                                    </div>
                                  )}
                                </td>
                              )}
                              {ledgerTable.isVisible('gross') && (
                                <td className={`${ledgerTable.cellPadClass} text-right text-slate-500`}>
                                  {entry.gross > 0 ? formatNPR(entry.gross, currency) : '-'}
                                </td>
                              )}
                              {ledgerTable.isVisible('discount') && (
                                <td className={`${ledgerTable.cellPadClass} text-right text-amber-600`}>
                                  {entry.discount > 0 ? `- ${formatNPR(entry.discount, currency)}` : '-'}
                                </td>
                              )}
                              {ledgerTable.isVisible('debit') && (
                                <td className={`${ledgerTable.cellPadClass} text-right font-semibold text-slate-900 dark:text-white`}>
                                  {entry.debit > 0 ? formatNPR(entry.debit, currency) : '-'}
                                </td>
                              )}
                              {ledgerTable.isVisible('credit') && (
                                <td className={`${ledgerTable.cellPadClass} text-right font-semibold text-emerald-600`}>
                                  {entry.credit > 0 ? formatNPR(entry.credit, currency) : '-'}
                                </td>
                              )}
                              {ledgerTable.isVisible('balance') && (
                                <td className={`${ledgerTable.cellPadClass} text-right font-extrabold ${entry.balance < 0 ? 'text-teal-600' : 'text-rose-600'}`}>
                                  {entry.balance < 0
                                    ? `${formatNPR(Math.abs(entry.balance), currency)} (Adv)`
                                    : formatNPR(entry.balance, currency)}
                                </td>
                              )}
                              {ledgerTable.isVisible('actions') && (
                                <td className={`${ledgerTable.cellPadClass} text-right`}>
                                  <div className="flex items-center justify-end gap-1">
                                    {entry.paymentRef && (
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        title="View / Print Receipt"
                                        onClick={() => {
                                          setPrintMode('receipt');
                                          setPrintPayment(entry.paymentRef!);
                                        }}
                                      >
                                        <Printer className="h-3.5 w-3.5 text-[#18294a] dark:text-[#e6dfd1]" />
                                      </Button>
                                    )}
                                    {canDeleteBilling && (entry.paymentRef || entry.invoiceRef) && (
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        disabled={saving}
                                        title={entry.paymentRef ? 'Delete Receipt' : 'Delete Invoice'}
                                        onClick={() =>
                                          entry.paymentRef
                                            ? handleDeletePayment(entry.paymentRef)
                                            : entry.invoiceRef && handleDeleteInvoice(entry.invoiceRef)
                                        }
                                      >
                                        <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                                      </Button>
                                    )}
                                  </div>
                                </td>
                              )}
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>
            ) : (
              <Card className="p-10 text-center text-sm text-slate-400">
                Select a student from the left panel to view their account ledger.
              </Card>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: GENERATE BILLS (Step-Based Bulk + Single Generator — Matches Panel 4 Mockup!) */}
      {tab === 'generate' && (
        <Card className="p-5 sm:p-6">
          {/* Header + 1 Select → 2 Review → 3 Confirm Stepper */}
          <div className="flex flex-col gap-4 border-b border-slate-100 pb-4 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#18294a] dark:text-[#f4efe4]">
                Generate Monthly &amp; Custom Bills
              </h2>
              <p className="text-xs text-[#4e5a70] dark:text-[#a8b3c7]">
                Create bills for all classes or an individual student with customizable titles, exam fees, and advance auto-settlement
              </p>
            </div>

            <div className="flex items-center gap-2 text-xs font-bold">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#18294a] px-3 py-1 text-[#fffdf8]">
                <span>1</span> Select
              </span>
              <span className="h-0.5 w-5 bg-[#c5b9a2]" />
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#efe9db] px-3 py-1 text-[#18294a]">
                <span>2</span> Review
              </span>
              <span className="h-0.5 w-5 bg-[#ddd4c2]" />
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#fbf8f1] px-3 py-1 text-[#4e5a70]">
                <span>3</span> Confirm
              </span>
            </div>
          </div>

          {/* Bulk Generation | Single Bill Underline Switch */}
          <div className="mt-4 flex gap-5 border-b border-[#ddd4c2] dark:border-[#2a3a59]">
            <button
              type="button"
              onClick={() => setGenMode('bulk')}
              className={`border-b-2 pb-2.5 text-sm font-bold transition cursor-pointer ${
                genMode === 'bulk'
                  ? 'border-[#b84a32] text-[#b84a32] dark:text-[#fca5a5]'
                  : 'border-transparent text-[#4e5a70] hover:text-[#18294a] dark:text-[#a8b3c7]'
              }`}
            >
              Bulk Generation
            </button>
            <button
              type="button"
              onClick={() => setGenMode('single')}
              className={`border-b-2 pb-2.5 text-sm font-bold transition cursor-pointer ${
                genMode === 'single'
                  ? 'border-[#b84a32] text-[#b84a32] dark:text-[#fca5a5]'
                  : 'border-transparent text-[#4e5a70] hover:text-[#18294a] dark:text-[#a8b3c7]'
              }`}
            >
              Single Bill
            </button>
          </div>

          {genMode === 'bulk' ? (
            <form onSubmit={generateMonthlyInvoices} className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Left: Select Criteria */}
              <div className="space-y-4 rounded-xl border border-[#ddd4c2] bg-[#fbf8f1] p-5 dark:border-[#2a3a59] dark:bg-[#101a2e] lg:col-span-5">
                <h3 className="font-display text-sm font-semibold text-[#18294a] dark:text-[#f4efe4]">Select Criteria</h3>

                <div>
                  <label className="mb-1 block text-xs font-bold">Bill Title *</label>
                  <Input
                    required
                    value={genTitle}
                    onChange={(e) => {
                      setGenTitleEdited(true);
                      setGenTitle(e.target.value);
                    }}
                    placeholder="e.g. Monthly Fee — Baisakh 2083 BS"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold">Class</label>
                  <Select value={genClassId} onChange={(e) => setGenClassId(e.target.value)}>
                    <option value="ALL">All Classes ({students.filter((s) => s.class_id).length} students)</option>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </Select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-bold">BS Month</label>
                    <Select
                      value={genMonthBs}
                      onChange={(e) => {
                        const m = Number(e.target.value);
                        setGenMonthBs(m);
                        if (!genTitleEdited) {
                          setGenTitle(`Monthly Fee — ${getBSMonthName(m)} ${genYearBs} BS`);
                        }
                      }}
                    >
                      {BS_MONTHS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
                    </Select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold">BS Year</label>
                    <Select
                      value={genYearBs}
                      onChange={(e) => {
                        const y = Number(e.target.value);
                        setGenYearBs(y);
                        if (!genTitleEdited) {
                          setGenTitle(`Monthly Fee — ${getBSMonthName(genMonthBs)} ${y} BS`);
                        }
                      }}
                    >
                      {[2082, 2083, 2084, 2085].map((y) => <option key={y} value={y}>{y} BS</option>)}
                    </Select>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold">Due Date (BS)</label>
                  <BSDatePicker value={genDueDate} onChange={setGenDueDate} />
                </div>

                <div className="space-y-2 border-t border-slate-200 pt-3 text-xs dark:border-slate-700">
                  <p className="font-extrabold uppercase tracking-wider text-slate-500">Fee Components</p>
                  <div className="grid grid-cols-2 gap-2 font-semibold">
                    <label className="flex items-center gap-2">
                      <input type="checkbox" checked={includeTuition} onChange={(e) => setIncludeTuition(e.target.checked)} />
                      Monthly Tuition
                    </label>
                    <label className="flex items-center gap-2">
                      <input type="checkbox" checked={includeOther} onChange={(e) => setIncludeOther(e.target.checked)} />
                      Other Monthly
                    </label>
                    <label className="flex items-center gap-2">
                      <input type="checkbox" checked={includeExam} onChange={(e) => setIncludeExam(e.target.checked)} />
                      Examination Fee
                    </label>
                    <label className="flex items-center gap-2">
                      <input type="checkbox" checked={includeAdmission} onChange={(e) => setIncludeAdmission(e.target.checked)} />
                      Admission Fee
                    </label>
                  </div>

                  {includeTuition && (
                    <div className="pt-1">
                      <label className="mb-1 block font-semibold text-slate-600 dark:text-slate-300">
                        Fallback Tuition for Unconfigured Classes ({currency})
                      </label>
                      <Input
                        type="number"
                        min={0}
                        value={fallbackTuition}
                        onChange={(e) => setFallbackTuition(Number(e.target.value))}
                        placeholder="0"
                        className="h-9 text-xs"
                      />
                    </div>
                  )}

                  {includeExam && (
                    <div className="pt-1">
                      <label className="mb-1 block font-semibold text-slate-600 dark:text-slate-300">
                        Exam Fee Override ({currency}) — 0 uses class rate
                      </label>
                      <Input
                        type="number"
                        min={0}
                        value={genExamOverride}
                        onChange={(e) => setGenExamOverride(Number(e.target.value))}
                        className="h-9 text-xs"
                      />
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <div>
                      <label className="mb-1 block font-semibold text-slate-600 dark:text-slate-300">Custom Charge Title</label>
                      <Input
                        value={genCustomLabel}
                        onChange={(e) => setGenCustomLabel(e.target.value)}
                        placeholder="e.g. Tour / Books"
                        className="h-9 text-xs"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-semibold text-slate-600 dark:text-slate-300">Amount ({currency})</label>
                      <Input
                        type="number"
                        min={0}
                        value={genCustomAmount}
                        onChange={(e) => setGenCustomAmount(Number(e.target.value))}
                        className="h-9 text-xs"
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5 border-t border-slate-200 pt-3 text-xs font-semibold dark:border-slate-700">
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={genApplyDiscount} onChange={(e) => setGenApplyDiscount(e.target.checked)} />
                    Include Scholarships &amp; Discounts
                  </label>
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={genApplyAdvance} onChange={(e) => setGenApplyAdvance(e.target.checked)} />
                    Auto-apply Available Parent Advance
                  </label>
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={genSkipExisting} onChange={(e) => setGenSkipExisting(e.target.checked)} />
                    Skip students already billed for {getBSMonthName(genMonthBs)} {genYearBs}
                  </label>
                </div>

                <Button type="submit" className="w-full" disabled={saving || bulkPreview.readyCount === 0}>
                  <Zap className="h-4 w-4" />
                  {saving ? 'Generating...' : `Generate Bills (${bulkPreview.readyCount})`}
                </Button>
              </div>

              {/* Right: Class-by-Class Live Preview Table */}
              <div className="space-y-4 lg:col-span-7">
                <div className="rounded-xl border border-[#ddd4c2] bg-[#fffdf8] p-5 dark:border-[#2a3a59] dark:bg-[#152036]">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-display text-sm font-semibold text-[#18294a] dark:text-[#f4efe4]">
                      Preview ({bulkPreview.readyCount} Students Ready to Bill)
                    </h3>
                    {genSkipExisting && bulkPreview.alreadyBilledCount > 0 && (
                      <Badge variant="secondary">
                        {bulkPreview.alreadyBilledCount} already billed skipped
                      </Badge>
                    )}
                  </div>

                  <div className="overflow-x-auto rounded-xl border border-[#ddd4c2] dark:border-[#2a3a59]">
                    <table className="w-full text-left text-xs sm:text-sm">
                      <thead>
                        <tr className="border-b border-[#ddd4c2] bg-[#efe9db] text-xs font-bold text-[#18294a] dark:border-[#2a3a59] dark:bg-[#1c2a45] dark:text-[#e6dfd1]">
                          <th className="px-3.5 py-2.5">Class</th>
                          <th className="px-3.5 py-2.5 text-center">Students</th>
                          <th className="px-3.5 py-2.5 text-right">Base Fee</th>
                          <th className="px-3.5 py-2.5 text-right">Scholarship / Disc.</th>
                          <th className="px-3.5 py-2.5 text-right">Net Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#ddd4c2] dark:divide-[#2a3a59]">
                        {bulkPreview.classBreakdown.map((row) => (
                          <tr key={row.classId}>
                            <td className="px-3.5 py-2.5 font-bold text-[#18294a] dark:text-[#f4efe4]">{row.className}</td>
                            <td className="px-3.5 py-2.5 text-center font-semibold">{row.studentCount}</td>
                            <td className="px-3.5 py-2.5 text-right text-[#4e5a70] dark:text-[#a8b3c7]">
                              {formatNPR(row.grossSum, currency)}
                            </td>
                            <td className="px-3.5 py-2.5 text-right text-[#a96209] dark:text-[#fcd34d]">
                              {row.discountSum > 0 ? `- ${formatNPR(row.discountSum, currency)}` : formatNPR(0, currency)}
                            </td>
                            <td className="px-3.5 py-2.5 text-right font-bold text-[#18294a] dark:text-[#f4efe4]">
                              {formatNPR(row.netSum, currency)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="border-t-2 border-[#c5b9a2] bg-[#fbf8f1] font-bold dark:border-[#3a4e73] dark:bg-[#1c2a45]">
                          <td className="px-3.5 py-2.5">Total</td>
                          <td className="px-3.5 py-2.5 text-center">
                            {bulkPreview.classBreakdown.reduce((s, r) => s + r.studentCount, 0)}
                          </td>
                          <td className="px-3.5 py-2.5 text-right">
                            {formatNPR(bulkPreview.classBreakdown.reduce((s, r) => s + r.grossSum, 0), currency)}
                          </td>
                          <td className="px-3.5 py-2.5 text-right text-[#a96209] dark:text-[#fcd34d]">
                            {formatNPR(bulkPreview.classBreakdown.reduce((s, r) => s + r.discountSum, 0), currency)}
                          </td>
                          <td className="px-3.5 py-2.5 text-right text-[#b84a32] dark:text-[#fca5a5]">
                            {formatNPR(bulkPreview.classBreakdown.reduce((s, r) => s + r.netSum, 0), currency)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>

                  {genApplyAdvance && bulkPreview.advanceAutoAppliedTotal > 0 && (
                    <div className="mt-3 flex items-center gap-2 rounded-xl border border-teal-200 bg-teal-50/70 p-3 text-xs font-semibold text-teal-800 dark:border-teal-800 dark:bg-teal-950/40 dark:text-teal-200">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span>
                        {formatNPR(bulkPreview.advanceAutoAppliedTotal, currency)} in parent advance credit will automatically settle bills for {bulkPreview.advanceStudentsCount} student(s).
                      </span>
                    </div>
                  )}

                  {bulkPreview.missingStructureClasses.length > 0 && (
                    <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      <div>
                        Missing Monthly Tuition in Fee Structures for:{' '}
                        <strong>
                          {bulkPreview.missingStructureClasses.map((m) => `${m.name} (${m.count})`).join(', ')}
                        </strong>
                        . Enter a <strong>Fallback Tuition</strong> on the left or configure rates in the{' '}
                        <button
                          type="button"
                          onClick={() => setTab('structures')}
                          className="font-extrabold underline cursor-pointer"
                        >
                          Fee Structures
                        </button>{' '}
                        tab.
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </form>
          ) : (
            /* Single Student Custom Bill Form */
            <form onSubmit={createSingleBill} className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-7">
                <div>
                  <label className="mb-1 block text-xs font-bold">Student *</label>
                  <Select required value={sbStudentId} onChange={(e) => handleSingleBillStudentChange(e.target.value)}>
                    <option value="">-- Choose Student --</option>
                    {students.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.full_name} ({s.class_name}) — {s.student_code}
                      </option>
                    ))}
                  </Select>
                </div>

                <div>
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-bold">Customizable Invoice Title *</label>
                    <div className="flex flex-wrap gap-1">
                      {(
                        [
                          ['monthly', 'Monthly'],
                          ['exam', 'Exam Fee'],
                          ['admission', 'Admission'],
                          ['books', 'Books & Uniform'],
                          ['transport', 'Transport'],
                        ] as const
                      ).map(([key, label]) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => applySingleBillPreset(key)}
                          className="rounded-md border border-[#c5b9a2] bg-[#efe9db] px-2 py-0.5 text-[10px] font-bold text-[#18294a] transition hover:border-[#b84a32] hover:text-[#b84a32] dark:border-[#3a4e73] dark:bg-[#1c2a45] dark:text-[#f4efe4] cursor-pointer"
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <Input
                    required
                    value={sbTitle}
                    onChange={(e) => setSbTitle(e.target.value)}
                    placeholder="e.g. First Term Exam Fee, Books & Uniform, Monthly Fee"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-bold">BS Month</label>
                    <Select value={sbMonthBs} onChange={(e) => setSbMonthBs(Number(e.target.value))}>
                      {BS_MONTHS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
                    </Select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold">BS Year</label>
                    <Select value={sbYearBs} onChange={(e) => setSbYearBs(Number(e.target.value))}>
                      {[2082, 2083, 2084, 2085].map((y) => <option key={y} value={y}>{y} BS</option>)}
                    </Select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold">Due Date (BS)</label>
                    <BSDatePicker value={sbDueDate} onChange={setSbDueDate} />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div>
                    <label className="mb-1 block text-xs font-bold">Tuition ({currency})</label>
                    <Input type="number" min={0} value={sbTuition} onChange={(e) => setSbTuition(Number(e.target.value))} />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold">Admission ({currency})</label>
                    <Input type="number" min={0} value={sbAdmission} onChange={(e) => setSbAdmission(Number(e.target.value))} />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold">Exam Fee ({currency})</label>
                    <Input type="number" min={0} value={sbExam} onChange={(e) => setSbExam(Number(e.target.value))} />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold">Other ({currency})</label>
                    <Input type="number" min={0} value={sbOther} onChange={(e) => setSbOther(Number(e.target.value))} />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 rounded-xl border border-[#ddd4c2] bg-[#fbf8f1] p-3.5 dark:border-[#2a3a59] dark:bg-[#101a2e]">
                  <div>
                    <label className="mb-1 block text-xs font-bold">Custom Charge Title</label>
                    <Input
                      value={sbCustomLabel}
                      onChange={(e) => setSbCustomLabel(e.target.value)}
                      placeholder="e.g. Books / Bus / Uniform"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold">Custom Amount ({currency})</label>
                    <Input
                      type="number"
                      min={0}
                      value={sbCustomAmount}
                      onChange={(e) => setSbCustomAmount(Number(e.target.value))}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 rounded-xl border border-amber-200 bg-amber-50/40 p-3.5 dark:border-amber-900/50 dark:bg-amber-950/20">
                  <div>
                    <label className="mb-1 block text-xs font-bold">Scholarship / Discount ({currency})</label>
                    <Input type="number" min={0} value={sbDiscount} onChange={(e) => setSbDiscount(Number(e.target.value))} />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold">Discount Label</label>
                    <Input value={sbScholarshipLabel} onChange={(e) => setSbScholarshipLabel(e.target.value)} placeholder="e.g. Merit 25%" />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold">Remarks</label>
                  <Input value={sbRemarks} onChange={(e) => setSbRemarks(e.target.value)} placeholder="Optional note" />
                </div>
              </div>

              {/* Right: Single Bill Live Preview */}
              <div className="lg:col-span-5">
                {(() => {
                  const sbGross = sbTuition + sbAdmission + sbExam + sbOther + sbCustomAmount;
                  const sbNet = Math.max(0, sbGross - sbDiscount);
                  const sbAvailAdv = sbStudentId ? studentAdvanceMap.get(sbStudentId)?.available || 0 : 0;
                  const sbWillApply = sbApplyAdvance ? Math.min(sbAvailAdv, sbNet) : 0;
                  const sbDueAfterAdv = Math.max(0, sbNet - sbWillApply);
                  const selStu = students.find((s) => s.id === sbStudentId);
                  return (
                    <div className="space-y-4 rounded-xl border border-[#ddd4c2] bg-[#fbf8f1] p-5 dark:border-[#2a3a59] dark:bg-[#101a2e]">
                      <h3 className="font-display text-sm font-semibold text-[#18294a] dark:text-[#f4efe4]">Single Bill Preview</h3>
                      <div className="space-y-2 rounded-xl border border-[#ddd4c2] bg-[#fffdf8] p-4 text-xs dark:border-[#2a3a59] dark:bg-[#152036]">
                        <div className="font-bold text-sm text-[#18294a] dark:text-[#f4efe4]">{sbTitle || 'Custom Bill'}</div>
                        <div className="text-[#4e5a70] dark:text-[#a8b3c7]">
                          {selStu ? `${selStu.full_name} (${selStu.class_name})` : 'Select a student'} • {getBSMonthName(sbMonthBs)} {sbYearBs} BS
                        </div>
                        <div className="space-y-1.5 border-t border-[#ddd4c2] pt-2 dark:border-[#2a3a59]">
                          <div className="flex justify-between"><span>Gross Charges:</span><strong>{formatNPR(sbGross, currency)}</strong></div>
                          <div className="flex justify-between text-[#a96209] dark:text-[#fcd34d]"><span>Scholarship / Discount:</span><strong>- {formatNPR(sbDiscount, currency)}</strong></div>
                          <div className="flex justify-between border-t border-[#ddd4c2] pt-1.5 text-sm font-bold text-[#b84a32] dark:border-[#2a3a59] dark:text-[#fca5a5]">
                            <span>Net Billable Amount:</span>
                            <span>{formatNPR(sbNet, currency)}</span>
                          </div>
                        </div>
                      </div>
                      <SettlementBar
                        gross={sbGross}
                        discount={sbDiscount}
                        paidCash={0}
                        advanceApplied={sbWillApply}
                        balanceDue={sbDueAfterAdv}
                        advanceCreditHeld={sbAvailAdv}
                      />

                      {sbAvailAdv > 0 && (
                        <div className="space-y-1.5 rounded-xl border border-teal-200 bg-teal-50/70 p-3 text-xs dark:border-teal-900/50 dark:bg-teal-950/30">
                          <label className="flex items-center justify-between gap-2 font-semibold text-teal-800 dark:text-teal-200">
                            <span className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                checked={sbApplyAdvance}
                                onChange={(e) => setSbApplyAdvance(e.target.checked)}
                              />
                              Auto-apply advance ({formatNPR(sbAvailAdv, currency)})
                            </span>
                            <span>-{formatNPR(sbWillApply, currency)}</span>
                          </label>
                          <div className="flex justify-between font-bold text-slate-700 dark:text-slate-200">
                            <span>Remaining Due:</span>
                            <span>{formatNPR(sbDueAfterAdv, currency)}</span>
                          </div>
                        </div>
                      )}

                      <Button type="submit" className="w-full" disabled={saving || sbGross <= 0 || !sbStudentId}>
                        <FilePlus2 className="h-4 w-4" />
                        {saving ? 'Creating...' : 'Create Student Bill'}
                      </Button>
                    </div>
                  );
                })()}
              </div>
            </form>
          )}
        </Card>
      )}

      {/* TAB 3: INVOICES */}
      {tab === 'invoices' && (
        <div className="space-y-4">
          <Card className="grid grid-cols-1 gap-3 p-4 md:grid-cols-4">
            <div className="relative md:col-span-2">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={invSearch}
                onChange={(e) => setInvSearch(e.target.value)}
                placeholder="Search bill title, student name or invoice #..."
                className="pl-9"
              />
            </div>
            <Select value={invClassFilter} onChange={(e) => setInvClassFilter(e.target.value)}>
              <option value="ALL">All Classes</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </Select>
            <Select value={invStatusFilter} onChange={(e) => setInvStatusFilter(e.target.value)}>
              <option value="ALL">All Status</option>
              <option value="Unpaid">Unpaid</option>
              <option value="Partial">Partial</option>
              <option value="Paid">Paid</option>
            </Select>
          </Card>

          <Card className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#ddd4c2] px-4 py-2.5 dark:border-[#2a3a59]">
              <span className="text-xs font-semibold text-[#4e5a70] dark:text-[#a8b3c7]">
                {filteredInvoices.length} invoice{filteredInvoices.length === 1 ? '' : 's'}
              </span>
              <TableColumnToggle {...invoiceTable} />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[#ddd4c2] bg-[#efe9db] text-xs font-bold uppercase text-[#18294a] dark:border-[#2a3a59] dark:bg-[#1c2a45] dark:text-[#e6dfd1]">
                    {invoiceTable.isVisible('invoice_number') && <th className={invoiceTable.cellPadClass}>Invoice ID</th>}
                    {invoiceTable.isVisible('student') && <th className={invoiceTable.cellPadClass}>Student</th>}
                    {invoiceTable.isVisible('title') && <th className={invoiceTable.cellPadClass}>Bill Title</th>}
                    {invoiceTable.isVisible('month') && <th className={invoiceTable.cellPadClass}>BS Month</th>}
                    {invoiceTable.isVisible('discount') && <th className={`${invoiceTable.cellPadClass} text-right`}>Discount</th>}
                    {invoiceTable.isVisible('total') && <th className={`${invoiceTable.cellPadClass} text-right`}>Net Total</th>}
                    {invoiceTable.isVisible('paid') && <th className={`${invoiceTable.cellPadClass} text-right`}>Paid</th>}
                    {invoiceTable.isVisible('balance') && <th className={`${invoiceTable.cellPadClass} text-right`}>Balance</th>}
                    {invoiceTable.isVisible('status') && <th className={invoiceTable.cellPadClass}>Status</th>}
                    {invoiceTable.isVisible('actions') && <th className={`${invoiceTable.cellPadClass} text-right`}>Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ddd4c2] dark:divide-[#2a3a59]">
                  {filteredInvoices.length === 0 ? (
                    <tr>
                      <td colSpan={Math.max(1, invoiceTable.visibleCount)} className="px-4 py-10 text-center text-[#4e5a70] dark:text-[#a8b3c7]">
                        No fee invoices found.
                      </td>
                    </tr>
                  ) : (
                    filteredInvoices.map((inv) => (
                      <tr key={inv.id} className="hover:bg-[#fbf8f1] dark:hover:bg-[#1c2a45]/50">
                        {invoiceTable.isVisible('invoice_number') && (
                          <td className={`${invoiceTable.cellPadClass} font-mono text-[11px] text-[#5b677e] dark:text-[#a8b3c7]`}>
                            {inv.invoice_number}
                          </td>
                        )}
                        {invoiceTable.isVisible('student') && (
                          <td className={invoiceTable.cellPadClass}>
                            <div className="font-bold text-[#18294a] dark:text-[#f4efe4]">{inv.student_name}</div>
                            <div className="text-xs text-[#4e5a70] dark:text-[#a8b3c7]">{inv.class_name}</div>
                          </td>
                        )}
                        {invoiceTable.isVisible('title') && (
                          <td className={invoiceTable.cellPadClass}>
                            <div className="font-medium text-slate-800 dark:text-slate-200">
                              {inv.invoice_title || `${getBSMonthName(inv.billing_month_bs)} ${inv.billing_year_bs} BS Fee`}
                            </div>
                            {inv.custom_charge_amount > 0 && inv.custom_charge_label && (
                              <div className="text-[11px] text-slate-500">
                                +{inv.custom_charge_label}: {formatNPR(inv.custom_charge_amount, currency)}
                              </div>
                            )}
                          </td>
                        )}
                        {invoiceTable.isVisible('month') && (
                          <td className={invoiceTable.cellPadClass}>{getBSMonthName(inv.billing_month_bs)} {inv.billing_year_bs}</td>
                        )}
                        {invoiceTable.isVisible('discount') && (
                          <td className={`${invoiceTable.cellPadClass} text-right`}>
                            {inv.discount_amount > 0 ? (
                              <div>
                                <span className="font-semibold text-amber-600">- {formatNPR(inv.discount_amount, currency)}</span>
                                {inv.scholarship_label && (
                                  <div className="text-[10px] text-slate-500">{inv.scholarship_label}</div>
                                )}
                              </div>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>
                        )}
                        {invoiceTable.isVisible('total') && (
                          <td className={`${invoiceTable.cellPadClass} text-right font-semibold`}>{formatNPR(inv.total_amount, currency)}</td>
                        )}
                        {invoiceTable.isVisible('paid') && (
                          <td className={`${invoiceTable.cellPadClass} text-right text-emerald-600`}>
                            <div>{formatNPR(inv.paid_amount, currency)}</div>
                            {inv.advance_applied > 0 && (
                              <div className="text-[10px] font-semibold text-teal-600">
                                incl. Adv {formatNPR(inv.advance_applied, currency)}
                              </div>
                            )}
                          </td>
                        )}
                        {invoiceTable.isVisible('balance') && (
                          <td className={`${invoiceTable.cellPadClass} text-right font-bold text-rose-600`}>{formatNPR(inv.balance_amount, currency)}</td>
                        )}
                        {invoiceTable.isVisible('status') && (
                          <td className={invoiceTable.cellPadClass}>
                            <Badge variant={inv.status === 'Paid' ? 'success' : inv.status === 'Partial' ? 'warning' : 'destructive'}>
                              {inv.status}
                            </Badge>
                          </td>
                        )}
                        {invoiceTable.isVisible('actions') && (
                          <td className={`${invoiceTable.cellPadClass} text-right`}>
                            <div className="flex justify-end gap-1.5">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  setLedgerStudentId(inv.student_id);
                                  setTab('ledger');
                                }}
                              >
                                Ledger
                              </Button>
                              {inv.balance_amount > 0 && (
                                <Button
                                  size="sm"
                                  onClick={() => {
                                    setPayInvoice(inv);
                                    setPayAmount(inv.balance_amount);
                                    setPayExtraDiscount(0);
                                    setPayDiscountNote('');
                                    setPayAdvanceUse(0);
                                    setPayDate(getTodayAD());
                                  }}
                                >
                                  Collect
                                </Button>
                              )}
                              {canDeleteBilling && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  disabled={saving}
                                  title="Delete Invoice"
                                  onClick={() => handleDeleteInvoice(inv)}
                                >
                                  <Trash2 className="h-4 w-4 text-rose-500" />
                                </Button>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {/* TAB 4: PAYMENT RECEIPTS */}
      {tab === 'payments' && (
        <div className="space-y-4">
          <Card className="p-4">
            <div className="relative max-w-md">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={paySearch}
                onChange={(e) => setPaySearch(e.target.value)}
                placeholder="Search student name or receipt #..."
                className="pl-9"
              />
            </div>
          </Card>

          <Card className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#ddd4c2] px-4 py-2.5 dark:border-[#2a3a59]">
              <span className="text-xs font-semibold text-[#4e5a70] dark:text-[#a8b3c7]">
                {filteredPayments.length} receipt{filteredPayments.length === 1 ? '' : 's'}
              </span>
              <TableColumnToggle {...receiptTable} />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[#ddd4c2] bg-[#efe9db] text-xs font-bold uppercase text-[#18294a] dark:border-[#2a3a59] dark:bg-[#1c2a45] dark:text-[#e6dfd1]">
                    {receiptTable.isVisible('receipt_number') && <th className={receiptTable.cellPadClass}>Receipt ID</th>}
                    {receiptTable.isVisible('date') && <th className={receiptTable.cellPadClass}>Date (BS)</th>}
                    {receiptTable.isVisible('type') && <th className={receiptTable.cellPadClass}>Type</th>}
                    {receiptTable.isVisible('student') && <th className={receiptTable.cellPadClass}>Student</th>}
                    {receiptTable.isVisible('invoice_number') && <th className={receiptTable.cellPadClass}>Invoice ID</th>}
                    {receiptTable.isVisible('method') && <th className={receiptTable.cellPadClass}>Payment Mode</th>}
                    {receiptTable.isVisible('amount') && <th className={`${receiptTable.cellPadClass} text-right`}>Amount Paid</th>}
                    {receiptTable.isVisible('actions') && <th className={`${receiptTable.cellPadClass} text-right`}>Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ddd4c2] dark:divide-[#2a3a59]">
                  {filteredPayments.length === 0 ? (
                    <tr><td colSpan={Math.max(1, receiptTable.visibleCount)} className="px-4 py-10 text-center text-[#4e5a70] dark:text-[#a8b3c7]">No payments recorded yet.</td></tr>
                  ) : (
                    filteredPayments.map((p) => (
                      <tr key={p.id} className="hover:bg-[#fbf8f1] dark:hover:bg-[#1c2a45]/50">
                        {receiptTable.isVisible('receipt_number') && (
                          <td className={`${receiptTable.cellPadClass} font-mono text-[11px] text-[#5b677e] dark:text-[#a8b3c7]`}>{p.receipt_number}</td>
                        )}
                        {receiptTable.isVisible('date') && (
                          <td className={receiptTable.cellPadClass}>{adToBs(p.payment_date).readable} BS</td>
                        )}
                        {receiptTable.isVisible('type') && (
                          <td className={receiptTable.cellPadClass}>
                            <span
                              className={`inline-block rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                                p.payment_type === 'Advance'
                                  ? 'bg-[#e1f3f1] text-[#0d5d56] dark:bg-[#103835] dark:text-[#5eead4]'
                                  : 'bg-[#e8edf6] text-[#18294a] dark:bg-[#1b2c4d] dark:text-[#93c5fd]'
                              }`}
                            >
                              {p.payment_type}
                            </span>
                          </td>
                        )}
                        {receiptTable.isVisible('student') && (
                          <td className={receiptTable.cellPadClass}>
                            <div className="font-bold text-[#18294a] dark:text-[#f4efe4]">{p.student_name}</div>
                          </td>
                        )}
                        {receiptTable.isVisible('invoice_number') && (
                          <td className={`${receiptTable.cellPadClass} font-mono text-[11px] text-[#5b677e] dark:text-[#a8b3c7]`}>
                            {p.payment_type === 'Advance' ? 'Advance Deposit' : p.invoice_number}
                          </td>
                        )}
                        {receiptTable.isVisible('method') && (
                          <td className={receiptTable.cellPadClass}>{p.payment_method}</td>
                        )}
                        {receiptTable.isVisible('amount') && (
                          <td className={`${receiptTable.cellPadClass} text-right font-bold text-emerald-600`}>{formatNPR(p.amount_paid, currency)}</td>
                        )}
                        {receiptTable.isVisible('actions') && (
                          <td className={`${receiptTable.cellPadClass} text-right`}>
                            <div className="flex justify-end gap-1.5">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  setLedgerStudentId(p.student_id);
                                  setTab('ledger');
                                }}
                              >
                                Ledger
                              </Button>
                              <Button
                                variant="soft"
                                size="sm"
                                onClick={() => {
                                  setPrintMode('receipt');
                                  setPrintPayment(p);
                                }}
                              >
                                <Printer className="h-3.5 w-3.5" /> Preview Receipt
                              </Button>
                              {canDeleteBilling && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  disabled={saving}
                                  title="Delete Receipt"
                                  onClick={() => handleDeletePayment(p)}
                                >
                                  <Trash2 className="h-4 w-4 text-rose-500" />
                                </Button>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {/* TAB 5: FEE STRUCTURES */}
      {tab === 'structures' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {classes.map((c) => {
            const st = getStructureForClass(c.id);
            return (
              <Card key={c.id}>
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-[#18294a] dark:text-[#f4efe4]">{c.name}</CardTitle>
                    <div className="flex items-center gap-1.5">
                      {Number(st.monthly_tuition_fee || 0) <= 0 && (
                        <Badge variant="warning">Not Configured</Badge>
                      )}
                      <Badge>{c.short_code}</Badge>
                    </div>
                  </div>
                  <CardDescription>Default monthly, admission &amp; exam fee rates for {currentSession?.name || 'current session'}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-xs font-bold">Monthly Tuition ({currency})</label>
                      <Input
                        type="number"
                        min={0}
                        disabled={!canEditStructures}
                        value={st.monthly_tuition_fee}
                        onChange={(e) => updateStructureField(c.id, 'monthly_tuition_fee', Number(e.target.value))}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold">Admission Fee ({currency})</label>
                      <Input
                        type="number"
                        min={0}
                        disabled={!canEditStructures}
                        value={st.admission_fee}
                        onChange={(e) => updateStructureField(c.id, 'admission_fee', Number(e.target.value))}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold">Other Monthly Charges ({currency})</label>
                      <Input
                        type="number"
                        min={0}
                        disabled={!canEditStructures}
                        value={st.other_charges}
                        onChange={(e) => updateStructureField(c.id, 'other_charges', Number(e.target.value))}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold">Examination Fee ({currency})</label>
                      <Input
                        type="number"
                        min={0}
                        disabled={!canEditStructures}
                        value={st.examination_fee}
                        onChange={(e) => updateStructureField(c.id, 'examination_fee', Number(e.target.value))}
                      />
                    </div>
                  </div>
                  {canEditStructures && (
                    <div className="flex justify-end">
                      <Button size="sm" onClick={() => saveStructure(c.id)} disabled={saving}>
                        <Save className="h-4 w-4" /> Save Structure
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Quick Single Bill Modal (from Student Ledger action button) */}
      <Dialog
        open={singleOpen}
        onOpenChange={setSingleOpen}
        title="Create Student Fee Bill"
        description="Customize bill title, fee components (Tuition, Admission, Exam, Custom), scholarships, and advance settlement."
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={createSingleBill} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-bold">Student *</label>
            <Select required value={sbStudentId} onChange={(e) => handleSingleBillStudentChange(e.target.value)}>
              <option value="">-- Choose Student --</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.full_name} ({s.class_name})
                </option>
              ))}
            </Select>
          </div>

          <div>
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-bold">Invoice Title *</label>
              <div className="flex flex-wrap gap-1">
                {(
                  [
                    ['monthly', 'Monthly'],
                    ['exam', 'Exam Fee'],
                    ['admission', 'Admission'],
                    ['books', 'Books & Uniform'],
                    ['transport', 'Transport'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => applySingleBillPreset(key)}
                    className="rounded-md border border-[#c5b9a2] bg-[#efe9db] px-2 py-0.5 text-[10px] font-bold text-[#18294a] hover:border-[#b84a32] hover:text-[#b84a32] dark:border-[#3a4e73] dark:bg-[#1c2a45] dark:text-[#f4efe4] cursor-pointer"
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <Input required value={sbTitle} onChange={(e) => setSbTitle(e.target.value)} />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold">BS Month</label>
              <Select value={sbMonthBs} onChange={(e) => setSbMonthBs(Number(e.target.value))}>
                {BS_MONTHS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">BS Year</label>
              <Select value={sbYearBs} onChange={(e) => setSbYearBs(Number(e.target.value))}>
                {[2082, 2083, 2084, 2085].map((y) => <option key={y} value={y}>{y} BS</option>)}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">Due Date (BS)</label>
              <BSDatePicker value={sbDueDate} onChange={setSbDueDate} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-bold">Tuition ({currency})</label>
              <Input type="number" min={0} value={sbTuition} onChange={(e) => setSbTuition(Number(e.target.value))} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">Admission ({currency})</label>
              <Input type="number" min={0} value={sbAdmission} onChange={(e) => setSbAdmission(Number(e.target.value))} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">Exam Fee ({currency})</label>
              <Input type="number" min={0} value={sbExam} onChange={(e) => setSbExam(Number(e.target.value))} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">Other ({currency})</label>
              <Input type="number" min={0} value={sbOther} onChange={(e) => setSbOther(Number(e.target.value))} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 rounded-xl border border-[#ddd4c2] bg-[#fbf8f1] p-3 dark:border-[#2a3a59] dark:bg-[#101a2e]">
            <div>
              <label className="mb-1 block text-xs font-bold">Custom Charge Title</label>
              <Input value={sbCustomLabel} onChange={(e) => setSbCustomLabel(e.target.value)} placeholder="e.g. Books / Bus" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">Custom Amount ({currency})</label>
              <Input type="number" min={0} value={sbCustomAmount} onChange={(e) => setSbCustomAmount(Number(e.target.value))} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 rounded-xl border border-amber-200 bg-amber-50/40 p-3 dark:border-amber-900/50 dark:bg-amber-950/20">
            <div>
              <label className="mb-1 block text-xs font-bold">Scholarship / Discount ({currency})</label>
              <Input type="number" min={0} value={sbDiscount} onChange={(e) => setSbDiscount(Number(e.target.value))} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">Discount Label</label>
              <Input value={sbScholarshipLabel} onChange={(e) => setSbScholarshipLabel(e.target.value)} placeholder="e.g. Merit 25%" />
            </div>
          </div>

          {(() => {
            const sbNet = Math.max(0, sbTuition + sbAdmission + sbExam + sbOther + sbCustomAmount - sbDiscount);
            const sbAvailAdv = sbStudentId ? studentAdvanceMap.get(sbStudentId)?.available || 0 : 0;
            const sbWillApply = sbApplyAdvance ? Math.min(sbAvailAdv, sbNet) : 0;
            return (
              <div className="space-y-2">
                <div className="flex items-center justify-between rounded-xl border border-[#ddd4c2] bg-[#efe9db] px-4 py-3 text-sm font-bold dark:border-[#2a3a59] dark:bg-[#1c2a45]">
                  <span>Net Billable Amount:</span>
                  <span className="text-lg text-[#b84a32] dark:text-[#fca5a5]">{formatNPR(sbNet, currency)}</span>
                </div>
                {sbAvailAdv > 0 && (
                  <label className="flex items-center justify-between rounded-xl border border-teal-200 bg-teal-50/60 p-3 text-xs font-semibold text-teal-800 dark:border-teal-900/50 dark:bg-teal-950/30 dark:text-teal-200">
                    <span className="flex items-center gap-2">
                      <input type="checkbox" checked={sbApplyAdvance} onChange={(e) => setSbApplyAdvance(e.target.checked)} />
                      Auto-apply advance ({formatNPR(sbAvailAdv, currency)})
                    </span>
                    <span>-{formatNPR(sbWillApply, currency)}</span>
                  </label>
                )}
              </div>
            );
          })()}

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setSingleOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Create Bill'}</Button>
          </div>
        </form>
      </Dialog>

      {/* Receive Advance Payment Dialog */}
      <Dialog
        open={advOpen}
        onOpenChange={setAdvOpen}
        title="Receive Parent Advance Payment"
        description="Deposit an advance balance for a student; optionally auto-settle any existing unpaid bills first."
        maxWidthClass="max-w-md"
      >
        {(() => {
          const selectedStudent = students.find((s) => s.id === advStudentId) || null;
          const currentAdv = selectedStudent ? studentAdvanceMap.get(selectedStudent.id)?.available || 0 : 0;
          const unpaidTotal = selectedStudent
            ? invoices.filter((i) => i.student_id === selectedStudent.id && i.balance_amount > 0).reduce((s, i) => s + i.balance_amount, 0)
            : 0;
          const amt = Math.max(0, Number(advAmount) || 0);
          const willSettle = advAutoSettle ? Math.min(amt, unpaidTotal) : 0;
          const willRemainAdv = Math.max(0, amt - willSettle);
          return (
            <form onSubmit={handleReceiveAdvance} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-bold">Student *</label>
                <Select required value={advStudentId} onChange={(e) => setAdvStudentId(e.target.value)}>
                  <option value="">-- Choose Student --</option>
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.full_name} ({s.class_name})
                    </option>
                  ))}
                </Select>
              </div>

              {selectedStudent && (
                <div className="grid grid-cols-2 gap-2 rounded-xl border border-[#ddd4c2] bg-[#fbf8f1] p-3 text-xs dark:border-[#2a3a59] dark:bg-[#101a2e]">
                  <div>
                    <span className="text-slate-500">Current Unpaid Dues:</span>
                    <div className="font-bold text-rose-600">{formatNPR(unpaidTotal, currency)}</div>
                  </div>
                  <div className="text-right">
                    <span className="text-slate-500">Current Advance Balance:</span>
                    <div className="font-bold text-teal-600">{formatNPR(currentAdv, currency)}</div>
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-bold">Advance Deposit Amount ({currency}) *</label>
                <Input
                  type="number"
                  step="0.01"
                  min={1}
                  required
                  value={advAmount}
                  onChange={(e) => setAdvAmount(Number(e.target.value))}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold">Payment Date (BS)</label>
                <BSDatePicker value={advDate} onChange={setAdvDate} />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold">Payment Method</label>
                  <Select value={advMethod} onChange={(e) => setAdvMethod(e.target.value as typeof advMethod)}>
                    <option value="Cash">Cash</option>
                    <option value="QR / Digital">QR / Digital</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Cheque">Cheque</option>
                  </Select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold">Ref No (Optional)</label>
                  <Input value={advRef} onChange={(e) => setAdvRef(e.target.value)} placeholder="Txn / Cheque #" />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold">Remarks</label>
                <Input value={advRemarks} onChange={(e) => setAdvRemarks(e.target.value)} placeholder="e.g. Advance for upcoming months" />
              </div>

              {unpaidTotal > 0 && (
                <div className="space-y-1.5 rounded-xl border border-teal-200 bg-teal-50/60 p-3 text-xs dark:border-teal-900/50 dark:bg-teal-950/30">
                  <label className="flex items-center gap-2 font-semibold text-teal-800 dark:text-teal-200">
                    <input
                      type="checkbox"
                      checked={advAutoSettle}
                      onChange={(e) => setAdvAutoSettle(e.target.checked)}
                    />
                    Auto-settle existing unpaid invoices first (oldest first)
                  </label>
                  {amt > 0 && (
                    <div className="text-[11px] text-slate-600 dark:text-slate-300">
                      Settling dues: <strong>{formatNPR(willSettle, currency)}</strong> • Remaining as Advance Credit: <strong className="text-teal-700 dark:text-teal-300">{formatNPR(willRemainAdv, currency)}</strong>
                    </div>
                  )}
                </div>
              )}

              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setAdvOpen(false)}>Cancel</Button>
                <Button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save & Print Advance Receipt'}</Button>
              </div>
            </form>
          );
        })()}
      </Dialog>

      {/* Collect Payment Dialog */}
      <Dialog
        open={Boolean(payInvoice)}
        onOpenChange={(o) => !o && setPayInvoice(null)}
        title="Record Fee Payment"
        maxWidthClass="max-w-md"
      >
        {payInvoice && (() => {
          const safeExtra = Math.min(payInvoice.balance_amount, Math.max(0, Number(payExtraDiscount) || 0));
          const afterDisc = Math.max(0, payInvoice.balance_amount - safeExtra);
          const availAdv = studentAdvanceMap.get(payInvoice.student_id)?.available || 0;
          const safeAdvUse = Math.min(availAdv, afterDisc, Math.max(0, Number(payAdvanceUse) || 0));
          const remainingCashDue = Math.max(0, afterDisc - safeAdvUse);
          const excessAdv = Math.max(0, (Number(payAmount) || 0) - remainingCashDue);
          return (
            <form onSubmit={handleRecordPayment} className="space-y-4">
              <div className="rounded-xl border border-[#ddd4c2] bg-[#fbf8f1] p-3.5 text-sm dark:border-[#2a3a59] dark:bg-[#101a2e]">
                <p className="font-bold text-[#18294a] dark:text-[#f4efe4]">{payInvoice.student_name}</p>
                {payInvoice.invoice_title && (
                  <p className="text-xs font-semibold text-[#b84a32] dark:text-[#fca5a5]">{payInvoice.invoice_title}</p>
                )}
                <p className="text-xs text-slate-500">
                  {getBSMonthName(payInvoice.billing_month_bs)} {payInvoice.billing_year_bs} BS
                </p>
                <div className="mt-2 space-y-1 border-t border-slate-200 pt-2 text-xs dark:border-slate-700">
                  <div className="flex justify-between">
                    <span>Existing Discount {payInvoice.scholarship_label ? `(${payInvoice.scholarship_label})` : ''}:</span>
                    <span className="font-semibold text-amber-600">
                      {payInvoice.discount_amount > 0 ? `- ${formatNPR(payInvoice.discount_amount, currency)}` : formatNPR(0, currency)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Current Invoice Balance:</span>
                    <span className="font-bold text-rose-600">{formatNPR(payInvoice.balance_amount, currency)}</span>
                  </div>
                  {(safeExtra > 0 || safeAdvUse > 0) && (
                    <div className="flex justify-between font-bold text-emerald-700">
                      <span>Cash Payable After Discount &amp; Advance:</span>
                      <span>{formatNPR(remainingCashDue, currency)}</span>
                    </div>
                  )}
                </div>
              </div>

              {availAdv > 0 && (
                <div className="space-y-2 rounded-xl border border-teal-200 bg-teal-50/60 p-3 dark:border-teal-900/50 dark:bg-teal-950/20">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-teal-800 dark:text-teal-200">
                      Available Advance: {formatNPR(availAdv, currency)}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const maxApply = Math.min(availAdv, afterDisc);
                        setPayAdvanceUse(maxApply);
                        setPayAmount(Math.max(0, afterDisc - maxApply));
                      }}
                      className="rounded-md bg-teal-600 px-2 py-0.5 text-[10px] font-bold text-white hover:bg-teal-700 cursor-pointer"
                    >
                      Apply Max
                    </button>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold">Use Advance Balance ({currency})</label>
                    <Input
                      type="number"
                      min={0}
                      max={Math.min(availAdv, afterDisc)}
                      step="0.01"
                      value={payAdvanceUse}
                      onChange={(e) => {
                        const a = Math.min(availAdv, afterDisc, Math.max(0, Number(e.target.value) || 0));
                        setPayAdvanceUse(a);
                        setPayAmount(Math.max(0, afterDisc - a));
                      }}
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 rounded-xl border border-amber-200 bg-amber-50/40 p-3 dark:border-amber-900/50 dark:bg-amber-950/20">
                <div>
                  <label className="mb-1 block text-xs font-bold">Spot Discount ({currency})</label>
                  <Input
                    type="number"
                    min={0}
                    max={payInvoice.balance_amount}
                    step="0.01"
                    value={payExtraDiscount}
                    onChange={(e) => {
                      const d = Math.min(payInvoice.balance_amount, Math.max(0, Number(e.target.value) || 0));
                      setPayExtraDiscount(d);
                      const nextAfterDisc = Math.max(0, payInvoice.balance_amount - d);
                      const clampedAdv = Math.min(availAdv, nextAfterDisc, payAdvanceUse);
                      setPayAdvanceUse(clampedAdv);
                      setPayAmount(Math.max(0, nextAfterDisc - clampedAdv));
                    }}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold">Discount Reason</label>
                  <Input
                    value={payDiscountNote}
                    onChange={(e) => setPayDiscountNote(e.target.value)}
                    placeholder="e.g. Fee Waiver"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold">
                  Amount Paid ({currency}) <span className="font-normal text-slate-500">(excess saves as Advance)</span>
                </label>
                <Input
                  type="number"
                  step="0.01"
                  min={0}
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(Number(e.target.value))}
                />
                {excessAdv > 0 && (
                  <p className="mt-1 text-xs font-semibold text-teal-600">
                    Excess {formatNPR(excessAdv, currency)} will be credited to Student Advance Balance.
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold">Payment Date (BS)</label>
                <BSDatePicker value={payDate} onChange={setPayDate} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold">Payment Method</label>
                  <Select value={payMethod} onChange={(e) => setPayMethod(e.target.value as typeof payMethod)}>
                    <option value="Cash">Cash</option>
                    <option value="QR / Digital">QR / Digital</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Cheque">Cheque</option>
                  </Select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold">Ref No (Optional)</label>
                  <Input value={payRef} onChange={(e) => setPayRef(e.target.value)} placeholder="Txn / Cheque #" />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold">Remarks</label>
                <Input value={payRemarks} onChange={(e) => setPayRemarks(e.target.value)} placeholder="Optional" />
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setPayInvoice(null)}>Cancel</Button>
                <Button type="submit" disabled={saving}>{saving ? 'Recording...' : 'Save & Preview Receipt'}</Button>
              </div>
            </form>
          );
        })()}
      </Dialog>

      {/* CRESTED RECEIPT PREVIEW MODAL (Matches Panel 6 Mockup!) */}
      <Dialog
        open={Boolean(printPayment) && printMode === 'receipt'}
        onOpenChange={(o) => !o && setPrintPayment(null)}
        title="Invoice & Receipt Preview"
        maxWidthClass="max-w-3xl"
      >
        {printPayment && (() => {
          const isAdvance = printPayment.payment_type === 'Advance';
          const currentAdvAvail = studentAdvanceMap.get(printPayment.student_id)?.available || 0;
          const stuMeta = students.find((s) => s.id === printPayment.student_id);
          const grossSum =
            printPayment.tuition_amount +
            printPayment.admission_amount +
            printPayment.exam_amount +
            printPayment.other_amount +
            printPayment.custom_charge_amount;
          const grossSubtotal = grossSum > 0 ? grossSum : printPayment.invoice_total + printPayment.discount_amount;

          return (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-12">
              {/* Left Crested Printable Receipt */}
              <div
                id="printable-document"
                className="space-y-4 rounded-2xl border border-slate-300 bg-white p-6 text-slate-900 shadow-xs md:col-span-9"
              >
                {/* Centered School Crest & Header */}
                <div className="flex flex-col items-center border-b-2 border-[#18294a] pb-4 text-center">
                  <div className="flex items-center gap-3">
                    <SchoolCrest size="md" logoUrl={settings?.school_logo_url} />
                    <div className="text-left sm:text-center">
                      <h2 className="font-display text-xl font-semibold text-[#18294a]">{schoolTitle}</h2>
                      <p className="text-xs font-medium text-slate-600">
                        {settings?.address || 'Tulsipur-6, Dang'}
                        {settings?.phone ? ` • ${settings.phone}` : ''}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`mt-3 inline-block rounded-md px-4 py-1 text-xs font-extrabold uppercase tracking-widest ${
                      isAdvance ? 'border border-[#0f766e] bg-[#e1f3f1] text-[#0d5d56]' : 'border border-[#b84a32] bg-[#fae6e1] text-[#942e1b]'
                    }`}
                  >
                    {isAdvance ? 'ADVANCE RECEIPT' : 'FEE RECEIPT'}
                  </span>
                </div>

                {/* Student & Period Metadata */}
                <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs sm:text-sm">
                  <div>
                    <span className="text-slate-500">Student Name : </span>
                    <strong className="text-[#18294a]">{printPayment.student_name}</strong>
                  </div>
                  <div className="text-right">
                    <span className="text-slate-500">Receipt No : </span>
                    <strong className="font-mono text-xs">{printPayment.receipt_number}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Class : </span>
                    <strong>{stuMeta?.class_name || '-'}</strong>
                  </div>
                  <div className="text-right">
                    <span className="text-slate-500">Date (BS) : </span>
                    <strong>{adToBs(printPayment.payment_date).readable} BS</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Roll No : </span>
                    <strong>{stuMeta?.roll_number ? String(stuMeta.roll_number).padStart(3, '0') : stuMeta?.student_code || printPayment.student_code}</strong>
                  </div>
                  <div className="text-right">
                    <span className="text-slate-500">{isAdvance ? 'Mode : ' : 'Month : '}</span>
                    <strong>
                      {isAdvance
                        ? printPayment.payment_method
                        : printPayment.billing_month_bs
                          ? `${getBSMonthName(printPayment.billing_month_bs)}, ${printPayment.billing_year_bs} BS`
                          : '-'}
                    </strong>
                  </div>
                  {printPayment.invoice_title && (
                    <div className="col-span-2 pt-1 text-xs">
                      <span className="text-slate-500">Bill Title : </span>
                      <strong>{printPayment.invoice_title}</strong>
                    </div>
                  )}
                </div>

                {/* Particulars Table */}
                {isAdvance ? (
                  <table className="w-full border-collapse border border-slate-300 text-sm">
                    <thead>
                      <tr className="bg-[#f6f2e9] text-xs font-extrabold uppercase text-[#18294a]">
                        <th className="border border-slate-300 px-3 py-2 text-left">Particulars</th>
                        <th className="border border-slate-300 px-3 py-2 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="border border-slate-300 px-3 py-2 font-semibold">
                          Advance Fee Deposit ({printPayment.payment_method}
                          {printPayment.reference_number ? ` • Ref: ${printPayment.reference_number}` : ''})
                        </td>
                        <td className="border border-slate-300 px-3 py-2 text-right font-bold">
                          {formatNPR(printPayment.amount_paid, currency)}
                        </td>
                      </tr>
                      <tr className="bg-teal-50/70 font-extrabold text-teal-900">
                        <td className="border border-slate-300 px-3 py-2">Available Advance Credit Balance</td>
                        <td className="border border-slate-300 px-3 py-2 text-right">
                          {formatNPR(currentAdvAvail, currency)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                ) : (
                  <table className="w-full border-collapse border border-slate-300 text-sm">
                    <thead>
                      <tr className="bg-[#f6f2e9] text-xs font-extrabold uppercase text-[#18294a]">
                        <th className="border border-slate-300 px-3 py-2 text-left">Particulars</th>
                        <th className="border border-slate-300 px-3 py-2 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {printPayment.tuition_amount > 0 && (
                        <tr>
                          <td className="border border-slate-300 px-3 py-1.5">Monthly Tuition Fee</td>
                          <td className="border border-slate-300 px-3 py-1.5 text-right">{formatNPR(printPayment.tuition_amount, currency)}</td>
                        </tr>
                      )}
                      {printPayment.admission_amount > 0 && (
                        <tr>
                          <td className="border border-slate-300 px-3 py-1.5">Admission Fee</td>
                          <td className="border border-slate-300 px-3 py-1.5 text-right">{formatNPR(printPayment.admission_amount, currency)}</td>
                        </tr>
                      )}
                      {printPayment.exam_amount > 0 && (
                        <tr>
                          <td className="border border-slate-300 px-3 py-1.5">Examination Fee</td>
                          <td className="border border-slate-300 px-3 py-1.5 text-right">{formatNPR(printPayment.exam_amount, currency)}</td>
                        </tr>
                      )}
                      {printPayment.other_amount > 0 && (
                        <tr>
                          <td className="border border-slate-300 px-3 py-1.5">Other Monthly Charges</td>
                          <td className="border border-slate-300 px-3 py-1.5 text-right">{formatNPR(printPayment.other_amount, currency)}</td>
                        </tr>
                      )}
                      {printPayment.custom_charge_amount > 0 && (
                        <tr>
                          <td className="border border-slate-300 px-3 py-1.5">{printPayment.custom_charge_label || 'Custom Charge'}</td>
                          <td className="border border-slate-300 px-3 py-1.5 text-right">{formatNPR(printPayment.custom_charge_amount, currency)}</td>
                        </tr>
                      )}
                      {grossSum === 0 && (
                        <tr>
                          <td className="border border-slate-300 px-3 py-1.5">Gross Fee Subtotal</td>
                          <td className="border border-slate-300 px-3 py-1.5 text-right">{formatNPR(grossSubtotal, currency)}</td>
                        </tr>
                      )}
                      {printPayment.discount_amount > 0 && (
                        <tr className="text-amber-800">
                          <td className="border border-slate-300 px-3 py-1.5">
                            Scholarship / Discount{printPayment.scholarship_label ? ` (${printPayment.scholarship_label})` : ''}
                          </td>
                          <td className="border border-slate-300 px-3 py-1.5 text-right">
                            - {formatNPR(printPayment.discount_amount, currency)}
                          </td>
                        </tr>
                      )}
                      {printPayment.invoice_advance_applied > 0 && (
                        <tr className="text-teal-800">
                          <td className="border border-slate-300 px-3 py-1.5">Adjusted from Advance</td>
                          <td className="border border-slate-300 px-3 py-1.5 text-right">
                            - {formatNPR(printPayment.invoice_advance_applied, currency)}
                          </td>
                        </tr>
                      )}
                      <tr className="bg-[#f6f2e9] font-extrabold text-[#18294a]">
                        <td className="border border-slate-300 px-3 py-2">
                          Total Paid ({printPayment.payment_method}
                          {printPayment.reference_number ? ` • Ref: ${printPayment.reference_number}` : ''})
                        </td>
                        <td className="border border-slate-300 px-3 py-2 text-right">
                          {formatNPR(printPayment.amount_paid, currency)}
                        </td>
                      </tr>
                      {(printPayment.excess_advance_credited || 0) > 0 && (
                        <tr className="bg-teal-50 font-semibold text-teal-800">
                          <td className="border border-slate-300 px-3 py-1.5">Overpayment Credited to Advance</td>
                          <td className="border border-slate-300 px-3 py-1.5 text-right">
                            + {formatNPR(printPayment.excess_advance_credited!, currency)}
                          </td>
                        </tr>
                      )}
                      {printPayment.invoice_balance > 0 && (
                        <tr>
                          <td className="border border-slate-300 px-3 py-1.5 text-xs text-slate-600">Remaining Balance Due</td>
                          <td className="border border-slate-300 px-3 py-1.5 text-right text-xs font-bold text-rose-600">
                            {formatNPR(printPayment.invoice_balance, currency)}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                )}

                <div className="text-xs text-slate-600">
                  <div>
                    <strong>In Words:</strong>{' '}
                    {numberToWordsNPR(printPayment.amount_paid + (printPayment.excess_advance_credited || 0))}
                  </div>
                  {printPayment.remarks && (
                    <div className="mt-0.5"><strong>Remarks:</strong> {printPayment.remarks}</div>
                  )}
                </div>

                <div className="pt-6 flex justify-between text-xs text-slate-500">
                  <div className="w-36 border-t border-slate-400 pt-1 text-center">Parent / Guardian</div>
                  <div className="w-36 border-t border-slate-400 pt-1 text-center">Accountant</div>
                </div>

                <p className="pt-1 text-center text-xs italic text-slate-500">
                  Thank you for your continued support!
                </p>
              </div>

              {/* Right Action Rail (Print / Download PDF / Share) */}
              <div className="no-print flex flex-col gap-2.5 md:col-span-3">
                <Button onClick={() => window.print()} className="w-full">
                  <Printer className="h-4 w-4" />
                  Print
                </Button>
                <Button
                  variant="soft"
                  className="w-full"
                  onClick={() => {
                    toast.info('Choose "Save as PDF" in the print destination to download.');
                    window.print();
                  }}
                >
                  <FileDown className="h-4 w-4" />
                  Download PDF
                </Button>
                <Button variant="outline" className="w-full" onClick={() => handleShareReceipt(printPayment)}>
                  <Share2 className="h-4 w-4" />
                  Share
                </Button>
              </div>
            </div>
          );
        })()}
      </Dialog>

      {/* Printable Student Ledger Statement */}
      <Dialog
        open={ledgerPrintOpen && Boolean(activeLedgerStudent)}
        onOpenChange={setLedgerPrintOpen}
        title="Student Account Ledger Statement"
        maxWidthClass="max-w-4xl"
      >
        {activeLedgerStudent && (
          <div>
            <div className="no-print mb-4 flex justify-end">
              <Button onClick={() => window.print()}>
                <Printer className="h-4 w-4" /> Print Statement
              </Button>
            </div>
            <div id="printable-document" className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 text-slate-900">
              <div className="flex items-center justify-between border-b-2 border-[#18294a] pb-4">
                <div className="flex items-center gap-3">
                  <SchoolCrest size="sm" logoUrl={settings?.school_logo_url} />
                  <div>
                    <h2 className="font-display text-xl font-semibold text-[#18294a]">{schoolTitle}</h2>
                    <p className="text-xs text-slate-500">{settings?.address} • {settings?.phone}</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-xs font-bold uppercase text-[#b84a32]">Student Account Ledger</p>
                  <p className="text-xs text-slate-500">Printed: {todayBs.readable} BS</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                <div><span className="text-slate-500">Student:</span> <strong>{activeLedgerStudent.full_name}</strong> ({activeLedgerStudent.student_code})</div>
                <div className="text-right"><span className="text-slate-500">Class:</span> <strong>{activeLedgerStudent.class_name}</strong></div>
                <div><span className="text-slate-500">Guardian:</span> <strong>{activeLedgerStudent.guardian_name}</strong> ({activeLedgerStudent.contact_number})</div>
                <div className="text-right">
                  <span className="text-slate-500">Scholarship:</span>{' '}
                  <strong>
                    {activeLedgerStudent.discount_type !== 'None' && activeLedgerStudent.discount_value > 0
                      ? `${activeLedgerStudent.discount_type === 'Percentage' ? `${activeLedgerStudent.discount_value}%` : formatNPR(activeLedgerStudent.discount_value, currency)} (${activeLedgerStudent.scholarship_name || 'Discount'})`
                      : 'None'}
                  </strong>
                </div>
              </div>

              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b-2 border-slate-300 font-bold uppercase text-slate-500">
                    <th className="py-2">Date (BS)</th>
                    <th className="py-2">Ref</th>
                    <th className="py-2">Particulars</th>
                    <th className="py-2 text-right">Gross</th>
                    <th className="py-2 text-right">Discount</th>
                    <th className="py-2 text-right">Debit (Dr)</th>
                    <th className="py-2 text-right">Credit (Cr)</th>
                    <th className="py-2 text-right">Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {ledgerEntries.map((e) => (
                    <tr key={e.id}>
                      <td className="py-1.5">{adToBs(e.dateAd).readable}</td>
                      <td className="py-1.5 font-semibold">{e.ref}</td>
                      <td className="py-1.5">
                        {e.particulars}
                        {e.scholarshipLabel ? ` [${e.scholarshipLabel}]` : ''}
                        {e.advanceApplied > 0 ? ` [Adv: ${formatNPR(e.advanceApplied, currency)}]` : ''}
                      </td>
                      <td className="py-1.5 text-right">{e.gross > 0 ? formatNPR(e.gross, currency) : '-'}</td>
                      <td className="py-1.5 text-right text-amber-700">{e.discount > 0 ? `- ${formatNPR(e.discount, currency)}` : '-'}</td>
                      <td className="py-1.5 text-right">{e.debit > 0 ? formatNPR(e.debit, currency) : '-'}</td>
                      <td className="py-1.5 text-right text-emerald-700">{e.credit > 0 ? formatNPR(e.credit, currency) : '-'}</td>
                      <td className={`py-1.5 text-right font-bold ${e.balance < 0 ? 'text-teal-700' : ''}`}>
                        {e.balance < 0 ? `${formatNPR(Math.abs(e.balance), currency)} (Adv)` : formatNPR(e.balance, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-slate-800 font-extrabold">
                    <td colSpan={4} className="py-2">Totals</td>
                    <td className="py-2 text-right text-amber-700">{formatNPR(ledgerTotals.disc, currency)}</td>
                    <td className="py-2 text-right">{formatNPR(ledgerTotals.dr, currency)}</td>
                    <td className="py-2 text-right text-emerald-700">{formatNPR(ledgerTotals.cr, currency)}</td>
                    <td className={`py-2 text-right ${ledgerTotals.balance < 0 ? 'text-teal-700' : 'text-rose-700'}`}>
                      {ledgerTotals.balance < 0
                        ? `${formatNPR(Math.abs(ledgerTotals.balance), currency)} (Adv)`
                        : formatNPR(ledgerTotals.balance, currency)}
                    </td>
                  </tr>
                </tfoot>
              </table>

              <div className="mt-8 flex justify-between pt-6 text-xs text-slate-500">
                <div className="w-40 border-t border-slate-400 pt-1 text-center">Parent / Guardian</div>
                <div className="w-40 border-t border-slate-400 pt-1 text-center">Accountant</div>
              </div>
            </div>
          </div>
        )}
      </Dialog>

      {!canEditStructures && tab === 'structures' && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
          <AlertCircle className="h-4 w-4" />
          Only Administrator, Principal, or Accountant roles can edit default fee structures.
        </div>
      )}
    </div>
  );
}
