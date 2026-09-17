// Admin Commission Dashboard
// Full commission tracking with ledger, summaries, and breakdowns

import { useState, useMemo } from "react";
import { motion } from "framer-motion";
import {
  DollarSign, TrendingUp, TrendingDown, Filter, Download,
  ChevronLeft, ChevronRight, Calendar, Warehouse, Truck,
  Search, Eye, MoreHorizontal,
} from "lucide-react";
import { format } from "date-fns";
import { useCommissionLedger, useCommissionSummary, useStoreCommissionBreakdown, useRiderCommissionBreakdown } from "@/hooks/useCommissionLedger";
import { formatCommission, getCommissionSourceLabel, getCommissionTypeLabel, getCommissionTypeColor } from "@/lib/commissionTypes";
import type { CommissionFilters, CommissionSource, CommissionType } from "@/lib/commissionTypes";
import Header from "@/components/Header";
import HoneycombBackground from "@/components/HoneycombBackground";

const CommissionDashboard = () => {
  const [activeTab, setActiveTab] = useState<"overview" | "ledger" | "stores" | "riders">("overview");
  const [dateRange, setDateRange] = useState<{ from: Date; to: Date }>({
    from: new Date(new Date().setDate(new Date().getDate() - 30)),
    to: new Date(),
  });
  const [ledgerFilters, setLedgerFilters] = useState<CommissionFilters>({});
  const [ledgerPage, setLedgerPage] = useState(1);

  // Format date for API
  const dateFrom = dateRange.from.toISOString().split("T")[0];
  const dateTo = dateRange.toISOString().split("T")[0];

  // Fetch data
  const { summary, isLoading: summaryLoading } = useCommissionSummary(dateFrom, dateTo);
  const { entries, isLoading: ledgerLoading, error: ledgerError, refetch, totalCount, setPage } = useCommissionLedger({
    ...ledgerFilters,
    dateFrom,
    dateTo,
  });
  const { breakdown: storeBreakdown, isLoading: storesLoading } = useStoreCommissionBreakdown(dateFrom, dateTo);
  const { breakdown: riderBreakdown, isLoading: ridersLoading } = useRiderCommissionBreakdown(dateFrom, dateTo);

  const totalPages = Math.ceil(totalCount / 50);

  const handlePageChange = (newPage: number) => {
    if (newPage >= 1 && newPage <= totalPages) {
      setLedgerPage(newPage);
      setPage(newPage);
    }
  };

  const handleExport = async () => {
    // TODO: Implement CSV export
    toast("Export functionality coming soon");
  };

  return (
    <div className="min-h-screen relative">
      <HoneycombBackground />
      <Header />

      <main className="relative z-10 pb-12">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="sticky top-0 z-20 bg-background/95 backdrop-blur-sm border-b border-border"
        >
          <div className="mx-auto max-w-7xl px-4 py-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-4">
              <div>
                <h1 className="font-display text-2xl font-bold text-foreground">Commission Dashboard</h1>
                <p className="text-sm text-muted-foreground">
                  Track platform commissions from store revenue and rider fees
                </p>
              </div>
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-secondary/50 border border-border">
                  <Calendar size={16} className="text-muted-foreground" />
                  <span className="text-sm text-foreground">
                    {format(dateRange.from, "MMM d")} - {format(dateRange.to, "MMM d, yyyy")}
                  </span>
                </div>
                <button className="btn-gold flex items-center gap-2 px-4 py-2.5" onClick={handleExport}>
                  <Download size={16} /> Export
                </button>
              </div>
            </div>

            {/* Tab Navigation */}
            <div className="flex gap-1 p-1 bg-secondary/50 rounded-xl">
              {([
                { id: "overview", label: "Overview", icon: TrendingUp },
                { id: "ledger", label: "Ledger", icon: DollarSign },
                { id: "stores", label: "By Store", icon: Warehouse },
                { id: "riders", label: "By Rider", icon: Truck },
              ] as const).map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium transition-all ${
                    activeTab === tab.id
                      ? "bg-primary text-primary-foreground shadow-md"
                      : "text-muted-foreground hover:text-foreground hover:bg-secondary/50"
                  }`}
                >
                  <tab.icon size={16} />
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </motion.div>

        <div className="mx-auto max-w-7xl px-4 py-6">
          {/* Overview Tab */}
          {activeTab === "overview" && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-6"
            >
              {/* Summary Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <SummaryCard
                  title="Total Commission"
                  value={summary ? formatCommission(summary.total_commission) : "—"}
                  icon={<DollarSign size={24} />}
                  color="primary"
                  trend={summary ? `+${summary.entry_count} entries` : undefined}
                />
                <SummaryCard
                  title="Store Revenue (2%)"
                  value={summary ? formatCommission(summary.total_store_commission) : "—"}
                  icon={<Warehouse size={24} />}
                  color="green"
                />
                <SummaryCard
                  title="Rider Fees (2%)"
                  value={summary ? formatCommission(summary.total_rider_commission) : "—"}
                  icon={<Truck size={24} />}
                  color="blue"
                />
                <SummaryCard
                  title="Total Entries"
                  value={summary ? summary.entry_count.toLocaleString() : "—"}
                  icon={<TrendingUp size={24} />}
                  color="amber"
                />
              </div>

              {/* Quick Stats */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.1 }}
                  className="rounded-2xl border border-border p-6"
                >
                  <h3 className="font-semibold text-foreground mb-4 flex items-center gap-2">
                    <Warehouse size={20} /> Top Stores by Commission
                  </h3>
                  {storesLoading ? (
                    <div className="space-y-3">
                      {[1, 2, 3].map((i) => (
                        <div key={i} className="h-12 bg-secondary/50 rounded-lg animate-pulse" />
                      ))}
                    </div>
                  ) : storeBreakdown.length === 0 ? (
                    <p className="text-muted-foreground text-center py-8">No store data for this period</p>
                  ) : (
                    <div className="space-y-3">
                      {storeBreakdown.slice(0, 5).map((store, index) => (
                        <div key={store.store_id} className="flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center text-primary text-sm font-bold">
                              {index + 1}
                            </div>
                            <div>
                              <p className="font-medium text-foreground truncate max-w-[200px]">{store.store_name}</p>
                              <p className="text-xs text-muted-foreground">{store.order_count} orders • ZMW {store.total_revenue.toLocaleString()}</p>
                            </div>
                          </div>
                          <div className="text-right">
                            <p className="font-semibold text-primary">{formatCommission(store.commission_amount)}</p>
                            <p className="text-xs text-muted-foreground">{store.commission_rate * 100}% rate</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </motion.div>

                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.2 }}
                  className="rounded-2xl border border-border p-6"
                >
                  <h3 className="font-semibold text-foreground mb-4 flex items-center gap-2">
                    <Truck size={20} /> Top Riders by Commission
                  </h3>
                  {ridersLoading ? (
                    <div className="space-y-3">
                      {[1, 2, 3].map((i) => (
                        <div key={i} className="h-12 bg-secondary/50 rounded-lg animate-pulse" />
                      ))}
                    </div>
                  ) : riderBreakdown.length === 0 ? (
                    <p className="text-muted-foreground text-center py-8">No rider data for this period</p>
                  ) : (
                    <div className="space-y-3">
                      {riderBreakdown.slice(0, 5).map((rider, index) => (
                        <div key={rider.rider_id} className="flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 text-sm font-bold">
                              {index + 1}
                            </div>
                            <div>
                              <p className="font-medium text-foreground truncate max-w-[200px]">{rider.rider_name}</p>
                              <p className="text-xs text-muted-foreground">{rider.delivery_count} deliveries • ZMW {rider.total_delivery_fees.toLocaleString()}</p>
                            </div>
                          </div>
                          <div className="text-right">
                            <p className="font-semibold text-blue-600">{formatCommission(rider.commission_amount)}</p>
                            <p className="text-xs text-muted-foreground">{rider.commission_rate * 100}% rate</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </motion.div>
              </div>
            </motion.div>
          )}

          {/* Ledger Tab */}
          {activeTab === "ledger" && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-6"
            >
              {/* Filters */}
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-2xl border border-border p-4 space-y-4"
              >
                <div className="flex flex-col sm:flex-row gap-4">
                  <div className="flex-1 relative">
                    <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                    <input
                      type="text"
                      placeholder="Search by Order ID..."
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-secondary/50 border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                      onChange={(e) => {
                        const val = e.target.value;
                        setLedgerFilters((prev) => ({ ...prev, orderId: val ? parseInt(val) : undefined }));
                        setLedgerPage(1);
                      }}
                    />
                  </div>
                  <select
                    value={ledgerFilters.source ?? ""}
                    onChange={(e) => {
                      setLedgerFilters((prev) => ({ ...prev, source: e.target.value as CommissionSource || undefined }));
                      setLedgerPage(1);
                    }}
                    className="px-4 py-2.5 rounded-xl bg-secondary/50 border border-border text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                  >
                    <option value="">All Sources</option>
                    <option value="store_revenue">Store Revenue</option>
                    <option value="rider_fee">Rider Fee</option>
                  </select>
                  <select
                    value={ledgerFilters.type ?? ""}
                    onChange={(e) => {
                      setLedgerFilters((prev) => ({ ...prev, type: e.target.value as CommissionType || undefined }));
                      setLedgerPage(1);
                    }}
                    className="px-4 py-2.5 rounded-xl bg-secondary/50 border border-border text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                  >
                    <option value="">All Types</option>
                    <option value="commission">Commission</option>
                    <option value="adjustment">Adjustment</option>
                  </select>
                  <button
                    onClick={() => {
                      setLedgerFilters({});
                      setLedgerPage(1);
                    }}
                    className="px-4 py-2.5 rounded-xl border border-border text-foreground hover:bg-secondary"
                  >
                    <Filter size={16} className="mr-2" /> Clear Filters
                  </button>
                </div>
              </motion.div>

              {/* Ledger Table */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-2xl border border-border overflow-hidden"
              >
                {ledgerLoading && entries.length === 0 ? (
                  <div className="h-64 flex items-center justify-center">
                    <div className="animate-spin rounded-full h-8 w-8 border-4 border-primary border-t-transparent" />
                  </div>
                ) : ledgerError ? (
                  <div className="p-8 text-center text-destructive">
                    Error: {ledgerError}
                    <button onClick={refetch} className="ml-4 btn-gold">Retry</button>
                  </div>
                ) : entries.length === 0 ? (
                  <div className="p-12 text-center text-muted-foreground">
                    <DollarSign size={48} className="mx-auto mb-4 opacity-30" />
                    <p className="text-lg font-semibold mb-2">No commission entries found</p>
                    <p className="text-sm">Try adjusting your filters or date range</p>
                  </div>
                ) : (
                  <>
                    <div className="overflow-x-auto">
                      <table className="w-full">
                        <thead className="bg-secondary/50">
                          <tr className="text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                            <th className="p-4">Date</th>
                            <th className="p-4">Order</th>
                            <th className="p-4">Source</th>
                            <th className="p-4">Type</th>
                            <th className="p-4 text-right">Amount</th>
                            <th className="p-4">Store / Rider</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {entries.map((entry) => (
                            <tr key={entry.id} className="hover:bg-secondary/30 transition-colors">
                              <td className="p-4 text-sm text-muted-foreground">
                                {format(new Date(entry.created_at), "MMM d, yyyy HH:mm")}
                              </td>
                              <td className="p-4">
                                <span className="font-mono text-sm text-foreground">#{entry.order_id}</span>
                                {entry.order && (
                                  <span className="ml-2 text-xs text-muted-foreground">
                                    {entry.order.customer_name}
                                  </span>
                                )}
                              </td>
                              <td className="p-4">
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium bg-primary/10 text-primary">
                                  {getCommissionSourceLabel(entry.source)}
                                </span>
                              </td>
                              <td className="p-4">
                                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium ${getCommissionTypeColor(entry.type)}`}>
                                  {getCommissionTypeLabel(entry.type)}
                                </span>
                              </td>
                              <td className="p-4 text-right font-mono font-medium text-foreground">
                                {formatCommission(entry.amount)}
                              </td>
                              <td className="p-4 text-sm text-muted-foreground">
                                {entry.sub_order ? (
                                  <span>{entry.sub_order.store_name}</span>
                                ) : entry.order ? (
                                  <span>Rider: {entry.order.customer_name}</span>
                                ) : (
                                  <span>—</span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* Pagination */}
                    {totalPages > 1 && (
                      <div className="p-4 border-t border-border flex items-center justify-between">
                        <p className="text-sm text-muted-foreground">
                          Page {ledgerPage} of {totalPages} • {totalCount} total entries
                        </p>
                        <div className="flex gap-2">
                          <button
                            onClick={() => handlePageChange(ledgerPage - 1)}
                            disabled={ledgerPage <= 1}
                            className="p-2 rounded-lg border border-border disabled:opacity-40 disabled:cursor-not-allowed hover:bg-secondary"
                          >
                            <ChevronLeft size={16} />
                          </button>
                          <button
                            onClick={() => handlePageChange(ledgerPage + 1)}
                            disabled={ledgerPage >= totalPages}
                            className="p-2 rounded-lg border border-border disabled:opacity-40 disabled:cursor-not-allowed hover:bg-secondary"
                          >
                            <ChevronRight size={16} />
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </motion.div>
            </motion.div>
          )}

          {/* Stores Tab */}
          {activeTab === "stores" && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-6"
            >
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-2xl border border-border overflow-hidden"
              >
                {storesLoading ? (
                  <div className="h-64 flex items-center justify-center">
                    <div className="animate-spin rounded-full h-8 w-8 border-4 border-primary border-t-transparent" />
                  </div>
                ) : storeBreakdown.length === 0 ? (
                  <div className="p-12 text-center text-muted-foreground">
                    <Warehouse size={48} className="mx-auto mb-4 opacity-30" />
                    <p className="text-lg font-semibold mb-2">No store data</p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead className="bg-secondary/50">
                        <tr className="text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          <th className="p-4">Store</th>
                          <th className="p-4 text-right">Orders</th>
                          <th className="p-4 text-right">Revenue</th>
                          <th className="p-4 text-right">Rate</th>
                          <th className="p-4 text-right">Commission</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {storeBreakdown.map((store) => (
                          <tr key={store.store_id} className="hover:bg-secondary/30">
                            <td className="p-4 font-medium">{store.store_name}</td>
                            <td className="p-4 text-right">{store.order_count}</td>
                            <td className="p-4 text-right">ZMW {store.total_revenue.toLocaleString()}</td>
                            <td className="p-4 text-right">{(store.commission_rate * 100).toFixed(0)}%</td>
                            <td className="p-4 text-right font-semibold text-primary">
                              {formatCommission(store.commission_amount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </motion.div>
            </motion.div>
          )}

          {/* Riders Tab */}
          {activeTab === "riders" && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-6"
            >
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-2xl border border-border overflow-hidden"
              >
                {ridersLoading ? (
                  <div className="h-64 flex items-center justify-center">
                    <div className="animate-spin rounded-full h-8 w-8 border-4 border-primary border-t-transparent" />
                  </div>
                ) : riderBreakdown.length === 0 ? (
                  <div className="p-12 text-center text-muted-foreground">
                    <Truck size={48} className="mx-auto mb-4 opacity-30" />
                    <p className="text-lg font-semibold mb-2">No rider data</p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead className="bg-secondary/50">
                        <tr className="text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          <th className="p-4">Rider</th>
                          <th className="p-4 text-right">Deliveries</th>
                          <th className="p-4 text-right">Total Fees</th>
                          <th className="p-4 text-right">Rate</th>
                          <th className="p-4 text-right">Commission</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {riderBreakdown.map((rider) => (
                          <tr key={rider.rider_id} className="hover:bg-secondary/30">
                            <td className="p-4 font-medium">{rider.rider_name}</td>
                            <td className="p-4 text-right">{rider.delivery_count}</td>
                            <td className="p-4 text-right">ZMW {rider.total_delivery_fees.toLocaleString()}</td>
                            <td className="p-4 text-right">{(rider.commission_rate * 100).toFixed(0)}%</td>
                            <td className="p-4 text-right font-semibold text-blue-600">
                              {formatCommission(rider.commission_amount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </motion.div>
            </motion.div>
          )}
        </div>
      </main>
    </div>
  );
};

// Summary Card Component
interface SummaryCardProps {
  title: string;
  value: string;
  icon: React.ReactNode;
  color: "primary" | "green" | "blue" | "amber";
  trend?: string;
}

const SummaryCard = ({ title, value, icon, color, trend }: SummaryCardProps) => {
  const colorClasses = {
    primary: "bg-primary/10 text-primary",
    green: "bg-green-100 text-green-600",
    blue: "bg-blue-100 text-blue-600",
    amber: "bg-amber-100 text-amber-600",
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-2xl border border-border p-6"
    >
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm font-medium text-muted-foreground mb-1">{title}</p>
          <p className="font-display text-3xl font-bold text-foreground">{value}</p>
          {trend && (
            <p className="text-xs text-green-600 mt-1 flex items-center gap-1">
              <TrendingUp size={10} /> {trend}
            </p>
          )}
        </div>
        <div className={`p-3 rounded-xl ${colorClasses[color]}`}>
          {icon}
        </div>
      </div>
    </motion.div>
  );
};

// Toast placeholder
const toast = (message: string) => {
  console.log("Toast:", message);
};

export default CommissionDashboard;