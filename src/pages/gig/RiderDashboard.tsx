import { useState, useEffect, useCallback } from "react";
import { Truck, MapPin, Store, Phone, Loader2, ClipboardList, ArrowRight, PackageOpen } from "lucide-react";
import { motion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import { useRiderClaim, useDeliveryStatusUpdate } from "@/hooks/useRiderAssignment";
import {
  type DeliveryStatus,
  type RouteStop,
  getDeliveryStatusLabel,
  getDeliveryStatusColor,
  getDeliveryStatusIcon,
  getDeliveryProgress,
  isDeliveryComplete,
} from "@/lib/riderTypes";

interface RiderOrder {
  id: number;
  grand_total: number;
  delivery_fee: number;
  customer_name: string;
  customer_phone: string;
  delivery_address: string;
  tracking_token: string;
}

interface RiderDelivery {
  id: string;
  order_id: number;
  status: DeliveryStatus;
  route_stops: RouteStop[];
  offered_at: string | null;
  assigned_at: string | null;
  picked_up_at: string | null;
  delivered_at: string | null;
  created_at: string;
  orders?: RiderOrder[];
}

const ACTIVE_STATUSES: DeliveryStatus[] = [
  "offered",
  "assigned",
  "en_route_to_store",
  "at_store",
  "en_route_to_customer",
];

const NEXT_ACTIONS: Partial<Record<DeliveryStatus, { status: DeliveryStatus; label: string }>> = {
  assigned: { status: "en_route_to_store", label: "Start pickup trip" },
  en_route_to_store: { status: "at_store", label: "Arrived at store" },
  at_store: { status: "en_route_to_customer", label: "Picked up — go to customer" },
  en_route_to_customer: { status: "delivered", label: "Mark as delivered" },
};

const RiderDashboard = () => {
  const { user } = useAuth();
  const { claimDelivery, isClaiming } = useRiderClaim();
  const { updateStatus, isUpdating } = useDeliveryStatusUpdate();

  const [deliveries, setDeliveries] = useState<RiderDelivery[]>([]);
  const [loading, setLoading] = useState(true);
  const [actingOn, setActingOn] = useState<string | null>(null);

  const fetchDeliveries = useCallback(async () => {
    if (!user) return;
    try {
      const { data, error } = await supabase
        .from("deliveries")
        .select(
          "id, order_id, status, route_stops, offered_at, assigned_at, picked_up_at, delivered_at, created_at, orders!deliveries_order_id_fkey (id, grand_total, delivery_fee, customer_name, customer_phone, delivery_address, tracking_token)"
        )
        .eq("rider_id", user.id)
        .in("status", ACTIVE_STATUSES)
        .order("offered_at", { ascending: false, nullsFirst: false })
        .order("created_at", { ascending: false });

      if (error) {
        console.error("[RiderDashboard] Fetch error:", error);
        toast.error("Failed to load deliveries");
        return;
      }

      setDeliveries((data as RiderDelivery[]) || []);
    } catch (err) {
      console.error("[RiderDashboard] Fetch error:", err);
      toast.error("Failed to load deliveries");
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    fetchDeliveries();
    const timer = setInterval(fetchDeliveries, 25000);
    return () => clearInterval(timer);
  }, [fetchDeliveries]);

  const handleAccept = async (deliveryId: string) => {
    if (isClaiming) return;
    setActingOn(deliveryId);
    const ok = await claimDelivery(deliveryId);
    if (ok) {
      toast.success("Delivery accepted! Head to the store.");
    } else {
      toast.error("Could not accept this delivery.");
    }
    await fetchDeliveries();
    setActingOn(null);
  };

  const handleAdvance = async (delivery: RiderDelivery) => {
    const next = NEXT_ACTIONS[delivery.status];
    if (!next || isUpdating) return;
    setActingOn(delivery.id);
    const ok = await updateStatus(delivery.id, next.status);
    if (ok) {
      toast.success(`Delivery updated: ${getDeliveryStatusLabel(next.status)}`);
    } else {
      toast.error("Failed to update delivery status.");
    }
    await fetchDeliveries();
    setActingOn(null);
  };

  const getPickupNames = (delivery: RiderDelivery) => {
    const pickups = delivery.route_stops
      ?.filter((s) => s.type === "pickup")
      .map((s) => s.name)
      .filter(Boolean);
    return pickups?.length ? pickups.join(", ") : "Store";
  };

  const getDropoffName = (delivery: RiderDelivery) => {
    const dropoff = delivery.route_stops?.find((s) => s.type === "dropoff");
    return dropoff?.name || delivery.orders?.[0]?.delivery_address || "Customer";
  };

  const offers = deliveries.filter((d) => d.status === "offered");
  const active = deliveries.filter((d) => d.status !== "offered");

  const isBusy = isClaiming || isUpdating;

  const actionButtonClass =
    "w-full bg-[#0F1A35] text-[#FFFBF2] py-3 px-6 rounded-2xl font-bold text-sm uppercase tracking-wide border-2 border-[#0F1A35] hover:bg-[#FFFBF2] hover:text-[#0F1A35] transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2";

  return (
    <div className="min-h-screen bg-[#FFFBF2]">
      <div className="max-w-5xl mx-auto px-4 py-8 space-y-8">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-[#0F1A35] flex items-center justify-center border-2 border-[#0F1A35]">
              <Truck size={24} className="text-[#FFFBF2]" />
            </div>
            <div>
              <h1 className="text-3xl font-bold text-[#0F1A35]">Rider Dashboard</h1>
              <p className="text-[#0F1A35]/70 text-sm mt-1">
                Accept delivery offers & track your active trips
              </p>
            </div>
          </motion.div>

          {!loading && deliveries.length > 0 && (
            <div className="flex gap-3">
              <div className="bg-[#FFFBF2] border-3 border-[#0F1A35] rounded-2xl px-5 py-3 text-center">
                <p className="text-2xl font-bold text-[#0F1A35]">{offers.length}</p>
                <p className="text-xs font-bold text-[#0F1A35]/70 uppercase tracking-wide">Pending Offers</p>
              </div>
              <div className="bg-[#FFFBF2] border-3 border-[#0F1A35] rounded-2xl px-5 py-3 text-center">
                <p className="text-2xl font-bold text-[#0F1A35]">{active.length}</p>
                <p className="text-xs font-bold text-[#0F1A35]/70 uppercase tracking-wide">Active Trips</p>
              </div>
            </div>
          )}
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-32">
            <Loader2 size={32} className="text-[#0F1A35] animate-spin" />
          </div>
        ) : deliveries.length === 0 ? (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-[#FFFBF2] border-3 border-[#0F1A35] rounded-2xl py-16 text-center"
          >
            <PackageOpen size={40} className="mx-auto mb-4 text-[#0F1A35]/40" />
            <h2 className="text-xl font-bold text-[#0F1A35]">No active deliveries</h2>
            <p className="text-sm text-[#0F1A35]/70 mt-2 max-w-md mx-auto">
              When a customer places an order near you, an offer will appear here. Accept it to start earning.
            </p>
          </motion.div>
        ) : (
          <>
            {/* Pending Offers */}
            {offers.length > 0 && (
              <section className="space-y-4">
                <div className="flex items-center gap-3">
                  <ClipboardList size={20} className="text-[#0F1A35]" />
                  <h2 className="text-xl font-bold text-[#0F1A35]">Pending Delivery Offers</h2>
                </div>
                <div className="space-y-4">
                  {offers.map((delivery, i) => (
                    <motion.div
                      key={delivery.id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.05 }}
                      className="bg-[#FFFBF2] border-3 border-[#0F1A35] rounded-2xl p-6 space-y-4"
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${getDeliveryStatusColor(delivery.status)}`}>
                              {getDeliveryStatusIcon(delivery.status)} {getDeliveryStatusLabel(delivery.status)}
                            </span>
                            <span className="text-xs font-bold text-[#0F1A35]/60">Order #{delivery.order_id}</span>
                          </div>
                          <h3 className="text-lg font-bold text-[#0F1A35] mt-2">
                            {getDropoffName(delivery)}
                          </h3>
                          <p className="text-sm text-[#0F1A35]/70 mt-1">
                            {delivery.orders?.[0]?.delivery_address || "Address on pickup"}
                          </p>
                        </div>
                        <span className="text-2xl font-bold text-[#0F1A35] whitespace-nowrap">
                          ZMW {Number(delivery.orders?.[0]?.delivery_fee || 0).toFixed(2)}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                        <div className="flex items-center gap-2 text-[#0F1A35]/80">
                          <Store size={16} className="shrink-0" />
                          <span className="truncate">Pickup: {getPickupNames(delivery)}</span>
                        </div>
                        <div className="flex items-center gap-2 text-[#0F1A35]/80">
                          <MapPin size={16} className="shrink-0" />
                          <span className="truncate">Drop: {getDropoffName(delivery)}</span>
                        </div>
                      </div>

                      <button
                        onClick={() => handleAccept(delivery.id)}
                        disabled={isBusy || actingOn === delivery.id}
                        className={actionButtonClass}
                      >
                        {actingOn === delivery.id ? (
                          <>
                            <Loader2 size={16} className="animate-spin" />
                            Accepting...
                          </>
                        ) : (
                          <>
                            <ArrowRight size={16} />
                            Accept Delivery
                          </>
                        )}
                      </button>
                    </motion.div>
                  ))}
                </div>
              </section>
            )}

            {/* Active Trips */}
            {active.length > 0 && (
              <section className="space-y-4">
                <div className="flex items-center gap-3">
                  <Truck size={20} className="text-[#0F1A35]" />
                  <h2 className="text-xl font-bold text-[#0F1A35]">Active Trips</h2>
                </div>
                <div className="space-y-4">
                  {active.map((delivery, i) => {
                    const next = NEXT_ACTIONS[delivery.status];
                    const progress = getDeliveryProgress(delivery.status);
                    return (
                      <motion.div
                        key={delivery.id}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: i * 0.05 }}
                        className="bg-[#FFFBF2] border-3 border-[#0F1A35] rounded-2xl p-6 space-y-4"
                      >
                        <div className="flex flex-wrap items-center gap-3">
                          <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${getDeliveryStatusColor(delivery.status)}`}>
                            {getDeliveryStatusIcon(delivery.status)} {getDeliveryStatusLabel(delivery.status)}
                          </span>
                          <span className="text-xs font-bold text-[#0F1A35]/60">Order #{delivery.order_id}</span>
                          <span className="text-xs font-bold text-[#0F1A35]/60 ml-auto">
                            Earnings: ZMW {Number(delivery.orders?.[0]?.delivery_fee || 0).toFixed(2)}
                          </span>
                        </div>

                        <div>
                          <div className="flex justify-between text-xs font-bold text-[#0F1A35]/70 mb-1">
                            <span>{next ? next.label : getDeliveryStatusLabel(delivery.status)}</span>
                            <span>{progress}%</span>
                          </div>
                          <div className="h-3 w-full bg-[#0F1A35]/10 rounded-full overflow-hidden">
                            <motion.div
                              initial={{ width: 0 }}
                              animate={{ width: `${progress}%` }}
                              transition={{ duration: 0.4 }}
                              className="h-full bg-[#F5A524]"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                          <div className="rounded-2xl border-2 border-[#0F1A35]/15 p-3">
                            <div className="flex items-center gap-2 text-[#0F1A35]/80 mb-1">
                              <Store size={16} className="shrink-0" />
                              <span className="font-bold">Pickup</span>
                            </div>
                            <p className="text-[#0F1A35]/70 truncate">{getPickupNames(delivery)}</p>
                          </div>
                          <div className="rounded-2xl border-2 border-[#0F1A35]/15 p-3">
                            <div className="flex items-center gap-2 text-[#0F1A35]/80 mb-1">
                              <MapPin size={16} className="shrink-0" />
                              <span className="font-bold">Dropoff</span>
                            </div>
                            <p className="text-[#0F1A35]/70 truncate">{getDropoffName(delivery)}</p>
                            {delivery.orders?.[0]?.customer_name && (
                              <p className="text-[#0F1A35]/50 text-xs mt-1 truncate">
                                {delivery.orders[0].customer_name}
                              </p>
                            )}
                          </div>
                        </div>

                        {delivery.orders?.[0]?.customer_phone && (
                          <div className="flex items-center gap-2 text-sm text-[#0F1A35]/80">
                            <Phone size={16} className="shrink-0" />
                            <a
                              href={`tel:${delivery.orders[0].customer_phone}`}
                              className="hover:underline font-medium"
                            >
                              {delivery.orders[0].customer_phone}
                            </a>
                          </div>
                        )}

                        <button
                          onClick={() => handleAdvance(delivery)}
                          disabled={isBusy || actingOn === delivery.id || !next}
                          className={actionButtonClass}
                        >
                          {actingOn === delivery.id ? (
                            <>
                              <Loader2 size={16} className="animate-spin" />
                              Updating...
                            </>
                          ) : next ? (
                            <>
                              <ArrowRight size={16} />
                              {next.label}
                            </>
                          ) : (
                            <>{getDeliveryStatusLabel(delivery.status)}</>
                          )}
                        </button>
                      </motion.div>
                    );
                  })}
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default RiderDashboard;