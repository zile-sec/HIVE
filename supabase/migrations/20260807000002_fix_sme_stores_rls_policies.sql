-- =====================================================================
-- 2026-08-07 — Verify & Fix SME Stores RLS Policies
--
-- The phase2-security-hardening.sql migration added policies that check
-- `is_published = true` for public SELECT. Need to verify this aligns
-- with the current schema and app requirements.
--
-- Current policies in phase2:
-- - "Store owners manage their stores" - FOR ALL, uses owner_user_id::text = auth.uid()::text
-- - "Public can view published stores" - FOR SELECT, uses is_published = true
--
-- Issues:
-- 1. Text casting on UUID comparison (owner_user_id::text = auth.uid()::text) works but 
--    direct UUID comparison (owner_user_id = auth.uid()) is cleaner
-- 2. "Public can view published stores" restricts to is_published = true
--    but app may need to show unpublished stores to owners
-- 3. Missing policy for owners to view their own unpublished stores
-- =====================================================================

-- Step 1: Ensure RLS is enabled
ALTER TABLE public.sme_stores ENABLE ROW LEVEL SECURITY;

-- Step 2: Drop all existing policies
DROP POLICY IF EXISTS "Store owners manage their stores" ON public.sme_stores;
DROP POLICY IF EXISTS "Public can view published stores" ON public.sme_stores;
DROP POLICY IF EXISTS "sme_stores_select_public" ON public.sme_stores;
DROP POLICY IF EXISTS "sme_stores_select_own" ON public.sme_stores;
DROP POLICY IF EXISTS "sme_stores_insert_own" ON public.sme_stores;
DROP POLICY IF EXISTS "sme_stores_update_own" ON public.sme_stores;
DROP POLICY IF EXISTS "sme_stores_delete_own" ON public.sme_stores;
DROP POLICY IF EXISTS "sme_stores_service_role_all" ON public.sme_stores;

-- Step 3: Create clean, correct policies

-- 1. Public can view PUBLISHED stores (for marketplace browsing)
CREATE POLICY "sme_stores_select_public"
ON public.sme_stores
FOR SELECT
TO anon, authenticated
USING (is_published = true);

-- 2. Store owners can view THEIR OWN store (published or not) - for storefront builder
CREATE POLICY "sme_stores_select_own"
ON public.sme_stores
FOR SELECT
TO authenticated
USING (owner_user_id = auth.uid());

-- 3. Store owners can INSERT their own store
CREATE POLICY "sme_stores_insert_own"
ON public.sme_stores
FOR INSERT
TO authenticated
WITH CHECK (owner_user_id = auth.uid());

-- 4. Store owners can UPDATE their own store
CREATE POLICY "sme_stores_update_own"
ON public.sme_stores
FOR UPDATE
TO authenticated
USING (owner_user_id = auth.uid())
WITH CHECK (owner_user_id = auth.uid());

-- 5. Store owners can DELETE their own store
CREATE POLICY "sme_stores_delete_own"
ON public.sme_stores
FOR DELETE
TO authenticated
USING (owner_user_id = auth.uid());

-- 6. Service role can manage all stores
CREATE POLICY "sme_stores_service_role_all"
ON public.sme_stores
FOR ALL
TO service_role
USING (true);

-- =====================================================================
-- VERIFICATION QUERIES
-- =====================================================================
-- After running, verify:
-- SELECT policyname, cmd, roles, qual, with_check 
-- FROM pg_policies WHERE tablename = 'sme_stores';
--
-- Test cases:
-- 1. Anon user: SELECT * FROM sme_stores WHERE is_published = true; -- should work
-- 2. Authenticated vendor: SELECT * FROM sme_stores WHERE owner_user_id = auth.uid(); -- should work (all their stores)
-- 3. Authenticated vendor: INSERT INTO sme_stores...; -- should work
-- 4. Authenticated vendor: UPDATE sme_stores SET... WHERE owner_user_id = auth.uid(); -- should work
-- =====================================================================