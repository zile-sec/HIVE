import { useState, useEffect, useMemo } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Search, ChevronDown, SortAsc, Package, ShoppingCart } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useStoreCart } from "@/hooks/useStoreCart";
import HoneycombBackground from "@/components/HoneycombBackground";
import Header from "@/components/Header";
import CheckoutDrawer from "@/components/CheckoutDrawer";
import CartDrawer from "@/components/CartDrawer";
import StorefrontBot from "@/components/storefront/StorefrontBot";
import ProductCard from "@/components/storefront/ProductCard";
import HeroSection from "@/components/storefront/HeroSection";
import AdsSpecialOffers from "@/components/storefront/AdsSpecialOffers";
import StoreInfoSection from "@/components/storefront/StoreInfoSection";
import { ReviewsSection } from "@/components/storefront/StorefrontSections";
import { generateVariants } from "@/lib/variantGenerator";
import { toast } from "sonner";
import {
  fetchStorefrontConfig,
  getAboutUsText,
  getFeatureImage,
  getPromos,
  getShowDealsSection,
  type StorefrontConfig,
} from "@/lib/storefrontConfig";
import { transitions } from "@/lib/spring-tokens";
import { useReducedMotion } from "@/hooks/use-reduced-motion";

interface ProductVariant {
  id: string;
  title: string;
  price: number;
  originalPrice?: number;
  description: string;
  valueProposition: string;
  tag?: "Best Value" | "Most Popular" | "Premium" | "Starter";
  features: string[];
}

interface StoreInfo {
  id: number;
  brand_name: string;
  business_type?: string | null;
  description?: string | null;
  banner_url?: string | null;
  logo_url?: string | null;
  whatsapp_number?: string | null;
  store_slug?: string | null;
  owner_user_id?: string | null;
}

interface OfferItem {
  id: number;
  product_name: string | null;
  price: number | null;
  old_price: number | null;
  image_url: string | null;
  category: string | null;
  stock_count: number | null;
  item_type: string | null;
  description: string | null;
  duration: string | null;
  location_type: string | null;
  variants?: ProductVariant[];
}

type SortOption = "newest" | "popular" | "price-low" | "price-high";

const sortLabels: Record<SortOption, string> = {
  newest: "Newest",
  popular: "Popular",
  "price-low": "Price: Low to High",
  "price-high": "Price: High to Low",
};

