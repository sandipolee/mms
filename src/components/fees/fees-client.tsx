'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { Plus, Wallet, Printer, Save, Receipt, Settings2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { formatNPR, numberToWordsNPR } from '@/lib/utils';
import { adToBs, BS_MONTHS, getBSMonthName, getTodayAD, getTodayBS } from '@/lib/nepali-date';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Dialog } from '@/components/ui/dialog';
import { BSDatePicker } from '@/components/ui/bs-date-picker';
import type {
  AcademicSession,
  FeeStructure,
  SchoolClass,
  SchoolSettings,
} from '@/types/database';

interface InvoiceRow {
  id: string;
  invoice_number: string;
  student_id: string;
  student_name: string;
  student_code: string;
  class_name: string;
  billing_month_bs: number;
  billing_year_bs: number;
  due_date: string;
  total_amount: number;
  paid_amount: number;
  balance_amount: number;
  status: string;
}

interface PaymentRow {
  id: string;
  receipt_number: string;
  invoice_id: string;
  student_id: string;
  student_name: string;
  student_code: string;
  payment_date: string;
  amount_paid: number;
  payment_method: string;
  reference_number: string | null;
  remarks: string | null;
}

export function FeesClient({
  classes,
  currentSession,
  initialStructures,
  initialInvoices,
  initialPayments,
  settings,
  userId,
}: {
  classes: SchoolClass[];
  currentSession: AcademicSession | null;
  initialStructures: FeeStructure[];
  initialInvoices: InvoiceRow[];
  initialPayments: PaymentRow[];
  settings: SchoolSettings | null;
  userId: string;
}) {
  const supabase = createClient();
  const currency = settings?.currency_symbol || 'Rs.';
  const todayBs = getTodayBS();

  const [tab, setTab] = useState<'invoices' | 'structures' | 'payments'>('invoices');
  const [structures, setStructures] = useState<FeeStructure[]>(initialStructures);
  const [invoices, setInvoices] = useState<InvoiceRow[]>(initialInvoices);
  const [payments, setPayments] = useState<PaymentRow[]>(initialPayments);

  // Invoice generation modal
  const [genOpen, setGenOpen] = useState(false);
  const [genClassId, setGenClassId] = useState(classes[0]?.id || '');
  const [genYearBs, setGenYearBs] = useState(todayBs.year);
  const [genMonthBs, setGenMonthBs] = useState(todayBs.month);
  const [genDueDate, setGenDueDate] = useState(getTodayAD());
  const [includeExam, setIncludeExam] = useState(false);
  const [includeAdmission, setIncludeAdmission] = useState(false);
  const [saving, setSaving] = useState(false);

  // Payment modal
  const [payInvoice, setPayInvoice] = useState<InvoiceRow | null>(null);
  const [payAmount, setPayAmount] = useState(0);
  const [payDate, setPayDate] = useState(getTodayAD());
  const [payMethod, setPayMethod] = useState<'Cash' | 'QR / Digital' | 'Bank Transfer' | 'Cheque'>('Cash');
  const [payRef, setPayRef] = useState('');
  const [payRemarks, setPayRemarks] = useState('');

  // Print receipt modal
  const [printPayment, setPrintPayment] = useState<PaymentRow | null>(null);

  function getStructureForClass(cid: string) {
    return (
      structures.find((s) => s.class_id === cid) || {
        id: '',
        class_id: cid,
        academic_session_id: currentSession?.id || '',
        monthly_tuition_fee: 0,
        admission_fee: 0,
        examination_fee: 0,
        other_charges: 0,
      }
    );
  }

  function updateStructureField(cid: string, field: keyof FeeStructure, val: number) {
    setStructures((prev) => {
      const exists = prev.some((s) => s.class_id === cid);
      if (exists) {
        return prev.map((s) => (s.class_id === cid ? { ...s, [field]: val } : s));
      }
      return [...prev, { ...getStructureForClass(cid), [field]: val }];
    });
  }

  async function saveStructure(cid: string) {
    if (!currentSession) return;
    const st = getStructureForClass(cid);
    setSaving(true);
    try {
      const { error } = await supabase.from('fee_structures').upsert(
        {
          class_id: cid,
          academic_session_id: currentSession.id,
          monthly_tuition_fee: Number(st.monthly_tuition_fee),
          admission_fee: Number(st.admission_fee),
          examination_fee: Number(st.examination_fee),
          other_charges: Number(st.other_charges),
        },
        { onConflict: 'class_id,academic_session_id' }
      );
      if (error) throw error;
      toast.success('Fee structure saved');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save fee structure');
    } finally {
      setSaving(false);
    }
  }

  async function reloadInvoicesAndPayments() {
    const [{ data: invData }, { data: payData }] = await Promise.all([
      supabase
        .from('fee_invoices')
        .select('*, students(student_code, full_name), classes(name)')
        .order('created_at', { ascending: false }),
      supabase
        .from('fee_payments')
        .select('*, students(student_code, full_name)')
        .order('created_at', { ascending: false }),
    ]);

    setInvoices(
      (invData || []).map((i) => {
        const st = i.students as unknown as { student_code: string; full_name: string } | null;
        const cl = i.classes as unknown as { name: string } | null;
        return {
          id: i.id,
          invoice_number: i.invoice_number,
          student_id: i.student_id,
          student_name: st?.full_name || '',
          student_code: st?.student_code || '',
          class_name: cl?.name || '',
          billing_month_bs: i.billing_month_bs,
          billing_year_bs: i.billing_year_bs,
          due_date: i.due_date,
          total_amount: Number(i.total_amount),
          paid_amount: Number(i.paid_amount),
          balance_amount: Number(i.balance_amount),
          status: i.status,
        };
      })
    );

    setPayments(
      (payData || []).map((p) => {
        const st = p.students as unknown as { student_code: string; full_name: string } | null;
        return {
          id: p.id,
          receipt_number: p.receipt_number,
          invoice_id: p.invoice_id,
          student_id: p.student_id,
          student_name: st?.full_name || '',
          student_code: st?.student_code || '',
          payment_date: p.payment_date,
          amount_paid: Number(p.amount_paid),
          payment_method: p.payment_method,
          reference_number: p.reference_number,
          remarks: p.remarks,
        };
      })
    );
  }

  async function generateMonthlyInvoices(e: React.FormEvent) {
    e.preventDefault();
    if (!currentSession) return;
    const fs = getStructureForClass(genClassId);
    const tuition = Number(fs.monthly_tuition_fee || 0);
    const admission = includeAdmission ? Number(fs.admission_fee || 0) : 0;
    const exam = includeExam ? Number(fs.examination_fee || 0) : 0;
    const other = Number(fs.other_charges || 0);
    const total = tuition + admission + exam + other;

    if (total <= 0) {
      toast.error('Please configure non-zero fee amounts for this class first.');
      return;
    }

    setSaving(true);
    try {
      const { data: enrolled } = await supabase
        .from('enrollments')
        .select('student_id')
        .eq('class_id', genClassId)
        .eq('academic_session_id', currentSession.id)
        .eq('status', 'Enrolled');

      if (!enrolled || enrolled.length === 0) {
        toast.error('No enrolled students found in this class.');
        return;
      }

      const rows = enrolled.map((e, idx) => ({
        invoice_number: `INV-${genYearBs}-${String(genMonthBs).padStart(2, '0')}-${String(idx + 1).padStart(3, '0')}-${e.student_id.slice(0, 4).toUpperCase()}`,
        student_id: e.student_id,
        class_id: genClassId,
        academic_session_id: currentSession.id,
        billing_month_bs: genMonthBs,
        billing_year_bs: genYearBs,
        due_date: genDueDate,
        tuition_amount: tuition,
        admission_amount: admission,
        exam_amount: exam,
        other_amount: other,
        discount_amount: 0,
        total_amount: total,
        paid_amount: 0,
        status: 'Unpaid',
      }));

      const { error } = await supabase
        .from('fee_invoices')
        .upsert(rows, { onConflict: 'student_id,academic_session_id,billing_year_bs,billing_month_bs', ignoreDuplicates: true });

      if (error) throw error;
      toast.success(`Generated invoices for ${getBSMonthName(genMonthBs)} ${genYearBs} BS`);
      setGenOpen(false);
      await reloadInvoicesAndPayments();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to generate invoices');
    } finally {
      setSaving(false);
    }
  }

  async function handleRecordPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!payInvoice || payAmount <= 0) return;
    setSaving(true);
    try {
      const prefix = settings?.receipt_prefix || 'MMS-REC';
      const nextNum = (payments.length + 1).toString().padStart(4, '0');
      const receiptNo = `${prefix}-${nextNum}-${Date.now().toString().slice(-3)}`;

      const { data: createdPay, error: pErr } = await supabase
        .from('fee_payments')
        .insert({
          receipt_number: receiptNo,
          invoice_id: payInvoice.id,
          student_id: payInvoice.student_id,
          payment_date: payDate,
          amount_paid: Number(payAmount),
          payment_method: payMethod,
          reference_number: payRef || null,
          remarks: payRemarks || null,
          received_by: userId,
        })
        .select('*, students(student_code, full_name)')
        .single();
      if (pErr) throw pErr;

      const newPaid = payInvoice.paid_amount + Number(payAmount);
      const newStatus = newPaid >= payInvoice.total_amount ? 'Paid' : 'Partial';
      const { error: iErr } = await supabase
        .from('fee_invoices')
        .update({ paid_amount: newPaid, status: newStatus })
        .eq('id', payInvoice.id);
      if (iErr) throw iErr;

      toast.success(`Payment recorded! Receipt ${receiptNo}`);
      setPayInvoice(null);
      await reloadInvoicesAndPayments();

      const st = createdPay.students as unknown as { student_code: string; full_name: string } | null;
      setPrintPayment({
        id: createdPay.id,
        receipt_number: createdPay.receipt_number,
        invoice_id: createdPay.invoice_id,
        student_id: createdPay.student_id,
        student_name: st?.full_name || payInvoice.student_name,
        student_code: st?.student_code || payInvoice.student_code,
        payment_date: createdPay.payment_date,
        amount_paid: Number(createdPay.amount_paid),
        payment_method: createdPay.payment_method,
        reference_number: createdPay.reference_number,
        remarks: createdPay.remarks,
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Payment failed');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Fee Management &amp; Receipts</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Configure class-wise fees (NPR), generate Bikram Sambat invoices, and print receipts
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
            <Button variant={tab === 'invoices' ? 'default' : 'ghost'} size="sm" onClick={() => setTab('invoices')}>
              <Wallet className="h-4 w-4" /> Invoices
            </Button>
            <Button variant={tab === 'payments' ? 'default' : 'ghost'} size="sm" onClick={() => setTab('payments')}>
              <Receipt className="h-4 w-4" /> Receipts
            </Button>
            <Button variant={tab === 'structures' ? 'default' : 'ghost'} size="sm" onClick={() => setTab('structures')}>
              <Settings2 className="h-4 w-4" /> Fee Structures
            </Button>
          </div>
          <Button onClick={() => setGenOpen(true)}>
            <Plus className="h-4 w-4" /> Generate Monthly Fees
          </Button>
        </div>
      </div>

      {tab === 'structures' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {classes.map((c) => {
            const st = getStructureForClass(c.id);
            return (
              <Card key={c.id}>
                <CardHeader>
                  <CardTitle>{c.name}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-xs font-bold">Monthly Tuition ({currency})</label>
                      <Input
                        type="number"
                        min={0}
                        value={st.monthly_tuition_fee}
                        onChange={(e) => updateStructureField(c.id, 'monthly_tuition_fee', Number(e.target.value))}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold">Admission Fee ({currency})</label>
                      <Input
                        type="number"
                        min={0}
                        value={st.admission_fee}
                        onChange={(e) => updateStructureField(c.id, 'admission_fee', Number(e.target.value))}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold">Examination Fee ({currency})</label>
                      <Input
                        type="number"
                        min={0}
                        value={st.examination_fee}
                        onChange={(e) => updateStructureField(c.id, 'examination_fee', Number(e.target.value))}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold">Other Charges ({currency})</label>
                      <Input
                        type="number"
                        min={0}
                        value={st.other_charges}
                        onChange={(e) => updateStructureField(c.id, 'other_charges', Number(e.target.value))}
                      />
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <Button size="sm" onClick={() => saveStructure(c.id)} disabled={saving}>
                      <Save className="h-4 w-4" /> Save Structure
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {tab === 'invoices' && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-bold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/50">
                  <th className="px-4 py-3">Invoice</th>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">BS Month</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-right">Paid</th>
                  <th className="px-4 py-3 text-right">Balance</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {invoices.length === 0 ? (
                  <tr><td colSpan={8} className="px-4 py-8 text-center text-slate-400">No fee invoices generated yet.</td></tr>
                ) : (
                  invoices.map((inv) => (
                    <tr key={inv.id}>
                      <td className="px-4 py-3 font-bold text-indigo-600">{inv.invoice_number}</td>
                      <td className="px-4 py-3">
                        <div className="font-bold">{inv.student_name}</div>
                        <div className="text-xs text-slate-500">{inv.class_name} • {inv.student_code}</div>
                      </td>
                      <td className="px-4 py-3">{getBSMonthName(inv.billing_month_bs)} {inv.billing_year_bs}</td>
                      <td className="px-4 py-3 text-right font-semibold">{formatNPR(inv.total_amount, currency)}</td>
                      <td className="px-4 py-3 text-right text-emerald-600">{formatNPR(inv.paid_amount, currency)}</td>
                      <td className="px-4 py-3 text-right font-bold text-rose-600">{formatNPR(inv.balance_amount, currency)}</td>
                      <td className="px-4 py-3">
                        <Badge variant={inv.status === 'Paid' ? 'success' : inv.status === 'Partial' ? 'warning' : 'destructive'}>
                          {inv.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {inv.balance_amount > 0 && (
                          <Button
                            size="sm"
                            onClick={() => {
                              setPayInvoice(inv);
                              setPayAmount(inv.balance_amount);
                              setPayDate(getTodayAD());
                            }}
                          >
                            Collect
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'payments' && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-bold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/50">
                  <th className="px-4 py-3">Receipt No</th>
                  <th className="px-4 py-3">Date (BS)</th>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Method</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3 text-right">Print</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {payments.length === 0 ? (
                  <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400">No payments recorded yet.</td></tr>
                ) : (
                  payments.map((p) => (
                    <tr key={p.id}>
                      <td className="px-4 py-3 font-bold text-indigo-600">{p.receipt_number}</td>
                      <td className="px-4 py-3">{adToBs(p.payment_date).readable} BS</td>
                      <td className="px-4 py-3">
                        <div className="font-bold">{p.student_name}</div>
                        <div className="text-xs text-slate-500">{p.student_code}</div>
                      </td>
                      <td className="px-4 py-3">{p.payment_method}</td>
                      <td className="px-4 py-3 text-right font-bold text-emerald-600">{formatNPR(p.amount_paid, currency)}</td>
                      <td className="px-4 py-3 text-right">
                        <Button variant="outline" size="sm" onClick={() => setPrintPayment(p)}>
                          <Printer className="h-3.5 w-3.5" /> Receipt
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Generate Monthly Invoices Dialog */}
      <Dialog open={genOpen} onOpenChange={setGenOpen} title="Generate Monthly Fee Invoices" maxWidthClass="max-w-md">
        <form onSubmit={generateMonthlyInvoices} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-bold">Class</label>
            <Select value={genClassId} onChange={(e) => setGenClassId(e.target.value)}>
              {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold">BS Year</label>
              <Select value={genYearBs} onChange={(e) => setGenYearBs(Number(e.target.value))}>
                {[2082, 2083, 2084, 2085].map((y) => <option key={y} value={y}>{y} BS</option>)}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">BS Month</label>
              <Select value={genMonthBs} onChange={(e) => setGenMonthBs(Number(e.target.value))}>
                {BS_MONTHS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
              </Select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">Due Date (BS)</label>
            <BSDatePicker value={genDueDate} onChange={setGenDueDate} />
          </div>
          <div className="space-y-2 text-sm">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={includeAdmission} onChange={(e) => setIncludeAdmission(e.target.checked)} />
              Include Admission Fee
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={includeExam} onChange={(e) => setIncludeExam(e.target.checked)} />
              Include Examination Fee
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setGenOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={saving}>{saving ? 'Generating...' : 'Generate Invoices'}</Button>
          </div>
        </form>
      </Dialog>

      {/* Collect Payment Dialog */}
      <Dialog
        open={Boolean(payInvoice)}
        onOpenChange={(o) => !o && setPayInvoice(null)}
        title="Record Fee Payment"
        maxWidthClass="max-w-md"
      >
        {payInvoice && (
          <form onSubmit={handleRecordPayment} className="space-y-4">
            <div className="rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-800">
              <p className="font-bold">{payInvoice.student_name}</p>
              <p className="text-xs text-slate-500">
                {payInvoice.invoice_number} • Balance: {formatNPR(payInvoice.balance_amount, currency)}
              </p>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">Amount Paid ({currency}) *</label>
              <Input
                type="number"
                step="0.01"
                max={payInvoice.balance_amount}
                min={1}
                required
                value={payAmount}
                onChange={(e) => setPayAmount(Number(e.target.value))}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">Payment Date (BS)</label>
              <BSDatePicker value={payDate} onChange={setPayDate} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">Payment Method</label>
              <Select value={payMethod} onChange={(e) => setPayMethod(e.target.value as typeof payMethod)}>
                <option value="Cash">Cash</option>
                <option value="QR / Digital">QR / Digital</option>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Cheque">Cheque</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">Reference / Remarks</label>
              <Input value={payRemarks} onChange={(e) => setPayRemarks(e.target.value)} placeholder="Optional" />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setPayInvoice(null)}>Cancel</Button>
              <Button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save & Print Receipt'}</Button>
            </div>
          </form>
        )}
      </Dialog>

      {/* Printable Payment Receipt */}
      <Dialog
        open={Boolean(printPayment)}
        onOpenChange={(o) => !o && setPrintPayment(null)}
        title="Payment Receipt"
        maxWidthClass="max-w-xl"
      >
        {printPayment && (
          <div>
            <div className="no-print mb-4 flex justify-end">
              <Button onClick={() => window.print()}>
                <Printer className="h-4 w-4" /> Print Receipt
              </Button>
            </div>
            <div id="printable-document" className="space-y-4 rounded-xl border border-slate-200 p-6 text-slate-900">
              <div className="flex items-start justify-between border-b-2 border-slate-800 pb-4">
                <div>
                  <h2 className="text-xl font-extrabold">{settings?.school_name || 'Montessori School'}</h2>
                  <p className="text-xs text-slate-500">{settings?.address} • {settings?.phone}</p>
                </div>
                <div className="text-right">
                  <p className="text-xs font-bold uppercase text-indigo-700">Fee Receipt</p>
                  <p className="text-sm font-bold">{printPayment.receipt_number}</p>
                  <p className="text-xs text-slate-500">{adToBs(printPayment.payment_date).readable} BS</p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 text-sm">
                <div><span className="text-slate-500">Student:</span> <strong>{printPayment.student_name}</strong></div>
                <div className="text-right"><span className="text-slate-500">ID:</span> <strong>{printPayment.student_code}</strong></div>
                <div><span className="text-slate-500">Method:</span> <strong>{printPayment.payment_method}</strong></div>
                <div className="text-right"><span className="text-slate-500">Amount Paid:</span> <strong className="text-emerald-700">{formatNPR(printPayment.amount_paid, currency)}</strong></div>
              </div>
              <div className="rounded-lg bg-slate-50 p-3 text-xs">
                <strong>In Words:</strong> {numberToWordsNPR(printPayment.amount_paid)}
              </div>
              <div className="mt-10 flex justify-between pt-6 text-xs text-slate-500">
                <div className="w-36 border-t border-slate-400 pt-1 text-center">Parent / Guardian</div>
                <div className="w-36 border-t border-slate-400 pt-1 text-center">Accountant</div>
              </div>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}
