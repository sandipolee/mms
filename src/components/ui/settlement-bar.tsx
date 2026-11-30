import * as React from 'react';
import { formatNPR } from '@/lib/utils';

interface SettlementBarProps {
  gross: number;
  discount: number;
  paidCash: number;
  advanceApplied?: number;
  balanceDue: number;
  advanceCreditHeld?: number;
}

/**
 * Signature visual component for Himalayan Lokta & Indigo Stamp:
 * Proportional breakdown strip showing how Gross Charges resolve across
 * Scholarship/Discount, Paid Cash, Advance Applied, and Remaining Due.
 */
export function SettlementBar({
  gross,
  discount,
  paidCash,
  advanceApplied = 0,
  balanceDue,
  advanceCreditHeld = 0,
}: SettlementBarProps) {
  const totalPool = Math.max(gross, discount + paidCash + advanceApplied + balanceDue, 1);
  const pctPaid = Math.min(100, (paidCash / totalPool) * 100);
  const pctAdvance = Math.min(100 - pctPaid, (advanceApplied / totalPool) * 100);
  const pctDiscount = Math.min(100 - pctPaid - pctAdvance, (discount / totalPool) * 100);
  const pctDue = Math.max(0, 100 - pctPaid - pctAdvance - pctDiscount);

  return (
    <div className="rounded-lg border border-[#ddd4c2] bg-[#fbf8f1] p-3.5 dark:border-[#2a3a59] dark:bg-[#101a2e]">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-[#18294a] dark:text-[#f4efe4]">
          Settlement Breakdown {gross > 0 ? `(${formatNPR(gross)} Gross)` : ''}
        </span>
        {advanceCreditHeld > 0 && (
          <span className="rounded border border-[#b2deda] bg-[#e1f3f1] px-2 py-0.5 text-[11px] font-semibold text-[#0d5d56] dark:border-[#1c5e58] dark:bg-[#103835] dark:text-[#5eead4]">
            Available Advance Credit: {formatNPR(advanceCreditHeld)}
          </span>
        )}
      </div>

      <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[#e6decb] dark:bg-[#223250]">
        {pctPaid > 0 && (
          <div
            style={{ width: `${pctPaid}%` }}
            className="h-full bg-[#1f7a5c] transition-all"
            title={`Paid Cash/Bank: ${formatNPR(paidCash)}`}
          />
        )}
        {pctAdvance > 0 && (
          <div
            style={{ width: `${pctAdvance}%` }}
            className="h-full bg-[#0f766e] transition-all"
            title={`Advance Applied: ${formatNPR(advanceApplied)}`}
          />
        )}
        {pctDiscount > 0 && (
          <div
            style={{ width: `${pctDiscount}%` }}
            className="h-full bg-[#c99a3b] transition-all"
            title={`Scholarship / Discount: ${formatNPR(discount)}`}
          />
        )}
        {pctDue > 0 && (
          <div
            style={{ width: `${pctDue}%` }}
            className="h-full bg-[#b84a32] transition-all"
            title={`Remaining Due: ${formatNPR(balanceDue)}`}
          />
        )}
      </div>

      <div className="mt-2.5 flex flex-wrap items-center gap-x-5 gap-y-1 text-[11px] font-medium tabular-nums text-[#4e5a70] dark:text-[#a8b3c7]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#1f7a5c]" />
          Paid: <strong className="text-[#1f7a5c] dark:text-[#6ee7b7]">{formatNPR(paidCash)}</strong>
        </span>
        {advanceApplied > 0 && (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#0f766e]" />
            Advance Applied: <strong className="text-[#0f766e] dark:text-[#5eead4]">{formatNPR(advanceApplied)}</strong>
          </span>
        )}
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#c99a3b]" />
          Discount: <strong className="text-[#8a4f06] dark:text-[#fcd34d]">{formatNPR(discount)}</strong>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#b84a32]" />
          Due: <strong className="text-[#b84a32] dark:text-[#fca5a5]">{formatNPR(balanceDue)}</strong>
        </span>
      </div>
    </div>
  );
}
