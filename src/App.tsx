import React, { useEffect } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes, useLocation } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/hooks/useAuth";
import ProtectedRoute from "@/components/ProtectedRoute";
import RoleVerificationWrapper from "@/components/RoleVerificationWrapper";
import { setupGlobalErrorHandlers } from "@/lib/globalErrorHandler";
import { logSupabaseHealth } from "@/lib/supabaseHealthCheck";
import { printSystemStatus } from "@/lib/systemStatusCheck";
import { useGlobalMessageListener } from "@/hooks/useGlobalMessageListener";
import Index from "./pages/Index.tsx";
import RetailerStudioDashboard from "./pages/RetailerStudioDashboard.tsx";
import RechargeStore from "./pages/RechargeStore.tsx";
import Login from "./pages/Login.tsx";
import ResetPassword from "./pages/ResetPassword.tsx";
import Signup from "./pages/Signup.tsx";
import Warehouse from "./pages/Warehouse.tsx";
import GigRadar from "./pages/GigRadar.tsx";
import CustomerDashboard from "./pages/CustomerDashboard.tsx";
import CustomerDashboardLayout from "./components/CustomerDashboardLayout.tsx";
import CategoryPage from "./pages/CategoryPage.tsx";
import StorePage from "./pages/StorePage_v2.tsx";
import AllReviewsPage from "./pages/AllReviewsPage.tsx";
import PulsePublic from "./pages/PulsePublic.tsx";
import NotFound from "./pages/NotFound.tsx";
import CreatorStudio from "./pages/studio/CreatorStudio.tsx";
import Products from "./pages/studio/Products.tsx";
import Services from "./pages/studio/Services.tsx";
import Orders from "./pages/studio/Orders.tsx";
import PulseCredits from "./pages/studio/PulseCredits.tsx";
import WholesaleBountyHub from "./pages/studio/WholesaleBountyHub.tsx";
import StorefrontBuilder from "./pages/studio/StorefrontBuilder.tsx";
import KantembaLedger from "./pages/studio/KantembaLedger.tsx";
import MarketingPromos from "./pages/studio/MarketingPromos.tsx";
import GrowthIncentives from "./pages/studio/GrowthIncentives.tsx";
import AnalyticsCustomers from "./pages/studio/AnalyticsCustomers.tsx";
import HiveEscrowWallet from "./pages/studio/HiveEscrowWallet.tsx";
import RiderWallet from "./pages/gig/RiderWallet.tsx";
import RiderDashboard from "./pages/gig/RiderDashboard.tsx";
import Messages from "./pages/Messages.tsx";
import HiveLink from "./pages/HiveLink.tsx";
import OrderTracking from "./pages/OrderTracking.tsx";
import GuestOrderLedger from "./pages/customer/GuestOrderLedger.tsx";
import TrackOrder from "./pages/TrackOrder.tsx";
import CommissionDashboard from "./pages/admin/CommissionDashboard.tsx";
const queryClient = new QueryClient();

