'use client';

import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { formatNPR } from '@/lib/utils';

function formatYAxisTick(value: number | string, currency: string): string {
  const n = Number(value || 0);
  if (n === 0) return `${currency} 0`;
  if (Math.abs(n) >= 1000) {
    const k = n / 1000;
    const label = Number.isInteger(k) ? String(k) : k.toFixed(1).replace(/\.0$/, '');
    return `${currency} ${label}k`;
  }
  return `${currency} ${Math.round(n)}`;
}

export function MonthlyCollectionChart({
  data,
  currency,
}: {
  data: Array<{ month: string; sortKey: number; amount: number; count: number }>;
  currency: string;
}) {
  const hasData = data.some((d) => Number(d.amount || 0) > 0);
  if (!hasData) {
    return (
      <div className="flex h-56 w-full items-center justify-center rounded-[10px] border border-dashed border-[var(--border)] bg-[var(--surface-muted)]/40 text-xs text-[var(--text-secondary)]">
        No monthly collections recorded for the selected filters.
      </div>
    );
  }

  return (
    <div className="h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.25)" />
          <XAxis dataKey="month" tick={{ fontSize: 11 }} />
          <YAxis
            width={64}
            allowDecimals={false}
            tick={{ fontSize: 11 }}
            tickFormatter={(v) => formatYAxisTick(v, currency)}
          />
          <Tooltip formatter={(val) => formatNPR(Number(val || 0), currency)} />
          <Bar dataKey="amount" fill="#2459C5" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
