import { requireRole } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { AppShell } from '@/components/layout/app-shell';
import { ReportsClient } from '@/components/reports/reports-client';
import type { AcademicSession, DiscountType, SchoolClass } from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function ReportsPage() {
  const { user, schoolName, schoolLogoUrl, currency } = await requireRole();
  const supabase = await createClient();

  const [
    { data: classesData },
    { data: sessionsData },
    { data: studentsData },
    { data: invData },
    { data: payData },
  ] = await Promise.all([
    supabase.from('classes').select('*').order('sort_order'),
    supabase.from('academic_sessions').select('*').order('start_date', { ascending: false }),
    supabase
      .from('students')
      .select('id, student_code, full_name, admission_date_ad, status, scholarship_name, discount_type, discount_value, enrollments(class_id, academic_session_id, classes(name), academic_sessions(name))')
      .order('student_code'),
    supabase.from('fee_invoices').select('*, students(full_name), classes(name)').order('created_at', { ascending: false }),
    supabase.from('fee_payments').select('*, students(full_name)').order('payment_date', { ascending: false }),
  ]);

  const students = (studentsData || []).map((s) => {
    const enr = Array.isArray(s.enrollments) ? s.enrollments[0] : null;
    return {
      id: s.id,
      student_code: s.student_code,
      full_name: s.full_name,
      admission_date_ad: s.admission_date_ad,
      status: s.status,
      scholarship_name: s.scholarship_name || null,
      discount_type: (s.discount_type || 'None') as DiscountType,
      discount_value: Number(s.discount_value || 0),
      class_id: enr?.class_id || null,
      class_name: (enr?.classes as unknown as { name: string } | null)?.name || 'Unassigned',
      session_id: enr?.academic_session_id || null,
      session_name: (enr?.academic_sessions as unknown as { name: string } | null)?.name || '',
    };
  });

  const invoices = (invData || []).map((i) => ({
    id: i.id,
    invoice_number: i.invoice_number,
    student_id: i.student_id,
    student_name: (i.students as unknown as { full_name: string } | null)?.full_name || '',
    class_id: i.class_id,
    class_name: (i.classes as unknown as { name: string } | null)?.name || '',
    billing_year_bs: i.billing_year_bs,
    billing_month_bs: i.billing_month_bs,
    discount_amount: Number(i.discount_amount),
    scholarship_label: i.scholarship_label || null,
    total_amount: Number(i.total_amount),
    paid_amount: Number(i.paid_amount),
    balance_amount: Number(i.balance_amount),
    status: i.status,
  }));

  const payments = (payData || []).map((p) => ({
    id: p.id,
    receipt_number: p.receipt_number,
    student_id: p.student_id,
    student_name: (p.students as unknown as { full_name: string } | null)?.full_name || '',
    payment_date: p.payment_date,
    amount_paid: Number(p.amount_paid),
    payment_method: p.payment_method,
    payment_type: (p.payment_type === 'Advance' ? 'Advance' : 'Invoice') as 'Invoice' | 'Advance',
  }));

  return (
    <AppShell user={user!} schoolName={schoolName} schoolLogoUrl={schoolLogoUrl}>
      <ReportsClient
        classes={(classesData || []) as SchoolClass[]}
        sessions={(sessionsData || []) as AcademicSession[]}
        currency={currency}
        schoolName={schoolName}
        schoolLogoUrl={schoolLogoUrl}
        students={students}
        invoices={invoices}
        payments={payments}
      />
    </AppShell>
  );
}
