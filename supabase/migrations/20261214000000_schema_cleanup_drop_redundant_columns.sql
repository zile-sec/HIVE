-- =====================================================================
-- MIGRATION: Schema Cleanup - Drop Redundant Columns from Orders
-- Removes: total_amount, total_price, buyer_id
-- Canonical columns: grand_total (total), customer_actor_id (buyer ref)
-- =====================================================================

-- =====================================================================
-- STEP 0: Detach dependent policies and readers before dropping columns
--         PostgreSQL refuses DROP COLUMN while policies/viewers reference it.
-- =====================================================================
DROP POLICY IF EXISTS "Customers view own orders" ON public.orders;
DROP POLICY IF EXISTS "allow_authenticated_read_own_orders" ON public.orders;
DROP POLICY IF EXISTS "allow_authenticated_update_own_orders" ON public.orders;
DROP POLICY IF EXISTS "customer_can_view_delivery" ON public.deliveries;
DROP POLICY IF EXISTS "customer_can_view_own_sub_orders" ON public.sub_orders;

CREATE POLICY "Customers view own orders"
ON public.orders FOR SELECT
TO authenticated
USING (customer_actor_id = auth.uid());

CREATE POLICY "allow_authenticated_read_own_orders"
ON public.orders FOR SELECT
TO authenticated
USING (customer_actor_id = auth.uid());

CREATE POLICY "allow_authenticated_update_own_orders"
ON public.orders FOR UPDATE
TO authenticated
USING (customer_actor_id = auth.uid())
WITH CHECK (customer_actor_id = auth.uid());

CREATE POLICY "customer_can_view_delivery"
ON public.deliveries FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.orders o
    WHERE o.id = deliveries.order_id
      AND o.customer_actor_id = auth.uid()
  )
);

CREATE POLICY "customer_can_view_own_sub_orders"
ON public.sub_orders FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.orders o
    WHERE o.id = sub_orders.order_id
      AND o.customer_actor_id = auth.uid()
  )
);

-- Rewrite dependent view to use canonical grand_total
CREATE OR REPLACE VIEW public.merchant_bot_analytics AS
SELECT
  sme_id,
  customer_phone,
  COALESCE(sum(CASE WHEN status = ANY (ARRAY['paid','in_transit','completed']) THEN grand_total ELSE 0 END), 0) AS gross_sales,
  COALESCE(sum(CASE WHEN status = ANY (ARRAY['paid','in_transit']) THEN grand_total ELSE 0 END), 0) AS escrow_held,
  count(CASE WHEN status = 'pending' THEN 1 ELSE NULL END) AS pending_orders_count
FROM public.orders
GROUP BY sme_id, customer_phone;

-- Rewrite submit_store_review fallback query to use canonical column
CREATE OR REPLACE FUNCTION public.submit_store_review(
    p_store_id BIGINT,
    p_customer_id UUID,
    p_rating NUMERIC(2,1),
    p_review_text TEXT
) RETURNS TABLE (
    success BOOLEAN,
    review_id UUID,
    error TEXT
) AS $$
DECLARE
    v_review_id UUID;
    v_has_order BOOLEAN;
BEGIN
    SELECT EXISTS (
        SELECT 1 FROM public.orders_v2
        WHERE store_id = p_store_id
        AND customer_id = p_customer_id
        AND status = 'delivered'
    ) INTO v_has_order;

    IF NOT v_has_order THEN
        SELECT EXISTS (
            SELECT 1 FROM public.orders
            WHERE store_id = p_store_id
            AND customer_actor_id = p_customer_id
            AND status = 'delivered'
        ) INTO v_has_order;
    END IF;

    IF NOT v_has_order THEN
        RETURN QUERY SELECT false, NULL::UUID, 'Must have completed order to review';
        RETURN;
    END IF;

    IF p_rating < 0.5 OR p_rating > 5.0 THEN
        RETURN QUERY SELECT false, NULL::UUID, 'Rating must be between 0.5 and 5.0';
        RETURN;
    END IF;

    INSERT INTO public.store_reviews (store_id, customer_id, rating, review_text)
    VALUES (p_store_id, p_customer_id, p_rating, p_review_text)
    ON CONFLICT (store_id, customer_id) DO UPDATE SET
        rating = EXCLUDED.rating,
        review_text = EXCLUDED.review_text,
        updated_at = NOW()
    RETURNING id INTO v_review_id;

    RETURN QUERY SELECT true, v_review_id, NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- =====================================================================
