import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import type { UserProfile, UserRole } from '@/types/database';

export async function getAuthContext(): Promise<{
  user: UserProfile | null;
  schoolName: string;
  currency: string;
}> {
  const supabase = await createClient();
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (!authUser) {
    return { user: null, schoolName: 'Montessori School', currency: 'Rs.' };
  }

  const [{ data: profile }, { data: settings }] = await Promise.all([
    supabase.from('users').select('*').eq('id', authUser.id).single(),
    supabase.from('school_settings').select('school_name, currency_symbol').limit(1).maybeSingle(),
  ]);

  return {
    user: (profile as UserProfile) || {
      id: authUser.id,
      full_name: authUser.email?.split('@')[0] || 'Staff',
      email: authUser.email || '',
      phone: null,
      role: 'Teacher',
      is_active: true,
      created_at: '',
      updated_at: '',
    },
    schoolName: settings?.school_name || 'Montessori School',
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
