# HIVE Architecture Documentation

**Generated:** 2026-12-14  
**Repository:** https://github.com/zile-sec/HIVE  
**Cloned to:** /home/shux_187/Documents/N-inventory

---

## Overview

HIVE is a **multi-sided marketplace platform** built for the Zambian market (currency: ZMW). It connects **customers** (buyers), **SME vendors** (store owners), **wholesalers**, and **gig workers** (riders/runners) in a unified ecosystem supporting:

- **Physical product delivery** (multi-store cart → single delivery fee → rider dispatch)
- **Service bookings** (appointments, mobile services)
- **Wholesale/reseller** operations
- **Escrow-secured payments** with 4-digit OTP handoff verification
- **Real-time messaging** between all parties tied to orders
- **Live order tracking** with Mapbox/MapLibre GL integration

### Key Characteristics

| Aspect | Detail |
|--------|--------|
| **Frontend** | React 18 + TypeScript + Vite + Tailwind CSS + shadcn/ui (Radix primitives) |
| **Backend** | Supabase (PostgreSQL + Auth + Realtime + Edge Functions) |
| **State Management** | TanStack Query (React Query) for server state; localStorage for guest cart |
| **Routing** | React Router v6 with role-based route protection |
| **Maps** | Mapbox GL / MapLibre GL + react-map-gl |
| **Auth** | Supabase Auth (email/phone + metadata roles) |
| **Currency** | ZMW (Zambian Kwacha) |
| **Deployment** | Vercel (configured via `vercel.json`) |

### User Roles & Permissions

| Role | Route Prefix | Capabilities |
|------|-------------|--------------|
| `customer` | `/customer-dash` | Browse stores, place orders, track deliveries, message vendors |
| `vendor` | `/retailer-studio`, `/studio` | Manage storefront, products, orders, marketing, analytics, wallet |
| `wholesaler` | `/warehouse` | Bulk inventory, wholesale orders |
| `gig_worker` | `/gig-radar`, `/rider/*` | View/claim orders, navigate, verify OTP, wallet |
| `admin` | `/admin/*` | Commission dashboard |
| `guest` (unauth) | `/store/:key`, `/track/:id` | Browse, checkout, track via token |

---

## Structure

### Directory Layout

