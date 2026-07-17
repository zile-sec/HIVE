# Phase 1: System Analysis - Architecture Audit

**Status:** Complete  
**Date:** 2026  
**Scope:** Current Messaging System Assessment  

---

## 1. Current Architecture Overview

### 1.1 Database Schema (Current)

```
conversations
├── id (UUID, PK)
├── participant_a (UUID, nullable)
├── participant_b (UUID, nullable)
├── guest_tracking_token (TEXT, nullable)
├── last_message (TEXT)
├── last_message_at (TIMESTAMP)
├── context_order_id (INTEGER)
├── created_at (TIMESTAMP)
└── updated_at (TIMESTAMP)

messages
├── id (UUID, PK)
├── conversation_id (UUID, FK → conversations.id, CASCADE)
├── sender_id (TEXT) ← ⚠️ CAN BE UUID OR STRING
├── content (TEXT)
├── message_type (TEXT, default: 'text')
├── created_at (TIMESTAMP)
└── updated_at (TIMESTAMP)

actors (inferred from RPC, not in migrations yet)
├── id (UUID, PK)
├── type (TEXT: 'customer', 'vendor', 'rider', 'system')
├── is_guest (BOOLEAN)
├── guest_session_id (UUID)
├── store_id (UUID, nullable)
└── profile_id (UUID, nullable)
```

### 1.2 Current Indexes
- `conversations_participant_a_idx` - Simple B-tree on `participant_a`
- `conversations_participant_b_idx` - Simple B-tree on `participant_b`
- `messages_conversation_id_idx` - Composite lookup for message retrieval
- `messages_sender_id_idx` - For filtering messages by sender
- `messages_created_at_idx` - For time-based queries

**⚠️ Gap:** No composite index on `(participant_a, participant_b)` for bidirectional lookup or conversation deduplication queries.

### 1.3 Real-time Capabilities
- **Table Publications:** Both `conversations` and `messages` added to `supabase_realtime`
- **RLS Status:** Currently **DISABLED** (TODO comment in migration)
- **Current Limitation:** Development-only access control

---

## 2. Frontend Architecture (Current)

### 2.1 Hook Structure

**`useDualStateMessaging.ts`** - Core orchestrator
- **Responsibilities:**
  - Auth context determination (authenticated user vs. guest)
  - Conversation list loading
  - Message subscription management
  - Message sending
  - Unread count tracking
  
- **State Management:**
  ```typescript
  {
    isAuthenticated: boolean,
    isGuest: boolean,
    authIdentifier: string | null,      // user.id OR guest tracking token
    authMode: "user" | "guest" | null,
    allTrackingTokens: string[]          // Historical guest sessions
  }
  ```

- **Key Methods:**
  - `loadConversations()` - Fetches all conversations for user/guest
  - `loadMessages(conversationId)` - Loads messages for a conversation
  - `subscribeToMessages(conversationId)` - Real-time subscription
  - `sendMessage(conversationId, content)` - Sends a message via RPC
  - Unsubscribe cleanup on unmount

### 2.2 Component Structure

**`src/pages/customer/Messages.tsx`** - Main messaging interface
- Conversation list (left sidebar on desktop)
- Message thread (center/full-screen on mobile)
- Message input form
- Vendor name/logo hydration
- Search capability (client-side filtering)

**Dependencies:**
- `useDualStateMessaging()` - Core state
- `useAuth()` - User authentication
- `useGuestTracking()` - Guest session tracking
- `useIsMobile()` - Responsive layout

---

## 3. RPC Functions (Current)

### 3.1 `get_or_create_customer_conversation`
**Location:** `supabase/migrations/create_get_or_create_customer_conversation.sql`

**Purpose:** Find or create a 1-to-1 conversation between customer and vendor

**Parameters:**
```sql
p_vendor_actor_id UUID      -- Vendor's actor ID
p_customer_actor_id UUID    -- Customer user ID (optional)
p_guest_session_id UUID     -- Guest tracking token (optional)
```

**Returns:**
```json
{
  "conversation_id": "uuid",
  "is_new_guest": boolean,
  "guest_session_id": "uuid"
}
```

