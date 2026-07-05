-- Rename participant columns to match application code expectations
-- Drop existing indexes first
DROP INDEX IF EXISTS conversations_participant_a_idx;
DROP INDEX IF EXISTS conversations_participant_b_idx;

-- Rename the columns
ALTER TABLE public.conversations
RENAME COLUMN participant_a TO participant_1;

ALTER TABLE public.conversations
RENAME COLUMN participant_b TO participant_2;

-- Rename context_order_id to order_id for consistency
ALTER TABLE public.conversations
RENAME COLUMN context_order_id TO order_id;

-- Recreate indexes with new column names
CREATE INDEX IF NOT EXISTS conversations_participant_1_idx ON public.conversations(participant_1);
CREATE INDEX IF NOT EXISTS conversations_participant_2_idx ON public.conversations(participant_2);

-- Update RLS policy to use correct column names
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
