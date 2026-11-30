-- ============================================================================
-- Migration 008: Super-Admin Permanent Delete RPCs for Test/Fake Cleanup
-- Keeps raw physical DELETE blocked while allowing Super Admin ('Administrator')
-- to permanently delete invoices/receipts via controlled RPCs with balance
-- restoration and audit logging. Strictly additive (no DROP statements).
-- ============================================================================

-- 1. Update delete-protection trigger function to allow controlled RPC deletions only
CREATE OR REPLACE FUNCTION public.prevent_financial_record_deletion()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF COALESCE(current_setting('app.allow_financial_delete', true), '') = 'on' THEN
    RETURN OLD;
  END IF;

  RAISE EXCEPTION 'Physical deletion of financial records is prohibited. Use Financial Reconciliation or the Super Admin Delete action.';
END;
$$;

REVOKE ALL ON FUNCTION public.prevent_financial_record_deletion() FROM PUBLIC, anon, authenticated;

-- 2. Super-Admin permanent payment / receipt delete RPC
CREATE OR REPLACE FUNCTION public.delete_payment_permanently(
  p_payment_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor UUID;
  v_role TEXT;
  v_pay RECORD;
  v_adv_deposited NUMERIC(12, 2) := 0;
  v_adv_applied NUMERIC(12, 2) := 0;
  v_deltas JSONB := '[]'::jsonb;
  v_item JSONB;
  v_inv RECORD;
  v_cash_delta NUMERIC(12, 2);
  v_adv_delta NUMERIC(12, 2);
  v_new_adv NUMERIC(12, 2);
  v_new_paid NUMERIC(12, 2);
  v_new_status TEXT;
  v_restored_invoices INTEGER := 0;
BEGIN
  v_actor := (SELECT auth.uid());
  v_role := (SELECT private.current_user_role());

  IF v_role IS NULL OR v_role <> 'Administrator' THEN
    RAISE EXCEPTION 'Only Super Admin (Administrator) can permanently delete payments or receipts.';
  END IF;

  SELECT fp.* INTO v_pay
  FROM public.fee_payments fp
  WHERE fp.id = p_payment_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payment / receipt record not found.';
  END IF;

  -- If deleting an active Advance deposit, ensure remaining active deposits cover applied advance credits
  IF v_pay.payment_type = 'Advance' AND v_pay.record_status = 'Active' THEN
    SELECT COALESCE(SUM(fp.amount_paid), 0)
    INTO v_adv_deposited
    FROM public.fee_payments fp
    WHERE fp.student_id = v_pay.student_id
      AND fp.payment_type = 'Advance'
      AND fp.record_status = 'Active'
      AND fp.id <> v_pay.id;

    SELECT COALESCE(SUM(fi.advance_applied), 0)
    INTO v_adv_applied
    FROM public.fee_invoices fi
    WHERE fi.student_id = v_pay.student_id
      AND fi.record_status <> 'Voided';

    IF v_adv_deposited < v_adv_applied THEN
      RAISE EXCEPTION 'Cannot delete advance receipt % because Rs. % of advance credit is currently applied to active invoices. Delete or reconcile those invoices/receipts first.',
        v_pay.receipt_number, v_adv_applied;
    END IF;
  END IF;

  -- Collect affected invoice deltas before deleting allocations
  SELECT COALESCE(
    JSONB_AGG(
      JSONB_BUILD_OBJECT(
        'invoice_id', sub.invoice_id,
        'cash_delta', sub.cash_delta,
        'adv_delta', sub.adv_delta
      )
    ),
    '[]'::jsonb
  )
  INTO v_deltas
  FROM (
    SELECT
      fpa.invoice_id,
      COALESCE(SUM(fpa.allocated_amount), 0) AS cash_delta,
      COALESCE(SUM(fpa.advance_allocated), 0) AS adv_delta
    FROM public.fee_payment_allocations fpa
    WHERE fpa.payment_id = p_payment_id
    GROUP BY fpa.invoice_id
  ) sub;

  IF jsonb_array_length(v_deltas) = 0
     AND v_pay.payment_type = 'Invoice'
     AND v_pay.invoice_id IS NOT NULL THEN
    v_deltas := jsonb_build_array(
      jsonb_build_object(
        'invoice_id', v_pay.invoice_id,
        'cash_delta', COALESCE(v_pay.amount_paid, 0),
        'adv_delta', COALESCE(v_pay.advance_used, 0)
      )
    );
  END IF;

  PERFORM set_config('app.allow_financial_delete', 'on', true);

  -- Clear any self-referencing reconciliation chain pointers (ON DELETE RESTRICT)
  UPDATE public.fee_payments
  SET reconciled_from_payment_id = NULL
  WHERE reconciled_from_payment_id = p_payment_id;

  UPDATE public.fee_payments
  SET reconciled_by_payment_id = NULL
  WHERE reconciled_by_payment_id = p_payment_id;

  DELETE FROM public.fee_payment_allocations
  WHERE payment_id = p_payment_id;

  DELETE FROM public.fee_payments
  WHERE id = p_payment_id;

  -- Restore invoice balances if the deleted payment was Active
  IF v_pay.record_status = 'Active' THEN
    FOR v_item IN SELECT value FROM jsonb_array_elements(v_deltas)
    LOOP
      SELECT fi.* INTO v_inv
      FROM public.fee_invoices fi
      WHERE fi.id = (v_item->>'invoice_id')::uuid
      FOR UPDATE;

      IF FOUND THEN
        v_cash_delta := COALESCE((v_item->>'cash_delta')::numeric, 0);
        v_adv_delta := COALESCE((v_item->>'adv_delta')::numeric, 0);
        v_new_adv := GREATEST(0, COALESCE(v_inv.advance_applied, 0) - v_adv_delta);
        v_new_paid := GREATEST(0, COALESCE(v_inv.paid_amount, 0) - v_cash_delta - v_adv_delta);
        v_new_status := CASE
          WHEN v_inv.record_status = 'Voided' THEN v_inv.status
          WHEN v_new_paid >= COALESCE(v_inv.total_amount, 0) THEN 'Paid'
          WHEN v_new_paid > 0 THEN 'Partial'
          ELSE 'Unpaid'
        END;

        UPDATE public.fee_invoices
        SET advance_applied = v_new_adv,
            paid_amount = v_new_paid,
            status = v_new_status,
            updated_at = NOW()
        WHERE id = v_inv.id;

        v_restored_invoices := v_restored_invoices + 1;
      END IF;
    END LOOP;
  END IF;

  PERFORM set_config('app.allow_financial_delete', 'off', true);

  INSERT INTO public.financial_audit_logs (
    entity_type, entity_id, action, actor_id, details
  ) VALUES (
    'fee_payment',
    p_payment_id,
    'permanent_delete',
    v_actor,
    jsonb_build_object(
      'receipt_number', v_pay.receipt_number,
      'student_id', v_pay.student_id,
      'payment_type', v_pay.payment_type,
      'amount_paid', v_pay.amount_paid,
      'record_status', v_pay.record_status,
      'restored_invoices', v_restored_invoices
    )
  );

  RETURN jsonb_build_object(
    'deleted', TRUE,
    'payment_id', p_payment_id,
    'receipt_number', v_pay.receipt_number,
    'restored_invoices', v_restored_invoices
  );
EXCEPTION WHEN OTHERS THEN
  PERFORM set_config('app.allow_financial_delete', 'off', true);
  RAISE;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_payment_permanently(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_payment_permanently(UUID) TO authenticated, service_role;

-- 3. Super-Admin permanent invoice delete RPC
CREATE OR REPLACE FUNCTION public.delete_invoice_permanently(
  p_invoice_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor UUID;
  v_role TEXT;
  v_inv RECORD;
  v_active_receipts TEXT;
BEGIN
  v_actor := (SELECT auth.uid());
  v_role := (SELECT private.current_user_role());

  IF v_role IS NULL OR v_role <> 'Administrator' THEN
    RAISE EXCEPTION 'Only Super Admin (Administrator) can permanently delete invoices.';
  END IF;

  SELECT fi.* INTO v_inv
  FROM public.fee_invoices fi
  WHERE fi.id = p_invoice_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invoice not found.';
  END IF;

  -- Block deletion while Active receipts still reference this invoice
  SELECT STRING_AGG(DISTINCT fp.receipt_number, ', ' ORDER BY fp.receipt_number)
  INTO v_active_receipts
  FROM public.fee_payments fp
  WHERE fp.record_status = 'Active'
    AND (
      fp.invoice_id = p_invoice_id
      OR EXISTS (
        SELECT 1
        FROM public.fee_payment_allocations fpa
        WHERE fpa.payment_id = fp.id
          AND fpa.invoice_id = p_invoice_id
      )
    );

  IF v_active_receipts IS NOT NULL AND length(v_active_receipts) > 0 THEN
    RAISE EXCEPTION 'Cannot delete invoice % because it has active linked receipt(s): %. Delete those receipt(s) in Receipt Register first.',
      v_inv.invoice_number, v_active_receipts;
  END IF;

  PERFORM set_config('app.allow_financial_delete', 'on', true);

  -- Clean up any allocations & inactive legacy pointers referencing this invoice
  DELETE FROM public.fee_payment_allocations
  WHERE invoice_id = p_invoice_id;

  UPDATE public.fee_payments
  SET invoice_id = NULL
  WHERE invoice_id = p_invoice_id
    AND record_status <> 'Active';

  DELETE FROM public.fee_invoices
  WHERE id = p_invoice_id;

  PERFORM set_config('app.allow_financial_delete', 'off', true);

  INSERT INTO public.financial_audit_logs (
    entity_type, entity_id, action, actor_id, details
  ) VALUES (
    'fee_invoice',
    p_invoice_id,
    'permanent_delete',
    v_actor,
    jsonb_build_object(
      'invoice_number', v_inv.invoice_number,
      'student_id', v_inv.student_id,
      'total_amount', v_inv.total_amount,
      'record_status', v_inv.record_status
    )
  );

  RETURN jsonb_build_object(
    'deleted', TRUE,
    'invoice_id', p_invoice_id,
    'invoice_number', v_inv.invoice_number
  );
EXCEPTION WHEN OTHERS THEN
  PERFORM set_config('app.allow_financial_delete', 'off', true);
  RAISE;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_invoice_permanently(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_invoice_permanently(UUID) TO authenticated, service_role;
