import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";

interface DashboardOrder {
  id: string;
  customer_name: string;
  total: number;
  status: string;
  created_at: string;
}

interface InventoryAlert {
  name: string;
  stock: number;
  product_type: string;
}

interface DashboardData {
  totalRevenue: number;
  totalOrders: number;
  activeCustomers: number;
  recentOrders: DashboardOrder[];
  inventoryAlerts: InventoryAlert[];
  loading: boolean;
}

export const useDashboardData = (): DashboardData => {
  const { profile, currentStore } = useAuth();
  const [data, setData] = useState<DashboardData>({
    totalRevenue: 0,
    totalOrders: 0,
    activeCustomers: 0,
    recentOrders: [],
    inventoryAlerts: [],
    loading: true,
  });

  useEffect(() => {
    if (!currentStore?.id) {
      setData((prev) => ({ ...prev, loading: false }));
      return;
    }

    const fetchData = async () => {
      try {
        const smeId = currentStore.id;

        // Fetch recent orders for this SME
        const { data: ordersData, error: ordersError } = await supabase
          .from("orders")
          .select("id, grand_total, customer_phone, status, created_at")
          .eq("sme_id", smeId)
          .order("created_at", { ascending: false })
          .limit(5);

        if (ordersError) {
          console.error("[useDashboardData] Recent orders fetch failed:", ordersError.message);
        }

        const orders = ordersData ?? [];

        // Fetch all orders for count and revenue
        const { data: allOrdersData, error: allOrdersError } = await supabase
          .from("orders")
          .select("id, grand_total")
          .eq("sme_id", smeId);

        if (allOrdersError) {
          console.error("[useDashboardData] All orders fetch failed:", allOrdersError.message);
        }

        const allOrders = allOrdersData ?? [];
        const totalRevenue = allOrders.reduce((sum, o) => sum + Number(o.grand_total || 0), 0);

        // Count unique active customers (by phone)
        const uniqueCustomers = new Set();
        orders.forEach((o: any) => {
          if (o.customer_phone) {
            uniqueCustomers.add(o.customer_phone);
          }
        });

        // Fetch low stock items from catalogue for this SME
        const { data: lowStockData, error: lowStockError } = await supabase
          .from("hive_catalogue")
          .select("product_name, stock_count, item_type")
          .eq("sme_id", smeId)
          .lte("stock_count", 5)
          .order("stock_count", { ascending: true })
          .limit(5);

        if (lowStockError) {
          console.error("[useDashboardData] Low stock fetch failed:", lowStockError.message);
        }

        const lowStock = lowStockData ?? [];

        setData({
          totalRevenue,
          totalOrders: allOrders.length,
          activeCustomers: uniqueCustomers.size,
          recentOrders: orders.map((o: any) => ({
            id: o.id || "N/A",
            customer_name: o.customer_phone || "Customer",
            total: Number(o.grand_total || 0),
            status: o.status || "Pending",
            created_at: o.created_at,
          })),
          inventoryAlerts: lowStock.map((p: any) => ({
            name: p.product_name || "Unknown",
            stock: p.stock_count || 0,
            product_type: p.item_type || "Product",
          })),
          loading: false,
        });
      } catch (error) {
        console.error("[useDashboardData] Unexpected error:", error);
        setData((prev) => ({ ...prev, loading: false }));
      }
    };

    fetchData();
  }, [currentStore?.id]);

  return data;
};
