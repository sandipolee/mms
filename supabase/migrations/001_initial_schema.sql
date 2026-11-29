-- Montessori School Management System (MMS)
-- Production PostgreSQL Schema, Indexes, Triggers & Hardened RLS for Supabase

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Private schema for internal RLS helper functions (not exposed via Data API)
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;

-- ============================================================================
-- HELPER TRIGGER FUNCTION
-- ============================================================================

CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- ============================================================================
-- 1. USERS (Staff Profiles linked to Supabase Auth)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  phone TEXT,
  role TEXT NOT NULL CHECK (role IN ('Administrator', 'Teacher', 'Accountant')) DEFAULT 'Teacher',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Security definer lookup in private schema (uses app_metadata/DB table, never user_metadata)
CREATE OR REPLACE FUNCTION private.current_user_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT u.role
  FROM public.users u
  WHERE u.id = (SELECT auth.uid())
    AND u.is_active = TRUE;
$$;

REVOKE ALL ON FUNCTION private.current_user_role() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.current_user_role() TO authenticated, service_role;

-- Automatically create profile on Supabase Auth user creation
-- Uses raw_app_meta_data (admin-controlled) for role, NEVER user-editable raw_user_meta_data
CREATE OR REPLACE FUNCTION private.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_role TEXT;
BEGIN
  v_role := COALESCE(NEW.raw_app_meta_data->>'role', 'Teacher');
  IF v_role NOT IN ('Administrator', 'Teacher', 'Accountant') THEN
    v_role := 'Teacher';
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

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION private.handle_new_user();

-- ============================================================================
-- 2. ACADEMIC SESSIONS
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.academic_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT UNIQUE NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  is_current BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_session_dates CHECK (end_date >= start_date)
);

CREATE TRIGGER trg_academic_sessions_updated_at
  BEFORE UPDATE ON public.academic_sessions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================================
-- 3. SCHOOL SETTINGS
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.school_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_name TEXT NOT NULL DEFAULT 'Montessori School',
  school_logo_url TEXT,
  address TEXT NOT NULL DEFAULT 'Kathmandu, Nepal',
  phone TEXT NOT NULL DEFAULT '+977-01-0000000',
  email TEXT NOT NULL DEFAULT 'info@school.edu.np',
  website TEXT,
  current_session_id UUID REFERENCES public.academic_sessions(id) ON DELETE SET NULL,
  calendar_preference TEXT NOT NULL CHECK (calendar_preference IN ('BS', 'AD')) DEFAULT 'BS',
  currency_symbol TEXT NOT NULL DEFAULT 'Rs.',
  receipt_prefix TEXT NOT NULL DEFAULT 'MMS-REC',
  next_receipt_number INTEGER NOT NULL DEFAULT 1,
  report_card_header TEXT DEFAULT 'Progress Report Card',
  report_card_footer TEXT DEFAULT 'Congratulations and best wishes for continued growth.',
  principal_name TEXT DEFAULT 'Principal',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_school_settings_session ON public.school_settings(current_session_id);

CREATE TRIGGER trg_school_settings_updated_at
  BEFORE UPDATE ON public.school_settings
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================================
-- 4. CLASSES
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.classes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT UNIQUE NOT NULL,
  short_code TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 1,
  capacity INTEGER NOT NULL DEFAULT 30 CHECK (capacity > 0),
  class_teacher_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_classes_teacher ON public.classes(class_teacher_id);

CREATE TRIGGER trg_classes_updated_at
  BEFORE UPDATE ON public.classes
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================================
-- 5. STUDENTS
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_code TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  photo_url TEXT,
  dob_ad DATE NOT NULL,
  gender TEXT NOT NULL CHECK (gender IN ('Male', 'Female', 'Other')),
  address TEXT NOT NULL,
  admission_date_ad DATE NOT NULL DEFAULT CURRENT_DATE,
  previous_school TEXT,
  status TEXT NOT NULL CHECK (status IN ('Active', 'Inactive', 'Transferred', 'Graduated')) DEFAULT 'Active',
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_students_name ON public.students(full_name);
CREATE INDEX IF NOT EXISTS idx_students_status ON public.students(status);

