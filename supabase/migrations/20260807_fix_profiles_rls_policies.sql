-- =====================================================================
-- 2026-08-07 — Fix Profiles RLS Policies
--
-- Problem: phase2-security-hardening.sql applied incorrect RLS policies
--          on profiles table that check `id` instead of `user_id`.
--          This blocks profile fetch during auth resolution, causing
--          currentStore to remain null and StorefrontBuilder to show
--          "Storefront is only for Vendor accounts" even for valid vendors.
--
-- Root Cause:
--   - profiles.id ≠ auth.uid() (they're different UUIDs)
--   - profiles.user_id = auth.uid() (this is the correct mapping)
--   - Missing INSERT policy prevents profile creation during signup
--
-- Solution: Recreate profiles policies using user_id column
-- =====================================================================

-- Step 1: Ensure RLS is enabled
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- Step 2: Drop all existing policies on profiles
DROP POLICY IF EXISTS "Users can view their own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can edit their own profile" ON public.profiles;
DROP POLICY IF EXISTS "Service role can manage all profiles" ON public.profiles;
DROP POLICY IF EXISTS "profiles_select_own" ON public.profiles;
DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
DROP POLICY IF EXISTS "profiles_service_role_all" ON public.profiles;

-- Step 3: Create correct RLS policies using user_id column

-- Users can SELECT their own profile (for auth resolution, storefront access, etc.)
CREATE POLICY "profiles_select_own"
ON public.profiles
FOR SELECT
TO authenticated
USING (user_id::text = auth.uid()::text);

-- Users can INSERT their own profile (during signup)
CREATE POLICY "profiles_insert_own"
ON public.profiles
FOR INSERT
TO authenticated
WITH CHECK (user_id::text = auth.uid()::text);

-- Users can UPDATE their own profile
CREATE POLICY "profiles_update_own"
ON public.profiles
FOR UPDATE
TO authenticated
USING (user_id::text = auth.uid()::text)
WITH CHECK (user_id::text = auth.uid()::text);

-- Service role can manage all profiles (admin access)
CREATE POLICY "profiles_service_role_all"
ON public.profiles
FOR ALL
TO service_role
USING (true);

-- =====================================================================
-- VERIFICATION QUERIES
-- =====================================================================
-- After running, verify:
-- 1. SELECT policyname, cmd, qual, with_check 
--    FROM pg_policies WHERE tablename = 'profiles';
-- 2. Test: sign up as vendor → go to /retailer-studio/storefront → should show editor
-- =====================================================================