-- MIGRATION: Add wholesaler notification when cloned items are sold
-- Purpose: Notify original wholesaler when a vendor resells their cloned item
-- =====================================================================

-- STEP 1: Drop the old RPC signature to recreate with notification logic
DROP FUNCTION IF EXISTS public.secure_place_order(
  UUID, UUID, BIGINT, BIGINT, BIGINT, INT, TEXT, TEXT, TEXT, DATE, TEXT, TEXT
) CASCADE;

-- STEP 2: Recreate the RPC with wholesaler cloned-item notification logic
CREATE OR REPLACE FUNCTION public.secure_place_order(
  p_buyer_id UUID,
  p_customer_actor_id UUID,
  p_item_id BIGINT,
  p_sme_id BIGINT,
  p_store_id BIGINT,
  p_quantity INT,
  p_customer_name TEXT,
  p_customer_phone TEXT,
  p_delivery_address TEXT,
  p_scheduled_date DATE,
  p_service_notes TEXT,
  p_item_type TEXT
)
RETURNS TABLE (
  order_id BIGINT,
  total_to_pay NUMERIC,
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
  v_customer_actor_id UUID;
  v_sme_id BIGINT;
  v_store_id BIGINT;
  v_conversation_id UUID;
  v_system_bot_id UUID := '00000000-0000-0000-0000-000000000000'::UUID;
  -- Variables for cloned item notification
  v_clone_record RECORD;
  v_wholesaler_actor_id UUID;
  v_vendor_id UUID;
  v_item_name TEXT;
BEGIN
  -- Sanitize inputs with explicit casting and null-safety
  v_buyer_id := NULLIF(p_buyer_id::TEXT, '')::UUID;
  v_customer_actor_id := COALESCE(NULLIF(p_customer_actor_id::TEXT, '')::UUID, p_customer_actor_id);
  v_sme_id := NULLIF(p_sme_id::TEXT, '')::BIGINT;
  v_store_id := NULLIF(p_store_id::TEXT, '')::BIGINT;
  v_item_type := COALESCE(p_item_type, 'product');
  
  -- Generate OTP code
  v_otp_code := LPAD((RANDOM() * 9000 + 1000)::INT::TEXT, 4, '0');

  -- Fetch and validate item exists
  SELECT price, stock_count, product_name INTO v_item_price, v_stock_count, v_item_name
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

  -- Insert order atomically
  -- For authenticated users: buyer_id is set, customer_actor_id is null (will be resolved from buyer_id)
  -- For guests: buyer_id is null, customer_actor_id is passed explicitly
  INSERT INTO public.orders (
    buyer_id,
    customer_actor_id,
    item_id,
    sme_id,
    store_id,
    total_amount,
    total_price,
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
    v_buyer_id,
    v_customer_actor_id,
    p_item_id,
    v_sme_id,
    v_store_id,
    v_total_amount,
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
  -- For authenticated: participant_a = buyer_id (resolved from user auth)
  -- For guest: participant_a = customer_actor_id (passed from frontend)
  BEGIN
    INSERT INTO public.conversations (
      participant_a,
      guest_tracking_token,
      context_order_id,
      last_message,
      last_message_at
    ) VALUES (
      COALESCE(v_customer_actor_id, v_buyer_id),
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
      WHERE context_order_id = v_order_id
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

  -- STEP 4: Check if this item is a cloned wholesale item and notify original wholesaler
  BEGIN
    -- Get vendor_id for the current store
    SELECT owner_user_id INTO v_vendor_id
    FROM public.sme_stores
    WHERE id = p_store_id;

    -- Look up the cloned item record linking this item to the original wholesaler
    SELECT vci.vendor_id, vci.catalogue_item_id, vci.markup_price,
           hc.sme_id as wholesaler_sme_id, hc.product_name
    INTO v_clone_record
    FROM public.vendor_cloned_items vci
    JOIN public.hive_catalogue hc ON hc.id = vci.catalogue_item_id
    WHERE vci.catalogue_item_id = p_item_id
      AND vci.vendor_id = v_vendor_id
      AND vci.is_active = true
    LIMIT 1;

    -- If this was a cloned item, notify the original wholesaler
    IF v_clone_record.catalogue_item_id IS NOT NULL THEN
      -- Find the wholesaler's actor (vendor type) at the wholesale store
      SELECT a.id INTO v_wholesaler_actor_id
      FROM public.actors a
      WHERE a.store_id = v_clone_record.wholesaler_sme_id
        AND a.type = 'vendor'
      LIMIT 1;

      -- Insert notification if wholesaler actor exists
      IF v_wholesaler_actor_id IS NOT NULL THEN
        INSERT INTO public.notifications (
          recipient_actor_id,
          sender_actor_id,
          type,
          title,
          body,
          metadata,
          created_at
        ) VALUES (
          v_wholesaler_actor_id,
          v_system_bot_id,
          'resale_triggered',
          'Resale Alert',
          COALESCE(v_clone_record.product_name, 'Item') || ' was resold by a vendor. ' ||
          'ZMW ' || (v_item_price - COALESCE(v_clone_record.markup_price, 0))::text ||
          ' earned. Fulfillment may be needed.',
          jsonb_build_object(
            'order_id', v_order_id,
            'cloned_item_id', v_clone_record.catalogue_item_id,
            'vendor_id', v_clone_record.vendor_id,
            'wholesale_earning', v_item_price - COALESCE(v_clone_record.markup_price, 0),
            'quantity', p_quantity
          ),
          NOW()
        );
      END IF;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    -- Log but don't fail the order if cloned item notification fails
    RAISE WARNING 'Failed to send cloned item notification for order %: %', v_order_id, SQLERRM;
  END;

  -- Return success response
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

-- Grant execution rights with the same signature
GRANT EXECUTE ON FUNCTION public.secure_place_order(
  UUID, UUID, BIGINT, BIGINT, BIGINT, INT, TEXT, TEXT, TEXT, DATE, TEXT, TEXT
) TO anon, authenticated, public;

-- Refresh schema
ANALYZE public.orders;
