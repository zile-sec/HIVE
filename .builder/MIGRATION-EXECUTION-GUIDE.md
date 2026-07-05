# Database Migration Execution Guide

**Status**: Ready to Execute  
**Timeline**: Phased rollout starting immediately  
**Risk Level**: Moderate (orders table is critical)

---

## ⚠️ CRITICAL: PRE-MIGRATION CHECKLIST

Before executing ANY scripts:

- [ ] **Full Database Backup**: Run `pg_dump` and store to S3 + local
- [ ] **Test Restore**: Verify backup can be restored successfully
- [ ] **Staging Environment**: Test all migrations in staging FIRST
- [ ] **Downtime Plan**: Coordinate with team for dual-write period
- [ ] **Rollback Plan**: Document rollback procedure (see below)
- [ ] **App Readiness**: Ensure code can handle new schema during transition

---

## PHASE 1 EXECUTION: Re-normalization

**Duration**: 2-3 hours  
**Downtime**: 0 minutes (zero-downtime with dual-write pattern)  
**Risk**: Moderate

### Step 1: Create Backup

```bash
# Using Supabase CLI
supabase db pull

# Or using psql directly
pg_dump postgresql://user:password@host:port/database > backup_phase1.sql

# Verify backup size
ls -lh backup_phase1.sql
```

### Step 2: Execute Phase 1 SQL Script

**In Supabase Console** → SQL Editor:

1. Copy entire content from `.builder/sql/phase1-migration.sql`
2. Paste into SQL editor
3. Execute in order (or split into sections if needed)

**OR via CLI**:

```bash
psql postgresql://user:password@host:port/database < .builder/sql/phase1-migration.sql
```

### Step 3: Validate Phase 1

Run validation queries (included in script):

```sql
-- Should show similar counts
SELECT 
    (SELECT COUNT(*) FROM public.orders) as old_orders,
    (SELECT COUNT(*) FROM public.orders_v2) as new_orders;

-- Should show no orphaned orders
SELECT COUNT(*) FROM public.orders_v2 WHERE customer_id IS NULL;

-- Should show courier consolidation
SELECT COUNT(*) FROM public.couriers;
```

**Expected Results**:
- `orders_v2` count ≈ `orders` count (should be equal or very close)
- `couriers` count = `riders` + `runners` (consolidated)
- Zero orphaned orders

### Step 4: App Configuration for Dual-Write

Update your application code to implement dual-write pattern:

```typescript
// Example: Save order to both tables during transition
async function createOrder(orderData) {
  // Write to legacy table (for backward compatibility)
  await supabase
    .from('orders')
    .insert([orderData]);
  
  // Write to new table (primary)
  const normalizedData = {
    customer_id: orderData.buyer_id,
    store_id: orderData.store_id,
    // ... map other fields
  };
  
  await supabase
    .from('orders_v2')
    .insert([normalizedData]);
}

// Read from new table with fallback
async function getOrder(orderId) {
  const { data } = await supabase
    .from('orders_v2')
    .select('*')
    .eq('id', orderId)
    .single();
  
  if (data) return data;
  
  // Fallback to old table if not found
  return await supabase
    .from('orders')
    .select('*')
    .eq('id', orderId)
    .single();
}
```

### Step 5: Monitor Dual-Write Period (30 Days)

**Daily Checks**:
```sql
-- Monitor data parity
SELECT 
    DATE_TRUNC('day', created_at) as day,
    COUNT(*) as new_orders_count
FROM public.orders_v2
WHERE created_at >= CURRENT_DATE - INTERVAL '7 days'
GROUP BY day
ORDER BY day;

-- Check for any migration errors
SELECT 
    (SELECT COUNT(*) FROM orders) - (SELECT COUNT(*) FROM orders_v2) as count_difference,
    (SELECT COUNT(*) FROM couriers) as total_couriers;
```

### Step 6: Cutover (After 30 Days)

Once satisfied with dual-write stability:

```sql
-- Final data integrity check
SELECT COUNT(*) FROM orders WHERE id NOT IN (SELECT id FROM orders_v2);

-- Archive old table
ALTER TABLE orders RENAME TO orders_legacy;

-- Rename new table to primary
ALTER TABLE orders_v2 RENAME TO orders;

-- Update foreign key references (if needed)
-- This depends on your schema
```