CREATE TRIGGER trg_students_updated_at
  BEFORE UPDATE ON public.students
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================================
-- 6. PARENTS & 7. STUDENT_PARENTS
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.parents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  father_name TEXT,
  mother_name TEXT,
  guardian_name TEXT NOT NULL,
  contact_number TEXT NOT NULL,
  email TEXT,
  occupation TEXT,
  address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_parents_contact ON public.parents(contact_number);

CREATE TRIGGER trg_parents_updated_at
  BEFORE UPDATE ON public.parents
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE IF NOT EXISTS public.student_parents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  parent_id UUID NOT NULL REFERENCES public.parents(id) ON DELETE CASCADE,
  relationship TEXT NOT NULL DEFAULT 'Parent/Guardian',
  is_primary BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_student_parent UNIQUE (student_id, parent_id)
);

CREATE INDEX IF NOT EXISTS idx_student_parents_student ON public.student_parents(student_id);
CREATE INDEX IF NOT EXISTS idx_student_parents_parent ON public.student_parents(parent_id);

CREATE TRIGGER trg_student_parents_updated_at
  BEFORE UPDATE ON public.student_parents
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================================
-- 8. ENROLLMENTS
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.enrollments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE RESTRICT,
  academic_session_id UUID NOT NULL REFERENCES public.academic_sessions(id) ON DELETE RESTRICT,
  roll_number INTEGER,
  status TEXT NOT NULL CHECK (status IN ('Enrolled', 'Promoted', 'Transferred', 'Completed')) DEFAULT 'Enrolled',
  enrolled_at DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_enrollment_student_session UNIQUE (student_id, academic_session_id)
);

CREATE INDEX IF NOT EXISTS idx_enrollments_class_session ON public.enrollments(class_id, academic_session_id);
CREATE INDEX IF NOT EXISTS idx_enrollments_session ON public.enrollments(academic_session_id);
CREATE INDEX IF NOT EXISTS idx_enrollments_student ON public.enrollments(student_id);

CREATE TRIGGER trg_enrollments_updated_at
  BEFORE UPDATE ON public.enrollments
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================================
-- 9. ATTENDANCE
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  academic_session_id UUID NOT NULL REFERENCES public.academic_sessions(id) ON DELETE CASCADE,
  attendance_date DATE NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('Present', 'Absent', 'Late', 'Leave')),
  remarks TEXT,
  marked_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_attendance_student_date UNIQUE (student_id, attendance_date)
);

CREATE INDEX IF NOT EXISTS idx_attendance_class_date ON public.attendance(class_id, attendance_date);
CREATE INDEX IF NOT EXISTS idx_attendance_student ON public.attendance(student_id);
CREATE INDEX IF NOT EXISTS idx_attendance_session ON public.attendance(academic_session_id);
CREATE INDEX IF NOT EXISTS idx_attendance_marked_by ON public.attendance(marked_by);

CREATE TRIGGER trg_attendance_updated_at
  BEFORE UPDATE ON public.attendance
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================================
-- 10. FEE STRUCTURES
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.fee_structures (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  academic_session_id UUID NOT NULL REFERENCES public.academic_sessions(id) ON DELETE CASCADE,
  monthly_tuition_fee NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (monthly_tuition_fee >= 0),
  admission_fee NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (admission_fee >= 0),
  examination_fee NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (examination_fee >= 0),
  other_charges NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (other_charges >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_fee_structure_class_session UNIQUE (class_id, academic_session_id)
);

CREATE INDEX IF NOT EXISTS idx_fee_structures_session ON public.fee_structures(academic_session_id);

CREATE TRIGGER trg_fee_structures_updated_at
  BEFORE UPDATE ON public.fee_structures
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================================
-- 11. FEE INVOICES
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.fee_invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_number TEXT UNIQUE NOT NULL,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE RESTRICT,
  academic_session_id UUID NOT NULL REFERENCES public.academic_sessions(id) ON DELETE RESTRICT,
  billing_month_bs INTEGER NOT NULL CHECK (billing_month_bs BETWEEN 1 AND 12),
  billing_year_bs INTEGER NOT NULL CHECK (billing_year_bs >= 2070),
  due_date DATE NOT NULL,
  tuition_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (tuition_amount >= 0),
  admission_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (admission_amount >= 0),
  exam_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (exam_amount >= 0),
  other_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (other_amount >= 0),
  discount_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  total_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  paid_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
  balance_amount NUMERIC(12, 2) GENERATED ALWAYS AS (GREATEST(0, total_amount - paid_amount)) STORED,
  status TEXT NOT NULL CHECK (status IN ('Unpaid', 'Partial', 'Paid', 'Overdue')) DEFAULT 'Unpaid',
  remarks TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_invoice_student_bs_month UNIQUE (student_id, academic_session_id, billing_year_bs, billing_month_bs)
);

