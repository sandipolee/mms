import { requireRole } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { AppShell } from '@/components/layout/app-shell';
import { ClassesClient } from '@/components/classes/classes-client';
import type { AcademicSession, UserProfile } from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function ClassesPage() {
  const { user, schoolName } = await requireRole(['Administrator', 'Teacher']);
  const supabase = await createClient();

  const [{ data: clsData }, { data: sesData }, { data: enrData }, { data: teachersData }] = await Promise.all([
    supabase.from('classes').select('*, class_teacher:users(id, full_name)').order('sort_order'),
    supabase.from('academic_sessions').select('*').order('start_date', { ascending: false }),
    supabase.from('enrollments').select('class_id, roll_number, students(id, student_code, full_name)').eq('status', 'Enrolled'),
    supabase.from('users').select('*').in('role', ['Administrator', 'Teacher']).eq('is_active', true),
  ]);

  const initialClasses = (clsData || []).map((c) => {
    const enrs = (enrData || []).filter((e) => e.class_id === c.id);
    return {
      ...c,
      enrolled_count: enrs.length,
      students: enrs.map((e) => {
        const st = e.students as unknown as { id: string; student_code: string; full_name: string };
        return {
          id: st?.id || '',
          student_code: st?.student_code || '',
          full_name: st?.full_name || '',
          roll_number: e.roll_number,
        };
      }),
    };
  });

  return (
    <AppShell user={user!} schoolName={schoolName}>
      <ClassesClient
        initialClasses={initialClasses}
        initialSessions={(sesData || []) as AcademicSession[]}
        teachers={(teachersData || []) as UserProfile[]}
        userRole={user!.role}
      />
    </AppShell>
  );
}
