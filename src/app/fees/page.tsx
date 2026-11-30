import { redirect } from 'next/navigation';
import { requireRole } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { AppShell } from '@/components/layout/app-shell';
import { FeesClient, type BillingStudent } from '@/components/fees/fees-client';
import type {
  AcademicSession,
  ClassFeeRate,
  DiscountType,
  FeeCategory,
  FeeStructure,
  InvoiceLineItem,
  SchoolClass,
  SchoolSettings,
} from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function FeesPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; studentId?: string; action?: string; mode?: string }>;
}) {
  const { user, schoolName, schoolLogoUrl } = await requireRole([
    'Administrator',
    'Principal',
    'Accountant',
    'Receptionist',
  ]);
  const params = await searchParams;
  if (params.tab === 'invoices') {
    redirect('/reports?section=invoice_register');
  }
  if (params.tab === 'payments') {
    redirect('/reports?section=receipt_register');
  }
  const supabase = await createClient();

  const [
    { data: classesData },
    { data: sessionsData },
    { data: structData },
    { data: categoriesData },
    { data: ratesData },
    { data: studentsData },
    { data: invData },
    { data: payData },
    { data: allocData },
    { data: settingsData },
  ] = await Promise.all([
    supabase.from('classes').select('*').order('sort_order'),
    supabase.from('academic_sessions').select('*').order('start_date', { ascending: false }),
    supabase.from('fee_structures').select('*'),
    supabase.from('fee_categories').select('*').order('sort_order').order('name'),
    supabase.from('class_fee_rates').select('*'),
    supabase
      .from('students')
      .select(`
        id, student_code, full_name, status, scholarship_name, discount_type, discount_value,
        enrollments(class_id, roll_number, academic_session_id, status, classes(name)),
        student_parents(parents(guardian_name, contact_number))
      `)
      .eq('status', 'Active')
      .order('student_code', { ascending: true }),
    supabase
      .from('fee_invoices')
      .select('*, students(student_code, full_name), classes(name)')
      .order('created_at', { ascending: false }),
    supabase
      .from('fee_payments')
      .select(
        '*, students(student_code, full_name), fee_invoices(invoice_number, invoice_title, billing_month_bs, billing_year_bs, total_amount, discount_amount, scholarship_label, tuition_amount, admission_amount, exam_amount, other_amount, custom_charge_label, custom_charge_amount, line_items, advance_applied, balance_amount)'
      )
      .order('created_at', { ascending: false }),
    supabase
      .from('fee_payment_allocations')
      .select('id, payment_id, invoice_id, allocated_amount, advance_allocated'),
    supabase.from('school_settings').select('*').limit(1).maybeSingle(),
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
    });
    allocsByPaymentId.set(a.payment_id, list);
  }

  const initialPayments = (payData || []).map((p) => {
    const st = p.students as unknown as { student_code: string; full_name: string } | null;
    const inv = p.fee_invoices as unknown as {
      invoice_number?: string;
      invoice_title?: string | null;
      billing_month_bs?: number;
      billing_year_bs?: number;
      total_amount?: number;
      discount_amount?: number;
      scholarship_label?: string | null;
      tuition_amount?: number;
      admission_amount?: number;
      exam_amount?: number;
      other_amount?: number;
      custom_charge_label?: string | null;
      custom_charge_amount?: number;
      line_items?: InvoiceLineItem[];
      advance_applied?: number;
      balance_amount?: number;
    } | null;
    const paymentType = (p.payment_type === 'Advance' ? 'Advance' : 'Invoice') as 'Invoice' | 'Advance';
    const mappedAllocs = allocsByPaymentId.get(p.id) || (
      paymentType === 'Invoice' && p.invoice_id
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
            },
          ]
        : []
    );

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
    <AppShell user={user!} schoolName={schoolName} schoolLogoUrl={schoolLogoUrl}>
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
        settings={(settingsData as SchoolSettings) || null}
        userId={user!.id}
        userRole={user!.role}
        initialTab={resolvedTab}
        initialStudentId={params.studentId || ''}
        initialGenMode={params.mode === 'single' ? 'single' : 'bulk'}
        initialAction={params.action || ''}
      />
    </AppShell>
  );
}
