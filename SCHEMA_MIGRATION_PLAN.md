# THE HIVE — Actor-Based Schema Migration Plan

Target: clear all ~202 TypeScript errors caused by the Supabase schema migration to
the actor-based model. Reference: `/tmp/opencode/tsc_after.txt` (full tsc output),
`/tmp/opencode/schema_diff_output.txt` (old→new diff).

Working principle: **fix the code to match the regenerated schema** — the DB is the
source of truth. Errors are grouped into buckets; fix in this order since buckets
interlock (D unblocks A, F unblocks E, etc.).

---

## Bucket A — Schema column renames (22 errors)
Columns were renamed in migration `20260622000000_rename_participant_columns.sql` and
related order-actor migrations. Code still reads the old names.

### A1. `orders.assigned_courier_id` → `orders.assigned_runner_id` (6 errors)
Generated `orders` Row has `assigned_runner_id`; code reads `assigned_courier_id`.

| File | Lines |
|------|-------|
| `src/lib/gigStatusManager.ts` | 33, 113 |
| `src/components/OrderTracking.tsx` | 77, 230, 631 |

Fix: replace `assigned_courier_id` with `assigned_runner_id` (TS2339/TS2551).
OrderTracking also references courier relation — see D4.

### A2. `conversations.context_order_id` → `conversations.order_id` (11 errors)
DB column renamed; `order_id` exists in the generated Row.

| File | Lines |
|------|-------|
| `src/lib/messaging-invariants.ts` | 45–46 (`.eq("context_order_id", ...)` — broken query) |
| `src/lib/messaging-setup.ts` | 58 |
| `src/utils/guestConversationLinkage.ts` | 45 (select list), 78 |
| `src/pages/Messages.tsx` | 831, 834 |
| `src/pages/customer/Messages.tsx` | 961, 966 |

Fix: `context_order_id` → `order_id` in all queries/selects. `types.ts:1969` is the
`get_guest_conversations` RPC **return** shape — see Bucket B (DB function still
returns the old name).

---

## Bucket B — Removed / renamed RPCs (2+ errors)
### B1. `get_or_create_wallet_for_user` → `get_or_initialize_wallet` (1 error)
`src/pages/gig/RiderWallet.tsx:38` calls the removed RPC. The migration created
`get_or_initialize_wallet(p_user_role)` (new) and `get_or_create_wallet(p_user_role)`.
Reference working usage: `src/pages/studio/HiveEscrowWallet.tsx:38-40`.

Fix (mirror HiveEscrowWallet):
```ts
const { data, error } = await supabase.rpc('get_or_initialize_wallet', {
  p_user_role: 'rider'
});
```

### B2. ~~`get_guest_conversations` returns stale `context_order_id`~~ ✅ resolved
Migration `20260812000001_fix_get_guest_conversations.sql` recreates the RPC with the
current column names and `types.ts` was re-synced — see the DB-side follow-ups section.

---

## Bucket C — Json-typed RPC returns need casting (~19 errors)
New/renamed RPCs return `Json`, so property access on the raw `data` is a TS2339.

| File | Lines | Return source |
|------|-------|---------------|
| `src/pages/checkout/CheckoutDrawer.tsx` (in `src/components/CheckoutDrawer.tsx`) | 640–647 (`is_new_guest`, `guest_session_id`, `conversation_id`) | `get_guest_order` Json |
| `src/components/FeaturedItemCard.tsx` | 49, 62 | `get_guest_order` Json |
| `src/components/Warehouse.tsx` | 38, 55 (`data.success`, `.message`, `.reason`) | `submit_store_review` Json |
| `src/pages/MyOrders.tsx` | 308, 355 | Json |
| `src/pages/gig/RiderWallet.tsx` | 51, 56 (`data.id`) | `get_or_initialize_wallet` Json |
| `src/pages/studio/HiveEscrowWallet.tsx` | 50, 55 (`data.id`) | Json |
| `src/pages/gig/RiderWallet.tsx` + `src/pages/studio/HiveEscrowWallet.tsx` | TS2352 x4 (63,113 / 62,112) | `wallet_transactions` row → local `WalletTransaction` |

