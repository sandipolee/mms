import { NextRequest, NextResponse } from 'next/server';
import { getAuthContext } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient, isServiceRoleConfigured } from '@/lib/supabase/admin';

export async function POST(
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
        { error: 'Only an active Super Admin (Administrator) can reset another user password.' },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
    }

    const mode = body.mode === 'temporary_password' ? 'temporary_password' : 'email';
    const password = typeof body.password === 'string' ? body.password : '';

    const supabase = await createClient();
    const { data: target, error: targetErr } = await supabase
      .from('users')
      .select('id, email, full_name, is_active')
      .eq('id', id)
      .maybeSingle();

    if (targetErr) {
      return NextResponse.json({ error: targetErr.message }, { status: 500 });
    }
    if (!target) {
      return NextResponse.json({ error: 'User account not found.' }, { status: 404 });
    }

    const origin = request.nextUrl.origin;

    if (mode === 'temporary_password') {
      if (!isServiceRoleConfigured()) {
        return NextResponse.json(
          {
            error:
              'Setting a temporary password requires SUPABASE_SERVICE_ROLE_KEY on the server. Use "Send Reset Email" or configure SUPABASE_SERVICE_ROLE_KEY.',
          },
          { status: 503 }
        );
      }
      if (password.length < 8) {
        return NextResponse.json(
          { error: 'Temporary password must be at least 8 characters.' },
          { status: 400 }
        );
      }

      const adminClient = createAdminClient();
      const { error: resetErr } = await adminClient.auth.admin.updateUserById(id, {
        password,
      });
      if (resetErr) {
        return NextResponse.json({ error: resetErr.message }, { status: 400 });
      }

      await adminClient.from('financial_audit_logs').insert({
        entity_type: 'admin_user',
        entity_id: id,
        action: 'temporary_password_set',
        actor_id: auth.user.id,
        details: {
          target_email: target.email,
          target_name: target.full_name,
          mode,
        },
      });

      return NextResponse.json({
        success: true,
        message: `Temporary password updated for ${target.full_name}.`,
      });
    }

    // mode === 'email'
    const { error: emailErr } = await supabase.auth.resetPasswordForEmail(target.email, {
      redirectTo: `${origin}/reset-password`,
    });

    if (emailErr) {
      return NextResponse.json({ error: emailErr.message }, { status: 400 });
    }

    const auditWriter = isServiceRoleConfigured() ? createAdminClient() : supabase;
    await auditWriter.from('financial_audit_logs').insert({
      entity_type: 'admin_user',
      entity_id: id,
      action: 'password_reset_email_sent',
      actor_id: auth.user.id,
      details: {
        target_email: target.email,
        target_name: target.full_name,
        mode,
      },
    });

    return NextResponse.json({
      success: true,
      message: `Password reset email sent to ${target.email}.`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to reset password' },
      { status: 500 }
    );
  }
}
