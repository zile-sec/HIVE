// Rider hooks: status updates, offer claims, and delivery status refresh.

import { useCallback, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { DeliveryStatus } from "@/lib/riderTypes";

/**
 * Hook for updating delivery status (used by rider app).
 * Calls the update_delivery_status RPC.
 */
export function useDeliveryStatusUpdate() {
  const [isUpdating, setIsUpdating] = useState(false);

  const updateStatus = useCallback(
    async (
      deliveryId: string,
      status: DeliveryStatus,
      riderLat?: number,
      riderLng?: number
    ): Promise<boolean> => {
      setIsUpdating(true);

      try {
        const { data, error } = await supabase.rpc("update_delivery_status", {
          p_delivery_id: deliveryId,
          p_status: status,
          p_rider_lat: riderLat ?? null,
          p_rider_lng: riderLng ?? null,
        });

        if (error) {
          throw new Error(error.message);
        }

        const result = data?.[0] || data;
        return result?.success ?? false;
      } catch (err) {
        console.error("[useDeliveryStatusUpdate] Error:", err);
        return false;
      } finally {
        setIsUpdating(false);
      }
    },
    []
  );

  return { updateStatus, isUpdating };
}

/**
 * Hook for riders accepting an offered delivery.
 * Calls the rider_claim_delivery RPC (SECURITY DEFINER) which validates the
 * delivery was offered to the calling rider and flips it to 'assigned'.
 */
export function useRiderClaim() {
  const [isClaiming, setIsClaiming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const claimDelivery = useCallback(
    async (deliveryId: string): Promise<boolean> => {
      setIsClaiming(true);
      setError(null);

      try {
        const { data, error } = await supabase.rpc("rider_claim_delivery", {
          p_delivery_id: deliveryId,
        });

        if (error) {
          throw new Error(error.message);
        }

        const result = data?.[0] || data;
        const ok = result?.status === "assigned";

        if (!ok) {
          setError(result?.message || "Could not accept this delivery");
        }

        return ok;
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Failed to accept delivery";
        setError(msg);
        return false;
      } finally {
        setIsClaiming(false);
      }
    },
    []
  );

  return { claimDelivery, isClaiming, error };
}