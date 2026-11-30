import { NextRequest, NextResponse } from 'next/server';
import { getAuthContext } from '@/lib/auth';
import { createAdminClient, isServiceRoleConfigured } from '@/lib/supabase/admin';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export async function POST(request: NextRequest) {
  try {
    const auth = await getAuthContext();
    if (!auth.user) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }
    if (!auth.user.is_active || auth.user.role !== 'Administrator') {
      return NextResponse.json(
        { error: 'Only an active Super Admin (Administrator) can permanently delete records.' },
        { status: 403 }
      );
    }

    if (!isServiceRoleConfigured()) {
      return NextResponse.json(
        {
          error:
            'SUPABASE_SERVICE_ROLE_KEY is not configured on the server. Add it in .env.local / Vercel Environment Variables and redeploy.',
        },
        { status: 503 }
      );
    }

    const body = await request.json().catch(() => null);
    const kind = body?.kind === 'invoice' || body?.kind === 'payment' ? body.kind : null;
    const id = typeof body?.id === 'string' ? body.id.trim() : '';

    if (!kind || !id) {
      return NextResponse.json(
        { error: 'Valid record kind ("invoice" or "payment") and id are required.' },
        { status: 400 }
      );
    }

    const admin = createAdminClient();

    if (kind === 'payment') {
      const { data: pay, error: payFetchErr } = await admin
        .from('fee_payments')
        .select(
          'id, receipt_number, student_id, invoice_id, payment_type, amount_paid, advance_used, record_status'
        )
        .eq('id', id)
        .maybeSingle();

      if (payFetchErr) {
        return NextResponse.json({ error: payFetchErr.message }, { status: 500 });
      }
      if (!pay) {
        return NextResponse.json(
          { error: 'Payment / receipt record not found.' },
          { status: 404 }
        );
      }

      // If deleting an active Advance deposit, ensure remaining active deposits cover applied advance credits
      if (pay.payment_type === 'Advance' && pay.record_status === 'Active') {
        const [{ data: advPays }, { data: invs }] = await Promise.all([
          admin
            .from('fee_payments')
            .select('id, amount_paid')
            .eq('student_id', pay.student_id)
            .eq('payment_type', 'Advance')
            .eq('record_status', 'Active')
            .neq('id', id),
          admin
            .from('fee_invoices')
            .select('advance_applied, record_status')
            .eq('student_id', pay.student_id)
            .neq('record_status', 'Voided'),
        ]);

        const remainingAdvance = (advPays || []).reduce(
          (sum, row) => sum + Number(row.amount_paid || 0),
          0
        );
        const appliedAdvance = (invs || []).reduce(
          (sum, row) => sum + Number(row.advance_applied || 0),
          0
        );

        if (remainingAdvance < appliedAdvance) {
          return NextResponse.json(
            {
              error: `Cannot delete advance receipt ${pay.receipt_number} because Rs. ${appliedAdvance.toLocaleString(
                'en-US'
              )} of advance credit is currently applied to active invoices. Delete or reconcile those invoices/receipts first.`,
            },
            { status: 400 }
          );
        }
      }

      // Gather per-invoice deltas before removing allocations
      const { data: allocs, error: allocFetchErr } = await admin
        .from('fee_payment_allocations')
        .select('invoice_id, allocated_amount, advance_allocated')
        .eq('payment_id', id);

      if (allocFetchErr) {
        return NextResponse.json({ error: allocFetchErr.message }, { status: 500 });
      }

      const deltaMap = new Map<string, { cashDelta: number; advDelta: number }>();
      for (const a of allocs || []) {
        if (!a.invoice_id) continue;
        const prev = deltaMap.get(a.invoice_id) || { cashDelta: 0, advDelta: 0 };
        prev.cashDelta = round2(prev.cashDelta + Number(a.allocated_amount || 0));
        prev.advDelta = round2(prev.advDelta + Number(a.advance_allocated || 0));
        deltaMap.set(a.invoice_id, prev);
      }

      if (deltaMap.size === 0 && pay.payment_type === 'Invoice' && pay.invoice_id) {
        deltaMap.set(pay.invoice_id, {
          cashDelta: Number(pay.amount_paid || 0),
          advDelta: Number(pay.advance_used || 0),
        });
      }

      // Clear self-referencing RESTRICT FK pointers on fee_payments
      const [{ error: clearFromErr }, { error: clearByErr }] = await Promise.all([
        admin
          .from('fee_payments')
          .update({ reconciled_from_payment_id: null })
          .eq('reconciled_from_payment_id', id),
        admin
          .from('fee_payments')
          .update({ reconciled_by_payment_id: null })
          .eq('reconciled_by_payment_id', id),
      ]);

      if (clearFromErr || clearByErr) {
        return NextResponse.json(
          { error: (clearFromErr || clearByErr)?.message || 'Failed to clear reconciliation references.' },
          { status: 500 }
        );
      }

      // Delete allocations then delete payment
      const { error: delAllocErr } = await admin
        .from('fee_payment_allocations')
        .delete()
        .eq('payment_id', id);

      if (delAllocErr) {
        return NextResponse.json({ error: delAllocErr.message }, { status: 500 });
      }

      const { error: delPayErr } = await admin
        .from('fee_payments')
        .delete()
        .eq('id', id);

      if (delPayErr) {
        return NextResponse.json({ error: delPayErr.message }, { status: 500 });
      }

      // Restore linked invoice balances when deleted payment was Active
      let restoredInvoices = 0;
      if (pay.record_status === 'Active' && deltaMap.size > 0) {
        const affectedIds = Array.from(deltaMap.keys());
        const { data: affectedInvoices } = await admin
          .from('fee_invoices')
          .select('id, total_amount, paid_amount, advance_applied, status, record_status')
          .in('id', affectedIds);

        for (const inv of affectedInvoices || []) {
          const delta = deltaMap.get(inv.id);
          if (!delta) continue;

          const newAdv = Math.max(
            0,
            round2(Number(inv.advance_applied || 0) - delta.advDelta)
          );
          const newPaid = Math.max(
            0,
            round2(Number(inv.paid_amount || 0) - delta.cashDelta - delta.advDelta)
          );
          const totalAmt = Number(inv.total_amount || 0);
          const newStatus =
            inv.record_status === 'Voided'
              ? inv.status
              : newPaid >= totalAmt
              ? 'Paid'
              : newPaid > 0
              ? 'Partial'
              : 'Unpaid';

          const { error: invUpdErr } = await admin
            .from('fee_invoices')
            .update({
              advance_applied: newAdv,
              paid_amount: newPaid,
              status: newStatus,
              updated_at: new Date().toISOString(),
            })
            .eq('id', inv.id);

          if (invUpdErr) {
            return NextResponse.json({ error: invUpdErr.message }, { status: 500 });
          }
          restoredInvoices += 1;
        }
      }

      await admin.from('financial_audit_logs').insert({
        entity_type: 'fee_payment',
        entity_id: id,
        action: 'permanent_delete',
        actor_id: auth.user.id,
        details: {
          receipt_number: pay.receipt_number,
          student_id: pay.student_id,
          payment_type: pay.payment_type,
          amount_paid: pay.amount_paid,
          record_status: pay.record_status,
          restored_invoices: restoredInvoices,
        },
      });

      return NextResponse.json({
        deleted: true,
        payment_id: id,
        receipt_number: pay.receipt_number,
        restored_invoices: restoredInvoices,
      });
    }

    // kind === 'invoice'
    const { data: inv, error: invFetchErr } = await admin
      .from('fee_invoices')
      .select('id, invoice_number, student_id, total_amount, record_status')
      .eq('id', id)
      .maybeSingle();

    if (invFetchErr) {
      return NextResponse.json({ error: invFetchErr.message }, { status: 500 });
    }
    if (!inv) {
      return NextResponse.json({ error: 'Invoice not found.' }, { status: 404 });
    }

    const [{ data: allocRefs }, { data: directPays }] = await Promise.all([
      admin
        .from('fee_payment_allocations')
        .select('payment_id')
        .eq('invoice_id', id),
      admin
        .from('fee_payments')
        .select('id, receipt_number, record_status')
        .eq('invoice_id', id),
    ]);

    const refPayIds = Array.from(
      new Set([
        ...(allocRefs || []).map((r) => r.payment_id).filter(Boolean),
        ...(directPays || []).map((p) => p.id).filter(Boolean),
      ])
    );

    if (refPayIds.length > 0) {
      const { data: linkedPays } = await admin
        .from('fee_payments')
        .select('id, receipt_number, record_status')
        .in('id', refPayIds);

      const activeReceipts = Array.from(
        new Set(
          (linkedPays || [])
            .filter((p) => p.record_status === 'Active')
            .map((p) => p.receipt_number)
        )
      );

      if (activeReceipts.length > 0) {
        return NextResponse.json(
          {
            error: `Cannot delete invoice ${inv.invoice_number} because it has active linked receipt(s): ${activeReceipts.join(
              ', '
            )}. Delete those receipt(s) in Receipt Register first.`,
          },
          { status: 400 }
        );
      }
    }

    const { error: cleanAllocErr } = await admin
      .from('fee_payment_allocations')
      .delete()
      .eq('invoice_id', id);

    if (cleanAllocErr) {
      return NextResponse.json({ error: cleanAllocErr.message }, { status: 500 });
    }

    const { error: cleanDirectErr } = await admin
      .from('fee_payments')
      .update({ invoice_id: null })
      .eq('invoice_id', id)
      .neq('record_status', 'Active');

    if (cleanDirectErr) {
      return NextResponse.json({ error: cleanDirectErr.message }, { status: 500 });
    }

    const { error: delInvErr } = await admin
      .from('fee_invoices')
      .delete()
      .eq('id', id);

    if (delInvErr) {
      return NextResponse.json({ error: delInvErr.message }, { status: 500 });
    }

    await admin.from('financial_audit_logs').insert({
      entity_type: 'fee_invoice',
      entity_id: id,
      action: 'permanent_delete',
      actor_id: auth.user.id,
      details: {
        invoice_number: inv.invoice_number,
        student_id: inv.student_id,
        total_amount: inv.total_amount,
        record_status: inv.record_status,
      },
    });

    return NextResponse.json({
      deleted: true,
      invoice_id: id,
      invoice_number: inv.invoice_number,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Failed to permanently delete financial record.',
      },
      { status: 500 }
    );
  }
}
