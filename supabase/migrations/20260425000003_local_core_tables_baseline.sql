-- =====================================================================
-- MIGRATION: Local core tables baseline (reconstructed from remote schema)
-- Purpose: supabase/migrations never created the core tables that were
--          built manually on production. Replaying the applied migration
--          queue locally fails with 42P01 on sme_stores/profiles/etc.
--          This structural-only baseline (no data, no policies/functions)
--          mirrors remote public table definitions so local db reset can
--          dry-run the full migration history.
-- Safe on remote: every statement is IF NOT EXISTS / duplicate_object.
-- =====================================================================

CREATE TABLE IF NOT EXISTS public.actors (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "type" text NOT NULL,
  "profile_id" uuid,
  "guest_session_id" uuid,
  "display_name" text,
  "avatar_url" text,
  "created_at" timestamp with time zone DEFAULT now(),
  "is_system" boolean DEFAULT false,
  "store_id" bigint,
  "rider_id" bigint,
  "phone" text,
  "is_guest" boolean NOT NULL DEFAULT false
);

CREATE TABLE IF NOT EXISTS public.commission_ledger (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "order_id" bigint NOT NULL,
  "source" text NOT NULL,
  "amount" numeric NOT NULL,
  "type" text NOT NULL DEFAULT 'commission'::text,
  "reference_id" uuid,
  "metadata" jsonb DEFAULT '{}'::jsonb,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.community_members (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "community_id" uuid NOT NULL,
  "user_id" uuid NOT NULL,
  "role" text NOT NULL DEFAULT 'member'::text,
  "joined_at" timestamp with time zone DEFAULT now(),
  "left_at" timestamp with time zone
);

CREATE TABLE IF NOT EXISTS public.community_messages (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "community_id" uuid NOT NULL,
  "sender_id" text NOT NULL,
  "content" text,
  "message_type" text DEFAULT 'text'::text,
  "created_at" timestamp with time zone DEFAULT now(),
  "updated_at" timestamp with time zone DEFAULT now(),
  "deleted_at" timestamp with time zone,
  "expires_at" timestamp with time zone
);

CREATE TABLE IF NOT EXISTS public.community_settings (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "community_id" uuid NOT NULL,
  "moderation_level" text DEFAULT 'moderate'::text,
  "auto_delete_policy" interval DEFAULT '90 days'::interval,
  "posting_permissions" text DEFAULT 'members_only'::text,
  "created_at" timestamp with time zone DEFAULT now(),
  "updated_at" timestamp with time zone DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.conversation_settings (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "conversation_id" uuid NOT NULL,
  "user_id" uuid NOT NULL,
  "is_muted" boolean DEFAULT false,
  "is_archived" boolean DEFAULT false,
  "pinned_at" timestamp with time zone,
  "notifications_enabled" boolean DEFAULT true,
  "created_at" timestamp with time zone DEFAULT now(),
  "updated_at" timestamp with time zone DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.conversations (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "participant_1" uuid NOT NULL,
  "participant_2" uuid NOT NULL,
  "created_at" timestamp with time zone DEFAULT now(),
  "order_id" bigint,
  "guest_tracking_token" text,
  "last_message_at" timestamp with time zone DEFAULT now(),
  "last_message" text,
  "context_item_id" integer,
  "deleted_at" timestamp with time zone,
  "is_muted" boolean DEFAULT false,
  "is_archived" boolean DEFAULT false,
  "pinned_at" timestamp with time zone,
  "expires_at" timestamp with time zone,
  "metadata" jsonb DEFAULT '{}'::jsonb
);

CREATE TABLE IF NOT EXISTS public.couriers (
  "id" bigint NOT NULL GENERATED ALWAYS AS IDENTITY,
  "profile_id" uuid NOT NULL,
  "vehicle_type" text NOT NULL,
  "license_plate" text,
  "is_available" boolean NOT NULL DEFAULT false,
  "tax_debt" numeric NOT NULL DEFAULT 0.0000,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.deliveries (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "order_id" bigint,
  "rider_id" uuid,
  "status" text DEFAULT 'pending'::text,
  "pickup_lat" double precision,
  "pickup_lng" double precision,
  "dropoff_lat" double precision,
  "dropoff_lng" double precision,
  "eta_minutes" bigint,
  "distance_km" double precision,
  "route_geometry" jsonb,
  "navigation_steps" jsonb,
  "assigned_at" timestamp with time zone DEFAULT now(),
  "picked_up_at" timestamp with time zone,
  "delivered_at" timestamp with time zone,
  "offered_at" timestamp with time zone
);

CREATE TABLE IF NOT EXISTS public.device_tokens (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "actor_id" uuid,
  "token" text NOT NULL,
  "platform" text,
  "created_at" timestamp with time zone DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.events (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "type" text NOT NULL,
  "actor_id" uuid,
  "entity_id" uuid,
  "metadata" jsonb,
  "created_at" timestamp with time zone DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.fleet_location_traces (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "auth_user_id" uuid DEFAULT auth.uid(),
  "rider_id" bigint,
  "runner_id" bigint,
  "order_id" bigint,
  "latitude" double precision NOT NULL,
  "longitude" double precision NOT NULL,
  "bearing" double precision DEFAULT 0,
  "speed" double precision DEFAULT 0,
  "recorded_at" timestamp with time zone DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.hive_catalogue (
  "id" bigint NOT NULL GENERATED ALWAYS AS IDENTITY,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "product_name" text,
  "price" numeric,
  "old_price" numeric,
  "category" text,
  "stock_count" bigint,
  "image_url" text,
  "sme_id" bigint,
  "item_type" text,
  "unit" text,
  "is_mobile" boolean,
  "fulfillment_type" text,
  "digital_payload" text,
  "digital_vault" text,
  "auto_dispatch" boolean,
  "logistics_needed" text,
  "allow_mobile_service" boolean,
  "wholesale_price" numeric,
  "allow_reselling" boolean,
  "resell_code" text,
  "promo_code" text,
  "promo_discount" numeric,
  "is_wholesale" boolean DEFAULT false,
  "is_wholesale_enabled" boolean DEFAULT false,
  "track_inventory" boolean DEFAULT true,
  "stock_quantity" integer DEFAULT 0,
  "low_stock_threshold" integer DEFAULT 5,
  "is_active" boolean DEFAULT true,
  "description" text,
  "duration" text,
  "location_type" text,
  "discount_type" text,
  "discount_value" numeric,
  "is_featured" boolean DEFAULT false,
  "store_custom_category" text,
  "media_gallery" text[] DEFAULT '{}'::text[],
  "variants" jsonb DEFAULT '[]'::jsonb,
  "rating" numeric DEFAULT 0,
  "review_count" numeric DEFAULT 0,
  "allow_squad_purchasing" boolean DEFAULT false,
  "squad_discount_type" text DEFAULT 'percentage'::text,
  "squad_discount_value" numeric DEFAULT 0,
  "squad_min_size" bigint DEFAULT 2,
  "squad_time_limit_hours" bigint DEFAULT 24,
  "squad_enabled" boolean DEFAULT false,
  "squad_size" bigint DEFAULT 2,
  "squad_timer_minutes" bigint DEFAULT 1440,
  "video_url" text,
  "is_boosted" boolean DEFAULT false,
  "daily_boost_budget" numeric DEFAULT 0,
  "promotion_tags" text[] DEFAULT ARRAY[]::text[]
);

CREATE TABLE IF NOT EXISTS public.hive_ledger (
  "id" bigint NOT NULL GENERATED ALWAYS AS IDENTITY,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "transaction_type" text,
  "amount" numeric,
  "order_id" bigint,
  "product_id" bigint,
  "user_id" uuid
);

CREATE TABLE IF NOT EXISTS public.hive_nodes (
  "id" bigint NOT NULL GENERATED ALWAYS AS IDENTITY,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "node_name" text,
  "location_description" text,
  "manager_phone numbeer/whatsapp" text,
  "lat" double precision,
  "long" double precision,
  "is_verified" boolean NOT NULL DEFAULT false,
  "balance" numeric DEFAULT '0'::double precision
);

CREATE TABLE IF NOT EXISTS public.hive_wallets (
  "id" bigint NOT NULL GENERATED BY DEFAULT AS IDENTITY,
  "user_id" uuid,
  "user_role" text NOT NULL,
  "available_balance" numeric NOT NULL DEFAULT 0.00,
  "escrow_locked_balance" numeric NOT NULL DEFAULT 0.00,
  "updated_at" timestamp with time zone DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.message_attachments (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "message_id" uuid NOT NULL,
  "file_name" text NOT NULL,
  "file_type" text NOT NULL,
  "file_size" integer NOT NULL,
  "file_url" text NOT NULL,
  "thumbnail_url" text,
  "uploaded_by" uuid NOT NULL,
  "created_at" timestamp with time zone DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.message_search_index (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "message_id" uuid NOT NULL,
  "conversation_id" uuid NOT NULL,
  "sender_id" text NOT NULL,
  "content" text,
  "search_vector" tsvector,
  "created_at" timestamp with time zone DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.messages (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "conversation_id" uuid NOT NULL,
  "sender_actor_id" uuid NOT NULL,
  "content" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now(),
  "message_type" text DEFAULT 'text'::text,
  "product_data" jsonb,
  "sender_id" text,
  "deleted_at" timestamp with time zone,
  "is_edited" boolean DEFAULT false,
  "edited_at" timestamp with time zone,
  "expires_at" timestamp with time zone,
  "metadata" jsonb DEFAULT '{}'::jsonb
);

CREATE TABLE IF NOT EXISTS public.notifications (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "recipient_actor_id" uuid NOT NULL,
  "sender_actor_id" uuid,
  "type" text NOT NULL,
  "title" text,
  "body" text,
  "metadata" jsonb DEFAULT '{}'::jsonb,
  "read" boolean DEFAULT false,
  "created_at" timestamp with time zone DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.offers (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "sme_id" uuid NOT NULL,
  "name" text,
  "description" text,
  "price" numeric,
  "image_url" text,
  "item_type" text,
  "duration" text,
  "location_type" text,
  "created_at" timestamp without time zone DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.orders (
  "id" bigint NOT NULL GENERATED ALWAYS AS IDENTITY,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "customer_phone_legacy" text,
  "total_price" numeric,
  "status" text,
  "item_id" bigint,
  "sme_id" bigint,
  "node_id" bigint,
  "rider_id" bigint,
  "runner_id" bigint,
  "is_resold_item" boolean,
  "system_fee" numeric DEFAULT '3'::double precision,
  "hive_skim_amount" numeric,
  "buyer_id" uuid,
  "delivery_status" text DEFAULT 'pending'::text,
  "assigned_runner_id" uuid,
  "otp_verified" boolean DEFAULT false,
  "delivered_at" timestamp without time zone,
  "otp_code" text,
  "assigned_at" timestamp with time zone,
  "picked_up_at" timestamp with time zone,
  "buyer_name" text,
  "buyer_phone" text,
  "delivery_lat" double precision,
  "delivery_long" double precision,
  "dropoff_lat" double precision,
  "dropoff_long" double precision,
  "local_landmark_note" text,
  "route_geometry" jsonb,
  "route_eta_mins" bigint,
  "distance_km" double precision,
  "customer_name" text,
  "customer_phone" text,
  "delivery_address" text,
  "scheduled_date" date,
  "service_notes" text,
  "quantity" integer DEFAULT 1,
  "total_amount" numeric,
  "item_type" text,
  "store_id" bigint,
  "offer_id" bigint,
  "tracking_token" uuid DEFAULT gen_random_uuid(),
  "rider_user_id" uuid,
  "runner_user_id" uuid,
  "conversation_id" uuid,
  "customer_actor_id" uuid,
  "vendor_actor_id" uuid,
  "rider_actor_id" uuid,
  "grand_total" numeric,
  "delivery_fee" numeric,
  "parent_order_id" bigint
);

CREATE TABLE IF NOT EXISTS public.orders_v2 (
  "id" bigint NOT NULL GENERATED ALWAYS AS IDENTITY,
  "tracking_token" uuid NOT NULL DEFAULT gen_random_uuid(),
  "customer_id" uuid NOT NULL,
  "store_id" bigint NOT NULL,
  "total_amount" numeric NOT NULL,
  "system_fee" numeric NOT NULL DEFAULT 0,
  "hive_skim_amount" numeric NOT NULL DEFAULT 0,
  "status" text NOT NULL DEFAULT 'pending'::text,
  "delivery_status" text NOT NULL DEFAULT 'unassigned'::text,
  "delivery_address" text NOT NULL,
  "otp_code" text NOT NULL,
  "otp_verified" boolean NOT NULL DEFAULT false,
  "assigned_courier_id" bigint,
  "item_id" bigint,
  "item_type" text,
  "quantity" integer,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "assigned_at" timestamp with time zone,
  "picked_up_at" timestamp with time zone,
  "delivered_at" timestamp with time zone
);

CREATE TABLE IF NOT EXISTS public.profiles (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "user_id" uuid NOT NULL,
  "full_name" text,
  "phone" text,
  "role" text NOT NULL DEFAULT 'customer'::text,
  "preferences" text[] DEFAULT '{}'::text[],
  "zmw_balance" numeric DEFAULT 0,
  "available_orders" numeric DEFAULT 0,
  "business_type" text,
  "service_fulfillment" text,
  "gig_role" text,
  "wholesale_category" text,
  "wholesale_category_other" text,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "delivery_tokens" bigint DEFAULT 0,
  "referral_code" text,
  "referred_by" text,
  "loyalty_tier" text DEFAULT 'hustler'::text,
  "total_referrals" bigint DEFAULT 0,
  "order_capacity" bigint DEFAULT 50,
  "pulse_credits" bigint DEFAULT 50,
  "current_lat" double precision,
  "current_long" double precision,
  "is_online" boolean DEFAULT false,
  "last_location_update" timestamp with time zone,
  "vehicle_type" text DEFAULT 'runner'::text,
  "bearing" double precision DEFAULT 0,
  "loyalty_points" bigint DEFAULT 0,
  "cashback_balance" numeric DEFAULT 0,
  "lifetime_spend" numeric DEFAULT 0,
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.pulse_ledger (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "user_id" uuid,
  "order_id" bigint,
  "amount" bigint NOT NULL,
  "type" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.read_receipts (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "message_id" uuid NOT NULL,
  "user_id" uuid NOT NULL,
  "read_at" timestamp with time zone DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.rider_profiles (
  "actor_id" uuid NOT NULL,
  "current_lat" numeric,
  "current_lng" numeric,
  "is_available" boolean NOT NULL DEFAULT true,
  "vehicle_type" text,
  "rating" numeric NOT NULL DEFAULT 5.0,
  "last_location_update" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.riders (
  "id" bigint NOT NULL GENERATED ALWAYS AS IDENTITY,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "rider_name" text,
  "license_plate" text,
  "whatsapp_number" text,
  "current_lat" numeric DEFAULT '0'::double precision,
  "current_long" numeric DEFAULT '0'::double precision,
  "is_available" boolean,
  "tax_debt" numeric
);

CREATE TABLE IF NOT EXISTS public.runners (
  "id" bigint NOT NULL GENERATED ALWAYS AS IDENTITY,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "runner_name" text,
  "is_active" boolean,
  "current_lat" double precision,
  "current_long" double precision,
  "tax_debt" numeric
);

CREATE TABLE IF NOT EXISTS public.sme_stores (
  "id" bigint NOT NULL GENERATED ALWAYS AS IDENTITY,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "brand_name" text,
  "whatsapp_number" text,
  "prepaid_credits" numeric,
  "message_debt" numeric DEFAULT '0'::double precision,
  "business_type" text,
  "description" text,
  "banner_url" text,
  "owner_user_id" uuid NOT NULL,
  "store_slug" text,
  "draft_data" jsonb DEFAULT '{}'::jsonb,
  "is_published" boolean DEFAULT false,
  "logo_url" text,
  "storefront_config" jsonb DEFAULT '{}'::jsonb,
  "zero_fee_runs" bigint DEFAULT 0,
  "hero_title" text,
  "hero_subtitle" text,
  "lat" numeric,
  "lng" numeric,
  "published_revision" bigint NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.store_reviews (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "store_id" bigint NOT NULL,
  "customer_id" uuid NOT NULL,
  "rating" numeric NOT NULL,
  "review_text" text,
  "created_at" timestamp with time zone DEFAULT now(),
  "updated_at" timestamp with time zone DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.storefront_drafts (
  "store_id" bigint NOT NULL,
  "snapshot" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "base_published_revision" bigint NOT NULL DEFAULT 0,
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_by" uuid NOT NULL
);

CREATE TABLE IF NOT EXISTS public.sub_orders (
  "id" bigint NOT NULL GENERATED BY DEFAULT AS IDENTITY,
  "order_id" bigint NOT NULL,
  "store_id" bigint NOT NULL,
  "status" text NOT NULL DEFAULT 'pending'::text,
  "subtotal" numeric NOT NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.vendor_cloned_items (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "vendor_id" uuid NOT NULL,
  "catalogue_item_id" bigint NOT NULL,
  "markup_price" numeric NOT NULL,
  "is_active" boolean DEFAULT true,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.vendor_communities (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "vendor_id" uuid NOT NULL,
  "name" text NOT NULL,
  "description" text,
  "logo_url" text,
  "is_public" boolean DEFAULT false,
  "member_count" integer DEFAULT 0,
  "created_at" timestamp with time zone DEFAULT now(),
  "updated_at" timestamp with time zone DEFAULT now(),
  "deleted_at" timestamp with time zone
);

CREATE TABLE IF NOT EXISTS public.wallet_transactions (
  "id" bigint NOT NULL GENERATED BY DEFAULT AS IDENTITY,
  "wallet_id" bigint,
  "order_id" bigint,
  "amount" numeric NOT NULL,
  "transaction_type" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now()
);

-- Align tables created by earlier applied migrations with remote columns
ALTER TABLE public.conversations ADD COLUMN IF NOT EXISTS "id" uuid NOT NULL DEFAULT gen_random_uuid();
ALTER TABLE public.conversations ADD COLUMN IF NOT EXISTS "participant_1" uuid NOT NULL;
ALTER TABLE public.conversations ADD COLUMN IF NOT EXISTS "participant_2" uuid NOT NULL;
ALTER TABLE public.conversations ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now();
ALTER TABLE public.conversations ADD COLUMN IF NOT EXISTS "order_id" bigint;
ALTER TABLE public.conversations ADD COLUMN IF NOT EXISTS "guest_tracking_token" text;
ALTER TABLE public.conversations ADD COLUMN IF NOT EXISTS "last_message_at" timestamp with time zone DEFAULT now();
ALTER TABLE public.conversations ADD COLUMN IF NOT EXISTS "last_message" text;
ALTER TABLE public.conversations ADD COLUMN IF NOT EXISTS "context_item_id" integer;
ALTER TABLE public.conversations ADD COLUMN IF NOT EXISTS "deleted_at" timestamp with time zone;
ALTER TABLE public.conversations ADD COLUMN IF NOT EXISTS "is_muted" boolean DEFAULT false;
ALTER TABLE public.conversations ADD COLUMN IF NOT EXISTS "is_archived" boolean DEFAULT false;
ALTER TABLE public.conversations ADD COLUMN IF NOT EXISTS "pinned_at" timestamp with time zone;
ALTER TABLE public.conversations ADD COLUMN IF NOT EXISTS "expires_at" timestamp with time zone;
ALTER TABLE public.conversations ADD COLUMN IF NOT EXISTS "metadata" jsonb DEFAULT '{}'::jsonb;

ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS "id" uuid NOT NULL DEFAULT gen_random_uuid();
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS "conversation_id" uuid NOT NULL;
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS "sender_actor_id" uuid NOT NULL;
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS "content" text NOT NULL;
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now();
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS "message_type" text DEFAULT 'text'::text;
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS "product_data" jsonb;
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS "sender_id" text;
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS "deleted_at" timestamp with time zone;
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS "is_edited" boolean DEFAULT false;
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS "edited_at" timestamp with time zone;
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS "expires_at" timestamp with time zone;
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS "metadata" jsonb DEFAULT '{}'::jsonb;

ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS "id" bigint NOT NULL;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone NOT NULL DEFAULT now();
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS "customer_phone_legacy" text;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS "total_price" numeric;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS "status" text;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS "item_id" bigint;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS "sme_id" bigint;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS "node_id" bigint;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS "rider_id" bigint;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS "runner_id" bigint;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS "is_resold_item" boolean;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS "system_fee" numeric DEFAULT '3'::double precision;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS "hive_skim_amount" numeric;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS "buyer_id" uuid;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS "delivery_status" text DEFAULT 'pending'::text;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS "assigned_runner_id" uuid;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS "otp_verified" boolean DEFAULT false;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS "delivered_at" timestamp without time zone;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS "otp_code" text;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS "assigned_at" timestamp with time zone;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS "picked_up_at" timestamp with time zone;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS "buyer_name" text;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS "buyer_phone" text;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS "delivery_lat" double precision;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS "delivery_long" double precision;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS "dropoff_lat" double precision;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS "dropoff_long" double precision;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS "local_landmark_note" text;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS "route_geometry" jsonb;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS "route_eta_mins" bigint;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS "distance_km" double precision;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS "customer_name" text;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS "customer_phone" text;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS "delivery_address" text;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS "scheduled_date" date;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS "service_notes" text;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS "quantity" integer DEFAULT 1;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS "total_amount" numeric;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS "item_type" text;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS "store_id" bigint;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS "offer_id" bigint;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS "tracking_token" uuid DEFAULT gen_random_uuid();
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS "rider_user_id" uuid;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS "runner_user_id" uuid;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS "conversation_id" uuid;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS "customer_actor_id" uuid;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS "vendor_actor_id" uuid;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS "rider_actor_id" uuid;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS "grand_total" numeric;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS "delivery_fee" numeric;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS "parent_order_id" bigint;

-- Remote enables RLS on all public tables
ALTER TABLE public.actors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commission_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversation_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.couriers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.deliveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.device_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fleet_location_traces ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hive_catalogue ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hive_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hive_nodes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hive_wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.message_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.message_search_index ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders_v2 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pulse_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.read_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rider_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.riders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.runners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sme_stores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.storefront_drafts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sub_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vendor_cloned_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vendor_communities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wallet_transactions ENABLE ROW LEVEL SECURITY;

-- Constraints (PK / UNIQUE / FK / CHECK), idempotent
DO $$ BEGIN
  ALTER TABLE public.actors ADD CONSTRAINT "actors_pkey" PRIMARY KEY (id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.commission_ledger ADD CONSTRAINT "commission_ledger_pkey" PRIMARY KEY (id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.community_members ADD CONSTRAINT "community_members_pkey" PRIMARY KEY (id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.community_messages ADD CONSTRAINT "community_messages_pkey" PRIMARY KEY (id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.community_settings ADD CONSTRAINT "community_settings_pkey" PRIMARY KEY (id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.conversation_settings ADD CONSTRAINT "conversation_settings_pkey" PRIMARY KEY (id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.couriers ADD CONSTRAINT "couriers_pkey" PRIMARY KEY (id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.deliveries ADD CONSTRAINT "deliveries_pkey" PRIMARY KEY (id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.device_tokens ADD CONSTRAINT "device_tokens_pkey" PRIMARY KEY (id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.events ADD CONSTRAINT "events_pkey" PRIMARY KEY (id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.fleet_location_traces ADD CONSTRAINT "fleet_location_traces_pkey" PRIMARY KEY (id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.hive_catalogue ADD CONSTRAINT "hive_catalogue_pkey" PRIMARY KEY (id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.hive_ledger ADD CONSTRAINT "hive_ledger_pkey" PRIMARY KEY (id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.hive_nodes ADD CONSTRAINT "hive_nodes_pkey" PRIMARY KEY (id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.hive_wallets ADD CONSTRAINT "hive_wallets_pkey" PRIMARY KEY (id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.message_attachments ADD CONSTRAINT "message_attachments_pkey" PRIMARY KEY (id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.message_search_index ADD CONSTRAINT "message_search_index_pkey" PRIMARY KEY (id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.notifications ADD CONSTRAINT "notifications_pkey" PRIMARY KEY (id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.offers ADD CONSTRAINT "offers_pkey" PRIMARY KEY (id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.orders_v2 ADD CONSTRAINT "orders_v2_pkey" PRIMARY KEY (id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.profiles ADD CONSTRAINT "profiles_pkey" PRIMARY KEY (id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.pulse_ledger ADD CONSTRAINT "pulse_ledger_pkey" PRIMARY KEY (id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.read_receipts ADD CONSTRAINT "read_receipts_pkey" PRIMARY KEY (id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.rider_profiles ADD CONSTRAINT "rider_profiles_pkey" PRIMARY KEY (actor_id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.riders ADD CONSTRAINT "riders_pkey" PRIMARY KEY (id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.runners ADD CONSTRAINT "runners_pkey" PRIMARY KEY (id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.sme_stores ADD CONSTRAINT "sme_stores_pkey" PRIMARY KEY (id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.store_reviews ADD CONSTRAINT "store_reviews_pkey" PRIMARY KEY (id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.storefront_drafts ADD CONSTRAINT "storefront_drafts_pkey" PRIMARY KEY (store_id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.sub_orders ADD CONSTRAINT "sub_orders_pkey" PRIMARY KEY (id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.vendor_cloned_items ADD CONSTRAINT "vendor_cloned_items_pkey" PRIMARY KEY (id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.vendor_communities ADD CONSTRAINT "vendor_communities_pkey" PRIMARY KEY (id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.wallet_transactions ADD CONSTRAINT "wallet_transactions_pkey" PRIMARY KEY (id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.actors ADD CONSTRAINT "actors_profile_id_unique" UNIQUE (profile_id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.actors ADD CONSTRAINT "actors_rider_id_unique" UNIQUE (rider_id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.actors ADD CONSTRAINT "actors_store_id_unique" UNIQUE (store_id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.community_members ADD CONSTRAINT "community_members_community_id_user_id_key" UNIQUE (community_id, user_id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.community_settings ADD CONSTRAINT "community_settings_community_id_key" UNIQUE (community_id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.conversation_settings ADD CONSTRAINT "conversation_settings_conversation_id_user_id_key" UNIQUE (conversation_id, user_id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.couriers ADD CONSTRAINT "couriers_license_plate_key" UNIQUE (license_plate);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.couriers ADD CONSTRAINT "couriers_profile_id_key" UNIQUE (profile_id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.hive_wallets ADD CONSTRAINT "hive_wallets_user_id_key" UNIQUE (user_id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.message_search_index ADD CONSTRAINT "message_search_index_message_id_key" UNIQUE (message_id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.orders ADD CONSTRAINT "orders_tracking_token_key" UNIQUE (tracking_token);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.orders_v2 ADD CONSTRAINT "orders_v2_tracking_token_key" UNIQUE (tracking_token);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.profiles ADD CONSTRAINT "profiles_referral_code_key" UNIQUE (referral_code);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.profiles ADD CONSTRAINT "profiles_user_id_key" UNIQUE (user_id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.read_receipts ADD CONSTRAINT "read_receipts_message_id_user_id_key" UNIQUE (message_id, user_id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.sme_stores ADD CONSTRAINT "unique_owner" UNIQUE (owner_user_id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.store_reviews ADD CONSTRAINT "store_reviews_store_id_customer_id_key" UNIQUE (store_id, customer_id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.actors ADD CONSTRAINT "actors_profile_id_fkey" FOREIGN KEY (profile_id) REFERENCES profiles(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.actors ADD CONSTRAINT "actors_rider_id_fkey" FOREIGN KEY (rider_id) REFERENCES riders(id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.actors ADD CONSTRAINT "actors_store_id_fkey" FOREIGN KEY (store_id) REFERENCES sme_stores(id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.commission_ledger ADD CONSTRAINT "commission_ledger_order_id_fkey" FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.community_members ADD CONSTRAINT "community_members_community_id_fkey" FOREIGN KEY (community_id) REFERENCES vendor_communities(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.community_messages ADD CONSTRAINT "community_messages_community_id_fkey" FOREIGN KEY (community_id) REFERENCES vendor_communities(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.community_settings ADD CONSTRAINT "community_settings_community_id_fkey" FOREIGN KEY (community_id) REFERENCES vendor_communities(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.conversation_settings ADD CONSTRAINT "conversation_settings_conversation_id_fkey" FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.conversations ADD CONSTRAINT "conversations_order_id_fkey" FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.conversations ADD CONSTRAINT "conversations_participant_1_fkey" FOREIGN KEY (participant_1) REFERENCES actors(id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.conversations ADD CONSTRAINT "conversations_participant_2_fkey" FOREIGN KEY (participant_2) REFERENCES actors(id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.couriers ADD CONSTRAINT "couriers_profile_id_fkey" FOREIGN KEY (profile_id) REFERENCES profiles(id) ON DELETE RESTRICT;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.deliveries ADD CONSTRAINT "deliveries_order_id_fkey" FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.deliveries ADD CONSTRAINT "deliveries_rider_id_fkey" FOREIGN KEY (rider_id) REFERENCES profiles(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.device_tokens ADD CONSTRAINT "device_tokens_actor_id_fkey" FOREIGN KEY (actor_id) REFERENCES actors(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.events ADD CONSTRAINT "events_actor_id_fkey" FOREIGN KEY (actor_id) REFERENCES actors(id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.fleet_location_traces ADD CONSTRAINT "fleet_location_traces_order_id_fkey" FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.fleet_location_traces ADD CONSTRAINT "fleet_location_traces_rider_id_fkey" FOREIGN KEY (rider_id) REFERENCES riders(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.fleet_location_traces ADD CONSTRAINT "fleet_location_traces_runner_id_fkey" FOREIGN KEY (runner_id) REFERENCES runners(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.hive_catalogue ADD CONSTRAINT "hive_catalogue_sme_id_fkey" FOREIGN KEY (sme_id) REFERENCES sme_stores(id) ON UPDATE CASCADE ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.hive_ledger ADD CONSTRAINT "hive_ledger_order_id_fkey" FOREIGN KEY (order_id) REFERENCES orders(id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.hive_ledger ADD CONSTRAINT "hive_ledger_product_id_fkey" FOREIGN KEY (product_id) REFERENCES sme_stores(id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.hive_wallets ADD CONSTRAINT "hive_wallets_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE RESTRICT;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.message_attachments ADD CONSTRAINT "message_attachments_message_id_fkey" FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.message_search_index ADD CONSTRAINT "message_search_index_message_id_fkey" FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.messages ADD CONSTRAINT "messages_conversation_id_fkey" FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.messages ADD CONSTRAINT "messages_sender_actor_id_fkey" FOREIGN KEY (sender_actor_id) REFERENCES actors(id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.notifications ADD CONSTRAINT "notifications_recipient_actor_id_fkey" FOREIGN KEY (recipient_actor_id) REFERENCES actors(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.notifications ADD CONSTRAINT "notifications_sender_actor_id_fkey" FOREIGN KEY (sender_actor_id) REFERENCES actors(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.orders ADD CONSTRAINT "orders_conversation_id_fkey" FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.orders ADD CONSTRAINT "orders_customer_actor_id_fkey" FOREIGN KEY (customer_actor_id) REFERENCES actors(id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.orders ADD CONSTRAINT "orders_item_id_fkey" FOREIGN KEY (item_id) REFERENCES hive_catalogue(id) ON UPDATE CASCADE ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.orders ADD CONSTRAINT "orders_node_id_fkey" FOREIGN KEY (node_id) REFERENCES hive_nodes(id) ON UPDATE CASCADE ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.orders ADD CONSTRAINT "orders_offer_id_fkey" FOREIGN KEY (offer_id) REFERENCES hive_catalogue(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.orders ADD CONSTRAINT "orders_parent_order_id_fkey" FOREIGN KEY (parent_order_id) REFERENCES orders(id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.orders ADD CONSTRAINT "orders_rider_actor_id_fkey" FOREIGN KEY (rider_actor_id) REFERENCES actors(id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.orders ADD CONSTRAINT "orders_rider_id_fkey" FOREIGN KEY (rider_id) REFERENCES riders(id) ON UPDATE CASCADE ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.orders ADD CONSTRAINT "orders_rider_user_id_fkey" FOREIGN KEY (rider_user_id) REFERENCES auth.users(id) ON UPDATE CASCADE ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.orders ADD CONSTRAINT "orders_runner_id_fkey" FOREIGN KEY (runner_id) REFERENCES runners(id) ON UPDATE CASCADE ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.orders ADD CONSTRAINT "orders_runner_user_id_fkey" FOREIGN KEY (runner_user_id) REFERENCES auth.users(id) ON UPDATE CASCADE ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.orders ADD CONSTRAINT "orders_store_id_fkey" FOREIGN KEY (store_id) REFERENCES sme_stores(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.orders ADD CONSTRAINT "orders_vendor_actor_id_fkey" FOREIGN KEY (vendor_actor_id) REFERENCES actors(id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.orders_v2 ADD CONSTRAINT "orders_v2_assigned_courier_id_fkey" FOREIGN KEY (assigned_courier_id) REFERENCES couriers(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.orders_v2 ADD CONSTRAINT "orders_v2_customer_id_fkey" FOREIGN KEY (customer_id) REFERENCES profiles(id) ON DELETE RESTRICT;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.orders_v2 ADD CONSTRAINT "orders_v2_item_id_fkey" FOREIGN KEY (item_id) REFERENCES hive_catalogue(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.orders_v2 ADD CONSTRAINT "orders_v2_store_id_fkey" FOREIGN KEY (store_id) REFERENCES sme_stores(id) ON DELETE RESTRICT;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.profiles ADD CONSTRAINT "profiles_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.pulse_ledger ADD CONSTRAINT "pulse_ledger_order_id_fkey" FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.pulse_ledger ADD CONSTRAINT "pulse_ledger_user_id_fkey" FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.read_receipts ADD CONSTRAINT "read_receipts_message_id_fkey" FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.rider_profiles ADD CONSTRAINT "rider_profiles_actor_id_fkey" FOREIGN KEY (actor_id) REFERENCES actors(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.store_reviews ADD CONSTRAINT "store_reviews_customer_id_fkey" FOREIGN KEY (customer_id) REFERENCES profiles(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.store_reviews ADD CONSTRAINT "store_reviews_store_id_fkey" FOREIGN KEY (store_id) REFERENCES sme_stores(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.storefront_drafts ADD CONSTRAINT "storefront_drafts_store_id_fkey" FOREIGN KEY (store_id) REFERENCES sme_stores(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.storefront_drafts ADD CONSTRAINT "storefront_drafts_updated_by_fkey" FOREIGN KEY (updated_by) REFERENCES auth.users(id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.sub_orders ADD CONSTRAINT "sub_orders_order_id_fkey" FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.sub_orders ADD CONSTRAINT "sub_orders_store_id_fkey" FOREIGN KEY (store_id) REFERENCES sme_stores(id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.vendor_cloned_items ADD CONSTRAINT "vendor_cloned_items_catalogue_item_id_fkey" FOREIGN KEY (catalogue_item_id) REFERENCES hive_catalogue(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.vendor_cloned_items ADD CONSTRAINT "vendor_cloned_items_vendor_id_fkey" FOREIGN KEY (vendor_id) REFERENCES auth.users(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.vendor_communities ADD CONSTRAINT "vendor_communities_vendor_id_fkey" FOREIGN KEY (vendor_id) REFERENCES actors(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.wallet_transactions ADD CONSTRAINT "wallet_transactions_order_id_fkey" FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE RESTRICT;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.wallet_transactions ADD CONSTRAINT "wallet_transactions_wallet_id_fkey" FOREIGN KEY (wallet_id) REFERENCES hive_wallets(id) ON DELETE RESTRICT;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.actors ADD CONSTRAINT "actors_type_check" CHECK ((type = ANY (ARRAY['customer'::text, 'vendor'::text, 'rider'::text, 'runner'::text, 'node'::text, 'system'::text, 'guest'::text])));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.commission_ledger ADD CONSTRAINT "commission_ledger_source_check" CHECK ((source = ANY (ARRAY['store_revenue'::text, 'rider_fee'::text])));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.commission_ledger ADD CONSTRAINT "commission_ledger_type_check" CHECK ((type = ANY (ARRAY['commission'::text, 'adjustment'::text])));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.couriers ADD CONSTRAINT "chk_tax_debt_positive" CHECK ((tax_debt >= (0)::numeric));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.couriers ADD CONSTRAINT "chk_vehicle_type" CHECK ((vehicle_type = ANY (ARRAY['bicycle'::text, 'motorbike'::text, 'foot'::text, 'vehicle'::text])));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.hive_wallets ADD CONSTRAINT "hive_wallets_available_balance_check" CHECK ((available_balance >= (0)::numeric));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.hive_wallets ADD CONSTRAINT "hive_wallets_escrow_locked_balance_check" CHECK ((escrow_locked_balance >= (0)::numeric));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.hive_wallets ADD CONSTRAINT "hive_wallets_user_role_check" CHECK ((user_role = ANY (ARRAY['wholesaler'::text, 'reseller'::text, 'rider'::text])));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.orders_v2 ADD CONSTRAINT "chk_delivery_status" CHECK ((delivery_status = ANY (ARRAY['unassigned'::text, 'assigned'::text, 'picked_up'::text, 'delivered'::text, 'failed'::text])));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.orders_v2 ADD CONSTRAINT "chk_order_amount" CHECK ((total_amount > (0)::numeric));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.orders_v2 ADD CONSTRAINT "chk_order_status" CHECK ((status = ANY (ARRAY['pending'::text, 'accepted'::text, 'processing'::text, 'dispatched'::text, 'delivered'::text, 'cancelled'::text])));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.profiles ADD CONSTRAINT "check_positive_capacity" CHECK ((order_capacity >= 0));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.profiles ADD CONSTRAINT "check_positive_pulse_credits" CHECK ((pulse_credits >= 0));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.profiles ADD CONSTRAINT "chk_positive_cashback" CHECK ((cashback_balance >= (0)::numeric));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.profiles ADD CONSTRAINT "chk_positive_zmw_balance" CHECK ((zmw_balance >= (0)::numeric));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.store_reviews ADD CONSTRAINT "store_reviews_rating_check" CHECK (((rating >= 0.5) AND (rating <= 5.0)));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.wallet_transactions ADD CONSTRAINT "wallet_transactions_transaction_type_check" CHECK ((transaction_type = ANY (ARRAY['escrow_lock'::text, 'escrow_release'::text, 'payout_withdrawal'::text])));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
