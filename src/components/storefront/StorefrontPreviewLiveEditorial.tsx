import { useEffect, useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, ChevronDown, SortAsc, Package } from 'lucide-react';
import HeroSection from './HeroSection';
import AdsSpecialOffers from './AdsSpecialOffers';
import StoreInfoSection from './StoreInfoSection';
import ProductCard from './ProductCard';
import { ReviewsSection } from './StorefrontSections';
import { generateVariants } from '@/lib/variantGenerator';
import { useUnifiedCart } from '@/hooks/useUnifiedCart';
import CartDrawer from '@/components/CartDrawer';
import {
  BrandColors,
  BackgroundBanner,
  generateCSSVariables,
  type StorefrontConfig,
} from '@/lib/storefrontConfig';
import { transitions } from '@/lib/spring-tokens';
import { useReducedMotion } from '@/hooks/use-reduced-motion';

export interface StorefrontPreviewLiveEditorialProps {
  storeId: number;
  storeName: string;
  heroTitle: string;
  heroSubtitle: string;
  heroImageUrl?: string;
  logoUrl?: string;
  description?: string;
  whatsappNumber?: string;
  businessType?: string;
  offers?: any[];
  isVerified?: boolean;
  // Branding
  brandColors?: BrandColors;
  backgroundBanner?: BackgroundBanner;
  aboutUsText?: string;
  showDealsSection?: boolean;
}

type Prettify<T> = { [K in keyof T]: T[K] } & {};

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

interface ProductCardAddToCartPayload {
  id: number;
  product_name: string;
  price: number;
  image_url?: string | null;
  variant?: ProductVariant | null;
}

type SortOption = "newest" | "popular" | "price-low" | "price-high";

const sortLabels: Record<SortOption, string> = {
  newest: "Newest",
  popular: "Popular",
  "price-low": "Price: Low to High",
  "price-high": "Price: High to Low",
};