```
/home/shux_187/Documents/N-inventory
├── public/                    # Static assets
├── src/
│   ├── main.tsx               # App entry point (React 18 createRoot)
│   ├── App.tsx                # Root: providers, router, auth, error boundary
│   ├── App.css                # Global styles
│   ├── vite-env.d.ts          # Vite type declarations
│   ├── index.css              # Tailwind imports + global CSS
│   ├── styles/                # Theme CSS (luxury, reduced-motion)
│   ├── assets/                # Logos, images
│   ├── components/
│   │   ├── ui/                # shadcn/ui primitives (50+ components)
│   │   ├── Map/               # Mapbox/MapLibre components
│   │   ├── messaging/         # Chat, attachments, diagnostics
│   │   ├── storefront/        # Storefront builder, product cards, hero
│   │   ├── category/          # Category page sections
│   │   ├── gig-radar/         # Gig worker UI (bounties, HUD, sidebar)
│   │   ├── modals/            # Auth gate, GPS, OTP modals
│   │   ├── ProtectedRoute.tsx # Role-based route guard
│   │   ├── RoleVerificationWrapper.tsx # Syncs auth metadata ↔ profile role
│   │   ├── CartDrawer.tsx     # Multi-store cart + checkout
│   │   ├── Header.tsx         # Global header/nav
│   │   └── HoneycombBackground.tsx # Animated background
│   ├── pages/
│   │   ├── Index.tsx          # Landing page
│   │   ├── Login/Signup/ResetPassword.tsx
│   │   ├── StorePage_v2.tsx   # Public storefront (slug or ID)
│   │   ├── CategoryPage.tsx   # Category browse
│   │   ├── CustomerDashboard.tsx # Customer home
│   │   ├── customer/          # MyOrders, GuestOrderLedger, Wallet, Messages
│   │   ├── studio/            # Vendor dashboard (Products, Orders, Analytics, etc.)
│   │   ├── gig/               # RiderDashboard, RiderWallet
│   │   ├── admin/             # CommissionDashboard
│   │   ├── OrderTracking.tsx  # Live map tracking (guest + auth)
│   │   ├── GigRadar.tsx       # Gig worker order claiming + navigation
│   │   ├── Warehouse.tsx      # Wholesaler dashboard
│   │   └── Messages.tsx       # Unified messaging
│   ├── hooks/
│   │   ├── useAuth.tsx        # Auth context + profile + store resolution
│   │   ├── useUnifiedCart.ts  # Multi-store cart (localStorage + cross-tab sync)
│   │   ├── useAuth.ts         # Auth provider
│   │   ├── useRoleVerification.ts # Sync profile.role with auth metadata
│   │   ├── gig-radar/         # Routing, clustering, simulation hooks
│   │   └── *.tsx              # Feature hooks (cart, location, messaging, etc.)
│   ├── lib/
│   │   ├── pricingEngine.ts   # Single delivery fee calc (multi-stop)
│   │   ├── routeCalculator.ts # OSRM/Mapbox route computation
│   │   ├── storeLocator.ts    # Store geolocation + distance
│   │   ├── geocoding.ts       # Address ↔ lat/lng
│   │   ├── promoEngine.ts     # Campaigns, discounts, squad purchasing
│   │   ├── whatsapp.ts        # WhatsApp deep links
│   │   ├── supabaseHealthCheck.ts # Startup health checks
│   │   ├── systemStatusCheck.ts   # Dev console diagnostics
│   │   ├── messaging-invariants.ts # 7 messaging invariants enforcement
│   │   ├── systemMessaging.ts     # System bot conversation management
│   │   ├── globalErrorHandler.ts  # Window error handlers
│   │   ├── ensureStore.ts         # Vendor store resolution
│   │   └── *.ts                   # Utilities (slug, tokens, escrow calc, etc.)
│   ├── services/
│   │   └── mapboxRoutingService.ts # Mapbox Directions API wrapper
│   ├── utils/
│   │   ├── gigStatusManager.ts    # Legacy status machine (pending→assigned→...)
│   │   ├── routeOptimization*.ts  # TSP/route optimization
│   │   ├── guestOrderLinkage.ts   # Guest → auth order linking
│   │   └── *.ts                   # Haversine, error utils, geolocation debug
│   ├── integrations/supabase/
│   │   ├── client.ts          # Supabase client (45s timeout, error logging)
│   │   ├── types.ts           # Generated Database types (2000+ lines)
│   │   ├── messaging-types.ts # Messaging-specific types
│   │   └── errorHandler.ts    # Supabase error normalization
│   └── test/                  # Vitest setup + example test
├── docs/                      # Extensive documentation (20+ files)
│   ├── START_HERE.md          # Implementation entry point
│   ├── EXECUTIVE_SUMMARY.md   # 3-problem overview + solution
│   ├── CHECKOUT_SECURITY_ARCHITECTURE.md # Full technical design
│   ├── IMPLEMENTATION_STEPS.md # Line-by-line code changes
│   ├── QUICK_START_GUIDE.md   # 90-min execution guide
│   ├── CODE_SNIPPETS.md       # Copy-paste blocks
│   ├── VULNERABILITY_ANALYSIS.md # Risk assessment
│   ├── HIVE_LEDGER_DESIGN_SPECS.md # UI design system
│   ├── HIVE_LEDGER_IMPLEMENTATION.md # Ledger feature docs
│   ├── MESSAGING_INVARIANTS_IMPLEMENTATION.md # 7 invariants
│   ├── migrations/            # 25+ SQL migration files
│   └── edge-functions/        # Supabase Edge Functions (notify-new-order)
├── supabase/                  # Supabase config (local dev)
├── scripts/                   # Seed scripts, DB inspection
├── package.json               # Dependencies (see Dependencies section)
├── vite.config.ts             # Vite + SWC + path aliases
├── tsconfig.json              # TypeScript config (strict)
├── tailwind.config.ts         # Tailwind + shadcn/ui theme
├── vercel.json                # Vercel deployment config
└── README.md                  # Placeholder
```

