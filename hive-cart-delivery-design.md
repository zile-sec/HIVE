# The Hive — Cart & Delivery System Design

**Status:** Approved (Phase 1–3 design review complete)
**Scope:** Shopping cart, multi-store delivery orchestration, rider assignment, commission
**Architecture style:** Monolith application, in-process modules (no network hops between modules described below)

---

## 1. Overview

The Hive supports carts containing items from multiple independent stores in a single checkout. One customer order can therefore contain items that need to be picked up from several physical locations before being delivered to the customer in a single trip. This document describes the modules that make that possible: how a cart becomes a route, how a rider is assigned, how the customer sees live progress, and how Hive takes its cut.

**Core principle:** the customer never sees "multi-store" as a concept. They see one cart, one delivery fee, one tracked delivery — unless a store has to drop out mid-checkout, in which case they're told specifically why.

---

## 2. High-level flow

```mermaid
flowchart TD
    A[Cart] --> B[Store locator]
    B --> C[Calculator]
    C --> D[Price comparison]
    D --> E[Rider assignment]
    E --> F[Rider accepts]
    F --> G[Progress tracker]
    G --> H[Commission ledger]
    C -.stockout re-run.-> C
```

Two diagrams were shared inline in chat covering this same flow (intake→dispatch, and fulfillment→settlement), plus the stockout exception branch. This document adds the operational detail behind each box.

---

## 3. Data model (sketch)

```mermaid
erDiagram
  ORDER ||--|{ SUBORDER : contains
  SUBORDER ||--o{ CART_ITEM : contains
  SUBORDER }o--|| STORE : "fulfilled by"
  ORDER ||--|| DELIVERY : has
  DELIVERY ||--|| RIDER : "assigned to"
  ORDER ||--o{ LEDGER_ENTRY : generates
  ORDER {
    uuid id PK
    uuid customer_id
    string status
    decimal delivery_fee
    decimal grand_total
    timestamp created_at
  }
  SUBORDER {
    uuid id PK
    uuid order_id FK
    uuid store_id FK
    string status
    decimal subtotal
  }
  STORE {
    uuid id PK
    string name
    decimal lat
    decimal lng
  }
  DELIVERY {
    uuid id PK
    uuid order_id FK
    uuid rider_id FK
    json route_stops
    string status
  }
  LEDGER_ENTRY {
    uuid id PK
    uuid order_id FK
    string source
    decimal amount
    string type
  }
```

- **Order** is the customer-facing object: one grand total, one delivery fee, one tracked delivery.
- **Sub-order** is the store-facing object: each store only ever sees its own sub-order, its own items, its own status.
- **Delivery** carries the optimized route (`route_stops`, an ordered array of store stops + final customer stop) and the assigned rider.
- **Ledger entries** are append-only — one row per commission event, never an in-place mutation of a balance.

---

## 4. Module reference

### 4.1 Cart

**Purpose:** owns the customer's selected items prior to checkout.

**How it works:**
- Line items are keyed by `(customer_id or session_id, product_id)`.
- On every mutation (add/remove/update quantity), the cart recomputes its grouped-by-store view by calling **Store locator** — the cart never stores store groupings itself, it derives them on demand so they're never stale.
- Cart state persists across sessions for logged-in users; guest carts are session-scoped.

**Business logic:**
- A cart with items from N stores is valid; there is no cap on N unless a future performance limit is set (open question, see §7).
- Cart does not perform live availability checks on every keystroke — only at two points: when an item is added, and at checkout (see §4.7).

