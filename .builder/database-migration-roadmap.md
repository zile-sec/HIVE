# Database Re-Architecture Migration Roadmap

**Status**: Planning Phase  
**Timeline**: Phased implementation starting this week  
**Approach**: Zero-downtime migration with staged rollouts

---

## Overview

This roadmap executes the three-phase database transformation defined in your specification documents:
1. **Phase 1**: Systemic Re-normalization & Identity Consolidation
2. **Phase 2**: Defensive Security Hardening & Row-Level Security
3. **Phase 3**: Performance Engine & Geospatial Indexing

---

## PHASE 1: SYSTEMIC RE-NORMALIZATION

### Current State Analysis

**What exists now**:
- ✅ `profiles` table (exists, but may lack some fields)
- ✅ `sme_stores` table (exists)
- ❌ `actors` table (polymorphic - to be eliminated)
- ✅ `orders` table (exists but bloated with redundant fields)
- ❌ `couriers` table (may not exist - needs creation)

**Issues to solve**:
1. Polymorphic `actors` table creates ambiguous relationships
2. `orders` table has redundant customer contact fields
3. No unified courier management (mixed riders/runners concept)
4. Identity model not strictly mapped to auth.users

### Phase 1 Deliverables

#### 1a. Unified Identity Model Enforcement
```sql
-- Ensure profiles table has required structure
-- Required fields: id, full_name, phone, role, zmw_balance, cashback_balance, loyalty_tier, loyalty_points
-- Add if missing: is_online, last_location_update, updated_at

-- Validation checklist:
-- [ ] profiles.id is UUID PRIMARY KEY referencing auth.users(id)
-- [ ] profiles.role ENUM constraint (customer, vendor, courier, admin)
-- [ ] profiles.zmw_balance NUMERIC(19,4) with CHECK >= 0
-- [ ] profiles.cashback_balance NUMERIC(19,4)
-- [ ] profiles.loyalty_tier TEXT DEFAULT 'bronze'
-- [ ] profiles.loyalty_points INT8 DEFAULT 0
```

#### 1b. SME Store Extension Model
```sql
-- Verify/enhance sme_stores table:
-- [ ] sme_stores.owner_id UNIQUE references profiles(id)
-- [ ] sme_stores.brand_name NOT NULL
-- [ ] sme_stores.store_slug UNIQUE
-- [ ] sme_stores.whatsapp_number TEXT
-- [ ] sme_stores.prepaid_credits NUMERIC(19,4)
-- [ ] sme_stores.message_debt NUMERIC(19,4)
-- [ ] sme_stores.business_type TEXT
-- [ ] sme_stores.is_published BOOLEAN
-- [ ] sme_stores.storefront_config JSONB DEFAULT '{}'
```

#### 1c. Create Unified Courier Model
```sql
-- NEW TABLE: couriers (unified riders/runners/fleet)
CREATE TABLE public.couriers (
    id INT8 GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    profile_id UUID NOT NULL UNIQUE REFERENCES public.profiles(id),
    vehicle_type TEXT NOT NULL (bicycle, motorbike, foot, vehicle),
    license_plate TEXT UNIQUE,
    is_available BOOLEAN DEFAULT false,
    tax_debt NUMERIC(19,4) DEFAULT 0.0000,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- Deliverable:
-- [ ] couriers table created
-- [ ] Each rider/runner migrated to single unified model
-- [ ] Historical data preserved via backfill script
```

#### 1d. Orders Table Normalization
```sql
-- Current bloat: customer_name, customer_phone, customer_email in orders
-- Solution: Remove redundancy, keep only customer_id reference

-- Changes needed:
-- [ ] REMOVE: customer_name, customer_phone, customer_email columns
-- [ ] ENSURE: customer_id UUID references profiles(id)
-- [ ] ENSURE: assigned_courier_id INT8 references couriers(id)
-- [ ] ENSURE: delivery_address, otp_code, otp_verified present
-- [ ] ENSURE: timestamps: created_at, assigned_at, picked_up_at, delivered_at
-- [ ] ENSURE: status ENUM (pending, accepted, processing, dispatched, delivered, cancelled)
-- [ ] REMOVE: redundant actor_id references, polymorphic type fields

-- Migration strategy:
-- 1. Create new orders_v2 table with normalized schema
-- 2. Backfill data from orders → orders_v2
-- 3. Dual-write pattern (30 days)
-- 4. Cutover and rename
```

#### 1e. Eliminate Polymorphic Actors Table
```sql
-- Deliverable:
-- [ ] All actor references migrated to profiles
-- [ ] messages.sender_actor_id → messages.sender_id (UUID)
-- [ ] Any polymorphic type fields removed
-- [ ] actors table archived (not deleted immediately)
-- [ ] Backfill script confirms zero orphaned references

-- Impact check:
-- Verify which tables reference actors:
-- - messages (sender_actor_id)
-- - hive_catalogue (owner reference?)
-- - orders (any actor references?)
```

