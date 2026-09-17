-- Private storefront drafts with atomic publishing.

ALTER TABLE public.sme_stores
  ADD COLUMN IF NOT EXISTS published_revision BIGINT NOT NULL DEFAULT 0;

ALTER TABLE public.sme_stores
  ALTER COLUMN is_published SET DEFAULT false;

UPDATE public.sme_stores
SET published_revision = 0
WHERE published_revision IS NULL;

CREATE TABLE IF NOT EXISTS public.storefront_drafts (
  store_id BIGINT PRIMARY KEY REFERENCES public.sme_stores(id) ON DELETE CASCADE,
  snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  base_published_revision BIGINT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by UUID NOT NULL REFERENCES auth.users(id)
);

ALTER TABLE public.storefront_drafts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Store owners can read storefront drafts" ON public.storefront_drafts;
DROP POLICY IF EXISTS "Store owners can create storefront drafts" ON public.storefront_drafts;
DROP POLICY IF EXISTS "Store owners can update storefront drafts" ON public.storefront_drafts;

CREATE POLICY "Store owners can read storefront drafts"
ON public.storefront_drafts
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.sme_stores
    WHERE sme_stores.id = storefront_drafts.store_id
      AND sme_stores.owner_user_id = auth.uid()
  )
);

CREATE POLICY "Store owners can create storefront drafts"
ON public.storefront_drafts
FOR INSERT
TO authenticated
WITH CHECK (
  updated_by = auth.uid()
  AND EXISTS (
    SELECT 1
    FROM public.sme_stores
    WHERE sme_stores.id = storefront_drafts.store_id
      AND sme_stores.owner_user_id = auth.uid()
  )
);

CREATE POLICY "Store owners can update storefront drafts"
ON public.storefront_drafts
FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.sme_stores
    WHERE sme_stores.id = storefront_drafts.store_id
      AND sme_stores.owner_user_id = auth.uid()
  )
)
WITH CHECK (
  updated_by = auth.uid()
  AND EXISTS (
    SELECT 1
    FROM public.sme_stores
    WHERE sme_stores.id = storefront_drafts.store_id
      AND sme_stores.owner_user_id = auth.uid()
  )
);

GRANT SELECT, INSERT, UPDATE ON public.storefront_drafts TO authenticated;

CREATE OR REPLACE FUNCTION public.storefront_media_urls(p_media JSONB)
RETURNS TEXT[]
LANGUAGE SQL
IMMUTABLE
SET search_path = public
AS $$
  SELECT COALESCE(
    ARRAY_AGG(media_url ORDER BY ordinality),
    ARRAY[]::TEXT[]
  )
  FROM (
    SELECT
      CASE
        WHEN jsonb_typeof(value) = 'object' THEN value->>'url'
        WHEN jsonb_typeof(value) = 'string' THEN value #>> '{}'
        ELSE NULL
      END AS media_url,
      ordinality
    FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p_media) = 'array' THEN p_media ELSE '[]'::jsonb END)
      WITH ORDINALITY
  ) media
  WHERE media_url IS NOT NULL AND media_url <> '';
$$;

