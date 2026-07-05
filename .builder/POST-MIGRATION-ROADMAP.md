# Post-Migration Roadmap

**Status**: Phase 1 & 2 Complete ✅ | Phase 3 Scheduled for Next Week  
**Current Focus**: App Code Updates + Feature Verification  
**Timeline**: This week on updates, Phase 3 execution next week

---

## 🎯 IMMEDIATE PRIORITIES (This Week)

### 1. UPDATE TYPESCRIPT TYPES
**File**: `src/integrations/supabase/types.ts`

The Supabase type definitions need to be regenerated to reflect your new schema:

```bash
# Option A: Using Supabase CLI
supabase db pull --schema public

# Option B: Manually in Supabase Dashboard
# Go to: Dashboard → SQL Editor → Generate Types
```

**Changes to expect**:
- `orders` type will now match `orders_v2` schema
- New `couriers` table type definition
- Updated `profiles` with new fields (cashback, loyalty, location)

### 2. UPDATE DATABASE QUERIES

**Files to update** (search your codebase):

```bash
# Search for these patterns:
grep -r "from.*orders" src/ --include="*.tsx" --include="*.ts"
grep -r "buyer_id" src/ --include="*.tsx" --include="*.ts"
grep -r "rider_id\|runner_id" src/ --include="*.tsx" --include="*.ts"
grep -r "customer_name\|customer_phone" src/ --include="*.tsx" --include="*.ts"
```

**Query Updates Needed**:

#### A. Orders Queries (customer_id instead of buyer_id)
```typescript
// BEFORE (Old Schema):
const { data } = await supabase
  .from('orders')
  .select('*')
  .eq('buyer_id', userId);

// AFTER (New Schema):
const { data } = await supabase
  .from('orders')
  .select('*')
  .eq('customer_id', userId);
```

#### B. Courier Assignments (assigned_courier_id)
```typescript
// BEFORE (Mixed riders/runners):
const { data: riders } = await supabase
  .from('riders')
  .select('*');

const { data: runners } = await supabase
  .from('runners')
  .select('*');

// AFTER (Unified couriers):
const { data: couriers } = await supabase
  .from('couriers')
  .select('*, profiles(*)')
  .eq('is_available', true);
```

#### C. Order Assignment Queries
```typescript
// BEFORE:
const assigned = order.rider_id || order.runner_id;

// AFTER:
const assigned = order.assigned_courier_id;
```

#### D. Contact Info (moved to profiles)
```typescript
// BEFORE (redundant in orders):
order.customer_name, order.customer_phone

// AFTER (from profiles):
const customer = await supabase
  .from('profiles')
  .select('full_name, phone')
  .eq('id', order.customer_id)
  .single();
```

---

## ✅ FEATURE VERIFICATION CHECKLIST

### Feature: Customer Dashboard
**File**: `src/pages/customer/CustomerDashboard.tsx` (or similar)

```typescript
// ✅ Test: Customer can view own orders
// Expected: Orders filtered by customer_id = auth.uid()
// Verify: RLS prevents seeing other customers' orders

// ✅ Test: Order status tracking
// Expected: delivery_status field shows: unassigned → assigned → picked_up → delivered
// Verify: Status updates trigger correctly

// ✅ Test: Courier assignment
// Expected: Order shows assigned_courier_id with courier details
// Verify: Customer sees "Your delivery is with [Courier Name]"
```

**Updates needed**:
```typescript
// Old query
const { data } = await supabase
  .from('orders')
  .select('*, sme_stores(*), hive_catalogue(*)')
  .eq('buyer_id', userId);

// New query
const { data } = await supabase
  .from('orders')
  .select(`
    *,
    sme_stores(brand_name, whatsapp_number),
    hive_catalogue(product_name, price, image_url),
    assigned_courier:couriers(
      id,
      profiles(full_name, phone)
    )
  `)
  .eq('customer_id', userId)
  .order('created_at', { ascending: false });
```

---

### Feature: Vendor/Store Dashboard
**File**: `src/pages/RetailerStudioDashboard.tsx`

```typescript
// ✅ Test: Vendor sees only their store orders
// Expected: Orders filtered by store_id in user's sme_stores
// Verify: RLS prevents seeing other vendors' data

// ✅ Test: Order fulfillment workflow
// Expected: Can assign courier, update status, track delivery
// Verify: All status transitions work correctly

// ✅ Test: Financial metrics
// Expected: Total revenue, orders, top customers
// Verify: Data matches new normalized schema
```

**Updates needed**:
```typescript
// Old query
const { data } = await supabase
  .from('orders')
  .select('*, hive_catalogue(*)')
  .eq('sme_id', storeId);

// New query  
const { data } = await supabase
  .from('orders')
  .select(`
    *,
    hive_catalogue(product_name, price, stock_count),
    assigned_courier:couriers(
      is_available,
      profiles(full_name, phone, current_location)
    ),
    customer:profiles(full_name, phone)
  `)
  .eq('store_id', storeId)
  .order('created_at', { ascending: false });
```

