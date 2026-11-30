'use client';

import { formatNPR, numberToWordsNPR } from '@/lib/utils';
import { adToBs, getBSMonthName } from '@/lib/nepali-date';
import type { InvoiceLineItem, SchoolSettings } from '@/types/database';

export interface PrintableReceiptPayment {
  id: string;
  receipt_number: string;
  payment_type: 'Invoice' | 'Advance';
  invoice_number: string;
  invoice_title?: string | null;
  billing_month_bs?: number | null;
  billing_year_bs?: number | null;
  tuition_amount: number;
  admission_amount: number;
  exam_amount: number;
  other_amount: number;
  custom_charge_label?: string | null;
  custom_charge_amount: number;
  line_items?: InvoiceLineItem[];
  invoice_advance_applied: number;
  discount_amount: number;
  scholarship_label?: string | null;
  invoice_total: number;
  invoice_balance: number;
  student_name: string;
  student_code: string;
  payment_date: string;
  amount_paid: number;
  payment_method: string;
  reference_number?: string | null;
  remarks?: string | null;
}

interface PrintableReceiptProps {
  payment: PrintableReceiptPayment;
  studentMeta?: {
    class_name?: string;
    roll_number?: number | null;
    student_code?: string;
    address?: string;
  };
  academicYearName: string;
  settings: SchoolSettings | null;
  currency: string;
  currentAdvanceAvailable: number;
}

