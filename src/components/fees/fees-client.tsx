'use client';

import { useMemo, useState } from 'react';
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
  { key: 'particulars', label: 'Particulars', defaultVisible: true },
  { key: 'gross', label: 'Gross', defaultVisible: true },
  { key: 'discount', label: 'Discount', defaultVisible: true },
  { key: 'debit', label: 'Debit (Dr)', defaultVisible: true },
  { key: 'credit', label: 'Credit (Cr)', defaultVisible: true },
  { key: 'balance', label: 'Balance', defaultVisible: true },
  { key: 'actions', label: 'Actions', defaultVisible: true },
];

const INVOICE_COLUMNS: ColumnDef[] = [
  { key: 'invoice_number', label: 'Invoice ID', defaultVisible: false },
  { key: 'student', label: 'Student', defaultVisible: true },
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
  { key: 'student', label: 'Student', defaultVisible: true },
  { key: 'invoice_number', label: 'Invoice ID', defaultVisible: false },
  { key: 'method', label: 'Method', defaultVisible: true },
  { key: 'amount', label: 'Amount Paid', defaultVisible: true },
  { key: 'actions', label: 'Actions', defaultVisible: true },
];

export interface BillingStudent {
  id: string;
  student_code: string;
  full_name: string;
  class_id: string | null;
  class_name: string;
  guardian_name: string;
  contact_number: string;
  scholarship_name: string | null;
  discount_type: DiscountType;
  discount_value: number;
}

