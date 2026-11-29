import { requireRole } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { AppShell } from '@/components/layout/app-shell';
import { DashboardClient } from '@/components/dashboard/dashboard-client';
import { getTodayAD, getTodayBS, getBSMonthName, adToBs } from '@/lib/nepali-date';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const { user, schoolName, currency } = await requireRole();
  const supabase = await createClient();
  const todayAd = getTodayAD();
  const todayBs = getTodayBS();

  const [
    { data: students },
    { data: classes },
    { data: enrollments },
    { data: todayAtt },
    { data: invoices },
    { data: payments },
    { data: exams },
  ] = await Promise.all([
    supabase.from('students').select('id, student_code, full_name, status, admission_date_ad').order('created_at', { ascending: false }),
    supabase.from('classes').select('id, name, short_code, capacity, sort_order').order('sort_order', { ascending: true }),
    supabase.from('enrollments').select('id, class_id, status').eq('status', 'Enrolled'),
    supabase.from('attendance').select('status').eq('attendance_date', todayAd),
    supabase.from('fee_invoices').select('balance_amount, status'),
    supabase.from('fee_payments').select('id, receipt_number, amount_paid, payment_date, payment_method, students(full_name)').order('payment_date', { ascending: false }).limit(50),
    supabase.from('examinations').select('id, name, start_date, classes(name)').gte('start_date', todayAd).order('start_date', { ascending: true }).limit(5),
  ]);

  const studentList = students || [];
  const activeStudents = studentList.filter((s) => s.status === 'Active').length;
  const classList = classes || [];
  const enrollmentList = enrollments || [];

  const attSummary = { present: 0, absent: 0, late: 0, leave: 0, total: (todayAtt || []).length };
  for (const a of todayAtt || []) {
    if (a.status === 'Present') attSummary.present++;
    else if (a.status === 'Absent') attSummary.absent++;
    else if (a.status === 'Late') attSummary.late++;
    else if (a.status === 'Leave') attSummary.leave++;
  }

  const outstandingFees = (invoices || []).reduce((sum, i) => sum + Number(i.balance_amount || 0), 0);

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
      receipt_number: p.receipt_number,
      amount_paid: Number(p.amount_paid),
      payment_date: p.payment_date,
      payment_method: p.payment_method,
      student_name: st?.full_name || 'Student',
    };
  });

  const upcomingExams = (exams || []).map((ex) => {
    const cl = ex.classes as unknown as { name?: string } | null;
    return {
      id: ex.id,
      name: ex.name,
      start_date: ex.start_date,
      class_name: cl?.name || '',
    };
  });

  return (
    <AppShell user={user!} schoolName={schoolName}>
      <DashboardClient
        currency={currency}
        stats={{
          totalStudents: studentList.length,
          activeStudents,
          totalClasses: classList.length,
          todayAttendance: attSummary,
          monthlyFeeCollection,
          outstandingFees,
          currentBsMonthLabel: `${getBSMonthName(todayBs.month)} ${todayBs.year}`,
        }}
        enrollmentByClass={enrollmentByClass}
        monthlyCollectionChart={monthlyCollectionChart}
        recentStudents={studentList.slice(0, 5)}
        recentPayments={recentPayments}
        upcomingExams={upcomingExams}
      />
    </AppShell>
  );
}
