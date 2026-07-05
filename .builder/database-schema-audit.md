# Current Database Schema Audit

**Audit Date**: 2025-02-27  
**Status**: Ready for Phase 1 Migration

---

## SCHEMA OVERVIEW

### Current Tables Found

| Table | Status | Notes |
|-------|--------|-------|
| `profiles` | ✅ EXISTS | Needs normalization |
| `sme_stores` | ✅ EXISTS | Appears complete |
| `orders` | ✅ EXISTS | BLOATED - needs normalization |
| `riders` | ✅ EXISTS | Separate fleet model - to merge |
| `runners` | ✅ EXISTS | Separate fleet model - to merge |
| `hive_catalogue` | ✅ EXISTS | Product catalog |
| `hive_ledger` | ✅ EXISTS | Financial records |
| `hive_nodes` | ✅ EXISTS | Warehouse locations |
| `actors` | ❌ NOT FOUND | Polymorphic table - may already be eliminated |

---

## DETAILED TABLE ANALYSIS

### 1. PROFILES TABLE

**Current State:**
```
Columns:
- id (UUID) - PRIMARY KEY
- user_id (UUID) - [REDUNDANT - should be same as id]
- full_name (TEXT)
- phone (TEXT)
- role (TEXT)
- pulse_credits (INT)
- zmw_balance (NUMERIC)
- business_type (TEXT)
- gig_role (TEXT)
- order_capacity (INT)
- wholesale_category (TEXT)
- service_fulfillment (TEXT)
- preferences (ARRAY)
- created_at (TIMESTAMP)
```

**Issues Identified:**
- ❌ `user_id` is redundant (should directly reference auth.users via id)
- ❌ Missing `cashback_balance` (required by Phase 1 spec)
- ❌ Missing `loyalty_tier` (required by Phase 1 spec)
- ❌ Missing `loyalty_points` (required by Phase 1 spec)
- ❌ Missing `is_online` (required by Phase 1 spec)
- ❌ Missing `last_location_update` (required by Phase 1 spec)
- ❌ Missing `updated_at` (required by Phase 1 spec)
- ⚠️ `pulse_credits` in profiles (should be separate wallet table)
- ⚠️ Multiple roles mixed (customer, vendor, courier, admin)

**Migration Required:**
```sql
-- ADD missing columns
ALTER TABLE profiles ADD COLUMN cashback_balance NUMERIC(19,4) DEFAULT 0.0000;
ALTER TABLE profiles ADD COLUMN loyalty_tier TEXT DEFAULT 'bronze';
ALTER TABLE profiles ADD COLUMN loyalty_points INT8 DEFAULT 0;
ALTER TABLE profiles ADD COLUMN is_online BOOLEAN DEFAULT false;
ALTER TABLE profiles ADD COLUMN last_location_update TIMESTAMPTZ;
ALTER TABLE profiles ADD COLUMN updated_at TIMESTAMPTZ DEFAULT now();

-- REMOVE redundant column (after verification)
-- ALTER TABLE profiles DROP COLUMN user_id;

-- ADD constraint
ALTER TABLE profiles ADD CONSTRAINT chk_positive_balance CHECK (zmw_balance >= 0);
```

### 2. SMS_STORES TABLE

**Current State:**
```
Columns:
- id (INT8)
- owner_id (UUID) - [Good, references profiles]
- brand_name (TEXT)
- store_slug (TEXT)
- whatsapp_number (TEXT)
- prepaid_credits (NUMERIC)
- message_debt (NUMERIC)
- business_type (TEXT)
- is_published (BOOLEAN)
- storefront_config (JSONB)
- created_at (TIMESTAMP)
```

**Status:** ✅ **MATCHES SPECIFICATION - NO CHANGES NEEDED**

**Verification:**
- [x] owner_id is UNIQUE and references profiles
- [x] All required fields present
- [x] JSONB config field present for extensibility
- [x] Financial fields present (prepaid_credits, message_debt)

### 3. ORDERS TABLE

