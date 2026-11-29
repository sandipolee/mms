import { requireRole } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { AppShell } from '@/components/layout/app-shell';
import { AttendanceClient } from '@/components/attendance/attendance-client';
import type { AcademicSession, SchoolClass } from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function AttendancePage() {
  const { user, schoolName } = await requireRole(['Administrator', 'Teacher']);
  const supabase = await createClient();

  const [{ data: classesData }, { data: sessionData }] = await Promise.all([
    supabase.from('classes').select('*').order('sort_order'),
    supabase.from('academic_sessions').select('*').eq('is_current', true).maybeSingle(),
  ]);

  return (
    <AppShell user={user!} schoolName={schoolName}>
      <AttendanceClient
        classes={(classesData || []) as SchoolClass[]}
        currentSession={(sessionData as AcademicSession) || null}
        userId={user!.id}
      />
    </AppShell>
  );
}
