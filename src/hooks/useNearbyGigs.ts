import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { filterGigsByProximity } from "@/utils/gigUtils";

export interface NearbyGig {
  id: number;
  title: string;
  pickup_lat: number;
  pickup_lng: number;
  dropoff_lat: number;
  dropoff_lng: number;
  payout: number;
  distance_estimate: string;
  distance_meters: number;
  status: string;
  created_at: string;
}

interface UseNearbyGigsProps {
  agentLat: number | null;
  agentLng: number | null;
  radiusMeters?: number;
  refreshIntervalMs?: number;
}

export function useNearbyGigs({
  agentLat,
  agentLng,
  radiusMeters = 5000,
  refreshIntervalMs = 15000, // Refresh every 15 seconds
}: UseNearbyGigsProps) {
  const [gigs, setGigs] = useState<NearbyGig[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const subscriptionRef = useRef<any>(null);
  const refreshTimerRef = useRef<NodeJS.Timeout | null>(null);

  const fetchGigs = async () => {
    if (!agentLat || !agentLng) {
      setGigs([]);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      // Fetch all pending gigs with location data from database
      const { data, error: fetchError } = await supabase
        .from("orders")
        .select(
          `
          id,
          grand_total as payout,
          status,
          created_at,
          pickup_lat,
          pickup_lng,
          dropoff_lat,
          dropoff_lng,
          delivery_address,
          node_id,
          hive_nodes(lat, long)
          `
        )
        .is("runner_id", null)
        .eq("status", "pending")
        .limit(100);

      if (fetchError) {
        setError(fetchError.message);
        return;
      }

      // Map orders to gigs, using database coordinates where available
      const gigs: NearbyGig[] = (data || []).map((order: any) => {
        // Use direct coordinates if available in orders table
        let pickupLat = order.pickup_lat;
        let pickupLng = order.pickup_lng;
        const dropoffLat = order.dropoff_lat;
        const dropoffLng = order.dropoff_lng;

        // Fallback to node location for pickup if coordinates not set
        if (!pickupLat && !pickupLng && order.hive_nodes) {
          pickupLat = order.hive_nodes.lat;
          pickupLng = order.hive_nodes.long;
        }

        // Filter out gigs without required location data
        if (!pickupLat || !pickupLng || !dropoffLat || !dropoffLng) {
          return null;
        }

        return {
          id: order.id,
          title: `Delivery #${order.id}`,
          pickup_lat: pickupLat,
          pickup_lng: pickupLng,
          dropoff_lat: dropoffLat,
          dropoff_lng: dropoffLng,
          payout: order.payout || 0,
          distance_estimate: "0.0 km",
          distance_meters: 0,
          status: order.status,
          created_at: order.created_at,
        };
      }).filter((gig): gig is NearbyGig => gig !== null);

      // Filter by proximity
      const nearby = filterGigsByProximity(
        gigs,
        agentLat,
        agentLng,
        radiusMeters
      );

      // Update distance_estimate display
      const gigsWithFormatted = nearby.map((gig) => ({
        ...gig,
        distance_estimate: `${(gig.distance_meters / 1000).toFixed(1)} km`,
      }));

      setGigs(gigsWithFormatted);
    } catch (err) {
      console.error("[useNearbyGigs] Error fetching gigs:", err);
      setError(err instanceof Error ? err.message : "Failed to fetch gigs");
    } finally {
      setLoading(false);
    }
  };

  // Initial fetch
  useEffect(() => {
    fetchGigs();
  }, [agentLat, agentLng]);

  // Set up periodic refresh
  useEffect(() => {
    refreshTimerRef.current = setInterval(() => {
      fetchGigs();
    }, refreshIntervalMs);

    return () => {
      if (refreshTimerRef.current) {
        clearInterval(refreshTimerRef.current);
      }
    };
  }, [agentLat, agentLng, radiusMeters, refreshIntervalMs]);

  // Set up real-time subscription for new gigs
  useEffect(() => {
    if (!agentLat || !agentLng) return;

    subscriptionRef.current = supabase
      .channel("nearby-gigs")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "orders",
          filter: 'status=eq.pending',
        },
        (payload: any) => {
          // Refetch when new pending gigs appear
          fetchGigs();
        }
      )
      .subscribe();

    return () => {
      if (subscriptionRef.current) {
        supabase.removeChannel(subscriptionRef.current);
      }
    };
  }, [agentLat, agentLng]);

  return {
    gigs,
    loading,
    error,
    refetch: fetchGigs,
  };
}