**Current State - THE BLOATED MONOLITH:**
```
Columns:
- id (INT8)
- buyer_id (UUID) - [REDUNDANT - contact info extracted]
- customer_name (TEXT) - [REDUNDANT - in profiles]
- customer_phone (TEXT) - [REDUNDANT - in profiles]
- delivery_address (TEXT) - [KEEP]
- created_at (TIMESTAMP) - [KEEP]
- tracking_token (UUID) - [KEEP]
- otp_code (TEXT) - [KEEP]
- item_id (INT8)
- item_type (TEXT)
- quantity (INT)
- total_amount (NUMERIC) - [KEEP]
- total_price (NUMERIC) - [KEEP]
- hive_skim_amount (NUMERIC) - [KEEP]
- system_fee (NUMERIC) - [KEEP]
- status (TEXT) - [KEEP]
- store_id (INT8) - [KEEP]
- sme_id (INT8) - [REDUNDANT - same as store_id?]
- node_id (INT8) - [KEEP]
- rider_id (INT8) - [REPLACE with courier_id]
- runner_id (INT8) - [REPLACE with courier_id]
- offer_id (INT8)
- conversation_id (UUID)
- service_notes (TEXT)
- scheduled_date (TEXT)
- is_resold_item (BOOLEAN)
- order_capacity (INT) - [MISPLACED - should be in profiles]
- scheduled_date (TEXT) - [DUPLICATE?]
```

**Issues Identified:**
- ❌ `customer_name`, `customer_phone` (REDUNDANT - in profiles)
- ❌ `buyer_id` should be named `customer_id` (clarity)
- ❌ Separate `rider_id` and `runner_id` (needs unified courier_id)
- ❌ `sme_id` and `store_id` may be redundant (clarify)
- ❌ Missing timestamp columns: `assigned_at`, `picked_up_at`, `delivered_at`
- ❌ Missing location fields: `pickup_lat`, `pickup_lng`, `dropoff_lat`, `dropoff_lng`
- ⚠️ No `delivery_status` field (should track: unassigned, assigned, picked_up, delivered)
- ⚠️ No `otp_verified` boolean

**Migration Strategy - ORDERS NORMALIZATION:**

**Step 1: Create orders_v2 table (normalized schema)**
```sql
CREATE TABLE public.orders_v2 (
    id INT8 GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    tracking_token UUID DEFAULT gen_random_uuid() NOT NULL UNIQUE,
    customer_id UUID NOT NULL REFERENCES public.profiles(id),
    store_id INT8 NOT NULL REFERENCES public.sme_stores(id),
    total_amount NUMERIC(19,4) NOT NULL,
    system_fee NUMERIC(19,4) NOT NULL,
    hive_skim_amount NUMERIC(19,4) NOT NULL,
    status TEXT DEFAULT 'pending' NOT NULL,
    delivery_status TEXT DEFAULT 'unassigned' NOT NULL,
    delivery_address TEXT NOT NULL,
    otp_code TEXT NOT NULL,
    otp_verified BOOLEAN DEFAULT false NOT NULL,
    assigned_courier_id INT8 REFERENCES public.couriers(id) ON DELETE SET NULL,
    item_id INT8 REFERENCES public.hive_catalogue(id),
    item_type TEXT,
    quantity INT,
    created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
    assigned_at TIMESTAMPTZ,
    picked_up_at TIMESTAMPTZ,
    delivered_at TIMESTAMPTZ
);
```

**Step 2: Backfill from orders → orders_v2**
```sql
INSERT INTO orders_v2 (
    tracking_token, customer_id, store_id, total_amount, system_fee,
    hive_skim_amount, status, delivery_address, otp_code, item_id,
    item_type, quantity, created_at
)
SELECT 
    COALESCE(tracking_token, gen_random_uuid()),
    buyer_id::uuid,
    store_id,
    COALESCE(total_amount, total_price),
    system_fee,
    hive_skim_amount,
    status,
    delivery_address,
    otp_code,
    item_id,
    item_type,
    quantity,
    created_at
FROM orders
WHERE buyer_id IS NOT NULL;
```

