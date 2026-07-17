/**
 * Comprehensive TypeScript types for the enhanced messaging system
 * Phase 2: Includes read receipts, attachments, communities, and soft deletes
 */

// ============================================================================
// CORE MESSAGING TYPES
// ============================================================================

export type MessageType =
  | 'text'                    // User-typed message
  | 'product'                 // Product reference/quote
  | 'attachment'              // File/image attachment
  | 'order_update'            // System: Order status
  | 'delivery_update'         // System: Rider update
  | 'refund_notification'     // System: Payment
  | 'system_alert';           // System: General notification

export type ActorType = 'customer' | 'vendor' | 'rider' | 'system';

export type ConversationRole = 'owner' | 'moderator' | 'member' | 'lurker';

// ============================================================================
// DATABASE TABLE TYPES
// ============================================================================

export interface Conversation {
  id: string;
  participant_a: string | null;
  participant_b: string | null;
  guest_tracking_token: string | null;
  last_message: string | null;
  last_message_at: string | null;
  context_order_id: number | null;
  created_at: string;
  updated_at: string;
  // Phase 2 additions
  deleted_at: string | null;
  is_muted: boolean;
  is_archived: boolean;
  pinned_at: string | null;
  expires_at: string | null;
  metadata: Record<string, any>;
}

export interface Message {
  id: string;
  conversation_id: string;
  sender_id: string;
  content: string | null;
  message_type: MessageType;
  created_at: string;
  updated_at: string;
  // Phase 2 additions
  deleted_at: string | null;
  is_edited: boolean;
  edited_at: string | null;
  expires_at: string | null;
  metadata: Record<string, any>;
}

export interface MessageAttachment {
  id: string;
  message_id: string;
  file_name: string;
  file_type: 'image' | 'document' | 'video' | 'audio' | 'other';
  file_size: number; // bytes
  file_url: string;
  thumbnail_url: string | null;
  uploaded_by: string;
  created_at: string;
}

export interface ReadReceipt {
  id: string;
  message_id: string;
  user_id: string;
  read_at: string;
}

export interface ConversationSettings {
  id: string;
  conversation_id: string;
  user_id: string;
  is_muted: boolean;
  is_archived: boolean;
  pinned_at: string | null;
  notifications_enabled: boolean;
  created_at: string;
  updated_at: string;
}

export interface Actor {
  id: string;
  type: ActorType;
  user_id: string | null;
  store_id: string | null;
  is_guest: boolean;
  guest_session_id: string | null;
  profile_id: string | null;
  created_at: string;
  updated_at: string;
}

// ============================================================================
// VENDOR COMMUNITIES (NEW)
// ============================================================================

