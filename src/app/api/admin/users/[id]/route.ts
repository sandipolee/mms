import { NextRequest, NextResponse } from 'next/server';
import { getAuthContext } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import {
  ALLOWED_USER_ROLES,
  createAdminClient,
  isServiceRoleConfigured,
} from '@/lib/supabase/admin';
import type { UserRole } from '@/types/database';

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const auth = await getAuthContext();

    if (!auth.user) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }
    if (!auth.user.is_active || auth.user.role !== 'Administrator') {
      return NextResponse.json(
        { error: 'Only an active Super Admin (Administrator) can modify administrator accounts.' },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
    }

    const supabase = await createClient();
    const { data: target, error: targetErr } = await supabase
      .from('users')
      .select('id, full_name, email, phone, role, is_active, created_at, updated_at')
      .eq('id', id)
      .maybeSingle();

    if (targetErr) {
      return NextResponse.json({ error: targetErr.message }, { status: 500 });
    }
    if (!target) {
      return NextResponse.json({ error: 'User account not found.' }, { status: 404 });
    }

    const nextFullName =
      typeof body.full_name === 'string' ? body.full_name.trim() : target.full_name;
    const nextPhone =
      body.phone === null
        ? null
        : typeof body.phone === 'string'
        ? body.phone.trim() || null
        : target.phone;
    const nextRole = (
      typeof body.role === 'string' ? body.role.trim() : target.role
    ) as UserRole;
    const nextIsActive =
      typeof body.is_active === 'boolean' ? body.is_active : target.is_active;

    if (!nextFullName) {
      return NextResponse.json({ error: 'Full name cannot be empty.' }, { status: 400 });
    }
    if (!ALLOWED_USER_ROLES.includes(nextRole)) {
      return NextResponse.json({ error: 'Invalid role selected.' }, { status: 400 });
    }

    if (id === auth.user.id && nextIsActive === false) {
      return NextResponse.json(
        { error: 'You cannot deactivate your own active session account.' },
        { status: 400 }
      );
    }

    // Last active Super Admin guard (app-layer check matching DB trigger protect_admin_accounts)
    if (
      target.role === 'Administrator' &&
      target.is_active &&
      (nextRole !== 'Administrator' || !nextIsActive)
    ) {
      const { count, error: countErr } = await supabase
        .from('users')
        .select('id', { count: 'exact', head: true })
        .eq('role', 'Administrator')
        .eq('is_active', true);

      if (countErr) {
        return NextResponse.json({ error: countErr.message }, { status: 500 });
      }
      if ((count ?? 0) <= 1) {
        return NextResponse.json(
          { error: 'Cannot demote or deactivate the last active Super Admin.' },
          { status: 400 }
        );
      }
    }

    const writer = isServiceRoleConfigured() ? createAdminClient() : supabase;
    const { data: updated, error: updateErr } = await writer
      .from('users')
      .update({
        full_name: nextFullName,
        phone: nextPhone,
        role: nextRole,
        is_active: nextIsActive,
      })
      .eq('id', id)
      .select('id, full_name, email, phone, role, is_active, created_at, updated_at')
      .single();

    if (updateErr || !updated) {
      return NextResponse.json(
        { error: updateErr?.message || 'Failed to update account.' },
        { status: 400 }
      );
    }

    // Sync Supabase Auth ban state when service role is configured and status changed
    if (isServiceRoleConfigured() && target.is_active !== nextIsActive) {
      try {
        const adminClient = createAdminClient();
        await adminClient.auth.admin.updateUserById(id, {
          ban_duration: nextIsActive ? 'none' : '876000h',
          user_metadata: { full_name: nextFullName },
        });
      } catch {
        // Profile update & DB trigger still govern RLS permissions
      }
    }

    await writer.from('financial_audit_logs').insert({
      entity_type: 'admin_user',
      entity_id: id,
      action: 'admin_updated',
      actor_id: auth.user.id,
      details: {
        email: target.email,
        before: {
          full_name: target.full_name,
          phone: target.phone,
          role: target.role,
          is_active: target.is_active,
        },
        after: {
          full_name: updated.full_name,
          phone: updated.phone,
          role: updated.role,
          is_active: updated.is_active,
        },
      },
    });

    return NextResponse.json({ user: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to update administrator' },
      { status: 500 }
    );
  }
}