const StorefrontPreviewLiveEditorial = ({
  storeId,
  storeName,
  heroTitle,
  heroSubtitle,
  heroImageUrl,
  logoUrl,
  description,
  whatsappNumber,
  offers = [],
  // Branding
  brandColors,
  backgroundBanner,
  aboutUsText,
  showDealsSection = true,
}: StorefrontPreviewLiveEditorialProps) => {
  const [previewKey, setPreviewKey] = useState(0);
  const { prefersReducedMotion } = useReducedMotion();
  const [searchQuery, setSearchQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "products" | "services">("all");
  const [sortBy, setSortBy] = useState<SortOption>("newest");
  const [showFilters, setShowFilters] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const { addItem } = useUnifiedCart();

  // Generate CSS variables from brand colors
  const cssVars = useMemo(() => generateCSSVariables(brandColors || { primary: '#B37C1C', secondary: '#D4A574', accent: '#FFFBF2' }), [brandColors]);

  // Ensure all offers have variants
  const offersWithVariants = useMemo(() => {
    return (offers || []).map((offer: any) => {
      if (offer.variants && offer.variants.length > 0) {
        return offer;
      }

      const generated = generateVariants(
        offer.product_name,
        offer.price || 1000,
        offer.item_type === "service" ? "service" : "product",
        offer.category,
        offer.description
      );

      return {
        ...offer,
        variants: generated.variants,
      };
    });
  }, [offers]);

  // Derive promo codes from offers that carry a discount
  const promos = useMemo<StorefrontConfig['promos']>(() => {
    return (offers || [])
      .filter((o: any) => o.discount_type && Number(o.discount_value) > 0)
      .slice(0, 3)
      .map((o: any) => ({
        id: String(o.id),
        code: (o.product_name || "OFFER").replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 12) || "OFFER",
        discount: Number(o.discount_value) || 0,
        type: (o.discount_type === "fixed" ? "fixed" : "percentage") as "percentage" | "fixed",
        created_at: o.created_at || new Date().toISOString(),
      }));
  }, [offers]);

  // Filter, Search & Sort - VARIANTS ONLY (mirrors StorePage)
  const filteredVariants = useMemo(() => {
    // Flatten all variants from all products and track parent product
    const allVariants: Array<ProductVariant & { baseProductName: string; baseProductImage: string; baseItemType: string; baseProductVariants: ProductVariant[] }> = [];

    offersWithVariants.forEach((product: any) => {
      if (product.variants && product.variants.length > 0) {
        product.variants.forEach((variant: ProductVariant) => {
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
  }, [offersWithVariants, searchQuery, filter, sortBy]);

  const gridTransition = { opacity: 0 };
  const gridAnimate = { opacity: 1 };
  const gridTransitionConfig = prefersReducedMotion ? transitions.reduced : transitions.gentle;

  const scrollToProducts = () => {
    document.querySelector('[data-section=filter-products]')?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleAddToCart = (item: ProductCardAddToCartPayload) => {
    addItem({
      offer_id: Number(item.id),
      item_name: item.product_name || "Item",
      unit_price: Number(item.price) || 0,
      image_url: item.image_url || null,
      quantity: 1,
      item_type: item.item_type || "physical",
      store_id: storeId,
      store_name: storeName || "The Hive Store",
      sme_id: storeId,
    });
    setCartOpen(true);
  };

  // Force re-render when key props change
  useEffect(() => {
    setPreviewKey((prev) => prev + 1);
  }, [storeName, heroImageUrl, logoUrl, heroTitle, heroSubtitle, description, offersWithVariants.length, brandColors, backgroundBanner, aboutUsText, showDealsSection]);

  return (
    <div
      key={previewKey}
      className="h-full overflow-y-auto bg-white"
      style={{ scrollBehavior: 'smooth', ...cssVars }}
    >
      {/* BACKGROUND BANNER AT TOP */}
      {backgroundBanner && (
        <div
          className="w-full h-20 md:h-32"
          style={{
            ...backgroundBanner.type === 'image' ? { backgroundImage: `url(${backgroundBanner.url})`, backgroundSize: 'cover', backgroundPosition: 'center' } : {},
            ...backgroundBanner.type === 'gradient' && backgroundBanner.gradient ? { background: `linear-gradient(135deg, ${backgroundBanner.gradient[0]} 0%, ${backgroundBanner.gradient[1]} 100%)` } : {},
            ...backgroundBanner.type === 'pattern' && backgroundBanner.pattern ? { backgroundImage: `url("data:image/svg+xml,${encodeURIComponent(backgroundBanner.pattern)}")`, backgroundSize: '60px 60px' } : {},
          }}
        />
      )}

      {/* SECTION 1: HERO */}
      <HeroSection
        storeName={heroTitle || storeName}
        tagline={heroSubtitle}
        bannerUrl={heroImageUrl || undefined}
        logoUrl={logoUrl}
        description={description}
        whatsappNumber={whatsappNumber}
        featuredImageUrl={heroImageUrl || undefined}
        onMessageClick={() => {}}
        onShopClick={scrollToProducts}
      />

      {/* SECTION 2: ADS & SPECIAL OFFERS */}
      <AdsSpecialOffers
        promos={promos}
        showDeals={showDealsSection}
        onShopClick={scrollToProducts}
      />

      {/* SECTION 3: PRODUCT DISCOVERY - search, filters, sort & grid */}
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
                      storeName={storeName || "The Hive Store"}
                      stock_count={10}
                      item_type={variant.baseItemType}
                      description={variant.description}
                      isService={variant.baseItemType === "service"}
                      variant={variant as any}
                      allVariants={variant.baseProductVariants as any}
                      isFeatured={isFeatured}
                      storeWhatsapp={whatsappNumber || null}
                      onAddToCart={handleAddToCart}
                    />
                  );
                })}
              </motion.div>
            )}
          </div>
        </div>
      </section>

      {/* SECTION 4: STORE INFO */}
      <StoreInfoSection
        storeName={storeName}
        aboutUsText={aboutUsText || description || ''}
        whatsappNumber={whatsappNumber}
        storeImageUrl={heroImageUrl}
        onMessageClick={() => {}}
      />

      {/* SECTION 5: REVIEWS & SOCIAL PROOF */}
      <ReviewsSection storeId={storeId} />

      {/* Footer spacing */}
      <div className="h-12" />

      <CartDrawer open={cartOpen} onOpenChange={setCartOpen} />
    </div>
  );
};

export default StorefrontPreviewLiveEditorial;
