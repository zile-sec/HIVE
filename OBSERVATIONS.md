# HIVE Security & Architecture Observations

**Audit Date:** 2026-12-14  
**Project Root:** /home/shux_187/Documents/N-inventory  
**App Source:** /home/shux_187/Documents/N-inventory/src  
**Schema Sources:** /home/shux_187/Documents/N-inventory/supabase/migrations/, /home/shux_187/Documents/N-inventory/docs/migrations/  
**Supabase CLI:** Not linked (read-only introspection not possible)  
**Method:** Static analysis of source code and migration files only

---

## Summary

| Category | Findings | Verified | Inferred |
|----------|----------|----------|----------|
| A. App Bugs | 5 | 5 | 0 |
| B. Database Structure | 5 | 5 | 0 |
| C. App↔DB Misconceptions | 5 | 5 | 0 |
| D. Security Risks | 5 | 5 | 0 |

**Note:** All findings are **Verified** from static code/migration analysis. Live database introspection was not possible because the Supabase CLI is not linked to a project. The hardcoded credentials in `client.ts` were not used for live queries.

---

## A. App Bugs

### A1. OrderTracking page blocked for guest users by RLS
- **Severity:** High
- **Location:** `src/pages/OrderTracking.tsx:54-64`, `src/App.tsx:109`
- **Explanation:** The `/track/:order_id` route (App.tsx:109) is not wrapped in `ProtectedRoute`, so guest users can access it. However, `OrderTracking.tsx:54-64` performs a direct `supabase.from("orders").select()` which is blocked by the RLS policy `guest_no_direct_select` (USING false) for anon users. Guests should use the `get_secure_guest_order` RPC with a tracking token from the URL.

### A2. CartDrawer generates local OTP that is discarded
- **Severity:** Medium
- **Location:** `src/components/CartDrawer.tsx:248, 282`
- **Explanation:** Line 248 calls `generateOtpCode()` to create a local OTP, but line 251-259 calls the `secure_place_multi_store_order` RPC which generates its own OTP server-side. The local OTP is never used; the RPC's returned `otp_code` (line 282) is what gets stored. The local generation is dead code.

### A3. useAuth creates profile bypassing RLS INSERT policy
- **Severity:** Medium
- **Location:** `src/hooks/useAuth.tsx:140-157`
- **Explanation:** When a profile doesn't exist, `useAuth` attempts to create one via `supabase.from("profiles").upsert()` (lines 145-152). However, the profiles INSERT RLS policy (`profiles_insert_own`, migration `20260807000001`) requires `user_id::text = auth.uid()::text`. The upsert uses `user_id: sess.user.id` which should match, but if the RPC context differs (e.g., service role), the insert may fail or succeed unexpectedly.

### A4. useOrderClustering masks database errors with dummy data
- **Severity:** Medium
- **Location:** `src/hooks/gig-radar/useOrderClustering.ts:31-58`
- **Explanation:** When the orders query fails or returns empty, the hook silently falls back to hardcoded dummy orders (lines 33-40, 49-56). This masks real database errors (RLS denials, network issues) and shows stale mock data to gig workers. The error is logged but the UI proceeds with fake data.

### A5. OrderTracking does not read tracking_token from URL for guest RPC
- **Severity:** High
- **Location:** `src/pages/OrderTracking.tsx:36, 54-64`
- **Explanation:** The page extracts `order_id` from route params (line 36) but never reads the `token` query parameter. Guest users receive URLs like `/track/123?token=uuid` from checkout (CartDrawer.tsx:312), but the page ignores the token and attempts a direct SELECT, which fails for guests per RLS.

---

## B. Database Structure Problems

### B1. Redundant total amount columns on orders table
- **Severity:** Medium
- **Location:** `src/integrations/supabase/types.ts:1135, 1162, 1163` (`total_amount`, `total_price`, `grand_total`)
- **Explanation:** The `orders` table has three numeric columns for order totals: `total_amount`, `total_price`, and `grand_total`. The `secure_place_order` RPC sets both `total_amount` and `total_price` to the same value (migration `20260605000000` lines 160-161). No clear semantic distinction exists; this invites inconsistency.