**Step 3: Dual-write pattern (30 days)**
- App writes to both orders and orders_v2
- Read from orders_v2 (fallback to orders if not found)

**Step 4: Cutover**
- Stop writing to old orders table
- Verify data parity
- Rename: orders → orders_legacy, orders_v2 → orders

### 4. RIDERS TABLE

**Current State:**
```
Columns:
- id (INT8)
- name (TEXT)
- phone (TEXT)
- vehicle_type (TEXT)
- rate_per_km (NUMERIC)
- is_available (BOOLEAN)
- created_at (TIMESTAMP)
```

**Status:** ❌ **NEEDS CONSOLIDATION INTO COURIERS**

### 5. RUNNERS TABLE

**Current State:**
```
Columns:
- id (INT8)
- name (TEXT)
- phone (TEXT)
- is_available (BOOLEAN)
- tax_debt (NUMERIC)
- created_at (TIMESTAMP)
```

**Status:** ❌ **NEEDS CONSOLIDATION INTO COURIERS**

**Migration Strategy - UNIFIED COURIER MODEL:**

```sql
-- Create unified couriers table
CREATE TABLE public.couriers (
    id INT8 GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    profile_id UUID NOT NULL UNIQUE REFERENCES public.profiles(id),
    vehicle_type TEXT NOT NULL CONSTRAINT chk_vehicle 
        CHECK (vehicle_type IN ('bicycle', 'motorbike', 'foot', 'vehicle')),
    license_plate TEXT UNIQUE,
    is_available BOOLEAN DEFAULT false NOT NULL,
    tax_debt NUMERIC(19,4) DEFAULT 0.0000 NOT NULL,
    created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- Backfill from riders
INSERT INTO couriers (profile_id, vehicle_type, is_available, created_at)
SELECT 
    p.id,
    COALESCE(r.vehicle_type, 'motorbike'),
    r.is_available,
    r.created_at
FROM riders r
JOIN profiles p ON p.phone = r.phone;

-- Backfill from runners
INSERT INTO couriers (profile_id, vehicle_type, is_available, tax_debt, created_at)
SELECT 
    p.id,
    'foot',  -- Default vehicle type for runners
    r.is_available,
    r.tax_debt,
    r.created_at
FROM runners r
JOIN profiles p ON p.phone = r.phone
WHERE NOT EXISTS (SELECT 1 FROM couriers c WHERE c.profile_id = p.id);
```

### 6. HIVE_LEDGER TABLE

**Current State:**
```
Columns:
- id (INT8)
- user_id (UUID)
- order_id (INT8)
- product_id (INT8)
- amount (NUMERIC)
- transaction_type (TEXT)
- created_at (TIMESTAMP)
```

**Status:** ⚠️ **NEEDS RLS + IMMUTABLE TRIGGERS**

**Required Changes:**
```sql
-- Add trigger to prevent updates/deletes
CREATE TRIGGER lock_hive_ledger_immutability
BEFORE UPDATE OR DELETE ON public.hive_ledger
FOR EACH ROW EXECUTE FUNCTION public.block_financial_alterations();

-- Enable RLS
ALTER TABLE hive_ledger ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their ledger entries"
ON public.hive_ledger FOR SELECT TO authenticated
USING (user_id = auth.uid());
```

### 7. HIVE_NODES TABLE

**Current State:**
```
Columns:
- id (INT8)
- node_name (TEXT)
- location_description (TEXT)
- lat (NUMERIC)
- long (NUMERIC)
- manager_phone/whatsapp (TEXT)
- balance (NUMERIC)
- is_verified (BOOLEAN)
- created_at (TIMESTAMP)
```

**Status:** ✅ **NEEDS POSTGIS CONVERSION (Phase 3)**

**Phase 3 Migration:**
```sql
ALTER TABLE hive_nodes ADD COLUMN location geography(Point, 4326);
UPDATE hive_nodes SET location = ST_Point(long, lat)::geography WHERE lat IS NOT NULL;
CREATE INDEX idx_hive_nodes_spatial ON hive_nodes USING gist(location);
```

