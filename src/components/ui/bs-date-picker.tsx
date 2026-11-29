'use client';

import { useMemo } from 'react';
import { adToBs, bsToAd, BS_MONTHS } from '@/lib/nepali-date';
import { Select } from './input';

interface BSDatePickerProps {
  value: string; // AD YYYY-MM-DD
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
      <div className="grid grid-cols-3 gap-1.5">
        <Select
          disabled={disabled}
          value={bs.year}
          onChange={(e) => updatePart(Number(e.target.value), bs.month, bs.day)}
          aria-label="BS Year"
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
        >
          {days.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </Select>
      </div>
      <p className="text-[11px] text-slate-500 dark:text-slate-400">
        BS: {bs.readable} • AD: {value}
      </p>
    </div>
  );
}