### Module Responsibilities

| Module | Responsibility |
|--------|----------------|
| `App.tsx` | Providers (QueryClient, Auth, Tooltip, Toaster), Router, ErrorBoundary, RoleVerification |
| `useAuth.tsx` | Auth context: user, session, profile, currentStore; session resolution with retry/timeout |
| `ProtectedRoute.tsx` | Route guard with `allowedRoles`, `allowGuests`, `allowGuestTokens` |
| `CartDrawer.tsx` | Multi-store checkout → `secure_place_order` RPC → localStorage token capture |
| `useUnifiedCart.ts` | Cart state (localStorage for guests, cross-tab sync, grouped by store) |
| `StorePage_v2.tsx` | Public storefront: products, services, categories, cart integration |
| `GigRadar.tsx` | Gig worker map: order clustering, batch routing, navigation, claim flow |
| `OrderTracking.tsx` | Live tracking (map + courier realtime + Mapbox routing) |
| `MyOrders.tsx` | Customer ledger: auth + guest orders, OTP vault, status stepper |
| `studio/Orders.tsx` | Vendor order management: status transitions (processing → in_transit → delivered) |
| `systemMessaging.ts` | System bot conversations (order receipts, notifications) |
| `messaging-invariants.ts` | Enforces 7 invariants (1 conv/order, no parallel systems, etc.) |
| `pricingEngine.ts` | Single delivery fee: base + per-store + per-km + per-min (min/max bounds) |
| `mapboxRoutingService.ts` | Mapbox Directions API wrapper for ETA/route geometry |

---

## Data Flow

### 1. Order Placement (Guest + Authenticated)

```
User adds items → CartDrawer (localStorage) → Checkout
       ↓
CartDrawer.validate() → resolveCustomerActor() (auth: profile→actor; guest: get_or_create_guest_actor RPC)
       ↓
geocodeAddress() → RouteCalculator.getMultiStoreRoute() → pricingEngine.calculateDeliveryFee()
       ↓
supabase.rpc("secure_place_order", {...})  // Atomic: price check + stock + insert + OTP + tracking_token
       ↓
Returns: { order_id, total_to_pay, otp_code, tracking_token, status: "success" }
       ↓
localStorage.setItem("hive_guest_order_session", { order_id, tracking_token })
       ↓
navigate(`/track-order/${order_id}?token=${tracking_token}`)
```

**Key RPC:** `secure_place_order` (SECURITY DEFINER) — validates item, checks stock, calculates total, generates 4-digit OTP + UUID tracking_token, inserts order atomically.

### 2. Guest Order Tracking

```
GET /track/:order_id?token=xxx
       ↓
OrderTracking.tsx → supabase.rpc("get_secure_guest_order", { p_order_id, p_tracking_token })
       ↓
RPC validates: orders.buyer_id IS NULL AND orders.tracking_token = p_tracking_token
       ↓
Returns limited fields (hides OTP until delivered)
       ↓
UI renders: status, address, courier location (realtime), Mapbox route
```

**RLS Policy:** `guest_no_direct_select` blocks anon SELECT; only RPC access allowed.

### 3. Gig Worker Order Claiming

```
GigRadar: fetchAndClusterOrders(user_location) → supabase.from("orders").select().eq("status", "processing")
       ↓
UI shows clustered batches → Rider taps "Claim"
       ↓
supabase.from("orders").update({ status: "assigned", rider_id: auth.uid() }).eq("id", orderId).eq("status", "processing")
       ↓
RLS Policy `gig_workers_can_claim_orders` enforces: status='processing' AND rider_id IS NULL → status='assigned'
```

