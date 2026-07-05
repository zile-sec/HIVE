# Tundra: Replace Dummy Data with Database-Driven Metrics

## Objective
Replace all dummy/hardcoded data in the RetailerStudioDashboard with real values fetched from the Supabase database, ensuring metrics like Total Revenue, Total Orders, Active Customers, and Sales Overview reflect actual business data.

## Current State Analysis
1. **Dashboard Component** (`RetailerStudioDashboard.tsx`):
   - Uses `useDashboardData` hook for metrics (totalRevenue, totalOrders, activeCustomers, recentOrders, inventoryAlerts)
   - Fetches wallet data (zmw_balance, pulse_credits) from `profiles` table
   - Fetches sales data from `orders` table grouped by month
   - Currently shows real data from these queries

2. **Hook Implementation** (`useDashboardData.ts`):
   - Already queries `orders` table for totalRevenue (sum of total_price)
   - Counts total orders and unique active customers
   - Fetches low-stock items from `hive_catalogue`
   - Groups orders by month for sales trend

3. **Issues Identified**:
   - RLS (Row Level Security) policy violation on `profiles` table (403 error)
   - May need to verify SME filtering — orders should be scoped to current user's `sme_id`
   - Wallet fetch may fail due to RLS, returning stale/default values

## Recommended Approach

### 1. **Fix RLS Issues in useDashboardData Hook**
   - Ensure the `orders` query filters by the current user's SME ID: `.eq("sme_id", profile.id)`
   - Verify `hive_catalogue` query also filters by SME: `.eq("sme_id", profile.id)` 
   - Add error logging to capture RLS violations for debugging
   - Add fallback defaults if queries fail (instead of hardcoded values)

### 2. **Fix Wallet Data Fetching**
   - Move wallet fetch from component level to the dashboard data hook OR verify RLS policy allows authenticated users to read their own `profiles` row
   - Add proper error handling and user context verification
   - Ensure the auth context provides the necessary user ID and SME profile data

### 3. **Verify Customer Name in Recent Orders**
   - Currently uses `customer_phone` as customer name — confirm this is the desired behavior or extract actual `customer_name` field from orders table
   - Add fallback for missing names

### 4. **Add Real-time Subscriptions (Optional Enhancement)**
   - Consider Supabase real-time subscriptions to keep dashboard metrics auto-updating
   - Not required for initial implementation but valuable for live monitoring

## Implementation Steps

### Phase 1: Add RLS Policy (Prerequisites)
1. Go to Supabase SQL Editor
2. Run the policy SQL above to allow users to read their own `profiles` row
3. Verify no errors

### Phase 2: Update useDashboardData.ts
1. Add `profile?.id` filter to orders query: `.eq("sme_id", profile.id)`
2. Add `profile?.id` filter to hive_catalogue query: `.eq("sme_id", profile.id)`
3. Add error logging: `console.error("[useDashboardData]", error)` for debugging RLS issues
4. Add fallback values if queries fail (show "0" instead of crashing)
5. Ensure hook receives `profile` from useAuth context

### Phase 3: Update RetailerStudioDashboard.tsx
1. Ensure `fetchWalletData()` handles 403 errors gracefully
2. Add error logging for wallet fetch failures
3. Display loading state "..." while wallet data loads (already implemented)
4. No code changes needed if RLS policy is added (current implementation is correct)

### Phase 4: Test Retailer Studio Dashboard
1. Login as a vendor with orders
2. Verify dashboard shows only that vendor's orders
3. Confirm Total Revenue = sum of vendor's orders
4. Confirm wallet balance and pulse credits load without errors
5. Test with vendor that has multiple orders and inventory items

### Phase 5: Validate Data Accuracy
1. Cross-check dashboard Total Revenue against raw SQL query
2. Verify Recent Orders table shows only this vendor's orders
3. Confirm Inventory Alerts show only items from this vendor's catalogue
4. Check sales chart groups data correctly by month

## Key Files to Modify
- `src/hooks/useDashboardData.ts` — Add SME filtering (`.eq("sme_id", profile.id)`), error handling, logging
- `src/pages/RetailerStudioDashboard.tsx` — Review wallet fetch logic; may need to add RLS policy to `profiles` table
- **Supabase RLS policies** — **ACTION NEEDED**: Add policy to allow authenticated users to read their own `profiles` row

## RLS Policy Required for Profiles Table
Based on codebase audit, the `profiles` table needs an RLS policy:
```sql
CREATE POLICY "Users can read their own profile"
  ON public.profiles
  FOR SELECT
  USING (auth.uid() = user_id);
```

This policy allows each authenticated user to read their own profile record (zmw_balance, pulse_credits).

## Risk & Mitigation
- **Risk**: RLS policy blocking profiles table → **Mitigation**: Add the policy above in Supabase SQL editor
- **Risk**: Missing profile ID during initial load → **Mitigation**: Use optional chaining, add guards, display loading state
- **Risk**: Customer names missing from orders → **Mitigation**: Use fallback to phone number (already implemented)
- **Risk**: Orders filtered incorrectly → **Mitigation**: Ensure `.eq("sme_id", profile.id)` filters to current vendor only

## Success Criteria
- Total Revenue reflects sum of all orders for the logged-in vendor only
- Total Orders count matches vendor's database records
- Active Customers shows distinct customer phones from vendor's orders
- Sales Overview chart displays monthly revenue trend for vendor
- Wallet balance and pulse credits load without 403 RLS errors
- Inventory alerts show genuine low-stock items from vendor's catalogue (sme_id match)
- No hardcoded dummy values or fallback defaults shown in production
