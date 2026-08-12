-- =====================================================================
-- MIGRATION: Store Reviews System and Branding Configuration
-- Purpose: Add store reviews table, RPCs, and extend storefront_config for branding
-- =====================================================================

-- =====================================================================
-- STEP 1: CREATE STORE_REVIEWS TABLE
-- =====================================================================

CREATE TABLE IF NOT EXISTS public.store_reviews (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    store_id BIGINT NOT NULL REFERENCES public.sme_stores(id) ON DELETE CASCADE,
    customer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    rating NUMERIC(2,1) NOT NULL CHECK (rating >= 0.5 AND rating <= 5.0),
    review_text TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    -- Ensure one review per customer per store
    UNIQUE(store_id, customer_id)
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_store_reviews_store_id ON public.store_reviews(store_id);
CREATE INDEX IF NOT EXISTS idx_store_reviews_customer_id ON public.store_reviews(customer_id);
CREATE INDEX IF NOT EXISTS idx_store_reviews_created_at ON public.store_reviews(created_at DESC);

-- Enable RLS (policies will be added when guest auth is implemented)
ALTER TABLE public.store_reviews ENABLE ROW LEVEL SECURITY;

-- Allow public read access to reviews
DROP POLICY IF EXISTS "Public can view store reviews" ON public.store_reviews;
CREATE POLICY "Public can view store reviews"
    ON public.store_reviews
    FOR SELECT
    TO anon, authenticated
    USING (true);

-- Allow authenticated users to insert their own reviews
DROP POLICY IF EXISTS "Customers can create reviews" ON public.store_reviews;
CREATE POLICY "Customers can create reviews"
    ON public.store_reviews
    FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid() = customer_id);

-- Allow customers to update their own reviews
DROP POLICY IF EXISTS "Customers can update their reviews" ON public.store_reviews;
CREATE POLICY "Customers can update their reviews"
    ON public.store_reviews
    FOR UPDATE
    TO authenticated
    USING (auth.uid() = customer_id)
    WITH CHECK (auth.uid() = customer_id);

-- Enable real-time for reviews
ALTER PUBLICATION supabase_realtime ADD TABLE public.store_reviews;

-- =====================================================================
-- STEP 2: RPC FUNCTION - SUBMIT STORE REVIEW
-- =====================================================================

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
    -- Verify customer has completed order from this store
    -- Check both orders_v2 and legacy orders tables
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
            AND buyer_id = p_customer_id 
            AND status = 'delivered'
        ) INTO v_has_order;
    END IF;

    IF NOT v_has_order THEN
        RETURN QUERY SELECT false, NULL::UUID, 'Must have completed order to review';
        RETURN;
    END IF;

    -- Validate rating
    IF p_rating < 0.5 OR p_rating > 5.0 THEN
        RETURN QUERY SELECT false, NULL::UUID, 'Rating must be between 0.5 and 5.0';
        RETURN;
    END IF;

    -- Upsert review (enforces unique constraint)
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

GRANT EXECUTE ON FUNCTION public.submit_store_review(BIGINT, UUID, NUMERIC, TEXT) TO anon, authenticated;

-- =====================================================================
-- STEP 3: RPC FUNCTION - FETCH STORE REVIEWS (PAGINATED)
-- =====================================================================

