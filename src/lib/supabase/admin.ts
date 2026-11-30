import { createClient } from '@supabase/supabase-js';
import type { UserRole } from '@/types/database';

export const ALLOWED_USER_ROLES: readonly UserRole[] = [
  'Administrator',
  'Principal',
  'Accountant',
  'Receptionist',
  'Coordinator',
  'Teacher',
  'Staff',
] as const;

/**
 * Returns true only when both Supabase URL and server-only Service Role key are configured.
 * Never expose SUPABASE_SERVICE_ROLE_KEY to client bundles or public environment variables.
 */
export function isServiceRoleConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.SUPABASE_SERVICE_ROLE_KEY &&
      process.env.SUPABASE_SERVICE_ROLE_KEY.trim().length > 0
  );
}

/**
 * Creates a server-only Supabase admin client using SUPABASE_SERVICE_ROLE_KEY.
 * Must only be imported inside Server Components, Server Actions, or API Route Handlers.
 */
export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceRoleKey || serviceRoleKey.trim().length === 0) {
    throw new Error(
      'SUPABASE_SERVICE_ROLE_KEY is not configured on the server environment.'
    );
  }

  return createClient(url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
