import { useState, useEffect } from "react";

interface GuestTrackingState {
  isGuest: boolean;
  trackingToken: string | null;
  hasValidToken: boolean;
  allTrackingTokens: string[];
}

/**
 * Hook to get guest tracking token from localStorage
 * Expects: JSON array of tokens [uuid1, uuid2, ...]
 * Most recent token is at index 0
 */
export const useGuestTracking = (): GuestTrackingState => {
  const [state, setState] = useState<GuestTrackingState>({
    isGuest: false,
    trackingToken: null,
    hasValidToken: false,
    allTrackingTokens: [],
  });

  useEffect(() => {
    try {
      const stored = localStorage.getItem("hive_guest_active_cart");
      const messagingGuestSession = localStorage.getItem("hive_guest_session_id");

      // If neither signal exists, guest is not recognized
      if (!stored && !messagingGuestSession) {
        setState({
          isGuest: false,
          trackingToken: null,
          hasValidToken: false,
          allTrackingTokens: [],
        });
        return;
      }

      let trackingToken: string | null = null;
      let allTokens: string[] = [];

      // PART 1: Parse cart-based tracking tokens (existing logic)
      if (stored) {
        try {
          const parsed = JSON.parse(stored);

          // PRIMARY: Array format (standard)
          if (Array.isArray(parsed)) {
            allTokens = parsed.filter((t) => typeof t === "string" && t.length >= 36);
            trackingToken = allTokens[0] || null;
          }
          // FALLBACK: Object format (migration from old code)
          else if (parsed?.trackingTokens && Array.isArray(parsed.trackingTokens)) {
            allTokens = parsed.trackingTokens.filter((t: any) => typeof t === "string" && t.length >= 36);
            trackingToken = allTokens[0] || null;
          } else if (parsed?.mostRecent && typeof parsed.mostRecent === "string") {
            trackingToken = parsed.mostRecent.length >= 36 ? parsed.mostRecent : null;
            allTokens = trackingToken ? [trackingToken] : [];
          }
          // LAST RESORT: Direct string token
          else if (typeof parsed === "string" && parsed.length >= 36) {
            trackingToken = parsed;
            allTokens = [parsed];
          }
        } catch {
          // Try as direct string
          if (typeof stored === "string" && stored.length >= 36) {
            trackingToken = stored;
            allTokens = [stored];
          }
        }
      }

      // PART 2: Check for messaging-specific guest session
      // (created via Message Seller flow, separate from cart tracking)
      // If no cart token but messaging session exists, use it as the tracking token
      if (!trackingToken && messagingGuestSession && messagingGuestSession.length >= 36) {
        trackingToken = messagingGuestSession;
        allTokens = [messagingGuestSession];
      }

      const hasValidToken = !!trackingToken;
      const isGuest = hasValidToken;

      setState({
        isGuest,
        trackingToken,
        hasValidToken,
        allTrackingTokens: allTokens,
      });
    } catch (error) {
      console.error("[useGuestTracking] Error reading guest token:", error);
      setState({
        isGuest: false,
        trackingToken: null,
        hasValidToken: false,
        allTrackingTokens: [],
      });
    }
  }, []);

  return state;
};
