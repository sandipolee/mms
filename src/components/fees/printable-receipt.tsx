'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { formatNPR, numberToWordsNPR } from '@/lib/utils';
import { adToBs } from '@/lib/nepali-date';
import { buildReceiptParticulars } from '@/lib/receipt-particulars';
import type { FinancialRecordStatus, InvoiceLineItem, SchoolSettings } from '@/types/database';

export interface PrintableReceiptAllocation {
  invoice_id: string;
  invoice_number: string;
  invoice_title?: string | null;
  billing_month_bs?: number | null;
  billing_year_bs?: number | null;
  allocated_amount: number;
  advance_allocated?: number;
  invoice_total?: number;
  invoice_balance_after?: number;
  tuition_amount?: number;
  admission_amount?: number;
  exam_amount?: number;
  other_amount?: number;
  custom_charge_label?: string | null;
  custom_charge_amount?: number;
  discount_amount?: number;
  scholarship_label?: string | null;
  line_items?: InvoiceLineItem[];
}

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
  advance_used?: number;
  discount_amount: number;
  scholarship_label?: string | null;
  invoice_total: number;
  invoice_balance: number;
  allocations?: PrintableReceiptAllocation[];
  student_name: string;
  student_code: string;
  payment_date: string;
  amount_paid: number;
  payment_method: string;
  reference_number?: string | null;
  remarks?: string | null;
  record_status?: FinancialRecordStatus;
  reconciled_from_payment_id?: string | null;
  reconciled_by_payment_id?: string | null;
  reconciliation_reason?: string | null;
}

interface PrintableReceiptProps {
  payment: PrintableReceiptPayment;
  studentMeta?: {
    class_name?: string;
    roll_number?: number | null;
    student_code?: string;
    address?: string;
    guardian_name?: string;
  };
  academicYearName: string;
  settings: SchoolSettings | null;
  currency: string;
  currentAdvanceAvailable: number;
}