### Phase 1 Success Criteria
- [ ] All new tables created with correct constraints
- [ ] Zero orphaned actor references
- [ ] Customer contact info removed from orders (normalized to profiles)
- [ ] Courier model unified
- [ ] All auth.users have exactly one profiles record
- [ ] Zero data loss in migration

### Phase 1 Blockers & Risks
- **Data loss risk**: Backfill scripts must be thoroughly tested
- **Foreign key conflicts**: Must handle cascades carefully
- **Active queries**: Need to coordinate with app downtime

---

## PHASE 2: DEFENSIVE SECURITY HARDENING

### Phase 2 Deliverables

#### 2a. Enable Row-Level Security (RLS)
```sql
-- Enable RLS on all operative tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sme_stores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hive_wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wallet_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hive_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.couriers ENABLE ROW LEVEL SECURITY;

-- Deliverable:
-- [ ] RLS enabled on all tables
-- [ ] Test with anon, authenticated, and service_role contexts
-- [ ] Verify no unintended access blocks
```

#### 2b. Anti-Spoofing Message Authentication
```sql
-- Implement strict sender authentication
CREATE POLICY "Users can only send messages from their verified auth identity"
ON public.messages FOR INSERT TO authenticated
WITH CHECK (sender_id = auth.uid());

-- Deliverable:
-- [ ] Policy prevents message spoofing
-- [ ] App passes auth.uid() as sender_id
-- [ ] Test: verify spoofing attempts are blocked
```

#### 2c. Immutable Financial Ledger
```sql
-- Block all UPDATE/DELETE on financial tables
CREATE OR REPLACE FUNCTION public.block_financial_alterations()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'Financial data mutation blocked. Transaction records are strictly immutable per Bank of Zambia regulations.';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER lock_hive_ledger_immutability
BEFORE UPDATE OR DELETE ON public.hive_ledger
FOR EACH ROW EXECUTE FUNCTION public.block_financial_alterations();

CREATE TRIGGER lock_wallet_transactions_immutability
BEFORE UPDATE OR DELETE ON public.wallet_transactions
FOR EACH ROW EXECUTE FUNCTION public.block_financial_alterations();

-- Deliverable:
-- [ ] Triggers prevent UPDATE/DELETE on hive_ledger
-- [ ] Triggers prevent UPDATE/DELETE on wallet_transactions
-- [ ] Test: verify attempts are blocked with clear error message
-- [ ] All corrections use INSERT-only approach (reversals)
```

#### 2d. Order & Store Isolation Policies
```sql
-- Customers can only view their orders
CREATE POLICY "Customers view own orders"
ON public.orders FOR SELECT TO authenticated
USING (customer_id = auth.uid());

-- Vendors can only see orders for their stores
CREATE POLICY "Vendors manage store orders"
ON public.orders FOR ALL TO authenticated
USING (store_id IN (SELECT id FROM public.sme_stores WHERE owner_id = auth.uid()));

-- Couriers can view assigned orders
CREATE POLICY "Couriers view assigned deliveries"
ON public.orders FOR SELECT TO authenticated
USING (assigned_courier_id = (SELECT id FROM public.couriers WHERE profile_id = auth.uid()));

-- Deliverable:
-- [ ] Policies created and tested
-- [ ] Cross-tenant access properly blocked
-- [ ] Service role can bypass for admin operations
```

### Phase 2 Success Criteria
- [ ] RLS enabled and tested on all tables
- [ ] No legitimate access is blocked
- [ ] Financial data truly immutable
- [ ] Message spoofing impossible
- [ ] All isolation policies working

