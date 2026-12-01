-- ============================================================================
-- Migration 010: Data Consistency Fixes, Session Archiving & Bulk Promotion RPC
-- ============================================================================
-- 1. Fix PG class short_code collision ('NUR ' -> 'PG') & trim all short codes
UPDATE public.classes
SET short_code = 'PG', updated_at = NOW()
WHERE UPPER(BTRIM(name)) IN ('PG', 'PLAYGROUP')
  AND UPPER(BTRIM(short_code)) = 'NUR';

UPDATE public.classes
SET short_code = BTRIM(short_code), updated_at = NOW()
WHERE short_code <> BTRIM(short_code);

-- 2. Fix 2084 BS session end_date (2028-04-12 = 30 Chaitra 2084 BS) & sync current session
UPDATE public.academic_sessions
SET end_date = '2028-04-12', updated_at = NOW()
WHERE name = '2084 BS' AND end_date = '2028-04-13';

DO $$
DECLARE
  v_curr_id UUID;
BEGIN
  SELECT id
  INTO v_curr_id
  FROM public.academic_sessions
  WHERE CURRENT_DATE BETWEEN start_date AND end_date
  ORDER BY start_date DESC
  LIMIT 1;

  IF v_curr_id IS NOT NULL THEN
    UPDATE public.academic_sessions
    SET is_current = (id = v_curr_id),
        updated_at = NOW();

    UPDATE public.school_settings
    SET current_session_id = v_curr_id,
        updated_at = NOW();
  END IF;
END $$;

-- 3. Add soft-archive flag to academic_sessions
ALTER TABLE public.academic_sessions
  ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_academic_sessions_archived
  ON public.academic_sessions(is_archived, start_date DESC);

