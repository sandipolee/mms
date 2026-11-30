import { assertAllowedRole, getAuthContext, requireVerifiedUser } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { SettingsClient } from '@/components/settings/settings-client';
import type { AcademicSession, UserProfile } from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
  await requireVerifiedUser();
  const supabase = await createClient();

  const [auth, { data: sessionsData }, { data: staffData }] = await Promise.all([
    getAuthContext(),
    supabase
      .from('academic_sessions')
      .select('id, name, start_date, end_date, is_current, created_at, updated_at')
      .order('start_date', { ascending: false }),
    supabase
      .from('users')
      .select('id, full_name, email, phone, role, is_active, created_at, updated_at')
      .order('created_at', { ascending: true }),
  ]);

  assertAllowedRole(auth.user!.role, ['Administrator', 'Principal']);

  return (
    <SettingsClient
      initialSettings={auth.settings}
      sessions={(sessionsData || []) as AcademicSession[]}
      initialStaff={(staffData || []) as UserProfile[]}
    />
  );
}
