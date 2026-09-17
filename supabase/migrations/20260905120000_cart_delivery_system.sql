-- =====================================================================
-- MIGRATION: Cart & Delivery System - Phase 1 Schema Foundation
-- Purpose: Add tables and columns for multi-store cart, delivery, rider, commission
-- =====================================================================

-- Enable earthdistance for geospatial queries (if not already enabled)
CREATE EXTENSION IF NOT EXISTS cube CASCADE;
CREATE EXTENSION IF NOT EXISTS earthdistance CASCADE;

-- =====================================================================
-- 1. STORE GEOLOCATION (for Store Locator + Calculator)
-- =====================================================================
ALTER TABLE public.sme_stores
ADD COLUMN IF NOT EXISTS lat numeric,
ADD COLUMN IF NOT EXISTS lng numeric;

-- GIST index for fast proximity queries (PostGIS)
CREATE INDEX IF NOT EXISTS idx_sme_stores_location
ON public.sme_stores USING gist (ll_to_earth(lat, lng))
WHERE lat IS NOT NULL AND lng IS NOT NULL;

-- =====================================================================
-- 2. ORDERS TABLE: Add order-level fields for multi-store support
-- =====================================================================
ALTER TABLE public.orders
ADD COLUMN IF NOT EXISTS grand_total numeric,
ADD COLUMN IF NOT EXISTS delivery_fee numeric,
ADD COLUMN IF NOT EXISTS parent_order_id bigint REFERENCES public.orders(id);

-- Index for finding sub-orders
CREATE INDEX IF NOT EXISTS idx_orders_parent_order_id
ON public.orders(parent_order_id);

-- =====================================================================
-- 3. SUB_ORDERS TABLE: Store-facing slice of an order
-- =====================================================================
CREATE TABLE IF NOT EXISTS public.sub_orders (
    id bigserial PRIMARY KEY,
    order_id bigint NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
    store_id bigint NOT NULL REFERENCES public.sme_stores(id),
    status text NOT NULL DEFAULT 'pending',
    subtotal numeric NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sub_orders_order_id ON public.sub_orders(order_id);
CREATE INDEX IF NOT EXISTS idx_sub_orders_store_id ON public.sub_orders(store_id);

-- RLS
ALTER TABLE public.sub_orders ENABLE ROW LEVEL SECURITY;

-- Store owners can see their sub-orders
DROP POLICY IF EXISTS "store_owner_can_view_sub_orders" ON public.sub_orders;
CREATE POLICY "store_owner_can_view_sub_orders"
ON public.sub_orders FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.sme_stores s
        WHERE s.id = sub_orders.store_id
        AND s.owner_user_id = auth.uid()
    )
);

-- Customers can see sub-orders belonging to their orders
DROP POLICY IF EXISTS "customer_can_view_own_sub_orders" ON public.sub_orders;
CREATE POLICY "customer_can_view_own_sub_orders"
ON public.sub_orders FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.orders o
        WHERE o.id = sub_orders.order_id
        AND o.buyer_id = auth.uid()
    )
);

-- Service role can insert/update (for RPCs)
DROP POLICY IF EXISTS "service_role_all_sub_orders" ON public.sub_orders;
CREATE POLICY "service_role_all_sub_orders"
ON public.sub_orders FOR ALL
TO service_role
USING (true) WITH CHECK (true);

