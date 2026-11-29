'use client';

import { useEffect, useState } from 'react';
import {
  Plus,
  Trash2,
  Printer,
  Search,
  CheckCircle2,
  Receipt as ReceiptIcon,
  History,
} from 'lucide-react';
import { api, formatMoney, formatMonthLabel, CLASS_BADGE_COLORS } from '../api';

export default function Receipts({
  settings,
  classes,
  initialTab = 'generate',
  preselectedStudent,
  preselectedMonth,
  onClearPreselect,
  onPrintReceipt,
  notify,
}) {
  const [tab, setTab] = useState(initialTab);
  const [students, setStudents] = useState([]);
  const [receipts, setReceipts] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // Generator state
  const [receiptNo, setReceiptNo] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [billingMonth, setBillingMonth] = useState(
    preselectedMonth || new Date().toISOString().slice(0, 7)
  );
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().slice(0, 10));
  const [paymentMethod, setPaymentMethod] = useState('Cash');
  const [items, setItems] = useState([{ label: 'Monthly Tuition', amount: 0 }]);
  const [discount, setDiscount] = useState(0);
  const [remarks, setRemarks] = useState('');
  const [saving, setSaving] = useState(false);

  // History filters
  const [classFilter, setClassFilter] = useState('ALL');
  const [methodFilter, setMethodFilter] = useState('ALL');
  const [search, setSearch] = useState('');

  const currency = settings?.currency || 'Rs.';

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    api.getStudents({ status: 'Active' }).then(setStudents);
    loadNextReceiptNo();
  }, []);

  useEffect(() => {
    if (preselectedStudent) {
      setTab('generate');
      applyStudentDefaults(preselectedStudent);
      if (preselectedMonth) setBillingMonth(preselectedMonth);
      onClearPreselect?.();
    }
  }, [preselectedStudent, preselectedMonth]);

  useEffect(() => {
    if (tab === 'history') {
      loadHistory();
    }
  }, [tab, classFilter, methodFilter, search]);

  async function loadNextReceiptNo() {
    const { receipt_no } = await api.getNextReceiptNo();
    setReceiptNo(receipt_no);
  }

  async function loadHistory() {
    setLoadingHistory(true);
    try {
      const list = await api.getReceipts({
        class_name: classFilter,
        payment_method: methodFilter,
        search,
      });
      setReceipts(list);
    } finally {
      setLoadingHistory(false);
    }
  }

  function applyStudentDefaults(student) {
    setSelectedStudentId(String(student.id));
    const cls = classes.find((c) => c.class_name === student.class_name);
    const nextItems = [
      { label: `Monthly Tuition (${student.class_name})`, amount: Number(student.monthly_fee) },
    ];
    if (student.transport_opted && cls?.transport_fee) {
      nextItems.push({ label: 'Transport Fee', amount: Number(cls.transport_fee) });
    }
    setItems(nextItems);
    setDiscount(0);
  }

  function handleStudentSelect(id) {
    setSelectedStudentId(id);
    const s = students.find((st) => String(st.id) === String(id));
    if (s) applyStudentDefaults(s);
  }

  const selectedStudent = students.find((s) => String(s.id) === String(selectedStudentId));
  const selectedClassFee = classes.find((c) => c.class_name === selectedStudent?.class_name);

  function addPresetItem(label, amount) {
    setItems((prev) => [...prev, { label, amount: Number(amount || 0) }]);
  }

  function updateItem(idx, field, val) {
    setItems((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, [field]: val } : item))
    );
  }

  function removeItem(idx) {
    setItems((prev) => prev.filter((_, i) => i !== idx));
  }

  const subtotal = items.reduce((sum, i) => sum + (Number(i.amount) || 0), 0);
  const totalAmount = Math.max(0, subtotal - (Number(discount) || 0));

  async function handleGenerate(e) {
    e.preventDefault();
    if (!selectedStudentId) {
      notify('Please select a student first', 'error');
      return;
    }
    setSaving(true);
    try {
      const created = await api.createReceipt({
        receipt_no: receiptNo,
        student_id: Number(selectedStudentId),
        billing_month: billingMonth,
        payment_date: paymentDate,
        payment_method: paymentMethod,
        items: items.map((i) => ({ label: i.label, amount: Number(i.amount) })),
        discount: Number(discount) || 0,
        remarks,
      });
      notify(`Receipt ${created.receipt_no} generated!`);
      onPrintReceipt(created.id);
      await loadNextReceiptNo();
      setRemarks('');
      setDiscount(0);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteReceipt(r) {
    if (!confirm(`Delete receipt ${r.receipt_no}?`)) return;
    try {
      await api.deleteReceipt(r.id);
      notify('Receipt deleted');
      loadHistory();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  return (
    <div className="space-y-5">
      {/* Header & Tabs */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Fee & Receipt Generation
          </h2>
          <p className="text-sm text-slate-500">
            Issue itemized Montessori fee receipts and manage payment history
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
          <button
            onClick={() => setTab('generate')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold cursor-pointer ${
              tab === 'generate' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <ReceiptIcon className="h-4 w-4" />
            Generate Receipt
          </button>
          <button
            onClick={() => setTab('history')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold cursor-pointer ${
              tab === 'history' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <History className="h-4 w-4" />
            Receipt History
          </button>
        </div>
      </div>

      {tab === 'generate' ? (
        <form onSubmit={handleGenerate} className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Left 2 cols: Form */}
          <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-2">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-bold text-slate-600">Select Student *</label>
                <select
                  required
                  value={selectedStudentId}
                  onChange={(e) => handleStudentSelect(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-medium outline-none focus:border-indigo-500 focus:bg-white"
                >
                  <option value="">-- Choose a student (PG, LKG, UKG, Class 1) --</option>
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      [{s.class_name}] {s.full_name} ({s.admission_no}) — {s.guardian_name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">Receipt No</label>
                <input
                  required
                  value={receiptNo}
                  onChange={(e) => setReceiptNo(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">Billing Month *</label>
                <input
                  required
                  type="month"
                  value={billingMonth}
                  onChange={(e) => setBillingMonth(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">Payment Date *</label>
                <input
                  required
                  type="date"
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">Payment Method</label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                >
                  <option value="Cash">Cash</option>
                  <option value="QR / Digital">QR / Digital</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="Cheque">Cheque</option>
                </select>
              </div>
            </div>

            {/* Quick Add Fee Items */}
            <div>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Fee Line Items
                </label>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      addPresetItem('Admission Fee', selectedClassFee?.admission_fee || 5000)
                    }
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    + Admission
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      addPresetItem('Montessori Material Fee', selectedClassFee?.material_fee || 1500)
                    }
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    + Material
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      addPresetItem('Activity / Events Fee', selectedClassFee?.activity_fee || 600)
                    }
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    + Activity
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      addPresetItem('Transport Fee', selectedClassFee?.transport_fee || 1000)
                    }
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    + Transport
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                {items.map((item, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      required
                      value={item.label}
                      onChange={(e) => updateItem(idx, 'label', e.target.value)}
                      placeholder="Fee description"
                      className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                    />
                    <input
                      required
                      type="number"
                      min="0"
                      value={item.amount}
                      onChange={(e) => updateItem(idx, 'amount', e.target.value)}
                      className="w-32 rounded-xl border border-slate-200 px-3 py-2 text-right text-sm font-semibold outline-none focus:border-indigo-500"
                    />
                    {items.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeItem(idx)}
                        className="rounded-xl p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={() => addPresetItem('', 0)}
                className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-indigo-600 hover:underline cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" /> Add Custom Line Item
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Discount / Concession ({currency})
                </label>
                <input
                  type="number"
                  min="0"
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">Remarks</label>
                <input
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Optional note on receipt"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                />
              </div>
            </div>
          </div>

          {/* Right Col: Live Summary */}
          <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div>
              <h3 className="text-base font-bold text-slate-900">Receipt Summary</h3>
              <p className="text-xs text-slate-500">{receiptNo}</p>

              {selectedStudent ? (
                <div className="mt-4 rounded-xl border border-indigo-100 bg-indigo-50/60 p-3.5 text-sm">
                  <p className="font-bold text-slate-900">{selectedStudent.full_name}</p>
                  <p className="text-xs text-slate-600">
                    {selectedStudent.class_name} ({selectedStudent.section}) •{' '}
                    {selectedStudent.admission_no}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Guardian: {selectedStudent.guardian_name}
                  </p>
                </div>
              ) : (
                <div className="mt-4 rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400">
                  Select a student to preview details
                </div>
              )}

              <div className="mt-5 space-y-2 border-t border-slate-100 pt-4 text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>Billing Period</span>
                  <span className="font-semibold text-slate-900">
                    {formatMonthLabel(billingMonth)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span>{formatMoney(subtotal, currency)}</span>
                </div>
                <div className="flex justify-between text-emerald-700">
                  <span>Discount</span>
                  <span>- {formatMoney(discount, currency)}</span>
                </div>
                <div className="flex justify-between border-t border-slate-200 pt-3 text-lg font-extrabold text-slate-900">
                  <span>Total Payable</span>
                  <span className="text-indigo-700">{formatMoney(totalAmount, currency)}</span>
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={saving || !selectedStudentId}
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-bold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
            >
              <CheckCircle2 className="h-4 w-4" />
              {saving ? 'Generating...' : 'Save & Print Receipt'}
            </button>
          </div>
        </form>
      ) : (
        /* History Tab */
        <div className="space-y-4">
          <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-1.5">
              {['ALL', 'PG', 'LKG', 'UKG', 'Class 1'].map((c) => (
                <button
                  key={c}
                  onClick={() => setClassFilter(c)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer ${
                    classFilter === c
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {c === 'ALL' ? 'All Classes' : c}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Receipt # or student..."
                  className="rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-9 text-sm outline-none focus:border-indigo-500"
                />
              </div>
              <select
                value={methodFilter}
                onChange={(e) => setMethodFilter(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none"
              >
                <option value="ALL">All Modes</option>
                <option value="Cash">Cash</option>
                <option value="QR / Digital">QR / Digital</option>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Cheque">Cheque</option>
              </select>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-bold uppercase tracking-wider text-slate-500">
                    <th className="px-4 py-3.5">Receipt No</th>
                    <th className="px-4 py-3.5">Date</th>
                    <th className="px-4 py-3.5">Student</th>
                    <th className="px-4 py-3.5">Class</th>
                    <th className="px-4 py-3.5">Month</th>
                    <th className="px-4 py-3.5">Mode</th>
                    <th className="px-4 py-3.5 text-right">Amount</th>
                    <th className="px-4 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loadingHistory ? (
                    <tr>
                      <td colSpan="8" className="px-4 py-10 text-center text-slate-400">
                        Loading receipts...
                      </td>
                    </tr>
                  ) : receipts.length === 0 ? (
                    <tr>
                      <td colSpan="8" className="px-4 py-10 text-center text-slate-400">
                        No receipts found.
                      </td>
                    </tr>
                  ) : (
                    receipts.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50/80">
                        <td className="px-4 py-3 font-bold text-indigo-700">{r.receipt_no}</td>
                        <td className="px-4 py-3 text-slate-600">{r.payment_date}</td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">{r.student_name}</div>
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
                        <td className="px-4 py-3 text-slate-600">{formatMonthLabel(r.billing_month)}</td>
                        <td className="px-4 py-3 text-slate-600">{r.payment_method}</td>
                        <td className="px-4 py-3 text-right font-bold text-slate-900">
                          {formatMoney(r.total_amount, currency)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex justify-end gap-1">
                            <button
                              onClick={() => onPrintReceipt(r.id)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                            >
                              <Printer className="h-3.5 w-3.5" />
                              Print
                            </button>
                            <button
                              onClick={() => handleDeleteReceipt(r)}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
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
    </div>
  );
}
