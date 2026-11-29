-- Migration 003: Customizable invoice titles, custom charge line items, and multiple bills per month

ALTER TABLE public.fee_invoices
  ADD COLUMN IF NOT EXISTS invoice_title TEXT,
  ADD COLUMN IF NOT EXISTS custom_charge_label TEXT,
  ADD COLUMN IF NOT EXISTS custom_charge_amount NUMERIC(12,2) NOT NULL DEFAULT 0;

ALTER TABLE public.fee_invoices
  DROP CONSTRAINT IF EXISTS uq_invoice_student_bs_month;

CREATE INDEX IF NOT EXISTS idx_fee_invoices_student_session_period
  ON public.fee_invoices (student_id, academic_session_id, billing_year_bs, billing_month_bs);
