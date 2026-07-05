-- =============================================================================
-- PHASE 1: SYSTEMIC RE-NORMALIZATION & IDENTITY CONSOLIDATION
-- Database: The Hive (Supabase/PostgreSQL 15+)
-- Zero-Downtime Migration with Dual-Write Pattern
-- =============================================================================

-- IMPORTANT: Execute in order. Test each step in staging environment first.

-- =============================================================================
-- STEP 1: ADD MISSING COLUMNS TO PROFILES TABLE
-- =============================================================================

-- Add missing required columns (Phase 1 spec)
ALTER TABLE public.profiles 
ADD COLUMN IF NOT EXISTS cashback_balance NUMERIC(19,4) DEFAULT 0.0000 NOT NULL,
ADD COLUMN IF NOT EXISTS loyalty_tier TEXT DEFAULT 'bronze' NOT NULL,
ADD COLUMN IF NOT EXISTS loyalty_points INT8 DEFAULT 0 NOT NULL,
ADD COLUMN IF NOT EXISTS is_online BOOLEAN DEFAULT false NOT NULL,
ADD COLUMN IF NOT EXISTS last_location_update TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now() NOT NULL;

-- Add constraints
ALTER TABLE public.profiles 
ADD CONSTRAINT IF NOT EXISTS chk_positive_zmw_balance CHECK (zmw_balance >= 0),
ADD CONSTRAINT IF NOT EXISTS chk_positive_cashback CHECK (cashback_balance >= 0);

-- Update timestamp
UPDATE public.profiles SET updated_at = now() WHERE updated_at IS NULL;

