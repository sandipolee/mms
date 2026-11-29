'use client';

import { Printer, X, GraduationCap } from 'lucide-react';
import { formatMoney, formatMonthLabel, numberToWords } from '../api';

export default function ReceiptPrintModal({ receipt, settings, onClose }) {
  if (!receipt) return null;
  const currency = settings?.currency || 'Rs.';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
        <div className="no-print flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h3 className="text-lg font-bold text-slate-900">Fee Receipt Preview</h3>
          <div className="flex items-center gap-2">
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              Print / Save PDF
            </button>
            <button
              onClick={onClose}
              className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div id="printable-receipt" className="p-8 text-slate-900">
          {/* School Header */}
          <div className="flex items-start justify-between border-b-2 border-slate-800 pb-5">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-600 text-white">
                <GraduationCap className="h-7 w-7" />
              </div>
              <div>
                <h1 className="text-xl font-extrabold tracking-tight text-slate-900">
                  {settings?.school_name || 'Little Sprouts Montessori School'}
                </h1>
                <p className="text-xs font-medium text-slate-600">
                  {settings?.tagline || 'Nurturing Curious Minds • PG to Class 1'}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {settings?.school_address} • {settings?.school_phone}
                </p>
              </div>
            </div>
            <div className="text-right">
              <span className="inline-block rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-bold uppercase tracking-wider text-indigo-700">
                Fee Receipt
              </span>
              <p className="mt-2 text-sm font-bold text-slate-900">{receipt.receipt_no}</p>
              <p className="text-xs text-slate-500">Date: {receipt.payment_date}</p>
            </div>
          </div>

          {/* Student & Billing Info */}
          <div className="mt-5 grid grid-cols-2 gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
            <div className="space-y-1">
              <p>
                <span className="text-slate-500">Student Name:</span>{' '}
                <span className="font-bold text-slate-900">{receipt.student_name}</span>
              </p>
              <p>
                <span className="text-slate-500">Admission No:</span>{' '}
                <span className="font-semibold">{receipt.admission_no}</span>
              </p>
              <p>
                <span className="text-slate-500">Class / Section:</span>{' '}
                <span className="font-semibold">
                  {receipt.class_name} {receipt.section ? `(${receipt.section})` : ''}
                </span>
                {receipt.roll_no ? ` • Roll #${receipt.roll_no}` : ''}
              </p>
            </div>
            <div className="space-y-1 text-right">
              <p>
                <span className="text-slate-500">Guardian:</span>{' '}
                <span className="font-semibold">{receipt.guardian_name}</span>
              </p>
              <p>
                <span className="text-slate-500">Billing Period:</span>{' '}
                <span className="font-semibold">{formatMonthLabel(receipt.billing_month)}</span>
              </p>
              <p>
                <span className="text-slate-500">Payment Mode:</span>{' '}
                <span className="font-semibold">{receipt.payment_method}</span>
              </p>
            </div>
          </div>

          {/* Fee Table */}
          <table className="mt-6 w-full border-collapse text-sm">
            <thead>
              <tr className="border-b-2 border-slate-300 text-left text-xs font-bold uppercase tracking-wider text-slate-500">
                <th className="py-2.5 pl-2">#</th>
                <th className="py-2.5">Fee Description</th>
                <th className="py-2.5 pr-2 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {(receipt.items || []).map((item, idx) => (
                <tr key={idx}>
                  <td className="py-2.5 pl-2 text-slate-500">{idx + 1}</td>
                  <td className="py-2.5 font-medium text-slate-800">{item.label}</td>
                  <td className="py-2.5 pr-2 text-right font-semibold text-slate-900">
                    {formatMoney(item.amount, currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Totals */}
          <div className="mt-4 flex flex-col items-end border-t border-slate-200 pt-4 text-sm">
            <div className="w-64 space-y-1.5">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span>{formatMoney(receipt.subtotal, currency)}</span>
              </div>
              {Number(receipt.discount) > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Discount / Concession</span>
                  <span>- {formatMoney(receipt.discount, currency)}</span>
                </div>
              )}
              <div className="flex justify-between border-t-2 border-slate-800 pt-2 text-base font-extrabold text-slate-900">
                <span>Total Paid</span>
                <span>{formatMoney(receipt.total_amount, currency)}</span>
              </div>
            </div>
          </div>

          <div className="mt-4 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
            <span className="font-semibold text-slate-700">Amount in words: </span>
            {numberToWords(receipt.total_amount)}
            {receipt.remarks ? (
              <div className="mt-1">
                <span className="font-semibold text-slate-700">Remarks: </span>
                {receipt.remarks}
              </div>
            ) : null}
          </div>

          {/* Signatures */}
          <div className="mt-12 flex items-end justify-between text-xs text-slate-500">
            <div className="text-center">
              <div className="mb-1 w-40 border-b border-slate-400" />
              <span>Parent / Guardian</span>
            </div>
            <div className="text-center">
              <p className="mb-1 text-[11px] font-medium text-slate-400">
                Academic Year {settings?.academic_year || '2026-2027'}
              </p>
            </div>
            <div className="text-center">
              <div className="mb-1 w-40 border-b border-slate-400" />
              <span>Authorized Signature</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
