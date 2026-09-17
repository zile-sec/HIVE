-- =====================================================================
-- Rider Offer -> Accept Flow
-- ---------------------------------------------------------------------
-- 1. deliveries.offered_at column (tracks when an offer was sent)
-- 2. assign_rider_to_delivery: now OFFERS the delivery to the nearest
--    available rider (status 'offered', rider stays available)
-- 3. rider_claim_delivery: rider accepts an offer -> status 'assigned',
--    rider marked unavailable
-- 4. secure_place_multi_store_order: auto-dispatches an offer right
--    after the delivery row is created (guarded so checkout never fails)
-- =====================================================================

-- 1. offered_at column on deliveries
ALTER TABLE public.deliveries
    ADD COLUMN IF NOT EXISTS offered_at timestamptz;

-- =====================================================================
-- 2. RPC: assign_rider_to_delivery (OFFER semantics)
--    Finds nearest available rider, marks deliveries as 'offered'.
--    Does NOT mark the rider unavailable -- the rider must claim first.
-- =====================================================================
DROP FUNCTION IF EXISTS public.assign_rider_to_delivery(uuid, numeric, numeric) CASCADE;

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

    -- Offer the delivery to the rider (does NOT lock them in yet)
    UPDATE public.deliveries
    SET rider_id = v_rider_record.actor_id,
        status = 'offered',
        offered_at = NOW()
    WHERE id = p_delivery_id
    AND status = 'searching_rider';

    IF NOT FOUND THEN
        RETURN QUERY SELECT NULL::UUID, 'Delivery already offered'::TEXT, NULL::INT;
        RETURN;
    END IF;

    -- Estimate pickup time (rough: 2 min per km + 5 min buffer)
    RETURN QUERY SELECT
        v_rider_record.actor_id,
        v_rider_record.display_name,
        GREATEST(5, (v_rider_record.dist_km * 2)::int + 5) as estimated_pickup_minutes;
END;
$$;

GRANT EXECUTE ON FUNCTION public.assign_rider_to_delivery(uuid, numeric, numeric) TO service_role;

-- =====================================================================
-- 3. RPC: rider_claim_delivery (rider accepts an offered delivery)
--    Validates the delivery was offered specifically to auth.uid().
-- =====================================================================
DROP FUNCTION IF EXISTS public.rider_claim_delivery(uuid) CASCADE;

CREATE OR REPLACE FUNCTION public.rider_claim_delivery(
    p_delivery_id uuid
)
RETURNS TABLE (
    delivery_id uuid,
    status text,
    message text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_delivery RECORD;
    v_rider_uuid uuid := auth.uid();
BEGIN
    -- Lock the delivery row so two riders cannot race the claim
    SELECT id, rider_id, status
    INTO v_delivery
    FROM public.deliveries
    WHERE id = p_delivery_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN QUERY SELECT NULL::UUID, 'not_found'::TEXT, 'Delivery not found'::TEXT;
        RETURN;
    END IF;

    IF v_rider_uuid IS NULL OR v_delivery.rider_id IS DISTINCT FROM v_rider_uuid THEN
        RETURN QUERY SELECT NULL::UUID, 'not_offered'::TEXT, 'This delivery was not offered to you'::TEXT;
        RETURN;
    END IF;

    IF v_delivery.status <> 'offered' THEN
        RETURN QUERY SELECT NULL::UUID, 'already_claimed'::TEXT, 'Delivery is no longer offering'::TEXT;
        RETURN;
    END IF;

    -- Accept: mark assigned
    UPDATE public.deliveries
    SET status = 'assigned',
        assigned_at = COALESCE(assigned_at, NOW())
    WHERE id = p_delivery_id;

    -- Rider is now committed to the delivery
    UPDATE public.rider_profiles
    SET is_available = false
    WHERE actor_id = v_rider_uuid;

    RETURN QUERY SELECT
        p_delivery_id,
        'assigned'::TEXT,
        'Delivery accepted'::TEXT;
END;
$$;

GRANT EXECUTE ON FUNCTION public.rider_claim_delivery(uuid) TO authenticated;

-- =====================================================================
-- 4. RPC: secure_place_multi_store_order (auto-offer after checkout)
--    Identical to prior version, with a guarded `assign_rider_to_delivery`
--    PERFORM inserted right after the delivery INSERT. If dispatch fails
--    the checkout still succeeds (RAISE WARNING only).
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
    v_offer_attachment RECORD;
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

    -- Auto-dispatch: offer the delivery to the nearest available rider.
    -- Uses the first route stop (first store pickup) as the reference point.
    -- Guarded: a dispatch failure must never fail the checkout.
    BEGIN
        IF (v_route_stops->0->>'lat') IS NOT NULL AND (v_route_stops->0->>'lng') IS NOT NULL THEN
            SELECT * INTO v_offer_attachment
            FROM public.assign_rider_to_delivery(
                v_delivery_id,
                (v_route_stops->0->>'lat')::numeric,
                (v_route_stops->0->>'lng')::numeric
            );
        END IF;
    EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'Rider offer dispatch failed for delivery %: %', v_delivery_id, SQLERRM;
    END;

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