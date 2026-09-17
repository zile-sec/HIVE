// Delivery tracking hook - real-time delivery status via Supabase Realtime

import { useEffect, useState, useCallback, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { Delivery, DeliveryStatus, RouteStop, RiderProfile } from "@/lib/riderTypes";

interface UseDeliveryTrackingResult {
  delivery: Delivery | null;
  rider: RiderProfile | null;
  isLoading: boolean;
  error: string | null;
  // Real-time updates
  riderLocation: { lat: number; lng: number } | null;
  lastUpdate: Date | null;
  // Actions
  refetch: () => Promise<void>;
}

/**
 * Hook for tracking a delivery in real-time.
 * Subscribes to Supabase Realtime for:
 * - Delivery status changes
 * - Rider location updates
 */
export function useDeliveryTracking(deliveryId: string | null): UseDeliveryTrackingResult {
  const [delivery, setDelivery] = useState<Delivery | null>(null);
  const [rider, setRider] = useState<RiderProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [riderLocation, setRiderLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);

  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  const fetchDelivery = useCallback(async () => {
    if (!deliveryId) return;

    setIsLoading(true);
    setError(null);

    try {
      // Fetch delivery with rider info
      const { data: deliveryData, error: deliveryError } = await supabase
        .from("deliveries")
        .select(`
          *,
          orders!deliveries_order_id_fkey (
            id,
            grand_total,
            delivery_fee,
            customer_name,
            customer_phone,
            delivery_address,
            tracking_token
          ),
          riders:actors!deliveries_rider_id_fkey (
            id,
            display_name,
            avatar_url
          )
        `)
        .eq("id", deliveryId)
        .maybeSingle();

      if (deliveryError) {
        throw deliveryError;
      }

      if (!deliveryData) {
        throw new Error("Delivery not found");
      }

      // Fetch rider profile if rider assigned
      let riderProfile: RiderProfile | null = null;
      if (deliveryData.rider_id) {
        const { data: profileData } = await supabase
          .from("rider_profiles")
          .select("*")
          .eq("actor_id", deliveryData.rider_id)
          .maybeSingle();

        if (profileData) {
          riderProfile = {
            ...profileData,
            display_name: deliveryData.riders?.display_name,
            avatar_url: deliveryData.riders?.avatar_url,
          };
          setRider(riderProfile);
          setRiderLocation({ lat: profileData.current_lat!, lng: profileData.current_lng! });
        }
      }

      setDelivery(deliveryData as Delivery);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load delivery");
    } finally {
      setIsLoading(false);
    }
  }, [deliveryId]);

  // Subscribe to real-time updates
  useEffect(() => {
    if (!deliveryId) return;

    fetchDelivery();

    // Create realtime channel
    const channel = supabase
      .channel(`delivery-tracking-${deliveryId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "deliveries",
          filter: `id=eq.${deliveryId}`,
        },
        (payload) => {
          console.log("[useDeliveryTracking] Delivery update:", payload);
          
          if (payload.eventType === "UPDATE" || payload.eventType === "INSERT") {
            const newDelivery = payload.new as Delivery;
            setDelivery((prev) => prev ? { ...prev, ...newDelivery } : newDelivery);
            
            // If status changed to delivered, we can stop tracking
            if (newDelivery.status === "delivered") {
              setLastUpdate(new Date());
            }
          }
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "rider_profiles",
          filter: `actor_id=eq.${delivery?.rider_id || ''}`,
        },
        (payload) => {
          console.log("[useDeliveryTracking] Rider location update:", payload);
          
          const newProfile = payload.new as RiderProfile;
          if (newProfile.current_lat && newProfile.current_lng) {
            setRiderLocation({
              lat: newProfile.current_lat,
              lng: newProfile.current_lng,
            });
            setLastUpdate(new Date());
            setRider((prev) => prev ? { ...prev, ...newProfile } : newProfile);
          }
        }
      )
      .subscribe((status) => {
        console.log("[useDeliveryTracking] Subscription status:", status);
      });

    channelRef.current = channel;

    // Cleanup
    return () => {
      if (channelRef.current) {
        supabase.removeChannel(channelRef.current);
        channelRef.current = null;
      }
    };
  }, [deliveryId, fetchDelivery, delivery?.rider_id]);

  // Refetch function
  const refetch = useCallback(async () => {
    await fetchDelivery();
  }, [fetchDelivery]);

  return {
    delivery,
    rider,
    isLoading,
    error,
    riderLocation,
    lastUpdate,
    refetch,
  };
}

/**
 * Hook for getting delivery route geometry for map display.
 */
export function useDeliveryRoute(delivery: Delivery | null) {
  const [routeGeometry, setRouteGeometry] = useState<[number, number][]>([]);
  const [routeStops, setRouteStops] = useState<RouteStop[]>([]);

  useEffect(() => {
    if (!delivery?.route_stops) {
      setRouteGeometry([]);
      setRouteStops([]);
      return;
    }

    try {
      const stops = delivery.route_stops as RouteStop[];
      setRouteStops(stops);

      // For now, create simple line between stops
      // In production, would use the full route geometry from Mapbox
      const coordinates: [number, number][] = stops.map((stop) => [stop.lng, stop.lat]);
      setRouteGeometry(coordinates);
    } catch (err) {
      console.error("[useDeliveryRoute] Error parsing route:", err);
    }
  }, [delivery?.route_stops]);

  return { routeGeometry, routeStops };
}