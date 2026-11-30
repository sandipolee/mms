import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import type { UserProfile, UserRole } from '@/types/database';

export async function getAuthContext(): Promise<{
  user: UserProfile | null;
  schoolName: string;
  schoolLogoUrl: string | null;
  currency: string;
}> {
  const supabase = await createClient();
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (!authUser) {
    return { user: null, schoolName: 'Bal Batika Montessori School', schoolLogoUrl: null, currency: 'Rs.' };
  }

  const [{ data: profile }, { data: settings }] = await Promise.all([
    supabase.from('users').select('*').eq('id', authUser.id).single(),
    supabase.from('school_settings').select('school_name, school_logo_url, currency_symbol').limit(1).maybeSingle(),
  ]);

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
    schoolName: settings?.school_name || 'Bal Batika Montessori School',
    schoolLogoUrl: settings?.school_logo_url || null,
    currency: settings?.currency_symbol || 'Rs.',
  };
}

export async function requireRole(allowedRoles?: UserRole[]) {
  const ctx = await getAuthContext();
  if (!ctx.user) {
    redirect('/login');
  }
  if (allowedRoles && !allowedRoles.includes(ctx.user.role)) {
    redirect('/');
  }
  return ctx;
}
