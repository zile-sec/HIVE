import { useState, useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { MapPin, Truck, CheckCircle2, Clock, Eye, EyeOff } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import MapboxMapComponent from "@/components/Map/MapboxMapComponent";
import WorkerMarker from "@/components/Map/WorkerMarker";
import DestinationMarker from "@/components/Map/DestinationMarker";
import { MapRef, Source, Layer } from "react-map-gl";
import { toast } from "sonner";
import { mapboxRoutingService } from "@/services/mapboxRoutingService";

const statusSteps = ["pending", "processing", "in_transit", "out_for_delivery", "delivered"];
const stepLabels = ["Order Placed", "Confirmed", "Shipped", "Out for Delivery", "Delivered"];

interface Order {
  id: number;
  total_price: number;
  status: string;
  created_at: string;
  runner_id: string;
  otp_code: string;
  hive_catalogue?: { product_name: string };
  delivery_address?: string;
  current_lat?: number;
  current_long?: number;
}

const TrackOrders = () => {
  const { user } = useAuth();
  const mapRef = useRef<MapRef>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [customerCoords, setCustomerCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [revealedCodes, setRevealedCodes] = useState<Set<number>>(new Set());
  const [routeMetrics, setRouteMetrics] = useState<Map<number, { distance: string; eta: string }>>(new Map());
  const [selectedOrderId, setSelectedOrderId] = useState<number | null>(null);
  const [routeGeometries, setRouteGeometries] = useState<Map<number, [number, number][]>>(new Map());
  const courierLocationsRef = useRef<Map<string, { lat: number; lng: number }>>(new Map());

  useEffect(() => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => setCustomerCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        () => {},
        { enableHighAccuracy: true, maximumAge: 0, timeout: 10000 }
      );
    }
  }, []);

  useEffect(() => {
    const fetchActiveOrders = async () => {
      try {
        setLoading(true);
        setError(null);

        // For authenticated users, fetch their orders
        if (user) {
          // First, resolve the customer actor ID from the buyer's profile
          let customerActorId: string | null = null;
          const { data: profileData } = await supabase
            .from("profiles")
            .select("id")
            .eq("user_id", user.id)
            .maybeSingle();

          if (profileData?.id) {
            const { data: actorData } = await supabase
              .from("actors")
              .select("id")
              .eq("profile_id", profileData.id)
              .eq("type", "customer")
              .maybeSingle();

            if (actorData?.id) {
              customerActorId = actorData.id;
            }
          }

          // Query: orders where buyer_id matches OR customer_actor_id matches
          let query = supabase
            .from("orders")
            .select("id, total_price, status, created_at, runner_id, otp_code, hive_catalogue!orders_item_id_fkey(product_name)")
            .neq("status", "delivered")
            .neq("status", "cancelled");

          // Add OR condition if we found a customer actor ID
          if (customerActorId) {
            query = query.or(`buyer_id.eq.${user.id},customer_actor_id.eq.${customerActorId}`);
          } else {
            query = query.eq("buyer_id", user.id);
          }

          const { data, error: queryError } = await query.order("created_at", { ascending: false }).limit(20);

          if (queryError) {
            console.error("[TrackOrders] Supabase query error:", queryError);
            setError(`Unable to load orders: ${queryError.message}`);
            setOrders([]);
            setLoading(false);
            return;
          }

          setOrders(data || []);
          setLoading(false);
          return;
        }

        // For guests, check localStorage for recent orders
        const guestOrders = localStorage.getItem("hive_guest_orders");
        if (guestOrders) {
          try {
            const parsed = JSON.parse(guestOrders);
            // Guest can only see orders placed in this session
            setOrders([]); // Guests would need OTP to track, which should be in the URL
            setLoading(false);
            return;
          } catch (e) {
            console.error("Failed to parse guest orders:", e);
          }
        }

        // No orders for guests without session data
        setOrders([]);
        setLoading(false);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Unexpected error";
        console.error("[TrackOrders] Unexpected error:", msg);
        setError("An unexpected error occurred");
        setOrders([]);
        setLoading(false);
      }
    };

    fetchActiveOrders();
  }, [user]);

  // Subscribe to realtime courier location updates
  useEffect(() => {
    if (orders.length === 0) return;

    const subscriptions = orders
      .filter((order) => order.status === "in_transit" || order.status === "out_for_delivery")
      .map((order) => {
        const channel = supabase
          .channel(`courier-${order.runner_id}`)
          .on(
            "postgres_changes" as any,
            {
              event: "UPDATE",
              schema: "public",
              table: "runners",
              filter: `id=eq.${order.runner_id}`,
            },
            (payload: any) => {
              const { current_lat, current_long } = payload.new;
              if (current_lat && current_long) {
                courierLocationsRef.current.set(order.runner_id, {
                  lat: current_lat,
                  lng: current_long,
                });
              }
            }
          )
          .subscribe();

        return channel;
      });

    return () => {
      subscriptions.forEach((sub) => {
        supabase.removeChannel(sub);
      });
    };
  }, [orders]);

  // Fetch Mapbox route metrics for active orders
  useEffect(() => {
    const fetchRouteMetrics = async () => {
      const metricsMap = new Map<number, { distance: string; eta: string }>();
      const geometriesMap = new Map<number, [number, number][]>();

      for (const order of orders) {
        if ((order.status === "in_transit" || order.status === "out_for_delivery") && customerCoords && order.runner_id) {
          const courierLocation = courierLocationsRef.current.get(order.runner_id);
          if (courierLocation) {
            try {
              const route = await mapboxRoutingService.getRoute(
                courierLocation.lng,
                courierLocation.lat,
                customerCoords.lng,
                customerCoords.lat
              );

              if (route) {
                metricsMap.set(order.id, { distance: route.distance, eta: `⏱️ ETA: ${route.eta}` });
                geometriesMap.set(order.id, route.coordinates);
              }
            } catch (err) {
              console.warn(`[TrackOrders] Failed to fetch metrics for order ${order.id}:`, err);
            }
          }
        }
      }

      setRouteMetrics(metricsMap);
      setRouteGeometries(geometriesMap);
    };

    const interval = setInterval(fetchRouteMetrics, 10000);
    fetchRouteMetrics();

    return () => clearInterval(interval);
  }, [orders, customerCoords]);

  const getStepIndex = (status: string | null) => {
    const idx = statusSteps.indexOf(status || "pending");
    return idx >= 0 ? idx : 0;
  };

  const handleInspectItem = (orderId: number) => {
    const confirmed = window.confirm(
      "🔍 Inspect Item\n\nBy confirming, you accept that you have inspected and received the item in satisfactory condition. Your delivery code will be revealed."
    );
    if (confirmed) {
      setRevealedCodes((prev) => new Set(prev).add(orderId));
      toast.success("Item accepted! Your delivery code is now visible.");
    }
  };

  const navigateToMarketplace = () => {
    window.location.hash = "#/customer-dash";
  };

  return (
    <div className="min-h-screen p-4 md:p-6" style={{ backgroundColor: "#FFFBF2" }}>
      <div className="max-w-5xl mx-auto">
        <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} className="mb-8">
          <h2 className="text-2xl md:text-3xl font-display font-bold flex items-center gap-2" style={{ color: "#0F1A35" }}>
            <MapPin size={28} style={{ color: "#D4A574" }} /> Track My Orders
          </h2>
          <p className="text-sm md:text-base mt-2" style={{ color: "#666" }}>Real-time tracking for your active orders</p>
        </motion.div>

        {loading ? (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-col items-center justify-center py-24">
            <div className="animate-spin rounded-full h-10 w-10 border-3 border-gray-300" style={{ borderTopColor: "#D4A574" }} />
            <p className="mt-4 text-sm" style={{ color: "#666" }}>Loading your orders...</p>
          </motion.div>
        ) : error ? (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col items-center justify-center py-24">
            <div className="text-5xl mb-4">⚠️</div>
            <p className="text-lg font-semibold mb-2" style={{ color: "#0F1A35" }}>Unable to Load Orders</p>
            <p className="text-sm mb-6 max-w-sm text-center" style={{ color: "#666" }}>{error}</p>
            <button
              onClick={() => window.location.reload()}
              className="px-6 py-2.5 rounded-lg text-sm font-semibold transition-all"
              style={{ backgroundColor: "#D4A574", color: "#FFFBF2" }}
            >
              🔄 Try Again
            </button>
          </motion.div>
        ) : orders.length === 0 ? (
          <div className="w-full space-y-6">
            <div className="w-full h-[70vh] rounded-2xl overflow-hidden" style={{ backgroundColor: "#f0f0f0" }}>
              <MapboxMapComponent
                ref={mapRef}
                initialLat={customerCoords?.lat || -15.4167}
                initialLng={customerCoords?.lng || 28.2833}
                initialZoom={13}
              >
                {customerCoords && <DestinationMarker lng={customerCoords.lng} lat={customerCoords.lat} label="You" type="dropoff" />}
              </MapboxMapComponent>
            </div>

            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }} className="w-full">
              <div
                className="w-full rounded-2xl px-6 py-8 backdrop-blur-xl border border-white/20 shadow-2xl"
                style={{
                  backgroundColor: "rgba(255, 251, 242, 0.85)",
                }}
              >
                <h3 className="text-2xl font-display font-bold mb-2" style={{ color: "#0F1A35" }}>
                  Your radar is clear.
                </h3>
                <p className="text-sm mb-6" style={{ color: "#666" }}>
                  Lock a deal in the Marketplace and watch it arrive right here in real-time.
                </p>
                <button
                  onClick={navigateToMarketplace}
                  className="w-full px-6 py-3 rounded-xl text-sm font-semibold transition-all hover:shadow-lg active:scale-95"
                  style={{
                    background: "linear-gradient(135deg, #D4A574 0%, #1a1a2e 100%)",
                    color: "#FFFBF2",
                  }}
                >
                  🛒 Shop The Hive
                </button>
              </div>
            </motion.div>
          </div>
        ) : (
          <div className="space-y-8">
            {orders.map((order, i) => {
              const currentStep = getStepIndex(order.status);
              const itemName = order.hive_catalogue?.product_name || `Order #${order.id}`;
              const isInTransit = order.status === "in_transit" || order.status === "out_for_delivery";
              const codeRevealed = revealedCodes.has(order.id);
              const otpCode = order.otp_code;
              const courierLocation = courierLocationsRef.current.get(order.runner_id);
              const metrics = routeMetrics.get(order.id);

              return (
                <motion.div
                  key={order.id}
                  initial={{ opacity: 0, y: 15 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.1 * i }}
                  className="space-y-4"
                >
                  {isInTransit && (
                    <>
                      <div className="w-full h-[70vh] rounded-2xl overflow-hidden shadow-lg relative" style={{ backgroundColor: "#f0f0f0" }}>
                        <MapboxMapComponent
                          ref={mapRef}
                          initialLat={customerCoords?.lat || -15.4167}
                          initialLng={customerCoords?.lng || 28.2833}
                          initialZoom={14}
                        >
                          {customerCoords && <DestinationMarker lng={customerCoords.lng} lat={customerCoords.lat} label="Destination" type="dropoff" />}
                          {courierLocation && <WorkerMarker lng={courierLocation.lng} lat={courierLocation.lat} label="Courier" />}

                          {/* Route polyline from Mapbox */}
                          {routeGeometries.get(order.id) && routeGeometries.get(order.id)!.length > 0 && (
                            <Source
                              id={`route-${order.id}`}
                              type="geojson"
                              data={{
                                type: "Feature",
                                geometry: {
                                  type: "LineString",
                                  coordinates: routeGeometries.get(order.id)!,
                                },
                                properties: {},
                              }}
                            >
                              <Layer
                                id={`route-layer-${order.id}`}
                                type="line"
                                paint={{
                                  "line-color": "#B37C1C",
                                  "line-width": 5,
                                  "line-opacity": 0.8,
                                }}
                              />
                            </Source>
                          )}
                        </MapboxMapComponent>

                        {/* Glassmorphic HUD */}
                        <div
                          className="absolute bottom-6 left-6 right-6 p-5 rounded-xl backdrop-blur-md border border-white/30 shadow-xl"
                          style={{ backgroundColor: "rgba(255, 251, 242, 0.8)" }}
                        >
                          <h3 className="text-sm font-bold mb-3" style={{ color: "#0F1A35" }}>
                            🚚 Active Route HUD
                          </h3>
                          <div className="grid grid-cols-3 gap-4 text-center">
                            <div>
                              <p className="text-xs" style={{ color: "#666" }}>Distance</p>
                              <p className="text-lg font-bold" style={{ color: "#D4A574" }}>
                                {metrics?.distance || "—"}
                              </p>
                            </div>
                            <div>
                              <p className="text-xs" style={{ color: "#666" }}>ETA</p>
                              <p className="text-lg font-bold" style={{ color: "#D4A574" }}>
                                {metrics?.eta || "—"}
                              </p>
                            </div>
                            <div>
                              <p className="text-xs" style={{ color: "#666" }}>Order ID</p>
                              <p className="text-sm font-bold" style={{ color: "#0F1A35" }}>
                                HV-{String(order.id).padStart(6, "0")}
                              </p>
                            </div>
                          </div>
                        </div>
                      </div>
                    </>
                  )}

                  <div className="bg-white rounded-xl p-5 shadow-sm border border-gray-200">
                    <div className="flex items-start justify-between mb-5">
                      <div>
                        <p className="text-sm font-bold" style={{ color: "#0F1A35" }}>
                          {itemName}
                        </p>
                        <p className="text-xs mt-0.5" style={{ color: "#999" }}>
                          HV-{String(order.id).padStart(6, "0")}
                        </p>
                      </div>
                      <div className="text-right">
                        <span className="text-sm font-bold" style={{ color: "#D4A574" }}>
                          ZMW {order.total_price || 0}
                        </span>
                        <div
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ml-2 mt-1"
                          style={{ backgroundColor: "#D4A57420", color: "#D4A574" }}
                        >
                          <Truck size={12} /> {order.status || "pending"}
                        </div>
                      </div>
                    </div>

                    {isInTransit && (
                      <div className="mb-5 p-4 rounded-xl border" style={{ background: "#F5F0E8", borderColor: "#D4A574" }}>
                        {!codeRevealed ? (
                          <div className="flex items-center justify-between">
                            <div>
                              <p className="text-sm font-bold" style={{ color: "#0F1A35" }}>
                                Delivery Code
                              </p>
                              <p className="text-xs mt-0.5" style={{ color: "#666" }}>
                                Inspect your item first to reveal
                              </p>
                            </div>
                            <button
                              onClick={() => handleInspectItem(order.id)}
                              className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all"
                              style={{ backgroundColor: "#D4A574", color: "#FFFBF2" }}
                            >
                              <Eye size={14} /> 🔍 Inspect Item
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between">
                            <div>
                              <p className="text-xs font-semibold mb-1" style={{ color: "#999" }}>
                                Your Delivery Code
                              </p>
                              <p className="text-3xl font-bold tracking-[0.3em] font-mono" style={{ color: "#D4A574" }}>
                                {otpCode || "----"}
                              </p>
                            </div>
                            <div className="text-xs flex items-center gap-1" style={{ color: "#999" }}>
                              <EyeOff size={12} /> Share with rider only
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    <div className="flex items-center gap-0">
                      {stepLabels.map((label, si) => (
                        <div key={si} className="flex-1 flex flex-col items-center relative">
                          <div
                            className={`w-7 h-7 rounded-full flex items-center justify-center z-10 ${
                              si <= currentStep ? "text-white" : "border-2 border-gray-300 text-gray-400"
                            }`}
                            style={{
                              backgroundColor: si <= currentStep ? "#D4A574" : "transparent",
                            }}
                          >
                            {si <= currentStep ? <CheckCircle2 size={14} /> : <Clock size={12} />}
                          </div>
                          <p
                            className={`text-[9px] mt-1.5 text-center font-medium ${si <= currentStep ? "font-semibold" : ""}`}
                            style={{ color: si <= currentStep ? "#D4A574" : "#999" }}
                          >
                            {label}
                          </p>
                          {si < stepLabels.length - 1 && (
                            <div
                              className="absolute top-3.5 left-[calc(50%+14px)] w-[calc(100%-28px)] h-0.5"
                              style={{
                                backgroundColor: si < currentStep ? "#D4A574" : si === currentStep ? "#D4A57466" : "#e0e0e0",
                              }}
                            />
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default TrackOrders;
