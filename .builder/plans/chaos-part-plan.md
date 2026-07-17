# User Messaging System - Analysis & Implementation Plan

**Status:** Plan Mode - System Analysis & Architecture Design  
**Last Updated:** 2026  
**Scope:** Comprehensive Overhaul for Multi-Role Messaging  

---

## Executive Summary

The current messaging system supports customer-to-vendor conversations with guest/authenticated flows. This plan outlines a **comprehensive audit, optimization, and overhaul** to support multi-role messaging (Customers, Vendors, Riders, System) with enterprise-grade reliability, real-time synchronization, and superior UX.

### Current State
- ✅ **Existing Foundation:**
  - Dual-state messaging hook (`useDualStateMessaging.ts`)
  - Conversation management (`Messages.tsx` page)
  - Guest session tracking
  - Basic message types (text, product, system)
  - Supabase RPC integration
  
- ❌ **Gaps Identified:**
  - Limited real-time capabilities
  - No message search/filtering
  - Basic notification system
  - Missing message history pagination
  - No media attachment support
  - Limited typing indicators
  - No message read receipts
  - Conversation context linking incomplete

---

## Phase 1: System Analysis (Discovery)

### 1.1 Architecture Audit
**Objectives:**
- Map current database schema (conversations, messages, actors, profiles)
- Audit RPC functions (`get_or_create_customer_conversation`, `send_conversation_message`)
- Analyze real-time subscription patterns
- Review authentication/authorization flows
- Identify data integrity constraints

**Key Files to Analyze:**
- `/integrations/supabase/types.ts` - Type definitions
- Database migrations - `conversations`, `messages`, `actors` tables
- RPC functions - Boundary between client/server
- Hook dependencies - `useAuth`, `useDualStateMessaging`, `useGuestTracking`

**Deliverable:** System architecture diagram + DB schema documentation

### 1.2 User Flow Analysis
**Map all messaging scenarios:**
1. **Guest → Vendor** (no auth)
   - Browse marketplace → Message Seller button → Create guest session → Conversation
   
2. **Customer → Vendor** (authenticated)
   - Login → My Orders → Message vendor → Existing/new conversation
   
3. **Vendor → Vendor** (team messaging)
   - Retail Studio → Manage team → Send internal messages
   
4. **Rider → Vendor/Customer** (delivery updates)
   - Accept gig → Auto-message → Order updates → Status notifications
   
5. **System → All** (notifications)
   - Order confirmations, refunds, disputes → Conversation context

**Deliverable:** User journey maps for each role pair

### 1.3 Data Flow Audit
**Real-time subscription patterns:**
- How messages are subscribed to
- Conversation list refresh triggers
- Actor/profile data hydration
- Message filtering logic (system message exclusion, etc.)

**Deliverable:** Real-time flow diagram

---

## Phase 2: Feature Requirements Definition

### 2.1 Core Messaging Features
**Must-Have (MVP):**
- [ ] Text message delivery (existing, improve reliability)
- [ ] Message read receipts
- [ ] Typing indicators
- [ ] Conversation grouping by customer ID (deduplication working, improve)
- [ ] Search conversations by name/content
- [ ] Archive/mute conversations
- [ ] Message history pagination
- [ ] Auto-delete messages after 90 days
- [ ] Defer to external channels (WhatsApp/SMS CTA in messages)

**NEW: Vendor Community Groups**
- [ ] Community creation (vendor → multiple customers)
- [ ] Community membership management (join/leave)
- [ ] Community-wide broadcasts (promotions, announcements)
- [ ] Community moderation (vendor can delete posts, ban users)
- [ ] Member list with activity status
- [ ] Community-specific search/filter
- [ ] Lurker mode (view-only for non-members)

**Should-Have (High Priority):**
- [ ] File/image attachments (photos of products, invoices)
- [ ] Message reactions (👍 👎 etc.)
- [ ] Link previews (auto-fetch og:title/description)
- [ ] Quote/reply to specific messages
- [ ] Bulk message operations (export thread, pin)

**Nice-to-Have (Enhancement):**
- [ ] Voice messages (record & send)
- [ ] Message scheduling
- [ ] Auto-response templates (Phase 2)
- [ ] Message encryption (E2E)
- [ ] Community templates (vendor-managed)

### 2.2 Role-Specific Features
| Feature | Customer | Vendor | Rider | System |
|---------|----------|--------|-------|--------|
| Send messages | ✓ | ✓ | ✓ | (auto) |
| Edit messages | ✓ (5min) | ✓ (5min) | ✓ (5min) | ✗ |
| Delete messages | ✓ | ✓ | ✓ | ✗ |
| Bulk actions | - | ✓ | - | - |
| See read status | ✓ | ✓ | ✓ | ✗ |
| Auto-routing | - | - | - | ✓ |

