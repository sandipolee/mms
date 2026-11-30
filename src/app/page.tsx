import { requireRole } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { AppShell } from '@/components/layout/app-shell';
import { DashboardClient, type ActivityItem } from '@/components/dashboard/dashboard-client';
import { getTodayBS, getBSMonthName, adToBs } from '@/lib/nepali-date';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const { user, schoolName, schoolLogoUrl, currency } = await requireRole();
  const supabase = await createClient();
  const todayBs = getTodayBS();

  const [
    { data: students },
    { data: classes },
    { data: sessions },
    { data: invoices },
    { data: payments },
  ] = await Promise.all([
    supabase
      .from('students')
      .select('id, student_code, full_name, status, admission_date_ad, created_at, scholarship_name, discount_type, discount_value')
      .order('created_at', { ascending: false }),
    supabase
      .from('classes')
      .select('id, name, short_code, capacity, sort_order')
      .order('sort_order', { ascending: true }),
    supabase
      .from('academic_sessions')
      .select('id, name, is_current')
      .order('start_date', { ascending: false }),
    supabase
      .from('fee_invoices')
      .select('id, invoice_title, billing_month_bs, billing_year_bs, total_amount, balance_amount, discount_amount, status, created_at')
      .order('created_at', { ascending: false }),
    supabase
      .from('fee_payments')
      .select('id, student_id, receipt_number, payment_type, amount_paid, payment_date, payment_method, created_at, students(full_name)')
      .order('created_at', { ascending: false }),
  ]);

  const studentList = students || [];
  const classList = classes || [];
  const sessionList = sessions || [];
  const invoiceList = invoices || [];
  const paymentList = payments || [];

  const currentSession = sessionList.find((s) => s.is_current) || sessionList[0] || null;
  const activeStudents = studentList.filter((s) => s.status === 'Active').length;
  const scholarshipStudentsCount = studentList.filter(
    (s) => s.status === 'Active' && s.discount_type !== 'None' && Number(s.discount_value || 0) > 0
  ).length;

  const totalFeesBilled = invoiceList.reduce((sum, i) => sum + Number(i.total_amount || 0), 0);
  const totalFeesCollected = paymentList.reduce((sum, p) => sum + Number(p.amount_paid || 0), 0);
  const outstandingFees = invoiceList.reduce((sum, i) => sum + Number(i.balance_amount || 0), 0);
  const totalDiscountsGranted = invoiceList.reduce((sum, i) => sum + Number(i.discount_amount || 0), 0);
  const pendingInvoicesCount = invoiceList.filter((i) => Number(i.balance_amount || 0) > 0).length;

  // Dual-bar chart by BS month: Target (Billed) vs Collected
  const monthBuckets = new Map<string, { sortKey: number; month: string; target: number; collected: number }>();

  // Seed 6 recent BS months ending at todayBs so chart always looks rich and structured
  for (let offset = 5; offset >= 0; offset--) {
    let m = todayBs.month - offset;
    let y = todayBs.year;
    while (m <= 0) {
      m += 12;
      y -= 1;
    }
    const key = `${y}-${String(m).padStart(2, '0')}`;
    monthBuckets.set(key, {
      sortKey: y * 100 + m,
      month: getBSMonthName(m),
      target: 0,
      collected: 0,
    });
  }

  for (const inv of invoiceList) {
    const y = Number(inv.billing_year_bs || todayBs.year);
    const m = Number(inv.billing_month_bs || todayBs.month);
    const key = `${y}-${String(m).padStart(2, '0')}`;
    const cur = monthBuckets.get(key) || {
      sortKey: y * 100 + m,
      month: getBSMonthName(m),
      target: 0,
      collected: 0,
    };
    cur.target += Number(inv.total_amount || 0);
    monthBuckets.set(key, cur);
  }

  let monthlyFeeCollection = 0;
  for (const p of paymentList) {
    const bs = adToBs(p.payment_date);
    const amt = Number(p.amount_paid || 0);
    if (bs.year === todayBs.year && bs.month === todayBs.month) {
      monthlyFeeCollection += amt;
    }
    const key = `${bs.year}-${String(bs.month).padStart(2, '0')}`;
    const cur = monthBuckets.get(key) || {
      sortKey: bs.year * 100 + bs.month,
      month: getBSMonthName(bs.month),
      target: 0,
      collected: 0,
    };
    cur.collected += amt;
    monthBuckets.set(key, cur);
  }

  const feeCollectionChart = Array.from(monthBuckets.values())
    .sort((a, b) => a.sortKey - b.sortKey)
    .slice(-6)
    .map(({ month, target, collected }) => ({ month, target, collected }));

  // Build unified Recent Activities timeline
  const activities: ActivityItem[] = [];

  for (const p of paymentList.slice(0, 6)) {
    const st = p.students as unknown as { full_name?: string } | null;
    const isAdv = p.payment_type === 'Advance';
    activities.push({
      id: `pay-${p.id}`,
      sortIso: p.created_at || p.payment_date,
      dateBs: `${adToBs(p.payment_date).readable} BS`,
      type: 'payment',
      title: isAdv
        ? `Advance received from ${st?.full_name || 'Student'}`
        : `Fee received from ${st?.full_name || 'Student'}`,
      subtitle: `${currency} ${Number(p.amount_paid).toLocaleString('en-IN')} • ${p.payment_method}`,
      href: `/fees?tab=ledger&studentId=${p.student_id}`,
    });
  }

  if (invoiceList.length > 0) {
    const latestInv = invoiceList[0];
    const batchCount = invoiceList.filter(
      (i) => i.billing_year_bs === latestInv.billing_year_bs && i.billing_month_bs === latestInv.billing_month_bs
    ).length;
    activities.push({
      id: `inv-batch-${latestInv.id}`,
      sortIso: latestInv.created_at,
      dateBs: `${adToBs(latestInv.created_at.slice(0, 10)).readable} BS`,
      type: 'invoice',
      title: `Bills generated for ${getBSMonthName(latestInv.billing_month_bs)} ${latestInv.billing_year_bs} BS`,
      subtitle: `${batchCount} invoice${batchCount === 1 ? '' : 's'} active`,
      href: '/reports?section=invoice_register',
    });
  }

  for (const s of studentList.slice(0, 5)) {
    const hasScholarship = s.discount_type !== 'None' && Number(s.discount_value || 0) > 0;
    activities.push({
      id: `stu-${s.id}`,
      sortIso: s.created_at || s.admission_date_ad,
      dateBs: `${adToBs(s.admission_date_ad).readable} BS`,
      type: hasScholarship ? 'scholarship' : 'student',
      title: hasScholarship
        ? `Scholarship assigned: ${s.full_name}`
        : `New student registered: ${s.full_name}`,
      subtitle: hasScholarship
        ? `${s.scholarship_name || 'Discount'} (${s.discount_type === 'Percentage' ? `${s.discount_value}%` : `${currency} ${s.discount_value}`})`
        : `ID ${s.student_code}`,
      href: '/students',
    });
  }

  activities.sort((a, b) => b.sortIso.localeCompare(a.sortIso));

  return (
    <AppShell user={user!} schoolName={schoolName} schoolLogoUrl={schoolLogoUrl}>
      <DashboardClient
        currency={currency}
        userFirstName={user!.role === 'Administrator' ? 'Admin' : user!.full_name.split(' ')[0]}
        sessions={sessionList}
        currentSessionName={currentSession?.name || `${todayBs.year} BS`}
        stats={{
          totalStudents: studentList.length,
          activeStudents,
          totalClasses: classList.length,
          totalFeesBilled,
          totalFeesCollected,
          monthlyFeeCollection,
          outstandingFees,
          pendingInvoicesCount,
          scholarshipStudentsCount,
          totalDiscountsGranted,
          currentBsMonthLabel: `${getBSMonthName(todayBs.month)} ${todayBs.year}`,
        }}
        feeCollectionChart={feeCollectionChart}
        recentActivities={activities.slice(0, 6)}
      />
    </AppShell>
  );
}