-- =============================================================================
-- STEP 2: CREATE UNIFIED COURIERS TABLE
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.couriers (
    id INT8 GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    profile_id UUID NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE RESTRICT,
    vehicle_type TEXT NOT NULL CONSTRAINT chk_vehicle_type 
        CHECK (vehicle_type IN ('bicycle', 'motorbike', 'foot', 'vehicle')),
    license_plate TEXT UNIQUE,
    is_available BOOLEAN DEFAULT false NOT NULL,
    tax_debt NUMERIC(19,4) DEFAULT 0.0000 NOT NULL CONSTRAINT chk_tax_debt_positive CHECK (tax_debt >= 0),
    created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- Index for quick courier lookups
CREATE INDEX IF NOT EXISTS idx_couriers_profile_id ON public.couriers(profile_id);
CREATE INDEX IF NOT EXISTS idx_couriers_is_available ON public.couriers(is_available);

-- =============================================================================
-- STEP 3: BACKFILL COURIERS FROM RIDERS
-- =============================================================================

-- Migrate riders to couriers (if riders table exists and has data)
INSERT INTO public.couriers (profile_id, vehicle_type, is_available, created_at)
SELECT 
    p.id,
    COALESCE(r.vehicle_type, 'motorbike') as vehicle_type,
    COALESCE(r.is_available, false),
    COALESCE(r.created_at, now())
FROM public.riders r
INNER JOIN public.profiles p ON p.phone = r.phone
WHERE r.id IS NOT NULL
AND NOT EXISTS (SELECT 1 FROM public.couriers c WHERE c.profile_id = p.id)
ON CONFLICT (profile_id) DO NOTHING;

-- =============================================================================
-- STEP 4: BACKFILL COURIERS FROM RUNNERS
-- =============================================================================

-- Migrate runners to couriers (if runners table exists and has data)
INSERT INTO public.couriers (profile_id, vehicle_type, is_available, tax_debt, created_at)
SELECT 
    p.id,
    'foot' as vehicle_type,
    COALESCE(r.is_available, false),
    COALESCE(r.tax_debt, 0),
    COALESCE(r.created_at, now())
FROM public.runners r
INNER JOIN public.profiles p ON p.phone = r.phone
WHERE r.id IS NOT NULL
AND NOT EXISTS (SELECT 1 FROM public.couriers c WHERE c.profile_id = p.id)
ON CONFLICT (profile_id) DO NOTHING;

-- =============================================================================
-- STEP 5: CREATE NORMALIZED ORDERS_V2 TABLE
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.orders_v2 (
    id INT8 GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    tracking_token UUID DEFAULT gen_random_uuid() NOT NULL UNIQUE,
    customer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    store_id INT8 NOT NULL REFERENCES public.sme_stores(id) ON DELETE RESTRICT,
    total_amount NUMERIC(19,4) NOT NULL CONSTRAINT chk_order_amount CHECK (total_amount > 0),
    system_fee NUMERIC(19,4) NOT NULL DEFAULT 0,
    hive_skim_amount NUMERIC(19,4) NOT NULL DEFAULT 0,
    status TEXT DEFAULT 'pending' NOT NULL 
        CONSTRAINT chk_order_status CHECK (status IN ('pending', 'accepted', 'processing', 'dispatched', 'delivered', 'cancelled')),
    delivery_status TEXT DEFAULT 'unassigned' NOT NULL
        CONSTRAINT chk_delivery_status CHECK (delivery_status IN ('unassigned', 'assigned', 'picked_up', 'delivered', 'failed')),
    delivery_address TEXT NOT NULL,
    otp_code TEXT NOT NULL,
    otp_verified BOOLEAN DEFAULT false NOT NULL,
    assigned_courier_id INT8 REFERENCES public.couriers(id) ON DELETE SET NULL,
    item_id INT8 REFERENCES public.hive_catalogue(id) ON DELETE SET NULL,
    item_type TEXT,
    quantity INT,
    created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
    assigned_at TIMESTAMPTZ,
    picked_up_at TIMESTAMPTZ,
    delivered_at TIMESTAMPTZ
);

-- Indexes for common queries
CREATE INDEX IF NOT EXISTS idx_orders_v2_customer_id ON public.orders_v2(customer_id);
CREATE INDEX IF NOT EXISTS idx_orders_v2_store_id ON public.orders_v2(store_id);
CREATE INDEX IF NOT EXISTS idx_orders_v2_status ON public.orders_v2(status);
CREATE INDEX IF NOT EXISTS idx_orders_v2_tracking_token ON public.orders_v2(tracking_token);
CREATE INDEX IF NOT EXISTS idx_orders_v2_assigned_courier_id ON public.orders_v2(assigned_courier_id);
CREATE INDEX IF NOT EXISTS idx_orders_v2_created_at ON public.orders_v2(created_at);

-- =============================================================================
-- STEP 6: BACKFILL ORDERS_V2 FROM ORDERS
-- =============================================================================

-- Migrate orders data with normalized schema
INSERT INTO public.orders_v2 (
    id, tracking_token, customer_id, store_id, total_amount, system_fee,
    hive_skim_amount, status, delivery_address, otp_code, item_id,
    item_type, quantity, created_at, otp_verified, delivery_status
)
SELECT 
    o.id,
    COALESCE(o.tracking_token, gen_random_uuid()),
    COALESCE(o.buyer_id::uuid, p.id), -- Use buyer_id if set, else derive from order context
    COALESCE(o.store_id, o.sme_id), -- store_id is primary, sme_id is fallback
    COALESCE(o.total_amount, o.total_price, 0),
    COALESCE(o.system_fee, 0),
    COALESCE(o.hive_skim_amount, 0),
    COALESCE(o.status, 'pending'),
    o.delivery_address,
    COALESCE(o.otp_code, '0000'),
    o.item_id,
    o.item_type,
    o.quantity,
    o.created_at,
    false as otp_verified, -- Default to false; can be updated separately
    CASE 
        WHEN o.status = 'delivered' THEN 'delivered'
        WHEN o.status = 'dispatched' THEN 'picked_up'
        WHEN o.status = 'accepted' OR o.status = 'processing' THEN 'assigned'
        ELSE 'unassigned'
    END as delivery_status
FROM public.orders o
LEFT JOIN public.profiles p ON p.phone = o.customer_phone
WHERE o.id IS NOT NULL
AND NOT EXISTS (SELECT 1 FROM public.orders_v2 ov2 WHERE ov2.id = o.id)
ON CONFLICT (id) DO NOTHING;

-- =============================================================================
-- STEP 7: UPDATE COURIER_ID REFERENCES IN ORDERS_V2
-- =============================================================================

-- Match riders to orders_v2 via new couriers table
UPDATE public.orders_v2 ov2
SET assigned_courier_id = c.id,
    delivery_status = CASE 
        WHEN ov2.delivery_status = 'unassigned' THEN 'assigned'
        ELSE ov2.delivery_status
    END,
    assigned_at = COALESCE(assigned_at, now())
FROM public.orders o
INNER JOIN public.couriers c ON c.id IN (
    SELECT c2.id FROM public.couriers c2
    INNER JOIN public.riders r ON c2.vehicle_type != 'foot' 
    WHERE r.id = o.rider_id
    LIMIT 1
)
WHERE ov2.id = o.id 
AND o.rider_id IS NOT NULL
AND ov2.assigned_courier_id IS NULL;

-- Match runners to orders_v2 via new couriers table
UPDATE public.orders_v2 ov2
SET assigned_courier_id = c.id,
    delivery_status = CASE 
        WHEN ov2.delivery_status = 'unassigned' THEN 'assigned'
        ELSE ov2.delivery_status
    END,
    assigned_at = COALESCE(assigned_at, now())
FROM public.orders o
INNER JOIN public.couriers c ON c.vehicle_type = 'foot'
WHERE ov2.id = o.id 
AND o.runner_id IS NOT NULL
AND ov2.assigned_courier_id IS NULL;

-- =============================================================================
-- STEP 8: DATA VALIDATION QUERIES
-- =============================================================================

-- Query 1: Verify backfill counts
-- Should see similar counts between old and new tables
SELECT 
    (SELECT COUNT(*) FROM public.orders) as old_orders_count,
    (SELECT COUNT(*) FROM public.orders_v2) as new_orders_count,
    (SELECT COUNT(*) FROM public.couriers) as couriers_count,
    (SELECT COUNT(*) FROM public.riders) as riders_count,
    (SELECT COUNT(*) FROM public.runners) as runners_count;

-- Query 2: Find orphaned orders (no valid customer_id)
SELECT COUNT(*) as orphaned_orders
FROM public.orders_v2
WHERE customer_id IS NULL OR customer_id NOT IN (SELECT id FROM public.profiles);

-- Query 3: Check for missing store references
SELECT COUNT(*) as orders_without_store
FROM public.orders_v2
WHERE store_id IS NULL OR store_id NOT IN (SELECT id FROM public.sme_stores);

-- Query 4: Verify couriers mapping
SELECT 
    (SELECT COUNT(*) FROM public.couriers WHERE vehicle_type != 'foot') as motorbike_couriers,
    (SELECT COUNT(*) FROM public.couriers WHERE vehicle_type = 'foot') as foot_couriers,
    (SELECT COUNT(*) FROM public.couriers WHERE is_available = true) as available_couriers;

-- =============================================================================
-- STEP 9: ENABLE ROW-LEVEL SECURITY (OPTIONAL - Enable if ready for Phase 2)
-- =============================================================================

-- Uncomment the following lines to enable RLS (Phase 2)
-- ALTER TABLE public.couriers ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE public.orders_v2 ENABLE ROW LEVEL SECURITY;

-- =============================================================================
-- MIGRATION COMPLETE
-- =============================================================================

-- NOTE: At this point, the old tables (orders, riders, runners) are still active.
-- The application should begin a dual-write pattern:
-- 1. Write to both orders and orders_v2
-- 2. Read from orders_v2 (fallback to orders if not found)
-- 3. After 30 days of successful dual-write operation, cutover to orders_v2 only
-- 4. Archive old tables by renaming: orders -> orders_legacy

-- Cleanup script (run AFTER 30-day dual-write period):
-- ALTER TABLE orders RENAME TO orders_legacy;
-- ALTER TABLE orders_v2 RENAME TO orders;
-- DROP TABLE riders CASCADE;
-- DROP TABLE runners CASCADE;
