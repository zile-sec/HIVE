# Phase 1: User Flow Analysis - All Messaging Scenarios

**Status:** Complete  
**Date:** 2026  

---

## 1. Guest → Vendor (Anonymous Buyer)

### 1.1 Journey Map
```
[Browse Marketplace]
    ↓
[Click "Message Seller" on product]
    ↓
[Client generates guest session ID if missing] ← localStorage: hive_guest_session_id
    ↓
[Call get_or_create_customer_conversation(vendor_actor_id, null, guest_token)]
    ├── Server: Look up guest actor by session ID
    ├── Server: If not found, CREATE guest actor
    └── Server: Find or create conversation
    ↓
[Navigate to Messages page]
    ↓
[Load conversations WHERE guest_tracking_token = token]
    ↓
[Display vendor info (name, logo, store)]
    ↓
[Select conversation → Load messages]
    ↓
[Real-time subscription starts]
    ↓
[Can send messages (sender_id = guest_actor_id)]
    ↓
[Can continue as guest OR login] ← Conversion moment
```

### 1.2 Key Decision Points
1. **Session creation**: Automatic (client-side) vs. on-demand (server)
   - Current: On-demand (created by RPC if needed)
   - Impact: First message might take extra latency

2. **Guest → Auth conversion**: What happens to guest conversations?
   - Current: Orphaned (guest_tracking_token still exists)
   - Improvement needed: Merge or migrate conversations

3. **Multi-device support**: Can guest use same session on different devices?
   - Current: No (token stored in localStorage, device-specific)
   - Impact: Guest sessions don't sync across devices

### 1.3 Data Created
| Entity | Created By | Retention |
|--------|-----------|-----------|
| Guest actor | RPC (on first message) | Indefinite (no cleanup job) |
| Conversation | RPC | Indefinite |
| Messages | Client → RPC | 90 days (proposed) |

### 1.4 Pain Points
❌ No way to upgrade guest → auth without manual intervention  
❌ No device-agnostic guest identification  
❌ First message can be slow if guest actor needs creation  
❌ No notification for seller (message arrives silently)

---

## 2. Customer → Vendor (Authenticated User)

### 2.1 Journey Map
```
[User is logged in] ← auth.user() exists
    ↓
[Navigate to Messages OR browse marketplace]
    ↓
[For marketplace: Click "Message Seller"]
    ├── Call get_or_create_customer_conversation(vendor_actor_id, user_id, null)
    └── Server: Find or create conversation with user_id as participant
    ↓
[For Messages page: Load conversations]
    ├── Query conversations WHERE participant_a = user_id OR participant_b = user_id
    └── Deduplicate by grouping both directions
    ↓
[Select conversation → Load messages]
    ↓
[Real-time subscription starts]
    ↓
[Can send/receive messages as authenticated user]
    ↓
[Conversation persists after logout/login]
```

### 2.2 Key Decision Points
1. **Conversation lookup**: participant_a vs. participant_b?
   - Current: Both directions checked (bidirectional), but stored arbitrarily
   - Issue: Duplicate conversations if created from both sides
   - Needs: Consistent ordering OR composite index with deduplication

2. **Cross-device sync**: Can auth user see conversations on multiple devices?
   - Current: Yes (queries by user_id, server-side)
   - Good: Works as expected

### 2.3 Data Created
| Entity | Created By | Retention |
|--------|-----------|-----------|
| Conversation | RPC (on first message) | Indefinite |
| Messages | Client → RPC | 90 days (proposed) |

### 2.4 Advantages vs. Guest
✅ Persistent across devices/logins  
✅ Tied to user account for accountability  
✅ Can receive push notifications  
✅ Can be searched in user profile

---

## 3. Vendor → Vendor (Team Messaging)

### 3.1 Journey Map (Future)
```
[Vendor is logged in as vendor actor]
    ↓
[Navigate to "Team Messages" or "Staff"]
    ↓
[Select team member (another vendor actor)]
    ↓
[Call get_or_create_customer_conversation(vendor_2_actor_id, vendor_1_actor_id, null)]
    ↓
[Load/send messages within conversation]
    ↓
[Both are identifiable as vendors]
```

### 3.2 Current Status
⚠️ **Partially supported** - RPC allows any actor_id, but UI doesn't distinguish vendor-to-vendor