-- =====================================================================
-- 4. DELIVERIES TABLE: Route + rider assignment
-- =====================================================================
CREATE TABLE IF NOT EXISTS public.deliveries (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id bigint NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
    rider_id uuid REFERENCES public.actors(id),
    route_stops jsonb NOT NULL DEFAULT '[]'::jsonb,
    status text NOT NULL DEFAULT 'searching_rider',
    assigned_at timestamptz,
    picked_up_at timestamptz,
    delivered_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_deliveries_order_id ON public.deliveries(order_id);
CREATE INDEX IF NOT EXISTS idx_deliveries_rider_id ON public.deliveries(rider_id);
CREATE INDEX IF NOT EXISTS idx_deliveries_status ON public.deliveries(status);

-- RLS
ALTER TABLE public.deliveries ENABLE ROW LEVEL SECURITY;

-- Customer can view delivery for their order
DROP POLICY IF EXISTS "customer_can_view_delivery" ON public.deliveries;
CREATE POLICY "customer_can_view_delivery"
ON public.deliveries FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.orders o
        WHERE o.id = deliveries.order_id
        AND o.buyer_id = auth.uid()
    )
);

-- Rider can view/update their deliveries
DROP POLICY IF EXISTS "rider_can_view_own_deliveries" ON public.deliveries;
CREATE POLICY "rider_can_view_own_deliveries"
ON public.deliveries FOR SELECT
TO authenticated
USING (
    deliveries.rider_id = auth.uid()
);

DROP POLICY IF EXISTS "rider_can_update_own_deliveries" ON public.deliveries;
CREATE POLICY "rider_can_update_own_deliveries"
ON public.deliveries FOR UPDATE
TO authenticated
USING (deliveries.rider_id = auth.uid())
WITH CHECK (deliveries.rider_id = auth.uid());

-- Service role full access
DROP POLICY IF EXISTS "service_role_all_deliveries" ON public.deliveries;
CREATE POLICY "service_role_all_deliveries"
ON public.deliveries FOR ALL
TO service_role
USING (true) WITH CHECK (true);

