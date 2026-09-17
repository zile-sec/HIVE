import type { RouteResult } from "./routeCalculator";

export interface PricingConfig {
  base_fee: number;
  per_store_fee: number;
  per_km_fee: number;
  per_minute_fee: number;
  minimum_fee: number;
  maximum_fee: number;
}

export interface DeliveryFeeBreakdown {
  base_fee: number;
  store_fees: number;
  distance_fees: number;
  time_fees: number;
  subtotal: number;
  minimum_applied: boolean;
  maximum_applied: boolean;
  final_fee: number;
}

/**
 * Pricing Engine - Single Delivery Fee Calculation
 * 
 * Produces ONE delivery fee for the entire multi-stop trip.
 * Customer sees "Delivery: ZMW X" - never per-store fees.
 * 
 * Rider payout and platform commission are both derived from this single fee.
 */
export class PricingEngine {
  private config: PricingConfig;

  constructor(config?: Partial<PricingConfig>) {
    this.config = {
      base_fee: 15.00,        // Base delivery fee (ZMW)
      per_store_fee: 5.00,    // Additional fee per store pickup
      per_km_fee: 2.00,       // Fee per km of route distance
      per_minute_fee: 0.50,   // Fee per minute of route duration
      minimum_fee: 10.00,     // Floor
      maximum_fee: 150.00,    // Ceiling
      ...config,
    };
  }

  /**
   * Calculate delivery fee from route result.
   * Single fee covers the entire multi-stop trip.
   */
  calculateDeliveryFee(route: RouteResult): DeliveryFeeBreakdown {
    const { total_distance_km, total_duration_minutes, route_stops } = route;

    const storeCount = route_stops.filter((s) => s.type === "pickup").length;

    const base_fee = this.config.base_fee;
    const store_fees = storeCount * this.config.per_store_fee;
    const distance_fees = total_distance_km * this.config.per_km_fee;
    const time_fees = total_duration_minutes * this.config.per_minute_fee;

    let subtotal = base_fee + store_fees + distance_fees + time_fees;

    const minimum_applied = subtotal < this.config.minimum_fee;
    if (minimum_applied) {
      subtotal = this.config.minimum_fee;
    }

    const maximum_applied = subtotal > this.config.maximum_fee;
    if (maximum_applied) {
      subtotal = this.config.maximum_fee;
    }

    return {
      base_fee,
      store_fees,
      distance_fees,
      time_fees,
      subtotal: base_fee + store_fees + distance_fees + time_fees,
      minimum_applied,
      maximum_applied,
      final_fee: subtotal,
    };
  }

  /**
   * Get just the final fee amount (for simple usage).
   */
  getDeliveryFee(route: RouteResult): number {
    return this.calculateDeliveryFee(route).final_fee;
  }

  /**
   * Update pricing configuration (e.g., for surge pricing, promotions).
   */
  updateConfig(newConfig: Partial<PricingConfig>): void {
    this.config = { ...this.config, ...newConfig };
  }

  /**
   * Get current configuration.
   */
  getConfig(): PricingConfig {
    return { ...this.config };
  }
}

/**
 * Default pricing engine instance with standard Hive rates.
 * Can be imported directly for simple usage.
 */
export const pricingEngine = new PricingEngine();

/**
 * Convenience function for one-off calculations.
 */
export function calculateDeliveryFee(route: RouteResult, config?: Partial<PricingConfig>): number {
  const engine = config ? new PricingEngine(config) : pricingEngine;
  return engine.getDeliveryFee(route);
}

/**
 * Calculate delivery fee from raw route metrics (without full RouteResult).
 * Useful for quick estimates or when full route object isn't available.
 */
export function calculateDeliveryFeeFromMetrics(
  distanceKm: number,
  durationMinutes: number,
  storeCount: number,
  config?: Partial<PricingConfig>
): number {
  const engine = config ? new PricingEngine(config) : pricingEngine;
  const mockRoute: RouteResult = {
    route_stops: Array.from({ length: storeCount }, (_, i) => ({
      type: "pickup" as const,
      store_id: i + 1,
      lat: 0,
      lng: 0,
      name: `Store ${i + 1}`,
      sequence: i + 1,
    })),
    total_distance_km: distanceKm,
    total_duration_minutes: durationMinutes,
    coordinates: [],
    legs: [],
    first_stop: { lat: 0, lng: 0, name: "Store 1" },
  };
  return engine.getDeliveryFee(mockRoute);
}

/**
 * Predefined pricing tiers for different service levels.
 */
export const PRICING_TIERS = {
  standard: new PricingEngine({
    base_fee: 15.00,
    per_store_fee: 5.00,
    per_km_fee: 2.00,
    per_minute_fee: 0.50,
    minimum_fee: 10.00,
    maximum_fee: 150.00,
  }),
  express: new PricingEngine({
    base_fee: 25.00,
    per_store_fee: 8.00,
    per_km_fee: 3.00,
    per_minute_fee: 0.80,
    minimum_fee: 20.00,
    maximum_fee: 250.00,
  }),
  economy: new PricingEngine({
    base_fee: 10.00,
    per_store_fee: 3.00,
    per_km_fee: 1.50,
    per_minute_fee: 0.30,
    minimum_fee: 8.00,
    maximum_fee: 100.00,
  }),
} as const;

export type PricingTier = keyof typeof PRICING_TIERS;