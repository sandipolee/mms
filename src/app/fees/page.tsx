import { requireRole } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { AppShell } from '@/components/layout/app-shell';
import { FeesClient } from '@/components/fees/fees-client';
import type { AcademicSession, FeeStructure, SchoolClass, SchoolSettings } from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function FeesPage() {
  const { user, schoolName } = await requireRole(['Administrator', 'Accountant']);
  const supabase = await createClient();

  const [{ data: classesData }, { data: sessionData }, { data: structData }, { data: invData }, { data: payData }, { data: settingsData }] =
    await Promise.all([
      supabase.from('classes').select('*').order('sort_order'),
      supabase.from('academic_sessions').select('*').eq('is_current', true).maybeSingle(),
      supabase.from('fee_structures').select('*'),
      supabase.from('fee_invoices').select('*, students(student_code, full_name), classes(name)').order('created_at', { ascending: false }),
      supabase.from('fee_payments').select('*, students(student_code, full_name)').order('created_at', { ascending: false }),
      supabase.from('school_settings').select('*').limit(1).maybeSingle(),
    ]);

  const initialInvoices = (invData || []).map((i) => {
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
  });

  const initialPayments = (payData || []).map((p) => {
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
  });

  return (
    <AppShell user={user!} schoolName={schoolName}>
      <FeesClient
        classes={(classesData || []) as SchoolClass[]}
        currentSession={(sessionData as AcademicSession) || null}
        initialStructures={(structData || []) as FeeStructure[]}
        initialInvoices={initialInvoices}
        initialPayments={initialPayments}
        settings={(settingsData as SchoolSettings) || null}
        userId={user!.id}
      />
    </AppShell>
  );
}
