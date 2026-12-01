'use client';

import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { BarChart3 } from 'lucide-react';
import { formatNPR } from '@/lib/utils';

export function formatChartCurrencyTick(value: number | string, currency: string): string {
  const n = Number(value || 0);
  if (n === 0) return `${currency} 0`;
  if (Math.abs(n) >= 1000) {
    const k = n / 1000;
    const label = Number.isInteger(k) ? String(k) : k.toFixed(1).replace(/\.0$/, '');
    return `${currency} ${label}k`;
  }
  return `${currency} ${Math.round(n)}`;
}

export function FeeCollectionChart({
  data,
  currency,
}: {
  data: Array<{
    month: string;
    target: number;
    collected: number;
  }>;
  currency: string;
}) {
  const hasData = data.some(
    (d) => Number(d.target || 0) > 0 || Number(d.collected || 0) > 0
  );

  if (!hasData) {
    return (
      <div className="flex h-72 w-full flex-col items-center justify-center rounded-[10px] border border-dashed border-[var(--border)] bg-[var(--surface-muted)]/40 px-4 text-center">
        <BarChart3 className="h-7 w-7 text-[var(--text-muted)]" />
        <p className="mt-2 text-sm font-semibold text-[var(--text-primary)]">
          No fee bills or collections recorded yet
        </p>
        <p className="mt-1 text-xs text-[var(--text-secondary)]">
          Monthly billed targets and fee collections will appear here once invoices or payments are recorded.
        </p>
      </div>
    );
  }

  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
          <XAxis
            dataKey="month"
            tick={{ fontSize: 12, fill: 'var(--text-secondary)' }}
            axisLine={{ stroke: 'var(--border)' }}
            tickLine={false}
          />
          <YAxis
            width={68}
            allowDecimals={false}
            tick={{ fontSize: 12, fill: 'var(--text-secondary)' }}
            axisLine={false}
            tickLine={false}
            tickFormatter={(v) => formatChartCurrencyTick(v, currency)}
          />
          <Tooltip
            formatter={(value) => formatNPR(Number(value), currency)}
            contentStyle={{
              backgroundColor: 'var(--surface-raised)',
              borderColor: 'var(--border)',
              borderRadius: '8px',
              fontSize: '12px',
              color: 'var(--text-primary)',
            }}
          />
          <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
          <Bar dataKey="target" name="Billed Target" fill="#123778" radius={[4, 4, 0, 0]} />
          <Bar dataKey="collected" name="Collected" fill="#4F8CFF" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
