import { requireRole } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { AppShell } from '@/components/layout/app-shell';
import { ExamsClient } from '@/components/exams/exams-client';
import type { AcademicSession, SchoolClass, SchoolSettings, Subject } from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function ExamsPage() {
  const { user, schoolName } = await requireRole(['Administrator', 'Teacher']);
  const supabase = await createClient();

  const [{ data: classesData }, { data: sessionData }, { data: examsData }, { data: subjData }, { data: settingsData }] =
    await Promise.all([
      supabase.from('classes').select('*').order('sort_order'),
      supabase.from('academic_sessions').select('*').eq('is_current', true).maybeSingle(),
      supabase.from('examinations').select('*, classes(name)').order('start_date', { ascending: false }),
      supabase.from('subjects').select('*').order('sort_order'),
      supabase.from('school_settings').select('*').limit(1).maybeSingle(),
    ]);

  const initialExams = (examsData || []).map((e) => ({
    ...e,
    class_name: (e.classes as unknown as { name: string } | null)?.name || '',
  }));

  return (
    <AppShell user={user!} schoolName={schoolName}>
      <ExamsClient
        classes={(classesData || []) as SchoolClass[]}
        currentSession={(sessionData as AcademicSession) || null}
        initialExams={initialExams}
        initialSubjects={(subjData || []) as Subject[]}
        settings={(settingsData as SchoolSettings) || null}
        userId={user!.id}
      />
    </AppShell>
  );
}
