# App Code Updates - Critical Files

**Status**: 17 files identified for updates  
**Priority Level**: 🔴 HIGH - Must complete this week  
**Impact**: All order/courier features depend on these changes

---

## PRIORITY 1: CRITICAL (Update First)

### 1. `src/utils/guestOrderLinkage.ts`
**Issue**: Uses `buyer_id` (removed from new schema)

```typescript
// BEFORE:
const { error } = await supabase
  .from("orders")
  .update({ buyer_id: userId })
  .eq("id", orderId);

// AFTER:
const { error } = await supabase
  .from("orders")
  .update({ customer_id: userId })
  .eq("id", orderId);
```

---

### 2. `src/utils/gigStatusManager.ts`
**Issues**: 
- Uses `rider_id` (should be `assigned_courier_id`)
- Updates orders with old field names

```typescript
// BEFORE:
const { error } = await supabase
  .from("orders")
  .update({ status: newStatus })
  .eq("runner_id", courierId);

const { data } = await supabase
  .from("orders")
  .select("runner_id, status")
  .eq("id", orderId);

// AFTER:
const { error } = await supabase
  .from("orders")
  .update({ status: newStatus })
  .eq("assigned_courier_id", courierId);

const { data } = await supabase
  .from("orders")
  .select("assigned_courier_id, status")
  .eq("id", orderId);
```

---

### 3. `src/pages/OrderTracking.tsx`
**Issues**:
- Fetches from `runners` table (consolidated into `couriers`)
- Uses `runner_id` field

```typescript
// BEFORE:
const { data, error } = await supabase
  .from("orders")
  .select(`id, runner_id, node_id, status, created_at`)
  .eq("id", parseInt(order_id));

let runnerData = null;
if (data.runner_id) {
  const { data: rData } = await supabase
    .from("runners")
    .select("id, current_lat, current_long")
    .eq("id", data.runner_id)
    .single();
  runnerData = rData;
}

// AFTER:
const { data, error } = await supabase
  .from("orders")
  .select(`
    id, 
    assigned_courier_id, 
    node_id, 
    status, 
    created_at,
    assigned_courier:couriers(
      profiles(full_name, current_location)
    )
  `)
  .eq("id", parseInt(order_id));

const courierData = data?.assigned_courier?.profiles;
```

Also update real-time subscription:

```typescript
// BEFORE:
if (!order?.runner_id) return;

const channel = supabase
  .channel(`runner-tracking-${order.runner_id}`)
  .on(
    "postgres_changes",
    {
      event: "UPDATE",
      schema: "public",
      table: "runners",
      filter: `id=eq.${order.runner_id}`,
    },
    handleRunnerUpdate
  );

// AFTER:
if (!order?.assigned_courier_id) return;

const channel = supabase
  .channel(`courier-tracking-${order.assigned_courier_id}`)
  .on(
    "postgres_changes",
    {
      event: "UPDATE",
      schema: "public",
      table: "couriers",
      filter: `id=eq.${order.assigned_courier_id}`,
    },
    handleCourierUpdate
  );
```

---

### 4. `src/hooks/gig-radar/useBatchRoutingStateMachine.ts`
**Issues**:
- Updates with `rider_id` (should be `assigned_courier_id`)
- References old courier fields

```typescript
// BEFORE:
const { error: updateError } = await supabase
  .from("orders")
  .update({ status: "delivered", rider_id: state.riderId })
  .eq("id", order.id);

// AFTER:
const { error: updateError } = await supabase
  .from("orders")
  .update({ 
    status: "delivered", 
    assigned_courier_id: state.courierId,
    delivered_at: new Date().toISOString()
  })
  .eq("id", order.id);
```

---

## PRIORITY 2: HIGH (Update Second)

### 5. `src/components/CartDrawer.tsx`
**Issue**: Creates orders with old schema