-- STEP 1: Drop redundant columns from orders table
-- =====================================================================
ALTER TABLE public.orders
DROP COLUMN IF EXISTS total_amount,
DROP COLUMN IF EXISTS total_price,
DROP COLUMN IF EXISTS buyer_id;

-- =====================================================================
-- STEP 2: Update secure_place_order RPC
-- =====================================================================
DROP FUNCTION IF EXISTS public.secure_place_order(
  UUID, UUID, BIGINT, BIGINT, BIGINT, INT, TEXT, TEXT, TEXT, DATE, TEXT, TEXT
) CASCADE;

-- Legacy overload with p_customer_actor_id last (still present on production)
DROP FUNCTION IF EXISTS public.secure_place_order(
  UUID, BIGINT, BIGINT, BIGINT, INT, TEXT, TEXT, TEXT, DATE, TEXT, TEXT, UUID
) CASCADE;

CREATE OR REPLACE FUNCTION public.secure_place_order(
  p_buyer_id UUID DEFAULT NULL,
  p_customer_actor_id UUID DEFAULT NULL,
  p_item_id BIGINT DEFAULT NULL,
  p_sme_id BIGINT DEFAULT NULL,
  p_store_id BIGINT DEFAULT NULL,
  p_quantity INT DEFAULT NULL,
  p_customer_name TEXT DEFAULT NULL,
  p_customer_phone TEXT DEFAULT NULL,
  p_delivery_address TEXT DEFAULT NULL,
  p_scheduled_date DATE DEFAULT NULL,
  p_service_notes TEXT DEFAULT NULL,
  p_item_type TEXT DEFAULT NULL
)
RETURNS TABLE (
  order_id BIGINT,
  grand_total NUMERIC,
  otp_code TEXT,
  tracking_token UUID,
  conversation_id UUID,
  status TEXT,
  message TEXT
) AS $$
DECLARE
  v_item_price NUMERIC;
  v_stock_count INT;
  v_otp_code TEXT;
  v_total_amount NUMERIC;
  v_order_id BIGINT;
  v_tracking_token UUID;
  v_item_type TEXT;
  v_buyer_id UUID;
  v_sme_id BIGINT;
  v_store_id BIGINT;
  v_conversation_id UUID;
  v_system_bot_id UUID := '00000000-0000-0000-0000-000000000000'::UUID;
