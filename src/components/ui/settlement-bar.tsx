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

export function SettlementBar({
  gross,
  discount,
  paidCash,
  advanceApplied = 0,
  balanceDue,
  advanceCreditHeld = 0,
}: SettlementBarProps) {
  const hasBills =
    gross > 0 || paidCash > 0 || advanceApplied > 0 || discount > 0 || balanceDue > 0;
  const totalPool = Math.max(gross, discount + paidCash + advanceApplied + balanceDue, 1);
  const pctPaid = hasBills ? Math.min(100, (paidCash / totalPool) * 100) : 0;
  const pctAdvance = hasBills ? Math.min(100 - pctPaid, (advanceApplied / totalPool) * 100) : 0;
  const pctDiscount = hasBills
    ? Math.min(100 - pctPaid - pctAdvance, (discount / totalPool) * 100)
    : 0;
  const pctDue = hasBills ? Math.max(0, 100 - pctPaid - pctAdvance - pctDiscount) : 0;

  return (
    <div className="rounded-[10px] border border-[var(--border)] bg-[var(--surface-muted)] p-3">
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-[var(--text-primary)]">
          Fee Breakdown {gross > 0 ? `(${formatNPR(gross)} Gross)` : ''}
        </span>
        {advanceCreditHeld > 0 && (
          <span className="rounded-full border border-teal-200 bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-700 dark:border-teal-900/60 dark:bg-teal-950/50 dark:text-teal-300">
            Available Advance: {formatNPR(advanceCreditHeld)}
          </span>
        )}
      </div>

      <div className="flex h-2 w-full overflow-hidden rounded-full bg-[#E5E7EB] dark:bg-[#414141]">
        {hasBills && pctPaid > 0 && (
          <div
            style={{ width: `${pctPaid}%` }}
            className="h-full bg-[#22C55E] transition-all"
            title={`Paid: ${formatNPR(paidCash)}`}
          />
        )}
        {hasBills && pctAdvance > 0 && (
          <div
            style={{ width: `${pctAdvance}%` }}
            className="h-full bg-teal-600 transition-all"
            title={`Advance Applied: ${formatNPR(advanceApplied)}`}
          />
        )}
        {hasBills && pctDiscount > 0 && (
          <div
            style={{ width: `${pctDiscount}%` }}
            className="h-full bg-[#F59E0B] transition-all"
            title={`Scholarship / Discount: ${formatNPR(discount)}`}
          />
        )}
        {hasBills && pctDue > 0 && (
          <div
            style={{ width: `${pctDue}%` }}
            className="h-full bg-[#EF4444] transition-all"
            title={`Remaining Due: ${formatNPR(balanceDue)}`}
          />
        )}
      </div>

      {!hasBills ? (
        <p className="mt-2 text-[11px] font-medium text-[var(--text-secondary)]">
          No bills issued yet.
        </p>
      ) : (
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-medium tabular-nums text-[var(--text-secondary)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#22C55E]" />
            Paid: <strong className="text-emerald-600 dark:text-[#4ADE80]">{formatNPR(paidCash)}</strong>
          </span>
          {advanceApplied > 0 && (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-teal-600" />
              Advance Applied: <strong className="text-teal-600 dark:text-teal-300">{formatNPR(advanceApplied)}</strong>
            </span>
          )}
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#F59E0B]" />
            Discount: <strong className="text-amber-700 dark:text-[#FBBF24]">{formatNPR(discount)}</strong>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#EF4444]" />
            Due: <strong className="text-red-600 dark:text-[#F87171]">{formatNPR(balanceDue)}</strong>
          </span>
        </div>
      )}
    </div>
  );
}
