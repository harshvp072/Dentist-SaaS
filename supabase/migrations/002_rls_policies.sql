-- =============================================================================
-- DentFlow — Row Level Security Policies
-- Run AFTER 001_initial_schema.sql
-- =============================================================================

-- Helper: returns clinic_ids the current user is a member of
CREATE OR REPLACE FUNCTION get_user_clinic_ids()
RETURNS SETOF UUID AS $$
  SELECT clinic_id FROM clinic_members
  WHERE user_id = auth.uid() AND is_active = true
$$ LANGUAGE SQL SECURITY DEFINER STABLE;

-- Helper: returns true if current user is super_admin
CREATE OR REPLACE FUNCTION is_super_admin()
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'super_admin'
  )
$$ LANGUAGE SQL SECURITY DEFINER STABLE;

-- =============================================================================
-- PROFILES
-- =============================================================================
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "profiles_own_read"   ON profiles FOR SELECT USING (id = auth.uid() OR is_super_admin());
CREATE POLICY "profiles_own_update" ON profiles FOR UPDATE USING (id = auth.uid());

-- =============================================================================
-- CLINICS
-- =============================================================================
ALTER TABLE clinics ENABLE ROW LEVEL SECURITY;

CREATE POLICY "clinics_member_read"   ON clinics FOR SELECT
  USING (id IN (SELECT get_user_clinic_ids()) OR is_super_admin());
CREATE POLICY "clinics_owner_insert"  ON clinics FOR INSERT
  WITH CHECK (owner_id = auth.uid());
CREATE POLICY "clinics_owner_update"  ON clinics FOR UPDATE
  USING (owner_id = auth.uid() OR is_super_admin());

-- =============================================================================
-- CLINIC_MEMBERS
-- =============================================================================
ALTER TABLE clinic_members ENABLE ROW LEVEL SECURITY;

CREATE POLICY "cm_member_read"   ON clinic_members FOR SELECT
  USING (clinic_id IN (SELECT get_user_clinic_ids()) OR is_super_admin());
CREATE POLICY "cm_owner_manage"  ON clinic_members FOR ALL
  USING (
    clinic_id IN (
      SELECT clinic_id FROM clinic_members
      WHERE user_id = auth.uid() AND role = 'clinic_owner' AND is_active = true
    ) OR is_super_admin()
  );

-- =============================================================================
-- SUBSCRIPTION PLANS (public read)
-- =============================================================================
ALTER TABLE subscription_plans ENABLE ROW LEVEL SECURITY;
CREATE POLICY "plans_public_read" ON subscription_plans FOR SELECT USING (is_active = true);
CREATE POLICY "plans_admin_all"   ON subscription_plans FOR ALL USING (is_super_admin());

-- =============================================================================
-- SUBSCRIPTIONS
-- =============================================================================
ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "subs_member_read"  ON subscriptions FOR SELECT
  USING (clinic_id IN (SELECT get_user_clinic_ids()) OR is_super_admin());
CREATE POLICY "subs_owner_manage" ON subscriptions FOR ALL
  USING (
    clinic_id IN (
      SELECT clinic_id FROM clinic_members
      WHERE user_id = auth.uid() AND role = 'clinic_owner' AND is_active = true
    ) OR is_super_admin()
  );

-- =============================================================================
-- PATIENTS
-- =============================================================================
ALTER TABLE patients ENABLE ROW LEVEL SECURITY;

CREATE POLICY "patients_clinic_all"  ON patients FOR ALL
  USING (clinic_id IN (SELECT get_user_clinic_ids()));

-- =============================================================================
-- APPOINTMENTS
-- =============================================================================
ALTER TABLE appointments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "appts_clinic_all"  ON appointments FOR ALL
  USING (clinic_id IN (SELECT get_user_clinic_ids()));

-- =============================================================================
-- TREATMENTS
-- =============================================================================
ALTER TABLE treatments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "treatments_clinic_all"  ON treatments FOR ALL
  USING (clinic_id IN (SELECT get_user_clinic_ids()));

-- =============================================================================
-- INVOICES
-- =============================================================================
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;

CREATE POLICY "invoices_clinic_all"  ON invoices FOR ALL
  USING (clinic_id IN (SELECT get_user_clinic_ids()));

-- =============================================================================
-- INVOICE ITEMS
-- =============================================================================
ALTER TABLE invoice_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "inv_items_clinic_all"  ON invoice_items FOR ALL
  USING (clinic_id IN (SELECT get_user_clinic_ids()));

-- =============================================================================
-- PAYMENTS
-- =============================================================================
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "payments_clinic_all"  ON payments FOR ALL
  USING (clinic_id IN (SELECT get_user_clinic_ids()));

-- =============================================================================
-- PRESCRIPTIONS
-- =============================================================================
ALTER TABLE prescriptions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "rx_clinic_all"  ON prescriptions FOR ALL
  USING (clinic_id IN (SELECT get_user_clinic_ids()));

-- =============================================================================
-- PRESCRIPTION ITEMS
-- =============================================================================
ALTER TABLE prescription_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "rx_items_clinic_all"  ON prescription_items FOR ALL
  USING (clinic_id IN (SELECT get_user_clinic_ids()));

-- =============================================================================
-- EXPENSES
-- =============================================================================
ALTER TABLE expenses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "expenses_clinic_all"  ON expenses FOR ALL
  USING (clinic_id IN (SELECT get_user_clinic_ids()));

-- =============================================================================
-- INVENTORY
-- =============================================================================
ALTER TABLE inventory_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "inv_clinic_all"  ON inventory_items FOR ALL
  USING (clinic_id IN (SELECT get_user_clinic_ids()));

-- =============================================================================
-- FOLLOW-UP REMINDERS
-- =============================================================================
ALTER TABLE follow_up_reminders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "reminders_clinic_all"  ON follow_up_reminders FOR ALL
  USING (clinic_id IN (SELECT get_user_clinic_ids()));

-- =============================================================================
-- SUPPORT TICKETS
-- =============================================================================
ALTER TABLE support_tickets ENABLE ROW LEVEL SECURITY;

CREATE POLICY "tickets_clinic_read"  ON support_tickets FOR SELECT
  USING (clinic_id IN (SELECT get_user_clinic_ids()) OR is_super_admin());
CREATE POLICY "tickets_clinic_insert" ON support_tickets FOR INSERT
  WITH CHECK (clinic_id IN (SELECT get_user_clinic_ids()));
CREATE POLICY "tickets_admin_update"  ON support_tickets FOR UPDATE
  USING (is_super_admin() OR clinic_id IN (SELECT get_user_clinic_ids()));

-- =============================================================================
-- AUDIT LOGS (insert only by application, read by owners + admins)
-- =============================================================================
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "audit_read"   ON audit_logs FOR SELECT
  USING (clinic_id IN (SELECT get_user_clinic_ids()) OR is_super_admin());
CREATE POLICY "audit_insert" ON audit_logs FOR INSERT
  WITH CHECK (true);  -- Server-side only; Edge Functions use service role

-- =============================================================================
-- CLINIC WEBSITE SETTINGS
-- =============================================================================
ALTER TABLE clinic_website_settings ENABLE ROW LEVEL SECURITY;

-- Public can read published pages
CREATE POLICY "website_public_read"  ON clinic_website_settings FOR SELECT
  USING (is_published = true OR clinic_id IN (SELECT get_user_clinic_ids()) OR is_super_admin());
CREATE POLICY "website_owner_manage" ON clinic_website_settings FOR ALL
  USING (clinic_id IN (SELECT get_user_clinic_ids()));
