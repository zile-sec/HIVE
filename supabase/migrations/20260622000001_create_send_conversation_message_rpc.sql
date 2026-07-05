-- Create RPC function to send a conversation message
CREATE OR REPLACE FUNCTION public.send_conversation_message(
  p_conversation_id UUID,
  p_content TEXT,
  p_guest_session_id UUID DEFAULT NULL
)
RETURNS jsonb AS $$
DECLARE
  v_sender_id TEXT;
  v_message_id UUID;
  v_auth_user_id UUID;
BEGIN
  -- Get current authenticated user
  v_auth_user_id := auth.uid();

  -- Determine sender_id: use authenticated user if available, otherwise guest actor ID
  IF v_auth_user_id IS NOT NULL THEN
    v_sender_id := v_auth_user_id::TEXT;
  ELSIF p_guest_session_id IS NOT NULL THEN
    -- Look up guest actor for this session
    SELECT id::TEXT INTO v_sender_id
    FROM public.actors
    WHERE guest_session_id = p_guest_session_id
      AND is_guest = true
    LIMIT 1;
    
    -- If no guest actor found, reject
    IF v_sender_id IS NULL THEN
      RETURN jsonb_build_object(
        'success', false,
        'error', 'Guest session not found'
      );
    END IF;
  ELSE
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Not authenticated and no guest session provided'
    );
  END IF;

  -- Verify conversation exists
  IF NOT EXISTS (
    SELECT 1 FROM public.conversations WHERE id = p_conversation_id
  ) THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Conversation not found'
    );
  END IF;

  -- Insert message
  INSERT INTO public.messages (
    conversation_id,
    sender_id,
    content,
    message_type,
    created_at
  ) VALUES (
    p_conversation_id,
    v_sender_id,
    p_content,
    'text',
    NOW()
  )
  RETURNING id INTO v_message_id;

  -- Update conversation last_message and last_message_at
  UPDATE public.conversations
  SET 
    last_message = p_content,
    last_message_at = NOW(),
    updated_at = NOW()
  WHERE id = p_conversation_id;

  RETURN jsonb_build_object(
    'success', true,
    'message_id', v_message_id,
    'conversation_id', p_conversation_id
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant execute permissions
GRANT EXECUTE ON FUNCTION public.send_conversation_message 
TO anon, authenticated;
