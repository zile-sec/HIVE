// Commission Ledger types and utilities

export type CommissionSource = 'store_revenue' | 'rider_fee';
export type CommissionType = 'commission' | 'adjustment';

export interface CommissionLedgerEntry {
  id: string;
  order_id: number;
  source: CommissionSource;
  amount: number;
  type: CommissionType;
  reference_id: string | null; // for linking adjustment to original entry
  metadata: Record<string, unknown>;
  created_at: string;
  // Joined fields
  order?: {
    id: number;
    grand_total: number;
    delivery_fee: number;
    customer_name: string;
    status: string;
    created_at: string;
  };
  sub_order?: {
    id: number;
    store_id: number;
    subtotal: number;
    store_name: string;
  };
}

export interface CommissionSummary {
  total_store_commission: number;
  total_rider_commission: number;
  total_commission: number;
  entry_count: number;
  period_start: string;
  period_end: string;
}

export interface StoreCommissionBreakdown {
  store_id: number;
  store_name: string;
  order_count: number;
  total_revenue: number;
  commission_rate: number; // 0.02 = 2%
  commission_amount: number;
}

export interface RiderCommissionBreakdown {
  rider_id: string;
  rider_name: string;
  delivery_count: number;
  total_delivery_fees: number;
  commission_rate: number; // 0.02 = 2%
  commission_amount: number;
}

// Commission constants
export const COMMISSION_RATES = {
  STORE_REVENUE: 0.02, // 2% of store's order revenue
  RIDER_FEE: 0.02,     // 2% of delivery fee
} as const;

export const COMMISSION_SOURCE_LABELS: Record<CommissionSource, string> = {
  store_revenue: 'Store Revenue (2%)',
  rider_fee: 'Rider Fee (2%)',
};

export const COMMISSION_TYPE_LABELS: Record<CommissionType, string> = {
  commission: 'Commission',
  adjustment: 'Adjustment',
};

export const COMMISSION_TYPE_COLORS: Record<CommissionType, string> = {
  commission: 'text-green-600 bg-green-50',
  adjustment: 'text-amber-600 bg-amber-50',
};

/**
 * Calculate store commission from sub-order subtotal
 */
export function calculateStoreCommission(subtotal: number): number {
  return subtotal * COMMISSION_RATES.STORE_REVENUE;
}

/**
 * Calculate rider commission from delivery fee
 */
export function calculateRiderCommission(deliveryFee: number): number {
  return deliveryFee * COMMISSION_RATES.RIDER_FEE;
}

/**
 * Calculate total commission for an order
 */
export function calculateOrderCommission(
  subOrderSubtotals: number[],
  deliveryFee: number
): { store: number; rider: number; total: number } {
  const store = subOrderSubtotals.reduce((sum, s) => sum + calculateStoreCommission(s), 0);
  const rider = calculateRiderCommission(deliveryFee);
  return { store, rider, total: store + rider };
}

/**
 * Format commission amount for display
 */
export function formatCommission(amount: number): string {
  return `ZMW ${amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/**
 * Get commission source label
 */
export function getCommissionSourceLabel(source: CommissionSource): string {
  return COMMISSION_SOURCE_LABELS[source] ?? source;
}

/**
 * Get commission type label
 */
export function getCommissionTypeLabel(type: CommissionType): string {
  return COMMISSION_TYPE_LABELS[type] ?? type;
}

/**
 * Get commission type color class
 */
export function getCommissionTypeColor(type: CommissionType): string {
  return COMMISSION_TYPE_COLORS[type] ?? 'text-gray-600 bg-gray-50';
}