### B2. Duplicate buyer references: buyer_id vs customer_actor_id
- **Severity:** Medium
- **Location:** `src/integrations/supabase/types.ts:1117, 1122`
- **Explanation:** `orders` has both `buyer_id` (UUID, nullable, references auth.users) and `customer_actor_id` (UUID, nullable, references `actors.id`). The RPC `secure_place_order` sets both (migration lines 155, 156). The `actors` table already links to `profiles` which links to `auth.users`, making `buyer_id` redundant and a source of drift.

### B3. Typo and spacing in hive_nodes column name
- **Severity:** Low
- **Location:** `src/integrations/supabase/types.ts:824` (`"manager_phone numbeer/whatsapp"`)
- **Explanation:** The column `"manager_phone numbeer/whatsapp"` contains a typo ("numbeer") and spaces/special characters. This requires quoted identifiers in SQL and is error-prone in ORM mappings.

### B4. sme_stores.owner_user_id uses text casting in RLS instead of native UUID
- **Severity:** Low
- **Location:** `supabase/migrations/20260807000002_fix_sme_stores_rls_policies.sql:47, 54, 61`
- **Explanation:** The RLS policies cast `owner_user_id = auth.uid()` directly (native UUID comparison), which is correct. However, earlier migrations used `::text` casting. The current migration fixes this, but the pattern suggests historical inconsistency. No functional issue now, but worth noting.

### B5. Missing foreign key from orders.buyer_id to auth.users
- **Severity:** Medium
- **Location:** `src/integrations/supabase/types.ts:1117` (no relationship listed for `buyer_id`)
- **Explanation:** The generated TypeScript types show relationships for `customer_actor_id`, `rider_actor_id`, `vendor_actor_id` (all to `actors`), but `buyer_id` has no declared foreign key to `auth.users.id`. This means referential integrity is not enforced at the database level for this column.

---

## C. Misconceptions Between App and Database

### C1. App assumes profiles.id = auth.uid(); database uses profiles.user_id = auth.uid()
- **Severity:** High
- **App assumption:** Code historically treated `profiles.id` as the auth user ID (see migration `20260807000001` lines 11-12: "profiles.id ≠ auth.uid() ... profiles.user_id = auth.uid()")
- **Database reality:** The `profiles` table uses `user_id` (UUID) to reference `auth.users.id`. The `id` column is a separate UUID. RLS policies correctly use `user_id::text = auth.uid()::text`.
- **Evidence:** Migration `20260807000001` explicitly documents this as a root cause of broken vendor storefront access.

### C2. OrderTracking assumes direct SELECT on orders works for guests; database blocks it via RLS
- **Severity:** High
- **App assumption:** `OrderTracking.tsx:54-64` performs `supabase.from("orders").select().eq("id", ...)` expecting it to work for any user with the order ID.
- **Database reality:** Policy `guest_no_direct_select` (migration `2026-05-20_checkout_security_upgrade.sql:124-127`) sets `USING (false)` for anon role on SELECT. Guests must use `get_secure_guest_order` RPC with a tracking token.
- **Gap:** The app does not implement the guest code path (finding A5).

### C3. CartDrawer generates OTP client-side; RPC generates OTP server-side
- **Severity:** Medium
- **App assumption:** `CartDrawer.tsx:248` calls `generateOtpCode()` before the RPC, implying the client-provided OTP is used.
- **Database reality:** The `secure_place_multi_store_order` RPC (and `secure_place_order`) generates its own OTP via `LPAD((RANDOM() * 9000 + 1000)::INT::TEXT, 4, '0')` (migration `20260605000000:92`). The client OTP is ignored; the RPC's returned `otp_code` is authoritative.
- **Gap:** Dead client code (finding A2).

### C4. useOrderClustering assumes status='processing' is the only gig-visible state; RLS enforces this but status values may differ
- **Severity:** Medium
- **App assumption:** `useOrderClustering.ts:27` filters `.eq("status", "processing")` expecting this to match orders available for gig workers.
- **Database reality:** RLS policy `gig_workers_can_read_processing_orders` (migration `2026-05-20_checkout_security_upgrade.sql:94`) allows SELECT only when `status = 'processing'`. However, the new state machine (per architecture docs) uses `pending_payment → paid → processing → assigned...`. If orders are stuck in `pending_payment` or `paid`, gig workers see nothing. The app and DB agree on the value but the state machine transition logic may not reach `processing` reliably.

