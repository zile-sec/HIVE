// Customer Order Tracking Page
// Real-time delivery tracking with map and status timeline
// Apple Design Principles: Fluid motion, spring animations, spatial consistency, interruptible transitions

import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import {
  MapPin, Truck, Package, CheckCircle, Clock, AlertCircle,
  RefreshCw, Phone, MessageCircle, Navigation,
} from "lucide-react";
import { useDeliveryTracking, useDeliveryRoute } from "@/hooks/useDeliveryTracking";
import { getDeliveryStatusLabel, getDeliveryStatusColor, getDeliveryStatusIcon, getDeliveryProgress, isDeliveryActive, isDeliveryComplete } from "@/lib/riderTypes";
import type { Delivery, RouteStop } from "@/lib/riderTypes";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import Header from "@/components/Header";
import HoneycombBackground from "@/components/HoneycombBackground";

const TrackOrder = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const prefersReducedMotion = useReducedMotion();
  
  const deliveryId = id; // delivery ID from URL

  const { delivery, rider, isLoading, error, riderLocation, lastUpdate, refetch } = 
    useDeliveryTracking(deliveryId);

  const { routeGeometry, routeStops } = useDeliveryRoute(delivery);

  const [showMap, setShowMap] = useState(true);
  const [mapCenter, setMapCenter] = useState<{ lat: number; lng: number } | null>(null);
  const [mapZoom, setMapZoom] = useState(14);

  // Apple-style spring configs
  const SPRING_CONFIG = {
    default: { type: "spring" as const, bounce: 0, duration: 0.4 },
    momentum: { type: "spring" as const, bounce: 0.15, duration: 0.35 },
    press: { type: "spring" as const, bounce: 0, duration: 0.15 },
    reduced: { type: "spring" as const, bounce: 0, duration: 0.2 },
    stagger: { type: "spring" as const, bounce: 0, duration: 0.3 },
  } as const;

  const getSpring = (momentum = false) => 
    prefersReducedMotion ? SPRING_CONFIG.reduced : (momentum ? SPRING_CONFIG.momentum : SPRING_CONFIG.default);

  // Initialize map center
  useEffect(() => {
    if (delivery?.order?.delivery_lat && delivery?.order?.delivery_lng) {
      setMapCenter({
        lat: delivery.order.delivery_lat,
        lng: delivery.order.delivery_lng,
      });
    } else if (routeStops.length > 0) {
      const lastStop = routeStops[routeStops.length - 1];
      setMapCenter({ lat: lastStop.lat, lng: lastStop.lng });
    }
  }, [delivery, routeStops]);

  // Handle delivery completion
  useEffect(() => {
    if (delivery && isDeliveryComplete(delivery.status)) {
      // Could trigger confetti, sound, etc.
    }
  }, [delivery, delivery?.status]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center">
          <motion.div
            animate={{ rotate: 360 }}
            transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
            className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full mx-auto mb-4"
          />
          <p className="text-muted-foreground">Loading delivery...</p>
        </div>
      </div>
    );
  }

  if (error && !delivery) {
    return (
      <div className="min-h-screen relative">
        <HoneycombBackground />
        <Header />
        <main className="relative z-10 flex flex-col items-center justify-center py-20 px-4">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={getSpring()}
            className="text-center max-w-md"
          >
            <AlertCircle size={48} className="mx-auto text-destructive mb-4" />
            <h2 className="text-2xl font-display font-bold text-foreground mb-2">
              Unable to Load Delivery
            </h2>
            <p className="text-muted-foreground mb-6">{error}</p>
            <div className="flex gap-3 justify-center">
              <motion.button
                onClick={() => refetch()}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                transition={SPRING_CONFIG.press}
                className="btn-gold px-6 py-2.5"
              >
                <RefreshCw size={16} className="mr-2" /> Try Again
              </motion.button>
              <motion.button
                onClick={() => navigate("/customer-dash/my-orders")}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                transition={SPRING_CONFIG.press}
                className="px-6 py-2.5 rounded-xl border border-border text-foreground hover:bg-secondary"
              >
                Back to Orders
              </motion.button>
            </div>
          </motion.div>
        </main>
      </div>
    );
  }

  if (!delivery) {
    return null;
  }

  const status = delivery.status as DeliveryStatus;
  const progress = getDeliveryProgress(status);
  const isActive = isDeliveryActive(status);
  const isComplete = isDeliveryComplete(status);

  // Format timestamps
  const formatTime = (isoString: string | null) => {
    if (!isoString) return "—";
    return new Date(isoString).toLocaleTimeString("en-ZM", {
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const formatDate = (isoString: string | null) => {
    if (!isoString) return "—";
    return new Date(isoString).toLocaleDateString("en-ZM", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  // Status timeline steps
  const timelineSteps: { status: DeliveryStatus; label: string; icon: string }[] = [
    { status: "assigned", label: "Rider Assigned", icon: "🛵" },
    { status: "en_route_to_store", label: "En Route to Store", icon: "🏪" },
    { status: "at_store", label: "Picking Up Order", icon: "📦" },
    { status: "en_route_to_customer", label: "On the Way to You", icon: "🚚" },
    { status: "delivered", label: "Delivered", icon: "✅" },
  ];

  return (
    <div className="min-h-screen relative">
      <HoneycombBackground />
      <Header />

      <main className="relative z-10 pb-24">
        {/* Progress Header - Sticky with translucent material */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={getSpring()}
          className="sticky top-0 z-20 bg-background/80 backdrop-blur-xl border-b border-border/50"
          style={{ willChange: "transform, opacity" }}
        >
          <div className="mx-auto max-w-4xl px-4 py-4">
            {/* Order Header */}
            <div className="mb-4 flex items-start justify-between gap-4">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                  Order #{delivery.order?.id ?? "—"}
                </p>
                <h1 className="font-display text-xl font-bold text-foreground truncate">
                  {isComplete ? "Delivered" : isActive ? "Out for Delivery" : "Order Confirmed"}
                </h1>
                <p className="text-sm text-muted-foreground mt-1">
                  {formatDate(delivery.created_at)} • {delivery.order?.customer_name ?? "Customer"}
                </p>
              </div>
              {!isComplete && (
                <motion.button
                  onClick={() => refetch()}
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.92 }}
                  transition={SPRING_CONFIG.press}
                  className="shrink-0 p-2 rounded-lg bg-secondary/50 text-muted-foreground hover:bg-secondary hover:text-foreground"
                  aria-label="Refresh tracking"
                >
                  <RefreshCw size={18} />
                </motion.button>
              )}
            </div>

            {/* Progress Bar - Animated with spring */}
            <div className="mb-4">
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="text-muted-foreground">Progress</span>
                <span className="font-semibold text-foreground">{progress}%</span>
              </div>
              <div className="relative h-2 bg-secondary rounded-full overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${progress}%` }}
                  transition={getSpring(true)}
                  className="h-full bg-primary rounded-full"
                  style={{ willChange: "width" }}
                />
              </div>
            </div>

            {/* Status Badge */}
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={getSpring()}
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-medium ${getDeliveryStatusColor(status)}`}
            >
              <span>{getDeliveryStatusIcon(status)}</span>
              <span>{getDeliveryStatusLabel(status)}</span>
              {isActive && lastUpdate && (
                <>
                  <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse" />
                  <span className="text-[10px] opacity-70">
                    Updated {new Date(lastUpdate).toLocaleTimeString()}
                  </span>
                </>
              )}
            </motion.div>
          </div>
        </motion.div>

        <div className="mx-auto max-w-4xl px-4 py-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left Column: Map + Timeline */}
            <div className="lg:col-span-2 space-y-6">
              {/* Map View - Translucent material with spring enter */}
              {showMap && (
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={getSpring()}
                  className="rounded-2xl border border-border overflow-hidden bg-background/50 backdrop-blur-xl"
                >
                  <div className="p-3 border-b border-border flex items-center justify-between">
                    <h3 className="font-semibold text-foreground flex items-center gap-2">
                      <Navigation size={18} /> Live Map
                    </h3>
                    <motion.button
                      onClick={() => setShowMap(false)}
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                      transition={SPRING_CONFIG.press}
                      className="text-sm text-muted-foreground hover:text-foreground"
                    >
                      Hide Map
                    </motion.button>
                  </div>
                  <div 
                    className="h-80 w-full relative"
                    style={{ background: "#e5e7eb" }}
                  >
                    {/* Map placeholder - integrate with Mapbox GL or React Map GL */}
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-muted-foreground">
                      <Truck size={32} className="mb-2 opacity-50" />
                      <p className="text-sm">Map View</p>
                      <p className="text-xs opacity-60">
                        {riderLocation 
                          ? `Rider: ${riderLocation.lat.toFixed(4)}, ${riderLocation.lng.toFixed(4)}`
                          : "Waiting for rider location..."}
                      </p>
                      
                      {/* Route visualization placeholder */}
                      {routeStops.length > 0 && (
                        <motion.div
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: 0.1, duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
                          className="mt-4 p-3 bg-background/80 rounded-lg w-full max-w-xs text-left text-xs"
                        >
                          <p className="font-semibold mb-2">Route Stops:</p>
                          <div className="space-y-1">
                            {routeStops.map((stop) => (
                              <motion.div
                                key={stop.sequence}
                                initial={{ opacity: 0, x: -10 }}
                                animate={{ opacity: 1, x: 0 }}
                                transition={{ delay: 0.05 * stop.sequence, duration: 0.15, ease: [0.23, 1, 0.32, 1] }}
                                className="flex items-center gap-2"
                              >
                                <span className="w-5 h-5 rounded-full bg-primary/20 flex items-center justify-center text-primary text-xs font-bold">
                                  {stop.sequence}
                                </span>
                                <span className="truncate">{stop.name}</span>
                                {stop.type === "dropoff" && <span className="text-green-600">🏁</span>}
                              </motion.div>
                            ))}
                          </div>
                        </motion.div>
                      )}
                    </div>
                  </div>
                </motion.div>
              )}

              {/* Status Timeline - Fluid staggered entrance */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={getSpring()}
                className="rounded-2xl border border-border overflow-hidden bg-background/50 backdrop-blur-xl"
              >
                <div className="p-4 border-b border-border">
                  <h3 className="font-semibold text-foreground flex items-center gap-2">
                    <Package size={18} /> Delivery Progress
                  </h3>
                </div>
                <div className="p-4">
                  <div className="relative">
                    {/* Vertical line */}
                    <div className="absolute left-3 top-0 bottom-0 w-0.5 bg-border" />
                    
                    {timelineSteps.map((step, index) => {
                      const isCompleted = getDeliveryProgress(step.status) <= progress;
                      const isCurrent = !isComplete && getDeliveryProgress(step.status) > progress && 
                        (index === 0 || getDeliveryProgress(timelineSteps[index - 1].status) <= progress);
                      
                      return (
                        <motion.div
                          key={step.status}
                          initial={{ opacity: 0, x: -20 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ delay: 0.08 * index, ...getSpring() }}
                          className="relative flex items-start gap-4 mb-6 last:mb-0"
                        >
                          {/* Timeline dot - Animated state transitions */}
                          <motion.div
                            className="relative flex-shrink-0 z-10"
                            animate={{
                              scale: isCurrent ? 1.1 : 1,
                              borderColor: isCompleted ? "var(--primary)" : isCurrent ? "var(--primary)" : "var(--border)",
                              backgroundColor: isCompleted ? "var(--primary)" : isCurrent ? "var(--background)" : "var(--background)",
                            }}
                            transition={getSpring(true)}
                          >
                            <div className={`w-6 h-6 rounded-full border-2 flex items-center justify-center ${
                              isCompleted 
                                ? "bg-primary border-primary text-primary-foreground" 
                                : isCurrent 
                                ? "bg-background border-primary text-primary"
                                : "bg-background border-border text-muted-foreground"
                            }`}>
                              {isCompleted ? (
                                <CheckCircle size={10} />
                              ) : (
                                <span className="text-[10px]">{step.icon}</span>
                              )}
                            </div>
                          </motion.div>
                          
                          {/* Step content */}
                          <motion.div
                            initial={{ opacity: 0, x: -10 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ delay: 0.05 * index, duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
                            className="flex-1 min-w-0 pt-1"
                          >
                            <div className={`font-medium text-sm ${
                              isCompleted ? "text-foreground" : 
                              isCurrent ? "text-primary" : "text-muted-foreground"
                            }`}>
                              {step.label}
                            </div>
                            {isCurrent && (
                              <motion.p
                                initial={{ opacity: 0, scale: 0.9 }}
                                animate={{ opacity: 1, scale: 1 }}
                                transition={{ delay: 0.1, duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
                                className="text-xs text-primary mt-0.5"
                              >
                                Current status
                              </motion.p>
                            )}
                            {step.status === "assigned" && delivery.assigned_at && (
                              <p className="text-xs text-muted-foreground mt-0.5">
                                Assigned: {formatTime(delivery.assigned_at)}
                              </p>
                            )}
                            {step.status === "delivered" && delivery.delivered_at && (
                              <motion.p
                                initial={{ opacity: 0, y: -5 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: 0.1, duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
                                className="text-xs text-green-600 mt-0.5"
                              >
                                Delivered: {formatTime(delivery.delivered_at)}
                              </motion.p>
                            )}
                          </motion.div>
                        </motion.div>
                      );
                    })}
                  </div>
                </div>
              </motion.div>
            </div>

            {/* Right Column: Order Details + Rider Info */}
            <div className="space-y-6">
              {/* Rider Info Card - Fluid entrance */}
              {rider && isActive && (
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.2, ...getSpring() }}
                  className="rounded-2xl border border-border bg-secondary/30 p-4"
                >
                  <h3 className="font-semibold text-foreground mb-4 flex items-center gap-2">
                    <Truck size={18} /> Your Rider
                  </h3>
                  <div className="flex items-center gap-4">
                    <motion.div
                      initial={{ scale: 0, rotate: -180 }}
                      animate={{ scale: 1, rotate: 0 }}
                      transition={{ delay: 0.1, ...getSpring() }}
                      className="w-14 h-14 rounded-full bg-primary/20 flex items-center justify-center text-primary text-xl font-bold"
                    >
                      {rider.display_name?.[0]?.toUpperCase() ?? "R"}
                    </motion.div>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-foreground truncate">
                        {rider.display_name ?? "Your Rider"}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {rider.vehicle_type ? `${rider.vehicle_type} • ` : ""}
                        Rating: {rider.rating?.toFixed(1) ?? "5.0"} ⭐
                      </p>
                      {riderLocation && (
                        <p className="text-xs text-muted-foreground mt-1">
                          Last seen: {new Date(rider.last_location_update ?? Date.now()).toLocaleTimeString()}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="mt-4 flex gap-2">
                    <motion.button
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      transition={SPRING_CONFIG.press}
                      className="flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-border bg-background text-sm text-foreground hover:bg-secondary"
                    >
                      <Phone size={14} /> Call
                    </motion.button>
                    <motion.button
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      transition={SPRING_CONFIG.press}
                      className="flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-border bg-background text-sm text-foreground hover:bg-secondary"
                    >
                      <MessageCircle size={14} /> Chat
                    </motion.button>
                  </div>
                </motion.div>
              )}

              {!rider && isActive && (
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.2, ...getSpring() }}
                  className="rounded-2xl border border-amber-200 bg-amber-50 p-4"
                >
                  <div className="flex items-center gap-3">
                    <motion.div
                      animate={{ rotate: [0, 10, -10, 0] }}
                      transition={{ duration: 1, repeat: Infinity, ease: "easeInOut" }}
                      className="w-10 h-10 rounded-full bg-amber-100 flex items-center justify-center text-amber-600"
                    >
                      <Clock size={20} />
                    </motion.div>
                    <div>
                      <p className="font-semibold text-amber-800">Looking for a rider...</p>
                      <p className="text-sm text-amber-700">
                        We're finding the nearest available rider. This usually takes a few minutes.
                      </p>
                    </div>
                  </div>
                </motion.div>
              )}

              {/* Order Summary Card */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.3, ...getSpring() }}
                className="rounded-2xl border border-border overflow-hidden bg-background/50 backdrop-blur-xl"
              >
                <div className="p-4 border-b border-border">
                  <h3 className="font-semibold text-foreground">Order Summary</h3>
                </div>
                <div className="p-4 space-y-3">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Subtotal</span>
                    <span className="font-medium">
                      ZMW {((delivery.order?.grand_total ?? 0) - (delivery.order?.delivery_fee ?? 0)).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Delivery Fee</span>
                    <span className="font-medium">
                      ZMW {(delivery.order?.delivery_fee ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm border-t border-border pt-3">
                    <span className="font-semibold text-foreground">Total</span>
                    <span className="font-display text-lg font-bold text-primary">
                      ZMW {(delivery.order?.grand_total ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>
              </motion.div>

              {/* Delivery Address Card */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.4, ...getSpring() }}
                className="rounded-2xl border border-border overflow-hidden bg-background/50 backdrop-blur-xl"
              >
                <div className="p-4 border-b border-border">
                  <h3 className="font-semibold text-foreground flex items-center gap-2">
                    <MapPin size={18} /> Delivery Address
                  </h3>
                </div>
                <div className="p-4">
                  <p className="text-foreground whitespace-pre-wrap">{delivery.order?.delivery_address}</p>
                </div>
              </motion.div>

              {/* OTP Card - Highlighted with spring */}
              {!isComplete && (
                <motion.div
                  initial={{ opacity: 0, y: 20, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ delay: 0.5, ...getSpring() }}
                  className="rounded-2xl border border-primary/20 bg-primary/5 p-4"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-primary mb-1">
                        🔐 Drop-Off Code
                      </p>
                      <motion.p
                        initial={{ letterSpacing: "0.2em" }}
                        animate={{ letterSpacing: "0.4em" }}
                        transition={{ duration: 0.3, ease: [0.23, 1, 0.32, 1] }}
                        className="text-2xl font-mono font-bold text-primary tracking-widest"
                      >
                        {delivery.otp_code ?? "----"}
                      </motion.p>
                    </div>
                    <div className="text-right text-xs text-muted-foreground">
                      Share with rider on delivery
                    </div>
                  </div>
                </motion.div>
              )}

              {/* Actions */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.6, ...getSpring() }}
                className="space-y-3"
              >
                {isComplete && (
                  <motion.button
                    onClick={() => navigate("/customer-dash/my-orders")}
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    transition={SPRING_CONFIG.press}
                    className="btn-gold w-full py-3"
                  >
                    View All Orders
                  </motion.button>
                )}
                {!isComplete && (
                  <motion.button
                    onClick={() => navigate("/customer-dash/my-orders")}
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    transition={SPRING_CONFIG.press}
                    className="w-full py-3 rounded-xl border border-border bg-background text-foreground hover:bg-secondary"
                  >
                    Back to Orders
                  </motion.button>
                )}
              </motion.div>
            </div>
          </div>
        </div>
      </main>

      {/* Floating refresh button when map is hidden - Fluid spring entrance */}
      {!showMap && !isComplete && (
        <motion.button
          initial={{ scale: 0, rotate: -90 }}
          animate={{ scale: 1, rotate: 0 }}
          exit={{ scale: 0, rotate: 90 }}
          transition={getSpring(true)}
          onClick={() => setShowMap(true)}
          className="fixed bottom-6 right-6 z-40 rounded-full bg-primary p-4 text-primary-foreground shadow-2xl"
          whileHover={{ scale: 1.1 }}
          whileTap={{ scale: 0.9 }}
          aria-label="Show map"
        >
          <Navigation size={20} />
        </motion.button>
      )}
    </div>
  );
};

export default TrackOrder;