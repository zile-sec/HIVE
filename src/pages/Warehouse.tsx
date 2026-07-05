import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  Warehouse as WarehouseIcon, Package, TrendingUp, Truck, Search,
  LayoutDashboard, Boxes, Users, CreditCard, Settings, Plus,
  Image, DollarSign, Hash, Lock, Trash2, Edit
} from "lucide-react";
import HoneycombBackground from "@/components/HoneycombBackground";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import WarehouseSidebar from "@/components/WarehouseSidebar";

const sidebarItems = [
  { label: "Dashboard", icon: LayoutDashboard, id: "dashboard" },
  { label: "Bulk Inventory", icon: Boxes, id: "inventory" },
  { label: "Wholesale Catalog", icon: Package, id: "catalog" },
  { label: "SME Partner Network", icon: Users, id: "partners" },
  { label: "Payouts & Ledger", icon: CreditCard, id: "payouts" },
  { label: "Store Settings", icon: Settings, id: "settings" },
];

interface InventoryItem {
  id: number;
  product_name: string | null;
  price: number | null;
  wholesale_price: number | null;
  stock_count: number | null;
  category: string | null;
  image_url: string | null;
  is_wholesale: boolean | null;
  is_wholesale_enabled: boolean | null;
  resell_code: string | null;
}

interface WholesaleProduct {
  id: number;
  product_name: string | null;
  price: number | null;
  wholesale_price: number | null;
  category: string | null;
  description: string | null;
  image_url: string | null;
  is_wholesale: boolean;
  is_wholesale_enabled: boolean;
  sme_id: number | null;
  stock_count: number | null;
  sme_stores?: { brand_name: string } | null;
}

