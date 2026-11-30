import { redirect } from 'next/navigation';
import { assertAllowedRole, getAuthContext, requireVerifiedUser } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { FeesClient, type BillingStudent } from '@/components/fees/fees-client';
import type {
  AcademicSession,
  ClassFeeRate,
  DiscountType,
  FeeCategory,
  FeeStructure,
  FinancialRecordStatus,
  FinancialReconciliation,
  InvoiceLineItem,
  InvoiceRecordStatus,
  SchoolClass,
} from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function FeesPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; studentId?: string; action?: string; mode?: string }>;
}) {
  await requireVerifiedUser();
  const params = await searchParams;
  if (params.tab === 'invoices') {
    redirect('/reports?section=invoice_register');
  }
  if (params.tab === 'payments') {
    redirect('/reports?section=receipt_register');
  }

  const supabase = await createClient();

  const [
    auth,
    { data: classesData },
    { data: sessionsData },
    { data: structData },
    { data: categoriesData },
    { data: ratesData },
    { data: studentsData },
    { data: invData },
    { data: payData },
    { data: allocData },
    { data: recData },
  ] = await Promise.all([
    getAuthContext(),
    supabase
      .from('classes')
      .select('id, name, short_code, sort_order, capacity, class_teacher_id, description')
      .order('sort_order'),
    supabase
      .from('academic_sessions')
      .select('id, name, start_date, end_date, is_current, created_at, updated_at')
      .order('start_date', { ascending: false }),
    supabase
      .from('fee_structures')
      .select('id, class_id, academic_session_id, monthly_tuition_fee, admission_fee, examination_fee, other_charges'),
    supabase
      .from('fee_categories')
      .select('id, name, code, fee_type, frequency, is_discountable, is_active, sort_order')
      .order('sort_order')
      .order('name'),
    supabase
      .from('class_fee_rates')
      .select('id, academic_session_id, class_id, fee_category_id, amount, is_enabled'),
    supabase
      .from('students')
      .select(`
        id, student_code, full_name, address, status, scholarship_name, discount_type, discount_value,
        enrollments(class_id, roll_number, academic_session_id, status, classes(name)),
        student_parents(parents(guardian_name, contact_number))
      `)
      .eq('status', 'Active')
      .order('student_code', { ascending: true }),
    supabase
      .from('fee_invoices')
      .select(
        'id, invoice_number, invoice_title, student_id, class_id, academic_session_id, billing_month_bs, billing_year_bs, due_date, created_at, tuition_amount, admission_amount, exam_amount, other_amount, custom_charge_label, custom_charge_amount, line_items, advance_applied, discount_amount, scholarship_label, total_amount, paid_amount, balance_amount, status, record_status, reconciliation_reason, reconciled_at, reconciled_by, remarks, students(student_code, full_name), classes(name)'
      )
      .order('created_at', { ascending: false }),
    supabase
      .from('fee_payments')
      .select(
        'id, receipt_number, invoice_id, payment_type, student_id, payment_date, created_at, amount_paid, advance_used, payment_method, reference_number, remarks, record_status, reconciled_from_payment_id, reconciled_by_payment_id, reconciliation_reason, reconciled_at, reconciled_by, students(student_code, full_name)'
      )
      .order('created_at', { ascending: false }),
    supabase
      .from('fee_payment_allocations')
      .select('id, payment_id, invoice_id, allocated_amount, advance_allocated'),
    supabase
      .from('financial_reconciliations')
      .select('id, entity_type, original_entity_id, replacement_entity_id, correction_type, reason, original_snapshot, corrected_snapshot, performed_by, created_at')
      .order('created_at', { ascending: false })
      .limit(100),
  ]);

  assertAllowedRole(auth.user!.role, [
    'Administrator',
    'Principal',
    'Accountant',
    'Receptionist',
  ]);

  const sessionList = (sessionsData || []) as AcademicSession[];
  const currentSession = sessionList.find((s) => s.is_current) || sessionList[0] || null;
  const currentSessionId = currentSession?.id || null;
  const sessionStructures = (structData || []).filter((s) =>
    currentSessionId ? s.academic_session_id === currentSessionId : true
  );

  const students: BillingStudent[] = (studentsData || []).map((s) => {
    const enrList = Array.isArray(s.enrollments)
      ? (s.enrollments as unknown as Array<{
          class_id: string;
          roll_number?: number | null;
          academic_session_id?: string;
          status?: string;
          classes?: { name?: string } | null;
        }>)
      : [];
    const enr =
      (currentSessionId
        ? enrList.find((e) => e.academic_session_id === currentSessionId && e.status === 'Enrolled') ||
          enrList.find((e) => e.academic_session_id === currentSessionId)
        : undefined) ||
      enrList.find((e) => e.status === 'Enrolled') ||
      enrList[0] ||
      null;
    const sp = Array.isArray(s.student_parents) ? s.student_parents[0] : null;
    const parent = sp?.parents as unknown as { guardian_name?: string; contact_number?: string } | null;
    return {
      id: s.id,
      student_code: s.student_code,
      full_name: s.full_name,
      address: s.address || '',
      class_id: enr?.class_id || null,
      class_name: enr?.classes?.name || 'Unassigned',
      roll_number: enr?.roll_number ?? null,
      guardian_name: parent?.guardian_name || '-',
      contact_number: parent?.contact_number || '-',
      scholarship_name: s.scholarship_name || null,
      discount_type: (s.discount_type || 'None') as DiscountType,
      discount_value: Number(s.discount_value || 0),
    };
  });

  const initialInvoices = (invData || []).map((i) => {
    const st = i.students as unknown as { student_code: string; full_name: string } | null;
    const cl = i.classes as unknown as { name: string } | null;
    return {
      id: i.id,
      invoice_number: i.invoice_number,
      invoice_title: i.invoice_title || null,
      student_id: i.student_id,
      student_name: st?.full_name || '',
      student_code: st?.student_code || '',
      class_id: i.class_id,
      class_name: cl?.name || '',
      academic_session_id: i.academic_session_id,
      billing_month_bs: i.billing_month_bs,
      billing_year_bs: i.billing_year_bs,
      due_date: i.due_date,
      created_at: i.created_at,
      tuition_amount: Number(i.tuition_amount),
      admission_amount: Number(i.admission_amount),
      exam_amount: Number(i.exam_amount),
      other_amount: Number(i.other_amount),
      custom_charge_label: i.custom_charge_label || null,
      custom_charge_amount: Number(i.custom_charge_amount || 0),
      line_items: Array.isArray(i.line_items) ? (i.line_items as InvoiceLineItem[]) : [],
      advance_applied: Number(i.advance_applied || 0),
      discount_amount: Number(i.discount_amount),
      scholarship_label: i.scholarship_label || null,
      total_amount: Number(i.total_amount),
      paid_amount: Number(i.paid_amount),
      balance_amount: Number(i.balance_amount),
      status: i.status,
      record_status: ((i as { record_status?: string }).record_status || 'Active') as InvoiceRecordStatus,
      reconciliation_reason: (i as { reconciliation_reason?: string | null }).reconciliation_reason || null,
      reconciled_at: (i as { reconciled_at?: string | null }).reconciled_at || null,
      reconciled_by: (i as { reconciled_by?: string | null }).reconciled_by || null,
      remarks: i.remarks || null,
    };
  });

  const invoiceById = new Map(initialInvoices.map((inv) => [inv.id, inv]));
  const allocsByPaymentId = new Map<
    string,
    Array<{
      invoice_id: string;
      invoice_number: string;
      invoice_title?: string | null;
      billing_month_bs?: number | null;
      billing_year_bs?: number | null;
      allocated_amount: number;
      advance_allocated: number;
      invoice_total?: number;
      invoice_balance_after?: number;
      tuition_amount?: number;
      admission_amount?: number;
      exam_amount?: number;
      other_amount?: number;
      custom_charge_label?: string | null;
      custom_charge_amount?: number;
      discount_amount?: number;
      scholarship_label?: string | null;
      line_items?: InvoiceLineItem[];
    }>
  >();

  for (const a of allocData || []) {
    const inv = invoiceById.get(a.invoice_id);
    const list = allocsByPaymentId.get(a.payment_id) || [];
    list.push({
      invoice_id: a.invoice_id,
      invoice_number: inv?.invoice_number || '-',
      invoice_title: inv?.invoice_title || null,
      billing_month_bs: inv?.billing_month_bs || null,
      billing_year_bs: inv?.billing_year_bs || null,
      allocated_amount: Number(a.allocated_amount || 0),
      advance_allocated: Number(a.advance_allocated || 0),
      invoice_total: inv?.total_amount,
      invoice_balance_after: inv?.balance_amount,
      tuition_amount: inv?.tuition_amount,
      admission_amount: inv?.admission_amount,
      exam_amount: inv?.exam_amount,
      other_amount: inv?.other_amount,
      custom_charge_label: inv?.custom_charge_label,
      custom_charge_amount: inv?.custom_charge_amount,
      discount_amount: inv?.discount_amount,
      scholarship_label: inv?.scholarship_label,
      line_items: inv?.line_items,
    });
    allocsByPaymentId.set(a.payment_id, list);
  }

  const initialPayments = (payData || []).map((p) => {
    const st = p.students as unknown as { student_code: string; full_name: string } | null;
    const inv = p.invoice_id ? invoiceById.get(p.invoice_id) || null : null;
    const paymentType = (p.payment_type === 'Advance' ? 'Advance' : 'Invoice') as 'Invoice' | 'Advance';
    const mappedAllocs =
      allocsByPaymentId.get(p.id) ||
      (paymentType === 'Invoice' && p.invoice_id
        ? [
            {
              invoice_id: p.invoice_id,
              invoice_number: inv?.invoice_number || '-',
              invoice_title: inv?.invoice_title || null,
              billing_month_bs: inv?.billing_month_bs || null,
              billing_year_bs: inv?.billing_year_bs || null,
              allocated_amount: Number(p.amount_paid),
              advance_allocated: 0,
              invoice_total: Number(inv?.total_amount || 0),
              invoice_balance_after: Number(inv?.balance_amount || 0),
              tuition_amount: inv?.tuition_amount,
              admission_amount: inv?.admission_amount,
              exam_amount: inv?.exam_amount,
              other_amount: inv?.other_amount,
              custom_charge_label: inv?.custom_charge_label,
              custom_charge_amount: inv?.custom_charge_amount,
              discount_amount: inv?.discount_amount,
              scholarship_label: inv?.scholarship_label,
              line_items: inv?.line_items,
            },
          ]
        : []);

    return {
      id: p.id,
      receipt_number: p.receipt_number,
      invoice_id: p.invoice_id || null,
      payment_type: paymentType,
      invoice_number:
        paymentType === 'Advance'
          ? 'ADVANCE'
          : mappedAllocs.length > 1
            ? `${mappedAllocs.length} Invoices`
            : inv?.invoice_number || '-',
      invoice_title: inv?.invoice_title || null,
      billing_month_bs: inv?.billing_month_bs || null,
      billing_year_bs: inv?.billing_year_bs || null,
      tuition_amount: Number(inv?.tuition_amount || 0),
      admission_amount: Number(inv?.admission_amount || 0),
      exam_amount: Number(inv?.exam_amount || 0),
      other_amount: Number(inv?.other_amount || 0),
      custom_charge_label: inv?.custom_charge_label || null,
      custom_charge_amount: Number(inv?.custom_charge_amount || 0),
      line_items: Array.isArray(inv?.line_items) ? inv!.line_items : [],
      invoice_advance_applied: Number(inv?.advance_applied || 0),
      advance_used: Number((p as { advance_used?: number }).advance_used || 0),
      discount_amount: Number(inv?.discount_amount || 0),
      scholarship_label: inv?.scholarship_label || null,
      invoice_total: Number(inv?.total_amount || 0),
      invoice_balance: Number(inv?.balance_amount || 0),
      allocations: mappedAllocs,
      student_id: p.student_id,
      student_name: st?.full_name || '',
      student_code: st?.student_code || '',
      payment_date: p.payment_date,
      created_at: p.created_at,
      amount_paid: Number(p.amount_paid),
      payment_method: p.payment_method,
      reference_number: p.reference_number,
      remarks: p.remarks,
      record_status: ((p as { record_status?: string }).record_status || 'Active') as FinancialRecordStatus,
      reconciled_from_payment_id: (p as { reconciled_from_payment_id?: string | null }).reconciled_from_payment_id || null,
      reconciled_by_payment_id: (p as { reconciled_by_payment_id?: string | null }).reconciled_by_payment_id || null,
      reconciliation_reason: (p as { reconciliation_reason?: string | null }).reconciliation_reason || null,
      reconciled_at: (p as { reconciled_at?: string | null }).reconciled_at || null,
      reconciled_by: (p as { reconciled_by?: string | null }).reconciled_by || null,
    };
  });

  const validTabs = ['ledger', 'generate', 'structures'] as const;
  const resolvedTab =
    params.action === 'generate'
      ? 'generate'
      : validTabs.includes(params.tab as (typeof validTabs)[number])
        ? (params.tab as (typeof validTabs)[number])
        : 'ledger';

  return (
    <FeesClient
      classes={(classesData || []) as SchoolClass[]}
      sessions={sessionList}
      currentSession={currentSession}
      initialStructures={sessionStructures as FeeStructure[]}
      initialCategories={(categoriesData || []) as FeeCategory[]}
      initialRates={(ratesData || []) as ClassFeeRate[]}
      students={students}
      initialInvoices={initialInvoices}
      initialPayments={initialPayments}
      initialReconciliations={(recData || []) as FinancialReconciliation[]}
      settings={auth.settings}
      userId={auth.user!.id}
      userRole={auth.user!.role}
      initialTab={resolvedTab}
      initialStudentId={params.studentId || ''}
      initialGenMode={params.mode === 'single' ? 'single' : 'bulk'}
      initialAction={params.action || ''}
    />
  );
}
