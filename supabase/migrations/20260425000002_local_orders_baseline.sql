-- =====================================================================
-- MIGRATION: Local orders table baseline
-- Purpose: Reconstruct the pre-existing public.orders baseline that the
--          linked production project created manually from docs/migrations.
--          Supabase CLI applies only supabase/migrations in version order;
--          without this baseline, 20260605000000 fails with
--          relation "public.orders" does not exist (42P01).
-- Safe on remote: CREATE TABLE IF NOT EXISTS is a no-op where orders exists.
-- =====================================================================

CREATE TABLE IF NOT EXISTS public.orders (
  id bigserial PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  customer_phone_legacy text,
  total_price numeric(12,2),
  status text DEFAULT 'pending',
  item_id bigint,
  sme_id bigint,
  node_id bigint,
  rider_id bigint,
  runner_id bigint,
  is_resold_item boolean DEFAULT false,
  system_fee numeric(12,2) DEFAULT 3,
  hive_skim_amount numeric(12,2),
  buyer_id uuid,
  delivery_status text DEFAULT 'pending',
  assigned_runner_id uuid,
  otp_verified boolean DEFAULT false,
  delivered_at timestamp without time zone,
  otp_code text,
  assigned_at timestamptz,
  picked_up_at timestamptz,
  buyer_name text,
  buyer_phone text,
  delivery_lat double precision,
  delivery_long double precision,
  dropoff_lat double precision,
  dropoff_long double precision,
  local_landmark_note text,
  route_geometry jsonb,
  route_eta_mins bigint,
  distance_km double precision,
  customer_name text,
  customer_phone text,
  delivery_address text,
  scheduled_date date,
  service_notes text,
  quantity integer DEFAULT 1,
  total_amount numeric(12,2),
  item_type text,
  store_id bigint,
  offer_id bigint,
  tracking_token uuid DEFAULT gen_random_uuid(),
  rider_user_id uuid,
  runner_user_id uuid,
  conversation_id uuid,
  customer_actor_id uuid,
  vendor_actor_id uuid,
  rider_actor_id uuid,
  grand_total numeric(12,2),
  delivery_fee numeric(12,2),
  parent_order_id bigint REFERENCES public.orders(id)
);

CREATE INDEX IF NOT EXISTS idx_orders_buyer_id ON public.orders(buyer_id);
CREATE INDEX IF NOT EXISTS idx_orders_sme_id ON public.orders(sme_id);
CREATE INDEX IF NOT EXISTS idx_orders_store_id ON public.orders(store_id);
CREATE INDEX IF NOT EXISTS idx_orders_item_id ON public.orders(item_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON public.orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON public.orders(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_customer_phone ON public.orders(customer_phone);
CREATE INDEX IF NOT EXISTS idx_orders_customer_name ON public.orders(customer_name);
CREATE INDEX IF NOT EXISTS idx_orders_otp_code ON public.orders(otp_code);
CREATE INDEX IF NOT EXISTS idx_orders_node_id ON public.orders(node_id);
CREATE INDEX IF NOT EXISTS idx_orders_rider_id ON public.orders(rider_id);
CREATE INDEX IF NOT EXISTS idx_orders_tracking_token ON public.orders(tracking_token);

ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;

ANALYZE public.orders;
