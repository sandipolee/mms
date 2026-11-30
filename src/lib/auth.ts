import { cache } from 'react';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getCachedJwks } from '@/lib/supabase/jwks';
import type { SchoolSettings, UserProfile, UserRole } from '@/types/database';

const DEFAULT_SCHOOL_NAME = 'Bal Batika Montessori School';

export interface VerifiedAuthUser {
  id: string;
  email: string;
}

export interface AuthContext {
  user: UserProfile | null;
  settings: SchoolSettings | null;
  schoolName: string;
  schoolLogoUrl: string | null;
  currency: string;
}

/**
 * Verifies the user's JWT once per server request via React.cache + cached JWKS.
 */
export const getVerifiedAuthUser = cache(async (): Promise<VerifiedAuthUser | null> => {
  const supabase = await createClient();
  const jwks = await getCachedJwks();
  const { data, error } = await supabase.auth.getClaims(
    undefined,
    jwks ? { jwks } : undefined
  );

  const sub = !error && typeof data?.claims?.sub === 'string' ? data.claims.sub : null;
  if (!sub) {
    return null;
  }

  return {
    id: sub,
    email: typeof data?.claims?.email === 'string' ? data.claims.email : '',
  };
});

export async function requireVerifiedUser(): Promise<VerifiedAuthUser> {
  const verified = await getVerifiedAuthUser();
  if (!verified) {
    redirect('/login');
  }
  return verified;
}

/**
 * Loads user profile and school settings once per server request (deduplicated across
 * layout.tsx and page.tsx via React.cache).
 */
export const getAuthContext = cache(async (): Promise<AuthContext> => {
  const authUser = await getVerifiedAuthUser();

  if (!authUser) {
    return {
      user: null,
      settings: null,
      schoolName: DEFAULT_SCHOOL_NAME,
      schoolLogoUrl: null,
      currency: 'Rs.',
    };
  }

  const supabase = await createClient();
  const [{ data: profile }, { data: settingsData }] = await Promise.all([
    supabase
      .from('users')
      .select('id, full_name, email, phone, role, is_active, created_at, updated_at')
      .eq('id', authUser.id)
      .maybeSingle(),
    supabase
      .from('school_settings')
      .select(
        'id, school_name, school_logo_url, address, phone, email, website, current_session_id, calendar_preference, currency_symbol, receipt_prefix, next_receipt_number, report_card_header, report_card_footer, principal_name'
      )
      .limit(1)
      .maybeSingle(),
  ]);

  const settings = (settingsData as SchoolSettings | null) || null;

  return {
    user: (profile as UserProfile) || {
      id: authUser.id,
      full_name: authUser.email?.split('@')[0] || 'Staff',
      email: authUser.email || '',
      phone: null,
      role: 'Staff',
      is_active: true,
      created_at: '',
      updated_at: '',
    },
    settings,
    schoolName: settings?.school_name || DEFAULT_SCHOOL_NAME,
    schoolLogoUrl: settings?.school_logo_url || null,
    currency: settings?.currency_symbol || 'Rs.',
  };
});

export function assertAllowedRole(role: UserRole, allowedRoles?: UserRole[]): void {
  if (allowedRoles && !allowedRoles.includes(role)) {
    redirect('/');
  }
}

export async function requireRole(allowedRoles?: UserRole[]) {
  const ctx = await getAuthContext();
  if (!ctx.user) {
    redirect('/login');
  }
  assertAllowedRole(ctx.user.role, allowedRoles);
  return ctx;
}
