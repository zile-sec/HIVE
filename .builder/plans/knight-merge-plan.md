# Knight: Replace Dummy Data with Real Products & Stores

## Current State
The marketplace and dashboard pages are **already querying Supabase** for real data:
- `Marketplace.tsx` fetches from `hive_catalogue` (filtered by `is_active = true`)
- `DashboardHomeSection.tsx` fetches from both `hive_catalogue` and `sme_stores`
- Products are joined with store data via relationships
- **The database is currently empty** — no real products or vendor test data exists yet

## Solution
Create and execute a seeding script that populates the database with realistic test products. The marketplace already queries correctly; it just needs data to display.

**Key Requirements:**
1. Products tied to **existing vendor accounts** (via `sme_id`)
2. All products marked `is_active = true`
3. Realistic product names, prices, categories
4. Mixed product types (products and services)
5. Some products with images, some without (to test fallback emoji)
6. Price variation including old_price for discount display
7. Personalization logic: Products should appear based on customer preferences

## Implementation Plan

### Phase 1: Create Seeding Script
Create `scripts/seed_marketplace_products.ts` that:
1. Queries existing `sme_stores` to get real vendor IDs
2. Inserts diverse products into `hive_catalogue`:
   - **Categories:** Electronics, Clothing, Food, Services, Beauty
   - **Price Range:** ZMW 50 - ZMW 5,000
   - **Includes:** stock_count, fulfillment_type, old_price (for discounts), item_type
3. Links each product to a vendor via `sme_id`
4. Sets `is_active = true` for all seeded products
5. Runs once and reports success/failure

**Sample Product Data:**
- Electronics: "Wireless Headphones" (ZMW 299), "USB-C Cable" (ZMW 45), "Laptop Stand" (ZMW 150)
- Clothing: "Cotton T-Shirt" (ZMW 120), "Denim Jeans" (ZMW 350), "Leather Jacket" (ZMW 1,200)
- Food: "Freshly Baked Bread" (ZMW 25), "Organic Coffee Beans" (ZMW 180), "Fruit Basket" (ZMW 80)
- Services: "Web Design" (ZMW 2,000), "Photography Session" (ZMW 500), "Personal Training" (ZMW 100/month)

### Phase 2: Enhance Marketplace Queries (Personalization)
Update `Marketplace.tsx` to filter products based on customer preferences:
1. Fetch customer's `preferences` from profile
2. Filter `hive_catalogue` to show products in preferred categories
3. Fallback to all products if no preferences set
4. Show most recent/popular products first

### Phase 3: Verify Visual Display
- [ ] Run the seeding script against development database
- [ ] View marketplace as customer and verify products display
- [ ] Check store names, images, prices, discounts render correctly
- [ ] Verify "Recent Orders" on retailer dashboard is empty (no purchases yet)

### Phase 4: Test Vendor Perspective
- [ ] Login as vendor and verify seeded products appear in their products list
- [ ] Confirm `sme_id` is correctly showing filtered products

## Key Files to Modify
- **`scripts/seed_marketplace_products.ts`** (new) — Seeding script that populates database with test products
- `src/pages/customer/Marketplace.tsx` — Already queries correctly; may add personalization filtering
- `src/components/DashboardHomeSection.tsx` — Already queries correctly; no changes needed

## Personalization Logic
Products shown to customers will be filtered by their preferences:
1. If customer has preferences set → show products in those categories
2. If no preferences → show all available products (first 30)
3. Categories derived from `profile.preferences` array (filter out philosophy prefs)
4. Trending calculated by rating, Hot Deals by price discounts

## Expected Outcome
- Marketplace displays real products with vendor store names
- Product cards show realistic names (e.g., "Wireless Headphones" from "Fresh Market Co.")
- Personalized discovery based on customer interests
- No more hardcoded "JBL Flip 6" — all data from Supabase
- Vendor studio reflects seeded products in their inventory
