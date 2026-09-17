// Unified multi-store cart persisted to localStorage (guest) or Supabase (authenticated).
// Single cart keyed by customer/session — items carry store_id.
// Derives grouped-by-store view on demand via StoreLocator.

import { useCallback, useEffect, useState } from "react";
import { getStoreLocations } from "@/lib/storeLocator";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

export interface UnifiedCartLine {
  offer_id: number;
  item_name: string;
  unit_price: number;
  image_url?: string | null;
  quantity: number;
  item_type?: string | null;
  store_id: number;
  store_name?: string | null;
  sme_id?: number | null;
}

interface GroupedCart {
  store_id: number;
  store_name: string;
  lines: UnifiedCartLine[];
  subtotal: number;
  item_count: number;
}

const GUEST_CART_KEY = "hive.unified_cart.v1";
const GUEST_CART_VERSION = 1;

const readGuestCart = (): UnifiedCartLine[] => {
  try {
    const raw = localStorage.getItem(GUEST_CART_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    // Expect stored shape: { _version: number, lines: UnifiedCartLine[] }
    if (!parsed || typeof parsed !== "object") return [];
    // Validate version
    if (parsed._version !== GUEST_CART_VERSION) {
      return [];
    }
    if (!Array.isArray(parsed.lines)) return [];
    return parsed.lines;
  } catch {
    return [];
  }
};

const writeGuestCart = (lines: UnifiedCartLine[]) => {
  try {
    const payload = { _version: GUEST_CART_VERSION, lines };
    if (lines.length === 0) {
      localStorage.removeItem(GUEST_CART_KEY);
    } else {
      localStorage.setItem(GUEST_CART_KEY, JSON.stringify(payload));
    }
    // Cross-tab + same-tab subscribers
    window.dispatchEvent(new CustomEvent("hive-unified-cart-changed", { detail: {} }));
  } catch {
    /* ignore quota errors */
  }
};

export const useUnifiedCart = () => {
  const { user } = useAuth();
  const [lines, setLines] = useState<UnifiedCartLine[]>([]);
  const [grouped, setGrouped] = useState<GroupedCart[]>([]);
  const [isLoadingStores, setIsLoadingStores] = useState(false);

  // Hydrate + subscribe
  useEffect(() => {
    if (user?.id) {
      // Authenticated: load from Supabase (future enhancement)
      // For now, fall back to localStorage for simplicity
      setLines(readGuestCart());
    } else {
      setLines(readGuestCart());
    }

    const onChange = () => {
      if (user?.id) {
        // Authenticated: reload from Supabase
      } else {
        setLines(readGuestCart());
      }
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === GUEST_CART_KEY) {
        setLines(readGuestCart());
      }
    };
    window.addEventListener("hive-unified-cart-changed", onChange);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("hive-unified-cart-changed", onChange);
      window.removeEventListener("storage", onStorage);
    };
  }, [user?.id]);

  // Derive grouped-by-store view (with store names from StoreLocator)
  useEffect(() => {
    const deriveGrouped = async () => {
      if (!lines.length) {
        setGrouped([]);
        return;
      }

      // Get unique store IDs
      const storeIds = [...new Set(lines.map((l) => l.store_id))];
      setIsLoadingStores(true);

      try {
        const stores = await getStoreLocations(storeIds);
        const storeMap = new Map(stores.map((s) => [s.store_id, s]));

        // Group lines by store
        const groups = new Map<number, UnifiedCartLine[]>();
        for (const line of lines) {
          if (!groups.has(line.store_id)) {
            groups.set(line.store_id, []);
          }
          groups.get(line.store_id)!.push(line);
        }

        const groupedResult: GroupedCart[] = Array.from(groups.entries()).map(
          ([store_id, storeLines]) => {
            const store = storeMap.get(store_id);
            const subtotal = storeLines.reduce(
              (s, l) => s + l.unit_price * l.quantity,
              0
            );
            const item_count = storeLines.reduce((s, l) => s + l.quantity, 0);
            return {
              store_id,
              store_name: store?.name ?? `Store #${store_id}`,
              lines: storeLines,
              subtotal,
              item_count,
            };
          }
        );

        setGrouped(groupedResult);
      } catch (error) {
        console.error("[useUnifiedCart] Failed to load store names:", error);
        // Fallback: group without store names
        const groups = new Map<number, UnifiedCartLine[]>();
        for (const line of lines) {
          if (!groups.has(line.store_id)) {
            groups.set(line.store_id, []);
          }
          groups.get(line.store_id)!.push(line);
        }
        const groupedResult: GroupedCart[] = Array.from(groups.entries()).map(
          ([store_id, storeLines]) => ({
            store_id,
            store_name: `Store #${store_id}`,
            lines: storeLines,
            subtotal: storeLines.reduce((s, l) => s + l.unit_price * l.quantity, 0),
            item_count: storeLines.reduce((s, l) => s + l.quantity, 0),
          })
        );
        setGrouped(groupedResult);
      } finally {
        setIsLoadingStores(false);
      }
    };

    deriveGrouped();
  }, [lines, user?.id]);

  const addItem = useCallback(
    (line: Omit<UnifiedCartLine, "quantity"> & { quantity?: number }) => {
      const qty = Math.max(1, line.quantity ?? 1);
      const current = user?.id ? lines : readGuestCart(); // Use local state for sync
      const idx = current.findIndex((l) => l.offer_id === line.offer_id && l.store_id === line.store_id);
      let next: UnifiedCartLine[];
      if (idx >= 0) {
        next = current.map((l, i) =>
          i === idx ? { ...l, quantity: Math.min(99, l.quantity + qty) } : l
        );
      } else {
        next = [...current, { ...line, quantity: qty }];
      }
      setLines(next);
      writeGuestCart(next);
    },
    [lines, user?.id]
  );

  const setQuantity = useCallback(
    (offer_id: number, store_id: number, quantity: number) => {
      const current = user?.id ? lines : readGuestCart();
      const next = current
        .map((l) =>
          l.offer_id === offer_id && l.store_id === store_id
            ? { ...l, quantity: Math.max(0, Math.min(99, quantity)) }
            : l
        )
        .filter((l) => l.quantity > 0);
      setLines(next);
      writeGuestCart(next);
    },
    [lines, user?.id]
  );

  const removeItem = useCallback(
    (offer_id: number, store_id: number) => {
      const current = user?.id ? lines : readGuestCart();
      const next = current.filter(
        (l) => !(l.offer_id === offer_id && l.store_id === store_id)
      );
      setLines(next);
      writeGuestCart(next);
    },
    [lines, user?.id]
  );

  const clear = useCallback(() => {
    setLines([]);
    writeGuestCart([]);
  }, [user?.id]);

  const clearStore = useCallback(
    (store_id: number) => {
      const current = user?.id ? lines : readGuestCart();
      const next = current.filter((l) => l.store_id !== store_id);
      setLines(next);
      writeGuestCart(next);
    },
    [lines, user?.id]
  );

  const itemCount = lines.reduce((s, l) => s + l.quantity, 0);
  const subtotal = lines.reduce((s, l) => s + l.unit_price * l.quantity, 0);
  const storeCount = grouped.length;

  // For backward compatibility with components expecting per-store cart
  const getStoreCart = useCallback(
    (storeId: number) => {
      const storeLines = lines.filter((l) => l.store_id === storeId);
      const storeSubtotal = storeLines.reduce((s, l) => s + l.unit_price * l.quantity, 0);
      const storeItemCount = storeLines.reduce((s, l) => s + l.quantity, 0);
      return {
        lines: storeLines,
        subtotal: storeSubtotal,
        itemCount: storeItemCount,
      };
    },
    [lines]
  );

  return {
    // Unified cart (all stores)
    lines,
    grouped,
    addItem,
    setQuantity,
    removeItem,
    clear,
    clearStore,
    itemCount,
    subtotal,
    storeCount,
    isLoadingStores,
    // Backward compat
    getStoreCart,
  };
};