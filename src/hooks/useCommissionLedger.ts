// Commission Ledger hooks - for fetching and managing commission data

import { useCallback, useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { 
  CommissionLedgerEntry, 
  CommissionSummary, 
  StoreCommissionBreakdown,
  RiderCommissionBreakdown,
  CommissionSource,
  CommissionType 
} from "@/lib/commissionTypes";

interface UseCommissionLedgerResult {
  entries: CommissionLedgerEntry[];
  isLoading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
  // Pagination
  page: number;
  pageSize: number;
  totalCount: number;
  setPage: (page: number) => void;
  // Filters
  filters: CommissionFilters;
  setFilters: (filters: Partial<CommissionFilters>) => void;
}

interface CommissionFilters {
  source?: CommissionSource;
  type?: CommissionType;
  orderId?: number;
  dateFrom?: string;
  dateTo?: string;
  storeId?: number;
  riderId?: string;
}

const DEFAULT_PAGE_SIZE = 50;

export function useCommissionLedger(initialFilters: CommissionFilters = {}): UseCommissionLedgerResult {
  const [entries, setEntries] = useState<CommissionLedgerEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(DEFAULT_PAGE_SIZE);
  const [totalCount, setTotalCount] = useState(0);
  const [filters, setFilters] = useState<CommissionFilters>(initialFilters);

  const fetchEntries = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      let query = supabase
        .from("commission_ledger")
        .select(`
          *,
          orders!commission_ledger_order_id_fkey (
            id,
            grand_total,
            delivery_fee,
            customer_name,
            status,
            created_at
          ),
          sub_orders!inner (
            id,
            store_id,
            subtotal,
            stores:sme_stores!sub_orders_store_id_fkey (brand_name)
          )
        `, { count: "exact" })
        .order("created_at", { ascending: false })
        .range((page - 1) * pageSize, page * pageSize - 1);

      // Apply filters
      if (filters.source) {
        query = query.eq("source", filters.source);
      }
      if (filters.type) {
        query = query.eq("type", filters.type);
      }
      if (filters.orderId) {
        query = query.eq("order_id", filters.orderId);
      }
      if (filters.dateFrom) {
        query = query.gte("created_at", filters.dateFrom);
      }
      if (filters.dateTo) {
        query = query.lte("created_at", filters.dateTo);
      }

      const { data, error: queryError, count } = await query;

      if (queryError) {
        throw queryError;
      }

      // Transform data to include joined fields
      const transformed: CommissionLedgerEntry[] = (data ?? []).map((entry) => ({
        ...entry,
        order: entry.orders,
        sub_order: entry.sub_orders?.[0] ? {
          id: entry.sub_orders[0].id,
          store_id: entry.sub_orders[0].store_id,
          subtotal: entry.sub_orders[0].subtotal,
          store_name: (entry.sub_orders[0] as { stores?: { brand_name?: string } }).stores?.brand_name ?? `Store #${entry.sub_orders[0].store_id}`,
        } : undefined,
      }));

      setEntries(transformed);
      setTotalCount(count ?? 0);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to load commission ledger";
      setError(msg);
      console.error("[useCommissionLedger] Error:", err);
    } finally {
      setIsLoading(false);
    }
  }, [page, pageSize, filters]);

  useEffect(() => {
    fetchEntries();
  }, [fetchEntries]);

  const refetch = useCallback(async () => {
    await fetchEntries();
  }, [fetchEntries]);

  return {
    entries,
    isLoading,
    error,
    refetch,
    page,
    pageSize,
    totalCount,
    setPage,
    filters,
    setFilters: (newFilters) => setFilters((prev) => ({ ...prev, ...newFilters })),
  };
}

/**
 * Hook for getting commission summary stats
 */
export function useCommissionSummary(
  dateFrom?: string,
  dateTo?: string
): { summary: CommissionSummary | null; isLoading: boolean; error: string | null } {
  const [summary, setSummary] = useState<CommissionSummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchSummary = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      let query = supabase
        .from("commission_ledger")
        .select("source, amount, type, created_at")
        .eq("type", "commission");

      if (dateFrom) {
        query = query.gte("created_at", dateFrom);
      }
      if (dateTo) {
        query = query.lte("created_at", dateTo);
      }

      const { data, error: queryError } = await query;

      if (queryError) {
        throw queryError;
      }

      const entries = data ?? [];
      const storeEntries = entries.filter((e) => e.source === "store_revenue");
      const riderEntries = entries.filter((e) => e.source === "rider_fee");

      const totalStore = storeEntries.reduce((sum, e) => sum + Number(e.amount), 0);
      const totalRider = riderEntries.reduce((sum, e) => sum + Number(e.amount), 0);

      setSummary({
        total_store_commission: totalStore,
        total_rider_commission: totalRider,
        total_commission: totalStore + totalRider,
        entry_count: entries.length,
        period_start: dateFrom ?? entries[entries.length - 1]?.created_at ?? new Date().toISOString(),
        period_end: dateTo ?? entries[0]?.created_at ?? new Date().toISOString(),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to load commission summary";
      setError(msg);
      console.error("[useCommissionSummary] Error:", err);
    } finally {
      setIsLoading(false);
    }
  }, [dateFrom, dateTo]);

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

  return { summary, isLoading, error };
}

