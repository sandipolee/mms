import { getBSMonthName } from '@/lib/nepali-date';
import type { InvoiceLineItem } from '@/types/database';

export interface ReceiptAllocationInput {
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
  line_items?: InvoiceLineItem[];
}

export interface ReceiptPaymentInput {
  payment_type: 'Invoice' | 'Advance';
  billing_month_bs?: number | null;
  billing_year_bs?: number | null;
  tuition_amount: number;
  admission_amount: number;
  exam_amount: number;
  other_amount: number;
  custom_charge_label?: string | null;
  custom_charge_amount: number;
  line_items?: InvoiceLineItem[];
  discount_amount: number;
  invoice_total: number;
  invoice_balance: number;
  advance_used?: number;
  amount_paid: number;
  allocations?: ReceiptAllocationInput[];
}

export interface ReceiptParticularRow {
  category: string;
  label: string;
  rateQty: string;
  amount: number;
  isPartial: boolean;
}

export interface ReceiptParticularsResult {
  rows: ReceiptParticularRow[];
  monthsLabel: string;
  totalParticulars: number;
  remainingBalance: number;
  isConsolidated: boolean;
}

function round2(n: number): number {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

function formatRate(n: number): string {
  const rounded = round2(n);
  return Number.isInteger(rounded)
    ? rounded.toLocaleString('en-NP')
    : rounded.toLocaleString('en-NP', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function normalizeCategoryName(rawName: string, feeType?: string): {
  name: string;
  isMonthly: boolean;
  sortRank: number;
} {
  const trimmed = (rawName || '').trim();
  const lower = trimmed.toLowerCase();

  if (
    feeType === 'Monthly' ||
    lower === 'monthly tuition' ||
    lower === 'monthly fee' ||
    lower === 'tuition fee'
  ) {
    return { name: 'Monthly Fee', isMonthly: true, sortRank: 1 };
  }
  if (feeType === 'Admission' || lower === 'admission fee') {
    return { name: 'Admission Fee', isMonthly: false, sortRank: 2 };
  }
  if (
    feeType === 'Examination' ||
    lower === 'exam fee' ||
    lower === 'examination fee'
  ) {
    return { name: 'Examination Fee', isMonthly: false, sortRank: 3 };
  }
  if (lower.includes('transport')) {
    return { name: trimmed || 'Transportation Fee', isMonthly: false, sortRank: 4 };
  }
  if (feeType === 'Annual' || lower === 'annual fee') {
    return { name: trimmed || 'Annual Fee', isMonthly: false, sortRank: 5 };
  }
  return { name: trimmed || 'School Fee', isMonthly: false, sortRank: 6 };
}

interface RawComponent {
  name: string;
  isMonthly: boolean;
  sortRank: number;
  grossAmount: number;
}

function extractRawComponents(alloc: ReceiptAllocationInput): RawComponent[] {
  const items: RawComponent[] = [];

  if (Array.isArray(alloc.line_items) && alloc.line_items.length > 0) {
    for (const li of alloc.line_items) {
      const amt = round2(Number(li.amount || 0));
      if (amt <= 0) continue;
      const norm = normalizeCategoryName(li.name, li.fee_type);
      items.push({ ...norm, grossAmount: amt });
    }
  } else {
    if (Number(alloc.tuition_amount || 0) > 0) {
      items.push({
        name: 'Monthly Fee',
        isMonthly: true,
        sortRank: 1,
        grossAmount: round2(Number(alloc.tuition_amount)),
      });
    }
    if (Number(alloc.admission_amount || 0) > 0) {
      items.push({
        name: 'Admission Fee',
        isMonthly: false,
        sortRank: 2,
        grossAmount: round2(Number(alloc.admission_amount)),
      });
    }
    if (Number(alloc.exam_amount || 0) > 0) {
      items.push({
        name: 'Examination Fee',
        isMonthly: false,
        sortRank: 3,
        grossAmount: round2(Number(alloc.exam_amount)),
      });
    }
    if (Number(alloc.other_amount || 0) > 0) {
      items.push({
        name: 'Other Charges',
        isMonthly: false,
        sortRank: 6,
        grossAmount: round2(Number(alloc.other_amount)),
      });
    }
    if (Number(alloc.custom_charge_amount || 0) > 0) {
      const norm = normalizeCategoryName(alloc.custom_charge_label || 'Other Fee', 'Other');
      items.push({
        ...norm,
        grossAmount: round2(Number(alloc.custom_charge_amount)),
      });
    }
  }

  if (items.length === 0) {
    const fallbackTotal = round2(
      Number(alloc.invoice_total || alloc.allocated_amount || 0) + Number(alloc.discount_amount || 0)
    );
    if (fallbackTotal > 0) {
      items.push({
        name: alloc.billing_month_bs ? 'Monthly Fee' : 'School Fee',
        isMonthly: Boolean(alloc.billing_month_bs),
        sortRank: alloc.billing_month_bs ? 1 : 6,
        grossAmount: fallbackTotal,
      });
    }
  }

  return items;
}

function distributeTotal(weights: number[], targetTotal: number): number[] {
  const sumW = weights.reduce((s, w) => s + w, 0);
  if (weights.length === 0) return [];
  if (sumW <= 0) {
    const out = weights.map(() => 0);
    out[out.length - 1] = round2(targetTotal);
    return out;
  }

  const out: number[] = [];
  let running = 0;
  for (let i = 0; i < weights.length; i++) {
    if (i === weights.length - 1) {
      out.push(round2(targetTotal - running));
    } else {
      const share = round2((weights[i] / sumW) * targetTotal);
      out.push(share);
      running = round2(running + share);
    }
  }
  return out;
}

function applyInvoiceDiscount(
  raw: RawComponent[],
  discountAmount: number
): Array<RawComponent & { netAmount: number }> {
  const grossTotal = round2(raw.reduce((s, r) => s + r.grossAmount, 0));
  const discount = Math.min(grossTotal, Math.max(0, round2(discountAmount)));
  if (discount <= 0) {
    return raw.map((r) => ({ ...r, netAmount: r.grossAmount }));
  }

  // Scholarships primarily discount Monthly Fees before non-discountable fees.
  const monthlyGross = round2(
    raw.filter((r) => r.isMonthly).reduce((s, r) => s + r.grossAmount, 0)
  );

  if (monthlyGross >= discount) {
    const monthlyIndices = raw
      .map((r, i) => (r.isMonthly ? i : -1))
      .filter((i) => i >= 0);
    const monthlyWeights = monthlyIndices.map((i) => raw[i].grossAmount);
    const discShares = distributeTotal(monthlyWeights, discount);
    const discByIdx = new Map<number, number>();
    monthlyIndices.forEach((idx, k) => discByIdx.set(idx, discShares[k]));
    return raw.map((r, i) => ({
      ...r,
      netAmount: round2(Math.max(0, r.grossAmount - (discByIdx.get(i) || 0))),
    }));
  }

  const discShares = distributeTotal(
    raw.map((r) => r.grossAmount),
    discount
  );
  return raw.map((r, i) => ({
    ...r,
    netAmount: round2(Math.max(0, r.grossAmount - discShares[i])),
  }));
}

/**
 * Deterministically builds parent-readable particulars from payment allocations and invoice categories
 * without exposing internal invoice IDs or generic invoice titles.
 */
export function buildReceiptParticulars(
  payment: ReceiptPaymentInput,
  currentAdvanceAvailable = 0
): ReceiptParticularsResult {
  if (payment.payment_type === 'Advance') {
    const amt = round2(Number(payment.amount_paid || 0));
    return {
      rows: [
        {
          category: 'Advance',
          label: `Advance Fee Deposit${
            currentAdvanceAvailable > 0 ? ` (Credit Bal: Rs. ${formatRate(currentAdvanceAvailable)})` : ''
          }`,
          rateQty: `${formatRate(amt)} × 1`,
          amount: amt,
          isPartial: false,
        },
      ],
      monthsLabel: 'Advance Deposit',
      totalParticulars: amt,
      remainingBalance: 0,
      isConsolidated: false,
    };
  }

  const rawAllocs: ReceiptAllocationInput[] =
    Array.isArray(payment.allocations) && payment.allocations.length > 0
      ? payment.allocations
      : [
          {
            invoice_id: 'legacy-single',
            invoice_number: '',
            billing_month_bs: payment.billing_month_bs ?? null,
            billing_year_bs: payment.billing_year_bs ?? null,
            allocated_amount: payment.amount_paid,
            advance_allocated: 0,
            invoice_total: payment.invoice_total,
            invoice_balance_after: payment.invoice_balance,
            tuition_amount: payment.tuition_amount,
            admission_amount: payment.admission_amount,
            exam_amount: payment.exam_amount,
            other_amount: payment.other_amount,
            custom_charge_label: payment.custom_charge_label,
            custom_charge_amount: payment.custom_charge_amount,
            discount_amount: payment.discount_amount,
            line_items: payment.line_items,
          },
        ];

  const isConsolidated = rawAllocs.length > 1;
  const monthEntries: Array<{ sortKey: number; name: string }> = [];

  interface AllocatedSlice {
    name: string;
    isMonthly: boolean;
    sortRank: number;
    monthName: string | null;
    monthSortKey: number;
    unitRate: number;
    paidAmount: number;
    isPartial: boolean;
  }

  const slices: AllocatedSlice[] = [];

  for (const alloc of rawAllocs) {
    const cashAllocated = round2(Number(alloc.allocated_amount || 0));
    if (cashAllocated <= 0) continue;

    const mNum = alloc.billing_month_bs ?? payment.billing_month_bs ?? null;
    const yNum = alloc.billing_year_bs ?? payment.billing_year_bs ?? 2083;
    const monthName = mNum && mNum >= 1 && mNum <= 12 ? getBSMonthName(mNum) : null;
    const monthSortKey = mNum ? Number(yNum) * 100 + Number(mNum) : 0;

    if (monthName && !monthEntries.some((m) => m.name === monthName && m.sortKey === monthSortKey)) {
      monthEntries.push({ sortKey: monthSortKey, name: monthName });
    }

    const enrichedAlloc: ReceiptAllocationInput = {
      ...alloc,
      tuition_amount: alloc.tuition_amount ?? (!isConsolidated ? payment.tuition_amount : 0),
      admission_amount: alloc.admission_amount ?? (!isConsolidated ? payment.admission_amount : 0),
      exam_amount: alloc.exam_amount ?? (!isConsolidated ? payment.exam_amount : 0),
      other_amount: alloc.other_amount ?? (!isConsolidated ? payment.other_amount : 0),
      custom_charge_label: alloc.custom_charge_label ?? (!isConsolidated ? payment.custom_charge_label : null),
      custom_charge_amount: alloc.custom_charge_amount ?? (!isConsolidated ? payment.custom_charge_amount : 0),
      discount_amount: alloc.discount_amount ?? (!isConsolidated ? payment.discount_amount : 0),
      line_items:
        alloc.line_items && alloc.line_items.length > 0
          ? alloc.line_items
          : !isConsolidated
            ? payment.line_items
            : [],
    };

    const rawComponents = extractRawComponents(enrichedAlloc);
    const netComponents = applyInvoiceDiscount(
      rawComponents,
      Number(enrichedAlloc.discount_amount || 0)
    ).filter((c) => c.netAmount > 0);

    if (netComponents.length === 0) {
      slices.push({
        name: monthName ? 'Monthly Fee' : 'School Fee',
        isMonthly: Boolean(monthName),
        sortRank: monthName ? 1 : 6,
        monthName,
        monthSortKey,
        unitRate: cashAllocated,
        paidAmount: cashAllocated,
        isPartial: false,
      });
      continue;
    }

    const netInvoiceTotal = round2(netComponents.reduce((s, c) => s + c.netAmount, 0));
    const isFullCashOnInvoice = Math.abs(cashAllocated - netInvoiceTotal) < 0.01;
    const paidShares = isFullCashOnInvoice
      ? netComponents.map((c) => c.netAmount)
      : distributeTotal(
          netComponents.map((c) => c.netAmount),
          cashAllocated
        );

    netComponents.forEach((comp, idx) => {
      const compPaid = round2(paidShares[idx]);
      if (compPaid <= 0) return;
      const compIsPartial = compPaid + 0.01 < comp.netAmount;
      slices.push({
        name: comp.name,
        isMonthly: comp.isMonthly,
        sortRank: comp.sortRank,
        monthName,
        monthSortKey,
        unitRate: comp.netAmount,
        paidAmount: compPaid,
        isPartial: compIsPartial,
      });
    });
  }

  // Group identical full-rate fee categories (and keep different rates or partial payments separate)
  const monthlyGroups = new Map<
    string,
    {
      name: string;
      sortRank: number;
      unitRate: number;
      isPartial: boolean;
      months: Array<{ name: string; sortKey: number }>;
      count: number;
      totalAmount: number;
    }
  >();

  const otherGroups = new Map<
    string,
    {
      name: string;
      sortRank: number;
      unitRate: number;
      isPartial: boolean;
      count: number;
      totalAmount: number;
    }
  >();

  for (const s of slices) {
    if (s.isMonthly && !s.isPartial) {
      const key = `${s.name}::${s.unitRate.toFixed(2)}`;
      const existing = monthlyGroups.get(key) || {
        name: s.name,
        sortRank: s.sortRank,
        unitRate: s.unitRate,
        isPartial: false,
        months: [],
        count: 0,
        totalAmount: 0,
      };
      existing.count += 1;
      existing.totalAmount = round2(existing.totalAmount + s.paidAmount);
      if (s.monthName) {
        existing.months.push({ name: s.monthName, sortKey: s.monthSortKey });
      }
      monthlyGroups.set(key, existing);
    } else if (s.isMonthly && s.isPartial) {
      // Never merge partial monthly fees into full-rate qty lines
      const key = `${s.name}::partial::${s.monthSortKey}::${s.paidAmount.toFixed(2)}::${Math.random()}`;
      monthlyGroups.set(key, {
        name: s.name,
        sortRank: s.sortRank,
        unitRate: s.unitRate,
        isPartial: true,
        months: s.monthName ? [{ name: s.monthName, sortKey: s.monthSortKey }] : [],
        count: 1,
        totalAmount: s.paidAmount,
      });
    } else if (!s.isPartial) {
      const key = `${s.name}::${s.unitRate.toFixed(2)}`;
      const existing = otherGroups.get(key) || {
        name: s.name,
        sortRank: s.sortRank,
        unitRate: s.unitRate,
        isPartial: false,
        count: 0,
        totalAmount: 0,
      };
      existing.count += 1;
      existing.totalAmount = round2(existing.totalAmount + s.paidAmount);
      otherGroups.set(key, existing);
    } else {
      const key = `${s.name}::partial::${s.paidAmount.toFixed(2)}::${Math.random()}`;
      otherGroups.set(key, {
        name: s.name,
        sortRank: s.sortRank,
        unitRate: s.unitRate,
        isPartial: true,
        count: 1,
        totalAmount: s.paidAmount,
      });
    }
  }

  const rows: ReceiptParticularRow[] = [];

  const sortedMonthly = Array.from(monthlyGroups.values()).sort((a, b) => {
    const aMin = a.months[0]?.sortKey || 0;
    const bMin = b.months[0]?.sortKey || 0;
    return aMin - bMin || a.unitRate - b.unitRate;
  });

  for (const grp of sortedMonthly) {
    const uniqueMonths = Array.from(
      new Map(grp.months.sort((a, b) => a.sortKey - b.sortKey).map((m) => [m.name, m.name])).values()
    );
    const monthSuffix = uniqueMonths.length > 0 ? ` (${uniqueMonths.join(', ')})` : '';
    const rateQty = grp.isPartial
      ? `Partial (of ${formatRate(grp.unitRate)})`
      : `${formatRate(grp.unitRate)} × ${grp.count}`;
    rows.push({
      category: grp.name,
      label: `${grp.name}${monthSuffix}`,
      rateQty,
      amount: grp.totalAmount,
      isPartial: grp.isPartial,
    });
  }

  const sortedOthers = Array.from(otherGroups.values()).sort(
    (a, b) => a.sortRank - b.sortRank || a.name.localeCompare(b.name) || a.unitRate - b.unitRate
  );

  for (const grp of sortedOthers) {
    const rateQty = grp.isPartial
      ? `Partial (of ${formatRate(grp.unitRate)})`
      : `${formatRate(grp.unitRate)} × ${grp.count}`;
    rows.push({
      category: grp.name,
      label: grp.name,
      rateQty,
      amount: grp.totalAmount,
      isPartial: grp.isPartial,
    });
  }

  const totalParticulars = round2(rows.reduce((s, r) => s + r.amount, 0));
  const sortedUniqueMonths = Array.from(
    new Map(
      monthEntries.sort((a, b) => a.sortKey - b.sortKey).map((m) => [m.name, m.name])
    ).values()
  );

  const monthsLabel =
    sortedUniqueMonths.length > 0
      ? sortedUniqueMonths.join(', ')
      : payment.billing_month_bs
        ? getBSMonthName(payment.billing_month_bs)
        : '-';

  const remainingBalance = isConsolidated
    ? round2(
        rawAllocs.reduce((sum, a) => sum + Number(a.invoice_balance_after ?? 0), 0)
      )
    : round2(
        Number(
          rawAllocs[0]?.invoice_balance_after !== undefined
            ? rawAllocs[0].invoice_balance_after
            : payment.invoice_balance || 0
        )
      );

  return {
    rows,
    monthsLabel,
    totalParticulars,
    remainingBalance,
    isConsolidated,
  };
}
