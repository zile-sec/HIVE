-- =============================================================================
-- PHASE 2: DEFENSIVE SECURITY HARDENING & ROW-LEVEL SECURITY (RLS)
-- =============================================================================

-- Execute AFTER Phase 1 is complete and validated

-- =============================================================================
-- STEP 1: CREATE IMMUTABILITY TRIGGER FOR FINANCIAL RECORDS
-- =============================================================================

CREATE OR REPLACE FUNCTION public.block_financial_alterations()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'Financial data mutation blocked. Transaction records are strictly immutable per Bank of Zambia regulations (BOZ). Use INSERT-only approach for corrections.';
END;
$$ LANGUAGE plpgsql;

-- Apply immutability blocks to financial tables
-- Create immutability triggers only if the target tables exist and triggers are missing
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'hive_ledger'
  ) THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_trigger WHERE tgname = 'lock_hive_ledger_immutability'
    ) THEN
      EXECUTE $tr$
        CREATE TRIGGER lock_hive_ledger_immutability
        BEFORE UPDATE OR DELETE ON public.hive_ledger
        FOR EACH ROW EXECUTE FUNCTION public.block_financial_alterations();
      $tr$;
    END IF;
  END IF;
END$$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'wallet_transactions'
  ) THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_trigger WHERE tgname = 'lock_wallet_transactions_immutability'
    ) THEN
      EXECUTE $tr$
        CREATE TRIGGER lock_wallet_transactions_immutability
        BEFORE UPDATE OR DELETE ON public.wallet_transactions
        FOR EACH ROW EXECUTE FUNCTION public.block_financial_alterations();
      $tr$;
    END IF;
  END IF;
END$$;

-- =============================================================================
-- STEP 2: ENABLE ROW-LEVEL SECURITY ON ALL OPERATIVE TABLES
-- =============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sme_stores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'orders_v2'
  ) THEN
    EXECUTE 'ALTER TABLE public.orders_v2 ENABLE ROW LEVEL SECURITY';
  END IF;
END $$;
ALTER TABLE IF EXISTS public.couriers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hive_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

-- Note: PostgreSQL does not support row-level triggers on SELECT.
-- Ensure hive_wallets RLS is enabled if the table exists; do not attempt a SELECT trigger.
ALTER TABLE IF EXISTS public.hive_wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.wallet_transactions ENABLE ROW LEVEL SECURITY;

-- =============================================================================
-- STEP 3: PROFILE ISOLATION POLICIES
-- =============================================================================

-- Users can only view/edit their own profile
DROP POLICY IF EXISTS "Users can view their own profile" ON public.profiles;
CREATE POLICY "Users can view their own profile"
ON public.profiles FOR SELECT TO authenticated
USING (id::text = auth.uid()::text);

DROP POLICY IF EXISTS "Users can edit their own profile" ON public.profiles;
CREATE POLICY "Users can edit their own profile"
ON public.profiles FOR UPDATE TO authenticated
USING (id::text = auth.uid()::text)
WITH CHECK (id::text = auth.uid()::text);

-- Allow admin/service role to view all profiles
DROP POLICY IF EXISTS "Service role can manage all profiles" ON public.profiles;
CREATE POLICY "Service role can manage all profiles"
ON public.profiles FOR ALL TO service_role
USING (true);

-- =============================================================================
-- STEP 4: SME STORE ISOLATION POLICIES
-- =============================================================================

-- Store owners can manage their own stores
DROP POLICY IF EXISTS "Store owners manage their stores" ON public.sme_stores;
CREATE POLICY "Store owners manage their stores"
ON public.sme_stores FOR ALL TO authenticated
USING (owner_user_id::text = auth.uid()::text)
WITH CHECK (owner_user_id::text = auth.uid()::text);

-- Public marketplace can view published stores
DROP POLICY IF EXISTS "Public can view published stores" ON public.sme_stores;
CREATE POLICY "Public can view published stores"
ON public.sme_stores FOR SELECT TO anon, authenticated
USING (is_published = true);

-- =============================================================================
-- STEP 5: COURIER ISOLATION POLICIES
-- =============================================================================

-- Couriers can view/edit their own profile
DROP POLICY IF EXISTS "Couriers manage their profile" ON public.couriers;
CREATE POLICY "Couriers manage their profile"
ON public.couriers FOR ALL TO authenticated
USING (profile_id::text = auth.uid()::text)
WITH CHECK (profile_id::text = auth.uid()::text);

-- Dispatch system can assign couriers (via service_role)
DROP POLICY IF EXISTS "Service role manages courier assignment" ON public.couriers;
CREATE POLICY "Service role manages courier assignment"
ON public.couriers FOR ALL TO service_role
USING (true);

-- =============================================================================
-- STEP 6: ORDER ISOLATION POLICIES (OLD TABLE)
-- =============================================================================

-- Customers can view their own orders
DROP POLICY IF EXISTS "Customers view own orders" ON public.orders;
CREATE POLICY "Customers view own orders"
ON public.orders FOR SELECT TO authenticated
USING (buyer_id::text = auth.uid()::text);

