/**
 * Auto-generated Supabase database types.
 * Re-generate with: supabase gen types typescript --project-id YOUR_PROJECT_ID
 */
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string
          full_name: string | null
          phone: string | null
          avatar_url: string | null
          role: 'super_admin' | 'clinic_owner' | 'dentist' | 'receptionist' | 'staff' | 'patient'
          created_at: string
          updated_at: string
        }
        Insert: Omit<Database['public']['Tables']['profiles']['Row'], 'created_at' | 'updated_at'>
        Update: Partial<Database['public']['Tables']['profiles']['Insert']>
      }
      clinics: {
        Row: {
          id: string
          owner_id: string
          name: string
          slug: string
          logo_url: string | null
          address: string | null
          city: string | null
          state: string | null
          pincode: string | null
          phone: string | null
          email: string | null
          website: string | null
          registration_number: string | null
          gstin: string | null
          working_hours: Json | null
          is_active: boolean
          created_at: string
          updated_at: string
        }
        Insert: Omit<Database['public']['Tables']['clinics']['Row'], 'created_at' | 'updated_at'>
        Update: Partial<Database['public']['Tables']['clinics']['Insert']>
      }
      clinic_members: {
        Row: {
          id: string
          clinic_id: string
          user_id: string
          role: 'clinic_owner' | 'dentist' | 'receptionist' | 'staff'
          is_active: boolean
          created_at: string
        }
        Insert: Omit<Database['public']['Tables']['clinic_members']['Row'], 'created_at'>
        Update: Partial<Database['public']['Tables']['clinic_members']['Insert']>
      }
      patients: {
        Row: {
          id: string
          clinic_id: string
          patient_number: string
          full_name: string
          date_of_birth: string | null
          gender: 'male' | 'female' | 'other' | null
          phone: string
          email: string | null
          address: string | null
          city: string | null
          emergency_contact_name: string | null
          emergency_contact_phone: string | null
          blood_group: string | null
          allergies: string | null
          medical_history: string | null
          current_medications: string | null
          notes: string | null
          is_active: boolean
          user_id: string | null
          created_at: string
          updated_at: string
        }
        Insert: Omit<Database['public']['Tables']['patients']['Row'], 'created_at' | 'updated_at'>
        Update: Partial<Database['public']['Tables']['patients']['Insert']>
      }
      appointments: {
        Row: {
          id: string
          clinic_id: string
          patient_id: string
          doctor_id: string | null
          appointment_date: string
          start_time: string
          end_time: string
          duration_minutes: number
          treatment_type: string | null
          status: 'scheduled' | 'confirmed' | 'arrived' | 'in_progress' | 'completed' | 'cancelled' | 'no_show'
          notes: string | null
          created_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: Omit<Database['public']['Tables']['appointments']['Row'], 'created_at' | 'updated_at'>
        Update: Partial<Database['public']['Tables']['appointments']['Insert']>
      }
      treatments: {
        Row: {
          id: string
          clinic_id: string
          patient_id: string
          appointment_id: string | null
          doctor_id: string | null
          treatment_name: string
          category: string | null
          tooth_number: string | null
          status: 'recommended' | 'planned' | 'in_progress' | 'completed' | 'cancelled'
          estimated_cost: number | null
          actual_cost: number | null
          notes: string | null
          treatment_date: string | null
          created_at: string
          updated_at: string
        }
        Insert: Omit<Database['public']['Tables']['treatments']['Row'], 'created_at' | 'updated_at'>
        Update: Partial<Database['public']['Tables']['treatments']['Insert']>
      }
      invoices: {
        Row: {
          id: string
          clinic_id: string
          patient_id: string
          invoice_number: string
          invoice_date: string
          due_date: string | null
          subtotal: number
          discount_amount: number
          tax_amount: number
          total_amount: number
          paid_amount: number
          balance_amount: number
          status: 'draft' | 'sent' | 'paid' | 'partial' | 'overdue' | 'cancelled'
          notes: string | null
          created_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: Omit<Database['public']['Tables']['invoices']['Row'], 'created_at' | 'updated_at'>
        Update: Partial<Database['public']['Tables']['invoices']['Insert']>
      }
      invoice_items: {
        Row: {
          id: string
          invoice_id: string
          clinic_id: string
          description: string
          quantity: number
          unit_price: number
          total_price: number
          created_at: string
        }
        Insert: Omit<Database['public']['Tables']['invoice_items']['Row'], 'created_at'>
        Update: Partial<Database['public']['Tables']['invoice_items']['Insert']>
      }
      payments: {
        Row: {
          id: string
          clinic_id: string
          invoice_id: string
          patient_id: string
          amount: number
          payment_method: 'cash' | 'upi' | 'card' | 'bank_transfer' | 'other'
          payment_date: string
          reference_number: string | null
          notes: string | null
          created_by: string | null
          created_at: string
        }
        Insert: Omit<Database['public']['Tables']['payments']['Row'], 'created_at'>
        Update: Partial<Database['public']['Tables']['payments']['Insert']>
      }
      prescriptions: {
        Row: {
          id: string
          clinic_id: string
          patient_id: string
          doctor_id: string | null
          appointment_id: string | null
          prescription_date: string
          diagnosis: string | null
          notes: string | null
          is_active: boolean
          created_at: string
          updated_at: string
        }
        Insert: Omit<Database['public']['Tables']['prescriptions']['Row'], 'created_at' | 'updated_at'>
        Update: Partial<Database['public']['Tables']['prescriptions']['Insert']>
      }
      prescription_items: {
        Row: {
          id: string
          prescription_id: string
          clinic_id: string
          medicine_name: string
          dosage: string | null
          frequency: string | null
          duration: string | null
          instructions: string | null
          created_at: string
        }
        Insert: Omit<Database['public']['Tables']['prescription_items']['Row'], 'created_at'>
        Update: Partial<Database['public']['Tables']['prescription_items']['Insert']>
      }
      expenses: {
        Row: {
          id: string
          clinic_id: string
          category: string
          description: string | null
          amount: number
          payment_method: 'cash' | 'upi' | 'card' | 'bank_transfer' | 'other'
          expense_date: string
          receipt_url: string | null
          created_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: Omit<Database['public']['Tables']['expenses']['Row'], 'created_at' | 'updated_at'>
        Update: Partial<Database['public']['Tables']['expenses']['Insert']>
      }
      inventory_items: {
        Row: {
          id: string
          clinic_id: string
          name: string
          category: string | null
          quantity: number
          unit: string | null
          purchase_price: number | null
          selling_price: number | null
          supplier: string | null
          minimum_stock: number
          expiry_date: string | null
          is_active: boolean
          created_at: string
          updated_at: string
        }
        Insert: Omit<Database['public']['Tables']['inventory_items']['Row'], 'created_at' | 'updated_at'>
        Update: Partial<Database['public']['Tables']['inventory_items']['Insert']>
      }
      subscriptions: {
        Row: {
          id: string
          clinic_id: string
          plan_id: string
          status: 'trial' | 'active' | 'past_due' | 'cancelled' | 'expired'
          trial_ends_at: string | null
          current_period_start: string | null
          current_period_end: string | null
          razorpay_subscription_id: string | null
          created_at: string
          updated_at: string
        }
        Insert: Omit<Database['public']['Tables']['subscriptions']['Row'], 'created_at' | 'updated_at'>
        Update: Partial<Database['public']['Tables']['subscriptions']['Insert']>
      }
      subscription_plans: {
        Row: {
          id: string
          name: string
          slug: 'starter' | 'professional' | 'premium'
          monthly_price: number
          yearly_price: number
          max_doctors: number | null
          max_patients: number | null
          features: Json
          is_active: boolean
          created_at: string
        }
        Insert: Omit<Database['public']['Tables']['subscription_plans']['Row'], 'created_at'>
        Update: Partial<Database['public']['Tables']['subscription_plans']['Insert']>
      }
      follow_up_reminders: {
        Row: {
          id: string
          clinic_id: string
          patient_id: string
          reminder_type: 'appointment' | 'treatment' | 'cleaning' | 'checkup' | 'birthday' | 'custom'
          message: string | null
          scheduled_at: string
          status: 'pending' | 'sent' | 'delivered' | 'failed'
          channel: 'whatsapp' | 'email' | 'sms'
          created_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: Omit<Database['public']['Tables']['follow_up_reminders']['Row'], 'created_at' | 'updated_at'>
        Update: Partial<Database['public']['Tables']['follow_up_reminders']['Insert']>
      }
      support_tickets: {
        Row: {
          id: string
          clinic_id: string
          created_by: string
          subject: string
          category: string | null
          priority: 'low' | 'medium' | 'high' | 'urgent'
          status: 'open' | 'in_progress' | 'resolved' | 'closed'
          created_at: string
          updated_at: string
        }
        Insert: Omit<Database['public']['Tables']['support_tickets']['Row'], 'created_at' | 'updated_at'>
        Update: Partial<Database['public']['Tables']['support_tickets']['Insert']>
      }
      audit_logs: {
        Row: {
          id: string
          clinic_id: string | null
          user_id: string | null
          action: string
          table_name: string | null
          record_id: string | null
          old_data: Json | null
          new_data: Json | null
          ip_address: string | null
          created_at: string
        }
        Insert: Omit<Database['public']['Tables']['audit_logs']['Row'], 'created_at'>
        Update: Partial<Database['public']['Tables']['audit_logs']['Insert']>
      }
      clinic_website_settings: {
        Row: {
          id: string
          clinic_id: string
          tagline: string | null
          about_text: string | null
          services: Json | null
          testimonials: Json | null
          gallery_urls: string[] | null
          doctor_photo_url: string | null
          doctor_bio: string | null
          doctor_qualifications: string | null
          google_maps_embed: string | null
          is_published: boolean
          seo_title: string | null
          seo_description: string | null
          created_at: string
          updated_at: string
        }
        Insert: Omit<Database['public']['Tables']['clinic_website_settings']['Row'], 'created_at' | 'updated_at'>
        Update: Partial<Database['public']['Tables']['clinic_website_settings']['Insert']>
      }
      // -----------------------------------------------------------------------
      // AI Dental Receptionist tables (migration 011_ai_agent.sql)
      // -----------------------------------------------------------------------
      clinic_ai_settings: {
        Row: {
          clinic_id: string
          enabled: boolean
          assistant_name: string
          tone: 'warm_professional' | 'formal' | 'friendly_casual'
          welcome_message: string | null
          emergency_phone: string | null
          auto_book_enabled: boolean
          whatsapp_enabled: boolean
          monthly_message_limit: number
          messages_used_this_month: number
          quota_reset_at: string
          custom_faqs: FAQEntry[]
          updated_at: string
        }
        Insert: {
          clinic_id: string
          enabled?: boolean
          assistant_name?: string
          tone?: 'warm_professional' | 'formal' | 'friendly_casual'
          welcome_message?: string | null
          emergency_phone?: string | null
          auto_book_enabled?: boolean
          whatsapp_enabled?: boolean
          monthly_message_limit?: number
          messages_used_this_month?: number
          quota_reset_at?: string
          custom_faqs?: FAQEntry[] | null
          updated_at?: string
        }
        Update: Partial<Database['public']['Tables']['clinic_ai_settings']['Insert']>
      }
      ai_conversations: {
        Row: {
          id: string
          clinic_id: string
          patient_id: string | null
          channel: 'web_widget' | 'whatsapp'
          session_id: string
          visitor_name: string | null
          visitor_phone: string | null
          status: 'ai_active' | 'human_takeover' | 'escalated' | 'closed'
          escalation_reason: string | null
          last_message_at: string | null
          updated_at: string
          created_at: string
        }
        Insert: {
          id?: string
          clinic_id: string
          patient_id?: string | null
          channel: 'web_widget' | 'whatsapp'
          session_id: string
          visitor_name?: string | null
          visitor_phone?: string | null
          status?: 'ai_active' | 'human_takeover' | 'escalated' | 'closed'
          escalation_reason?: string | null
          last_message_at?: string | null
          updated_at?: string
          created_at?: string
        }
        Update: Partial<Database['public']['Tables']['ai_conversations']['Insert']>
      }
      ai_messages: {
        Row: {
          id: string
          conversation_id: string
          clinic_id: string
          role: 'user' | 'assistant' | 'staff' | 'tool'
          content: string | null
          tool_name: string | null
          tool_payload: Record<string, unknown> | null
          tokens_used: number
          created_at: string
        }
        Insert: {
          id?: string
          conversation_id: string
          clinic_id: string
          role: 'user' | 'assistant' | 'staff' | 'tool'
          content?: string | null
          tool_name?: string | null
          tool_payload?: Record<string, unknown> | null
          tokens_used?: number
          created_at?: string
        }
        Update: Partial<Database['public']['Tables']['ai_messages']['Insert']>
      }
    }
    Views: {
      public_clinic_ai_settings: {
        Row: {
          clinic_id: string
          enabled: boolean
          assistant_name: string
          welcome_message: string | null
          emergency_phone: string | null
        }
      }
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
    }
  }
}

// =============================================================================
// AI Dental Receptionist — standalone exported types
// =============================================================================

export interface FAQEntry {
  question: string
  answer: string
}

export interface PublicClinicAISettings {
  clinic_id: string
  enabled: boolean
  assistant_name: string
  welcome_message: string | null
  emergency_phone: string | null
}