```typescript
// BEFORE:
const { data, error } = await (supabase.from("orders") as any)
  .insert(payload)
  .select();

// Check what fields are in payload:
// If it includes: buyer_id, customer_name, customer_phone
// These need to be removed

// AFTER:
const { data, error } = await supabase
  .from("orders")
  .insert({
    customer_id: userId,  // Use customer_id
    store_id: storeId,
    total_amount: totalPrice,
    total_price: totalPrice,  // Keep for backward compat during transition
    delivery_address: address,
    otp_code: generateOTP(),
    status: 'pending',
    delivery_status: 'unassigned'
    // Don't include: customer_name, customer_phone, buyer_id
  })
  .select();
```

---

### 6. `src/pages/studio/Orders.tsx`
**Issue**: Fetches vendor's orders with old schema

```typescript
// Find the order fetch query and update:
// Look for patterns like:
// .from("orders")
// .select(...)
// .eq("sme_id", storeId) or .eq("store_id", storeId)

// AFTER pattern should be:
const { data: orders } = await supabase
  .from("orders")
  .select(`
    *,
    customer:profiles(full_name, phone),
    assigned_courier:couriers(
      profiles(full_name, phone)
    ),
    hive_catalogue(product_name, price)
  `)
  .eq("store_id", storeId)
  .order("created_at", { ascending: false });
```

---

### 7. `src/pages/customer/MyOrders.tsx`
**Issue**: Fetches customer's orders with old buyer_id

```typescript
// BEFORE:
const { data: authOrders } = await supabase
  .from("orders")
  .select(...)
  .eq("buyer_id", userId);

// AFTER:
const { data: authOrders } = await supabase
  .from("orders")
  .select(`
    *,
    sme_stores(brand_name, whatsapp_number),
    assigned_courier:couriers(
      profiles(full_name, phone)
    )
  `)
  .eq("customer_id", userId)
  .order("created_at", { ascending: false });
```

---

### 8. `src/hooks/useDashboardData.ts`
**Issue**: Fetches dashboard metrics with old schema

```typescript
// BEFORE:
const { data: ordersData } = await supabase
  .from("orders")
  .select(...)
  .eq("sme_id", storeId);

// AFTER:
const { data: ordersData } = await supabase
  .from("orders")
  .select(`
    id,
    status,
    total_amount,
    created_at,
    customer_id,
    assigned_courier_id
  `)
  .eq("store_id", storeId);
```

---

### 9. `src/components/gig-radar/MissionControlPanel.tsx`
**Issue**: Updates order status with old field

```typescript
// BEFORE:
await supabase
  .from("orders")
  .update({
    status: "delivered"
    // Check if includes rider_id or runner_id
  });

// AFTER:
await supabase
  .from("orders")
  .update({
    status: "delivered",
    delivery_status: "delivered",
    delivered_at: new Date().toISOString()
    // Remove rider_id, runner_id
  });
```

---

## PRIORITY 3: MEDIUM (Update Third)

### 10. `src/hooks/useNearbyGigs.ts`
**Status**: Already updated ✅
- Confirmed: Uses database coordinates now
- No changes needed

---

### 11. `src/components/gig/OtpVerifyDrawer.tsx`
**Issue**: Updates order on OTP verification

```typescript
// BEFORE:
const { data: order } = await supabase
  .from("orders")
  .select(...)
  .single();

await supabase
  .from("orders")
  .update({ status: "delivered" })
  .eq("id", order.id);

// AFTER:
const { data: order } = await supabase
  .from("orders")
  .select(`*, assigned_courier:couriers(*)`)
  .eq("id", orderId)
  .single();

await supabase
  .from("orders")
  .update({ 
    status: "delivered",
    delivery_status: "delivered",
    otp_verified: true,
    delivered_at: new Date().toISOString()
  })
  .eq("id", orderId);
```

---

## PRIORITY 4: LOW (Update Last)

### 12. `src/hooks/gig-radar/useOrderClustering.ts`
**Issue**: Clusters orders (should work fine, verify filtering)

```typescript
// Just ensure query joins properly:
const { data: orders } = await supabase
  .from("orders")
  .select(`
    id,
    delivery_address,
    delivery_coordinates,
    assigned_courier_id,
    status
  `)
  .in("status", ["pending", "accepted", "processing"]);
```

---

### 13. `src/pages/studio/AnalyticsCustomers.tsx`
**Issue**: Calculates metrics from orders