**Fallbacks:**
- If Store locator is temporarily unavailable, the cart still accepts add/remove operations (core cart mutation doesn't depend on store geolocation), but checkout is blocked until Store locator responds, since Calculator can't run without it.

---

### 4.2 Store locator

**Purpose:** shared module — resolves a set of `store_id`s to their geolocations and bundles them for whichever caller needs them (Cart, for grouped display; Delivery, for routing).

**How it works:**
- Given a list of store IDs, returns `{store_id, lat, lng, name}` for each.
- This is a pure lookup against the store table — no external mapping API call at this stage. Route math happens downstream in Calculator.
- Because it's shared, a change in a store's registered address is picked up by both the cart display and the delivery route the next time either is computed — there's no separate cache to invalidate in two places.

**Fallbacks:**
- If a store_id can't be resolved (e.g. store deactivated after being added to cart), that store is flagged the same way a stockout is flagged (§4.7) — the item is pulled from the order and the customer is notified before the route is calculated at all.

---

### 4.3 Calculator

**Purpose:** route optimization. Given all store stops for an order plus the customer's delivery address, determines stop order and total distance/time for the trip.

**How it works:**
- Input: list of `{lat, lng}` stops (all stores in the order) + customer's delivery address.
- Output: an ordered `route_stops` array (which store first, second, etc., then customer last) and total route distance/duration.
- The **first stop in the optimized route determines the starting point** used by Rider assignment — riders are matched by proximity to whichever store the Calculator puts first, not necessarily the first store the customer added to their cart.
- Re-runs in full whenever the store set changes — most notably on a stockout (§4.7). This is a deliberate design decision: a removed store can change which store is now first in the route, which changes which rider should be assigned.

**Fallbacks:**
- If Calculator can't produce a route (e.g. an unroutable address), checkout is blocked with a clear error rather than falling back to first-in-cart order — a wrong stop order silently degrades the whole trip's cost and time, so this fails loud, not soft.

---

### 4.4 Price comparison

**Purpose:** given the optimized route from Calculator, determines the cheapest viable delivery fee/option for that specific trip.

**How it works:**
- Consumes the route's total distance/duration and stop count from Calculator.
- Produces a single delivery fee — never a per-store fee. This fee is what the customer sees as "Delivery: $X" at checkout, covering the entire multi-stop trip.
- Rider payout and platform commission are both derived from this one fee downstream (§4.7 Commission ledger).

**Fallbacks:**
- If pricing data is momentarily unavailable, checkout blocks rather than guessing a fee — an incorrect delivery fee is a financial commitment made to the customer, not just a UI number.

---

### 4.5 Rider assignment

**Purpose:** finds and assigns a delivery rider for the optimized route.

**How it works:**
- Filters available riders by proximity to the **first stop** in Calculator's optimized route (not the customer, not an arbitrary store).
- Sends the ride offer to the nearest eligible rider; on decline or timeout, offers to the next-nearest.
- On acceptance, the order transitions to "rider assigned" and Delivery.rider_id is set.

**Fallbacks:**
- If no rider accepts within a timeout window, the order is held in a "searching for rider" state and the customer is shown a wait-time notice rather than a failure — full failure-mode UX for "no riders available at all" is an open question (§7).

---

### 4.6 Progress tracker

**Purpose:** streams the rider's live delivery status to the customer.

**How it works:**
- Subscribes to rider location/status updates once a rider accepts.
- Beams status (e.g. "picked up from Store A," "en route," "arriving") to the customer-facing order tracking view.
- Statuses are keyed to the order, not to individual sub-orders — the customer sees one unified delivery status even though the rider is visiting multiple stores.

**Fallbacks:**
- If a status update is missed (e.g. rider's app briefly loses connection), the tracker holds the last known status rather than showing a broken/blank state, and flags the delivery as "awaiting update" internally for ops visibility.

---

### 4.7 Commission ledger

**Purpose:** records Hive's platform commission at settlement — append-only, auditable.

**How it works:**
- Triggered once an order is marked delivered/completed.
- Writes two ledger entries per order:
  1. **2% of the store's order revenue** (the sub-order subtotal, per store, before any store-side costs — Hive has no visibility into a store's cost of goods, so commission is calculated on revenue, not profit).
  2. **2% of the rider's delivery fee** (from the single aggregate fee produced by Price comparison).
- Entries are never edited or deleted; corrections are made by inserting a new offsetting entry, preserving a full audit trail.

**Fallbacks:**
- If settlement is triggered twice for the same order (e.g. a retried webhook), the ledger write is idempotent per `order_id` — a duplicate settlement event does not produce a duplicate commission entry.

---

### 4.8 Stockout / exception handling

**Purpose:** handles the case where an item becomes unavailable between being added to the cart and checkout completing.

**How it works, step by step:**
1. **Availability is a live binary flag** (in-stock / out-of-stock), not a quantity count — Hive does not track how many units a store has left, only whether the store currently reports the item as available.
2. If an item is flagged out-of-stock at checkout, it is **not silently removed** — it's marked inline in the cart as unavailable, and the customer sees this before anything is recalculated.
3. **The vendor is alerted through their own in-app tracking system** — Hive's role here is to trigger the recompute, not to separately notify Hive's internal technical team about this specific event (technical alerts are reserved for actual system errors, not routine stockouts).
4. **Full recompute, top to bottom:** line items → subtotal → **Calculator re-runs full route optimization** (since dropping a store can change which store is now first in the route) → Price comparison re-evaluates the fee for the new route → Rider assignment re-evaluates if a rider hasn't been locked in yet.
5. If removing the item empties that store's sub-order entirely, the customer is told that store is dropping out of the delivery — this is the one place multi-store is allowed to surface to the customer, because it directly affects what they're getting and when.
6. The customer is shown a before/after total so the price change isn't a surprise.

**Known accepted risk:** because availability is binary and not quantity-based, two customers can simultaneously "successfully" add the last unit of an item to their carts. Overselling is resolved at the store's own fulfillment system, which is expected to reject/flag the sale — Hive's cart layer does not attempt to prevent this race at the cart level (v1 scope decision, see Decision Log #5 below).

---

## 5. Decision log

| # | Decision | Alternatives considered | Resolution |
|---|---|---|---|
| 1 | Cart is a monolith module, not a microservice | Standalone service | Rejected — confirmed monolith, in-process calls |
| 2 | Store locator is shared logic used by both Cart and Delivery | Cart-only, one-way handoff to delivery | Accepted |
| 3 | One Order, N Sub-orders (one per store) | Fully separate orders per store | Accepted |
| 4 | Delivery fee is one aggregate total for the whole multi-stop route | Per-store delivery fees shown separately | Accepted |
| 5 | Availability is a live binary flag, not quantity tracking | Full inventory sync with Hive | Accepted; overselling risk pushed to the store's own system |
| 6 | Commission = 2% of store's order **revenue** + 2% of rider's delivery fee | 2% of store profit | Revenue confirmed — avoids needing COGS visibility from stores |
| 7 | Commission ledger is append-only, isolated from cart/payment logic | Inline balance deduction | Accepted |
| 8 | Stockout triggers full route re-optimization via Calculator | Keep existing stop order, just remove the stop and reprice | Accepted |
| 9 | Stockout alerts route to the vendor's own in-app tracking | Alert Hive's internal technical team | Accepted — Hive triggers recompute, vendor handles their own notification |
| 10 | Multi-store stays invisible to the customer except when a store is dropped entirely | Always hidden / always shown | Accepted, narrow exception only |

---

## 6. Glossary

| Term | Meaning |
|---|---|
| Order | The single customer-facing purchase; one grand total, one delivery |
| Sub-order | A store's slice of an order; store only sees its own sub-order |
| Route stops | Ordered list of pickup locations + final customer address, as produced by Calculator |
| Starting point | The first stop in the optimized route — determines which rider gets matched |
| Settlement | The point at which an order is marked delivered and commission is recorded |

---

## 7. Open questions / future work

These were explicitly deferred during design review, not forgotten:

1. **No cap on stores per cart** — is there a practical limit before route optimization or rider logistics degrade? Needs a decision once real usage data exists.
2. **No-rider-available failure mode** — what happens if no rider accepts after extended retries? Needs an explicit timeout + customer-facing resolution path (refund, reschedule, escalation).
3. **True distributed-transaction consistency was explicitly rejected as out of scope for v1** — the saga-style compensating-action approach (flag → recompute → re-route) is considered sufficient for now; this should be revisited if partial-failure rates in production turn out to be higher than expected.
4. **Store-side inventory race (two customers, last unit)** — accepted as a v1 risk. Worth revisiting if it generates meaningful order-cancellation volume.
5. **Rider payout mechanics** — this document covers Hive's 2% cut of the rider's fee, but not the full rider payout/incentive structure, which is out of scope here.
