'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { formatNPR, numberToWordsNPR } from '@/lib/utils';
import { adToBs, getBSMonthName } from '@/lib/nepali-date';
import type { InvoiceLineItem, SchoolSettings } from '@/types/database';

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
  const allocations = Array.isArray(payment.allocations) ? payment.allocations : [];
  const isConsolidated = !isAdvance && allocations.length > 1;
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
    : isConsolidated
      ? `Consolidated (${allocations.length} Invoices)`
      : payment.billing_month_bs
        ? `${getBSMonthName(payment.billing_month_bs)} ${payment.billing_year_bs || ''}`
        : payment.invoice_title || '-';

  // Build ordered particulars lines from JSONB line_items or fallback legacy fields (single-invoice / advance)
  const lines: Array<{ particulars: string; amount: number; remarks?: string }> = [];
  if (isAdvance) {
    lines.push({
      particulars: 'Advance Fee Deposit',
      amount: payment.amount_paid,
      remarks: `Credit Bal: ${formatNPR(currentAdvanceAvailable, currency)}`,
    });
  } else if (!isConsolidated) {
    if (Array.isArray(payment.line_items) && payment.line_items.length > 0) {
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
  }

  const totalAdvanceUsed = Number(payment.advance_used || 0);
  const consolidatedRemainingBalance = isConsolidated
    ? allocations.reduce((sum, a) => sum + Number(a.invoice_balance_after ?? 0), 0)
    : 0;

  const totalTableRows = isConsolidated
    ? allocations.length + (totalAdvanceUsed > 0 ? 1 : 0) + (consolidatedRemainingBalance > 0 ? 2 : 1)
    : lines.length +
      (!isAdvance && payment.discount_amount > 0 ? 1 : 0) +
      (!isAdvance && payment.invoice_advance_applied > 0 ? 1 : 0) +
      (isAdvance ? 1 : 3);

  const isExtraDense = totalTableRows >= 13;
  const isDense = totalTableRows >= 9;
  const cellPadClass = isExtraDense ? 'py-[1px]' : isDense ? 'py-[1.5px]' : 'py-[2.5px]';
  const tableTextClass = isExtraDense
    ? 'text-[7pt] leading-[1.12]'
    : isDense
      ? 'text-[7.5pt] leading-[1.15]'
      : 'text-[8pt] leading-[1.2]';

  return (
    <section className="receipt-copy flex flex-col justify-between bg-white text-[#0F172A]">
      <div>
        {/* Top Row: Original Logo + School Identity + Copy Label */}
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
              {schoolPhone && <p className="text-[7pt] text-[#334155]">Phone: {schoolPhone}</p>}
            </div>
          </div>
          <div className="shrink-0 text-right">
            <span className="inline-block whitespace-nowrap border border-[#0F172A] px-1.5 py-0.5 text-[7.5pt] font-bold uppercase tracking-wide text-[#0F172A]">
              {copyLabel}
            </span>
            <p className="mt-0.5 whitespace-nowrap text-[7pt] font-semibold uppercase text-[#334155]">
              {isAdvance ? 'Advance Receipt' : isConsolidated ? 'Consolidated Receipt' : 'Fee Receipt'}
            </p>
          </div>
        </div>

        {/* Student & Receipt Metadata */}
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
          <div className="break-words">
            <span className="text-[#334155]">Student: </span>
            <strong className="text-black">{payment.student_name}</strong>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <div className="min-w-0 break-words">
              <span className="text-[#334155]">Class: </span>
              <strong className="text-black">{studentMeta?.class_name || '-'}</strong>
              {studentMeta?.roll_number ? ` (Roll ${String(studentMeta.roll_number).padStart(2, '0')})` : ''}
            </div>
            <div className="shrink-0 text-right">
              <span className="text-[#334155]">Session: </span>
              <strong className="text-black">{academicYearName}</strong>
            </div>
          </div>
          {studentMeta?.guardian_name && (
            <div className="flex items-baseline justify-between gap-2">
              <div className="min-w-0 break-words">
                <span className="text-[#334155]">Guardian: </span>
                <strong className="text-black">{studentMeta.guardian_name}</strong>
              </div>
              <div className="shrink-0 text-right">
                <span className="text-[#334155]">Mode: </span>
                <strong className="text-black">{payment.payment_method}</strong>
              </div>
            </div>
          )}
          <div className="flex items-baseline justify-between gap-2">
            <div className="min-w-0 break-words">
              <span className="text-[#334155]">{isConsolidated ? 'Coverage: ' : 'Month/Period: '}</span>
              <strong className="text-black">{periodLabel}</strong>
            </div>
            {payment.reference_number && (
              <div className="shrink-0 text-right">
                <span className="text-[#334155]">Ref: </span>
                <strong className="font-mono text-black">{payment.reference_number}</strong>
              </div>
            )}
          </div>
        </div>

        {/* Consolidated Invoice-wise Breakdown OR Single-Invoice Fee Particulars Table */}
        {isConsolidated ? (
          <table className={`mt-1.5 w-full table-fixed border-collapse border border-[#0F172A] text-black ${tableTextClass}`}>
            <colgroup>
              <col style={{ width: '6.5mm' }} />
              <col style={{ width: '25mm' }} />
              <col />
              <col style={{ width: '21.5mm' }} />
            </colgroup>
            <thead>
              <tr className="bg-[#F3F4F6] font-bold text-[#0F172A]">
                <th className={`border border-[#0F172A] px-1 ${cellPadClass} text-center`}>S.N</th>
                <th className={`border border-[#0F172A] px-1 ${cellPadClass} text-left`}>Invoice</th>
                <th className={`border border-[#0F172A] px-1.5 ${cellPadClass} text-left`}>Description</th>
                <th className={`border border-[#0F172A] px-1.5 ${cellPadClass} text-right whitespace-nowrap`}>
                  Paid ({currency})
                </th>
              </tr>
            </thead>
            <tbody>
              {allocations.map((alloc, idx) => {
                const desc =
                  alloc.invoice_title ||
                  (alloc.billing_month_bs
                    ? `Monthly Fee – ${getBSMonthName(alloc.billing_month_bs)} ${alloc.billing_year_bs || ''}`
                    : 'School Fee');
                return (
                  <tr key={`${alloc.invoice_id}-${idx}`}>
                    <td className={`border border-[#0F172A] px-1 ${cellPadClass} text-center`}>{idx + 1}</td>
                    <td className={`border border-[#0F172A] px-1 ${cellPadClass} font-mono text-[6.5pt] break-all`}>
                      {alloc.invoice_number}
                    </td>
                    <td className={`border border-[#0F172A] px-1.5 ${cellPadClass} font-medium break-words`}>
                      {desc}
                      {Number(alloc.advance_allocated || 0) > 0 && (
                        <span className="block text-[6.5pt] text-[#334155]">
                          + Advance: {Number(alloc.advance_allocated).toLocaleString('en-NP', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                      )}
                    </td>
                    <td className={`border border-[#0F172A] px-1.5 ${cellPadClass} text-right tabular-nums whitespace-nowrap`}>
                      {Number(alloc.allocated_amount).toLocaleString('en-NP', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                  </tr>
                );
              })}

              {totalAdvanceUsed > 0 && (
                <tr>
                  <td colSpan={3} className={`border border-[#0F172A] px-1.5 ${cellPadClass} text-right`}>
                    Advance Credit Applied
                  </td>
                  <td className={`border border-[#0F172A] px-1.5 ${cellPadClass} text-right tabular-nums whitespace-nowrap`}>
                    {totalAdvanceUsed.toLocaleString('en-NP', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                </tr>
              )}

              <tr className="bg-[#F3F4F6] font-bold">
                <td colSpan={3} className={`border border-[#0F172A] px-1.5 ${cellPadClass} text-right`}>
                  Total Received ({payment.payment_method})
                </td>
                <td className={`border border-[#0F172A] px-1.5 ${cellPadClass} text-right tabular-nums whitespace-nowrap`}>
                  {Number(payment.amount_paid).toLocaleString('en-NP', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </td>
              </tr>

              {consolidatedRemainingBalance > 0 && (
                <tr className="font-semibold">
                  <td colSpan={3} className={`border border-[#0F172A] px-1.5 ${cellPadClass} text-right`}>
                    Remaining Balance (Covered Invoices)
                  </td>
                  <td className={`border border-[#0F172A] px-1.5 ${cellPadClass} text-right tabular-nums whitespace-nowrap`}>
                    {consolidatedRemainingBalance.toLocaleString('en-NP', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        ) : (
          <table className={`mt-1.5 w-full table-fixed border-collapse border border-[#0F172A] text-black ${tableTextClass}`}>
            <colgroup>
              <col style={{ width: '7mm' }} />
              <col />
              <col style={{ width: '22mm' }} />
              <col style={{ width: '18mm' }} />
            </colgroup>
            <thead>
              <tr className="bg-[#F3F4F6] font-bold text-[#0F172A]">
                <th className={`border border-[#0F172A] px-1 ${cellPadClass} text-center`}>S.N</th>
                <th className={`border border-[#0F172A] px-1.5 ${cellPadClass} text-left`}>Particulars</th>
                <th className={`border border-[#0F172A] px-1.5 ${cellPadClass} text-right whitespace-nowrap`}>
                  Amount ({currency})
                </th>
                <th className={`border border-[#0F172A] px-1 ${cellPadClass} text-left`}>Remarks</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((line, idx) => (
                <tr key={`${line.particulars}-${idx}`}>
                  <td className={`border border-[#0F172A] px-1 ${cellPadClass} text-center`}>{idx + 1}</td>
                  <td className={`border border-[#0F172A] px-1.5 ${cellPadClass} font-medium break-words`}>
                    {line.particulars}
                  </td>
                  <td className={`border border-[#0F172A] px-1.5 ${cellPadClass} text-right tabular-nums whitespace-nowrap`}>
                    {Number(line.amount).toLocaleString('en-NP', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                  <td className={`border border-[#0F172A] px-1 ${cellPadClass} text-[7pt] text-[#334155] break-words`}>
                    {line.remarks || ''}
                  </td>
                </tr>
              ))}

              {!isAdvance && payment.discount_amount > 0 && (
                <tr>
                  <td className={`border border-[#0F172A] px-1 ${cellPadClass} text-center`}>•</td>
                  <td className={`border border-[#0F172A] px-1.5 ${cellPadClass} break-words`}>
                    Scholarship / Discount{payment.scholarship_label ? ` (${payment.scholarship_label})` : ''}
                  </td>
                  <td className={`border border-[#0F172A] px-1.5 ${cellPadClass} text-right tabular-nums whitespace-nowrap`}>
                    -{Number(payment.discount_amount).toLocaleString('en-NP', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                  <td className={`border border-[#0F172A] px-1 ${cellPadClass} text-[7pt] text-[#334155] break-words`}>
                    Deduction
                  </td>
                </tr>
              )}

              {!isAdvance && payment.invoice_advance_applied > 0 && (
                <tr>
                  <td className={`border border-[#0F172A] px-1 ${cellPadClass} text-center`}>•</td>
                  <td className={`border border-[#0F172A] px-1.5 ${cellPadClass} break-words`}>
                    Adjusted from Advance
                  </td>
                  <td className={`border border-[#0F172A] px-1.5 ${cellPadClass} text-right tabular-nums whitespace-nowrap`}>
                    -{Number(payment.invoice_advance_applied).toLocaleString('en-NP', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                  <td className={`border border-[#0F172A] px-1 ${cellPadClass} text-[7pt] text-[#334155] break-words`}>
                    Advance
                  </td>
                </tr>
              )}

              {!isAdvance && (
                <tr className="font-semibold">
                  <td colSpan={2} className={`border border-[#0F172A] px-1.5 ${cellPadClass} text-right`}>
                    Total Amount
                  </td>
                  <td className={`border border-[#0F172A] px-1.5 ${cellPadClass} text-right tabular-nums whitespace-nowrap`}>
                    {Number(payment.invoice_total).toLocaleString('en-NP', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                  <td className={`border border-[#0F172A] px-1 ${cellPadClass}`} />
                </tr>
              )}

              <tr className="bg-[#F3F4F6] font-bold">
                <td colSpan={2} className={`border border-[#0F172A] px-1.5 ${cellPadClass} text-right break-words`}>
                  Amount Paid ({payment.payment_method})
                </td>
                <td className={`border border-[#0F172A] px-1.5 ${cellPadClass} text-right tabular-nums whitespace-nowrap`}>
                  {Number(payment.amount_paid).toLocaleString('en-NP', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </td>
                <td className={`border border-[#0F172A] px-1 ${cellPadClass} text-[7pt] font-normal text-[#334155] break-words`}>
                  {payment.reference_number || ''}
                </td>
              </tr>

              {!isAdvance && (
                <tr className="font-semibold">
                  <td colSpan={2} className={`border border-[#0F172A] px-1.5 ${cellPadClass} text-right`}>
                    Remaining Balance
                  </td>
                  <td className={`border border-[#0F172A] px-1.5 ${cellPadClass} text-right tabular-nums whitespace-nowrap`}>
                    {Number(payment.invoice_balance).toLocaleString('en-NP', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                  <td className={`border border-[#0F172A] px-1 ${cellPadClass} text-[7pt] text-[#334155] break-words`}>
                    {payment.invoice_balance <= 0 ? 'Settled' : 'Due'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>

      {/* Footer: Words + Authorized Signature */}
      <div className="mt-1.5 pt-1">
        <div className={`space-y-0.5 ${isExtraDense ? 'text-[7pt] leading-[1.15]' : 'text-[7.5pt] leading-[1.2]'}`}>
          <p className="break-words font-semibold text-black">
            In Words: {numberToWordsNPR(payment.amount_paid)}
          </p>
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
