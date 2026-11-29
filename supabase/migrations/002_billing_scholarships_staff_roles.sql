-- Migration 002: Scholarships/Discounts, Invoice Scholarship Labels, and Expanded Staff Roles

-- 1. Add scholarship/discount columns to public.students
ALTER TABLE public.students
  ADD COLUMN IF NOT EXISTS scholarship_name TEXT,
  ADD COLUMN IF NOT EXISTS discount_type TEXT NOT NULL DEFAULT 'None' CHECK (discount_type IN ('None', 'Percentage', 'Fixed')),
  ADD COLUMN IF NOT EXISTS discount_value NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (discount_value >= 0);

-- 2. Add scholarship_label to public.fee_invoices
ALTER TABLE public.fee_invoices
  ADD COLUMN IF NOT EXISTS scholarship_label TEXT;

-- 3. Expand public.users.role constraint to support all 7 staff roles
ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE public.users
  ADD CONSTRAINT users_role_check
  CHECK (role IN ('Administrator', 'Principal', 'Accountant', 'Receptionist', 'Coordinator', 'Teacher', 'Staff'));

-- 4. Update private.handle_new_user() to validate all 7 staff roles (defaulting to 'Staff')
CREATE OR REPLACE FUNCTION private.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_role TEXT;
BEGIN
  v_role := COALESCE(NEW.raw_app_meta_data->>'role', 'Staff');
  IF v_role NOT IN ('Administrator', 'Principal', 'Accountant', 'Receptionist', 'Coordinator', 'Teacher', 'Staff') THEN
    v_role := 'Staff';
  END IF;

  INSERT INTO public.users (id, full_name, email, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
    NEW.email,
    v_role
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

-- 5. Update RLS policies (using ALTER POLICY) for expanded staff roles
ALTER POLICY "users_select" ON public.users
  USING ((SELECT auth.uid()) = id OR (SELECT private.current_user_role()) IN ('Administrator', 'Principal', 'Accountant', 'Receptionist', 'Coordinator', 'Teacher', 'Staff'));
ALTER POLICY "users_insert" ON public.users
  WITH CHECK ((SELECT private.current_user_role()) IN ('Administrator', 'Principal'));
ALTER POLICY "users_update" ON public.users
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Principal'))
  WITH CHECK ((SELECT private.current_user_role()) IN ('Administrator', 'Principal'));
ALTER POLICY "users_delete" ON public.users
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Principal'));

ALTER POLICY "sessions_select" ON public.academic_sessions
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Principal', 'Accountant', 'Receptionist', 'Coordinator', 'Teacher', 'Staff'));
ALTER POLICY "sessions_insert" ON public.academic_sessions
  WITH CHECK ((SELECT private.current_user_role()) IN ('Administrator', 'Principal'));
ALTER POLICY "sessions_update" ON public.academic_sessions
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Principal'))
  WITH CHECK ((SELECT private.current_user_role()) IN ('Administrator', 'Principal'));
ALTER POLICY "sessions_delete" ON public.academic_sessions
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Principal'));

ALTER POLICY "settings_select" ON public.school_settings
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Principal', 'Accountant', 'Receptionist', 'Coordinator', 'Teacher', 'Staff'));
ALTER POLICY "settings_insert" ON public.school_settings
  WITH CHECK ((SELECT private.current_user_role()) IN ('Administrator', 'Principal'));
ALTER POLICY "settings_update" ON public.school_settings
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Principal'))
  WITH CHECK ((SELECT private.current_user_role()) IN ('Administrator', 'Principal'));
ALTER POLICY "settings_delete" ON public.school_settings
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Principal'));

ALTER POLICY "classes_select" ON public.classes
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Principal', 'Accountant', 'Receptionist', 'Coordinator', 'Teacher', 'Staff'));
ALTER POLICY "classes_insert" ON public.classes
  WITH CHECK ((SELECT private.current_user_role()) IN ('Administrator', 'Principal'));
ALTER POLICY "classes_update" ON public.classes
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Principal'))
  WITH CHECK ((SELECT private.current_user_role()) IN ('Administrator', 'Principal'));
ALTER POLICY "classes_delete" ON public.classes
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Principal'));

ALTER POLICY "students_select" ON public.students
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Principal', 'Accountant', 'Receptionist', 'Coordinator', 'Teacher', 'Staff'));
ALTER POLICY "students_insert" ON public.students
  WITH CHECK ((SELECT private.current_user_role()) IN ('Administrator', 'Principal', 'Receptionist'));
ALTER POLICY "students_update" ON public.students
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Principal', 'Receptionist'))
  WITH CHECK ((SELECT private.current_user_role()) IN ('Administrator', 'Principal', 'Receptionist'));
ALTER POLICY "students_delete" ON public.students
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Principal'));

ALTER POLICY "parents_select" ON public.parents
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Principal', 'Accountant', 'Receptionist', 'Coordinator', 'Teacher', 'Staff'));
ALTER POLICY "parents_insert" ON public.parents
  WITH CHECK ((SELECT private.current_user_role()) IN ('Administrator', 'Principal', 'Receptionist'));
ALTER POLICY "parents_update" ON public.parents
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Principal', 'Receptionist'))
  WITH CHECK ((SELECT private.current_user_role()) IN ('Administrator', 'Principal', 'Receptionist'));
ALTER POLICY "parents_delete" ON public.parents
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Principal'));

ALTER POLICY "student_parents_select" ON public.student_parents
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Principal', 'Accountant', 'Receptionist', 'Coordinator', 'Teacher', 'Staff'));
ALTER POLICY "student_parents_insert" ON public.student_parents
  WITH CHECK ((SELECT private.current_user_role()) IN ('Administrator', 'Principal', 'Receptionist'));
ALTER POLICY "student_parents_update" ON public.student_parents
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Principal', 'Receptionist'))
  WITH CHECK ((SELECT private.current_user_role()) IN ('Administrator', 'Principal', 'Receptionist'));
ALTER POLICY "student_parents_delete" ON public.student_parents
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Principal'));

ALTER POLICY "enrollments_select" ON public.enrollments
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Principal', 'Accountant', 'Receptionist', 'Coordinator', 'Teacher', 'Staff'));
ALTER POLICY "enrollments_insert" ON public.enrollments
  WITH CHECK ((SELECT private.current_user_role()) IN ('Administrator', 'Principal', 'Receptionist'));
ALTER POLICY "enrollments_update" ON public.enrollments
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Principal', 'Receptionist'))
  WITH CHECK ((SELECT private.current_user_role()) IN ('Administrator', 'Principal', 'Receptionist'));
ALTER POLICY "enrollments_delete" ON public.enrollments
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Principal'));

ALTER POLICY "fee_structures_select" ON public.fee_structures
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Principal', 'Accountant', 'Receptionist'));
ALTER POLICY "fee_structures_insert" ON public.fee_structures
  WITH CHECK ((SELECT private.current_user_role()) IN ('Administrator', 'Principal', 'Accountant'));
ALTER POLICY "fee_structures_update" ON public.fee_structures
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Principal', 'Accountant'))
  WITH CHECK ((SELECT private.current_user_role()) IN ('Administrator', 'Principal', 'Accountant'));
ALTER POLICY "fee_structures_delete" ON public.fee_structures
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Principal', 'Accountant'));

ALTER POLICY "fee_invoices_select" ON public.fee_invoices
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Principal', 'Accountant', 'Receptionist'));
ALTER POLICY "fee_invoices_insert" ON public.fee_invoices
  WITH CHECK ((SELECT private.current_user_role()) IN ('Administrator', 'Principal', 'Accountant', 'Receptionist'));
ALTER POLICY "fee_invoices_update" ON public.fee_invoices
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Principal', 'Accountant', 'Receptionist'))
  WITH CHECK ((SELECT private.current_user_role()) IN ('Administrator', 'Principal', 'Accountant', 'Receptionist'));
ALTER POLICY "fee_invoices_delete" ON public.fee_invoices
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Principal', 'Accountant'));

ALTER POLICY "fee_payments_select" ON public.fee_payments
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Principal', 'Accountant', 'Receptionist'));
ALTER POLICY "fee_payments_insert" ON public.fee_payments
  WITH CHECK ((SELECT private.current_user_role()) IN ('Administrator', 'Principal', 'Accountant', 'Receptionist'));
ALTER POLICY "fee_payments_update" ON public.fee_payments
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Principal', 'Accountant', 'Receptionist'))
  WITH CHECK ((SELECT private.current_user_role()) IN ('Administrator', 'Principal', 'Accountant', 'Receptionist'));
ALTER POLICY "fee_payments_delete" ON public.fee_payments
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Principal', 'Accountant'));
