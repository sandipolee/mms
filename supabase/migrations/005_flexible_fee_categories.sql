-- Migration 005: Flexible Fee Categories, Historical Class Fee Matrix, and Invoice Line Items

-- 1. Fee Categories (Administrator-configurable fee heads)
CREATE TABLE IF NOT EXISTS public.fee_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  code TEXT NOT NULL UNIQUE,
  fee_type TEXT NOT NULL CHECK (fee_type IN ('Monthly', 'Annual', 'Admission', 'Examination', 'Other')) DEFAULT 'Other',
  frequency TEXT NOT NULL CHECK (frequency IN ('Recurring', 'One-Time')) DEFAULT 'Recurring',
  is_discountable BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_fee_categories_updated_at ON public.fee_categories;
CREATE TRIGGER trg_fee_categories_updated_at
  BEFORE UPDATE ON public.fee_categories
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 2. Class Fee Rates (Per academic year, per class, per fee category)
CREATE TABLE IF NOT EXISTS public.class_fee_rates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  academic_session_id UUID NOT NULL REFERENCES public.academic_sessions(id) ON DELETE CASCADE,
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  fee_category_id UUID NOT NULL REFERENCES public.fee_categories(id) ON DELETE RESTRICT,
  amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (amount >= 0),
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (academic_session_id, class_id, fee_category_id)
);

DROP TRIGGER IF EXISTS trg_class_fee_rates_updated_at ON public.class_fee_rates;
CREATE TRIGGER trg_class_fee_rates_updated_at
  BEFORE UPDATE ON public.class_fee_rates
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE INDEX IF NOT EXISTS idx_class_fee_rates_session_class
  ON public.class_fee_rates (academic_session_id, class_id);

-- 3. Add flexible line_items JSONB to fee_invoices while preserving legacy breakdown columns
ALTER TABLE public.fee_invoices
  ADD COLUMN IF NOT EXISTS line_items JSONB NOT NULL DEFAULT '[]'::jsonb;

-- 4. Enable Row Level Security matching fee_structures policies
ALTER TABLE public.fee_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_fee_rates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "fee_categories_select" ON public.fee_categories;
CREATE POLICY "fee_categories_select" ON public.fee_categories
  FOR SELECT USING ((SELECT private.current_user_role()) IN ('Administrator', 'Principal', 'Accountant', 'Receptionist'));

DROP POLICY IF EXISTS "fee_categories_insert" ON public.fee_categories;
CREATE POLICY "fee_categories_insert" ON public.fee_categories
  FOR INSERT WITH CHECK ((SELECT private.current_user_role()) IN ('Administrator', 'Principal', 'Accountant'));

DROP POLICY IF EXISTS "fee_categories_update" ON public.fee_categories;
CREATE POLICY "fee_categories_update" ON public.fee_categories
  FOR UPDATE
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Principal', 'Accountant'))
  WITH CHECK ((SELECT private.current_user_role()) IN ('Administrator', 'Principal', 'Accountant'));

DROP POLICY IF EXISTS "fee_categories_delete" ON public.fee_categories;
CREATE POLICY "fee_categories_delete" ON public.fee_categories
  FOR DELETE USING ((SELECT private.current_user_role()) IN ('Administrator', 'Principal', 'Accountant'));

DROP POLICY IF EXISTS "class_fee_rates_select" ON public.class_fee_rates;
CREATE POLICY "class_fee_rates_select" ON public.class_fee_rates
  FOR SELECT USING ((SELECT private.current_user_role()) IN ('Administrator', 'Principal', 'Accountant', 'Receptionist'));

DROP POLICY IF EXISTS "class_fee_rates_insert" ON public.class_fee_rates;
CREATE POLICY "class_fee_rates_insert" ON public.class_fee_rates
  FOR INSERT WITH CHECK ((SELECT private.current_user_role()) IN ('Administrator', 'Principal', 'Accountant'));

DROP POLICY IF EXISTS "class_fee_rates_update" ON public.class_fee_rates;
CREATE POLICY "class_fee_rates_update" ON public.class_fee_rates
  FOR UPDATE
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Principal', 'Accountant'))
  WITH CHECK ((SELECT private.current_user_role()) IN ('Administrator', 'Principal', 'Accountant'));

DROP POLICY IF EXISTS "class_fee_rates_delete" ON public.class_fee_rates;
CREATE POLICY "class_fee_rates_delete" ON public.class_fee_rates
  FOR DELETE USING ((SELECT private.current_user_role()) IN ('Administrator', 'Principal', 'Accountant'));

-- 5. Seed initial standard categories (editable & deletable from UI)
INSERT INTO public.fee_categories (name, code, fee_type, frequency, is_discountable, is_active, sort_order)
VALUES
  ('Monthly Fee', 'monthly_fee', 'Monthly', 'Recurring', TRUE, TRUE, 1),
  ('Admission Fee', 'admission_fee', 'Admission', 'One-Time', FALSE, TRUE, 2),
  ('Annual Fee', 'annual_fee', 'Annual', 'One-Time', FALSE, TRUE, 3),
  ('Exam Fee', 'exam_fee', 'Examination', 'Recurring', FALSE, TRUE, 4),
  ('Transportation Fee', 'transportation_fee', 'Other', 'Recurring', FALSE, TRUE, 5),
  ('Other Charges', 'other_charges', 'Other', 'Recurring', FALSE, TRUE, 6)
ON CONFLICT (code) DO NOTHING;

-- 6. Backfill class_fee_rates from existing fee_structures records
INSERT INTO public.class_fee_rates (academic_session_id, class_id, fee_category_id, amount, is_enabled)
SELECT fs.academic_session_id, fs.class_id, fc.id, fs.monthly_tuition_fee, TRUE
FROM public.fee_structures fs
JOIN public.fee_categories fc ON fc.code = 'monthly_fee'
ON CONFLICT (academic_session_id, class_id, fee_category_id) DO NOTHING;

INSERT INTO public.class_fee_rates (academic_session_id, class_id, fee_category_id, amount, is_enabled)
SELECT fs.academic_session_id, fs.class_id, fc.id, fs.admission_fee, TRUE
FROM public.fee_structures fs
JOIN public.fee_categories fc ON fc.code = 'admission_fee'
ON CONFLICT (academic_session_id, class_id, fee_category_id) DO NOTHING;

INSERT INTO public.class_fee_rates (academic_session_id, class_id, fee_category_id, amount, is_enabled)
SELECT fs.academic_session_id, fs.class_id, fc.id, fs.examination_fee, TRUE
FROM public.fee_structures fs
JOIN public.fee_categories fc ON fc.code = 'exam_fee'
ON CONFLICT (academic_session_id, class_id, fee_category_id) DO NOTHING;

INSERT INTO public.class_fee_rates (academic_session_id, class_id, fee_category_id, amount, is_enabled)
SELECT fs.academic_session_id, fs.class_id, fc.id, fs.other_charges, TRUE
FROM public.fee_structures fs
JOIN public.fee_categories fc ON fc.code = 'other_charges'
ON CONFLICT (academic_session_id, class_id, fee_category_id) DO NOTHING;