### 3.3 Issues
❌ No role-based filtering (can't distinguish vendor from customer in conversation)  
❌ No team association in actor table  
❌ No notification routing for internal vs. external messages

---

## 4. Rider → Vendor/Customer (Delivery Updates)

### 4.1 Journey Map (Future)
```
[Rider accepts delivery gig]
    ↓
[System creates conversation (sender_id = SYSTEM_BOT_ID)]
    ├── Participant 1: Order customer
    └── Participant 2: Vendor (store owner)
    ↓
[Rider sends status updates as message_type = 'system']
    ├── "Rider picked up order"
    ├── "On the way"
    ├── "5 minutes away"
    ↓
[Both customer and vendor receive real-time notifications]
```

### 4.2 Current Status
⚠️ **Not fully implemented** - Requires:
- Rider actor type in actors table
- Order → Conversation linking (context_order_id field exists but unused)
- System message routing

### 4.3 Message Types (Proposed)
```typescript
'text'              // User-typed message
'product'           // Product reference
'order_update'      // System: Order status
'delivery_update'   // System: Rider location/status
'refund_notification'  // System: Payment
'system_alert'      // System: General alert
```

---

## 5. System → All (Notifications & Alerts)

### 5.1 Journey Map
```
[Order event occurs]
    ├── Order placed
    ├── Payment confirmed
    ├── Order shipped
    ├── Refund processed
    ↓
[System creates/finds conversation] ← Context: context_order_id
    ↓
[System sends message]
    ├── sender_id = SYSTEM_BOT_ID = "00000000-0000-0000-0000-000000000001"
    ├── message_type = 'order_update' | 'refund_notification'
    └── content = "Your order #123 has been confirmed"
    ↓
[Message appears in conversation thread]
    ↓
[Client displays with "System" badge or different styling]
```

### 5.2 Current Status
⚠️ **Partially working** - SYSTEM_BOT_ID defined, but:
- No trigger-based message creation
- No context linking to orders
- No notification delivery to external channels (email/SMS)

### 5.3 Advantages
✅ Keeps all updates in one place (conversation)  
✅ User can reference conversation history  
✅ Audit trail of all system events  
✅ Extensible to new event types

---

## 6. Vendor → Customer (Community Broadcasting)

### 6.1 Journey Map (New Feature)
```
[Vendor creates community]
    ├── Name: "Summer Sale 2026"
    ├── Description: "Exclusive deals and offers"
    ↓
[Vendor invites customers or makes public]
    ├── Customers can request to join
    ├── Vendor approves
    ↓
[Vendor posts announcement]
    ├── Reaches all community members
    ├── Stored separately from 1-to-1 messages
    ↓
[Customer can reply to vendor post]
    ├── Reply visible to vendor + community
    ├── Or reply privately to vendor
    ↓
[Community members can browse archived posts]
```

### 6.2 New Schema
```sql
vendor_communities
├── id (UUID, PK)
├── vendor_id (UUID, FK → actors)
├── name (TEXT)
├── description (TEXT)
├── logo_url (TEXT)
├── is_public (BOOLEAN)
├── created_at (TIMESTAMP)
└── deleted_at (TIMESTAMP, soft delete)

community_members
├── id (UUID, PK)
├── community_id (UUID, FK)
├── user_id (UUID, FK)
├── role ('owner', 'moderator', 'member', 'lurker')
├── joined_at (TIMESTAMP)
└── left_at (TIMESTAMP, nullable)

community_messages
├── id (UUID, PK)
├── community_id (UUID, FK)
├── sender_id (TEXT)
├── content (TEXT)
├── message_type (TEXT)
├── created_at (TIMESTAMP)
└── deleted_at (TIMESTAMP, soft delete)
```

### 6.3 Advantages
✅ One vendor can broadcast to thousands of customers  
✅ Scales without individual conversations  
✅ Organized by topic/vendor  
✅ Archives posts for future reference  

---

## 7. Scenario Comparison Matrix

| Scenario | Role Pairs | Scale | Real-time | Persistence | Notifications |
|----------|-----------|-------|-----------|-------------|---------------|
| Guest → Vendor | Customer ↔ Vendor | 1:1 | ✅ Yes | Per-device | ⚠️ In-app only |
| Auth → Vendor | User ↔ Vendor | 1:1 | ✅ Yes | Cross-device | ⚠️ In-app only |
| Vendor → Vendor | Vendor ↔ Vendor | 1:1 | ✅ Yes | Cross-device | ⚠️ In-app only |
| Rider → All | Rider ↔ Customer ↔ Vendor | 1:2 | ✅ Yes | Cross-device | ⚠️ In-app only |
| System → All | System ↔ All | 1:N | ✅ Yes | Cross-device | ❌ Missing |
| Vendor → Many | Vendor ↔ Community | 1:N | ✅ Yes | Community | ⚠️ In-app only |

---

## 8. Conversation State Machine

All conversations transition through these states:

```
[NEW]
  ├─ Created: Just established (first message)
  └─ Only in system, not seen by users yet
  ↓
[ACTIVE]
  ├─ User viewing or messages exchanged recently
  ├─ Real-time subscription active
  └─ Notifications enabled
  ↓
[IDLE]
  ├─ No activity for 7+ days
  ├─ Still appears in conversation list
  └─ Subscription paused (on-demand load)
  ↓
[ARCHIVED]
  ├─ User explicitly archived (muted)
  ├─ Not in default conversation list view
  └─ Searchable via "Show archived"
  ↓
[EXPIRED]
  ├─ No activity for 90 days
  ├─ Messages auto-deleted by retention policy
  ├─ Conversation persists (for history)
  └─ User can still view empty conversation
```

---

## 9. User Personas & Goals

### 9.1 Guest Buyer
**Goal:** Quick message to seller about product  
**Friction Points:**
- No account creation friction ✅
- Multi-device session loss ❌
- No proactive notifications ❌
- Silent failure if message doesn't send ❌

### 9.2 Registered Customer
**Goal:** Persistent conversation history  
**Friction Points:**
- Cross-device sync works ✅
- Can search conversations ⚠️ (client-side only)
- Notification options limited ❌
- Can't export conversation ❌

### 9.3 Vendor (Store Owner)
**Goal:** Manage customer inquiries at scale  
**Friction Points:**
- No bulk actions ❌
- No templated responses ❌
- Can't broadcast announcements (need communities feature) ❌
- No conversation analytics ❌

### 9.4 Rider (Delivery Partner)
**Goal:** Send real-time delivery updates  
**Friction Points:**
- System doesn't auto-create conversations ❌
- No location sharing integration ❌
- Can't send images of delivery ❌

---

## 10. Critical Path (MVP)

1. **Phase 1-2 (Current):** Fix schema + RLS for auth users
2. **Phase 3:** Implement read receipts + typing indicators
3. **Phase 4:** Add message search + pagination
4. **Phase 5:** Implement notifications
5. **Phase 6+:** Communities feature + vendor tools

---

