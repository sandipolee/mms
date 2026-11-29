import { requireRole } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { AppShell } from '@/components/layout/app-shell';
import { DashboardClient } from '@/components/dashboard/dashboard-client';
import { getTodayBS, getBSMonthName, adToBs } from '@/lib/nepali-date';
import type { DiscountType } from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const { user, schoolName, currency } = await requireRole();
  const supabase = await createClient();
  const todayBs = getTodayBS();

  const [
    { data: students },
    { data: classes },
    { data: enrollments },
    { data: invoices },
    { data: payments },
  ] = await Promise.all([
    supabase
      .from('students')
      .select('id, student_code, full_name, status, admission_date_ad, scholarship_name, discount_type, discount_value')
      .order('created_at', { ascending: false }),
    supabase
      .from('classes')
      .select('id, name, short_code, capacity, sort_order')
      .order('sort_order', { ascending: true }),
    supabase.from('enrollments').select('id, class_id, status').eq('status', 'Enrolled'),
    supabase.from('fee_invoices').select('balance_amount, discount_amount, status'),
    supabase
      .from('fee_payments')
      .select('id, student_id, receipt_number, amount_paid, payment_date, payment_method, students(full_name)')
      .order('payment_date', { ascending: false })
      .limit(50),
  ]);

  const studentList = students || [];
  const activeStudents = studentList.filter((s) => s.status === 'Active').length;
  const scholarshipStudentsCount = studentList.filter(
    (s) => s.status === 'Active' && s.discount_type !== 'None' && Number(s.discount_value || 0) > 0
  ).length;

  const classList = classes || [];
  const enrollmentList = enrollments || [];
  const invoiceList = invoices || [];

  const outstandingFees = invoiceList.reduce((sum, i) => sum + Number(i.balance_amount || 0), 0);
  const totalDiscountsGranted = invoiceList.reduce((sum, i) => sum + Number(i.discount_amount || 0), 0);
  const pendingInvoicesCount = invoiceList.filter((i) => Number(i.balance_amount || 0) > 0).length;

  let monthlyFeeCollection = 0;
  const monthMap = new Map<string, number>();

  for (const p of payments || []) {
    const bs = adToBs(p.payment_date);
    const key = `${getBSMonthName(bs.month).slice(0, 3)} ${bs.year}`;
    monthMap.set(key, (monthMap.get(key) || 0) + Number(p.amount_paid || 0));
    if (bs.year === todayBs.year && bs.month === todayBs.month) {
      monthlyFeeCollection += Number(p.amount_paid || 0);
    }
  }

  const enrollmentByClass = classList.map((c) => ({
    name: c.short_code || c.name,
    students: enrollmentList.filter((e) => e.class_id === c.id).length,
    capacity: c.capacity,
  }));

  const monthlyCollectionChart = Array.from(monthMap.entries())
    .map(([month, amount]) => ({ month, amount }))
    .reverse();

  const recentPayments = (payments || []).slice(0, 5).map((p) => {
    const st = p.students as unknown as { full_name?: string } | null;
    return {
      id: p.id,
      student_id: p.student_id,
      receipt_number: p.receipt_number,
      amount_paid: Number(p.amount_paid),
      payment_date: p.payment_date,
      payment_method: p.payment_method,
      student_name: st?.full_name || 'Student',
    };
  });

  const recentStudents = studentList.slice(0, 5).map((s) => ({
    id: s.id,
    student_code: s.student_code,
    full_name: s.full_name,
    status: s.status,
    admission_date_ad: s.admission_date_ad,
    scholarship_name: s.scholarship_name,
    discount_type: (s.discount_type || 'None') as DiscountType,
    discount_value: Number(s.discount_value || 0),
  }));

  return (
    <AppShell user={user!} schoolName={schoolName}>
      <DashboardClient
        currency={currency}
        stats={{
          totalStudents: studentList.length,
          activeStudents,
          totalClasses: classList.length,
          monthlyFeeCollection,
          outstandingFees,
          pendingInvoicesCount,
          scholarshipStudentsCount,
          totalDiscountsGranted,
          currentBsMonthLabel: `${getBSMonthName(todayBs.month)} ${todayBs.year}`,
        }}
        enrollmentByClass={enrollmentByClass}
        monthlyCollectionChart={monthlyCollectionChart}
        recentStudents={recentStudents}
        recentPayments={recentPayments}
      />
    </AppShell>
  );
}