BEGIN
  -- Sanitize inputs with explicit casting and null-safety
  v_buyer_id := NULLIF(p_buyer_id::TEXT, '')::UUID;
  v_sme_id := NULLIF(p_sme_id::TEXT, '')::BIGINT;
  v_store_id := NULLIF(p_store_id::TEXT, '')::BIGINT;
  v_item_type := COALESCE(p_item_type, 'product');
  
  -- Generate OTP code
  v_otp_code := LPAD((RANDOM() * 9000 + 1000)::INT::TEXT, 4, '0');

  -- Fetch and validate item exists
  SELECT price, stock_count INTO v_item_price, v_stock_count
  FROM public.hive_catalogue
  WHERE id = p_item_id;

  IF v_item_price IS NULL THEN
    RETURN QUERY SELECT
      NULL::BIGINT,
      NULL::NUMERIC,
      v_otp_code,
      NULL::UUID,
      NULL::UUID,
      'error'::TEXT,
      'Item not found or has been removed'::TEXT;
    RETURN;
  END IF;

  -- Calculate total amount based on item type
  IF v_item_type = 'service' THEN
    v_total_amount := v_item_price;
  ELSE
    -- For physical/digital products, validate stock if available
    IF v_item_type IN ('physical', 'product') AND v_stock_count IS NOT NULL THEN
      IF v_stock_count < p_quantity THEN
        RETURN QUERY SELECT
          NULL::BIGINT,
          NULL::NUMERIC,
          v_otp_code,
          NULL::UUID,
          NULL::UUID,
          'insufficient_stock'::TEXT,
          ('Only ' || v_stock_count || ' items available')::TEXT;
        RETURN;
      END IF;
    END IF;
    v_total_amount := v_item_price * p_quantity;
  END IF;

  -- Generate cryptographically secure tracking token
  v_tracking_token := gen_random_uuid();

  -- Insert order atomically (using canonical columns only)
  INSERT INTO public.orders (
    customer_actor_id,
    item_id,
    sme_id,
    store_id,
    grand_total,
    quantity,
    otp_code,
    tracking_token,
    status,
    customer_name,
    customer_phone,
    delivery_address,
    scheduled_date,
    service_notes,
    item_type
  ) VALUES (
    NULLIF(p_customer_actor_id::TEXT, '')::UUID,
    p_item_id,
    v_sme_id,
    v_store_id,
    v_total_amount,
    CASE WHEN v_item_type = 'service' THEN 1 ELSE p_quantity END,
    v_otp_code,
    v_tracking_token,
    'pending_payment'::TEXT,
    p_customer_name,
    p_customer_phone,
    p_delivery_address,
    p_scheduled_date,
    p_service_notes,
    v_item_type
  )
  RETURNING id INTO v_order_id;

  -- STEP 2: Ensure conversation exists for order (handles both authenticated and guest)
  -- For authenticated: participant_1 = buyer_id, participant_2 = null
  -- For guest: participant_1 = null, guest_tracking_token = tracking_token
  BEGIN
    INSERT INTO public.conversations (
      participant_1,
      guest_tracking_token,
      order_id,
      last_message,
      last_message_at
    ) VALUES (
      v_buyer_id,
      CASE WHEN v_buyer_id IS NULL THEN v_tracking_token::TEXT ELSE NULL END,
      v_order_id,
      '🐝 Order Received',
      NOW()
    )
    ON CONFLICT DO NOTHING
    RETURNING id INTO v_conversation_id;

    -- If insert didn't return (conflict), fetch the existing conversation
    IF v_conversation_id IS NULL THEN
      SELECT id INTO v_conversation_id
      FROM public.conversations
      WHERE order_id = v_order_id
      LIMIT 1;
    END IF;

    -- STEP 3: Insert initial system message if conversation exists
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
        '🐝 Hive System Receipt: Your order has been received and confirmed. A vendor/provider will contact you shortly.',
        'system_receipt',
        NOW()
      )
      ON CONFLICT DO NOTHING;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    -- Log but don't fail the order if conversation creation fails
    RAISE WARNING 'Failed to create conversation for order %: %', v_order_id, SQLERRM;
  END;

  -- Return success response (using grand_total instead of total_to_pay)
  RETURN QUERY SELECT
    v_order_id::BIGINT,
    v_total_amount::NUMERIC,
    v_otp_code::TEXT,
    v_tracking_token::UUID,
    v_conversation_id::UUID,
    'success'::TEXT,
    'Order placed successfully'::TEXT;

EXCEPTION WHEN OTHERS THEN
  RETURN QUERY SELECT
    NULL::BIGINT,
    NULL::NUMERIC,
    v_otp_code,
    NULL::UUID,
    NULL::UUID,
    'error'::TEXT,
    ('Database error: ' || SQLERRM)::TEXT;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Grant execution rights (least privilege: no PUBLIC; anon/auth only for guest+user checkout)
REVOKE EXECUTE ON FUNCTION public.secure_place_order(
  UUID, UUID, BIGINT, BIGINT, BIGINT, INT, TEXT, TEXT, TEXT, DATE, TEXT, TEXT
) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.secure_place_order(
  UUID, UUID, BIGINT, BIGINT, BIGINT, INT, TEXT, TEXT, TEXT, DATE, TEXT, TEXT
) TO anon, authenticated;

-- =====================================================================
-- STEP 3: Update secure_place_multi_store_order RPC
-- =====================================================================
DROP FUNCTION IF EXISTS public.secure_place_multi_store_order(
  UUID, JSONB, TEXT, TEXT, TEXT, NUMERIC, NUMERIC
) CASCADE;

