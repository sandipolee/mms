'use client';

import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FileWarning,
  RotateCcw,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { adToBs, BS_MONTHS, getBSMonthName } from '@/lib/nepali-date';
import { formatNPR } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input, Select } from '@/components/ui/input';
import { BSDatePicker } from '@/components/ui/bs-date-picker';
import { Badge } from '@/components/ui/badge';
import type { PrintableReceiptAllocation } from '@/components/fees/printable-receipt';
import type {
  FinancialRecordStatus,
  InvoiceLineItem,
  InvoiceRecordStatus,
  ReconciliationCorrectionType,
} from '@/types/database';

export interface ReconcilablePayment {
  id: string;
  receipt_number: string;
  payment_type: 'Invoice' | 'Advance';
  student_id: string;
  student_name: string;
  student_code: string;
  payment_date: string;
  amount_paid: number;
  advance_used?: number;
  payment_method: string;
  reference_number?: string | null;
  remarks?: string | null;
  record_status?: FinancialRecordStatus;
  allocations?: PrintableReceiptAllocation[];
}

export interface ReconcilableInvoice {
  id: string;
  invoice_number: string;
  invoice_title: string | null;
  student_id: string;
  student_name: string;
  student_code: string;
  billing_month_bs: number;
  billing_year_bs: number;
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
  record_status?: InvoiceRecordStatus;
  remarks: string | null;
}

export type ReconciliationTarget =
  | { kind: 'payment'; payment: ReconcilablePayment }
  | { kind: 'invoice'; invoice: ReconcilableInvoice };

