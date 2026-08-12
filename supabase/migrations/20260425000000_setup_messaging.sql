-- Create conversations table (supports both auth users and guest buyers)
CREATE TABLE IF NOT EXISTS public.conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  participant_1 UUID,
  participant_2 UUID,
  guest_tracking_token TEXT,
  last_message TEXT,
  last_message_at TIMESTAMP WITH TIME ZONE,
  order_id INTEGER,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT valid_participants CHECK (
    (participant_1 IS NOT NULL OR guest_tracking_token IS NOT NULL) AND
    (participant_2 IS NOT NULL OR guest_tracking_token IS NOT NULL OR participant_1 IS NOT NULL)
  )
);

-- Create messages table (sender_id can be UUID for users/system or string for guests)
CREATE TABLE IF NOT EXISTS public.messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL,
  content TEXT,
  message_type TEXT DEFAULT 'text',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Add sender_id if table exists without it (for migrations from older schema)
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS sender_id TEXT;

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS conversations_participant_1_idx ON public.conversations(participant_1);
CREATE INDEX IF NOT EXISTS conversations_participant_2_idx ON public.conversations(participant_2);
CREATE INDEX IF NOT EXISTS messages_conversation_id_idx ON public.messages(conversation_id);
CREATE INDEX IF NOT EXISTS messages_sender_id_idx ON public.messages(sender_id);
CREATE INDEX IF NOT EXISTS messages_created_at_idx ON public.messages(created_at);

-- RLS is disabled for now to allow guest+authenticated access in development
-- TODO: Implement proper guest authentication with Supabase RLS
-- For production, enable RLS and use Supabase anonymous auth or JWT tokens for guests

-- Uncomment to enable RLS (requires proper guest auth implementation):
-- ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

-- FUTURE RLS POLICIES (when guest auth is implemented):
-- CREATE POLICY "Users can view their conversations" ON public.conversations
--   FOR SELECT USING (
--     auth.uid() = participant_1 OR auth.uid() = participant_2
--   );
-- CREATE POLICY "Users can create conversations" ON public.conversations
--   FOR INSERT WITH CHECK (
--     auth.uid() = participant_1 OR auth.uid() = participant_2
--   );
-- CREATE POLICY "Users can update their conversations" ON public.conversations
--   FOR UPDATE USING (
--     auth.uid() = participant_1 OR auth.uid() = participant_2
--   );
-- CREATE POLICY "Users can view messages" ON public.messages
--   FOR SELECT USING (
--     EXISTS (
--       SELECT 1 FROM public.conversations
--       WHERE id = messages.conversation_id
--       AND (participant_1 = auth.uid() OR participant_2 = auth.uid())
--     )
--   );
-- CREATE POLICY "Users can send messages" ON public.messages
--   FOR INSERT WITH CHECK (
--     CAST(sender_id AS UUID) = auth.uid() AND
--     EXISTS (
--       SELECT 1 FROM public.conversations
--       WHERE id = conversation_id
--       AND (participant_1 = auth.uid() OR participant_2 = auth.uid())
--     )
--   );

-- Enable real-time notifications
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.conversations;
EXCEPTION WHEN duplicate_object THEN
  -- Table already in publication, ignore
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
EXCEPTION WHEN duplicate_object THEN
  -- Table already in publication, ignore
END $$;