### Phase 2 Testing Approach
- Test as anon user (should have minimal access)
- Test as customer (only own data)
- Test as vendor (only own store's data)
- Test as courier (only assigned orders)
- Test as admin via service_role (full access)

---

## PHASE 3: PERFORMANCE ENGINE & GEOSPATIAL INDEXING

### Phase 3 Deliverables

#### 3a. Enable PostGIS Extensions
```sql
-- [ ] CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
-- [ ] CREATE EXTENSION IF NOT EXISTS "postgis";
```

#### 3b. Add Spatial Columns
```sql
-- Convert lat/long pairs to unified GEOGRAPHY(Point, 4326)
ALTER TABLE public.profiles ADD COLUMN current_location geography(Point, 4326);
ALTER TABLE public.orders ADD COLUMN delivery_coordinates geography(Point, 4326);
ALTER TABLE public.orders ADD COLUMN dropoff_coordinates geography(Point, 4326);

-- Migration helper:
-- UPDATE profiles SET current_location = ST_Point(long, lat)::geography WHERE lat IS NOT NULL;
-- UPDATE orders SET delivery_coordinates = ST_Point(delivery_lng, delivery_lat)::geography WHERE delivery_lat IS NOT NULL;
-- UPDATE orders SET dropoff_coordinates = ST_Point(dropoff_lng, dropoff_lat)::geography WHERE dropoff_lat IS NOT NULL;

-- Deliverable:
-- [ ] Spatial columns added
-- [ ] Existing lat/long data migrated to GEOGRAPHY format
-- [ ] Old lat/long columns deprecate (can remove after 90 days)
```

#### 3c. Create Fleet Telemetry Table
```sql
CREATE TABLE public.fleet_telemetry_traces (
    id INT8 GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    courier_id INT8 NOT NULL REFERENCES public.couriers(id) ON DELETE CASCADE,
    order_id INT8 REFERENCES public.orders(id) ON DELETE SET NULL,
    coordinate geography(Point, 4326) NOT NULL,
    bearing FLOAT8,
    speed FLOAT8,
    recorded_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- Deliverable:
-- [ ] Table created
-- [ ] Can accept streaming location updates from courier mobile app
```

#### 3d. Build Spatial Indexes
```sql
-- GiST indexes for spatial queries
CREATE INDEX idx_profiles_spatial ON public.profiles USING gist(current_location);
CREATE INDEX idx_orders_delivery_spatial ON public.orders USING gist(delivery_coordinates);
CREATE INDEX idx_orders_dropoff_spatial ON public.orders USING gist(dropoff_coordinates);
CREATE INDEX idx_telemetry_spatial ON public.fleet_telemetry_traces USING gist(coordinate);

-- GIN indexes for JSONB
CREATE INDEX idx_sme_stores_config_gin ON public.sme_stores USING gin(storefront_config);
CREATE INDEX idx_catalogue_variants_gin ON public.hive_catalogue USING gin(variants);

-- Deliverable:
-- [ ] All indexes created
-- [ ] Query performance verified (before/after comparison)
-- [ ] Dispatch queries now use spatial proximity
```

### Phase 3 Success Criteria
- [ ] PostGIS fully functional
- [ ] Spatial queries execute in <100ms for 10k+ records
- [ ] Dispatch algorithm can find nearby couriers efficiently
- [ ] Fleet telemetry ingests cleanly
- [ ] ETA calculations leverage geography data

---

## EXECUTION PLAN: This Week

### Day 1-2: Phase 1 Preparation
- [ ] Audit current database schema vs. specifications
- [ ] Document all actor table references
- [ ] Create backfill scripts with test data
- [ ] Plan orders table migration (v1 → v2)
- [ ] Schedule maintenance window

### Day 3: Phase 1 Execution
- [ ] Create couriers table
- [ ] Migrate courier data (riders/runners → unified)
- [ ] Create orders_v2 with normalized schema
- [ ] Begin dual-write pattern
- [ ] Test backfill scripts

### Day 4-5: Phase 1 Verification & Phase 2 Start
- [ ] Verify zero data loss in Phase 1
- [ ] Cutover from orders → orders_v2
- [ ] Enable RLS across all tables
- [ ] Implement security policies
- [ ] Test anti-spoofing, isolation

### Day 6-7: Phase 2 Verification & Phase 3 Preparation
- [ ] Verify security policies working correctly
- [ ] Plan PostGIS migration
- [ ] Create migration scripts for lat/long → GEOGRAPHY
- [ ] Test spatial queries

---

## Risk Mitigation

### Backup Strategy
```sql
-- Before Phase 1:
-- [ ] Full database snapshot (pg_dump)
-- [ ] Backup to S3 + local
-- [ ] Test restore process

-- During migration:
-- [ ] Point-in-time recovery enabled
-- [ ] Binary replication configured
-- [ ] Rollback procedure ready
```

### Rollback Procedure
1. If Phase 1 fails: Restore snapshot, maintain old schema (no code changes)
2. If Phase 2 fails: Disable RLS policies, keep tables intact
3. If Phase 3 fails: Drop spatial columns, keep old lat/long (30-day grace)

### Testing Protocol
- [ ] Test each phase in staging environment first
- [ ] Run full integration test suite
- [ ] Verify app functionality end-to-end
- [ ] Load test with spatial queries
- [ ] Failover test with replica

---

## Code Changes Required (Frontend/Backend)

### After Phase 1 (Orders Normalization)
- Update order insert/select queries to use `customer_id` instead of `customer_name`
- Remove `sender_actor_id` references, use `sender_id` (UUID)
- Update any polymorphic type checks to role-based logic

### After Phase 2 (RLS & Security)
- App already sends `auth.uid()` — no changes needed
- Update error messages for blocked financial operations
- Implement "correction entry" flow instead of updates

### After Phase 3 (PostGIS)
- Update dispatch algorithm to use `ST_DWithin()` spatial queries
- Add fleet telemetry ingestion endpoint
- Implement real-time courier location tracking
- Optimize ETA using PostGIS routing

---

## Approval Checklist

Before proceeding to Phase 1:

- [ ] Review database specification documents (DB_prompt1-3)
- [ ] Confirm zero-downtime approach is acceptable
- [ ] Schedule maintenance window (if needed)
- [ ] Approve backfill and migration scripts
- [ ] Confirm data loss risk is understood
- [ ] Plan for coordinated app updates

---

## Next Step

I'm ready to:
1. Audit your current database schema
2. Create detailed backfill scripts for Phase 1
3. Generate SQL migration files
4. Create test scenarios for each phase

**What would you like me to do first?**