### C5. useDualStateMessaging assumes guest_tracking_token on conversations matches guest order token; no foreign key enforces this
- **Severity:** Medium
- **App assumption:** `useDualStateMessaging.ts:79, 81` uses `trackingToken` from `localStorage['hive_guest_active_cart']` to find conversations via `guest_tracking_token` column.
- **Database reality:** The `conversations` table has `guest_tracking_token` (text, nullable) but no foreign key or check constraint linking it to `orders.tracking_token` (UUID). The `secure_place_order` RPC inserts `v_tracking_token::TEXT` into `guest_tracking_token` (migration `20260605000000:187`), but type mismatch (UUID→text) and lack of constraint means drift is possible.

---

## D. Security Risks

### D1. Hardcoded production Supabase credentials in client.ts
- **Severity:** Critical
- **Location:** `src/integrations/supabase/client.ts:5-6`
- **Explanation:** The Supabase URL (`https://cnaajzmbkisybwnjeiie.supabase.co`) and anon key (JWT starting with `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...`) are hardcoded in the source. These are production credentials committed to the repository. Anyone with repo access has full anon access to the Supabase project.
- **Redacted value:** `[REDACTED: SUPABASE_PUBLISHABLE_KEY, src/integrations/supabase/client.ts:6]`

### D2. RPCs granted EXECUTE to anon/public with SECURITY DEFINER
- **Severity:** High
- **Location:** `supabase/migrations/20260605000000_ensure_secure_place_order_rpc.sql:248-250`
- **Explanation:** `GRANT EXECUTE ON FUNCTION public.secure_place_order(...) TO anon, authenticated, public;` allows completely unauthenticated callers to execute a SECURITY DEFINER function that inserts into `orders`, `conversations`, and `messages`. While intended for guest checkout, the broad grant (including `public`) and elevated privileges mean any logic bug in the RPC could be exploited for data injection.

### D3. Messages INSERT policy allows unauthenticated inserts with arbitrary sender_id
- **Severity:** High
- **Location:** `supabase/migrations/20260605000001_fix_conversations_rls_policies.sql:83-87`
- **Explanation:** Policy `allow_messages_insert` includes `OR auth.uid() IS NULL` (line 86) as a valid condition. This means anyone (anon) can INSERT into `messages` by providing any `sender_id` value. There is no validation that `sender_id` corresponds to a real actor or user.

### D4. Conversations INSERT policy accepts any guest_tracking_token without validation
- **Severity:** Medium
- **Location:** `supabase/migrations/20260605000001_fix_conversations_rls_policies.sql:31-35`
- **Explanation:** Policy `allow_conversations_insert` allows INSERT when `guest_tracking_token IS NOT NULL` (line 34). No check ensures the token matches an existing order's `tracking_token`. An attacker could forge conversations by providing arbitrary tokens.

### D5. Edge function webhook uses service_role key with verify_jwt=false
- **Severity:** Medium
- **Location:** `docs/edge-functions/notify-new-order/index.ts:26, 30, 92-93`
- **Explanation:** The webhook deployment instructions (line 26) require the `Authorization: Bearer <SUPABASE_SERVICE_ROLE_KEY>` header. The function sets `verify_jwt = false` (line 30) and relies solely on a shared secret header (`x-webhook-secret`). If the webhook URL or secret is leaked, an attacker can invoke the function with full service-role privileges (bypassing all RLS).
- **Redacted value:** `[REDACTED: SUPABASE_SERVICE_ROLE_KEY, docs/edge-functions/notify-new-order/index.ts:26]`

---

## Could Not Verify

| Item | Reason |
|------|--------|
| Live RLS policy state on database | Supabase CLI not linked; cannot run `SELECT * FROM pg_policies` |
| Actual table schemas vs generated types | No live `information_schema.columns` query possible |
| RPC function signatures in database | Cannot run `SELECT * FROM information_schema.routines` |
| Index existence (e.g., idx_orders_tracking_token) | Cannot verify `pg_indexes` |
| Auth user metadata structure | Cannot inspect `auth.users` or `auth.user_metadata` |
| Realtime publication state | Cannot verify `supabase_realtime` publication tables |
| Edge function deployment status | Cannot verify if `notify-new-order` is deployed |
| Service role key usage in CI/CD | Cannot inspect GitHub Actions or Vercel env vars |

**Note:** All findings above are derived from static analysis of the repository's migration files and TypeScript source code. The generated types in `src/integrations/supabase/types.ts` are assumed to reflect the last-applied migration state, but this could not be confirmed against the live database.