const AppContent = () => {
  const location = useLocation();
  const hideBot = location.pathname === "/gig-radar";
  useGlobalMessageListener();

  return (
    <>
      <Routes>
        {/* Public */}
        <Route path="/" element={<Index />} />
        <Route path="/login" element={<Login />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/signup" element={<Signup />} />
        <Route path="/store/:storeKey" element={<StorePage />} />
        <Route path="/store/:storeKey/reviews" element={<AllReviewsPage />} />
        <Route path="/category/:name" element={<CategoryPage />} />
        <Route path="/p/:pulseId" element={<PulsePublic />} />
        <Route path="/h/:itemId" element={<HiveLink />} />

        {/* Customer — open to guests and authenticated users */}
        <Route path="/customer-dash" element={<ProtectedRoute allowGuests><CustomerDashboard /></ProtectedRoute>} />
        <Route path="/customer-dash/my-orders" element={<ProtectedRoute allowGuestTokens><CustomerDashboardLayout initialSection="My Orders" /></ProtectedRoute>} />
        <Route path="/track-orders" element={<ProtectedRoute allowGuests><CustomerDashboardLayout initialSection="Track My Orders" /></ProtectedRoute>} />
        <Route path="/ledger" element={<GuestOrderLedger />} />

        {/* Vendor / SME — now protected */}
        <Route path="/retailer-studio" element={<ProtectedRoute allowedRoles={['vendor']}><RetailerStudioDashboard /></ProtectedRoute>} />
        <Route path="/studio" element={<ProtectedRoute allowedRoles={['vendor']}><RetailerStudioDashboard /></ProtectedRoute>} />
        <Route path="/recharge" element={<ProtectedRoute allowedRoles={['vendor']}><RechargeStore /></ProtectedRoute>} />
        <Route path="/retailer-studio/creator" element={<ProtectedRoute allowedRoles={['vendor']}><CreatorStudio /></ProtectedRoute>} />
        <Route path="/retailer-studio/products" element={<ProtectedRoute allowedRoles={['vendor']}><Products /></ProtectedRoute>} />
        <Route path="/retailer-studio/services" element={<ProtectedRoute allowedRoles={['vendor']}><Services /></ProtectedRoute>} />
        <Route path="/retailer-studio/orders" element={<ProtectedRoute allowedRoles={['vendor']}><Orders /></ProtectedRoute>} />
        <Route path="/retailer-studio/credits" element={<ProtectedRoute allowedRoles={['vendor']}><PulseCredits /></ProtectedRoute>} />
        <Route path="/retailer-studio/wholesale" element={<ProtectedRoute allowedRoles={['vendor']}><WholesaleBountyHub /></ProtectedRoute>} />
        <Route path="/retailer-studio/storefront" element={<ProtectedRoute allowedRoles={['vendor']}><StorefrontBuilder /></ProtectedRoute>} />
        <Route path="/retailer-studio/kantemba" element={<ProtectedRoute allowedRoles={['vendor']}><KantembaLedger /></ProtectedRoute>} />
        <Route path="/retailer-studio/marketing" element={<ProtectedRoute allowedRoles={['vendor']}><MarketingPromos /></ProtectedRoute>} />
        <Route path="/retailer-studio/growth" element={<ProtectedRoute allowedRoles={['vendor']}><GrowthIncentives /></ProtectedRoute>} />
        <Route path="/retailer-studio/analytics" element={<ProtectedRoute allowedRoles={['vendor']}><AnalyticsCustomers /></ProtectedRoute>} />
        <Route path="/retailer-studio/escrow" element={<ProtectedRoute allowedRoles={['vendor']}><HiveEscrowWallet /></ProtectedRoute>} />
        <Route path="/retailer-studio/messages" element={<ProtectedRoute allowedRoles={['vendor']}><Messages /></ProtectedRoute>} />

        {/* Wholesaler — now protected */}
        <Route path="/warehouse" element={<ProtectedRoute allowedRoles={['vendor', 'wholesaler']}><Warehouse /></ProtectedRoute>} />

        {/* Gig Worker — now protected */}
        <Route path="/gig-radar" element={<ProtectedRoute allowedRoles={['gig_worker']}><GigRadar /></ProtectedRoute>} />
        <Route path="/rider/wallet" element={<ProtectedRoute allowedRoles={['gig_worker']}><RiderWallet /></ProtectedRoute>} />
        <Route path="/rider/dashboard" element={<ProtectedRoute allowedRoles={['gig_worker']}><RiderDashboard /></ProtectedRoute>} />

        {/* Messaging — accessible to authenticated users and guests with session */}
        <Route path="/messages" element={<ProtectedRoute allowGuests={true}><Messages /></ProtectedRoute>} />

        {/* Admin — protected, admin only */}
        <Route path="/admin/commissions" element={<ProtectedRoute allowedRoles={['admin']}><CommissionDashboard /></ProtectedRoute>} />

        {/* Order Tracking */}
        <Route path="/track/:order_id" element={<ProtectedRoute allowGuestTokens><OrderTracking /></ProtectedRoute>} />

        <Route path="*" element={<NotFound />} />
      </Routes>
    </>
  );
};

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: Error | null }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error("[ErrorBoundary] Caught error:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: "20px", color: "red", fontFamily: "monospace" }}>
          <h1>App Error</h1>
          <p>{this.state.error?.message}</p>
          <pre style={{ overflow: "auto", background: "#f0f0f0", padding: "10px" }}>
            {this.state.error?.stack}
          </pre>
        </div>
      );
    }

    return this.props.children;
  }
}

const App = () => {
  // Initialize global error handlers and health checks once on mount
  useEffect(() => {
    setupGlobalErrorHandlers();
    // Health check is optional — don't let it block the app
    logSupabaseHealth()
      .catch((err) => {
        console.warn("[App] Supabase health check skipped:", err?.message || err);
      });
    // Make system status check available
    if (import.meta.env.DEV) {
      (window as any).printSystemStatus = printSystemStatus;
    }
  }, []);

  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <BrowserRouter>
            <AuthProvider>
              <RoleVerificationWrapper />
              <Toaster />
              <Sonner />
              <AppContent />
            </AuthProvider>
          </BrowserRouter>
        </TooltipProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
};

export default App;