CREATE INDEX IF NOT EXISTS idx_fee_invoices_student ON public.fee_invoices(student_id);
CREATE INDEX IF NOT EXISTS idx_fee_invoices_class ON public.fee_invoices(class_id);
CREATE INDEX IF NOT EXISTS idx_fee_invoices_session ON public.fee_invoices(academic_session_id);
CREATE INDEX IF NOT EXISTS idx_fee_invoices_status ON public.fee_invoices(status);

CREATE TRIGGER trg_fee_invoices_updated_at
  BEFORE UPDATE ON public.fee_invoices
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================================
-- 12. FEE PAYMENTS
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.fee_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_number TEXT UNIQUE NOT NULL,
  invoice_id UUID NOT NULL REFERENCES public.fee_invoices(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
  amount_paid NUMERIC(12, 2) NOT NULL CHECK (amount_paid > 0),
  payment_method TEXT NOT NULL CHECK (payment_method IN ('Cash', 'QR / Digital', 'Bank Transfer', 'Cheque')) DEFAULT 'Cash',
  reference_number TEXT,
  remarks TEXT,
  received_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_fee_payments_invoice ON public.fee_payments(invoice_id);
CREATE INDEX IF NOT EXISTS idx_fee_payments_student ON public.fee_payments(student_id);
CREATE INDEX IF NOT EXISTS idx_fee_payments_received_by ON public.fee_payments(received_by);
CREATE INDEX IF NOT EXISTS idx_fee_payments_date ON public.fee_payments(payment_date);

CREATE TRIGGER trg_fee_payments_updated_at
  BEFORE UPDATE ON public.fee_payments
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================================
-- 13. EXAMINATIONS
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.examinations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  exam_type TEXT NOT NULL DEFAULT 'Term Exam',
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  academic_session_id UUID NOT NULL REFERENCES public.academic_sessions(id) ON DELETE CASCADE,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  grading_system TEXT NOT NULL CHECK (grading_system IN ('Marks', 'Grade', 'Both')) DEFAULT 'Both',
  is_published BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_exam_dates CHECK (end_date >= start_date)
);

CREATE INDEX IF NOT EXISTS idx_examinations_class ON public.examinations(class_id, academic_session_id);
CREATE INDEX IF NOT EXISTS idx_examinations_session ON public.examinations(academic_session_id);

CREATE TRIGGER trg_examinations_updated_at
  BEFORE UPDATE ON public.examinations
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================================
-- 14. SUBJECTS
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.subjects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  code TEXT NOT NULL,
  full_marks NUMERIC(6, 2) NOT NULL DEFAULT 100 CHECK (full_marks > 0),
  pass_marks NUMERIC(6, 2) NOT NULL DEFAULT 40 CHECK (pass_marks >= 0),
  sort_order INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_subject_class_name UNIQUE (class_id, name)
);

CREATE TRIGGER trg_subjects_updated_at
  BEFORE UPDATE ON public.subjects
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================================
-- 15. STUDENT RESULTS
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.student_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  examination_id UUID NOT NULL REFERENCES public.examinations(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  subject_id UUID NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  marks_obtained NUMERIC(6, 2) CHECK (marks_obtained >= 0),
  grade TEXT,
  remarks TEXT,
  entered_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_result_exam_student_subject UNIQUE (examination_id, student_id, subject_id)
);

