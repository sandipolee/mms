'use client';

import { useMemo } from 'react';
import { adToBs, bsToAd, BS_MONTHS } from '@/lib/nepali-date';
import { Select } from './input';

interface BSDatePickerProps {
  value: string;
  onChange: (adDate: string) => void;
  minBsYear?: number;
  maxBsYear?: number;
  disabled?: boolean;
}

export function BSDatePicker({
  value,
  onChange,
  minBsYear = 2070,
  maxBsYear = 2090,
  disabled = false,
}: BSDatePickerProps) {
  const bs = useMemo(() => adToBs(value || new Date().toISOString().slice(0, 10)), [value]);

  const years = useMemo(() => {
    const arr: number[] = [];
    for (let y = minBsYear; y <= maxBsYear; y++) arr.push(y);
    return arr;
  }, [minBsYear, maxBsYear]);

  const days = useMemo(() => Array.from({ length: 32 }, (_, i) => i + 1), []);

  function updatePart(nextY: number, nextM: number, nextD: number) {
    const safeDay = Math.min(32, Math.max(1, nextD));
    onChange(bsToAd(nextY, nextM, safeDay));
  }

  return (
    <div className="space-y-1">
      <div className="grid grid-cols-[minmax(88px,1.1fr)_minmax(108px,1.3fr)_minmax(60px,0.7fr)] gap-1.5">
        <Select
          disabled={disabled}
          value={bs.year}
          onChange={(e) => updatePart(Number(e.target.value), bs.month, bs.day)}
          aria-label="BS Year"
          className="px-2 text-xs"
        >
          {years.map((y) => (
            <option key={y} value={y}>
              {y} BS
            </option>
          ))}
        </Select>
        <Select
          disabled={disabled}
          value={bs.month}
          onChange={(e) => updatePart(bs.year, Number(e.target.value), bs.day)}
          aria-label="BS Month"
          className="px-2 text-xs"
        >
          {BS_MONTHS.map((m) => (
            <option key={m.value} value={m.value}>
              {m.label}
            </option>
          ))}
        </Select>
        <Select
          disabled={disabled}
          value={bs.day}
          onChange={(e) => updatePart(bs.year, bs.month, Number(e.target.value))}
          aria-label="BS Day"
          className="px-2 text-xs"
        >
          {days.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </Select>
      </div>
      <p className="text-[11px] font-medium text-[var(--text-secondary)]">
        BS: {bs.readable} • AD: {value}
      </p>
    </div>
  );
}