const StorePage = () => {
  const { storeKey } = useParams();
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const { prefersReducedMotion } = useReducedMotion();
  const [store, setStore] = useState<StoreInfo | null>(null);
  const [config, setConfig] = useState<StorefrontConfig | null>(null);
  const [items, setItems] = useState<OfferItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedItem, setSelectedItem] = useState<any>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "products" | "services">("all");
  const [sortBy, setSortBy] = useState<SortOption>("newest");
  const [showFilters, setShowFilters] = useState(false);
  const { addItem, itemCount } = useStoreCart(store?.id ?? null);

  const gridTransition = { opacity: 0 };
  const gridAnimate = { opacity: 1 };
  const gridTransitionConfig = prefersReducedMotion ? transitions.reduced : transitions.gentle;

  useEffect(() => {
    if (!storeKey) return;
    (async () => {
      setLoading(true);
      const isNumeric = /^\d+$/.test(storeKey);

      const { data: storeData } = isNumeric
        ? await supabase.from("sme_stores").select("id, brand_name, business_type, description, banner_url, logo_url, whatsapp_number, store_slug, owner_user_id").eq("id", Number(storeKey)).maybeSingle()
        : await (supabase.from("sme_stores").select("id, brand_name, business_type, description, banner_url, logo_url, whatsapp_number, store_slug, owner_user_id") as any).eq("store_slug", storeKey).maybeSingle();

      if (storeData) {
        const s = storeData as unknown as StoreInfo;
        setStore(s);
        const { data: itemsData } = await supabase
          .from("hive_catalogue")
          .select("id, product_name, price, old_price, image_url, category, item_type, description, duration, location_type, variants")
          .eq("sme_id", s.id)
          .order("created_at", { ascending: false });

        // Ensure all items have variants
        const itemsWithVariants = (itemsData || []).map((item: any) => {
          // If item already has variants stored, keep them
          if (item.variants && item.variants.length > 0) {
            return item;
          }

          // Otherwise, auto-generate variants
          const generated = generateVariants(
            item.product_name,
            item.price || 1000,
            item.item_type === "service" ? "service" : "product",
            item.category,
            item.description
          );

          return {
            ...item,
            variants: generated.variants,
          };
        });

        setItems(itemsWithVariants as unknown as OfferItem[]);
      }
      setLoading(false);
    })();
  }, [storeKey]);

  useEffect(() => {
    if (!store?.id) return;
    let cancelled = false;
    fetchStorefrontConfig(store.id).then((cfg) => {
      if (!cancelled) setConfig(cfg);
    });
    return () => {
      cancelled = true;
    };
  }, [store?.id]);

  // Filter, Search & Sort - VARIANTS ONLY
  const filteredVariants = useMemo(() => {
    // Flatten all variants from all products and track parent product
    const allVariants: Array<ProductVariant & { baseProductName: string; baseProductImage: string; baseItemType: string; baseProductVariants: ProductVariant[] }> = [];

    items.forEach((product) => {
      if (product.variants && product.variants.length > 0) {
        product.variants.forEach((variant) => {
          allVariants.push({
            ...variant,
            baseProductName: product.product_name || "Product",
            baseProductImage: product.image_url || "",
            baseItemType: product.item_type || "product",
            baseProductVariants: product.variants || [],
          });
        });
      }
    });

    // Filter by search query and product/service type
    const searchLower = searchQuery.trim().toLowerCase();
    const result = allVariants.filter((v) => {
      if (filter === "products" && v.baseItemType === "service") return false;
      if (filter === "services" && v.baseItemType !== "service") return false;
      return (
        !searchLower ||
        v.title.toLowerCase().includes(searchLower) ||
        v.baseProductName.toLowerCase().includes(searchLower) ||
        v.description.toLowerCase().includes(searchLower) ||
        v.valueProposition.toLowerCase().includes(searchLower) ||
        v.features.some((f) => f.toLowerCase().includes(searchLower))
      );
    });

    // Sort by the selected option (newest/popular keep DB order)
    const sorted = [...result];
    if (sortBy === "price-low") sorted.sort((a, b) => a.price - b.price);
    if (sortBy === "price-high") sorted.sort((a, b) => b.price - a.price);
    return sorted;
  }, [items, searchQuery, filter, sortBy]);

  const handleMessageStore = async () => {
    if (!user || !profile?.id) { toast.error("Sign in to message this store."); navigate("/login"); return; }
    if (!store?.owner_user_id) { toast.error("Store owner not available for messaging."); return; }
    if (store.owner_user_id === user.id) { toast.info("This is your own store."); return; }

    // Resolve both actors
    const { data: customerActor } = await supabase
      .from("actors")
      .select("id")
      .eq("profile_id", profile.id)
      .maybeSingle();

    if (!customerActor?.id) {
      toast.error("Unable to resolve your account for messaging.");
      return;
    }

    const { data: vendorProfile } = await supabase
      .from("profiles")
      .select("id")
      .eq("user_id", store.owner_user_id)
      .maybeSingle();

    if (!vendorProfile?.id) {
      toast.error("Unable to resolve store owner for messaging.");
      return;
    }

    const { data: vendorActor } = await supabase
      .from("actors")
      .select("id")
      .eq("profile_id", vendorProfile.id)
      .maybeSingle();

    if (!vendorActor?.id) {
      toast.error("Unable to resolve store owner for messaging.");
      return;
    }

    const a = customerActor.id, b = vendorActor.id;
    const { data: existing } = await supabase
      .from("conversations" as any)
      .select("id")
      .or(`and(participant_1.eq.${a},participant_2.eq.${b}),and(participant_1.eq.${b},participant_2.eq.${a})`)
      .maybeSingle();
    let convId = (existing as any)?.id;
    if (!convId) {
      const { data: created } = await supabase
        .from("conversations" as any)
        .insert({ participant_1: a, participant_2: b } as any)
        .select("id")
        .single();
      convId = (created as any).id;
    }

    // Role-based routing: vendors use their studio, customers use customer dashboard
    if (profile?.role === 'vendor') {
      navigate(`/messages?c=${convId}`);
    } else {
      navigate(`/customer-dash?section=Messages&c=${convId}`);
    }
  };

  const scrollToProducts = () => {
    document.querySelector('[data-section=filter-products]')?.scrollIntoView({ behavior: 'smooth' });
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="animate-spin rounded-full h-8 w-8 border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  if (!store) {
    return (
      <div className="min-h-screen relative">
        <HoneycombBackground />
        <Header />
        <div className="relative z-10 flex flex-col items-center justify-center py-20 px-4">
          <h2 className="text-xl font-display font-bold text-foreground mb-2">Store Not Found</h2>
          <button onClick={() => navigate("/")} className="btn-gold px-6 py-2.5 text-sm">Go Home</button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen relative">
      <HoneycombBackground />
      <Header />

      <main className="relative z-10">
        {/* SECTION: HERO */}
        {store && (
          <HeroSection
            storeName={store.brand_name || 'Store'}
            bannerUrl={store.banner_url || undefined}
            logoUrl={store.logo_url || undefined}
            description={store.description || undefined}
            whatsappNumber={store.whatsapp_number || undefined}
            featuredImageUrl={getFeatureImage(config)}
            onMessageClick={handleMessageStore}
            onShopClick={scrollToProducts}
          />
        )}

        {/* SECTION: ADS & SPECIAL OFFERS */}
        <AdsSpecialOffers
          promos={getPromos(config)}
          showDeals={getShowDealsSection(config)}
          onShopClick={scrollToProducts}
        />

        {/* SECTION: PRODUCT DISCOVERY - search, filters, sort & grid */}
        <section data-section="filter-products" className="py-12 md:py-16 lg:py-20 bg-gradient-to-br from-secondary/30 to-background">
          <div className="max-w-7xl mx-auto px-4 md:px-8">
            <div className="space-y-8">
              <motion.div
                initial={gridTransition}
                whileInView={gridAnimate}
                viewport={{ once: true }}
                transition={gridTransitionConfig}
                className="space-y-2"
              >
                <h2 className="text-3xl md:text-4xl font-display font-bold text-foreground">Shop All</h2>
                <p className="text-muted-foreground text-lg">Explore our full selection of products and services</p>
              </motion.div>

              {/* Search & Filter Controls */}
              <div className="space-y-4">
                {/* Search Bar */}
                <div className="relative">
                  <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" size={18} />
                  <input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search products, services, brands..."
                    className="w-full pl-12 pr-4 py-3 rounded-2xl bg-card border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 text-sm md:text-base"
                  />
                </div>

                {/* Filter Chips + Sort Dropdown */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    {(["all", "products", "services"] as const).map((f) => (
                      <button
                        key={f}
                        onClick={() => setFilter(f)}
                        className={`px-4 py-2 rounded-full text-sm font-medium transition-colors ${
                          filter === f
                            ? "bg-primary text-primary-foreground shadow-lg shadow-primary/30"
                            : "bg-card text-muted-foreground border border-border hover:text-foreground"
                        }`}
                      >
                        {f === "all" ? "All" : f === "products" ? "Products" : "Services"}
                      </button>
                    ))}
                  </div>

                  <div className="relative self-start sm:self-auto">
                    <button
                      onClick={() => setShowFilters((v) => !v)}
                      className="flex items-center gap-2 rounded-full bg-card border border-border px-4 py-2 text-sm font-medium text-foreground hover:border-primary/40 transition-colors"
                    >
                      <SortAsc size={16} />
                      <span>{sortLabels[sortBy]}</span>
                      <ChevronDown size={16} className={`transition-transform duration-200 ${showFilters ? "rotate-180" : ""}`} />
                    </button>

                    <AnimatePresence>
                      {showFilters && (
                        <motion.div
                          initial={{ opacity: 0, y: -6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -6 }}
                          transition={transitions.quick}
                          className="absolute right-0 top-full mt-2 w-56 z-40 rounded-2xl bg-card border border-border p-1 shadow-xl"
                        >
                          {(Object.keys(sortLabels) as Array<keyof typeof sortLabels>).map((key) => (
                            <button
                              key={key}
                              onClick={() => { setSortBy(key); setShowFilters(false); }}
                              className={`w-full rounded-xl px-4 py-2.5 text-left text-sm transition-colors ${
                                sortBy === key
                                  ? "bg-primary/10 text-primary font-semibold"
                                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
                              }`}
                            >
                              {sortLabels[key]}
                            </button>
                          ))}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>
              </div>

              {/* Variants Grid */}
              {filteredVariants.length === 0 ? (
                <div className="text-center py-20 text-muted-foreground">
                  <Package size={48} className="mx-auto mb-4 opacity-30" />
                  <p className="text-lg font-semibold mb-2">No items found</p>
                  <p className="text-sm">Try adjusting your search query or filters</p>
                </div>
              ) : (
                <motion.div
                  initial={gridTransition}
                  whileInView={gridAnimate}
                  viewport={{ once: true }}
                  transition={{ ...gridTransitionConfig, delay: 0.1 }}
                  className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-6"
                >
                  {filteredVariants.map((variant, index) => {
                    const variantId = parseInt(variant.id.replace(/\D/g, ''), 10) || (1000 + index);
                    const isFeatured = index === 1 && variant.tag === "Most Popular";
                    return (
                      <ProductCard
                        key={variant.id}
                        id={variantId}
                        product_name={variant.title}
                        price={variant.price}
                        old_price={variant.originalPrice}
                        image_url={variant.baseProductImage}
                        category={variant.baseProductName}
                        storeName={store?.brand_name || "The Hive Store"}
                        stock_count={10}
                        item_type={variant.baseItemType}
                        description={variant.description}
                        isService={variant.baseItemType === "service"}
                        variant={variant as any}
                        allVariants={variant.baseProductVariants as any}
                        isFeatured={isFeatured}
                        storeWhatsapp={store?.whatsapp_number || null}
                        onBuyNow={() => {
                          setSelectedItem({
                            id: variantId,
                            item_name: variant.title,
                            price: variant.price,
                            image_url: variant.baseProductImage,
                            store_name: store?.brand_name || "Store",
                            sme_id: store?.id,
                            store_id: store?.id,
                            store_whatsapp: store?.whatsapp_number || null,
                            item_type: variant.baseItemType,
                          });
                          setDrawerOpen(true);
                        }}
                        onAddToCart={() => {
                          addItem({
                            offer_id: variantId,
                            item_name: variant.title,
                            unit_price: variant.price,
                            image_url: variant.baseProductImage,
                            item_type: variant.baseItemType === "service" ? "service" : "physical",
                          });
                          toast.success("Added to cart");
                        }}
                      />
                    );
                  })}
                </motion.div>
              )}
            </div>
          </div>
        </section>

        {/* SECTION: STORE INFO */}
        <StoreInfoSection
          storeName={store.brand_name || 'Store'}
          aboutUsText={getAboutUsText(config, store.description)}
          whatsappNumber={store.whatsapp_number || undefined}
          storeImageUrl={getFeatureImage(config)}
          onMessageClick={handleMessageStore}
        />

        {/* SECTION: REVIEWS & SOCIAL PROOF */}
        <ReviewsSection storeId={store.id} />
      </main>

      {/* Floating Cart Button */}
      <AnimatePresence>
        {itemCount > 0 && !cartOpen && !drawerOpen && (
          <motion.button
            initial={{ scale: prefersReducedMotion ? 1 : 0, y: prefersReducedMotion ? 0 : 20 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: prefersReducedMotion ? 1 : 0, y: prefersReducedMotion ? 0 : 20 }}
            transition={prefersReducedMotion ? { duration: 0.2, ease: "easeOut" } : { type: "spring", bounce: 0.2, duration: 0.4 }}
            onClick={() => setCartOpen(true)}
            className="fixed bottom-6 right-6 z-[70] flex items-center gap-2 rounded-full bg-primary px-5 py-3.5 text-primary-foreground shadow-2xl shadow-primary/40 hover:scale-105 transition-transform"
          >
            <ShoppingCart size={18} />
            <span className="text-sm font-bold">View Cart</span>
            <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-background px-1.5 text-xs font-bold text-primary">
              {itemCount}
            </span>
          </motion.button>
        )}
      </AnimatePresence>

      {/* Modals */}
      <CheckoutDrawer open={drawerOpen} onOpenChange={setDrawerOpen} item={selectedItem} />
      <CartDrawer
        open={cartOpen}
        onOpenChange={setCartOpen}
        storeId={store?.id ?? null}
        smeId={store?.id ?? null}
        storeName={store?.brand_name || "Store"}
        storeWhatsapp={store?.whatsapp_number ?? null}
      />

      {/* Bot Assistant */}
      <StorefrontBot
        storeName={store?.brand_name || "Store"}
        storeDescription={store?.description || ""}
      />
    </div>
  );
};

export default StorePage;
