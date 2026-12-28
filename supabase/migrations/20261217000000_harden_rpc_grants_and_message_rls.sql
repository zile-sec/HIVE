-- =====================================================================
-- MIGRATION: Harden RPC grants and messages INSERT RLS (D2 + D3)
-- =====================================================================
-- D2: Remove overly broad PUBLIC EXECUTE grants on SECURITY DEFINER RPCs.
--     Keep anon/authenticated only where guest/public flows require it.
-- D3: Remove anonymous direct INSERT path on public.messages that allowed
--     arbitrary sender_id values. Guest/authenticated messaging should use
--     public.send_conversation_message (SECURITY DEFINER RPC).
-- =====================================================================

-- ---------------------------------------------------------------------
-- D2: RPC EXECUTE privileges (least privilege)
-- ---------------------------------------------------------------------

-- secure_place_order: used by guest + authenticated checkout
REVOKE EXECUTE ON FUNCTION public.secure_place_order(
  UUID, UUID, BIGINT, BIGINT, BIGINT, INT, TEXT, TEXT, TEXT, DATE, TEXT, TEXT
) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.secure_place_order(
  UUID, UUID, BIGINT, BIGINT, BIGINT, INT, TEXT, TEXT, TEXT, DATE, TEXT, TEXT
) TO anon, authenticated;

-- secure_place_multi_store_order: used by guest + authenticated checkout
REVOKE EXECUTE ON FUNCTION public.secure_place_multi_store_order(
  UUID, JSONB, TEXT, TEXT, TEXT, NUMERIC, NUMERIC
) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.secure_place_multi_store_order(
  UUID, JSONB, TEXT, TEXT, TEXT, NUMERIC, NUMERIC
) TO anon, authenticated;

-- get_secure_guest_order: used by guest order tracking
REVOKE EXECUTE ON FUNCTION public.get_secure_guest_order(BIGINT, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_secure_guest_order(BIGINT, UUID) TO anon, authenticated;

-- check_cart_availability: used by storefront/cart before checkout
REVOKE EXECUTE ON FUNCTION public.check_cart_availability(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.check_cart_availability(jsonb) TO anon, authenticated;

-- send_conversation_message: guest + authenticated messaging
REVOKE EXECUTE ON FUNCTION public.send_conversation_message(UUID, TEXT, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.send_conversation_message(UUID, TEXT, UUID) TO anon, authenticated;

-- ---------------------------------------------------------------------
-- D3: messages INSERT RLS
-- ---------------------------------------------------------------------
-- Previous policy allowed auth.uid() IS NULL, which let anonymous clients
-- insert arbitrary rows/sender_ids directly into messages. Remove that path.
-- Service role (RPC/backend) and authenticated self-sends remain allowed.

DROP POLICY IF EXISTS "allow_messages_insert" ON public.messages;
DROP POLICY IF EXISTS "authenticated_can_insert_messages" ON public.messages;

CREATE POLICY "allow_messages_insert"
ON public.messages FOR INSERT
TO anon, authenticated, public
WITH CHECK (
  auth.role() = 'service_role'
  OR (
    auth.uid() IS NOT NULL
    AND sender_id = auth.uid()::text
  )
);

-- Refresh planner stats (policies changed)
ANALYZE public.messages;