export interface VendorCommunity {
  id: string;
  vendor_id: string;
  name: string;
  description: string | null;
  logo_url: string | null;
  is_public: boolean;
  member_count: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface CommunityMember {
  id: string;
  community_id: string;
  user_id: string;
  role: ConversationRole;
  joined_at: string;
  left_at: string | null;
}

export interface CommunityMessage {
  id: string;
  community_id: string;
  sender_id: string;
  content: string;
  message_type: 'text' | 'announcement' | 'deal' | 'update';
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  expires_at: string | null;
}

export interface CommunitySettings {
  id: string;
  community_id: string;
  moderation_level: 'strict' | 'moderate' | 'lenient';
  auto_delete_policy: string; // ISO 8601 duration
  posting_permissions: 'public' | 'members_only' | 'moderators_only';
  created_at: string;
  updated_at: string;
}

// ============================================================================
// ENRICHED/DENORMALIZED TYPES (for UI)
// ============================================================================

/**
 * Conversation with participant metadata (vendor/customer info)
 * Used for rendering conversation lists with names/logos
 */
export interface ConversationWithParticipants extends Conversation {
  participant_a_name?: string;
  participant_a_logo?: string;
  participant_a_type?: ActorType;
  participant_b_name?: string;
  participant_b_logo?: string;
  participant_b_type?: ActorType;
}

/**
 * Message with attachment metadata and read status
 * Used for rendering message threads
 */
export interface MessageWithMetadata extends Message {
  attachments?: MessageAttachment[];
  read_by?: string[]; // user IDs
  sender_name?: string;
  sender_avatar?: string;
  unread_count?: number;
}

/**
 * Community with member count and current user's role
 */
export interface CommunityWithUserRole extends VendorCommunity {
  current_user_role?: ConversationRole;
  is_member?: boolean;
}

// ============================================================================
// REQUEST/RESPONSE TYPES
// ============================================================================

export interface SendMessageRequest {
  conversation_id: string;
  content: string;
  message_type?: MessageType;
  attachment_ids?: string[];
}

export interface SendMessageResponse {
  success: boolean;
  message_id?: string;
  error?: string;
}

export interface MarkMessagesReadRequest {
  message_ids: string[];
  user_id: string;
}

export interface GetUnreadCountRequest {
  conversation_id: string;
  user_id: string;
}

export interface GetUnreadCountResponse {
  count: number;
}

export interface CreateCommunityRequest {
  vendor_id: string;
  name: string;
  description?: string;
  logo_url?: string;
  is_public?: boolean;
}

export interface CreateCommunityResponse {
  success: boolean;
  community_id?: string;
  error?: string;
}

export interface JoinCommunityRequest {
  community_id: string;
  user_id: string;
}

export interface JoinCommunityResponse {
  success: boolean;
  joined?: boolean;
  error?: string;
}

// ============================================================================
// RPC FUNCTION PARAMETER TYPES
// ============================================================================

export interface GetOrCreateConversationParams {
  p_vendor_actor_id: string;
  p_customer_actor_id?: string;
  p_guest_session_id?: string;
}

export interface GetOrCreateConversationResult {
  conversation_id: string;
  is_new_guest: boolean;
  guest_session_id: string;
}

export interface SendConversationMessageParams {
  p_conversation_id: string;
  p_content: string;
  p_sender_id: string;
  p_message_type?: MessageType;
}

export interface SendConversationMessageResult {
  success: boolean;
  message_id?: string;
  error?: string;
}

export interface CleanupExpiredMessagesParams {
  // No parameters
}

export interface MarkMessagesAsReadParams {
  p_message_ids: string[];
  p_user_id: string;
}

export interface GetUnreadCountParams {
  p_conversation_id: string;
  p_user_id: string;
}

export interface CreateVendorCommunityParams {
  p_vendor_id: string;
  p_name: string;
  p_description?: string;
  p_logo_url?: string;
  p_is_public?: boolean;
}

export interface CreateVendorCommunityResult {
  community_id: string;
  name: string;
  success: boolean;
}

export interface JoinCommunityParams {
  p_community_id: string;
  p_user_id: string;
}

export interface JoinCommunityResult {
  success: boolean;
  joined?: boolean;
  error?: string;
}

// ============================================================================
// HOOK STATE TYPES
// ============================================================================

export interface DualStateMessagingContext {
  isAuthenticated: boolean;
  isGuest: boolean;
  authIdentifier: string | null;
  authMode: 'user' | 'guest' | null;
  allTrackingTokens: string[];
}

export interface MessagingState {
  conversations: Conversation[];
  activeConversation: Conversation | null;
  messages: MessageWithMetadata[];
  loading: boolean;
  sending: boolean;
  error: string | null;
  unreadCounts: Record<string, number>;
  connectionStatus: 'connected' | 'disconnected' | 'reconnecting';
}

// ============================================================================
// PAGINATION TYPES
// ============================================================================

export interface PaginationParams {
  limit: number;
  offset: number;
  sort?: 'asc' | 'desc';
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  hasMore: boolean;
  nextOffset?: number;
}

// ============================================================================
// SEARCH TYPES
// ============================================================================

export interface MessageSearchQuery {
  q: string;
  conversation_id?: string;
  sender_id?: string;
  from_date?: string;
  to_date?: string;
  message_type?: MessageType;
}

export interface MessageSearchResult {
  message: MessageWithMetadata;
  relevance_score: number;
  snippet: string; // Context around match
}

// ============================================================================
// ERROR TYPES
// ============================================================================

export interface MessagingError {
  code: string;
  message: string;
  context?: Record<string, any>;
}

export enum MessagingErrorCode {
  CONVERSATION_NOT_FOUND = 'CONVERSATION_NOT_FOUND',
  MESSAGE_NOT_FOUND = 'MESSAGE_NOT_FOUND',
  UNAUTHORIZED = 'UNAUTHORIZED',
  INVALID_PARAMETERS = 'INVALID_PARAMETERS',
  ATTACHMENT_UPLOAD_FAILED = 'ATTACHMENT_UPLOAD_FAILED',
  RPC_FAILED = 'RPC_FAILED',
  NETWORK_ERROR = 'NETWORK_ERROR',
  RATE_LIMITED = 'RATE_LIMITED',
  UNKNOWN = 'UNKNOWN',
}

// ============================================================================
// NOTIFICATION TYPES
// ============================================================================

export interface MessageNotification {
  type: 'new_message' | 'message_edited' | 'message_deleted';
  message: Message;
  conversation_id: string;
  sender_id: string;
}

export interface TypingIndicator {
  conversation_id: string;
  user_id: string;
  started_at: string;
}

// ============================================================================
// CONSTANTS
// ============================================================================

export const SYSTEM_BOT_ID = '00000000-0000-0000-0000-000000000001';

export const MESSAGE_RETENTION_DAYS = 90;

export const TYPING_INDICATOR_TIMEOUT_MS = 3000;

export const MESSAGE_PAGINATION_LIMIT = 50;

export const CONVERSATION_PAGINATION_LIMIT = 25;

export const COMMUNITY_PAGINATION_LIMIT = 20;
