import { useState, useEffect, createContext, useContext, useCallback } from "react";
import { supabase, setupAuthErrorHandling, clearInvalidTokens } from "@/integrations/supabase/client";
import type { User, Session } from "@supabase/supabase-js";
import { ensureStore, type StoreRow } from "@/lib/ensureStore";
import { linkGuestOrdersToAccount } from "@/utils/guestOrderLinkage";
import { linkGuestConversationsToUser } from "@/utils/guestConversationLinkage";

type AppRole = "customer" | "vendor" | "wholesaler" | "gig_worker";

interface Profile {
  id: string;
  user_id: string;
  full_name: string;
  phone: string;
  role: AppRole;
  preferences?: string[];
  zmw_balance?: number;
  pulse_credits?: number;
  order_capacity?: number;
}

interface AuthContextType {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  /** The vendor's sme_stores row — only resolved when profile.role === 'vendor'. */
  currentStore: StoreRow | null;
  /** True until the entire user→profile→store chain has resolved. */
  loading: boolean;
  /** Re-fetch the store row (call after autosave or launch). */
  refreshStore: () => Promise<void>;
  /** Re-fetch the profile (call after pulse_credits / balance changes). */
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  session: null,
  profile: null,
  currentStore: null,
  loading: true,
  refreshStore: async () => {},
  refreshProfile: async () => {},
  signOut: async () => {},
});

export const useAuth = () => useContext(AuthContext);

