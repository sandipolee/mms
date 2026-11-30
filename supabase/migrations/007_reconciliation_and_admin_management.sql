-- Migration 007: Financial Reconciliation, Delete Protection Triggers, and Admin Account Protection

-- ============================================================================
-- 1. ADDITIVE SOFT-STATUS & RECONCILIATION TRACEABILITY COLUMNS
-- ============================================================================

ALTER TABLE public.fee_payments
  ADD COLUMN IF NOT EXISTS record_status TEXT NOT NULL DEFAULT 'Active'
    CHECK (record_status IN ('Active', 'Reversed', 'Corrected')),
  ADD COLUMN IF NOT EXISTS reconciled_from_payment_id UUID
    REFERENCES public.fee_payments(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS reconciled_by_payment_id UUID
    REFERENCES public.fee_payments(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS reconciliation_reason TEXT,
  ADD COLUMN IF NOT EXISTS reconciled_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS reconciled_by UUID
    REFERENCES public.users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_fee_payments_record_status
  ON public.fee_payments(record_status);

ALTER TABLE public.fee_invoices
  ADD COLUMN IF NOT EXISTS record_status TEXT NOT NULL DEFAULT 'Active'
    CHECK (record_status IN ('Active', 'Voided', 'Corrected')),
  ADD COLUMN IF NOT EXISTS reconciliation_reason TEXT,
  ADD COLUMN IF NOT EXISTS reconciled_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS reconciled_by UUID
    REFERENCES public.users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_fee_invoices_record_status
  ON public.fee_invoices(record_status);

-- ============================================================================
-- 2. IMMUTABLE FINANCIAL RECONCILIATIONS LEDGER
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.financial_reconciliations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type TEXT NOT NULL CHECK (entity_type IN ('payment', 'invoice')),
  original_entity_id UUID NOT NULL,
  replacement_entity_id UUID,
  correction_type TEXT NOT NULL CHECK (
    correction_type IN (
      'payment_amount',
      'payment_date',
      'payment_method',
      'payment_allocation',
      'duplicate_reversal',
      'invoice_correction',
      'invoice_void'
    )
  ),
  reason TEXT NOT NULL CHECK (length(BTRIM(reason)) >= 5),
  original_snapshot JSONB NOT NULL,
  corrected_snapshot JSONB NOT NULL,
  idempotency_key TEXT,
  performed_by UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_financial_reconciliations_idempotency
  ON public.financial_reconciliations(idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_financial_reconciliations_entity
  ON public.financial_reconciliations(entity_type, original_entity_id);

CREATE INDEX IF NOT EXISTS idx_financial_reconciliations_performed_by
  ON public.financial_reconciliations(performed_by);

CREATE INDEX IF NOT EXISTS idx_financial_reconciliations_created_at
  ON public.financial_reconciliations(created_at DESC);

GRANT SELECT, INSERT ON public.financial_reconciliations TO authenticated;
GRANT ALL ON public.financial_reconciliations TO service_role;

ALTER TABLE public.financial_reconciliations ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'financial_reconciliations' AND policyname = 'financial_reconciliations_select'
  ) THEN
    CREATE POLICY "financial_reconciliations_select" ON public.financial_reconciliations
      FOR SELECT TO authenticated
      USING ((SELECT private.current_user_role()) IN ('Administrator', 'Principal', 'Accountant', 'Receptionist'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'financial_reconciliations' AND policyname = 'financial_reconciliations_insert'
  ) THEN
    CREATE POLICY "financial_reconciliations_insert" ON public.financial_reconciliations
      FOR INSERT TO authenticated
      WITH CHECK ((SELECT private.current_user_role()) IN ('Administrator', 'Principal'));
  END IF;
END $$;

-- ============================================================================
-- 3. DEFENSE-IN-DEPTH: BLOCK PHYSICAL DELETION OF FINANCIAL RECORDS
-- ============================================================================

CREATE OR REPLACE FUNCTION public.prevent_financial_record_deletion()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'Physical deletion of financial records is prohibited. Use Financial Reconciliation instead.';
END;
$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_no_delete_fee_invoices') THEN
    CREATE TRIGGER trg_no_delete_fee_invoices
      BEFORE DELETE ON public.fee_invoices
      FOR EACH ROW
      EXECUTE FUNCTION public.prevent_financial_record_deletion();
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_no_delete_fee_payments') THEN
    CREATE TRIGGER trg_no_delete_fee_payments
      BEFORE DELETE ON public.fee_payments
      FOR EACH ROW
      EXECUTE FUNCTION public.prevent_financial_record_deletion();
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_no_delete_fee_payment_allocations') THEN
    CREATE TRIGGER trg_no_delete_fee_payment_allocations
      BEFORE DELETE ON public.fee_payment_allocations
      FOR EACH ROW
      EXECUTE FUNCTION public.prevent_financial_record_deletion();
  END IF;
END $$;

-- ============================================================================
-- 4. ADMIN ROLE & LAST SUPER ADMIN PROTECTION ON PUBLIC.USERS
-- ============================================================================

CREATE OR REPLACE FUNCTION public.protect_admin_accounts()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_caller_role TEXT;
  v_pg_role TEXT;
  v_remaining_super_admins INTEGER;
BEGIN
  v_pg_role := current_setting('role', true);

  IF TG_OP = 'UPDATE' THEN
    IF NEW.role IS DISTINCT FROM OLD.role OR NEW.is_active IS DISTINCT FROM OLD.is_active THEN
      v_caller_role := (SELECT private.current_user_role());
      IF COALESCE(v_pg_role, '') <> 'service_role' AND COALESCE(v_caller_role, '') <> 'Administrator' THEN
        RAISE EXCEPTION 'Only Super Admin (Administrator) can change account roles or status.';
      END IF;

      IF OLD.role = 'Administrator' AND OLD.is_active = TRUE AND (NEW.role <> 'Administrator' OR NEW.is_active = FALSE) THEN
        SELECT COUNT(*)
        INTO v_remaining_super_admins
        FROM public.users u
        WHERE u.id <> OLD.id
          AND u.role = 'Administrator'
          AND u.is_active = TRUE;

        IF v_remaining_super_admins < 1 THEN
          RAISE EXCEPTION 'Cannot demote or deactivate the last active Super Admin account.';
        END IF;
      END IF;
    END IF;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    IF OLD.role = 'Administrator' AND OLD.is_active = TRUE THEN
      SELECT COUNT(*)
      INTO v_remaining_super_admins
      FROM public.users u
      WHERE u.id <> OLD.id
        AND u.role = 'Administrator'
        AND u.is_active = TRUE;

      IF v_remaining_super_admins < 1 THEN
        RAISE EXCEPTION 'Cannot delete the last active Super Admin account.';
      END IF;
    END IF;
    RETURN OLD;
  END IF;

  RETURN NULL;
END;
$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_protect_admin_accounts') THEN
    CREATE TRIGGER trg_protect_admin_accounts
      BEFORE UPDATE OR DELETE ON public.users
      FOR EACH ROW
      EXECUTE FUNCTION public.protect_admin_accounts();
  END IF;
END $$;

-- ============================================================================
-- 5. UPDATE RECORD_CONSOLIDATED_PAYMENT TO RESPECT RECORD_STATUS
-- ============================================================================

CREATE OR REPLACE FUNCTION public.record_consolidated_payment(
  p_student_id UUID,
  p_payment_date DATE,
  p_amount_paid NUMERIC(12, 2),
  p_payment_method TEXT,
  p_reference_number TEXT DEFAULT NULL,
  p_remarks TEXT DEFAULT NULL,
  p_allocations JSONB DEFAULT '[]'::jsonb,
  p_idempotency_key TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_role TEXT;
  v_actor UUID;
  v_existing RECORD;
  v_alloc_count INTEGER;
  v_total_cash NUMERIC(12, 2) := 0;
  v_total_adv NUMERIC(12, 2) := 0;
  v_adv_deposited NUMERIC(12, 2) := 0;
  v_adv_applied NUMERIC(12, 2) := 0;
  v_adv_available NUMERIC(12, 2) := 0;
  v_item JSONB;
  v_seen_ids UUID[] := ARRAY[]::UUID[];
  v_inv_id UUID;
  v_cash_alloc NUMERIC(12, 2);
  v_adv_alloc NUMERIC(12, 2);
  v_inv RECORD;
  v_settings RECORD;
  v_prefix TEXT;
  v_next_num INTEGER;
  v_receipt_number TEXT;
  v_payment_id UUID;
  v_primary_invoice_id UUID := NULL;
  v_new_adv NUMERIC(12, 2);
  v_new_paid NUMERIC(12, 2);
  v_new_status TEXT;
  v_clean_key TEXT;
BEGIN
  v_actor := (SELECT auth.uid());
  v_role := (SELECT private.current_user_role());

  IF v_role IS NULL OR v_role NOT IN ('Administrator', 'Principal', 'Accountant', 'Receptionist') THEN
    RAISE EXCEPTION 'Insufficient permissions to record payments';
  END IF;

  v_clean_key := NULLIF(BTRIM(COALESCE(p_idempotency_key, '')), '');

  IF v_clean_key IS NOT NULL THEN
    SELECT fp.id, fp.receipt_number, fp.amount_paid, fp.advance_used
    INTO v_existing
    FROM public.fee_payments fp
    WHERE fp.idempotency_key = v_clean_key
    LIMIT 1;

    IF FOUND THEN
      RETURN jsonb_build_object(
        'idempotent_replay', TRUE,
        'payment_id', v_existing.id,
        'receipt_number', v_existing.receipt_number,
        'amount_paid', v_existing.amount_paid,
        'advance_used', v_existing.advance_used,
        'settled_via_advance_only', FALSE
      );
    END IF;

    IF EXISTS (
      SELECT 1
      FROM public.financial_audit_logs fal
      WHERE fal.entity_type = 'advance_settlement'
        AND fal.details->>'idempotency_key' = v_clean_key
    ) THEN
      RETURN jsonb_build_object(
        'idempotent_replay', TRUE,
        'payment_id', NULL,
        'receipt_number', NULL,
        'amount_paid', 0,
        'advance_used', p_amount_paid,
        'settled_via_advance_only', TRUE
      );
    END IF;
  END IF;

  IF p_student_id IS NULL THEN
    RAISE EXCEPTION 'Student ID is required';
  END IF;

  IF p_payment_method NOT IN ('Cash', 'QR / Digital', 'Bank Transfer', 'Cheque') THEN
    RAISE EXCEPTION 'Invalid payment method: %', p_payment_method;
  END IF;

  IF p_amount_paid IS NULL OR p_amount_paid < 0 THEN
    RAISE EXCEPTION 'Payment amount cannot be negative';
  END IF;

  IF p_allocations IS NULL OR jsonb_typeof(p_allocations) <> 'array' THEN
    RAISE EXCEPTION 'Allocations must be a non-empty array';
  END IF;

  v_alloc_count := jsonb_array_length(p_allocations);
  IF v_alloc_count <= 0 THEN
    RAISE EXCEPTION 'At least one invoice allocation is required';
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_allocations)
  LOOP
    v_inv_id := (v_item->>'invoice_id')::UUID;
    v_cash_alloc := ROUND(COALESCE((v_item->>'allocated_amount')::NUMERIC, 0), 2);
    v_adv_alloc := ROUND(COALESCE((v_item->>'advance_allocated')::NUMERIC, 0), 2);

    IF v_inv_id IS NULL THEN
      RAISE EXCEPTION 'Each allocation must specify an invoice_id';
    END IF;

    IF v_inv_id = ANY(v_seen_ids) THEN
      RAISE EXCEPTION 'Duplicate invoice_id in allocations: %', v_inv_id;
    END IF;
    v_seen_ids := array_append(v_seen_ids, v_inv_id);

    IF v_cash_alloc < 0 OR v_adv_alloc < 0 OR (v_cash_alloc + v_adv_alloc) <= 0 THEN
      RAISE EXCEPTION 'Allocation amounts must be non-negative and total > 0 for invoice %', v_inv_id;
    END IF;

    v_total_cash := v_total_cash + v_cash_alloc;
    v_total_adv := v_total_adv + v_adv_alloc;
  END LOOP;

  IF ROUND(v_total_cash, 2) <> ROUND(p_amount_paid, 2) THEN
    RAISE EXCEPTION 'Sum of invoice cash allocations (%) must equal payment amount (%)', v_total_cash, p_amount_paid;
  END IF;

  IF (v_total_cash + v_total_adv) <= 0 THEN
    RAISE EXCEPTION 'Total payment and advance settlement must be greater than zero';
  END IF;

  IF v_total_adv > 0 THEN
    SELECT COALESCE(SUM(fp.amount_paid), 0)
    INTO v_adv_deposited
    FROM public.fee_payments fp
    WHERE fp.student_id = p_student_id
      AND fp.payment_type = 'Advance'
      AND fp.record_status = 'Active';

    SELECT COALESCE(SUM(fi.advance_applied), 0)
    INTO v_adv_applied
    FROM public.fee_invoices fi
    WHERE fi.student_id = p_student_id
      AND fi.record_status <> 'Voided';

    v_adv_available := GREATEST(0, v_adv_deposited - v_adv_applied);
    IF v_total_adv > v_adv_available THEN
      RAISE EXCEPTION 'Requested advance credit (%) exceeds available balance (%)', v_total_adv, v_adv_available;
    END IF;
  END IF;

  FOR v_inv IN
    SELECT fi.*
    FROM public.fee_invoices fi
    WHERE fi.id = ANY(v_seen_ids)
    ORDER BY fi.id
    FOR UPDATE
  LOOP
    IF v_inv.record_status = 'Voided' THEN
      RAISE EXCEPTION 'Invoice % has been voided and cannot accept payments', v_inv.invoice_number;
    END IF;

    IF v_inv.student_id <> p_student_id THEN
      RAISE EXCEPTION 'Invoice % does not belong to selected student', v_inv.invoice_number;
    END IF;

    SELECT
      ROUND(COALESCE((elem->>'allocated_amount')::NUMERIC, 0), 2),
      ROUND(COALESCE((elem->>'advance_allocated')::NUMERIC, 0), 2)
    INTO v_cash_alloc, v_adv_alloc
    FROM jsonb_array_elements(p_allocations) elem
    WHERE (elem->>'invoice_id')::UUID = v_inv.id
    LIMIT 1;

    IF (v_cash_alloc + v_adv_alloc) > v_inv.balance_amount THEN
      RAISE EXCEPTION 'Allocated amount (%) exceeds remaining balance (%) for invoice %',
        (v_cash_alloc + v_adv_alloc), v_inv.balance_amount, v_inv.invoice_number;
    END IF;
  END LOOP;

  IF (SELECT COUNT(*) FROM public.fee_invoices fi WHERE fi.id = ANY(v_seen_ids)) <> v_alloc_count THEN
    RAISE EXCEPTION 'One or more selected invoices were not found';
  END IF;

  IF p_amount_paid > 0 THEN
    SELECT id, receipt_prefix, next_receipt_number
    INTO v_settings
    FROM public.school_settings
    ORDER BY created_at ASC
    LIMIT 1
    FOR UPDATE;

    v_prefix := COALESCE(NULLIF(BTRIM(v_settings.receipt_prefix), ''), 'BMS-REC');
    v_next_num := COALESCE(v_settings.next_receipt_number, 1);

    LOOP
      v_receipt_number := v_prefix || '-' || LPAD(v_next_num::TEXT, 4, '0');
      EXIT WHEN NOT EXISTS (
        SELECT 1 FROM public.fee_payments fp WHERE fp.receipt_number = v_receipt_number
      );
      v_next_num := v_next_num + 1;
    END LOOP;

    IF v_settings.id IS NOT NULL THEN
      UPDATE public.school_settings
      SET next_receipt_number = v_next_num + 1
      WHERE id = v_settings.id;
    END IF;

    v_primary_invoice_id := v_seen_ids[1];

    INSERT INTO public.fee_payments (
      receipt_number,
      invoice_id,
      payment_type,
      student_id,
      payment_date,
      amount_paid,
      advance_used,
      payment_method,
      reference_number,
      remarks,
      received_by,
      idempotency_key,
      record_status
    )
    VALUES (
      v_receipt_number,
      v_primary_invoice_id,
      'Invoice',
      p_student_id,
      COALESCE(p_payment_date, CURRENT_DATE),
      ROUND(p_amount_paid, 2),
      ROUND(v_total_adv, 2),
      p_payment_method,
      NULLIF(BTRIM(COALESCE(p_reference_number, '')), ''),
      NULLIF(BTRIM(COALESCE(p_remarks, '')), ''),
      v_actor,
      v_clean_key,
      'Active'
    )
    RETURNING id INTO v_payment_id;
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_allocations)
  LOOP
    v_inv_id := (v_item->>'invoice_id')::UUID;
    v_cash_alloc := ROUND(COALESCE((v_item->>'allocated_amount')::NUMERIC, 0), 2);
    v_adv_alloc := ROUND(COALESCE((v_item->>'advance_allocated')::NUMERIC, 0), 2);

    SELECT fi.* INTO v_inv FROM public.fee_invoices fi WHERE fi.id = v_inv_id;

    v_new_adv := v_inv.advance_applied + v_adv_alloc;
    v_new_paid := v_inv.paid_amount + v_cash_alloc + v_adv_alloc;
    v_new_status := CASE
      WHEN v_new_paid >= v_inv.total_amount THEN 'Paid'
      WHEN v_new_paid > 0 THEN 'Partial'
      ELSE 'Unpaid'
    END;

    UPDATE public.fee_invoices
    SET advance_applied = v_new_adv,
        paid_amount = v_new_paid,
        status = v_new_status
    WHERE id = v_inv_id;

    IF v_payment_id IS NOT NULL THEN
      INSERT INTO public.fee_payment_allocations (
        payment_id,
        invoice_id,
        allocated_amount,
        advance_allocated
      )
      VALUES (
        v_payment_id,
        v_inv_id,
        v_cash_alloc,
        v_adv_alloc
      );
    END IF;
  END LOOP;

  INSERT INTO public.financial_audit_logs (
    entity_type,
    entity_id,
    action,
    actor_id,
    details
  )
  VALUES (
    CASE WHEN v_payment_id IS NOT NULL THEN 'fee_payment' ELSE 'advance_settlement' END,
    v_payment_id,
    CASE WHEN v_alloc_count > 1 THEN 'consolidated_payment' ELSE 'invoice_payment' END,
    v_actor,
    jsonb_build_object(
      'student_id', p_student_id,
      'receipt_number', v_receipt_number,
      'amount_paid', ROUND(p_amount_paid, 2),
      'advance_used', ROUND(v_total_adv, 2),
      'payment_method', p_payment_method,
      'invoice_count', v_alloc_count,
      'allocations', p_allocations,
      'idempotency_key', v_clean_key
    )
  );

  RETURN jsonb_build_object(
    'idempotent_replay', FALSE,
    'payment_id', v_payment_id,
    'receipt_number', v_receipt_number,
    'amount_paid', ROUND(p_amount_paid, 2),
    'advance_used', ROUND(v_total_adv, 2),
    'invoice_count', v_alloc_count,
    'settled_via_advance_only', (v_payment_id IS NULL)
  );
END;
$$;

-- ============================================================================
-- 6. ATOMIC PAYMENT RECONCILIATION & REVERSAL RPC
-- ============================================================================

CREATE OR REPLACE FUNCTION public.reconcile_payment(
  p_payment_id UUID,
  p_correction_type TEXT,
  p_reason TEXT,
  p_corrected_amount NUMERIC(12, 2) DEFAULT NULL,
  p_corrected_date DATE DEFAULT NULL,
  p_corrected_method TEXT DEFAULT NULL,
  p_corrected_reference TEXT DEFAULT NULL,
  p_corrected_remarks TEXT DEFAULT NULL,
  p_corrected_allocations JSONB DEFAULT NULL,
  p_idempotency_key TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor UUID;
  v_role TEXT;
  v_clean_key TEXT;
  v_clean_reason TEXT;
  v_existing_rec RECORD;
  v_orig_pay RECORD;
  v_orig_allocs_json JSONB;
  v_old_inv_ids UUID[] := ARRAY[]::UUID[];
  v_new_inv_ids UUID[] := ARRAY[]::UUID[];
  v_all_inv_ids UUID[] := ARRAY[]::UUID[];
  v_effective_allocs JSONB;
  v_item JSONB;
  v_inv_id UUID;
  v_cash_alloc NUMERIC(12, 2);
  v_adv_alloc NUMERIC(12, 2);
  v_new_amount NUMERIC(12, 2);
  v_new_date DATE;
  v_new_method TEXT;
  v_new_ref TEXT;
  v_new_remarks TEXT;
  v_total_new_cash NUMERIC(12, 2) := 0;
  v_total_new_adv NUMERIC(12, 2) := 0;
  v_adv_deposited NUMERIC(12, 2) := 0;
  v_adv_applied NUMERIC(12, 2) := 0;
  v_adv_available NUMERIC(12, 2) := 0;
  v_inv RECORD;
  v_new_adv NUMERIC(12, 2);
  v_new_paid NUMERIC(12, 2);
  v_new_status TEXT;
  v_settings RECORD;
  v_prefix TEXT;
  v_next_num INTEGER;
  v_new_receipt TEXT;
  v_new_payment_id UUID := NULL;
  v_rec_id UUID;
  v_orig_snapshot JSONB;
  v_corr_snapshot JSONB;
  v_alloc_rec RECORD;
BEGIN
  v_actor := (SELECT auth.uid());
  v_role := (SELECT private.current_user_role());

  IF v_role IS NULL OR v_role NOT IN ('Administrator', 'Principal') THEN
    RAISE EXCEPTION 'Only authorized administrators can reconcile financial transactions';
  END IF;

  IF p_correction_type NOT IN (
    'payment_amount',
    'payment_date',
    'payment_method',
    'payment_allocation',
    'duplicate_reversal'
  ) THEN
    RAISE EXCEPTION 'Invalid payment correction type: %', p_correction_type;
  END IF;

  v_clean_reason := BTRIM(COALESCE(p_reason, ''));
  IF length(v_clean_reason) < 5 THEN
    RAISE EXCEPTION 'A detailed reason (at least 5 characters) is required for reconciliation';
  END IF;

  v_clean_key := NULLIF(BTRIM(COALESCE(p_idempotency_key, '')), '');
  IF v_clean_key IS NOT NULL THEN
    SELECT fr.* INTO v_existing_rec
    FROM public.financial_reconciliations fr
    WHERE fr.idempotency_key = v_clean_key
    LIMIT 1;

    IF FOUND THEN
      RETURN jsonb_build_object(
        'idempotent_replay', TRUE,
        'reconciliation_id', v_existing_rec.id,
        'original_payment_id', v_existing_rec.original_entity_id,
        'replacement_payment_id', v_existing_rec.replacement_entity_id,
        'replacement_receipt_number', v_existing_rec.corrected_snapshot->>'receipt_number',
        'correction_type', v_existing_rec.correction_type
      );
    END IF;
  END IF;

  SELECT fp.* INTO v_orig_pay
  FROM public.fee_payments fp
  WHERE fp.id = p_payment_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payment transaction not found';
  END IF;

  IF v_orig_pay.record_status <> 'Active' THEN
    RAISE EXCEPTION 'Payment % has already been % and cannot be reconciled again',
      v_orig_pay.receipt_number, v_orig_pay.record_status;
  END IF;

  -- Snapshot existing allocations (with single-invoice fallback for legacy rows)
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'invoice_id', a.invoice_id,
        'allocated_amount', a.allocated_amount,
        'advance_allocated', a.advance_allocated
      )
      ORDER BY a.created_at
    ),
    '[]'::jsonb
  )
  INTO v_orig_allocs_json
  FROM public.fee_payment_allocations a
  WHERE a.payment_id = v_orig_pay.id;

  IF jsonb_array_length(v_orig_allocs_json) = 0 AND v_orig_pay.payment_type = 'Invoice' AND v_orig_pay.invoice_id IS NOT NULL THEN
    v_orig_allocs_json := jsonb_build_array(
      jsonb_build_object(
        'invoice_id', v_orig_pay.invoice_id,
        'allocated_amount', v_orig_pay.amount_paid,
        'advance_allocated', COALESCE(v_orig_pay.advance_used, 0)
      )
    );
  END IF;

  v_orig_snapshot := jsonb_build_object(
    'id', v_orig_pay.id,
    'receipt_number', v_orig_pay.receipt_number,
    'payment_type', v_orig_pay.payment_type,
    'student_id', v_orig_pay.student_id,
    'payment_date', v_orig_pay.payment_date,
    'amount_paid', v_orig_pay.amount_paid,
    'advance_used', v_orig_pay.advance_used,
    'payment_method', v_orig_pay.payment_method,
    'reference_number', v_orig_pay.reference_number,
    'remarks', v_orig_pay.remarks,
    'allocations', v_orig_allocs_json
  );

  -- Compute effective values when not reversing
  IF p_correction_type <> 'duplicate_reversal' THEN
    v_new_amount := ROUND(COALESCE(p_corrected_amount, v_orig_pay.amount_paid), 2);
    v_new_date := COALESCE(p_corrected_date, v_orig_pay.payment_date);
    v_new_method := COALESCE(p_corrected_method, v_orig_pay.payment_method);
    v_new_ref := CASE
      WHEN p_corrected_reference IS NULL THEN v_orig_pay.reference_number
      ELSE NULLIF(BTRIM(p_corrected_reference), '')
    END;
    v_new_remarks := CASE
      WHEN p_corrected_remarks IS NULL THEN v_orig_pay.remarks
      ELSE NULLIF(BTRIM(p_corrected_remarks), '')
    END;

    IF v_new_amount <= 0 THEN
      RAISE EXCEPTION 'Corrected payment amount must be greater than zero (use Duplicate Payment Reversal to void)';
    END IF;

    IF v_new_method NOT IN ('Cash', 'QR / Digital', 'Bank Transfer', 'Cheque') THEN
      RAISE EXCEPTION 'Invalid payment method: %', v_new_method;
    END IF;

    IF v_orig_pay.payment_type = 'Invoice' THEN
      IF p_corrected_allocations IS NOT NULL THEN
        IF jsonb_typeof(p_corrected_allocations) <> 'array' OR jsonb_array_length(p_corrected_allocations) = 0 THEN
          RAISE EXCEPTION 'Corrected allocations must be a non-empty array for invoice payments';
        END IF;
        v_effective_allocs := p_corrected_allocations;
      ELSE
        v_effective_allocs := v_orig_allocs_json;
      END IF;
    ELSE
      v_effective_allocs := '[]'::jsonb;
    END IF;
  ELSE
    v_effective_allocs := '[]'::jsonb;
  END IF;

  -- Branch 1: Advance Deposit Payment Reconciliation / Reversal
  IF v_orig_pay.payment_type = 'Advance' THEN
    SELECT COALESCE(SUM(fp.amount_paid), 0)
    INTO v_adv_deposited
    FROM public.fee_payments fp
    WHERE fp.student_id = v_orig_pay.student_id
      AND fp.payment_type = 'Advance'
      AND fp.record_status = 'Active'
      AND fp.id <> v_orig_pay.id;

    SELECT COALESCE(SUM(fi.advance_applied), 0)
    INTO v_adv_applied
    FROM public.fee_invoices fi
    WHERE fi.student_id = v_orig_pay.student_id
      AND fi.record_status <> 'Voided';

    IF p_correction_type = 'duplicate_reversal' THEN
      IF v_adv_deposited < v_adv_applied THEN
        RAISE EXCEPTION 'Cannot reverse advance deposit %: advance credit is already applied to invoices',
          v_orig_pay.receipt_number;
      END IF;

      UPDATE public.fee_payments
      SET record_status = 'Reversed',
          reconciliation_reason = v_clean_reason,
          reconciled_at = NOW(),
          reconciled_by = v_actor
      WHERE id = v_orig_pay.id;

      v_corr_snapshot := jsonb_build_object('record_status', 'Reversed', 'amount_paid', 0);
    ELSE
      IF (v_adv_deposited + v_new_amount) < v_adv_applied THEN
        RAISE EXCEPTION 'Corrected advance amount (%) leaves insufficient credit for already-applied invoices (%)',
          v_new_amount, v_adv_applied;
      END IF;

      SELECT id, receipt_prefix, next_receipt_number
      INTO v_settings
      FROM public.school_settings
      ORDER BY created_at ASC
      LIMIT 1
      FOR UPDATE;

      v_prefix := COALESCE(NULLIF(BTRIM(v_settings.receipt_prefix), ''), 'BMS-REC');
      v_next_num := COALESCE(v_settings.next_receipt_number, 1);

      LOOP
        v_new_receipt := v_prefix || '-' || LPAD(v_next_num::TEXT, 4, '0');
        EXIT WHEN NOT EXISTS (SELECT 1 FROM public.fee_payments fp WHERE fp.receipt_number = v_new_receipt);
        v_next_num := v_next_num + 1;
      END LOOP;

      IF v_settings.id IS NOT NULL THEN
        UPDATE public.school_settings SET next_receipt_number = v_next_num + 1 WHERE id = v_settings.id;
      END IF;

      INSERT INTO public.fee_payments (
        receipt_number, invoice_id, payment_type, student_id, payment_date,
        amount_paid, advance_used, payment_method, reference_number, remarks,
        received_by, record_status, reconciled_from_payment_id, reconciliation_reason,
        reconciled_at, reconciled_by
      )
      VALUES (
        v_new_receipt, NULL, 'Advance', v_orig_pay.student_id, v_new_date,
        v_new_amount, 0, v_new_method, v_new_ref, v_new_remarks,
        v_actor, 'Active', v_orig_pay.id, v_clean_reason, NOW(), v_actor
      )
      RETURNING id INTO v_new_payment_id;

      UPDATE public.fee_payments
      SET record_status = 'Corrected',
          reconciled_by_payment_id = v_new_payment_id,
          reconciliation_reason = v_clean_reason,
          reconciled_at = NOW(),
          reconciled_by = v_actor
      WHERE id = v_orig_pay.id;

      v_corr_snapshot := jsonb_build_object(
        'id', v_new_payment_id,
        'receipt_number', v_new_receipt,
        'payment_type', 'Advance',
        'payment_date', v_new_date,
        'amount_paid', v_new_amount,
        'payment_method', v_new_method,
        'reference_number', v_new_ref,
        'remarks', v_new_remarks,
        'allocations', '[]'::jsonb
      );
    END IF;
  ELSE
    -- Branch 2: Invoice Payment Reconciliation / Reversal
    FOR v_item IN SELECT * FROM jsonb_array_elements(v_orig_allocs_json)
    LOOP
      v_inv_id := (v_item->>'invoice_id')::UUID;
      IF v_inv_id IS NOT NULL AND NOT (v_inv_id = ANY(v_old_inv_ids)) THEN
        v_old_inv_ids := array_append(v_old_inv_ids, v_inv_id);
      END IF;
      IF v_inv_id IS NOT NULL AND NOT (v_inv_id = ANY(v_all_inv_ids)) THEN
        v_all_inv_ids := array_append(v_all_inv_ids, v_inv_id);
      END IF;
    END LOOP;

    IF p_correction_type <> 'duplicate_reversal' THEN
      FOR v_item IN SELECT * FROM jsonb_array_elements(v_effective_allocs)
      LOOP
        v_inv_id := (v_item->>'invoice_id')::UUID;
        v_cash_alloc := ROUND(COALESCE((v_item->>'allocated_amount')::NUMERIC, 0), 2);
        v_adv_alloc := ROUND(COALESCE((v_item->>'advance_allocated')::NUMERIC, 0), 2);

        IF v_inv_id IS NULL THEN
          RAISE EXCEPTION 'Each corrected allocation must specify an invoice_id';
        END IF;
        IF v_inv_id = ANY(v_new_inv_ids) THEN
          RAISE EXCEPTION 'Duplicate invoice_id in corrected allocations: %', v_inv_id;
        END IF;
        v_new_inv_ids := array_append(v_new_inv_ids, v_inv_id);
        IF NOT (v_inv_id = ANY(v_all_inv_ids)) THEN
          v_all_inv_ids := array_append(v_all_inv_ids, v_inv_id);
        END IF;

        IF v_cash_alloc < 0 OR v_adv_alloc < 0 OR (v_cash_alloc + v_adv_alloc) <= 0 THEN
          RAISE EXCEPTION 'Corrected allocation amounts must be non-negative and total > 0';
        END IF;
        v_total_new_cash := v_total_new_cash + v_cash_alloc;
        v_total_new_adv := v_total_new_adv + v_adv_alloc;
      END LOOP;

      IF ROUND(v_total_new_cash, 2) <> ROUND(v_new_amount, 2) THEN
        RAISE EXCEPTION 'Sum of corrected invoice cash allocations (%) must equal corrected payment amount (%)',
          v_total_new_cash, v_new_amount;
      END IF;
    END IF;

    -- Lock all affected invoices (old + new) in deterministic UUID order
    FOR v_inv IN
      SELECT fi.*
      FROM public.fee_invoices fi
      WHERE fi.id = ANY(v_all_inv_ids)
      ORDER BY fi.id
      FOR UPDATE
    LOOP
      NULL;
    END LOOP;

    -- Reverse original allocations from old invoices
    FOR v_item IN SELECT * FROM jsonb_array_elements(v_orig_allocs_json)
    LOOP
      v_inv_id := (v_item->>'invoice_id')::UUID;
      v_cash_alloc := ROUND(COALESCE((v_item->>'allocated_amount')::NUMERIC, 0), 2);
      v_adv_alloc := ROUND(COALESCE((v_item->>'advance_allocated')::NUMERIC, 0), 2);

      SELECT fi.* INTO v_inv FROM public.fee_invoices fi WHERE fi.id = v_inv_id;
      IF FOUND THEN
        v_new_adv := GREATEST(0, v_inv.advance_applied - v_adv_alloc);
        v_new_paid := GREATEST(0, v_inv.paid_amount - (v_cash_alloc + v_adv_alloc));
        v_new_status := CASE
          WHEN v_new_paid >= v_inv.total_amount AND v_inv.total_amount > 0 THEN 'Paid'
          WHEN v_new_paid > 0 THEN 'Partial'
          ELSE 'Unpaid'
        END;

        UPDATE public.fee_invoices
        SET advance_applied = v_new_adv,
            paid_amount = v_new_paid,
            status = v_new_status
        WHERE id = v_inv_id;
      END IF;
    END LOOP;

    IF p_correction_type = 'duplicate_reversal' THEN
      UPDATE public.fee_payments
      SET record_status = 'Reversed',
          reconciliation_reason = v_clean_reason,
          reconciled_at = NOW(),
          reconciled_by = v_actor
      WHERE id = v_orig_pay.id;

      v_corr_snapshot := jsonb_build_object(
        'record_status', 'Reversed',
        'amount_paid', 0,
        'advance_used', 0,
        'allocations', '[]'::jsonb
      );
    ELSE
      -- Check available advance credit after reversing old allocations
      IF v_total_new_adv > 0 THEN
        SELECT COALESCE(SUM(fp.amount_paid), 0)
        INTO v_adv_deposited
        FROM public.fee_payments fp
        WHERE fp.student_id = v_orig_pay.student_id
          AND fp.payment_type = 'Advance'
          AND fp.record_status = 'Active';

        SELECT COALESCE(SUM(fi.advance_applied), 0)
        INTO v_adv_applied
        FROM public.fee_invoices fi
        WHERE fi.student_id = v_orig_pay.student_id
          AND fi.record_status <> 'Voided';

        v_adv_available := GREATEST(0, v_adv_deposited - v_adv_applied);
        IF v_total_new_adv > v_adv_available THEN
          RAISE EXCEPTION 'Requested advance credit (%) exceeds available credit (%)', v_total_new_adv, v_adv_available;
        END IF;
      END IF;

      -- Validate target invoices (same student, Active, within balance)
      FOR v_item IN SELECT * FROM jsonb_array_elements(v_effective_allocs)
      LOOP
        v_inv_id := (v_item->>'invoice_id')::UUID;
        v_cash_alloc := ROUND(COALESCE((v_item->>'allocated_amount')::NUMERIC, 0), 2);
        v_adv_alloc := ROUND(COALESCE((v_item->>'advance_allocated')::NUMERIC, 0), 2);

        SELECT fi.* INTO v_inv FROM public.fee_invoices fi WHERE fi.id = v_inv_id;
        IF NOT FOUND THEN
          RAISE EXCEPTION 'Target invoice not found: %', v_inv_id;
        END IF;
        IF v_inv.record_status = 'Voided' THEN
          RAISE EXCEPTION 'Target invoice % is voided and cannot accept allocations', v_inv.invoice_number;
        END IF;
        IF v_inv.student_id <> v_orig_pay.student_id THEN
          RAISE EXCEPTION 'Target invoice % belongs to a different student', v_inv.invoice_number;
        END IF;
        IF (v_cash_alloc + v_adv_alloc) > v_inv.balance_amount THEN
          RAISE EXCEPTION 'Allocation (%) exceeds remaining balance (%) for invoice %',
            (v_cash_alloc + v_adv_alloc), v_inv.balance_amount, v_inv.invoice_number;
        END IF;
      END LOOP;

      -- Allocate next receipt number
      SELECT id, receipt_prefix, next_receipt_number
      INTO v_settings
      FROM public.school_settings
      ORDER BY created_at ASC
      LIMIT 1
      FOR UPDATE;

      v_prefix := COALESCE(NULLIF(BTRIM(v_settings.receipt_prefix), ''), 'BMS-REC');
      v_next_num := COALESCE(v_settings.next_receipt_number, 1);

      LOOP
        v_new_receipt := v_prefix || '-' || LPAD(v_next_num::TEXT, 4, '0');
        EXIT WHEN NOT EXISTS (SELECT 1 FROM public.fee_payments fp WHERE fp.receipt_number = v_new_receipt);
        v_next_num := v_next_num + 1;
      END LOOP;

      IF v_settings.id IS NOT NULL THEN
        UPDATE public.school_settings SET next_receipt_number = v_next_num + 1 WHERE id = v_settings.id;
      END IF;

      INSERT INTO public.fee_payments (
        receipt_number, invoice_id, payment_type, student_id, payment_date,
        amount_paid, advance_used, payment_method, reference_number, remarks,
        received_by, record_status, reconciled_from_payment_id, reconciliation_reason,
        reconciled_at, reconciled_by
      )
      VALUES (
        v_new_receipt, v_new_inv_ids[1], 'Invoice', v_orig_pay.student_id, v_new_date,
        v_new_amount, ROUND(v_total_new_adv, 2), v_new_method, v_new_ref, v_new_remarks,
        v_actor, 'Active', v_orig_pay.id, v_clean_reason, NOW(), v_actor
      )
      RETURNING id INTO v_new_payment_id;

      -- Apply new allocations
      FOR v_item IN SELECT * FROM jsonb_array_elements(v_effective_allocs)
      LOOP
        v_inv_id := (v_item->>'invoice_id')::UUID;
        v_cash_alloc := ROUND(COALESCE((v_item->>'allocated_amount')::NUMERIC, 0), 2);
        v_adv_alloc := ROUND(COALESCE((v_item->>'advance_allocated')::NUMERIC, 0), 2);

        SELECT fi.* INTO v_inv FROM public.fee_invoices fi WHERE fi.id = v_inv_id;
        v_new_adv := v_inv.advance_applied + v_adv_alloc;
        v_new_paid := v_inv.paid_amount + v_cash_alloc + v_adv_alloc;
        v_new_status := CASE
          WHEN v_new_paid >= v_inv.total_amount THEN 'Paid'
          WHEN v_new_paid > 0 THEN 'Partial'
          ELSE 'Unpaid'
        END;

        UPDATE public.fee_invoices
        SET advance_applied = v_new_adv,
            paid_amount = v_new_paid,
            status = v_new_status
        WHERE id = v_inv_id;

        INSERT INTO public.fee_payment_allocations (
          payment_id, invoice_id, allocated_amount, advance_allocated
        )
        VALUES (
          v_new_payment_id, v_inv_id, v_cash_alloc, v_adv_alloc
        );
      END LOOP;

      UPDATE public.fee_payments
      SET record_status = 'Corrected',
          reconciled_by_payment_id = v_new_payment_id,
          reconciliation_reason = v_clean_reason,
          reconciled_at = NOW(),
          reconciled_by = v_actor
      WHERE id = v_orig_pay.id;

      v_corr_snapshot := jsonb_build_object(
        'id', v_new_payment_id,
        'receipt_number', v_new_receipt,
        'payment_type', 'Invoice',
        'payment_date', v_new_date,
        'amount_paid', v_new_amount,
        'advance_used', ROUND(v_total_new_adv, 2),
        'payment_method', v_new_method,
        'reference_number', v_new_ref,
        'remarks', v_new_remarks,
        'allocations', v_effective_allocs
      );
    END IF;
  END IF;

  INSERT INTO public.financial_reconciliations (
    entity_type, original_entity_id, replacement_entity_id, correction_type,
    reason, original_snapshot, corrected_snapshot, idempotency_key, performed_by
  )
  VALUES (
    'payment', v_orig_pay.id, v_new_payment_id, p_correction_type,
    v_clean_reason, v_orig_snapshot, v_corr_snapshot, v_clean_key, v_actor
  )
  RETURNING id INTO v_rec_id;

  INSERT INTO public.financial_audit_logs (
    entity_type, entity_id, action, actor_id, details
  )
  VALUES (
    'financial_reconciliation',
    v_rec_id,
    p_correction_type,
    v_actor,
    jsonb_build_object(
      'entity_type', 'payment',
      'original_payment_id', v_orig_pay.id,
      'original_receipt_number', v_orig_pay.receipt_number,
      'replacement_payment_id', v_new_payment_id,
      'replacement_receipt_number', v_new_receipt,
      'reason', v_clean_reason
    )
  );

  RETURN jsonb_build_object(
    'idempotent_replay', FALSE,
    'reconciliation_id', v_rec_id,
    'original_payment_id', v_orig_pay.id,
    'replacement_payment_id', v_new_payment_id,
    'replacement_receipt_number', v_new_receipt,
    'correction_type', p_correction_type
  );