### 4. State Machine (New: Checkout Security Architecture)

```
pending_payment  ← Order placed (guest or auth)
    ↓ (Escrow webhook confirms payment)
paid
    ↓ (SME accepts in studio/Orders.tsx)
processing      ← Gig workers can NOW see & claim
    ↓ (Rider claims)
assigned
    ↓ (Rider starts navigation → pickup)
in_transit
    ↓ (Rider verifies 4-digit OTP at dropoff)
delivered       ← Escrow unlocks funds
```

**Legacy** `gigStatusManager.ts` uses old states (`pending` → `assigned` → `en_route_to_pickup` → `at_pickup` → `in_transit` → `delivered`). **Must be migrated** to new machine.

### 5. Messaging Flow (7 Invariants Enforced)

```
Order created → DB trigger creates 1 conversation (context_order_id = order.id)
       ↓
conversation_id persisted on order row (orders.conversation_id)
       ↓
All messages: INSERT INTO messages (conversation_id, sender_id, content, message_type)
       ↓
Frontend fetch: SELECT * FROM messages WHERE conversation_id = <stored_id>
       ↓
Realtime: supabase.channel.on("postgres_changes", { table: "messages", filter: "conversation_id=eq.xxx" })
```

**Invariants (enforced by `messaging-invariants.ts` + DB triggers):**
1. Single conversation per order (UNIQUE constraint + trigger)
2. No new conversations during messaging (lookup only by order_id)
3. Every message requires valid conversation_id (NOT NULL + trigger validation)
4. Frontend queries ONLY by stored conversation_id
5. No parallel systems (chatrooms, chat_messages removed)
6. Strict flow: order → conversation → message → UI fetch
7. Debug logging at each stage

### 6. Vendor Order Management

```
studio/Orders.tsx → supabase.from("orders").select().eq("sme_id", store.id)
       ↓
SME sees orders with status "processing"
       ↓
SME clicks "Ship" → supabase.update({ status: "in_transit" }).eq("id", orderId)
       ↓
RLS Policy `sme_owner_can_update_store_orders` enforces store ownership
```

---

## Dependencies

### Runtime Dependencies (package.json)

| Category | Packages |
|----------|----------|
| **Core** | `react@18.3.1`, `react-dom@18.3.1`, `react-router-dom@6.30.1` |
| **State/Data** | `@tanstack/react-query@5.83.0`, `@tanstack/query-core@5.83.0` |
| **Auth/Backend** | `@supabase/supabase-js@2.103.0` |
| **UI Primitives** | `@radix-ui/*` (50+ components: accordion, dialog, dropdown-menu, select, toast, tooltip, etc.) |
| **Styling** | `tailwindcss@3.4.17`, `tailwindcss-animate@1.0.7`, `class-variance-authority@0.7.1`, `clsx@2.1.1`, `tailwind-merge@2.6.0` |
| **Forms** | `react-hook-form@7.61.1`, `@hookform/resolvers@3.10.0`, `zod@3.25.76` |
| **Maps** | `mapbox-gl@3.23.1`, `maplibre-gl@5.24.0`, `react-map-gl@7.1.7` |
| **Animation** | `framer-motion@12.38.0`, `embla-carousel-react@8.6.0` |
| **Charts** | `recharts@2.15.4` |
| **Date/Time** | `date-fns@3.6.0`, `react-day-picker@8.10.1` |
| **Utils** | `lucide-react@0.462.0`, `cmdk@1.1.1`, `sonner@1.7.4`, `vaul@0.9.9`, `html-to-image@1.11.13`, `input-otp@1.4.2` |
| **Builder.io** | `@builder.io/react@9.4.0`, `@builder.io/sdk@6.3.0`, `@builder.io/dev-tools@1.72.12` |

### Dev Dependencies

