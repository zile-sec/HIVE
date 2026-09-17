import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Globe, Loader2, AlertCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import { slugify } from "@/lib/slug";
import { BUSINESS_TYPE_PRESETS } from "@/lib/storefrontConfig";
import {
  loadOrCreateStorefrontDraft,
  pauseStorefront,
  publishStorefrontDraft,
  saveStorefrontDraft,
  type StorefrontDraftRow,
  type StorefrontDraftSnapshot,
  type StorefrontDraftStore,
  type StorefrontOfferSnapshot,
} from "@/lib/ensureStorefrontDraft";
import OfferFormModalEnhanced, { type OfferDraft, type ItemType } from "@/components/storefront/OfferFormModalEnhanced";
import StorefrontPreviewLiveEditorial from "@/components/storefront/StorefrontPreviewLiveEditorial";
import StorefrontEditorPanel from "@/components/studio/StorefrontEditorPanel";
import RetailerStudioSidebar from "@/components/RetailerStudioSidebar";

interface OfferRow extends StorefrontOfferSnapshot {
  product_name: string;
  price: number;
  stock_count: number;
  stock_quantity: number;
  discount_type: string;
  discount_value: number | null;
  created_at?: string;
}

type SaveStatus = "idle" | "saving" | "saved" | "error";

function snapshotOfferToRow(offer: StorefrontOfferSnapshot): OfferRow {
  const price = Number(offer.price) || 0;
  const stock = Number(offer.stock) || 0;
  return {
    ...offer,
    product_name: offer.name,
    price,
    stock_count: stock,
    stock_quantity: stock,
    discount_type: offer.discount_type,
    discount_value: offer.discount_value ? Number(offer.discount_value) : null,
  };
}

function offerRowToDraft(offer: OfferDraft): StorefrontOfferSnapshot {
  return {
    id: offer.id ?? null,
    name: offer.name.trim(),
    price: offer.price,
    description: offer.description,
    image_url: offer.image_url,
    item_type: offer.item_type,
    stock: offer.stock || "",
    duration: offer.duration || "",
    location_type: offer.location_type || "",
    category: offer.category || "",
    discount_type: offer.discount_type || "none",
    discount_value: offer.discount_value || "",
    variants: offer.variants || [],
    media_gallery: offer.media_gallery || [],
    enableVariants: offer.enableVariants,
  };
}

function validateSnapshot(snapshot: StorefrontDraftSnapshot): string | null {
  if (!snapshot.brand_name.trim()) return "Add a store name before saving.";
  if (!snapshot.store_slug.trim()) return "Add a store URL before saving.";
  for (const offer of snapshot.offers) {
    if (!offer.name.trim()) return "Every product or service needs a name.";
    if (!Number.isFinite(Number(offer.price)) || Number(offer.price) < 0) return `Enter a valid price for ${offer.name}.`;
    if (offer.item_type === "service") continue;
    if (offer.stock && (!Number.isInteger(Number(offer.stock)) || Number(offer.stock) < 0)) {
      return `Enter a valid stock count for ${offer.name}.`;
    }
  }
  return null;
}

