import { supabase } from "@/integrations/supabase/client";
import type { SmeStoresRow } from "@/integrations/supabase/types";

export interface StoreLocation {
  store_id: number;
  lat: number;
  lng: number;
  name: string;
  brand_name: string | null;
}

export interface StoreLocatorResult {
  stores: StoreLocation[];
  missing: number[];
}

/**
 * Store Locator - Shared module for resolving store IDs to geolocations.
 * Used by both Cart (for grouped display) and Delivery (for routing).
 * Pure Supabase lookup - no external API calls.
 */
export class StoreLocator {
  /**
   * Resolve a list of store IDs to their geolocations and names.
   * Returns found stores and a list of missing/unresolvable store IDs.
   */
  static async getStoreLocations(storeIds: number[]): Promise<StoreLocatorResult> {
    if (!storeIds.length) {
      return { stores: [], missing: [] };
    }

    // Deduplicate
    const uniqueIds = [...new Set(storeIds)];

    const { data, error } = await supabase
      .from("sme_stores")
      .select("id, lat, lng, brand_name")
      .in("id", uniqueIds)
      .not("lat", "is", null)
      .not("lng", "is", null);

    if (error) {
      console.error("[StoreLocator] Query failed:", error);
      throw new Error(`Failed to fetch store locations: ${error.message}`);
    }

    const found = new Set(data?.map((s) => s.id) ?? []);
    const missing = uniqueIds.filter((id) => !found.has(id));

    const stores: StoreLocation[] = (data ?? []).map((s) => ({
      store_id: s.id,
      lat: s.lat!,
      lng: s.lng!,
      name: s.brand_name ?? `Store #${s.id}`,
      brand_name: s.brand_name,
    }));

    return { stores, missing };
  }

  /**
   * Get a single store's location by ID.
   * Throws if store not found or has no geolocation.
   */
  static async getStoreLocation(storeId: number): Promise<StoreLocation> {
    const { data, error } = await supabase
      .from("sme_stores")
      .select("id, lat, lng, brand_name")
      .eq("id", storeId)
      .not("lat", "is", null)
      .not("lng", "is", null)
      .maybeSingle();

    if (error) {
      throw new Error(`Failed to fetch store ${storeId}: ${error.message}`);
    }

    if (!data) {
      throw new Error(`Store ${storeId} not found or missing geolocation`);
    }

    return {
      store_id: data.id,
      lat: data.lat!,
      lng: data.lng!,
      name: data.brand_name ?? `Store #${data.id}`,
      brand_name: data.brand_name,
    };
  }

  /**
   * Validate that all store IDs have geolocation set.
   * Returns true if all valid, otherwise returns missing IDs.
   */
  static async validateStoreLocations(storeIds: number[]): Promise<{
    valid: boolean;
    missing: number[];
  }> {
    const { missing } = await this.getStoreLocations(storeIds);
    return { valid: missing.length === 0, missing };
  }
}

/**
 * Convenience function for one-off lookups.
 */
export async function getStoreLocations(storeIds: number[]): Promise<StoreLocation[]> {
  const { stores } = await StoreLocator.getStoreLocations(storeIds);
  return stores;
}

/**
 * Get store locations formatted for Calculator input.
 * Returns array of {lat, lng} tuples in the same order as input storeIds.
 */
export async function getStoreCoordinates(
  storeIds: number[]
): Promise<{ lat: number; lng: number }[]> {
  const { stores, missing } = await StoreLocator.getStoreLocations(storeIds);

  if (missing.length > 0) {
    throw new Error(`Stores missing geolocation: ${missing.join(", ")}`);
  }

  // Maintain input order
  const storeMap = new Map(stores.map((s) => [s.store_id, s]));
  return storeIds.map((id) => {
    const store = storeMap.get(id);
    if (!store) throw new Error(`Store ${id} not found`);
    return { lat: store.lat, lng: store.lng };
  });
}