// Track if we're already resolving a session to prevent concurrent calls
let isResolvingSession = false;

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [currentStore, setCurrentStore] = useState<StoreRow | null>(null);
  const [loading, setLoading] = useState(true);

  // Safety timeout: if loading takes more than 10 seconds, show the app anyway
  useEffect(() => {
    const timer = setTimeout(() => {
      setLoading((prev) => {
        if (prev) {
          console.warn("[AuthProvider] Loading timeout - forcing app to show");
          return false;
        }
        return prev;
      });
    }, 10000);
    return () => clearTimeout(timer);
  }, []);

  /** Fetch profile by user id with retry logic. Returns the row or null. */
  const fetchProfile = async (userId: string): Promise<Profile | null> => {
    const maxRetries = 3;
    let lastError: Error | null = null;

    for (let attempt = 0; attempt < maxRetries; attempt++) {
      try {
        const { data, error } = await supabase
          .from("profiles")
          .select("id, user_id, full_name, phone, role, preferences, zmw_balance, order_capacity")
          .eq("user_id", userId)
          .maybeSingle();

        if (error) {
          lastError = error as Error;
          // Retry on network errors, but not on auth/permission errors
          if (attempt < maxRetries - 1 && (error.message.includes("Failed") || error.message.includes("fetch"))) {
            const delay = Math.pow(2, attempt) * 1000; // Exponential backoff
            await new Promise((resolve) => setTimeout(resolve, delay));
            continue;
          }
          console.warn(`[fetchProfile] Supabase error (attempt ${attempt + 1}/${maxRetries}):`, error.message);
          return null;
        }

        return (data as Profile | null) ?? null;
      } catch (err) {
        lastError = err as Error;
        console.warn(`[fetchProfile] Exception (attempt ${attempt + 1}/${maxRetries}):`, (err as Error).message);
        // Retry on network errors
        if (attempt < maxRetries - 1) {
          const delay = Math.pow(2, attempt) * 1000; // Exponential backoff
          await new Promise((resolve) => setTimeout(resolve, delay));
          continue;
        }
      }
    }

    console.warn("[fetchProfile] Failed after retries. Check Supabase connectivity:", lastError?.message);
    return null; // Gracefully return null instead of crashing
  };

  /** Resolve the full chain user → profile → store and commit to state. */
  const resolveSession = useCallback(async (sess: Session | null) => {
    // Skip if already resolving to prevent concurrent lock issues
    if (isResolvingSession) {
      console.debug("[resolveSession] Already resolving, skipping...");
      return;
    }

    isResolvingSession = true;
    try {
      setSession(sess);
      setUser(sess?.user ?? null);

      if (!sess?.user) {
        setProfile(null);
        setCurrentStore(null);
        setLoading(false);
        return;
      }

      // Fetch profile with error handling
      try {
        let prof = await fetchProfile(sess.user.id);

        // CRITICAL FIX: If profile doesn't exist, try to create it from auth metadata
        if (!prof && sess.user) {
          const meta = (sess.user as any).user_metadata || {};
          const fallbackRole = meta.role || "customer";

          // Attempt to create profile from auth metadata
          const { data: created } = await supabase.from("profiles").upsert({
            user_id: sess.user.id,
            full_name: meta.full_name || meta.name || "User",
            phone: meta.phone || "",
            role: fallbackRole,
          }, {
            onConflict: "user_id",
          }).select().maybeSingle();

          if (created) {
            prof = created as Profile;
          }
        }

        setProfile(prof);

        // Debug logging - temporary
        console.debug("[useAuth] Profile fetched:", prof);
        console.debug("[useAuth] Role:", prof?.role);
        console.debug("[useAuth] User ID:", sess.user.id);

        // Fire and forget — do not block session resolution on this.
        // Only run if there is actually guest data to link, to avoid unnecessary queries for every normal authenticated load.
        const hasGuestData =
          localStorage.getItem("hive_guest_active_cart") ||
          localStorage.getItem("hive_guest_session_id");

        if (hasGuestData) {
          (async () => {
            try {
              await linkGuestOrdersToAccount(sess.user.id);
              await linkGuestConversationsToUser(sess.user.id);
              localStorage.removeItem("hive_guest_active_cart");
              localStorage.removeItem("hive_guest_session_id");
            } catch (linkageErr) {
              if (import.meta.env.DEV) {
                console.error("[resolveSession] Guest linkage failed (non-blocking):", linkageErr);
              }
            }
          })();
        }

        // Only vendors get a store row. Other roles never block on store resolution.
        if (prof?.role === "vendor") {
          try {
            const store = await ensureStore(sess.user);
            setCurrentStore(store);
            // Debug logging - temporary
            console.debug("[useAuth] Store fetched:", store);
          } catch (storeError) {
            console.warn("[resolveSession] Error fetching store:", storeError);
            setCurrentStore(null);
          }
        } else {
          setCurrentStore(null);
        }
      } catch (profileError) {
        console.warn("[resolveSession] Error fetching profile:", profileError);
        // Continue with null profile instead of crashing
        setProfile(null);
        setCurrentStore(null);
      }

      setLoading(false);
    } catch (error) {
      console.error("[resolveSession] Unexpected error:", error);
    } finally {
      isResolvingSession = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Setup global auth error handling once
    setupAuthErrorHandling();

    // Clear any stale tokens on app startup
    void clearInvalidTokens();

    // Listener first (per Supabase guidance), then initial getSession.
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, sess) => {
      // Defer the chained fetches off the auth callback to avoid deadlocks.
      setTimeout(() => { void resolveSession(sess); }, 0);
    });

    // Get initial session with error handling and timeout
    const sessionPromise = Promise.race([
      supabase.auth.getSession(),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error("Session fetch timeout")), 5000)
      ),
    ]);

    if (import.meta.env.DEV) console.log("[useAuth] Fetching initial session...");
    sessionPromise
      .then((result: any) => {
        if (import.meta.env.DEV) console.log("[useAuth] Session fetch successful");
        const sess = result?.data?.session ?? null;
        void resolveSession(sess);
      })
      .catch((error: any) => {
        const errorMsg = error?.message || String(error);
        console.warn("[useAuth] Error getting initial session:", errorMsg);

        // Check for network connectivity issues
        if (errorMsg.includes("fetch") || errorMsg.includes("Failed") || errorMsg.includes("timeout")) {
          console.error("[useAuth] Network connectivity issue: Supabase may be unreachable. Check CORS settings in Supabase dashboard.");
          console.error("[useAuth] Dev domain:", window.location.hostname);
          console.error("[useAuth] The app will continue loading without auth.");
        }

        // If it's a refresh token error, clear tokens and reload
        if (errorMsg.includes("Refresh Token") || errorMsg.includes("Invalid token")) {
          console.warn("[useAuth] Invalid refresh token detected, clearing session...");
          void clearInvalidTokens();
        }

        // Still allow the app to load even if session fetch fails
        setLoading(false);
      });

    return () => subscription.unsubscribe();
  }, [resolveSession]);

  const refreshStore = useCallback(async () => {
    if (!user || profile?.role !== "vendor") return;
    try {
      const store = await ensureStore(user);
      setCurrentStore(store);
    } catch (error) {
      console.warn("[refreshStore] Error:", error);
      // Keep existing store on error
    }
  }, [user, profile?.role]);

  const refreshProfile = useCallback(async () => {
    if (!user) return;
    try {
      const prof = await fetchProfile(user.id);
      setProfile(prof);
    } catch (error) {
      console.warn("[refreshProfile] Error:", error);
      // Keep existing profile on error
    }
  }, [user]);

  const signOut = async () => {
    try {
      await supabase.auth.signOut();
    } catch (error) {
      console.warn("[signOut] Error signing out:", error);
    } finally {
      setProfile(null);
      setCurrentStore(null);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        profile,
        currentStore,
        loading,
        refreshStore,
        refreshProfile,
        signOut,
      }}
    >
      {/* Don't block rendering on auth loading - let children handle their own loading states */}
      {children}
    </AuthContext.Provider>
  );
};
