# Phase 1: Real-time Data Flow Audit

**Status:** Complete  
**Date:** 2026  

---

## 1. Current Real-time Architecture

### 1.1 Subscription Setup
```typescript
// In useDualStateMessaging.ts
const subscription = supabase
  .from('messages')
  .on('*', (payload) => {
    // Handle INSERT, UPDATE, DELETE
  })
  .subscribe();

// On unmount
subscription.unsubscribe();
```

### 1.2 Real-time Table Publications
Both tables are published to Supabase realtime:
```sql
ALTER PUBLICATION supabase_realtime ADD TABLE public.conversations;
ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
```

### 1.3 Current Limitations
- ⚠️ **Single global subscription** - All messages trigger callback
  - No filtering at subscription level
  - Client filters in-memory
  - Inefficient for users with many conversations

- ⚠️ **No conversation subscription** - Can't watch for new conversations in list
  - Conversation list doesn't auto-update when new conversation created
  - User must refresh manually

- ⚠️ **No presence tracking** - Can't see if user is online/typing
  - No typing indicators
  - No "read" status broadcast

---

## 2. Message Loading & Subscription Flow

### 2.1 Step-by-Step Real-time Flow

```
┌─────────────────────────────────────────────────────────┐
│ USER SELECTS CONVERSATION                               │
└─────────────────────────────────────────────────────────┘
                          ↓
              [useDualStateMessaging.loadMessages()]
                          ↓
        ┌─────────────────────────────────────┐
        │ Query messages table                 │
        │ WHERE conversation_id = activeConv   │
        │ ORDER BY created_at ASC              │
        └─────────────────────────────────────┘
                          ↓
            [Render message thread] ← Scroll to bottom
                          ↓
        ┌─────────────────────────────────────┐
        │ [useDualStateMessaging.subscribe()]  │
        │ supabase.from('messages')            │
        │   .on('INSERT|UPDATE|DELETE', cb)   │
        │   .subscribe()                       │
        └─────────────────────────────────────┘
                          ↓
    ┌─────────────────────────────────────────────────────┐
    │ REAL-TIME EVENTS RECEIVED (ANY MESSAGE, ANY USER)   │
    └─────────────────────────────────────────────────────┘
                          ↓
            [Client-side filtering]
        Does event match activeConv.id?
            ↓ YES           ↓ NO
        Update state    Ignore


┌─────────────────────────────────────────────────────────┐
│ USER SENDS MESSAGE                                      │
└─────────────────────────────────────────────────────────┘
                          ↓
            [supabase.rpc('send_conversation_message')]
                          ↓
        ┌─────────────────────────────────────┐
        │ Server validates & inserts           │
        │ message + updates last_message       │
        └─────────────────────────────────────┘
                          ↓
        ┌─────────────────────────────────────┐
        │ Trigger broadcasts via REALTIME      │
        │ - messages.INSERT event              │
        │ - conversations.UPDATE event         │
        └─────────────────────────────────────┘
                          ↓
        Both sender & receiver get notified
        in real-time (if subscribed)
```

### 2.2 Subscription Cleanup
```typescript
// In useDualStateMessaging.ts
useEffect(() => {
  return () => {
    // On component unmount or conversation change
    if (realtimeChannelsRef.current.has(conversationId)) {
      const channel = realtimeChannelsRef.current.get(conversationId);
      channel.unsubscribe();
      realtimeChannelsRef.current.delete(conversationId);
    }
  };
}, [conversationId]);
```

---

## 3. Conversation List Subscription (Missing)

### 3.1 Current Limitation
The conversation list does NOT subscribe to real-time updates. This means:

```
User A sends message to Vendor
  ↓
Vendor's conversation list doesn't update
  ↓
Vendor must refresh page to see new message in list
  ↓
Even though message thread updates in real-time
```

### 3.2 Proposed Solution
```typescript
// Subscribe to conversations that involve the current user
const conversationSubscription = supabase
  .from('conversations')
  .on('*', (payload) => {
    // Re-fetch conversation list or update in-memory
    if (payload.eventType === 'UPDATE') {
      // new last_message detected
      updateConversationList();
    }
  })
  .subscribe();
```

**Challenge:** Filtering by participant at subscription level not supported  
**Workaround:** Subscribe to all conversations, filter in callback

---

## 4. Actor/Profile Data Hydration

### 4.1 Current Flow
```
[Load conversations with participant_a, participant_b]
                          ↓
        [Identify unknown actor IDs]
                          ↓
    [Query actors table by ID] ← Can batch
                          ↓
[For each vendor actor, query store by store_id]
                          ↓
    [Fetch store name/logo/details]
                          ↓
        [Render conversation list with metadata]
```