-- Store owners can view/manage their store orders
DROP POLICY IF EXISTS "Store owners manage orders" ON public.orders;
CREATE POLICY "Store owners manage orders"
ON public.orders FOR ALL TO authenticated
USING (EXISTS (
    SELECT 1
    FROM public.sme_stores s
    WHERE s.id::text = store_id::text
      AND s.owner_user_id::text = auth.uid()::text
))
WITH CHECK (EXISTS (
    SELECT 1
    FROM public.sme_stores s
    WHERE s.id::text = store_id::text
      AND s.owner_user_id::text = auth.uid()::text
));

-- Assigned couriers can view their orders
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'couriers'
  )
  AND EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'rider_id'
  )
  AND EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'runner_id'
  ) THEN
    DROP POLICY IF EXISTS "Couriers view assigned orders" ON public.orders;
    EXECUTE $pol$
      CREATE POLICY "Couriers view assigned orders"
      ON public.orders FOR SELECT TO authenticated
      USING (
        EXISTS (
          SELECT 1
          FROM public.couriers c
          WHERE c.profile_id::text = auth.uid()::text
            AND (c.id::text = rider_id::text OR c.id::text = runner_id::text)
        )
      );
    $pol$;
  END IF;
END $$;

-- =============================================================================
-- STEP 7: ORDER_V2 ISOLATION POLICIES (NEW TABLE)
-- =============================================================================

-- Customers can view their own orders
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'orders_v2'
  ) THEN
    IF EXISTS (
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'orders_v2' AND column_name = 'buyer_id'
    ) THEN
      DROP POLICY IF EXISTS "Customers view own orders v2" ON public.orders_v2;
      EXECUTE $pol$
        CREATE POLICY "Customers view own orders v2"
        ON public.orders_v2 FOR SELECT TO authenticated
        USING (buyer_id::text = auth.uid()::text);
      $pol$;
    ELSIF EXISTS (
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'orders_v2' AND column_name = 'customer_id'
    ) THEN
      DROP POLICY IF EXISTS "Customers view own orders v2" ON public.orders_v2;
      EXECUTE $pol$
        CREATE POLICY "Customers view own orders v2"
        ON public.orders_v2 FOR SELECT TO authenticated
        USING (customer_id::text = auth.uid()::text);
      $pol$;
    END IF;

    IF EXISTS (
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'orders_v2' AND column_name = 'store_id'
    ) THEN
      DROP POLICY IF EXISTS "Store owners manage orders v2" ON public.orders_v2;
      EXECUTE $pol$
        CREATE POLICY "Store owners manage orders v2"
        ON public.orders_v2 FOR ALL TO authenticated
        USING (EXISTS (
            SELECT 1
            FROM public.sme_stores s
            WHERE s.id::text = store_id::text
              AND s.owner_user_id::text = auth.uid()::text
        ))
        WITH CHECK (EXISTS (
            SELECT 1
            FROM public.sme_stores s
            WHERE s.id::text = store_id::text
              AND s.owner_user_id::text = auth.uid()::text
        ));
      $pol$;
    END IF;

    IF EXISTS (
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'orders_v2' AND column_name = 'assigned_courier_id'
    ) THEN
      DROP POLICY IF EXISTS "Couriers view assigned orders v2" ON public.orders_v2;
      EXECUTE $pol$
        CREATE POLICY "Couriers view assigned orders v2"
        ON public.orders_v2 FOR SELECT TO authenticated
        USING (assigned_courier_id IN (SELECT id FROM public.couriers WHERE profile_id::text = auth.uid()::text));
      $pol$;
    END IF;

    DROP POLICY IF EXISTS "Service role manages order assignment" ON public.orders_v2;
    EXECUTE $pol$
      CREATE POLICY "Service role manages order assignment"
      ON public.orders_v2 FOR ALL TO service_role
      USING (true);
    $pol$;
  END IF;
END $$;

-- =============================================================================
-- STEP 8: MESSAGE ANTI-SPOOFING POLICY
-- =============================================================================