---

### Feature: Courier/Delivery Management
**File**: `src/pages/GigRadar.tsx` or delivery pages

```typescript
// ✅ Test: Courier sees assigned orders
// Expected: Orders filtered by assigned_courier_id
// Verify: RLS shows only assigned orders

// ✅ Test: Accept delivery
// Expected: Updates assigned_courier_id, sets delivery_status
// Verify: Order appears in courier's active list

// ✅ Test: Update delivery status
// Expected: picked_up → delivered transitions work
// Verify: Timestamps (picked_up_at, delivered_at) record correctly

// ✅ Test: Real-time updates
// Expected: Real-time subscriptions work with new schema
// Verify: Multiple tabs update simultaneously
```

**Updates needed**:
```typescript
// Unified courier queries
const { data: courier } = await supabase
  .from('couriers')
  .select(`
    *,
    profiles(full_name, phone, current_location)
  `)
  .eq('profile_id', userId)
  .single();

// Courier's assigned orders
const { data: orders } = await supabase
  .from('orders')
  .select(`
    *,
    sme_stores(brand_name),
    hive_catalogue(product_name),
    customer:profiles(full_name, phone, current_location)
  `)
  .eq('assigned_courier_id', courier.id)
  .in('status', ['accepted', 'processing', 'dispatched']);
```

---

### Feature: Real-Time Subscriptions
**File**: Any file with `supabase.channel()` or `supabase.on()`

```typescript
// ✅ Test: Real-time order updates
// Expected: Subscribe to orders table changes
// Verify: New/updated orders appear instantly

// ✅ Test: Delivery status changes
// Expected: Status updates trigger notifications
// Verify: Customers see delivery status in real-time

// ✅ Test: Courier assignments
// Expected: When courier assigned, order updates immediately
// Verify: Notifications sent to customer & courier
```

**Updates needed**:
```typescript
// Real-time order subscription
supabase
  .channel('orders-updates')
  .on(
    'postgres_changes',
    {
      event: '*',
      schema: 'public',
      table: 'orders',
      filter: `customer_id=eq.${userId}`
    },
    (payload) => {
      // Handle order updates
      handleOrderUpdate(payload.new);
    }
  )
  .subscribe();

// Real-time courier assignment
supabase
  .channel('courier-assignments')
  .on(
    'postgres_changes',
    {
      event: 'UPDATE',
      schema: 'public',
      table: 'orders',
      filter: `assigned_courier_id=is.not.null`
    },
    (payload) => {
      // Courier was assigned
      notifyCustomer(payload.new.customer_id);
    }
  )
  .subscribe();
```

---

## 🔒 SECURITY VERIFICATION (Phase 2 Testing)

### Test RLS Policies Are Enforced

```typescript
// ✅ Test: User cannot see other users' data
const { data, error } = await supabase
  .from('orders')
  .select('*')
  .neq('customer_id', userId)  // Try to see OTHER customers' orders
  .limit(1);

// Expected: Should fail with RLS error (zero rows)
// If returns data: RLS is not working correctly!

// ✅ Test: Vendor cannot see other vendors' stores
const { data: otherVendorStores } = await supabase
  .from('sme_stores')
  .select('*')
  .neq('owner_id', userId)
  .eq('is_published', true);

// Expected: Zero rows (RLS blocks non-public data)

// ✅ Test: Courier cannot see orders they're not assigned to
const { data: unassignedOrders } = await supabase
  .from('orders')
  .select('*')
  .neq('assigned_courier_id', courierData.id);

// Expected: Should fail or return zero rows
```

### Test Immutability (Phase 2)

```typescript
// ✅ Test: Financial ledger is immutable
const { error } = await supabase
  .from('hive_ledger')
  .update({ amount: 999999 })
  .eq('id', 1);

// Expected: Error message about immutability
// Error text should mention: "immutable" or "BOZ"

// ✅ Test: INSERT still works for ledger
const { error: insertError } = await supabase
  .from('hive_ledger')
  .insert([{
    user_id: userId,
    amount: -100,
    transaction_type: 'correction'
  }]);

// Expected: Success (INSERT-only approach)
```

---

## 📊 PERFORMANCE TESTING

### Before Phase 3 (Baseline)

Run these queries to establish performance baseline:

```typescript
// Test 1: Customer order list (should be <500ms)
console.time('customer-orders');
const { data: orders } = await supabase
  .from('orders')
  .select('*')
  .eq('customer_id', userId)
  .limit(50);
console.timeEnd('customer-orders');

// Test 2: Vendor dashboard metrics (should be <1000ms)
console.time('vendor-metrics');
const { count: orderCount } = await supabase
  .from('orders')
  .select('*', { count: 'exact' })
  .eq('store_id', storeId)
  .eq('status', 'delivered');
console.timeEnd('vendor-metrics');

// Test 3: Courier availability lookup (should be <500ms)
console.time('courier-lookup');
const { data: couriers } = await supabase
  .from('couriers')
  .select('*, profiles(full_name, phone)')
  .eq('is_available', true)
  .limit(20);
console.timeEnd('courier-lookup');
```