-- =====================================================================
-- 5. RIDER PROFILES: Extend actors with type='rider'
-- =====================================================================
CREATE TABLE IF NOT EXISTS public.rider_profiles (
    actor_id uuid PRIMARY KEY REFERENCES public.actors(id) ON DELETE CASCADE,
    current_lat numeric,
    current_lng numeric,
    is_available boolean NOT NULL DEFAULT true,
    vehicle_type text,
    rating numeric NOT NULL DEFAULT 5.0,
    last_location_update timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_rider_profiles_available
ON public.rider_profiles(is_available)
WHERE is_available = true;

CREATE INDEX IF NOT EXISTS idx_rider_profiles_location
ON public.rider_profiles USING gist (ll_to_earth(current_lat, current_lng))
WHERE current_lat IS NOT NULL AND current_lng IS NOT NULL;

-- RLS
ALTER TABLE public.rider_profiles ENABLE ROW LEVEL SECURITY;

-- Riders can view/update their own profile
DROP POLICY IF EXISTS "rider_can_view_own_profile" ON public.rider_profiles;
CREATE POLICY "rider_can_view_own_profile"
ON public.rider_profiles FOR SELECT
TO authenticated
USING (actor_id = auth.uid());

DROP POLICY IF EXISTS "rider_can_update_own_profile" ON public.rider_profiles;
CREATE POLICY "rider_can_update_own_profile"
ON public.rider_profiles FOR UPDATE
TO authenticated
USING (actor_id = auth.uid())
WITH CHECK (actor_id = auth.uid());

-- Service role for assignment logic
DROP POLICY IF EXISTS "service_role_all_rider_profiles" ON public.rider_profiles;
CREATE POLICY "service_role_all_rider_profiles"
ON public.rider_profiles FOR ALL
TO service_role
USING (true) WITH CHECK (true);

-- =====================================================================
-- 6. COMMISSION LEDGER: Append-only audit trail
-- =====================================================================
CREATE TABLE IF NOT EXISTS public.commission_ledger (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id bigint NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
    source text NOT NULL CHECK (source IN ('store_revenue', 'rider_fee')),
    amount numeric NOT NULL,
    type text NOT NULL DEFAULT 'commission' CHECK (type IN ('commission', 'adjustment')),
    reference_id uuid, -- for linking adjustment to original entry
    metadata jsonb DEFAULT '{}'::jsonb,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_commission_ledger_order_id ON public.commission_ledger(order_id);
CREATE INDEX IF NOT EXISTS idx_commission_ledger_source ON public.commission_ledger(source);
CREATE INDEX IF NOT EXISTS idx_commission_ledger_created_at ON public.commission_ledger(created_at);

-- Unique constraint for idempotent settlement (one entry per order per source)
CREATE UNIQUE INDEX IF NOT EXISTS uq_commission_ledger_order_source
ON public.commission_ledger(order_id, source)
WHERE type = 'commission';

-- RLS
ALTER TABLE public.commission_ledger ENABLE ROW LEVEL SECURITY;

-- Only admins/service role can view (financial data)
DROP POLICY IF EXISTS "service_role_all_commission_ledger" ON public.commission_ledger;
CREATE POLICY "service_role_all_commission_ledger"
ON public.commission_ledger FOR ALL
TO service_role
USING (true) WITH CHECK (true);

-- =====================================================================
-- 7. HELPER FUNCTION: Update updated_at timestamp
-- =====================================================================
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;

-- Trigger for deliveries.updated_at
DROP TRIGGER IF EXISTS trigger_deliveries_updated_at ON public.deliveries;
CREATE TRIGGER trigger_deliveries_updated_at
BEFORE UPDATE ON public.deliveries
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- =====================================================================
-- 8. RPC: secure_place_multi_store_order
-- Creates 1 Order + N Sub-orders + 1 Delivery atomically
-- =====================================================================
DROP FUNCTION IF EXISTS public.secure_place_multi_store_order(
    uuid, jsonb, text, text, text, numeric, numeric
) CASCADE;

CREATE OR REPLACE FUNCTION public.secure_place_multi_store_order(
    p_customer_actor_id uuid,
    p_items jsonb, -- [{item_id, store_id, quantity, unit_price, offer_id}]
    p_customer_name text,
    p_customer_phone text,
    p_delivery_address text,
    p_delivery_lat numeric,
    p_delivery_lng numeric
)
RETURNS TABLE (
    order_id bigint,
    sub_order_ids bigint[],
    delivery_id uuid,
    total_amount numeric,
    delivery_fee numeric,
    grand_total numeric,
    tracking_token uuid,
    otp_code text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_order_id bigint;
    v_sub_order_ids bigint[] := '{}';
    v_delivery_id uuid;
    v_tracking_token uuid := gen_random_uuid();
    v_otp_code text := LPAD((RANDOM() * 9000 + 1000)::INT::TEXT, 4, '0');
    v_total_amount numeric := 0;
    v_delivery_fee numeric := 0;
    v_grand_total numeric := 0;
    v_customer_actor_id uuid := NULLIF(p_customer_actor_id::TEXT, '')::UUID;
    v_item jsonb;
    v_store_id bigint;
    v_subtotal numeric;
    v_items_by_store jsonb;
    v_store_ids bigint[];
    v_store_locations jsonb;
    v_customer_location jsonb := jsonb_build_object('lat', p_delivery_lat, 'lng', p_delivery_lng);
    v_route_result jsonb;
    v_route_stops jsonb;
    v_system_bot_id uuid := '00000000-0000-0000-0000-000000000000'::UUID;
    v_conversation_id uuid;
BEGIN
    -- Validate input
    IF p_items IS NULL OR jsonb_array_length(p_items) = 0 THEN
        RAISE EXCEPTION 'Cart is empty';
    END IF;

    -- Calculate totals and group by store
    v_items_by_store := '{}'::jsonb;
    FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
    LOOP
        v_store_id := (v_item->>'store_id')::bigint;
        v_subtotal := (v_item->>'unit_price')::numeric * (v_item->>'quantity')::int;
        
        IF v_items_by_store ? v_store_id::text THEN
            v_items_by_store := jsonb_set(
                v_items_by_store,
                ARRAY[v_store_id::text, 'subtotal'],
                to_jsonb((v_items_by_store->v_store_id::text->>'subtotal')::numeric + v_subtotal)
            );
            v_items_by_store := jsonb_set(
                v_items_by_store,
                ARRAY[v_store_id::text, 'items'],
                (v_items_by_store->v_store_id::text->'items') || v_item
            );
        ELSE
            v_items_by_store := v_items_by_store || jsonb_build_object(
                v_store_id::text,
                jsonb_build_object('store_id', v_store_id, 'subtotal', v_subtotal, 'items', jsonb_build_array(v_item))
            );
        END IF;
        
        v_total_amount := v_total_amount + v_subtotal;
    END LOOP;

    -- Get store IDs for Store Locator
    v_store_ids := ARRAY(SELECT DISTINCT (value->>'store_id')::bigint FROM jsonb_array_elements(p_items) AS value);

    -- Call Store Locator (inline query - gets lat/lng for stores)
    v_store_locations := (
        SELECT jsonb_agg(jsonb_build_object(
            'store_id', id,
            'lat', lat,
            'lng', lng,
            'name', COALESCE(brand_name, 'Store ' || id)
        ))
        FROM public.sme_stores
        WHERE id = ANY(v_store_ids)
        AND lat IS NOT NULL
        AND lng IS NOT NULL
    );

    -- TODO: In production, call Calculator RPC here for route optimization
    -- For now, build simple route: stores in order + customer last
    v_route_stops := '[]'::jsonb;
    FOR v_item IN SELECT * FROM jsonb_array_elements(v_store_locations)
    LOOP
        v_route_stops := v_route_stops || jsonb_build_object(
            'type', 'pickup',
            'store_id', v_item->>'store_id',
            'lat', v_item->>'lat',
            'lng', v_item->>'lng',
            'name', v_item->>'name'
        );
    END LOOP;
    -- Add customer dropoff
    v_route_stops := v_route_stops || jsonb_build_object(
        'type', 'dropoff',
        'lat', p_delivery_lat,
        'lng', p_delivery_lng,
        'name', 'Customer'
    );

    -- Calculate delivery fee (simple formula: base + per-stop + per-km)
    -- TODO: Replace with Price Comparison module call
    v_delivery_fee := 15.00 + (jsonb_array_length(v_store_locations) * 5.00); -- Base ZMW 15 + ZMW 5 per store
    v_grand_total := v_total_amount + v_delivery_fee;

    -- Insert parent ORDER
    INSERT INTO public.orders (
        buyer_id,
        customer_actor_id,
        item_id,
        sme_id,
        store_id,
        total_amount,
        total_price,
        grand_total,
        delivery_fee,
        quantity,
        otp_code,
        tracking_token,
        status,
        customer_name,
        customer_phone,
        delivery_address,
        delivery_lat,
        delivery_long,
        item_type
    ) VALUES (
        NULL, -- buyer_id resolved from actor if needed
        v_customer_actor_id,
        NULL, -- multi-store: no single item_id
        NULL, -- multi-store: no single sme_id
        NULL, -- multi-store: no single store_id
        v_grand_total,
        v_grand_total,
        v_grand_total,
        v_delivery_fee,
        1, -- placeholder quantity
        v_otp_code,
        v_tracking_token,
        'pending_payment',
        p_customer_name,
        p_customer_phone,
        p_delivery_address,
        p_delivery_lat,
        p_delivery_lng,
        'multi_store_cart'
    )
    RETURNING id INTO v_order_id;

    -- Insert SUB_ORDERS (one per store)
    FOR v_item IN SELECT * FROM jsonb_each(v_items_by_store)
    LOOP
        INSERT INTO public.sub_orders (order_id, store_id, status, subtotal)
        VALUES (v_order_id, (v_item.value->>'store_id')::bigint, 'pending', (v_item.value->>'subtotal')::numeric)
        RETURNING id INTO v_sub_order_ids;
    END LOOP;

    -- Insert DELIVERY with route
    INSERT INTO public.deliveries (order_id, route_stops, status)
    VALUES (v_order_id, v_route_stops, 'searching_rider')
    RETURNING id INTO v_delivery_id;

    -- Create conversation for order tracking
    BEGIN
        INSERT INTO public.conversations (
            participant_1,
            guest_tracking_token,
            order_id,
            last_message,
            last_message_at
        ) VALUES (
            v_customer_actor_id,
            CASE WHEN v_customer_actor_id IS NULL THEN v_tracking_token::TEXT ELSE NULL END,
            v_order_id,
            '🐝 Multi-store order received',
            NOW()
        )
        ON CONFLICT DO NOTHING
        RETURNING id INTO v_conversation_id;

        IF v_conversation_id IS NULL THEN
            SELECT id INTO v_conversation_id
            FROM public.conversations
            WHERE order_id = v_order_id
            LIMIT 1;
        END IF;

        IF v_conversation_id IS NOT NULL THEN
            INSERT INTO public.messages (
                conversation_id,
                sender_id,
                content,
                message_type,
                created_at
            ) VALUES (
                v_conversation_id,
                v_system_bot_id::TEXT,
                '🛒 Your multi-store order #' || v_order_id || ' confirmed — ZMW ' || v_grand_total,
                'system_receipt',
                NOW()
            ) ON CONFLICT DO NOTHING;
        END IF;
    EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'Failed to create conversation for order %: %', v_order_id, SQLERRM;
    END;

    -- Return result
    RETURN QUERY SELECT
        v_order_id,
        v_sub_order_ids,
        v_delivery_id,
        v_total_amount,
        v_delivery_fee,
        v_grand_total,
        v_tracking_token,
        v_otp_code;

EXCEPTION WHEN OTHERS THEN
    RETURN QUERY SELECT
        NULL::BIGINT,
        NULL::BIGINT[],
        NULL::UUID,
        NULL::NUMERIC,
        NULL::NUMERIC,
        NULL::NUMERIC,
        NULL::UUID,
        ('Database error: ' || SQLERRM)::TEXT;
END;
$$;

GRANT EXECUTE ON FUNCTION public.secure_place_multi_store_order(
    uuid, jsonb, text, text, text, numeric, numeric
) TO anon, authenticated, public;

-- =====================================================================
-- 9. RPC: check_cart_availability (Stockout check at checkout)
-- =====================================================================
DROP FUNCTION IF EXISTS public.check_cart_availability(jsonb) CASCADE;

CREATE OR REPLACE FUNCTION public.check_cart_availability(
    p_items jsonb -- [{item_id, store_id, quantity}]
)
RETURNS TABLE (
    item_id bigint,
    store_id bigint,
    is_available boolean,
    available_quantity int,
    item_name text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_item jsonb;
    v_item_id bigint;
    v_store_id bigint;
    v_quantity int;
    v_stock_count int;
    v_product_name text;
    v_is_available boolean;
BEGIN
    FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
    LOOP
        v_item_id := (v_item->>'item_id')::bigint;
        v_store_id := (v_item->>'store_id')::bigint;
        v_quantity := (v_item->>'quantity')::int;

        -- Check availability in catalogue (assuming stock_count tracks availability)
        SELECT stock_count, product_name
        INTO v_stock_count, v_product_name
        FROM public.hive_catalogue
        WHERE id = v_item_id;

        IF v_stock_count IS NULL THEN
            -- Item not found
            v_is_available := false;
            v_stock_count := 0;
            v_product_name := 'Unknown Item';
        ELSIF v_stock_count >= v_quantity THEN
            v_is_available := true;
        ELSE
            v_is_available := false;
        END IF;

        RETURN NEXT;
    END LOOP;
END;
$$;

GRANT EXECUTE ON FUNCTION public.check_cart_availability(jsonb) TO anon, authenticated, public;

-- =====================================================================
-- 10. RPC: settle_order_commission (idempotent commission recording)
-- =====================================================================
DROP FUNCTION IF EXISTS public.settle_order_commission(bigint) CASCADE;

CREATE OR REPLACE FUNCTION public.settle_order_commission(
    p_order_id bigint
)
RETURNS TABLE (
    store_commission numeric,
    rider_commission numeric,
    total_commission numeric
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_store_commission numeric := 0;
    v_rider_commission numeric := 0;
    v_delivery_fee numeric;
    v_sub_order_record RECORD;
BEGIN
    -- Get delivery fee from parent order
    SELECT delivery_fee INTO v_delivery_fee
    FROM public.orders
    WHERE id = p_order_id;

    IF v_delivery_fee IS NULL THEN
        v_delivery_fee := 0;
    END IF;

    -- 2% of each store's sub-order revenue
    FOR v_sub_order_record IN
        SELECT subtotal FROM public.sub_orders WHERE order_id = p_order_id
    LOOP
        v_store_commission := v_store_commission + (v_sub_order_record.subtotal * 0.02);
    END LOOP;

    -- 2% of rider's delivery fee
    v_rider_commission := v_delivery_fee * 0.02;

    -- Insert store commission (idempotent via unique index)
    INSERT INTO public.commission_ledger (order_id, source, amount, type)
    VALUES (p_order_id, 'store_revenue', v_store_commission, 'commission')
    ON CONFLICT (order_id, source) WHERE type = 'commission' DO NOTHING;

    -- Insert rider commission (idempotent)
    INSERT INTO public.commission_ledger (order_id, source, amount, type)
    VALUES (p_order_id, 'rider_fee', v_rider_commission, 'commission')
    ON CONFLICT (order_id, source) WHERE type = 'commission' DO NOTHING;

    RETURN QUERY SELECT
        v_store_commission,
        v_rider_commission,
        v_store_commission + v_rider_commission;
END;
$$;

GRANT EXECUTE ON FUNCTION public.settle_order_commission(bigint) TO service_role;

-- =====================================================================
-- 11. RPC: assign_rider_to_delivery (rider matching by first stop)
-- =====================================================================
DROP FUNCTION IF EXISTS public.assign_rider_to_delivery(uuid, bigint) CASCADE;

CREATE OR REPLACE FUNCTION public.assign_rider_to_delivery(
    p_delivery_id uuid,
    p_first_stop_lat numeric,
    p_first_stop_lng numeric
)
RETURNS TABLE (
    rider_id uuid,
    rider_name text,
    estimated_pickup_minutes int
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_rider_record RECORD;
    v_distance_km numeric;
BEGIN
    -- Find nearest available rider using PostGIS earth_distance
    -- Earth distance in meters, convert to km
    SELECT rp.actor_id, a.display_name,
           (earth_distance(ll_to_earth(rp.current_lat, rp.current_lng), ll_to_earth(p_first_stop_lat, p_first_stop_lng)) / 1000) as dist_km
    INTO v_rider_record
    FROM public.rider_profiles rp
    JOIN public.actors a ON a.id = rp.actor_id
    WHERE rp.is_available = true
      AND rp.current_lat IS NOT NULL
      AND rp.current_lng IS NOT NULL
    ORDER BY dist_km ASC
    LIMIT 1;

    IF NOT FOUND THEN
        RETURN QUERY SELECT NULL::UUID, 'No riders available'::TEXT, NULL::INT;
        RETURN;
    END IF;

    -- Assign rider
    UPDATE public.deliveries
    SET rider_id = v_rider_record.actor_id,
        status = 'assigned',
        assigned_at = NOW()
    WHERE id = p_delivery_id
    AND status = 'searching_rider';

    IF NOT FOUND THEN
        RETURN QUERY SELECT NULL::UUID, 'Delivery already assigned'::TEXT, NULL::INT;
        RETURN;
    END IF;

    -- Mark rider as unavailable
    UPDATE public.rider_profiles
    SET is_available = false
    WHERE actor_id = v_rider_record.actor_id;

    -- Estimate pickup time (rough: 2 min per km + 5 min buffer)
    RETURN QUERY SELECT
        v_rider_record.actor_id,
        v_rider_record.display_name,
        GREATEST(5, (v_rider_record.dist_km * 2)::int + 5) as estimated_pickup_minutes;
END;
$$;

GRANT EXECUTE ON FUNCTION public.assign_rider_to_delivery(uuid, numeric, numeric) TO service_role;

-- =====================================================================
-- 12. RPC: update_delivery_status (for rider app + progress tracker)
-- =====================================================================
DROP FUNCTION IF EXISTS public.update_delivery_status(uuid, text, numeric, numeric) CASCADE;

CREATE OR REPLACE FUNCTION public.update_delivery_status(
    p_delivery_id uuid,
    p_status text,
    p_rider_lat numeric DEFAULT NULL,
    p_rider_lng numeric DEFAULT NULL
)
RETURNS TABLE (
    success boolean,
    message text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_delivery RECORD;
    v_rider_id uuid;
BEGIN
    -- Verify delivery exists and get rider
    SELECT rider_id INTO v_rider_id
    FROM public.deliveries
    WHERE id = p_delivery_id;

    IF NOT FOUND THEN
        RETURN QUERY SELECT false, 'Delivery not found';
        RETURN;
    END IF;

    -- Only assigned rider or service role can update
    IF v_rider_id IS NOT NULL AND v_rider_id != auth.uid() AND current_setting('role') != 'service_role' THEN
        RETURN QUERY SELECT false, 'Not authorized';
        RETURN;
    END IF;

    -- Update delivery status with timestamps
    CASE p_status
        WHEN 'en_route_to_store' THEN
            UPDATE public.deliveries
            SET status = 'en_route_to_store'
            WHERE id = p_delivery_id;
        WHEN 'at_store' THEN
            UPDATE public.deliveries
            SET status = 'at_store'
            WHERE id = p_delivery_id;
        WHEN 'en_route_to_customer' THEN
            UPDATE public.deliveries
            SET status = 'en_route_to_customer',
                picked_up_at = COALESCE(picked_up_at, NOW())
            WHERE id = p_delivery_id;
        WHEN 'delivered' THEN
            UPDATE public.deliveries
            SET status = 'delivered',
                delivered_at = NOW()
            WHERE id = p_delivery_id;
        ELSE
            UPDATE public.deliveries
            SET status = p_status
            WHERE id = p_delivery_id;
    END CASE;

    -- Update rider location if provided
    IF p_rider_lat IS NOT NULL AND p_rider_lng IS NOT NULL THEN
        UPDATE public.rider_profiles
        SET current_lat = p_rider_lat,
            current_lng = p_rider_lng,
            last_location_update = NOW()
        WHERE actor_id = v_rider_id;
    END IF;

    -- If delivered, trigger commission settlement
    IF p_status = 'delivered' THEN
        SELECT order_id INTO v_delivery FROM public.deliveries WHERE id = p_delivery_id;
        IF v_delivery.order_id IS NOT NULL THEN
            PERFORM public.settle_order_commission(v_delivery.order_id);
        END IF;
    END IF;

    RETURN QUERY SELECT true, 'Status updated';
END;
$$;

GRANT EXECUTE ON FUNCTION public.update_delivery_status(uuid, text, numeric, numeric) TO authenticated, service_role;

-- =====================================================================
-- 13. CLEANUP: Refresh schema cache
-- =====================================================================
ANALYZE public.sme_stores;
ANALYZE public.orders;
ANALYZE public.sub_orders;
ANALYZE public.deliveries;
ANALYZE public.rider_profiles;
ANALYZE public.commission_ledger;