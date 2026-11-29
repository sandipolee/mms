import NepaliDate from 'nepali-date-converter';

export const BS_MONTHS = [
  { value: 1, label: 'Baisakh' },
  { value: 2, label: 'Jestha' },
  { value: 3, label: 'Ashadh' },
  { value: 4, label: 'Shrawan' },
  { value: 5, label: 'Bhadra' },
  { value: 6, label: 'Ashwin' },
  { value: 7, label: 'Kartik' },
  { value: 8, label: 'Mangsir' },
  { value: 9, label: 'Poush' },
  { value: 10, label: 'Magh' },
  { value: 11, label: 'Falgun' },
  { value: 12, label: 'Chaitra' },
];

export function getBSMonthName(monthIndex1Based: number): string {
  return BS_MONTHS.find((m) => m.value === monthIndex1Based)?.label || `Month ${monthIndex1Based}`;
}

export interface BSDateParts {
  year: number;
  month: number; // 1-12
  day: number; // 1-32
  formatted: string; // YYYY-MM-DD
  readable: string; // e.g. "14 Mangsir 2083"
}

export function adToBs(adDateStr: string | Date): BSDateParts {
  try {
    const d = typeof adDateStr === 'string' ? new Date(adDateStr + (adDateStr.length === 10 ? 'T00:00:00' : '')) : adDateStr;
    const nd = new NepaliDate(d);
    const year = nd.getYear();
    const month = nd.getMonth() + 1;
    const day = nd.getDate();
    const formatted = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const readable = `${day} ${getBSMonthName(month)} ${year}`;
    return { year, month, day, formatted, readable };
  } catch {
    return { year: 2083, month: 1, day: 1, formatted: '2083-01-01', readable: '1 Baisakh 2083' };
  }
}

export function bsToAd(bsYear: number, bsMonth1Based: number, bsDay: number): string {
  try {
    const nd = new NepaliDate(bsYear, bsMonth1Based - 1, bsDay);
    const ad = nd.toJsDate();
    const y = ad.getFullYear();
    const m = String(ad.getMonth() + 1).padStart(2, '0');
    const d = String(ad.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function bsStringToAd(bsDateStr: string): string {
  const parts = bsDateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) {
    return new Date().toISOString().slice(0, 10);
  }
  return bsToAd(parts[0], parts[1], parts[2]);
}

export function getTodayBS(): BSDateParts {
  return adToBs(new Date());
}

export function getTodayAD(): string {
  return new Date().toISOString().slice(0, 10);
}
