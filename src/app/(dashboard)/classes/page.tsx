import { assertAllowedRole, getAuthContext, requireVerifiedUser } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { ClassesClient } from '@/components/classes/classes-client';
import type { AcademicSession, UserProfile } from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function ClassesPage() {
  await requireVerifiedUser();
  const supabase = await createClient();

  const [auth, { data: clsData }, { data: sesData }, { data: enrData }, { data: teachersData }] =
    await Promise.all([
      getAuthContext(),
      supabase
        .from('classes')
        .select('id, name, short_code, sort_order, capacity, class_teacher_id, description, class_teacher:users(id, full_name)')
        .order('sort_order'),
      supabase
        .from('academic_sessions')
        .select('id, name, start_date, end_date, is_current, is_archived, created_at, updated_at')
        .order('start_date', { ascending: false }),
      supabase
        .from('enrollments')
        .select('class_id, academic_session_id, roll_number, status, students(id, student_code, full_name)')
        .eq('status', 'Enrolled'),
      supabase
        .from('users')
        .select('id, full_name, email, phone, role, is_active, created_at, updated_at')
        .eq('is_active', true)
        .order('full_name'),
    ]);

  assertAllowedRole(auth.user!.role, [
    'Administrator',
    'Principal',
    'Coordinator',
    'Receptionist',
    'Teacher',
  ]);

  const sessions = (sesData || []) as AcademicSession[];
  const currentSessionId = sessions.find((s) => s.is_current)?.id || sessions[0]?.id || null;

  const initialClasses = (clsData || []).map((c) => {
    const enrs = (enrData || []).filter(
      (e) => e.class_id === c.id && (!currentSessionId || e.academic_session_id === currentSessionId)
    );
    const teacher = (Array.isArray(c.class_teacher) ? c.class_teacher[0] : c.class_teacher) as {
      id: string;
      full_name: string;
    } | null;
    const students = enrs
      .map((e) => {
        const st = (Array.isArray(e.students) ? e.students[0] : e.students) as {
          id: string;
          student_code: string;
          full_name: string;
        } | null;
        return {
          id: st?.id || '',
          student_code: st?.student_code || '',
          full_name: st?.full_name || '',
          roll_number: e.roll_number,
        };
      })
      .sort(
        (a, b) =>
          (a.roll_number ?? 999999) - (b.roll_number ?? 999999) ||
          a.full_name.localeCompare(b.full_name)
      );

    return {
      ...c,
      short_code: (c.short_code || '').trim(),
      class_teacher: teacher || null,
      enrolled_count: students.length,
      students,
    };
  });

  const initialEnrollments = (enrData || [])
    .map((e) => {
      const st = (Array.isArray(e.students) ? e.students[0] : e.students) as {
        id: string;
        student_code: string;
        full_name: string;
      } | null;
      return {
        class_id: e.class_id,
        academic_session_id: e.academic_session_id,
        roll_number: e.roll_number,
        student_id: st?.id || '',
        student_code: st?.student_code || '',
        full_name: st?.full_name || '',
      };
    })
    .filter((e) => e.student_id)
    .sort(
      (a, b) =>
        (a.roll_number ?? 999999) - (b.roll_number ?? 999999) ||
        a.full_name.localeCompare(b.full_name)
    );

  return (
    <ClassesClient
      initialClasses={initialClasses}
      initialSessions={sessions}
      initialEnrollments={initialEnrollments}
      teachers={(teachersData || []) as UserProfile[]}
      userRole={auth.user!.role}
    />
  );
}
