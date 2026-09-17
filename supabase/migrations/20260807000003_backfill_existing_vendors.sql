-- =====================================================================
-- 2026-08-07 — Backfill Existing Vendors
--
-- Ensures all existing vendor accounts have:
-- 1. Complete profiles with correct role and business_type
-- 2. Corresponding sme_stores rows via ensureStore()
-- 3. Proper is_published flag for storefront visibility
--
-- Run AFTER applying 20260807000001_fix_profiles_rls_policies.sql
-- =====================================================================

-- Step 1: Check current state - list all vendors in auth but missing profiles
-- This identifies users who signed up as vendor but profile creation failed
-- due to the broken RLS INSERT policy

-- Note: This requires service_role key to run properly
-- Run in Supabase SQL Editor with service_role or via admin API

-- =====================================================================
-- VERIFICATION: Check existing vendor profiles
-- =====================================================================
SELECT 
  p.user_id,
  p.full_name,
  p.role,
  p.business_type,
  p.service_fulfillment,
  p.pulse_credits,
  p.zmw_balance,
  s.id as store_id,
  s.brand_name,
  s.store_slug,
  s.is_published,
  s.business_type as store_business_type
FROM public.profiles p
LEFT JOIN public.sme_stores s ON s.owner_user_id = p.user_id
WHERE p.role = 'vendor'
ORDER BY p.user_id;

-- =====================================================================
-- BACKFILL: Ensure all vendors have sme_stores rows
-- =====================================================================
-- This will create store rows for any vendor missing one
-- Run for each vendor user_id found above, or use the function below

-- Option A: Manual backfill for specific user
-- SELECT public.ensure_store_for_user('USER_UUID_HERE');

-- Option B: Batch backfill all vendors missing stores
-- (Requires a helper function - see below)

-- =====================================================================
-- HELPER: Function to ensure store exists for a user
-- =====================================================================
CREATE OR REPLACE FUNCTION public.ensure_store_for_user(target_user_id UUID)
RETURNS public.sme_stores
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_profile public.profiles%ROWTYPE;
  v_store public.sme_stores%ROWTYPE;
  v_brand_seed TEXT;
  v_slug TEXT;
  v_slug_candidate TEXT;
  v_counter INT := 1;
BEGIN
  -- Get profile
  SELECT * INTO v_profile
  FROM public.profiles
  WHERE user_id = target_user_id
  AND role = 'vendor';
  
  IF NOT FOUND THEN
    RAISE EXCEPTION 'No vendor profile found for user_id: %', target_user_id;
  END IF;
  
  -- Check if store already exists
  SELECT * INTO v_store
  FROM public.sme_stores
  WHERE owner_user_id = target_user_id;
  
  IF FOUND THEN
    RETURN v_store;
  END IF;
  
  -- Build brand name from profile
  v_brand_seed := COALESCE(v_profile.full_name, 'My Store');
  v_slug := LOWER(REGEXP_REPLACE(v_brand_seed, '[^a-zA-Z0-9]+', '-', 'g'));
  v_slug_candidate := v_slug;
  
  -- Ensure unique slug
  WHILE EXISTS (SELECT 1 FROM public.sme_stores WHERE store_slug = v_slug_candidate) LOOP
    v_counter := v_counter + 1;
    v_slug_candidate := v_slug || '-' || v_counter;
  END LOOP;
  
  -- Create store
  INSERT INTO public.sme_stores (
    owner_user_id,
    brand_name,
    store_slug,
    business_type,
    is_published,
    draft_data,
    storefront_config
  ) VALUES (
    target_user_id,
    v_brand_seed,
    v_slug_candidate,
    COALESCE(v_profile.business_type, 'retail'),
    false,
    '{}'::jsonb,
    jsonb_build_object(
      'brand_colors', jsonb_build_object('primary', '#B37C1C', 'secondary', '#D4A574', 'accent', '#FFFBF2'),
      'background_banner', jsonb_build_object('type', 'gradient', 'gradient', ARRAY['#B37C1C', '#1a1a2e']),
      'show_deals_section', true
    )
  ) RETURNING * INTO v_store;
  
  RETURN v_store;
END;
$$;

-- =====================================================================
-- BATCH BACKFILL: Create stores for all vendors missing them
-- =====================================================================
DO $$
DECLARE
  v_record RECORD;
  v_store public.sme_stores%ROWTYPE;
BEGIN
  FOR v_record IN
    SELECT p.user_id, p.full_name, p.business_type
    FROM public.profiles p
    WHERE p.role = 'vendor'
    AND NOT EXISTS (
      SELECT 1 FROM public.sme_stores s WHERE s.owner_user_id = p.user_id
    )
  LOOP
    BEGIN
      SELECT * INTO v_store FROM public.ensure_store_for_user(v_record.user_id);
      RAISE NOTICE 'Created store for vendor % (user_id: %)', v_store.brand_name, v_store.owner_user_id;
    EXCEPTION WHEN OTHERS THEN
      RAISE NOTICE 'Failed to create store for user_id %: %', v_record.user_id, SQLERRM;
    END;
  END LOOP;
END;
$$;

-- =====================================================================
-- FIX: Ensure is_published defaults to true for existing stores
-- (so they appear in public marketplace)
-- =====================================================================
UPDATE public.sme_stores
SET is_published = true
WHERE is_published = false
AND brand_name IS NOT NULL
AND store_slug IS NOT NULL;

-- =====================================================================
-- FIX: Backfill missing business_type on stores from profiles
-- =====================================================================
UPDATE public.sme_stores s
SET business_type = p.business_type
FROM public.profiles p
WHERE s.owner_user_id = p.user_id
AND s.business_type IS NULL
AND p.business_type IS NOT NULL;

-- =====================================================================
-- VERIFICATION: Final check
-- =====================================================================
SELECT 
  p.user_id,
  p.full_name,
  p.role,
  p.business_type as profile_business_type,
  s.id as store_id,
  s.brand_name,
  s.store_slug,
  s.is_published,
  s.business_type as store_business_type,
  CASE WHEN s.id IS NOT NULL THEN '✓ HAS STORE' ELSE '✗ MISSING STORE' END as store_status
FROM public.profiles p
LEFT JOIN public.sme_stores s ON s.owner_user_id = p.user_id
WHERE p.role = 'vendor'
ORDER BY p.user_id;

-- =====================================================================
-- CLEANUP: Drop helper function after use (optional)
-- =====================================================================
-- DROP FUNCTION IF EXISTS public.ensure_store_for_user(UUID);
-- =====================================================================