// Generated from the live Supabase database (public schema). Do not edit by hand.
// Regenerate after every migration: see docs/agents/database-types.md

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
      activity_templates: {
        Row: {
          bt_template_id: string | null
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          name: string
          steps: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bt_template_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          name: string
          steps?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          bt_template_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          name?: string
          steps?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: []
      }
      actuals: {
        Row: {
          amount: number
          approved_at: string | null
          approved_by: string | null
          budget_line_id: string | null
          cost_class: string | null
          created_at: string
          created_by: string
          description: string
          document_id: string | null
          id: string
          incurred_date: string
          invoice_number: string | null
          job_id: string
          payment_method: string | null
          po_number: string | null
          qb_bill_id: string | null
          qb_customer_id: string | null
          qb_item_name: string | null
          qb_line_id: string | null
          qb_synced: boolean
          qb_txn_id: string | null
          qb_txn_type: string | null
          qb_vendor_id: string | null
          status: string
          updated_at: string
          vendor_name: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          approved_at?: string | null
          approved_by?: string | null
          budget_line_id?: string | null
          cost_class?: string | null
          created_at?: string
          created_by: string
          description: string
          document_id?: string | null
          id?: string
          incurred_date: string
          invoice_number?: string | null
          job_id: string
          payment_method?: string | null
          po_number?: string | null
          qb_bill_id?: string | null
          qb_customer_id?: string | null
          qb_item_name?: string | null
          qb_line_id?: string | null
          qb_synced?: boolean
          qb_txn_id?: string | null
          qb_txn_type?: string | null
          qb_vendor_id?: string | null
          status?: string
          updated_at?: string
          vendor_name?: string | null
        }
        Update: {
          amount?: number
          approved_at?: string | null
          approved_by?: string | null
          budget_line_id?: string | null
          cost_class?: string | null
          created_at?: string
          created_by?: string
          description?: string
          document_id?: string | null
          id?: string
          incurred_date?: string
          invoice_number?: string | null
          job_id?: string
          payment_method?: string | null
          po_number?: string | null
          qb_bill_id?: string | null
          qb_customer_id?: string | null
          qb_item_name?: string | null
          qb_line_id?: string | null
          qb_synced?: boolean
          qb_txn_id?: string | null
          qb_txn_type?: string | null
          qb_vendor_id?: string | null
          status?: string
          updated_at?: string
          vendor_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "actuals_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "actuals_budget_line_id_fkey"
            columns: ["budget_line_id"]
            isOneToOne: false
            referencedRelation: "budget_lines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "actuals_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "actuals_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      allowances: {
        Row: {
          allowance_text: string | null
          amount: number
          cost_code: string | null
          created_at: string
          created_by: string | null
          estimate_line_id: string | null
          id: string
          job_id: string
          needs_review: boolean
          source: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allowance_text?: string | null
          amount?: number
          cost_code?: string | null
          created_at?: string
          created_by?: string | null
          estimate_line_id?: string | null
          id?: string
          job_id: string
          needs_review?: boolean
          source?: string
          title: string
          updated_at?: string
        }
        Update: {
          allowance_text?: string | null
          amount?: number
          cost_code?: string | null
          created_at?: string
          created_by?: string | null
          estimate_line_id?: string | null
          id?: string
          job_id?: string
          needs_review?: boolean
          source?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "allowances_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "allowances_estimate_line_id_fkey"
            columns: ["estimate_line_id"]
            isOneToOne: false
            referencedRelation: "estimate_lines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "allowances_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      billing_milestones: {
        Row: {
          amount: number
          created_at: string | null
          created_by: string | null
          description: string | null
          due_date: string | null
          id: string
          invoice_number: string | null
          invoiced_date: string | null
          job_id: string
          notes: string | null
          paid_date: string | null
          sort_order: number
          status: string
          title: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          amount?: number
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          invoice_number?: string | null
          invoiced_date?: string | null
          job_id: string
          notes?: string | null
          paid_date?: string | null
          sort_order?: number
          status?: string
          title: string
          updated_at?: string | null
        }
        Update: {
          amount?: number
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          invoice_number?: string | null
          invoiced_date?: string | null
          job_id?: string
          notes?: string | null
          paid_date?: string | null
          sort_order?: number
          status?: string
          title?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "billing_milestones_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      budget_lines: {
        Row: {
          bt_line_item_id: number | null
          category: string
          committed_cost: number
          cost_code: string
          created_at: string
          created_by: string
          description: string
          forecast_cost: number | null
          id: string
          imported_estimate_id: string | null
          job_id: string
          notes: string | null
          original_budget: number
          phase: string | null
          qb_item_id: string | null
          revised_budget: number
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bt_line_item_id?: number | null
          category: string
          committed_cost?: number
          cost_code: string
          created_at?: string
          created_by: string
          description: string
          forecast_cost?: number | null
          id?: string
          imported_estimate_id?: never
          job_id: string
          notes?: string | null
          original_budget?: number
          phase?: string | null
          qb_item_id?: string | null
          revised_budget?: number
          status?: string
          updated_at?: string
        }
        Update: {
          bt_line_item_id?: number | null
          category?: string
          committed_cost?: number
          cost_code?: string
          created_at?: string
          created_by?: string
          description?: string
          forecast_cost?: number | null
          id?: string
          imported_estimate_id?: never
          job_id?: string
          notes?: string | null
          original_budget?: number
          phase?: string | null
          qb_item_id?: string | null
          revised_budget?: number
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "budget_lines_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "budget_lines_imported_estimate_id_fkey"
            columns: ["imported_estimate_id"]
            isOneToOne: false
            referencedRelation: "estimates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "budget_lines_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      change_orders: {
        Row: {
          allowance_id: string | null
          amount: number
          approved_by: string | null
          approved_date: string | null
          budget_line_id: string | null
          client_approved_at: string | null
          client_name: string | null
          client_rejected_at: string | null
          client_token: string | null
          co_number: string
          consent_text: string | null
          created_at: string
          created_by: string
          description: string | null
          document_id: string | null
          email_error: string | null
          emailed_at: string | null
          id: string
          job_id: string
          pdf_path: string | null
          qb_estimate_id: string | null
          reason: string | null
          signed_at: string | null
          signed_ip: string | null
          signed_user_agent: string | null
          signers: Json | null
          status: string
          submitted_date: string | null
          title: string
          type: string
          updated_at: string
          wording_snapshot: Json | null
        }
        ComputedFields: never
        Insert: {
          allowance_id?: string | null
          amount?: number
          approved_by?: string | null
          approved_date?: string | null
          budget_line_id?: string | null
          client_approved_at?: string | null
          client_name?: string | null
          client_rejected_at?: string | null
          client_token?: string | null
          co_number: string
          consent_text?: string | null
          created_at?: string
          created_by: string
          description?: string | null
          document_id?: string | null
          email_error?: string | null
          emailed_at?: string | null
          id?: string
          job_id: string
          pdf_path?: string | null
          qb_estimate_id?: string | null
          reason?: string | null
          signed_at?: string | null
          signed_ip?: string | null
          signed_user_agent?: string | null
          signers?: Json | null
          status?: string
          submitted_date?: string | null
          title: string
          type?: string
          updated_at?: string
          wording_snapshot?: Json | null
        }
        Update: {
          allowance_id?: string | null
          amount?: number
          approved_by?: string | null
          approved_date?: string | null
          budget_line_id?: string | null
          client_approved_at?: string | null
          client_name?: string | null
          client_rejected_at?: string | null
          client_token?: string | null
          co_number?: string
          consent_text?: string | null
          created_at?: string
          created_by?: string
          description?: string | null
          document_id?: string | null
          email_error?: string | null
          emailed_at?: string | null
          id?: string
          job_id?: string
          pdf_path?: string | null
          qb_estimate_id?: string | null
          reason?: string | null
          signed_at?: string | null
          signed_ip?: string | null
          signed_user_agent?: string | null
          signers?: Json | null
          status?: string
          submitted_date?: string | null
          title?: string
          type?: string
          updated_at?: string
          wording_snapshot?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "change_orders_allowance_id_fkey"
            columns: ["allowance_id"]
            isOneToOne: false
            referencedRelation: "allowances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "change_orders_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "change_orders_budget_line_id_fkey"
            columns: ["budget_line_id"]
            isOneToOne: false
            referencedRelation: "budget_lines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "change_orders_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "change_orders_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "change_orders_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_messages: {
        Row: {
          content: string
          created_at: string
          estimate_id: string
          id: string
          role: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          estimate_id: string
          id?: string
          role: string
        }
        Update: {
          content?: string
          created_at?: string
          estimate_id?: string
          id?: string
          role?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_messages_estimate_id_fkey"
            columns: ["estimate_id"]
            isOneToOne: false
            referencedRelation: "estimates"
            referencedColumns: ["id"]
          },
        ]
      }
      connected_accounts: {
        Row: {
          access_token: string
          account_id: string
          account_name: string
          created_at: string
          id: string
          is_active: boolean
          page_id: string | null
          page_name: string | null
          platform: string
          refresh_token: string | null
          token_expires_at: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          access_token: string
          account_id: string
          account_name: string
          created_at?: string
          id?: string
          is_active?: boolean
          page_id?: string | null
          page_name?: string | null
          platform: string
          refresh_token?: string | null
          token_expires_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          access_token?: string
          account_id?: string
          account_name?: string
          created_at?: string
          id?: string
          is_active?: boolean
          page_id?: string | null
          page_name?: string | null
          platform?: string
          refresh_token?: string | null
          token_expires_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      contacts: {
        Row: {
          address: string | null
          bt_contact_id: string | null
          city: string | null
          created_at: string
          created_by: string
          email: string | null
          full_name: string
          id: string
          is_primary: boolean
          job_id: string | null
          notes: string | null
          phone: string | null
          postal_code: string | null
          qb_vendor_id: string | null
          state: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          bt_contact_id?: string | null
          city?: string | null
          created_at?: string
          created_by: string
          email?: string | null
          full_name: string
          id?: string
          is_primary?: boolean
          job_id?: string | null
          notes?: string | null
          phone?: string | null
          postal_code?: string | null
          qb_vendor_id?: string | null
          state?: string | null
          updated_at?: string
        }
        Update: {
          address?: string | null
          bt_contact_id?: string | null
          city?: string | null
          created_at?: string
          created_by?: string
          email?: string | null
          full_name?: string
          id?: string
          is_primary?: boolean
          job_id?: string | null
          notes?: string | null
          phone?: string | null
          postal_code?: string | null
          qb_vendor_id?: string | null
          state?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "contacts_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contacts_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      contracts: {
        Row: {
          consent_text: string | null
          contract_amount: number | null
          created_at: string
          created_by: string | null
          document_id: string | null
          email_error: string | null
          emailed_at: string | null
          estimate_id: string
          id: string
          jdc_signer_name: string
          job_id: string | null
          lead_id: string | null
          owner_names: string
          payments: NonNullable<Json>
          pdf_path: string | null
          signed_at: string | null
          signed_ip: string | null
          signed_user_agent: string | null
          signers: Json | null
          site_address: string
          site_city_line: string
          status: string
          updated_at: string
          wording_snapshot: Json | null
        }
        ComputedFields: never
        Insert: {
          consent_text?: string | null
          contract_amount?: number | null
          created_at?: string
          created_by?: string | null
          document_id?: string | null
          email_error?: string | null
          emailed_at?: string | null
          estimate_id: string
          id?: string
          jdc_signer_name?: string
          job_id?: string | null
          lead_id?: string | null
          owner_names?: string
          payments?: NonNullable<Json>
          pdf_path?: string | null
          signed_at?: string | null
          signed_ip?: string | null
          signed_user_agent?: string | null
          signers?: Json | null
          site_address?: string
          site_city_line?: string
          status?: string
          updated_at?: string
          wording_snapshot?: Json | null
        }
        Update: {
          consent_text?: string | null
          contract_amount?: number | null
          created_at?: string
          created_by?: string | null
          document_id?: string | null
          email_error?: string | null
          emailed_at?: string | null
          estimate_id?: string
          id?: string
          jdc_signer_name?: string
          job_id?: string | null
          lead_id?: string | null
          owner_names?: string
          payments?: NonNullable<Json>
          pdf_path?: string | null
          signed_at?: string | null
          signed_ip?: string | null
          signed_user_agent?: string | null
          signers?: Json | null
          site_address?: string
          site_city_line?: string
          status?: string
          updated_at?: string
          wording_snapshot?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "contracts_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_estimate_id_fkey"
            columns: ["estimate_id"]
            isOneToOne: true
            referencedRelation: "estimates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      cost_catalog: {
        Row: {
          cost_code: string
          cost_type: string | null
          created_at: string
          description: string | null
          division_name: string
          division_num: string
          id: string
          is_active: boolean
          labor_cost: number
          material_cost: number
          phase: string | null
          sub_cost: number
          taxable: boolean
          title: string
          unit_cost: number
          uom: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cost_code: string
          cost_type?: string | null
          created_at?: string
          description?: string | null
          division_name: string
          division_num: string
          id?: string
          is_active?: boolean
          labor_cost?: number
          material_cost?: number
          phase?: string | null
          sub_cost?: number
          taxable?: boolean
          title: string
          unit_cost?: number
          uom?: string
          updated_at?: string
        }
        Update: {
          cost_code?: string
          cost_type?: string | null
          created_at?: string
          description?: string | null
          division_name?: string
          division_num?: string
          id?: string
          is_active?: boolean
          labor_cost?: number
          material_cost?: number
          phase?: string | null
          sub_cost?: number
          taxable?: boolean
          title?: string
          unit_cost?: number
          uom?: string
          updated_at?: string
        }
        Relationships: []
      }
      cost_code_allowances: {
        Row: {
          allowance: string
          code_key: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          allowance: string
          code_key: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          allowance?: string
          code_key?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cost_code_allowances_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_page_emails: {
        Row: {
          body: string
          customer_page_id: string
          error: string | null
          id: string
          sent_at: string
          sent_by: string | null
          status: string
          subject: string
          to_address: string
        }
        ComputedFields: never
        Insert: {
          body: string
          customer_page_id: string
          error?: string | null
          id?: string
          sent_at?: string
          sent_by?: string | null
          status: string
          subject: string
          to_address: string
        }
        Update: {
          body?: string
          customer_page_id?: string
          error?: string | null
          id?: string
          sent_at?: string
          sent_by?: string | null
          status?: string
          subject?: string
          to_address?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_page_emails_customer_page_id_fkey"
            columns: ["customer_page_id"]
            isOneToOne: false
            referencedRelation: "customer_pages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_page_emails_sent_by_fkey"
            columns: ["sent_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_page_items: {
        Row: {
          change_order_id: string | null
          contract_id: string | null
          created_at: string
          customer_page_id: string
          id: string
          kind: string
          proposal_page_id: string | null
          shown: boolean
          sort_order: number
          update_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          change_order_id?: string | null
          contract_id?: string | null
          created_at?: string
          customer_page_id: string
          id?: string
          kind: string
          proposal_page_id?: string | null
          shown?: boolean
          sort_order?: number
          update_id?: string | null
          updated_at?: string
        }
        Update: {
          change_order_id?: string | null
          contract_id?: string | null
          created_at?: string
          customer_page_id?: string
          id?: string
          kind?: string
          proposal_page_id?: string | null
          shown?: boolean
          sort_order?: number
          update_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_page_items_change_order_id_fkey"
            columns: ["change_order_id"]
            isOneToOne: false
            referencedRelation: "change_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_page_items_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_page_items_customer_page_id_fkey"
            columns: ["customer_page_id"]
            isOneToOne: false
            referencedRelation: "customer_pages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_page_items_proposal_page_id_fkey"
            columns: ["proposal_page_id"]
            isOneToOne: false
            referencedRelation: "proposal_pages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_page_items_update_id_fkey"
            columns: ["update_id"]
            isOneToOne: false
            referencedRelation: "customer_page_updates"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_page_update_photos: {
        Row: {
          created_at: string
          id: string
          log_photo_id: string | null
          sort_order: number
          source: string
          storage_path: string | null
          update_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          log_photo_id?: string | null
          sort_order?: number
          source: string
          storage_path?: string | null
          update_id: string
        }
        Update: {
          created_at?: string
          id?: string
          log_photo_id?: string | null
          sort_order?: number
          source?: string
          storage_path?: string | null
          update_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_page_update_photos_log_photo_id_fkey"
            columns: ["log_photo_id"]
            isOneToOne: false
            referencedRelation: "log_photos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_page_update_photos_update_id_fkey"
            columns: ["update_id"]
            isOneToOne: false
            referencedRelation: "customer_page_updates"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_page_updates: {
        Row: {
          body: string
          customer_page_id: string
          id: string
          posted_at: string
          posted_by: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          customer_page_id: string
          id?: string
          posted_at?: string
          posted_by?: string | null
          updated_at?: string
        }
        Update: {
          body?: string
          customer_page_id?: string
          id?: string
          posted_at?: string
          posted_by?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_page_updates_customer_page_id_fkey"
            columns: ["customer_page_id"]
            isOneToOne: false
            referencedRelation: "customer_pages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_page_updates_posted_by_fkey"
            columns: ["posted_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_pages: {
        Row: {
          chosen_proposal_page_id: string | null
          created_at: string
          created_by: string | null
          id: string
          job_id: string | null
          last_viewed_at: string | null
          lead_id: string | null
          link_enabled: boolean
          public_token: string
          updated_at: string
          view_count: number
        }
        ComputedFields: never
        Insert: {
          chosen_proposal_page_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          job_id?: string | null
          last_viewed_at?: string | null
          lead_id?: string | null
          link_enabled?: boolean
          public_token?: string
          updated_at?: string
          view_count?: number
        }
        Update: {
          chosen_proposal_page_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          job_id?: string | null
          last_viewed_at?: string | null
          lead_id?: string | null
          link_enabled?: boolean
          public_token?: string
          updated_at?: string
          view_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "customer_pages_chosen_proposal_page_id_fkey"
            columns: ["chosen_proposal_page_id"]
            isOneToOne: false
            referencedRelation: "proposal_pages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_pages_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_pages_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_pages_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: true
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_logs: {
        Row: {
          ai_summary: string | null
          author_name: string | null
          bt_log_id: string | null
          cost_code: string | null
          created_at: string
          created_by: string
          delays: string | null
          id: string
          inspection_notes: string | null
          job_id: string
          log_date: string
          logged_at: string | null
          manpower_count: number | null
          safety_notes: string | null
          temperature_high: number | null
          temperature_low: number | null
          updated_at: string
          weather_summary: string | null
          work_performed: string | null
        }
        ComputedFields: never
        Insert: {
          ai_summary?: string | null
          author_name?: string | null
          bt_log_id?: string | null
          cost_code?: string | null
          created_at?: string
          created_by: string
          delays?: string | null
          id?: string
          inspection_notes?: string | null
          job_id: string
          log_date: string
          logged_at?: string | null
          manpower_count?: number | null
          safety_notes?: string | null
          temperature_high?: number | null
          temperature_low?: number | null
          updated_at?: string
          weather_summary?: string | null
          work_performed?: string | null
        }
        Update: {
          ai_summary?: string | null
          author_name?: string | null
          bt_log_id?: string | null
          cost_code?: string | null
          created_at?: string
          created_by?: string
          delays?: string | null
          id?: string
          inspection_notes?: string | null
          job_id?: string
          log_date?: string
          logged_at?: string | null
          manpower_count?: number | null
          safety_notes?: string | null
          temperature_high?: number | null
          temperature_low?: number | null
          updated_at?: string
          weather_summary?: string | null
          work_performed?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "daily_logs_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "daily_logs_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      discord_users: {
        Row: {
          discord_user_id: string
          jdc_user_id: string
          linked_at: string
        }
        ComputedFields: never
        Insert: {
          discord_user_id: string
          jdc_user_id: string
          linked_at?: string
        }
        Update: {
          discord_user_id?: string
          jdc_user_id?: string
          linked_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "discord_users_jdc_user_id_fkey"
            columns: ["jdc_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      document_templates: {
        Row: {
          body: string
          bt_template_id: string | null
          created_at: string
          created_by: string | null
          id: string
          is_default: boolean
          kind: string
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          bt_template_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_default?: boolean
          kind: string
          name: string
          updated_at?: string
        }
        Update: {
          body?: string
          bt_template_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_default?: boolean
          kind?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      documents: {
        Row: {
          bt_file_id: string | null
          created_at: string
          file_name: string
          file_path: string
          file_size: number
          file_type: string
          folder: string | null
          id: string
          job_id: string | null
          module: string
          related_record_id: string | null
          storage_bucket: string
          updated_at: string
          uploaded_by: string
        }
        ComputedFields: never
        Insert: {
          bt_file_id?: string | null
          created_at?: string
          file_name: string
          file_path: string
          file_size: number
          file_type: string
          folder?: string | null
          id?: string
          job_id?: string | null
          module: string
          related_record_id?: string | null
          storage_bucket?: string
          updated_at?: string
          uploaded_by: string
        }
        Update: {
          bt_file_id?: string | null
          created_at?: string
          file_name?: string
          file_path?: string
          file_size?: number
          file_type?: string
          folder?: string | null
          id?: string
          job_id?: string | null
          module?: string
          related_record_id?: string | null
          storage_bucket?: string
          updated_at?: string
          uploaded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "documents_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      estimate_line_proposals: {
        Row: {
          ai_rationale: string | null
          applied_line_id: string | null
          batch_id: string
          comp_estimate_id: string | null
          comp_job_id: string | null
          comp_label: string | null
          cost_code: string | null
          cost_item_id: string | null
          created_at: string
          decided_at: string | null
          decided_by: string | null
          description: string
          estimate_id: string
          fixer_request_id: string | null
          id: string
          labor_cost: number | null
          markup_pct: number
          material_cost: number | null
          name_status: string
          phase: string | null
          quantity: number
          sort_order: number
          source: string | null
          source_line_id: string | null
          status: string
          sub_cost: number | null
          suggested_description: string | null
          unit_cost: number
          uom: string
        }
        ComputedFields: never
        Insert: {
          ai_rationale?: string | null
          applied_line_id?: string | null
          batch_id: string
          comp_estimate_id?: string | null
          comp_job_id?: string | null
          comp_label?: string | null
          cost_code?: string | null
          cost_item_id?: string | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          description: string
          estimate_id: string
          fixer_request_id?: string | null
          id?: string
          labor_cost?: number | null
          markup_pct?: number
          material_cost?: number | null
          name_status?: string
          phase?: string | null
          quantity?: number
          sort_order?: number
          source?: string | null
          source_line_id?: string | null
          status?: string
          sub_cost?: number | null
          suggested_description?: string | null
          unit_cost?: number
          uom?: string
        }
        Update: {
          ai_rationale?: string | null
          applied_line_id?: string | null
          batch_id?: string
          comp_estimate_id?: string | null
          comp_job_id?: string | null
          comp_label?: string | null
          cost_code?: string | null
          cost_item_id?: string | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          description?: string
          estimate_id?: string
          fixer_request_id?: string | null
          id?: string
          labor_cost?: number | null
          markup_pct?: number
          material_cost?: number | null
          name_status?: string
          phase?: string | null
          quantity?: number
          sort_order?: number
          source?: string | null
          source_line_id?: string | null
          status?: string
          sub_cost?: number | null
          suggested_description?: string | null
          unit_cost?: number
          uom?: string
        }
        Relationships: [
          {
            foreignKeyName: "estimate_line_proposals_applied_line_id_fkey"
            columns: ["applied_line_id"]
            isOneToOne: false
            referencedRelation: "estimate_lines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estimate_line_proposals_comp_estimate_id_fkey"
            columns: ["comp_estimate_id"]
            isOneToOne: false
            referencedRelation: "historical_estimates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estimate_line_proposals_comp_job_id_fkey"
            columns: ["comp_job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estimate_line_proposals_cost_item_id_fkey"
            columns: ["cost_item_id"]
            isOneToOne: false
            referencedRelation: "cost_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estimate_line_proposals_decided_by_fkey"
            columns: ["decided_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estimate_line_proposals_estimate_id_fkey"
            columns: ["estimate_id"]
            isOneToOne: false
            referencedRelation: "estimates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estimate_line_proposals_fixer_request_id_fkey"
            columns: ["fixer_request_id"]
            isOneToOne: false
            referencedRelation: "fixer_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estimate_line_proposals_source_line_id_fkey"
            columns: ["source_line_id"]
            isOneToOne: false
            referencedRelation: "historical_estimate_lines"
            referencedColumns: ["id"]
          },
        ]
      }
      estimate_lines: {
        Row: {
          ai_rationale: string | null
          allowance: string | null
          client_visible: boolean
          comp_job_id: string | null
          comp_label: string | null
          cost_code: string | null
          cost_item_id: string | null
          created_at: string
          description: string
          estimate_id: string
          id: string
          internal_note: string | null
          labor_cost: number | null
          lead_id: string
          markup_pct: number
          material_cost: number | null
          notes: string | null
          phase: string | null
          quantity: number
          sort_order: number
          source: string | null
          source_line_id: string | null
          sub_cost: number | null
          unit_cost: number
          uom: string
          updated_at: string
          fixer_line_revision: string | null
        }
        ComputedFields: "fixer_line_revision"
        Insert: {
          ai_rationale?: string | null
          allowance?: string | null
          client_visible?: boolean
          comp_job_id?: string | null
          comp_label?: string | null
          cost_code?: string | null
          cost_item_id?: string | null
          created_at?: string
          description: string
          estimate_id: string
          id?: string
          internal_note?: string | null
          labor_cost?: number | null
          lead_id: string
          markup_pct?: number
          material_cost?: number | null
          notes?: string | null
          phase?: string | null
          quantity?: number
          sort_order?: number
          source?: string | null
          source_line_id?: string | null
          sub_cost?: number | null
          unit_cost?: number
          uom?: string
          updated_at?: string
        }
        Update: {
          ai_rationale?: string | null
          allowance?: string | null
          client_visible?: boolean
          comp_job_id?: string | null
          comp_label?: string | null
          cost_code?: string | null
          cost_item_id?: string | null
          created_at?: string
          description?: string
          estimate_id?: string
          id?: string
          internal_note?: string | null
          labor_cost?: number | null
          lead_id?: string
          markup_pct?: number
          material_cost?: number | null
          notes?: string | null
          phase?: string | null
          quantity?: number
          sort_order?: number
          source?: string | null
          source_line_id?: string | null
          sub_cost?: number | null
          unit_cost?: number
          uom?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "estimate_lines_comp_job_id_fkey"
            columns: ["comp_job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estimate_lines_cost_item_id_fkey"
            columns: ["cost_item_id"]
            isOneToOne: false
            referencedRelation: "cost_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estimate_lines_estimate_id_fkey"
            columns: ["estimate_id"]
            isOneToOne: false
            referencedRelation: "estimates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estimate_lines_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estimate_lines_source_line_id_fkey"
            columns: ["source_line_id"]
            isOneToOne: false
            referencedRelation: "historical_estimate_lines"
            referencedColumns: ["id"]
          },
        ]
      }
      estimate_proposal_sessions: {
        Row: {
          created_at: string
          estimate_id: string
          expires_at: string
          requested_by: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          estimate_id: string
          expires_at: string
          requested_by?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          estimate_id?: string
          expires_at?: string
          requested_by?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "estimate_proposal_sessions_estimate_id_fkey"
            columns: ["estimate_id"]
            isOneToOne: true
            referencedRelation: "estimates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estimate_proposal_sessions_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      estimates: {
        Row: {
          client_approved_at: string | null
          client_name: string | null
          client_rejected_at: string | null
          client_response_note: string | null
          client_signature: string | null
          created_at: string
          created_by: string | null
          id: string
          internal_notes: string | null
          is_locked: boolean
          job_id: string | null
          job_name: string
          job_type: string
          lead_id: string | null
          locked_at: string | null
          locked_by: string | null
          markup_pct: number
          notes: string | null
          phases: string[] | null
          proposal_display: Json | null
          proposal_footer_text: string | null
          proposal_header_text: string | null
          public_token: string | null
          reference_jobs: Json | null
          scope_confirmed: boolean
          scope_text: string | null
          show_cost_breakdown: boolean
          show_line_details: boolean
          status: string
          title: string | null
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          client_approved_at?: string | null
          client_name?: string | null
          client_rejected_at?: string | null
          client_response_note?: string | null
          client_signature?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          internal_notes?: string | null
          is_locked?: boolean
          job_id?: string | null
          job_name: string
          job_type?: string
          lead_id?: string | null
          locked_at?: string | null
          locked_by?: string | null
          markup_pct?: number
          notes?: string | null
          phases?: string[] | null
          proposal_display?: Json | null
          proposal_footer_text?: string | null
          proposal_header_text?: string | null
          public_token?: string | null
          reference_jobs?: Json | null
          scope_confirmed?: boolean
          scope_text?: string | null
          show_cost_breakdown?: boolean
          show_line_details?: boolean
          status?: string
          title?: string | null
          updated_at?: string
          version?: number
        }
        Update: {
          client_approved_at?: string | null
          client_name?: string | null
          client_rejected_at?: string | null
          client_response_note?: string | null
          client_signature?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          internal_notes?: string | null
          is_locked?: boolean
          job_id?: string | null
          job_name?: string
          job_type?: string
          lead_id?: string | null
          locked_at?: string | null
          locked_by?: string | null
          markup_pct?: number
          notes?: string | null
          phases?: string[] | null
          proposal_display?: Json | null
          proposal_footer_text?: string | null
          proposal_header_text?: string | null
          public_token?: string | null
          reference_jobs?: Json | null
          scope_confirmed?: boolean
          scope_text?: string | null
          show_cost_breakdown?: boolean
          show_line_details?: boolean
          status?: string
          title?: string | null
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "estimates_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estimates_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estimates_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      fixer_employee_delivery: {
        Row: {
          claimed_at: string | null
          destination: string | null
          finished_at: string | null
          lease: string | null
          provider_sid: string | null
          request_id: string
          state: string
        }
        ComputedFields: never
        Insert: {
          claimed_at?: string | null
          destination?: string | null
          finished_at?: string | null
          lease?: string | null
          provider_sid?: string | null
          request_id: string
          state?: string
        }
        Update: {
          claimed_at?: string | null
          destination?: string | null
          finished_at?: string | null
          lease?: string | null
          provider_sid?: string | null
          request_id?: string
          state?: string
        }
        Relationships: [
          {
            foreignKeyName: "fixer_employee_delivery_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: true
            referencedRelation: "fixer_privacy_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      fixer_employee_reads: {
        Row: {
          allowed: boolean
          id: string
          read_at: string
          record_ids: NonNullable<Json>
          request_id: string
          tool: string
        }
        ComputedFields: never
        Insert: {
          allowed?: boolean
          id?: string
          read_at?: string
          record_ids: NonNullable<Json>
          request_id: string
          tool: string
        }
        Update: {
          allowed?: boolean
          id?: string
          read_at?: string
          record_ids?: NonNullable<Json>
          request_id?: string
          tool?: string
        }
        Relationships: [
          {
            foreignKeyName: "fixer_employee_reads_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "fixer_privacy_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      fixer_line_changes: {
        Row: {
          after: Json | null
          before: NonNullable<Json>
          created_at: string
          estimate_id: string
          instruction_quote: string
          line_id: string
          operation: string
          operation_id: string
          request_id: string
        }
        ComputedFields: never
        Insert: {
          after?: Json | null
          before: NonNullable<Json>
          created_at?: string
          estimate_id: string
          instruction_quote: string
          line_id: string
          operation: string
          operation_id: string
          request_id: string
        }
        Update: {
          after?: Json | null
          before?: NonNullable<Json>
          created_at?: string
          estimate_id?: string
          instruction_quote?: string
          line_id?: string
          operation?: string
          operation_id?: string
          request_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fixer_line_changes_estimate_id_fkey"
            columns: ["estimate_id"]
            isOneToOne: false
            referencedRelation: "estimates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fixer_line_changes_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "fixer_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      fixer_privacy_outbox: {
        Row: {
          claimed_at: string | null
          finished_at: string | null
          lease: string | null
          provider_sid: string | null
          request_id: string
          state: string
        }
        ComputedFields: never
        Insert: {
          claimed_at?: string | null
          finished_at?: string | null
          lease?: string | null
          provider_sid?: string | null
          request_id: string
          state?: string
        }
        Update: {
          claimed_at?: string | null
          finished_at?: string | null
          lease?: string | null
          provider_sid?: string | null
          request_id?: string
          state?: string
        }
        Relationships: [
          {
            foreignKeyName: "fixer_privacy_outbox_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: true
            referencedRelation: "fixer_privacy_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      fixer_privacy_requests: {
        Row: {
          approved_scope: Json | null
          conversation_id: string | null
          created_at: string
          decided_at: string | null
          decided_by: string | null
          decision_sid: string | null
          expires_at: string
          finished_at: string | null
          id: string
          lease_token: string | null
          lease_until: string | null
          message: string
          phone: string | null
          progress: string | null
          result: string | null
          scope: NonNullable<Json>
          started_at: string | null
          status: string
          used_modules: string[]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          approved_scope?: Json | null
          conversation_id?: string | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_sid?: string | null
          expires_at?: string
          finished_at?: string | null
          id: string
          lease_token?: string | null
          lease_until?: string | null
          message: string
          phone?: string | null
          progress?: string | null
          result?: string | null
          scope?: NonNullable<Json>
          started_at?: string | null
          status?: string
          used_modules?: string[]
          user_id: string
        }
        Update: {
          approved_scope?: Json | null
          conversation_id?: string | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_sid?: string | null
          expires_at?: string
          finished_at?: string | null
          id?: string
          lease_token?: string | null
          lease_until?: string | null
          message?: string
          phone?: string | null
          progress?: string | null
          result?: string | null
          scope?: NonNullable<Json>
          started_at?: string | null
          status?: string
          used_modules?: string[]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fixer_privacy_requests_decided_by_fkey"
            columns: ["decided_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fixer_privacy_requests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      fixer_privacy_settings: {
        Row: {
          approver_user_id: string
          id: boolean
        }
        ComputedFields: never
        Insert: {
          approver_user_id: string
          id?: boolean
        }
        Update: {
          approver_user_id?: string
          id?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "fixer_privacy_settings_approver_user_id_fkey"
            columns: ["approver_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      fixer_requests: {
        Row: {
          created_at: string
          deadline: string
          error: string | null
          estimate_id: string
          finished_at: string | null
          id: string
          kind: string
          lease_token: string | null
          lease_until: string | null
          message: string
          progress: string
          proposal_page_id: string | null
          result: string | null
          started_at: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deadline?: string
          error?: string | null
          estimate_id: string
          finished_at?: string | null
          id: string
          kind?: string
          lease_token?: string | null
          lease_until?: string | null
          message: string
          progress?: string
          proposal_page_id?: string | null
          result?: string | null
          started_at?: string | null
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          deadline?: string
          error?: string | null
          estimate_id?: string
          finished_at?: string | null
          id?: string
          kind?: string
          lease_token?: string | null
          lease_until?: string | null
          message?: string
          progress?: string
          proposal_page_id?: string | null
          result?: string | null
          started_at?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fixer_requests_estimate_id_fkey"
            columns: ["estimate_id"]
            isOneToOne: false
            referencedRelation: "estimates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fixer_requests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      fixer_tool_batches: {
        Row: {
          batch_id: string
          payload_hash: string
          request_id: string
        }
        ComputedFields: never
        Insert: {
          batch_id: string
          payload_hash: string
          request_id: string
        }
        Update: {
          batch_id?: string
          payload_hash?: string
          request_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fixer_tool_batches_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "fixer_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      fixer_verified_phones: {
        Row: {
          phone: string
          user_id: string
          verified_at: string
          verified_by: string
        }
        ComputedFields: never
        Insert: {
          phone: string
          user_id: string
          verified_at?: string
          verified_by: string
        }
        Update: {
          phone?: string
          user_id?: string
          verified_at?: string
          verified_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "fixer_verified_phones_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fixer_verified_phones_verified_by_fkey"
            columns: ["verified_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      fixer_worker_health: {
        Row: {
          id: string
          seen_at: string
        }
        ComputedFields: never
        Insert: {
          id: string
          seen_at: string
        }
        Update: {
          id?: string
          seen_at?: string
        }
        Relationships: []
      }
      hermes_conversations: {
        Row: {
          channel: string
          created_at: string
          id: string
          messages: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          channel?: string
          created_at?: string
          id?: string
          messages?: NonNullable<Json>
          updated_at?: string
          user_id: string
        }
        Update: {
          channel?: string
          created_at?: string
          id?: string
          messages?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hermes_conversations_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      hermes_user_context: {
        Row: {
          last_job_id: string | null
          memory_summary: string | null
          preferences: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          last_job_id?: string | null
          memory_summary?: string | null
          preferences?: NonNullable<Json>
          updated_at?: string
          user_id: string
        }
        Update: {
          last_job_id?: string | null
          memory_summary?: string | null
          preferences?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hermes_user_context_last_job_id_fkey"
            columns: ["last_job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hermes_user_context_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      historical_estimate_lines: {
        Row: {
          area: string | null
          cost_code: string | null
          cost_type: string | null
          created_at: string
          description: string
          division_name: string | null
          division_num: string | null
          historical_estimate_id: string
          id: string
          internal_notes: string | null
          job_id: string | null
          markup_pct: number
          quantity: number
          row_number: number
          total_cost: number
          unit_cost: number
          uom: string
        }
        ComputedFields: never
        Insert: {
          area?: string | null
          cost_code?: string | null
          cost_type?: string | null
          created_at?: string
          description: string
          division_name?: string | null
          division_num?: string | null
          historical_estimate_id: string
          id?: string
          internal_notes?: string | null
          job_id?: string | null
          markup_pct?: number
          quantity?: number
          row_number: number
          total_cost?: number
          unit_cost?: number
          uom?: string
        }
        Update: {
          area?: string | null
          cost_code?: string | null
          cost_type?: string | null
          created_at?: string
          description?: string
          division_name?: string | null
          division_num?: string | null
          historical_estimate_id?: string
          id?: string
          internal_notes?: string | null
          job_id?: string | null
          markup_pct?: number
          quantity?: number
          row_number?: number
          total_cost?: number
          unit_cost?: number
          uom?: string
        }
        Relationships: [
          {
            foreignKeyName: "historical_estimate_lines_historical_estimate_id_fkey"
            columns: ["historical_estimate_id"]
            isOneToOne: false
            referencedRelation: "historical_estimates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "historical_estimate_lines_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      historical_estimates: {
        Row: {
          address: string | null
          areas: string[]
          client_name: string | null
          created_at: string
          date_started: string | null
          display_name: string | null
          divisions: string[]
          drive_id: string | null
          estimate_ref: string | null
          file_modified_at: string | null
          file_name: string
          fingerprint: string
          folder_path: string | null
          id: string
          item_id: string | null
          job_id: string | null
          job_match_confidence: number | null
          job_match_method: string | null
          layout: string | null
          line_count: number
          lines_vector: unknown
          match_summary: string | null
          parse_error: string | null
          parse_status: string
          search_vector: unknown
          source_kind: string
          source_year: string | null
          synced_at: string
          topic_vector: unknown
          total_cost: number
          total_price: number
          updated_at: string
          web_url: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          areas?: string[]
          client_name?: string | null
          created_at?: string
          date_started?: string | null
          display_name?: string | null
          divisions?: string[]
          drive_id?: string | null
          estimate_ref?: string | null
          file_modified_at?: string | null
          file_name: string
          fingerprint?: string
          folder_path?: string | null
          id?: string
          item_id?: string | null
          job_id?: string | null
          job_match_confidence?: number | null
          job_match_method?: string | null
          layout?: string | null
          line_count?: number
          lines_vector?: unknown
          match_summary?: string | null
          parse_error?: string | null
          parse_status?: string
          search_vector?: unknown
          source_kind?: string
          source_year?: string | null
          synced_at?: string
          topic_vector?: unknown
          total_cost?: number
          total_price?: number
          updated_at?: string
          web_url?: string | null
        }
        Update: {
          address?: string | null
          areas?: string[]
          client_name?: string | null
          created_at?: string
          date_started?: string | null
          display_name?: string | null
          divisions?: string[]
          drive_id?: string | null
          estimate_ref?: string | null
          file_modified_at?: string | null
          file_name?: string
          fingerprint?: string
          folder_path?: string | null
          id?: string
          item_id?: string | null
          job_id?: string | null
          job_match_confidence?: number | null
          job_match_method?: string | null
          layout?: string | null
          line_count?: number
          lines_vector?: unknown
          match_summary?: string | null
          parse_error?: string | null
          parse_status?: string
          search_vector?: unknown
          source_kind?: string
          source_year?: string | null
          synced_at?: string
          topic_vector?: unknown
          total_cost?: number
          total_price?: number
          updated_at?: string
          web_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "historical_estimates_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      integration_settings: {
        Row: {
          access_token: string | null
          connected_at: string | null
          connected_by: string | null
          created_at: string
          id: string
          is_connected: boolean
          last_sync_at: string | null
          realm_id: string | null
          refresh_token: string | null
          service: string
          settings_json: NonNullable<Json>
          sync_error: string | null
          token_expiry: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          access_token?: string | null
          connected_at?: string | null
          connected_by?: string | null
          created_at?: string
          id?: string
          is_connected?: boolean
          last_sync_at?: string | null
          realm_id?: string | null
          refresh_token?: string | null
          service: string
          settings_json?: NonNullable<Json>
          sync_error?: string | null
          token_expiry?: string | null
          updated_at?: string
        }
        Update: {
          access_token?: string | null
          connected_at?: string | null
          connected_by?: string | null
          created_at?: string
          id?: string
          is_connected?: boolean
          last_sync_at?: string | null
          realm_id?: string | null
          refresh_token?: string | null
          service?: string
          settings_json?: NonNullable<Json>
          sync_error?: string | null
          token_expiry?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "integration_settings_connected_by_fkey"
            columns: ["connected_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      job_billing: {
        Row: {
          amount: number
          balance: number | null
          created_at: string
          description: string | null
          doc_number: string | null
          due_date: string | null
          id: string
          job_id: string
          linked_invoice_ids: string[] | null
          qb_customer_id: string | null
          qb_txn_id: string
          qb_txn_type: string
          txn_date: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          balance?: number | null
          created_at?: string
          description?: string | null
          doc_number?: string | null
          due_date?: string | null
          id?: string
          job_id: string
          linked_invoice_ids?: string[] | null
          qb_customer_id?: string | null
          qb_txn_id: string
          qb_txn_type: string
          txn_date: string
          updated_at?: string
        }
        Update: {
          amount?: number
          balance?: number | null
          created_at?: string
          description?: string | null
          doc_number?: string | null
          due_date?: string | null
          id?: string
          job_id?: string
          linked_invoice_ids?: string[] | null
          qb_customer_id?: string | null
          qb_txn_id?: string
          qb_txn_type?: string
          txn_date?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_billing_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      job_external_links: {
        Row: {
          confidence: number | null
          created_at: string
          display_name: string | null
          external_id: string
          external_parent_id: string | null
          external_path: string | null
          external_url: string | null
          id: string
          job_id: string
          last_verified_at: string | null
          link_type: string
          match_reason: string | null
          matched_by: string
          provider: string
          raw_metadata: NonNullable<Json>
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          confidence?: number | null
          created_at?: string
          display_name?: string | null
          external_id: string
          external_parent_id?: string | null
          external_path?: string | null
          external_url?: string | null
          id?: string
          job_id: string
          last_verified_at?: string | null
          link_type?: string
          match_reason?: string | null
          matched_by?: string
          provider: string
          raw_metadata?: NonNullable<Json>
          status?: string
          updated_at?: string
        }
        Update: {
          confidence?: number | null
          created_at?: string
          display_name?: string | null
          external_id?: string
          external_parent_id?: string | null
          external_path?: string | null
          external_url?: string | null
          id?: string
          job_id?: string
          last_verified_at?: string | null
          link_type?: string
          match_reason?: string | null
          matched_by?: string
          provider?: string
          raw_metadata?: NonNullable<Json>
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_external_links_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      job_file_permissions: {
        Row: {
          created_at: string
          id: string
          job_id: string
          sharepoint_item_id: string
          updated_at: string
          updated_by: string | null
          visibility: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          job_id: string
          sharepoint_item_id: string
          updated_at?: string
          updated_by?: string | null
          visibility?: string
        }
        Update: {
          created_at?: string
          id?: string
          job_id?: string
          sharepoint_item_id?: string
          updated_at?: string
          updated_by?: string | null
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_file_permissions_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      job_tag_options: {
        Row: {
          created_at: string
          id: number
          name: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: number
          name: string
          sort_order?: number
        }
        Update: {
          created_at?: string
          id?: number
          name?: string
          sort_order?: number
        }
        Relationships: []
      }
      job_template_schedule_items: {
        Row: {
          assignees: string[]
          bt_id: string | null
          color: string | null
          duration: number
          id: string
          item_type: string
          notes: string | null
          predecessors: NonNullable<Json>
          sort_order: number
          start_offset: number
          template_id: string
          title: string
          trade: string | null
        }
        ComputedFields: never
        Insert: {
          assignees?: string[]
          bt_id?: string | null
          color?: string | null
          duration?: number
          id?: string
          item_type?: string
          notes?: string | null
          predecessors?: NonNullable<Json>
          sort_order?: number
          start_offset?: number
          template_id: string
          title: string
          trade?: string | null
        }
        Update: {
          assignees?: string[]
          bt_id?: string | null
          color?: string | null
          duration?: number
          id?: string
          item_type?: string
          notes?: string | null
          predecessors?: NonNullable<Json>
          sort_order?: number
          start_offset?: number
          template_id?: string
          title?: string
          trade?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "job_template_schedule_items_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "job_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      job_template_selections: {
        Row: {
          bt_id: string | null
          cost_code: string | null
          deadline_offset: number | null
          id: string
          instructions: string | null
          location: string | null
          sort_order: number
          template_id: string
          title: string
          vendor_names: string[]
        }
        ComputedFields: never
        Insert: {
          bt_id?: string | null
          cost_code?: string | null
          deadline_offset?: number | null
          id?: string
          instructions?: string | null
          location?: string | null
          sort_order?: number
          template_id: string
          title: string
          vendor_names?: string[]
        }
        Update: {
          bt_id?: string | null
          cost_code?: string | null
          deadline_offset?: number | null
          id?: string
          instructions?: string | null
          location?: string | null
          sort_order?: number
          template_id?: string
          title?: string
          vendor_names?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "job_template_selections_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "job_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      job_template_tasks: {
        Row: {
          assignees: string[]
          bt_id: string | null
          description: string | null
          due_offset: number | null
          id: string
          parent_id: string | null
          priority: string
          schedule_item_id: string | null
          sort_order: number
          template_id: string
          title: string
        }
        ComputedFields: never
        Insert: {
          assignees?: string[]
          bt_id?: string | null
          description?: string | null
          due_offset?: number | null
          id?: string
          parent_id?: string | null
          priority?: string
          schedule_item_id?: string | null
          sort_order?: number
          template_id: string
          title: string
        }
        Update: {
          assignees?: string[]
          bt_id?: string | null
          description?: string | null
          due_offset?: number | null
          id?: string
          parent_id?: string | null
          priority?: string
          schedule_item_id?: string | null
          sort_order?: number
          template_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_template_tasks_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "job_template_tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_template_tasks_schedule_item_id_fkey"
            columns: ["schedule_item_id"]
            isOneToOne: false
            referencedRelation: "job_template_schedule_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_template_tasks_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "job_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      job_templates: {
        Row: {
          bt_template_id: string | null
          color: string | null
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          internal_notes: string | null
          name: string
          sub_notes: string | null
          updated_at: string
          work_days: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          bt_template_id?: string | null
          color?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          internal_notes?: string | null
          name: string
          sub_notes?: string | null
          updated_at?: string
          work_days?: NonNullable<Json>
        }
        Update: {
          bt_template_id?: string | null
          color?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          internal_notes?: string | null
          name?: string
          sub_notes?: string | null
          updated_at?: string
          work_days?: NonNullable<Json>
        }
        Relationships: []
      }
      jobs: {
        Row: {
          actual_completion_date: string | null
          city: string | null
          client_email: string | null
          client_name: string
          client_phone: string | null
          closeout_checklist: NonNullable<Json>
          contract_amount: number | null
          created_at: string
          created_by: string
          deleted_at: string | null
          deleted_by: string | null
          description: string | null
          documents_last_checked_at: string | null
          documents_sync_error: string | null
          documents_sync_status: string
          estimated_cost: number | null
          id: string
          job_number: string
          lead_id: string | null
          name: string
          postal_code: string | null
          project_manager_id: string | null
          qb_customer_id: string | null
          qb_graphql_project_id: string | null
          qb_last_synced_at: string | null
          qb_link_version: number
          qb_parent_customer_id: string | null
          qb_project_id: string | null
          qb_sync_error: string | null
          qb_sync_status: string
          sharepoint_drive_item_id: string | null
          sharepoint_folder_path: string | null
          sharepoint_folder_url: string | null
          site_address: string
          start_date: string | null
          state: string | null
          status: string
          superintendent_id: string | null
          tags: string[]
          target_completion_date: string | null
          updated_at: string
          warranty_end_date: string | null
          warranty_start_date: string | null
        }
        ComputedFields: never
        Insert: {
          actual_completion_date?: string | null
          city?: string | null
          client_email?: string | null
          client_name: string
          client_phone?: string | null
          closeout_checklist?: NonNullable<Json>
          contract_amount?: number | null
          created_at?: string
          created_by: string
          deleted_at?: string | null
          deleted_by?: string | null
          description?: string | null
          documents_last_checked_at?: string | null
          documents_sync_error?: string | null
          documents_sync_status?: string
          estimated_cost?: number | null
          id?: string
          job_number: string
          lead_id?: string | null
          name: string
          postal_code?: string | null
          project_manager_id?: string | null
          qb_customer_id?: string | null
          qb_graphql_project_id?: string | null
          qb_last_synced_at?: string | null
          qb_link_version?: number
          qb_parent_customer_id?: string | null
          qb_project_id?: string | null
          qb_sync_error?: string | null
          qb_sync_status?: string
          sharepoint_drive_item_id?: string | null
          sharepoint_folder_path?: string | null
          sharepoint_folder_url?: string | null
          site_address: string
          start_date?: string | null
          state?: string | null
          status?: string
          superintendent_id?: string | null
          tags?: string[]
          target_completion_date?: string | null
          updated_at?: string
          warranty_end_date?: string | null
          warranty_start_date?: string | null
        }
        Update: {
          actual_completion_date?: string | null
          city?: string | null
          client_email?: string | null
          client_name?: string
          client_phone?: string | null
          closeout_checklist?: NonNullable<Json>
          contract_amount?: number | null
          created_at?: string
          created_by?: string
          deleted_at?: string | null
          deleted_by?: string | null
          description?: string | null
          documents_last_checked_at?: string | null
          documents_sync_error?: string | null
          documents_sync_status?: string
          estimated_cost?: number | null
          id?: string
          job_number?: string
          lead_id?: string | null
          name?: string
          postal_code?: string | null
          project_manager_id?: string | null
          qb_customer_id?: string | null
          qb_graphql_project_id?: string | null
          qb_last_synced_at?: string | null
          qb_link_version?: number
          qb_parent_customer_id?: string | null
          qb_project_id?: string | null
          qb_sync_error?: string | null
          qb_sync_status?: string
          sharepoint_drive_item_id?: string | null
          sharepoint_folder_path?: string | null
          sharepoint_folder_url?: string | null
          site_address?: string
          start_date?: string | null
          state?: string | null
          status?: string
          superintendent_id?: string | null
          tags?: string[]
          target_completion_date?: string | null
          updated_at?: string
          warranty_end_date?: string | null
          warranty_start_date?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "jobs_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "jobs_deleted_by_fkey"
            columns: ["deleted_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "jobs_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "jobs_project_manager_id_fkey"
            columns: ["project_manager_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "jobs_superintendent_id_fkey"
            columns: ["superintendent_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_activities: {
        Row: {
          created_at: string
          created_by: string
          email_direction: string | null
          email_from: string | null
          email_message_id: string | null
          email_subject: string | null
          email_to: string | null
          id: string
          kind: string
          lead_id: string
          note: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          email_direction?: string | null
          email_from?: string | null
          email_message_id?: string | null
          email_subject?: string | null
          email_to?: string | null
          id?: string
          kind?: string
          lead_id: string
          note: string
        }
        Update: {
          created_at?: string
          created_by?: string
          email_direction?: string | null
          email_from?: string | null
          email_message_id?: string | null
          email_subject?: string | null
          email_to?: string | null
          id?: string
          kind?: string
          lead_id?: string
          note?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_activities_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_activities_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_attachments: {
        Row: {
          created_at: string
          file_name: string
          id: string
          lead_id: string
          mime_type: string | null
          size_bytes: number | null
          storage_path: string
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          file_name: string
          id?: string
          lead_id: string
          mime_type?: string | null
          size_bytes?: number | null
          storage_path: string
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          file_name?: string
          id?: string
          lead_id?: string
          mime_type?: string | null
          size_bytes?: number | null
          storage_path?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lead_attachments_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_attachments_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_email_dismissals: {
        Row: {
          dismissed_at: string
          dismissed_by: string | null
          email_message_id: string
          lead_id: string
        }
        ComputedFields: never
        Insert: {
          dismissed_at?: string
          dismissed_by?: string | null
          email_message_id: string
          lead_id: string
        }
        Update: {
          dismissed_at?: string
          dismissed_by?: string | null
          email_message_id?: string
          lead_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_email_dismissals_dismissed_by_fkey"
            columns: ["dismissed_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_email_dismissals_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      leads: {
        Row: {
          address: string | null
          assigned_to: string | null
          client_email: string | null
          client_name: string | null
          client_phone: string | null
          converted_job_id: string | null
          created_at: string
          created_by: string | null
          emails_synced_at: string | null
          estimated_value: number | null
          id: string
          notes: string | null
          sharepoint_drive_item_id: string | null
          sharepoint_folder_path: string | null
          sharepoint_folder_url: string | null
          source: string | null
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          assigned_to?: string | null
          client_email?: string | null
          client_name?: string | null
          client_phone?: string | null
          converted_job_id?: string | null
          created_at?: string
          created_by?: string | null
          emails_synced_at?: string | null
          estimated_value?: number | null
          id?: string
          notes?: string | null
          sharepoint_drive_item_id?: string | null
          sharepoint_folder_path?: string | null
          sharepoint_folder_url?: string | null
          source?: string | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          address?: string | null
          assigned_to?: string | null
          client_email?: string | null
          client_name?: string | null
          client_phone?: string | null
          converted_job_id?: string | null
          created_at?: string
          created_by?: string | null
          emails_synced_at?: string | null
          estimated_value?: number | null
          id?: string
          notes?: string | null
          sharepoint_drive_item_id?: string | null
          sharepoint_folder_path?: string | null
          sharepoint_folder_url?: string | null
          source?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "leads_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_converted_job_id_fkey"
            columns: ["converted_job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      line_items: {
        Row: {
          builder_cost: number | null
          cost_code: string
          cost_type: string | null
          created_at: string
          description: string | null
          division_name: string
          division_num: string
          estimate_id: string
          id: string
          internal_notes: string | null
          labor_cost: number
          markup_pct: number | null
          material_cost: number
          phase: string | null
          qty: number
          sort_order: number
          taxable: boolean
          title: string
          unit_cost: number | null
          uom: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          builder_cost?: never
          cost_code: string
          cost_type?: string | null
          created_at?: string
          description?: string | null
          division_name: string
          division_num: string
          estimate_id: string
          id?: string
          internal_notes?: string | null
          labor_cost?: number
          markup_pct?: number | null
          material_cost?: number
          phase?: string | null
          qty?: number
          sort_order?: number
          taxable?: boolean
          title: string
          unit_cost?: never
          uom?: string
          updated_at?: string
        }
        Update: {
          builder_cost?: never
          cost_code?: string
          cost_type?: string | null
          created_at?: string
          description?: string | null
          division_name?: string
          division_num?: string
          estimate_id?: string
          id?: string
          internal_notes?: string | null
          labor_cost?: number
          markup_pct?: number | null
          material_cost?: number
          phase?: string | null
          qty?: number
          sort_order?: number
          taxable?: boolean
          title?: string
          unit_cost?: never
          uom?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "line_items_estimate_id_fkey"
            columns: ["estimate_id"]
            isOneToOne: false
            referencedRelation: "estimates"
            referencedColumns: ["id"]
          },
        ]
      }
      log_photos: {
        Row: {
          bt_log_id: string | null
          bt_photo_id: string | null
          bt_url: string | null
          caption: string | null
          created_at: string
          file_name: string | null
          id: string
          job_id: string
          log_id: string | null
          storage_path: string | null
          taken_at: string | null
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          bt_log_id?: string | null
          bt_photo_id?: string | null
          bt_url?: string | null
          caption?: string | null
          created_at?: string
          file_name?: string | null
          id?: string
          job_id: string
          log_id?: string | null
          storage_path?: string | null
          taken_at?: string | null
          uploaded_by?: string | null
        }
        Update: {
          bt_log_id?: string | null
          bt_photo_id?: string | null
          bt_url?: string | null
          caption?: string | null
          created_at?: string
          file_name?: string | null
          id?: string
          job_id?: string
          log_id?: string | null
          storage_path?: string | null
          taken_at?: string | null
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "log_photos_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "log_photos_log_id_fkey"
            columns: ["log_id"]
            isOneToOne: false
            referencedRelation: "daily_logs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "log_photos_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      materials_library: {
        Row: {
          category: string | null
          created_at: string
          default_unit: string | null
          id: string
          last_known_price_cents: number | null
          last_retailer: string | null
          last_scraped_at: string | null
          name: string
          org_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          created_at?: string
          default_unit?: string | null
          id?: string
          last_known_price_cents?: number | null
          last_retailer?: string | null
          last_scraped_at?: string | null
          name: string
          org_id: string
          updated_at?: string
        }
        Update: {
          category?: string | null
          created_at?: string
          default_unit?: string | null
          id?: string
          last_known_price_cents?: number | null
          last_retailer?: string | null
          last_scraped_at?: string | null
          name?: string
          org_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      media_files: {
        Row: {
          created_at: string
          file_name: string
          file_size: number
          id: string
          mime_type: string
          public_url: string
          storage_path: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          file_name: string
          file_size: number
          id?: string
          mime_type: string
          public_url: string
          storage_path: string
          user_id: string
        }
        Update: {
          created_at?: string
          file_name?: string
          file_size?: number
          id?: string
          mime_type?: string
          public_url?: string
          storage_path?: string
          user_id?: string
        }
        Relationships: []
      }
      meeting_audio_parts: {
        Row: {
          bytes: number
          created_at: string
          meeting_id: string
          mime: string
          part: number
          path: string
          segment: number
        }
        ComputedFields: never
        Insert: {
          bytes: number
          created_at?: string
          meeting_id: string
          mime: string
          part: number
          path: string
          segment: number
        }
        Update: {
          bytes?: number
          created_at?: string
          meeting_id?: string
          mime?: string
          part?: number
          path?: string
          segment?: number
        }
        Relationships: [
          {
            foreignKeyName: "meeting_audio_parts_meeting_id_fkey"
            columns: ["meeting_id"]
            isOneToOne: false
            referencedRelation: "meetings"
            referencedColumns: ["id"]
          },
        ]
      }
      meeting_links: {
        Row: {
          id: string
          job_id: string | null
          lead_id: string | null
          meeting_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          job_id?: string | null
          lead_id?: string | null
          meeting_id: string
        }
        Update: {
          id?: string
          job_id?: string | null
          lead_id?: string | null
          meeting_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "meeting_links_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meeting_links_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meeting_links_meeting_id_fkey"
            columns: ["meeting_id"]
            isOneToOne: false
            referencedRelation: "meetings"
            referencedColumns: ["id"]
          },
        ]
      }
      meetings: {
        Row: {
          attempts: number
          audio_deleted_at: string | null
          chat_message_id: string | null
          created_at: string
          created_by: string | null
          error: string | null
          held_at: string
          id: string
          is_backfill: boolean
          last_part_at: string | null
          lease: string | null
          lease_until: string | null
          outcomes: NonNullable<Json>
          search: unknown
          source: string
          speakers: NonNullable<Json>
          status: string
          summary: string | null
          title: string | null
          transcript: string
          transcripts: NonNullable<Json>
          updated_at: string
          utterances: Json | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          audio_deleted_at?: string | null
          chat_message_id?: string | null
          created_at?: string
          created_by?: string | null
          error?: string | null
          held_at?: string
          id?: string
          is_backfill?: boolean
          last_part_at?: string | null
          lease?: string | null
          lease_until?: string | null
          outcomes?: NonNullable<Json>
          search?: never
          source: string
          speakers?: NonNullable<Json>
          status?: string
          summary?: string | null
          title?: string | null
          transcript?: string
          transcripts?: NonNullable<Json>
          updated_at?: string
          utterances?: Json | null
        }
        Update: {
          attempts?: number
          audio_deleted_at?: string | null
          chat_message_id?: string | null
          created_at?: string
          created_by?: string | null
          error?: string | null
          held_at?: string
          id?: string
          is_backfill?: boolean
          last_part_at?: string | null
          lease?: string | null
          lease_until?: string | null
          outcomes?: NonNullable<Json>
          search?: never
          source?: string
          speakers?: NonNullable<Json>
          status?: string
          summary?: string | null
          title?: string | null
          transcript?: string
          transcripts?: NonNullable<Json>
          updated_at?: string
          utterances?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "meetings_chat_message_id_fkey"
            columns: ["chat_message_id"]
            isOneToOne: false
            referencedRelation: "team_chat_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meetings_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          id: string
          link: string | null
          read_at: string | null
          title: string
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          id?: string
          link?: string | null
          read_at?: string | null
          title: string
          type: string
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          id?: string
          link?: string | null
          read_at?: string | null
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      posts: {
        Row: {
          content: string
          created_at: string
          error_message: string | null
          id: string
          media_urls: string[]
          platform_post_ids: NonNullable<Json>
          platforms: string[]
          published_at: string | null
          scheduled_at: string | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          error_message?: string | null
          id?: string
          media_urls?: string[]
          platform_post_ids?: NonNullable<Json>
          platforms?: string[]
          published_at?: string | null
          scheduled_at?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          error_message?: string | null
          id?: string
          media_urls?: string[]
          platform_post_ids?: NonNullable<Json>
          platforms?: string[]
          published_at?: string | null
          scheduled_at?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      price_cache: {
        Row: {
          created_at: string
          id: string
          price_cents: number
          product_name: string
          query: string
          retailer: string
          scraped_at: string
          sku: string | null
          store_number: string | null
          unit: string | null
          url: string | null
          zip_code: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          price_cents: number
          product_name: string
          query: string
          retailer: string
          scraped_at?: string
          sku?: string | null
          store_number?: string | null
          unit?: string | null
          url?: string | null
          zip_code?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          price_cents?: number
          product_name?: string
          query?: string
          retailer?: string
          scraped_at?: string
          sku?: string | null
          store_number?: string | null
          unit?: string | null
          url?: string | null
          zip_code?: string | null
        }
        Relationships: []
      }
      proposal_page_assets: {
        Row: {
          bucket: string
          caption: string | null
          created_at: string
          file_name: string
          id: string
          mime_type: string | null
          page_id: string
          size_bytes: number | null
          sort_order: number
          source_item_id: string | null
          storage_path: string
        }
        ComputedFields: never
        Insert: {
          bucket?: string
          caption?: string | null
          created_at?: string
          file_name: string
          id?: string
          mime_type?: string | null
          page_id: string
          size_bytes?: number | null
          sort_order?: number
          source_item_id?: string | null
          storage_path: string
        }
        Update: {
          bucket?: string
          caption?: string | null
          created_at?: string
          file_name?: string
          id?: string
          mime_type?: string | null
          page_id?: string
          size_bytes?: number | null
          sort_order?: number
          source_item_id?: string | null
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "proposal_page_assets_page_id_fkey"
            columns: ["page_id"]
            isOneToOne: false
            referencedRelation: "proposal_pages"
            referencedColumns: ["id"]
          },
        ]
      }
      proposal_page_comments: {
        Row: {
          anchor_path: string | null
          anchor_x: number | null
          anchor_y: number | null
          attachments: string[]
          author_name: string
          body: string
          created_at: string
          id: string
          is_staff: boolean
          page_id: string
          page_x: number | null
          page_y: number | null
          parent_id: string | null
          resolved: boolean
        }
        ComputedFields: never
        Insert: {
          anchor_path?: string | null
          anchor_x?: number | null
          anchor_y?: number | null
          attachments?: string[]
          author_name: string
          body: string
          created_at?: string
          id?: string
          is_staff?: boolean
          page_id: string
          page_x?: number | null
          page_y?: number | null
          parent_id?: string | null
          resolved?: boolean
        }
        Update: {
          anchor_path?: string | null
          anchor_x?: number | null
          anchor_y?: number | null
          attachments?: string[]
          author_name?: string
          body?: string
          created_at?: string
          id?: string
          is_staff?: boolean
          page_id?: string
          page_x?: number | null
          page_y?: number | null
          parent_id?: string | null
          resolved?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "proposal_page_comments_page_id_fkey"
            columns: ["page_id"]
            isOneToOne: false
            referencedRelation: "proposal_pages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proposal_page_comments_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "proposal_page_comments"
            referencedColumns: ["id"]
          },
        ]
      }
      proposal_pages: {
        Row: {
          brief: string | null
          created_at: string
          created_by: string | null
          estimate_id: string | null
          html: string | null
          id: string
          last_viewed_at: string | null
          lead_id: string
          name: string
          price_mode: string
          pieces: Json | null
          price_note: string | null
          public_token: string
          sharepoint_drive_item_id: string | null
          sharepoint_folder_path: string | null
          sharepoint_folder_url: string | null
          sort_order: number
          status: string
          updated_at: string
          view_count: number
        }
        ComputedFields: never
        Insert: {
          brief?: string | null
          created_at?: string
          created_by?: string | null
          estimate_id?: string | null
          html?: string | null
          id?: string
          last_viewed_at?: string | null
          lead_id: string
          name: string
          price_mode?: string
          pieces?: Json | null
          price_note?: string | null
          public_token?: string
          sharepoint_drive_item_id?: string | null
          sharepoint_folder_path?: string | null
          sharepoint_folder_url?: string | null
          sort_order?: number
          status?: string
          updated_at?: string
          view_count?: number
        }
        Update: {
          brief?: string | null
          created_at?: string
          created_by?: string | null
          estimate_id?: string | null
          html?: string | null
          id?: string
          last_viewed_at?: string | null
          lead_id?: string
          name?: string
          price_mode?: string
          pieces?: Json | null
          price_note?: string | null
          public_token?: string
          sharepoint_drive_item_id?: string | null
          sharepoint_folder_path?: string | null
          sharepoint_folder_url?: string | null
          sort_order?: number
          status?: string
          updated_at?: string
          view_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "proposal_pages_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proposal_pages_estimate_id_fkey"
            columns: ["estimate_id"]
            isOneToOne: false
            referencedRelation: "estimates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proposal_pages_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_orders: {
        Row: {
          amount: number
          budget_line_id: string | null
          created_at: string
          created_by: string
          description: string
          expected_date: string | null
          id: string
          issued_date: string | null
          job_id: string
          notes: string | null
          po_number: string | null
          status: string
          updated_at: string
          vendor_name: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          budget_line_id?: string | null
          created_at?: string
          created_by: string
          description: string
          expected_date?: string | null
          id?: string
          issued_date?: string | null
          job_id: string
          notes?: string | null
          po_number?: string | null
          status?: string
          updated_at?: string
          vendor_name: string
        }
        Update: {
          amount?: number
          budget_line_id?: string | null
          created_at?: string
          created_by?: string
          description?: string
          expected_date?: string | null
          id?: string
          issued_date?: string | null
          job_id?: string
          notes?: string | null
          po_number?: string | null
          status?: string
          updated_at?: string
          vendor_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchase_orders_budget_line_id_fkey"
            columns: ["budget_line_id"]
            isOneToOne: false
            referencedRelation: "budget_lines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          p256dh: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          p256dh: string
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          p256dh?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_subscriptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      qb_approvers: {
        Row: {
          added_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          added_at?: string
          user_id: string
        }
        Update: {
          added_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "qb_approvers_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      qb_change_requests: {
        Row: {
          action: string
          before: Json | null
          created_at: string
          decided_at: string | null
          decided_by: string | null
          decision_note: string | null
          entity: string
          error: string | null
          expires_at: string
          id: string
          job_id: string | null
          payload: NonNullable<Json>
          qb_entity_id: string | null
          reason: string | null
          requested_by: string | null
          requested_note: string | null
          result: Json | null
          result_qb_id: string | null
          status: string
          summary: string
          sync_token: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          before?: Json | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string | null
          entity: string
          error?: string | null
          expires_at?: string
          id?: string
          job_id?: string | null
          payload?: NonNullable<Json>
          qb_entity_id?: string | null
          reason?: string | null
          requested_by?: string | null
          requested_note?: string | null
          result?: Json | null
          result_qb_id?: string | null
          status?: string
          summary: string
          sync_token?: string | null
        }
        Update: {
          action?: string
          before?: Json | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string | null
          entity?: string
          error?: string | null
          expires_at?: string
          id?: string
          job_id?: string | null
          payload?: NonNullable<Json>
          qb_entity_id?: string | null
          reason?: string | null
          requested_by?: string | null
          requested_note?: string | null
          result?: Json | null
          result_qb_id?: string | null
          status?: string
          summary?: string
          sync_token?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "qb_change_requests_decided_by_fkey"
            columns: ["decided_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "qb_change_requests_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "qb_change_requests_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      qb_project_creation_claims: {
        Row: {
          actor_id: string
          created_at: string
          job_id: string
          normalized_name: string
          parent_id: string
          realm_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          created_at?: string
          job_id: string
          normalized_name: string
          parent_id: string
          realm_id: string
        }
        Update: {
          actor_id?: string
          created_at?: string
          job_id?: string
          normalized_name?: string
          parent_id?: string
          realm_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "qb_project_creation_claims_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "qb_project_creation_claims_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      quickbooks_tokens: {
        Row: {
          access_token: string
          created_at: string
          expires_at: string
          id: string
          org_id: string
          realm_id: string
          refresh_token: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          access_token: string
          created_at?: string
          expires_at: string
          id?: string
          org_id: string
          realm_id: string
          refresh_token: string
          updated_at?: string
        }
        Update: {
          access_token?: string
          created_at?: string
          expires_at?: string
          id?: string
          org_id?: string
          realm_id?: string
          refresh_token?: string
          updated_at?: string
        }
        Relationships: []
      }
      schedule_assignment_messages: {
        Row: {
          ai_generated: boolean
          assignment_id: string
          body: string
          created_at: string
          direction: string
          from_number: string | null
          id: string
          intent: string | null
          to_number: string | null
          twilio_sid: string | null
        }
        ComputedFields: never
        Insert: {
          ai_generated?: boolean
          assignment_id: string
          body: string
          created_at?: string
          direction: string
          from_number?: string | null
          id?: string
          intent?: string | null
          to_number?: string | null
          twilio_sid?: string | null
        }
        Update: {
          ai_generated?: boolean
          assignment_id?: string
          body?: string
          created_at?: string
          direction?: string
          from_number?: string | null
          id?: string
          intent?: string | null
          to_number?: string | null
          twilio_sid?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "schedule_assignment_messages_assignment_id_fkey"
            columns: ["assignment_id"]
            isOneToOne: false
            referencedRelation: "schedule_assignments"
            referencedColumns: ["id"]
          },
        ]
      }
      schedule_assignments: {
        Row: {
          assignee_type: string
          contact_id: string | null
          contact_name: string
          created_at: string
          created_by: string | null
          id: string
          invited_at: string | null
          job_id: string
          last_inbound_at: string | null
          last_outbound_at: string | null
          needs_attention: boolean
          phone: string | null
          reminder_count: number
          responded_at: string | null
          response_note: string | null
          schedule_item_id: string
          status: string
          token: string
          updated_at: string
          user_id: string | null
          vendor_id: string | null
        }
        ComputedFields: never
        Insert: {
          assignee_type: string
          contact_id?: string | null
          contact_name: string
          created_at?: string
          created_by?: string | null
          id?: string
          invited_at?: string | null
          job_id: string
          last_inbound_at?: string | null
          last_outbound_at?: string | null
          needs_attention?: boolean
          phone?: string | null
          reminder_count?: number
          responded_at?: string | null
          response_note?: string | null
          schedule_item_id: string
          status?: string
          token?: string
          updated_at?: string
          user_id?: string | null
          vendor_id?: string | null
        }
        Update: {
          assignee_type?: string
          contact_id?: string | null
          contact_name?: string
          created_at?: string
          created_by?: string | null
          id?: string
          invited_at?: string | null
          job_id?: string
          last_inbound_at?: string | null
          last_outbound_at?: string | null
          needs_attention?: boolean
          phone?: string | null
          reminder_count?: number
          responded_at?: string | null
          response_note?: string | null
          schedule_item_id?: string
          status?: string
          token?: string
          updated_at?: string
          user_id?: string | null
          vendor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "schedule_assignments_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "schedule_assignments_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "schedule_assignments_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "schedule_assignments_schedule_item_id_fkey"
            columns: ["schedule_item_id"]
            isOneToOne: false
            referencedRelation: "schedule_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "schedule_assignments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "schedule_assignments_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      schedule_item_predecessors: {
        Row: {
          created_at: string
          created_by: string
          id: string
          item_id: string
          job_id: string
          lag_days: number
          predecessor_id: string
          type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          id?: string
          item_id: string
          job_id: string
          lag_days?: number
          predecessor_id: string
          type?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          item_id?: string
          job_id?: string
          lag_days?: number
          predecessor_id?: string
          type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "schedule_item_predecessors_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "schedule_item_predecessors_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "schedule_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "schedule_item_predecessors_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "schedule_item_predecessors_predecessor_id_fkey"
            columns: ["predecessor_id"]
            isOneToOne: false
            referencedRelation: "schedule_items"
            referencedColumns: ["id"]
          },
        ]
      }
      schedule_items: {
        Row: {
          all_day: boolean
          assigned_user_id: string | null
          bt_event_id: string | null
          color: string | null
          cost_code: string | null
          created_at: string
          created_by: string
          description: string | null
          end_date: string
          id: string
          job_id: string
          outlook_calendar_id: string | null
          outlook_event_id: string | null
          outlook_last_synced_at: string | null
          outlook_sync_status: string
          percent_complete: number
          predecessor_id: string | null
          sort_order: number
          start_date: string
          status: string
          title: string
          trade: string | null
          type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          all_day?: boolean
          assigned_user_id?: string | null
          bt_event_id?: string | null
          color?: string | null
          cost_code?: string | null
          created_at?: string
          created_by: string
          description?: string | null
          end_date: string
          id?: string
          job_id: string
          outlook_calendar_id?: string | null
          outlook_event_id?: string | null
          outlook_last_synced_at?: string | null
          outlook_sync_status?: string
          percent_complete?: number
          predecessor_id?: string | null
          sort_order?: number
          start_date: string
          status?: string
          title: string
          trade?: string | null
          type?: string
          updated_at?: string
        }
        Update: {
          all_day?: boolean
          assigned_user_id?: string | null
          bt_event_id?: string | null
          color?: string | null
          cost_code?: string | null
          created_at?: string
          created_by?: string
          description?: string | null
          end_date?: string
          id?: string
          job_id?: string
          outlook_calendar_id?: string | null
          outlook_event_id?: string | null
          outlook_last_synced_at?: string | null
          outlook_sync_status?: string
          percent_complete?: number
          predecessor_id?: string | null
          sort_order?: number
          start_date?: string
          status?: string
          title?: string
          trade?: string | null
          type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "schedule_items_assigned_user_id_fkey"
            columns: ["assigned_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "schedule_items_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "schedule_items_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "schedule_items_predecessor_id_fkey"
            columns: ["predecessor_id"]
            isOneToOne: false
            referencedRelation: "schedule_items"
            referencedColumns: ["id"]
          },
        ]
      }
      selection_choices: {
        Row: {
          builder_cost: number | null
          client_price: number
          created_at: string
          created_by: string | null
          details: string | null
          id: string
          is_selected: boolean
          product_url: string | null
          selected_at: string | null
          selected_by: string | null
          selection_id: string
          title: string
          updated_at: string
          vendor_id: string | null
        }
        ComputedFields: never
        Insert: {
          builder_cost?: number | null
          client_price?: number
          created_at?: string
          created_by?: string | null
          details?: string | null
          id?: string
          is_selected?: boolean
          product_url?: string | null
          selected_at?: string | null
          selected_by?: string | null
          selection_id: string
          title: string
          updated_at?: string
          vendor_id?: string | null
        }
        Update: {
          builder_cost?: number | null
          client_price?: number
          created_at?: string
          created_by?: string | null
          details?: string | null
          id?: string
          is_selected?: boolean
          product_url?: string | null
          selected_at?: string | null
          selected_by?: string | null
          selection_id?: string
          title?: string
          updated_at?: string
          vendor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "selection_choices_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "selection_choices_selected_by_fkey"
            columns: ["selected_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "selection_choices_selection_id_fkey"
            columns: ["selection_id"]
            isOneToOne: false
            referencedRelation: "selections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "selection_choices_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      selection_comments: {
        Row: {
          author_name: string
          author_type: string
          author_user_id: string | null
          body: string
          created_at: string
          id: string
          job_id: string
          selection_id: string | null
          staff_read_at: string | null
        }
        ComputedFields: never
        Insert: {
          author_name: string
          author_type: string
          author_user_id?: string | null
          body: string
          created_at?: string
          id?: string
          job_id: string
          selection_id?: string | null
          staff_read_at?: string | null
        }
        Update: {
          author_name?: string
          author_type?: string
          author_user_id?: string | null
          body?: string
          created_at?: string
          id?: string
          job_id?: string
          selection_id?: string | null
          staff_read_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "selection_comments_author_user_id_fkey"
            columns: ["author_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "selection_comments_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "selection_comments_selection_id_fkey"
            columns: ["selection_id"]
            isOneToOne: false
            referencedRelation: "selections"
            referencedColumns: ["id"]
          },
        ]
      }
      selection_share_links: {
        Row: {
          created_at: string
          created_by: string | null
          job_id: string
          token: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          job_id: string
          token?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          job_id?: string
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "selection_share_links_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "selection_share_links_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: true
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      selections: {
        Row: {
          allowance_id: string | null
          cost_code: string | null
          created_at: string
          created_by: string | null
          deadline: string | null
          id: string
          instructions: string | null
          job_id: string
          location: string | null
          sort_order: number
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allowance_id?: string | null
          cost_code?: string | null
          created_at?: string
          created_by?: string | null
          deadline?: string | null
          id?: string
          instructions?: string | null
          job_id: string
          location?: string | null
          sort_order?: number
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          allowance_id?: string | null
          cost_code?: string | null
          created_at?: string
          created_by?: string | null
          deadline?: string | null
          id?: string
          instructions?: string | null
          job_id?: string
          location?: string | null
          sort_order?: number
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "selections_allowance_id_fkey"
            columns: ["allowance_id"]
            isOneToOne: false
            referencedRelation: "allowances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "selections_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "selections_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      sms_senders: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          created_at: string
          decided_note: string | null
          first_message: string | null
          first_seen_at: string
          id: string
          label: string | null
          last_seen_at: string
          message_count: number
          phone: string
          resolved_user_id: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          decided_note?: string | null
          first_message?: string | null
          first_seen_at?: string
          id?: string
          label?: string | null
          last_seen_at?: string
          message_count?: number
          phone: string
          resolved_user_id?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          decided_note?: string | null
          first_message?: string | null
          first_seen_at?: string
          id?: string
          label?: string | null
          last_seen_at?: string
          message_count?: number
          phone?: string
          resolved_user_id?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sms_senders_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sms_senders_resolved_user_id_fkey"
            columns: ["resolved_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      social_settings: {
        Row: {
          facebook_page_url: string | null
          linkedin_company_url: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          facebook_page_url?: string | null
          linkedin_company_url?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          facebook_page_url?: string | null
          linkedin_company_url?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      task_comments: {
        Row: {
          body: string
          created_at: string
          created_by: string
          id: string
          job_id: string | null
          task_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          created_by: string
          id?: string
          job_id?: string | null
          task_id: string
          updated_at?: string
        }
        Update: {
          body?: string
          created_at?: string
          created_by?: string
          id?: string
          job_id?: string | null
          task_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_comments_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_comments_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_comments_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      tasks: {
        Row: {
          actual_hours: number | null
          assigned_to: string | null
          completed_at: string | null
          completed_by: string | null
          created_at: string
          created_by: string
          description: string | null
          due_date: string | null
          estimated_hours: number | null
          id: string
          job_id: string | null
          meeting_id: string | null
          priority: string
          schedule_item_id: string | null
          status: string
          tags: string[]
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actual_hours?: number | null
          assigned_to?: string | null
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          created_by: string
          description?: string | null
          due_date?: string | null
          estimated_hours?: number | null
          id?: string
          job_id?: string | null
          meeting_id?: string | null
          priority?: string
          schedule_item_id?: string | null
          status?: string
          tags?: string[]
          title: string
          updated_at?: string
        }
        Update: {
          actual_hours?: number | null
          assigned_to?: string | null
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          created_by?: string
          description?: string | null
          due_date?: string | null
          estimated_hours?: number | null
          id?: string
          job_id?: string | null
          meeting_id?: string | null
          priority?: string
          schedule_item_id?: string | null
          status?: string
          tags?: string[]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tasks_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_completed_by_fkey"
            columns: ["completed_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_meeting_id_fkey"
            columns: ["meeting_id"]
            isOneToOne: false
            referencedRelation: "meetings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_schedule_item_id_fkey"
            columns: ["schedule_item_id"]
            isOneToOne: false
            referencedRelation: "schedule_items"
            referencedColumns: ["id"]
          },
        ]
      }
      team_chat_fixer_jobs: {
        Row: {
          chat_id: string
          created_at: string
          id: string
          lease: string | null
          lease_until: string | null
          mentioned: boolean
          message_id: string
          not_before: string
          status: string
        }
        ComputedFields: never
        Insert: {
          chat_id: string
          created_at?: string
          id?: string
          lease?: string | null
          lease_until?: string | null
          mentioned: boolean
          message_id: string
          not_before?: string
          status?: string
        }
        Update: {
          chat_id?: string
          created_at?: string
          id?: string
          lease?: string | null
          lease_until?: string | null
          mentioned?: boolean
          message_id?: string
          not_before?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_chat_fixer_jobs_chat_id_fkey"
            columns: ["chat_id"]
            isOneToOne: false
            referencedRelation: "team_chats"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_chat_fixer_jobs_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: true
            referencedRelation: "team_chat_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      team_chat_follow_up_emails: {
        Row: {
          chat_id: string
          email_id: string
          follow_up_id: string
          handled_at: string | null
          mailbox: string
          received_at: string
        }
        ComputedFields: never
        Insert: {
          chat_id: string
          email_id: string
          follow_up_id: string
          handled_at?: string | null
          mailbox: string
          received_at: string
        }
        Update: {
          chat_id?: string
          email_id?: string
          follow_up_id?: string
          handled_at?: string | null
          mailbox?: string
          received_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_chat_follow_up_emails_chat_id_fkey"
            columns: ["chat_id"]
            isOneToOne: false
            referencedRelation: "team_chats"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_chat_follow_up_emails_follow_up_id_fkey"
            columns: ["follow_up_id"]
            isOneToOne: false
            referencedRelation: "team_chat_follow_ups"
            referencedColumns: ["id"]
          },
        ]
      }
      team_chat_follow_up_jobs: {
        Row: {
          attempts: number
          chat_id: string
          created_at: string
          email_ids: string[]
          follow_up_id: string | null
          from_seq: number | null
          id: string
          kind: string
          lease: string | null
          lease_until: string | null
          status: string
          summary: string | null
          to_seq: number | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          chat_id: string
          created_at?: string
          email_ids?: string[]
          follow_up_id?: string | null
          from_seq?: number | null
          id?: string
          kind: string
          lease?: string | null
          lease_until?: string | null
          status?: string
          summary?: string | null
          to_seq?: number | null
        }
        Update: {
          attempts?: number
          chat_id?: string
          created_at?: string
          email_ids?: string[]
          follow_up_id?: string | null
          from_seq?: number | null
          id?: string
          kind?: string
          lease?: string | null
          lease_until?: string | null
          status?: string
          summary?: string | null
          to_seq?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "team_chat_follow_up_jobs_chat_id_fkey"
            columns: ["chat_id"]
            isOneToOne: false
            referencedRelation: "team_chats"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_chat_follow_up_jobs_follow_up_id_fkey"
            columns: ["follow_up_id"]
            isOneToOne: false
            referencedRelation: "team_chat_follow_ups"
            referencedColumns: ["id"]
          },
        ]
      }
      team_chat_follow_ups: {
        Row: {
          addresses: string[]
          chat_id: string
          closed_at: string | null
          created_at: string
          expires_at: string
          id: string
          mail_checked_at: string | null
          name: string
          reported_at: string | null
          since: string
          source_message_id: string | null
          waiting_for: string
        }
        ComputedFields: never
        Insert: {
          addresses?: string[]
          chat_id: string
          closed_at?: string | null
          created_at?: string
          expires_at: string
          id?: string
          mail_checked_at?: string | null
          name: string
          reported_at?: string | null
          since: string
          source_message_id?: string | null
          waiting_for?: string
        }
        Update: {
          addresses?: string[]
          chat_id?: string
          closed_at?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          mail_checked_at?: string | null
          name?: string
          reported_at?: string | null
          since?: string
          source_message_id?: string | null
          waiting_for?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_chat_follow_ups_chat_id_fkey"
            columns: ["chat_id"]
            isOneToOne: false
            referencedRelation: "team_chats"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_chat_follow_ups_source_message_id_fkey"
            columns: ["source_message_id"]
            isOneToOne: false
            referencedRelation: "team_chat_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      team_chat_members: {
        Row: {
          chat_id: string
          joined_at: string
          last_read_seq: number
          muted: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          chat_id: string
          joined_at?: string
          last_read_seq?: number
          muted?: boolean
          user_id: string
        }
        Update: {
          chat_id?: string
          joined_at?: string
          last_read_seq?: number
          muted?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_chat_members_chat_id_fkey"
            columns: ["chat_id"]
            isOneToOne: false
            referencedRelation: "team_chats"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_chat_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      team_chat_messages: {
        Row: {
          body: string
          chat_id: string
          completed_at: string | null
          completed_by: string | null
          created_at: string
          id: string
          is_fixer: boolean
          photo_path: string | null
          reply_snapshot: Json | null
          reply_to_id: string | null
          sender_id: string | null
          seq: number
        }
        ComputedFields: never
        Insert: {
          body?: string
          chat_id: string
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          id?: string
          is_fixer?: boolean
          photo_path?: string | null
          reply_snapshot?: Json | null
          reply_to_id?: string | null
          sender_id?: string | null
          seq?: never
        }
        Update: {
          body?: string
          chat_id?: string
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          id?: string
          is_fixer?: boolean
          photo_path?: string | null
          reply_snapshot?: Json | null
          reply_to_id?: string | null
          sender_id?: string | null
          seq?: never
        }
        Relationships: [
          {
            foreignKeyName: "team_chat_messages_chat_id_fkey"
            columns: ["chat_id"]
            isOneToOne: false
            referencedRelation: "team_chats"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_chat_messages_completed_by_fkey"
            columns: ["completed_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_chat_messages_reply_to_id_fkey"
            columns: ["reply_to_id"]
            isOneToOne: false
            referencedRelation: "team_chat_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_chat_messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      team_chat_proposals: {
        Row: {
          action: string
          chat_id: string
          created_at: string
          decided_at: string | null
          decided_by: string | null
          error: string | null
          expected_updated_at: string | null
          expires_at: string
          fixer_job_id: string | null
          id: string
          lines: NonNullable<Json>
          meeting_id: string | null
          message_id: string | null
          payload: NonNullable<Json>
          record_id: string | null
          requested_by: string | null
          status: string
          title: string
        }
        ComputedFields: never
        Insert: {
          action: string
          chat_id: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          error?: string | null
          expected_updated_at?: string | null
          expires_at?: string
          fixer_job_id?: string | null
          id?: string
          lines: NonNullable<Json>
          meeting_id?: string | null
          message_id?: string | null
          payload: NonNullable<Json>
          record_id?: string | null
          requested_by?: string | null
          status?: string
          title: string
        }
        Update: {
          action?: string
          chat_id?: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          error?: string | null
          expected_updated_at?: string | null
          expires_at?: string
          fixer_job_id?: string | null
          id?: string
          lines?: NonNullable<Json>
          meeting_id?: string | null
          message_id?: string | null
          payload?: NonNullable<Json>
          record_id?: string | null
          requested_by?: string | null
          status?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_chat_proposals_chat_id_fkey"
            columns: ["chat_id"]
            isOneToOne: false
            referencedRelation: "team_chats"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_chat_proposals_decided_by_fkey"
            columns: ["decided_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_chat_proposals_fixer_job_id_fkey"
            columns: ["fixer_job_id"]
            isOneToOne: false
            referencedRelation: "team_chat_fixer_jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_chat_proposals_meeting_id_fkey"
            columns: ["meeting_id"]
            isOneToOne: false
            referencedRelation: "meetings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_chat_proposals_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "team_chat_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_chat_proposals_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      team_chat_reactions: {
        Row: {
          chat_id: string
          created_at: string
          emoji: string
          message_id: string
          message_seq: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          chat_id: string
          created_at?: string
          emoji: string
          message_id: string
          message_seq: number
          user_id: string
        }
        Update: {
          chat_id?: string
          created_at?: string
          emoji?: string
          message_id?: string
          message_seq?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_chat_reactions_chat_id_fkey"
            columns: ["chat_id"]
            isOneToOne: false
            referencedRelation: "team_chats"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_chat_reactions_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "team_chat_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_chat_reactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      team_chats: {
        Row: {
          created_at: string
          created_by: string | null
          fixer_mode: string
          follow_replies: boolean
          followups_checked_at: string | null
          followups_scanned_seq: number
          id: string
          meeting_posts: boolean
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          fixer_mode?: string
          follow_replies?: boolean
          followups_checked_at?: string | null
          followups_scanned_seq?: number
          id?: string
          meeting_posts?: boolean
          name: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          fixer_mode?: string
          follow_replies?: boolean
          followups_checked_at?: string | null
          followups_scanned_seq?: number
          id?: string
          meeting_posts?: boolean
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_chats_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      time_entries: {
        Row: {
          approval_status: string
          approved_at: string | null
          approved_by: string | null
          break_minutes: number
          bt_shift_id: number | null
          clock_in: string
          clock_in_accuracy_meters: number | null
          clock_in_latitude: number | null
          clock_in_longitude: number | null
          clock_out: string | null
          clock_out_accuracy_meters: number | null
          clock_out_latitude: number | null
          clock_out_longitude: number | null
          cost_code: string | null
          created_at: string
          created_by: string | null
          device_info: Json | null
          hourly_rate: number | null
          id: string
          job_id: string
          labor_cost: number | null
          location_status: string | null
          notes: string | null
          overtime_hours: number
          overtime_rate: number | null
          qb_synced: boolean
          qb_time_activity_id: string | null
          regular_hours: number
          tags: string[]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          approval_status?: string
          approved_at?: string | null
          approved_by?: string | null
          break_minutes?: number
          bt_shift_id?: number | null
          clock_in: string
          clock_in_accuracy_meters?: number | null
          clock_in_latitude?: number | null
          clock_in_longitude?: number | null
          clock_out?: string | null
          clock_out_accuracy_meters?: number | null
          clock_out_latitude?: number | null
          clock_out_longitude?: number | null
          cost_code?: string | null
          created_at?: string
          created_by?: string | null
          device_info?: Json | null
          hourly_rate?: number | null
          id?: string
          job_id: string
          labor_cost?: number | null
          location_status?: string | null
          notes?: string | null
          overtime_hours?: number
          overtime_rate?: number | null
          qb_synced?: boolean
          qb_time_activity_id?: string | null
          regular_hours?: number
          tags?: string[]
          updated_at?: string
          user_id: string
        }
        Update: {
          approval_status?: string
          approved_at?: string | null
          approved_by?: string | null
          break_minutes?: number
          bt_shift_id?: number | null
          clock_in?: string
          clock_in_accuracy_meters?: number | null
          clock_in_latitude?: number | null
          clock_in_longitude?: number | null
          clock_out?: string | null
          clock_out_accuracy_meters?: number | null
          clock_out_latitude?: number | null
          clock_out_longitude?: number | null
          cost_code?: string | null
          created_at?: string
          created_by?: string | null
          device_info?: Json | null
          hourly_rate?: number | null
          id?: string
          job_id?: string
          labor_cost?: number | null
          location_status?: string | null
          notes?: string | null
          overtime_hours?: number
          overtime_rate?: number | null
          qb_synced?: boolean
          qb_time_activity_id?: string | null
          regular_hours?: number
          tags?: string[]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "time_entries_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "time_entries_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "time_entries_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "time_entries_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      user_permissions: {
        Row: {
          can_create: boolean
          can_delete: boolean
          can_edit: boolean
          can_export: boolean
          can_manage: boolean
          can_view: boolean
          created_at: string
          id: string
          module: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          can_create?: boolean
          can_delete?: boolean
          can_edit?: boolean
          can_export?: boolean
          can_manage?: boolean
          can_view?: boolean
          created_at?: string
          id?: string
          module: string
          updated_at?: string
          user_id: string
        }
        Update: {
          can_create?: boolean
          can_delete?: boolean
          can_edit?: boolean
          can_export?: boolean
          can_manage?: boolean
          can_view?: boolean
          created_at?: string
          id?: string
          module?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_permissions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      user_preferences: {
        Row: {
          jobs_filter: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          jobs_filter?: NonNullable<Json>
          updated_at?: string
          user_id: string
        }
        Update: {
          jobs_filter?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_preferences_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      user_sms_messages: {
        Row: {
          body: string
          created_at: string
          id: string
          msg_hash: string
          received_at: string
          sender: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          msg_hash: string
          received_at: string
          sender: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          msg_hash?: string
          received_at?: string
          sender?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_sms_messages_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      users: {
        Row: {
          avatar_url: string | null
          company_name: string | null
          created_at: string
          discord_thread_id: string | null
          email: string
          full_name: string | null
          hourly_rate: number | null
          id: string
          is_active: boolean
          last_sign_in_at: string | null
          overtime_rate: number | null
          phone: string | null
          qb_employee_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          company_name?: string | null
          created_at?: string
          discord_thread_id?: string | null
          email: string
          full_name?: string | null
          hourly_rate?: number | null
          id: string
          is_active?: boolean
          last_sign_in_at?: string | null
          overtime_rate?: number | null
          phone?: string | null
          qb_employee_id?: string | null
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          company_name?: string | null
          created_at?: string
          discord_thread_id?: string | null
          email?: string
          full_name?: string | null
          hourly_rate?: number | null
          id?: string
          is_active?: boolean
          last_sign_in_at?: string | null
          overtime_rate?: number | null
          phone?: string | null
          qb_employee_id?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      vendors: {
        Row: {
          address: string | null
          bt_vendor_id: string | null
          city: string | null
          contact_name: string | null
          created_at: string | null
          created_by: string | null
          email: string | null
          id: string
          insurance_expiry: string | null
          is_active: boolean | null
          license_number: string | null
          name: string
          notes: string | null
          phone: string | null
          state: string | null
          trade: string | null
          updated_at: string | null
          vendor_type: string | null
          zip: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          bt_vendor_id?: string | null
          city?: string | null
          contact_name?: string | null
          created_at?: string | null
          created_by?: string | null
          email?: string | null
          id?: string
          insurance_expiry?: string | null
          is_active?: boolean | null
          license_number?: string | null
          name: string
          notes?: string | null
          phone?: string | null
          state?: string | null
          trade?: string | null
          updated_at?: string | null
          vendor_type?: string | null
          zip?: string | null
        }
        Update: {
          address?: string | null
          bt_vendor_id?: string | null
          city?: string | null
          contact_name?: string | null
          created_at?: string | null
          created_by?: string | null
          email?: string | null
          id?: string
          insurance_expiry?: string | null
          is_active?: boolean | null
          license_number?: string | null
          name?: string
          notes?: string | null
          phone?: string | null
          state?: string | null
          trade?: string | null
          updated_at?: string | null
          vendor_type?: string | null
          zip?: string | null
        }
        Relationships: []
      }
      work_orders: {
        Row: {
          amount: number | null
          budget_line_id: string | null
          completion_date: string | null
          created_at: string | null
          created_by: string | null
          description: string | null
          id: string
          issued_date: string | null
          job_id: string
          notes: string | null
          scope_of_work: string | null
          start_date: string | null
          status: string
          title: string
          updated_at: string | null
          vendor_id: string | null
          wo_number: string
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          budget_line_id?: string | null
          completion_date?: string | null
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          id?: string
          issued_date?: string | null
          job_id: string
          notes?: string | null
          scope_of_work?: string | null
          start_date?: string | null
          status?: string
          title: string
          updated_at?: string | null
          vendor_id?: string | null
          wo_number: string
        }
        Update: {
          amount?: number | null
          budget_line_id?: string | null
          completion_date?: string | null
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          id?: string
          issued_date?: string | null
          job_id?: string
          notes?: string | null
          scope_of_work?: string | null
          start_date?: string | null
          status?: string
          title?: string
          updated_at?: string | null
          vendor_id?: string | null
          wo_number?: string
        }
        Relationships: [
          {
            foreignKeyName: "work_orders_budget_line_id_fkey"
            columns: ["budget_line_id"]
            isOneToOne: false
            referencedRelation: "budget_lines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_orders_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_orders_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      cost_code_history: {
        Row: {
          avg_markup_pct: number | null
          avg_quantity: number | null
          avg_unit_cost: number | null
          cost_code: string | null
          cost_type: string | null
          division_name: string | null
          division_num: string | null
          estimate_count: number | null
          line_count: number | null
          max_unit_cost: number | null
          median_unit_cost: number | null
          min_unit_cost: number | null
          sample_description: string | null
          uom: string | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      apply_estimate_proposals: {
        Args: { p_ids: string[]; p_user: string }
        Returns: Json
      }
      authorize_fixer_employee_delivery: {
        Args: { p_id: string; p_lease: string }
        Returns: Json
      }
      change_fixer_estimate_line: {
        Args: {
          p_explicit: boolean
          p_instruction_quote: string
          p_lease: string
          p_line: string
          p_operation: string
          p_operation_id: string
          p_patch: Json
          p_request: string
          p_revision: string
        }
        Returns: Json
      }
      check_qb_project_admin: { Args: { p_actor: string }; Returns: undefined }
      claim_fixer_employee_delivery: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      claim_fixer_employee_request: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      claim_fixer_privacy_notice: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      claim_fixer_request: { Args: Record<PropertyKey, never>; Returns: Json }
      claim_job_quickbooks_creation: {
        Args: {
          p_actor: string
          p_job_id: string
          p_name: string
          p_parent_id: string
          p_version: number
        }
        Returns: boolean
      }
      claim_qb_change: {
        Args: { p_actor: string; p_id: string }
        Returns: {
          action: string
          before: Json | null
          created_at: string
          decided_at: string | null
          decided_by: string | null
          decision_note: string | null
          entity: string
          error: string | null
          expires_at: string
          id: string
          job_id: string | null
          payload: NonNullable<Json>
          qb_entity_id: string | null
          reason: string | null
          requested_by: string | null
          requested_note: string | null
          result: Json | null
          result_qb_id: string | null
          status: string
          summary: string
          sync_token: string | null
        }
        SetofOptions: {
          from: "*"
          to: "qb_change_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      claim_team_chat_job: {
        Args: Record<PropertyKey, never>
        Returns: {
          chat_id: string
          created_at: string
          id: string
          lease: string | null
          lease_until: string | null
          mentioned: boolean
          message_id: string
          not_before: string
          status: string
        }[]
        SetofOptions: {
          from: "*"
          to: "team_chat_fixer_jobs"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      cost_catalog_divisions: {
        Args: Record<PropertyKey, never>
        Returns: {
          division_name: string
          division_num: string
          item_count: number
        }[]
      }
      decide_fixer_privacy_request: {
        Args: {
          p_approve: boolean
          p_from: string
          p_id: string
          p_sid: string
        }
        Returns: boolean
      }
      enqueue_fixer_employee_request: {
        Args: {
          p_conversation: string
          p_id: string
          p_message: string
          p_user: string
        }
        Returns: Json
      }
      enqueue_fixer_privacy_request: {
        Args: { p_id: string; p_message: string; p_user: string }
        Returns: Json
      }
      enqueue_fixer_draft: {
        Args: {
          p_estimate: string
          p_id: string
          p_message: string
          p_page: string
          p_user: string
        }
        Returns: Json
      }
      enqueue_fixer_request: {
        Args: {
          p_estimate: string
          p_id: string
          p_message: string
          p_user: string
        }
        Returns: Json
      }
      ensure_lead_conversion_job: {
        Args: { p_actor: string; p_lead_id: string; p_seed?: Json }
        Returns: Json
      }
      expire_fixer_requests: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      finish_fixer_employee_delivery: {
        Args: { p_id: string; p_lease: string; p_sid: string; p_state: string }
        Returns: boolean
      }
      finish_fixer_privacy_notice: {
        Args: { p_id: string; p_lease: string; p_sid: string }
        Returns: boolean
      }
      finish_team_chat_job: {
        Args: {
          p_id: string
          p_lease: string
          p_reply: string
          p_status: string
        }
        Returns: string
      }
      fixer_employee_allowed: {
        Args: { p_modules?: string[]; p_user: string }
        Returns: boolean
      }
      fixer_employee_approver: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      fixer_employee_disclosable: { Args: { p_id: string }; Returns: boolean }
      fixer_employee_phone: { Args: { raw: string }; Returns: string }
      fixer_employee_scoped_grant: {
        Args: { p_id: string; p_module: string }
        Returns: boolean
      }
      fixer_employee_unique_phone: { Args: { p_user: string }; Returns: string }
      fixer_line_revision: {
        Args: {
          l: Omit<
            Database["public"]["Tables"]["estimate_lines"]["Row"],
            Database["public"]["Tables"]["estimate_lines"]["ComputedFields"]
          >
        }
        Returns: string
      }
      fixer_valid_request: {
        Args: { p_lease: string; p_request: string }
        Returns: {
          created_at: string
          deadline: string
          error: string | null
          estimate_id: string
          finished_at: string | null
          id: string
          lease_token: string | null
          lease_until: string | null
          message: string
          progress: string
          result: string | null
          started_at: string | null
          status: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "fixer_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      hold_fixer_employee_request: {
        Args: { p_id: string }
        Returns: undefined
      }
      is_admin: { Args: { check_user_id: string }; Returns: boolean }
      list_fixer_employee_requests: { Args: { p_user: string }; Returns: Json }
      match_historical_estimates: {
        Args: { match_limit?: number; scope_text: string }
        Returns: {
          areas: string[]
          city: string
          client_name: string
          divisions: string[]
          file_name: string
          historical_estimate_id: string
          job_id: string
          job_name: string
          line_count: number
          score: number
          source_year: string
          total_cost: number
          total_price: number
          web_url: string
        }[]
      }
      read_fixer_employee_tool: {
        Args: { p_id: string; p_lease: string; p_params: Json; p_tool: string }
        Returns: Json
      }
      read_fixer_estimate_lines: {
        Args: { p_lease: string; p_request: string }
        Returns: Json
      }
      set_job_quickbooks_project: {
        Args: {
          p_actor: string
          p_graphql_id?: string
          p_job_id: string
          p_name: string
          p_parent_id: string
          p_project_id: string
          p_version: number
        }
        Returns: number
      }
      show_limit: { Args: Record<PropertyKey, never>; Returns: number }
      show_trgm: { Args: { "": string }; Returns: string[] }
      stage_fixer_lines: {
        Args: {
          p_hash: string
          p_lease: string
          p_lines: Json
          p_request: string
        }
        Returns: number
      }
      team_chat_overview: {
        Args: { p_user: string }
        Returns: {
          fixer_mode: string
          id: string
          last_at: string
          last_body: string
          last_has_photo: boolean
          last_is_fixer: boolean
          last_sender_id: string
          last_seq: number
          muted: boolean
          name: string
          unread: number
        }[]
      }
      update_fixer_employee_request: {
        Args: {
          p_action: string
          p_id: string
          p_lease: string
          p_text: string
        }
        Returns: boolean
      }
      update_fixer_request: {
        Args: {
          p_action: string
          p_id: string
          p_lease: string
          p_text: string
        }
        Returns: boolean
      }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
