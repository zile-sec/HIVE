# Phase 1 Execution - Quick Start

**Do this NOW** if you want to begin immediately.

---

## ✅ Pre-Flight Check

Before pasting SQL, verify:

- [ ] Full database backup created (you can restore if needed)
- [ ] You're running this in **Supabase SQL Editor** or via **psql CLI**
- [ ] Not during peak usage hours
- [ ] Team is ready for dual-write app update

---

## Step 1: Create Backup (RIGHT NOW)

### Using Supabase Dashboard

1. Go to **Database** → **Backups**
2. Click **Start new backup** 
3. Wait for backup to complete
4. Download and save locally

### Using Command Line

```bash
# Backup your database
pg_dump postgresql://[user]:[password]@[host]:[port]/[db_name] > backup_phase1_$(date +%Y%m%d_%H%M%S).sql

# Verify it worked (file should be > 1MB usually)
ls -lh backup_phase1_*.sql
```

---

## Step 2: Copy & Paste This SQL

Go to **Supabase → SQL Editor** and paste the following:

```sql
-- =============================================================================
-- PHASE 1: SYSTEMIC RE-NORMALIZATION
-- Safe, idempotent migration for Supabase/Postgres
-- =============================================================================

-- STEP 1: ADD MISSING COLUMNS TO PROFILES
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS cashback_balance NUMERIC(19,4) DEFAULT 0.0000 NOT NULL,
  ADD COLUMN IF NOT EXISTS loyalty_tier TEXT DEFAULT 'bronze' NOT NULL,
  ADD COLUMN IF NOT EXISTS loyalty_points BIGINT DEFAULT 0 NOT NULL,
  ADD COLUMN IF NOT EXISTS is_online BOOLEAN DEFAULT false NOT NULL,
  ADD COLUMN IF NOT EXISTS last_location_update TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now() NOT NULL;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'profiles'
      AND column_name = 'zmw_balance'
  )
  AND NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'chk_positive_zmw_balance'
      AND conrelid = 'public.profiles'::regclass
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT chk_positive_zmw_balance CHECK (zmw_balance >= 0);
  END IF;

  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'profiles'
      AND column_name = 'cashback_balance'
  )
  AND NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'chk_positive_cashback'
      AND conrelid = 'public.profiles'::regclass
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT chk_positive_cashback CHECK (cashback_balance >= 0);
  END IF;
END $$;

UPDATE public.profiles
SET updated_at = COALESCE(updated_at, now())
WHERE updated_at IS NULL;

-- STEP 2: CREATE COURIERS TABLE
CREATE TABLE IF NOT EXISTS public.couriers (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    profile_id UUID NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE RESTRICT,
    vehicle_type TEXT NOT NULL
      CONSTRAINT chk_vehicle_type CHECK (vehicle_type IN ('bicycle', 'motorbike', 'foot', 'vehicle')),
    license_plate TEXT UNIQUE,
    is_available BOOLEAN DEFAULT false NOT NULL,
    tax_debt NUMERIC(19,4) DEFAULT 0.0000 NOT NULL
      CONSTRAINT chk_tax_debt_positive CHECK (tax_debt >= 0),
    created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_couriers_profile_id ON public.couriers(profile_id);
CREATE INDEX IF NOT EXISTS idx_couriers_is_available ON public.couriers(is_available);

-- STEP 3: BACKFILL COURIERS FROM RIDERS (safe join based on available columns)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'riders'
      AND column_name = 'phone'
  ) THEN
    INSERT INTO public.couriers (profile_id, vehicle_type, is_available, created_at)
    SELECT
      p.id,
      'motorbike' AS vehicle_type,
      false AS is_available,
      COALESCE(r.created_at, now()) AS created_at
    FROM public.riders r
    INNER JOIN public.profiles p ON p.phone = r.phone
    WHERE r.id IS NOT NULL
      AND NOT EXISTS (
        SELECT 1 FROM public.couriers c WHERE c.profile_id = p.id
      )
    ON CONFLICT (profile_id) DO NOTHING;
  ELSIF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'riders'
      AND column_name = 'whatsapp_number'
  ) THEN
    INSERT INTO public.couriers (profile_id, vehicle_type, is_available, created_at)
    SELECT
      p.id,
      'motorbike' AS vehicle_type,
      false AS is_available,
      COALESCE(r.created_at, now()) AS created_at
    FROM public.riders r
    INNER JOIN public.profiles p ON p.phone = r.whatsapp_number
    WHERE r.id IS NOT NULL
      AND NOT EXISTS (
        SELECT 1 FROM public.couriers c WHERE c.profile_id = p.id
      )
    ON CONFLICT (profile_id) DO NOTHING;
  END IF;
END $$;

-- STEP 4: BACKFILL COURIERS FROM RUNNERS (only if a phone-based profile link exists)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'runners'
      AND column_name = 'phone'
  ) THEN
    INSERT INTO public.couriers (profile_id, vehicle_type, is_available, tax_debt, created_at)
    SELECT
      p.id,
      'foot' AS vehicle_type,
      false AS is_available,
      COALESCE(r.tax_debt, 0) AS tax_debt,
      COALESCE(r.created_at, now()) AS created_at
    FROM public.runners r
    INNER JOIN public.profiles p ON p.phone = r.phone
    WHERE r.id IS NOT NULL
      AND NOT EXISTS (
        SELECT 1 FROM public.couriers c WHERE c.profile_id = p.id
      )
    ON CONFLICT (profile_id) DO NOTHING;
  END IF;
END $$;

-- STEP 5: CREATE ORDERS_V2 TABLE
CREATE TABLE IF NOT EXISTS public.orders_v2 (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    tracking_token UUID DEFAULT gen_random_uuid() NOT NULL UNIQUE,
    customer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    store_id BIGINT NOT NULL REFERENCES public.sme_stores(id) ON DELETE RESTRICT,
    total_amount NUMERIC(19,4) NOT NULL
      CONSTRAINT chk_order_amount CHECK (total_amount > 0),
    system_fee NUMERIC(19,4) NOT NULL DEFAULT 0,
    hive_skim_amount NUMERIC(19,4) NOT NULL DEFAULT 0,
    status TEXT DEFAULT 'pending' NOT NULL
      CONSTRAINT chk_order_status CHECK (status IN ('pending', 'accepted', 'processing', 'dispatched', 'delivered', 'cancelled')),
    delivery_status TEXT DEFAULT 'unassigned' NOT NULL
      CONSTRAINT chk_delivery_status CHECK (delivery_status IN ('unassigned', 'assigned', 'picked_up', 'delivered', 'failed')),
    delivery_address TEXT NOT NULL,
    otp_code TEXT NOT NULL,
    otp_verified BOOLEAN DEFAULT false NOT NULL,
    assigned_courier_id BIGINT REFERENCES public.couriers(id) ON DELETE SET NULL,
    item_id BIGINT REFERENCES public.hive_catalogue(id) ON DELETE SET NULL,
    item_type TEXT,
    quantity INT,
    created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
    assigned_at TIMESTAMPTZ,
    picked_up_at TIMESTAMPTZ,
    delivered_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_orders_v2_customer_id ON public.orders_v2(customer_id);
CREATE INDEX IF NOT EXISTS idx_orders_v2_store_id ON public.orders_v2(store_id);
CREATE INDEX IF NOT EXISTS idx_orders_v2_status ON public.orders_v2(status);
CREATE INDEX IF NOT EXISTS idx_orders_v2_tracking_token ON public.orders_v2(tracking_token);
CREATE INDEX IF NOT EXISTS idx_orders_v2_assigned_courier_id ON public.orders_v2(assigned_courier_id);
CREATE INDEX IF NOT EXISTS idx_orders_v2_created_at ON public.orders_v2(created_at);

-- STEP 6: BACKFILL ORDERS_V2 FROM ORDERS
INSERT INTO public.orders_v2 (
    tracking_token, customer_id, store_id, total_amount, system_fee,
    hive_skim_amount, status, delivery_address, otp_code, item_id,
    item_type, quantity, created_at, otp_verified, delivery_status
)
SELECT
    COALESCE(o.tracking_token, gen_random_uuid()),
    CASE
      WHEN o.buyer_id IS NOT NULL
           AND o.buyer_id::text ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' THEN o.buyer_id::uuid
      WHEN p.id IS NOT NULL THEN p.id
      ELSE NULL
    END AS customer_id,
    COALESCE(o.store_id, o.sme_id) AS store_id,
    COALESCE(o.total_amount, o.total_price, 0) AS total_amount,
    COALESCE(o.system_fee, 0) AS system_fee,
    COALESCE(o.hive_skim_amount, 0) AS hive_skim_amount,
    COALESCE(o.status, 'pending') AS status,
    COALESCE(o.delivery_address, '') AS delivery_address,
    COALESCE(o.otp_code, '0000') AS otp_code,
    o.item_id,
    o.item_type,
    o.quantity,
    o.created_at,
    false AS otp_verified,
    CASE
      WHEN o.status = 'delivered' THEN 'delivered'
      WHEN o.status = 'dispatched' THEN 'picked_up'
      WHEN o.status = 'accepted' OR o.status = 'processing' THEN 'assigned'
      ELSE 'unassigned'
    END AS delivery_status
FROM public.orders o
LEFT JOIN public.profiles p ON p.phone = o.customer_phone
LEFT JOIN public.sme_stores s ON s.id = COALESCE(o.store_id, o.sme_id)
WHERE o.id IS NOT NULL
  AND s.id IS NOT NULL
  AND p.id IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM public.orders_v2 ov2 WHERE ov2.id = o.id
  )
ON CONFLICT (id) DO NOTHING;
```

