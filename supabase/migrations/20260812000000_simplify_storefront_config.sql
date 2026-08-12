-- =====================================================================
-- MIGRATION: Simplify storefront_config
-- Purpose: Remove 'pattern' background banner type, ensure defaults for
--          brand_colors / about_us_text / show_deals_section, and strip
--          unknown keys from storefront_config JSONB.
-- =====================================================================

-- =====================================================================
-- STEP 1: ENSURE DEFAULTS ARE APPLIED TO ALL EXISTING STORES
-- =====================================================================

ALTER TABLE public.sme_stores
ADD COLUMN IF NOT EXISTS storefront_config JSONB DEFAULT '{}'::jsonb;

UPDATE public.sme_stores
SET storefront_config = COALESCE(storefront_config, '{}'::jsonb) || jsonb_build_object(
    'brand_colors', CASE
        WHEN storefront_config->'brand_colors' IS NOT NULL
             AND storefront_config->'brand_colors' ? 'primary'
             AND storefront_config->'brand_colors' ? 'secondary'
             AND storefront_config->'brand_colors' ? 'accent'
        THEN storefront_config->'brand_colors'
        WHEN business_type = 'food' THEN '{"primary": "#E85D2D", "secondary": "#F39C12", "accent": "#FFF8E1"}'::jsonb
        WHEN business_type = 'beauty' THEN '{"primary": "#C2185B", "secondary": "#EC407A", "accent": "#FCE4EC"}'::jsonb
        WHEN business_type = 'services' THEN '{"primary": "#1565C0", "secondary": "#42A5F5", "accent": "#E3F2FD"}'::jsonb
        WHEN business_type = 'digital' THEN '{"primary": "#6A1B9A", "secondary": "#AB47BC", "accent": "#F3E5F5"}'::jsonb
        ELSE '{"primary": "#B37C1C", "secondary": "#D4A574", "accent": "#FFFBF2"}'::jsonb
    END,
    'about_us_text', COALESCE(storefront_config->>'about_us_text', ''),
    'show_deals_section', COALESCE((storefront_config->>'show_deals_section')::boolean, true)
);

-- =====================================================================
-- STEP 2: COALESCE 'pattern' BACKGROUND BANNERS TO GRADIENT WITH DEFAULTS
-- =====================================================================

UPDATE public.sme_stores
SET storefront_config = jsonb_set(
    storefront_config,
    '{background_banner}',
    jsonb_build_object(
        'type', 'gradient',
        'gradient', CASE
            WHEN storefront_config->'background_banner'->'gradient' IS NOT NULL
                 AND jsonb_array_length(storefront_config->'background_banner'->'gradient') = 2
            THEN storefront_config->'background_banner'->'gradient'
            ELSE '["#B37C1C", "#1a1a2e"]'::jsonb
        END
    )
)
WHERE storefront_config->'background_banner'->>'type' = 'pattern';

-- =====================================================================
-- STEP 3: STRIP UNKNOWN KEYS FROM STOREFRONT_CONFIG
-- =====================================================================

-- Allowed keys in the simplified config
-- brand_colors, background_banner, feature_image_url, about_us_text,
-- show_deals_section, review_settings, promos
UPDATE public.sme_stores
SET storefront_config = (
    SELECT jsonb_strip_nulls(jsonb_build_object(
        'brand_colors', storefront_config->'brand_colors',
        'background_banner', storefront_config->'background_banner',
        'feature_image_url', storefront_config->'feature_image_url',
        'about_us_text', storefront_config->'about_us_text',
        'show_deals_section', storefront_config->'show_deals_section',
        'review_settings', storefront_config->'review_settings',
        'promos', storefront_config->'promos'
    ))
)
WHERE storefront_config IS NOT NULL
  AND storefront_config != '{}'::jsonb;

-- =====================================================================
-- MIGRATION COMPLETE
-- =====================================================================