const Warehouse = () => {
  const navigate = useNavigate();
  const { user, profile, signOut } = useAuth();
  const [activeSection, setActiveSection] = useState("catalog");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [addItemOpen, setAddItemOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [storeId, setStoreId] = useState<number | null>(null);

  // Add item form state
  const [newName, setNewName] = useState("");
  const [newPrice, setNewPrice] = useState("");
  const [newWholesalePrice, setNewWholesalePrice] = useState("");
  const [newStock, setNewStock] = useState("");
  const [newCategory, setNewCategory] = useState("");
  const [privateCode, setPrivateCode] = useState(false);
  const [newResellCode, setNewResellCode] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);

  // Ledger state
  const [ledgerEntries, setLedgerEntries] = useState<any[]>([]);

  // Wholesale catalog cloning state
  const [wholesaleProducts, setWholesaleProducts] = useState<WholesaleProduct[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [cloneDrawerOpen, setCloneDrawerOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<WholesaleProduct | null>(null);
  const [customRetailPrice, setCustomRetailPrice] = useState("");
  const [isCloning, setIsCloning] = useState(false);

  useEffect(() => {
    if (user) {
      fetchStoreAndInventory();
      fetchWholesaleProducts();
    }
  }, [user]);

  const fetchStoreAndInventory = async () => {
    if (!user) return;
    setLoading(true);

    try {
      let sid: number | null = null;

      // Find or auto-create store owned by this user
      const { data: store } = await supabase
        .from("sme_stores")
        .select("id, brand_name, is_published")
        .eq("owner_user_id", user.id)
        .maybeSingle();

      if (store?.id) {
        sid = store.id;
      } else {
        // Auto-create wholesale store for this user
        const { data: newStore, error: createError } = await supabase
          .from("sme_stores")
          .insert({
            owner_user_id: user.id,
            brand_name: profile?.full_name
              ? profile.full_name + "'s Wholesale"
              : "My Wholesale Store",
            business_type: "wholesale",
            is_published: true
          })
          .select("id")
          .single();

        if (createError) {
          console.error("[Warehouse] Error creating store:", createError);
          toast.error("Failed to set up wholesale store. Please refresh and try again.");
          setLoading(false);
          return;
        }

        sid = newStore?.id ?? null;

        if (sid) {
          // Also create vendor actor for this store
          const { error: actorError } = await supabase
            .from("actors")
            .insert({
              type: "vendor",
              store_id: sid,
              display_name: profile?.full_name || "Wholesaler",
              is_guest: false
            });

          if (actorError) {
            console.error("[Warehouse] Error creating vendor actor:", actorError);
            // Don't fail here - actor creation is non-critical
          } else {
            toast.success("Your wholesale store has been set up!");
          }
        }
      }

      setStoreId(sid);

      if (sid) {
        const { data: items } = await supabase
          .from("hive_catalogue")
          .select("id, product_name, price, wholesale_price, stock_count, category, image_url, is_wholesale, is_wholesale_enabled, resell_code")
          .eq("sme_id", sid)
          .order("created_at", { ascending: false });

        setInventory((items as InventoryItem[]) || []);
      }

      // Fetch ledger
      const { data: ledger } = await supabase
        .from("hive_ledger")
        .select("id, transaction_type, amount, created_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(20);

      setLedgerEntries(ledger || []);
    } catch (err) {
      console.error("[Warehouse] Exception in fetchStoreAndInventory:", err);
      toast.error("Error loading warehouse. Please refresh.");
    } finally {
      setLoading(false);
    }
  };

  const fetchWholesaleProducts = async () => {
    setCatalogLoading(true);
    try {
      const { data, error } = await supabase
        .from("hive_catalogue")
        .select("id, product_name, price, wholesale_price, category, description, image_url, is_wholesale, is_wholesale_enabled, sme_id, stock_count, sme_stores(brand_name)")
        .eq("is_wholesale", true)
        .eq("is_wholesale_enabled", true)
        .eq("is_active", true)
        .order("created_at", { ascending: false });

      if (error) {
        console.error("Error fetching wholesale products:", error);
        toast.error("Failed to load wholesale catalog");
        return;
      }

      // Filter out products owned by the current user to avoid self-imports
      const filtered = (data || []).filter((p: any) => {
        const storeId = typeof p.sme_stores === "object" ? p.sme_stores?.id : null;
        return storeId !== storeId;
      });

      setWholesaleProducts(filtered as WholesaleProduct[]);
    } catch (err: any) {
      console.error("Exception fetching wholesale products:", err);
      toast.error("Failed to load wholesale catalog");
    } finally {
      setCatalogLoading(false);
    }
  };

  const handleCloneProduct = async () => {
    if (!selectedProduct || !customRetailPrice) {
      toast.error("Please fill in all fields");
      return;
    }

    const retailPrice = parseFloat(customRetailPrice);
    if (isNaN(retailPrice) || retailPrice <= 0) {
      toast.error("Please enter a valid retail price");
      return;
    }

    if (!user) {
      toast.error("You must be logged in");
      return;
    }

    setIsCloning(true);
    try {
      // Fetch the vendor's store ID from sme_stores
      const { data: store, error: storeError } = await supabase
        .from("sme_stores")
        .select("id")
        .eq("owner_user_id", user.id)
        .single();

      if (storeError || !store) {
        console.error("Error fetching store:", storeError);
        toast.error("Store not found. Please set up your store first.");
        setIsCloning(false);
        return;
      }

      // Call the RPC to clone the wholesaler product
      const { data, error } = await supabase.rpc("clone_wholesaler_product", {
        p_wholesaler_product_id: selectedProduct.id,
        p_retail_price: retailPrice,
        p_vendor_store_id: store.id,
      });

      if (error) {
        console.error("Error cloning product via RPC:", error);
        toast.error(`Failed to import product: ${error.message}`);
        setIsCloning(false);
        return;
      }

      if (data?.success) {
        toast.success("✅ Product successfully imported to your store catalog!");

        // Reset form and close drawer
        setCloneDrawerOpen(false);
        setSelectedProduct(null);
        setCustomRetailPrice("");

        // Refresh inventory
        fetchStoreAndInventory();

        // Navigate to storefront builder
        setTimeout(() => {
          navigate("/studio/storefront-builder");
        }, 1500);
      } else {
        toast.error(`Failed to import product: ${data?.message || "Unknown error"}`);
      }
    } catch (err: any) {
      console.error("Exception cloning product:", err);
      toast.error("Failed to import product");
    } finally {
      setIsCloning(false);
    }
  };

  const handleOpenCloneDrawer = (product: WholesaleProduct) => {
    setSelectedProduct(product);
    const defaultPrice = (product.wholesale_price || 0) * 1.2; // 20% markup
    setCustomRetailPrice(defaultPrice.toFixed(2));
    setCloneDrawerOpen(true);
  };

  const handleLogout = async () => {
    await signOut();
    navigate("/");
  };

  const resetForm = () => {
    setNewName(""); setNewPrice(""); setNewWholesalePrice("");
    setNewStock(""); setNewCategory(""); setPrivateCode(false);
    setNewResellCode(""); setEditingId(null);
  };

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!storeId) {
      toast.error("Store setup failed. Please refresh and try again.");
      return;
    }

    const payload = {
      product_name: newName,
      price: parseFloat(newPrice) || 0,
      wholesale_price: parseFloat(newWholesalePrice) || 0,
      stock_count: parseInt(newStock) || 0,
      category: newCategory,
      sme_id: storeId,
      is_wholesale: true,
      is_wholesale_enabled: true,
      allow_reselling: true,
      resell_code: privateCode ? newResellCode : null,
      item_type: "product",
      is_active: true,
    };

    if (editingId) {
      const { error } = await supabase.from("hive_catalogue").update(payload).eq("id", editingId);
      if (error) { toast.error(error.message); return; }
      toast.success("✅ Done! Your update is live.");
    } else {
      const { error } = await supabase.from("hive_catalogue").insert(payload);
      if (error) { toast.error(error.message); return; }
      toast.success("✅ Done! Your update is live.");
    }

    resetForm();
    setAddItemOpen(false);
    fetchStoreAndInventory();
  };

  const handleEdit = (item: InventoryItem) => {
    setEditingId(item.id);
    setNewName(item.product_name || "");
    setNewPrice(String(item.price || ""));
    setNewWholesalePrice(String(item.wholesale_price || ""));
    setNewStock(String(item.stock_count || ""));
    setNewCategory(item.category || "");
    setPrivateCode(!!item.resell_code);
    setNewResellCode(item.resell_code || "");
    setAddItemOpen(true);
  };

  const handleDelete = async (id: number) => {
    const { error } = await supabase.from("hive_catalogue").delete().eq("id", id);
    if (error) { toast.error(error.message); return; }
    toast.success("Item removed.");
    fetchStoreAndInventory();
  };

  const handleToggleWholesale = async (item: InventoryItem) => {
    const newVal = !(item.is_wholesale_enabled);
    const { error } = await supabase.from("hive_catalogue")
      .update({ is_wholesale_enabled: newVal } as any)
      .eq("id", item.id);
    if (error) { toast.error(error.message); return; }
    toast.success(newVal ? "✅ Done! Your update is live." : "✅ Done! Your update is live.");
    fetchStoreAndInventory();
  };

  const filtered = inventory.filter(i =>
    !searchQuery || (i.product_name || "").toLowerCase().includes(searchQuery.toLowerCase())
  );

  const totalStock = inventory.reduce((s, i) => s + (i.stock_count || 0), 0);
  const totalValue = inventory.reduce((s, i) => s + ((i.price || 0) * (i.stock_count || 0)), 0);

  const stats = [
    { label: "Active Listings", value: String(inventory.length), icon: Package, color: "bg-primary/10 text-primary" },
    { label: "Total Stock Units", value: totalStock.toLocaleString(), icon: Truck, color: "bg-emerald-500/10 text-emerald-600" },
    { label: "Inventory Value", value: `ZMW ${totalValue.toLocaleString()}`, icon: TrendingUp, color: "bg-blue-500/10 text-blue-600" },
  ];

  const inputClass = "w-full px-4 py-3 rounded-2xl bg-secondary/50 border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 text-sm";

  const renderDashboard = () => (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 my-8">
        {stats.map((s, i) => (
          <motion.div key={s.label} initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 * i }}
            className="bg-card border border-border rounded-2xl p-5 flex items-center gap-4">
            <div className={`w-12 h-12 rounded-2xl ${s.color} flex items-center justify-center`}><s.icon size={22} /></div>
            <div>
              <p className="text-xs text-muted-foreground">{s.label}</p>
              <p className="text-xl font-bold text-foreground">{loading ? "..." : s.value}</p>
            </div>
          </motion.div>
        ))}
      </div>
    </>
  );

  const renderInventory = () => (
    <div className="bg-card border border-border rounded-2xl p-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-6">
        <h3 className="text-lg font-display font-bold text-foreground">📦 Bulk Inventory</h3>
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <div className="relative flex-1 sm:flex-initial">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Search..."
              className="pl-8 pr-4 py-2.5 rounded-2xl bg-secondary border border-border text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 w-full" />
          </div>
          <button onClick={() => { resetForm(); setAddItemOpen(true); }}
            className="btn-gold flex items-center gap-2 px-4 py-2.5 text-sm font-semibold whitespace-nowrap rounded-2xl">
            <Plus size={16} /> Add Item
          </button>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border/50">
              <th className="text-left py-3 px-4 text-xs font-semibold text-muted-foreground uppercase">Item</th>
              <th className="text-left py-3 px-4 text-xs font-semibold text-muted-foreground uppercase hidden sm:table-cell">Price</th>
              <th className="text-left py-3 px-4 text-xs font-semibold text-muted-foreground uppercase hidden md:table-cell">Stock</th>
              <th className="text-left py-3 px-4 text-xs font-semibold text-muted-foreground uppercase">Code</th>
              <th className="text-right py-3 px-4 text-xs font-semibold text-muted-foreground uppercase">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((item, i) => (
              <motion.tr key={item.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 * i }}
                className="border-b border-border/30 hover:bg-secondary/30 transition-colors">
                <td className="py-4 px-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-secondary/60 flex items-center justify-center text-lg">📦</div>
                    <span className="font-medium text-foreground text-sm">{item.product_name || "Unnamed"}</span>
                  </div>
                </td>
                <td className="py-4 px-4 text-foreground font-semibold hidden sm:table-cell">ZMW {item.price || 0}</td>
                <td className="py-4 px-4 text-muted-foreground hidden md:table-cell">{(item.stock_count || 0).toLocaleString()} units</td>
                <td className="py-4 px-4">
                  {item.resell_code ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-primary/10 text-primary text-xs font-semibold">
                      <Lock size={10} /> Private
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-secondary text-muted-foreground text-xs font-medium">Open</span>
                  )}
                </td>
                <td className="py-4 px-4 text-right flex items-center justify-end gap-2">
                  <button onClick={() => handleEdit(item)} className="text-xs font-semibold text-primary hover:underline">
                    <Edit size={14} />
                  </button>
                  <button onClick={() => handleDelete(item.id)} className="text-xs font-semibold text-destructive hover:underline">
                    <Trash2 size={14} />
                  </button>
                </td>
              </motion.tr>
            ))}
            {!loading && filtered.length === 0 && (
              <tr><td colSpan={5} className="py-8 text-center text-muted-foreground text-sm">No inventory items yet. Click "Add Item" to get started.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );

  const renderPartners = () => (
    <div className="bg-card border border-border rounded-2xl p-6">
      <h3 className="text-lg font-display font-bold text-foreground mb-2">🤝 SME Partner Network</h3>
      <p className="text-xs text-muted-foreground mb-6">Toggle items to list them publicly for SMEs to resell in the Bounty Mall.</p>
      <div className="space-y-3">
        {inventory.map((item) => (
          <div key={item.id} className="flex items-center justify-between p-4 rounded-xl border border-border hover:border-primary/30 transition-colors">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-secondary/60 flex items-center justify-center text-lg">📦</div>
              <div>
                <p className="text-sm font-semibold text-foreground">{item.product_name || "Unnamed"}</p>
                <p className="text-xs text-muted-foreground">ZMW {item.wholesale_price || item.price || 0} wholesale</p>
              </div>
            </div>
            <button onClick={() => handleToggleWholesale(item)}
              className={`w-12 h-7 rounded-full transition-all flex items-center px-1 ${(item as any).is_wholesale_enabled ? "bg-primary" : "bg-border"}`}>
              <motion.div animate={{ x: (item as any).is_wholesale_enabled ? 20 : 0 }} className="w-5 h-5 rounded-full bg-card shadow-md" />
            </button>
          </div>
        ))}
        {inventory.length === 0 && (
          <div className="text-center py-8 text-muted-foreground">
            <Users size={32} className="mx-auto mb-2 opacity-30" />
            <p className="text-sm">Add inventory items first, then toggle them for SME reselling.</p>
          </div>
        )}
      </div>
    </div>
  );

  const renderPayouts = () => (
    <div className="bg-card border border-border rounded-2xl p-6">
      <h3 className="text-lg font-display font-bold text-foreground mb-2">💰 Payouts & Ledger</h3>
      <p className="text-xs text-muted-foreground mb-6">Your transaction history</p>
      {ledgerEntries.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border/50">
                <th className="text-left py-3 px-4 text-xs font-semibold text-muted-foreground uppercase">Type</th>
                <th className="text-left py-3 px-4 text-xs font-semibold text-muted-foreground uppercase">Amount</th>
                <th className="text-left py-3 px-4 text-xs font-semibold text-muted-foreground uppercase">Date</th>
              </tr>
            </thead>
            <tbody>
              {ledgerEntries.map((entry) => (
                <tr key={entry.id} className="border-b border-border/30">
                  <td className="py-3 px-4 text-foreground capitalize">{entry.transaction_type || "—"}</td>
                  <td className="py-3 px-4 font-semibold text-foreground">ZMW {entry.amount || 0}</td>
                  <td className="py-3 px-4 text-muted-foreground text-xs">{new Date(entry.created_at).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="text-center py-8 text-muted-foreground">
          <CreditCard size={32} className="mx-auto mb-2 opacity-30" />
          <p className="text-sm">No transactions yet.</p>
        </div>
      )}
    </div>
  );

  const renderCatalog = () => (
    <div>
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-8">
        <div>
          <h3 className="text-lg font-display font-bold text-foreground">🏭 Wholesale Catalog Feed</h3>
          <p className="text-xs text-muted-foreground mt-1">Import products from verified wholesalers with instant markup calculations</p>
        </div>
        <button
          onClick={fetchWholesaleProducts}
          className="btn-gold px-4 py-2.5 text-sm font-semibold rounded-2xl flex items-center gap-2 whitespace-nowrap"
        >
          <Package size={16} /> Refresh Catalog
        </button>
      </div>

      {catalogLoading ? (
        <div className="text-center py-12 text-muted-foreground">
          <p className="text-sm">Loading wholesale products...</p>
        </div>
      ) : wholesaleProducts.length === 0 ? (
        <div className="text-center py-12 text-muted-foreground">
          <Package size={40} className="mx-auto mb-2 opacity-30" />
          <p className="text-sm">No wholesale products available yet</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {wholesaleProducts.map((product, idx) => {
            const defaultRetailPrice = (product.wholesale_price || 0) * 1.2;
            const profitMargin = defaultRetailPrice - (product.wholesale_price || 0);
            const sellerName = typeof product.sme_stores === "object" && product.sme_stores ? product.sme_stores.brand_name : "Unknown Seller";

            return (
              <motion.div
                key={product.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.05 * idx }}
                className="bg-card border border-border rounded-xl overflow-hidden flex flex-col hover:border-primary/50 hover:shadow-lg transition-all"
              >
                {/* Product Image */}
                <div className="w-full h-40 rounded-t-xl bg-secondary overflow-hidden flex items-center justify-center">
                  {product.image_url ? (
                    <img
                      src={product.image_url}
                      alt={product.product_name || "Product"}
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        e.currentTarget.style.display = "none";
                      }}
                    />
                  ) : (
                    <div className="text-4xl">📦</div>
                  )}
                </div>

                {/* Card Content */}
                <div className="p-4 flex flex-col gap-3 flex-1">
                  {/* Seller Badge */}
                  <div className="flex items-center gap-1.5">
                    <span className="w-5 h-5 rounded-full bg-primary/20 flex items-center justify-center text-[9px] font-bold text-primary">
                      {sellerName.charAt(0).toUpperCase()}
                    </span>
                    <span className="text-[10px] text-muted-foreground font-medium truncate flex-1">{sellerName}</span>
                  </div>

                  {/* Product Name */}
                  <h4 className="text-sm font-bold text-foreground line-clamp-2 min-h-[2.5rem]">
                    {product.product_name || "Unnamed Product"}
                  </h4>

                  {/* Category & Stock */}
                  <div className="flex items-center gap-2 flex-wrap">
                    {product.category && (
                      <span className="px-2 py-1 rounded-full bg-primary/10 text-primary text-[10px] font-semibold">
                        {product.category}
                      </span>
                    )}
                    {product.stock_count && (
                      <span className="text-[10px] text-muted-foreground font-medium">📦 {product.stock_count} units</span>
                    )}
                  </div>

                  {/* Pricing Grid */}
                  <div className="grid grid-cols-2 gap-2 bg-foreground/5 rounded-lg p-3 mt-auto">
                    <div>
                      <p className="text-[9px] text-muted-foreground font-semibold uppercase">Wholesale</p>
                      <p className="text-sm font-bold text-foreground">
                        ZMW {(product.wholesale_price || 0).toFixed(2)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[9px] text-muted-foreground font-semibold uppercase">Your Retail</p>
                      <p className="text-sm font-bold text-primary">
                        ZMW {defaultRetailPrice.toFixed(2)}
                      </p>
                    </div>
                    <div className="col-span-2 pt-2 border-t border-border">
                      <p className="text-[9px] text-muted-foreground font-semibold uppercase mb-1">Profit per Unit</p>
                      <p className="text-sm font-bold text-emerald-600">
                        +ZMW {profitMargin.toFixed(2)} ({((profitMargin / (product.wholesale_price || 1)) * 100).toFixed(0)}%)
                      </p>
                    </div>
                  </div>

                  {/* CTA Button */}
                  <button
                    onClick={() => handleOpenCloneDrawer(product)}
                    className="btn-gold w-full py-2.5 text-sm font-bold rounded-xl flex items-center justify-center gap-2 mt-3"
                  >
                    <Plus size={16} /> Import to My Store
                  </button>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );

  const renderSettings = () => (
    <div className="bg-card border border-border rounded-2xl p-6">
      <h3 className="text-lg font-display font-bold text-foreground mb-2">⚙️ Store Settings</h3>
      <p className="text-xs text-muted-foreground mb-6">Manage your wholesale account</p>
      <div className="space-y-4">
        <div className="p-4 rounded-xl border border-border">
          <p className="text-sm font-semibold text-foreground">Store ID</p>
          <p className="text-xs text-muted-foreground">{storeId || "Not linked"}</p>
        </div>
        <div className="p-4 rounded-xl border border-border">
          <p className="text-sm font-semibold text-foreground">Account Name</p>
          <p className="text-xs text-muted-foreground">{profile?.full_name || "—"}</p>
        </div>
        <div className="p-4 rounded-xl border border-border">
          <p className="text-sm font-semibold text-foreground">Phone</p>
          <p className="text-xs text-muted-foreground">{profile?.phone || "—"}</p>
        </div>
      </div>
    </div>
  );

  const renderContent = () => {
    switch (activeSection) {
      case "inventory": return renderInventory();
      case "catalog": return renderCatalog();
      case "partners": return renderPartners();
      case "payouts": return renderPayouts();
      case "settings": return renderSettings();
      default: return <>{renderDashboard()}{renderInventory()}</>;
    }
  };

  const renderPageContent = () => (
    <div className="max-w-6xl mx-auto">
      <div className="flex items-center gap-3 mb-6">
        <div className="w-10 h-10 rounded-2xl bg-primary/10 flex items-center justify-center"><WarehouseIcon size={22} className="text-primary" /></div>
        <div>
          <h2 className="text-2xl font-display font-bold text-foreground">Wholesale <span className="text-primary">Warehouse</span></h2>
          <p className="text-sm text-muted-foreground">Bulk Sourcing Portal</p>
        </div>
      </div>
      {loading && !storeId ? (
        <div className="flex flex-col items-center justify-center py-12">
          <div className="w-12 h-12 rounded-full border-4 border-primary/20 border-t-primary animate-spin mb-4" />
          <p className="text-muted-foreground">Setting up your wholesale store...</p>
        </div>
      ) : (
        renderContent()
      )}
    </div>
  );

  return (
    <div className="min-h-screen relative">
      <HoneycombBackground />
      <WarehouseSidebar activeSection={activeSection} onSectionChange={setActiveSection}>
        {renderPageContent()}

      </WarehouseSidebar>

      {/* Add/Edit Item Slide-over */}
      <AnimatePresence>
        {addItemOpen && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => { setAddItemOpen(false); resetForm(); }} className="fixed inset-0 bg-foreground/30 backdrop-blur-sm z-50" />
            <motion.div initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 28, stiffness: 300 }}
              className="fixed right-0 top-0 bottom-0 w-full max-w-md bg-card border-l border-border z-50 flex flex-col">
              <div className="flex items-center justify-between p-6 border-b border-border/40">
                <h3 className="text-lg font-display font-bold text-foreground">{editingId ? "Edit" : "Add"} Bulk Item</h3>
              </div>
              <form onSubmit={handleAddItem} className="flex-1 overflow-y-auto p-6 space-y-5">
                {/* Product Information */}
                <div className="space-y-1">
                  <h4 className="text-xs font-bold text-foreground uppercase tracking-wide text-muted-foreground mb-3">📦 Product Information</h4>
                </div>
                <div>
                  <label className="text-xs font-semibold text-foreground mb-1.5 block">Product Name</label>
                  <input required value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="e.g. Bulk Cotton T-Shirts (50pc)" className={inputClass} />
                </div>
                <div>
                  <label className="text-xs font-semibold text-foreground mb-1.5 block">Category</label>
                  <input value={newCategory} onChange={(e) => setNewCategory(e.target.value)} placeholder="e.g. Fashion, Tech, FMCG" className={inputClass} />
                </div>

                {/* Pricing Configuration */}
                <div className="space-y-1 pt-2">
                  <h4 className="text-xs font-bold text-foreground uppercase tracking-wide text-muted-foreground mb-3">💰 Wholesale Pricing</h4>
                </div>
                <div>
                  <label className="text-xs font-semibold text-foreground mb-1.5 block">Retail Price (ZMW)</label>
                  <p className="text-[10px] text-muted-foreground mb-2">Standard retail price that SMEs will base their markup on</p>
                  <div className="relative">
                    <DollarSign size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                    <input required type="number" step="0.01" value={newPrice} onChange={(e) => setNewPrice(e.target.value)} placeholder="0.00"
                      className={`${inputClass} pl-9`} />
                  </div>
                </div>
                <div>
                  <label className="text-xs font-semibold text-foreground mb-1.5 block">Wholesale Cost (ZMW)</label>
                  <p className="text-[10px] text-muted-foreground mb-2">What SMEs will pay per unit to import this product</p>
                  <div className="relative">
                    <TrendingUp size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                    <input required type="number" step="0.01" value={newWholesalePrice} onChange={(e) => setNewWholesalePrice(e.target.value)} placeholder="0.00"
                      className={`${inputClass} pl-9`} />
                  </div>
                </div>

                {/* Inventory */}
                <div className="space-y-1 pt-2">
                  <h4 className="text-xs font-bold text-foreground uppercase tracking-wide text-muted-foreground mb-3">📊 Inventory</h4>
                </div>
                <div>
                  <label className="text-xs font-semibold text-foreground mb-1.5 block">Stock Quantity</label>
                  <p className="text-[10px] text-muted-foreground mb-2">Total bulk units available for SME purchase</p>
                  <div className="relative">
                    <Hash size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                    <input required type="number" value={newStock} onChange={(e) => setNewStock(e.target.value)} placeholder="0"
                      className={`${inputClass} pl-9`} />
                  </div>
                </div>
                {/* Access Control */}
                <div className="space-y-1 pt-2">
                  <h4 className="text-xs font-bold text-foreground uppercase tracking-wide text-muted-foreground mb-3">🔐 Access Control</h4>
                </div>
                <div className="flex items-center justify-between p-4 rounded-xl bg-secondary/30 border border-border/50">
                  <div>
                    <p className="text-sm font-semibold text-foreground">Private Access Code</p>
                    <p className="text-xs text-muted-foreground">Restrict to exclusive SME partners</p>
                  </div>
                  <button type="button" onClick={() => setPrivateCode(!privateCode)}
                    className={`w-12 h-7 rounded-full transition-all flex items-center px-1 ${privateCode ? "bg-primary" : "bg-border"}`}>
                    <motion.div animate={{ x: privateCode ? 20 : 0 }} className="w-5 h-5 rounded-full bg-card shadow-md" />
                  </button>
                </div>
                {privateCode && (
                  <div>
                    <label className="text-xs font-semibold text-foreground mb-1.5 block">Access Code</label>
                    <div className="relative">
                      <Lock size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                      <input value={newResellCode} onChange={(e) => setNewResellCode(e.target.value)} placeholder="e.g. HIVE-VIP-2024"
                        className={`${inputClass} pl-9`} />
                    </div>
                  </div>
                )}

                {/* Wholesale Configuration Summary */}
                <div className="bg-primary/8 border-2 border-primary/30 rounded-xl p-4 space-y-2">
                  <h4 className="text-xs font-bold text-foreground uppercase tracking-wide mb-2">✅ Wholesale Configuration</h4>
                  <div className="space-y-1.5 text-xs">
                    <div className="flex items-center gap-2">
                      <div className="w-4 h-4 rounded-full bg-primary flex items-center justify-center">
                        <span className="text-[8px] text-white">✓</span>
                      </div>
                      <span className="text-foreground">Cataloged as <span className="font-bold">wholesale product</span></span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="w-4 h-4 rounded-full bg-primary flex items-center justify-center">
                        <span className="text-[8px] text-white">✓</span>
                      </div>
                      <span className="text-foreground">Available for SME <span className="font-bold">import & resale</span></span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="w-4 h-4 rounded-full bg-primary flex items-center justify-center">
                        <span className="text-[8px] text-white">✓</span>
                      </div>
                      <span className="text-foreground">Listed in <span className="font-bold">marketplace catalog</span></span>
                    </div>
                  </div>
                </div>

                <button type="submit" className="btn-gold w-full py-3 text-sm font-semibold flex items-center justify-center gap-2 rounded-xl mt-4">
                  <Plus size={16} /> {editingId ? "Update Item" : "Add to Wholesale Catalog"}
                </button>
              </form>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Clone & Sell Markup Drawer */}
      <AnimatePresence>
        {cloneDrawerOpen && selectedProduct && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => {
                setCloneDrawerOpen(false);
                setSelectedProduct(null);
                setCustomRetailPrice("");
              }}
              className="fixed inset-0 bg-foreground/30 backdrop-blur-sm z-50"
            />
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 28, stiffness: 300 }}
              className="fixed bottom-0 left-0 right-0 bg-card border-t border-border z-50 rounded-t-3xl max-h-[90vh] overflow-y-auto flex flex-col"
            >
              {/* Header */}
              <div className="flex items-center justify-between p-6 border-b border-border/40 sticky top-0 bg-card">
                <h3 className="text-lg font-display font-bold text-foreground">
                  📦 {selectedProduct.product_name}
                </h3>
                <button
                  onClick={() => {
                    setCloneDrawerOpen(false);
                    setSelectedProduct(null);
                    setCustomRetailPrice("");
                  }}
                  className="w-10 h-10 rounded-lg bg-secondary hover:bg-secondary/80 flex items-center justify-center transition-colors"
                >
                  <span className="text-lg">×</span>
                </button>
              </div>

              {/* Content */}
              <div className="flex-1 p-6 space-y-6">
                {/* Wholesaler Info (Read-only) */}
                <div className="bg-secondary/40 border border-border rounded-xl p-4 space-y-3">
                  <h4 className="text-sm font-bold text-foreground">📊 Wholesaler Details</h4>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-xs text-muted-foreground font-semibold uppercase mb-1">Wholesaler Price</p>
                      <p className="text-lg font-bold text-foreground">
                        ZMW {(selectedProduct.wholesale_price || 0).toFixed(2)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground font-semibold uppercase mb-1">Available Stock</p>
                      <p className="text-lg font-bold text-foreground">
                        {selectedProduct.stock_count || 0} units
                      </p>
                    </div>
                  </div>
                  {selectedProduct.description && (
                    <div className="pt-3 border-t border-border">
                      <p className="text-xs text-muted-foreground font-semibold uppercase mb-1">Description</p>
                      <p className="text-sm text-foreground line-clamp-3">{selectedProduct.description}</p>
                    </div>
                  )}
                </div>

                {/* Retail Price Input */}
                <div className="bg-primary/5 border border-primary/20 rounded-xl p-4 space-y-3">
                  <h4 className="text-sm font-bold text-foreground">💰 Your Retail Price</h4>
                  <div>
                    <label className="text-xs font-semibold text-foreground mb-2 block">
                      Set your selling price (defaults to +20% markup)
                    </label>
                    <div className="relative">
                      <DollarSign size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                      <input
                        type="number"
                        value={customRetailPrice}
                        onChange={(e) => setCustomRetailPrice(e.target.value)}
                        placeholder="0.00"
                        className={`${inputClass} pl-9`}
                        step="0.01"
                        min="0"
                      />
                    </div>
                  </div>
                </div>

                {/* Profit Margin Calculation */}
                {customRetailPrice && (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-4 space-y-3"
                  >
                    <h4 className="text-sm font-bold text-foreground">📈 Profit Breakdown</h4>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-muted-foreground">Your Retail Price:</span>
                        <span className="font-bold text-foreground">ZMW {parseFloat(customRetailPrice).toFixed(2)}</span>
                      </div>
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-muted-foreground">Wholesaler Cost:</span>
                        <span className="font-bold text-foreground">ZMW {(selectedProduct.wholesale_price || 0).toFixed(2)}</span>
                      </div>
                      <div className="pt-2 border-t border-emerald-500/30 flex items-center justify-between">
                        <span className="text-sm font-bold text-foreground">Net Profit per Unit:</span>
                        <span className="text-lg font-bold text-emerald-600">
                          ZMW {(parseFloat(customRetailPrice) - (selectedProduct.wholesale_price || 0)).toFixed(2)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-sm pt-1">
                        <span className="text-muted-foreground">Profit Margin:</span>
                        <span className="font-bold text-emerald-600">
                          {(
                            ((parseFloat(customRetailPrice) - (selectedProduct.wholesale_price || 0)) /
                              (selectedProduct.wholesale_price || 1)) *
                            100
                          ).toFixed(1)}%
                        </span>
                      </div>
                    </div>
                  </motion.div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="sticky bottom-0 bg-card border-t border-border p-6 flex gap-3">
                <button
                  onClick={() => {
                    setCloneDrawerOpen(false);
                    setSelectedProduct(null);
                    setCustomRetailPrice("");
                  }}
                  className="flex-1 py-3 rounded-xl font-bold text-sm border-2 border-border hover:bg-secondary/40 transition-colors text-foreground"
                >
                  Cancel
                </button>
                <button
                  onClick={handleCloneProduct}
                  disabled={isCloning || !customRetailPrice}
                  className="flex-1 btn-gold py-3 rounded-xl font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {isCloning ? (
                    <>
                      <span className="inline-block animate-spin">⏳</span>
                      Importing...
                    </>
                  ) : (
                    <>
                      <Plus size={16} /> Confirm Import
                    </>
                  )}
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
};

export default Warehouse;
