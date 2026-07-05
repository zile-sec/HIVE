/**
 * Core dual-state messaging hook
 * Handles both authenticated (user/vendor/rider) and guest buyer flows
 *
 * AUTHENTICATED: Use supabase.auth.user().id
 * GUEST: Use localStorage['hive_guest_active_cart'] tracking token
 */

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useGuestTracking } from "@/hooks/useGuestTracking";
import { toast } from "sonner";

interface Conversation {
  id: string;
  participant_1: string | null;
  participant_2: string | null;
  guest_tracking_token: string | null;
  last_message: string | null;
  last_message_at: string | null;
  created_at: string;
}

interface Message {
  id: string;
  conversation_id: string;
  sender_id: string;
  content: string | null;
  message_type: string;
  created_at: string;
}

interface DualStateMessagingContext {
  isAuthenticated: boolean;
  isGuest: boolean;
  authIdentifier: string | null;
  authMode: "user" | "guest" | null;
  allTrackingTokens: string[];
}

const SYSTEM_BOT_ID = "00000000-0000-0000-0000-000000000001";

export const useDualStateMessaging = () => {
  const { user, profile } = useAuth();
  const { isGuest, trackingToken, hasValidToken, allTrackingTokens } = useGuestTracking();
  const [context, setContext] = useState<DualStateMessagingContext>({
    isAuthenticated: false,
    isGuest: false,
    authIdentifier: null,
    authMode: null,
    allTrackingTokens: [],
  });

  // Determine auth context on mount and when auth state changes
  useEffect(() => {
    const uid = user?.id;
    const isAuthenticated = !!uid;
    const isGuestMode = !isAuthenticated && isGuest && hasValidToken && trackingToken;

    if (import.meta.env.DEV) console.log("[useDualStateMessaging] Auth Context:", {
      isAuthenticated,
      isGuestMode,
      userID: uid?.slice(0, 8) + "...",
      guestToken: trackingToken?.slice(0, 8) + "...",
      hasValidToken,
    });

    if (isAuthenticated) {
      setContext({
        isAuthenticated: true,
        isGuest: false,
        authIdentifier: uid || null,
        authMode: "user",
        allTrackingTokens: [],
      });
    } else if (isGuestMode) {
      setContext({
        isAuthenticated: false,
        isGuest: true,
        authIdentifier: trackingToken,
        authMode: "guest",
        allTrackingTokens,
      });
    } else {
      setContext({
        isAuthenticated: false,
        isGuest: false,
        authIdentifier: null,
        authMode: null,
        allTrackingTokens: [],
      });
    }
  }, [user?.id, isGuest, trackingToken, hasValidToken, allTrackingTokens]);

  // Load conversations when auth context is ready
  useEffect(() => {
    // Don't run until we have auth context
    if (!context.authMode) return;

    // For authenticated users, wait for user.id
    if (context.authMode === "user" && !user?.id) return;

    // For guests, wait for tracking tokens
    if (context.authMode === "guest" && context.allTrackingTokens.length === 0) return;

    loadConversations();
  }, [context.authMode, context.authIdentifier, user?.id]);

  /**
   * DUAL-STATE RULE 1: AUTHENTICATED vs GUEST data retrieval
   *
   * IF SESSION IS UN-AUTHENTICATED (Guest Mode):
   *   - Inspect browser cache for guest receipt data: localStorage.getItem('hive_guest_active_cart')
   *   - Parse JSON and extract 36-character tracking UUID
   *   - Execute twin-table relational lookup: fetch conversation shell, then message data
   *
   * IF SESSION IS AUTHENTICATED (Registered User/Vendor/Rider):
   *   - Isolate conversation histories by checking: participant_1 === auth.uid() OR participant_2 === auth.uid()
   */
  const loadConversations = useCallback(async () => {
    if (import.meta.env.DEV) console.log('[DEBUG] loadConversations called with:', {
      authMode: context.authMode,
      authIdentifier: context.authIdentifier?.slice(0,8),
      profileId: profile?.id?.slice(0,8),
      userId: user?.id?.slice(0,8),
      allTokens: context.allTrackingTokens?.length
    });

    if (!context.authIdentifier || !context.authMode) {
      console.debug(
        "[useDualStateMessaging.loadConversations] No valid auth context, skipping"
      );
      return { success: false, conversations: [], error: "No auth context" };
    }

    try {
      console.debug("[useDualStateMessaging.loadConversations] Starting fetch", {
        authMode: context.authMode,
        identifier: context.authIdentifier?.slice(0, 8) + "...",
      });

      let data: any = [];
      let error: any = null;

      if (context.authMode === "user" && context.authIdentifier) {
        // AUTHENTICATED: Two-step lookup
        // STEP 1: Resolve actor ID from profile.id
        // STEP 2: Query conversations by actor ID
        console.debug(
          `[useDualStateMessaging.loadConversations] User mode: ${context.authIdentifier}`
        );

        const uid = context.authIdentifier;

        try {
          let vendorActorId: string | null = null;

          // Use user.id directly to find the store, then find the actor via store_id
          const { data: store } = await (supabase as any)
            .from('sme_stores')
            .select('id')
            .eq('owner_user_id', user.id)
            .maybeSingle();

          if (import.meta.env.DEV) console.log('[DEBUG] store lookup result:', {
            storeData: store,
            ownerUserId: user?.id?.slice(0,8)
          });

          if (store?.id) {
            const { data: actorByStore } = await (supabase as any)
              .from('actors')
              .select('id')
              .eq('store_id', store.id)
              .maybeSingle();
            vendorActorId = actorByStore?.id ?? null;

            if (import.meta.env.DEV) console.log('[DEBUG] actor by store result:', {
              actorData: actorByStore,
              storeId: store.id
            });
          }

          // Fallback: try profile_id lookup if store lookup failed
          if (!vendorActorId) {
            const { data: profileData } = await (supabase as any)
              .from('profiles')
              .select('id')
              .eq('user_id', user.id)
              .maybeSingle();

            if (profileData?.id) {
              const { data: actorByProfile } = await (supabase as any)
                .from('actors')
                .select('id')
                .eq('profile_id', profileData.id)
                .maybeSingle();
              vendorActorId = actorByProfile?.id ?? null;
            }
          }

          if (import.meta.env.DEV) console.log('[DEBUG] vendorActorId resolved:', vendorActorId);

          if (!vendorActorId) {
            console.error('[DEBUG] Could not resolve actor for user:', user.id);
            data = [];
          } else {
            if (import.meta.env.DEV) console.log('[DEBUG] About to query conversations with actorId:', vendorActorId);

            const { data: convA, error: errA } = await (supabase as any)
              .from('conversations')
              .select('id, participant_1, participant_2, guest_tracking_token, last_message, last_message_at, order_id')
              .eq('participant_1', vendorActorId)
              .order('last_message_at', { ascending: false });

            if (errA) {
              console.error("[Messages] Load failed:", {
                context: "participant_1 query",
                error: errA.message,
                code: errA.code,
                hint: errA.hint,
                vendorActorId: vendorActorId.slice(0, 8) + "...",
              });
            }

            const { data: convB, error: errB } = await (supabase as any)
              .from('conversations')
              .select('id, participant_1, participant_2, guest_tracking_token, last_message, last_message_at, order_id')
              .eq('participant_2', vendorActorId)
              .order('last_message_at', { ascending: false });

            if (errB) {
              console.error("[Messages] Load failed:", {
                context: "participant_2 query",
                error: errB.message,
                code: errB.code,
                hint: errB.hint,
                vendorActorId: vendorActorId.slice(0, 8) + "...",
              });
            }

            const seen = new Set();
            data = [...(convA || []), ...(convB || [])].filter((c: any) => {
              if (seen.has(c.id)) return false;
              seen.add(c.id);
              return true;
            });
          }
        } catch (queryErr: any) {
          if (import.meta.env.DEV) console.error("[useDualStateMessaging] Query exception:", queryErr.message);
          error = queryErr;
        }
      } else if (context.authMode === "guest" && (context.allTrackingTokens.length > 0 || localStorage.getItem('hive_guest_session_id'))) {
        // GUEST: Fetch via tracking tokens AND guest actor ID (support pre-checkout conversations)
        const guestSessionId = localStorage.getItem('hive_guest_session_id');
        console.debug(
          `[useDualStateMessaging.loadConversations] Guest mode with ${context.allTrackingTokens.length} tracking tokens and session: ${guestSessionId ? guestSessionId.slice(0, 8) + "..." : "null"}`
        );
        try {
          let allConversations: any[] = [];

          // PART 1: Fetch by tracking tokens (order-based conversations)
          if (context.allTrackingTokens.length > 0) {
            const result = await (supabase as any)
              .from("conversations")
              .select("id, participant_1, participant_2, guest_tracking_token, last_message, last_message_at, order_id")
              .in("guest_tracking_token", context.allTrackingTokens)
              .order("last_message_at", { ascending: false });

            if (result.data) {
              allConversations = [...allConversations, ...result.data];
            }
            if (result.error) {
              console.error("[Messages] Load failed:", {
                context: "guest tracking token query",
                error: result.error.message,
                code: result.error.code,
                hint: result.error.hint,
                tokenCount: context.allTrackingTokens.length,
              });
            }
          }

          // PART 2: Fetch by guest actor ID (pre-checkout conversations)
          // This resolves guest conversations created before checkout (no tracking token yet)
          if (guestSessionId) {
            try {
              if (import.meta.env.DEV) console.log("[useDualStateMessaging] Looking up guest actor with session:", {
                guestSessionId: guestSessionId.slice(0, 8) + "...",
              });

              // Look up guest actor by session ID - handle both 'customer' and 'guest' types
              const { data: guestActors, error: actorErr } = await (supabase as any)
                .from('actors')
                .select('id')
                .eq('guest_session_id', guestSessionId)
                .order('created_at', { ascending: false })
                .limit(1);

              if (actorErr) {
                console.error("[Messages] Load failed:", {
                  context: "guest actor lookup query",
                  error: actorErr.message,
                  code: actorErr.code,
                  hint: actorErr.hint,
                  guestSessionId: guestSessionId.slice(0, 8) + "...",
                });
              }

              const guestActor = guestActors?.[0];
              if (guestActor?.id) {
                if (import.meta.env.DEV) console.log("[useDualStateMessaging] Found guest actor:", {
                  actorId: guestActor.id.slice(0, 8) + "...",
                });

                // Query conversations where this guest is participant_1 or participant_2
                // This captures pre-checkout "Message Seller" conversations
                const { data: actorConversations, error: convErr } = await (supabase as any)
                  .from('conversations')
                  .select('id, participant_1, participant_2, guest_tracking_token, last_message, last_message_at, order_id')
                  .or(`participant_1.eq.${guestActor.id},participant_2.eq.${guestActor.id}`)
                  .order('last_message_at', { ascending: false });

                if (convErr) {
                  console.error("[Messages] Load failed:", {
                    context: "guest actor conversations query",
                    error: convErr.message,
                    code: convErr.code,
                    hint: convErr.hint,
                    guestActorId: guestActor.id.slice(0, 8) + "...",
                  });
                }

                if (actorConversations) {
                  // Merge with tracking token conversations, avoiding duplicates
                  const convIds = new Set(allConversations.map(c => c.id));
                  actorConversations.forEach(conv => {
                    if (!convIds.has(conv.id)) {
                      allConversations.push(conv);
                    }
                  });
                  if (import.meta.env.DEV) console.log("[useDualStateMessaging] Guest actor conversations loaded:", {
                    count: actorConversations.length,
                    totalAfterMerge: allConversations.length,
                  });
                }
              } else if (import.meta.env.DEV) {
                console.debug("[useDualStateMessaging] No guest actor found for session:", {
                  guestSessionId: guestSessionId.slice(0, 8) + "...",
                });
              }
            } catch (actorErr: any) {
              console.error("[useDualStateMessaging] Guest actor lookup exception:", {
                message: actorErr.message,
                stack: actorErr.stack,
              });
            }
          }

          data = allConversations;
          error = null;
        } catch (queryErr: any) {
          console.error("[useDualStateMessaging] Guest query exception:", queryErr.message);
          error = queryErr;
        }
      }

      if (error) {
        console.error("[Messages] Load failed:", {
          message: error.message,
          code: error.code,
          authMode: context.authMode,
          details: error.details,
        });
        // Return empty array instead of error - allow UI to show "no conversations"
        return {
          success: true,
          conversations: [],
          error: null,
        };
      }

      if (import.meta.env.DEV) console.log(
        `[useDualStateMessaging.loadConversations] Loaded ${data?.length || 0} conversations`
      );
      return {
        success: true,
        conversations: (data as Conversation[]) || [],
        error: null,
      };
    } catch (err: any) {
      console.error("[Messages] Load failed:", {
        message: err.message,
        authMode: context.authMode,
        stack: err.stack,
      });
      // Return empty array - don't block the UI
      return { success: true, conversations: [], error: null };
    }
  }, [context.authIdentifier, context.authMode, profile?.id]);

  /**
   * Load all messages for a specific conversation
   * INVARIANT #4: Frontend must fetch using ONLY WHERE conversation_id = <stored_conversation_id>
   * Includes system alerts (sender_id === SYSTEM_BOT_ID)
   */
  const loadMessages = useCallback(
    async (conversationId: string) => {
      // INVARIANT #4: Strict conversation_id validation
      if (!conversationId || conversationId.trim() === "") {
        console.error("[useDualStateMessaging.loadMessages] INVARIANT VIOLATION #4: conversation_id is required", {
          conversationId,
          timestamp: new Date().toISOString(),
        });
        return { success: false, messages: [], error: "INVARIANT VIOLATION: No valid conversation ID" };
      }

      try {
        console.log("[useDualStateMessaging.loadMessages] INVARIANT #4: Fetching messages with conversation_id", {
          conversationId,
          timestamp: new Date().toISOString(),
        });

        const { data, error } = await (supabase as any)
          .from("messages")
          .select("id, conversation_id, sender_actor_id, content, message_type, product_data, created_at")
          .eq("conversation_id", conversationId)
          .order("created_at", { ascending: true });

        if (error) {
          console.error("[useDualStateMessaging.loadMessages] Query error:", {
            message: error.message,
            conversationId,
            code: error.code,
          });
          return { success: false, messages: [], error: error.message };
        }

        const messages = data as Message[];
        console.log("[useDualStateMessaging.loadMessages] ✓ INVARIANT #4 SATISFIED: Messages fetched", {
          conversationId,
          messageCount: messages?.length || 0,
          systemAlertCount: messages?.filter((m) => m.sender_id === SYSTEM_BOT_ID).length || 0,
        });
        return { success: true, messages: messages || [], error: null };
      } catch (err: any) {
        console.error("[useDualStateMessaging.loadMessages] Exception:", {
          message: err.message,
          conversationId,
          stack: err.stack,
        });
        return { success: false, messages: [], error: err.message };
      }
    },
    []
  );

  /**
   * REAL-TIME RULE 2: System Alerts & Unblur
   *
   * Connect permanent Supabase real-time channel subscription targeting public.messages
   * When backend trigger inserts automated system alert (sender_id === SYSTEM_BOT_ID):
   *   - e.g., "🐝 Hive System Receipt" on checkout payment
   *   - e.g., "🚀 Delivery Dispatch" on rider assignment
   * Push text block instantly into state WITHOUT manual page reload
   *
   * Visual condition: If sender_id === '00000000-0000-0000-0000-000000000000',
   * style as centered neutral italicized banner, separate from peer-to-peer chats
   */
  const subscribeToMessages = useCallback(
    (conversationId: string, onNewMessage: (message: Message) => void) => {
      if (!conversationId) return null;

      console.debug(
        `[useDualStateMessaging.subscribeToMessages] Subscribing to: ${conversationId}`
      );

      const channel = supabase
        .channel(`messages:${conversationId}`)
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "messages",
            filter: `conversation_id=eq.${conversationId}`,
          },
          (payload) => {
            const newMsg = payload.new as Message;
            console.debug(
              `[useDualStateMessaging.subscribeToMessages] New message: ${newMsg.id.slice(0, 8)}... (${
                newMsg.sender_id === SYSTEM_BOT_ID ? "SYSTEM ALERT" : "peer"
              })`
            );
            onNewMessage(newMsg);
          }
        )
        .subscribe((status) => {
          if (import.meta.env.DEV) console.log(`[useDualStateMessaging.subscribeToMessages] Status: ${status}`);
        });

      return channel;
    },
    []
  );

  /**
   * Link guest conversations to authenticated user account
   * Called during signup/login to migrate guest message threads
   */
  const linkGuestConversationsToUser = useCallback(
    async (userId: string, guestToken: string) => {
      try {
        console.log("[useDualStateMessaging.linkGuestConversationsToUser] Starting linkage", {
          userId: userId.slice(0, 8) + "...",
          guestToken: guestToken.slice(0, 8) + "...",
        });

        // Update conversations: set participant_1 or participant_2 to new user, clear guest token
      const { error } = await supabase
        .from("conversations")
        .update({
          guest_tracking_token: null,
          participant_1: userId,
        })
        .eq("guest_tracking_token", guestToken);

        if (error) {
          console.error("[useDualStateMessaging.linkGuestConversationsToUser] Update failed:", error);
          throw error;
        }

        console.log("[useDualStateMessaging.linkGuestConversationsToUser] Successfully linked conversations");
        return { success: true };
      } catch (err: any) {
        console.error("[useDualStateMessaging.linkGuestConversationsToUser] Exception:", err.message);
        return { success: false, error: err.message };
      }
    },
    []
  );

  return {
    context,
    loadConversations,
    loadMessages,
    subscribeToMessages,
    linkGuestConversationsToUser,
    SYSTEM_BOT_ID,
  };
};