**Record these baseline times.** After Phase 3, you'll see 5-10x improvement on proximity queries.

---

## 📋 CODE REVIEW CHECKLIST

Before deploying to production, verify:

### Database Queries
- [ ] All `buyer_id` → `customer_id` updated
- [ ] All `rider_id`/`runner_id` → `assigned_courier_id` updated
- [ ] All `customer_name`/`customer_phone` removed from order queries
- [ ] Courier lookups use unified `couriers` table
- [ ] Foreign key relationships correct in SELECT statements
- [ ] Real-time subscriptions use new field names

### RLS Policies
- [ ] Tests confirm users see only own data
- [ ] Tests confirm vendors see only own stores
- [ ] Tests confirm couriers see only assigned orders
- [ ] Service role can still access all data (for admin)
- [ ] No unauthorized access gaps

### Type Safety
- [ ] `src/integrations/supabase/types.ts` regenerated
- [ ] TypeScript errors resolved in app code
- [ ] Order type matches new schema
- [ ] Courier type exists and is properly typed
- [ ] Profiles type includes new fields

### Error Handling
- [ ] Handle RLS violations gracefully
- [ ] Handle immutability trigger errors (ledger)
- [ ] Handle missing assigned_courier_id (null)
- [ ] Handle missing customer data joins

### Testing
- [ ] Unit tests updated for new schema
- [ ] Integration tests pass with RLS enabled
- [ ] E2E tests verify full workflows
- [ ] Load tests confirm performance

---

## 🗓️ PHASE 3 PREPARATION (Next Week)

While you work on app code this week, prepare for Phase 3:

### Pre-Phase 3 Checklist
- [ ] Backup database (before Phase 3)
- [ ] Review `.builder/sql/phase3-geospatial-indexing.sql`
- [ ] Verify PostGIS extension available
- [ ] Plan coordinate backfill (if needed)
- [ ] Schedule Phase 3 execution (off-peak hours)

### Phase 3 Deliverables (Next Week)
- [ ] Execute Phase 3 SQL
- [ ] Backfill delivery coordinates
- [ ] Test proximity queries
- [ ] Validate performance improvements
- [ ] Update app to use geospatial features

---

## 📈 SUCCESS METRICS

### This Week (App Updates)
- ✅ All queries updated to new schema
- ✅ TypeScript types regenerated
- ✅ RLS policies verified working
- ✅ All features tested with new schema
- ✅ Zero data loss
- ✅ Performance baseline recorded

### Next Week (Phase 3)
- ✅ Phase 3 SQL executed
- ✅ Spatial indexes created
- ✅ Proximity queries <100ms
- ✅ Courier tracking implemented
- ✅ ETA calculations working
- ✅ Performance improved 5-10x

### End of Month
- ✅ All migrations complete (Phases 1-3)
- ✅ App fully optimized for new schema
- ✅ Real-time features working
- ✅ Security hardened (RLS + immutability)
- ✅ Geospatial dispatch ready
- ✅ Production deployment complete

---

## 📝 NEXT IMMEDIATE ACTIONS

### Today
1. [ ] Search codebase for schema-dependent queries
2. [ ] Regenerate TypeScript types
3. [ ] Create list of files needing updates

### Tomorrow
1. [ ] Update customer dashboard queries
2. [ ] Update vendor dashboard queries
3. [ ] Update courier/delivery queries

### Rest of Week
1. [ ] Update real-time subscriptions
2. [ ] Test all features end-to-end
3. [ ] Fix any RLS access issues
4. [ ] Performance baseline testing

### Next Week
1. [ ] Execute Phase 3 SQL
2. [ ] Backfill spatial coordinates
3. [ ] Test geospatial features
4. [ ] Deploy to production

---

## 🚀 WHAT'S ENABLED AFTER APP UPDATES

Once app code is updated:
✅ Normalized database fully operational
✅ RLS security policies enforced
✅ Financial data immutable
✅ Message anti-spoofing working
✅ Dual-write can be deprecated (use single table)
✅ Ready for Phase 3 (geospatial)

---

## 📚 REFERENCE FILES

- **Phase 1 Changes**: `.builder/database-schema-audit.md`
- **Phase 2 Policies**: `.builder/sql/phase2-security-hardening.sql`
- **Query Examples**: `.builder/MIGRATION-EXECUTION-GUIDE.md`
- **Current Schema**: `src/integrations/supabase/types.ts`

---

**Status**: Ready to begin app code updates  
**Timeline**: This week (5 days)  
**Next Milestone**: Phase 3 execution (next week)
