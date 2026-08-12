-- ============================================================================
-- PHASE 2: MESSAGING SCHEMA OPTIMIZATION & ENHANCEMENT
-- ============================================================================
-- This migration adds critical tables, indexes, and fields to support
-- the complete messaging system: read receipts, attachments, communities,
-- soft deletes, and retention policies.
--
-- Timeline: Can be applied incrementally (non-breaking changes)
-- Backward compatibility: YES (all changes are additive)
-- Requires downtime: NO
-- ============================================================================

-- ============================================================================
-- 1. ENHANCE EXISTING TABLES
-- ============================================================================

-- 1.1 Add soft delete and metadata to conversations
ALTER TABLE IF EXISTS public.conversations
ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMP WITH TIME ZONE DEFAULT NULL,
ADD COLUMN IF NOT EXISTS is_muted BOOLEAN DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS is_archived BOOLEAN DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS pinned_at TIMESTAMP WITH TIME ZONE DEFAULT NULL,
ADD COLUMN IF NOT EXISTS expires_at TIMESTAMP WITH TIME ZONE DEFAULT NULL,
ADD COLUMN IF NOT EXISTS metadata JSONB DEFAULT '{}';

-- 1.2 Add soft delete, edit tracking, and metadata to messages
ALTER TABLE IF EXISTS public.messages
ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMP WITH TIME ZONE DEFAULT NULL,
ADD COLUMN IF NOT EXISTS is_edited BOOLEAN DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS edited_at TIMESTAMP WITH TIME ZONE DEFAULT NULL,
ADD COLUMN IF NOT EXISTS expires_at TIMESTAMP WITH TIME ZONE DEFAULT NULL,
ADD COLUMN IF NOT EXISTS metadata JSONB DEFAULT '{}';

-- 1.3 Ensure actors table exists with proper structure
CREATE TABLE IF NOT EXISTS public.actors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type TEXT NOT NULL DEFAULT 'customer', -- 'customer', 'vendor', 'rider', 'system'
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  store_id UUID,
  is_guest BOOLEAN DEFAULT FALSE,
  guest_session_id UUID UNIQUE,
  profile_id UUID,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================================================
-- 2. NEW TABLES FOR MESSAGING FEATURES
-- ============================================================================

-- 2.1 Message Attachments
CREATE TABLE IF NOT EXISTS public.message_attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id UUID NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  file_type TEXT NOT NULL, -- 'image', 'document', 'video', etc.
  file_size INTEGER NOT NULL, -- bytes
  file_url TEXT NOT NULL,
  thumbnail_url TEXT,
  uploaded_by UUID NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 2.2 Read Receipts (tracks who read which messages)
CREATE TABLE IF NOT EXISTS public.read_receipts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id UUID NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  read_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(message_id, user_id) -- One receipt per user per message
);

-- 2.3 Conversation Settings (per-user preferences)
CREATE TABLE IF NOT EXISTS public.conversation_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  is_muted BOOLEAN DEFAULT FALSE,
  is_archived BOOLEAN DEFAULT FALSE,
  pinned_at TIMESTAMP WITH TIME ZONE DEFAULT NULL,
  notifications_enabled BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(conversation_id, user_id)
);

