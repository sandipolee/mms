'use client';

import { useEffect, useState } from 'react';
import {
  Download,
  Receipt,
  Save,
  AlertCircle,
  BarChart3,
  Layers,
} from 'lucide-react';
import { api, formatMoney, formatMonthLabel, exportToCsv, CLASS_BADGE_COLORS } from '../api';

export default function Reports({
  settings,
  classes,
  initialTab = 'dues',
  onClassesUpdated,
  onCollectFeeForMonth,
  notify,
}) {
  const [tab, setTab] = useState(initialTab);
  const currency = settings?.currency || 'Rs.';

  // Dues state
  const [duesMonth, setDuesMonth] = useState(new Date().toISOString().slice(0, 7));
  const [duesClass, setDuesClass] = useState('ALL');
  const [duesRows, setDuesRows] = useState([]);
  const [loadingDues, setLoadingDues] = useState(false);

  // Collection state
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [colClass, setColClass] = useState('ALL');
  const [colMethod, setColMethod] = useState('ALL');
  const [collection, setCollection] = useState(null);

  // Class fee structure edits
  const [editableClasses, setEditableClasses] = useState([]);
  const [savingClass, setSavingClass] = useState(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    setEditableClasses(classes.map((c) => ({ ...c })));
  }, [classes]);

  useEffect(() => {
    if (tab === 'dues') loadDues();
  }, [tab, duesMonth, duesClass]);

  useEffect(() => {
    if (tab === 'collection') loadCollection();
  }, [tab, fromDate, toDate, colClass, colMethod]);

  async function loadDues() {
    setLoadingDues(true);
    try {
      const res = await api.getDuesReport({ billing_month: duesMonth, class_name: duesClass });
      setDuesRows(res.rows || []);
    } finally {
      setLoadingDues(false);
    }
  }

  async function loadCollection() {
    const res = await api.getCollectionReport({
      from: fromDate,
      to: toDate,
      class_name: colClass,
      payment_method: colMethod,
    });
    setCollection(res);
  }

  function updateClassField(idx, field, value) {
    setEditableClasses((prev) =>
      prev.map((c, i) => (i === idx ? { ...c, [field]: value } : c))
    );
  }

  async function saveClassRow(cls) {
    setSavingClass(cls.class_name);
    try {
      await api.updateClass(cls.class_name, cls);
      notify(`Updated fee structure for ${cls.class_name}`);
      onClassesUpdated?.();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSavingClass(null);
    }
  }

  const totalExpected = duesRows.reduce((s, r) => s + r.expected_fee, 0);
  const totalPaidDues = duesRows.reduce((s, r) => s + r.paid_amount, 0);
  const totalBalance = duesRows.reduce((s, r) => s + r.balance, 0);
  const unpaidCount = duesRows.filter((r) => r.status !== 'Paid').length;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Reports & Class Fee Structure
          </h2>
          <p className="text-sm text-slate-500">
            Track monthly dues, analyze fee collections, and configure class fee structures
          </p>
        </div>

        <div className="inline-flex flex-wrap rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
          <button
            onClick={() => setTab('dues')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold cursor-pointer ${
              tab === 'dues' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <AlertCircle className="h-3.5 w-3.5" />
            Pending Dues
          </button>
          <button
            onClick={() => setTab('collection')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold cursor-pointer ${
              tab === 'collection' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            Fee Collection
          </button>
          <button
            onClick={() => setTab('classes')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold cursor-pointer ${
              tab === 'classes' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            Classes & Fees
          </button>
        </div>
      </div>

      {tab === 'dues' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex flex-wrap items-center gap-3">
              <div>
                <label className="mr-2 text-xs font-bold text-slate-500">Billing Month:</label>
                <input
                  type="month"
                  value={duesMonth}
                  onChange={(e) => setDuesMonth(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-semibold outline-none"
                />
              </div>
              <div className="flex gap-1">
                {['ALL', 'PG', 'LKG', 'UKG', 'Class 1'].map((c) => (
                  <button
                    key={c}
                    onClick={() => setDuesClass(c)}
                    className={`rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer ${
                      duesClass === c
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {c === 'ALL' ? 'All' : c}
                  </button>
                ))}
              </div>
            </div>

            <button
              onClick={() =>
                exportToCsv(
                  `mms-dues-${duesMonth}.csv`,
                  ['Admission No', 'Student', 'Class', 'Guardian', 'Phone', 'Expected Fee', 'Paid', 'Balance', 'Status'],
                  duesRows.map((r) => [
                    r.admission_no,
                    r.full_name,
                    r.class_name,
                    r.guardian_name,
                    r.phone,
                    r.expected_fee,
                    r.paid_amount,
                    r.balance,
                    r.status,
                  ])
                )
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
          </div>

          {/* Summary Strip */}
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-medium text-slate-500">Expected ({formatMonthLabel(duesMonth)})</p>
              <p className="mt-1 text-xl font-extrabold text-slate-900">
                {formatMoney(totalExpected, currency)}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-medium text-slate-500">Collected</p>
              <p className="mt-1 text-xl font-extrabold text-emerald-600">
                {formatMoney(totalPaidDues, currency)}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-medium text-slate-500">Outstanding Dues</p>
              <p className="mt-1 text-xl font-extrabold text-rose-600">
                {formatMoney(totalBalance, currency)}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-medium text-slate-500">Pending Students</p>
              <p className="mt-1 text-xl font-extrabold text-amber-600">
                {unpaidCount} <span className="text-xs font-normal text-slate-500">/ {duesRows.length}</span>
              </p>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-bold uppercase tracking-wider text-slate-500">
                    <th className="px-4 py-3.5">Student</th>
                    <th className="px-4 py-3.5">Class</th>
                    <th className="px-4 py-3.5">Guardian</th>
                    <th className="px-4 py-3.5 text-right">Expected</th>
                    <th className="px-4 py-3.5 text-right">Paid</th>
                    <th className="px-4 py-3.5 text-right">Balance</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-4 py-3.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loadingDues ? (
                    <tr>
                      <td colSpan="8" className="px-4 py-8 text-center text-slate-400">
                        Loading dues...
                      </td>
                    </tr>
                  ) : (
                    duesRows.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50/80">
                        <td className="px-4 py-3">
                          <div className="font-bold text-slate-900">{r.full_name}</div>
                          <div className="text-xs text-slate-500">{r.admission_no}</div>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`rounded-md border px-2 py-0.5 text-xs font-bold ${
                              CLASS_BADGE_COLORS[r.class_name] || 'bg-slate-100'
                            }`}
                          >
                            {r.class_name}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="text-slate-800">{r.guardian_name}</div>
                          <div className="text-xs text-slate-500">{r.phone}</div>
                        </td>
                        <td className="px-4 py-3 text-right font-medium">
                          {formatMoney(r.expected_fee, currency)}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-emerald-700">
                          {formatMoney(r.paid_amount, currency)}
                        </td>
                        <td className="px-4 py-3 text-right font-bold text-rose-600">
                          {formatMoney(r.balance, currency)}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                              r.status === 'Paid'
                                ? 'bg-emerald-100 text-emerald-700'
                                : r.status === 'Partial'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-rose-100 text-rose-700'
                            }`}
                          >
                            {r.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          {r.status !== 'Paid' ? (
                            <button
                              onClick={() => onCollectFeeForMonth(r.id, duesMonth)}
                              className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
                            >
                              <Receipt className="h-3.5 w-3.5" />
                              Collect
                            </button>
                          ) : (
                            <span className="text-xs font-medium text-slate-400">
                              {r.latest_receipt_no}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'collection' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm outline-none"
              />
              <span className="text-xs font-bold text-slate-400">to</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm outline-none"
              />
              <select
                value={colClass}
                onChange={(e) => setColClass(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm outline-none"
              >
                <option value="ALL">All Classes</option>
                <option value="PG">PG</option>
                <option value="LKG">LKG</option>
                <option value="UKG">UKG</option>
                <option value="Class 1">Class 1</option>
              </select>
              <select
                value={colMethod}
                onChange={(e) => setColMethod(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm outline-none"
              >
                <option value="ALL">All Modes</option>
                <option value="Cash">Cash</option>
                <option value="QR / Digital">QR / Digital</option>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Cheque">Cheque</option>
              </select>
            </div>

            {collection && (
              <button
                onClick={() =>
                  exportToCsv(
                    'mms-collection-report.csv',
                    ['Receipt No', 'Date', 'Student', 'Class', 'Billing Month', 'Mode', 'Discount', 'Total'],
                    collection.receipts.map((r) => [
                      r.receipt_no,
                      r.payment_date,
                      r.student_name,
                      r.class_name,
                      r.billing_month,
                      r.payment_method,
                      r.discount,
                      r.total_amount,
                    ])
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </button>
            )}
          </div>

          {collection && (
            <>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div className="rounded-2xl border border-slate-200 bg-white p-5">
                  <p className="text-xs font-bold uppercase text-slate-400">Collection Summary</p>
                  <p className="mt-2 text-3xl font-extrabold text-emerald-700">
                    {formatMoney(collection.totalAmount, currency)}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {collection.count} receipts • Total Discounts: {formatMoney(collection.totalDiscount, currency)}
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5">
                  <p className="text-xs font-bold uppercase text-slate-400">By Payment Mode</p>
                  <div className="mt-2 space-y-1.5 text-sm">
                    {Object.entries(collection.byMethod).map(([k, v]) => (
                      <div key={k} className="flex justify-between">
                        <span className="text-slate-600">{k}</span>
                        <span className="font-bold text-slate-900">{formatMoney(v, currency)}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5">
                  <p className="text-xs font-bold uppercase text-slate-400">By Class</p>
                  <div className="mt-2 space-y-1.5 text-sm">
                    {Object.entries(collection.byClass).map(([k, v]) => (
                      <div key={k} className="flex justify-between">
                        <span className="text-slate-600">{k}</span>
                        <span className="font-bold text-slate-900">{formatMoney(v, currency)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <h3 className="mb-3 text-sm font-bold text-slate-900">Fee Category Breakdown</h3>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {Object.entries(collection.byCategory).map(([label, amt]) => (
                    <div
                      key={label}
                      className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5 text-sm"
                    >
                      <span className="font-medium text-slate-700">{label}</span>
                      <span className="font-bold text-slate-900">{formatMoney(amt, currency)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {tab === 'classes' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {editableClasses.map((cls, idx) => (
            <div
              key={cls.class_name}
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <span
                    className={`rounded-md border px-2.5 py-0.5 text-xs font-bold ${
                      CLASS_BADGE_COLORS[cls.class_name] || 'bg-slate-100'
                    }`}
                  >
                    {cls.class_name}
                  </span>
                  <h3 className="mt-1.5 text-base font-bold text-slate-900">{cls.display_name}</h3>
                </div>
                <div className="text-right text-xs text-slate-500">
                  <p className="font-bold text-slate-900">{cls.active_students} Active</p>
                  <p>Capacity: {cls.capacity}</p>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-500">
                    Monthly Tuition ({currency})
                  </label>
                  <input
                    type="number"
                    value={cls.tuition_fee}
                    onChange={(e) => updateClassField(idx, 'tuition_fee', e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 font-semibold outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-500">
                    Admission Fee ({currency})
                  </label>
                  <input
                    type="number"
                    value={cls.admission_fee}
                    onChange={(e) => updateClassField(idx, 'admission_fee', e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 font-semibold outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-500">
                    Montessori Material ({currency})
                  </label>
                  <input
                    type="number"
                    value={cls.material_fee}
                    onChange={(e) => updateClassField(idx, 'material_fee', e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 font-semibold outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-500">
                    Activity Fee ({currency})
                  </label>
                  <input
                    type="number"
                    value={cls.activity_fee}
                    onChange={(e) => updateClassField(idx, 'activity_fee', e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 font-semibold outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-500">
                    Transport Fee ({currency})
                  </label>
                  <input
                    type="number"
                    value={cls.transport_fee}
                    onChange={(e) => updateClassField(idx, 'transport_fee', e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 font-semibold outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-500">
                    Seat Capacity
                  </label>
                  <input
                    type="number"
                    value={cls.capacity}
                    onChange={(e) => updateClassField(idx, 'capacity', e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 font-semibold outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div className="mt-4 flex justify-end">
                <button
                  onClick={() => saveClassRow(cls)}
                  disabled={savingClass === cls.class_name}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                >
                  <Save className="h-3.5 w-3.5" />
                  {savingClass === cls.class_name ? 'Saving...' : 'Save Fee Structure'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
