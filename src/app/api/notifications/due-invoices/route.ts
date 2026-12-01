import { NextResponse } from 'next/server';
import { getAuthContext } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';

const BILLING_ROLES = new Set(['Administrator', 'Principal', 'Accountant', 'Receptionist']);

function addDaysIso(baseIso: string, days: number): string {
  const d = new Date(`${baseIso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function diffDaysIso(fromIso: string, toIso: string): number {
  const a = new Date(`${fromIso}T00:00:00Z`).getTime();
  const b = new Date(`${toIso}T00:00:00Z`).getTime();
  return Math.round((b - a) / 86400000);
}

export async function GET() {
  try {
    const auth = await getAuthContext();
    if (!auth.user) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }
    if (!auth.user.is_active || !BILLING_ROLES.has(auth.user.role)) {
      return NextResponse.json({ overdue: [], upcoming: [] });
    }

    const todayAd = new Date().toISOString().slice(0, 10);
    const horizonAd = addDaysIso(todayAd, 7);

    const supabase = await createClient();
    const { data, error } = await supabase
      .from('fee_invoices')
      .select(
        'id, student_id, invoice_number, invoice_title, billing_month_bs, billing_year_bs, due_date, balance_amount, status, record_status, students(id, full_name, student_code), classes(name)'
      )
      .neq('record_status', 'Voided')
      .gt('balance_amount', 0)
      .lte('due_date', horizonAd)
      .order('due_date', { ascending: true })
      .limit(100);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const overdue: Array<{
      id: string;
      student_id: string;
      student_name: string;
      student_code: string;
      class_name: string;
      invoice_title: string | null;
      billing_month_bs: number;
      billing_year_bs: number;
      due_date: string;
      balance_amount: number;
      days_overdue: number;
    }> = [];

    const upcoming: Array<{
      id: string;
      student_id: string;
      student_name: string;
      student_code: string;
      class_name: string;
      invoice_title: string | null;
      billing_month_bs: number;
      billing_year_bs: number;
      due_date: string;
      balance_amount: number;
      days_until_due: number;
    }> = [];

    for (const row of data || []) {
      const stu = (Array.isArray(row.students) ? row.students[0] : row.students) as {
        id?: string;
        full_name?: string;
        student_code?: string;
      } | null;
      const cls = (Array.isArray(row.classes) ? row.classes[0] : row.classes) as {
        name?: string;
      } | null;

      const item = {
        id: row.id,
        student_id: row.student_id,
        student_name: stu?.full_name || 'Student',
        student_code: stu?.student_code || '',
        class_name: cls?.name || 'Class',
        invoice_title: row.invoice_title,
        billing_month_bs: row.billing_month_bs,
        billing_year_bs: row.billing_year_bs,
        due_date: row.due_date,
        balance_amount: Number(row.balance_amount || 0),
      };

      if (row.due_date < todayAd) {
        overdue.push({
          ...item,
          days_overdue: Math.max(1, diffDaysIso(row.due_date, todayAd)),
        });
      } else {
        upcoming.push({
          ...item,
          days_until_due: Math.max(0, diffDaysIso(todayAd, row.due_date)),
        });
      }
    }

    overdue.sort((a, b) => b.days_overdue - a.days_overdue || b.balance_amount - a.balance_amount);
    upcoming.sort((a, b) => a.days_until_due - b.days_until_due || b.balance_amount - a.balance_amount);

    return NextResponse.json({ overdue, upcoming });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load due notifications' },
      { status: 500 }
    );
  }
}