Fix pattern: type the Json payload once per call site, e.g.
```ts
const wallet = data as unknown as WalletData; // then use wallet.id
const txns = txnData as unknown as WalletTransaction[];
```
Better: define the payload as a local interface and cast `as unknown as T` (avoids
TS2352 by going through `unknown`).

Also fix the `setWalletData(data)` signatures: `setWalletData` expects `WalletData`,
not `Json` — assign the cast value, not raw `data`.

---

## Bucket D — Local interface drift (largest bucket)
Hand-written local interfaces describe the OLD schema. Reconcile them with the
generated Row types.

### D1. `Conversation` interfaces use `participant_a/b` + `context_order_id` (~7 files)
DB Row uses `participant_1/2` + `order_id`. Local interfaces are also **internally
inconsistent** (e.g. `Messages.tsx` defines `participant_a` but code reads
`.participant_1`, producing the TS2551 "Did you mean 'participant_a'?" errors).

| File | Interface lines |
|------|-----------------|
| `src/integrations/supabase/messaging-types.ts` | `Conversation` 27–44, `Message` 46–60, `MessageAttachment` 62–72, `ReadReceipt` 74–79 |
| `src/pages/Messages.tsx` | `Conversation` 22–39, `Actor` 41–51, `Message` 53–62, `ProfileSummary` 64+ |
| `src/pages/customer/Messages.tsx` | `Conversation` 16 |
| `src/hooks/useDualStateMessaging.ts` | `Conversation` 15 |

Fix: rename `participant_a`→`participant_1`, `participant_b`→`participant_2`,
`context_order_id`→`order_id` in these interfaces, then update the ~12 code
accesses that already use `.participant_1` (they will now typecheck) and any remaining
`.participant_a` accesses (Messages.tsx 246, 321, 322, 496, 859 and the customer page).

### D2. `Message` missing `sender_actor_id` (schema added it, non-null)
`messages` gained `sender_actor_id: string` (migration `20260605000002_add_messaging_columns.sql`),
`sender_id` is now nullable. Local `Message` types (D1 files) lack `sender_actor_id`.
Fix `src/pages/Messages.tsx` lines 145–159 (message object literals) and the local
`Message`/`messages` types: add `sender_actor_id` and allow nullable `sender_id`.

### D3. `Profile` interface in `src/hooks/useAuth.tsx` (~line 10)
Local `Profile` is missing `id`/`avatar_url` etc. Errors surface in:
`ActiveNavigationModal`, `CommandCenter`, `ReviewModal`, `GigRadar`,
`GigRadarSidebar`, `useDualStateMessaging`.
Fix: extend the local `Profile` to match the generated `profiles` Row (which now
also has `updated_at`, `vehicle_type`, loyalty/referral fields).

### D4. `OrderWithDetails` / `CourierWithProfile` (OrderTracking.tsx)
Generated `orders` Row now has `assigned_runner_id`, `rider_actor_id`,
`runner_user_id`, `customer_actor_id`, `vendor_actor_id` and no `assigned_courier_id`.
Reconcile the local order/courier detail types to the new fields.

### D5. `CheckoutItem` missing `name` — `src/components/CheckoutDrawer.tsx:528`

### D6. `BatchedOrder` type — missing `batchId`, `pickupLat`, `pickupLng`, `destinationLocs`
Files: `ActiveNavigationModal`, `CommandCenter`, `AvailableBountiesDrawer`,
`EnhancedMissionHUD`, `MissionControlPanel`, `useMultiLegRouting`.

### D7. `StoreRow.order_capacity` — `GrowthIncentives.tsx` (generated Row dropped it)

### D8. `WalletTransaction` local type vs new `wallet_transactions` Row
New Row: `{ id, wallet_id, order_id, amount, transaction_type, created_at }`.
Align local `WalletTransaction` (RiderWallet/HiveEscrowWallet) — fixes the TS2352
cluster in Bucket C.

---