### 4.2 Data Structure Gaps
```typescript
// Current: Only stores actor ID, not full actor metadata
interface Conversation {
  participant_1: string;  // Just UUID
  participant_2: string;  // Just UUID
  // Missing: actor type, role, profile info
}

// Needed: Store actor metadata in conversation for faster rendering
interface ConversationWithActors {
  conversation_id: UUID;
  participant_1_id: UUID;
  participant_1_name: string;  // Denormalized
  participant_1_logo: string;  // Denormalized
  participant_2_id: UUID;
  participant_2_name: string;
  participant_2_logo: string;
}
```

### 4.3 Performance Issues
| Operation | Current | Cost |
|-----------|---------|------|
| Load 100 conversations | N/A | 100 queries (1 per conversation) |
| + Actor metadata | N/A | 50 more queries (batched) |
| Total latency | ~1000-2000ms | Too slow |

**Optimization**: Store actor metadata in conversations table as JSONB or use database views.

---

## 5. Message Filtering Logic

### 5.1 Current Implementation
```typescript
// In useDualStateMessaging.ts
const subscription = supabase
  .from('messages')
  .on('INSERT', (payload) => {
    const newMessage = payload.new;
    
    // Filter: Only include if conversation_id matches
    if (newMessage.conversation_id === activeConversationId) {
      setMessages(prev => [...prev, newMessage]);
    }
  })
  .subscribe();
```

### 5.2 Issues
- ⚠️ **No server-side filtering** - All message events sent to all clients
- ⚠️ **Client processes every message** - Even messages from other conversations
- ⚠️ **Network inefficiency** - Unnecessary events cross the wire
- ⚠️ **Scaling issue** - With 1M messages/day, each client processes all

### 5.3 Proposed Optimization
```typescript
// Supabase Realtime v2 with filter support (when available)
const subscription = supabase
  .channel('messages')
  .on(
    'postgres_changes',
    {
      event: 'INSERT',
      schema: 'public',
      table: 'messages',
      filter: `conversation_id=eq.${activeConversationId}` // Server-side filtering
    },
    (payload) => {
      setMessages(prev => [...prev, payload.new]);
    }
  )
  .subscribe();
```

---

## 6. Message Type Handling

### 6.1 Current Message Types
```typescript
message_type values:
- 'text'        // Regular user message
- 'system'      // System message (order updates, etc.)
- (others?)     // Not documented
```

### 6.2 Proposed Message Types
```typescript
type MessageType = 
  | 'text'                    // User-typed message
  | 'product'                 // Product reference/quote
  | 'attachment'              // File/image attachment
  | 'order_update'            // System: Order status
  | 'delivery_update'         // System: Rider update
  | 'refund_notification'     // System: Payment
  | 'typing_indicator'        // Transient (not stored)
  | 'read_receipt'            // Transient (not stored)
  | 'system_alert';           // System: General notification
```

### 6.3 Special Handling
- `typing_indicator` + `read_receipt` → Don't store in DB, use transient channel
- `system_*` → Filter display vs. text messages
- `attachment` → Query attachment table for metadata

---

## 7. Connection Health Monitoring

### 7.1 Current Status
❌ **Not implemented** - No monitoring of WebSocket connection health

### 7.2 Proposed Monitoring
```typescript
const [connectionStatus, setConnectionStatus] = useState<'connected' | 'disconnected' | 'reconnecting'>('connected');

useEffect(() => {
  const subscription = supabase
    .getRealtimeClient()
    .on('CONNECT', () => setConnectionStatus('connected'))
    .on('DISCONNECT', () => setConnectionStatus('disconnected'))
    .on('RECONNECTING', () => setConnectionStatus('reconnecting'))
    .subscribe();

  return () => {
    subscription.unsubscribe();
  };
}, []);
```

### 7.3 Graceful Fallback
```typescript
// If real-time disconnects, fall back to polling
if (connectionStatus === 'disconnected') {
  const pollInterval = setInterval(() => {
    loadMessages(); // Refresh from server
  }, 5000); // Every 5 seconds
  
  return () => clearInterval(pollInterval);
}
```

---

## 8. Scaling Considerations

### 8.1 Current Limits
| Metric | Current | Limit |
|--------|---------|-------|
| Concurrent connections | Untested | Supabase plan-dependent |
| Messages/sec | Untested | Database I/O limited |
| Subscriptions/user | 1 per active conversation | Reasonable |
| Broadcast overhead | All messages to all clients | High |

### 8.2 Scaling Strategy
1. **Short-term (MVP):** Keep current approach, monitor metrics
2. **Medium-term:** Implement server-side filtering (Realtime v2)
3. **Long-term:** Consider edge-based caching (Cloudflare, etc.)

