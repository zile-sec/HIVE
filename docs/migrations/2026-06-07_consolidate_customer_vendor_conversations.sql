-- =====================================================================
-- CONSOLIDATE CUSTOMER-VENDOR CONVERSATIONS
-- Purpose: Use neutral order summaries in shared conversation threads
-- Separate vendor notifications from customer-facing messages
-- =====================================================================

-- 1. Update secure_place_order RPC to create neutral order summary message
-- and vendor-only notification (instead of customer-facing message in thread)
CREATE OR REPLACE FUNCTION public.secure_place_order(
  p_buyer_id UUID,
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
  conversation_id UUID,
  total_to_pay NUMERIC,
  otp_code TEXT,
  tracking_token UUID,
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
  v_conversation_id UUID;
  v_system_bot_id UUID := '00000000-0000-0000-0000-000000000001';
  v_item_name TEXT;
  v_vendor_actor_id UUID;
  v_customer_actor_id UUID;
  v_profile_id UUID;
BEGIN
  -- INVARIANT #1: Generate OTP and tracking token
  v_otp_code := LPAD((RANDOM() * 9000 + 1000)::INT::TEXT, 4, '0');
  v_tracking_token := gen_random_uuid();

  -- Fetch item price, name, and validate it exists
  SELECT price, stock_count, item_name INTO v_item_price, v_stock_count, v_item_name
  FROM public.hive_catalogue
  WHERE id = p_item_id;

  IF v_item_price IS NULL THEN
    RETURN QUERY SELECT
      NULL::BIGINT,
      NULL::UUID,
      NULL::NUMERIC,
      v_otp_code,
      NULL::UUID,
      'error'::TEXT,
      'Item not found or has been removed'::TEXT;
    RETURN;
  END IF;

  -- Fetch vendor actor ID
  SELECT id INTO v_vendor_actor_id
  FROM public.actors
  WHERE type = 'vendor' AND store_id = p_store_id
  LIMIT 1;

  -- Resolve customer actor from auth user id
  IF p_buyer_id IS NOT NULL THEN
    -- Step 1: get profile PK from auth user id
    SELECT id INTO v_profile_id
    FROM public.profiles
    WHERE user_id = p_buyer_id
    LIMIT 1;

    -- Step 2: get customer actor from profile PK
    IF v_profile_id IS NOT NULL THEN
      SELECT id INTO v_customer_actor_id
      FROM public.actors
      WHERE profile_id = v_profile_id
        AND type = 'customer'
      LIMIT 1;
    END IF;

    -- Step 3: auto-create actor if missing
    IF v_customer_actor_id IS NULL AND v_profile_id IS NOT NULL THEN
      INSERT INTO public.actors (type, profile_id, display_name, is_guest)
      VALUES ('customer', v_profile_id, p_customer_name, false)
      RETURNING id INTO v_customer_actor_id;
    END IF;
  END IF;

  -- Calculate total amount
  IF p_item_type = 'service' THEN
    v_total_amount := v_item_price;
  ELSE
    IF p_item_type IN ('physical', 'product') AND v_stock_count IS NOT NULL THEN
      IF v_stock_count < p_quantity THEN
        RETURN QUERY SELECT
          NULL::BIGINT,
          NULL::UUID,
          NULL::NUMERIC,
          v_otp_code,
          NULL::UUID,
          'insufficient_stock'::TEXT,
          ('Only ' || v_stock_count || ' items available')::TEXT;
        RETURN;
      END IF;
    END IF;
    v_total_amount := v_item_price * p_quantity;
  END IF;

  -- INVARIANT #1: Step 1 - Insert the order
  INSERT INTO public.orders (
    buyer_id,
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
    item_type,
    customer_actor_id,
    vendor_actor_id
  ) VALUES (
    p_buyer_id,
    p_item_id,
    p_sme_id,
    p_store_id,
    v_total_amount,
    v_total_amount,
    CASE WHEN p_item_type = 'service' THEN 1 ELSE p_quantity END,
    v_otp_code,
    v_tracking_token,
    'pending_payment'::TEXT,
    p_customer_name,
    p_customer_phone,
    p_delivery_address,
    p_scheduled_date,
    p_service_notes,
    CASE WHEN p_item_type = 'service' THEN 'service' ELSE 'product' END,
    v_customer_actor_id,
    v_vendor_actor_id
  )
  RETURNING id INTO v_order_id;

  -- INVARIANT #1: Step 2 - Create conversation atomically with order
  -- Check for existing conversation between this customer and vendor
  IF v_customer_actor_id IS NOT NULL AND v_vendor_actor_id IS NOT NULL THEN
    SELECT id INTO v_conversation_id
    FROM public.conversations
    WHERE (participant_1 = v_customer_actor_id AND participant_2 = v_vendor_actor_id)
       OR (participant_1 = v_vendor_actor_id AND participant_2 = v_customer_actor_id)
    LIMIT 1;
  END IF;

  IF v_conversation_id IS NULL THEN
    INSERT INTO public.conversations (
      participant_1,
      participant_2,
      order_id,
      last_message,
      last_message_at
    ) VALUES (
      COALESCE(v_customer_actor_id, '00000000-0000-0000-0000-000000000001'),
      COALESCE(v_vendor_actor_id, '00000000-0000-0000-0000-000000000001'),
      v_order_id,
      '🛒 Order Received',
      NOW()
    )
    RETURNING id INTO v_conversation_id;
  ELSE
    UPDATE public.conversations
    SET last_message_at = NOW(),
        last_message = '🛒 Order Received'
    WHERE id = v_conversation_id;
  END IF;

  -- INVARIANT #1: Step 3 - Update order with conversation_id
  UPDATE public.orders
  SET conversation_id = v_conversation_id
  WHERE id = v_order_id;

  -- INVARIANT #3: Step 4 - Insert NEUTRAL order summary message (readable by both customer and vendor)
  INSERT INTO public.messages (
    conversation_id,
    sender_actor_id,
    content,
    message_type
  ) VALUES (
    v_conversation_id,
    v_system_bot_id::TEXT,
    '🛒 Order #' || v_order_id || 
    ' — ' || COALESCE(v_item_name, 'Item') || 
    ' × ' || COALESCE(p_quantity::text, '1') || 
    ' | ZMW ' || COALESCE(v_total_amount::text, '0'),
    'system_receipt'
  );

  -- SEPARATELY: Insert vendor-only notification (not a message — a notification row)
  -- Vendor learns about the order from notification bell, not from conversation thread
  IF v_vendor_actor_id IS NOT NULL THEN
    INSERT INTO public.notifications (
      recipient_actor_id,
      sender_actor_id,
      type,
      title,
      body,
      metadata
    ) VALUES (
      v_vendor_actor_id,
      v_system_bot_id,
      'new_order',
      'New Order #' || v_order_id,
      COALESCE(v_item_name, 'Item') || 
      ' × ' || COALESCE(p_quantity::text, '1') || 
      ' — ZMW ' || COALESCE(v_total_amount::text, '0') ||
      '. Tap to view.',
      jsonb_build_object(
        'order_id', v_order_id,
        'conversation_id', v_conversation_id,
        'total_amount', v_total_amount,
        'customer_name', p_customer_name
      )
    );
  END IF;

  -- Log to server logs for debugging (INVARIANT #7)
  RAISE LOG '[secure_place_order] INVARIANT #1 SATISFIED: Order=%, Conversation=%, TrackingToken=%',
    v_order_id, v_conversation_id, v_tracking_token;

  -- Return success with conversation_id included
  RETURN QUERY SELECT
    v_order_id::BIGINT,
    v_conversation_id::UUID,
    v_total_amount::NUMERIC,
    v_otp_code::TEXT,
    v_tracking_token::UUID,
    'success'::TEXT,
    'Order placed successfully'::TEXT;

EXCEPTION WHEN OTHERS THEN
  RAISE LOG '[secure_place_order] EXCEPTION: %', SQLERRM;
  RETURN QUERY SELECT
    NULL::BIGINT,
    NULL::UUID,
    NULL::NUMERIC,
    v_otp_code,
    NULL::UUID,
    'error'::TEXT,
    ('Database error: ' || SQLERRM)::TEXT;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant execute to all roles
GRANT EXECUTE ON FUNCTION public.secure_place_order(
  UUID, BIGINT, BIGINT, BIGINT, INT, TEXT, TEXT, TEXT, DATE, TEXT, TEXT
) TO anon, authenticated;

-- =====================================================================
-- Ensure notifications table exists with required columns
-- =====================================================================

-- Create notifications table if it doesn't exist
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_actor_id UUID NOT NULL,
  sender_actor_id UUID,
  type TEXT NOT NULL,
  title TEXT,
  body TEXT,
  metadata JSONB,
  read_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_notifications_recipient_id 
  ON public.notifications(recipient_actor_id);
CREATE INDEX IF NOT EXISTS idx_notifications_created_at 
  ON public.notifications(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_read_at 
  ON public.notifications(read_at);

-- Enable RLS
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- RLS Policy: Users can view their own notifications
CREATE POLICY "Users can view their own notifications" ON public.notifications
  FOR SELECT USING (
    recipient_actor_id = auth.uid()::UUID OR
    recipient_actor_id::TEXT = auth.uid()::TEXT
  );

-- RLS Policy: System can insert notifications
CREATE POLICY "System can insert notifications" ON public.notifications
  FOR INSERT WITH CHECK (true);

-- RLS Policy: Users can update their own notifications
CREATE POLICY "Users can update their own notifications" ON public.notifications
  FOR UPDATE USING (
    recipient_actor_id = auth.uid()::UUID OR
    recipient_actor_id::TEXT = auth.uid()::TEXT
  );

-- =====================================================================
-- Migration complete
-- The shared conversation thread now contains:
--   - NEUTRAL order summary (readable by both customer and vendor)
--   - No customer-facing instructions
--   - No vendor-specific action items
--
-- Vendor learns about new orders through:
--   - Notification bell (notifications table)
--   - Conversation thread shows neutral order context
-- =====================================================================