### 2.3 Performance Targets
- Message delivery: < 500ms
- Conversation list load: < 1s
- Real-time sync: < 2s
- Search response: < 1s (100 conversations)
- Mobile UX: Full-speed on 3G

---

## Phase 3: Technical Implementation Strategy

### 3.1 Database Schema Optimization
**Audit existing schema:**
- Add indexes for: `(participant_a, participant_b)`, `(sender_id, created_at)`, `conversation_id` (messages)
- Archive old conversations (soft delete)
- Add `is_muted`, `is_archived`, `pinned_at` to conversations
- Add `is_edited`, `read_by` JSON array to messages
- Add `expires_at` for 90-day auto-delete retention policy
- Review foreign key constraints

**New tables - Direct Messaging:**
- `message_attachments` - Files/images linked to messages
- `conversation_settings` - Per-user mute/archive/pin settings
- `message_search_index` - FTS (Full-Text Search) materialized view
- `read_receipts` - Performance optimization (user_id, message_id, read_at)

**New tables - Vendor Communities:**
- `vendor_communities` - Community metadata (id, vendor_id, name, description, logo_url, created_at)
- `community_members` - Membership tracking (id, community_id, user_id, role, joined_at)
  - Roles: owner, moderator, member, lurker
- `community_messages` - Community-wide posts (id, community_id, sender_id, content, attachments, created_at, expires_at)
- `community_settings` - Per-community config (moderation level, auto-delete policy, posting permissions)

**Retention & Cleanup:**
- Add `deleted_at` for soft deletes
- Cron job: Delete messages where `created_at < NOW() - 90 days`
- Archive conversations after 90 days (move to `archived_conversations` table)

**Deliverable:** Migration scripts + updated TypeScript types

### 3.2 RPC Functions Enhancement
**Audit & optimize:**
- `send_conversation_message` - Add attachment handling
- `get_or_create_customer_conversation` - Performance analysis
- Add new RPCs:
  - `mark_message_as_read(message_id, user_id)`
  - `send_typing_indicator(conversation_id, user_id)`
  - `search_conversations(query, user_id, limit)`
  - `delete_message(message_id, user_id)` - Soft delete with audit log

**Deliverable:** RPC definitions + SQL implementations

### 3.3 Frontend Architecture Redesign
**Hook layer (Improve `useDualStateMessaging`):**
- Split concerns: Auth context → Conversation loading → Message subscription
- Add `useConversationSearch` hook
- Add `useMessageRead` hook (read receipts)
- Add `useTypingIndicator` hook
- Add `useMessageAttachments` hook
- Optimize re-renders with proper dependency arrays

**Component layer:**
- Refactor `Messages.tsx` → modular sub-components
  - `ConversationList` (with search, filters)
  - `ChatThread` (messages + input)
  - `MessageBubble` (with read receipt indicator)
  - `AttachmentPreview` (images, files)
  - `TypingIndicator` (smooth animation)
- Create `MessageInput` component with rich text support
- Add `MessageSearch` component
- Add conversation action menu (mute, archive, pin)

**State management:**
- Consider `useReducer` for complex message state
- Optimize Supabase subscriptions (cleanup, unsubscribe)
- Cache strategies: Conversation list TTL, Message pagination

**Deliverable:** Refactored component tree + hook specs

### 3.4 Real-time Optimization
**Current issues:**
- Redundant subscriptions
- No debouncing on conversation list updates
- Typing indicator spam

**Improvements:**
- Single subscription per conversation (not per message load)
- Debounced conversation refresh (500ms)
- Batch read receipt updates
- Connection health monitoring
- Graceful fallback (polling if WebSocket fails)

**Deliverable:** Real-time architecture diagram + code

### 3.5 Search & Discovery
**Implementation:**
- Use Postgres FTS (Full-Text Search) or Supabase Vector Search
- Search scope: Conversation names (participant names) + message content
- Filters: Date range, message type (text vs. product), unread only
- UI: Dedicated search bar in conversation list

**Deliverable:** Search hook + SearchModal component

### 3.6 Mobile UX Optimization
**Current:** Already responsive, but needs:
- Optimize keyboard handling (auto-dismiss on send)
- Add swipe-to-reply gesture
- Optimize image loading (lazy load, compression)
- Add pull-to-refresh for new messages
- Haptic feedback (iOS/Android)

**Deliverable:** Mobile-specific component enhancements

