import { useState, useEffect, useRef, useCallback } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowLeft, Phone, Paperclip, Send, Search, MessageSquare, Share2, User } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useDualStateMessaging } from "@/hooks/useDualStateMessaging";
import RetailerStudioSidebar from "@/components/RetailerStudioSidebar";
import { useIsMobile } from "@/hooks/use-mobile";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import SystemMessage from "@/components/messaging/SystemMessage";
import OrderStateOverlay from "@/components/messaging/OrderStateOverlay";
import AttachProductModal from "@/components/messaging/AttachProductModal";
import hiveLogo from "@/assets/hive-logo.jpeg";

// ---------- Types ----------

interface Conversation {
  id: string;
  participant_a: string | null;
  participant_b: string | null;
  last_message: string | null;
  last_message_at: string | null;
  context_order_id: number | null;
  created_at: string;
  vendor_actor?: {
    id: string;
    display_name: string | null;
    store_id: number | null;
    sme_stores?: Array<{
      brand_name: string | null;
      logo_url: string | null;
    }>;
  };
}

interface Actor {
  id: string;
  type: "system" | "vendor" | "customer" | "rider";
  profile_id?: string | null;
  store_id?: number | null;
  rider_id?: number | null;
  display_name?: string | null;
  phone?: string | null;
  is_guest?: boolean | null;
  avatar_url?: string | null;
}

interface Message {
  id: string;
  conversation_id: string;
  sender_id: string;
  content: string | null;
  message_type: string;
  product_data: Record<string, any> | null;
  created_at: string;
  channel?: string;
}

interface ProfileSummary {
  user_id: string;
  full_name: string | null;
  phone: string | null;
}

// ---------- Helpers ----------

const formatTime = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  const now = new Date();
  const diff = now.getTime() - d.getTime();
  if (diff < 86400000 && d.getDate() === now.getDate())
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  if (diff < 604800000)
    return d.toLocaleDateString([], { weekday: "short" });
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
};

const initials = (name: string | null) =>
  (name || "?").split(" ").map((w) => w[0]).join("").toUpperCase().slice(0, 2);

const getOtherParticipantName = (conversation: Conversation, currentActorId: string | undefined, actorsList: Actor[]) => {
  const otherActorId = conversation.participant_a === currentActorId
    ? conversation.participant_b
    : conversation.participant_a;

  if (!otherActorId) return "Customer";

  const otherActor = actorsList.find((a) => a.id === otherActorId);

  if (!otherActor) return "Customer";

  if (otherActor.display_name) {
    return otherActor.display_name
      .split(" ")
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join(" ");
  }

  if (otherActor.phone) {
    return otherActor.phone;
  }

  return "Guest";
};

const getAvatarInitial = (name: string | null) => {
  if (!name || name === "Guest" || name === "Customer") return "";
  return name.charAt(0).toUpperCase();
};

const getConversationDisplayName = (conv: Conversation, vendorActorId: string | undefined, participantActors: Actor[]): string => {
  const otherId = conv.participant_a === vendorActorId
    ? conv.participant_b
    : conv.participant_a;

  if (!otherId) return 'Customer';

  const actor = participantActors.find(a => a.id === otherId);
  if (!actor) return 'Customer';

  if (actor.display_name) {
    return actor.display_name
      .split(' ')
      .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join(' ');
  }

  if (actor.phone) return actor.phone;
  return actor.is_guest ? 'Guest' : 'Customer';
};

// ---------- Component ----------

const SYSTEM_BOT_ID = "00000000-0000-0000-0000-000000000001";
const SYSTEM_ACTOR = "00000000-0000-0000-0000-000000000001";

