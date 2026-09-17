// Unified multi-store cart drawer.
// On checkout: calls secure_place_multi_store_order RPC (1 Order + N Sub-orders + 1 Delivery)

import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import {
  X, Minus, Plus, Trash2, MapPin, User as UserIcon, Phone,
  Check, Loader2, ShoppingCart, Store, Map,
} from "lucide-react";
import { useEffect, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { supabase, type SupabaseClient } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import { cleanZambianPhone, generateOtpCode } from "@/lib/whatsapp";
import { useUnifiedCart, type UnifiedCartLine, type GroupedCart } from "@/hooks/useUnifiedCart";
import { logCheckoutError, getUserFriendlyErrorMessage } from "@/utils/errorUtils";
import AuthGateModal from "./modals/AuthGateModal";
import { pricingEngine } from "@/lib/pricingEngine";
import { RouteCalculator } from "@/lib/routeCalculator";
import { geocodeAddress, getCurrentLocation, reverseGeocode } from "@/lib/geocoding";

interface CartDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

type SubmitState = "idle" | "submitting" | "success" | "calculating" | "checking_stock";

const isZambianPhone = (raw: string) => {
  const digits = raw.replace(/\D+/g, "");
  return /^(0\d{9}|260\d{9}|\d{9})$/.test(digits);
};

// Apple-style spring configs
const SPRING_CONFIG = {
  // Critically damped for most UI (no overshoot, graceful settle)
  default: { type: "spring" as const, bounce: 0, duration: 0.4 },
  // Slight bounce for momentum-driven interactions (drawer, sheets)
  momentum: { type: "spring" as const, bounce: 0.15, duration: 0.35 },
  // Snappy for press feedback
  press: { type: "spring" as const, bounce: 0, duration: 0.15 },
  // Gentle for reduced motion
  reduced: { type: "spring" as const, bounce: 0, duration: 0.2 },
} as const;

// Reduced motion spring config
const getSpringConfig = (reducedMotion: boolean, momentum = false) => {
  if (reducedMotion) return SPRING_CONFIG.reduced;
  return momentum ? SPRING_CONFIG.momentum : SPRING_CONFIG.default;
};

/**
 * Resolve customer actor ID (same logic as CheckoutDrawer)
 * Returns the customer actor UUID for both authenticated and guest users.
 */
async function resolveCustomerActor(
  client: SupabaseClient,
  user: { id: string; user_metadata?: { full_name?: string } } | null | undefined,
  name: string,
  cleanedPhone: string
): Promise<string | null> {
  if (user?.id) {
    const { data: profileRow, error: profileError } = await supabase
      .from("profiles")
      .select("id")
      .eq("user_id", user.id)
      .maybeSingle();

    if (profileError) {
      console.error("[CartDrawer] Error fetching profile:", profileError);
      throw new Error("Failed to fetch your profile. Please try again.");
    }

    if (!profileRow?.id) {
      throw new Error("Profile not found. Please complete your profile.");
    }

    const { data: customerActorData, error: actorError } = await supabase
      .from("actors")
      .select("id")
      .eq("profile_id", profileRow.id)
      .eq("type", "customer")
      .maybeSingle();

    if (actorError) {
      console.error("[CartDrawer] Error querying actors table:", actorError);
      throw new Error("Failed to verify customer account. Please try again.");
    }

    if (customerActorData?.id) {
      return customerActorData.id;
    }

    const { data: newActor, error: createError } = await supabase
      .from("actors")
      .insert({
        type: "customer",
        profile_id: profileRow.id,
        display_name: user.user_metadata?.full_name || name.trim(),
        is_guest: false,
      })
      .select("id")
      .single();

    if (createError) {
      console.error("[CartDrawer] Error creating customer actor:", createError);
      throw new Error("Could not set up your account. Please try again.");
    }

    return newActor?.id ?? null;
  } else {
    const { data: guestActorData, error: guestActorError } = await supabase.rpc(
      "get_or_create_guest_actor",
      {
        p_phone: cleanedPhone,
        p_display_name: name.trim(),
      }
    );

    if (guestActorError) {
      console.error("[CartDrawer] Error creating guest actor:", guestActorError);
      throw new Error("Failed to set up guest checkout. Please try again.");
    }

    return guestActorData ?? null;
  }
}

const CartDrawer = ({ open, onOpenChange }: CartDrawerProps) => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const prefersReducedMotion = useReducedMotion();
  
  const {
    lines,
    grouped,
    setQuantity,
    removeItem,
    clear,
    clearStore,
    subtotal,
    itemCount,
    storeCount,
    isLoadingStores,
  } = useUnifiedCart();

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [state, setState] = useState<SubmitState>("idle");
  const [showAuthGate, setShowAuthGate] = useState(false);
  const [guestMode, setGuestMode] = useState(false);
  const [deliveryFee, setDeliveryFee] = useState<number | null>(null);
  const [grandTotal, setGrandTotal] = useState<number | null>(null);

  // Lock body scroll while open
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [open]);

  useEffect(() => {
    if (open) setState("idle");
  }, [open]);

  const validate = useCallback((): string | null => {
    if (lines.length === 0) return "Your cart is empty.";
    if (!name.trim()) return "Please enter your name.";
    if (!phone.trim() || !isZambianPhone(phone)) return "Enter a valid Zambian phone number.";
    if (!address.trim()) return "Please enter a delivery address.";
    return null;
  }, [lines, name, phone, address]);

  const handleCheckout = useCallback(async () => {
    const err = validate();
    if (err) { toast.error(err); return; }
    if (state !== "idle") return;

    setState("calculating");

    try {
      // Prepare items for RPC
      const items = lines.map((l) => ({
        item_id: l.offer_id,
        store_id: l.store_id,
        quantity: l.quantity,
        unit_price: l.unit_price,
        offer_id: l.offer_id,
      }));

      // STEP 1: Resolve customer actor (must happen before geocoding for guests)
      const cleanedPhone = cleanZambianPhone(phone) || phone;
      const customerActorId = await resolveCustomerActor(supabase, user, name, cleanedPhone);
      
      if (!customerActorId) {
        throw new Error("Could not resolve customer account. Please try again.");
      }

      // STEP 2: Check stock availability (stockout handling)
      setState("checking_stock");
      const availabilityItems = lines.map((l) => ({
        item_id: l.offer_id,
        store_id: l.store_id,
        quantity: l.quantity,
      }));
      
      const { data: availabilityData, error: availabilityError } = await supabase.rpc("check_cart_availability", {
        p_items: availabilityItems,
      });

      if (availabilityError) {
        console.error("[CartDrawer] Stock check failed:", availabilityError);
        toast.error("⚠️ Unable to verify stock. Please try again.");
        setState("idle");
        return;
      }

      const unavailableItems = (availabilityData ?? []).filter((item: { is_available: boolean; item_name: string }) => !item.is_available);
      
      if (unavailableItems.length > 0) {
        const itemNames = unavailableItems.map((item) => item.item_name).join(", ");
        toast.error(`⚠️ The following items are out of stock: ${itemNames}. Please remove them and try again.`);
        setState("idle");
        return;
      }

      // STEP 3: Geocode delivery address
      const geocodeResult = await geocodeAddress(address.trim());
      const customerLat = geocodeResult.lat;
      const customerLng = geocodeResult.lng;

      if (geocodeResult.confidence < 0.3) {
        toast.warning("⚠️ Address could not be precisely located. Using approximate location.");
      }

      // STEP 4: Calculate route + delivery fee
      const storeIds = grouped.map((g) => g.store_id);
      const route = await RouteCalculator.calculateRoute(storeIds, customerLat, customerLng);
      const fee = pricingEngine.getDeliveryFee(route);
      const total = subtotal + fee;

      setDeliveryFee(fee);
      setGrandTotal(total);
      setState("submitting");

      const otp = generateOtpCode();

      // STEP 5: Call multi-store order RPC with resolved actor and geocoded coordinates
      const { data, error } = await supabase.rpc("secure_place_multi_store_order", {
        p_customer_actor_id: customerActorId,
        p_items: items,
        p_customer_name: name.trim(),
        p_customer_phone: cleanedPhone,
        p_delivery_address: address.trim(),
        p_delivery_lat: customerLat,
        p_delivery_lng: customerLng,
      });

      if (error) {
        logCheckoutError(error, { items, customer: name });
        const userMessage = getUserFriendlyErrorMessage(error);
        toast.error(`⚠️ ${userMessage}`);
        setState("idle");
        setDeliveryFee(null);
        setGrandTotal(null);
        return;
      }

      const result = data?.[0] || data;
      if (!result || result.status === "error") {
        const msg = result?.message || "Order creation failed. Please try again.";
        toast.error(`⚠️ ${msg}`);
        setState("idle");
        setDeliveryFee(null);
        setGrandTotal(null);
        return;
      }

      // Success!
      const { order_id, tracking_token, otp_code } = result;

      // Save guest tracking token
      if (!user?.id && tracking_token) {
        try {
          const stored = localStorage.getItem("hive_guest_active_cart");
          let tokens: string[] = [];
          if (stored) {
            try {
              const parsed = JSON.parse(stored);
              if (Array.isArray(parsed)) {
                tokens = parsed.filter((t) => typeof t === "string" && t.length >= 36);
              }
            } catch { /* ignore */ }
          }
          tokens = [tracking_token, ...tokens.filter((t) => t !== tracking_token)].slice(0, 10);
          localStorage.setItem("hive_guest_active_cart", JSON.stringify(tokens));
        } catch (e) {
          console.warn("[CartDrawer] localStorage persistence failed:", e);
          localStorage.setItem("hive_guest_active_cart", JSON.stringify([tracking_token]));
        }
      }

      // Clear cart
      clear();

      setState("success");
      toast.success("✅ Order placed! A rider will be assigned shortly.", {
        action: {
          label: "Track Order",
          onClick: () => navigate(`/track-order/${order_id}?token=${tracking_token}`),
        },
      });

      setTimeout(() => {
        onOpenChange(false);
        navigate(`/track-order/${order_id}?token=${tracking_token}`, { replace: true });
      }, 1500);

    } catch (err) {
      console.error("[CartDrawer] Checkout error:", err);
      toast.error(`⚠️ ${err instanceof Error ? err.message : "Unknown error"}`);
      setState("idle");
      setDeliveryFee(null);
      setGrandTotal(null);
    }
  }, [lines, grouped, name, phone, address, state, user, subtotal, validate, clear, navigate, onOpenChange]);

  const submitting = state === "submitting" || state === "calculating" || state === "checking_stock";
  const success = state === "success";

  const displayTotal = grandTotal ?? subtotal + (deliveryFee ?? 0);
  const displayDeliveryFee = deliveryFee ?? (storeCount > 0 ? pricingEngine.getConfig().base_fee : 0);

  return (
    <>
      <AuthGateModal
        open={showAuthGate}
        onOpenChange={setShowAuthGate}
        onContinueAsGuest={() => setGuestMode(true)}
        onSignIn={() => navigate("/login")}
        title="Continue to Order"
        description="Please choose how you'd like to proceed"
      />

      <AnimatePresence>
        {open && (
          <>
            {/* Backdrop - instant response on pointer-down */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15, ease: [0.23, 1, 0.32, 1] }}
              onClick={() => !submitting && !success && onOpenChange(false)}
              className="fixed inset-0 z-[80] bg-black/30 backdrop-blur-sm"
              style={{ willChange: "opacity" }}
            />
            
            {/* Drawer - spring animation with proper Apple configs */}
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={getSpringConfig(prefersReducedMotion, true)}
              className="fixed inset-x-0 bottom-0 z-[90] flex max-h-[92vh] flex-col rounded-t-3xl border-t border-primary/20 bg-background/95 backdrop-blur-xl shadow-2xl"
              style={{ willChange: "transform" }}
            >
              <div className="mx-auto flex w-full max-w-lg flex-col overflow-hidden px-5 pb-6 pt-3">
                {/* Drag handle */}
                <motion.div
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: 0.1, duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
                  className="mx-auto mb-4 h-1.5 w-12 shrink-0 rounded-full bg-border"
                  style={{ touchAction: "none" }}
                />

                {/* Header */}
                <div className="mb-4 flex shrink-0 items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                      {storeCount === 1 ? grouped[0]?.store_name : `${storeCount} stores`}
                    </p>
                    <h3 className="font-display text-xl font-bold text-foreground">
                      Your Cart ({itemCount} items)
                    </h3>
                  </div>
                  <motion.button
                    onClick={() => !submitting && !success && onOpenChange(false)}
                    disabled={submitting || success}
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.92 }}
                    transition={SPRING_CONFIG.press}
                    className="rounded-lg p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground disabled:opacity-40 disabled:cursor-not-allowed"
                    aria-label="Close"
                    style={{ touchAction: "manipulation" }}
                  >
                    <X size={18} />
                  </motion.button>
                </div>

                {/* Content - overflow scroll with momentum */}
                <div className="flex-1 overflow-y-auto pr-1 -mr-1" style={{ WebkitOverflowScrolling: "touch" }}>
                  {isLoadingStores ? (
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="py-10 text-center text-sm text-muted-foreground"
                    >
                      <Loader2 size={32} className="mx-auto mb-2 opacity-40 animate-spin" />
                      <p>Loading stores...</p>
                    </motion.div>
                  ) : lines.length === 0 ? (
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.1, duration: 0.25, ease: [0.23, 1, 0.32, 1] }}
                      className="py-10 text-center text-sm text-muted-foreground"
                    >
                      <ShoppingCart size={32} className="mx-auto mb-2 opacity-40" />
                      <p>Your cart is empty.</p>
                    </motion.div>
                  ) : (
                    <>
                      {grouped.map((group, groupIndex) => (
                        <motion.div
                          key={group.store_id}
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: 0.08 * groupIndex, duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
                          className="mb-4"
                        >
                          <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-muted-foreground">
                            <Store size={12} />
                            {group.store_name} ({group.item_count} items)
                          </div>
                          <ul className="space-y-2">
                            {group.lines.map((l, itemIndex) => (
                              <motion.li
                                key={`${l.store_id}-${l.offer_id}`}
                                initial={{ opacity: 0, x: -20 }}
                                animate={{ opacity: 1, x: 0 }}
                                transition={{ delay: 0.04 * itemIndex, duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
                                className="flex items-center gap-3 rounded-xl border border-border bg-secondary/30 p-2.5"
                                style={{ touchAction: "manipulation" }}
                              >
                                <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-muted">
                                  {l.image_url ? (
                                    <img src={l.image_url} alt={l.item_name} className="h-full w-full object-cover" />
                                  ) : (
                                    <div className="flex h-full w-full items-center justify-center text-lg">🛍️</div>
                                  )}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <p className="truncate text-sm font-semibold text-foreground">{l.item_name}</p>
                                  <p className="text-xs text-primary">ZMW {l.unit_price.toFixed(2)}</p>
                                </div>
                                <div className="flex shrink-0 items-center gap-1.5">
                                  <motion.button
                                    type="button"
                                    onClick={() => setQuantity(l.offer_id, l.store_id, l.quantity - 1)}
                                    disabled={submitting || success}
                                    whileHover={{ scale: 1.1 }}
                                    whileTap={{ scale: 0.9 }}
                                    transition={SPRING_CONFIG.press}
                                    className="flex h-7 w-7 items-center justify-center rounded-md border border-border bg-background hover:bg-secondary disabled:opacity-40 disabled:cursor-not-allowed"
                                    aria-label="Decrease"
                                    style={{ touchAction: "manipulation" }}
                                  >
                                    <Minus size={12} />
                                  </motion.button>
                                  <span className="w-5 text-center text-xs font-bold">{l.quantity}</span>
                                  <motion.button
                                    type="button"
                                    onClick={() => setQuantity(l.offer_id, l.store_id, l.quantity + 1)}
                                    disabled={submitting || success}
                                    whileHover={{ scale: 1.1 }}
                                    whileTap={{ scale: 0.9 }}
                                    transition={SPRING_CONFIG.press}
                                    className="flex h-7 w-7 items-center justify-center rounded-md border border-border bg-background hover:bg-secondary disabled:opacity-40 disabled:cursor-not-allowed"
                                    aria-label="Increase"
                                    style={{ touchAction: "manipulation" }}
                                  >
                                    <Plus size={12} />
                                  </motion.button>
                                  <motion.button
                                    type="button"
                                    onClick={() => removeItem(l.offer_id, l.store_id)}
                                    disabled={submitting || success}
                                    whileHover={{ scale: 1.1, backgroundColor: "var(--destructive)" }}
                                    whileTap={{ scale: 0.9 }}
                                    transition={SPRING_CONFIG.press}
                                    className="ml-1 flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive disabled:opacity-40 disabled:cursor-not-allowed"
                                    aria-label="Remove"
                                    style={{ touchAction: "manipulation" }}
                                  >
                                    <Trash2 size={12} />
                                  </motion.button>
                                </div>
                              </motion.li>
                            ))}
                          </ul>
                          <div className="mt-2 text-right text-sm font-medium text-primary">
                            Subtotal: ZMW {group.subtotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </div>
                        </motion.div>
                      ))}
                    </>
                  )}

                  {lines.length > 0 && (
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.2, duration: 0.25, ease: [0.23, 1, 0.32, 1] }}
                      className="shrink-0 border-t border-border pt-4 space-y-3"
                    >
                      <div className="space-y-3">
                        <div>
                          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-primary">
                            Delivery Details
                          </p>
                          <div className="space-y-3">
                            <Field
                              icon={<UserIcon size={13} />}
                              label="Full name"
                              value={name}
                              onChange={setName}
                              placeholder="Enter your full name"
                              disabled={submitting || success}
                            />
                            <Field
                              icon={<Phone size={13} />}
                              label="Phone (Zambia)"
                              value={phone}
                              onChange={setPhone}
                              placeholder="09XX XXX XXX"
                              inputMode="tel"
                              maxLength={13}
                              disabled={submitting || success}
                            />
                            <Field
                              icon={<MapPin size={13} />}
                              label="Delivery address"
                              value={address}
                              onChange={setAddress}
                              placeholder="House, street, area"
                              disabled={submitting || success}
                            />
                          </div>
                        </div>
                      </div>
                      <div className="space-y-2 text-sm">
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground">Subtotal ({itemCount} items)</span>
                          <span className="font-medium">ZMW {subtotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground">Delivery Fee</span>
                          <span className="font-medium">ZMW {displayDeliveryFee.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                        </div>
                        <motion.div
                          initial={{ opacity: 0, y: 5 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: 0.1, duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
                          className="flex items-center justify-between border-t border-border pt-2"
                        >
                          <span className="font-semibold text-foreground">Total</span>
                          <span className="font-display text-xl font-bold text-primary">
                            ZMW {displayTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </span>
                        </motion.div>
                      </div>
                      
                      {/* Primary CTA - Press feedback, spring animation */}
                      <motion.button
                        onClick={handleCheckout}
                        disabled={submitting || success}
                        whileHover={{ scale: 1.01 }}
                        whileTap={{ scale: 0.98 }}
                        transition={SPRING_CONFIG.press}
                        className="btn-gold flex w-full items-center justify-center gap-2 py-3.5 text-sm disabled:cursor-not-allowed disabled:opacity-80"
                        style={{ touchAction: "manipulation" }}
                      >
                        {success ? (
                          <>
                            <Check size={18} /> Order Confirmed
                          </>
                        ) : state === "calculating" ? (
                          <>
                            <Loader2 size={16} className="animate-spin" /> Calculating route…
                          </>
                        ) : submitting ? (
                          <>
                            <Loader2 size={16} className="animate-spin" /> Placing order…
                          </>
                        ) : (
                          <>
                            <ShoppingCart size={16} /> Place Order
                          </>
                        )}
                      </motion.button>
                      
                      <p className="text-center text-[10px] text-muted-foreground">
                        One delivery fee covers all stores. Rider picks up from each store.
                      </p>
                    </motion.div>
                  )}
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
};

// Local field — same look as CheckoutDrawer with press feedback
interface FieldProps {
  icon: React.ReactNode;
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  disabled?: boolean;
  inputMode?: "tel" | "text" | "email" | "numeric";
  maxLength?: number;
}
const Field = ({
  icon,
  label,
  value,
  onChange,
  placeholder,
  disabled,
  inputMode,
  maxLength,
}: FieldProps) => (
  <div>
    <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-foreground">
      {icon} {label}
    </label>
    <input
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      disabled={disabled}
      inputMode={inputMode}
      maxLength={maxLength}
      className="w-full rounded-xl border border-border bg-secondary/40 px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 disabled:opacity-60 transition-colors duration-150"
    />
  </div>
);

export default CartDrawer;