CREATE INDEX IF NOT EXISTS idx_student_results_exam ON public.student_results(examination_id);
CREATE INDEX IF NOT EXISTS idx_student_results_student ON public.student_results(student_id);
CREATE INDEX IF NOT EXISTS idx_student_results_subject ON public.student_results(subject_id);
CREATE INDEX IF NOT EXISTS idx_student_results_entered_by ON public.student_results(entered_by);

CREATE TRIGGER trg_student_results_updated_at
  BEFORE UPDATE ON public.student_results
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================================
-- GRANTS FOR DATA API + ROW LEVEL SECURITY (RLS)
-- ============================================================================

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academic_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.school_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_parents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fee_structures ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fee_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fee_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.examinations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_results ENABLE ROW LEVEL SECURITY;

-- 1. users (Staff can view own profile or active staff directory; Admin manages)
CREATE POLICY "users_select" ON public.users
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = id OR (SELECT private.current_user_role()) IN ('Administrator', 'Teacher', 'Accountant'));

CREATE POLICY "users_insert" ON public.users
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.current_user_role()) = 'Administrator');

CREATE POLICY "users_update" ON public.users
  FOR UPDATE TO authenticated
  USING ((SELECT private.current_user_role()) = 'Administrator')
  WITH CHECK ((SELECT private.current_user_role()) = 'Administrator');

CREATE POLICY "users_delete" ON public.users
  FOR DELETE TO authenticated
  USING ((SELECT private.current_user_role()) = 'Administrator');

-- 2. academic_sessions
CREATE POLICY "sessions_select" ON public.academic_sessions
  FOR SELECT TO authenticated
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Teacher', 'Accountant'));

CREATE POLICY "sessions_insert" ON public.academic_sessions
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.current_user_role()) = 'Administrator');

CREATE POLICY "sessions_update" ON public.academic_sessions
  FOR UPDATE TO authenticated
  USING ((SELECT private.current_user_role()) = 'Administrator')
  WITH CHECK ((SELECT private.current_user_role()) = 'Administrator');

CREATE POLICY "sessions_delete" ON public.academic_sessions
  FOR DELETE TO authenticated
  USING ((SELECT private.current_user_role()) = 'Administrator');

-- 3. school_settings
CREATE POLICY "settings_select" ON public.school_settings
  FOR SELECT TO authenticated
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Teacher', 'Accountant'));

CREATE POLICY "settings_insert" ON public.school_settings
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.current_user_role()) = 'Administrator');

CREATE POLICY "settings_update" ON public.school_settings
  FOR UPDATE TO authenticated
  USING ((SELECT private.current_user_role()) = 'Administrator')
  WITH CHECK ((SELECT private.current_user_role()) = 'Administrator');

CREATE POLICY "settings_delete" ON public.school_settings
  FOR DELETE TO authenticated
  USING ((SELECT private.current_user_role()) = 'Administrator');

-- 4. classes
CREATE POLICY "classes_select" ON public.classes
  FOR SELECT TO authenticated
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Teacher', 'Accountant'));

CREATE POLICY "classes_insert" ON public.classes
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.current_user_role()) = 'Administrator');

CREATE POLICY "classes_update" ON public.classes
  FOR UPDATE TO authenticated
  USING ((SELECT private.current_user_role()) = 'Administrator')
  WITH CHECK ((SELECT private.current_user_role()) = 'Administrator');

CREATE POLICY "classes_delete" ON public.classes
  FOR DELETE TO authenticated
  USING ((SELECT private.current_user_role()) = 'Administrator');

-- 5. students
CREATE POLICY "students_select" ON public.students
  FOR SELECT TO authenticated
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Teacher', 'Accountant'));

CREATE POLICY "students_insert" ON public.students
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.current_user_role()) = 'Administrator');

CREATE POLICY "students_update" ON public.students
  FOR UPDATE TO authenticated
  USING ((SELECT private.current_user_role()) = 'Administrator')
  WITH CHECK ((SELECT private.current_user_role()) = 'Administrator');

CREATE POLICY "students_delete" ON public.students
  FOR DELETE TO authenticated
  USING ((SELECT private.current_user_role()) = 'Administrator');