CREATE OR REPLACE FUNCTION public.publish_storefront_draft(
  p_store_id BIGINT,
  p_expected_revision BIGINT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  current_store public.sme_stores%ROWTYPE;
  draft_snapshot JSONB;
  draft_base_revision BIGINT;
  offer JSONB;
  normalized_offer JSONB;
  normalized_offers JSONB := '[]'::jsonb;
  offer_id BIGINT;
  offer_id_text TEXT;
  current_revision BIGINT;
  offer_exists BOOLEAN;
BEGIN
  SELECT *
  INTO current_store
  FROM public.sme_stores
  WHERE id = p_store_id
    AND owner_user_id = auth.uid()
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Storefront is not available for this account';
  END IF;

  current_revision := COALESCE(current_store.published_revision, 0);
  IF current_revision <> p_expected_revision THEN
    RAISE EXCEPTION 'Storefront changed in another session; reload before publishing';
  END IF;

  SELECT snapshot, base_published_revision
  INTO draft_snapshot, draft_base_revision
  FROM public.storefront_drafts
  WHERE store_id = p_store_id
    AND updated_by = auth.uid();

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Save the storefront draft before publishing';
  END IF;

  IF draft_base_revision <> current_revision THEN
    RAISE EXCEPTION 'Draft is based on an older storefront revision; reload before publishing';
  END IF;

  IF jsonb_typeof(draft_snapshot) <> 'object'
     OR jsonb_typeof(draft_snapshot->'offers') <> 'array'
     OR jsonb_typeof(draft_snapshot->'storefront_config') <> 'object' THEN
    RAISE EXCEPTION 'Storefront draft is malformed';
  END IF;

  UPDATE public.sme_stores
  SET brand_name = COALESCE(draft_snapshot->>'brand_name', brand_name),
      description = CASE WHEN draft_snapshot ? 'description' THEN draft_snapshot->>'description' ELSE description END,
      banner_url = CASE WHEN draft_snapshot ? 'hero_image_url' THEN NULLIF(draft_snapshot->>'hero_image_url', '') ELSE banner_url END,
      logo_url = CASE WHEN draft_snapshot ? 'logo_url' THEN NULLIF(draft_snapshot->>'logo_url', '') ELSE logo_url END,
      whatsapp_number = CASE WHEN draft_snapshot ? 'whatsapp_number' THEN NULLIF(draft_snapshot->>'whatsapp_number', '') ELSE whatsapp_number END,
      business_type = COALESCE(draft_snapshot->>'business_type', business_type),
      store_slug = COALESCE(NULLIF(draft_snapshot->>'store_slug', ''), store_slug),
      hero_title = CASE WHEN draft_snapshot ? 'hero_title' THEN draft_snapshot->>'hero_title' ELSE hero_title END,
      hero_subtitle = CASE WHEN draft_snapshot ? 'hero_subtitle' THEN draft_snapshot->>'hero_subtitle' ELSE hero_subtitle END,
      storefront_config = draft_snapshot->'storefront_config',
      is_published = true,
      published_revision = current_revision + 1
  WHERE id = p_store_id;

  DELETE FROM public.hive_catalogue catalogue
  WHERE catalogue.sme_id = p_store_id
    AND NOT EXISTS (
      SELECT 1
      FROM jsonb_array_elements(draft_snapshot->'offers') draft_offer
      WHERE (draft_offer->>'id') ~ '^[0-9]+$'
        AND (draft_offer->>'id')::BIGINT = catalogue.id
    );

  FOR offer IN SELECT value FROM jsonb_array_elements(draft_snapshot->'offers') LOOP
    offer_id_text := NULLIF(offer->>'id', '');

    IF offer_id_text IS NOT NULL AND offer_id_text ~ '^[0-9]+$' THEN
      offer_id := offer_id_text::BIGINT;
      SELECT EXISTS (
        SELECT 1
        FROM public.hive_catalogue
        WHERE id = offer_id AND sme_id = p_store_id
      ) INTO offer_exists;
      IF NOT offer_exists THEN
        RAISE EXCEPTION 'Offer % does not belong to this storefront', offer_id;
      END IF;

      UPDATE public.hive_catalogue
      SET product_name = offer->>'name',
          price = NULLIF(offer->>'price', '')::NUMERIC,
          description = NULLIF(offer->>'description', ''),
          image_url = NULLIF(offer->>'image_url', ''),
          item_type = NULLIF(offer->>'item_type', ''),
          category = NULLIF(offer->>'category', ''),
          discount_type = COALESCE(NULLIF(offer->>'discount_type', ''), 'none'),
          discount_value = NULLIF(offer->>'discount_value', '')::NUMERIC,
          media_gallery = public.storefront_media_urls(offer->'media_gallery'),
          variants = COALESCE(offer->'variants', '[]'::jsonb),
          duration = NULLIF(offer->>'duration', ''),
          location_type = NULLIF(offer->>'location_type', ''),
          fulfillment_type = CASE WHEN offer->>'item_type' = 'service' AND offer->>'location_type' = 'at_customer' THEN 'mobile' ELSE 'in-store' END,
          stock_count = CASE WHEN offer->>'item_type' = 'service' THEN 999 ELSE COALESCE(NULLIF(offer->>'stock', '')::INTEGER, 0) END,
          stock_quantity = CASE WHEN offer->>'item_type' = 'service' THEN 999 ELSE COALESCE(NULLIF(offer->>'stock', '')::INTEGER, 0) END
      WHERE id = offer_id AND sme_id = p_store_id;
      normalized_offers := normalized_offers || jsonb_build_array(offer);
    ELSE
      INSERT INTO public.hive_catalogue (
        sme_id, product_name, price, description, image_url, item_type, category,
        discount_type, discount_value, media_gallery, variants, duration,
        location_type, fulfillment_type, stock_count, stock_quantity
      ) VALUES (
        p_store_id,
        offer->>'name',
        NULLIF(offer->>'price', '')::NUMERIC,
        NULLIF(offer->>'description', ''),
        NULLIF(offer->>'image_url', ''),
        NULLIF(offer->>'item_type', ''),
        NULLIF(offer->>'category', ''),
        COALESCE(NULLIF(offer->>'discount_type', ''), 'none'),
        NULLIF(offer->>'discount_value', '')::NUMERIC,
        public.storefront_media_urls(offer->'media_gallery'),
        COALESCE(offer->'variants', '[]'::jsonb),
        NULLIF(offer->>'duration', ''),
        NULLIF(offer->>'location_type', ''),
        CASE WHEN offer->>'item_type' = 'service' AND offer->>'location_type' = 'at_customer' THEN 'mobile' ELSE 'in-store' END,
        CASE WHEN offer->>'item_type' = 'service' THEN 999 ELSE COALESCE(NULLIF(offer->>'stock', '')::INTEGER, 0) END,
        CASE WHEN offer->>'item_type' = 'service' THEN 999 ELSE COALESCE(NULLIF(offer->>'stock', '')::INTEGER, 0) END
      )
      RETURNING id INTO offer_id;
      normalized_offer := jsonb_set(offer, '{id}', to_jsonb(offer_id));
      normalized_offers := normalized_offers || jsonb_build_array(normalized_offer);
    END IF;
  END LOOP;

  UPDATE public.storefront_drafts
  SET snapshot = jsonb_set(draft_snapshot, '{offers}', normalized_offers),
      base_published_revision = current_revision + 1,
      updated_at = NOW()
  WHERE store_id = p_store_id;

  RETURN jsonb_build_object(
    'store_id', p_store_id,
    'published_revision', current_revision + 1,
    'is_published', true,
    'store_slug', (SELECT store_slug FROM public.sme_stores WHERE id = p_store_id)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.pause_storefront(
  p_store_id BIGINT,
  p_expected_revision BIGINT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  current_revision BIGINT;
  current_slug TEXT;
BEGIN
  SELECT published_revision, store_slug
  INTO current_revision, current_slug
  FROM public.sme_stores
  WHERE id = p_store_id
    AND owner_user_id = auth.uid()
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Storefront is not available for this account';
  END IF;

  IF COALESCE(current_revision, 0) <> p_expected_revision THEN
    RAISE EXCEPTION 'Storefront changed in another session; reload before pausing';
  END IF;

  UPDATE public.sme_stores
  SET is_published = false
  WHERE id = p_store_id;

  RETURN jsonb_build_object(
    'store_id', p_store_id,
    'published_revision', COALESCE(current_revision, 0),
    'is_published', false,
    'store_slug', current_slug
  );
END;
$$;

REVOKE ALL ON FUNCTION public.publish_storefront_draft(BIGINT, BIGINT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.pause_storefront(BIGINT, BIGINT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.publish_storefront_draft(BIGINT, BIGINT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.pause_storefront(BIGINT, BIGINT) TO authenticated;