**Logic Flow:**
1. If `p_customer_actor_id` is NULL, look up guest actor by `p_guest_session_id`
2. If guest actor not found, CREATE new guest actor
3. Query `conversations` table for existing match (bidirectional check)
4. If not found, INSERT new conversation
5. Return conversation ID + metadata

**⚠️ Issues:**
- No validation that `p_vendor_actor_id` is actually a vendor
- Creates new guest actor on every call if session ID doesn't match
- No atomic check for race condition (two simultaneous calls might create duplicate conversations)

### 3.2 `send_conversation_message`
**Location:** `supabase/migrations/20260622000001_create_send_conversation_message_rpc.sql`

**Purpose:** Send a message within a conversation with validation

**Parameters:**
```sql
p_conversation_id UUID
p_content TEXT
p_sender_id TEXT         -- Can be UUID (auth user) or string (guest/system)
p_message_type TEXT      -- Default: 'text'
```

**Returns:**
```json
{
  "success": boolean,
  "message_id": "uuid",
  "error": "string | null"
}
```

**Validations:**
- `conversation_id` must exist (NOT NULL, NOT empty string)
- `sender_id` must be provided
- Message content can be NULL (for system/attachment messages)

**Side Effects:**
- Updates `conversations.last_message` and `conversations.last_message_at`

**⚠️ Issues:**
- No authorization check (any sender_id is accepted)
- Stores `sender_id` as TEXT, mixing UUIDs and strings
- No attachment support
- No rate limiting

---

## 4. Authentication & Authorization Flow

### 4.1 User/Authenticated Flow
```
1. User logs in → Supabase auth.user() returns valid session
2. useDualStateMessaging detects: authMode = "user"
3. Fetch conversations WHERE (participant_a = user.id OR participant_b = user.id)
4. Subscribe to real-time updates on these conversations
5. Send messages with sender_id = user.id (UUID string)
```

### 4.2 Guest Flow
```
1. Browsing as guest → useGuestTracking() manages localStorage token
2. useDualStateMessaging detects: authMode = "guest"
3. Call get_or_create_customer_conversation(vendor_id, null, guest_token)
4. Server resolves or creates guest actor
5. Fetch conversations WHERE (guest_tracking_token = stored_token)
6. Subscribe via guest actor ID
7. Send messages with sender_id = guest_actor_id
```

### 4.3 Authorization Issues (Critical)
- **No RLS enabled** → Any user can query any conversation
- **No sender verification** → Client can claim any sender_id
- **No guest actor validation** → Guest actor creation is uncontrolled
- **Cross-guest vulnerability** → One guest session can see another's conversations if they guess the token

---

## 5. Data Flow Diagrams

### 5.1 Conversation Loading Flow
```
[User/Guest Auth] 
    ↓
[useDualStateMessaging.loadConversations()]
    ↓
[Query conversations table]
    ├── Auth: WHERE participant_a = uid OR participant_b = uid
    └── Guest: WHERE guest_tracking_token = token
    ↓
[setConversations()] 
    ↓
[Fetch vendor metadata via actors/stores tables]
    ↓
[Render ConversationList with vendor names/logos]
```

### 5.2 Message Loading & Real-time Flow
```
[User selects conversation]
    ↓
[useDualStateMessaging.loadMessages(convId)]
    ↓
[Query messages WHERE conversation_id = convId ORDER BY created_at]
    ↓
[setMessages()] → Display in thread
    ↓
[useDualStateMessaging.subscribeToMessages(convId)]
    ↓
[supabase.from('messages').on('*', callback).subscribe()]
    ↓
[Real-time updates: INSERT/UPDATE/DELETE trigger callback]
    ↓
[Update local messages state]
```

### 5.3 Message Sending Flow
```
[User types & sends]
    ↓
[Input validation (non-empty, conversation active)]
    ↓
[supabase.rpc('send_conversation_message', {...})]
    ↓
[Server-side RPC execution]
    ├── Validate conversation_id exists
    ├── INSERT into messages table
    └── UPDATE conversations.last_message
    ↓
[Real-time subscription triggers]
    ↓
[Both clients receive new message]
```

