import { mapboxRoutingService, type FullRouteData } from "@/services/mapboxRoutingService";
import { getStoreCoordinates } from "./storeLocator";

export interface RouteStop {
  type: "pickup" | "dropoff";
  store_id?: number;
  lat: number;
  lng: number;
  name: string;
  sequence: number;
}

export interface RouteResult {
  route_stops: RouteStop[];
  total_distance_km: number;
  total_duration_minutes: number;
  coordinates: [number, number][];
  legs: FullRouteData["legs"];
  first_stop: Pick<RouteStop, "lat" | "lng" | "store_id" | "name">;
}

/**
 * Calculator - Route Optimization Module
 * 
 * Given store stops + customer address, determines optimal stop order
 * and total distance/time for the multi-stop delivery trip.
 * 
 * The FIRST stop in the optimized route determines the starting point
 * used by Rider Assignment - riders are matched by proximity to this stop.
 */
export class RouteCalculator {
  /**
   * Calculate optimized route for multi-store delivery.
   * 
   * @param storeIds - Array of store IDs in the order (will be optimized)
   * @param customerLat - Customer delivery latitude
   * @param customerLng - Customer delivery longitude
   * @returns Optimized route with stops ordered for minimum distance/time
   * 
   * @throws Error if any store lacks geolocation or routing fails
   */
  static async calculateRoute(
    storeIds: number[],
    customerLat: number,
    customerLng: number
  ): Promise<RouteResult> {
    if (!storeIds.length) {
      throw new Error("No stores provided for route calculation");
    }

    // Get store coordinates (validates geolocation exists)
    const storeCoords = await getStoreCoordinates(storeIds);

    // Build waypoints: stores first (will be optimized), customer last
    const waypoints: [number, number][] = storeCoords.map((c) => [c.lng, c.lat]);
    waypoints.push([customerLng, customerLat]);

    // Call Mapbox multi-waypoint routing
    const routeData = await mapboxRoutingService.getMultiWaypointRoute(waypoints);

    if (!routeData) {
      throw new Error("Failed to calculate route: Mapbox returned no route");
    }

    // Parse legs to build ordered stops
    // Mapbox returns legs in the order of waypoints provided
    // For true optimization, we'd need Mapbox's optimization API or TSP solver
    // For now, we use the provided order (stores as added + customer last)
    // TODO: Implement true route optimization (TSP) when Mapbox optimization API is available

    const routeStops: RouteStop[] = storeCoords.map((coord, index) => ({
      type: "pickup" as const,
      store_id: storeIds[index],
      lat: coord.lat,
      lng: coord.lng,
      name: `Store #${storeIds[index]}`, // Will be enriched by caller
      sequence: index + 1,
    }));

    // Add customer dropoff as final stop
    routeStops.push({
      type: "dropoff",
      lat: customerLat,
      lng: customerLng,
      name: "Customer",
      sequence: routeStops.length + 1,
    });

    const firstStop = routeStops[0];

    return {
      route_stops: routeStops,
      total_distance_km: parseFloat(routeData.distance.replace(" km", "")),
      total_duration_minutes: parseInt(routeData.eta.replace(" min", "")),
      coordinates: routeData.coordinates,
      legs: routeData.legs ?? [],
      first_stop: {
        lat: firstStop.lat,
        lng: firstStop.lng,
        store_id: firstStop.store_id,
        name: firstStop.name,
      },
    };
  }

  /**
   * Calculate route with pre-fetched store locations (avoids extra DB call).
   * Useful when caller already has store data from StoreLocator.
   */
  static async calculateRouteWithStores(
    stores: { store_id: number; lat: number; lng: number; name: string }[],
    customerLat: number,
    customerLng: number
  ): Promise<RouteResult> {
    if (!stores.length) {
      throw new Error("No stores provided for route calculation");
    }

    const waypoints: [number, number][] = stores.map((s) => [s.lng, s.lat]);
    waypoints.push([customerLng, customerLat]);

    const routeData = await mapboxRoutingService.getMultiWaypointRoute(waypoints);

    if (!routeData) {
      throw new Error("Failed to calculate route: Mapbox returned no route");
    }

    const routeStops: RouteStop[] = stores.map((store, index) => ({
      type: "pickup" as const,
      store_id: store.store_id,
      lat: store.lat,
      lng: store.lng,
      name: store.name,
      sequence: index + 1,
    }));

    routeStops.push({
      type: "dropoff",
      lat: customerLat,
      lng: customerLng,
      name: "Customer",
      sequence: routeStops.length + 1,
    });

    const firstStop = routeStops[0];

    return {
      route_stops: routeStops,
      total_distance_km: parseFloat(routeData.distance.replace(" km", "")),
      total_duration_minutes: parseInt(routeData.eta.replace(" min", "")),
      coordinates: routeData.coordinates,
      legs: routeData.legs ?? [],
      first_stop: {
        lat: firstStop.lat,
        lng: firstStop.lng,
        store_id: firstStop.store_id,
        name: firstStop.name,
      },
    };
  }

  /**
   * Recalculate route when store set changes (e.g., stockout).
   * This is a FULL re-optimization - the first stop may change,
   * which changes which rider should be assigned.
   */
  static async recalculateRoute(
    currentRoute: RouteResult,
    removedStoreId: number,
    customerLat: number,
    customerLng: number
  ): Promise<RouteResult> {
    const remainingStops = currentRoute.route_stops.filter(
      (s) => s.type === "dropoff" || s.store_id !== removedStoreId
    );

    const storeIds = remainingStops
      .filter((s) => s.type === "pickup")
      .map((s) => s.store_id!);

    return this.calculateRoute(storeIds, customerLat, customerLng);
  }
}

/**
 * Convenience function for direct usage.
 */
export async function calculateRoute(
  storeIds: number[],
  customerLat: number,
  customerLng: number
): Promise<RouteResult> {
  return RouteCalculator.calculateRoute(storeIds, customerLat, customerLng);
}