const StorefrontBuilder = () => {
  const { user, currentStore, refreshStore, signOut } = useAuth();
  const [activeTab, setActiveTab] = useState<"edit" | "preview">("edit");
  const [draft, setDraft] = useState<StorefrontDraftSnapshot | null>(null);
  const [draftRow, setDraftRow] = useState<StorefrontDraftRow | null>(null);
  const [hydrating, setHydrating] = useState(true);
  const [dirty, setDirty] = useState(false);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [pausing, setPausing] = useState(false);
  const [offerOpen, setOfferOpen] = useState(false);
  const [editingOffer, setEditingOffer] = useState<OfferDraft | null>(null);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const fileInputInFlight = useRef(false);

  useEffect(() => {
    let cancelled = false;
    if (!user || !currentStore) {
      setDraft(null);
      setDraftRow(null);
      setHydrating(false);
      return;
    }

    setHydrating(true);
    void loadOrCreateStorefrontDraft(user, currentStore as unknown as StorefrontDraftStore).then((result) => {
      if (cancelled) return;
      if (result.error || !result.data) {
        setSaveError(result.error || "Could not load the storefront draft.");
        setSaveStatus("error");
      } else {
        setDraftRow(result.data);
        setDraft(result.data.snapshot);
        setDirty(false);
        setSaveError(null);
        setSaveStatus("saved");
        setSavedAt(result.data.updated_at);
      }
      setHydrating(false);
    });

    return () => {
      cancelled = true;
    };
  }, [user, currentStore]);

  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!dirty) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [dirty]);

  const updateDraft = useCallback((updater: (current: StorefrontDraftSnapshot) => StorefrontDraftSnapshot) => {
    setDraft((current) => current ? updater(current) : current);
    setDirty(true);
    setSaveStatus("idle");
    setSaveError(null);
    setPublishError(null);
  }, []);

  const updateField = useCallback(<K extends keyof StorefrontDraftSnapshot>(field: K, value: StorefrontDraftSnapshot[K]) => {
    updateDraft((current) => ({ ...current, [field]: value }));
  }, [updateDraft]);

  const updateConfig = useCallback((patch: Partial<StorefrontDraftSnapshot["storefront_config"]>) => {
    updateDraft((current) => ({
      ...current,
      storefront_config: { ...current.storefront_config, ...patch },
    }));
  }, [updateDraft]);

  const offers = useMemo<OfferRow[]>(() => (draft?.offers || []).map(snapshotOfferToRow), [draft?.offers]);
  const currentRevision = currentStore?.published_revision || draftRow?.base_published_revision || 0;
  const isPublished = currentStore?.is_published === true;
  const storeUrl = draft?.store_slug
    ? `${window.location.origin}/store/${draft.store_slug}`
    : currentStore ? `${window.location.origin}/store/${currentStore.id}` : "";

  const handleSaveDraft = useCallback(async () => {
    if (!user || !currentStore || !draft || !draftRow) return;
    const validationError = validateSnapshot(draft);
    if (validationError) {
      setSaveError(validationError);
      setSaveStatus("error");
      toast.error(validationError);
      return;
    }

    setSaveStatus("saving");
    setSaveError(null);
    const result = await saveStorefrontDraft(user, currentStore.id, draft, currentRevision);
    if (result.error || !result.data) {
      setSaveError(result.error || "Could not save the storefront draft.");
      setSaveStatus("error");
      toast.error(result.error || "Could not save the storefront draft.");
      return;
    }
    setDraftRow(result.data);
    setDirty(false);
    setSavedAt(result.data.updated_at);
    setSaveStatus("saved");
    toast.success("Draft saved");
  }, [currentRevision, currentStore, draft, draftRow, user]);

  const handlePublish = useCallback(async () => {
    if (!user || !currentStore || !draft || !draftRow) return;
    if (dirty) {
      toast.info("Save your draft before publishing.");
      return;
    }
    const validationError = validateSnapshot(draft);
    if (validationError) {
      setPublishError(validationError);
      toast.error(validationError);
      return;
    }

    setPublishing(true);
    setPublishError(null);
    const result = await publishStorefrontDraft(user, currentStore.id, draftRow.base_published_revision);
    setPublishing(false);
    if (result.error || !result.data) {
      setPublishError(result.error || "Could not publish the storefront.");
      toast.error(result.error || "Could not publish the storefront.");
      return;
    }

    await refreshStore();
    toast.success("Storefront published");
  }, [currentStore, dirty, draft, draftRow, refreshStore, user]);

  const handlePause = useCallback(async () => {
    if (!user || !currentStore) return;
    setPausing(true);
    setPublishError(null);
    const result = await pauseStorefront(user, currentStore.id, currentRevision);
    setPausing(false);
    if (result.error) {
      setPublishError(result.error);
      toast.error(result.error);
      return;
    }
    await refreshStore();
    toast.success("Storefront paused");
  }, [currentRevision, currentStore, refreshStore, user]);

  const uploadFile = useCallback(async (file: File, folder: string): Promise<string | null> => {
    if (!user || !currentStore) {
      toast.error("Sign in to upload.");
      return null;
    }
    const allowed = folder === "hero" ? ["image/", "video/"] : ["image/"];
    if (!allowed.some((prefix) => file.type.startsWith(prefix))) {
      toast.error("That file type is not supported.");
      return null;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error("Files must be smaller than 10 MB.");
      return null;
    }
    if (fileInputInFlight.current) return null;
    fileInputInFlight.current = true;
    if (folder === "logo") setUploadingLogo(true);
    if (folder === "hero") setUploadingBanner(true);

    const extensionByType: Record<string, string> = {
      "image/jpeg": "jpg",
      "image/png": "png",
      "image/webp": "webp",
      "image/gif": "gif",
      "video/mp4": "mp4",
      "video/webm": "webm",
      "video/quicktime": "mov",
    };
    const extension = extensionByType[file.type];
    if (!extension) {
      fileInputInFlight.current = false;
      setUploadingLogo(false);
      setUploadingBanner(false);
      toast.error("That file type is not supported.");
      return null;
    }

    try {
      const path = `${user.id}/${folder}_${Date.now()}.${extension}`;
      const { error } = await supabase.storage.from("hive_media").upload(path, file, { upsert: true });
      if (error) {
        toast.error("Upload failed: " + error.message);
        return null;
      }
      return supabase.storage.from("hive_media").getPublicUrl(path).data.publicUrl;
    } finally {
      fileInputInFlight.current = false;
      setUploadingLogo(false);
      setUploadingBanner(false);
    }
  }, [currentStore, user]);

  const handleEditOffer = useCallback((offer: OfferRow) => {
    const itemType: ItemType = offer.item_type === "service" || offer.item_type === "digital" ? offer.item_type : "physical";
    setEditingOffer({
      id: offer.id,
      name: offer.name,
      price: offer.price,
      description: offer.description,
      image_url: offer.image_url,
      item_type: itemType,
      stock: offer.stock,
      duration: offer.duration,
      location_type: offer.location_type,
      category: offer.category,
      discount_type: offer.discount_type,
      discount_value: offer.discount_value,
      variants: Array.isArray(offer.variants) ? offer.variants as OfferDraft["variants"] : [],
      media_gallery: offer.media_gallery,
    });
    setOfferOpen(true);
  }, []);

  const handleDeleteOffer = useCallback((id: number | string) => {
    updateDraft((current) => ({
      ...current,
      offers: current.offers.filter((offer) => offer.id !== id),
    }));
    toast.success("Offer removed from draft");
  }, [updateDraft]);

  const handleOfferChange = useCallback((offer: OfferDraft) => {
    updateDraft((current) => {
      const nextOffer = offerRowToDraft(offer);
      const existingIndex = current.offers.findIndex((item) => item.id === nextOffer.id);
      if (existingIndex < 0) return { ...current, offers: [...current.offers, { ...nextOffer, id: `draft-${Date.now()}` }] };
      const offers = [...current.offers];
      offers[existingIndex] = nextOffer;
      return { ...current, offers };
    });
    setOfferOpen(false);
    setEditingOffer(null);
    toast.success(offer.id ? "Offer updated in draft" : "Offer added to draft");
  }, [updateDraft]);

  const openAddOffer = useCallback(() => {
    if (!currentStore) {
      toast.error("Workspace not ready");
      return;
    }
    setEditingOffer(null);
    setOfferOpen(true);
  }, [currentStore]);

  if (!currentStore || !user || hydrating || !draft) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen gap-3 bg-background p-4">
        {!currentStore ? (
          <>
            <AlertCircle size={32} className="text-destructive" />
            <p className="text-sm text-muted-foreground text-center max-w-md">
              Unable to load your store. This usually means a permissions issue.
            </p>
            <div className="flex gap-2 flex-wrap justify-center">
              <button
                onClick={() => refreshStore()}
                className="btn-gold text-sm px-4 py-2"
              >
                Retry Loading Store
              </button>
              <button
                onClick={() => signOut()}
                className="btn-outline text-sm px-4 py-2"
              >
                Sign Out & Back In
              </button>
            </div>
            <p className="text-xs text-muted-foreground text-center">
              If this persists, contact support.
            </p>
          </>
        ) : (
          <>
            <Loader2 size={26} className="animate-spin text-primary" />
            <p className="text-xs text-muted-foreground">Loading storefront draft…</p>
          </>
        )}
      </div>
    );
  }

  return (
    <RetailerStudioSidebar>
      <div className="h-full min-h-0 w-full flex flex-col bg-background">
        <div className="sticky top-0 z-40 border-b border-border/50 bg-card/80 backdrop-blur-md">
          <div className="flex max-w-full">
            <button
              type="button"
              onClick={() => setActiveTab("edit")}
              className={`flex-1 lg:flex-none lg:px-6 py-3 font-semibold text-sm transition-all border-b-2 flex items-center justify-center gap-2 ${activeTab === "edit" ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}
            >
              <span aria-hidden="true">✦</span><span className="hidden sm:inline">Edit Store</span><span className="sm:hidden">Editor</span>
            </button>
            <div className="w-px bg-border/30" />
            <button
              type="button"
              onClick={() => setActiveTab("preview")}
              className={`flex-1 lg:flex-none lg:px-6 py-3 font-semibold text-sm transition-all border-b-2 flex items-center justify-center gap-2 ${activeTab === "preview" ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}
            >
              <span aria-hidden="true">◌</span><span className="hidden sm:inline">Draft Preview</span><span className="sm:hidden">Preview</span>
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-hidden flex flex-col lg:flex-row">
          <div className={`w-full lg:w-2/5 min-h-0 flex-col bg-card border-r border-border ${activeTab === "edit" ? "flex" : "hidden lg:flex"}`}>
            <StorefrontEditorPanel
              brandName={draft.brand_name}
              onBrandNameChange={(value) => updateField("brand_name", value)}
              description={draft.description}
              onDescriptionChange={(value) => updateField("description", value)}
              logoUrl={draft.logo_url}
              onLogoChange={(value) => updateField("logo_url", value)}
              heroImageUrl={draft.hero_image_url}
              onHeroImageChange={(value) => updateField("hero_image_url", value)}
              heroTitle={draft.hero_title}
              onHeroTitleChange={(value) => updateField("hero_title", value)}
              heroSubtitle={draft.hero_subtitle}
              onHeroSubtitleChange={(value) => updateField("hero_subtitle", value)}
              whatsappNumber={draft.whatsapp_number}
              onWhatsappChange={(value) => updateField("whatsapp_number", value)}
              storeSlug={draft.store_slug}
              onSlugChange={(value) => updateField("store_slug", slugify(value))}
              storeUrl={storeUrl}
              onAddProduct={openAddOffer}
              onEditProduct={handleEditOffer}
              onDeleteProduct={handleDeleteOffer}
              products={offers}
              saveStatus={saveStatus}
              onLaunch={handlePublish}
              launching={publishing}
              onUploadFile={uploadFile}
              businessType={draft.business_type}
              onBusinessTypeChange={(value) => {
                updateField("business_type", value);
                updateConfig({ brand_colors: BUSINESS_TYPE_PRESETS[value] || BUSINESS_TYPE_PRESETS.retail });
              }}
              isVerified={draft.is_verified}
              onVerifiedChange={(value) => updateField("is_verified", value)}
              brandColors={draft.storefront_config.brand_colors}
              onBrandColorsChange={(colors) => updateConfig({ brand_colors: colors })}
              backgroundBanner={draft.storefront_config.background_banner}
              onBackgroundBannerChange={(banner) => updateConfig({ background_banner: banner })}
              featureImageUrl={draft.storefront_config.feature_image_url}
              onFeatureImageChange={(value) => updateConfig({ feature_image_url: value })}
              aboutUsText={draft.storefront_config.about_us_text}
              onAboutUsTextChange={(value) => updateConfig({ about_us_text: value })}
              showDealsSection={draft.storefront_config.show_deals_section}
              onShowDealsSectionChange={(value) => updateConfig({ show_deals_section: value })}
              promos={draft.storefront_config.promos}
              onPromosChange={(promos) => updateConfig({ promos })}
              dirty={dirty}
              saveError={saveError}
              savedAt={savedAt}
              onSaveDraft={handleSaveDraft}
              isPublished={isPublished}
              publishing={publishing}
              publishError={publishError}
              onPause={handlePause}
              pausing={pausing}
            />
          </div>

          <div className={`w-full lg:w-3/5 min-h-0 overflow-hidden flex ${activeTab === "preview" ? "flex" : "hidden lg:flex"}`} style={{ background: "#FFFBF2" }}>
            <StorefrontPreviewLiveEditorial
              storeId={currentStore.id}
              storeName={draft.brand_name}
              heroTitle={draft.hero_title}
              heroSubtitle={draft.hero_subtitle}
              heroImageUrl={draft.storefront_config.feature_image_url || draft.hero_image_url}
              logoUrl={draft.logo_url}
              description={draft.description}
              whatsappNumber={draft.whatsapp_number}
              businessType={draft.business_type}
              offers={offers}
              isVerified={draft.is_verified}
              brandColors={draft.storefront_config.brand_colors}
              backgroundBanner={draft.storefront_config.background_banner}
              aboutUsText={draft.storefront_config.about_us_text}
              showDealsSection={draft.storefront_config.show_deals_section}
            />
          </div>
        </div>

        <OfferFormModalEnhanced
          open={offerOpen}
          onOpenChange={setOfferOpen}
          initial={editingOffer}
          onSaved={() => undefined}
          onDraftChange={handleOfferChange}
          onUploadFile={uploadFile}
        />
      </div>
    </RetailerStudioSidebar>
  );
};

export default StorefrontBuilder;