-- 2.4 Full-Text Search Index (materialized view)
CREATE TABLE IF NOT EXISTS public.message_search_index (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id UUID UNIQUE NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  conversation_id UUID NOT NULL,
  sender_id TEXT NOT NULL,
  content TEXT,
  search_vector tsvector,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================================================
-- 3. VENDOR COMMUNITIES (NEW FEATURE)
-- ============================================================================

-- 3.1 Vendor Communities Table
CREATE TABLE IF NOT EXISTS public.vendor_communities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id UUID NOT NULL REFERENCES public.actors(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  logo_url TEXT,
  is_public BOOLEAN DEFAULT FALSE,
  member_count INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  deleted_at TIMESTAMP WITH TIME ZONE DEFAULT NULL
);

-- 3.2 Community Members Table
CREATE TABLE IF NOT EXISTS public.community_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  community_id UUID NOT NULL REFERENCES public.vendor_communities(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  role TEXT NOT NULL DEFAULT 'member', -- 'owner', 'moderator', 'member', 'lurker'
  joined_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  left_at TIMESTAMP WITH TIME ZONE DEFAULT NULL,
  UNIQUE(community_id, user_id)
);

-- 3.3 Community Messages Table
CREATE TABLE IF NOT EXISTS public.community_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  community_id UUID NOT NULL REFERENCES public.vendor_communities(id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL,
  content TEXT,
  message_type TEXT DEFAULT 'text', -- 'text', 'announcement', 'deal', 'update'
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  deleted_at TIMESTAMP WITH TIME ZONE DEFAULT NULL,
  expires_at TIMESTAMP WITH TIME ZONE DEFAULT NULL
);

-- 3.4 Community Settings Table
CREATE TABLE IF NOT EXISTS public.community_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  community_id UUID UNIQUE NOT NULL REFERENCES public.vendor_communities(id) ON DELETE CASCADE,
  moderation_level TEXT DEFAULT 'moderate', -- 'strict', 'moderate', 'lenient'
  auto_delete_policy INTERVAL DEFAULT '90 days',
  posting_permissions TEXT DEFAULT 'members_only', -- 'public', 'members_only', 'moderators_only'
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================================================
-- 4. OPTIMIZE INDEXES
-- ============================================================================

-- 4.1 Composite index for bidirectional conversation lookup
CREATE INDEX IF NOT EXISTS conversations_participants_composite_idx
  ON public.conversations(participant_1, participant_2)
  WHERE deleted_at IS NULL;

-- 4.2 Index for conversation list queries
CREATE INDEX IF NOT EXISTS conversations_last_message_at_idx
  ON public.conversations(last_message_at DESC)
  WHERE deleted_at IS NULL;

-- 4.3 Message attachment lookups
CREATE INDEX IF NOT EXISTS message_attachments_message_id_idx
  ON public.message_attachments(message_id);

CREATE INDEX IF NOT EXISTS message_attachments_uploaded_by_idx
  ON public.message_attachments(uploaded_by);

-- 4.4 Read receipt lookups
CREATE INDEX IF NOT EXISTS read_receipts_message_id_idx
  ON public.read_receipts(message_id);

CREATE INDEX IF NOT EXISTS read_receipts_user_id_idx
  ON public.read_receipts(user_id);

-- 4.5 Community indexes
CREATE INDEX IF NOT EXISTS vendor_communities_vendor_id_idx
  ON public.vendor_communities(vendor_id);

CREATE INDEX IF NOT EXISTS community_members_community_id_idx
  ON public.community_members(community_id);

CREATE INDEX IF NOT EXISTS community_members_user_id_idx
  ON public.community_members(user_id);

CREATE INDEX IF NOT EXISTS community_messages_community_id_idx
  ON public.community_messages(community_id, created_at DESC);

-- 4.6 Search index
CREATE INDEX IF NOT EXISTS message_search_vector_idx
  ON public.message_search_index USING gin(search_vector);

-- ============================================================================
-- 5. FUNCTIONS FOR MESSAGE RETENTION & CLEANUP
-- ============================================================================

-- 5.1 Function: Auto-delete expired messages (call via cron job)
CREATE OR REPLACE FUNCTION public.cleanup_expired_messages()
RETURNS void AS $$
BEGIN
  -- Soft delete messages older than 90 days
  UPDATE public.messages
  SET deleted_at = NOW()
  WHERE deleted_at IS NULL
    AND created_at < NOW() - INTERVAL '90 days';
  
  -- Hard delete soft-deleted messages after 30 more days
  DELETE FROM public.messages
  WHERE deleted_at IS NOT NULL
    AND deleted_at < NOW() - INTERVAL '30 days';
  
  RAISE NOTICE 'cleanup_expired_messages: completed at %', NOW();
END;
$$ LANGUAGE plpgsql;

-- 5.2 Function: Mark messages as read
CREATE OR REPLACE FUNCTION public.mark_messages_as_read(
  p_message_ids UUID[],
  p_user_id UUID
)
RETURNS void AS $$
BEGIN
  -- Upsert read receipts (ignore conflicts)
  INSERT INTO public.read_receipts(message_id, user_id, read_at)
  SELECT unnest(p_message_ids), p_user_id, NOW()
  ON CONFLICT(message_id, user_id) DO NOTHING;
END;
$$ LANGUAGE plpgsql;

-- 5.3 Function: Get unread message count for user
CREATE OR REPLACE FUNCTION public.get_unread_count(
  p_conversation_id UUID,
  p_user_id UUID
)
RETURNS INTEGER AS $$
DECLARE
  v_count INTEGER;
BEGIN
  SELECT COUNT(*)
  INTO v_count
  FROM public.messages m
  WHERE m.conversation_id = p_conversation_id
    AND m.deleted_at IS NULL
    AND NOT EXISTS (
      SELECT 1 FROM public.read_receipts rr
      WHERE rr.message_id = m.id AND rr.user_id = p_user_id
    );
  
  RETURN COALESCE(v_count, 0);
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- 6. FUNCTIONS FOR COMMUNITY MANAGEMENT
-- ============================================================================

-- 6.1 Function: Create community
CREATE OR REPLACE FUNCTION public.create_vendor_community(
  p_vendor_id UUID,
  p_name TEXT,
  p_description TEXT DEFAULT NULL,
  p_logo_url TEXT DEFAULT NULL,
  p_is_public BOOLEAN DEFAULT FALSE
)
RETURNS jsonb AS $$
DECLARE
  v_community_id UUID;
  v_settings_id UUID;
BEGIN
  -- Create community
  INSERT INTO public.vendor_communities(vendor_id, name, description, logo_url, is_public)
  VALUES(p_vendor_id, p_name, p_description, p_logo_url, p_is_public)
  RETURNING id INTO v_community_id;
  
  -- Create default settings
  INSERT INTO public.community_settings(community_id)
  VALUES(v_community_id)
  RETURNING id INTO v_settings_id;
  
  -- Add vendor as owner
  INSERT INTO public.community_members(community_id, user_id, role)
  VALUES(v_community_id, p_vendor_id, 'owner');
  
  RETURN jsonb_build_object(
    'community_id', v_community_id,
    'name', p_name,
    'success', true
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 6.2 Function: Join community
CREATE OR REPLACE FUNCTION public.join_community(
  p_community_id UUID,
  p_user_id UUID
)
RETURNS jsonb AS $$
DECLARE
  v_is_public BOOLEAN;
BEGIN
  -- Check if community is public or user is invited
  SELECT is_public INTO v_is_public
  FROM public.vendor_communities
  WHERE id = p_community_id AND deleted_at IS NULL;
  
  IF NOT v_is_public THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Community is private. Request membership or await invitation.'
    );
  END IF;
  
  -- Add user to community
  INSERT INTO public.community_members(community_id, user_id, role)
  VALUES(p_community_id, p_user_id, 'member')
  ON CONFLICT(community_id, user_id) DO UPDATE
  SET left_at = NULL; -- Rejoin if previously left
  
  RETURN jsonb_build_object('success', true, 'joined', true);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================
-- 7. UPDATES TO EXISTING RPC FUNCTIONS
-- ============================================================================

-- 7.1 UPDATE send_conversation_message to handle attachments
-- (This will be done in a separate migration to preserve existing function)

-- 7.2 UPDATE get_or_create_customer_conversation to use actors table
-- (This will be done in a separate migration to preserve existing function)

-- ============================================================================
-- 8. ENABLE REALTIME FOR NEW TABLES
-- ============================================================================

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.message_attachments;
EXCEPTION WHEN duplicate_object THEN
  -- Table already in publication, ignore
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.read_receipts;
EXCEPTION WHEN duplicate_object THEN
  -- Table already in publication, ignore
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.community_messages;
EXCEPTION WHEN duplicate_object THEN
  -- Table already in publication, ignore
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.vendor_communities;
EXCEPTION WHEN duplicate_object THEN
  -- Table already in publication, ignore
END $$;

-- ============================================================================
-- 9. GRANTS FOR SECURITY
-- ============================================================================

GRANT SELECT, INSERT, UPDATE, DELETE ON public.conversations TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.messages TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.message_attachments TO authenticated;
GRANT SELECT, INSERT ON public.read_receipts TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.conversation_settings TO authenticated;
GRANT EXECUTE ON FUNCTION public.cleanup_expired_messages TO authenticated;
GRANT EXECUTE ON FUNCTION public.mark_messages_as_read TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_unread_count TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_vendor_community TO authenticated;
GRANT EXECUTE ON FUNCTION public.join_community TO authenticated;

-- ============================================================================
-- 10. NOTES FOR DEPLOYMENT
-- ============================================================================

/*
DEPLOYMENT CHECKLIST:

1. PRE-DEPLOYMENT
   - [ ] Backup production database
   - [ ] Run migration on staging first
   - [ ] Verify no performance regressions
   - [ ] Update client-side TypeScript types

2. DEPLOYMENT
   - [ ] Run migration on production (non-blocking)
   - [ ] Verify all new tables created
   - [ ] Verify indexes created successfully
   - [ ] Grant permissions completed

3. POST-DEPLOYMENT
   - [ ] Enable RLS policies (separate migration)
   - [ ] Set up cleanup job: SELECT cleanup_expired_messages() every day at 2 AM
   - [ ] Monitor message_search_index performance
   - [ ] Monitor community feature stability

4. ROLLBACK (if needed)
   - [ ] Transactions support rollback
   - [ ] No data loss (all additive changes)
   - [ ] Indexes can be dropped independently

5. FUTURE
   - [ ] Implement RLS policies (security.sql)
   - [ ] Add full-text search triggers
   - [ ] Migrate denormalized actor metadata to conversations table
   - [ ] Create archive tables for old messages (table partitioning)
*/

-- ============================================================================
-- END MIGRATION
-- ============================================================================