---

## 9. Security in Real-time

### 9.1 Current Risks
- ⚠️ **No RLS on realtime events** - Any client can subscribe to any conversation
- ⚠️ **No authentication check** - Guest and auth mixed without verification
- ⚠️ **Message broadcast unencrypted** - Transit encryption only (HTTPS)

### 9.2 Proposed Safeguards
```typescript
// Before subscribing to a conversation
const canAccessConversation = async (conversationId: UUID) => {
  const { data: conversation } = await supabase
    .from('conversations')
    .select('participant_1, participant_2')
    .eq('id', conversationId)
    .single();
  
  return (
    conversation.participant_1 === currentUserId ||
    conversation.participant_2 === currentUserId
  );
};
```

---

## 10. Debouncing & Performance Optimizations

### 10.1 Issue: Conversation List Updates
Every message triggers a conversation list update (last_message change)

```
User types: "H"        → Update conversation (1 message)
User types: "He"       → Update conversation (2 messages)
User types: "Hello"    → Update conversation (3 messages)
User sends             → Final message (4 messages)

Result: 4 conversation update events in 5 seconds
```

### 10.2 Solution: Debounce Conversation Refresh
```typescript
const debouncedRefreshConversation = useCallback(
  debounce(() => {
    refreshConversationList();
  }, 500), // Wait 500ms for burst of updates
  []
);

const subscription = supabase
  .from('conversations')
  .on('UPDATE', (payload) => {
    debouncedRefreshConversation();
  })
  .subscribe();
```

### 10.3 Solution: Batch Read Receipts
Instead of sending read receipt for each message:
```typescript
// Debounce: Every 2 seconds, mark all visible messages as read
const sendBatchReadReceipts = useCallback(
  debounce(() => {
    const visibleMessageIds = messages
      .filter(m => isInViewport(m))
      .map(m => m.id);
    
    supabase.rpc('mark_messages_read', {
      p_message_ids: visibleMessageIds,
      p_user_id: currentUserId
    });
  }, 2000),
  [messages]
);
```

---

## 11. Architecture Diagram

```
┌──────────────────────────────────────────────────────────────┐
│ CLIENT (Browser)                                             │
├──────────────────────────────────────────────────────────────┤
│                                                               │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │ useDualStateMessaging (Custom Hook)                     │ │
│  │ - Manages conversations & messages state                │ │
│  │ - Handles subscriptions lifecycle                       │ │
│  │ - Filters events (client-side)                          │ │
│  └─────────────────────────────────────────────────────────┘ │
│                          ↕ (state updates)                   │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │ UI Components                                           │ │
│  │ - ConversationList                                      │ │
│  │ - MessageThread                                         │ │
│  │ - MessageInput                                          │ │
│  └─────────────────────────────────────────────────────────┘ │
│                                                               │
└──────────────────────────────────────────────────────────────┘
                   ↓ HTTP (RPC calls)
                   ↓ WebSocket (Realtime)
┌──────────────────────────────────────────────────────────────┐
│ SUPABASE (Backend)                                           │
├──────────────────────────────────────────────────────────────┤
│                                                               │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐       │
│  │ Realtime     │  │ PostgreSQL   │  │ RPC          │       │
│  │ Server       │  │ Database     │  │ Functions    │       │
│  │              │  │              │  │              │       │
│  │ - WebSocket  │  │ conversations│  │ - get_or_    │       │
│  │ - Broadcast  │  │ messages     │  │   create...  │       │
│  │ - Filtering  │  │ actors       │  │ - send_msg   │       │
│  │   (missing)  │  │ stores       │  │ - mark_read  │       │
│  └──────────────┘  └──────────────┘  └──────────────┘       │
│         ↑                  ↑                  ↑               │
│         └──────────────────┼──────────────────┘               │
│                            │                                  │
│                      Triggers on INSERT/UPDATE               │
│                                                               │
└──────────────────────────────────────────────────────────────┘
```

---

## 12. Summary: Current vs. Proposed

| Aspect | Current | Proposed |
|--------|---------|----------|
| Conversation subscription | ❌ Missing | ✅ Real-time list updates |
| Message filtering | ❌ Client-side | ✅ Server-side (Realtime v2) |
| Typing indicators | ❌ Missing | ✅ Presence channel |
| Read receipts | ❌ Missing | ✅ Transient events |
| Connection health | ❌ Missing | ✅ Monitor + fallback |
| Debouncing | ❌ Missing | ✅ Batch updates |
| Actor data cache | ❌ Missing | ✅ Conversation denormalization |
| Encryption in transit | ✅ HTTPS | ✅ HTTPS (no change needed) |

---