-- 4. Bulk Year-End Class Promotion RPC (preserves historical enrollments & ledgers)
CREATE OR REPLACE FUNCTION public.promote_class_students(
  p_source_session_id UUID,
  p_source_class_id UUID,
  p_target_session_id UUID,
  p_target_class_id UUID,
  p_student_ids UUID[],
  p_graduate BOOLEAN DEFAULT FALSE,
  p_auto_roll_numbers BOOLEAN DEFAULT TRUE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor UUID;
  v_role TEXT;
  v_src_session RECORD;
  v_tgt_session RECORD;
  v_src_class RECORD;
  v_tgt_class RECORD;
  v_tgt_session_name TEXT := 'Graduated/Alumni';
  v_tgt_class_name TEXT := 'Graduated/Alumni';
  v_student_id UUID;
  v_next_roll INTEGER := 0;
  v_src_roll INTEGER;
  v_processed INTEGER := 0;
BEGIN
  v_actor := (SELECT auth.uid());
  v_role := (SELECT private.current_user_role());

  IF v_role IS NULL OR v_role NOT IN ('Administrator', 'Principal') THEN
    RAISE EXCEPTION 'Only Administrator or Principal can promote students.';
  END IF;

  IF p_student_ids IS NULL OR COALESCE(array_length(p_student_ids, 1), 0) = 0 THEN
    RAISE EXCEPTION 'Select at least one student to promote.';
  END IF;

  SELECT * INTO v_src_session FROM public.academic_sessions WHERE id = p_source_session_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Source academic session not found.';
  END IF;

  SELECT * INTO v_src_class FROM public.classes WHERE id = p_source_class_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Source class not found.';
  END IF;

  IF NOT p_graduate THEN
    IF p_target_session_id IS NULL OR p_target_class_id IS NULL THEN
      RAISE EXCEPTION 'Target session and target class are required for promotion.';
    END IF;

    IF p_target_session_id = p_source_session_id AND p_target_class_id = p_source_class_id THEN
      RAISE EXCEPTION 'Target session and class must differ from source session and class.';
    END IF;

    SELECT * INTO v_tgt_session FROM public.academic_sessions WHERE id = p_target_session_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Target academic session not found.';
    END IF;

    IF v_tgt_session.is_archived THEN
      RAISE EXCEPTION 'Cannot promote students into an archived academic session (%).', v_tgt_session.name;
    END IF;

    SELECT * INTO v_tgt_class FROM public.classes WHERE id = p_target_class_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Target class not found.';
    END IF;

    v_tgt_session_name := v_tgt_session.name;
    v_tgt_class_name := v_tgt_class.name;

    IF p_auto_roll_numbers THEN
      SELECT COALESCE(MAX(e.roll_number), 0)
      INTO v_next_roll
      FROM public.enrollments e
      WHERE e.academic_session_id = p_target_session_id
        AND e.class_id = p_target_class_id;
    END IF;
  END IF;

  -- Process selected students in source roll order so sequential target rolls preserve order
  FOR v_student_id, v_src_roll IN
    SELECT sub.id, sub.roll_number
    FROM (
      SELECT DISTINCT ON (s.id) s.id, s.full_name, e.roll_number
      FROM public.students s
      JOIN public.enrollments e
        ON e.student_id = s.id
       AND e.academic_session_id = p_source_session_id
       AND e.class_id = p_source_class_id
       AND e.status = 'Enrolled'
      WHERE s.id = ANY(p_student_ids)
      ORDER BY s.id, COALESCE(e.roll_number, 999999)
    ) sub
    ORDER BY COALESCE(sub.roll_number, 999999), sub.full_name
  LOOP
    -- Mark source-session enrollment history cleanly without deleting or overwriting
    UPDATE public.enrollments
    SET status = CASE WHEN p_graduate THEN 'Completed' ELSE 'Promoted' END,
        updated_at = NOW()
    WHERE student_id = v_student_id
      AND academic_session_id = p_source_session_id
      AND class_id = p_source_class_id;

    IF p_graduate THEN
      UPDATE public.students
      SET status = 'Graduated',
          updated_at = NOW()
      WHERE id = v_student_id;
    ELSE
      IF p_auto_roll_numbers THEN
        v_next_roll := v_next_roll + 1;
      ELSE
        v_next_roll := v_src_roll;
      END IF;

      INSERT INTO public.enrollments (
        student_id,
        class_id,
        academic_session_id,
        roll_number,
        status,
        enrolled_at
      )
      VALUES (
        v_student_id,
        p_target_class_id,
        p_target_session_id,
        v_next_roll,
        'Enrolled',
        CURRENT_DATE
      )
      ON CONFLICT (student_id, academic_session_id)
      DO UPDATE SET
        class_id = EXCLUDED.class_id,
        roll_number = EXCLUDED.roll_number,
        status = 'Enrolled',
        updated_at = NOW();
    END IF;

    v_processed := v_processed + 1;
  END LOOP;

  IF v_processed = 0 THEN
    RAISE EXCEPTION 'None of the selected students were actively enrolled in the selected source session & class.';
  END IF;

  INSERT INTO public.financial_audit_logs (
    entity_type,
    entity_id,
    action,
    actor_id,
    details
  )
  VALUES (
    'class_promotion',
    p_source_class_id,
    CASE WHEN p_graduate THEN 'batch_graduation' ELSE 'batch_promotion' END,
    v_actor,
    jsonb_build_object(
      'source_session_id', p_source_session_id,
      'source_session_name', v_src_session.name,
      'source_class_id', p_source_class_id,
      'source_class_name', v_src_class.name,
      'target_session_id', CASE WHEN p_graduate THEN NULL ELSE p_target_session_id END,
      'target_session_name', v_tgt_session_name,
      'target_class_id', CASE WHEN p_graduate THEN NULL ELSE p_target_class_id END,
      'target_class_name', v_tgt_class_name,
      'graduate', p_graduate,
      'auto_roll_numbers', p_auto_roll_numbers,
      'processed_count', v_processed,
      'student_ids', p_student_ids
    )
  );

  RETURN jsonb_build_object(
    'processed_count', v_processed,
    'graduate', p_graduate,
    'source_session_id', p_source_session_id,
    'target_session_id', p_target_session_id,
    'target_class_id', p_target_class_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.promote_class_students(UUID, UUID, UUID, UUID, UUID[], BOOLEAN, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.promote_class_students(UUID, UUID, UUID, UUID, UUID[], BOOLEAN, BOOLEAN) TO authenticated, service_role;
