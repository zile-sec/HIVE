import type { User } from "@supabase/supabase-js";
import { BUSINESS_TYPE_PRESETS, type BackgroundBanner, type BrandColors, type StorefrontConfig } from "@/lib/storefrontConfig";
import { supabase } from "@/integrations/supabase/client";

export interface StorefrontMediaItem {
  id: string;
  type: "image" | "video";
  url: string;
  thumbnail?: string;
  alt?: string;
}

export interface StorefrontOfferSnapshot {
  id: number | string | null;
  name: string;
  price: string;
  description: string;
  image_url: string;
  item_type: "physical" | "digital" | "service";
  stock: string;
  duration: string;
  location_type: "at_customer" | "at_sme" | "remote" | "";
  category: string;
  discount_type: "none" | "percentage" | "fixed";
  discount_value: string;
  variants: unknown[];
  media_gallery: StorefrontMediaItem[];
  enableVariants?: boolean;
}

export interface StorefrontDraftSnapshot {
  brand_name: string;
  description: string;
  logo_url: string;
  hero_image_url: string;
  hero_title: string;
  hero_subtitle: string;
  whatsapp_number: string;
  store_slug: string;
  business_type: string;
  is_verified: boolean;
  storefront_config: StorefrontConfig;
  offers: StorefrontOfferSnapshot[];
}

export interface StorefrontDraftStore {
  id: number;
  owner_user_id: string;
  brand_name: string | null;
  description: string | null;
  banner_url: string | null;
  logo_url: string | null;
  whatsapp_number: string | null;
  business_type: string | null;
  store_slug: string | null;
  hero_title: string | null;
  hero_subtitle: string | null;
  draft_data: Record<string, unknown> | null;
  storefront_config: StorefrontConfig | null;
  published_revision?: number | null;
  is_published?: boolean | null;
}

export interface StorefrontCatalogueRow {
  id: number;
  product_name: string | null;
  price: number | null;
  description: string | null;
  image_url: string | null;
  item_type: string | null;
  category: string | null;
  discount_type: string | null;
  discount_value: number | null;
  media_gallery: unknown[] | null;
  variants: unknown;
  stock_count: number | null;
  stock_quantity: number | null;
  duration: string | null;
  location_type: string | null;
}

export interface StorefrontDraftRow {
  store_id: number;
  snapshot: StorefrontDraftSnapshot;
  base_published_revision: number;
  updated_at: string;
  updated_by: string;
}

export interface StorefrontDraftResult<T> {
  data: T | null;
  error: string | null;
}

export interface PublishedStorefrontResult {
  store_id: number;
  published_revision: number;
  is_published: boolean;
  store_slug: string | null;
}

const DEFAULT_BACKGROUND_BANNER: BackgroundBanner = {
  type: "gradient",
  gradient: ["#B37C1C", "#1a1a2e"],
};

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function asNumberString(value: unknown, fallback = ""): string {
  return typeof value === "number" && Number.isFinite(value) ? String(value) : asString(value, fallback);
}

function normalizeItemType(value: unknown): StorefrontOfferSnapshot["item_type"] {
  return value === "service" || value === "digital" ? value : "physical";
}

function normalizeLocationType(value: unknown): StorefrontOfferSnapshot["location_type"] {
  return value === "at_customer" || value === "at_sme" || value === "remote" ? value : "";
}

function normalizeDiscountType(value: unknown): StorefrontOfferSnapshot["discount_type"] {
  return value === "percentage" || value === "fixed" ? value : "none";
}

function normalizeMediaGallery(value: unknown): StorefrontMediaItem[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item, index) => {
    if (typeof item === "string") {
      return [{ id: `${index}-${item}`, type: "image" as const, url: item }];
    }
    const record = asRecord(item);
    const url = asString(record.url);
    if (!url) return [];
    return [{
      id: asString(record.id, `${index}-${url}`),
      type: record.type === "video" ? "video" as const : "image" as const,
      url,
      thumbnail: asString(record.thumbnail) || undefined,
      alt: asString(record.alt) || undefined,
    }];
  });
}

