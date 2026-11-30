-- Migration 004: Parent Advance Payment Mechanism (Advance Deposits & Auto-Settlement)

ALTER TABLE public.fee_payments
  ALTER COLUMN invoice_id DROP NOT NULL;

ALTER TABLE public.fee_payments
  ADD COLUMN IF NOT EXISTS payment_type TEXT NOT NULL DEFAULT 'Invoice'
    CHECK (payment_type IN ('Invoice', 'Advance'));

ALTER TABLE public.fee_payments
  DROP CONSTRAINT IF EXISTS chk_fee_payments_type_invoice;

ALTER TABLE public.fee_payments
  ADD CONSTRAINT chk_fee_payments_type_invoice
  CHECK (
    (payment_type = 'Advance' AND invoice_id IS NULL)
    OR (payment_type = 'Invoice' AND invoice_id IS NOT NULL)
  );

ALTER TABLE public.fee_invoices
  ADD COLUMN IF NOT EXISTS advance_applied NUMERIC(12, 2) NOT NULL DEFAULT 0
    CHECK (advance_applied >= 0);

CREATE INDEX IF NOT EXISTS idx_fee_payments_student_type
  ON public.fee_payments (student_id, payment_type);