**Click "Run" in the SQL Editor**

---

## Step 3: Validate (Run These Checks)

Paste each validation query one at a time:

### Check 1: Data Counts
```sql
SELECT 
    (SELECT COUNT(*) FROM public.orders) as old_orders_count,
    (SELECT COUNT(*) FROM public.orders_v2) as new_orders_count,
    (SELECT COUNT(*) FROM public.couriers) as couriers_count,
    (SELECT COUNT(*) FROM public.riders) as riders_count,
    (SELECT COUNT(*) FROM public.runners) as runners_count;
```

**Expected**: Both order counts should be equal or very close

### Check 2: No Orphaned Orders
```sql
SELECT COUNT(*) as orphaned_orders
FROM public.orders_v2
WHERE customer_id IS NULL OR customer_id NOT IN (SELECT id FROM public.profiles);
```

**Expected**: Should return 0

### Check 3: Courier Consolidation
```sql
SELECT 
    (SELECT COUNT(*) FROM public.couriers WHERE vehicle_type != 'foot') as motorbike_couriers,
    (SELECT COUNT(*) FROM public.couriers WHERE vehicle_type = 'foot') as foot_couriers,
    (SELECT COUNT(*) FROM public.couriers WHERE is_available = true) as available_couriers;
```

**Expected**: Should see couriers from both riders and runners

