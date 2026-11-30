-- ============================================================================
-- Migration 009: Allow server-side service_role financial record deletion
-- Keeps client/authenticated/postgres physical DELETE blocked while allowing
-- verified Super-Admin API routes (/api/admin/financial/delete) using
-- SUPABASE_SERVICE_ROLE_KEY to permanently clean up fake/test records.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.prevent_financial_record_deletion()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF COALESCE(current_setting('role', true), '') = 'service_role' THEN
    RETURN OLD;
  END IF;

  RAISE EXCEPTION 'Physical deletion of financial records is prohibited. Use Financial Reconciliation or the Super Admin Delete action.';
END;
$$;

REVOKE ALL ON FUNCTION public.prevent_financial_record_deletion() FROM PUBLIC, anon, authenticated;
