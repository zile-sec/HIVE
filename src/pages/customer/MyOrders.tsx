import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Eye, EyeOff, Copy, MessageCircle, X, Loader2, Zap } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import HoneycombBackground from "@/components/HoneycombBackground";
import hiveLogo from "@/assets/hive-logo.jpeg";

interface Order {
  id: number;
  item_id: number;
  sme_id: number;
  grand_total: number;
  status: string;
  otp_code: string;
  created_at: string;
  conversation_id?: string;
  rider_actor_id?: string;
  rider_name?: string;
  product_name?: string;
  brand_name?: string;
  image_url?: string;
  tracking_token?: string;
  is_guest_order?: boolean;
}

type FilterTab = "active" | "history";

const maskToken = (token: string): string => {
  if (!token || token.length < 7) return token;
  const suffix = token.slice(-7);
  return `HIVE-...${suffix}`;
};

const MyOrders = () => {
  const { user } = useAuth();
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [filterTab, setFilterTab] = useState<FilterTab>("active");
  const [revealedOtps, setRevealedOtps] = useState<Set<number>>(new Set());
  const [guestOrderCount, setGuestOrderCount] = useState(0);
  const [isGuestMode, setIsGuestMode] = useState(false);

  const fetchOrders = async () => {
    setLoading(true);
    setError(null);
    try {
      const mergedOrders: any[] = [];

      // 1. Fetch authenticated orders if the user is logged in
      if (user?.id) {
        const { data: authOrders, error: authError } = await supabase
          .from('orders')
          .select('id, item_id, sme_id, grand_total, status, otp_code, tracking_token, created_at, customer_actor_id, conversation_id, rider_actor_id, hive_catalogue!orders_item_id_fkey(product_name, image_url), sme_stores!orders_store_id_fkey(brand_name)')
          .eq('customer_actor_id', user.id);

        if (authError) throw authError;
        if (authOrders) mergedOrders.push(...authOrders);
      }

      // 2. Fetch guest orders if tracking tokens exist in localStorage
      const rawCart = localStorage.getItem('hive_guest_active_cart');
      let guestTokens = [];
      try {
        guestTokens = rawCart ? JSON.parse(rawCart) : [];
        if (!Array.isArray(guestTokens)) guestTokens = [];
      } catch (e) {
        guestTokens = [];
      }

      if (guestTokens.length > 0) {
        const { data: guestOrders, error: guestError } = await supabase
          .from('orders')
          .select('id, item_id, sme_id, grand_total, status, otp_code, tracking_token, created_at, customer_actor_id, conversation_id, rider_actor_id, hive_catalogue!orders_item_id_fkey(product_name, image_url), sme_stores!orders_store_id_fkey(brand_name)')
          .in('tracking_token', guestTokens);

        if (guestError) throw guestError;
        if (guestOrders) mergedOrders.push(...guestOrders);
      }

      // 3. Deduplicate by unique order ID to prevent display duplicates
      const uniqueOrdersMap = new Map();
      mergedOrders.forEach(o => {
        if (o && o.id) {
          uniqueOrdersMap.set(o.id, o);
        }
      });
      const deduplicated = Array.from(uniqueOrdersMap.values());

      // 4. Sort by creation date descending (Newest first)
      deduplicated.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

      // 5. Map and enrich order data
      const mapped = deduplicated.map((o: any) => ({
        id: o.id,
        item_id: o.item_id,
        sme_id: o.sme_id,
        grand_total: o.grand_total,
        status: o.status,
        otp_code: o.otp_code,
        tracking_token: o.tracking_token,
        created_at: o.created_at,
        conversation_id: o.conversation_id || undefined,
        rider_actor_id: o.rider_actor_id || undefined,
        product_name: o.hive_catalogue?.product_name || "Unknown Product",
        brand_name: o.sme_stores?.brand_name || "Unknown Vendor",
        image_url: o.hive_catalogue?.image_url || null,
        is_guest_order: o.customer_actor_id === null && guestTokens.includes(o.tracking_token),
      }));

      // Update state
      const guestOrderCount = mapped.filter((o) => o.is_guest_order).length;
      setIsGuestMode(guestOrderCount > 0);
      setGuestOrderCount(guestOrderCount);
      setOrders(mapped);
    } catch (err: any) {
      console.error("Order load error:", err);
      setError(err.message || "Failed to load orders.");
    } finally {
      setLoading(false);
    }
  };

  // Trigger fetch on mount and when user session changes
  useEffect(() => {
    fetchOrders();
  }, [user?.id]);

  // Active orders filter synchronization
  const activeOrders = orders.filter((o) =>
    ["pending", "pending_payment", "pending_vendor", "locked", "processing", "ready_for_handoff", "in_transit"].includes(
      o.status || ""
    )
  );

  // Order History filter synchronization
  const ordersHistory = orders.filter((o) =>
    ["delivered", "completed", "cancelled"].includes(o.status || "")
  );

  const displayOrders = filterTab === "active" ? activeOrders : ordersHistory;

  const toggleOtpReveal = (orderId: number) => {
    setRevealedOtps((prev) => {
      const next = new Set(prev);
      if (next.has(orderId)) {
        next.delete(orderId);
      } else {
        next.add(orderId);
      }
      return next;
    });
  };

  const copyOtp = (otp: string) => {
    navigator.clipboard.writeText(otp);
    toast.success("PIN copied to clipboard!");
  };

  const getStatusConfig = (status: string | null) => {
    const configs: Record<string, { label: string; color: string; stepIndex: number }> = {
      pending_payment: { label: "Payment Pending", color: "#B37C1C", stepIndex: 0 },
      pending_vendor: { label: "Awaiting Confirmation", color: "#B37C1C", stepIndex: 0 },
      locked: { label: "Locked", color: "#B37C1C", stepIndex: 0 },
      processing: { label: "Processing", color: "#B37C1C", stepIndex: 1 },
      ready_for_handoff: { label: "Ready for Hand-off", color: "#B37C1C", stepIndex: 2 },
      delivered: { label: "Delivered", color: "#22c55e", stepIndex: 3 },
      cancelled: { label: "Cancelled", color: "#ef4444", stepIndex: -1 },
    };
    return configs[status || "pending_payment"] || configs.pending_payment;
  };


  return (
    <div className="min-h-screen bg-gradient-to-br from-[#FFFBF2] via-[#F9F6F0] to-[#F5F1ED] relative overflow-hidden">
      <HoneycombBackground />

      <div className="relative z-10">
        {/* FILTER TOGGLE */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.2 }}
          className="max-w-7xl mx-auto px-4 md:px-8 py-6"
        >
          <div className="flex gap-3 backdrop-blur-sm bg-white/40 p-1 rounded-xl border border-white/50 w-fit">
            <motion.button
              onClick={() => setFilterTab("active")}
              className={`relative px-6 py-2.5 text-sm font-bold transition-all ${
                filterTab === "active"
                  ? "text-[#0F1A35]"
                  : "text-[#0F1A35]/60 hover:text-[#0F1A35]"
              }`}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
            >
              📦 Active Orders
              {filterTab === "active" && (
                <motion.div
                  layoutId="filter-underline"
                  className="absolute inset-0 bg-gradient-to-r from-[#B37C1C]/80 to-[#D4AF37]/60 rounded-lg -z-10"
                  transition={{ type: "spring", damping: 20, stiffness: 150 }}
                />
              )}
            </motion.button>

            <motion.button
              onClick={() => setFilterTab("history")}
              className={`relative px-6 py-2.5 text-sm font-bold transition-all ${
                filterTab === "history"
                  ? "text-[#0F1A35]"
                  : "text-[#0F1A35]/60 hover:text-[#0F1A35]"
              }`}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
            >
              📜 Order History
              {filterTab === "history" && (
                <motion.div
                  layoutId="filter-underline"
                  className="absolute inset-0 bg-gradient-to-r from-[#B37C1C]/80 to-[#D4AF37]/60 rounded-lg -z-10"
                  transition={{ type: "spring", damping: 20, stiffness: 150 }}
                />
              )}
            </motion.button>
          </div>
        </motion.div>

        {/* GUEST INFO BANNER */}
        {isGuestMode && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="max-w-7xl mx-auto px-4 md:px-8 py-4"
          >
            <div className="bg-gradient-to-r from-amber-50 to-orange-50 border-2 border-amber-200 rounded-xl p-4 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 flex-1">
                <span className="text-2xl">🔑</span>
                <div>
                  <p className="font-bold text-[#0F1A35]">Tracking Guest Orders</p>
                  <p className="text-sm text-[#0F1A35]/70">To save these permanently to a profile, create an account</p>
                </div>
              </div>
              <a
                href="/signup"
                className="px-6 py-2 bg-gradient-to-r from-[#B37C1C] to-[#9b6816] text-white rounded-lg font-bold text-sm hover:shadow-lg transition-all hover:scale-105 whitespace-nowrap"
              >
                Sign Up Free
              </a>
            </div>
          </motion.div>
        )}

        {/* ORDERS CONTENT */}
        <div className="max-w-7xl mx-auto px-4 md:px-8 py-8">
          {error && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="mb-6 bg-yellow-50 border-2 border-yellow-300 rounded-xl p-4 flex items-center justify-between gap-4"
            >
              <span className="text-lg font-bold text-yellow-800">⚠️ Connection interrupted. Click to Retry.</span>
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={fetchOrders}
                className="px-4 py-2 bg-yellow-500 text-white font-bold rounded-lg hover:bg-yellow-600 transition-all"
              >
                Retry
              </motion.button>
            </motion.div>
          )}
          {loading ? (
            <div className="flex flex-col items-center justify-center py-32">
              <motion.div animate={{ rotate: 360 }} transition={{ duration: 2, repeat: Infinity }}>
                <Loader2 size={48} className="text-[#B37C1C]" />
              </motion.div>
              <p className="text-[#0F1A35]/60 mt-4">Loading your orders...</p>
            </div>
          ) : displayOrders.length === 0 ? (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="text-center py-24"
            >
              <div className="text-6xl mb-4">📭</div>
              <p className="text-2xl font-bold text-[#0F1A35] mb-2">
                {guestOrderCount === 0
                  ? "Your order list is empty"
                  : filterTab === "active"
                  ? "No active orders"
                  : "No order history"}
              </p>
              <p className="text-[#0F1A35]/60 mb-8">
                {guestOrderCount === 0
                  ? "Start shopping to create your first order!"
                  : filterTab === "active"
                  ? "All your orders have been completed!"
                  : "Your order history will appear here."}
              </p>
              <a
                href="/"
                className="inline-flex items-center gap-2 px-8 py-4 bg-gradient-to-r from-[#B37C1C] to-[#9b6816] text-white rounded-xl font-bold hover:shadow-2xl transition-all hover:scale-105"
              >
                <Zap size={18} /> Explore Marketplace
              </a>
            </motion.div>
          ) : (
            <div className="space-y-6">
              <AnimatePresence mode="popLayout">
                {displayOrders.map((order, idx) => (
                  <OrderCard
                    key={order.id}
                    order={order}
                    isRevealed={revealedOtps.has(order.id)}
                    onToggleReveal={() => toggleOtpReveal(order.id)}
                    onCopyOtp={() => copyOtp(order.otp_code)}
                    statusConfig={getStatusConfig(order.status)}
                    index={idx}
                    onOrderCancelled={fetchOrders}
                  />
                ))}
              </AnimatePresence>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};


interface OrderCardProps {
  order: Order;
  isRevealed: boolean;
  onToggleReveal: () => void;
  onCopyOtp: () => void;
  statusConfig: { label: string; color: string; stepIndex: number };
  index: number;
  onOrderCancelled?: () => void;
}

const OrderCard = ({
  order,
  isRevealed,
  onToggleReveal,
  onCopyOtp,
  statusConfig,
  index,
  onOrderCancelled,
}: OrderCardProps) => {
  const navigate = useNavigate();
  const canCancel = ["pending_payment", "pending_vendor", "locked"].includes(order.status || "");
  const [loadingVendorConv, setLoadingVendorConv] = useState(false);
  const [loadingRiderConv, setLoadingRiderConv] = useState(false);
  const [loadingCancel, setLoadingCancel] = useState(false);

  const isInTransitWithRider = order.status === "in_transit" && order.rider_actor_id;

  const handleCancelOrder = async () => {
    if (!canCancel) return;

    const orderId = String(order.id);
    const actorId = order.customer_actor_id || "guest";

    setLoadingCancel(true);
    try {
      const { data, error } = await supabase.rpc('cancel_order_by_buyer', {
        p_order_id: orderId,
        p_buyer_actor_id: actorId
      });

      if (error) {
        toast.error("Cancellation failed: " + error.message);
        return;
      }

      if (data?.success) {
        toast.success("Order cancelled successfully.");
        onOrderCancelled?.();
      } else {
        toast.error("Failed to cancel: " + data?.reason);
      }
    } catch (err: any) {
      console.error("Error cancelling order:", err);
      toast.error("Cancellation failed: " + err.message);
    } finally {
      setLoadingCancel(false);
    }
  };

  const handleMessageVendor = async () => {
    if (!order.id || !order.sme_id) return;

    setLoadingVendorConv(true);
    try {
      const { data: conversations } = await supabase
        .from("conversations")
        .select("id")
        .eq("order_id", order.id)
        .maybeSingle();

      if (conversations?.id) {
        navigate(`/customer-dash?section=Messages&c=${conversations.id}`);
      } else {
        toast.error("No conversation found with this vendor");
      }
    } catch (err) {
      console.error("Error fetching vendor conversation:", err);
      toast.error("Failed to load conversation");
    } finally {
      setLoadingVendorConv(false);
    }
  };

  const handleMessageRider = async () => {
    if (!order.rider_actor_id || !order.id) return;

    setLoadingRiderConv(true);
    try {
      const { data: conversations } = await supabase
        .from("conversations")
        .select("id")
        .eq("order_id", order.id)
        .eq("participant_2", order.rider_actor_id)
        .maybeSingle();

      if (conversations?.id) {
        navigate(`/customer-dash?section=Messages&c=${conversations.id}`);
      } else {
        toast.error("No conversation found with this rider");
      }
    } catch (err) {
      console.error("Error fetching rider conversation:", err);
      toast.error("Failed to load conversation");
    } finally {
      setLoadingRiderConv(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      transition={{ delay: index * 0.08, duration: 0.5 }}
      className="group backdrop-blur-xl bg-gradient-to-br from-white/95 via-white/90 to-white/85 rounded-2xl shadow-xl border border-white/50 overflow-hidden hover:shadow-2xl transition-all duration-300"
    >
      {/* PREMIUM HEADER */}
      <div className="bg-gradient-to-r from-[#0F1A35]/5 to-[#B37C1C]/5 px-6 md:px-8 py-5 border-b border-[#B37C1C]/10 flex items-center justify-between">
        <div className="flex items-center gap-4 flex-1">
          <div className="p-2 rounded-lg bg-[#B37C1C]/10 border border-[#B37C1C]/20">
            <Zap size={18} className="text-[#B37C1C]" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-bold text-[#0F1A35] text-lg">Order #{order.id}</h3>
              {order.is_guest_order && (
                <span className="text-xs px-2 py-1 rounded-full bg-amber-100 text-amber-700 font-bold">
                  Guest
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <p className="text-xs text-[#0F1A35]/60 font-medium">{order.brand_name}</p>
              {order.tracking_token && (
                <p className="text-xs text-[#0F1A35]/40 font-mono">{maskToken(order.tracking_token)}</p>
              )}
            </div>
          </div>
        </div>
        <motion.button
          whileHover={{ scale: 1.1 }}
          whileTap={{ scale: 0.95 }}
          onClick={onCopyOtp}
          className="p-2.5 rounded-lg hover:bg-[#B37C1C]/10 text-[#B37C1C] transition-colors"
          title="Copy order ID"
        >
          <Copy size={18} />
        </motion.button>
      </div>

      {/* PRODUCT SHOWCASE */}
      <div className="px-6 md:px-8 py-6 border-b border-[#B37C1C]/10 flex gap-5">
        <motion.div
          whileHover={{ scale: 1.05 }}
          className="w-20 h-20 flex-shrink-0 rounded-xl overflow-hidden border-2 border-[#B37C1C]/20 bg-gradient-to-br from-gray-100 to-gray-50 flex items-center justify-center shadow-md"
        >
          {order.image_url ? (
            <img
              src={order.image_url}
              alt={order.product_name}
              className="w-full h-full object-cover"
            />
          ) : (
            <span className="text-3xl">📦</span>
          )}
        </motion.div>
        <div className="flex-1">
          <p className="font-bold text-[#0F1A35] line-clamp-2">{order.product_name}</p>
          <p className="text-2xl font-bold bg-gradient-to-r from-[#B37C1C] to-[#D4AF37] bg-clip-text text-transparent mt-2">
            ZMW {order.grand_total.toLocaleString()}
          </p>
        </div>
      </div>

      {/* STATUS STEPPER - Premium */}
      <div className="px-6 md:px-8 py-7 border-b border-[#B37C1C]/10">
        <div className="flex items-center justify-between mb-4">
          <StatusStep label="Locked" active={statusConfig.stepIndex >= 0} index={0} />
          <div className="flex-1 h-1.5 mx-3 rounded-full bg-gradient-to-r from-gray-200 to-transparent" />
          <StatusStep label="Processing" active={statusConfig.stepIndex >= 1} index={1} />
          <div className="flex-1 h-1.5 mx-3 rounded-full bg-gradient-to-r from-gray-200 to-transparent" />
          <StatusStep label="Ready" active={statusConfig.stepIndex >= 2} index={2} />
        </div>
        <div className="text-center">
          <p className="text-sm font-bold text-[#0F1A35]">{statusConfig.label}</p>
        </div>
      </div>

      {/* SECURE OTP VAULT - Elite Design */}
      <div className="px-6 md:px-8 py-8 border-b border-[#B37C1C]/10">
        <div className="relative rounded-2xl border-2 border-dashed border-[#B37C1C] bg-gradient-to-br from-[#FFFBF2] to-[#F9F6F0] p-8">
          {/* Decorative corners */}
          <div className="absolute top-0 left-0 w-4 h-4 border-t-2 border-l-2 border-[#B37C1C] rounded-tl-lg opacity-50" />
          <div className="absolute top-0 right-0 w-4 h-4 border-t-2 border-r-2 border-[#B37C1C] rounded-tr-lg opacity-50" />
          <div className="absolute bottom-0 left-0 w-4 h-4 border-b-2 border-l-2 border-[#B37C1C] rounded-bl-lg opacity-50" />
          <div className="absolute bottom-0 right-0 w-4 h-4 border-b-2 border-r-2 border-[#B37C1C] rounded-br-lg opacity-50" />

          <div className="text-center">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#0F1A35]/70 mb-6 flex items-center justify-center gap-2">
              <span>🔒</span>
              <span>Secure Handoff PIN</span>
            </p>

            {/* PIN DISPLAY */}
            <motion.div
              initial={false}
              className="mb-6"
            >
              <p
                className={`font-mono text-4xl md:text-5xl font-black tracking-[0.5em] select-none transition-all duration-500 ${
                  isRevealed
                    ? "text-[#B37C1C]"
                    : "text-[#0F1A35]/20"
                }`}
              >
                {isRevealed ? order.otp_code.split("").join(" ") : "• • • •"}
              </p>
            </motion.div>

            {/* REVEAL BUTTON */}
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={onToggleReveal}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-[#B37C1C]/10 to-[#D4AF37]/10 border-2 border-[#B37C1C] text-[#B37C1C] font-bold text-sm hover:bg-gradient-to-r hover:from-[#B37C1C]/20 hover:to-[#D4AF37]/20 transition-all shadow-md"
            >
              {isRevealed ? (
                <>
                  <EyeOff size={16} /> Hide PIN
                </>
              ) : (
                <>
                  <Eye size={16} /> Tap to Reveal
                </>
              )}
            </motion.button>
          </div>

          {/* WARNING - Prominent */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            className="mt-8 bg-gradient-to-r from-red-50 to-red-50/50 rounded-lg border-l-4 border-red-500 p-4 border-2 border-red-200"
          >
            <p className="text-xs text-red-700 font-bold leading-relaxed">
              ⚠️ <strong>CRITICAL:</strong> Supply this Secure Handoff PIN to the courier{" "}
              <strong>ONLY AFTER</strong> physically inspecting your items for damage or defects.
            </p>
          </motion.div>
        </div>
      </div>

      {/* RIDER BANNER - Dynamic */}
      {isInTransitWithRider && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-gradient-to-r from-blue-50 to-cyan-50 border-b-2 border-blue-200 px-6 md:px-8 py-4 flex items-center justify-between gap-4"
        >
          <div className="flex items-center gap-3">
            <span className="text-2xl">🚀</span>
            <div>
              <p className="font-bold text-blue-900">Rider Assigned</p>
              <p className="text-sm text-blue-700">
                {order.rider_name || "Your rider"} is on the way to deliver your order
              </p>
            </div>
          </div>
        </motion.div>
      )}

      {/* ACTION BUTTONS - Premium */}
      <div className="flex flex-col sm:flex-row gap-3 px-6 md:px-8 py-6">
        {/* Message Vendor Button */}
        <motion.button
          whileHover={{ scale: 1.02, boxShadow: "0 10px 30px rgba(179, 124, 28, 0.2)" }}
          onClick={handleMessageVendor}
          disabled={loadingVendorConv}
          className="flex-1 flex items-center justify-center gap-2 px-4 py-3.5 rounded-xl bg-gradient-to-r from-[#0F1A35] to-[#1a2741] text-white font-bold hover:shadow-lg transition-all text-sm border border-[#0F1A35]/50 disabled:opacity-50"
        >
          {loadingVendorConv ? (
            <>
              <Loader2 size={16} className="animate-spin" /> Loading...
            </>
          ) : (
            <>
              <MessageCircle size={16} /> Message Vendor
            </>
          )}
        </motion.button>

        {/* Message Rider Button */}
        {isInTransitWithRider && (
          <motion.button
            whileHover={{ scale: 1.02, boxShadow: "0 10px 30px rgba(59, 130, 246, 0.2)" }}
            onClick={handleMessageRider}
            disabled={loadingRiderConv}
            className="flex-1 flex items-center justify-center gap-2 px-4 py-3.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 text-white font-bold hover:shadow-lg transition-all text-sm border border-blue-500/50 disabled:opacity-50"
          >
            {loadingRiderConv ? (
              <>
                <Loader2 size={16} className="animate-spin" /> Loading...
              </>
            ) : (
              <>
                <MessageCircle size={16} /> Message Rider
              </>
            )}
          </motion.button>
        )}

        {/* Cancellation Button */}
        <motion.button
          whileHover={canCancel ? { scale: 1.02 } : {}}
          onClick={handleCancelOrder}
          disabled={!canCancel || loadingCancel}
          className={`flex-1 flex items-center justify-center gap-2 px-4 py-3.5 rounded-xl font-bold text-sm transition-all border-2 ${
            canCancel
              ? "border-red-500 text-red-600 hover:bg-red-50 hover:shadow-lg"
              : "border-gray-300 text-gray-400 opacity-40 cursor-not-allowed"
          }`}
        >
          {loadingCancel ? (
            <>
              <Loader2 size={16} className="animate-spin" /> Cancelling...
            </>
          ) : (
            <>
              <X size={16} /> Request Cancellation
            </>
          )}
        </motion.button>
      </div>
    </motion.div>
  );
};

interface StatusStepProps {
  label: string;
  active: boolean;
  index: number;
}

const StatusStep = ({ label, active, index }: StatusStepProps) => (
  <motion.div className="flex flex-col items-center">
    <motion.div
      initial={false}
      animate={{
        background: active
          ? "linear-gradient(135deg, #B37C1C 0%, #D4AF37 100%)"
          : "linear-gradient(135deg, #E5E7EB 0%, #F3F4F6 100%)",
        borderColor: active ? "#B37C1C" : "#D1D5DB",
        boxShadow: active ? "0 4px 12px rgba(179, 124, 28, 0.3)" : "none",
      }}
      className="w-10 h-10 rounded-full border-2 flex items-center justify-center mb-2 font-bold transition-all"
    >
      <span className={active ? "text-white" : "text-gray-500"}>{index + 1}</span>
    </motion.div>
    <span className={`text-xs font-semibold text-center whitespace-nowrap ${
      active ? "text-[#B37C1C]" : "text-[#0F1A35]/60"
    }`}>
      {label}
    </span>
  </motion.div>
);

export default MyOrders;
