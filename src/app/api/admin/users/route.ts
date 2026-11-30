import { NextRequest, NextResponse } from 'next/server';
import { getAuthContext } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import {
  ALLOWED_USER_ROLES,
  createAdminClient,
  isServiceRoleConfigured,
} from '@/lib/supabase/admin';
import type { UserRole } from '@/types/database';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function GET() {
  try {
    const auth = await getAuthContext();
    if (!auth.user) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }
    if (!auth.user.is_active || !['Administrator', 'Principal'].includes(auth.user.role)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const supabase = await createClient();
    const [{ data: users, error: usersErr }, { data: auditLogs, error: auditErr }] =
      await Promise.all([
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

    if (usersErr) {
      return NextResponse.json({ error: usersErr.message }, { status: 500 });
    }

    const serviceRoleConfigured = isServiceRoleConfigured();
    const lastSignInMap: Record<string, string | null> = {};

    if (serviceRoleConfigured) {
      try {
        const adminClient = createAdminClient();
        const { data: authList } = await adminClient.auth.admin.listUsers({
          page: 1,
          perPage: 200,
        });
        for (const u of authList?.users || []) {
          lastSignInMap[u.id] = u.last_sign_in_at || null;
        }
      } catch {
        // Gracefully ignore Auth metadata lookup errors; core directory remains functional
      }
    }

    const enrichedUsers = (users || []).map((u) => ({
      ...u,
      last_sign_in_at: lastSignInMap[u.id] ?? null,
    }));

    return NextResponse.json({
      users: enrichedUsers,
      auditLogs: auditErr ? [] : auditLogs || [],
      serviceRoleConfigured,
      currentUserRole: auth.user.role,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load administrators' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await getAuthContext();
    if (!auth.user) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }
    if (!auth.user.is_active || auth.user.role !== 'Administrator') {
      return NextResponse.json(
        { error: 'Only an active Super Admin (Administrator) can create administrator accounts.' },
        { status: 403 }
      );
    }

    if (!isServiceRoleConfigured()) {
      return NextResponse.json(
        {
          error:
            'SUPABASE_SERVICE_ROLE_KEY is not configured in server environment variables. Add SUPABASE_SERVICE_ROLE_KEY to .env.local or Vercel Project Settings to create accounts directly.',
        },
        { status: 503 }
      );
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
    }

    const full_name = typeof body.full_name === 'string' ? body.full_name.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const phone =
      typeof body.phone === 'string' && body.phone.trim().length > 0
        ? body.phone.trim()
        : null;
    const role = (typeof body.role === 'string' ? body.role.trim() : 'Principal') as UserRole;
    const mode = body.mode === 'invite' ? 'invite' : 'password';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!full_name) {
      return NextResponse.json({ error: 'Full name is required.' }, { status: 400 });
    }
    if (!email || !EMAIL_RE.test(email)) {
      return NextResponse.json({ error: 'Valid email address is required.' }, { status: 400 });
    }
    if (!ALLOWED_USER_ROLES.includes(role)) {
      return NextResponse.json({ error: 'Invalid role selected.' }, { status: 400 });
    }
    if (mode === 'password' && password.length < 8) {
      return NextResponse.json(
        { error: 'Initial password must be at least 8 characters.' },
        { status: 400 }
      );
    }

    const adminClient = createAdminClient();

    // Check existing email in public.users
    const { data: existingUser } = await adminClient
      .from('users')
      .select('id')
      .ilike('email', email)
      .maybeSingle();

    if (existingUser) {
      return NextResponse.json(
        { error: 'An account with this email already exists.' },
        { status: 409 }
      );
    }

    const origin = request.nextUrl.origin;
    let createdAuthUser: { id: string; last_sign_in_at?: string | null } | null = null;

    if (mode === 'invite') {
      const { data: inviteData, error: inviteErr } =
        await adminClient.auth.admin.inviteUserByEmail(email, {
          data: { full_name },
          redirectTo: `${origin}/reset-password`,
        });
      if (inviteErr || !inviteData?.user) {
        const status = inviteErr?.message?.toLowerCase().includes('already') ? 409 : 400;
        return NextResponse.json(
          { error: inviteErr?.message || 'Failed to send invite email.' },
          { status }
        );
      }
      createdAuthUser = inviteData.user;
    } else {
      const { data: authData, error: createErr } = await adminClient.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name },
      });
      if (createErr || !authData?.user) {
        const status = createErr?.message?.toLowerCase().includes('already') ? 409 : 400;
        return NextResponse.json(
          { error: createErr?.message || 'Failed to create Auth user.' },
          { status }
        );
      }
      createdAuthUser = authData.user;
    }

    const { data: profile, error: upsertErr } = await adminClient
      .from('users')
      .upsert(
        {
          id: createdAuthUser.id,
          full_name,
          email,
          phone,
          role,
          is_active: true,
        },
        { onConflict: 'id' }
      )
      .select('id, full_name, email, phone, role, is_active, created_at, updated_at')
      .single();

    if (upsertErr || !profile) {
      // Roll back Auth user if public profile creation failed
      await adminClient.auth.admin.deleteUser(createdAuthUser.id).catch(() => null);
      return NextResponse.json(
        { error: upsertErr?.message || 'Failed to save staff profile.' },
        { status: 500 }
      );
    }

    await adminClient.from('financial_audit_logs').insert({
      entity_type: 'admin_user',
      entity_id: profile.id,
      action: 'admin_created',
      actor_id: auth.user.id,
      details: {
        email,
        full_name,
        role,
        mode,
      },
    });

    return NextResponse.json(
      {
        user: {
          ...profile,
          last_sign_in_at: createdAuthUser.last_sign_in_at ?? null,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to create administrator' },
      { status: 500 }
    );
  }
}
