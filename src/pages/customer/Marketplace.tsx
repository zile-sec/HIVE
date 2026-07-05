import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  ShoppingBag, TrendingUp, Zap, Sparkles, Heart, Flame, Search, SlidersHorizontal, ChevronRight
} from "lucide-react";
import FeaturedItemCard, { type FeaturedItem } from "@/components/FeaturedItemCard";
import PremiumCategoryCard from "@/components/PremiumCategoryCard";
import CheckoutDrawer from "@/components/CheckoutDrawer";
import GlobalFooter from "@/components/GlobalFooter";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

const mapItem = (item: any): FeaturedItem => ({
  id: item.id,
  item_name: item.product_name || "Unnamed",
  price: item.price || 0,
  old_price: item.old_price,
  image_url: item.image_url,
  store_name: item.sme_stores?.brand_name || "The Hive Store",
  store_whatsapp: item.sme_stores?.whatsapp_number || null,
  category: item.category || "General",
  is_featured: (item.stock_count ?? 0) > 10,
  in_stock: (item.stock_count ?? 0) > 0,
  fast_delivery: item.fulfillment_type === "express",
  free_shipping: (item.price ?? 0) > 100,
  item_type: item.item_type === "service" ? "service" : "product",
  sme_id: item.sme_id,
});

const HorizontalScrollRow = ({ title, icon, subtitle, badge, badgeColor, items, variant = "default" }: { title: string; icon: React.ReactNode; subtitle: string; badge?: string; badgeColor?: string; items: FeaturedItem[]; variant?: "default" | "hot" | "trending" }) => {
  if (items.length === 0) return null;

  return (
    <div className="mb-8">
      <div className="flex items-center gap-3 mb-1">
        <div className="w-10 h-10 rounded-full bg-secondary flex items-center justify-center">{icon}</div>
        <div className="flex-1">
          <div className="flex items-center gap-2">
            <h3 className="text-lg font-display font-bold text-foreground">{title}</h3>
            {badge && (
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full text-white ${badgeColor || "bg-primary"}`}>
                {badge}
              </span>
            )}
          </div>
          <p className="text-xs text-muted-foreground">{subtitle}</p>
        </div>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4 pt-3">
        {items.map((item, i) => (
          <FeaturedItemCard key={item.id} item={item} index={i} variant={variant} onBuyNow={() => {}} />
        ))}
      </div>
    </div>
  );
};

const Marketplace = () => {
  const navigate = useNavigate();
  const { profile } = useAuth();
  const [allItems, setAllItems] = useState<FeaturedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedItem, setSelectedItem] = useState<FeaturedItem | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    const fetchItems = async () => {
      setLoading(true);
      try {
        const { data, error } = await supabase
          .from("hive_catalogue")
          .select("*, sme_stores(brand_name, whatsapp_number)")
          .eq("is_active", true)
          .order("created_at", { ascending: false })
          .limit(60);

        if (error) { toast.error("Failed to load marketplace."); }
        if (data && data.length > 0) {
          setAllItems(data.map(mapItem));
        }
      } catch (err) {
        toast.error("Error loading marketplace");
      } finally {
        setLoading(false);
      }
    };
    fetchItems();
  }, []);

  // Derive rows (mirroring DashboardHomeSection structure)
  const userPrefs = (profile?.preferences || []).filter((p: string) => !p.startsWith("philosophy:"));
  const recommended = userPrefs.length > 0
    ? allItems.filter(i => userPrefs.some((p: string) => i.category?.toLowerCase().includes(p.toLowerCase())))
    : allItems.slice(0, 8);

  const trending = [...allItems].sort((a, b) => (b.rating || 0) - (a.rating || 0)).slice(0, 8);
  const hotDeals = allItems.filter(i => i.old_price && i.old_price > i.price).slice(0, 8);

  const filteredItems = allItems.filter(item =>
    !searchQuery || item.item_name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="max-w-5xl mx-auto">
      <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} className="mb-8">
        <h2 className="text-3xl md:text-4xl font-display font-bold text-foreground">
          Marketplace
        </h2>
        <p className="text-muted-foreground mt-2">Discover amazing products and exclusive deals.</p>

        {/* Search Bar */}
        <div className="flex gap-3 mt-6">
          <div className="flex-1 relative">
            <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search products, services, stores..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-3 rounded-xl bg-card border border-border text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-all"
              style={{ borderColor: "#B37C1C" }}
            />
          </div>
          <button className="px-4 py-3 rounded-xl bg-card border border-border hover:bg-secondary transition-colors">
            <SlidersHorizontal size={18} className="text-muted-foreground" />
          </button>
        </div>
      </motion.div>

      {allItems.length === 0 && !loading ? (
        <div className="text-center py-20 text-muted-foreground">
          <ShoppingBag size={48} className="mx-auto mb-3 opacity-30" />
          <p className="text-sm">No products in the catalogue yet. Check back soon!</p>
        </div>
      ) : (
        <>
          {/* Row 1: Recommended */}
          <div className="mb-8">
            <div className="flex items-center gap-3 mb-1">
              <div className="w-10 h-10 rounded-full bg-secondary flex items-center justify-center"><Heart size={20} className="text-primary" /></div>
              <div className="flex-1">
                <h3 className="text-lg font-display font-bold text-foreground">Recommended For You</h3>
                <p className="text-xs text-muted-foreground">Based on your interests</p>
              </div>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4 pt-3">
              {loading ? (
                [...Array(5)].map((_, i) => <div key={i} className="bg-card border border-border rounded-xl h-40 animate-pulse" />)
              ) : (
                recommended.map((item, i) => (
                  <FeaturedItemCard key={item.id} item={item} index={i} variant="default" onBuyNow={(item) => { setSelectedItem(item); setDrawerOpen(true); }} />
                ))
              )}
            </div>
          </div>

          {/* Row 2: Trending */}
          <div className="mb-8">
            <div className="flex items-center gap-3 mb-1">
              <div className="w-10 h-10 rounded-full bg-secondary flex items-center justify-center"><TrendingUp size={20} className="text-primary" /></div>
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <h3 className="text-lg font-display font-bold text-foreground">Trending Now</h3>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full text-white bg-orange-500">HOT</span>
                </div>
                <p className="text-xs text-muted-foreground">Most popular items</p>
              </div>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4 pt-3">
              {loading ? (
                [...Array(5)].map((_, i) => <div key={i} className="bg-card border border-border rounded-xl h-40 animate-pulse" />)
              ) : (
                trending.map((item, i) => (
                  <FeaturedItemCard key={item.id} item={item} index={i} variant="default" onBuyNow={(item) => { setSelectedItem(item); setDrawerOpen(true); }} />
                ))
              )}
            </div>
          </div>

          {/* Row 3: Hot Deals */}
          <div className="mb-8">
            <div className="flex items-center gap-3 mb-1">
              <div className="w-10 h-10 rounded-full bg-secondary flex items-center justify-center"><Flame size={20} className="text-primary" /></div>
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <h3 className="text-lg font-display font-bold text-foreground">Hot Deals</h3>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full text-white bg-red-500">SALE</span>
                </div>
                <p className="text-xs text-muted-foreground">Limited time offers</p>
              </div>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4 pt-3">
              {loading ? (
                [...Array(5)].map((_, i) => <div key={i} className="bg-card border border-border rounded-xl h-40 animate-pulse" />)
              ) : (
                hotDeals.map((item, i) => (
                  <FeaturedItemCard key={item.id} item={item} index={i} variant="hot" onBuyNow={(item) => { setSelectedItem(item); setDrawerOpen(true); }} />
                ))
              )}
            </div>
          </div>

          {/* Row 4: Premium Categories Section */}
          <div className="mb-8">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-secondary flex items-center justify-center">
                <ChevronRight size={20} className="text-primary" />
              </div>
              <div>
                <h3 className="text-lg font-display font-bold text-foreground">Explore Categories</h3>
                <p className="text-xs text-muted-foreground">Curated shopping experiences</p>
              </div>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-4 sm:gap-6">
              {[
                {
                  label: "Fashion",
                  description: "Trending styles, streetwear & formal wear",
                  imageUrl: "https://cdn.builder.io/api/v1/image/assets%2F4bf015b55143432d9c1c69e328364ff3%2F4738e72a426d4c5592aa5a70cf81c44f?format=webp&width=800&height=1200",
                  path: "/category/fashion",
                  accentColor: "#3B4C8F",
                },
                {
                  label: "Tech",
                  description: "Latest gadgets, phones & smart devices",
                  imageUrl: "https://cdn.builder.io/api/v1/image/assets%2F4bf015b55143432d9c1c69e328364ff3%2F4480a768d47d4386a883353f2f6a302f?format=webp&width=800&height=1200",
                  path: "/category/tech",
                  accentColor: "#06B6D4",
                },
                {
                  label: "Entertainment",
                  description: "Events, experiences & media services",
                  imageUrl: "https://cdn.builder.io/api/v1/image/assets%2F4bf015b55143432d9c1c69e328364ff3%2Fe70524cb2bbe41ba95ac86c6a76936ba?format=webp&width=800&height=1200",
                  path: "/category/entertainment",
                  accentColor: "#8B5CF6",
                },
                {
                  label: "Food",
                  description: "Fresh meals, snacks & local delicacies",
                  imageUrl: "https://cdn.builder.io/api/v1/image/assets%2F4bf015b55143432d9c1c69e328364ff3%2F04e2e15aa3524f06b0a1964a4a8b8dd5?format=webp&width=800&height=1200",
                  path: "/category/food",
                  accentColor: "#F97316",
                },
                {
                  label: "Beauty",
                  description: "Skincare, makeup & cosmetics",
                  imageUrl: "https://cdn.builder.io/api/v1/image/assets%2F4bf015b55143432d9c1c69e328364ff3%2F9c864285676e4cb485d271b033e1cc3f?format=webp&width=800&height=1200",
                  path: "/category/beauty",
                  accentColor: "#EC4899",
                },
              ].map((cat, i) => (
                <PremiumCategoryCard
                  key={cat.label}
                  label={cat.label}
                  description={cat.description}
                  imageUrl={cat.imageUrl}
                  path={cat.path}
                  accentColor={cat.accentColor}
                  index={i}
                />
              ))}
            </div>
          </div>

          {/* All items (search results if applicable) */}
          {searchQuery && (
            <>
              <h3 className="text-lg font-display font-bold text-foreground mb-4">Search Results</h3>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4 mb-8">
                {filteredItems.map((item, i) => (
                  <FeaturedItemCard
                    key={item.id}
                    item={item}
                    index={i}
                    onBuyNow={(it) => { setSelectedItem(it); setDrawerOpen(true); }}
                  />
                ))}
              </div>
            </>
          )}
        </>
      )}

      <CheckoutDrawer open={drawerOpen} onOpenChange={setDrawerOpen} item={selectedItem} />

      <GlobalFooter />
    </div>
  );
};

export default Marketplace;