-- Users can ONLY send messages from their verified auth identity
DROP POLICY IF EXISTS "Anti-spoofing: verified auth identity only" ON public.messages;
-- Create message policies only if the messages table exists and the referenced
-- columns actually exist. This avoids runtime errors when a column name differs
-- between the generated types and the live database.
DO $$
DECLARE
  has_sender_actor boolean;
  has_sender boolean;
  has_recipient_actor boolean;
  has_recipient boolean;
  using_cond text := '';
  check_cond text := '';
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'messages'
  ) THEN
    RETURN;
  END IF;

  SELECT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='messages' AND column_name='sender_actor_id') INTO has_sender_actor;
  SELECT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='messages' AND column_name='sender_id') INTO has_sender;
  SELECT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='messages' AND column_name='recipient_actor_id') INTO has_recipient_actor;
  SELECT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='messages' AND column_name='recipient_id') INTO has_recipient;

  -- Build WITH CHECK (anti-spoofing). Prefer actor column when present.
  IF has_sender_actor THEN
    check_cond := 'CASE WHEN sender_actor_id IS NOT NULL THEN sender_actor_id::text = auth.uid()::text'
                 || CASE WHEN has_sender THEN ' WHEN sender_id IS NOT NULL THEN sender_id::text = auth.uid()::text' ELSE '' END
                 || ' ELSE false END';
  ELSIF has_sender THEN
    check_cond := 'CASE WHEN sender_id IS NOT NULL THEN sender_id::text = auth.uid()::text ELSE false END';
  END IF;

  IF check_cond <> '' THEN
    EXECUTE 'DROP POLICY IF EXISTS "Anti-spoofing: verified auth identity only" ON public.messages;';
    EXECUTE format($pol$
      CREATE POLICY "Anti-spoofing: verified auth identity only"
      ON public.messages FOR INSERT TO authenticated
      WITH CHECK (%s);
    $pol$, check_cond);
  END IF;

  -- Build USING clause for SELECT visibility from whichever identity columns exist.
  IF has_sender_actor THEN
    using_cond := using_cond || 'sender_actor_id::text = auth.uid()::text';
  END IF;
  IF has_recipient_actor THEN
    IF using_cond <> '' THEN using_cond := using_cond || ' OR '; END IF;
    using_cond := using_cond || 'recipient_actor_id::text = auth.uid()::text';
  END IF;
  IF has_sender THEN
    IF using_cond <> '' THEN using_cond := using_cond || ' OR '; END IF;
    using_cond := using_cond || 'sender_id::text = auth.uid()::text';
  END IF;
  IF has_recipient THEN
    IF using_cond <> '' THEN using_cond := using_cond || ' OR '; END IF;
    using_cond := using_cond || 'recipient_id::text = auth.uid()::text';
  END IF;

  IF using_cond <> '' THEN
    EXECUTE 'DROP POLICY IF EXISTS "Users view their messages" ON public.messages;';
    EXECUTE format($pol$
      CREATE POLICY "Users view their messages"
      ON public.messages FOR SELECT TO authenticated
      USING (%s);
    $pol$, using_cond);
  END IF;
END $$;

-- =============================================================================
-- STEP 9: FINANCIAL LEDGER POLICIES
-- =============================================================================

-- Users can only view their own ledger entries
DROP POLICY IF EXISTS "Users view own ledger entries" ON public.hive_ledger;
CREATE POLICY "Users view own ledger entries"
ON public.hive_ledger FOR SELECT TO authenticated
USING (user_id::text = auth.uid()::text);

-- Only service_role can INSERT (system records transactions)
DROP POLICY IF EXISTS "System records financial transactions" ON public.hive_ledger;
CREATE POLICY "System records financial transactions"
ON public.hive_ledger FOR INSERT TO service_role
WITH CHECK (true);

-- No one can UPDATE or DELETE (immutable via trigger)

-- =============================================================================
-- STEP 10: WALLET POLICIES (IF TABLE EXISTS)
-- =============================================================================

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'hive_wallets'
  ) THEN
    DROP POLICY IF EXISTS "Users view own wallet" ON public.hive_wallets;
    EXECUTE $pol$
      CREATE POLICY "Users view own wallet"
      ON public.hive_wallets FOR SELECT TO authenticated
      USING (user_id::text = auth.uid()::text);
    $pol$;

    DROP POLICY IF EXISTS "Service role manages wallets" ON public.hive_wallets;
    EXECUTE $pol$
      CREATE POLICY "Service role manages wallets"
      ON public.hive_wallets FOR ALL TO service_role
      USING (true);
    $pol$;
  END IF;
END $$;

-- =============================================================================
-- STEP 11: VERIFICATION QUERIES
-- =============================================================================

-- Verify RLS is enabled on target tables
SELECT tablename
FROM pg_tables
WHERE schemaname = 'public'
  AND rowsecurity = true
  AND tablename IN (
    'profiles', 'sme_stores', 'orders', 'orders_v2', 'couriers',
    'hive_ledger', 'messages', 'hive_wallets', 'wallet_transactions'
  )
ORDER BY tablename;

-- Check immutability trigger status
SELECT trigger_name, event_manipulation, event_object_table
FROM information_schema.triggers
WHERE trigger_schema = 'public'
  AND trigger_name LIKE '%immutability%'
  AND event_object_table IN ('hive_ledger', 'wallet_transactions')
ORDER BY event_object_table;

-- List RLS policies only for operative tables
SELECT schemaname, tablename, policyname, permissive, roles, qual, with_check
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN (
    'profiles', 'sme_stores', 'orders', 'orders_v2', 'couriers',
    'messages', 'hive_ledger', 'hive_wallets', 'wallet_transactions'
  )
ORDER BY tablename, policyname;

-- =============================================================================
-- MIGRATION COMPLETE - PHASE 2
-- =============================================================================

-- All security policies are now in place:
-- ✓ RLS enabled on all operative tables
-- ✓ Financial data immutable (no updates/deletes)
-- ✓ Message spoofing prevented
-- ✓ Multi-tenant isolation enforced
-- ✓ Service role can still perform admin operations
