export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      app_settings: {
        Row: {
          created_at: string
          description: string | null
          id: string
          key: string
          updated_at: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          key: string
          updated_at?: string
          value: NonNullable<Json>
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          key?: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      bike_models: {
        Row: {
          category: Database["public"]["Enums"]["bike_category"]
          created_at: string
          deleted_at: string | null
          id: string
          image_url: string | null
          is_active: boolean
          name: string
          sort_order: number
          specs: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category: Database["public"]["Enums"]["bike_category"]
          created_at?: string
          deleted_at?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          name: string
          sort_order?: number
          specs?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          category?: Database["public"]["Enums"]["bike_category"]
          created_at?: string
          deleted_at?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          name?: string
          sort_order?: number
          specs?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: []
      }
      bike_variants: {
        Row: {
          approx_on_road_price_inr: number | null
          colors: string[]
          created_at: string
          deleted_at: string | null
          ex_showroom_price_inr: number | null
          id: string
          is_active: boolean
          model_id: string
          price_updated_at: string | null
          updated_at: string
          variant_name: string
        }
        ComputedFields: never
        Insert: {
          approx_on_road_price_inr?: number | null
          colors?: string[]
          created_at?: string
          deleted_at?: string | null
          ex_showroom_price_inr?: number | null
          id?: string
          is_active?: boolean
          model_id: string
          price_updated_at?: string | null
          updated_at?: string
          variant_name: string
        }
        Update: {
          approx_on_road_price_inr?: number | null
          colors?: string[]
          created_at?: string
          deleted_at?: string | null
          ex_showroom_price_inr?: number | null
          id?: string
          is_active?: boolean
          model_id?: string
          price_updated_at?: string | null
          updated_at?: string
          variant_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "bike_variants_model_id_fkey"
            columns: ["model_id"]
            isOneToOne: false
            referencedRelation: "bike_models"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_sessions: {
        Row: {
          created_at: string
          customer_id: string
          data: NonNullable<Json>
          flow: string | null
          id: string
          step: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customer_id: string
          data?: NonNullable<Json>
          flow?: string | null
          id?: string
          step?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          customer_id?: string
          data?: NonNullable<Json>
          flow?: string | null
          id?: string
          step?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_sessions_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: true
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          assigned_to: string | null
          bot_paused: boolean
          created_at: string
          customer_id: string
          id: string
          last_message_at: string | null
          paused_at: string | null
          paused_by: string | null
          paused_reason: Database["public"]["Enums"]["pause_reason"] | null
          unread_count: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          bot_paused?: boolean
          created_at?: string
          customer_id: string
          id?: string
          last_message_at?: string | null
          paused_at?: string | null
          paused_by?: string | null
          paused_reason?: Database["public"]["Enums"]["pause_reason"] | null
          unread_count?: number
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          bot_paused?: boolean
          created_at?: string
          customer_id?: string
          id?: string
          last_message_at?: string | null
          paused_at?: string | null
          paused_by?: string | null
          paused_reason?: Database["public"]["Enums"]["pause_reason"] | null
          unread_count?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversations_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "staff_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: true
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_paused_by_fkey"
            columns: ["paused_by"]
            isOneToOne: false
            referencedRelation: "staff_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_vehicles: {
        Row: {
          avg_km_per_day: number | null
          chassis_no: string | null
          created_at: string
          customer_id: string
          id: string
          is_active: boolean
          last_service_date: string | null
          last_service_km: number | null
          model_name_text: string | null
          next_service_due_date: string | null
          next_service_due_km: number | null
          purchase_date: string | null
          registration_no: string | null
          reported_km: number | null
          reported_km_at: string | null
          services_done_count: number
          updated_at: string
          variant_id: string | null
        }
        ComputedFields: never
        Insert: {
          avg_km_per_day?: number | null
          chassis_no?: string | null
          created_at?: string
          customer_id: string
          id?: string
          is_active?: boolean
          last_service_date?: string | null
          last_service_km?: number | null
          model_name_text?: string | null
          next_service_due_date?: string | null
          next_service_due_km?: number | null
          purchase_date?: string | null
          registration_no?: string | null
          reported_km?: number | null
          reported_km_at?: string | null
          services_done_count?: number
          updated_at?: string
          variant_id?: string | null
        }
        Update: {
          avg_km_per_day?: number | null
          chassis_no?: string | null
          created_at?: string
          customer_id?: string
          id?: string
          is_active?: boolean
          last_service_date?: string | null
          last_service_km?: number | null
          model_name_text?: string | null
          next_service_due_date?: string | null
          next_service_due_km?: number | null
          purchase_date?: string | null
          registration_no?: string | null
          reported_km?: number | null
          reported_km_at?: string | null
          services_done_count?: number
          updated_at?: string
          variant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "customer_vehicles_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_vehicles_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "bike_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      customers: {
        Row: {
          address: string | null
          area: string | null
          city: string | null
          created_at: string
          deleted_at: string | null
          id: string
          is_active: boolean
          last_inbound_at: string | null
          name: string | null
          notes: string | null
          opted_in: boolean
          opted_in_at: string | null
          opted_out_at: string | null
          phone: string
          preferred_language: Database["public"]["Enums"]["language_code"]
          source: Database["public"]["Enums"]["customer_source"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          area?: string | null
          city?: string | null
          created_at?: string
          deleted_at?: string | null
          id?: string
          is_active?: boolean
          last_inbound_at?: string | null
          name?: string | null
          notes?: string | null
          opted_in?: boolean
          opted_in_at?: string | null
          opted_out_at?: string | null
          phone: string
          preferred_language?: Database["public"]["Enums"]["language_code"]
          source: Database["public"]["Enums"]["customer_source"]
          updated_at?: string
        }
        Update: {
          address?: string | null
          area?: string | null
          city?: string | null
          created_at?: string
          deleted_at?: string | null
          id?: string
          is_active?: boolean
          last_inbound_at?: string | null
          name?: string | null
          notes?: string | null
          opted_in?: boolean
          opted_in_at?: string | null
          opted_out_at?: string | null
          phone?: string
          preferred_language?: Database["public"]["Enums"]["language_code"]
          source?: Database["public"]["Enums"]["customer_source"]
          updated_at?: string
        }
        Relationships: []
      }
      faqs: {
        Row: {
          answer: string
          category: string | null
          created_at: string
          id: string
          is_active: boolean
          question: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          answer: string
          category?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          question: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          answer?: string
          category?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          question?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      lead_activities: {
        Row: {
          created_at: string
          id: string
          lead_id: string
          note: string | null
          staff_id: string | null
          type: Database["public"]["Enums"]["lead_activity_type"]
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          lead_id: string
          note?: string | null
          staff_id?: string | null
          type: Database["public"]["Enums"]["lead_activity_type"]
        }
        Update: {
          created_at?: string
          id?: string
          lead_id?: string
          note?: string | null
          staff_id?: string | null
          type?: Database["public"]["Enums"]["lead_activity_type"]
        }
        Relationships: [
          {
            foreignKeyName: "lead_activities_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_activities_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "staff_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      leads: {
        Row: {
          assigned_to: string | null
          budget_inr: number | null
          created_at: string
          customer_id: string
          deleted_at: string | null
          exchange_details: Json | null
          exchange_needed: boolean
          finance_needed: boolean
          finance_notes: string | null
          id: string
          interested_model_id: string | null
          interested_variant_id: string | null
          is_active: boolean
          lost_note: string | null
          lost_reason: Database["public"]["Enums"]["lost_reason"] | null
          next_follow_up_at: string | null
          preferred_color: string | null
          source: Database["public"]["Enums"]["lead_source"]
          status: Database["public"]["Enums"]["lead_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          budget_inr?: number | null
          created_at?: string
          customer_id: string
          deleted_at?: string | null
          exchange_details?: Json | null
          exchange_needed?: boolean
          finance_needed?: boolean
          finance_notes?: string | null
          id?: string
          interested_model_id?: string | null
          interested_variant_id?: string | null
          is_active?: boolean
          lost_note?: string | null
          lost_reason?: Database["public"]["Enums"]["lost_reason"] | null
          next_follow_up_at?: string | null
          preferred_color?: string | null
          source: Database["public"]["Enums"]["lead_source"]
          status?: Database["public"]["Enums"]["lead_status"]
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          budget_inr?: number | null
          created_at?: string
          customer_id?: string
          deleted_at?: string | null
          exchange_details?: Json | null
          exchange_needed?: boolean
          finance_needed?: boolean
          finance_notes?: string | null
          id?: string
          interested_model_id?: string | null
          interested_variant_id?: string | null
          is_active?: boolean
          lost_note?: string | null
          lost_reason?: Database["public"]["Enums"]["lost_reason"] | null
          next_follow_up_at?: string | null
          preferred_color?: string | null
          source?: Database["public"]["Enums"]["lead_source"]
          status?: Database["public"]["Enums"]["lead_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "leads_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "staff_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_interested_model_id_fkey"
            columns: ["interested_model_id"]
            isOneToOne: false
            referencedRelation: "bike_models"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_interested_variant_id_fkey"
            columns: ["interested_variant_id"]
            isOneToOne: false
            referencedRelation: "bike_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          body: string | null
          conversation_id: string
          created_at: string
          customer_id: string
          direction: Database["public"]["Enums"]["message_direction"]
          error: string | null
          id: string
          payload: Json | null
          sender: Database["public"]["Enums"]["message_sender"]
          staff_id: string | null
          type: Database["public"]["Enums"]["message_type"]
          updated_at: string
          wa_message_id: string | null
          wa_status: Database["public"]["Enums"]["wa_status"] | null
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          conversation_id: string
          created_at?: string
          customer_id: string
          direction: Database["public"]["Enums"]["message_direction"]
          error?: string | null
          id?: string
          payload?: Json | null
          sender: Database["public"]["Enums"]["message_sender"]
          staff_id?: string | null
          type: Database["public"]["Enums"]["message_type"]
          updated_at?: string
          wa_message_id?: string | null
          wa_status?: Database["public"]["Enums"]["wa_status"] | null
        }
        Update: {
          body?: string | null
          conversation_id?: string
          created_at?: string
          customer_id?: string
          direction?: Database["public"]["Enums"]["message_direction"]
          error?: string | null
          id?: string
          payload?: Json | null
          sender?: Database["public"]["Enums"]["message_sender"]
          staff_id?: string | null
          type?: Database["public"]["Enums"]["message_type"]
          updated_at?: string
          wa_message_id?: string | null
          wa_status?: Database["public"]["Enums"]["wa_status"] | null
        }
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_customer_id_fkey"
            columns: ["conversation_id", "customer_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id", "customer_id"]
          },
          {
            foreignKeyName: "messages_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "staff_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      offers: {
        Row: {
          created_at: string
          description: string
          id: string
          is_active: boolean
          model_id: string | null
          title: string
          updated_at: string
          valid_from: string
          valid_to: string
          variant_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description: string
          id?: string
          is_active?: boolean
          model_id?: string | null
          title: string
          updated_at?: string
          valid_from: string
          valid_to: string
          variant_id?: string | null
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          is_active?: boolean
          model_id?: string | null
          title?: string
          updated_at?: string
          valid_from?: string
          valid_to?: string
          variant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "offers_model_id_fkey"
            columns: ["model_id"]
            isOneToOne: false
            referencedRelation: "bike_models"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "offers_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "bike_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      parts_enquiries: {
        Row: {
          bike_model_text: string | null
          created_at: string
          customer_id: string
          handled_by: string | null
          id: string
          part_name: string
          photo_media_id: string | null
          staff_reply: string | null
          status: Database["public"]["Enums"]["parts_enquiry_status"]
          updated_at: string
          vehicle_id: string | null
        }
        ComputedFields: never
        Insert: {
          bike_model_text?: string | null
          created_at?: string
          customer_id: string
          handled_by?: string | null
          id?: string
          part_name: string
          photo_media_id?: string | null
          staff_reply?: string | null
          status?: Database["public"]["Enums"]["parts_enquiry_status"]
          updated_at?: string
          vehicle_id?: string | null
        }
        Update: {
          bike_model_text?: string | null
          created_at?: string
          customer_id?: string
          handled_by?: string | null
          id?: string
          part_name?: string
          photo_media_id?: string | null
          staff_reply?: string | null
          status?: Database["public"]["Enums"]["parts_enquiry_status"]
          updated_at?: string
          vehicle_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "parts_enquiries_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "parts_enquiries_handled_by_fkey"
            columns: ["handled_by"]
            isOneToOne: false
            referencedRelation: "staff_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "parts_enquiries_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "customer_vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      pickup_drop_requests: {
        Row: {
          address: string
          booking_id: string
          created_at: string
          customer_id: string
          handled_by: string | null
          id: string
          preferred_time: string | null
          status: Database["public"]["Enums"]["pickup_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address: string
          booking_id: string
          created_at?: string
          customer_id: string
          handled_by?: string | null
          id?: string
          preferred_time?: string | null
          status?: Database["public"]["Enums"]["pickup_status"]
          updated_at?: string
        }
        Update: {
          address?: string
          booking_id?: string
          created_at?: string
          customer_id?: string
          handled_by?: string | null
          id?: string
          preferred_time?: string | null
          status?: Database["public"]["Enums"]["pickup_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pickup_drop_requests_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "service_bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pickup_drop_requests_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pickup_drop_requests_handled_by_fkey"
            columns: ["handled_by"]
            isOneToOne: false
            referencedRelation: "staff_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      sales: {
        Row: {
          chassis_no: string
          color: string | null
          created_at: string
          customer_id: string
          delivery_date: string | null
          engine_no: string | null
          id: string
          lead_id: string | null
          registration_no: string | null
          sale_date: string
          sold_by: string | null
          updated_at: string
          variant_id: string
          vehicle_id: string
        }
        ComputedFields: never
        Insert: {
          chassis_no: string
          color?: string | null
          created_at?: string
          customer_id: string
          delivery_date?: string | null
          engine_no?: string | null
          id?: string
          lead_id?: string | null
          registration_no?: string | null
          sale_date: string
          sold_by?: string | null
          updated_at?: string
          variant_id: string
          vehicle_id: string
        }
        Update: {
          chassis_no?: string
          color?: string | null
          created_at?: string
          customer_id?: string
          delivery_date?: string | null
          engine_no?: string | null
          id?: string
          lead_id?: string | null
          registration_no?: string | null
          sale_date?: string
          sold_by?: string | null
          updated_at?: string
          variant_id?: string
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sales_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_lead_id_customer_id_fkey"
            columns: ["lead_id", "customer_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id", "customer_id"]
          },
          {
            foreignKeyName: "sales_sold_by_fkey"
            columns: ["sold_by"]
            isOneToOne: false
            referencedRelation: "staff_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "bike_variants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_vehicle_id_customer_id_fkey"
            columns: ["vehicle_id", "customer_id"]
            isOneToOne: false
            referencedRelation: "customer_vehicles"
            referencedColumns: ["id", "customer_id"]
          },
        ]
      }
      service_bookings: {
        Row: {
          cancelled_at: string | null
          created_at: string
          created_by: Database["public"]["Enums"]["created_by_type"]
          customer_complaint: string | null
          customer_id: string
          delivered_at: string | null
          external_job_card_no: string | null
          handled_by: string | null
          id: string
          km_at_service: number | null
          pickup_drop: boolean
          service_type: Database["public"]["Enums"]["service_type"]
          slot_id: string
          status: Database["public"]["Enums"]["booking_status"]
          updated_at: string
          vehicle_id: string
        }
        ComputedFields: never
        Insert: {
          cancelled_at?: string | null
          created_at?: string
          created_by: Database["public"]["Enums"]["created_by_type"]
          customer_complaint?: string | null
          customer_id: string
          delivered_at?: string | null
          external_job_card_no?: string | null
          handled_by?: string | null
          id?: string
          km_at_service?: number | null
          pickup_drop?: boolean
          service_type: Database["public"]["Enums"]["service_type"]
          slot_id: string
          status?: Database["public"]["Enums"]["booking_status"]
          updated_at?: string
          vehicle_id: string
        }
        Update: {
          cancelled_at?: string | null
          created_at?: string
          created_by?: Database["public"]["Enums"]["created_by_type"]
          customer_complaint?: string | null
          customer_id?: string
          delivered_at?: string | null
          external_job_card_no?: string | null
          handled_by?: string | null
          id?: string
          km_at_service?: number | null
          pickup_drop?: boolean
          service_type?: Database["public"]["Enums"]["service_type"]
          slot_id?: string
          status?: Database["public"]["Enums"]["booking_status"]
          updated_at?: string
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "service_bookings_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_bookings_handled_by_fkey"
            columns: ["handled_by"]
            isOneToOne: false
            referencedRelation: "staff_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_bookings_slot_id_fkey"
            columns: ["slot_id"]
            isOneToOne: false
            referencedRelation: "service_slots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_bookings_vehicle_id_customer_id_fkey"
            columns: ["vehicle_id", "customer_id"]
            isOneToOne: false
            referencedRelation: "customer_vehicles"
            referencedColumns: ["id", "customer_id"]
          },
        ]
      }
      service_reminders: {
        Row: {
          booking_id: string | null
          created_at: string
          customer_id: string
          due_date: string
          due_km: number | null
          error: string | null
          id: string
          reason: Database["public"]["Enums"]["reminder_reason"]
          sent_at: string | null
          status: Database["public"]["Enums"]["reminder_status"]
          template_name: string | null
          updated_at: string
          vehicle_id: string
          wa_message_id: string | null
        }
        ComputedFields: never
        Insert: {
          booking_id?: string | null
          created_at?: string
          customer_id: string
          due_date: string
          due_km?: number | null
          error?: string | null
          id?: string
          reason: Database["public"]["Enums"]["reminder_reason"]
          sent_at?: string | null
          status?: Database["public"]["Enums"]["reminder_status"]
          template_name?: string | null
          updated_at?: string
          vehicle_id: string
          wa_message_id?: string | null
        }
        Update: {
          booking_id?: string | null
          created_at?: string
          customer_id?: string
          due_date?: string
          due_km?: number | null
          error?: string | null
          id?: string
          reason?: Database["public"]["Enums"]["reminder_reason"]
          sent_at?: string | null
          status?: Database["public"]["Enums"]["reminder_status"]
          template_name?: string | null
          updated_at?: string
          vehicle_id?: string
          wa_message_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "service_reminders_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "service_bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_reminders_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_reminders_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "customer_vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      service_schedule_rules: {
        Row: {
          category: Database["public"]["Enums"]["bike_category"] | null
          created_at: string
          due_days_from_purchase: number | null
          due_km: number | null
          id: string
          is_active: boolean
          is_free: boolean
          is_repeating: boolean
          label: string
          repeat_every_days: number | null
          repeat_every_km: number | null
          service_number: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: Database["public"]["Enums"]["bike_category"] | null
          created_at?: string
          due_days_from_purchase?: number | null
          due_km?: number | null
          id?: string
          is_active?: boolean
          is_free?: boolean
          is_repeating?: boolean
          label: string
          repeat_every_days?: number | null
          repeat_every_km?: number | null
          service_number: number
          updated_at?: string
        }
        Update: {
          category?: Database["public"]["Enums"]["bike_category"] | null
          created_at?: string
          due_days_from_purchase?: number | null
          due_km?: number | null
          id?: string
          is_active?: boolean
          is_free?: boolean
          is_repeating?: boolean
          label?: string
          repeat_every_days?: number | null
          repeat_every_km?: number | null
          service_number?: number
          updated_at?: string
        }
        Relationships: []
      }
      service_slot_templates: {
        Row: {
          capacity: number
          created_at: string
          id: string
          is_active: boolean
          start_time: string
          updated_at: string
          weekday: number
        }
        ComputedFields: never
        Insert: {
          capacity: number
          created_at?: string
          id?: string
          is_active?: boolean
          start_time: string
          updated_at?: string
          weekday: number
        }
        Update: {
          capacity?: number
          created_at?: string
          id?: string
          is_active?: boolean
          start_time?: string
          updated_at?: string
          weekday?: number
        }
        Relationships: []
      }
      service_slots: {
        Row: {
          booked_count: number
          capacity: number
          created_at: string
          id: string
          slot_date: string
          start_time: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          booked_count?: number
          capacity: number
          created_at?: string
          id?: string
          slot_date: string
          start_time: string
          updated_at?: string
        }
        Update: {
          booked_count?: number
          capacity?: number
          created_at?: string
          id?: string
          slot_date?: string
          start_time?: string
          updated_at?: string
        }
        Relationships: []
      }
      showroom_holidays: {
        Row: {
          created_at: string
          holiday_date: string
          id: string
          reason: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          holiday_date: string
          id?: string
          reason?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          holiday_date?: string
          id?: string
          reason?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      staff_profiles: {
        Row: {
          created_at: string
          full_name: string
          id: string
          is_active: boolean
          phone: string | null
          role: Database["public"]["Enums"]["staff_role"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          full_name: string
          id: string
          is_active?: boolean
          phone?: string | null
          role: Database["public"]["Enums"]["staff_role"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          full_name?: string
          id?: string
          is_active?: boolean
          phone?: string | null
          role?: Database["public"]["Enums"]["staff_role"]
          updated_at?: string
        }
        Relationships: []
      }
      test_rides: {
        Row: {
          assigned_to: string | null
          created_at: string
          customer_id: string
          id: string
          lead_id: string
          model_id: string
          notes: string | null
          ride_date: string
          status: Database["public"]["Enums"]["test_ride_status"]
          time_slot: string
          updated_at: string
          variant_id: string | null
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          created_at?: string
          customer_id: string
          id?: string
          lead_id: string
          model_id: string
          notes?: string | null
          ride_date: string
          status?: Database["public"]["Enums"]["test_ride_status"]
          time_slot: string
          updated_at?: string
          variant_id?: string | null
        }
        Update: {
          assigned_to?: string | null
          created_at?: string
          customer_id?: string
          id?: string
          lead_id?: string
          model_id?: string
          notes?: string | null
          ride_date?: string
          status?: Database["public"]["Enums"]["test_ride_status"]
          time_slot?: string
          updated_at?: string
          variant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "test_rides_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "staff_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "test_rides_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "test_rides_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "test_rides_model_id_fkey"
            columns: ["model_id"]
            isOneToOne: false
            referencedRelation: "bike_models"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "test_rides_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "bike_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      vehicle_service_records: {
        Row: {
          booking_id: string | null
          created_at: string
          external_job_card_no: string | null
          id: string
          is_scheduled_service: boolean
          km: number | null
          service_date: string
          service_label: string | null
          source: Database["public"]["Enums"]["service_record_source"]
          updated_at: string
          vehicle_id: string
        }
        ComputedFields: never
        Insert: {
          booking_id?: string | null
          created_at?: string
          external_job_card_no?: string | null
          id?: string
          is_scheduled_service?: boolean
          km?: number | null
          service_date: string
          service_label?: string | null
          source: Database["public"]["Enums"]["service_record_source"]
          updated_at?: string
          vehicle_id: string
        }
        Update: {
          booking_id?: string | null
          created_at?: string
          external_job_card_no?: string | null
          id?: string
          is_scheduled_service?: boolean
          km?: number | null
          service_date?: string
          service_label?: string | null
          source?: Database["public"]["Enums"]["service_record_source"]
          updated_at?: string
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vehicle_service_records_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "service_bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_service_records_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "customer_vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_inbound_message: {
        Args: {
          p_body?: string
          p_payload?: Json
          p_phone: string
          p_received_at: string
          p_type: Database["public"]["Enums"]["message_type"]
          p_wa_message_id: string
        }
        Returns: string
      }
      book_service_slot: {
        Args: {
          p_complaint?: string
          p_created_by?: Database["public"]["Enums"]["created_by_type"]
          p_customer_id: string
          p_pickup_drop?: boolean
          p_service_type: Database["public"]["Enums"]["service_type"]
          p_slot_id: string
          p_vehicle_id: string
        }
        Returns: string
      }
      cancel_service_booking: {
        Args: { p_booking_id: string }
        Returns: undefined
      }
      generate_service_slots: { Args: { p_days?: number }; Returns: number }
      has_any_role: {
        Args: { p_roles: Database["public"]["Enums"]["staff_role"][] }
        Returns: boolean
      }
      is_service_role: { Args: Record<PropertyKey, never>; Returns: boolean }
      recalc_vehicle_service_due: {
        Args: { p_vehicle_id: string }
        Returns: undefined
      }
      record_sale: {
        Args: {
          p_chassis_no: string
          p_color?: string
          p_customer_id: string
          p_delivery_date?: string
          p_engine_no?: string
          p_lead_id?: string
          p_registration_no?: string
          p_sale_date: string
          p_sold_by?: string
          p_variant_id: string
        }
        Returns: string
      }
      record_service_delivery: {
        Args: { p_booking_id: string; p_km: number; p_service_label?: string }
        Returns: undefined
      }
      report_vehicle_km: {
        Args: { p_km: number; p_vehicle_id: string }
        Returns: undefined
      }
    }
    Enums: {
      bike_category: "scooter" | "motorcycle"
      booking_status:
        | "booked"
        | "confirmed"
        | "in_progress"
        | "ready"
        | "delivered"
        | "cancelled"
        | "no_show"
      created_by_type: "bot" | "staff"
      customer_source:
        | "whatsapp"
        | "excel_import"
        | "walk_in"
        | "referral"
        | "social"
        | "other"
      language_code: "en" | "hi" | "hinglish"
      lead_activity_type: "note" | "call" | "status_change" | "whatsapp"
      lead_source:
        | "whatsapp"
        | "walk_in"
        | "phone"
        | "referral"
        | "social"
        | "other"
      lead_status:
        | "new"
        | "contacted"
        | "test_ride"
        | "negotiation"
        | "won"
        | "lost"
      lost_reason:
        | "price"
        | "bought_other_brand"
        | "bought_elsewhere"
        | "finance_rejected"
        | "no_response"
        | "postponed"
        | "other"
      message_direction: "in" | "out"
      message_sender: "customer" | "bot" | "staff"
      message_type: "text" | "button" | "list" | "image" | "template" | "other"
      parts_enquiry_status:
        | "new"
        | "checking"
        | "available"
        | "not_available"
        | "ordered"
        | "closed"
      pause_reason:
        | "customer_request"
        | "complaint"
        | "finance"
        | "exchange"
        | "bot_failure"
        | "staff"
      pickup_status:
        | "requested"
        | "confirmed"
        | "picked_up"
        | "dropped"
        | "cancelled"
      reminder_reason: "date" | "km"
      reminder_status: "pending" | "sent" | "failed" | "booked" | "skipped"
      service_record_source: "booking" | "excel_import" | "manual"
      service_type: "free" | "paid" | "repair" | "other"
      staff_role: "owner" | "sales" | "service"
      test_ride_status:
        | "requested"
        | "confirmed"
        | "completed"
        | "cancelled"
        | "no_show"
      wa_status: "sent" | "delivered" | "read" | "failed"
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
      bike_category: ["scooter", "motorcycle"],
      booking_status: [
        "booked",
        "confirmed",
        "in_progress",
        "ready",
        "delivered",
        "cancelled",
        "no_show",
      ],
      created_by_type: ["bot", "staff"],
      customer_source: [
        "whatsapp",
        "excel_import",
        "walk_in",
        "referral",
        "social",
        "other",
      ],
      language_code: ["en", "hi", "hinglish"],
      lead_activity_type: ["note", "call", "status_change", "whatsapp"],
      lead_source: [
        "whatsapp",
        "walk_in",
        "phone",
        "referral",
        "social",
        "other",
      ],
      lead_status: [
        "new",
        "contacted",
        "test_ride",
        "negotiation",
        "won",
        "lost",
      ],
      lost_reason: [
        "price",
        "bought_other_brand",
        "bought_elsewhere",
        "finance_rejected",
        "no_response",
        "postponed",
        "other",
      ],
      message_direction: ["in", "out"],
      message_sender: ["customer", "bot", "staff"],
      message_type: ["text", "button", "list", "image", "template", "other"],
      parts_enquiry_status: [
        "new",
        "checking",
        "available",
        "not_available",
        "ordered",
        "closed",
      ],
      pause_reason: [
        "customer_request",
        "complaint",
        "finance",
        "exchange",
        "bot_failure",
        "staff",
      ],
      pickup_status: [
        "requested",
        "confirmed",
        "picked_up",
        "dropped",
        "cancelled",
      ],
      reminder_reason: ["date", "km"],
      reminder_status: ["pending", "sent", "failed", "booked", "skipped"],
      service_record_source: ["booking", "excel_import", "manual"],
      service_type: ["free", "paid", "repair", "other"],
      staff_role: ["owner", "sales", "service"],
      test_ride_status: [
        "requested",
        "confirmed",
        "completed",
        "cancelled",
        "no_show",
      ],
      wa_status: ["sent", "delivered", "read", "failed"],
    },
  },
} as const
