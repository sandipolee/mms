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
  Edit2,
  Power,
  X,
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
import { PrintableReceipt } from '@/components/fees/printable-receipt';
import {
  TableColumnToggle,
  useTableCustomization,
  type ColumnDef,
} from '@/components/ui/table-column-toggle';
import type {
  AcademicSession,
  ClassFeeRate,
  DiscountType,
  FeeCategory,
  FeeCategoryType,
  FeeFrequency,
  FeeStructure,
  InvoiceLineItem,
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
  academic_session_id?: string;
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
  line_items?: InvoiceLineItem[];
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
  line_items?: InvoiceLineItem[];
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
  monthlyFeeBase: number,
  grossTotal: number
): { discountAmount: number; label: string | null } {
  if (student.discount_type === 'None' || !student.discount_value || grossTotal <= 0) {
    return { discountAmount: 0, label: null };
  }
  let rawDiscount = 0;
  let autoTag = '';
  if (student.discount_type === 'Percentage') {
    const pct = Math.min(100, Math.max(0, Number(student.discount_value)));
    rawDiscount = Math.round((monthlyFeeBase * pct) / 100);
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
  sessions,
  currentSession,
  initialStructures,
  initialCategories,
  initialRates,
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
  sessions: AcademicSession[];
  currentSession: AcademicSession | null;
  initialStructures: FeeStructure[];
  initialCategories: FeeCategory[];
  initialRates: ClassFeeRate[];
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
  const [categories, setCategories] = useState<FeeCategory[]>(initialCategories);
  const [rates, setRates] = useState<ClassFeeRate[]>(initialRates);
  const [rateSessionId, setRateSessionId] = useState<string>(currentSession?.id || sessions[0]?.id || '');

  // Category CRUD modal state
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [catName, setCatName] = useState('');
  const [catType, setCatType] = useState<FeeCategoryType>('Other');
  const [catFreq, setCatFreq] = useState<FeeFrequency>('Recurring');
  const [catDiscountable, setCatDiscountable] = useState(false);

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

  // 3-Step Bulk Monthly Fee Generation State
  const [genStep, setGenStep] = useState<1 | 2>(1);
  const [genSessionId, setGenSessionId] = useState<string>(currentSession?.id || sessions[0]?.id || '');
  const [genSelectedClassIds, setGenSelectedClassIds] = useState<string[]>(() => classes.map((c) => c.id));
  const [genStudentScope, setGenStudentScope] = useState<'all' | 'specific'>('all');
  const [genPickedStudentIds, setGenPickedStudentIds] = useState<string[]>([]);
  const [genYearBs, setGenYearBs] = useState(todayBs.year);
  const [genMonthBs, setGenMonthBs] = useState(todayBs.month);
  const [genDueDate, setGenDueDate] = useState(getTodayAD());
  const [genTitle, setGenTitle] = useState(`Monthly Fee — ${getBSMonthName(todayBs.month)} ${todayBs.year} BS`);
  const [genTitleEdited, setGenTitleEdited] = useState(false);
  const [genSelectedCategoryIds, setGenSelectedCategoryIds] = useState<string[]>(() =>
    initialCategories.filter((c) => c.is_active && (c.fee_type === 'Monthly' || c.code === 'other_charges')).map((c) => c.id)
  );
  const [fallbackMonthlyFee, setFallbackMonthlyFee] = useState(0);
  const [genCustomLabel, setGenCustomLabel] = useState('');
  const [genCustomAmount, setGenCustomAmount] = useState(0);
  const [genApplyDiscount, setGenApplyDiscount] = useState(true);
  const [genApplyAdvance, setGenApplyAdvance] = useState(true);
  const [genSkipExisting, setGenSkipExisting] = useState(true);
  const [genRemovedStudentIds, setGenRemovedStudentIds] = useState<string[]>([]);
  const [genDeselectedStudentIds, setGenDeselectedStudentIds] = useState<string[]>([]);
  const [confirmGenOpen, setConfirmGenOpen] = useState(false);
  const [genResultSummary, setGenResultSummary] = useState<{
    count: number;
    total: number;
    title: string;
    monthLabel: string;
    sessionName: string;
    notes: string[];
  } | null>(null);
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

  function getRateRecord(sessionId: string, cid: string, catId: string) {
    return rates.find(
      (r) => r.academic_session_id === sessionId && r.class_id === cid && r.fee_category_id === catId
    );
  }

  function getRateAmount(sessionId: string, cid: string, cat: FeeCategory): number {
    const rec = getRateRecord(sessionId, cid, cat.id);
    if (rec) return Number(rec.amount || 0);
    // Fallback to legacy fee_structures if no explicit class_fee_rates row exists yet
    if (sessionId === currentSession?.id) {
      const fs = getStructureForClass(cid);
      if (cat.code === 'monthly_fee') return Number(fs.monthly_tuition_fee || 0);
      if (cat.code === 'admission_fee') return Number(fs.admission_fee || 0);
      if (cat.code === 'exam_fee') return Number(fs.examination_fee || 0);
      if (cat.code === 'other_charges') return Number(fs.other_charges || 0);
    }
    return 0;
  }

  function isRateEnabled(sessionId: string, cid: string, catId: string): boolean {
    const rec = getRateRecord(sessionId, cid, catId);
    return rec ? rec.is_enabled : true;
  }

  function updateMatrixAmount(sessionId: string, cid: string, catId: string, val: number) {
    setRates((prev) => {
      const idx = prev.findIndex(
        (r) => r.academic_session_id === sessionId && r.class_id === cid && r.fee_category_id === catId
      );
      if (idx >= 0) {
        return prev.map((r, i) => (i === idx ? { ...r, amount: Math.max(0, val) } : r));
      }
      return [
        ...prev,
        {
          id: `tmp-${sessionId}-${cid}-${catId}`,
          academic_session_id: sessionId,
          class_id: cid,
          fee_category_id: catId,
          amount: Math.max(0, val),
          is_enabled: true,
        },
      ];
    });
  }

  function toggleMatrixEnabled(sessionId: string, cid: string, catId: string) {
    const current = isRateEnabled(sessionId, cid, catId);
    setRates((prev) => {
      const idx = prev.findIndex(
        (r) => r.academic_session_id === sessionId && r.class_id === cid && r.fee_category_id === catId
      );
      if (idx >= 0) {
        return prev.map((r, i) => (i === idx ? { ...r, is_enabled: !current } : r));
      }
      const cat = categories.find((c) => c.id === catId);
      return [
        ...prev,
        {
          id: `tmp-${sessionId}-${cid}-${catId}`,
          academic_session_id: sessionId,
          class_id: cid,
          fee_category_id: catId,
          amount: cat ? getRateAmount(sessionId, cid, cat) : 0,
          is_enabled: !current,
        },
      ];
    });
  }

  async function saveClassMatrixRates(cid: string) {
    if (!rateSessionId) return;
    setSaving(true);
    try {
      const upserts = categories.map((cat) => ({
        academic_session_id: rateSessionId,
        class_id: cid,
        fee_category_id: cat.id,
        amount: getRateAmount(rateSessionId, cid, cat),
        is_enabled: isRateEnabled(rateSessionId, cid, cat.id),
      }));

      const { data: savedRates, error } = await supabase
        .from('class_fee_rates')
        .upsert(upserts, { onConflict: 'academic_session_id,class_id,fee_category_id' })
        .select('*');
      if (error) throw error;

      if (savedRates) {
        setRates((prev) => {
          const other = prev.filter((r) => !(r.academic_session_id === rateSessionId && r.class_id === cid));
          return [...other, ...(savedRates as ClassFeeRate[])];
        });
      }

      // Sync core codes back into legacy fee_structures for backwards compatibility
      const monthlyCat = categories.find((c) => c.code === 'monthly_fee' || c.fee_type === 'Monthly');
      const admCat = categories.find((c) => c.code === 'admission_fee');
      const examCat = categories.find((c) => c.code === 'exam_fee');
      const otherCat = categories.find((c) => c.code === 'other_charges');
      const mAmt = monthlyCat && isRateEnabled(rateSessionId, cid, monthlyCat.id) ? getRateAmount(rateSessionId, cid, monthlyCat) : 0;
      const aAmt = admCat && isRateEnabled(rateSessionId, cid, admCat.id) ? getRateAmount(rateSessionId, cid, admCat) : 0;
      const eAmt = examCat && isRateEnabled(rateSessionId, cid, examCat.id) ? getRateAmount(rateSessionId, cid, examCat) : 0;
      const oAmt = otherCat && isRateEnabled(rateSessionId, cid, otherCat.id) ? getRateAmount(rateSessionId, cid, otherCat) : 0;

      await supabase.from('fee_structures').upsert(
        {
          class_id: cid,
          academic_session_id: rateSessionId,
          monthly_tuition_fee: mAmt,
          admission_fee: aAmt,
          examination_fee: eAmt,
          other_charges: oAmt,
        },
        { onConflict: 'class_id,academic_session_id' }
      );
      setStructures((prev) => {
        const exists = prev.some((s) => s.class_id === cid && s.academic_session_id === rateSessionId);
        const nextRow: FeeStructure = {
          id: prev.find((s) => s.class_id === cid && s.academic_session_id === rateSessionId)?.id || `fs-${cid}`,
          class_id: cid,
          academic_session_id: rateSessionId,
          monthly_tuition_fee: mAmt,
          admission_fee: aAmt,
          examination_fee: eAmt,
          other_charges: oAmt,
        };
        return exists
          ? prev.map((s) => (s.class_id === cid && s.academic_session_id === rateSessionId ? nextRow : s))
          : [...prev, nextRow];
      });
      toast.success('Class fee structure saved');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save fee structure');
    } finally {
      setSaving(false);
    }
  }

  function openNewCategoryModal() {
    setEditingCatId(null);
    setCatName('');
    setCatType('Other');
    setCatFreq('Recurring');
    setCatDiscountable(false);
    setCatModalOpen(true);
  }

  function openEditCategoryModal(cat: FeeCategory) {
    setEditingCatId(cat.id);
    setCatName(cat.name);
    setCatType(cat.fee_type);
    setCatFreq(cat.frequency);
    setCatDiscountable(cat.is_discountable);
    setCatModalOpen(true);
  }

  async function saveCategory(e: React.FormEvent) {
    e.preventDefault();
    const cleanName = catName.trim();
    if (!cleanName) return;
    setSaving(true);
    try {
      if (editingCatId) {
        const { data, error } = await supabase
          .from('fee_categories')
          .update({
            name: cleanName,
            fee_type: catType,
            frequency: catFreq,
            is_discountable: catDiscountable,
          })
          .eq('id', editingCatId)
          .select('*')
          .single();
        if (error) throw error;
        setCategories((prev) => prev.map((c) => (c.id === editingCatId ? (data as FeeCategory) : c)));
        toast.success(`Fee category "${cleanName}" updated`);
      } else {
        const slugBase = cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'fee_cat';
        const code = `${slugBase}_${Date.now().toString().slice(-4)}`;
        const { data, error } = await supabase
          .from('fee_categories')
          .insert({
            name: cleanName,
            code,
            fee_type: catType,
            frequency: catFreq,
            is_discountable: catDiscountable,
            is_active: true,
            sort_order: categories.length + 1,
          })
          .select('*')
          .single();
        if (error) throw error;
        const created = data as FeeCategory;
        setCategories((prev) => [...prev, created]);
        toast.success(`Added fee category "${cleanName}"`);
      }
      setCatModalOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save fee category');
    } finally {
      setSaving(false);
    }
  }

  async function toggleCategoryActive(cat: FeeCategory) {
    setSaving(true);
    try {
      const { error } = await supabase
        .from('fee_categories')
        .update({ is_active: !cat.is_active })
        .eq('id', cat.id);
      if (error) throw error;
      setCategories((prev) => prev.map((c) => (c.id === cat.id ? { ...c, is_active: !c.is_active } : c)));
      toast.success(`${cat.name} ${!cat.is_active ? 'enabled' : 'disabled'}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update category status');
    } finally {
      setSaving(false);
    }
  }

  async function deleteCategory(cat: FeeCategory) {
    const usedInInvoices = invoices.some(
      (inv) => Array.isArray(inv.line_items) && inv.line_items.some((li) => li.category_id === cat.id || li.code === cat.code)
    );
    const hasConfiguredRates = rates.some((r) => r.fee_category_id === cat.id && Number(r.amount) > 0);
    if (usedInInvoices || hasConfiguredRates) {
      toast.error(
        `Cannot delete "${cat.name}" because it has existing rates or financial invoices. Disable it instead to keep history intact.`
      );
      return;
    }
    if (!window.confirm(`Delete unused fee category "${cat.name}"?`)) return;
    setSaving(true);
    try {
      await supabase.from('class_fee_rates').delete().eq('fee_category_id', cat.id);
      const { error } = await supabase.from('fee_categories').delete().eq('id', cat.id);
      if (error) throw error;
      setCategories((prev) => prev.filter((c) => c.id !== cat.id));
      setRates((prev) => prev.filter((r) => r.fee_category_id !== cat.id));
      setGenSelectedCategoryIds((prev) => prev.filter((id) => id !== cat.id));
      toast.success(`Deleted fee category "${cat.name}"`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete fee category');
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
        .select('*, students(student_code, full_name), fee_invoices(invoice_number, invoice_title, billing_month_bs, billing_year_bs, total_amount, discount_amount, scholarship_label, tuition_amount, admission_amount, exam_amount, other_amount, custom_charge_label, custom_charge_amount, line_items, advance_applied, balance_amount)')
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
          academic_session_id: i.academic_session_id,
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
          line_items: Array.isArray(i.line_items) ? (i.line_items as InvoiceLineItem[]) : [],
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
          line_items?: InvoiceLineItem[];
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
          line_items: Array.isArray(inv?.line_items) ? inv!.line_items : [],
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
    setGenStep(1);
    setGenResultSummary(null);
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

  // Pure Client-Side 3-Step Student-Wise Preview Computation (zero DB writes)
  const bulkPreview = useMemo(() => {
    const activeCats = categories.filter((c) => c.is_active && genSelectedCategoryIds.includes(c.id));
    const classFiltered = students.filter(
      (s) => s.class_id && genSelectedClassIds.includes(s.class_id)
    );
    const scopeFiltered =
      genStudentScope === 'specific'
        ? classFiltered.filter((s) => genPickedStudentIds.includes(s.id))
        : classFiltered;

    const alreadyBilledStudentIds = new Set(
      invoices
        .filter((inv) => inv.billing_year_bs === genYearBs && inv.billing_month_bs === genMonthBs)
        .map((inv) => inv.student_id)
    );

    const customLabel = genCustomLabel.trim() || 'Custom Adjustment';
    const customAmt = Math.max(0, Number(genCustomAmount) || 0);
    const fallbackAmt = Math.max(0, Number(fallbackMonthlyFee) || 0);

    let alreadyBilledCount = 0;
    const missingMap = new Map<string, { name: string; count: number }>();

    interface StudentPreviewRow {
      student: BillingStudent;
      items: InvoiceLineItem[];
      monthlyAmt: number;
      admissionAmt: number;
      examAmt: number;
      otherAmt: number;
      gross: number;
      scholarshipLabel: string | null;
      discountAmount: number;
      netTotal: number;
      advanceAvailable: number;
      advanceApplied: number;
      finalPayable: number;
    }

    const previewRows: StudentPreviewRow[] = [];

    for (const st of scopeFiltered) {
      if (genRemovedStudentIds.includes(st.id)) continue;
      if (genSkipExisting && alreadyBilledStudentIds.has(st.id)) {
        alreadyBilledCount++;
        continue;
      }

      const items: InvoiceLineItem[] = [];
      let monthlyAmt = 0;
      let admissionAmt = 0;
      let examAmt = 0;
      let otherAmt = 0;
      let discountBase = 0;

      for (const cat of activeCats) {
        if (!isRateEnabled(genSessionId, st.class_id!, cat.id)) continue;
        let amt = getRateAmount(genSessionId, st.class_id!, cat);
        if (cat.fee_type === 'Monthly' && amt <= 0 && fallbackAmt > 0) {
          amt = fallbackAmt;
        }
        if (amt <= 0) {
          if (cat.fee_type === 'Monthly') {
            const cur = missingMap.get(st.class_id!) || { name: st.class_name, count: 0 };
            cur.count++;
            missingMap.set(st.class_id!, cur);
          }
          continue;
        }
        items.push({
          category_id: cat.id,
          code: cat.code,
          name: cat.name,
          fee_type: cat.fee_type,
          amount: amt,
        });
        if (cat.fee_type === 'Monthly') monthlyAmt += amt;
        else if (cat.fee_type === 'Admission') admissionAmt += amt;
        else if (cat.fee_type === 'Examination') examAmt += amt;
        else otherAmt += amt;

        if (cat.is_discountable) discountBase += amt;
      }

      if (customAmt > 0) {
        items.push({
          category_id: null,
          code: 'custom_adjustment',
          name: customLabel,
          fee_type: 'Other',
          amount: customAmt,
        });
      }

      const gross = items.reduce((s, x) => s + x.amount, 0);
      if (gross <= 0) continue;

      const { discountAmount, label } = genApplyDiscount
        ? computeStudentDiscount(st, discountBase > 0 ? discountBase : gross, gross)
        : { discountAmount: 0, label: null };
      const netTotal = Math.max(0, gross - discountAmount);
      const availAdv = studentAdvanceMap.get(st.id)?.available || 0;
      const advApplied = genApplyAdvance ? Math.min(availAdv, netTotal) : 0;
      const finalPayable = Math.max(0, netTotal - advApplied);

      previewRows.push({
        student: st,
        items,
        monthlyAmt,
        admissionAmt,
        examAmt,
        otherAmt,
        gross,
        scholarshipLabel: label,
        discountAmount,
        netTotal,
        advanceAvailable: availAdv,
        advanceApplied: advApplied,
        finalPayable,
      });
    }

    const selectedRows = previewRows.filter((r) => !genDeselectedStudentIds.includes(r.student.id));
    const totalGross = selectedRows.reduce((s, r) => s + r.gross, 0);
    const totalDiscount = selectedRows.reduce((s, r) => s + r.discountAmount, 0);
    const totalNet = selectedRows.reduce((s, r) => s + r.netTotal, 0);
    const totalAdvanceApplied = selectedRows.reduce((s, r) => s + r.advanceApplied, 0);
    const totalPayable = selectedRows.reduce((s, r) => s + r.finalPayable, 0);

    return {
      alreadyBilledStudentIds,
      alreadyBilledCount,
      previewRows,
      selectedRows,
      selectedCount: selectedRows.length,
      totalGross,
      totalDiscount,
      totalNet,
      totalAdvanceApplied,
      totalPayable,
      missingStructureClasses: Array.from(missingMap.values()),
    };
  }, [
    categories,
    genSelectedCategoryIds,
    students,
    genSelectedClassIds,
    genStudentScope,
    genPickedStudentIds,
    invoices,
    genYearBs,
    genMonthBs,
    genCustomLabel,
    genCustomAmount,
    fallbackMonthlyFee,
    genRemovedStudentIds,
    genSkipExisting,
    genSessionId,
    rates,
    structures,
    genApplyDiscount,
    genApplyAdvance,
    studentAdvanceMap,
    genDeselectedStudentIds,
  ]);

  async function confirmGenerateMonthlyInvoices() {
    if (!genSessionId) return;
    if (bulkPreview.selectedRows.length === 0) {
      toast.error('Select at least one student to generate bills');
      return;
    }

    const effectiveTitle =
      genTitle.trim() || `Monthly Fee — ${getBSMonthName(genMonthBs)} ${genYearBs} BS`;
    const customLabel = genCustomLabel.trim() || 'Custom Adjustment';
    const customAmt = Math.max(0, Number(genCustomAmount) || 0);
    const batchSuffix = Date.now().toString().slice(-4);
    const sessionName = sessions.find((s) => s.id === genSessionId)?.name || `${genYearBs} BS`;

    setSaving(true);
    try {
      let advSettledCount = 0;
      const rows = bulkPreview.selectedRows.map((row, i) => {
        if (row.advanceApplied > 0) advSettledCount++;
        const status =
          row.netTotal === 0 || row.advanceApplied >= row.netTotal
            ? 'Paid'
            : row.advanceApplied > 0
              ? 'Partial'
              : 'Unpaid';
        return {
          invoice_number: `INV-${genYearBs}-${String(genMonthBs).padStart(2, '0')}-${String(i + 1).padStart(3, '0')}-${row.student.id.slice(0, 4).toUpperCase()}-${batchSuffix}`,
          invoice_title: effectiveTitle,
          student_id: row.student.id,
          class_id: row.student.class_id!,
          academic_session_id: genSessionId,
          billing_month_bs: genMonthBs,
          billing_year_bs: genYearBs,
          due_date: genDueDate,
          tuition_amount: row.monthlyAmt,
          admission_amount: row.admissionAmt,
          exam_amount: row.examAmt,
          other_amount: row.otherAmt,
          custom_charge_label: customAmt > 0 ? customLabel : null,
          custom_charge_amount: customAmt,
          line_items: row.items,
          advance_applied: row.advanceApplied,
          discount_amount: row.discountAmount,
          scholarship_label: row.scholarshipLabel,
          total_amount: row.netTotal,
          paid_amount: row.advanceApplied,
          status,
        };
      });

      const { error } = await supabase.from('fee_invoices').insert(rows);
      if (error) throw error;

      const notes = [
        advSettledCount > 0 ? `${advSettledCount} settled via parent advance` : '',
        bulkPreview.alreadyBilledCount > 0 ? `${bulkPreview.alreadyBilledCount} already billed skipped` : '',
      ].filter(Boolean);

      setConfirmGenOpen(false);
      setGenResultSummary({
        count: rows.length,
        total: bulkPreview.totalNet,
        title: effectiveTitle,
        monthLabel: `${getBSMonthName(genMonthBs)} ${genYearBs} BS`,
        sessionName,
        notes,
      });
      setGenRemovedStudentIds([]);
      setGenDeselectedStudentIds([]);
      setGenStep(1);
      toast.success(`Generated ${rows.length} bill(s) for "${effectiveTitle}"`);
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
          line_items: invSnapshot.line_items,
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
          <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[#123778] text-white dark:bg-[#4F8CFF] dark:text-[#0F172A]">
            <Wallet className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
              Fees &amp; Billing
            </h1>
            <p className="text-sm text-[var(--text-secondary)]">
              Configurable fee structures, monthly fee bill preview, student ledgers, and quarter-A4 receipts
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => openAdvanceModal()}>
            <Coins className="h-4 w-4" />
            Add Advance
          </Button>
          <Button variant="outline" onClick={() => openSingleBillModal(undefined, false)}>
            <FilePlus2 className="h-4 w-4" />
            Single Bill
          </Button>
          <Button onClick={openBulkGenerateTab}>
            <Plus className="h-4 w-4" />
            Generate Monthly Bills
          </Button>
        </div>
      </div>

      {/* Financial Summary Strip */}
      <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-5">
        <div className="rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[var(--shadow-sm)]">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">Total Billed</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-[var(--text-primary)]">{formatNPR(totalBilled, currency)}</p>
        </div>
        <div className="rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[var(--shadow-sm)]">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">Scholarships Given</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-amber-600 dark:text-[#FBBF24]">{formatNPR(totalDiscounts, currency)}</p>
        </div>
        <div className="rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[var(--shadow-sm)]">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">Total Collected</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-emerald-600 dark:text-[#4ADE80]">{formatNPR(totalCollected, currency)}</p>
        </div>
        <div className="rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[var(--shadow-sm)]">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">Advance Held</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-teal-600 dark:text-teal-300">{formatNPR(totalAdvanceHeld, currency)}</p>
        </div>
        <div className="col-span-2 rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[var(--shadow-sm)] lg:col-span-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">Outstanding Dues</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-red-600 dark:text-[#F87171]">{formatNPR(totalOutstanding, currency)}</p>
        </div>
      </div>

      {/* Clean Underline Navigation Tabs */}
      <div className="flex flex-wrap gap-1 border-b border-[var(--border)]">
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
              className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition cursor-pointer ${
                active
                  ? 'border-[#2459C5] text-[#2459C5] dark:border-[#4F8CFF] dark:text-[#4F8CFF]'
                  : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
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
            <div className="space-y-3 border-b border-[var(--border)] p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold tracking-tight text-[var(--text-primary)]">
                  Student Accounts
                </h3>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setLedgerAdvanceOnly((v) => !v)}
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold transition cursor-pointer ${
                      ledgerAdvanceOnly
                        ? 'bg-[#0F766E] text-white'
                        : 'bg-[var(--surface-muted)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]'
                    }`}
                  >
                    {ledgerAdvanceOnly ? 'Advance ✓' : 'Advance'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setLedgerDueOnly((v) => !v)}
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold transition cursor-pointer ${
                      ledgerDueOnly
                        ? 'bg-[#DC2626] text-white'
                        : 'bg-[var(--surface-muted)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]'
                    }`}
                  >
                    {ledgerDueOnly ? 'Due ✓' : 'Due'}
                  </button>
                </div>
              </div>
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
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
                      ? 'bg-[#2459C5] text-white dark:bg-[#4F8CFF] dark:text-[#111827]'
                      : 'bg-[var(--surface-muted)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]'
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
                        ? 'bg-[#2459C5] text-white dark:bg-[#4F8CFF] dark:text-[#111827]'
                        : 'bg-[var(--surface-muted)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]'
                    }`}
                  >
                    {c.short_code}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 divide-y divide-[var(--border)] overflow-y-auto">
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
                          ? 'bg-[#EFF6FF] ring-1 ring-inset ring-[#2459C5]/40 dark:bg-[#1E3A5F]/40 dark:ring-[#4F8CFF]/50'
                          : 'hover:bg-[var(--surface-hover)]'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                          {s.full_name}
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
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
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-semibold text-[var(--text-primary)] sm:text-xl">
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

                {/* Summary Cards + Payment Actions Rail */}
                <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-12">
                  <div className="space-y-3 xl:col-span-8">
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-3.5">
                        <p className="text-[11px] font-semibold text-[var(--text-secondary)]">Total Billed</p>
                        <p className="mt-1 text-lg font-bold tabular-nums text-[var(--text-primary)]">
                          {formatNPR(ledgerTotals.dr, currency)}
                        </p>
                      </div>
                      <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3.5 dark:border-emerald-900/50 dark:bg-emerald-950/30">
                        <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">Total Paid</p>
                        <p className="mt-1 text-lg font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                          {formatNPR(ledgerTotals.cr, currency)}
                        </p>
                      </div>
                      <div className="rounded-lg border border-teal-200 bg-teal-50/70 p-3.5 dark:border-teal-900/50 dark:bg-teal-950/30">
                        <p className="text-[11px] font-semibold text-teal-700 dark:text-teal-300">Advance Credit</p>
                        <p className="mt-1 text-lg font-bold tabular-nums text-teal-700 dark:text-teal-400">
                          {formatNPR(activeStudentAdvance.available, currency)}
                        </p>
                      </div>
                      <div className="rounded-lg border border-rose-200 bg-rose-50/70 p-3.5 dark:border-rose-900/50 dark:bg-rose-950/30">
                        <p className="text-[11px] font-semibold text-rose-700 dark:text-rose-300">Outstanding</p>
                        <p className="mt-1 text-lg font-bold tabular-nums text-rose-600 dark:text-rose-400">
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
                  <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-3.5 xl:col-span-4">
                    <p className="mb-2 text-xs font-semibold text-[var(--text-primary)]">Payment Actions</p>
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
                        <Coins className="h-3.5 w-3.5 text-[#0F766E]" />
                        Add Advance
                      </Button>
                    </div>
                  </div>
                </div>

                {/* Transactions | Summary Sub-Tabs */}
                <div className="mt-5 flex items-center justify-between border-b border-[var(--border)]">
                  <div className="flex gap-4">
                    <button
                      type="button"
                      onClick={() => setLedgerSubTab('transactions')}
                      className={`border-b-2 pb-2.5 text-xs font-semibold transition cursor-pointer ${
                        ledgerSubTab === 'transactions'
                          ? 'border-[#2459C5] text-[#2459C5] dark:border-[#4F8CFF] dark:text-[#4F8CFF]'
                          : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      Transactions ({ledgerEntries.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setLedgerSubTab('summary')}
                      className={`border-b-2 pb-2.5 text-xs font-semibold transition cursor-pointer ${
                        ledgerSubTab === 'summary'
                          ? 'border-[#2459C5] text-[#2459C5] dark:border-[#4F8CFF] dark:text-[#4F8CFF]'
                          : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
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
                  <div className="mt-3 overflow-x-auto rounded-lg border border-[var(--border)]">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-[var(--border)] bg-[var(--surface-muted)] text-xs font-semibold uppercase text-[var(--text-secondary)]">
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
                      <tbody className="divide-y divide-[var(--border)]">
                        {ledgerEntries.length === 0 ? (
                          <tr>
                            <td colSpan={Math.max(1, ledgerTable.visibleCount)} className="px-4 py-12 text-center text-slate-400">
                              No ledger transactions yet for {activeLedgerStudent.full_name}. Use Payment Actions above to create a bill or add advance.
                            </td>
                          </tr>
                        ) : (
                          ledgerEntries.map((entry) => (
                            <tr key={entry.id} className="hover:bg-[var(--surface-hover)]">
                              {ledgerTable.isVisible('date') && (
                                <td className={`${ledgerTable.cellPadClass} text-xs font-medium text-[var(--text-secondary)]`}>
                                  {adToBs(entry.dateAd).readable} BS
                                </td>
                              )}
                              {ledgerTable.isVisible('type') && (
                                <td className={ledgerTable.cellPadClass}>
                                  <span
                                    className={`inline-block w-fit rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                                      entry.paymentRef?.payment_type === 'Advance'
                                        ? 'bg-teal-100 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300'
                                        : entry.paymentRef
                                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                          : 'bg-[#EFF6FF] text-[#123778] dark:bg-[#1E3A5F]/50 dark:text-[#93C5FD]'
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
                                        <Printer className="h-3.5 w-3.5 text-[#123778] dark:text-[#4F8CFF]" />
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

      {/* TAB 2: GENERATE BILLS (3-Step Select Criteria → Student-Wise Preview → Explicit Confirm) */}
      {tab === 'generate' && (
        <Card className="p-5 sm:p-6">
          {/* Header + Stepper */}
          <div className="flex flex-col gap-4 border-b border-[var(--border)] pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold text-[var(--text-primary)]">
                Generate Monthly &amp; Custom Bills
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Preview every student&apos;s fee, scholarship, and discount before confirming bill generation
              </p>
            </div>

            {genMode === 'bulk' && (
              <div className="flex items-center gap-2 text-xs font-semibold">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 ${
                    genStep === 1
                      ? 'bg-[#2459C5] text-white dark:bg-[#4F8CFF] dark:text-[#0F172A]'
                      : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-[#4ADE80]'
                  }`}
                >
                  <span>1</span> Criteria
                </span>
                <span className="h-0.5 w-4 bg-[var(--border-strong)]" />
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 ${
                    genStep === 2
                      ? 'bg-[#2459C5] text-white dark:bg-[#4F8CFF] dark:text-[#0F172A]'
                      : 'bg-[var(--surface-muted)] text-[var(--text-secondary)]'
                  }`}
                >
                  <span>2</span> Preview Students
                </span>
                <span className="h-0.5 w-4 bg-[var(--border-strong)]" />
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 ${
                    confirmGenOpen
                      ? 'bg-[#2459C5] text-white dark:bg-[#4F8CFF] dark:text-[#0F172A]'
                      : 'bg-[var(--surface-muted)] text-[var(--text-secondary)]'
                  }`}
                >
                  <span>3</span> Confirm
                </span>
              </div>
            )}
          </div>

          {/* Bulk Generation | Single Bill Underline Switch */}
          <div className="mt-4 flex gap-5 border-b border-[var(--border)]">
            <button
              type="button"
              onClick={() => setGenMode('bulk')}
              className={`border-b-2 pb-2.5 text-sm font-semibold transition cursor-pointer ${
                genMode === 'bulk'
                  ? 'border-[#2459C5] text-[#2459C5] dark:border-[#4F8CFF] dark:text-[#4F8CFF]'
                  : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Bulk Monthly Generation
            </button>
            <button
              type="button"
              onClick={() => setGenMode('single')}
              className={`border-b-2 pb-2.5 text-sm font-semibold transition cursor-pointer ${
                genMode === 'single'
                  ? 'border-[#2459C5] text-[#2459C5] dark:border-[#4F8CFF] dark:text-[#4F8CFF]'
                  : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Single Bill
            </button>
          </div>

          {genMode === 'bulk' ? (
            <div className="mt-5 space-y-5">
              {/* Post-Generation Clear Result Summary Banner */}
              {genResultSummary && (
                <div className="flex flex-col gap-3 rounded-[12px] border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 sm:flex-row sm:items-center sm:justify-between dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-[#4ADE80]">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2 font-semibold">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span>
                        Generated {genResultSummary.count} invoice(s) totaling{' '}
                        {formatNPR(genResultSummary.total, currency)}
                      </span>
                    </div>
                    <p className="text-xs opacity-90">
                      {genResultSummary.title} • {genResultSummary.sessionName} • {genResultSummary.monthLabel}
                      {genResultSummary.notes.length > 0 ? ` (${genResultSummary.notes.join(', ')})` : ''}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => setGenResultSummary(null)}>
                      Dismiss
                    </Button>
                    <Button size="sm" onClick={() => setTab('invoices')}>
                      View Invoices
                    </Button>
                  </div>
                </div>
              )}

              {genStep === 1 ? (
                /* STEP 1: SELECT BILLING CRITERIA */
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                  <div className="space-y-4 rounded-[12px] border border-[var(--border)] bg-[var(--surface-muted)] p-5 lg:col-span-6">
                    <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                      Step 1: Period, Classes &amp; Student Scope
                    </h3>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-medium">Academic Year *</label>
                        <Select value={genSessionId} onChange={(e) => setGenSessionId(e.target.value)}>
                          {sessions.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name} {s.is_current ? '(Current)' : ''}
                            </option>
                          ))}
                        </Select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium">Bill Title *</label>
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
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="mb-1 block text-xs font-medium">BS Month</label>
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
                          {BS_MONTHS.map((m) => (
                            <option key={m.value} value={m.value}>
                              {m.label}
                            </option>
                          ))}
                        </Select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium">BS Year</label>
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
                          {[2081, 2082, 2083, 2084, 2085].map((y) => (
                            <option key={y} value={y}>
                              {y} BS
                            </option>
                          ))}
                        </Select>
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium">Due Date (BS)</label>
                      <BSDatePicker value={genDueDate} onChange={setGenDueDate} />
                    </div>

                    {/* Multi-Class Checkboxes */}
                    <div className="space-y-2 border-t border-[var(--border)] pt-3">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-semibold text-[var(--text-primary)]">Classes</label>
                        <div className="flex gap-2 text-[11px] font-semibold text-[#2459C5] dark:text-[#4F8CFF]">
                          <button
                            type="button"
                            onClick={() => setGenSelectedClassIds(classes.map((c) => c.id))}
                            className="hover:underline cursor-pointer"
                          >
                            Select All
                          </button>
                          <button
                            type="button"
                            onClick={() => setGenSelectedClassIds([])}
                            className="hover:underline cursor-pointer"
                          >
                            Clear
                          </button>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {classes.map((c) => {
                          const checked = genSelectedClassIds.includes(c.id);
                          return (
                            <label
                              key={c.id}
                              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-[8px] border px-2.5 py-1.5 text-xs font-medium transition ${
                                checked
                                  ? 'border-[#2459C5] bg-blue-50 text-[#123778] dark:border-[#4F8CFF] dark:bg-blue-950/40 dark:text-[#F5F5F5]'
                                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)]'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  setGenSelectedClassIds((prev) =>
                                    prev.includes(c.id) ? prev.filter((id) => id !== c.id) : [...prev, c.id]
                                  )
                                }
                                className="h-3.5 w-3.5 accent-[#2459C5]"
                              />
                              {c.name}
                            </label>
                          );
                        })}
                      </div>
                    </div>

                    {/* Student Scope */}
                    <div className="space-y-2 border-t border-[var(--border)] pt-3">
                      <label className="block text-xs font-semibold text-[var(--text-primary)]">Students</label>
                      <div className="flex gap-4 text-xs font-medium">
                        <label className="flex cursor-pointer items-center gap-1.5">
                          <input
                            type="radio"
                            name="studentScope"
                            checked={genStudentScope === 'all'}
                            onChange={() => setGenStudentScope('all')}
                            className="accent-[#2459C5]"
                          />
                          All enrolled in selected classes
                        </label>
                        <label className="flex cursor-pointer items-center gap-1.5">
                          <input
                            type="radio"
                            name="studentScope"
                            checked={genStudentScope === 'specific'}
                            onChange={() => {
                              setGenStudentScope('specific');
                              if (genPickedStudentIds.length === 0) {
                                setGenPickedStudentIds(
                                  students
                                    .filter((s) => s.class_id && genSelectedClassIds.includes(s.class_id))
                                    .map((s) => s.id)
                                );
                              }
                            }}
                            className="accent-[#2459C5]"
                          />
                          Pick specific students
                        </label>
                      </div>
                      {genStudentScope === 'specific' && (
                        <div className="max-h-36 space-y-1 overflow-y-auto rounded-[8px] border border-[var(--border)] bg-[var(--surface)] p-2.5 text-xs">
                          {students
                            .filter((s) => s.class_id && genSelectedClassIds.includes(s.class_id))
                            .map((s) => (
                              <label key={s.id} className="flex cursor-pointer items-center justify-between py-0.5">
                                <span className="flex items-center gap-2">
                                  <input
                                    type="checkbox"
                                    checked={genPickedStudentIds.includes(s.id)}
                                    onChange={() =>
                                      setGenPickedStudentIds((prev) =>
                                        prev.includes(s.id) ? prev.filter((id) => id !== s.id) : [...prev, s.id]
                                      )
                                    }
                                    className="accent-[#2459C5]"
                                  />
                                  <span className="font-medium">{s.full_name}</span>
                                </span>
                                <span className="text-[11px] text-[var(--text-secondary)]">
                                  {s.class_name} {s.roll_number ? `#${s.roll_number}` : ''}
                                </span>
                              </label>
                            ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Right Column: Dynamic Fee Components, Adjustments & Preview Button */}
                  <div className="flex flex-col justify-between space-y-4 rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-5 lg:col-span-6">
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                          Applicable Fee Components
                        </h3>
                        <button
                          type="button"
                          onClick={() => setTab('structures')}
                          className="text-xs font-semibold text-[#2459C5] hover:underline dark:text-[#4F8CFF] cursor-pointer"
                        >
                          Manage Categories →
                        </button>
                      </div>

                      <div className="space-y-2">
                        {categories.filter((c) => c.is_active).length === 0 ? (
                          <p className="text-xs text-[var(--text-secondary)]">
                            No active fee categories configured. Add categories under Fee Structures.
                          </p>
                        ) : (
                          categories
                            .filter((c) => c.is_active)
                            .map((cat) => {
                              const checked = genSelectedCategoryIds.includes(cat.id);
                              return (
                                <label
                                  key={cat.id}
                                  className={`flex cursor-pointer items-center justify-between rounded-[8px] border px-3 py-2 text-xs transition ${
                                    checked
                                      ? 'border-[#2459C5] bg-blue-50/60 dark:border-[#4F8CFF] dark:bg-blue-950/30'
                                      : 'border-[var(--border)] bg-[var(--surface-muted)]'
                                  }`}
                                >
                                  <span className="flex items-center gap-2 font-semibold text-[var(--text-primary)]">
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={() =>
                                        setGenSelectedCategoryIds((prev) =>
                                          prev.includes(cat.id) ? prev.filter((id) => id !== cat.id) : [...prev, cat.id]
                                        )
                                      }
                                      className="h-3.5 w-3.5 accent-[#2459C5]"
                                    />
                                    {cat.name}
                                  </span>
                                  <span className="flex items-center gap-1.5">
                                    <Badge variant="default">{cat.fee_type}</Badge>
                                    <Badge variant="secondary">{cat.frequency}</Badge>
                                  </span>
                                </label>
                              );
                            })
                        )}
                      </div>

                      <div className="grid grid-cols-1 gap-3 border-t border-[var(--border)] pt-3 sm:grid-cols-3">
                        <div>
                          <label className="mb-1 block text-xs font-medium">
                            Fallback Monthly Fee ({currency})
                          </label>
                          <Input
                            type="number"
                            min={0}
                            value={fallbackMonthlyFee}
                            onChange={(e) => setFallbackMonthlyFee(Number(e.target.value))}
                            placeholder="0"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-medium">Other Adjustment Title</label>
                          <Input
                            value={genCustomLabel}
                            onChange={(e) => setGenCustomLabel(e.target.value)}
                            placeholder="e.g. Tour / Stationery"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-medium">Amount ({currency})</label>
                          <Input
                            type="number"
                            min={0}
                            value={genCustomAmount}
                            onChange={(e) => setGenCustomAmount(Number(e.target.value))}
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5 border-t border-[var(--border)] pt-3 text-xs font-medium">
                        <label className="flex cursor-pointer items-center gap-2">
                          <input
                            type="checkbox"
                            checked={genApplyDiscount}
                            onChange={(e) => setGenApplyDiscount(e.target.checked)}
                            className="accent-[#2459C5]"
                          />
                          Apply configured Scholarships &amp; Discounts
                        </label>
                        <label className="flex cursor-pointer items-center gap-2">
                          <input
                            type="checkbox"
                            checked={genApplyAdvance}
                            onChange={(e) => setGenApplyAdvance(e.target.checked)}
                            className="accent-[#2459C5]"
                          />
                          Auto-apply available Parent Advance balances
                        </label>
                        <label className="flex cursor-pointer items-center gap-2">
                          <input
                            type="checkbox"
                            checked={genSkipExisting}
                            onChange={(e) => setGenSkipExisting(e.target.checked)}
                            className="accent-[#2459C5]"
                          />
                          Skip students already billed for {getBSMonthName(genMonthBs)} {genYearBs} BS
                        </label>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-4">
                      <div className="text-xs text-[var(--text-secondary)]">
                        Ready to preview:{' '}
                        <strong className="text-[var(--text-primary)]">{bulkPreview.previewRows.length} student(s)</strong>
                        {genSkipExisting && bulkPreview.alreadyBilledCount > 0 && (
                          <span> ({bulkPreview.alreadyBilledCount} already billed skipped)</span>
                        )}
                      </div>
                      <Button
                        type="button"
                        onClick={() => {
                          setGenRemovedStudentIds([]);
                          setGenDeselectedStudentIds([]);
                          setGenStep(2);
                        }}
                      >
                        Preview Student Bills →
                      </Button>
                    </div>
                  </div>
                </div>
              ) : (
                /* STEP 2: STUDENT-WISE PREVIEW & EXPLICIT SELECTION (NO DB WRITES YET) */
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[var(--border)] bg-[var(--surface-muted)] p-3.5">
                    <div className="flex flex-wrap items-center gap-3 text-xs">
                      <span className="font-semibold text-[var(--text-primary)]">
                        {sessions.find((s) => s.id === genSessionId)?.name || ''} • {getBSMonthName(genMonthBs)} {genYearBs} BS
                      </span>
                      <Badge variant="info">{bulkPreview.selectedCount} selected</Badge>
                      <span className="font-medium text-[var(--text-secondary)]">
                        Gross: <strong className="text-[var(--text-primary)]">{formatNPR(bulkPreview.totalGross, currency)}</strong>
                      </span>
                      <span className="font-medium text-amber-700 dark:text-[#FBBF24]">
                        Disc/Schol: -{formatNPR(bulkPreview.totalDiscount, currency)}
                      </span>
                      <span className="font-semibold text-[#2459C5] dark:text-[#60A5FA]">
                        Total Bills: {formatNPR(bulkPreview.totalNet, currency)}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setGenDeselectedStudentIds([])}
                      >
                        Select All
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          setGenDeselectedStudentIds(bulkPreview.previewRows.map((r) => r.student.id))
                        }
                      >
                        Deselect All
                      </Button>
                      <Button type="button" size="sm" variant="ghost" onClick={() => setGenStep(1)}>
                        ← Back to Criteria
                      </Button>
                    </div>
                  </div>

                  {bulkPreview.missingStructureClasses.length > 0 && (
                    <div className="flex items-start gap-2 rounded-[10px] border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-[#FBBF24]">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      <div>
                        Missing Monthly Fee rates for:{' '}
                        <strong>
                          {bulkPreview.missingStructureClasses.map((m) => `${m.name} (${m.count})`).join(', ')}
                        </strong>
                        . Go back to Step 1 to enter a Fallback Monthly Fee or configure rates in Fee Structures.
                      </div>
                    </div>
                  )}

                  <div className="overflow-x-auto rounded-[12px] border border-[var(--border)]">
                    <table className="w-full text-left text-xs sm:text-sm">
                      <thead>
                        <tr className="border-b border-[var(--border)] bg-[var(--surface-muted)] text-xs font-semibold uppercase text-[var(--text-secondary)]">
                          <th className="w-10 px-3 py-3 text-center">
                            <input
                              type="checkbox"
                              aria-label="Toggle all preview students"
                              checked={
                                bulkPreview.previewRows.length > 0 &&
                                bulkPreview.selectedCount === bulkPreview.previewRows.length
                              }
                              onChange={(e) =>
                                setGenDeselectedStudentIds(
                                  e.target.checked ? [] : bulkPreview.previewRows.map((r) => r.student.id)
                                )
                              }
                              className="h-4 w-4 accent-[#2459C5]"
                            />
                          </th>
                          <th className="px-3 py-3">Student</th>
                          <th className="px-3 py-3">Class</th>
                          <th className="px-3 py-3 text-right">Fee</th>
                          <th className="px-3 py-3">Scholarship</th>
                          <th className="px-3 py-3 text-right">Discount</th>
                          <th className="px-3 py-3 text-right">Total</th>
                          <th className="w-16 px-3 py-3 text-right">Remove</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border)]">
                        {bulkPreview.previewRows.length === 0 ? (
                          <tr>
                            <td colSpan={8} className="px-4 py-10 text-center text-sm text-[var(--text-secondary)]">
                              No eligible students match the selected criteria with fees above {formatNPR(0, currency)}.
                            </td>
                          </tr>
                        ) : (
                          bulkPreview.previewRows.map((row) => {
                            const selected = !genDeselectedStudentIds.includes(row.student.id);
                            return (
                              <tr
                                key={row.student.id}
                                className={`transition ${
                                  selected ? 'hover:bg-[var(--surface-hover)]' : 'bg-[var(--surface-muted)]/60 opacity-60'
                                }`}
                              >
                                <td className="px-3 py-3 text-center">
                                  <input
                                    type="checkbox"
                                    checked={selected}
                                    onChange={() =>
                                      setGenDeselectedStudentIds((prev) =>
                                        prev.includes(row.student.id)
                                          ? prev.filter((id) => id !== row.student.id)
                                          : [...prev, row.student.id]
                                      )
                                    }
                                    className="h-4 w-4 accent-[#2459C5]"
                                  />
                                </td>
                                <td className="px-3 py-3">
                                  <div className="font-semibold text-[var(--text-primary)]">{row.student.full_name}</div>
                                  <div className="text-[11px] text-[var(--text-secondary)]">
                                    Roll No: {row.student.roll_number ? String(row.student.roll_number).padStart(3, '0') : '—'}
                                  </div>
                                </td>
                                <td className="px-3 py-3 font-medium">{row.student.class_name}</td>
                                <td className="px-3 py-3 text-right">
                                  <div className="font-semibold text-[var(--text-primary)]">{formatNPR(row.gross, currency)}</div>
                                  <div className="text-[10px] text-[var(--text-secondary)]">
                                    {row.items.map((it) => `${it.name}: ${it.amount}`).join(' • ')}
                                  </div>
                                </td>
                                <td className="px-3 py-3 text-xs">
                                  {row.scholarshipLabel ? (
                                    <Badge variant="warning">{row.scholarshipLabel}</Badge>
                                  ) : (
                                    <span className="text-[var(--text-muted)]">—</span>
                                  )}
                                </td>
                                <td className="px-3 py-3 text-right font-medium text-amber-700 dark:text-[#FBBF24]">
                                  {row.discountAmount > 0 ? `- ${formatNPR(row.discountAmount, currency)}` : '—'}
                                </td>
                                <td className="px-3 py-3 text-right">
                                  <div className="font-bold text-[var(--text-primary)]">{formatNPR(row.netTotal, currency)}</div>
                                  {row.advanceApplied > 0 && (
                                    <div className="text-[10px] font-semibold text-teal-600 dark:text-teal-300">
                                      Adv -{formatNPR(row.advanceApplied, currency)} • Due {formatNPR(row.finalPayable, currency)}
                                    </div>
                                  )}
                                </td>
                                <td className="px-3 py-3 text-right">
                                  <button
                                    type="button"
                                    title="Remove student from preview"
                                    onClick={() => setGenRemovedStudentIds((prev) => [...prev, row.student.id])}
                                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 cursor-pointer"
                                  >
                                    <X className="h-4 w-4" />
                                  </button>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Step 2 Footer Action */}
                  <div className="flex flex-col gap-3 rounded-[12px] border border-[var(--border)] bg-[var(--surface-muted)] p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="text-xs text-[var(--text-secondary)]">
                      Previewing only — no invoices or ledger balances have been modified yet. Selected:{' '}
                      <strong className="text-[var(--text-primary)]">{bulkPreview.selectedCount} student(s)</strong> • Overall Bill Total:{' '}
                      <strong className="text-[#2459C5] dark:text-[#4F8CFF]">{formatNPR(bulkPreview.totalNet, currency)}</strong>
                    </div>
                    <Button
                      type="button"
                      disabled={saving || bulkPreview.selectedCount === 0}
                      onClick={() => setConfirmGenOpen(true)}
                    >
                      <Zap className="h-4 w-4" />
                      Submit / Generate Bills ({bulkPreview.selectedCount})
                    </Button>
                  </div>
                </div>
              )}
            </div>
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
                          className="rounded-md border border-[var(--border)] bg-[var(--surface-muted)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-primary)] transition hover:border-[#2459C5] hover:text-[#2459C5] dark:hover:border-[#4F8CFF] dark:hover:text-[#4F8CFF] cursor-pointer"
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
                    <label className="mb-1 block text-xs font-bold">Monthly Fee ({currency})</label>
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

                <div className="grid grid-cols-2 gap-3 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-3.5">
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
                    <div className="space-y-4 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-5">
                      <h3 className="text-sm font-semibold text-[var(--text-primary)]">Single Bill Preview</h3>
                      <div className="space-y-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 text-xs">
                        <div className="font-bold text-sm text-[var(--text-primary)]">{sbTitle || 'Custom Bill'}</div>
                        <div className="text-[var(--text-secondary)]">
                          {selStu ? `${selStu.full_name} (${selStu.class_name})` : 'Select a student'} • {getBSMonthName(sbMonthBs)} {sbYearBs} BS
                        </div>
                        <div className="space-y-1.5 border-t border-[var(--border)] pt-2">
                          <div className="flex justify-between"><span>Gross Charges:</span><strong>{formatNPR(sbGross, currency)}</strong></div>
                          <div className="flex justify-between text-[#D97706] dark:text-[#FBBF24]"><span>Scholarship / Discount:</span><strong>- {formatNPR(sbDiscount, currency)}</strong></div>
                          <div className="flex justify-between border-t border-[var(--border)] pt-1.5 text-sm font-bold text-[#2459C5] dark:text-[#4F8CFF]">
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
            <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-2.5">
              <span className="text-xs font-semibold text-[var(--text-secondary)]">
                {filteredInvoices.length} invoice{filteredInvoices.length === 1 ? '' : 's'}
              </span>
              <TableColumnToggle {...invoiceTable} />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[var(--border)] bg-[var(--surface-muted)] text-xs font-semibold uppercase text-[var(--text-secondary)]">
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
                <tbody className="divide-y divide-[var(--border)]">
                  {filteredInvoices.length === 0 ? (
                    <tr>
                      <td colSpan={Math.max(1, invoiceTable.visibleCount)} className="px-4 py-10 text-center text-[var(--text-secondary)]">
                        No fee invoices found.
                      </td>
                    </tr>
                  ) : (
                    filteredInvoices.map((inv) => (
                      <tr key={inv.id} className="hover:bg-[var(--surface-hover)]">
                        {invoiceTable.isVisible('invoice_number') && (
                          <td className={`${invoiceTable.cellPadClass} font-mono text-[11px] text-[var(--text-secondary)]`}>
                            {inv.invoice_number}
                          </td>
                        )}
                        {invoiceTable.isVisible('student') && (
                          <td className={invoiceTable.cellPadClass}>
                            <div className="font-semibold text-[var(--text-primary)]">{inv.student_name}</div>
                            <div className="text-xs text-[var(--text-secondary)]">{inv.class_name}</div>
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
            <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-2.5">
              <span className="text-xs font-semibold text-[var(--text-secondary)]">
                {filteredPayments.length} receipt{filteredPayments.length === 1 ? '' : 's'}
              </span>
              <TableColumnToggle {...receiptTable} />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[var(--border)] bg-[var(--surface-muted)] text-xs font-semibold uppercase text-[var(--text-secondary)]">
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
                <tbody className="divide-y divide-[var(--border)]">
                  {filteredPayments.length === 0 ? (
                    <tr><td colSpan={Math.max(1, receiptTable.visibleCount)} className="px-4 py-10 text-center text-[var(--text-secondary)]">No payments recorded yet.</td></tr>
                  ) : (
                    filteredPayments.map((p) => (
                      <tr key={p.id} className="hover:bg-[var(--surface-hover)]">
                        {receiptTable.isVisible('receipt_number') && (
                          <td className={`${receiptTable.cellPadClass} font-mono text-[11px] text-[var(--text-secondary)]`}>{p.receipt_number}</td>
                        )}
                        {receiptTable.isVisible('date') && (
                          <td className={receiptTable.cellPadClass}>{adToBs(p.payment_date).readable} BS</td>
                        )}
                        {receiptTable.isVisible('type') && (
                          <td className={receiptTable.cellPadClass}>
                            <span
                              className={`inline-block rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                                p.payment_type === 'Advance'
                                  ? 'bg-teal-100 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300'
                                  : 'bg-[#EFF6FF] text-[#123778] dark:bg-[#1E3A5F]/50 dark:text-[#93C5FD]'
                              }`}
                            >
                              {p.payment_type}
                            </span>
                          </td>
                        )}
                        {receiptTable.isVisible('student') && (
                          <td className={receiptTable.cellPadClass}>
                            <div className="font-semibold text-[var(--text-primary)]">{p.student_name}</div>
                          </td>
                        )}
                        {receiptTable.isVisible('invoice_number') && (
                          <td className={`${receiptTable.cellPadClass} font-mono text-[11px] text-[var(--text-secondary)]`}>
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

      {/* TAB 5: FLEXIBLE FEE STRUCTURES (Dynamic Categories + Historical Per-Class Rates) */}
      {tab === 'structures' && (
        <div className="space-y-6">
          {/* Dynamic Fee Categories Management */}
          <Card>
            <CardHeader className="flex flex-col gap-3 border-b border-[var(--border)] pb-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle>Fee Categories</CardTitle>
                <CardDescription>
                  Create, rename, enable/disable, or configure recurring &amp; one-time fee heads across all classes
                </CardDescription>
              </div>
              {canEditStructures && (
                <Button size="sm" onClick={openNewCategoryModal}>
                  <Plus className="h-4 w-4" /> Add Fee Category
                </Button>
              )}
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[var(--border)] bg-[var(--surface-muted)] text-xs font-semibold uppercase text-[var(--text-secondary)]">
                    <th className="px-4 py-3">Category Name</th>
                    <th className="px-4 py-3">Fee Type</th>
                    <th className="px-4 py-3">Frequency</th>
                    <th className="px-4 py-3">Scholarship Discount</th>
                    <th className="px-4 py-3">Status</th>
                    {canEditStructures && <th className="px-4 py-3 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {categories.map((cat) => (
                    <tr key={cat.id} className="hover:bg-[var(--surface-hover)]">
                      <td className="px-4 py-3 font-semibold text-[var(--text-primary)]">{cat.name}</td>
                      <td className="px-4 py-3"><Badge>{cat.fee_type}</Badge></td>
                      <td className="px-4 py-3"><Badge variant="info">{cat.frequency}</Badge></td>
                      <td className="px-4 py-3 text-xs">
                        {cat.is_discountable ? (
                          <Badge variant="warning">Applicable</Badge>
                        ) : (
                          <span className="text-[var(--text-muted)]">Not discounted</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={cat.is_active ? 'success' : 'secondary'}>
                          {cat.is_active ? 'Enabled' : 'Disabled'}
                        </Badge>
                      </td>
                      {canEditStructures && (
                        <td className="px-4 py-3 text-right">
                          <div className="flex justify-end gap-1.5">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => openEditCategoryModal(cat)}
                              title="Edit / Rename Category"
                            >
                              <Edit2 className="h-3.5 w-3.5" /> Edit
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => toggleCategoryActive(cat)}
                              title={cat.is_active ? 'Disable Category' : 'Enable Category'}
                            >
                              <Power className="h-3.5 w-3.5" />
                              {cat.is_active ? 'Disable' : 'Enable'}
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => deleteCategory(cat)}
                              title="Delete unused category"
                            >
                              <Trash2 className="h-4 w-4 text-red-500" />
                            </Button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>

          {/* Historical Academic Year Switcher + Per-Class Fee Matrix */}
          <Card>
            <CardHeader className="flex flex-col gap-3 border-b border-[var(--border)] pb-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle>Class-Wise Fee Structure Matrix</CardTitle>
                <CardDescription>
                  Set fee amounts and toggle active components per class and academic year
                </CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <label className="text-xs font-semibold text-[var(--text-secondary)]">Academic Year:</label>
                <Select
                  value={rateSessionId}
                  onChange={(e) => setRateSessionId(e.target.value)}
                  className="w-44"
                >
                  {sessions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} {s.is_current ? '(Active)' : '(Historical)'}
                    </option>
                  ))}
                </Select>
              </div>
            </CardHeader>
            <CardContent className="pt-5">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {classes.map((c) => (
                  <Card key={c.id} className="shadow-[var(--shadow-xs)]">
                    <CardHeader className="border-b border-[var(--border)] pb-3">
                      <div className="flex items-center justify-between">
                        <CardTitle className="text-base">{c.name}</CardTitle>
                        <Badge variant="info">{c.short_code}</Badge>
                      </div>
                      <CardDescription>
                        Session: {sessions.find((s) => s.id === rateSessionId)?.name || 'Selected'}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3 pt-4">
                      <div className="space-y-2.5">
                        {categories.map((cat) => {
                          const enabled = isRateEnabled(rateSessionId, c.id, cat.id);
                          const amt = getRateAmount(rateSessionId, c.id, cat);
                          return (
                            <div key={cat.id} className="grid grid-cols-12 items-center gap-2">
                              <label className="col-span-7 flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
                                <input
                                  type="checkbox"
                                  disabled={!canEditStructures}
                                  checked={enabled}
                                  onChange={() => toggleMatrixEnabled(rateSessionId, c.id, cat.id)}
                                  className="h-4 w-4 accent-[#2459C5]"
                                />
                                <span className={!enabled || !cat.is_active ? 'line-through opacity-55' : ''}>
                                  {cat.name}
                                </span>
                                <span className="text-[10px] text-[var(--text-muted)]">({cat.fee_type})</span>
                              </label>
                              <div className="col-span-5">
                                <Input
                                  type="number"
                                  min={0}
                                  disabled={!canEditStructures || !enabled}
                                  value={amt}
                                  onChange={(e) =>
                                    updateMatrixAmount(rateSessionId, c.id, cat.id, Number(e.target.value))
                                  }
                                  className="h-9 text-right text-xs"
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                      {canEditStructures && (
                        <div className="flex justify-end border-t border-[var(--border)] pt-3">
                          <Button size="sm" onClick={() => saveClassMatrixRates(c.id)} disabled={saving}>
                            <Save className="h-4 w-4" /> Save {c.short_code} Rates
                          </Button>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                ))}
              </div>
            </CardContent>
          </Card>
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
                    className="rounded-md border border-[var(--border)] bg-[var(--surface-muted)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-primary)] hover:border-[#2459C5] hover:text-[#2459C5] dark:hover:border-[#4F8CFF] dark:hover:text-[#4F8CFF] cursor-pointer"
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
              <label className="mb-1 block text-xs font-bold">Monthly Fee ({currency})</label>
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

          <div className="grid grid-cols-2 gap-3 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-3">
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
                <div className="flex items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] px-4 py-3 text-sm font-bold">
                  <span>Net Billable Amount:</span>
                  <span className="text-lg text-[#2459C5] dark:text-[#4F8CFF]">{formatNPR(sbNet, currency)}</span>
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
                <div className="grid grid-cols-2 gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-3 text-xs">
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
              <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-3.5 text-sm">
                <p className="font-semibold text-[var(--text-primary)]">{payInvoice.student_name}</p>
                {payInvoice.invoice_title && (
                  <p className="text-xs font-semibold text-[#2459C5] dark:text-[#4F8CFF]">{payInvoice.invoice_title}</p>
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

      {/* QUARTER-A4 DUAL-COPY RECEIPT PREVIEW MODAL (SCHOOL COPY + PARENT COPY) */}
      <Dialog
        open={Boolean(printPayment) && printMode === 'receipt'}
        onOpenChange={(o) => !o && setPrintPayment(null)}
        title="Official Fee Receipt Preview (2 Quarter-A4 Copies per A4 Sheet)"
        description="Prints SCHOOL COPY (top) and PARENT COPY (bottom) vertically at 105 × 148.5 mm each on one A4 page."
        maxWidthClass="max-w-4xl"
      >
        {printPayment && (() => {
          const currentAdvAvail = studentAdvanceMap.get(printPayment.student_id)?.available || 0;
          const stuMeta = students.find((s) => s.id === printPayment.student_id);
          const sessionName =
            sessions.find((s) => s.id === currentSession?.id)?.name ||
            `${printPayment.billing_year_bs || todayBs.year} BS`;

          return (
            <div className="print-reset flex flex-col gap-5 lg:flex-row lg:items-start">
              <div className="print-reset flex-1 overflow-x-auto rounded-[10px] border border-[var(--border)] bg-neutral-100 p-3 dark:bg-[#1E1E1E]">
                <PrintableReceipt
                  payment={printPayment}
                  studentMeta={stuMeta}
                  academicYearName={sessionName}
                  settings={settings}
                  currency={currency}
                  currentAdvanceAvailable={currentAdvAvail}
                />
              </div>

              <div className="no-print flex shrink-0 flex-col gap-2.5 lg:w-44">
                <Button onClick={() => window.print()} className="w-full">
                  <Printer className="h-4 w-4" />
                  Print A4 (2 Copies)
                </Button>
                <Button
                  variant="secondary"
                  className="w-full"
                  onClick={() => {
                    toast.info('Choose "Save as PDF" and set Margins to None in the print dialog.');
                    window.print();
                  }}
                >
                  <FileDown className="h-4 w-4" />
                  Save PDF
                </Button>
                <Button variant="outline" className="w-full" onClick={() => handleShareReceipt(printPayment)}>
                  <Share2 className="h-4 w-4" />
                  Share Details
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
          <div className="print-reset">
            <div className="no-print mb-4 flex justify-end">
              <Button onClick={() => window.print()}>
                <Printer className="h-4 w-4" /> Print Statement
              </Button>
            </div>
            <div id="printable-document" className="space-y-4 rounded-[12px] border border-[#E5E7EB] bg-white p-6 text-slate-900">
              <div className="flex items-center justify-between border-b-2 border-[#123778] pb-4">
                <div className="flex items-center gap-3">
                  <SchoolCrest size="sm" logoUrl={settings?.school_logo_url} />
                  <div>
                    <h2 className="text-xl font-bold text-[#123778]">{schoolTitle}</h2>
                    <p className="text-xs text-slate-500">{settings?.address} • {settings?.phone}</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-xs font-bold uppercase text-[#2459C5]">Student Account Ledger</p>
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

      {/* Step 3 Explicit Bill Generation Confirmation Dialog */}
      <Dialog
        open={confirmGenOpen}
        onOpenChange={setConfirmGenOpen}
        title="Confirm Monthly Bill Generation"
        description="Verify the batch summary below. Financial invoices will only be created after confirmation."
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <div className="space-y-2 rounded-[10px] border border-[var(--border)] bg-[var(--surface-muted)] p-4 text-sm">
            <div className="flex justify-between">
              <span className="text-[var(--text-secondary)]">Academic Year:</span>
              <strong className="text-[var(--text-primary)]">
                {sessions.find((s) => s.id === genSessionId)?.name || `${genYearBs} BS`}
              </strong>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-secondary)]">Billing Month:</span>
              <strong className="text-[var(--text-primary)]">
                {getBSMonthName(genMonthBs)} {genYearBs} BS
              </strong>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-secondary)]">Students Selected:</span>
              <strong className="text-[var(--text-primary)]">{bulkPreview.selectedCount}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-secondary)]">Total Bills to Generate:</span>
              <strong className="text-[var(--text-primary)]">{bulkPreview.selectedCount}</strong>
            </div>
            <div className="flex justify-between border-t border-[var(--border)] pt-2">
              <span className="font-semibold text-[var(--text-primary)]">Total Bill Amount:</span>
              <strong className="text-base text-[#2459C5] dark:text-[#4F8CFF]">
                {formatNPR(bulkPreview.totalNet, currency)}
              </strong>
            </div>
            {bulkPreview.totalAdvanceApplied > 0 && (
              <div className="flex justify-between text-xs text-teal-700 dark:text-teal-300">
                <span>Auto-settled from Advance:</span>
                <strong>-{formatNPR(bulkPreview.totalAdvanceApplied, currency)}</strong>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={saving} onClick={() => setConfirmGenOpen(false)}>
              Cancel
            </Button>
            <Button type="button" disabled={saving || bulkPreview.selectedCount === 0} onClick={confirmGenerateMonthlyInvoices}>
              <CheckCircle2 className="h-4 w-4" />
              {saving ? 'Generating Bills...' : 'Confirm & Generate Bills'}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Add / Edit Fee Category Dialog */}
      <Dialog
        open={catModalOpen}
        onOpenChange={setCatModalOpen}
        title={editingCatId ? 'Edit Fee Category' : 'Add New Fee Category'}
        description="Customize fee names, types, frequency, and whether scholarships apply to this category."
        maxWidthClass="max-w-md"
      >
        <form onSubmit={saveCategory} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium">Category Name *</label>
            <Input
              required
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder="e.g. Monthly Fee, Computer Lab, Sports"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Fee Type</label>
              <Select value={catType} onChange={(e) => setCatType(e.target.value as FeeCategoryType)}>
                <option value="Monthly">Monthly</option>
                <option value="Annual">Annual</option>
                <option value="Admission">Admission</option>
                <option value="Examination">Examination</option>
                <option value="Other">Other</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Frequency</label>
              <Select value={catFreq} onChange={(e) => setCatFreq(e.target.value as FeeFrequency)}>
                <option value="Recurring">Recurring</option>
                <option value="One-Time">One-Time</option>
              </Select>
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2 rounded-[8px] border border-[var(--border)] bg-[var(--surface-muted)] p-3 text-xs font-medium">
            <input
              type="checkbox"
              checked={catDiscountable}
              onChange={(e) => setCatDiscountable(e.target.checked)}
              className="h-4 w-4 accent-[#2459C5]"
            />
            Percentage scholarships &amp; discounts apply to this fee category
          </label>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setCatModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              <Save className="h-4 w-4" />
              {saving ? 'Saving...' : editingCatId ? 'Update Category' : 'Create Category'}
            </Button>
          </div>
        </form>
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