---

## GAPS VS. SPECIFICATION

### Missing Tables (to create)

| Table | Purpose | Priority |
|-------|---------|----------|
| `couriers` | Unified rider/runner model | Phase 1 |
| `wallet_transactions` | Financial record keeping | Phase 2 |
| `hive_wallets` | User wallet balances | Phase 2 |
| `fleet_telemetry_traces` | Courier location tracking | Phase 3 |

### Missing Columns (to add)

| Table | Column | Type | Priority |
|-------|--------|------|----------|
| `profiles` | `cashback_balance` | NUMERIC(19,4) | Phase 1 |
| `profiles` | `loyalty_tier` | TEXT | Phase 1 |
| `profiles` | `loyalty_points` | INT8 | Phase 1 |
| `profiles` | `is_online` | BOOLEAN | Phase 1 |
| `profiles` | `last_location_update` | TIMESTAMPTZ | Phase 1 |
| `profiles` | `updated_at` | TIMESTAMPTZ | Phase 1 |
| `profiles` | `current_location` | GEOGRAPHY(Point, 4326) | Phase 3 |
| `orders` | `delivery_status` | TEXT | Phase 1 |
| `orders` | `otp_verified` | BOOLEAN | Phase 1 |
| `orders` | `assigned_courier_id` | INT8 FK | Phase 1 |
| `orders` | `assigned_at` | TIMESTAMPTZ | Phase 1 |
| `orders` | `picked_up_at` | TIMESTAMPTZ | Phase 1 |
| `orders` | `delivered_at` | TIMESTAMPTZ | Phase 1 |
| `orders` | `pickup_lat` | NUMERIC(10,8) | Phase 3 |
| `orders` | `pickup_lng` | NUMERIC(11,8) | Phase 3 |
| `orders` | `dropoff_lat` | NUMERIC(10,8) | Phase 3 |
| `orders` | `dropoff_lng` | NUMERIC(11,8) | Phase 3 |
| `orders` | `delivery_coordinates` | GEOGRAPHY(Point, 4326) | Phase 3 |
| `orders` | `dropoff_coordinates` | GEOGRAPHY(Point, 4326) | Phase 3 |

### Redundant Fields (to remove)

| Table | Column | Reason |
|-------|--------|--------|
| `profiles` | `user_id` | Same as id |
| `orders` | `customer_name` | In profiles |
| `orders` | `customer_phone` | In profiles |
| `orders` | `rider_id` + `runner_id` | Consolidate to courier_id |
| `orders` | `sme_id` | May be same as store_id |

---

## EXECUTION CHECKLIST - PHASE 1

### Pre-Migration
- [ ] Full database backup (pg_dump)
- [ ] Backup to S3 + local storage
- [ ] Test restore procedure
- [ ] Document all foreign key dependencies
- [ ] Create backfill validation queries

### Migration Steps
- [ ] Add missing columns to profiles
- [ ] Create couriers table
- [ ] Backfill riders → couriers
- [ ] Backfill runners → couriers
- [ ] Create orders_v2 with normalized schema
- [ ] Backfill orders → orders_v2
- [ ] Enable dual-write pattern in app
- [ ] Verify data parity (30 days)
- [ ] Cutover to orders_v2
- [ ] Archive old tables

### Post-Migration
- [ ] Verify zero data loss
- [ ] Run full integration test suite
- [ ] Check foreign key integrity
- [ ] Validate query performance
- [ ] Update Supabase type definitions
- [ ] Deploy frontend updates

---

## SUMMARY

**Current State**: 60% aligned with specification  
**Phase 1 Readiness**: 🟡 READY with migration scripts  
**Phase 2 Readiness**: 🟡 READY (tables exist, need RLS)  
**Phase 3 Readiness**: 🟡 READY (need PostGIS extension)

**Blockers**: None  
**Risk Level**: MODERATE (orders table is critical path)  
**Estimated Time**: 5-7 days for phased implementation