END;
$$;

REVOKE ALL ON FUNCTION public.reconcile_payment(UUID, TEXT, TEXT, NUMERIC, DATE, TEXT, TEXT, TEXT, JSONB, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reconcile_payment(UUID, TEXT, TEXT, NUMERIC, DATE, TEXT, TEXT, TEXT, JSONB, TEXT) TO authenticated, service_role;

-- ============================================================================
-- 7. ATOMIC INVOICE RECONCILIATION & VOID RPC
-- ============================================================================

CREATE OR REPLACE FUNCTION public.reconcile_invoice(
  p_invoice_id UUID,
  p_correction_type TEXT,
  p_reason TEXT,
  p_billing_month_bs INTEGER DEFAULT NULL,
  p_billing_year_bs INTEGER DEFAULT NULL,
  p_invoice_title TEXT DEFAULT NULL,
  p_line_items JSONB DEFAULT NULL,
  p_discount_amount NUMERIC(12, 2) DEFAULT NULL,
  p_scholarship_label TEXT DEFAULT NULL,
  p_remarks TEXT DEFAULT NULL,
  p_idempotency_key TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor UUID;
  v_role TEXT;
  v_clean_key TEXT;
  v_clean_reason TEXT;
  v_existing_rec RECORD;
  v_inv RECORD;
  v_orig_snapshot JSONB;
  v_corr_snapshot JSONB;
  v_rec_id UUID;
  v_month INTEGER;
  v_year INTEGER;
  v_title TEXT;
  v_items JSONB;
  v_item JSONB;
  v_item_amt NUMERIC(12, 2);
  v_item_name TEXT;
  v_item_type TEXT;
  v_tuition NUMERIC(12, 2) := 0;
  v_admission NUMERIC(12, 2) := 0;
  v_exam NUMERIC(12, 2) := 0;
  v_other NUMERIC(12, 2) := 0;
  v_gross NUMERIC(12, 2) := 0;
  v_discount NUMERIC(12, 2);
  v_total NUMERIC(12, 2);
  v_status TEXT;
  v_schol_label TEXT;
  v_remarks TEXT;
BEGIN
  v_actor := (SELECT auth.uid());
  v_role := (SELECT private.current_user_role());

  IF v_role IS NULL OR v_role NOT IN ('Administrator', 'Principal') THEN
    RAISE EXCEPTION 'Only authorized administrators can reconcile invoices';
  END IF;

  IF p_correction_type NOT IN ('invoice_correction', 'invoice_void') THEN
    RAISE EXCEPTION 'Invalid invoice correction type: %', p_correction_type;
  END IF;

  v_clean_reason := BTRIM(COALESCE(p_reason, ''));
  IF length(v_clean_reason) < 5 THEN
    RAISE EXCEPTION 'A detailed reason (at least 5 characters) is required for reconciliation';
  END IF;

  v_clean_key := NULLIF(BTRIM(COALESCE(p_idempotency_key, '')), '');
  IF v_clean_key IS NOT NULL THEN
    SELECT fr.* INTO v_existing_rec
    FROM public.financial_reconciliations fr
    WHERE fr.idempotency_key = v_clean_key
    LIMIT 1;

    IF FOUND THEN
      RETURN jsonb_build_object(
        'idempotent_replay', TRUE,
        'reconciliation_id', v_existing_rec.id,
        'invoice_id', v_existing_rec.original_entity_id,
        'correction_type', v_existing_rec.correction_type
      );
    END IF;
  END IF;

  SELECT fi.* INTO v_inv
  FROM public.fee_invoices fi
  WHERE fi.id = p_invoice_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invoice not found';
  END IF;

  IF v_inv.record_status = 'Voided' THEN
    RAISE EXCEPTION 'Invoice % is already voided', v_inv.invoice_number;
  END IF;

  v_orig_snapshot := jsonb_build_object(
    'id', v_inv.id,
    'invoice_number', v_inv.invoice_number,
    'invoice_title', v_inv.invoice_title,
    'billing_month_bs', v_inv.billing_month_bs,
    'billing_year_bs', v_inv.billing_year_bs,
    'line_items', v_inv.line_items,
    'discount_amount', v_inv.discount_amount,
    'scholarship_label', v_inv.scholarship_label,
    'total_amount', v_inv.total_amount,
    'paid_amount', v_inv.paid_amount,
    'balance_amount', v_inv.balance_amount,
    'status', v_inv.status,
    'record_status', v_inv.record_status,
    'remarks', v_inv.remarks
  );

  IF p_correction_type = 'invoice_void' THEN
    IF v_inv.paid_amount > 0 OR v_inv.advance_applied > 0 THEN
      RAISE EXCEPTION 'Cannot void invoice % because payments or advance settlements (%) have been applied. Reverse linked payments first.',
        v_inv.invoice_number, v_inv.paid_amount;
    END IF;

    UPDATE public.fee_invoices
    SET record_status = 'Voided',
        reconciliation_reason = v_clean_reason,
        reconciled_at = NOW(),
        reconciled_by = v_actor
    WHERE id = v_inv.id;

    v_corr_snapshot := jsonb_build_object('record_status', 'Voided', 'total_amount', 0);
  ELSE
    v_month := COALESCE(p_billing_month_bs, v_inv.billing_month_bs);
    v_year := COALESCE(p_billing_year_bs, v_inv.billing_year_bs);
    IF v_month < 1 OR v_month > 12 THEN
      RAISE EXCEPTION 'Billing month (BS) must be between 1 and 12';
    END IF;
    IF v_year < 2070 THEN
      RAISE EXCEPTION 'Billing year (BS) must be >= 2070';
    END IF;

    v_title := CASE
      WHEN p_invoice_title IS NULL THEN v_inv.invoice_title
      ELSE NULLIF(BTRIM(p_invoice_title), '')
    END;

    v_discount := ROUND(COALESCE(p_discount_amount, v_inv.discount_amount), 2);
    IF v_discount < 0 THEN
      RAISE EXCEPTION 'Discount amount cannot be negative';
    END IF;

    v_schol_label := CASE
      WHEN p_scholarship_label IS NULL THEN v_inv.scholarship_label
      ELSE NULLIF(BTRIM(p_scholarship_label), '')
    END;

    v_remarks := CASE
      WHEN p_remarks IS NULL THEN v_inv.remarks
      ELSE NULLIF(BTRIM(p_remarks), '')
    END;

    IF p_line_items IS NOT NULL THEN
      IF jsonb_typeof(p_line_items) <> 'array' OR jsonb_array_length(p_line_items) = 0 THEN
        RAISE EXCEPTION 'At least one fee category line item is required';
      END IF;
      v_items := p_line_items;
    ELSE
      v_items := v_inv.line_items;
    END IF;

    IF jsonb_typeof(v_items) = 'array' AND jsonb_array_length(v_items) > 0 THEN
      FOR v_item IN SELECT * FROM jsonb_array_elements(v_items)
      LOOP
        v_item_amt := ROUND(COALESCE((v_item->>'amount')::NUMERIC, 0), 2);
        IF v_item_amt < 0 THEN
          RAISE EXCEPTION 'Fee line item amount cannot be negative';
        END IF;
        v_gross := v_gross + v_item_amt;
        v_item_name := COALESCE(v_item->>'name', '');
        v_item_type := COALESCE(v_item->>'fee_type', '');
        IF v_item_type = 'Monthly' OR v_item_name ILIKE '%Monthly%' THEN
          v_tuition := v_tuition + v_item_amt;
        ELSIF v_item_type = 'Admission' OR v_item_name ILIKE '%Admission%' THEN
          v_admission := v_admission + v_item_amt;
        ELSIF v_item_type = 'Examination' OR v_item_name ILIKE '%Exam%' THEN
          v_exam := v_exam + v_item_amt;
        ELSE
          v_other := v_other + v_item_amt;
        END IF;
      END LOOP;
    ELSE
      v_tuition := v_inv.tuition_amount;
      v_admission := v_inv.admission_amount;
      v_exam := v_inv.exam_amount;
      v_other := v_inv.other_amount + v_inv.custom_charge_amount;
      v_gross := v_tuition + v_admission + v_exam + v_other;
    END IF;

    v_total := GREATEST(0, ROUND(v_gross - v_discount, 2));
    IF v_total < v_inv.paid_amount THEN
      RAISE EXCEPTION 'Corrected invoice net total (%) cannot be less than already-settled amount (%)',
        v_total, v_inv.paid_amount;
    END IF;

    v_status := CASE
      WHEN v_inv.paid_amount >= v_total THEN 'Paid'
      WHEN v_inv.paid_amount > 0 THEN 'Partial'
      ELSE 'Unpaid'
    END;

    UPDATE public.fee_invoices
    SET billing_month_bs = v_month,
        billing_year_bs = v_year,
        invoice_title = v_title,
        line_items = v_items,
        tuition_amount = v_tuition,
        admission_amount = v_admission,
        exam_amount = v_exam,
        other_amount = v_other,
        custom_charge_amount = 0,
        discount_amount = v_discount,
        scholarship_label = v_schol_label,
        total_amount = v_total,
        status = v_status,
        remarks = v_remarks,
        record_status = 'Active',
        reconciliation_reason = v_clean_reason,
        reconciled_at = NOW(),
        reconciled_by = v_actor
    WHERE id = v_inv.id;

    v_corr_snapshot := jsonb_build_object(
      'invoice_title', v_title,
      'billing_month_bs', v_month,
      'billing_year_bs', v_year,
      'line_items', v_items,
      'discount_amount', v_discount,
      'scholarship_label', v_schol_label,
      'total_amount', v_total,
      'status', v_status,
      'remarks', v_remarks
    );
  END IF;

  INSERT INTO public.financial_reconciliations (
    entity_type, original_entity_id, replacement_entity_id, correction_type,
    reason, original_snapshot, corrected_snapshot, idempotency_key, performed_by
  )
  VALUES (
    'invoice', v_inv.id, NULL, p_correction_type,
    v_clean_reason, v_orig_snapshot, v_corr_snapshot, v_clean_key, v_actor
  )
  RETURNING id INTO v_rec_id;

  INSERT INTO public.financial_audit_logs (
    entity_type, entity_id, action, actor_id, details
  )
  VALUES (
    'financial_reconciliation',
    v_rec_id,
    p_correction_type,
    v_actor,
    jsonb_build_object(
      'entity_type', 'invoice',
      'invoice_id', v_inv.id,
      'invoice_number', v_inv.invoice_number,
      'reason', v_clean_reason
    )
  );

  RETURN jsonb_build_object(
    'idempotent_replay', FALSE,
    'reconciliation_id', v_rec_id,
    'invoice_id', v_inv.id,
    'correction_type', p_correction_type
  );
END;
$$;

REVOKE ALL ON FUNCTION public.reconcile_invoice(UUID, TEXT, TEXT, INTEGER, INTEGER, TEXT, JSONB, NUMERIC, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reconcile_invoice(UUID, TEXT, TEXT, INTEGER, INTEGER, TEXT, JSONB, NUMERIC, TEXT, TEXT, TEXT) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.protect_admin_accounts() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.prevent_financial_record_deletion() FROM PUBLIC, anon, authenticated;