-- 6. parents
CREATE POLICY "parents_select" ON public.parents
  FOR SELECT TO authenticated
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Teacher', 'Accountant'));

CREATE POLICY "parents_insert" ON public.parents
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.current_user_role()) = 'Administrator');

CREATE POLICY "parents_update" ON public.parents
  FOR UPDATE TO authenticated
  USING ((SELECT private.current_user_role()) = 'Administrator')
  WITH CHECK ((SELECT private.current_user_role()) = 'Administrator');

CREATE POLICY "parents_delete" ON public.parents
  FOR DELETE TO authenticated
  USING ((SELECT private.current_user_role()) = 'Administrator');

-- 7. student_parents
CREATE POLICY "student_parents_select" ON public.student_parents
  FOR SELECT TO authenticated
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Teacher', 'Accountant'));

CREATE POLICY "student_parents_insert" ON public.student_parents
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.current_user_role()) = 'Administrator');

CREATE POLICY "student_parents_update" ON public.student_parents
  FOR UPDATE TO authenticated
  USING ((SELECT private.current_user_role()) = 'Administrator')
  WITH CHECK ((SELECT private.current_user_role()) = 'Administrator');

CREATE POLICY "student_parents_delete" ON public.student_parents
  FOR DELETE TO authenticated
  USING ((SELECT private.current_user_role()) = 'Administrator');

-- 8. enrollments
CREATE POLICY "enrollments_select" ON public.enrollments
  FOR SELECT TO authenticated
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Teacher', 'Accountant'));

CREATE POLICY "enrollments_insert" ON public.enrollments
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.current_user_role()) = 'Administrator');

CREATE POLICY "enrollments_update" ON public.enrollments
  FOR UPDATE TO authenticated
  USING ((SELECT private.current_user_role()) = 'Administrator')
  WITH CHECK ((SELECT private.current_user_role()) = 'Administrator');

CREATE POLICY "enrollments_delete" ON public.enrollments
  FOR DELETE TO authenticated
  USING ((SELECT private.current_user_role()) = 'Administrator');

-- 9. attendance (Admin & Teacher write; all active staff read)
CREATE POLICY "attendance_select" ON public.attendance
  FOR SELECT TO authenticated
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Teacher', 'Accountant'));

CREATE POLICY "attendance_insert" ON public.attendance
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.current_user_role()) IN ('Administrator', 'Teacher'));

CREATE POLICY "attendance_update" ON public.attendance
  FOR UPDATE TO authenticated
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Teacher'))
  WITH CHECK ((SELECT private.current_user_role()) IN ('Administrator', 'Teacher'));

CREATE POLICY "attendance_delete" ON public.attendance
  FOR DELETE TO authenticated
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Teacher'));

-- 10. fee_structures (Admin & Accountant manage)
CREATE POLICY "fee_structures_select" ON public.fee_structures
  FOR SELECT TO authenticated
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Accountant'));

CREATE POLICY "fee_structures_insert" ON public.fee_structures
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.current_user_role()) IN ('Administrator', 'Accountant'));

CREATE POLICY "fee_structures_update" ON public.fee_structures
  FOR UPDATE TO authenticated
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Accountant'))
  WITH CHECK ((SELECT private.current_user_role()) IN ('Administrator', 'Accountant'));

CREATE POLICY "fee_structures_delete" ON public.fee_structures
  FOR DELETE TO authenticated
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Accountant'));

-- 11. fee_invoices (Admin & Accountant only)
CREATE POLICY "fee_invoices_select" ON public.fee_invoices
  FOR SELECT TO authenticated
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Accountant'));

CREATE POLICY "fee_invoices_insert" ON public.fee_invoices
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.current_user_role()) IN ('Administrator', 'Accountant'));

CREATE POLICY "fee_invoices_update" ON public.fee_invoices
  FOR UPDATE TO authenticated
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Accountant'))
  WITH CHECK ((SELECT private.current_user_role()) IN ('Administrator', 'Accountant'));

CREATE POLICY "fee_invoices_delete" ON public.fee_invoices
  FOR DELETE TO authenticated
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Accountant'));