### 3.7 Notifications System Integration
**Current state:** Limited  
**Goals:**
- Browser push notifications (new message)
- In-app toast notifications
- Badge count (unread messages)
- Email digest option (for vendors)
- SMS option (for critical orders)

**Deliverable:** Notification service architecture

---

## Phase 4: Implementation Priority & Sequencing

### Sequence (Dependency Order)
1. **Database optimization** (migrations) - Foundation
2. **RPC functions** (backend logic) - Dependency for frontend
3. **Hook refactoring** (state management) - Core frontend logic
4. **Component refactoring** (UI/UX) - Build on hooks
5. **Real-time optimization** (subscriptions) - Performance layer
6. **Search feature** (discovery) - Enhancement
7. **Notifications** (engagement) - Polish
8. **Mobile UX** (platform-specific) - Final pass

### Quick Wins (High Impact, Low Effort)
- Add read receipts (simple flag update)
- Add conversation mute/archive (UI + toggle)
- Add typing indicator (existing socket, just display)
- Search by participant name (filter in-memory)

### Major Lifts (High Impact, High Effort)
- Real-time rewrite (refactor subscriptions)
- Multi-file attachment handling
- Message search across all conversations
- Voice message support

---

## Phase 5: Testing Strategy

### Unit Tests
- Dual-state messaging context transitions
- RPC error handling
- Message read receipt logic
- Search filtering

### Integration Tests
- End-to-end conversation flow (guest → vendor)
- Multi-role messaging scenarios
- Real-time sync across multiple clients
- Attachment upload/download

### Performance Tests
- Load 1000 conversations, measure load time
- Send 100 messages/sec, measure latency
- Search 10,000 messages, measure response time
- Concurrent clients (10+), measure sync accuracy

### User Testing
- Usability testing with customers
- Usability testing with vendors
- Mobile testing (iOS/Android)
- Accessibility audit (WCAG)

---

## Phase 6: Monitoring & Observability

### Metrics to Track
- Message delivery rate (%)
- Message latency (p50, p95, p99)
- Real-time sync delay
- Search response time
- Error rate by message type
- User engagement (messages/day, active conversations)

### Logging & Debugging
- Message sending trace (client → RPC → DB → subscription)
- Conversation loading trace
- Real-time subscription health
- Attachment upload/download logs

### Alerting
- High message error rate (> 5%)
- Real-time sync delay (> 5s)
- RPC timeout (> 3s)
- Attachment upload failure

---

## Appendix: Skill Integration Map

| Skill | Application |
|-------|-------------|
| `brainstorming` | Requirements refinement workshop |
| `analyze-project` | Post-implementation health check |
| `database-architect` | Schema optimization & indexing |
| `backend-dev-guidelines` | RPC function design |
| `react-patterns` | Hook & component refactoring |
| `react-best-practices` | Performance optimization |
| `testing-patterns` | Test suite design |
| `security-audit` | Authorization audit (user can only see their conversations) |
| `observability-monitoring-monitor-setup` | Metrics & alerting setup |

---

---

## Refinement Questions - ANSWERED ✅

**Q1: Conversation Type**
**Answer:** Group conversations enabled - Vendors can create **vendor communities** where customers join to see promotions, deals, and post queries.
**Impact:** New schema needed for community membership, community-level permissions, moderation.

**Q2: Vendor Templates**
**Answer:** Phase 2 enhancement (defer for now)
**Impact:** Focus MVP on core messaging; add templates after launch.

**Q3: Message Retention**
**Answer:** Auto-delete after 90 days
**Impact:** Add retention policy to schema, implement cleanup job, document user privacy policy.

**Q4: External Channels**
**Answer:** In-app only, but make it **easier to defer customers to external channels** (WhatsApp/SMS/Email)
**Impact:** Add channel preference setting, in-message "contact via WhatsApp" CTA, one-click sharing.

**Q5: Vendor Conversation Volume**
**Answer:** Medium (100-1000 active conversations per vendor)
**Impact:** Standard indexing sufficient; no need for heavy sharding/partitioning.

---

## Updated Scope: Messaging + Vendor Communities

### Messaging Modes
1. **1-to-1 Direct Messages** (Customer ↔ Vendor)
2. **Community Groups** (Vendor → Multiple Customers)
   - Vendors post promotions/deals
   - Customers reply with queries
   - Vendor can broadcast announcements
   - Read-only mode for lurkers (optional)

---

## Next Steps

1. **Phase 1:** System Analysis (Architecture audit, schema mapping)
2. **Phase 2:** Database Design (Include community tables)
3. **Phase 3:** Technical Implementation (Modular hooks, components)
4. **Phase 4-7:** Sequential execution