## Bucket E — Plain bugs / missing symbols (unrelated to schema)
These are genuine code defects, not schema drift.

| File | Lines | Issue |
|------|-------|-------|
| `src/components/CheckoutDrawer.tsx`, `src/components/ui/dialog.tsx` | 40 / 6 | `useReducedMotion` not exported from `@/lib/spring-tokens` (TS2305) |
| `src/components/StorefrontEditorPanel.tsx` | — | lucide-react `Banner` not exported (TS2305) |
| `src/components/MapComponent.tsx` | — | maplibre-gl `typeof import` issue (TS2305) |
| `src/components/ActiveNavigationModal.tsx`, `src/components/CommandCenter.tsx` | — | `mapRef`, `drawMultiLegRoute`, `handleZoomIn/Out` undefined (TS2304) |
| `src/hooks/useOSRMTwoLegRouting.ts` | 56–60 | string args passed where numbers expected (TS2345); `onError` undefined |
| `src/pages/gig/useMultiLegRouting*` | — | arithmetic on possibly-undefined; string→number (TS2698, TS2362) |
| `src/pages/Products.tsx` | 217 | `setImageUrl` undefined |
| `src/pages/Signup.tsx` | 188 | `user` undefined |
| `src/lib/useNearbyGigs*` | — | `distance_estimate` arg mismatch (TS2345) |
| `src/lib/testGuestLedgerQuery.ts` | — | `PostgretError.status` doesn't exist (TS2339) |
| `src/components/SupabaseHealthModal.tsx` + `src/lib/api.ts` | — | `globalErrorHandler` spread into options (TS2345/TS2353) |
| `src/pages/customer/TrackOrders.tsx` | 105 | `order` type arg mismatch |
| `src/pages/MyOrders.tsx` | 372 | string→number arg |
| `src/components/StorefrontSections.tsx`, `src/hooks/useStoreReviews.ts` | 230 | `Record<string, number>` vs `Json` |
| `src/components/ProductCard.tsx`, `BountyCard`, `RouteProgressStepper` | — | CSS var in `MotionStyle` / ringColor (TS2322) |
| `src/hooks/useBatchRoutingStateMachine.ts` | — | state typed `'never'` (TS2322) |
| `src/hooks/use-reduced-motion.ts` | — | spring type mismatch |
| `src/components/GigRadar.tsx` | 261,309,329,357 | `setFocusedDropoff` string arg, arithmetic on possibly-undefined, dropoff type mismatch |

Fix: correct the code (add missing import/export, cast numeric args, guard
undefineds). Where a component genuinely lost a prop, see Bucket G.

---

## Bucket F — `api.ts` generic helper overloads (5 errors)
`src/lib/api.ts` — `safeGetSingle` (56), `safeGetMany` (80), `safeUpdate` (108) call
`supabase.from(table)` where `table: string`. With the generated union, TS can't pick
an overload → TS2769 (63,64,87,116), TS2589 (63), TS2345 (117).

Fix: in these helpers, cast the builder to a permissive type once:
```ts
const builder = supabase.from(table as any);
```
(minimal, contained; the helpers already return typed results). Re-run tsc to
confirm the helper call sites then typecheck.

---

## Bucket G — RPC union/array-return handling (19 errors, all CheckoutDrawer)
`secure_place_order` is declared with **two overloads** (optional-args and
required-args variants) in generated `types.ts` (2062–2112). Calling `.rpc()` resolves
to a union `{...} | {...}[]`, and property access on it fails (even though every field
exists in the return). Errors at `src/components/CheckoutDrawer.tsx` 368, 369, 371,
372, 381–386, 395, 396, 401, 402, 412–414, 417, 423.

Fix at the call site: normalize to a single row before reading fields.
```ts
const row = (Array.isArray(data) ? data[0] : data) as unknown as {
  status: string; message: string; order_id: number; otp_code: string;
  conversation_id: string; tracking_token: string; total_to_pay: number;
};
```
Then replace `data.<field>` with `row.<field>` (note: line 417 uses both
`total_to_pay` and a non-existent `totalAmount` — drop the `totalAmount` read).
Long-term fix applied: `secure_place_order` collapsed to a single all-optional overload
in `types.ts` and the stale repo migration was updated to the actor-based 12-param
signature — see the DB-side follow-ups section.

