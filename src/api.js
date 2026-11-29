const BASE = '/api';

async function request(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  getSettings: () => request('/settings'),
  updateSettings: (body) => request('/settings', { method: 'PUT', body: JSON.stringify(body) }),

  getClasses: () => request('/classes'),
  updateClass: (className, body) =>
    request(`/classes/${encodeURIComponent(className)}`, { method: 'PUT', body: JSON.stringify(body) }),

  getNextAdmissionNo: () => request('/students/next-admission'),
  getStudents: (params = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== '' && v !== null)
    ).toString();
    return request(`/students${qs ? `?${qs}` : ''}`);
  },
  getStudent: (id) => request(`/students/${id}`),
  createStudent: (body) => request('/students', { method: 'POST', body: JSON.stringify(body) }),
  updateStudent: (id, body) => request(`/students/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteStudent: (id) => request(`/students/${id}`, { method: 'DELETE' }),

  getNextReceiptNo: () => request('/receipts/next-number'),
  getReceipts: (params = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== '' && v !== null)
    ).toString();
    return request(`/receipts${qs ? `?${qs}` : ''}`);
  },
  getReceipt: (id) => request(`/receipts/${id}`),
  createReceipt: (body) => request('/receipts', { method: 'POST', body: JSON.stringify(body) }),
  deleteReceipt: (id) => request(`/receipts/${id}`, { method: 'DELETE' }),

  getDashboard: () => request('/reports/dashboard'),
  getDuesReport: (params = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== '' && v !== null)
    ).toString();
    return request(`/reports/dues${qs ? `?${qs}` : ''}`);
  },
  getCollectionReport: (params = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== '' && v !== null)
    ).toString();
    return request(`/reports/collection${qs ? `?${qs}` : ''}`);
  },
};

export function formatMoney(amount, currency = 'Rs.') {
  const num = Number(amount || 0);
  return `${currency} ${num.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

export function formatMonthLabel(ym) {
  if (!ym) return '';
  const [y, m] = ym.split('-').map(Number);
  if (!y || !m) return ym;
  return new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

export function numberToWords(num) {
  const n = Math.floor(Number(num) || 0);
  if (n === 0) return 'Zero Only';
  const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
    'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  function belowThousand(x) {
    if (x === 0) return '';
    if (x < 20) return ones[x] + ' ';
    if (x < 100) return tens[Math.floor(x / 10)] + ' ' + ones[x % 10] + (x % 10 ? ' ' : '');
    return ones[Math.floor(x / 100)] + ' Hundred ' + belowThousand(x % 100);
  }

  let res = '';
  let rem = n;
  const crore = Math.floor(rem / 10000000);
  rem %= 10000000;
  const lakh = Math.floor(rem / 100000);
  rem %= 100000;
  const thousand = Math.floor(rem / 1000);
  rem %= 1000;

  if (crore) res += belowThousand(crore) + 'Crore ';
  if (lakh) res += belowThousand(lakh) + 'Lakh ';
  if (thousand) res += belowThousand(thousand) + 'Thousand ';
  if (rem) res += belowThousand(rem);

  return res.replace(/\s+/g, ' ').trim() + ' Only';
}

export function exportToCsv(filename, headers, rows) {
  const escape = (val) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const CLASS_BADGE_COLORS = {
  PG: 'bg-rose-100 text-rose-700 border-rose-200',
  LKG: 'bg-amber-100 text-amber-800 border-amber-200',
  UKG: 'bg-emerald-100 text-emerald-700 border-emerald-200',
  'Class 1': 'bg-indigo-100 text-indigo-700 border-indigo-200',
};
