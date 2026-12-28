import { createClient } from '@supabase/supabase-js';
import type { Database } from './types';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_PUBLISHABLE_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
  throw new Error(
    'Missing Supabase configuration. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your environment (see .env.example).'
  );
}

// Import the supabase client like this:
// import { supabase } from "@/integrations/supabase/client";

// Verify config on initialization
if (import.meta.env.DEV) console.log("[Supabase Init] Config verification:", {
  urlValid: SUPABASE_URL.startsWith("https://"),
  keyPresent: SUPABASE_PUBLISHABLE_KEY.length > 50,
  url: SUPABASE_URL,
  keyPrefix: SUPABASE_PUBLISHABLE_KEY.substring(0, 20) + "...",
  builderPreview: !!window.location.hostname.includes("builder"),
  hostname: window.location.hostname,
});

export const supabase = createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    storage: localStorage,
    persistSession: true,
    autoRefreshToken: true,
  },
  global: {
    fetch: (url: string, options?: RequestInit) => {
      // Use 45 second timeout for Supabase queries (increased from 15s)
      const controller = new AbortController();
      let timeoutId: ReturnType<typeof setTimeout> | null = null;
      let isAborted = false;

      const timeoutPromise = new Promise<never>((_, reject) => {
        timeoutId = setTimeout(() => {
          isAborted = true;
          controller.abort();
          reject(new Error('Request timeout after 45 seconds'));
        }, 45000);
      });

      const fetchPromise = fetch(url, {
        ...options,
        signal: controller.signal,
      });

      return Promise.race([fetchPromise, timeoutPromise])
        .then((response) => {
          if (timeoutId) clearTimeout(timeoutId);
          return response;
        })
        .catch((error: any) => {
          if (timeoutId) clearTimeout(timeoutId);

          // Only log abort errors if they're due to timeout, not other causes
          if (error?.name === "AbortError" && !isAborted) {
            // This is an abort from elsewhere (component unmount, etc) - silently ignore
            throw error;
          }

          // Log detailed error info for debugging
          const errorInfo = {
            url,
            message: error?.message,
            name: error?.name,
            code: error?.code,
            status: error?.status,
            details: error?.details,
            hint: error?.hint,
            context: {
              builderPreview: window.location.hostname.includes("builder"),
              hostname: window.location.hostname,
              protocol: window.location.protocol,
            },
            timestamp: new Date().toISOString(),
          };

          // Log "Failed to fetch" errors with full detail
          if (error?.message === "Failed to fetch") {
            console.error("[Supabase] CRITICAL: Failed to fetch - request didn't reach server", errorInfo);
          } else if (isAborted || error?.message === 'Request timeout after 45 seconds') {
            console.warn("[Supabase] Request timeout (45s):", errorInfo);
          } else if (error?.status === 401 || error?.status === 403) {
            console.warn("[Supabase] Auth error:", errorInfo);
          } else if (error?.message && error?.name !== "AbortError") {
            console.warn("[Supabase] Request error:", errorInfo);
          }

          throw error;
        });
    },
  },
});

/**
 * Setup error handling for auth failures.
 * This runs once on app initialization.
 */
export const setupAuthErrorHandling = () => {
  // Listen for auth state changes and handle errors
  const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
    if (event === "SIGNED_OUT" && session === null) {
      // Session was cleared - this is expected
      console.debug("[Auth] Session cleared");
    }

    if (event === "TOKEN_REFRESHED") {
      console.debug("[Auth] Token refreshed successfully");
    }

    // Handle lock/concurrency errors gracefully
    if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED") {
      // Wait a moment after auth state changes to avoid lock conflicts
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  });

  return subscription;
};

/**
 * Clear stale or invalid tokens from localStorage.
 * Useful for fixing "Refresh Token Not Found" errors.
 */
export const clearInvalidTokens = async () => {
  try {
    // Check if we have a valid session
    const { data: { session } } = await supabase.auth.getSession();

    if (!session) {
      // No valid session - clear all auth tokens
      try {
        const projectRef = new URL(SUPABASE_URL).hostname.split(".")[0];
        localStorage.removeItem(`sb-${projectRef}-auth-token`);
      } catch {
        // Ignore URL parsing errors during cleanup.
      }

      // Also clear generic keys
      Object.keys(localStorage).forEach((key) => {
        if (key.includes('supabase') || key.includes('auth-token')) {
          localStorage.removeItem(key);
        }
      });

      console.warn("[Auth] Cleared invalid tokens");
    }
  } catch (error) {
    console.error("[Auth] Error clearing tokens:", error);
  }
};

/**
 * Force sign out and clear all session data.
 * Used when refresh token is truly invalid.
 */
export const forceSignOut = async () => {
  try {
    await supabase.auth.signOut({ scope: "local" });
  } catch (error) {
    console.warn("[Auth] Error during signout:", error);
  }

  // Always clear tokens regardless of signout result
  try {
    Object.keys(localStorage).forEach((key) => {
      if (key.includes('supabase') || key.includes('auth') || key.includes('sb-')) {
        localStorage.removeItem(key);
      }
    });
  } catch (error) {
    console.warn("[Auth] Error clearing localStorage:", error);
  }
};