---

## PHASE 2 EXECUTION: Security Hardening

**Duration**: 30 minutes  
**Downtime**: 0 minutes  
**Risk**: Low (read-only operations, no data changes)

### Prerequisites

- [ ] Phase 1 is complete and validated
- [ ] App code updated for new schema

### Step 1: Execute Phase 2 SQL Script

```bash
psql postgresql://user:password@host:port/database < .builder/sql/phase2-security-hardening.sql
```

### Step 2: Test RLS Policies

```sql
-- Test as authenticated user (your auth.uid())
-- This should FAIL if RLS is working:
SELECT * FROM profiles WHERE id != auth.uid();

-- This should SUCCEED:
SELECT * FROM profiles WHERE id = auth.uid();
```

### Step 3: Verify Immutability

```sql
-- This should FAIL (blocked by trigger):
UPDATE hive_ledger SET amount = 0 WHERE id = 1;

-- This should SUCCEED (insert-only for corrections):
INSERT INTO hive_ledger (user_id, amount, transaction_type)
VALUES (auth.uid(), -100, 'correction');
```

### Step 4: Test Anti-Spoofing

```sql
-- As user A, try to send message from user B
-- This should FAIL:
INSERT INTO messages (sender_id, recipient_id, content)
VALUES ('different-user-id', auth.uid(), 'test');

-- This should SUCCEED:
INSERT INTO messages (sender_id, recipient_id, content)
VALUES (auth.uid(), 'other-user-id', 'test');
```

### Step 5: Monitor Security

```sql
-- Check all RLS policies are in place
SELECT tablename, COUNT(*) as policy_count
FROM pg_policies
WHERE schemaname = 'public'
GROUP BY tablename
ORDER BY tablename;

-- Check immutability triggers
SELECT trigger_name, event_object_table
FROM information_schema.triggers
WHERE trigger_schema = 'public'
AND trigger_name LIKE '%immutability%';
```

---

## PHASE 3 EXECUTION: PostGIS & Spatial Indexing

**Duration**: 1-2 hours  
**Downtime**: 0 minutes  
**Risk**: Low (extensions, no breaking changes)

### Prerequisites

- [ ] Phase 1 & 2 are complete
- [ ] PostGIS extension available in Supabase

### Step 1: Verify PostGIS Availability

```bash
# Check if PostGIS is available in your Supabase project
psql postgresql://user:password@host:port/database -c "SELECT postgis_version();"

# If not available, you may need to enable it via Supabase dashboard:
# Database → Extensions → Enable "postgis"
```

### Step 2: Execute Phase 3 SQL Script

```bash
psql postgresql://user:password@host:port/database < .builder/sql/phase3-geospatial-indexing.sql
```

### Step 3: Verify PostGIS Installation

```sql
SELECT postgis_version();
SELECT extname FROM pg_extension WHERE extname = 'postgis';
```

### Step 4: Backfill Spatial Data

If you have existing orders without coordinates:

```sql
-- Option A: Using random coordinates (for testing)
UPDATE public.orders_v2 
SET delivery_coordinates = ST_Point(
    28.3228 + (random() * 0.05),
    -15.3875 + (random() * 0.05)
)::geography
WHERE delivery_coordinates IS NULL
AND delivery_address IS NOT NULL
LIMIT 1000;

-- Option B: Batch geocoding (requires geocoding service)
-- Use Mapbox, Google Maps, or local geocoding service
-- Call webhook or batch job to populate coordinates
```

### Step 5: Test Proximity Queries

```sql
-- Test 1: Find nearby couriers
SELECT * FROM find_nearby_couriers(
    ST_Point(28.3228, -15.3875)::geography,
    5000  -- 5km radius
);

-- Test 2: Calculate ETA
SELECT * FROM calculate_eta(
    (SELECT id FROM couriers LIMIT 1),
    ST_Point(28.3228, -15.3875)::geography,
    10.0  -- 10 m/s average speed
);

-- Test 3: Dispatch zone analysis
SELECT * FROM v_active_delivery_zones;
```

### Step 6: Monitor Performance

