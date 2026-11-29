import { requireRole } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { AppShell } from '@/components/layout/app-shell';
import { StudentsClient, type EnrichedStudent } from '@/components/students/students-client';
import type { AcademicSession, DiscountType, SchoolClass } from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function StudentsPage() {
  const { user, schoolName } = await requireRole();
  const supabase = await createClient();

  const [{ data: studentsData }, { data: classesData }, { data: sessionsData }] = await Promise.all([
    supabase
      .from('students')
      .select(`
        *,
        enrollments(id, class_id, academic_session_id, roll_number, status, classes(name), academic_sessions(name)),
        student_parents(parent_id, parents(*))
      `)
      .order('student_code', { ascending: true }),
    supabase.from('classes').select('*').order('sort_order', { ascending: true }),
    supabase.from('academic_sessions').select('*').order('start_date', { ascending: false }),
  ]);

  const initialStudents: EnrichedStudent[] = (studentsData || []).map((row) => {
    const enr = Array.isArray(row.enrollments) ? row.enrollments[0] : null;
    const sp = Array.isArray(row.student_parents) ? row.student_parents[0] : null;
    const parent = sp?.parents || null;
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
      class_name: enr?.classes?.name || 'Unassigned',
      academic_session_id: enr?.academic_session_id || null,
      session_name: enr?.academic_sessions?.name || '',
      roll_number: enr?.roll_number || null,
      parent_id: parent?.id || null,
      father_name: parent?.father_name || null,
      mother_name: parent?.mother_name || null,
      guardian_name: parent?.guardian_name || '',
      contact_number: parent?.contact_number || '',
      parent_email: parent?.email || null,
      occupation: parent?.occupation || null,
      parent_address: parent?.address || null,
    };
  });

  return (
    <AppShell user={user!} schoolName={schoolName}>
      <StudentsClient
        initialStudents={initialStudents}
        classes={(classesData || []) as SchoolClass[]}
        sessions={(sessionsData || []) as AcademicSession[]}
        userRole={user!.role}
        schoolName={schoolName}
      />
    </AppShell>
  );
}