| Category | Packages |
|----------|----------|
| **Build** | `vite@8.1.0`, `@vitejs/plugin-react-swc@3.11.0`, `typescript@5.8.3` |
| **Lint/Format** | `eslint@9.32.0`, `typescript-eslint@8.38.0`, `eslint-plugin-react-hooks@5.2.0`, `eslint-plugin-react-refresh@0.4.20` |
| **Test** | `vitest@3.2.4`, `jsdom@20.0.3`, `@testing-library/react@16.0.0`, `@testing-library/jest-dom@6.6.0` |
| **CSS** | `postcss@8.5.6`, `autoprefixer@10.4.21`, `@tailwindcss/typography@0.5.16` |
| **Types** | `@types/node@22.16.5`, `@types/react@18.3.23`, `@types/react-dom@18.3.7` |
| **Other** | `lovable-tagger@1.1.13` (dev component tagging), `globals@15.15.0` |

### Lockfiles Present

- `package-lock.json` (npm)
- `pnpm-lock.yaml` (pnpm)
- `bun.lock` + `bun.lockb` (bun)

### External Services

| Service | Purpose | Integration |
|---------|---------|-------------|
| **Supabase** | Auth, Database, Realtime, Edge Functions, Storage | `@supabase/supabase-js` client |
| **Mapbox** | Directions API, Map tiles | `mapboxRoutingService.ts` + Mapbox GL |
| **MapLibre** | Open-source map renderer alternative | `maplibre-gl` + `react-map-gl` |
| **Resend** | Transactional emails (order notifications) | Edge Function `notify-new-order` |
| **WhatsApp** | Deep links for customer-vendor chat | `lib/whatsapp.ts` |
| **OSRM** | Open-source routing (fallback) | `routeOptimizationV2.ts` |
| **Vercel** | Hosting + Edge Functions | `vercel.json` |

---

## Configuration

### Environment Variables (from `vite.config.ts` + `client.ts` + docs)