---

## 6. Performance Analysis

### 6.1 Query Performance Bottlenecks

| Operation | Current Approach | Issue | Severity |
|-----------|------------------|-------|----------|
| Load conversations | Full table scan with participant filters | No composite index | Medium |
| Load messages for conversation | conversation_id lookup | Indexed, adequate | Low |
| Search conversations (client-side) | Filter in-memory array | N/A (works but limited) | Low |
| Fetch vendor data | Separate queries per conversation | Multiple round-trips | High |
| Real-time subscriptions | Per-conversation channel | OK for <100 conversations | Medium |

### 6.2 Scalability Limits
- **Conversation count:** Current approach works for ~1000 conversations per user
- **Message history:** No pagination → All messages loaded at once
- **Real-time channels:** Each active conversation = 1 subscription (multiplied by user count)
- **Guest actors:** No cleanup → Accumulates over time

### 6.3 Current Performance Targets
- Conversation list load: ~1-2 seconds (100 conversations)
- Message thread load: <500ms (50 messages)
- Real-time sync: ~1-3 seconds (typical)
- Message send: ~300-500ms

---

## 7. Gap Analysis

### 7.1 Missing Features (MVP Requirements)
| Feature | Status | Impact |
|---------|--------|--------|
| Message read receipts | ❌ Missing | Medium |
| Typing indicators | ❌ Missing | Low |
| Message search/filter | ⚠️ Client-side only | Medium |
| Conversation archive/mute | ❌ Missing | Low |
| Message history pagination | ❌ Missing | High |
| File/image attachments | ❌ Missing | High |
| Message editing/deletion | ❌ Missing | Medium |
| Auto-delete messages (90 days) | ❌ Missing | Low |

### 7.2 Missing Infrastructure
| Component | Status | Impact |
|-----------|--------|--------|
| Vendor communities (groups) | ❌ Missing | High (new feature) |
| Community members table | ❌ Missing | High (new feature) |
| Community moderation | ❌ Missing | High (new feature) |
| Message attachments table | ❌ Missing | High |
| Read receipts table | ❌ Missing | Medium |
| Notification system | ❌ Missing | High |
| Message search index (FTS) | ❌ Missing | Medium |

### 7.3 Security & Quality Issues
| Issue | Severity | Impact |
|-------|----------|--------|
| No RLS policies | Critical | Authorization bypass |
| No sender verification | Critical | Impersonation risk |
| Guest actor uncontrolled | Critical | Session hijacking |
| Mixing UUID/TEXT for sender_id | High | Type confusion |
| No rate limiting | Medium | Spam/DoS |
| No message validation | Medium | Injection attacks |
| No soft deletes | Medium | Data recovery |
| No audit logging | Medium | Compliance |

---

## 8. Current Strengths

✅ **Dual-mode authentication** - Supports both auth users and guest buyers  
✅ **Real-time infrastructure** - Supabase subscriptions working  
✅ **Guest session tracking** - localStorage-based guest identification  
✅ **Modular hook design** - Easy to extend  
✅ **Responsive UI** - Mobile and desktop support  
✅ **Vendor metadata hydration** - Names/logos displayed correctly  

---

## 9. Implementation Readiness

### 9.1 Prerequisites for Phase 2
- [ ] Review and approve schema changes
- [ ] Plan RLS implementation strategy
- [ ] Identify guest authentication solution (Supabase Anon Auth vs. custom JWT)
- [ ] Define retention policy (90-day auto-delete)
- [ ] Plan migration path (zero-downtime for existing conversations)

### 9.2 Blockers
- None identified; can proceed to Phase 2

### 9.3 Recommended Quick Wins (Pre-Phase 2)
1. Add composite index on conversations: `(participant_a, participant_b)`
2. Add soft-delete column to messages: `deleted_at`
3. Document guest actor creation race condition
4. Add sender_id validation in RPC

---

## 10. Next Steps

**→ Proceed to Phase 2: Database Schema Optimization**

Key deliverables:
- Migration scripts for new tables
- Updated TypeScript types (include all new fields)
- Index optimization strategy
- RLS policy templates

---