---

## Step 4: What Happens Now

✅ **Migration is COMPLETE**

New tables created:
- `couriers` - unified courier model
- `orders_v2` - normalized orders table

Profiles table enhanced:
- `cashback_balance`, `loyalty_tier`, `loyalty_points` added
- `is_online`, `last_location_update`, `updated_at` added

Old tables still exist (for safety):
- `orders` - still there for fallback
- `riders`, `runners` - still there for reference

---

## Step 5: Application Code Changes

Your app needs to be updated for **dual-write pattern**:

```typescript
// Example: Write to both tables during transition (30 days)

async function createOrder(data) {
  // Write to NEW table (primary)
  const newOrder = await supabase
    .from('orders_v2')
    .insert([{
      customer_id: data.buyer_id,
      store_id: data.store_id,
      total_amount: data.total_price,
      delivery_address: data.delivery_address,
      otp_code: data.otp_code,
      // ... other normalized fields
    }])
    .select()
    .single();

  // Also write to OLD table (for backward compatibility)
  await supabase
    .from('orders')
    .insert([data]);

  return newOrder;
}

// Read from new table, fallback to old
async function getOrder(id) {
  let order = await supabase
    .from('orders_v2')
    .select('*')
    .eq('id', id)
    .single();

  if (!order.data) {
    // Fallback to old table
    order = await supabase
      .from('orders')
      .select('*')
      .eq('id', id)
      .single();
  }

  return order.data;
}
```

---

## Step 6: Monitor for 30 Days

Run this daily to check data parity:

```sql
SELECT 
    DATE_TRUNC('day', created_at) as day,
    COUNT(*) as orders_count
FROM public.orders_v2
WHERE created_at >= CURRENT_DATE - INTERVAL '7 days'
GROUP BY day
ORDER BY day;
```

---

## When Ready to Cutover (Day 30+)

Once you're confident the migration is working:

```sql
-- Verify no data loss
SELECT COUNT(*) FROM orders WHERE id NOT IN (SELECT id FROM orders_v2);

-- Archive old table
ALTER TABLE orders RENAME TO orders_legacy;

-- Promote new table
ALTER TABLE orders_v2 RENAME TO orders;

-- Update your app to write only to new orders table
```

---

## 🚨 If Something Goes Wrong

**ROLLBACK (5 minutes)**:

```bash
# Restore from backup
psql postgresql://[connection-string] < backup_phase1_20250227_HHMMSS.sql
```

OR in Supabase:
1. Go to **Database** → **Backups**
2. Click **Restore** on the backup you created
3. Confirm
4. Wait for restoration (usually 5-10 minutes)

---

## Success!

After this completes:
✅ New normalized schema ready
✅ Couriers unified
✅ Orders deduplicated
✅ Ready for Phase 2 (security)
✅ Ready for Phase 3 (geospatial)

**Next**: Implement dual-write in app code and monitor for 30 days before cutover.
