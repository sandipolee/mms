import { getAuthContext, requireVerifiedUser } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { StudentsClient, type EnrichedStudent } from '@/components/students/students-client';
import type { AcademicSession, DiscountType, SchoolClass } from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function StudentsPage({
  searchParams,
}: {
  searchParams: Promise<{ action?: string }>;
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
          enrollments(id, class_id, academic_session_id, roll_number, classes(name), academic_sessions(name)),
          student_parents(parent_id, parents(id, father_name, mother_name, guardian_name, contact_number, email, occupation, address)),
          fee_invoices(id, invoice_title, billing_month_bs, billing_year_bs, total_amount, balance_amount, status, record_status, created_at)
        `)
        .order('student_code', { ascending: true }),
      supabase
        .from('classes')
        .select('id, name, short_code, sort_order, capacity, class_teacher_id, description')
        .order('sort_order', { ascending: true }),
      supabase
        .from('academic_sessions')
        .select('id, name, start_date, end_date, is_current, created_at, updated_at')
        .order('start_date', { ascending: false }),
    ]);

  const { user, schoolName, currency } = auth;

  const unwrapOne = <T,>(val: T | T[] | null | undefined): T | null =>
    Array.isArray(val) ? val[0] ?? null : val ?? null;

  const initialStudents: EnrichedStudent[] = (studentsData || []).map((row) => {
    const enr = Array.isArray(row.enrollments) ? row.enrollments[0] : null;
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
    const invs = Array.isArray(row.fee_invoices)
      ? (row.fee_invoices as Array<{
          id: string;
          invoice_title: string | null;
          billing_month_bs: number;
          billing_year_bs: number;
          total_amount: number;
          balance_amount: number;
          status: string;
          record_status?: string;
          created_at: string;
        }>)
          .filter((inv) => inv.record_status !== 'Voided')
          .slice()
          .sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''))
          .slice(0, 4)
      : [];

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
      recent_fees: invs.map((i) => ({
        id: i.id,
        title: i.invoice_title,
        billing_month_bs: i.billing_month_bs,
        billing_year_bs: i.billing_year_bs,
        total_amount: Number(i.total_amount || 0),
        balance_amount: Number(i.balance_amount || 0),
        status: i.status,
      })),
    };
  });

  return (
    <StudentsClient
      initialStudents={initialStudents}
      classes={(classesData || []) as SchoolClass[]}
      sessions={(sessionsData || []) as AcademicSession[]}
      userRole={user!.role}
      schoolName={schoolName}
      currency={currency}
      initialAction={params.action || ''}
    />
  );
}