function ReceiptQuarterCopy({
  copyLabel,
  payment,
  studentMeta,
  academicYearName,
  settings,
  currency,
  currentAdvanceAvailable,
}: PrintableReceiptProps & { copyLabel: 'SCHOOL COPY' | 'PARENT COPY' }) {
  const isAdvance = payment.payment_type === 'Advance';
  const schoolTitle = (settings?.school_name || 'BAL BATIKA MONTESSORI SCHOOL').toUpperCase();
  const schoolAddress = settings?.address || 'Tulsipur-6, Dang';
  const schoolPhone = settings?.phone || '';
  const logoSrc =
    settings?.school_logo_url && settings.school_logo_url.trim().length > 0
      ? settings.school_logo_url
      : '/school-logo.jpg';

  const bsDate = adToBs(payment.payment_date).readable;
  const periodLabel = isAdvance
    ? 'Advance Deposit'
    : payment.billing_month_bs
      ? `${getBSMonthName(payment.billing_month_bs)} ${payment.billing_year_bs || ''}`
      : payment.invoice_title || '-';

  // Build ordered particulars lines from JSONB line_items or fallback legacy fields
  const lines: Array<{ particulars: string; amount: number; remarks?: string }> = [];
  if (isAdvance) {
    lines.push({
      particulars: 'Advance Fee Deposit',
      amount: payment.amount_paid,
      remarks: `Credit Bal: ${formatNPR(currentAdvanceAvailable, currency)}`,
    });
  } else if (Array.isArray(payment.line_items) && payment.line_items.length > 0) {
    for (const item of payment.line_items) {
      if (Number(item.amount) > 0) {
        lines.push({
          particulars: item.name === 'Monthly Tuition' ? 'Monthly Fee' : item.name,
          amount: Number(item.amount),
          remarks: item.remarks || undefined,
        });
      }
    }
  } else {
    if (payment.tuition_amount > 0) {
      lines.push({ particulars: 'Monthly Fee', amount: payment.tuition_amount });
    }
    if (payment.admission_amount > 0) {
      lines.push({ particulars: 'Admission Fee', amount: payment.admission_amount });
    }
    if (payment.exam_amount > 0) {
      lines.push({ particulars: 'Exam Fee', amount: payment.exam_amount });
    }
    if (payment.other_amount > 0) {
      lines.push({ particulars: 'Other Charges', amount: payment.other_amount });
    }
    if (payment.custom_charge_amount > 0) {
      lines.push({
        particulars: payment.custom_charge_label || 'Other Fee',
        amount: payment.custom_charge_amount,
      });
    }
    if (lines.length === 0) {
      lines.push({
        particulars: payment.invoice_title || 'School Fee',
        amount: payment.invoice_total + payment.discount_amount,
      });
    }
  }

  return (
    <section className="receipt-quarter-copy flex flex-col justify-between border border-neutral-400 bg-white p-3 text-black">
      <div>
        {/* Top Row: Original Logo + School Identity + Copy Label */}
        <div className="flex items-start justify-between gap-2 border-b border-black pb-1.5">
          <div className="flex items-center gap-2 min-w-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={logoSrc}
              alt="School Logo"
              className="h-9 w-9 shrink-0 rounded-full border border-neutral-300 object-contain"
            />
            <div className="min-w-0 leading-tight">
              <h2 className="truncate text-[11px] font-bold tracking-tight text-black">{schoolTitle}</h2>
              <p className="truncate text-[9px] text-neutral-800">{schoolAddress}</p>
              {schoolPhone && <p className="text-[8.5px] text-neutral-800">Phone: {schoolPhone}</p>}
            </div>
          </div>
          <div className="shrink-0 text-right">
            <span className="inline-block border border-black px-1.5 py-0.5 text-[8.5px] font-bold uppercase tracking-wide text-black">
              {copyLabel}
            </span>
            <p className="mt-0.5 text-[8px] font-semibold uppercase text-neutral-700">
              {isAdvance ? 'Advance Receipt' : 'Fee Receipt'}
            </p>
          </div>
        </div>

        {/* Compact Student & Receipt Metadata */}
        <div className="mt-1.5 grid grid-cols-2 gap-x-2 gap-y-0.5 text-[9.5px] leading-tight">
          <div>
            <span className="text-neutral-700">Receipt No: </span>
            <strong className="font-mono">{payment.receipt_number}</strong>
          </div>
          <div className="text-right">
            <span className="text-neutral-700">Date (BS): </span>
            <strong>{bsDate}</strong>
          </div>
          <div className="truncate">
            <span className="text-neutral-700">Student: </span>
            <strong>{payment.student_name}</strong>
          </div>
          <div className="text-right">
            <span className="text-neutral-700">Class: </span>
            <strong>{studentMeta?.class_name || '-'}</strong>
            {studentMeta?.roll_number ? ` (Roll ${String(studentMeta.roll_number).padStart(2, '0')})` : ''}
          </div>
          <div className="truncate">
            <span className="text-neutral-700">Session: </span>
            <strong>{academicYearName}</strong>
          </div>
          <div className="text-right truncate">
            <span className="text-neutral-700">Month/Period: </span>
            <strong>{periodLabel}</strong>
          </div>
        </div>

        {/* Fee Particulars Table (Matches Physical Receipt Structure) */}
        <table className="mt-1.5 w-full border-collapse border border-black text-[9px] leading-tight">
          <thead>
            <tr className="bg-neutral-100 font-bold text-black">
              <th className="w-7 border border-black px-1 py-0.5 text-center">S.N</th>
              <th className="border border-black px-1.5 py-0.5 text-left">Particulars</th>
              <th className="w-20 border border-black px-1.5 py-0.5 text-right">Amount ({currency})</th>
              <th className="w-16 border border-black px-1 py-0.5 text-left">Remarks</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line, idx) => (
              <tr key={`${line.particulars}-${idx}`}>
                <td className="border border-black px-1 py-0.5 text-center">{idx + 1}</td>
                <td className="border border-black px-1.5 py-0.5 font-medium">{line.particulars}</td>
                <td className="border border-black px-1.5 py-0.5 text-right tabular-nums">
                  {Number(line.amount).toLocaleString('en-NP', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </td>
                <td className="border border-black px-1 py-0.5 text-[8px] text-neutral-700">
                  {line.remarks || ''}
                </td>
              </tr>
            ))}

            {!isAdvance && payment.discount_amount > 0 && (
              <tr>
                <td className="border border-black px-1 py-0.5 text-center">•</td>
                <td className="border border-black px-1.5 py-0.5">
                  Scholarship / Discount{payment.scholarship_label ? ` (${payment.scholarship_label})` : ''}
                </td>
                <td className="border border-black px-1.5 py-0.5 text-right tabular-nums">
                  -{Number(payment.discount_amount).toLocaleString('en-NP', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </td>
                <td className="border border-black px-1 py-0.5 text-[8px]">Deduction</td>
              </tr>
            )}

            {!isAdvance && payment.invoice_advance_applied > 0 && (
              <tr>
                <td className="border border-black px-1 py-0.5 text-center">•</td>
                <td className="border border-black px-1.5 py-0.5">Adjusted from Advance</td>
                <td className="border border-black px-1.5 py-0.5 text-right tabular-nums">
                  -{Number(payment.invoice_advance_applied).toLocaleString('en-NP', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </td>
                <td className="border border-black px-1 py-0.5 text-[8px]">Advance</td>
              </tr>
            )}

            {!isAdvance && (
              <tr className="font-semibold">
                <td colSpan={2} className="border border-black px-1.5 py-0.5 text-right">
                  Total Amount
                </td>
                <td className="border border-black px-1.5 py-0.5 text-right tabular-nums">
                  {Number(payment.invoice_total).toLocaleString('en-NP', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </td>
                <td className="border border-black px-1 py-0.5" />
              </tr>
            )}

            <tr className="bg-neutral-100 font-bold">
              <td colSpan={2} className="border border-black px-1.5 py-0.5 text-right">
                Amount Paid ({payment.payment_method})
              </td>
              <td className="border border-black px-1.5 py-0.5 text-right tabular-nums">
                {Number(payment.amount_paid).toLocaleString('en-NP', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </td>
              <td className="border border-black px-1 py-0.5 text-[8px]">
                {payment.reference_number || ''}
              </td>
            </tr>

            {!isAdvance && (
              <tr className="font-semibold">
                <td colSpan={2} className="border border-black px-1.5 py-0.5 text-right">
                  Remaining Balance
                </td>
                <td className="border border-black px-1.5 py-0.5 text-right tabular-nums">
                  {Number(payment.invoice_balance).toLocaleString('en-NP', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </td>
                <td className="border border-black px-1 py-0.5 text-[8px]">
                  {payment.invoice_balance <= 0 ? 'Settled' : 'Due'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Footer: Words + Authorized Signature */}
      <div className="mt-1.5 flex items-end justify-between gap-2 text-[9px]">
        <div className="min-w-0 leading-tight">
          <p className="truncate font-semibold">In Words: {numberToWordsNPR(payment.amount_paid)}</p>
          {payment.remarks && <p className="truncate text-[8px] text-neutral-700">Note: {payment.remarks}</p>}
        </div>
        <div className="shrink-0 pt-3 text-center">
          <div className="w-28 border-t border-black pt-0.5 text-[8.5px] font-semibold">
            Authorized Signature
          </div>
        </div>
      </div>
    </section>
  );
}

/**
 * Dual Quarter-A4 Print Sheet:
 * Renders two identical 105mm x 148.5mm receipt copies arranged vertically on one A4 page (210mm x 297mm).
 */
export function PrintableReceipt(props: PrintableReceiptProps) {
  return (
    <div
      id="printable-document"
      className="receipt-a4-sheet mx-auto flex flex-col items-start bg-white text-black shadow-xs print:shadow-none"
    >
      <ReceiptQuarterCopy {...props} copyLabel="SCHOOL COPY" />
      <ReceiptQuarterCopy {...props} copyLabel="PARENT COPY" />
    </div>
  );
}