/**
 * Hook for store commission breakdown
 */
export function useStoreCommissionBreakdown(
  dateFrom?: string,
  dateTo?: string
): { breakdown: StoreCommissionBreakdown[]; isLoading: boolean; error: string | null } {
  const [breakdown, setBreakdown] = useState<StoreCommissionBreakdown[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchBreakdown = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      // Get sub-orders with store info and commission ledger entries
      let query = supabase
        .from("sub_orders")
        .select(`
          id,
          store_id,
          subtotal,
          order_id,
          orders!sub_orders_order_id_fkey (
            id,
            created_at,
            status
          ),
          sme_stores!sub_orders_store_id_fkey (
            id,
            brand_name
          ),
          commission_ledger!commission_ledger_order_id_fkey (
            amount,
            source,
            type
          )
        `)
        .eq("commission_ledger.type", "commission")
        .eq("commission_ledger.source", "store_revenue");

      if (dateFrom) {
        query = query.gte("orders.created_at", dateFrom);
      }
      if (dateTo) {
        query = query.lte("orders.created_at", dateTo);
      }

      const { data, error: queryError } = await query;

      if (queryError) {
        throw queryError;
      }

      // Aggregate by store
      const storeMap = new Map<number, StoreCommissionBreakdown>();

      (data ?? []).forEach((entry: { store_id: number; subtotal: number; sme_stores?: { brand_name?: string }; commission_ledger?: { amount: number }[] }) => {
        const storeId = entry.store_id;
        const storeName = entry.sme_stores?.brand_name ?? `Store #${storeId}`;
        const subtotal = Number(entry.subtotal);
        const commission = entry.commission_ledger?.[0]?.amount ? Number(entry.commission_ledger[0].amount) : 0;

        if (!storeMap.has(storeId)) {
          storeMap.set(storeId, {
            store_id: storeId,
            store_name: storeName,
            order_count: 0,
            total_revenue: 0,
            commission_rate: 0.02,
            commission_amount: 0,
          });
        }

        const store = storeMap.get(storeId)!;
        store.order_count += 1;
        store.total_revenue += subtotal;
        store.commission_amount += commission;
      });

      setBreakdown(Array.from(storeMap.values()).sort((a, b) => b.commission_amount - a.commission_amount));
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to load store commission breakdown";
      setError(msg);
      console.error("[useStoreCommissionBreakdown] Error:", err);
    } finally {
      setIsLoading(false);
    }
  }, [dateFrom, dateTo]);

  useEffect(() => {
    fetchBreakdown();
  }, [fetchBreakdown]);

  return { breakdown, isLoading, error };
}

/**
 * Hook for rider commission breakdown
 */
export function useRiderCommissionBreakdown(
  dateFrom?: string,
  dateTo?: string
): { breakdown: RiderCommissionBreakdown[]; isLoading: boolean; error: string | null } {
  const [breakdown, setBreakdown] = useState<RiderCommissionBreakdown[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchBreakdown = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      let query = supabase
        .from("deliveries")
        .select(`
          id,
          rider_id,
          orders!deliveries_order_id_fkey (
            id,
            delivery_fee,
            created_at,
            status
          ),
          actors!deliveries_rider_id_fkey (
            id,
            display_name
          ),
          commission_ledger!commission_ledger_order_id_fkey (
            amount,
            source,
            type
          )
        `)
        .eq("commission_ledger.type", "commission")
        .eq("commission_ledger.source", "rider_fee")
        .not("rider_id", "is", null);

      if (dateFrom) {
        query = query.gte("orders.created_at", dateFrom);
      }
      if (dateTo) {
        query = query.lte("orders.created_at", dateTo);
      }

      const { data, error: queryError } = await query;

      if (queryError) {
        throw queryError;
      }

      // Aggregate by rider
      const riderMap = new Map<string, RiderCommissionBreakdown>();

      (data ?? []).forEach((entry: { rider_id: string; actors?: { display_name?: string }; orders?: { delivery_fee: number }; commission_ledger?: { amount: number }[] }) => {
        const riderId = entry.rider_id;
        const riderName = entry.actors?.display_name ?? `Rider ${riderId.slice(0, 8)}`;
        const deliveryFee = Number(entry.orders?.delivery_fee ?? 0);
        const commission = entry.commission_ledger?.[0]?.amount ? Number(entry.commission_ledger[0].amount) : 0;

        if (!riderMap.has(riderId)) {
          riderMap.set(riderId, {
            rider_id: riderId,
            rider_name: riderName,
            delivery_count: 0,
            total_delivery_fees: 0,
            commission_rate: 0.02,
            commission_amount: 0,
          });
        }

        const rider = riderMap.get(riderId)!;
        rider.delivery_count += 1;
        rider.total_delivery_fees += deliveryFee;
        rider.commission_amount += commission;
      });

      setBreakdown(Array.from(riderMap.values()).sort((a, b) => b.commission_amount - a.commission_amount));
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to load rider commission breakdown";
      setError(msg);
      console.error("[useRiderCommissionBreakdown] Error:", err);
    } finally {
      setIsLoading(false);
    }
  }, [dateFrom, dateTo]);

  useEffect(() => {
    fetchBreakdown();
  }, [fetchBreakdown]);

  return { breakdown, isLoading, error };
}