CREATE OR REPLACE FUNCTION public.get_store_reviews(
    p_store_id BIGINT,
    p_limit INT DEFAULT 10,
    p_offset INT DEFAULT 0
) RETURNS TABLE (
    id UUID,
    rating NUMERIC,
    review_text TEXT,
    customer_name TEXT,
    customer_avatar TEXT,
    created_at TIMESTAMPTZ
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        sr.id,
        sr.rating,
        sr.review_text,
        p.full_name as customer_name,
        p.avatar_url as customer_avatar,
        sr.created_at
    FROM public.store_reviews sr
    JOIN public.profiles p ON p.id = sr.customer_id
    WHERE sr.store_id = p_store_id
    ORDER BY sr.created_at DESC
    LIMIT p_limit OFFSET p_offset;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

GRANT EXECUTE ON FUNCTION public.get_store_reviews(BIGINT, INT, INT) TO anon, authenticated;

-- =====================================================================
-- STEP 4: RPC FUNCTION - GET STORE REVIEW STATS
-- =====================================================================

CREATE OR REPLACE FUNCTION public.get_store_review_stats(p_store_id BIGINT)
RETURNS TABLE (
    avg_rating NUMERIC,
    review_count INT,
    rating_distribution JSONB
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        ROUND(AVG(rating)::numeric, 1) as avg_rating,
        COUNT(*) as review_count,
        jsonb_object_agg(rating_bucket, cnt) as rating_distribution
    FROM (
        SELECT 
            rating,
            CASE 
                WHEN rating = 5 THEN '5'
                WHEN rating >= 4.5 THEN '4.5'
                WHEN rating >= 4 THEN '4'
                WHEN rating >= 3.5 THEN '3.5'
                WHEN rating >= 3 THEN '3'
                WHEN rating >= 2.5 THEN '2.5'
                WHEN rating >= 2 THEN '2'
                WHEN rating >= 1.5 THEN '1.5'
                ELSE '1'
            END as rating_bucket,
            COUNT(*) as cnt
        FROM public.store_reviews
        WHERE store_id = p_store_id
        GROUP BY rating_bucket, rating
    ) sub;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

GRANT EXECUTE ON FUNCTION public.get_store_review_stats(BIGINT) TO anon, authenticated;

-- =====================================================================
-- STEP 5: BACKFILL STOREFRONT_CONFIG WITH DEFAULTS FOR EXISTING STORES
-- =====================================================================

-- Ensure storefront_config column exists and has defaults
ALTER TABLE public.sme_stores 
ADD COLUMN IF NOT EXISTS storefront_config JSONB DEFAULT '{}'::jsonb;

-- Update existing stores with default branding based on business_type
UPDATE public.sme_stores
SET storefront_config = COALESCE(storefront_config, '{}'::jsonb) || jsonb_build_object(
    'brand_colors', CASE 
        WHEN business_type = 'food' THEN '{"primary": "#E85D2D", "secondary": "#F39C12", "accent": "#FFF8E1"}'::jsonb
        WHEN business_type = 'beauty' THEN '{"primary": "#C2185B", "secondary": "#EC407A", "accent": "#FCE4EC"}'::jsonb
        WHEN business_type = 'services' THEN '{"primary": "#1565C0", "secondary": "#42A5F5", "accent": "#E3F2FD"}'::jsonb
        WHEN business_type = 'digital' THEN '{"primary": "#6A1B9A", "secondary": "#AB47BC", "accent": "#F3E5F5"}'::jsonb
        ELSE '{"primary": "#B37C1C", "secondary": "#D4A574", "accent": "#FFFBF2"}'::jsonb
    END,
    'background_banner', '{"type": "gradient", "gradient": ["#B37C1C", "#1a1a2e"]}'::jsonb,
    'show_deals_section', true,
    'review_settings', '{"enabled": true}'::jsonb
)
WHERE storefront_config IS NULL 
   OR storefront_config = '{}'::jsonb
   OR storefront_config->>'brand_colors' IS NULL;

-- =====================================================================
-- STEP 6: ADD TRIGGER FOR UPDATED_AT ON STORE_REVIEWS
-- =====================================================================

CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_store_reviews_updated_at ON public.store_reviews;
CREATE TRIGGER update_store_reviews_updated_at
    BEFORE UPDATE ON public.store_reviews
    FOR EACH ROW
    EXECUTE FUNCTION public.update_updated_at_column();

-- =====================================================================
-- MIGRATION COMPLETE
-- =====================================================================