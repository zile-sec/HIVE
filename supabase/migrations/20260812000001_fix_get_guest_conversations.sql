-- MIGRATION: Fix get_guest_conversations RPC to return post-migration column names
-- The function previously returned stale column names (context_order_id,
-- participant_a, participant_b) that no longer exist on public.conversations
-- after the actor-based migration renamed them to order_id / participant_1 /
-- participant_2. The RPC would fail at runtime; recreate it against the
-- current schema.

DROP FUNCTION IF EXISTS public.get_guest_conversations(TEXT);

CREATE OR REPLACE FUNCTION public.get_guest_conversations(p_guest_token TEXT)
RETURNS TABLE (
  id UUID,
  order_id INTEGER,
  guest_tracking_token TEXT,
  participant_1 UUID,
  participant_2 UUID,
  last_message TEXT,
  last_message_at TIMESTAMP WITH TIME ZONE
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    c.id,
    c.order_id,
    c.guest_tracking_token,
    c.participant_1,
    c.participant_2,
    c.last_message,
    c.last_message_at
  FROM public.conversations c
  WHERE c.guest_tracking_token = p_guest_token
  ORDER BY c.last_message_at DESC NULLS LAST;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION public.get_guest_conversations(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_guest_conversations(TEXT) TO anon;