interface InvoiceRow {
  id: string;
  invoice_number: string;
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
  invoice_id: string;
  invoice_number: string;
  billing_month_bs: number | null;
  billing_year_bs: number | null;
  tuition_amount: number;
  admission_amount: number;
  exam_amount: number;
  other_amount: number;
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
  initialTab?: 'ledger' | 'invoices' | 'payments' | 'structures';
  initialStudentId?: string;
}) {
  const supabase = createClient();
  const currency = settings?.currency_symbol || 'Rs.';
  const todayBs = getTodayBS();
  const canEditStructures = ['Administrator', 'Principal', 'Accountant'].includes(userRole);
  const canDeleteBilling = ['Administrator', 'Principal', 'Accountant'].includes(userRole);

  const [tab, setTab] = useState<'ledger' | 'invoices' | 'payments' | 'structures'>(initialTab);
  const [structures, setStructures] = useState<FeeStructure[]>(initialStructures);
  const [invoices, setInvoices] = useState<InvoiceRow[]>(initialInvoices);
  const [payments, setPayments] = useState<PaymentRow[]>(initialPayments);

  // Ledger state
  const [ledgerStudentId, setLedgerStudentId] = useState(
    initialStudentId && students.some((s) => s.id === initialStudentId)
      ? initialStudentId
      : students[0]?.id || ''
  );
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [ledgerClassFilter, setLedgerClassFilter] = useState('ALL');
  const [ledgerDueOnly, setLedgerDueOnly] = useState(false);
  const [printMode, setPrintMode] = useState<'receipt' | 'ledger'>('receipt');
  const [ledgerPrintOpen, setLedgerPrintOpen] = useState(false);

  // Invoice filters
  const [invSearch, setInvSearch] = useState('');
  const [invClassFilter, setInvClassFilter] = useState('ALL');
  const [invStatusFilter, setInvStatusFilter] = useState('ALL');

  // Bulk invoice generation modal
  const [genOpen, setGenOpen] = useState(false);
  const [genClassId, setGenClassId] = useState('ALL');
  const [genYearBs, setGenYearBs] = useState(todayBs.year);
  const [genMonthBs, setGenMonthBs] = useState(todayBs.month);
  const [genDueDate, setGenDueDate] = useState(getTodayAD());
  const [includeAdmission, setIncludeAdmission] = useState(false);
  const [includeOther, setIncludeOther] = useState(true);
  const [saving, setSaving] = useState(false);

  // Single bill modal
  const [singleOpen, setSingleOpen] = useState(false);
  const [sbStudentId, setSbStudentId] = useState('');
  const [sbYearBs, setSbYearBs] = useState(todayBs.year);
  const [sbMonthBs, setSbMonthBs] = useState(todayBs.month);
  const [sbDueDate, setSbDueDate] = useState(getTodayAD());
  const [sbTuition, setSbTuition] = useState(0);
  const [sbAdmission, setSbAdmission] = useState(0);
  const [sbOther, setSbOther] = useState(0);
  const [sbDiscount, setSbDiscount] = useState(0);
  const [sbScholarshipLabel, setSbScholarshipLabel] = useState('');
  const [sbRemarks, setSbRemarks] = useState('');

  // Payment modal
  const [payInvoice, setPayInvoice] = useState<InvoiceRow | null>(null);
  const [payAmount, setPayAmount] = useState(0);
  const [payExtraDiscount, setPayExtraDiscount] = useState(0);
  const [payDiscountNote, setPayDiscountNote] = useState('');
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
        .select('*, students(student_code, full_name), fee_invoices(invoice_number, billing_month_bs, billing_year_bs, total_amount, discount_amount, scholarship_label, tuition_amount, admission_amount, exam_amount, other_amount, balance_amount)')
        .order('created_at', { ascending: false }),
    ]);

    setInvoices(
      (invData || []).map((i) => {
        const st = i.students as unknown as { student_code: string; full_name: string } | null;
        const cl = i.classes as unknown as { name: string } | null;
        return {
          id: i.id,
          invoice_number: i.invoice_number,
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
          billing_month_bs?: number;
          billing_year_bs?: number;
          total_amount?: number;
          discount_amount?: number;
          scholarship_label?: string | null;
          tuition_amount?: number;
          admission_amount?: number;
          exam_amount?: number;
          other_amount?: number;
          balance_amount?: number;
        } | null;
        return {
          id: p.id,
          receipt_number: p.receipt_number,
          invoice_id: p.invoice_id,
          invoice_number: inv?.invoice_number || '-',
          billing_month_bs: inv?.billing_month_bs || null,
          billing_year_bs: inv?.billing_year_bs || null,
          tuition_amount: Number(inv?.tuition_amount || 0),
          admission_amount: Number(inv?.admission_amount || 0),
          exam_amount: Number(inv?.exam_amount || 0),
          other_amount: Number(inv?.other_amount || 0),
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

  function openSingleBillModal(preselectedId?: string) {
    const targetId = preselectedId || ledgerStudentId || students[0]?.id || '';
    setSbStudentId(targetId);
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
    setSingleOpen(true);
  }

  function handleSingleBillStudentChange(nextId: string) {
    setSbStudentId(nextId);
    const st = students.find((s) => s.id === nextId);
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

  async function createSingleBill(e: React.FormEvent) {
    e.preventDefault();
    if (!currentSession || !sbStudentId) return;
    const st = students.find((s) => s.id === sbStudentId);
    if (!st || !st.class_id) {
      toast.error('Student must be enrolled in a class first');
      return;
    }

    const gross = Number(sbTuition) + Number(sbAdmission) + Number(sbOther);
    const disc = Math.min(gross, Math.max(0, Number(sbDiscount)));
    const total = Math.max(0, gross - disc);

    if (gross <= 0) {
      toast.error('Enter at least one fee charge greater than 0');
      return;
    }

    setSaving(true);
    try {
      const invNo = `INV-${sbYearBs}-${String(sbMonthBs).padStart(2, '0')}-${st.student_code.slice(-4)}-${Date.now().toString().slice(-3)}`;
      const { error } = await supabase.from('fee_invoices').upsert(
        {
          invoice_number: invNo,
          student_id: st.id,
          class_id: st.class_id,
          academic_session_id: currentSession.id,
          billing_month_bs: sbMonthBs,
          billing_year_bs: sbYearBs,
          due_date: sbDueDate,
          tuition_amount: Number(sbTuition),
          admission_amount: Number(sbAdmission),
          exam_amount: 0,
          other_amount: Number(sbOther),
          discount_amount: disc,
          scholarship_label: disc > 0 ? sbScholarshipLabel || 'Discount' : null,
          total_amount: total,
          paid_amount: 0,
          status: total === 0 ? 'Paid' : 'Unpaid',
          remarks: sbRemarks || null,
        },
        { onConflict: 'student_id,academic_session_id,billing_year_bs,billing_month_bs' }
      );
      if (error) throw error;
      toast.success(`Bill created for ${st.full_name} (${getBSMonthName(sbMonthBs)} ${sbYearBs})`);
      setSingleOpen(false);
      await reloadInvoicesAndPayments();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create bill');
    } finally {
      setSaving(false);
    }
  }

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

    setSaving(true);
    try {
      const rows = [];
      for (let i = 0; i < targetStudents.length; i++) {
        const st = targetStudents[i];
        const fs = getStructureForClass(st.class_id!);
        const tuition = Number(fs.monthly_tuition_fee || 0);
        const admission = includeAdmission ? Number(fs.admission_fee || 0) : 0;
        const other = includeOther ? Number(fs.other_charges || 0) : 0;
        const gross = tuition + admission + other;
        if (gross <= 0) continue;

        const { discountAmount, label } = computeStudentDiscount(st, tuition, gross);
        const total = Math.max(0, gross - discountAmount);

        rows.push({
          invoice_number: `INV-${genYearBs}-${String(genMonthBs).padStart(2, '0')}-${String(i + 1).padStart(3, '0')}-${st.id.slice(0, 4).toUpperCase()}`,
          student_id: st.id,
          class_id: st.class_id!,
          academic_session_id: currentSession.id,
          billing_month_bs: genMonthBs,
          billing_year_bs: genYearBs,
          due_date: genDueDate,
          tuition_amount: tuition,
          admission_amount: admission,
          exam_amount: 0,
          other_amount: other,
          discount_amount: discountAmount,
          scholarship_label: label,
          total_amount: total,
          paid_amount: 0,
          status: total === 0 ? 'Paid' : 'Unpaid',
        });
      }

      if (rows.length === 0) {
        toast.error('Please configure non-zero fee amounts in Fee Structures first.');
        return;
      }

      const { error } = await supabase
        .from('fee_invoices')
        .upsert(rows, {
          onConflict: 'student_id,academic_session_id,billing_year_bs,billing_month_bs',
          ignoreDuplicates: true,
        });

      if (error) throw error;
      toast.success(`Generated ${rows.length} bill(s) with automatic scholarship deductions for ${getBSMonthName(genMonthBs)} ${genYearBs} BS`);
      setGenOpen(false);
      await reloadInvoicesAndPayments();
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
    const effectiveBalance = Math.max(0, payInvoice.balance_amount - extraDisc);
    const amountPaidNow = Math.min(effectiveBalance, Math.max(0, Number(payAmount) || 0));

    if (amountPaidNow <= 0 && extraDisc <= 0) {
      toast.error('Enter a payment amount or discount');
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

      const newPaid = payInvoice.paid_amount + amountPaidNow;
      const newStatus = newPaid >= updatedTotal ? 'Paid' : newPaid > 0 ? 'Partial' : 'Unpaid';
      const newBalance = Math.max(0, updatedTotal - newPaid);

      if (amountPaidNow > 0) {
        const prefix = settings?.receipt_prefix || 'MMS-REC';
        const nextNum = (payments.length + 1).toString().padStart(4, '0');
        const receiptNo = `${prefix}-${nextNum}-${Date.now().toString().slice(-3)}`;

        const { data: createdPay, error: pErr } = await supabase
          .from('fee_payments')
          .insert({
            receipt_number: receiptNo,
            invoice_id: payInvoice.id,
            student_id: payInvoice.student_id,
            payment_date: payDate,
            amount_paid: amountPaidNow,
            payment_method: payMethod,
            reference_number: payRef || null,
            remarks: payRemarks || null,
            received_by: userId,
          })
          .select('*, students(student_code, full_name)')
          .single();
        if (pErr) throw pErr;

        const { error: iErr } = await supabase
          .from('fee_invoices')
          .update({
            discount_amount: updatedDiscount,
            total_amount: updatedTotal,
            scholarship_label: updatedLabel,
            paid_amount: newPaid,
            status: newStatus,
          })
          .eq('id', payInvoice.id);
        if (iErr) throw iErr;

        toast.success(`Payment recorded! Receipt ${receiptNo}`);
        const invSnapshot = payInvoice;
        setPayInvoice(null);
        setPayExtraDiscount(0);
        setPayDiscountNote('');
        setPayRef('');
        setPayRemarks('');
        await reloadInvoicesAndPayments();

        const st = createdPay.students as unknown as { student_code: string; full_name: string } | null;
        setPrintMode('receipt');
        setPrintPayment({
          id: createdPay.id,
          receipt_number: createdPay.receipt_number,
          invoice_id: createdPay.invoice_id,
          invoice_number: invSnapshot.invoice_number,
          billing_month_bs: invSnapshot.billing_month_bs,
          billing_year_bs: invSnapshot.billing_year_bs,
          tuition_amount: invSnapshot.tuition_amount,
          admission_amount: invSnapshot.admission_amount,
          exam_amount: invSnapshot.exam_amount,
          other_amount: invSnapshot.other_amount,
          discount_amount: updatedDiscount,
          scholarship_label: updatedLabel,
          invoice_total: updatedTotal,
          invoice_balance: newBalance,
          student_id: createdPay.student_id,
          student_name: st?.full_name || invSnapshot.student_name,
          student_code: st?.student_code || invSnapshot.student_code,
          payment_date: createdPay.payment_date,
          created_at: createdPay.created_at,
          amount_paid: Number(createdPay.amount_paid),
          payment_method: createdPay.payment_method,
          reference_number: createdPay.reference_number,
          remarks: createdPay.remarks,
        });
      } else {
        // Pure discount adjustment (100% waived off balance)
        const { error: iErr } = await supabase
          .from('fee_invoices')
          .update({
            discount_amount: updatedDiscount,
            total_amount: updatedTotal,
            scholarship_label: updatedLabel,
            status: newStatus,
          })
          .eq('id', payInvoice.id);
        if (iErr) throw iErr;
        toast.success('Discount applied to invoice');
        setPayInvoice(null);
        setPayExtraDiscount(0);
        setPayDiscountNote('');
        await reloadInvoicesAndPayments();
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
        `Delete invoice ${inv.invoice_number} for ${inv.student_name}? Any linked payment receipts for this invoice will also be deleted.`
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

      const [{ data: invRow }, { data: remainingPays }] = await Promise.all([
        supabase.from('fee_invoices').select('total_amount').eq('id', p.invoice_id).maybeSingle(),
        supabase.from('fee_payments').select('amount_paid').eq('invoice_id', p.invoice_id),
      ]);

      if (invRow) {
        const newPaid = (remainingPays || []).reduce((sum, r) => sum + Number(r.amount_paid || 0), 0);
        const total = Number(invRow.total_amount || 0);
        const newStatus = newPaid >= total && total > 0 ? 'Paid' : newPaid > 0 ? 'Partial' : 'Unpaid';
        const { error: upErr } = await supabase
          .from('fee_invoices')
          .update({ paid_amount: newPaid, status: newStatus })
          .eq('id', p.invoice_id);
        if (upErr) throw upErr;
      }

      toast.success(`Receipt ${p.receipt_number} deleted and invoice balance updated`);
      await reloadInvoicesAndPayments();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete receipt');
    } finally {
      setSaving(false);
    }
  }

  // Overall financial KPIs
  const totalBilled = useMemo(() => invoices.reduce((s, i) => s + i.total_amount, 0), [invoices]);
  const totalDiscounts = useMemo(() => invoices.reduce((s, i) => s + i.discount_amount, 0), [invoices]);
  const totalCollected = useMemo(() => payments.reduce((s, p) => s + p.amount_paid, 0), [payments]);
  const totalOutstanding = useMemo(() => invoices.reduce((s, i) => s + i.balance_amount, 0), [invoices]);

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
      if (q) {
        const hit =
          s.full_name.toLowerCase().includes(q) ||
          s.student_code.toLowerCase().includes(q) ||
          s.class_name.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [students, ledgerSearch, ledgerClassFilter, ledgerDueOnly, studentBalanceMap]);

  const activeLedgerStudent = students.find((s) => s.id === ledgerStudentId) || null;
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
      scholarshipLabel: string | null;
      debit: number;
      credit: number;
      invoiceRef?: InvoiceRow;
      paymentRef?: PaymentRow;
    };

    const raw: RawEntry[] = [];

    for (const inv of studentInvoices) {
      const gross = inv.tuition_amount + inv.admission_amount + inv.exam_amount + inv.other_amount;
      raw.push({
        id: `inv-${inv.id}`,
        sortDate: inv.created_at || inv.due_date,
        dateAd: inv.created_at ? inv.created_at.slice(0, 10) : inv.due_date,
        ref: inv.invoice_number,
        particulars: `${getBSMonthName(inv.billing_month_bs)} ${inv.billing_year_bs} BS Fee Bill`,
        gross,
        discount: inv.discount_amount,
        scholarshipLabel: inv.scholarship_label,
        debit: inv.total_amount,
        credit: 0,
        invoiceRef: inv,
      });
    }

    for (const pay of studentPayments) {
      raw.push({
        id: `pay-${pay.id}`,
        sortDate: pay.payment_date + 'T23:59:59',
        dateAd: pay.payment_date,
        ref: pay.receipt_number,
        particulars: `Payment (${pay.payment_method})${pay.invoice_number ? ` against ${pay.invoice_number}` : ''}`,
        gross: 0,
        discount: 0,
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
    return { dr, disc, cr, balance: dr - cr };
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
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Billing &amp; Student Ledger</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Student financial ledgers, scholarship-aware monthly billing (NPR), and printable receipts
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => openSingleBillModal()}>
            <FilePlus2 className="h-4 w-4 text-indigo-600" />
            New Bill
          </Button>
          <Button onClick={() => setGenOpen(true)}>
            <Plus className="h-4 w-4" />
            Generate Monthly Bills
          </Button>
        </div>
      </div>

      {/* Top Financial Summary */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card className="p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Total Billed (Net)</p>
          <p className="mt-1.5 text-xl font-extrabold">{formatNPR(totalBilled, currency)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Scholarships / Discounts</p>
          <p className="mt-1.5 text-xl font-extrabold text-amber-600">{formatNPR(totalDiscounts, currency)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Total Collected</p>
          <p className="mt-1.5 text-xl font-extrabold text-emerald-600">{formatNPR(totalCollected, currency)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Outstanding Balance</p>
          <p className="mt-1.5 text-xl font-extrabold text-rose-600">{formatNPR(totalOutstanding, currency)}</p>
        </Card>
      </div>

      {/* Tabs */}
      <div className="inline-flex flex-wrap rounded-xl border border-slate-200 bg-white p-1 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <Button variant={tab === 'ledger' ? 'default' : 'ghost'} size="sm" onClick={() => setTab('ledger')}>
          <BookOpenCheck className="h-4 w-4" /> Student Ledger
        </Button>
        <Button variant={tab === 'invoices' ? 'default' : 'ghost'} size="sm" onClick={() => setTab('invoices')}>
          <Wallet className="h-4 w-4" /> Invoices ({invoices.length})
        </Button>
        <Button variant={tab === 'payments' ? 'default' : 'ghost'} size="sm" onClick={() => setTab('payments')}>
          <Receipt className="h-4 w-4" /> Receipts ({payments.length})
        </Button>
        <Button variant={tab === 'structures' ? 'default' : 'ghost'} size="sm" onClick={() => setTab('structures')}>
          <Settings2 className="h-4 w-4" /> Fee Structures
        </Button>
      </div>

      {/* TAB 1: STUDENT LEDGER (Split-Pane Accounting View) */}
      {tab === 'ledger' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left Pane: Student Accounts Directory */}
          <Card className="flex flex-col overflow-hidden lg:col-span-4 lg:max-h-[780px]">
            <div className="space-y-3 border-b border-slate-100 p-4 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold tracking-tight">Student Accounts</h3>
                <button
                  type="button"
                  onClick={() => setLedgerDueOnly((v) => !v)}
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold transition cursor-pointer ${
                    ledgerDueOnly
                      ? 'bg-rose-600 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {ledgerDueOnly ? 'Due Only ✓' : 'Due Only'}
                </button>
              </div>
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  value={ledgerSearch}
                  onChange={(e) => setLedgerSearch(e.target.value)}
                  placeholder="Search student name or ID..."
                  className="h-9 pl-9 text-xs"
                />
              </div>
              <div className="flex flex-wrap gap-1">
                <button
                  type="button"
                  onClick={() => setLedgerClassFilter('ALL')}
                  className={`rounded-lg px-2 py-1 text-[11px] font-bold cursor-pointer ${
                    ledgerClassFilter === 'ALL'
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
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
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {c.short_code}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
              {ledgerStudentsFiltered.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400">
                  No students match your filters.
                </div>
              ) : (
                ledgerStudentsFiltered.map((s) => {
                  const bal = studentBalanceMap.get(s.id)?.balance || 0;
                  const active = s.id === ledgerStudentId;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setLedgerStudentId(s.id)}
                      className={`flex w-full items-center justify-between gap-2 px-4 py-3 text-left transition cursor-pointer ${
                        active
                          ? 'bg-indigo-50/90 dark:bg-indigo-950/50 border-l-4 border-l-indigo-600'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-slate-900 dark:text-white">
                          {s.full_name}
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                          <span>{s.class_name}</span>
                          <span className="font-mono text-[10px] text-slate-400">{s.student_code}</span>
                          {s.discount_type !== 'None' && s.discount_value > 0 && (
                            <span className="rounded bg-amber-100 px-1.5 py-0.2 text-[10px] font-bold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                              {s.discount_type === 'Percentage' ? `${s.discount_value}%` : `Rs.${s.discount_value}`}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        {bal > 0 ? (
                          <Badge variant="destructive" className="text-[10px]">
                            {formatNPR(bal, currency)}
                          </Badge>
                        ) : (
                          <Badge variant="success" className="text-[10px]">
                            Settled
                          </Badge>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </Card>

          {/* Right Pane: Active Student Statement */}
          <div className="space-y-4 lg:col-span-8">
            {activeLedgerStudent ? (
              <>
                <Card className="p-5">
                  <div className="flex flex-col gap-4 border-b border-slate-100 pb-4 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-start gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-indigo-600 text-base font-extrabold text-white shadow-xs">
                        {activeLedgerStudent.full_name.slice(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-lg font-extrabold">{activeLedgerStudent.full_name}</h2>
                          <span className="font-mono text-[11px] text-slate-400">{activeLedgerStudent.student_code}</span>
                          <Badge variant="secondary">{activeLedgerStudent.class_name}</Badge>
                          {activeLedgerStudent.discount_type !== 'None' && activeLedgerStudent.discount_value > 0 && (
                            <Badge variant="warning">
                              <Award className="mr-1 h-3 w-3" />
                              {activeLedgerStudent.discount_type === 'Percentage'
                                ? `${activeLedgerStudent.discount_value}%`
                                : formatNPR(activeLedgerStudent.discount_value, currency)}{' '}
                              • {activeLedgerStudent.scholarship_name || 'Discount'}
                            </Badge>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-slate-500">
                          Guardian: {activeLedgerStudent.guardian_name} • Contact: {activeLedgerStudent.contact_number}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" variant="outline" onClick={() => openSingleBillModal(activeLedgerStudent.id)}>
                        <FilePlus2 className="h-3.5 w-3.5" /> + Bill
                      </Button>
                      {oldestUnpaidInvoice && (
                        <Button
                          size="sm"
                          onClick={() => {
                            setPayInvoice(oldestUnpaidInvoice);
                            setPayAmount(oldestUnpaidInvoice.balance_amount);
                            setPayExtraDiscount(0);
                            setPayDiscountNote('');
                            setPayDate(getTodayAD());
                          }}
                        >
                          <Wallet className="h-3.5 w-3.5" /> Collect Fee
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          exportToCsv(
                            `ledger-${activeLedgerStudent.student_code}.csv`,
                            ['Date (BS)', 'Reference', 'Particulars', 'Gross', 'Discount', 'Debit (Dr)', 'Credit (Cr)', 'Balance'],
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
                        <Printer className="h-3.5 w-3.5" /> Print Statement
                      </Button>
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
                      <p className="text-[11px] font-semibold text-slate-500">Total Billed (Dr)</p>
                      <p className="mt-1 text-lg font-extrabold">{formatNPR(ledgerTotals.dr, currency)}</p>
                    </div>
                    <div className="rounded-xl bg-amber-50/70 p-3 dark:bg-amber-950/30">
                      <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">Discounts Granted</p>
                      <p className="mt-1 text-lg font-extrabold text-amber-600">{formatNPR(ledgerTotals.disc, currency)}</p>
                    </div>
                    <div className="rounded-xl bg-emerald-50/70 p-3 dark:bg-emerald-950/30">
                      <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">Total Paid (Cr)</p>
                      <p className="mt-1 text-lg font-extrabold text-emerald-600">{formatNPR(ledgerTotals.cr, currency)}</p>
                    </div>
                    <div className="rounded-xl bg-rose-50/70 p-3 dark:bg-rose-950/30">
                      <p className="text-[11px] font-semibold text-rose-700 dark:text-rose-300">Closing Balance</p>
                      <p className="mt-1 text-lg font-extrabold text-rose-600">{formatNPR(ledgerTotals.balance, currency)}</p>
                    </div>
                  </div>
                </Card>

                {/* Chronological Account Ledger Table */}
                <Card className="overflow-hidden">
                  <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5 dark:border-slate-800">
                    <span className="text-xs font-semibold text-slate-500">
                      {ledgerEntries.length} ledger entr{ledgerEntries.length === 1 ? 'y' : 'ies'}
                    </span>
                    <TableColumnToggle {...ledgerTable} />
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-bold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/50">
                          {ledgerTable.isVisible('date') && <th className={ledgerTable.cellPadClass}>Date (BS)</th>}
                          {ledgerTable.isVisible('type') && <th className={ledgerTable.cellPadClass}>Type</th>}
                          {ledgerTable.isVisible('ref') && <th className={ledgerTable.cellPadClass}>Ref / ID</th>}
                          {ledgerTable.isVisible('particulars') && <th className={ledgerTable.cellPadClass}>Particulars</th>}
                          {ledgerTable.isVisible('gross') && <th className={`${ledgerTable.cellPadClass} text-right`}>Gross</th>}
                          {ledgerTable.isVisible('discount') && <th className={`${ledgerTable.cellPadClass} text-right`}>Discount</th>}
                          {ledgerTable.isVisible('debit') && <th className={`${ledgerTable.cellPadClass} text-right`}>Debit (Dr)</th>}
                          {ledgerTable.isVisible('credit') && <th className={`${ledgerTable.cellPadClass} text-right`}>Credit (Cr)</th>}
                          {ledgerTable.isVisible('balance') && <th className={`${ledgerTable.cellPadClass} text-right`}>Balance</th>}
                          {ledgerTable.isVisible('actions') && <th className={`${ledgerTable.cellPadClass} text-right`}>Actions</th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {ledgerEntries.length === 0 ? (
                          <tr>
                            <td colSpan={Math.max(1, ledgerTable.visibleCount)} className="px-4 py-12 text-center text-slate-400">
                              No ledger transactions yet for {activeLedgerStudent.full_name}. Click &quot;+ Bill&quot; to create an invoice.
                            </td>
                          </tr>
                        ) : (
                          ledgerEntries.map((entry) => (
                            <tr key={entry.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                              {ledgerTable.isVisible('date') && (
                                <td className={`${ledgerTable.cellPadClass} text-xs font-medium text-slate-600 dark:text-slate-300`}>
                                  {adToBs(entry.dateAd).readable} BS
                                </td>
                              )}
                              {ledgerTable.isVisible('type') && (
                                <td className={ledgerTable.cellPadClass}>
                                  <span
                                    className={`inline-block w-fit rounded px-1.5 py-0.5 text-[10px] font-extrabold uppercase ${
                                      entry.paymentRef
                                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                                        : 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300'
                                    }`}
                                  >
                                    {entry.paymentRef ? 'Receipt' : 'Bill'}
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
                                  <div className="font-medium">{entry.particulars}</div>
                                  {entry.scholarshipLabel && (
                                    <div className="text-[11px] font-semibold text-amber-600">
                                      Scholarship: {entry.scholarshipLabel}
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
                                <td className={`${ledgerTable.cellPadClass} text-right font-extrabold text-rose-600`}>
                                  {formatNPR(entry.balance, currency)}
                                </td>
                              )}
                              {ledgerTable.isVisible('actions') && (
                                <td className={`${ledgerTable.cellPadClass} text-right`}>
                                  <div className="flex items-center justify-end gap-1">
                                    {entry.paymentRef && (
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        title="Print Receipt"
                                        onClick={() => {
                                          setPrintMode('receipt');
                                          setPrintPayment(entry.paymentRef!);
                                        }}
                                      >
                                        <Printer className="h-3.5 w-3.5" />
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
                </Card>
              </>
            ) : (
              <Card className="p-10 text-center text-sm text-slate-400">
                Register or select a student from the left panel to view their account ledger.
              </Card>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: INVOICES */}
      {tab === 'invoices' && (
        <div className="space-y-4">
          <Card className="grid grid-cols-1 gap-3 p-4 md:grid-cols-4">
            <div className="relative md:col-span-2">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={invSearch}
                onChange={(e) => setInvSearch(e.target.value)}
                placeholder="Search invoice #, student name or ID..."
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
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5 dark:border-slate-800">
              <span className="text-xs font-semibold text-slate-500">
                {filteredInvoices.length} invoice{filteredInvoices.length === 1 ? '' : 's'}
              </span>
              <TableColumnToggle {...invoiceTable} />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-bold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/50">
                    {invoiceTable.isVisible('invoice_number') && <th className={invoiceTable.cellPadClass}>Invoice ID</th>}
                    {invoiceTable.isVisible('student') && <th className={invoiceTable.cellPadClass}>Student</th>}
                    {invoiceTable.isVisible('month') && <th className={invoiceTable.cellPadClass}>BS Month</th>}
                    {invoiceTable.isVisible('discount') && <th className={`${invoiceTable.cellPadClass} text-right`}>Discount</th>}
                    {invoiceTable.isVisible('total') && <th className={`${invoiceTable.cellPadClass} text-right`}>Net Total</th>}
                    {invoiceTable.isVisible('paid') && <th className={`${invoiceTable.cellPadClass} text-right`}>Paid</th>}
                    {invoiceTable.isVisible('balance') && <th className={`${invoiceTable.cellPadClass} text-right`}>Balance</th>}
                    {invoiceTable.isVisible('status') && <th className={invoiceTable.cellPadClass}>Status</th>}
                    {invoiceTable.isVisible('actions') && <th className={`${invoiceTable.cellPadClass} text-right`}>Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredInvoices.length === 0 ? (
                    <tr>
                      <td colSpan={Math.max(1, invoiceTable.visibleCount)} className="px-4 py-10 text-center text-slate-400">
                        No fee invoices found.
                      </td>
                    </tr>
                  ) : (
                    filteredInvoices.map((inv) => (
                      <tr key={inv.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                        {invoiceTable.isVisible('invoice_number') && (
                          <td className={`${invoiceTable.cellPadClass} font-mono text-[11px] text-slate-400`}>
                            {inv.invoice_number}
                          </td>
                        )}
                        {invoiceTable.isVisible('student') && (
                          <td className={invoiceTable.cellPadClass}>
                            <div className="font-bold">{inv.student_name}</div>
                            <div className="text-xs text-slate-500">
                              {inv.class_name} <span className="font-mono text-[10px] text-slate-400">{inv.student_code}</span>
                            </div>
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
                          <td className={`${invoiceTable.cellPadClass} text-right text-emerald-600`}>{formatNPR(inv.paid_amount, currency)}</td>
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

      {/* TAB 3: PAYMENT RECEIPTS */}
      {tab === 'payments' && (
        <div className="space-y-4">
          <Card className="p-4">
            <div className="relative max-w-md">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={paySearch}
                onChange={(e) => setPaySearch(e.target.value)}
                placeholder="Search receipt #, student name or ID..."
                className="pl-9"
              />
            </div>
          </Card>

          <Card className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5 dark:border-slate-800">
              <span className="text-xs font-semibold text-slate-500">
                {filteredPayments.length} receipt{filteredPayments.length === 1 ? '' : 's'}
              </span>
              <TableColumnToggle {...receiptTable} />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-bold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/50">
                    {receiptTable.isVisible('receipt_number') && <th className={receiptTable.cellPadClass}>Receipt ID</th>}
                    {receiptTable.isVisible('date') && <th className={receiptTable.cellPadClass}>Date (BS)</th>}
                    {receiptTable.isVisible('student') && <th className={receiptTable.cellPadClass}>Student</th>}
                    {receiptTable.isVisible('invoice_number') && <th className={receiptTable.cellPadClass}>Invoice ID</th>}
                    {receiptTable.isVisible('method') && <th className={receiptTable.cellPadClass}>Method</th>}
                    {receiptTable.isVisible('amount') && <th className={`${receiptTable.cellPadClass} text-right`}>Amount Paid</th>}
                    {receiptTable.isVisible('actions') && <th className={`${receiptTable.cellPadClass} text-right`}>Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredPayments.length === 0 ? (
                    <tr><td colSpan={Math.max(1, receiptTable.visibleCount)} className="px-4 py-10 text-center text-slate-400">No payments recorded yet.</td></tr>
                  ) : (
                    filteredPayments.map((p) => (
                      <tr key={p.id}>
                        {receiptTable.isVisible('receipt_number') && (
                          <td className={`${receiptTable.cellPadClass} font-mono text-[11px] text-slate-400`}>{p.receipt_number}</td>
                        )}
                        {receiptTable.isVisible('date') && (
                          <td className={receiptTable.cellPadClass}>{adToBs(p.payment_date).readable} BS</td>
                        )}
                        {receiptTable.isVisible('student') && (
                          <td className={receiptTable.cellPadClass}>
                            <div className="font-bold">{p.student_name}</div>
                            <div className="font-mono text-[10px] text-slate-400">{p.student_code}</div>
                          </td>
                        )}
                        {receiptTable.isVisible('invoice_number') && (
                          <td className={`${receiptTable.cellPadClass} font-mono text-[11px] text-slate-400`}>{p.invoice_number}</td>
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
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  setPrintMode('receipt');
                                  setPrintPayment(p);
                                }}
                              >
                                <Printer className="h-3.5 w-3.5" /> Receipt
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

      {/* TAB 4: FEE STRUCTURES */}
      {tab === 'structures' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {classes.map((c) => {
            const st = getStructureForClass(c.id);
            return (
              <Card key={c.id}>
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <CardTitle>{c.name}</CardTitle>
                    <Badge>{c.short_code}</Badge>
                  </div>
                  <CardDescription>Default monthly &amp; admission fee rates for {currentSession?.name || 'current session'}</CardDescription>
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
                      <label className="mb-1 block text-xs font-bold">Miscellaneous / Annual ({currency})</label>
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

      {/* Bulk Monthly Bill Generation Dialog */}
      <Dialog
        open={genOpen}
        onOpenChange={setGenOpen}
        title="Generate Monthly Fee Bills"
        description="Automatically applies each student's configured scholarship or fixed discount."
        maxWidthClass="max-w-md"
      >
        <form onSubmit={generateMonthlyInvoices} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-bold">Target Class</label>
            <Select value={genClassId} onChange={(e) => setGenClassId(e.target.value)}>
              <option value="ALL">All Classes (PG to Grade One)</option>
              {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold">BS Year</label>
              <Select value={genYearBs} onChange={(e) => setGenYearBs(Number(e.target.value))}>
                {[2082, 2083, 2084, 2085].map((y) => <option key={y} value={y}>{y} BS</option>)}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">BS Month</label>
              <Select value={genMonthBs} onChange={(e) => setGenMonthBs(Number(e.target.value))}>
                {BS_MONTHS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
              </Select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">Due Date (BS)</label>
            <BSDatePicker value={genDueDate} onChange={setGenDueDate} />
          </div>
          <div className="space-y-2 rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-800">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={includeOther} onChange={(e) => setIncludeOther(e.target.checked)} />
              Include Other Monthly Charges
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={includeAdmission} onChange={(e) => setIncludeAdmission(e.target.checked)} />
              Include Admission Fee (New Admissions)
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setGenOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={saving}>{saving ? 'Generating...' : 'Generate Bills'}</Button>
          </div>
        </form>
      </Dialog>

      {/* Single Student Bill Dialog */}
      <Dialog
        open={singleOpen}
        onOpenChange={setSingleOpen}
        title="Create Student Fee Bill"
        description="Pre-fills class fees and student scholarship/discount; adjust amounts if needed."
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={createSingleBill} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-bold">Student *</label>
            <Select required value={sbStudentId} onChange={(e) => handleSingleBillStudentChange(e.target.value)}>
              <option value="">-- Choose Student --</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.student_code} — {s.full_name} ({s.class_name})
                </option>
              ))}
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold">BS Year</label>
              <Select value={sbYearBs} onChange={(e) => setSbYearBs(Number(e.target.value))}>
                {[2082, 2083, 2084, 2085].map((y) => <option key={y} value={y}>{y} BS</option>)}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">BS Month</label>
              <Select value={sbMonthBs} onChange={(e) => setSbMonthBs(Number(e.target.value))}>
                {BS_MONTHS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
              </Select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold">Due Date (BS)</label>
            <BSDatePicker value={sbDueDate} onChange={setSbDueDate} />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold">Tuition ({currency})</label>
              <Input type="number" min={0} value={sbTuition} onChange={(e) => setSbTuition(Number(e.target.value))} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">Admission ({currency})</label>
              <Input type="number" min={0} value={sbAdmission} onChange={(e) => setSbAdmission(Number(e.target.value))} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">Other ({currency})</label>
              <Input type="number" min={0} value={sbOther} onChange={(e) => setSbOther(Number(e.target.value))} />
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

          <div className="flex items-center justify-between rounded-xl bg-slate-100 px-4 py-3 text-sm font-bold dark:bg-slate-800">
            <span>Net Billable Amount:</span>
            <span className="text-lg text-indigo-600 dark:text-indigo-400">
              {formatNPR(Math.max(0, sbTuition + sbAdmission + sbOther - sbDiscount), currency)}
            </span>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold">Remarks</label>
            <Input value={sbRemarks} onChange={(e) => setSbRemarks(e.target.value)} placeholder="Optional note" />
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setSingleOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Create Bill'}</Button>
          </div>
        </form>
      </Dialog>

      {/* Collect Payment Dialog */}
      <Dialog
        open={Boolean(payInvoice)}
        onOpenChange={(o) => !o && setPayInvoice(null)}
        title="Collect Fee Payment"
        maxWidthClass="max-w-md"
      >
        {payInvoice && (() => {
          const safeExtra = Math.min(payInvoice.balance_amount, Math.max(0, Number(payExtraDiscount) || 0));
          const effectiveDue = Math.max(0, payInvoice.balance_amount - safeExtra);
          return (
            <form onSubmit={handleRecordPayment} className="space-y-4">
              <div className="rounded-xl bg-slate-50 p-3.5 text-sm dark:bg-slate-800">
                <p className="font-bold">{payInvoice.student_name} ({payInvoice.student_code})</p>
                <p className="text-xs text-slate-500">
                  {payInvoice.invoice_number} • {getBSMonthName(payInvoice.billing_month_bs)} {payInvoice.billing_year_bs} BS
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
                  {safeExtra > 0 && (
                    <div className="flex justify-between font-bold text-emerald-700">
                      <span>Payable After Spot Discount:</span>
                      <span>{formatNPR(effectiveDue, currency)}</span>
                    </div>
                  )}
                </div>
              </div>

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
                      setPayAmount(Math.max(0, payInvoice.balance_amount - d));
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
                <label className="mb-1 block text-xs font-bold">Amount Paid ({currency}) *</label>
                <Input
                  type="number"
                  step="0.01"
                  max={effectiveDue}
                  min={safeExtra > 0 ? 0 : 1}
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(Number(e.target.value))}
                />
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
                <Button type="submit" disabled={saving}>{saving ? 'Recording...' : 'Save & Print Receipt'}</Button>
              </div>
            </form>
          );
        })()}
      </Dialog>

      {/* Printable Payment Receipt */}
      <Dialog
        open={Boolean(printPayment) && printMode === 'receipt'}
        onOpenChange={(o) => !o && setPrintPayment(null)}
        title="Official Fee Receipt"
        maxWidthClass="max-w-xl"
      >
        {printPayment && (() => {
          const grossSum =
            printPayment.tuition_amount +
            printPayment.admission_amount +
            printPayment.exam_amount +
            printPayment.other_amount;
          const grossSubtotal = grossSum > 0 ? grossSum : printPayment.invoice_total + printPayment.discount_amount;
          return (
            <div>
              <div className="no-print mb-4 flex justify-end">
                <Button onClick={() => window.print()}>
                  <Printer className="h-4 w-4" /> Print Receipt
                </Button>
              </div>
              <div id="printable-document" className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 text-slate-900">
                <div className="flex items-start justify-between border-b-2 border-slate-800 pb-4">
                  <div>
                    <h2 className="text-xl font-extrabold">{settings?.school_name || 'Montessori School'}</h2>
                    <p className="text-xs text-slate-500">{settings?.address} • {settings?.phone}</p>
                    <p className="text-[11px] text-slate-400">{settings?.email}</p>
                  </div>
                  <div className="text-right">
                    <span className="inline-block rounded border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-indigo-700">
                      Official Fee Receipt
                    </span>
                    <p className="mt-1.5 text-sm font-extrabold">{printPayment.receipt_number}</p>
                    <p className="text-xs text-slate-500">{adToBs(printPayment.payment_date).readable} BS</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                  <div><span className="text-slate-500">Student:</span> <strong className="text-sm">{printPayment.student_name}</strong></div>
                  <div className="text-right"><span className="text-slate-500">Student ID:</span> <strong>{printPayment.student_code}</strong></div>
                  <div><span className="text-slate-500">Invoice Ref:</span> <strong>{printPayment.invoice_number}</strong></div>
                  <div className="text-right">
                    <span className="text-slate-500">Billing Period:</span>{' '}
                    <strong>
                      {printPayment.billing_month_bs ? `${getBSMonthName(printPayment.billing_month_bs)} ${printPayment.billing_year_bs} BS` : '-'}
                    </strong>
                  </div>
                </div>

                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b-2 border-slate-300 text-xs font-bold uppercase text-slate-500">
                      <th className="py-2 text-left">Fee Particulars</th>
                      <th className="py-2 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {printPayment.tuition_amount > 0 && (
                      <tr><td className="py-1.5">Monthly Tuition Fee</td><td className="py-1.5 text-right">{formatNPR(printPayment.tuition_amount, currency)}</td></tr>
                    )}
                    {printPayment.admission_amount > 0 && (
                      <tr><td className="py-1.5">Admission Fee</td><td className="py-1.5 text-right">{formatNPR(printPayment.admission_amount, currency)}</td></tr>
                    )}
                    {printPayment.exam_amount > 0 && (
                      <tr><td className="py-1.5">Annual / Misc Fee</td><td className="py-1.5 text-right">{formatNPR(printPayment.exam_amount, currency)}</td></tr>
                    )}
                    {printPayment.other_amount > 0 && (
                      <tr><td className="py-1.5">Other Monthly Charges</td><td className="py-1.5 text-right">{formatNPR(printPayment.other_amount, currency)}</td></tr>
                    )}
                    <tr className="bg-slate-50/70 font-semibold">
                      <td className="py-1.5 pl-2">Gross Fee Subtotal</td>
                      <td className="py-1.5 pr-2 text-right">{formatNPR(grossSubtotal, currency)}</td>
                    </tr>
                    <tr className={printPayment.discount_amount > 0 ? 'bg-amber-50/60 font-semibold text-amber-800' : 'text-slate-500'}>
                      <td className="py-1.5 pl-2">
                        Less: Scholarship / Discount
                        {printPayment.scholarship_label ? ` (${printPayment.scholarship_label})` : ''}
                      </td>
                      <td className="py-1.5 pr-2 text-right">
                        {printPayment.discount_amount > 0
                          ? `- ${formatNPR(printPayment.discount_amount, currency)}`
                          : formatNPR(0, currency)}
                      </td>
                    </tr>
                    <tr className="border-t border-slate-300 font-bold">
                      <td className="py-2 pl-2">Net Payable Amount</td>
                      <td className="py-2 pr-2 text-right">{formatNPR(printPayment.invoice_total, currency)}</td>
                    </tr>
                    <tr className="bg-emerald-50 font-extrabold text-emerald-800">
                      <td className="py-2 pl-2">
                        Amount Collected ({printPayment.payment_method}
                        {printPayment.reference_number ? ` • Ref: ${printPayment.reference_number}` : ''})
                      </td>
                      <td className="py-2 pr-2 text-right">{formatNPR(printPayment.amount_paid, currency)}</td>
                    </tr>
                    <tr>
                      <td className="py-1.5 pl-2 text-xs text-slate-600">Remaining Invoice Balance Due</td>
                      <td className="py-1.5 pr-2 text-right text-xs font-extrabold text-rose-600">
                        {formatNPR(printPayment.invoice_balance, currency)}
                      </td>
                    </tr>
                  </tbody>
                </table>

                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                  <div><strong>Amount in Words:</strong> {numberToWordsNPR(printPayment.amount_paid)}</div>
                  {printPayment.remarks && (
                    <div className="mt-1 text-slate-600"><strong>Remarks:</strong> {printPayment.remarks}</div>
                  )}
                </div>

                <div className="mt-10 flex justify-between pt-6 text-xs text-slate-500">
                  <div className="w-40 border-t border-slate-400 pt-1 text-center">Parent / Guardian</div>
                  <div className="w-40 border-t border-slate-400 pt-1 text-center">Cashier / Accountant</div>
                </div>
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
              <div className="flex items-start justify-between border-b-2 border-slate-800 pb-4">
                <div>
                  <h2 className="text-xl font-extrabold">{settings?.school_name || 'Montessori School'}</h2>
                  <p className="text-xs text-slate-500">{settings?.address} • {settings?.phone}</p>
                </div>
                <div className="text-right">
                  <p className="text-xs font-bold uppercase text-indigo-700">Student Account Ledger</p>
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
                      </td>
                      <td className="py-1.5 text-right">{e.gross > 0 ? formatNPR(e.gross, currency) : '-'}</td>
                      <td className="py-1.5 text-right text-amber-700">{e.discount > 0 ? `- ${formatNPR(e.discount, currency)}` : '-'}</td>
                      <td className="py-1.5 text-right">{e.debit > 0 ? formatNPR(e.debit, currency) : '-'}</td>
                      <td className="py-1.5 text-right text-emerald-700">{e.credit > 0 ? formatNPR(e.credit, currency) : '-'}</td>
                      <td className="py-1.5 text-right font-bold">{formatNPR(e.balance, currency)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-slate-800 font-extrabold">
                    <td colSpan={4} className="py-2">Totals</td>
                    <td className="py-2 text-right text-amber-700">{formatNPR(ledgerTotals.disc, currency)}</td>
                    <td className="py-2 text-right">{formatNPR(ledgerTotals.dr, currency)}</td>
                    <td className="py-2 text-right text-emerald-700">{formatNPR(ledgerTotals.cr, currency)}</td>
                    <td className="py-2 text-right text-rose-700">{formatNPR(ledgerTotals.balance, currency)}</td>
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
