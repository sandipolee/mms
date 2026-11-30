import { requireRole } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { AppShell } from '@/components/layout/app-shell';
import { SettingsClient } from '@/components/settings/settings-client';
import type { AcademicSession, SchoolSettings, UserProfile } from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
  const { user, schoolName, schoolLogoUrl } = await requireRole(['Administrator', 'Principal']);
  const supabase = await createClient();

  const [{ data: settingsData }, { data: sessionsData }, { data: staffData }] = await Promise.all([
    supabase.from('school_settings').select('*').limit(1).maybeSingle(),
    supabase.from('academic_sessions').select('*').order('start_date', { ascending: false }),
    supabase.from('users').select('*').order('created_at', { ascending: true }),
  ]);

  return (
    <AppShell user={user!} schoolName={schoolName} schoolLogoUrl={schoolLogoUrl}>
      <SettingsClient
        initialSettings={(settingsData as SchoolSettings) || null}
        sessions={(sessionsData || []) as AcademicSession[]}
        initialStaff={(staffData || []) as UserProfile[]}
      />
    </AppShell>
  );
}
