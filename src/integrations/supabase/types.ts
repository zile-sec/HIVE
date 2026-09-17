export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      actors: {
        Row: {
          avatar_url: string | null
          created_at: string | null
          display_name: string | null
          guest_session_id: string | null
          id: string
          is_guest: boolean
          is_system: boolean | null
          phone: string | null
          profile_id: string | null
          rider_id: number | null
          store_id: number | null
          type: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string | null
          display_name?: string | null
          guest_session_id?: string | null
          id?: string
          is_guest?: boolean
          is_system?: boolean | null
          phone?: string | null
          profile_id?: string | null
          rider_id?: number | null
          store_id?: number | null
          type: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string | null
          display_name?: string | null
          guest_session_id?: string | null
          id?: string
          is_guest?: boolean
          is_system?: boolean | null
          phone?: string | null
          profile_id?: string | null
          rider_id?: number | null
          store_id?: number | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "actors_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "actors_rider_id_fkey"
            columns: ["rider_id"]
            isOneToOne: true
            referencedRelation: "riders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "actors_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: true
            referencedRelation: "sme_stores"
            referencedColumns: ["id"]
          },
        ]
      }
      commission_ledger: {
        Row: {
          amount: number
          created_at: string
          id: string
          metadata: Json | null
          order_id: number
          reference_id: string | null
          source: string
          type: string
        }
        Insert: {
          amount: number
          created_at?: string
          id?: string
          metadata?: Json | null
          order_id: number
          reference_id?: string | null
          source: string
          type?: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          metadata?: Json | null
          order_id?: number
          reference_id?: string | null
          source?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "commission_ledger_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      community_members: {
        Row: {
          community_id: string
          id: string
          joined_at: string | null
          left_at: string | null
          role: string
          user_id: string
        }
        Insert: {
          community_id: string
          id?: string
          joined_at?: string | null
          left_at?: string | null
          role?: string
          user_id: string
        }
        Update: {
          community_id?: string
          id?: string
          joined_at?: string | null
          left_at?: string | null
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "community_members_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "vendor_communities"
            referencedColumns: ["id"]
          },
        ]
      }
      community_messages: {
        Row: {
          community_id: string
          content: string | null
          created_at: string | null
          deleted_at: string | null
          expires_at: string | null
          id: string
          message_type: string | null
          sender_id: string
          updated_at: string | null
        }
        Insert: {
          community_id: string
          content?: string | null
          created_at?: string | null
          deleted_at?: string | null
          expires_at?: string | null
          id?: string
          message_type?: string | null
          sender_id: string
          updated_at?: string | null
        }
        Update: {
          community_id?: string
          content?: string | null
          created_at?: string | null
          deleted_at?: string | null
          expires_at?: string | null
          id?: string
          message_type?: string | null
          sender_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "community_messages_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "vendor_communities"
            referencedColumns: ["id"]
          },
        ]
      }
      community_settings: {
        Row: {
          auto_delete_policy: string | null
          community_id: string
          created_at: string | null
          id: string
          moderation_level: string | null
          posting_permissions: string | null
          updated_at: string | null
        }
        Insert: {
          auto_delete_policy?: string | null
          community_id: string
          created_at?: string | null
          id?: string
          moderation_level?: string | null
          posting_permissions?: string | null
          updated_at?: string | null
        }
        Update: {
          auto_delete_policy?: string | null
          community_id?: string
          created_at?: string | null
          id?: string
          moderation_level?: string | null
          posting_permissions?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "community_settings_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: true
            referencedRelation: "vendor_communities"
            referencedColumns: ["id"]
          },
        ]
      }
      conversation_settings: {
        Row: {
          conversation_id: string
          created_at: string | null
          id: string
          is_archived: boolean | null
          is_muted: boolean | null
          notifications_enabled: boolean | null
          pinned_at: string | null
          updated_at: string | null
          user_id: string
        }
        Insert: {
          conversation_id: string
          created_at?: string | null
          id?: string
          is_archived?: boolean | null
          is_muted?: boolean | null
          notifications_enabled?: boolean | null
          pinned_at?: string | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          conversation_id?: string
          created_at?: string | null
          id?: string
          is_archived?: boolean | null
          is_muted?: boolean | null
          notifications_enabled?: boolean | null
          pinned_at?: string | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversation_settings_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          context_item_id: number | null
          created_at: string | null
          deleted_at: string | null
          expires_at: string | null
          guest_tracking_token: string | null
          id: string
          is_archived: boolean | null
          is_muted: boolean | null
          last_message: string | null
          last_message_at: string | null
          metadata: Json | null
          order_id: number | null
          participant_1: string
          participant_2: string
          pinned_at: string | null
        }
        Insert: {
          context_item_id?: number | null
          created_at?: string | null
          deleted_at?: string | null
          expires_at?: string | null
          guest_tracking_token?: string | null
          id?: string
          is_archived?: boolean | null
          is_muted?: boolean | null
          last_message?: string | null
          last_message_at?: string | null
          metadata?: Json | null
          order_id?: number | null
          participant_1: string
          participant_2: string
          pinned_at?: string | null
        }
        Update: {
          context_item_id?: number | null
          created_at?: string | null
          deleted_at?: string | null
          expires_at?: string | null
          guest_tracking_token?: string | null
          id?: string
          is_archived?: boolean | null
          is_muted?: boolean | null
          last_message?: string | null
          last_message_at?: string | null
          metadata?: Json | null
          order_id?: number | null
          participant_1?: string
          participant_2?: string
          pinned_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "conversations_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_participant_1_fkey"
            columns: ["participant_1"]
            isOneToOne: false
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_participant_2_fkey"
            columns: ["participant_2"]
            isOneToOne: false
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
        ]
      }
      couriers: {
        Row: {
          created_at: string
          id: number
          is_available: boolean
          license_plate: string | null
          profile_id: string
          tax_debt: number
          vehicle_type: string
        }
        Insert: {
          created_at?: string
          id?: never
          is_available?: boolean
          license_plate?: string | null
          profile_id: string
          tax_debt?: number
          vehicle_type: string
        }
        Update: {
          created_at?: string
          id?: never
          is_available?: boolean
          license_plate?: string | null
          profile_id?: string
          tax_debt?: number
          vehicle_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "couriers_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      deliveries: {
        Row: {
          assigned_at: string | null
          delivered_at: string | null
          distance_km: number | null
          dropoff_lat: number | null
          dropoff_lng: number | null
          eta_minutes: number | null
          id: string
          navigation_steps: Json | null
          order_id: number | null
          picked_up_at: string | null
          pickup_lat: number | null
          pickup_lng: number | null
          rider_id: string | null
          route_geometry: Json | null
          status: string | null
        }
        Insert: {
          assigned_at?: string | null
          delivered_at?: string | null
          distance_km?: number | null
          dropoff_lat?: number | null
          dropoff_lng?: number | null
          eta_minutes?: number | null
          id?: string
          navigation_steps?: Json | null
          order_id?: number | null
          picked_up_at?: string | null
          pickup_lat?: number | null
          pickup_lng?: number | null
          rider_id?: string | null
          route_geometry?: Json | null
          status?: string | null
        }
        Update: {
          assigned_at?: string | null
          delivered_at?: string | null
          distance_km?: number | null
          dropoff_lat?: number | null
          dropoff_lng?: number | null
          eta_minutes?: number | null
          id?: string
          navigation_steps?: Json | null
          order_id?: number | null
          picked_up_at?: string | null
          pickup_lat?: number | null
          pickup_lng?: number | null
          rider_id?: string | null
          route_geometry?: Json | null
          status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "deliveries_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deliveries_rider_id_fkey"
            columns: ["rider_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      device_tokens: {
        Row: {
          actor_id: string | null
          created_at: string | null
          id: string
          platform: string | null
          token: string
        }
        Insert: {
          actor_id?: string | null
          created_at?: string | null
          id?: string
          platform?: string | null
          token: string
        }
        Update: {
          actor_id?: string | null
          created_at?: string | null
          id?: string
          platform?: string | null
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "device_tokens_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
        ]
      }
      events: {
        Row: {
          actor_id: string | null
          created_at: string | null
          entity_id: string | null
          id: string
          metadata: Json | null
          type: string
        }
        Insert: {
          actor_id?: string | null
          created_at?: string | null
          entity_id?: string | null
          id?: string
          metadata?: Json | null
          type: string
        }
        Update: {
          actor_id?: string | null
          created_at?: string | null
          entity_id?: string | null
          id?: string
          metadata?: Json | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "events_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
        ]
      }
      fleet_location_traces: {
        Row: {
          auth_user_id: string | null
          bearing: number | null
          id: string
          latitude: number
          longitude: number
          order_id: number | null
          recorded_at: string | null
          rider_id: number | null
          runner_id: number | null
          speed: number | null
        }
        Insert: {
          auth_user_id?: string | null
          bearing?: number | null
          id?: string
          latitude: number
          longitude: number
          order_id?: number | null
          recorded_at?: string | null
          rider_id?: number | null
          runner_id?: number | null
          speed?: number | null
        }
        Update: {
          auth_user_id?: string | null
          bearing?: number | null
          id?: string
          latitude?: number
          longitude?: number
          order_id?: number | null
          recorded_at?: string | null
          rider_id?: number | null
          runner_id?: number | null
          speed?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "fleet_location_traces_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fleet_location_traces_rider_id_fkey"
            columns: ["rider_id"]
            isOneToOne: false
            referencedRelation: "riders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fleet_location_traces_runner_id_fkey"
            columns: ["runner_id"]
            isOneToOne: false
            referencedRelation: "runners"
            referencedColumns: ["id"]
          },
        ]
      }
      hive_catalogue: {
        Row: {
          allow_mobile_service: boolean | null
          allow_reselling: boolean | null
          allow_squad_purchasing: boolean | null
          auto_dispatch: boolean | null
          category: string | null
          created_at: string
          daily_boost_budget: number | null
          description: string | null
          digital_payload: string | null
          digital_vault: string | null
          discount_type: string | null
          discount_value: number | null
          duration: string | null
          fulfillment_type: string | null
          id: number
          image_url: string | null
          is_active: boolean | null
          is_boosted: boolean | null
          is_featured: boolean | null
          is_mobile: boolean | null
          is_wholesale: boolean | null
          is_wholesale_enabled: boolean | null
          item_type: string | null
          location_type: string | null
          logistics_needed: string | null
          low_stock_threshold: number | null
          media_gallery: string[] | null
          old_price: number | null
          price: number | null
          product_name: string | null
          promo_code: string | null
          promo_discount: number | null
          promotion_tags: string[] | null
          rating: number | null
          resell_code: string | null
          review_count: number | null
          sme_id: number | null
          squad_discount_type: string | null
          squad_discount_value: number | null
          squad_enabled: boolean | null
          squad_min_size: number | null
          squad_size: number | null
          squad_time_limit_hours: number | null
          squad_timer_minutes: number | null
          stock_count: number | null
          stock_quantity: number | null
          store_custom_category: string | null
          track_inventory: boolean | null
          unit: string | null
          variants: Json | null
          video_url: string | null
          wholesale_price: number | null
        }
        Insert: {
          allow_mobile_service?: boolean | null
          allow_reselling?: boolean | null
          allow_squad_purchasing?: boolean | null
          auto_dispatch?: boolean | null
          category?: string | null
          created_at?: string
          daily_boost_budget?: number | null
          description?: string | null
          digital_payload?: string | null
          digital_vault?: string | null
          discount_type?: string | null
          discount_value?: number | null
          duration?: string | null
          fulfillment_type?: string | null
          id?: number
          image_url?: string | null
          is_active?: boolean | null
          is_boosted?: boolean | null
          is_featured?: boolean | null
          is_mobile?: boolean | null
          is_wholesale?: boolean | null
          is_wholesale_enabled?: boolean | null
          item_type?: string | null
          location_type?: string | null
          logistics_needed?: string | null
          low_stock_threshold?: number | null
          media_gallery?: string[] | null
          old_price?: number | null
          price?: number | null
          product_name?: string | null
          promo_code?: string | null
          promo_discount?: number | null
          promotion_tags?: string[] | null
          rating?: number | null
          resell_code?: string | null
          review_count?: number | null
          sme_id?: number | null
          squad_discount_type?: string | null
          squad_discount_value?: number | null
          squad_enabled?: boolean | null
          squad_min_size?: number | null
          squad_size?: number | null
          squad_time_limit_hours?: number | null
          squad_timer_minutes?: number | null
          stock_count?: number | null
          stock_quantity?: number | null
          store_custom_category?: string | null
          track_inventory?: boolean | null
          unit?: string | null
          variants?: Json | null
          video_url?: string | null
          wholesale_price?: number | null
        }
        Update: {
          allow_mobile_service?: boolean | null
          allow_reselling?: boolean | null
          allow_squad_purchasing?: boolean | null
          auto_dispatch?: boolean | null
          category?: string | null
          created_at?: string
          daily_boost_budget?: number | null
          description?: string | null
          digital_payload?: string | null
          digital_vault?: string | null
          discount_type?: string | null
          discount_value?: number | null
          duration?: string | null
          fulfillment_type?: string | null
          id?: number
          image_url?: string | null
          is_active?: boolean | null
          is_boosted?: boolean | null
          is_featured?: boolean | null
          is_mobile?: boolean | null
          is_wholesale?: boolean | null
          is_wholesale_enabled?: boolean | null
          item_type?: string | null
          location_type?: string | null
          logistics_needed?: string | null
          low_stock_threshold?: number | null
          media_gallery?: string[] | null
          old_price?: number | null
          price?: number | null
          product_name?: string | null
          promo_code?: string | null
          promo_discount?: number | null
          promotion_tags?: string[] | null
          rating?: number | null
          resell_code?: string | null
          review_count?: number | null
          sme_id?: number | null
          squad_discount_type?: string | null
          squad_discount_value?: number | null
          squad_enabled?: boolean | null
          squad_min_size?: number | null
          squad_size?: number | null
          squad_time_limit_hours?: number | null
          squad_timer_minutes?: number | null
          stock_count?: number | null
          stock_quantity?: number | null
          store_custom_category?: string | null
          track_inventory?: boolean | null
          unit?: string | null
          variants?: Json | null
          video_url?: string | null
          wholesale_price?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "hive_catalogue_sme_id_fkey"
            columns: ["sme_id"]
            isOneToOne: false
            referencedRelation: "sme_stores"
            referencedColumns: ["id"]
          },
        ]
      }
      hive_ledger: {
        Row: {
          amount: number | null
          created_at: string
          id: number
          order_id: number | null
          product_id: number | null
          transaction_type: string | null
          user_id: string | null
        }
        Insert: {
          amount?: number | null
          created_at?: string
          id?: number
          order_id?: number | null
          product_id?: number | null
          transaction_type?: string | null
          user_id?: string | null
        }
        Update: {
          amount?: number | null
          created_at?: string
          id?: number
          order_id?: number | null
          product_id?: number | null
          transaction_type?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hive_ledger_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hive_ledger_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "sme_stores"
            referencedColumns: ["id"]
          },
        ]
      }
      hive_nodes: {
        Row: {
          balance: number | null
          created_at: string
          id: number
          is_verified: boolean
          lat: number | null
          location_description: string | null
          long: number | null
          "manager_phone numbeer/whatsapp": string | null
          node_name: string | null
        }
        Insert: {
          balance?: number | null
          created_at?: string
          id?: number
          is_verified?: boolean
          lat?: number | null
          location_description?: string | null
          long?: number | null
          "manager_phone numbeer/whatsapp"?: string | null
          node_name?: string | null
        }
        Update: {
          balance?: number | null
          created_at?: string
          id?: number
          is_verified?: boolean
          lat?: number | null
          location_description?: string | null
          long?: number | null
          "manager_phone numbeer/whatsapp"?: string | null
          node_name?: string | null
        }
        Relationships: []
      }
      hive_wallets: {
        Row: {
          available_balance: number
          escrow_locked_balance: number
          id: number
          updated_at: string | null
          user_id: string | null
          user_role: string
        }
        Insert: {
          available_balance?: number
          escrow_locked_balance?: number
          id?: number
          updated_at?: string | null
          user_id?: string | null
          user_role: string
        }
        Update: {
          available_balance?: number
          escrow_locked_balance?: number
          id?: number
          updated_at?: string | null
          user_id?: string | null
          user_role?: string
        }
        Relationships: []
      }
      message_attachments: {
        Row: {
          created_at: string | null
          file_name: string
          file_size: number
          file_type: string
          file_url: string
          id: string
          message_id: string
          thumbnail_url: string | null
          uploaded_by: string
        }
        Insert: {
          created_at?: string | null
          file_name: string
          file_size: number
          file_type: string
          file_url: string
          id?: string
          message_id: string
          thumbnail_url?: string | null
          uploaded_by: string
        }
        Update: {
          created_at?: string | null
          file_name?: string
          file_size?: number
          file_type?: string
          file_url?: string
          id?: string
          message_id?: string
          thumbnail_url?: string | null
          uploaded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_attachments_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
        ]
      }
      message_search_index: {
        Row: {
          content: string | null
          conversation_id: string
          created_at: string | null
          id: string
          message_id: string
          search_vector: unknown
          sender_id: string
        }
        Insert: {
          content?: string | null
          conversation_id: string
          created_at?: string | null
          id?: string
          message_id: string
          search_vector?: unknown
          sender_id: string
        }
        Update: {
          content?: string | null
          conversation_id?: string
          created_at?: string | null
          id?: string
          message_id?: string
          search_vector?: unknown
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_search_index_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: true
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          content: string
          conversation_id: string
          created_at: string | null
          deleted_at: string | null
          edited_at: string | null
          expires_at: string | null
          id: string
          is_edited: boolean | null
          message_type: string | null
          metadata: Json | null
          product_data: Json | null
          sender_actor_id: string
          sender_id: string | null
        }
        Insert: {
          content: string
          conversation_id: string
          created_at?: string | null
          deleted_at?: string | null
          edited_at?: string | null
          expires_at?: string | null
          id?: string
          is_edited?: boolean | null
          message_type?: string | null
          metadata?: Json | null
          product_data?: Json | null
          sender_actor_id: string
          sender_id?: string | null
        }
        Update: {
          content?: string
          conversation_id?: string
          created_at?: string | null
          deleted_at?: string | null
          edited_at?: string | null
          expires_at?: string | null
          id?: string
          is_edited?: boolean | null
          message_type?: string | null
          metadata?: Json | null
          product_data?: Json | null
          sender_actor_id?: string
          sender_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_sender_actor_id_fkey"
            columns: ["sender_actor_id"]
            isOneToOne: false
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string | null
          id: string
          metadata: Json | null
          read: boolean | null
          recipient_actor_id: string
          sender_actor_id: string | null
          title: string | null
          type: string
        }
        Insert: {
          body?: string | null
          created_at?: string | null
          id?: string
          metadata?: Json | null
          read?: boolean | null
          recipient_actor_id: string
          sender_actor_id?: string | null
          title?: string | null
          type: string
        }
        Update: {
          body?: string | null
          created_at?: string | null
          id?: string
          metadata?: Json | null
          read?: boolean | null
          recipient_actor_id?: string
          sender_actor_id?: string | null
          title?: string | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_recipient_actor_id_fkey"
            columns: ["recipient_actor_id"]
            isOneToOne: false
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_sender_actor_id_fkey"
            columns: ["sender_actor_id"]
            isOneToOne: false
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
        ]
      }
      offers: {
        Row: {
          created_at: string | null
          description: string | null
          duration: string | null
          id: string
          image_url: string | null
          item_type: string | null
          location_type: string | null
          name: string | null
          price: number | null
          sme_id: string
        }
        Insert: {
          created_at?: string | null
          description?: string | null
          duration?: string | null
          id?: string
          image_url?: string | null
          item_type?: string | null
          location_type?: string | null
          name?: string | null
          price?: number | null
          sme_id: string
        }
        Update: {
          created_at?: string | null
          description?: string | null
          duration?: string | null
          id?: string
          image_url?: string | null
          item_type?: string | null
          location_type?: string | null
          name?: string | null
          price?: number | null
          sme_id?: string
        }
        Relationships: []
      }
      orders: {
        Row: {
          assigned_at: string | null
          assigned_runner_id: string | null
          buyer_id: string | null
          buyer_name: string | null
          buyer_phone: string | null
          conversation_id: string | null
          created_at: string
          customer_actor_id: string | null
          customer_name: string | null
          customer_phone: string | null
          customer_phone_legacy: string | null
          delivered_at: string | null
          delivery_address: string | null
          delivery_fee: number | null
          delivery_lat: number | null
          delivery_long: number | null
          delivery_status: string | null
          distance_km: number | null
          dropoff_lat: number | null
          dropoff_long: number | null
          grand_total: number | null
          hive_skim_amount: number | null
          id: number
          is_resold_item: boolean | null
          item_id: number | null
          item_type: string | null
          local_landmark_note: string | null
          node_id: number | null
          offer_id: number | null
          otp_code: string | null
          otp_verified: boolean | null
          parent_order_id: number | null
          picked_up_at: string | null
          quantity: number | null
          rider_actor_id: string | null
          rider_id: number | null
          rider_user_id: string | null
          route_eta_mins: number | null
          route_geometry: Json | null
          runner_id: number | null
          runner_user_id: string | null
          scheduled_date: string | null
          service_notes: string | null
          sme_id: number | null
          status: string | null
          store_id: number | null
          system_fee: number | null
          total_amount: number | null
          total_price: number | null
          tracking_token: string | null
          vendor_actor_id: string | null
        }
        Insert: {
          assigned_at?: string | null
          assigned_runner_id?: string | null
          buyer_id?: string | null
          buyer_name?: string | null
          buyer_phone?: string | null
          conversation_id?: string | null
          created_at?: string
          customer_actor_id?: string | null
          customer_name?: string | null
          customer_phone?: string | null
          customer_phone_legacy?: string | null
          delivered_at?: string | null
          delivery_address?: string | null
          delivery_fee?: number | null
          delivery_lat?: number | null
          delivery_long?: number | null
          delivery_status?: string | null
          distance_km?: number | null
          dropoff_lat?: number | null
          dropoff_long?: number | null
          grand_total?: number | null
          hive_skim_amount?: number | null
          id?: number
          is_resold_item?: boolean | null
          item_id?: number | null
          item_type?: string | null
          local_landmark_note?: string | null
          node_id?: number | null
          offer_id?: number | null
          otp_code?: string | null
          otp_verified?: boolean | null
          parent_order_id?: number | null
          picked_up_at?: string | null
          quantity?: number | null
          rider_actor_id?: string | null
          rider_id?: number | null
          rider_user_id?: string | null
          route_eta_mins?: number | null
          route_geometry?: Json | null
          runner_id?: number | null
          runner_user_id?: string | null
          scheduled_date?: string | null
          service_notes?: string | null
          sme_id?: number | null
          status?: string | null
          store_id?: number | null
          system_fee?: number | null
          total_amount?: number | null
          total_price?: number | null
          tracking_token?: string | null
          vendor_actor_id?: string | null
        }
        Update: {
          assigned_at?: string | null
          assigned_runner_id?: string | null
          buyer_id?: string | null
          buyer_name?: string | null
          buyer_phone?: string | null
          conversation_id?: string | null
          created_at?: string
          customer_actor_id?: string | null
          customer_name?: string | null
          customer_phone?: string | null
          customer_phone_legacy?: string | null
          delivered_at?: string | null
          delivery_address?: string | null
          delivery_fee?: number | null
          delivery_lat?: number | null
          delivery_long?: number | null
          delivery_status?: string | null
          distance_km?: number | null
          dropoff_lat?: number | null
          dropoff_long?: number | null
          grand_total?: number | null
          hive_skim_amount?: number | null
          id?: number
          is_resold_item?: boolean | null
          item_id?: number | null
          item_type?: string | null
          local_landmark_note?: string | null
          node_id?: number | null
          offer_id?: number | null
          otp_code?: string | null
          otp_verified?: boolean | null
          parent_order_id?: number | null
          picked_up_at?: string | null
          quantity?: number | null
          rider_actor_id?: string | null
          rider_id?: number | null
          rider_user_id?: string | null
          route_eta_mins?: number | null
          route_geometry?: Json | null
          runner_id?: number | null
          runner_user_id?: string | null
          scheduled_date?: string | null
          service_notes?: string | null
          sme_id?: number | null
          status?: string | null
          store_id?: number | null
          system_fee?: number | null
          total_amount?: number | null
          total_price?: number | null
          tracking_token?: string | null
          vendor_actor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "orders_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_customer_actor_id_fkey"
            columns: ["customer_actor_id"]
            isOneToOne: false
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "hive_catalogue"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_node_id_fkey"
            columns: ["node_id"]
            isOneToOne: false
            referencedRelation: "hive_nodes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_offer_id_fkey"
            columns: ["offer_id"]
            isOneToOne: false
            referencedRelation: "hive_catalogue"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_parent_order_id_fkey"
            columns: ["parent_order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_rider_actor_id_fkey"
            columns: ["rider_actor_id"]
            isOneToOne: false
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_rider_id_fkey"
            columns: ["rider_id"]
            isOneToOne: false
            referencedRelation: "riders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_runner_id_fkey"
            columns: ["runner_id"]
            isOneToOne: false
            referencedRelation: "runners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "sme_stores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_vendor_actor_id_fkey"
            columns: ["vendor_actor_id"]
            isOneToOne: false
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
        ]
      }
      orders_v2: {
        Row: {
          assigned_at: string | null
          assigned_courier_id: number | null
          created_at: string
          customer_id: string
          delivered_at: string | null
          delivery_address: string
          delivery_status: string
          hive_skim_amount: number
          id: number
          item_id: number | null
          item_type: string | null
          otp_code: string
          otp_verified: boolean
          picked_up_at: string | null
          quantity: number | null
          status: string
          store_id: number
          system_fee: number
          total_amount: number
          tracking_token: string
        }
        Insert: {
          assigned_at?: string | null
          assigned_courier_id?: number | null
          created_at?: string
          customer_id: string
          delivered_at?: string | null
          delivery_address: string
          delivery_status?: string
          hive_skim_amount?: number
          id?: never
          item_id?: number | null
          item_type?: string | null
          otp_code: string
          otp_verified?: boolean
          picked_up_at?: string | null
          quantity?: number | null
          status?: string
          store_id: number
          system_fee?: number
          total_amount: number
          tracking_token?: string
        }
        Update: {
          assigned_at?: string | null
          assigned_courier_id?: number | null
          created_at?: string
          customer_id?: string
          delivered_at?: string | null
          delivery_address?: string
          delivery_status?: string
          hive_skim_amount?: number
          id?: never
          item_id?: number | null
          item_type?: string | null
          otp_code?: string
          otp_verified?: boolean
          picked_up_at?: string | null
          quantity?: number | null
          status?: string
          store_id?: number
          system_fee?: number
          total_amount?: number
          tracking_token?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_v2_assigned_courier_id_fkey"
            columns: ["assigned_courier_id"]
            isOneToOne: false
            referencedRelation: "couriers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_v2_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_v2_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "hive_catalogue"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_v2_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "sme_stores"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          available_orders: number | null
          bearing: number | null
          business_type: string | null
          cashback_balance: number | null
          created_at: string
          current_lat: number | null
          current_long: number | null
          delivery_tokens: number | null
          full_name: string | null
          gig_role: string | null
          id: string
          is_online: boolean | null
          last_location_update: string | null
          lifetime_spend: number | null
          loyalty_points: number | null
          loyalty_tier: string | null
          order_capacity: number | null
          phone: string | null
          preferences: string[] | null
          pulse_credits: number | null
          referral_code: string | null
          referred_by: string | null
          role: string
          service_fulfillment: string | null
          total_referrals: number | null
          updated_at: string
          user_id: string
          vehicle_type: string | null
          wholesale_category: string | null
          wholesale_category_other: string | null
          zmw_balance: number | null
        }
        Insert: {
          available_orders?: number | null
          bearing?: number | null
          business_type?: string | null
          cashback_balance?: number | null
          created_at?: string
          current_lat?: number | null
          current_long?: number | null
          delivery_tokens?: number | null
          full_name?: string | null
          gig_role?: string | null
          id?: string
          is_online?: boolean | null
          last_location_update?: string | null
          lifetime_spend?: number | null
          loyalty_points?: number | null
          loyalty_tier?: string | null
          order_capacity?: number | null
          phone?: string | null
          preferences?: string[] | null
          pulse_credits?: number | null
          referral_code?: string | null
          referred_by?: string | null
          role?: string
          service_fulfillment?: string | null
          total_referrals?: number | null
          updated_at?: string
          user_id: string
          vehicle_type?: string | null
          wholesale_category?: string | null
          wholesale_category_other?: string | null
          zmw_balance?: number | null
        }
        Update: {
          available_orders?: number | null
          bearing?: number | null
          business_type?: string | null
          cashback_balance?: number | null
          created_at?: string
          current_lat?: number | null
          current_long?: number | null
          delivery_tokens?: number | null
          full_name?: string | null
          gig_role?: string | null
          id?: string
          is_online?: boolean | null
          last_location_update?: string | null
          lifetime_spend?: number | null
          loyalty_points?: number | null
          loyalty_tier?: string | null
          order_capacity?: number | null
          phone?: string | null
          preferences?: string[] | null
          pulse_credits?: number | null
          referral_code?: string | null
          referred_by?: string | null
          role?: string
          service_fulfillment?: string | null
          total_referrals?: number | null
          updated_at?: string
          user_id?: string
          vehicle_type?: string | null
          wholesale_category?: string | null
          wholesale_category_other?: string | null
          zmw_balance?: number | null
        }
        Relationships: []
      }
      pulse_ledger: {
        Row: {
          amount: number
          created_at: string | null
          id: string
          order_id: number | null
          type: string
          user_id: string | null
        }
        Insert: {
          amount: number
          created_at?: string | null
          id?: string
          order_id?: number | null
          type: string
          user_id?: string | null
        }
        Update: {
          amount?: number
          created_at?: string | null
          id?: string
          order_id?: number | null
          type?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pulse_ledger_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pulse_ledger_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      read_receipts: {
        Row: {
          id: string
          message_id: string
          read_at: string | null
          user_id: string
        }
        Insert: {
          id?: string
          message_id: string
          read_at?: string | null
          user_id: string
        }
        Update: {
          id?: string
          message_id?: string
          read_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "read_receipts_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
        ]
      }
      rider_profiles: {
        Row: {
          actor_id: string
          created_at: string
          current_lat: number | null
          current_lng: number | null
          is_available: boolean
          last_location_update: string | null
          rating: number
          vehicle_type: string | null
        }
        Insert: {
          actor_id: string
          created_at?: string
          current_lat?: number | null
          current_lng?: number | null
          is_available?: boolean
          last_location_update?: string | null
          rating?: number
          vehicle_type?: string | null
        }
        Update: {
          actor_id?: string
          created_at?: string
          current_lat?: number | null
          current_lng?: number | null
          is_available?: boolean
          last_location_update?: string | null
          rating?: number
          vehicle_type?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rider_profiles_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: true
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
        ]
      }
      riders: {
        Row: {
          created_at: string
          current_lat: number | null
          current_long: number | null
          id: number
          is_available: boolean | null
          license_plate: string | null
          rider_name: string | null
          tax_debt: number | null
          whatsapp_number: string | null
        }
        Insert: {
          created_at?: string
          current_lat?: number | null
          current_long?: number | null
          id?: number
          is_available?: boolean | null
          license_plate?: string | null
          rider_name?: string | null
          tax_debt?: number | null
          whatsapp_number?: string | null
        }
        Update: {
          created_at?: string
          current_lat?: number | null
          current_long?: number | null
          id?: number
          is_available?: boolean | null
          license_plate?: string | null
          rider_name?: string | null
          tax_debt?: number | null
          whatsapp_number?: string | null
        }
        Relationships: []
      }
      runners: {
        Row: {
          created_at: string
          current_lat: number | null
          current_long: number | null
          id: number
          is_active: boolean | null
          runner_name: string | null
          tax_debt: number | null
        }
        Insert: {
          created_at?: string
          current_lat?: number | null
          current_long?: number | null
          id?: number
          is_active?: boolean | null
          runner_name?: string | null
          tax_debt?: number | null
        }
        Update: {
          created_at?: string
          current_lat?: number | null
          current_long?: number | null
          id?: number
          is_active?: boolean | null
          runner_name?: string | null
          tax_debt?: number | null
        }
        Relationships: []
      }
      sme_stores: {
        Row: {
          banner_url: string | null
          brand_name: string | null
          business_type: string | null
          created_at: string
          description: string | null
          draft_data: Json | null
          hero_subtitle: string | null
          hero_title: string | null
          id: number
          is_published: boolean | null
          lat: number | null
          lng: number | null
          logo_url: string | null
          message_debt: number | null
          owner_user_id: string
          prepaid_credits: number | null
          store_slug: string | null
          storefront_config: Json | null
          whatsapp_number: string | null
          zero_fee_runs: number | null
        }
        Insert: {
          banner_url?: string | null
          brand_name?: string | null
          business_type?: string | null
          created_at?: string
          description?: string | null
          draft_data?: Json | null
          hero_subtitle?: string | null
          hero_title?: string | null
          id?: number
          is_published?: boolean | null
          lat?: number | null
          lng?: number | null
          logo_url?: string | null
          message_debt?: number | null
          owner_user_id: string
          prepaid_credits?: number | null
          store_slug?: string | null
          storefront_config?: Json | null
          whatsapp_number?: string | null
          zero_fee_runs?: number | null
        }
        Update: {
          banner_url?: string | null
          brand_name?: string | null
          business_type?: string | null
          created_at?: string
          description?: string | null
          draft_data?: Json | null
          hero_subtitle?: string | null
          hero_title?: string | null
          id?: number
          is_published?: boolean | null
          lat?: number | null
          lng?: number | null
          logo_url?: string | null
          message_debt?: number | null
          owner_user_id?: string
          prepaid_credits?: number | null
          store_slug?: string | null
          storefront_config?: Json | null
          whatsapp_number?: string | null
          zero_fee_runs?: number | null
        }
        Relationships: []
      }
      store_reviews: {
        Row: {
          created_at: string | null
          customer_id: string
          id: string
          rating: number
          review_text: string | null
          store_id: number
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          customer_id: string
          id?: string
          rating: number
          review_text?: string | null
          store_id: number
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          customer_id?: string
          id?: string
          rating?: number
          review_text?: string | null
          store_id?: number
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "store_reviews_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_reviews_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "sme_stores"
            referencedColumns: ["id"]
          },
        ]
      }
      sub_orders: {
        Row: {
          created_at: string
          id: number
          order_id: number
          status: string
          store_id: number
          subtotal: number
        }
        Insert: {
          created_at?: string
          id?: number
          order_id: number
          status?: string
          store_id: number
          subtotal: number
        }
        Update: {
          created_at?: string
          id?: number
          order_id?: number
          status?: string
          store_id?: number
          subtotal?: number
        }
        Relationships: [
          {
            foreignKeyName: "sub_orders_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sub_orders_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "sme_stores"
            referencedColumns: ["id"]
          },
        ]
      }
      vendor_cloned_items: {
        Row: {
          catalogue_item_id: number
          created_at: string
          id: string
          is_active: boolean | null
          markup_price: number
          vendor_id: string
        }
        Insert: {
          catalogue_item_id: number
          created_at?: string
          id?: string
          is_active?: boolean | null
          markup_price: number
          vendor_id: string
        }
        Update: {
          catalogue_item_id?: number
          created_at?: string
          id?: string
          is_active?: boolean | null
          markup_price?: number
          vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vendor_cloned_items_catalogue_item_id_fkey"
            columns: ["catalogue_item_id"]
            isOneToOne: false
            referencedRelation: "hive_catalogue"
            referencedColumns: ["id"]
          },
        ]
      }
      vendor_communities: {
        Row: {
          created_at: string | null
          deleted_at: string | null
          description: string | null
          id: string
          is_public: boolean | null
          logo_url: string | null
          member_count: number | null
          name: string
          updated_at: string | null
          vendor_id: string
        }
        Insert: {
          created_at?: string | null
          deleted_at?: string | null
          description?: string | null
          id?: string
          is_public?: boolean | null
          logo_url?: string | null
          member_count?: number | null
          name: string
          updated_at?: string | null
          vendor_id: string
        }
        Update: {
          created_at?: string | null
          deleted_at?: string | null
          description?: string | null
          id?: string
          is_public?: boolean | null
          logo_url?: string | null
          member_count?: number | null
          name?: string
          updated_at?: string | null
          vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vendor_communities_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
        ]
      }
      wallet_transactions: {
        Row: {
          amount: number
          created_at: string | null
          id: number
          order_id: number | null
          transaction_type: string
          wallet_id: number | null
        }
        Insert: {
          amount: number
          created_at?: string | null
          id?: number
          order_id?: number | null
          transaction_type: string
          wallet_id?: number | null
        }
        Update: {
          amount?: number
          created_at?: string | null
          id?: number
          order_id?: number | null
          transaction_type?: string
          wallet_id?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "wallet_transactions_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wallet_transactions_wallet_id_fkey"
            columns: ["wallet_id"]
            isOneToOne: false
            referencedRelation: "hive_wallets"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      merchant_bot_analytics: {
        Row: {
          customer_phone: string | null
          escrow_held: number | null
          gross_sales: number | null
          pending_orders_count: number | null
          sme_id: number | null
        }
        Relationships: []
      }
    }
    Functions: {
      assign_rider_to_delivery: {
        Args: {
          p_delivery_id: string
          p_first_stop_lat: number
          p_first_stop_lng: number
        }
        Returns: {
          estimated_pickup_minutes: number
          rider_id: string
          rider_name: string
        }[]
      }
      cancel_order_by_buyer: {
        Args: { p_buyer_actor_id: string; p_order_id: number }
        Returns: Json
      }
      check_cart_availability: {
        Args: { p_items: Json }
        Returns: {
          available_quantity: number
          is_available: boolean
          item_id: number
          item_name: string
          store_id: number
        }[]
      }
      claim_delivery_bounty: {
        Args: { p_order_id: number; p_rider_user_id: string }
        Returns: Json
      }
      claim_delivery_order: {
        Args: { p_order_uuid_token: string }
        Returns: Json
      }
      cleanup_expired_messages: { Args: never; Returns: undefined }
      clone_wholesaler_product: {
        Args: {
          p_retail_price: number
          p_vendor_store_id: number
          p_wholesaler_product_id: number
        }
        Returns: Json
      }
      create_vendor_community: {
        Args: {
          p_description?: string
          p_is_public?: boolean
          p_logo_url?: string
          p_name: string
          p_vendor_id: string
        }
        Returns: Json
      }
      earth: { Args: never; Returns: number }
      ensure_store_for_user: {
        Args: { target_user_id: string }
        Returns: {
          banner_url: string | null
          brand_name: string | null
          business_type: string | null
          created_at: string
          description: string | null
          draft_data: Json | null
          hero_subtitle: string | null
          hero_title: string | null
          id: number
          is_published: boolean | null
          lat: number | null
          lng: number | null
          logo_url: string | null
          message_debt: number | null
          owner_user_id: string
          prepaid_credits: number | null
          store_slug: string | null
          storefront_config: Json | null
          whatsapp_number: string | null
          zero_fee_runs: number | null
        }
        SetofOptions: {
          from: "*"
          to: "sme_stores"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      execute_payment_disbursement: {
        Args: {
          p_order_id: number
          p_reseller_share: number
          p_rider_share: number
          p_wholesaler_share: number
        }
        Returns: boolean
      }
      fetch_bot_merchant_stats: {
        Args: { p_sender_phone: string }
        Returns: Json
      }
      generate_store_slug: { Args: { name: string }; Returns: string }
      get_complete_schema: { Args: never; Returns: Json }
      get_conversation_messages: {
        Args: { p_conversation_id: string }
        Returns: {
          content: string
          conversation_id: string
          created_at: string
          id: string
          message_type: string
          sender_id: string
          updated_at: string
        }[]
      }
      get_guest_conversations: {
        Args: { p_guest_token: string }
        Returns: {
          context_order_id: number
          guest_tracking_token: string
          id: string
          last_message: string
          last_message_at: string
          participant_a: string
          participant_b: string
        }[]
      }
      get_guest_order: {
        Args: { p_order_id: number; p_tracking_token: string }
        Returns: {
          created_at: string
          customer_name: string
          customer_phone: string
          delivery_address: string
          id: number
          otp_code: string
          status: string
          total_price: number
          tracking_token: string
        }[]
      }
      get_or_create_customer_conversation: {
        Args: {
          p_customer_actor_id?: string
          p_guest_session_id?: string
          p_vendor_actor_id: string
        }
        Returns: Json
      }
      get_or_create_guest_actor: {
        Args: {
          p_display_name?: string
          p_phone: string
          p_session_id?: string
        }
        Returns: string
      }
      get_or_create_system_conversation: {
        Args: { p_vendor_actor_id: string }
        Returns: string
      }
      get_or_create_wallet: { Args: { p_user_role: string }; Returns: Json }
      get_or_initialize_wallet: { Args: { p_user_role: string }; Returns: Json }
      get_secure_guest_order: {
        Args: { p_order_id: number; p_tracking_token: string }
        Returns: {
          created_at: string
          customer_name: string
          customer_phone: string
          delivery_address: string
          id: number
          otp_code: string
          rider_id: number
          runner_id: number
          status: string
          total_price: number
          tracking_token: string
        }[]
      }
      get_store_review_stats: {
        Args: { p_store_id: number }
        Returns: {
          avg_rating: number
          rating_distribution: Json
          review_count: number
        }[]
      }
      get_store_reviews: {
        Args: { p_limit?: number; p_offset?: number; p_store_id: number }
        Returns: {
          created_at: string
          customer_avatar: string
          customer_name: string
          id: string
          rating: number
          review_text: string
        }[]
      }
      get_unread_count: {
        Args: { p_conversation_id: string; p_user_id: string }
        Returns: number
      }
      is_runner: { Args: { _user_id: string }; Returns: boolean }
      join_community: {
        Args: { p_community_id: string; p_user_id: string }
        Returns: Json
      }
      mark_messages_as_read: {
        Args: { p_message_ids: string[]; p_user_id: string }
        Returns: undefined
      }
      secure_place_multi_store_order: {
        Args: {
          p_customer_actor_id: string
          p_customer_name: string
          p_customer_phone: string
          p_delivery_address: string
          p_delivery_lat: number
          p_delivery_lng: number
          p_items: Json
        }
        Returns: {
          delivery_fee: number
          delivery_id: string
          grand_total: number
          order_id: number
          otp_code: string
          sub_order_ids: number[]
          total_amount: number
          tracking_token: string
        }[]
      }
      secure_place_order:
        | {
            Args: {
              p_buyer_id?: string
              p_customer_actor_id?: string
              p_customer_name?: string
              p_customer_phone?: string
              p_delivery_address?: string
              p_item_id?: number
              p_item_type?: string
              p_quantity?: number
              p_scheduled_date?: string
              p_service_notes?: string
              p_sme_id?: number
              p_store_id?: number
            }
            Returns: {
              conversation_id: string
              message: string
              order_id: number
              otp_code: string
              status: string
              total_to_pay: number
              tracking_token: string
            }[]
          }
        | {
            Args: {
              p_buyer_id?: string
              p_customer_actor_id?: string
              p_customer_name?: string
              p_customer_phone?: string
              p_delivery_address?: string
              p_item_id?: number
              p_item_type?: string
              p_quantity?: number
              p_scheduled_date?: string
              p_service_notes?: string
              p_sme_id?: number
              p_store_id?: number
            }
            Returns: {
              conversation_id: string
              message: string
              order_id: number
              otp_code: string
              status: string
              total_to_pay: number
              tracking_token: string
            }[]
          }
      send_conversation_message: {
        Args: {
          p_content: string
          p_conversation_id: string
          p_guest_session_id?: string
        }
        Returns: Json
      }
      settle_order_commission: {
        Args: { p_order_id: number }
        Returns: {
          rider_commission: number
          store_commission: number
          total_commission: number
        }[]
      }
      submit_store_review: {
        Args: {
          p_customer_id: string
          p_rating: number
          p_review_text: string
          p_store_id: number
        }
        Returns: {
          error: string
          review_id: string
          success: boolean
        }[]
      }
      update_delivery_status: {
        Args: {
          p_delivery_id: string
          p_rider_lat?: number
          p_rider_lng?: number
          p_status: string
        }
        Returns: {
          message: string
          success: boolean
        }[]
      }
      upgrade_guest_to_registered: {
        Args: { p_actor_id: string; p_profile_id: string }
        Returns: undefined
      }
      verify_delivery_otp: {
        Args: { p_order_id: number; p_otp_code: string }
        Returns: boolean
      }
      verify_delivery_pin: {
        Args: { p_input_pin: string; p_order_id: number }
        Returns: Json
      }
    }
    Enums: {
      hive_chat_room_type: "buyer_to_vendor" | "buyer_to_rider"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      hive_chat_room_type: ["buyer_to_vendor", "buyer_to_rider"],
    },
  },
} as const