function fmtMoney(n: number): string {
  return Number(n || 0).toLocaleString('en-NP', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function ReceiptCopy({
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
  const particulars = buildReceiptParticulars(payment, currentAdvanceAvailable);
  const totalAdvanceUsed = Number(payment.advance_used || 0);
  const isReversed = payment.record_status === 'Reversed';
  const isCorrectedOrig = payment.record_status === 'Corrected';
  const isReplacement = Boolean(payment.reconciled_from_payment_id);

  const totalTableRows =
    particulars.rows.length +
    (totalAdvanceUsed > 0 ? 1 : 0) +
    (isAdvance ? 2 : 3);

  const isExtraDense = totalTableRows >= 11;
  const isDense = totalTableRows >= 8;
  const cellPadClass = isExtraDense ? 'py-[1px]' : isDense ? 'py-[1.5px]' : 'py-[2.5px]';
  const tableTextClass = isExtraDense
    ? 'text-[7pt] leading-[1.12]'
    : isDense
      ? 'text-[7.5pt] leading-[1.15]'
      : 'text-[8pt] leading-[1.2]';

  const receiptSubtitle = isReversed
    ? 'REVERSED RECEIPT'
    : isCorrectedOrig
      ? 'SUPERSEDED RECEIPT'
      : isReplacement
        ? 'RECONCILED RECEIPT'
        : isAdvance
          ? 'ADVANCE RECEIPT'
          : 'FEE RECEIPT';

  return (
    <section className="receipt-copy flex flex-col justify-between bg-white text-[#0F172A]">
      <div>
        {/* Top Row: School Logo + Identity + Copy Badge */}
        <div className="flex items-start justify-between gap-1.5 border-b border-[#0F172A] pb-1.5">
          <div className="flex min-w-0 flex-1 items-center gap-1.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={logoSrc}
              alt="Bal Batika Montessori School Logo"
              className="h-9 w-9 shrink-0 rounded-full border border-neutral-300 object-contain"
            />
            <div className="min-w-0 leading-[1.15]">
              <h2 className="break-words text-[9.5pt] font-bold tracking-tight text-[#123778]">{schoolTitle}</h2>
              <p className="break-words text-[7.5pt] text-[#1E293B]">{schoolAddress}</p>
              {schoolPhone && <p className="text-[7pt] text-[#334155]">Phone No: {schoolPhone}</p>}
            </div>
          </div>
          <div className="shrink-0 text-right">
            <span className="inline-block whitespace-nowrap border border-[#0F172A] px-1.5 py-0.5 text-[7.5pt] font-bold uppercase tracking-wide text-[#0F172A]">
              {copyLabel}
            </span>
            <p className="mt-0.5 whitespace-nowrap text-[6.8pt] font-semibold uppercase text-[#334155]">
              {receiptSubtitle}
            </p>
          </div>
        </div>

        {/* Metadata Block Matching Reference Paper Receipt */}
        <div className={`mt-1.5 space-y-0.5 ${isExtraDense ? 'text-[7.5pt] leading-[1.18]' : 'text-[8pt] leading-[1.25]'}`}>
          <div className="flex items-baseline justify-between gap-2">
            <div className="min-w-0">
              <span className="text-[#334155]">Receipt No: </span>
              <strong className="font-mono text-black">{payment.receipt_number}</strong>
            </div>
            <div className="shrink-0 text-right">
              <span className="text-[#334155]">Date (BS): </span>
              <strong className="text-black">{bsDate}</strong>
            </div>
          </div>

          <div className="flex items-baseline justify-between gap-2">
            <div className="min-w-0 break-words">
              <span className="text-[#334155]">Student Name: </span>
              <strong className="text-black">{payment.student_name}</strong>
            </div>
            <div className="shrink-0 text-right">
              <span className="text-[#334155]">Class: </span>
              <strong className="text-black">
                {studentMeta?.class_name || '-'}
                {studentMeta?.roll_number ? ` (${String(studentMeta.roll_number).padStart(2, '0')})` : ''}
              </strong>
            </div>
          </div>

          <div className="flex items-baseline justify-between gap-2">
            <div className="min-w-0 break-words">
              <span className="text-[#334155]">{studentMeta?.address ? 'Address: ' : 'Guardian: '}</span>
              <strong className="text-black">
                {studentMeta?.address || studentMeta?.guardian_name || '-'}
              </strong>
            </div>
            <div className="shrink-0 text-right">
              <span className="text-[#334155]">Month of: </span>
              <strong className="text-black">{particulars.monthsLabel}</strong>
            </div>
          </div>

          <div className="flex items-baseline justify-between gap-2">
            <div className="min-w-0 break-words">
              <span className="text-[#334155]">Mode: </span>
              <strong className="text-black">{payment.payment_method}</strong>
              {payment.reference_number ? (
                <span className="text-[#334155]"> ({payment.reference_number})</span>
              ) : null}
            </div>
            <div className="shrink-0 text-right">
              <span className="text-[#334155]">Session: </span>
              <strong className="text-black">{academicYearName}</strong>
            </div>
          </div>
        </div>

        {/* Category-Based Fee Particulars Table */}
        <table className={`mt-1.5 w-full table-fixed border-collapse border border-[#0F172A] text-black ${tableTextClass}`}>
          <colgroup>
            <col style={{ width: '7mm' }} />
            <col />
            <col style={{ width: '24mm' }} />
            <col style={{ width: '22mm' }} />
          </colgroup>
          <thead>
            <tr className="bg-[#F3F4F6] font-bold text-[#0F172A]">
              <th className={`border border-[#0F172A] px-1 ${cellPadClass} text-center`}>S.N</th>
              <th className={`border border-[#0F172A] px-1.5 ${cellPadClass} text-left`}>Particulars</th>
              <th className={`border border-[#0F172A] px-1 ${cellPadClass} text-right whitespace-nowrap`}>
                Rate × Qty
              </th>
              <th className={`border border-[#0F172A] px-1.5 ${cellPadClass} text-right whitespace-nowrap`}>
                Amount ({currency})
              </th>
            </tr>
          </thead>
          <tbody>
            {particulars.rows.map((row, idx) => (
              <tr key={`${row.category}-${idx}`}>
                <td className={`border border-[#0F172A] px-1 ${cellPadClass} text-center`}>{idx + 1}</td>
                <td className={`border border-[#0F172A] px-1.5 ${cellPadClass} font-medium break-words`}>
                  {row.label}
                </td>
                <td className={`border border-[#0F172A] px-1 ${cellPadClass} text-right text-[7pt] text-[#334155] tabular-nums whitespace-nowrap`}>
                  {row.rateQty}
                </td>
                <td className={`border border-[#0F172A] px-1.5 ${cellPadClass} text-right tabular-nums whitespace-nowrap`}>
                  {fmtMoney(row.amount)}
                </td>
              </tr>
            ))}

            {totalAdvanceUsed > 0 && (
              <tr>
                <td colSpan={3} className={`border border-[#0F172A] px-1.5 ${cellPadClass} text-right text-[#334155]`}>
                  Advance Credit Also Adjusted
                </td>
                <td className={`border border-[#0F172A] px-1.5 ${cellPadClass} text-right tabular-nums whitespace-nowrap text-[#334155]`}>
                  {fmtMoney(totalAdvanceUsed)}
                </td>
              </tr>
            )}

            <tr className="font-semibold">
              <td colSpan={3} className={`border border-[#0F172A] px-1.5 ${cellPadClass} text-right`}>
                Total
              </td>
              <td className={`border border-[#0F172A] px-1.5 ${cellPadClass} text-right tabular-nums whitespace-nowrap`}>
                {fmtMoney(particulars.totalParticulars)}
              </td>
            </tr>

            <tr className="bg-[#F3F4F6] font-bold">
              <td colSpan={3} className={`border border-[#0F172A] px-1.5 ${cellPadClass} text-right`}>
                Received Amount ({payment.payment_method})
              </td>
              <td className={`border border-[#0F172A] px-1.5 ${cellPadClass} text-right tabular-nums whitespace-nowrap`}>
                {fmtMoney(payment.amount_paid)}
              </td>
            </tr>

            {!isAdvance && (
              <tr>
                <td colSpan={3} className={`border border-[#0F172A] px-1.5 ${cellPadClass} text-right font-medium`}>
                  Due Amount
                </td>
                <td className={`border border-[#0F172A] px-1.5 ${cellPadClass} text-right tabular-nums whitespace-nowrap`}>
                  {particulars.remainingBalance > 0 ? fmtMoney(particulars.remainingBalance) : '0.00'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Footer: Amount in Words + Remarks + Signature */}
      <div className="mt-1.5 pt-1">
        <div className={`space-y-0.5 ${isExtraDense ? 'text-[7pt] leading-[1.15]' : 'text-[7.5pt] leading-[1.2]'}`}>
          <p className="break-words font-semibold text-black">
            Nrs: {numberToWordsNPR(payment.amount_paid)}
          </p>
          {(isReversed || isCorrectedOrig) && (
            <p className="break-words text-[7pt] font-bold uppercase text-red-700">
              Status: {payment.record_status}
              {payment.reconciliation_reason ? ` — ${payment.reconciliation_reason}` : ''}
            </p>
          )}
          {payment.remarks && (
            <p className="break-words text-[7pt] text-[#334155]">
              Note: {payment.remarks}
            </p>
          )}
        </div>
        <div className={`flex justify-end ${isExtraDense ? 'mt-2' : isDense ? 'mt-3' : 'mt-5'}`}>
          <div className="w-32 border-t border-[#0F172A] pt-0.5 text-center text-[7.5pt] font-semibold text-[#0F172A]">
            Authorized Signature
          </div>
        </div>
      </div>
    </section>
  );
}

/**
 * Dual A6 Print Sheet:
 * Renders two identical 105mm x 148.5mm receipt copies side-by-side in the top half of one A4 Portrait page (210mm x 297mm).
 */
export function PrintableReceipt(props: PrintableReceiptProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    document.documentElement.classList.add('receipt-print-mode');
    document.body.classList.add('receipt-print-mode');
    return () => {
      document.documentElement.classList.remove('receipt-print-mode');
      document.body.classList.remove('receipt-print-mode');
    };
  }, []);

  const copies = (
    <>
      <ReceiptCopy {...props} copyLabel="SCHOOL COPY" />
      <ReceiptCopy {...props} copyLabel="PARENT COPY" />
    </>
  );

  return (
    <>
      <div className="receipt-preview-sheet no-print shadow-xs">{copies}</div>
      {mounted && createPortal(<div className="receipt-print-wrapper">{copies}</div>, document.body)}
    </>
  );
}
