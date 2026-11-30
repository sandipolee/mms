import { assertAllowedRole, getAuthContext, requireVerifiedUser } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient, isServiceRoleConfigured } from '@/lib/supabase/admin';
import { SettingsClient } from '@/components/settings/settings-client';
import type { AdminAuditLogRow } from '@/components/settings/admin-management-panel';
import type { AcademicSession, UserProfile } from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
  await requireVerifiedUser();
  const supabase = await createClient();

  const [auth, { data: sessionsData }, { data: staffData }, { data: auditData }] =
    await Promise.all([
      getAuthContext(),
      supabase
        .from('academic_sessions')
        .select('id, name, start_date, end_date, is_current, created_at, updated_at')
        .order('start_date', { ascending: false }),
      supabase
        .from('users')
        .select('id, full_name, email, phone, role, is_active, created_at, updated_at')
        .order('created_at', { ascending: true }),
      supabase
        .from('financial_audit_logs')
        .select('id, entity_type, entity_id, action, actor_id, details, created_at')
        .eq('entity_type', 'admin_user')
        .order('created_at', { ascending: false })
        .limit(50),
    ]);

  assertAllowedRole(auth.user!.role, ['Administrator', 'Principal']);

  const serviceRoleConfigured = isServiceRoleConfigured();
  const lastSignInMap: Record<string, string | null> = {};

  if (serviceRoleConfigured) {
    try {
      const adminClient = createAdminClient();
      const { data: authUsers } = await adminClient.auth.admin.listUsers({
        page: 1,
        perPage: 200,
      });
      for (const u of authUsers?.users || []) {
        lastSignInMap[u.id] = u.last_sign_in_at || null;
      }
    } catch {
      // Non-fatal: directory renders without last login metadata if Auth Admin call fails
    }
  }

  return (
    <SettingsClient
      currentUser={auth.user!}
      initialSettings={auth.settings}
      sessions={(sessionsData || []) as AcademicSession[]}
      initialStaff={(staffData || []) as UserProfile[]}
      serviceRoleConfigured={serviceRoleConfigured}
      initialLastSignInMap={lastSignInMap}
      initialAdminAuditLogs={(auditData || []) as AdminAuditLogRow[]}
    />
  );
}