-- 12. fee_payments (Admin & Accountant only)
CREATE POLICY "fee_payments_select" ON public.fee_payments
  FOR SELECT TO authenticated
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Accountant'));

CREATE POLICY "fee_payments_insert" ON public.fee_payments
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.current_user_role()) IN ('Administrator', 'Accountant'));

CREATE POLICY "fee_payments_update" ON public.fee_payments
  FOR UPDATE TO authenticated
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Accountant'))
  WITH CHECK ((SELECT private.current_user_role()) IN ('Administrator', 'Accountant'));

CREATE POLICY "fee_payments_delete" ON public.fee_payments
  FOR DELETE TO authenticated
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Accountant'));

-- 13. examinations (Admin & Teacher manage)
CREATE POLICY "examinations_select" ON public.examinations
  FOR SELECT TO authenticated
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Teacher', 'Accountant'));

CREATE POLICY "examinations_insert" ON public.examinations
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.current_user_role()) IN ('Administrator', 'Teacher'));

CREATE POLICY "examinations_update" ON public.examinations
  FOR UPDATE TO authenticated
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Teacher'))
  WITH CHECK ((SELECT private.current_user_role()) IN ('Administrator', 'Teacher'));

CREATE POLICY "examinations_delete" ON public.examinations
  FOR DELETE TO authenticated
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Teacher'));

-- 14. subjects (Admin & Teacher manage)
CREATE POLICY "subjects_select" ON public.subjects
  FOR SELECT TO authenticated
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Teacher', 'Accountant'));

CREATE POLICY "subjects_insert" ON public.subjects
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.current_user_role()) IN ('Administrator', 'Teacher'));

CREATE POLICY "subjects_update" ON public.subjects
  FOR UPDATE TO authenticated
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Teacher'))
  WITH CHECK ((SELECT private.current_user_role()) IN ('Administrator', 'Teacher'));

CREATE POLICY "subjects_delete" ON public.subjects
  FOR DELETE TO authenticated
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Teacher'));

-- 15. student_results (Admin & Teacher manage)
CREATE POLICY "student_results_select" ON public.student_results
  FOR SELECT TO authenticated
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Teacher', 'Accountant'));

CREATE POLICY "student_results_insert" ON public.student_results
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.current_user_role()) IN ('Administrator', 'Teacher'));

CREATE POLICY "student_results_update" ON public.student_results
  FOR UPDATE TO authenticated
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Teacher'))
  WITH CHECK ((SELECT private.current_user_role()) IN ('Administrator', 'Teacher'));

CREATE POLICY "student_results_delete" ON public.student_results
  FOR DELETE TO authenticated
  USING ((SELECT private.current_user_role()) IN ('Administrator', 'Teacher'));

-- ============================================================================
-- DEFAULT SEED DATA (Current Session, 5 Default Classes, School Settings)
-- ============================================================================

INSERT INTO public.academic_sessions (name, start_date, end_date, is_current)
VALUES ('2083 BS', '2026-04-14', '2027-04-13', TRUE)
ON CONFLICT (name) DO NOTHING;

INSERT INTO public.classes (name, short_code, sort_order, capacity, description)
VALUES
  ('Play Group (PG)', 'PG', 1, 25, 'Early Montessori sensory & motor development'),
  ('Nursery', 'NUR', 2, 25, 'Foundational language, play, and social skills'),
  ('Lower Kindergarten (LKG)', 'LKG', 3, 30, 'Pre-literacy, numeracy, and Montessori materials'),
  ('Upper Kindergarten (UKG)', 'UKG', 4, 30, 'School readiness, phonics, and arithmetic'),
  ('Grade One', 'G1', 5, 35, 'Primary Grade One curriculum')
ON CONFLICT (name) DO NOTHING;

INSERT INTO public.school_settings (school_name, address, phone, email, current_session_id)
SELECT 'Montessori School', 'Kathmandu, Nepal', '+977-01-0000000', 'info@school.edu.np', id
FROM public.academic_sessions
WHERE is_current = TRUE
AND NOT EXISTS (SELECT 1 FROM public.school_settings);