```typescript
// Ensure it's reading from correct table:
// Update any .eq("sme_id", ...) to .eq("store_id", ...)
// Update any buyer_id references to customer_id
```

---

### 14. `src/pages/GrowthIncentives.tsx`
**Issue**: Calculates incentives from orders

```typescript
// Similar to AnalyticsCustomers:
// Update sme_id → store_id
// Update buyer_id → customer_id
```

---

### 15. `src/hooks/useMixedFleetRole.ts`
**Issue**: May check for rider_id or runner_id

```typescript
// BEFORE:
if (order.rider_id || order.runner_id) {
  // courier is assigned
}

// AFTER:
if (order.assigned_courier_id) {
  // courier is assigned
}
```

---

### 16. `src/hooks/useOrderNotifications.ts`
**Issue**: Notifies on order changes

```typescript
// Update subscription to use new field names:
// rider_id → assigned_courier_id
// Check status, delivery_status transitions
```

---

### 17. `src/lib/systemStatusCheck.ts` & `src/lib/supabaseHealthCheck.ts`
**Issue**: Health check queries

```typescript
// No schema changes needed, but verify they still work:
// These are diagnostic queries, should be fine
```

---

## REGENERATE TYPESCRIPT TYPES

**Critical**: After schema changes, regenerate types:

```bash
# Option 1: Using Supabase CLI
supabase db pull

# Option 2: Manual type generation
# Supabase Dashboard → SQL Editor → Generate TypeScript Types
```

**Update**: `src/integrations/supabase/types.ts`
- New `couriers` table type
- Updated `orders` table type
- Updated `profiles` table type

---

## TESTING CHECKLIST

After updating each file, test:

```typescript
// Test 1: Customer dashboard loads orders
✓ Orders display correctly
✓ Customer sees only own orders (RLS test)
✓ Order status shows delivery progress

// Test 2: Vendor dashboard shows orders
✓ Vendor sees only own store orders
✓ Can assign courier to order
✓ Order list updates when status changes

// Test 3: Courier/delivery features
✓ Courier sees assigned orders
✓ Can update delivery status
✓ Timestamps record correctly (picked_up_at, delivered_at)

// Test 4: Real-time updates
✓ Order changes appear instantly
✓ Multiple tabs sync without refresh
✓ Notifications trigger on status changes

// Test 5: RLS security
✓ Customer cannot see other orders
✓ Vendor cannot see other vendor's stores
✓ Courier cannot see unassigned orders
```

---

## QUICK UPDATE SCRIPT

Save this to run as a find-and-replace guide:

```bash
# Find all uses of buyer_id
grep -r "buyer_id" src/ --include="*.tsx" --include="*.ts"

# Find all uses of rider_id
grep -r "rider_id" src/ --include="*.tsx" --include="*.ts"

# Find all uses of runner_id
grep -r "runner_id" src/ --include="*.tsx" --include="*.ts"

# Find references to runners table
grep -r '\.from("runners")' src/ --include="*.tsx" --include="*.ts"

# Find references to riders table
grep -r '\.from("riders")' src/ --include="*.tsx" --include="*.ts"
```

---

## COMPLETION CHECKLIST

- [ ] All 17 files reviewed
- [ ] Priority 1 files (4) updated
- [ ] Priority 2 files (4) updated
- [ ] Priority 3 files (2) updated
- [ ] Priority 4 files (7) updated
- [ ] TypeScript types regenerated
- [ ] No TypeScript errors remain
- [ ] All imports still valid
- [ ] Tested in browser (features working)
- [ ] RLS policies verified
- [ ] Real-time subscriptions working
- [ ] Ready for Phase 3

---

## NEXT STEPS

1. **Today**: Review this list
2. **Day 2**: Update Priority 1 files
3. **Day 3**: Update Priority 2 files
4. **Day 4**: Update Priority 3 & 4 files
5. **Day 5**: Regenerate types, test everything

---

**Status**: Ready for implementation  
**Timeline**: 5 days (this week)  
**Next Milestone**: Phase 3 execution (next week)
