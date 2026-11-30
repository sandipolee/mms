'use client';

import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Coins,
  RotateCcw,
  Wallet,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { formatNPR } from '@/lib/utils';
import { adToBs, getBSMonthName, getTodayAD } from '@/lib/nepali-date';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { BSDatePicker } from '@/components/ui/bs-date-picker';

export interface ConsolidatedPayableInvoice {
  id: string;
  invoice_number: string;
  invoice_title: string | null;
  billing_month_bs: number;
  billing_year_bs: number;
  total_amount: number;
  paid_amount: number;
  balance_amount: number;
  status: string;
  created_at: string;
}

export interface ConsolidatedPaymentStudent {
  id: string;
  full_name: string;
  student_code: string;
  class_name: string;
  roll_number?: number | null;
  guardian_name: string;
  contact_number: string;
}

interface ConsolidatedPaymentModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  student: ConsolidatedPaymentStudent | null;
  outstandingInvoices: ConsolidatedPayableInvoice[];
  initialSelectedInvoiceIds?: string[];
  availableAdvance: number;
  currency: string;
  onSuccess: (result: {
    paymentId: string | null;
    receiptNumber: string | null;
    settledViaAdvanceOnly: boolean;
  }) => Promise<void> | void;
}

type PaymentMethod = 'Cash' | 'QR / Digital' | 'Bank Transfer' | 'Cheque';

interface AllocationEntry {
  cash: number;
  advance: number;
}

function round2(val: number): number {
  return Math.round((Number(val) || 0) * 100) / 100;
}

function computeFifoAllocations(
  invoices: ConsolidatedPayableInvoice[],
  totalCash: number,
  totalAdvance: number
): Record<string, AllocationEntry> {
  const map: Record<string, AllocationEntry> = {};
  let remAdv = Math.max(0, round2(totalAdvance));
  let remCash = Math.max(0, round2(totalCash));

  for (const inv of invoices) {
    const due = Math.max(0, round2(inv.balance_amount));
    const advHere = Math.min(due, remAdv);
    remAdv = round2(remAdv - advHere);
    const dueAfterAdv = Math.max(0, round2(due - advHere));
    const cashHere = Math.min(dueAfterAdv, remCash);
    remCash = round2(remCash - cashHere);
    map[inv.id] = { cash: cashHere, advance: advHere };
  }
  return map;
}

