-- =====================================================================
-- MIGRATION: Harden conversations RLS with real order-token validation (D4)
-- =====================================================================
-- Guest conversations currently rely on conversations.guest_tracking_token.
-- RLS previously allowed any non-null token to INSERT/SELECT conversations,
-- which permitted forged guest conversation rows.
--
-- This migration:
--   1. Adds a SECURITY DEFINER helper that validates a token against a real
--      orders.tracking_token (and optional order_id) without depending on
--      the caller's RLS visibility on public.orders.
--   2. Updates conversations INSERT/SELECT policies so the guest-token path
--      requires a real order token while preserving participant/RPC paths.
-- =====================================================================

CREATE OR REPLACE FUNCTION public.guest_tracking_token_matches_order(
  p_tracking_token TEXT,
  p_order_id BIGINT DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  -- guest_tracking_token is TEXT while orders.tracking_token is UUID.
  -- Reject malformed values before casting to avoid RLS errors on bad input.
  IF p_tracking_token IS NULL
     OR p_tracking_token !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  THEN
    RETURN FALSE;
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.orders o
    WHERE o.tracking_token = p_tracking_token::UUID
      AND (p_order_id IS NULL OR o.id = p_order_id)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.guest_tracking_token_matches_order(TEXT, BIGINT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.guest_tracking_token_matches_order(TEXT, BIGINT)
  TO anon, authenticated;

-- Remove additional permissive policies on production that bypassed guest
-- token validation (blanket anon SELECT, token-based INSERT/SELECT).
DROP POLICY IF EXISTS "Enable read access for conversations" ON public.conversations;
DROP POLICY IF EXISTS "authenticated_can_insert_conversations" ON public.conversations;
DROP POLICY IF EXISTS "conversation_participants_can_read" ON public.conversations;
DROP POLICY IF EXISTS "read_own_conversations" ON public.conversations;

-- Preserve legitimate actor-based participant reads without the token bypass.
CREATE POLICY "conversation_participants_can_read"
ON public.conversations FOR SELECT
TO public
USING (
  (participant_1 IN (SELECT a.id FROM actors a JOIN profiles p ON p.id = a.profile_id WHERE p.user_id = auth.uid()))
  OR (participant_2 IN (SELECT a.id FROM actors a JOIN profiles p ON p.id = a.profile_id WHERE p.user_id = auth.uid()))
  OR (participant_1 IN (SELECT a.id FROM actors a JOIN sme_stores s ON s.id = a.store_id WHERE s.owner_user_id = auth.uid()))
  OR (participant_2 IN (SELECT a.id FROM actors a JOIN sme_stores s ON s.id = a.store_id WHERE s.owner_user_id = auth.uid()))
);

CREATE POLICY "read_own_conversations"
ON public.conversations FOR SELECT
TO public
USING (
  ((auth.uid() IS NOT NULL) AND (
    (participant_1 IN (SELECT a.id FROM actors a JOIN profiles p ON p.id = a.profile_id WHERE p.user_id = auth.uid()))
    OR (participant_2 IN (SELECT a.id FROM actors a JOIN profiles p ON p.id = a.profile_id WHERE p.user_id = auth.uid()))
    OR (participant_1 IN (SELECT a.id FROM actors a JOIN sme_stores s ON s.id = a.store_id WHERE s.owner_user_id = auth.uid()))
    OR (participant_2 IN (SELECT a.id FROM actors a JOIN sme_stores s ON s.id = a.store_id WHERE s.owner_user_id = auth.uid()))
  ))
);

-- INSERT: keep service_role and authenticated behavior; require a real order
-- token for anonymous guest conversation inserts.
DROP POLICY IF EXISTS "allow_conversations_insert" ON public.conversations;

CREATE POLICY "allow_conversations_insert"
ON public.conversations FOR INSERT
TO anon, authenticated
WITH CHECK (
  auth.role() = 'service_role'
  OR auth.uid() IS NOT NULL
  OR (
    guest_tracking_token IS NOT NULL
    AND public.guest_tracking_token_matches_order(guest_tracking_token, order_id)
  )
);

-- SELECT: keep participant reads and service_role; replace the blanket
-- "token IS NOT NULL" check with "token belongs to a real order".
-- Passing NULL for p_order_id preserves reads of legacy rows whose order_id
-- may not match a valid token.
DROP POLICY IF EXISTS "allow_conversations_select" ON public.conversations;

CREATE POLICY "allow_conversations_select"
ON public.conversations FOR SELECT
TO anon, authenticated
USING (
  auth.role() = 'service_role'
  OR auth.uid() = participant_1
  OR auth.uid() = participant_2
  OR (
    guest_tracking_token IS NOT NULL
    AND public.guest_tracking_token_matches_order(guest_tracking_token, NULL)
  )
);

-- Refresh planner stats after policy changes
ANALYZE public.conversations;