function round2(n: number): number {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

function deriveEditableLineItems(inv: ReconcilableInvoice): InvoiceLineItem[] {
  if (Array.isArray(inv.line_items) && inv.line_items.length > 0) {
    return inv.line_items.map((item) => ({ ...item, amount: Number(item.amount || 0) }));
  }
  const rows: InvoiceLineItem[] = [];
  if (inv.tuition_amount > 0) rows.push({ name: 'Monthly Fee', fee_type: 'Monthly', amount: inv.tuition_amount });
  if (inv.admission_amount > 0) rows.push({ name: 'Admission Fee', fee_type: 'Admission', amount: inv.admission_amount });
  if (inv.exam_amount > 0) rows.push({ name: 'Examination Fee', fee_type: 'Examination', amount: inv.exam_amount });
  if (inv.other_amount > 0) rows.push({ name: 'Other Charges', fee_type: 'Other', amount: inv.other_amount });
  if (inv.custom_charge_amount > 0) {
    rows.push({
      name: inv.custom_charge_label || 'Custom Charge',
      fee_type: 'Other',
      amount: inv.custom_charge_amount,
    });
  }
  if (rows.length === 0) {
    rows.push({
      name: 'Monthly Fee',
      fee_type: 'Monthly',
      amount: round2(inv.total_amount + inv.discount_amount),
    });
  }
  return rows;
}

export function ReconciliationModal({
  open,
  onOpenChange,
  target,
  studentInvoices,
  currency,
  onSuccess,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  target: ReconciliationTarget | null;
  studentInvoices: ReconcilableInvoice[];
  currency: string;
  onSuccess: () => Promise<void> | void;
}) {
  const supabase = createClient();

  const [step, setStep] = useState<'edit' | 'confirm'>('edit');
  const [submitting, setSubmitting] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState('');
  const [reason, setReason] = useState('');

  // Payment correction state
  const [payCorrType, setPayCorrType] = useState<
    'payment_amount' | 'payment_date' | 'payment_method' | 'payment_allocation' | 'duplicate_reversal'
  >('payment_date');
  const [corrAmount, setCorrAmount] = useState('');
  const [corrDate, setCorrDate] = useState('');
  const [corrMethod, setCorrMethod] = useState<'Cash' | 'QR / Digital' | 'Bank Transfer' | 'Cheque'>('Cash');
  const [corrReference, setCorrReference] = useState('');
  const [corrRemarks, setCorrRemarks] = useState('');
  const [allocMap, setAllocMap] = useState<Record<string, { selected: boolean; amount: string }>>({});

  // Invoice correction state
  const [invCorrType, setInvCorrType] = useState<'invoice_correction' | 'invoice_void'>('invoice_correction');
  const [invMonthBs, setInvMonthBs] = useState(1);
  const [invYearBs, setInvYearBs] = useState(2083);
  const [invTitle, setInvTitle] = useState('');
  const [invLineItems, setInvLineItems] = useState<InvoiceLineItem[]>([]);
  const [invDiscount, setInvDiscount] = useState('0');
  const [invScholarship, setInvScholarship] = useState('');
  const [invRemarks, setInvRemarks] = useState('');

  useEffect(() => {
    if (!open || !target) return;
    setStep('edit');
    setSubmitting(false);
    setIdempotencyKey(typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `rec-${Date.now()}`);
    setReason('');

    if (target.kind === 'payment') {
      const p = target.payment;
      setPayCorrType('payment_date');
      setCorrAmount(String(p.amount_paid));
      setCorrDate(p.payment_date);
      setCorrMethod((p.payment_method as typeof corrMethod) || 'Cash');
      setCorrReference(p.reference_number || '');
      setCorrRemarks(p.remarks || '');

      const origAllocs = p.allocations || [];
      const initAlloc: Record<string, { selected: boolean; amount: string }> = {};
      for (const inv of studentInvoices) {
        if (inv.record_status === 'Voided') continue;
        const found = origAllocs.find((a) => a.invoice_id === inv.id);
        // Max allocatable after reversing this payment's existing allocation on inv
        const effectiveAvailable = round2(inv.balance_amount + (found ? Number(found.allocated_amount) : 0));
        if (effectiveAvailable > 0 || found) {
          initAlloc[inv.id] = {
            selected: Boolean(found),
            amount: found ? String(found.allocated_amount) : '0',
          };
        }
      }
      setAllocMap(initAlloc);
    } else {
      const inv = target.invoice;
      setInvCorrType('invoice_correction');
      setInvMonthBs(inv.billing_month_bs);
      setInvYearBs(inv.billing_year_bs);
      setInvTitle(inv.invoice_title || '');
      setInvLineItems(deriveEditableLineItems(inv));
      setInvDiscount(String(inv.discount_amount || 0));
      setInvScholarship(inv.scholarship_label || '');
      setInvRemarks(inv.remarks || '');
    }
  }, [open, target, studentInvoices]);

  const candidateInvoices = useMemo(() => {
    if (!target || target.kind !== 'payment') return [];
    const origAllocs = target.payment.allocations || [];
    return studentInvoices
      .filter((inv) => inv.record_status !== 'Voided')
      .map((inv) => {
        const origAlloc = origAllocs.find((a) => a.invoice_id === inv.id);
        const restoredBalance = round2(inv.balance_amount + (origAlloc ? Number(origAlloc.allocated_amount) : 0));
        return {
          ...inv,
          restoredBalance,
        };
      })
      .filter((inv) => inv.restoredBalance > 0);
  }, [target, studentInvoices]);

  const parsedNewAmount = round2(Number(corrAmount || 0));
  const selectedAllocs = useMemo(() => {
    return Object.entries(allocMap)
      .filter(([, v]) => v.selected && Number(v.amount) > 0)
      .map(([invoice_id, v]) => ({
        invoice_id,
        allocated_amount: round2(Number(v.amount)),
        advance_allocated: 0,
      }));
  }, [allocMap]);

  const sumSelectedAllocs = round2(
    selectedAllocs.reduce((sum, a) => sum + a.allocated_amount, 0)
  );

  const invGrossTotal = round2(
    invLineItems.reduce((sum, li) => sum + Math.max(0, Number(li.amount || 0)), 0)
  );
  const invDiscountNum = Math.max(0, round2(Number(invDiscount || 0)));
  const invNetTotal = Math.max(0, round2(invGrossTotal - invDiscountNum));

  if (!target) return null;

  const isPayment = target.kind === 'payment';
  const origPay = isPayment ? target.payment : null;
  const origInv = !isPayment ? target.invoice : null;

  function validateStep(): string | null {
    if (reason.trim().length < 5) {
      return 'Please enter a clear correction reason (at least 5 characters).';
    }
    if (isPayment && origPay) {
      if (payCorrType === 'duplicate_reversal') return null;
      if (payCorrType === 'payment_amount') {
        if (!Number.isFinite(parsedNewAmount) || parsedNewAmount <= 0) {
          return 'Corrected payment amount must be greater than zero.';
        }
        if (origPay.payment_type === 'Invoice' && Math.abs(sumSelectedAllocs - parsedNewAmount) > 0.01) {
          return `Allocated invoice amounts (${formatNPR(sumSelectedAllocs, currency)}) must equal the corrected payment amount (${formatNPR(parsedNewAmount, currency)}).`;
        }
      }
      if (payCorrType === 'payment_allocation') {
        if (origPay.payment_type !== 'Invoice') {
          return 'Invoice allocation changes apply only to invoice payments.';
        }
        if (selectedAllocs.length === 0) {
          return 'Select at least one target invoice.';
        }
        if (Math.abs(sumSelectedAllocs - origPay.amount_paid) > 0.01) {
          return `Total allocated (${formatNPR(sumSelectedAllocs, currency)}) must match payment amount (${formatNPR(origPay.amount_paid, currency)}).`;
        }
        for (const alloc of selectedAllocs) {
          const inv = candidateInvoices.find((i) => i.id === alloc.invoice_id);
          if (!inv || alloc.allocated_amount > inv.restoredBalance + 0.01) {
            return `Allocation for ${inv?.invoice_number || 'invoice'} exceeds available balance.`;
          }
        }
      }
      if (payCorrType === 'payment_date' && !corrDate) {
        return 'Select a corrected payment date.';
      }
    } else if (origInv) {
      if (invCorrType === 'invoice_void') {
        if (origInv.paid_amount > 0 || origInv.advance_applied > 0) {
          return 'Cannot void an invoice that has payments or advance applied. Reconcile/reverse linked payments first.';
        }
      } else {
        if (invLineItems.length === 0 || invGrossTotal <= 0) {
          return 'Invoice must have at least one positive fee item.';
        }
        if (invNetTotal < origInv.paid_amount) {
          return `Corrected net total (${formatNPR(invNetTotal, currency)}) cannot be less than already-settled amount (${formatNPR(origInv.paid_amount, currency)}).`;
        }
      }
    }
    return null;
  }

  function handleContinueToConfirm() {
    const err = validateStep();
    if (err) {
      toast.error(err);
      return;
    }
    setStep('confirm');
  }

  async function handleSubmitReconciliation() {
    const err = validateStep();
    if (err) {
      toast.error(err);
      return;
    }
    setSubmitting(true);
    try {
      if (isPayment && origPay) {
        const payload = {
          p_payment_id: origPay.id,
          p_correction_type: payCorrType as ReconciliationCorrectionType,
          p_reason: reason.trim(),
          p_corrected_amount:
            payCorrType === 'payment_amount' ? parsedNewAmount : null,
          p_corrected_date: payCorrType === 'payment_date' ? corrDate : null,
          p_corrected_method: payCorrType === 'payment_method' ? corrMethod : null,
          p_corrected_reference:
            payCorrType === 'payment_method' ? corrReference : null,
          p_corrected_remarks: corrRemarks || null,
          p_corrected_allocations:
            origPay.payment_type === 'Invoice' &&
            (payCorrType === 'payment_amount' || payCorrType === 'payment_allocation')
              ? selectedAllocs
              : null,
          p_idempotency_key: idempotencyKey,
        };
        const { data, error } = await supabase.rpc('reconcile_payment', payload);
        if (error) throw error;
        const res = data as { replacement_receipt_number?: string; correction_type?: string };
        toast.success(
          payCorrType === 'duplicate_reversal'
            ? `Payment ${origPay.receipt_number} reversed and invoice balances restored.`
            : `Reconciled! Replacement receipt ${res?.replacement_receipt_number || ''} issued.`
        );
      } else if (origInv) {
        const { error } = await supabase.rpc('reconcile_invoice', {
          p_invoice_id: origInv.id,
          p_correction_type: invCorrType,
          p_reason: reason.trim(),
          p_billing_month_bs: invCorrType === 'invoice_correction' ? invMonthBs : null,
          p_billing_year_bs: invCorrType === 'invoice_correction' ? invYearBs : null,
          p_invoice_title: invCorrType === 'invoice_correction' ? invTitle : null,
          p_line_items: invCorrType === 'invoice_correction' ? invLineItems : null,
          p_discount_amount: invCorrType === 'invoice_correction' ? invDiscountNum : null,
          p_scholarship_label: invCorrType === 'invoice_correction' ? invScholarship : null,
          p_remarks: invRemarks || null,
          p_idempotency_key: idempotencyKey,
        });
        if (error) throw error;
        toast.success(
          invCorrType === 'invoice_void'
            ? `Invoice ${origInv.invoice_number} voided cleanly.`
            : `Invoice ${origInv.invoice_number} corrected and audit log saved.`
        );
      }
      await onSuccess();
      onOpenChange(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Reconciliation failed');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={
        isPayment
          ? `Reconcile / Correct Entry — ${origPay?.receipt_number}`
          : `Reconcile / Correct Invoice — ${origInv?.invoice_number}`
      }
      maxWidthClass="max-w-3xl"
    >
      <div className="space-y-4 text-sm">
        {/* Transaction / Invoice Identity Banner */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-3 text-xs">
          <div>
            <span className="text-[var(--text-secondary)]">Student: </span>
            <strong className="text-[var(--text-primary)]">
              {isPayment ? origPay?.student_name : origInv?.student_name}
            </strong>{' '}
            ({isPayment ? origPay?.student_code : origInv?.student_code})
          </div>
          {isPayment && origPay ? (
            <div className="tabular-nums">
              Recorded: <strong>{formatNPR(origPay.amount_paid, currency)}</strong> •{' '}
              {adToBs(origPay.payment_date).readable} BS •{' '}
              <Badge variant="secondary">{origPay.payment_method}</Badge>
            </div>
          ) : origInv ? (
            <div className="tabular-nums">
              Total: <strong>{formatNPR(origInv.total_amount, currency)}</strong> • Paid:{' '}
              <strong className="text-emerald-600">{formatNPR(origInv.paid_amount, currency)}</strong> • Due:{' '}
              <strong className="text-rose-600">{formatNPR(origInv.balance_amount, currency)}</strong>
            </div>
          ) : null}
        </div>

        {step === 'edit' ? (
          <>
            {isPayment && origPay && (
              <div className="space-y-4">
                <div>
                  <label className="mb-1 block text-xs font-semibold">Correction Scenario *</label>
                  <Select
                    value={payCorrType}
                    onChange={(e) => {
                      const next = e.target.value as typeof payCorrType;
                      setPayCorrType(next);
                      setCorrAmount(String(origPay.amount_paid));
                    }}
                  >
                    <option value="payment_date">Wrong Payment Date</option>
                    <option value="payment_method">Wrong Payment Method / Reference</option>
                    <option value="payment_amount">Wrong Payment Amount</option>
                    {origPay.payment_type === 'Invoice' && (
                      <option value="payment_allocation">Allocated to Wrong Invoice(s)</option>
                    )}
                    <option value="duplicate_reversal">Duplicate / Mistaken Payment Reversal</option>
                  </Select>
                </div>

                {payCorrType === 'payment_date' && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                        Original Date (BS)
                      </label>
                      <Input value={`${adToBs(origPay.payment_date).readable} BS`} disabled />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold">Corrected Payment Date *</label>
                      <BSDatePicker value={corrDate} onChange={setCorrDate} />
                    </div>
                  </div>
                )}

                {payCorrType === 'payment_method' && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold">Corrected Method *</label>
                      <Select
                        value={corrMethod}
                        onChange={(e) => setCorrMethod(e.target.value as typeof corrMethod)}
                      >
                        <option value="Cash">Cash</option>
                        <option value="Bank Transfer">Bank Transfer</option>
                        <option value="QR / Digital">QR / Digital</option>
                        <option value="Cheque">Cheque</option>
                      </Select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold">Corrected Reference No.</label>
                      <Input
                        value={corrReference}
                        onChange={(e) => setCorrReference(e.target.value)}
                        placeholder="Bank / Cheque / Transaction ref"
                      />
                    </div>
                  </div>
                )}

                {(payCorrType === 'payment_amount' || payCorrType === 'payment_allocation') && (
                  <div className="space-y-3">
                    {payCorrType === 'payment_amount' && (
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                            Original Amount
                          </label>
                          <Input value={formatNPR(origPay.amount_paid, currency)} disabled />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-semibold">Corrected Amount *</label>
                          <Input
                            type="number"
                            step="0.01"
                            min="1"
                            value={corrAmount}
                            onChange={(e) => setCorrAmount(e.target.value)}
                          />
                        </div>
                      </div>
                    )}

                    {origPay.payment_type === 'Invoice' && (
                      <div className="rounded-lg border border-[var(--border)] p-3">
                        <div className="mb-2 flex items-center justify-between text-xs">
                          <span className="font-semibold">
                            Invoice Allocations (Target Sum:{' '}
                            {formatNPR(
                              payCorrType === 'payment_amount' ? parsedNewAmount : origPay.amount_paid,
                              currency
                            )}
                            )
                          </span>
                          <span className="font-bold tabular-nums">
                            Allocated: {formatNPR(sumSelectedAllocs, currency)}
                          </span>
                        </div>
                        <div className="max-h-52 space-y-2 overflow-y-auto">
                          {candidateInvoices.map((inv) => {
                            const entry = allocMap[inv.id] || { selected: false, amount: '0' };
                            return (
                              <div
                                key={inv.id}
                                className="flex flex-wrap items-center justify-between gap-2 rounded border border-[var(--border)] bg-[var(--surface-muted)] px-2.5 py-2 text-xs"
                              >
                                <label className="flex items-center gap-2">
                                  <input
                                    type="checkbox"
                                    checked={entry.selected}
                                    onChange={(e) =>
                                      setAllocMap((prev) => ({
                                        ...prev,
                                        [inv.id]: {
                                          selected: e.target.checked,
                                          amount: e.target.checked
                                            ? entry.amount === '0'
                                              ? String(inv.restoredBalance)
                                              : entry.amount
                                            : '0',
                                        },
                                      }))
                                    }
                                    className="h-3.5 w-3.5 accent-[#2459C5]"
                                  />
                                  <span className="font-mono font-semibold">{inv.invoice_number}</span>
                                  <span>
                                    ({getBSMonthName(inv.billing_month_bs)} {inv.billing_year_bs}) — Max{' '}
                                    {formatNPR(inv.restoredBalance, currency)}
                                  </span>
                                </label>
                                <Input
                                  type="number"
                                  step="0.01"
                                  min="0"
                                  max={inv.restoredBalance}
                                  disabled={!entry.selected}
                                  value={entry.amount}
                                  onChange={(e) =>
                                    setAllocMap((prev) => ({
                                      ...prev,
                                      [inv.id]: { selected: true, amount: e.target.value },
                                    }))
                                  }
                                  className="h-7 w-28 text-right text-xs tabular-nums"
                                />
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {payCorrType === 'duplicate_reversal' && (
                  <div className="flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <div>
                      <strong>Payment Reversal Notice:</strong> Receipt{' '}
                      <span className="font-mono">{origPay.receipt_number}</span> will remain preserved as{' '}
                      <strong>Reversed</strong> in the audit ledger, and all covered invoice balances will be restored. No historical data is deleted.
                    </div>
                  </div>
                )}

                <div>
                  <label className="mb-1 block text-xs font-semibold">Updated Remarks (Optional)</label>
                  <Input
                    value={corrRemarks}
                    onChange={(e) => setCorrRemarks(e.target.value)}
                    placeholder="Optional note printed on replacement receipt"
                  />
                </div>
              </div>
            )}

            {!isPayment && origInv && (
              <div className="space-y-4">
                <div>
                  <label className="mb-1 block text-xs font-semibold">Invoice Action *</label>
                  <Select
                    value={invCorrType}
                    onChange={(e) => setInvCorrType(e.target.value as typeof invCorrType)}
                  >
                    <option value="invoice_correction">Correct Fee Categories / Billing Month / Discount</option>
                    <option value="invoice_void">Void Mistaken Unpaid Invoice (Non-Destructive)</option>
                  </Select>
                </div>

                {invCorrType === 'invoice_void' ? (
                  <div className="flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
                    <FileWarning className="mt-0.5 h-4 w-4 shrink-0" />
                    <div>
                      Voiding marks <span className="font-mono">{origInv.invoice_number}</span> as{' '}
                      <strong>Voided</strong> and excludes it from active receivables while preserving full history. Invoices with payments must have those payments reversed first.
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-xs font-semibold">Billing Month (BS)</label>
                        <Select
                          value={invMonthBs}
                          onChange={(e) => setInvMonthBs(Number(e.target.value))}
                        >
                          {BS_MONTHS.map((m) => (
                            <option key={m.value} value={m.value}>
                              {m.label}
                            </option>
                          ))}
                        </Select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold">Billing Year (BS)</label>
                        <Input
                          type="number"
                          min={2075}
                          max={2120}
                          value={invYearBs}
                          onChange={(e) => setInvYearBs(Number(e.target.value))}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold">Discount ({currency})</label>
                        <Input
                          type="number"
                          step="0.01"
                          min="0"
                          value={invDiscount}
                          onChange={(e) => setInvDiscount(e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-semibold">Bill Description</label>
                        <Input value={invTitle} onChange={(e) => setInvTitle(e.target.value)} />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold">Scholarship Label</label>
                        <Input
                          value={invScholarship}
                          onChange={(e) => setInvScholarship(e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="space-y-2 rounded-lg border border-[var(--border)] p-3">
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span>Fee Categories</span>
                        <span className="tabular-nums">
                          New Net Total: {formatNPR(invNetTotal, currency)}
                        </span>
                      </div>
                      {invLineItems.map((li, idx) => (
                        <div key={`${li.name}-${idx}`} className="flex items-center gap-2">
                          <Input
                            value={li.name}
                            onChange={(e) =>
                              setInvLineItems((prev) =>
                                prev.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x))
                              )
                            }
                            className="h-8 text-xs"
                          />
                          <Input
                            type="number"
                            step="0.01"
                            min="0"
                            value={li.amount}
                            onChange={(e) =>
                              setInvLineItems((prev) =>
                                prev.map((x, i) =>
                                  i === idx ? { ...x, amount: Number(e.target.value || 0) } : x
                                )
                              )
                            }
                            className="h-8 w-32 text-right text-xs tabular-nums"
                          />
                        </div>
                      ))}
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold">Remarks</label>
                      <Input value={invRemarks} onChange={(e) => setInvRemarks(e.target.value)} />
                    </div>
                  </div>
                )}
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold">Reason for Correction * (Required for Audit)</label>
              <Input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Explain why this financial correction is being recorded (e.g., cash entered as cheque)..."
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="button" variant="primary" onClick={handleContinueToConfirm}>
                Review Comparison <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </>
        ) : (
          /* STEP 2: ORIGINAL VS CORRECTED COMPARISON */
          <div className="space-y-4">
            <div className="overflow-x-auto rounded-lg border border-[var(--border)]">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border)] bg-[var(--surface-muted)] font-semibold uppercase text-[var(--text-secondary)]">
                    <th className="px-3 py-2">Field</th>
                    <th className="px-3 py-2">Original</th>
                    <th className="px-3 py-2">Corrected</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {isPayment && origPay ? (
                    <>
                      {payCorrType === 'duplicate_reversal' && (
                        <tr>
                          <td className="px-3 py-2 font-semibold">Record Status</td>
                          <td className="px-3 py-2">Active ({formatNPR(origPay.amount_paid, currency)})</td>
                          <td className="px-3 py-2 font-bold text-rose-600">Reversed (Balance Restored)</td>
                        </tr>
                      )}
                      {payCorrType === 'payment_amount' && (
                        <tr>
                          <td className="px-3 py-2 font-semibold">Payment Amount</td>
                          <td className="px-3 py-2 tabular-nums">{formatNPR(origPay.amount_paid, currency)}</td>
                          <td className="px-3 py-2 font-bold tabular-nums text-[#2459C5]">
                            {formatNPR(parsedNewAmount, currency)}
                          </td>
                        </tr>
                      )}
                      {payCorrType === 'payment_date' && (
                        <tr>
                          <td className="px-3 py-2 font-semibold">Payment Date</td>
                          <td className="px-3 py-2">{adToBs(origPay.payment_date).readable} BS</td>
                          <td className="px-3 py-2 font-bold text-[#2459C5]">
                            {adToBs(corrDate).readable} BS
                          </td>
                        </tr>
                      )}
                      {payCorrType === 'payment_method' && (
                        <>
                          <tr>
                            <td className="px-3 py-2 font-semibold">Payment Method</td>
                            <td className="px-3 py-2">{origPay.payment_method}</td>
                            <td className="px-3 py-2 font-bold text-[#2459C5]">{corrMethod}</td>
                          </tr>
                          <tr>
                            <td className="px-3 py-2 font-semibold">Reference No.</td>
                            <td className="px-3 py-2">{origPay.reference_number || '-'}</td>
                            <td className="px-3 py-2 font-bold text-[#2459C5]">{corrReference || '-'}</td>
                          </tr>
                        </>
                      )}
                      {(payCorrType === 'payment_allocation' || payCorrType === 'payment_amount') &&
                        origPay.payment_type === 'Invoice' && (
                          <tr>
                            <td className="px-3 py-2 font-semibold">Invoice Allocations</td>
                            <td className="px-3 py-2">
                              {(origPay.allocations || [])
                                .map((a) => `${a.invoice_number}: ${formatNPR(a.allocated_amount, currency)}`)
                                .join(', ') || '-'}
                            </td>
                            <td className="px-3 py-2 font-bold text-[#2459C5]">
                              {selectedAllocs
                                .map((a) => {
                                  const inv = candidateInvoices.find((i) => i.id === a.invoice_id);
                                  return `${inv?.invoice_number || a.invoice_id}: ${formatNPR(a.allocated_amount, currency)}`;
                                })
                                .join(', ')}
                            </td>
                          </tr>
                        )}
                      {payCorrType !== 'duplicate_reversal' && (
                        <tr>
                          <td className="px-3 py-2 font-semibold">Receipt Handling</td>
                          <td className="px-3 py-2 font-mono">{origPay.receipt_number} (Active)</td>
                          <td className="px-3 py-2 font-semibold text-emerald-700">
                            Original preserved as Corrected; new sequential receipt issued
                          </td>
                        </tr>
                      )}
                    </>
                  ) : origInv ? (
                    invCorrType === 'invoice_void' ? (
                      <tr>
                        <td className="px-3 py-2 font-semibold">Invoice Status</td>
                        <td className="px-3 py-2">Active ({formatNPR(origInv.total_amount, currency)})</td>
                        <td className="px-3 py-2 font-bold text-rose-600">Voided (Excluded from Active Dues)</td>
                      </tr>
                    ) : (
                      <>
                        <tr>
                          <td className="px-3 py-2 font-semibold">Billing Month</td>
                          <td className="px-3 py-2">
                            {getBSMonthName(origInv.billing_month_bs)} {origInv.billing_year_bs} BS
                          </td>
                          <td className="px-3 py-2 font-bold text-[#2459C5]">
                            {getBSMonthName(invMonthBs)} {invYearBs} BS
                          </td>
                        </tr>
                        <tr>
                          <td className="px-3 py-2 font-semibold">Net Invoice Total</td>
                          <td className="px-3 py-2 tabular-nums">{formatNPR(origInv.total_amount, currency)}</td>
                          <td className="px-3 py-2 font-bold tabular-nums text-[#2459C5]">
                            {formatNPR(invNetTotal, currency)}
                          </td>
                        </tr>
                        <tr>
                          <td className="px-3 py-2 font-semibold">Discount</td>
                          <td className="px-3 py-2 tabular-nums">{formatNPR(origInv.discount_amount, currency)}</td>
                          <td className="px-3 py-2 font-bold tabular-nums text-[#2459C5]">
                            {formatNPR(invDiscountNum, currency)}
                          </td>
                        </tr>
                      </>
                    )
                  ) : null}
                </tbody>
              </table>
            </div>

            <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-3 text-xs">
              <span className="font-semibold">Audit Reason:</span> {reason.trim()}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={submitting}
                onClick={() => setStep('edit')}
              >
                <RotateCcw className="h-3.5 w-3.5" /> Back
              </Button>
              <Button
                type="button"
                variant="primary"
                disabled={submitting}
                onClick={handleSubmitReconciliation}
              >
                <CheckCircle2 className="h-4 w-4" />
                {submitting ? 'Applying Reconciliation...' : 'Confirm & Record Correction'}
              </Button>
            </div>
          </div>
        )}
      </div>
    </Dialog>
  );
}