---

## Component prop mismatches (TS2741 missing-props cluster)
`OTPVerifyModal` now requires `otpType` — add it at call sites:
`ActiveNavigationModal`, `CommandCenter`, `EnhancedMissionHUD`.
`StorePage_v2` — `storeName` / `featuredImageUrl` props and product shape
(`src/components/StorePage_v2.tsx` 378, 481).

---

## Suggested execution order (re-run `npx tsc` after each bucket)
1. **Bucket A** (schema renames — mechanical, 22 errors)
2. **Bucket F** (api.ts helpers — unblocks everything downstream)
3. **Bucket G** (CheckoutDrawer secure_place_order — 19 errors, one pattern)
4. **Bucket C** (Json casts — fixes wallet + guest-order clusters)
5. **Bucket D** (local interface reconciliation — largest, interlocking)
6. **Bucket E** (plain bugs — one-off fixes)
7. **Bucket G2 / props** (component prop mismatches)

## Verification
- `npx tsc --noEmit` after each bucket; target 0 errors in `src/`.
- After Bucket A, confirm no `context_order_id` / `assigned_courier_id` remain:
  `grep -rn "context_order_id\|assigned_courier_id" src/` (should only be the
  `get_guest_conversations` RPC-return mapping in Bucket B2).
- Runtime sanity: wallet load (RiderWallet/Studio), guest checkout, order tracking,
  messaging pages.

## DB-side follow-ups (all resolved or documented)

### ✅ `get_guest_conversations` — fixed
- New migration `supabase/migrations/20260812000001_fix_get_guest_conversations.sql`
  recreates the function returning the current column names
  (`id, order_id, guest_tracking_token, participant_1, participant_2, last_message,
  last_message_at`), SECURITY DEFINER, `ORDER BY last_message_at DESC NULLS LAST`,
  `GRANT EXECUTE` to `authenticated` + `anon`. The RPC was defined only in the live
  DB (never in a repo migration) — this is its first tracked definition.
- `types.ts` return synced to match (was `context_order_id`/`participant_a`/`participant_b`).
- Function is unused by `src/` code; safe to fix without call-site changes.

### ✅ `secure_place_order` — stale migration updated, types collapsed
- The repo migration `20260605000000_ensure_secure_place_order_rpc.sql` defined an
  **11-param signature without `p_customer_actor_id`** — stale vs the live DB and the
  app's calls. Updated to the actor-based **12-param signature**
  (`p_customer_actor_id UUID DEFAULT NULL`), dropped legacy variants up front,
  wired `p_customer_actor_id` → `orders.customer_actor_id` in the INSERT, and fixed the
  `GRANT EXECUTE` to the canonical signature.
- `types.ts` `secure_place_order` collapsed from two overloads to a single all-optional
  signature (was `{...} | {...}[]`, the source of the Bucket G errors).
- **Caveat / needs a DB session:** the live DB may still hold legacy overloads. On next
  DB access: apply the updated migration, then `supabase gen types` to confirm a single
  overload and re-verify the `CheckoutDrawer` call.

### 📋 `orders_v2` — dead legacy table (document only)
- `orders_v2` (incl. `assigned_courier_id`) appears **only** in generated `types.ts`
  (lines ~1296, FK ~1365); zero references in `src/` code. Dropping is destructive and
  unverifiable offline, so it is documented, not dropped. Future cleanup: confirm no
  live triggers/jobs, then drop `orders_v2` and regenerate types.

### Final status
- `npx tsc --noEmit` → 0 errors in `src/` (verified after the Bucket A–G + props work
  and re-verified after this DB-side pass).
- Remaining DB apply is optional/offline-unavailable: the two migrations touched above
  (`20260605000000` updated, `20260812000001` new) have **not** been applied to the live
  DB and are uncommitted in this working tree.
