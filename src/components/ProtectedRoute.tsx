import { useEffect, useState } from "react";
import { useNavigate, useLocation, Navigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles?: string[];
  allowGuests?: boolean;
  allowGuestTokens?: boolean;
}

const ProtectedRoute = ({ children, allowedRoles, allowGuests = false, allowGuestTokens = false }: ProtectedRouteProps) => {
  const { user, profile, loading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  // Helper to check guest tokens directly from localStorage (no state race condition)
  const checkGuestTokens = () => {
    try {
      const stored = localStorage.getItem("hive_guest_active_cart");
      if (!stored) return false;

      try {
        const parsed = JSON.parse(stored);

        // Array format (primary)
        if (Array.isArray(parsed)) {
          return parsed.some((t) => typeof t === "string" && t.length >= 36);
        }
        // Object format (fallback from old code)
        if (parsed?.trackingTokens && Array.isArray(parsed.trackingTokens)) {
          return parsed.trackingTokens.some((t: any) => typeof t === "string" && t.length >= 36);
        }
        // String format
        return typeof parsed === "string" && parsed.length >= 36;
      } catch {
        return false;
      }
    } catch (e) {
      return false;
    }
  };

  // Helper to check guest session ID (for messaging routes)
  const checkGuestSession = () => {
    try {
      const sessionId = localStorage.getItem("hive_guest_session_id");
      return sessionId && typeof sessionId === "string" && sessionId.length > 0;
    } catch (e) {
      return false;
    }
  };

  useEffect(() => {
    if (loading) return;

    // If guests are allowed (for shopping), skip all auth checks
    if (allowGuests) {
      return;
    }

    // Special handling for routes that allow guest tokens (for order tracking)
    if (allowGuestTokens && checkGuestTokens()) {
      return;
    }

    // Special handling for routes that allow guest sessions (for messaging)
    if (allowGuests && checkGuestSession()) {
      return;
    }

    if (!user) {
      console.log('[DIAG] Redirect triggered:', {
        reason: 'User not authenticated and not allowing guests',
        currentPath: location.pathname,
        allowGuests,
        allowGuestTokens,
        user,
        profile
      });
      navigate(`/login?redirect=${encodeURIComponent(location.pathname)}`, { replace: true });
      return;
    }
    if (allowedRoles && profile && !allowedRoles.includes(profile.role)) {
      console.log('[DIAG] Redirect triggered:', {
        reason: 'User role not in allowedRoles',
        currentPath: location.pathname,
        userRole: profile.role,
        allowedRoles,
        user,
        profile
      });
      const routes: Record<string, string> = {
        customer: "/customer-dash",
        vendor: "/retailer-studio",
        wholesaler: "/warehouse",
        gig_worker: "/gig-radar",
      };
      navigate(routes[profile.role] || "/", { replace: true });
    }
  }, [user, profile, loading, allowedRoles, allowGuests, allowGuestTokens, navigate, location.pathname]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="animate-spin rounded-full h-8 w-8 border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  // Allow rendering if: user exists OR guests are allowed OR guest tokens exist and are allowed
  if (!user && !allowGuests && (!allowGuestTokens || !checkGuestTokens())) {
    return null;
  }

  return <>{children}</>;
};

export default ProtectedRoute;