```sql
-- Check index sizes
SELECT 
    indexname,
    pg_size_pretty(pg_relation_size(indexrelid)) as size
FROM pg_indexes
WHERE schemaname = 'public'
AND indexname LIKE '%gist%'
ORDER BY pg_relation_size(indexrelid) DESC;

-- Run ANALYZE to update statistics
VACUUM ANALYZE public.fleet_telemetry_traces;
VACUUM ANALYZE public.orders;
VACUUM ANALYZE public.profiles;
```

---

## ROLLBACK PROCEDURES

### Phase 1 Rollback

If Phase 1 fails before cutover:

```bash
# Restore from backup
psql postgresql://user:password@host:port/database < backup_phase1.sql

# Or if using Supabase, restore from automatic backup via dashboard
```

**Cost**: Zero data loss, full restoration  
**Time**: 30 minutes

### Phase 2 Rollback

If Phase 2 causes issues:

```sql
-- Disable RLS on tables (revert to no row-level security)
ALTER TABLE public.profiles DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.couriers DISABLE ROW LEVEL SECURITY;
-- ... disable on other tables

-- Drop immutability triggers
DROP TRIGGER IF EXISTS lock_hive_ledger_immutability ON public.hive_ledger;
DROP TRIGGER IF EXISTS lock_wallet_transactions_immutability ON public.wallet_transactions;
```

**Cost**: Minimal (security is reverted, no data loss)  
**Time**: 5 minutes

### Phase 3 Rollback

If PostGIS has issues:

```sql
-- Drop PostGIS columns (keep as NULL)
ALTER TABLE public.profiles DROP COLUMN current_location;
ALTER TABLE public.orders DROP COLUMN delivery_coordinates;
ALTER TABLE public.orders DROP COLUMN dropoff_coordinates;

-- Drop telemetry table
DROP TABLE public.fleet_telemetry_traces;

-- Drop spatial indexes (they'll be dropped with columns)

-- PostGIS extension can remain (non-breaking)
```

**Cost**: Spatial data is lost, queries revert to lat/long pairs  
**Time**: 10 minutes

---

## MONITORING & ALERTS

### Post-Migration Monitoring

Set up alerts for:

1. **Data Integrity**
   ```sql
   -- Orphaned orders (no customer)
   SELECT COUNT(*) FROM orders WHERE customer_id IS NULL;
   
   -- Orders without status
   SELECT COUNT(*) FROM orders WHERE status IS NULL;
   ```

2. **Security**
   ```sql
   -- Failed RLS violations (check PostgreSQL logs)
   SELECT * FROM pg_stat_statements WHERE query LIKE '%permission denied%';
   ```

3. **Performance**
   ```sql
   -- Slow queries
   SELECT query, calls, mean_exec_time 
   FROM pg_stat_statements 
   WHERE mean_exec_time > 1000  -- > 1 second
   ORDER BY mean_exec_time DESC;
   ```

---

## SUCCESS CRITERIA

### Phase 1 Success
- [ ] Zero data loss in orders table
- [ ] All orders migrated to orders_v2
- [ ] Couriers table has all riders + runners
- [ ] Dual-write stable for 7+ days
- [ ] App handles both schemas without errors

### Phase 2 Success
- [ ] All RLS policies active
- [ ] Unauthorized access blocked
- [ ] Financial records immutable
- [ ] Message spoofing prevented
- [ ] Service role can still manage data

### Phase 3 Success
- [ ] PostGIS queries execute <100ms
- [ ] Spatial indexes reduce proximity queries by 10x
- [ ] Courier tracking live and accurate
- [ ] ETA calculations functional
- [ ] Dispatch optimization working

---

## TIMELINE

```
Day 1-2: Pre-flight checks, backup, staging test
Day 3:   Execute Phase 1
Day 4-33: Dual-write validation (30 days)
Day 34:  Phase 1 cutover
Day 35:  Execute Phase 2 security
Day 36:  Phase 2 verification
Day 37-38: PostGIS setup (Phase 3)
Day 39+: Production deployment, monitoring
```

---

## SUPPORT

**Questions or Issues?**
1. Check the SQL script comments for detailed explanations
2. Review the audit report: `.builder/database-schema-audit.md`
3. Consult the roadmap: `.builder/database-migration-roadmap.md`

**Emergency Contact**: Have backup restoration procedure ready at all times