function normalizeVariants(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function normalizeOffer(row: StorefrontCatalogueRow): StorefrontOfferSnapshot {
  return {
    id: row.id,
    name: row.product_name || "",
    price: asNumberString(row.price),
    description: row.description || "",
    image_url: row.image_url || "",
    item_type: normalizeItemType(row.item_type),
    stock: asNumberString(row.stock_quantity ?? row.stock_count),
    duration: row.duration || "",
    location_type: normalizeLocationType(row.location_type),
    category: row.category || "",
    discount_type: normalizeDiscountType(row.discount_type),
    discount_value: asNumberString(row.discount_value),
    variants: normalizeVariants(row.variants),
    media_gallery: normalizeMediaGallery(row.media_gallery),
  };
}

export function createStorefrontDraftSnapshot(
  store: StorefrontDraftStore,
  catalogue: StorefrontCatalogueRow[],
): StorefrontDraftSnapshot {
  const legacyDraft = asRecord(store.draft_data);
  const legacyConfig = asRecord(store.storefront_config);
  const businessType = asString(legacyDraft.business_type, store.business_type || "retail");
  const configuredColors = asRecord(legacyConfig.brand_colors);
  const brandColors: BrandColors = {
    primary: asString(configuredColors.primary, BUSINESS_TYPE_PRESETS[businessType]?.primary || BUSINESS_TYPE_PRESETS.retail.primary),
    secondary: asString(configuredColors.secondary, BUSINESS_TYPE_PRESETS[businessType]?.secondary || BUSINESS_TYPE_PRESETS.retail.secondary),
    accent: asString(configuredColors.accent, BUSINESS_TYPE_PRESETS[businessType]?.accent || BUSINESS_TYPE_PRESETS.retail.accent),
  };
  const configuredBackground = asRecord(legacyConfig.background_banner);
  const backgroundBanner: BackgroundBanner = configuredBackground.type === "image" && asString(configuredBackground.url)
    ? { type: "image", url: asString(configuredBackground.url) }
    : configuredBackground.type === "gradient" && Array.isArray(configuredBackground.gradient) && configuredBackground.gradient.length === 2
      ? { type: "gradient", gradient: [asString(configuredBackground.gradient[0]), asString(configuredBackground.gradient[1])] }
      : DEFAULT_BACKGROUND_BANNER;

  const config: StorefrontConfig = {
    ...store.storefront_config,
    brand_colors: brandColors,
    background_banner: backgroundBanner,
    feature_image_url: asString(legacyConfig.feature_image_url),
    about_us_text: asString(legacyConfig.about_us_text, asString(legacyDraft.about_us_text, store.description || "")),
    show_deals_section: typeof legacyConfig.show_deals_section === "boolean"
      ? legacyConfig.show_deals_section
      : typeof legacyDraft.show_deals_section === "boolean" ? legacyDraft.show_deals_section : true,
    promos: Array.isArray(legacyDraft.promos)
      ? legacyDraft.promos as StorefrontConfig["promos"]
      : Array.isArray(legacyConfig.promos) ? legacyConfig.promos as StorefrontConfig["promos"] : [],
  };

  return {
    brand_name: asString(legacyDraft.brand_name, store.brand_name || ""),
    description: asString(legacyDraft.description, store.description || ""),
    logo_url: asString(legacyDraft.logo_url, store.logo_url || ""),
    hero_image_url: asString(legacyDraft.hero_image_url, store.banner_url || ""),
    hero_title: asString(legacyDraft.hero_title, store.hero_title || store.brand_name || ""),
    hero_subtitle: asString(legacyDraft.hero_subtitle, store.hero_subtitle || "Premium Quality, Fast Delivery"),
    whatsapp_number: asString(legacyDraft.whatsapp_number, store.whatsapp_number || ""),
    store_slug: asString(legacyDraft.store_slug, store.store_slug || ""),
    business_type: businessType,
    is_verified: typeof legacyDraft.is_verified === "boolean" ? legacyDraft.is_verified : false,
    storefront_config: config,
    offers: catalogue.map(normalizeOffer),
  };
}

async function getOwnedStore(user: User | null | undefined, storeId: number): Promise<StorefrontDraftStore | null> {
  if (!user) return null;
  const { data } = await supabase
    .from("sme_stores")
    .select("id, owner_user_id, brand_name, description, banner_url, logo_url, whatsapp_number, business_type, store_slug, hero_title, hero_subtitle, draft_data, storefront_config, published_revision, is_published")
    .eq("id", storeId)
    .eq("owner_user_id", user.id)
    .maybeSingle();
  return data as unknown as StorefrontDraftStore | null;
}

async function getCatalogue(storeId: number): Promise<StorefrontCatalogueRow[]> {
  const { data } = await supabase
    .from("hive_catalogue")
    .select("id, product_name, price, description, image_url, item_type, category, discount_type, discount_value, media_gallery, variants, stock_count, stock_quantity, duration, location_type")
    .eq("sme_id", storeId)
    .order("created_at", { ascending: false });
  return (data || []) as unknown as StorefrontCatalogueRow[];
}

export async function loadOrCreateStorefrontDraft(
  user: User | null | undefined,
  store: StorefrontDraftStore | null,
): Promise<StorefrontDraftResult<StorefrontDraftRow>> {
  if (!user || !store) return { data: null, error: "Sign in to load your storefront draft." };

  const { data: existing, error: readError } = await supabase
    .from("storefront_drafts")
    .select("store_id, snapshot, base_published_revision, updated_at, updated_by")
    .eq("store_id", store.id)
    .maybeSingle();
  if (readError) return { data: null, error: readError.message };
  if (existing) return { data: existing as unknown as StorefrontDraftRow, error: null };

  const snapshot = createStorefrontDraftSnapshot(store, await getCatalogue(store.id));
  const { data: created, error: createError } = await supabase
    .from("storefront_drafts")
    .insert({
      store_id: store.id,
      snapshot,
      base_published_revision: store.published_revision || 0,
      updated_by: user.id,
    })
    .select("store_id, snapshot, base_published_revision, updated_at, updated_by")
    .single();
  if (created) return { data: created as unknown as StorefrontDraftRow, error: null };
  if (createError) return { data: null, error: createError.message };
  return { data: null, error: "Could not initialize storefront draft." };
}

export async function saveStorefrontDraft(
  user: User | null | undefined,
  storeId: number,
  snapshot: StorefrontDraftSnapshot,
  basePublishedRevision: number,
): Promise<StorefrontDraftResult<StorefrontDraftRow>> {
  if (!user) return { data: null, error: "Sign in to save your storefront draft." };
  const store = await getOwnedStore(user, storeId);
  if (!store) return { data: null, error: "You do not have access to this storefront." };

  const { data, error } = await supabase
    .from("storefront_drafts")
    .upsert({
      store_id: storeId,
      snapshot,
      base_published_revision: basePublishedRevision,
      updated_at: new Date().toISOString(),
      updated_by: user.id,
    })
    .select("store_id, snapshot, base_published_revision, updated_at, updated_by")
    .single();
  return {
    data: data as unknown as StorefrontDraftRow | null,
    error: error?.message || null,
  };
}

export async function publishStorefrontDraft(
  user: User | null | undefined,
  storeId: number,
  expectedRevision: number,
): Promise<StorefrontDraftResult<PublishedStorefrontResult>> {
  if (!user) return { data: null, error: "Sign in to publish your storefront." };
  const { data, error } = await supabase.rpc("publish_storefront_draft", {
    p_store_id: storeId,
    p_expected_revision: expectedRevision,
  });
  return {
    data: data as unknown as PublishedStorefrontResult | null,
    error: error?.message || null,
  };
}

export async function pauseStorefront(
  user: User | null | undefined,
  storeId: number,
  expectedRevision: number,
): Promise<StorefrontDraftResult<PublishedStorefrontResult>> {
  if (!user) return { data: null, error: "Sign in to pause your storefront." };
  const { data, error } = await supabase.rpc("pause_storefront", {
    p_store_id: storeId,
    p_expected_revision: expectedRevision,
  });
  return {
    data: data as unknown as PublishedStorefrontResult | null,
    error: error?.message || null,
  };
}
