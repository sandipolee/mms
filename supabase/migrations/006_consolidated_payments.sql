-- Migration 006: Consolidated Multi-Invoice Payment Allocations, Atomic RPC, and Immutable Financial Audit Log

-- ============================================================================
-- 1. FEE PAYMENT ALLOCATIONS (One Payment/Receipt -> Many Invoices)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.fee_payment_allocations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id UUID NOT NULL REFERENCES public.fee_payments(id) ON DELETE CASCADE,
  invoice_id UUID NOT NULL REFERENCES public.fee_invoices(id) ON DELETE RESTRICT,
  allocated_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (allocated_amount >= 0),
  advance_allocated NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (advance_allocated >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_allocation_positive CHECK ((allocated_amount + advance_allocated) > 0),
  CONSTRAINT uq_payment_invoice_allocation UNIQUE (payment_id, invoice_id)
);

CREATE INDEX IF NOT EXISTS idx_fee_payment_allocations_payment
  ON public.fee_payment_allocations(payment_id);

CREATE INDEX IF NOT EXISTS idx_fee_payment_allocations_invoice
  ON public.fee_payment_allocations(invoice_id);

-- ============================================================================
-- 2. EXTEND FEE_PAYMENTS FOR CONSOLIDATED PAYMENTS & IDEMPOTENCY
-- ============================================================================

ALTER TABLE public.fee_payments
  ADD COLUMN IF NOT EXISTS advance_used NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (advance_used >= 0),
  ADD COLUMN IF NOT EXISTS idempotency_key TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS uq_fee_payments_idempotency_key
  ON public.fee_payments(idempotency_key)
  WHERE idempotency_key IS NOT NULL;

-- Backfill allocations for existing single-invoice payments
INSERT INTO public.fee_payment_allocations (payment_id, invoice_id, allocated_amount, advance_allocated)
SELECT fp.id, fp.invoice_id, fp.amount_paid, 0
FROM public.fee_payments fp
WHERE fp.payment_type = 'Invoice'
  AND fp.invoice_id IS NOT NULL
ON CONFLICT (payment_id, invoice_id) DO NOTHING;

-- ============================================================================
-- 3. IMMUTABLE FINANCIAL AUDIT LOGS
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.financial_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type TEXT NOT NULL,
  entity_id UUID,
  action TEXT NOT NULL,
  actor_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_financial_audit_logs_entity
  ON public.financial_audit_logs(entity_type, entity_id);