| Variable | Source | Required | Description |
|----------|--------|----------|-------------|
| `VITE_SUPABASE_URL` | `.env` / Vercel | Yes | `https://cnaajzmbkisybwnjeiie.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | `.env` / Vercel | Yes | Publishable anon key (JWT) |
| `VITE_MAPBOX_TOKEN` | `.env` / Vercel | Yes | Mapbox public token for GL JS |
| `VITE_ORDER_WEBHOOK_URL` | `.env` / Vercel | Optional | Webhook for order events |
| `RESEND_API_KEY` | Supabase Edge Function secrets | For emails | Resend API key |
| `ORDER_WEBHOOK_SECRET` | Supabase Edge Function secrets | For webhook auth | Shared secret for `notify-new-order` |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase Edge Function secrets | For Edge Functions | Service role key (admin) |

**Note:** Supabase URL and anon key are **hardcoded** in `src/integrations/supabase/client.ts` (lines 5-6). This is a security risk for production — should use `import.meta.env.VITE_*` instead.

### TypeScript Configuration

- `tsconfig.json`: Root, references `tsconfig.app.json` + `tsconfig.node.json`
- `tsconfig.app.json`: React app (strict, ES2020, DOM, JSX preserve)
- `tsconfig.node.json`: Node scripts (ESNext, CommonJS)
- Path alias: `"@": "./src"` (configured in `vite.config.ts` + `tsconfig.app.json`)

### Tailwind Configuration

- `tailwind.config.ts`: shadcn/ui compatible, CSS variables for theming
- Dark mode: `class` strategy
- Custom colors: `hive-gold`, `hive-navy`, `hive-ivory` (per design specs)
- Plugins: `tailwindcss-animate`, `@tailwindcss/typography`

### Vercel Configuration (`vercel.json`)

```json
{
  "buildCommand": "npm run build",
  "outputDirectory": "dist",
  "framework": "vite",
  "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }]
}
```

---

## Build and Deploy

### Build Commands

| Command | Description |
|---------|-------------|
| `npm run dev` | Vite dev server (port 8080, host ::) |
| `npm run build` | Production build → `dist/` |
| `npm run build:dev` | Development mode build |
| `npm run lint` | ESLint on all files |
| `npm run preview` | Preview production build |
| `npm run test` | Vitest run (jsdom) |
| `npm run test:watch` | Vitest watch mode |

### Build Output

- **Target:** `dist/` (SPA, client-side routing)
- **Entry:** `index.html` → `src/main.tsx` → `src/App.tsx`
- **Code splitting:** Automatic via Vite (React Router lazy loading not configured)
- **Assets:** Hashed filenames, `public/` copied as-is

### Deployment

- **Platform:** Vercel (configured via `vercel.json`)
- **SPA Fallback:** Rewrite all routes to `index.html`
- **Environment Variables:** Must be set in Vercel dashboard (Supabase URL, keys, Mapbox token)
- **Edge Functions:** Deployed separately in Supabase dashboard (not via Vercel)

### Database Migrations

Located in `docs/migrations/` (25+ files, named `YYYY-MM-DD_description.sql`):

| Migration | Purpose |
|-----------|---------|
| `2026-05-20_checkout_security_upgrade.sql` | Add `tracking_token`, 9 new RLS policies, `get_secure_guest_order` RPC |
| `2026-05-22_secure_place_order_rpc.sql` | `secure_place_order` RPC (atomic checkout) |
| `2026-06-05_enforce_messaging_invariants.sql` | `orders.conversation_id`, triggers, UNIQUE constraints |
| `2026-06-05_update_secure_place_order_rpc_with_conversation.sql` | Link RPC to conversation creation |
| `2026-04-18_order_notifications.sql` | `sme_notifications` table + webhook for Edge Function |
| ... | Schema evolution (RLS fixes, column adds, cache refreshes) |

**Apply via:** Supabase SQL Editor or `supabase db push` (if using local Supabase).

---

## Open Questions

| # | Question | Why Unclear | Files/Context |
|---|----------|-------------|---------------|
| 1 | **Hardcoded Supabase credentials** in `client.ts` — are these production keys? | URL and anon key are committed in source. Should use env vars. | `src/integrations/supabase/client.ts:5-6` |
| 2 | **State machine migration status** — has `gigStatusManager.ts` been updated to new states (`pending_payment` → `paid` → `processing`...)? | Old states still in code; docs say "must be rewritten". | `src/utils/gigStatusManager.ts`, `docs/CHECKOUT_SECURITY_ARCHITECTURE.md:41` |
| 3 | **Authentication provider** — email/password only? Phone OTP? Social? | `useAuth.tsx` uses `supabase.auth` but no provider config visible. | `src/hooks/useAuth.tsx` |
| 4 | **Edge Function deployment** — are `notify-new-order` and webhooks deployed? | Docs describe deployment steps but no CI/CD for Edge Functions. | `docs/edge-functions/notify-new-order/` |
| 5 | **Payment/escrow integration** — how does "Escrow webhook confirms payment" work? | `secure_place_order` returns `total_to_pay` but payment flow not in codebase. | `docs/HIVE_LEDGER_IMPLEMENTATION.md:114` |
| 6 | **Test coverage** — only `example.test.ts` exists. What's the testing strategy? | `vitest.config.ts` configured but minimal tests. | `src/test/` |
| 7 | **Builder.io integration** — is this active? | `@builder.io/*` dependencies + `lovable-tagger` suggest visual editing. | `package.json`, `vite.config.ts:18` |
| 8 | **Database schema version** — which migration is the "current" baseline? | 25+ migration files; no `supabase/migrations/` folder for local dev. | `docs/migrations/` |
| 9 | **Real-time subscription scaling** — any connection pooling or limits? | `GigRadar` + `OrderTracking` + `Messages` all open Realtime channels. | `src/pages/GigRadar.tsx`, `src/pages/OrderTracking.tsx` |
| 10 | **Mapbox vs MapLibre** — both imported. Which is primary? | `mapbox-gl` + `maplibre-gl` + `react-map-gl` all in deps. | `package.json`, `src/services/mapboxRoutingService.ts` |
| 11 | **Multi-store delivery fee** — `pricingEngine` computes single fee, but how is rider payout split? | `escrowPayoutCalculator.ts` exists but not traced. | `src/lib/pricingEngine.ts`, `src/lib/escrowPayoutCalculator.ts` |
| 12 | **Guest cart persistence** — `useUnifiedCart` uses localStorage for both guest and auth. Is there a Supabase cart for auth users? | Comment says "Authenticated: load from Supabase (future enhancement)". | `src/hooks/useUnifiedCart.ts:74-80` |
| 13 | **Error boundary coverage** — only root `ErrorBoundary` in `App.tsx`. Any per-route boundaries? | No other boundaries found. | `src/App.tsx:117-149` |
| 14 | **Internationalization** — only ZMW/Zambia? Any i18n setup? | Currency hardcoded as ZMW, phone validation Zambian-only. | `src/lib/pricingEngine.ts`, `src/components/CartDrawer.tsx:29` |
| 15 | **CI/CD pipeline** — no GitHub Actions or similar found. How is deployment automated? | Only `vercel.json` for Vercel config. | Repository root |

---

## Critical Implementation Notes

### Security Considerations

1. **RLS Policies** — 9 policies on `orders` table (see migration `2026-05-20`). Key: guests **cannot** SELECT directly; must use `get_secure_guest_order` RPC.

2. **OTP Enforcement** — 4-digit limit in both keypad input and verification (`otp.length !== 4` → reject).

3. **Role Sync** — `useRoleVerification.ts` runs on app load, syncs `auth.user_metadata.role` → `profiles.role`. Uses global lock + debounce.

4. **Guest ↔ Auth Linking** — `guestOrderLinkage.ts` + `guestConversationLinkage.ts` link guest orders/messages to authenticated account on signup/login.

### Performance Considerations

- **TanStack Query** for server state caching (5min staleTime default)
- **localStorage cart** for instant guest UX (cross-tab sync via `CustomEvent`)
- **Mapbox routing** cached per session in `GigRadar`
- **Order clustering** in `useOrderClustering` reduces map markers
- **Realtime channels** cleaned up on unmount (see `useEffect` returns)

### Known Technical Debt

1. **Dual state machines** — `gigStatusManager.ts` (old) vs new architecture docs
2. **Hardcoded Supabase credentials** in client
3. **No automated migration runner** — manual SQL Editor execution
4. **Minimal test coverage** — only example test
5. **Builder.io tags** in production code (`lovable-tagger` in dev only)
6. **TypeScript `any` usage** in Supabase queries (generated types not fully leveraged)

---

## Quick Reference: Key Files to Modify

| Feature | Primary Files |
|---------|---------------|
| **Checkout flow** | `src/components/CartDrawer.tsx`, `src/hooks/useUnifiedCart.ts` |
| **Guest tracking** | `src/pages/OrderTracking.tsx`, `docs/migrations/2026-05-20_checkout_security_upgrade.sql` |
| **Gig worker radar** | `src/pages/GigRadar.tsx`, `src/hooks/gig-radar/` |
| **Vendor orders** | `src/pages/studio/Orders.tsx` |
| **Customer ledger** | `src/pages/customer/MyOrders.tsx` |
| **Messaging** | `src/pages/Messages.tsx`, `src/lib/systemMessaging.ts`, `src/lib/messaging-invariants.ts` |
| **Auth/roles** | `src/hooks/useAuth.tsx`, `src/hooks/useRoleVerification.ts`, `src/components/ProtectedRoute.tsx` |
| **Pricing/delivery** | `src/lib/pricingEngine.ts`, `src/lib/routeCalculator.ts` |
| **Database schema** | `docs/migrations/*.sql`, `src/integrations/supabase/types.ts` (regenerated) |

---

*Document generated from codebase analysis. All claims cited to specific file paths. Inferred items marked as such.*