export function ConsolidatedPaymentModal({
  open,
  onOpenChange,
  student,
  outstandingInvoices,
  initialSelectedInvoiceIds,
  availableAdvance,
  currency,
  onSuccess,
}: ConsolidatedPaymentModalProps) {
  const supabase = createClient();

  const sortedOutstanding = useMemo(() => {
    return [...outstandingInvoices]
      .filter((i) => i.balance_amount > 0)
      .sort((a, b) => {
        if (a.billing_year_bs !== b.billing_year_bs) return a.billing_year_bs - b.billing_year_bs;
        if (a.billing_month_bs !== b.billing_month_bs) return a.billing_month_bs - b.billing_month_bs;
        return a.created_at.localeCompare(b.created_at);
      });
  }, [outstandingInvoices]);

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [amountPaid, setAmountPaid] = useState<number>(0);
  const [advanceToUse, setAdvanceToUse] = useState<number>(0);
  const [paymentDate, setPaymentDate] = useState<string>(getTodayAD());
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [referenceNumber, setReferenceNumber] = useState<string>('');
  const [remarks, setRemarks] = useState<string>('');
  const [allocations, setAllocations] = useState<Record<string, AllocationEntry>>({});
  const [manualOverride, setManualOverride] = useState<boolean>(false);
  const [idempotencyKey, setIdempotencyKey] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);

  // Reset modal state on open
  useEffect(() => {
    if (!open) return;
    const validInitial = (initialSelectedInvoiceIds || []).filter((id) =>
      sortedOutstanding.some((inv) => inv.id === id)
    );
    const defaultIds =
      validInitial.length > 0 ? validInitial : sortedOutstanding.map((inv) => inv.id);
    const defaultInvs = sortedOutstanding.filter((inv) => defaultIds.includes(inv.id));
    const defaultDue = round2(defaultInvs.reduce((s, i) => s + i.balance_amount, 0));

    setStep(1);
    setSelectedIds(defaultIds);
    setAmountPaid(defaultDue);
    setAdvanceToUse(0);
    setPaymentDate(getTodayAD());
    setPaymentMethod('Cash');
    setReferenceNumber('');
    setRemarks('');
    setManualOverride(false);
    setAllocations(computeFifoAllocations(defaultInvs, defaultDue, 0));
    setIdempotencyKey('');
    setSubmitting(false);
  }, [open, initialSelectedInvoiceIds, sortedOutstanding]);

  const selectedInvoices = useMemo(
    () => sortedOutstanding.filter((inv) => selectedIds.includes(inv.id)),
    [sortedOutstanding, selectedIds]
  );

  const selectedOutstandingTotal = useMemo(
    () => round2(selectedInvoices.reduce((s, inv) => s + inv.balance_amount, 0)),
    [selectedInvoices]
  );

  // Re-run FIFO auto-allocation whenever selection or payment figures change (unless manually overridden)
  useEffect(() => {
    if (!open || manualOverride) return;
    setAllocations(computeFifoAllocations(selectedInvoices, amountPaid, advanceToUse));
  }, [open, manualOverride, selectedInvoices, amountPaid, advanceToUse]);

  function toggleInvoice(id: string) {
    setManualOverride(false);
    setSelectedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      const nextDue = round2(
        sortedOutstanding
          .filter((inv) => next.includes(inv.id))
          .reduce((s, i) => s + i.balance_amount, 0)
      );
      setAdvanceToUse(0);
      setAmountPaid(nextDue);
      return next;
    });
  }

  function selectAllInvoices() {
    setManualOverride(false);
    const allIds = sortedOutstanding.map((inv) => inv.id);
    setSelectedIds(allIds);
    const allDue = round2(sortedOutstanding.reduce((s, i) => s + i.balance_amount, 0));
    setAdvanceToUse(0);
    setAmountPaid(allDue);
  }

  function deselectAllInvoices() {
    setManualOverride(false);
    setSelectedIds([]);
    setAdvanceToUse(0);
    setAmountPaid(0);
  }

  function handleTotalAmountChange(nextCash: number) {
    const clean = Math.max(0, round2(nextCash));
    setAmountPaid(clean);
    setManualOverride(false);
  }

  function handleAdvanceChange(nextAdv: number) {
    const maxAdv = Math.min(round2(availableAdvance), selectedOutstandingTotal);
    const cleanAdv = Math.max(0, Math.min(maxAdv, round2(nextAdv)));
    setAdvanceToUse(cleanAdv);
    const remainingForCash = Math.max(0, round2(selectedOutstandingTotal - cleanAdv));
    if (amountPaid > remainingForCash) {
      setAmountPaid(remainingForCash);
    }
    setManualOverride(false);
  }

  function handleManualCashAllocation(invoiceId: string, nextCash: number) {
    setManualOverride(true);
    setAllocations((prev) => {
      const cur = prev[invoiceId] || { cash: 0, advance: 0 };
      return {
        ...prev,
        [invoiceId]: {
          ...cur,
          cash: Math.max(0, round2(nextCash)),
        },
      };
    });
  }

  function resetToAutoAllocate() {
    setManualOverride(false);
    setAllocations(computeFifoAllocations(selectedInvoices, amountPaid, advanceToUse));
  }

  const allocatedCashSum = useMemo(
    () =>
      round2(
        selectedInvoices.reduce((s, inv) => s + (allocations[inv.id]?.cash || 0), 0)
      ),
    [selectedInvoices, allocations]
  );

  const allocatedAdvSum = useMemo(
    () =>
      round2(
        selectedInvoices.reduce((s, inv) => s + (allocations[inv.id]?.advance || 0), 0)
      ),
    [selectedInvoices, allocations]
  );

  const validationError = useMemo(() => {
    if (selectedInvoices.length === 0) return 'Select at least one outstanding invoice.';
    const cleanCash = round2(amountPaid);
    const cleanAdv = round2(advanceToUse);
    if (cleanCash < 0 || cleanAdv < 0) return 'Amounts cannot be negative.';
    if (cleanCash + cleanAdv <= 0) return 'Enter a payment amount or advance credit to apply.';
    if (cleanAdv > round2(availableAdvance)) {
      return `Advance credit cannot exceed available balance (${formatNPR(availableAdvance, currency)}).`;
    }
    if (round2(cleanCash + cleanAdv) > selectedOutstandingTotal) {
      return `Payment (${formatNPR(cleanCash + cleanAdv, currency)}) exceeds selected outstanding (${formatNPR(selectedOutstandingTotal, currency)}). Record any excess separately via Add Advance.`;
    }
    for (const inv of selectedInvoices) {
      const alloc = allocations[inv.id] || { cash: 0, advance: 0 };
      if (alloc.cash < 0 || alloc.advance < 0) {
        return `Allocation cannot be negative for ${inv.invoice_number}.`;
      }
      if (round2(alloc.cash + alloc.advance) > round2(inv.balance_amount)) {
        return `Allocation for ${inv.invoice_number} exceeds its outstanding balance (${formatNPR(inv.balance_amount, currency)}).`;
      }
    }
    if (Math.abs(allocatedCashSum - cleanCash) > 0.009) {
      return `Sum of invoice cash allocations (${formatNPR(allocatedCashSum, currency)}) must equal total payment amount (${formatNPR(cleanCash, currency)}).`;
    }
    if (Math.abs(allocatedAdvSum - cleanAdv) > 0.009) {
      return `Sum of invoice advance allocations (${formatNPR(allocatedAdvSum, currency)}) must equal advance credit applied (${formatNPR(cleanAdv, currency)}).`;
    }
    return null;
  }, [
    selectedInvoices,
    amountPaid,
    advanceToUse,
    availableAdvance,
    selectedOutstandingTotal,
    allocations,
    allocatedCashSum,
    allocatedAdvSum,
    currency,
  ]);

  const previewRows = useMemo(() => {
    return selectedInvoices
      .map((inv) => {
        const alloc = allocations[inv.id] || { cash: 0, advance: 0 };
        const totalSettledHere = round2(alloc.cash + alloc.advance);
        const remainingAfter = Math.max(0, round2(inv.balance_amount - totalSettledHere));
        const newStatus =
          remainingAfter <= 0 ? 'Paid' : inv.paid_amount + totalSettledHere > 0 ? 'Partial' : 'Unpaid';
        return {
          invoice: inv,
          cashAllocated: round2(alloc.cash),
          advanceAllocated: round2(alloc.advance),
          totalSettledHere,
          remainingAfter,
          newStatus,
        };
      })
      .filter((r) => r.totalSettledHere > 0);
  }, [selectedInvoices, allocations]);

  function goToPreview() {
    if (validationError) {
      toast.error(validationError);
      return;
    }
    if (!idempotencyKey) {
      const nextKey =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `pay-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      setIdempotencyKey(nextKey);
    }
    setStep(3);
  }

  async function handleConfirmPayment() {
    if (!student || submitting) return;
    if (validationError) {
      toast.error(validationError);
      return;
    }

    const payloadAllocations = previewRows.map((r) => ({
      invoice_id: r.invoice.id,
      allocated_amount: r.cashAllocated,
      advance_allocated: r.advanceAllocated,
    }));

    if (payloadAllocations.length === 0) {
      toast.error('No positive invoice allocations to record.');
      return;
    }

    const activeKey =
      idempotencyKey ||
      (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `pay-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);

    setSubmitting(true);
    try {
      const { data, error } = await supabase.rpc('record_consolidated_payment', {
        p_student_id: student.id,
        p_payment_date: paymentDate,
        p_amount_paid: round2(amountPaid),
        p_payment_method: paymentMethod,
        p_reference_number: referenceNumber.trim() || null,
        p_remarks: remarks.trim() || null,
        p_allocations: payloadAllocations,
        p_idempotency_key: activeKey,
      });

      if (error) throw error;

      const res = (data || {}) as {
        idempotent_replay?: boolean;
        payment_id?: string | null;
        receipt_number?: string | null;
        settled_via_advance_only?: boolean;
      };

      onOpenChange(false);
      await onSuccess({
        paymentId: res.payment_id || null,
        receiptNumber: res.receipt_number || null,
        settledViaAdvanceOnly: Boolean(res.settled_via_advance_only),
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to record payment');
    } finally {
      setSubmitting(false);
    }
  }

  if (!student) return null;

  const totalRemainingSelected = Math.max(
    0,
    round2(selectedOutstandingTotal - round2(amountPaid) - round2(advanceToUse))
  );
  const totalStudentOutstanding = round2(
    sortedOutstanding.reduce((s, inv) => s + inv.balance_amount, 0)
  );
  const totalStudentRemainingAfter = Math.max(
    0,
    round2(totalStudentOutstanding - round2(amountPaid) - round2(advanceToUse))
  );

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!submitting) onOpenChange(next);
      }}
      title={`Record Payment — ${student.full_name}`}
      description={`${student.class_name}${student.roll_number ? ` • Roll ${String(student.roll_number).padStart(2, '0')}` : ''} • Select one or multiple unpaid invoices to settle with a single receipt.`}
      maxWidthClass="max-w-4xl"
    >
      <div className="space-y-4">
        {/* Stepper Indicator */}
        <div className="flex flex-wrap items-center gap-2 border-b border-[var(--border)] pb-3 text-xs font-semibold">
          {(
            [
              [1, '1. Select Invoices'],
              [2, '2. Payment & Allocation'],
              [3, '3. Preview & Confirm'],
            ] as const
          ).map(([idx, label]) => (
            <span
              key={idx}
              className={`inline-flex items-center rounded-full px-3 py-1 ${
                step === idx
                  ? 'bg-[#2459C5] text-white dark:bg-[#4F8CFF] dark:text-[#0F172A]'
                  : step > idx
                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-[#4ADE80]'
                    : 'bg-[var(--surface-muted)] text-[var(--text-secondary)]'
              }`}
            >
              {label}
            </span>
          ))}
        </div>

        {/* STEP 1: SELECT OUTSTANDING INVOICES */}
        {step === 1 && (
          <div className="space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[var(--border)] bg-[var(--surface-muted)] p-3 text-xs">
              <div>
                <span className="text-[var(--text-secondary)]">Outstanding Invoices: </span>
                <strong className="text-[var(--text-primary)]">{sortedOutstanding.length}</strong>
                <span className="mx-2 text-[var(--border-strong)]">•</span>
                <span className="text-[var(--text-secondary)]">Selected: </span>
                <strong className="text-[#2459C5] dark:text-[#4F8CFF]">
                  {selectedInvoices.length} ({formatNPR(selectedOutstandingTotal, currency)})
                </strong>
              </div>
              <div className="flex items-center gap-2">
                <Button type="button" size="sm" variant="outline" onClick={selectAllInvoices}>
                  Select All
                </Button>
                <Button type="button" size="sm" variant="outline" onClick={deselectAllInvoices}>
                  Clear
                </Button>
              </div>
            </div>

            <div className="overflow-x-auto rounded-[10px] border border-[var(--border)]">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border)] bg-[var(--surface-muted)] text-[11px] font-semibold uppercase text-[var(--text-secondary)]">
                    <th className="w-10 px-2.5 py-2.5 text-center">
                      <input
                        type="checkbox"
                        aria-label="Toggle all outstanding invoices"
                        checked={
                          sortedOutstanding.length > 0 &&
                          selectedInvoices.length === sortedOutstanding.length
                        }
                        onChange={(e) =>
                          e.target.checked ? selectAllInvoices() : deselectAllInvoices()
                        }
                        className="h-4 w-4 accent-[#2459C5]"
                      />
                    </th>
                    <th className="px-2.5 py-2.5">Invoice No.</th>
                    <th className="px-2.5 py-2.5">Billing Month</th>
                    <th className="px-2.5 py-2.5">Description</th>
                    <th className="px-2.5 py-2.5 text-right">Original</th>
                    <th className="px-2.5 py-2.5 text-right">Prev. Paid</th>
                    <th className="px-2.5 py-2.5 text-right">Outstanding</th>
                    <th className="px-2.5 py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {sortedOutstanding.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-8 text-center text-[var(--text-secondary)]">
                        All invoices for {student.full_name} are settled.
                      </td>
                    </tr>
                  ) : (
                    sortedOutstanding.map((inv) => {
                      const checked = selectedIds.includes(inv.id);
                      const desc =
                        inv.invoice_title ||
                        `Monthly Fee – ${getBSMonthName(inv.billing_month_bs)} ${inv.billing_year_bs} BS`;
                      return (
                        <tr
                          key={inv.id}
                          onClick={() => toggleInvoice(inv.id)}
                          className={`cursor-pointer transition ${
                            checked
                              ? 'bg-[#EFF6FF]/60 dark:bg-[#1E3A5F]/30'
                              : 'hover:bg-[var(--surface-hover)]'
                          }`}
                        >
                          <td className="px-2.5 py-2.5 text-center" onClick={(e) => e.stopPropagation()}>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleInvoice(inv.id)}
                              className="h-4 w-4 accent-[#2459C5]"
                            />
                          </td>
                          <td className="px-2.5 py-2.5 font-mono text-[11px] font-semibold text-[var(--text-primary)]">
                            {inv.invoice_number}
                          </td>
                          <td className="px-2.5 py-2.5 whitespace-nowrap">
                            {getBSMonthName(inv.billing_month_bs)} {inv.billing_year_bs} BS
                          </td>
                          <td className="px-2.5 py-2.5 font-medium text-[var(--text-primary)]">{desc}</td>
                          <td className="px-2.5 py-2.5 text-right tabular-nums">
                            {formatNPR(inv.total_amount, currency)}
                          </td>
                          <td className="px-2.5 py-2.5 text-right tabular-nums text-emerald-600 dark:text-emerald-400">
                            {formatNPR(inv.paid_amount, currency)}
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-bold tabular-nums text-rose-600 dark:text-rose-400">
                            {formatNPR(inv.balance_amount, currency)}
                          </td>
                          <td className="px-2.5 py-2.5">
                            <Badge variant={inv.status === 'Partial' ? 'warning' : 'destructive'}>
                              {inv.status}
                            </Badge>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between pt-1">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button
                type="button"
                disabled={selectedInvoices.length === 0}
                onClick={() => setStep(2)}
              >
                Continue to Payment ({selectedInvoices.length})
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}

        {/* STEP 2: PAYMENT FORM & AUTOMATIC/MANUAL ALLOCATION */}
        {step === 2 && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              {/* Left: Payment Inputs */}
              <div className="space-y-3 rounded-[10px] border border-[var(--border)] bg-[var(--surface-muted)] p-4 lg:col-span-5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[var(--text-secondary)]">
                    Selected ({selectedInvoices.length} invoice{selectedInvoices.length === 1 ? '' : 's'})
                  </span>
                  <span className="font-bold tabular-nums text-rose-600 dark:text-rose-400">
                    Due: {formatNPR(selectedOutstandingTotal, currency)}
                  </span>
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-xs font-semibold text-[var(--text-primary)]">
                      Total Payment Amount ({currency}) *
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        handleTotalAmountChange(Math.max(0, round2(selectedOutstandingTotal - advanceToUse)))
                      }
                      className="text-[11px] font-semibold text-[#2459C5] hover:underline dark:text-[#4F8CFF] cursor-pointer"
                    >
                      Fill Full Due
                    </button>
                  </div>
                  <Input
                    type="number"
                    step="0.01"
                    min={0}
                    max={selectedOutstandingTotal}
                    value={amountPaid}
                    onChange={(e) => handleTotalAmountChange(Number(e.target.value))}
                  />
                </div>

                {availableAdvance > 0 && (
                  <div className="rounded-[8px] border border-teal-200 bg-teal-50/70 p-2.5 text-xs dark:border-teal-900/60 dark:bg-teal-950/30">
                    <div className="mb-1 flex items-center justify-between font-semibold text-teal-800 dark:text-teal-300">
                      <span className="flex items-center gap-1.5">
                        <Coins className="h-3.5 w-3.5" />
                        Apply Advance Credit
                      </span>
                      <span>Avail: {formatNPR(availableAdvance, currency)}</span>
                    </div>
                    <Input
                      type="number"
                      step="0.01"
                      min={0}
                      max={Math.min(availableAdvance, selectedOutstandingTotal)}
                      value={advanceToUse}
                      onChange={(e) => handleAdvanceChange(Number(e.target.value))}
                      className="h-8.5 text-xs"
                    />
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[var(--text-primary)]">
                      Payment Date (BS)
                    </label>
                    <BSDatePicker value={paymentDate} onChange={setPaymentDate} />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[var(--text-primary)]">
                      Payment Method
                    </label>
                    <Select
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                    >
                      <option value="Cash">Cash</option>
                      <option value="QR / Digital">QR / Digital</option>
                      <option value="Bank Transfer">Bank Transfer</option>
                      <option value="Cheque">Cheque</option>
                    </Select>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--text-primary)]">
                    Transaction Reference
                  </label>
                  <Input
                    value={referenceNumber}
                    onChange={(e) => setReferenceNumber(e.target.value)}
                    placeholder="Optional (e.g. eSewa / Cheque / Bank Ref)"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--text-primary)]">
                    Remarks
                  </label>
                  <Input
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    placeholder="Optional note"
                  />
                </div>
              </div>

              {/* Right: Invoice-wise Allocation Table */}
              <div className="space-y-3 lg:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                      Invoice-Wise Allocation
                    </h3>
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      Auto-allocated oldest first. Adjust individual invoice amounts if needed.
                    </p>
                  </div>
                  {manualOverride && (
                    <Button type="button" size="sm" variant="outline" onClick={resetToAutoAllocate}>
                      <RotateCcw className="h-3.5 w-3.5" />
                      Auto-Allocate
                    </Button>
                  )}
                </div>

                <div className="overflow-x-auto rounded-[10px] border border-[var(--border)]">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[var(--border)] bg-[var(--surface-muted)] text-[11px] font-semibold uppercase text-[var(--text-secondary)]">
                        <th className="px-2.5 py-2">Invoice</th>
                        <th className="px-2.5 py-2 text-right">Due</th>
                        {advanceToUse > 0 && <th className="px-2.5 py-2 text-right">Adv.</th>}
                        <th className="w-28 px-2.5 py-2 text-right">Pay Now ({currency})</th>
                        <th className="px-2.5 py-2 text-right">Remaining</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]">
                      {selectedInvoices.map((inv) => {
                        const alloc = allocations[inv.id] || { cash: 0, advance: 0 };
                        const maxCashHere = Math.max(0, round2(inv.balance_amount - alloc.advance));
                        const remAfter = Math.max(
                          0,
                          round2(inv.balance_amount - alloc.cash - alloc.advance)
                        );
                        return (
                          <tr key={inv.id}>
                            <td className="px-2.5 py-2">
                              <div className="font-mono text-[11px] font-semibold text-[var(--text-primary)]">
                                {inv.invoice_number}
                              </div>
                              <div className="text-[11px] text-[var(--text-secondary)]">
                                {inv.invoice_title ||
                                  `${getBSMonthName(inv.billing_month_bs)} ${inv.billing_year_bs} BS`}
                              </div>
                            </td>
                            <td className="px-2.5 py-2 text-right tabular-nums text-[var(--text-secondary)]">
                              {formatNPR(inv.balance_amount, currency)}
                            </td>
                            {advanceToUse > 0 && (
                              <td className="px-2.5 py-2 text-right tabular-nums text-teal-700 dark:text-teal-300">
                                {alloc.advance > 0 ? formatNPR(alloc.advance, currency) : '—'}
                              </td>
                            )}
                            <td className="px-2.5 py-2 text-right">
                              <Input
                                type="number"
                                step="0.01"
                                min={0}
                                max={maxCashHere}
                                value={alloc.cash}
                                onChange={(e) =>
                                  handleManualCashAllocation(inv.id, Number(e.target.value))
                                }
                                className="h-8 text-right text-xs tabular-nums"
                              />
                            </td>
                            <td className="px-2.5 py-2 text-right font-semibold tabular-nums">
                              {remAfter <= 0 ? (
                                <span className="text-emerald-600 dark:text-emerald-400">Settled</span>
                              ) : (
                                <span className="text-rose-600 dark:text-rose-400">
                                  {formatNPR(remAfter, currency)}
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="border-t border-[var(--border)] bg-[var(--surface-muted)] font-semibold">
                        <td className="px-2.5 py-2">Totals</td>
                        <td className="px-2.5 py-2 text-right tabular-nums">
                          {formatNPR(selectedOutstandingTotal, currency)}
                        </td>
                        {advanceToUse > 0 && (
                          <td className="px-2.5 py-2 text-right tabular-nums text-teal-700 dark:text-teal-300">
                            {formatNPR(allocatedAdvSum, currency)}
                          </td>
                        )}
                        <td className="px-2.5 py-2 text-right tabular-nums text-[#2459C5] dark:text-[#4F8CFF]">
                          {formatNPR(allocatedCashSum, currency)}
                        </td>
                        <td className="px-2.5 py-2 text-right tabular-nums">
                          {formatNPR(totalRemainingSelected, currency)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>

                {validationError && (
                  <div className="flex items-start gap-2 rounded-[8px] border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{validationError}</span>
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <Button type="button" variant="outline" onClick={() => setStep(1)}>
                <ArrowLeft className="h-4 w-4" />
                Back to Invoices
              </Button>
              <Button type="button" disabled={Boolean(validationError)} onClick={goToPreview}>
                Preview Confirmation
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}

        {/* STEP 3: PREVIEW & CONFIRM (ZERO DB WRITES UNTIL CONFIRM) */}
        {step === 3 && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 rounded-[10px] border border-[var(--border)] bg-[var(--surface-muted)] p-4 text-xs sm:grid-cols-3">
              <div>
                <p className="text-[var(--text-secondary)]">Student</p>
                <p className="font-semibold text-[var(--text-primary)]">{student.full_name}</p>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  {student.class_name}
                  {student.roll_number ? ` • Roll ${String(student.roll_number).padStart(2, '0')}` : ''}
                </p>
              </div>
              <div>
                <p className="text-[var(--text-secondary)]">Payment Details</p>
                <p className="font-semibold text-[var(--text-primary)]">
                  {adToBs(paymentDate).readable} BS • {paymentMethod}
                </p>
                {referenceNumber && (
                  <p className="font-mono text-[11px] text-[var(--text-secondary)]">
                    Ref: {referenceNumber}
                  </p>
                )}
              </div>
              <div className="sm:text-right">
                <p className="text-[var(--text-secondary)]">
                  {amountPaid > 0 ? 'One Consolidated Receipt' : 'Advance Settlement Only'}
                </p>
                <p className="text-base font-bold tabular-nums text-[#2459C5] dark:text-[#4F8CFF]">
                  {formatNPR(amountPaid, currency)}
                </p>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  Covers {previewRows.length} invoice{previewRows.length === 1 ? '' : 's'}
                </p>
              </div>
            </div>

            <div className="overflow-x-auto rounded-[10px] border border-[var(--border)]">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border)] bg-[var(--surface-muted)] text-[11px] font-semibold uppercase text-[var(--text-secondary)]">
                    <th className="px-3 py-2">Invoice No.</th>
                    <th className="px-3 py-2">Description</th>
                    <th className="px-3 py-2 text-right">Due Before</th>
                    <th className="px-3 py-2 text-right">Cash Paid</th>
                    {advanceToUse > 0 && <th className="px-3 py-2 text-right">Advance</th>}
                    <th className="px-3 py-2 text-right">Remaining</th>
                    <th className="px-3 py-2">New Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {previewRows.map((row) => (
                    <tr key={row.invoice.id}>
                      <td className="px-3 py-2 font-mono text-[11px] font-semibold">
                        {row.invoice.invoice_number}
                      </td>
                      <td className="px-3 py-2">
                        {row.invoice.invoice_title ||
                          `${getBSMonthName(row.invoice.billing_month_bs)} ${row.invoice.billing_year_bs} BS`}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {formatNPR(row.invoice.balance_amount, currency)}
                      </td>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                        {formatNPR(row.cashAllocated, currency)}
                      </td>
                      {advanceToUse > 0 && (
                        <td className="px-3 py-2 text-right tabular-nums text-teal-600 dark:text-teal-300">
                          {formatNPR(row.advanceAllocated, currency)}
                        </td>
                      )}
                      <td className="px-3 py-2 text-right font-semibold tabular-nums">
                        {formatNPR(row.remainingAfter, currency)}
                      </td>
                      <td className="px-3 py-2">
                        <Badge variant={row.newStatus === 'Paid' ? 'success' : 'warning'}>
                          {row.newStatus}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[var(--border)] bg-[var(--surface-muted)] px-4 py-3 text-xs">
              <div className="space-y-0.5">
                <div>
                  Total Amount Received:{' '}
                  <strong className="tabular-nums text-[var(--text-primary)]">
                    {formatNPR(amountPaid, currency)}
                  </strong>
                  {advanceToUse > 0 && (
                    <span className="ml-2 text-teal-700 dark:text-teal-300">
                      (Advance Used: {formatNPR(advanceToUse, currency)} • Remaining Adv:{' '}
                      {formatNPR(Math.max(0, round2(availableAdvance - advanceToUse)), currency)})
                    </span>
                  )}
                </div>
                <div className="text-[var(--text-secondary)]">
                  Student Total Outstanding After Payment:{' '}
                  <strong className="tabular-nums text-[var(--text-primary)]">
                    {formatNPR(totalStudentRemainingAfter, currency)}
                  </strong>
                </div>
              </div>
              <div className="text-[11px] font-medium text-[var(--text-secondary)]">
                Preview only — no records saved yet
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <Button
                type="button"
                variant="outline"
                disabled={submitting}
                onClick={() => setStep(2)}
              >
                <ArrowLeft className="h-4 w-4" />
                Back to Edit
              </Button>
              <Button
                type="button"
                disabled={submitting || Boolean(validationError)}
                onClick={handleConfirmPayment}
              >
                {amountPaid > 0 ? <CheckCircle2 className="h-4 w-4" /> : <Wallet className="h-4 w-4" />}
                {submitting ? 'Recording Payment...' : 'Confirm Payment'}
              </Button>
            </div>
          </div>
        )}
      </div>
    </Dialog>
  );
}