CREATE INDEX IF NOT EXISTS idx_financial_audit_logs_created_at
  ON public.financial_audit_logs(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_financial_audit_logs_actor
  ON public.financial_audit_logs(actor_id);

-- ============================================================================
-- 4. GRANTS & ROW LEVEL SECURITY (Additive idempotent policy creation)
-- ============================================================================

GRANT SELECT, INSERT, UPDATE, DELETE ON public.fee_payment_allocations TO authenticated;
GRANT ALL ON public.fee_payment_allocations TO service_role;

GRANT SELECT, INSERT ON public.financial_audit_logs TO authenticated;
GRANT ALL ON public.financial_audit_logs TO service_role;

ALTER TABLE public.fee_payment_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.financial_audit_logs ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'fee_payment_allocations' AND policyname = 'fee_payment_allocations_select'
  ) THEN
    CREATE POLICY "fee_payment_allocations_select" ON public.fee_payment_allocations
      FOR SELECT TO authenticated
      USING ((SELECT private.current_user_role()) IN ('Administrator', 'Principal', 'Accountant', 'Receptionist'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'fee_payment_allocations' AND policyname = 'fee_payment_allocations_insert'
  ) THEN
    CREATE POLICY "fee_payment_allocations_insert" ON public.fee_payment_allocations
      FOR INSERT TO authenticated
      WITH CHECK ((SELECT private.current_user_role()) IN ('Administrator', 'Principal', 'Accountant', 'Receptionist'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'fee_payment_allocations' AND policyname = 'fee_payment_allocations_update'
  ) THEN
    CREATE POLICY "fee_payment_allocations_update" ON public.fee_payment_allocations
      FOR UPDATE TO authenticated
      USING ((SELECT private.current_user_role()) IN ('Administrator', 'Principal', 'Accountant'))
      WITH CHECK ((SELECT private.current_user_role()) IN ('Administrator', 'Principal', 'Accountant'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'fee_payment_allocations' AND policyname = 'fee_payment_allocations_delete'
  ) THEN
    CREATE POLICY "fee_payment_allocations_delete" ON public.fee_payment_allocations
      FOR DELETE TO authenticated
      USING ((SELECT private.current_user_role()) IN ('Administrator', 'Principal', 'Accountant'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'financial_audit_logs' AND policyname = 'financial_audit_logs_select'
  ) THEN
    CREATE POLICY "financial_audit_logs_select" ON public.financial_audit_logs
      FOR SELECT TO authenticated
      USING ((SELECT private.current_user_role()) IN ('Administrator', 'Principal', 'Accountant', 'Receptionist'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'financial_audit_logs' AND policyname = 'financial_audit_logs_insert'
  ) THEN
    CREATE POLICY "financial_audit_logs_insert" ON public.financial_audit_logs
      FOR INSERT TO authenticated
      WITH CHECK ((SELECT private.current_user_role()) IN ('Administrator', 'Principal', 'Accountant', 'Receptionist'));
  END IF;
END $$;

-- ============================================================================
-- 5. ATOMIC CONSOLIDATED PAYMENT RPC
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

  -- Idempotency check (prevents duplicate submissions on double-click or retry)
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

  -- Validate allocation array structure and totals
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

  -- Check available advance credit if advance is applied
  IF v_total_adv > 0 THEN
    SELECT COALESCE(SUM(fp.amount_paid), 0)
    INTO v_adv_deposited
    FROM public.fee_payments fp
    WHERE fp.student_id = p_student_id
      AND fp.payment_type = 'Advance';

    SELECT COALESCE(SUM(fi.advance_applied), 0)
    INTO v_adv_applied
    FROM public.fee_invoices fi
    WHERE fi.student_id = p_student_id;

    v_adv_available := GREATEST(0, v_adv_deposited - v_adv_applied);
    IF v_total_adv > v_adv_available THEN
      RAISE EXCEPTION 'Requested advance credit (%) exceeds available balance (%)', v_total_adv, v_adv_available;
    END IF;
  END IF;

  -- Lock target invoices in deterministic ID order to avoid deadlocks and verify balances
  FOR v_inv IN
    SELECT fi.*
    FROM public.fee_invoices fi
    WHERE fi.id = ANY(v_seen_ids)
    ORDER BY fi.id
    FOR UPDATE
  LOOP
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

  -- Ensure every requested invoice existed
  IF (SELECT COUNT(*) FROM public.fee_invoices fi WHERE fi.id = ANY(v_seen_ids)) <> v_alloc_count THEN
    RAISE EXCEPTION 'One or more selected invoices were not found';
  END IF;

  -- Insert single payment + single receipt number when cash/digital payment > 0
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

    -- Satisfies existing chk_fee_payments_type_invoice while fee_payment_allocations tracks all 1..N invoices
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
      idempotency_key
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
      v_clean_key
    )
    RETURNING id INTO v_payment_id;
  END IF;

  -- Apply invoice updates and record per-invoice allocations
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

  -- Append immutable audit trail entry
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

REVOKE ALL ON FUNCTION public.record_consolidated_payment(UUID, DATE, NUMERIC, TEXT, TEXT, TEXT, JSONB, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_consolidated_payment(UUID, DATE, NUMERIC, TEXT, TEXT, TEXT, JSONB, TEXT) TO authenticated, service_role;
