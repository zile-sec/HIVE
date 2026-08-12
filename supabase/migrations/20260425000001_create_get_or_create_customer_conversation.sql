-- Create RPC function to get or create customer conversation with vendor
-- Drop any existing overloaded versions first
DROP FUNCTION IF EXISTS public.get_or_create_customer_conversation(
  UUID, UUID, UUID
) CASCADE;
DROP FUNCTION IF EXISTS public.get_or_create_customer_conversation(
  UUID, UUID
) CASCADE;
DROP FUNCTION IF EXISTS public.get_or_create_customer_conversation(
  UUID
) CASCADE;

CREATE OR REPLACE FUNCTION public.get_or_create_customer_conversation(
  p_vendor_actor_id UUID,
  p_customer_actor_id UUID DEFAULT NULL,
  p_guest_session_id UUID DEFAULT NULL
)
RETURNS jsonb AS $$
DECLARE
  v_conversation_id UUID;
  v_guest_actor_id UUID;
  v_is_new_guest BOOLEAN := false;
BEGIN
  -- Resolve guest actor if no customer actor
  IF p_customer_actor_id IS NULL THEN
    IF p_guest_session_id IS NOT NULL THEN
      SELECT id INTO v_guest_actor_id
      FROM public.actors
      WHERE guest_session_id = p_guest_session_id
        AND is_guest = true
      LIMIT 1;
    END IF;

    IF v_guest_actor_id IS NULL THEN
      INSERT INTO public.actors (
        type, is_guest, guest_session_id
      ) VALUES (
        'customer', true, COALESCE(p_guest_session_id, gen_random_uuid())
      )
      RETURNING id INTO v_guest_actor_id;
      v_is_new_guest := true;
    END IF;
  ELSE
    v_guest_actor_id := p_customer_actor_id;
  END IF;

  -- Find existing conversation
  SELECT id INTO v_conversation_id
  FROM public.conversations
  WHERE (participant_1 = v_guest_actor_id 
         AND participant_2 = p_vendor_actor_id)
     OR (participant_1 = p_vendor_actor_id 
         AND participant_2 = v_guest_actor_id)
  LIMIT 1;

  -- Create if not found
  IF v_conversation_id IS NULL THEN
    INSERT INTO public.conversations (
      participant_1, participant_2
    ) VALUES (
      v_guest_actor_id, p_vendor_actor_id
    )
    RETURNING id INTO v_conversation_id;
  END IF;

  RETURN jsonb_build_object(
    'conversation_id', v_conversation_id,
    'is_new_guest', v_is_new_guest,
    'guest_session_id', v_guest_actor_id
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant execute permissions
GRANT EXECUTE ON FUNCTION public.get_or_create_customer_conversation(
  UUID, UUID, UUID
) TO anon, authenticated;
