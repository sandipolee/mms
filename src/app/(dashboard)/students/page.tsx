import { getAuthContext, requireVerifiedUser } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { StudentsClient, type EnrichedStudent } from '@/components/students/students-client';
import type { AcademicSession, DiscountType, SchoolClass } from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function StudentsPage({
  searchParams,
}: {
  searchParams: Promise<{ action?: string; studentId?: string }>;
}) {
  await requireVerifiedUser();
  const params = await searchParams;
  const supabase = await createClient();

  const [auth, { data: studentsData }, { data: classesData }, { data: sessionsData }] =
    await Promise.all([
      getAuthContext(),
      supabase
        .from('students')
        .select(`
          id, student_code, full_name, photo_url, dob_ad, gender, address, admission_date_ad, previous_school, status, scholarship_name, discount_type, discount_value, notes,
          enrollments(id, class_id, academic_session_id, roll_number, status, classes(name), academic_sessions(name, is_current, start_date)),
          student_parents(parent_id, parents(id, father_name, mother_name, guardian_name, contact_number, email, occupation, address)),
          fee_invoices(id, invoice_number, invoice_title, billing_month_bs, billing_year_bs, due_date, total_amount, paid_amount, balance_amount, discount_amount, status, record_status, created_at),
          fee_payments(id, receipt_number, payment_type, payment_date, amount_paid, payment_method, record_status, created_at)
        `)
        .order('student_code', { ascending: true }),
      supabase
        .from('classes')
        .select('id, name, short_code, sort_order, capacity, class_teacher_id, description')
        .order('sort_order', { ascending: true }),
      supabase
        .from('academic_sessions')
        .select('id, name, start_date, end_date, is_current, is_archived, created_at, updated_at')
        .order('start_date', { ascending: false }),
    ]);

  const { user, schoolName, currency } = auth;
  const sessionList = (sessionsData || []) as AcademicSession[];
  const currentSessionId = sessionList.find((s) => s.is_current)?.id || sessionList[0]?.id || null;

  const unwrapOne = <T,>(val: T | T[] | null | undefined): T | null =>
    Array.isArray(val) ? val[0] ?? null : val ?? null;

  const initialStudents: EnrichedStudent[] = (studentsData || []).map((row) => {
    const allEnrollments = Array.isArray(row.enrollments) ? row.enrollments : [];
    const enr =
      allEnrollments.find((e) => e.academic_session_id === currentSessionId) ||
      allEnrollments.find((e) => e.status === 'Enrolled') ||
      allEnrollments[0] ||
      null;
    const enrClass = unwrapOne(enr?.classes as { name?: string } | { name?: string }[] | null);
    const enrSession = unwrapOne(
      enr?.academic_sessions as { name?: string } | { name?: string }[] | null
    );
    const sp = Array.isArray(row.student_parents) ? row.student_parents[0] : null;
    const parent = unwrapOne(
      sp?.parents as unknown as
        | {
            id?: string;
            father_name?: string | null;
            mother_name?: string | null;
            guardian_name?: string;
            contact_number?: string;
            email?: string | null;
            occupation?: string | null;
            address?: string | null;
          }
        | Array<Record<string, unknown>>
        | null
    ) as {
      id?: string;
      father_name?: string | null;
      mother_name?: string | null;
      guardian_name?: string;
      contact_number?: string;
      email?: string | null;
      occupation?: string | null;
      address?: string | null;
    } | null;

    const activeInvoices = Array.isArray(row.fee_invoices)
      ? (row.fee_invoices as Array<{
          id: string;
          invoice_number?: string;
          invoice_title: string | null;
          billing_month_bs: number;
          billing_year_bs: number;
          due_date?: string;
          total_amount: number;
          paid_amount?: number;
          balance_amount: number;
          discount_amount?: number;
          status: string;
          record_status?: string;
          created_at: string;
        }>)
          .filter((inv) => inv.record_status !== 'Voided')
          .slice()
          .sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''))
      : [];

    const activePayments = Array.isArray(row.fee_payments)
      ? (row.fee_payments as Array<{
          id: string;
          receipt_number: string;
          payment_type: string;
          payment_date: string;
          amount_paid: number;
          payment_method: string;
          record_status?: string;
          created_at: string;
        }>)
          .filter((p) => (p.record_status || 'Active') === 'Active')
          .slice()
          .sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''))
      : [];

    const totalBilled = activeInvoices.reduce((s, i) => s + Number(i.total_amount || 0), 0);
    const totalPaid = activePayments.reduce((s, p) => s + Number(p.amount_paid || 0), 0);
    const totalOutstanding = activeInvoices.reduce((s, i) => s + Number(i.balance_amount || 0), 0);

    return {
      id: row.id,
      student_code: row.student_code,
      full_name: row.full_name,
      photo_url: row.photo_url,
      dob_ad: row.dob_ad,
      gender: row.gender,
      address: row.address,
      admission_date_ad: row.admission_date_ad,
      previous_school: row.previous_school,
      status: row.status,
      scholarship_name: row.scholarship_name || null,
      discount_type: (row.discount_type || 'None') as DiscountType,
      discount_value: Number(row.discount_value || 0),
      notes: row.notes,
      enrollment_id: enr?.id || null,
      class_id: enr?.class_id || null,
      class_name: enrClass?.name || 'Unassigned',
      academic_session_id: enr?.academic_session_id || null,
      session_name: enrSession?.name || '',
      roll_number: enr?.roll_number || null,
      parent_id: parent?.id || null,
      father_name: parent?.father_name || null,
      mother_name: parent?.mother_name || null,
      guardian_name: parent?.guardian_name || '',
      contact_number: parent?.contact_number || '',
      parent_email: parent?.email || null,
      occupation: parent?.occupation || null,
      parent_address: parent?.address || null,
      recent_fees: activeInvoices.slice(0, 8).map((i) => ({
        id: i.id,
        invoice_number: i.invoice_number || null,
        title: i.invoice_title,
        billing_month_bs: i.billing_month_bs,
        billing_year_bs: i.billing_year_bs,
        due_date: i.due_date || null,
        total_amount: Number(i.total_amount || 0),
        paid_amount: Number(i.paid_amount || 0),
        balance_amount: Number(i.balance_amount || 0),
        status: i.status,
      })),
      recent_payments: activePayments.slice(0, 8).map((p) => ({
        id: p.id,
        receipt_number: p.receipt_number,
        payment_type: p.payment_type,
        payment_date: p.payment_date,
        amount_paid: Number(p.amount_paid || 0),
        payment_method: p.payment_method,
      })),
      fee_summary: {
        total_billed: totalBilled,
        total_paid: totalPaid,
        total_outstanding: totalOutstanding,
        invoice_count: activeInvoices.length,
        payment_count: activePayments.length,
      },
    };
  });

  return (
    <StudentsClient
      initialStudents={initialStudents}
      classes={(classesData || []) as SchoolClass[]}
      sessions={sessionList}
      userRole={user!.role}
      schoolName={schoolName}
      currency={currency}
      initialAction={params.action || ''}
      initialStudentId={params.studentId || ''}
    />
  );
}