const Messages = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const isMobile = useIsMobile();
  const {
    context,
    loadConversations: dualLoadConversations,
    loadMessages: dualLoadMessages,
    subscribeToMessages: dualSubscribeToMessages
  } = useDualStateMessaging();

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [profiles, setProfiles] = useState<Record<string, ProfileSummary>>({});
  const [actors, setActors] = useState<Actor[]>([]);
  const [participantActors, setParticipantActors] = useState<Actor[]>([]);
  const [activeConv, setActiveConv] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [sending, setSending] = useState(false);
  const [attachOpen, setAttachOpen] = useState(false);
  const [orderState, setOrderState] = useState<"waiting" | "success" | "dispatch" | null>(null);
  const [sharingOrder, setSharingOrder] = useState(false);
  const [vendorActorId, setVendorActorId] = useState<string | null>(null);
  const [orderDetailsMap, setOrderDetailsMap] = useState<Record<number, { customer_name: string | null; customer_phone: string | null }>>({});
  const [orderCustomerMap, setOrderCustomerMap] = useState<Record<number, { name: string; phone: string }>>({});

  const chatEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const uid = user?.id;

  // ---- Fetch conversations using dual-state logic ----
  const loadConversations = useCallback(async () => {
    if (!context.authMode || !context.authIdentifier) {
      if (import.meta.env.DEV) console.debug("[Messages] No auth context yet");
      return;
    }
    const result = await dualLoadConversations();
    if (result.success) {
      setConversations(result.conversations);
      if (import.meta.env.DEV) console.log("[Messages] Loaded", result.conversations.length, "conversations");

      // For vendor/authenticated users, resolve and store the vendor actor ID
      if (context.authMode === "user" && user?.id) {
        try {
          // Try store lookup first
          const { data: store } = await supabase
            .from('sme_stores')
            .select('id')
            .eq('owner_user_id', user.id)
            .maybeSingle();

          if (store?.id) {
            const { data: actorByStore } = await supabase
              .from('actors')
              .select('id')
              .eq('store_id', store.id)
              .maybeSingle();
            if (actorByStore?.id) {
              setVendorActorId(actorByStore.id);
              if (import.meta.env.DEV) console.log("[Messages] Resolved vendor actor ID:", actorByStore.id);
              return;
            }
          }

          // Fallback: try profile lookup
          const { data: profileData } = await supabase
            .from('profiles')
            .select('id')
            .eq('user_id', user.id)
            .maybeSingle();

          if (profileData?.id) {
            const { data: actorByProfile } = await supabase
              .from('actors')
              .select('id')
              .eq('profile_id', profileData.id)
              .maybeSingle();
            if (actorByProfile?.id) {
              setVendorActorId(actorByProfile.id);
              if (import.meta.env.DEV) console.log("[Messages] Resolved vendor actor ID via profile:", actorByProfile.id);
            }
          }
        } catch (err) {
          console.warn("[Messages] Could not resolve vendor actor ID:", err);
        }
      }
    }
  }, [context.authMode, context.authIdentifier, dualLoadConversations, user?.id]);

  // Load conversations on mount, then auto-select conversation from ?c= parameter
  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  // Fetch participant actor details after loading conversations
  useEffect(() => {
    if (!conversations.length) return;

    (async () => {
      try {
        const participantIds = conversations
          .map(c => c.participant_1 === uid ? c.participant_2 : c.participant_1)
          .filter(Boolean) as string[];

        if (!participantIds.length) return;

        const uniqueIds = Array.from(new Set(participantIds));
        const { data: actorsData, error } = await supabase
          .from('actors')
          .select('id, display_name, phone, is_guest, avatar_url')
          .in('id', uniqueIds);

        if (error) {
          console.error("[Messages] Error fetching participant actors:", error);
          return;
        }

        if (actorsData) {
          setParticipantActors(actorsData as Actor[]);
          if (import.meta.env.DEV) console.log("[Messages] Loaded participant actors:", actorsData.length);
        }
      } catch (err) {
        console.error("[Messages] Exception fetching participant actors:", err);
      }
    })();
  }, [conversations, uid]);

  // Auto-select conversation from URL parameter (?c=conversationId)
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const convId = params.get("c");

    if (convId && conversations.length > 0) {
      const matchingConv = conversations.find((c) => c.id === convId);
      if (matchingConv && matchingConv.id !== activeConv?.id) {
        if (import.meta.env.DEV) console.log("[Messages] Auto-selecting conversation from URL", {
          conversationId: convId.slice(0, 8) + "...",
        });
        setActiveConv(matchingConv);
      }
    }
  }, [location.search, conversations, activeConv]);

  // Fallback: Fetch customer actor details when opening a system conversation
  useEffect(() => {
    if (!activeConv?.participant_a) return;

    const customerAlreadyFetched = participantActors?.some(a => a.id === activeConv.participant_a);
    if (customerAlreadyFetched) return;

    (async () => {
      try {
        const { data } = await supabase
          .from('actors')
          .select('id, display_name, phone, is_guest')
          .eq('id', activeConv.participant_a)
          .maybeSingle();

        if (data) {
          setParticipantActors(prev => {
            const exists = prev?.find(a => a.id === data.id);
            return exists ? prev : [...(prev || []), data as Actor];
          });
          if (import.meta.env.DEV) console.log("[Messages] Fetched customer actor for conversation:", data.id);
        }
      } catch (err) {
        console.error("[Messages] Failed to fetch customer actor:", err);
      }
    })();
  }, [activeConv?.participant_a]);

  // ---- Resolve actor identities for all participants ----
  useEffect(() => {
    if (!conversations.length) return;
    const actorIds = new Set<string>();
    conversations.forEach((c) => {
      if (c.participant_1) actorIds.add(c.participant_1);
      if (c.participant_2) actorIds.add(c.participant_2);
    });
    if (!actorIds.size) return;

    (async () => {
      try {
        // Fetch actors with display_name, phone, is_guest, and avatar_url
        const { data: actorsData, error: actorsError } = await supabase
          .from("actors")
          .select(`
            id,
            type,
            profile_id,
            store_id,
            rider_id,
            display_name,
            phone,
            is_guest,
            avatar_url,
            profiles(id, full_name),
            sme_stores(id, brand_name, logo_url),
            riders(id, rider_name)
          `)
          .in("id", Array.from(actorIds));

        if (actorsError) {
          console.error("[Messages] Error fetching actors:", actorsError);
          return;
        }

        if (!actorsData) return;

        setActors(actorsData as Actor[]);

        // Resolve display names based on actor type
        const map: Record<string, ProfileSummary> = { ...profiles };
        actorsData.forEach((actor: any) => {
          let displayName = "Unknown User";

          if (actor.type === "system") {
            displayName = "Hive System";
          } else if (actor.type === "vendor" && actor.sme_stores?.length > 0) {
            displayName = actor.sme_stores[0].brand_name || "Vendor";
          } else if (actor.type === "customer" && actor.profiles?.length > 0) {
            displayName = actor.profiles[0].full_name || "Customer";
          } else if (actor.type === "rider" && actor.riders?.length > 0) {
            displayName = actor.riders[0].rider_name || "Rider";
          }

          map[actor.id] = {
            user_id: actor.id,
            full_name: displayName,
            phone: actor.phone || null,
          };
        });

        setProfiles(map);
      } catch (err) {
        console.error("[Messages] Exception resolving actors:", err);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversations]);

  // ---- Fetch messages using dual-state logic ----
  useEffect(() => {
    if (!activeConv) return;
    (async () => {
      const result = await dualLoadMessages(activeConv.id);
      if (result.success) {
        // Filter out migration noise
        const visibleMessages = (result.messages || []).filter(m => {
          // Remove all "conversation restored" messages
          if (m.content?.includes('conversation restored by Hive')) return false;
          // Remove customer-facing system messages (wrong audience)
          if (m.content?.includes('vendor will contact you via phone')) return false;
          if (m.content?.includes('contact buyer via phone')) return false;
          return true;
        });
        setMessages(visibleMessages);
        if (import.meta.env.DEV) console.log("[Messages] Loaded", visibleMessages.length, "visible messages (filtered from", result.messages.length, ")");
      }
    })();
  }, [activeConv, dualLoadMessages]);

  // ---- Fetch order customer info for all orders in thread ----
  useEffect(() => {
    if (!messages?.length) return;

    (async () => {
      const orderIds = messages
        .map(m => {
          const match = m.content?.match(/Order #(\d+)/);
          return match ? parseInt(match[1]) : null;
        })
        .filter((id): id is number => id !== null);

      const uniqueIds = [...new Set(orderIds)];
      if (!uniqueIds.length) return;

      const { data } = await supabase
        .from('orders')
        .select('id, customer_name, customer_phone')
        .in('id', uniqueIds);

      if (data) {
        const map: Record<number, { name: string; phone: string }> = {};
        data.forEach((o: any) => {
          map[o.id] = {
            name: o.customer_name ?? 'Guest',
            phone: o.customer_phone ?? ''
          };
        });
        setOrderCustomerMap(map);
        if (import.meta.env.DEV) console.log("[Messages] Fetched customer info for orders:", uniqueIds);
      }
    })();
  }, [messages]);

  // ---- Real-time: messages using dual-state subscription ----
  useEffect(() => {
    if (!activeConv) return;

    const channel = dualSubscribeToMessages(activeConv.id, (newMsg: Message) => {
      // Filter out migration noise from real-time messages
      if (newMsg.content?.includes('conversation restored by Hive')) return;
      if (newMsg.content?.includes('vendor will contact you via phone')) return;
      if (newMsg.content?.includes('contact buyer via phone')) return;

      setMessages((prev) =>
        prev.some((m) => m.id === newMsg.id) ? prev : [...prev, newMsg]
      );
      // Auto-scroll to new message
      setTimeout(() => {
        chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
      }, 100);
    });

    return () => {
      if (channel) supabase.removeChannel(channel);
    };
  }, [activeConv, dualSubscribeToMessages]);

  // ---- Real-time: conversations list (handles both user and guest modes) ----
  useEffect(() => {
    // Only subscribe if we have auth context
    if (!context.authIdentifier || !context.authMode) return;

    const channel = supabase
      .channel("conversations-list-realtime")
      .on("postgres_changes" as any, {
        event: "*",
        schema: "public",
        table: "conversations",
      }, () => {
        if (import.meta.env.DEV) console.log("[Messages] Conversation list changed, reloading");
        loadConversations();
      })
      .subscribe((status) => {
        if (import.meta.env.DEV) console.log("[Messages] Conversations realtime subscription status:", status);
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [context.authIdentifier, context.authMode, loadConversations]);

  // ---- Auto-scroll and focus input ----
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Auto-focus input when conversation changes (for non-Hive threads)
  useEffect(() => {
    if (activeConv && !(activeConv.participant_1 === SYSTEM_ACTOR || activeConv.participant_2 === SYSTEM_ACTOR)) {
      setTimeout(() => {
        inputRef.current?.focus();
      }, 100);
    }
  }, [activeConv?.id]);

  // ---- Send message ----
  const handleSend = async () => {
    if (!draft.trim() || !activeConv || sending) return;

    // Use either authenticated user ID or guest actor ID from context
    const senderId = uid || context.authIdentifier;

    if (!senderId) {
      toast.error("Cannot send message: not authenticated");
      return;
    }

    // INVARIANT #2, #3: Enforce conversation_id validation
    if (!activeConv.id || activeConv.id.trim() === "") {
      console.error("[Messages] INVARIANT VIOLATION: activeConv.id is missing or empty", {
        activeConv,
        senderId,
        timestamp: new Date().toISOString(),
      });
      toast.error("Cannot send message: conversation is invalid");
      return;
    }

    setSending(true);
    const text = draft.trim();
    setDraft("");

    try {
      const guestSessionId = localStorage.getItem('hive_guest_session_id');

      if (import.meta.env.DEV) console.log("[Messages] Sending message via RPC", {
        conversationId: activeConv.id,
        senderId,
        messageType: "text",
        contentLength: text.length,
        hasGuestSession: !!guestSessionId,
        timestamp: new Date().toISOString(),
      });

      const { data, error: rpcError } = await (supabase as any)
        .rpc('send_conversation_message', {
          p_conversation_id: activeConv.id,
          p_content: text,
          p_guest_session_id: guestSessionId ?? null
        });

      if (rpcError) {
        const errorMsg = rpcError?.message || JSON.stringify(rpcError) || "Unknown error";
        console.error("[Messages] Message RPC error:", {
          error: rpcError,
          errorMessage: errorMsg,
          code: rpcError?.code,
          hint: rpcError?.hint,
          conversationId: activeConv.id,
          senderId: senderId?.slice(0, 8),
        });
        toast.error(`Failed to send message: ${errorMsg}`);
        setSending(false);
        return;
      }

      if (import.meta.env.DEV) console.log("[Messages] ✓ Message sent successfully via RPC", {
        conversationId: activeConv.id,
        messageId: data?.message_id,
      });

      inputRef.current?.focus();
    } catch (err) {
      console.error("[Messages] EXCEPTION sending message:", {
        error: err,
        conversationId: activeConv.id,
        errorString: String(err),
      });
      toast.error("Error sending message");
    } finally {
      setSending(false);
    }
  };

  // ---- Attach product handler ----
  const handleAttachProduct = async (product: { id: number; product_name: string | null; price: number | null; image_url: string | null }) => {
    if (!activeConv || !uid) return;

    // INVARIANT #2, #3: Enforce conversation_id validation
    if (!activeConv.id || activeConv.id.trim() === "") {
      console.error("[Messages] INVARIANT VIOLATION: activeConv.id is missing for product attach", {
        activeConv,
        product,
      });
      toast.error("Cannot attach product: conversation is invalid");
      return;
    }

    const productData = {
      product_id: product.id,
      product_name: product.product_name,
      price: product.price,
      image_url: product.image_url,
    };

    if (import.meta.env.DEV) console.log("[Messages] INVARIANT #3: Inserting product message with conversation_id", {
      conversationId: activeConv.id,
      senderId: uid,
      messageType: "product",
      productId: product.id,
      timestamp: new Date().toISOString(),
    });

    const { error: insertError } = await (supabase as any)
      .from("messages")
      .insert({
        conversation_id: activeConv.id,
        sender_id: uid,
        content: null,
        message_type: "product",
        product_data: productData,
      });

    if (insertError) {
      const errorMsg = insertError?.message || JSON.stringify(insertError) || "Unknown error";
      console.error("[Messages] CRITICAL: Product message insert failed", {
        error: insertError,
        errorMessage: errorMsg,
        conversationId: activeConv.id,
        messageType: "product",
        senderId: uid?.slice(0, 8),
        senderIdFull: uid,
        participantA: activeConv?.participant_a,
        participantB: activeConv?.participant_b,
      });
      toast.error(`Failed to attach product: ${errorMsg}`);
      return;
    }

    if (import.meta.env.DEV) console.log("[Messages] ✓ INVARIANT #3 SATISFIED: Product message inserted", {
      conversationId: activeConv.id,
    });

    const preview = `🛍️ ${product.product_name || "Product"}`;
    await (supabase as any)
      .from("conversations")
      .update({ last_message: preview, last_message_at: new Date().toISOString() })
      .eq("id", activeConv.id);
  };

  // ---- Derived ----
  const getOtherProfile = (conv: Conversation): ProfileSummary | undefined => {
    // For authenticated users, customer is participant_a
    // For guests, customer is also participant_a
    // So the OTHER party (vendor) is always participant_b
    const otherParticipantId = conv.participant_b;
    return otherParticipantId ? profiles[otherParticipantId] : undefined;
  };

  const getOtherActor = (conv: Conversation): Actor | undefined => {
    const otherActorId = conv.participant_a === uid
      ? conv.participant_b
      : conv.participant_a;
    return otherActorId ? actors.find((a) => a.id === otherActorId) : undefined;
  };

  // FIX 1: Separate system and customer conversations
  const systemConvs = conversations.filter(c =>
    c.participant_a === SYSTEM_ACTOR ||
    c.participant_b === SYSTEM_ACTOR
  );

  const customerConvs = conversations.filter(c =>
    c.participant_a !== SYSTEM_ACTOR &&
    c.participant_b !== SYSTEM_ACTOR
  );

  // Collapse all system conversations into one (most recent)
  const hiveThread = systemConvs.length > 0
    ? systemConvs.sort((a, b) =>
        new Date(b.last_message_at || 0).getTime() -
        new Date(a.last_message_at || 0).getTime()
      )[0]
    : null;

  // FIX 2: Deduplicate customer conversations by customer ID
  const customerThreads = new Map<string, any>();

  customerConvs.forEach(conv => {
    const customerId = conv.participant_a === vendorActorId
      ? conv.participant_b
      : conv.participant_a;

    const existing = customerThreads.get(customerId);

    if (!existing ||
        new Date(conv.last_message_at || 0) >
        new Date(existing.last_message_at || 0)) {
      customerThreads.set(customerId, {
        ...conv,
        customerId,
        allConvIds: [
          ...(existing?.allConvIds || []),
          conv.id
        ]
      });
    }
  });

  const dedupedCustomers = Array
    .from(customerThreads.values())
    .sort((a, b) =>
      new Date(b.last_message_at || 0).getTime() -
      new Date(a.last_message_at || 0).getTime()
    );

  // Final render order: hiveThread at top, then customers
  // Filter out conversations with "conversation restored by" text
  const validThreads = dedupedCustomers.filter(t =>
    !t.last_message?.includes('conversation restored by')
  );

  const allThreads = [
    ...(hiveThread ? [hiveThread] : []),
    ...validThreads
  ];

  const filtered = allThreads.filter((t) => {
    if (!searchQuery) return true;
    const isHive = t.participant_1 === SYSTEM_ACTOR || t.participant_2 === SYSTEM_ACTOR;
    if (isHive) return "hive".includes(searchQuery.toLowerCase());
    const p = getOtherProfile(t);
    return p?.full_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.last_message?.toLowerCase().includes(searchQuery.toLowerCase());
  });

  // ---- INBOX PANEL ----
  const InboxPanel = () => (
    <div className="flex flex-col h-full bg-card/80 backdrop-blur-xl">
      <div className="px-4 py-3 border-b border-border">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={16} />
          <Input placeholder="Search conversations…" value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)} className="pl-9 bg-secondary/60 border-border/40 text-sm" />
        </div>
      </div>
      <ScrollArea className="flex-1">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-64 text-muted-foreground gap-2">
            <MessageSquare size={40} className="opacity-40" />
            <p className="text-sm">No conversations yet</p>
          </div>
        ) : (
          filtered.map((thread) => {
            const isHiveThread = thread.participant_1 === SYSTEM_ACTOR || thread.participant_2 === SYSTEM_ACTOR;
            const displayName = isHiveThread ? "THE HIVE" : getConversationDisplayName(thread, vendorActorId || uid, participantActors);
            const otherActor = isHiveThread ? null : getOtherActor(thread);
            const isSelected = activeConv?.id === thread.id;

            const handleSelectConversation = async () => {
              setActiveConv(thread);

              if (isHiveThread) {
                // Load messages from ALL system conversations
                const allSystemIds = systemConvs.map(c => c.id);
                const { data: systemMessages } = await supabase
                  .from('messages')
                  .select('id, conversation_id, sender_actor_id, content, message_type, product_data, created_at')
                  .in('conversation_id', allSystemIds)
                  .order('created_at', { ascending: true });
                setMessages(systemMessages || []);
              } else {
                // Load messages from ALL conversations with this customer
                const allConvIds = thread.allConvIds || [thread.id];
                const { data: allMessages } = await supabase
                  .from('messages')
                  .select('id, conversation_id, sender_actor_id, content, message_type, product_data, created_at')
                  .in('conversation_id', allConvIds)
                  .order('created_at', { ascending: true });
                setMessages(allMessages || []);
              }
            };
            return (
              <button key={thread.id} onClick={handleSelectConversation}
                className={`w-full flex items-center gap-3 px-4 py-3 border-b border-border/30 transition-colors text-left ${
                  isSelected ? "bg-primary/8" : "hover:bg-secondary/50"}`}>
                {/* Avatar: Hive or Customer */}
                <div style={{
                  width: '44px',
                  height: '44px',
                  borderRadius: '50%',
                  background: isHiveThread ? '#f0e6d3' : '#f0e6d3',
                  border: '1px solid #B37C1C',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#B37C1C',
                  fontWeight: 700,
                  fontSize: '16px',
                  flexShrink: 0,
                  position: 'relative',
                  overflow: 'hidden'
                }}>
                  {isHiveThread ? (
                    <img src={hiveLogo} alt="The Hive" style={{
                      width: '100%',
                      height: '100%',
                      objectFit: 'cover'
                    }} />
                  ) : (
                    displayName === "Guest" || displayName === "Customer" ? (
                      <User size={20} style={{ color: "#B37C1C" }} />
                    ) : (
                      displayName.charAt(0).toUpperCase()
                    )
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold text-sm text-foreground truncate">{displayName}</p>
                    <span className="text-[10px] text-muted-foreground whitespace-nowrap ml-2">
                      {formatTime(thread.last_message_at)}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground truncate mt-0.5">
                    {isHiveThread
                      ? "Order notifications & updates"
                      : (thread.last_message
                        ? thread.last_message.substring(0, 40) +
                          (thread.last_message.length > 40 ? "..." : "")
                        : "")}
                  </p>
                  <div className="flex gap-1.5 mt-1">
                    {thread.context_order_id && (
                      <Badge variant="secondary" className="text-[10px] px-1.5 py-0 border-0"
                        style={{ backgroundColor: "#0F1A35", color: "#FFFBF2" }}>
                        📦 Order #{thread.context_order_id}
                      </Badge>
                    )}
                  </div>
                </div>
              </button>
            );
          })
        )}
      </ScrollArea>
    </div>
  );

  // ---- CHAT PANEL ----
  const ChatPanel = () => {
    if (!activeConv) {
      return (
        <div className="flex-1 flex flex-col items-center justify-center bg-secondary/20 text-muted-foreground gap-3">
          <MessageSquare size={56} className="opacity-30" />
          <p className="text-base font-medium">Select a conversation</p>
          <p className="text-xs">Choose from the inbox to start chatting</p>
        </div>
      );
    }

    const isHiveThread = activeConv.participant_1 === SYSTEM_ACTOR || activeConv.participant_2 === SYSTEM_ACTOR;
    const other = isHiveThread ? null : getOtherProfile(activeConv);
    const otherActor = isHiveThread ? null : getOtherActor(activeConv);
    const displayName = isHiveThread ? "THE HIVE" : getConversationDisplayName(activeConv, vendorActorId || uid, participantActors);
    const headerName = displayName;
    const headerSubtitle = isHiveThread ? "Order notifications & updates" : "Online";

    return (
      <div className="flex-1 flex flex-col h-full bg-background/60 relative">
        {/* Order state overlay */}
        <OrderStateOverlay state={orderState} />

        {/* Chat header */}
        <div className="flex items-center gap-3 px-4 py-3 border-b border-border bg-card/90 backdrop-blur-sm">
          {isMobile && (
            <button onClick={() => setActiveConv(null)} className="p-1.5 rounded-lg hover:bg-secondary text-foreground mr-1">
              <ArrowLeft size={20} />
            </button>
          )}
          <div style={{
            width: '40px',
            height: '40px',
            borderRadius: '50%',
            background: isHiveThread ? '#f0e6d3' : '#f0e6d3',
            border: '1px solid #B37C1C',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#B37C1C',
            fontWeight: 700,
            fontSize: '14px',
            flexShrink: 0,
            overflow: 'hidden'
          }}>
            {isHiveThread ? (
              <img src={hiveLogo} alt="The Hive" style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover'
              }} />
            ) : (displayName === "Guest" || displayName === "Customer" ? (
              <User size={16} style={{ color: "#B37C1C" }} />
            ) : (
              displayName.charAt(0).toUpperCase()
            ))}
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-sm text-foreground truncate">{headerName}</p>
            <div className="flex items-center gap-1.5">
              {!isHiveThread && <span className="w-2 h-2 rounded-full bg-green-500 inline-block" />}
              <p className="text-[10px] text-muted-foreground">{headerSubtitle}</p>
            </div>
          </div>
          {!isHiveThread && (otherActor?.phone || other?.phone) && (
            <a href={`tel:${otherActor?.phone || other?.phone}`}
              className="flex items-center justify-center w-10 h-10 rounded-full transition-colors"
              style={{ backgroundColor: "#B37C1C" }}>
              <Phone size={18} color="#FFFBF2" />
            </a>
          )}
        </div>

        {/* Messages body */}
        <ScrollArea className="flex-1 px-4 py-4">
          <div className="space-y-2 max-w-2xl mx-auto">
            {messages.length === 0 && (
              <div style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                height: '100%',
                gap: '12px',
                color: '#999',
                padding: '40px'
              }}>
              </div>
            )}
            {messages.map((msg, index) => {
              // For customers/guests viewing the Messages page: their messages are on the right
              // For vendors viewing their studio: vendor messages are on the right
              const isCustomerOrGuest = !vendorActorId && context.authMode !== "user";

              let isMine = false;
              if (isCustomerOrGuest) {
                // Customer/guest mode: show their own messages (from context.authIdentifier or uid) on the right
                isMine = msg.sender_id === (uid || context.authIdentifier);
              } else if (vendorActorId) {
                // Vendor mode (retailer studio): show vendor's messages on the right
                isMine = msg.sender_id === vendorActorId;
              }

              const isSystemMessage = msg.sender_actor_id === SYSTEM_BOT_ID || msg.message_type === "system" || msg.message_type === "system_receipt" || msg.message_type === "retailer_notification";

              // FIX 4: Only show system messages in Hive thread, not in customer threads
              if (isSystemMessage && !isHiveThread) {
                return null;
              }

              // System / bot message - receipt card (only in Hive thread)
              if (isSystemMessage && isHiveThread) {
                const orderMatch = msg.content?.match(/Order #(\d+)/);
                const msgOrderId = orderMatch ? parseInt(orderMatch[1]) : null;
                const customerInfo = msgOrderId
                  ? orderCustomerMap[msgOrderId]
                  : null;

                const displayName = customerInfo?.name
                  ? customerInfo.name
                      .split(' ')
                      .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
                      .join(' ')
                  : null;
                const displayPhone = customerInfo?.phone || null;

                return (
                  <div key={msg.id} className="flex justify-center">
                    <div style={{
                      background: '#FFFBF2',
                      border: '1.5px solid #B37C1C',
                      borderRadius: '12px',
                      padding: '14px 16px',
                      margin: '8px 0',
                      maxWidth: '85%',
                      userSelect: 'text'
                    }}>
                      <div style={{
                        fontSize: '13px',
                        fontWeight: 700,
                        color: '#B37C1C',
                        marginBottom: '8px'
                      }}>
                        🐝 THE HIVE
                      </div>
                      <p style={{
                        fontSize: '14px',
                        color: '#0F1A35',
                        margin: 0,
                        lineHeight: '1.5',
                        marginBottom: '10px',
                        userSelect: 'text',
                        cursor: 'text'
                      }}>
                        {msg.content}
                      </p>
                      {(displayName || displayPhone) && (
                        <div style={{
                          borderTop: '1px solid #E8D5A3',
                          paddingTop: '8px',
                          marginTop: '8px',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '2px'
                        }}>
                          {displayName && (
                            <div style={{ fontSize: '12px', color: '#555' }}>
                              👤 {displayName}
                            </div>
                          )}
                          {displayPhone && (
                            <div style={{ fontSize: '12px', color: '#555' }}>
                              📞 {displayPhone}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              }

              // Product card
              if (msg.message_type === "product" && msg.product_data) {
                const pd = msg.product_data;
                return (
                  <div key={msg.id} className={`flex ${isMine ? "justify-end" : "justify-start"}`}>
                    <div className="rounded-2xl overflow-hidden border border-border/40 max-w-[260px] shadow-sm"
                      style={{ backgroundColor: isMine ? "#B37C1C" : "#FFFFFF" }}>
                      {pd.image_url && (
                        <img src={pd.image_url as string} alt="" className="w-full h-32 object-cover" />
                      )}
                      <div className="p-3">
                        <p className="font-semibold text-sm"
                          style={{ color: isMine ? "#FFFBF2" : "#0F1A35" }}>
                          {pd.product_name as string}
                        </p>
                        <p className="text-xs mt-0.5"
                          style={{ color: isMine ? "rgba(255,251,242,0.8)" : "rgba(15,26,53,0.6)" }}>
                          K{pd.price as number}
                        </p>
                        <button className="mt-2 w-full text-xs font-bold py-1.5 rounded-lg"
                          style={{
                            backgroundColor: isMine ? "#FFFBF2" : "#B37C1C",
                            color: isMine ? "#B37C1C" : "#FFFBF2",
                          }}>
                          ⚡ View Item
                        </button>
                      </div>
                      <div className="px-3 pb-1.5 text-right">
                        <span className="text-[9px]"
                          style={{ color: isMine ? "rgba(255,251,242,0.6)" : "rgba(15,26,53,0.4)" }}>
                          {formatTime(msg.created_at)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              }

              // Text bubble - FIX 4: Updated styling
              return (
                <div key={msg.id} className={`flex ${isMine ? "justify-end" : "justify-start"}`}>
                  <div className="max-w-[75%] px-4 py-2.5 shadow-sm"
                    style={{
                      backgroundColor: isMine ? "#B37C1C" : "#f0e6d3",
                      color: isMine ? "#FFFBF2" : "#1a1a1a",
                      borderRadius: isMine ? "18px 18px 4px 18px" : "18px 18px 18px 4px",
                    }}>
                    <p className="text-sm leading-relaxed whitespace-pre-wrap">{msg.content}</p>
                    <p className="text-[9px] mt-1 text-right" style={{ opacity: 0.6 }}>
                      {formatTime(msg.created_at)}
                    </p>
                  </div>
                </div>
              );
            })}
            <div ref={chatEndRef} />
          </div>
        </ScrollArea>

        {/* Input area - FIX 4: Only show for customer threads, not Hive */}
        {!isHiveThread && (
          <div className="border-t border-border bg-card/90 backdrop-blur-sm px-3 py-3">
            <div className="flex items-center gap-2 max-w-2xl mx-auto">
              <button onClick={() => setAttachOpen(true)}
                className="p-2.5 rounded-full hover:bg-secondary text-muted-foreground transition-colors"
                title="Attach Product">
                <Paperclip size={20} />
              </button>
              <Input ref={inputRef} placeholder="Type a message…" value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && handleSend()}
                className="flex-1 bg-secondary/50 border-border/40 text-sm" />
              <button onClick={handleSend} disabled={!draft.trim() || sending}
                className="flex items-center justify-center w-10 h-10 rounded-full transition-all disabled:opacity-40"
                style={{ backgroundColor: "#B37C1C" }}>
                <Send size={18} color="#FFFBF2" />
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  const mobileContent = (
    <div className="h-screen flex flex-col relative">
      <AnimatePresence mode="wait">
        {activeConv ? (
          <motion.div key="chat" initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }}
            transition={{ type: "spring", damping: 28, stiffness: 280 }}
            className="absolute inset-0 z-20 flex flex-col">
            <ChatPanel />
          </motion.div>
        ) : (
          <motion.div key="inbox" initial={{ x: "-100%" }} animate={{ x: 0 }} exit={{ x: "-100%" }}
            transition={{ type: "spring", damping: 28, stiffness: 280 }}
            className="absolute inset-0 z-10 flex flex-col">
            <InboxPanel />
          </motion.div>
        )}
      </AnimatePresence>
      <AttachProductModal open={attachOpen} onClose={() => setAttachOpen(false)} onSelect={handleAttachProduct} />
    </div>
  );

  const desktopContent = (
    <div className="h-screen flex relative">
      <div className="relative z-10 w-[360px] shrink-0 border-r border-border flex flex-col">
        <InboxPanel />
      </div>
      <div className="relative z-10 flex-1 flex flex-col">
        <ChatPanel />
      </div>
      <AttachProductModal open={attachOpen} onClose={() => setAttachOpen(false)} onSelect={handleAttachProduct} />
    </div>
  );

  const content = isMobile ? mobileContent : desktopContent;

  // Check if being rendered inside customer dashboard
  const isInsideCustomerDashboard = location.pathname.includes("customer-dash");

  // Only wrap in sidebar if not inside customer dashboard (always show for /retailer-studio/messages)
  if (!isInsideCustomerDashboard) {
    return <RetailerStudioSidebar>{content}</RetailerStudioSidebar>;
  }

  return content;
};

export default Messages;
