-- Rename context_order_id to order_id for consistency
-- Drop existing indexes if they exist with old names
DROP INDEX IF EXISTS conversations_participant_a_idx;
DROP INDEX IF EXISTS conversations_participant_b_idx;

-- Rename context_order_id to order_id (if it still exists)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'conversations' AND column_name = 'context_order_id'
  ) THEN
    ALTER TABLE public.conversations
    RENAME COLUMN context_order_id TO order_id;
  END IF;
END $$;

-- Indexes already created with correct names in setup_messaging.sql
-- (participant_1, participant_2)

-- Update RLS policy to use correct column names (in case it was created with old names)
DROP POLICY IF EXISTS "allow_conversations_select" ON public.conversations;

CREATE POLICY "allow_conversations_select"
ON public.conversations FOR SELECT
TO anon, authenticated, public
USING (
  auth.role() = 'service_role'
  OR auth.uid() = participant_1
  OR auth.uid() = participant_2
  OR guest_tracking_token IS NOT NULL
);