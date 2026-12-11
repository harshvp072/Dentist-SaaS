-- =============================================================================
-- DentFlow — Grant table permissions to anon and authenticated roles
-- RLS policies alone are not enough — PostgreSQL also needs GRANT permissions
-- Run this in Supabase SQL Editor
-- =============================================================================

-- Grant to authenticated role (logged-in users)
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  profiles,
  clinics,
  clinic_members,
  subscription_plans,
  subscriptions,
  patients,
  appointments,
  treatments,
  invoices,
  invoice_items,
  payments,
  prescriptions,
  prescription_items,
  expenses,
  inventory_items,
  follow_up_reminders,
  support_tickets,
  audit_logs,
  clinic_website_settings
TO authenticated;

-- Grant SELECT on subscription_plans to anon (public pricing page)
GRANT SELECT ON TABLE subscription_plans TO anon;

-- Grant usage on sequences (needed for any inserts)
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO authenticated;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO anon;