CREATE OR REPLACE FUNCTION public.secure_place_multi_store_order(
  p_customer_actor_id UUID,
  p_items JSONB, -- [{item_id, store_id, quantity, unit_price, offer_id}]
  p_customer_name TEXT,
  p_customer_phone TEXT,
  p_delivery_address TEXT,
  p_delivery_lat NUMERIC,
  p_delivery_lng NUMERIC
)
RETURNS TABLE (
  order_id BIGINT,
  sub_order_ids BIGINT[],
  delivery_id UUID,
  grand_total NUMERIC,
  delivery_fee NUMERIC,
  tracking_token UUID,
  otp_code TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order_id BIGINT;
  v_sub_order_ids BIGINT[] := '{}';
  v_delivery_id UUID;
  v_tracking_token UUID := gen_random_uuid();
  v_otp_code TEXT := LPAD((RANDOM() * 9000 + 1000)::INT::TEXT, 4, '0');
  v_total_amount NUMERIC := 0;
  v_delivery_fee NUMERIC := 0;
  v_grand_total NUMERIC := 0;
  v_customer_actor_id UUID := NULLIF(p_customer_actor_id::TEXT, '')::UUID;
  v_item JSONB;
  v_store_id BIGINT;
  v_subtotal NUMERIC;
  v_items_by_store JSONB;
  v_store_ids BIGINT[];
  v_store_locations JSONB;
  v_customer_location JSONB := jsonb_build_object('lat', p_delivery_lat, 'lng', p_delivery_lng);
  v_route_result JSONB;
  v_route_stops JSONB;
  v_system_bot_id UUID := '00000000-0000-0000-0000-000000000000'::UUID;
  v_conversation_id UUID;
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

  -- Insert parent ORDER (using canonical columns only)
  INSERT INTO public.orders (
    customer_actor_id,
    item_id,
    sme_id,
    store_id,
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
    v_customer_actor_id,
    NULL, -- multi-store: no single item_id
    NULL, -- multi-store: no single sme_id
    NULL, -- multi-store: no single store_id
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
      NULL, -- multi-store always has customer_actor_id
      v_order_id,
      '🐝 Order Received',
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
        '🐝 Hive System Receipt: Your order has been received and confirmed. A vendor/provider will contact you shortly.',
        'system_receipt',
        NOW()
      )
      ON CONFLICT DO NOTHING;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'Failed to create conversation for order %: %', v_order_id, SQLERRM;
  END;

  -- Return success response
  RETURN QUERY SELECT
    v_order_id::BIGINT,
    v_sub_order_ids::BIGINT[],
    v_delivery_id::UUID,
    v_grand_total::NUMERIC,
    v_delivery_fee::NUMERIC,
    v_tracking_token::UUID,
    v_otp_code::TEXT;

EXCEPTION WHEN OTHERS THEN
  RETURN QUERY SELECT
    NULL::BIGINT,
    '{}'::BIGINT[],
    NULL::UUID,
    NULL::NUMERIC,
    NULL::NUMERIC,
    NULL::UUID,
    v_otp_code::TEXT;
END;
$$;

-- Grant execution rights (least privilege: no PUBLIC; anon/auth only for guest+user checkout)
REVOKE EXECUTE ON FUNCTION public.secure_place_multi_store_order(
  UUID, JSONB, TEXT, TEXT, TEXT, NUMERIC, NUMERIC
) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.secure_place_multi_store_order(
  UUID, JSONB, TEXT, TEXT, TEXT, NUMERIC, NUMERIC
) TO anon, authenticated;

-- =====================================================================
-- STEP 4: Update get_secure_guest_order RPC
-- =====================================================================
-- Remote version returns total_price; drop it before replacing with grand_total
DROP FUNCTION IF EXISTS public.get_secure_guest_order(BIGINT, UUID) CASCADE;

CREATE OR REPLACE FUNCTION public.get_secure_guest_order(
  p_order_id BIGINT,
  p_tracking_token UUID
)
RETURNS TABLE (
  id BIGINT,
  status TEXT,
  tracking_token UUID,
  customer_name TEXT,
  customer_phone TEXT,
  delivery_address TEXT,
  grand_total NUMERIC,
  created_at TIMESTAMP WITH TIME ZONE,
  runner_id BIGINT,
  rider_id BIGINT,
  otp_code TEXT
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    o.id,
    o.status,
    o.tracking_token,
    o.customer_name,
    o.customer_phone,
    o.delivery_address,
    o.grand_total,
    o.created_at,
    o.runner_id,
    o.rider_id,
    CASE 
      WHEN o.status IN ('pending_payment', 'paid', 'processing') THEN NULL
      WHEN o.status IN ('assigned', 'in_transit') THEN NULL
      WHEN o.status = 'delivered' THEN o.otp_code
      ELSE NULL
    END AS otp_code
  FROM public.orders o
  WHERE o.id = p_order_id
    AND o.tracking_token = p_tracking_token
    AND o.customer_actor_id IS NOT NULL; -- Changed from buyer_id IS NULL to use canonical column
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant RPC execute to anon and authenticated roles (least privilege: no PUBLIC)
REVOKE EXECUTE ON FUNCTION public.get_secure_guest_order(BIGINT, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_secure_guest_order(BIGINT, UUID) 
  TO anon, authenticated;

-- =====================================================================
-- STEP 5: Refresh schema cache
-- =====================================================================
ANALYZE public.orders;
ANALYZE public.sub_orders;
ANALYZE public.deliveries;