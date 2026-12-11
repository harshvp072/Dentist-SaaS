-- =============================================================================
-- DentFlow — Patient Portal: add patient role + link patients to auth users
-- Run in Supabase SQL Editor
-- =============================================================================

-- 1. Add 'patient' as a valid role value in profiles
--    (The column is TEXT with a CHECK constraint, so we update the constraint)
ALTER TABLE profiles DROP CONSTRAINT IF EXISTS profiles_role_check;
ALTER TABLE profiles ADD CONSTRAINT profiles_role_check
  CHECK (role IN ('super_admin','clinic_owner','dentist','receptionist','staff','patient'));

-- 2. Add user_id column to patients so a patient can log in
ALTER TABLE patients ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_patients_user_id ON patients(user_id);

-- 3. RLS: allow a patient to read their own record
CREATE POLICY IF NOT EXISTS "patients_self_read"
  ON patients FOR SELECT
  USING (user_id = auth.uid() OR clinic_id IN (SELECT get_user_clinic_ids()));

-- 4. RLS: allow a patient to read their own appointments
CREATE POLICY IF NOT EXISTS "appts_patient_self"
  ON appointments FOR SELECT
  USING (
    patient_id IN (SELECT id FROM patients WHERE user_id = auth.uid())
    OR clinic_id IN (SELECT get_user_clinic_ids())
  );

-- 5. RLS: allow a patient to read their own invoices
CREATE POLICY IF NOT EXISTS "invoices_patient_self"
  ON invoices FOR SELECT
  USING (
    patient_id IN (SELECT id FROM patients WHERE user_id = auth.uid())
    OR clinic_id IN (SELECT get_user_clinic_ids())
  );

-- 6. RLS: allow a patient to INSERT an appointment for themselves
CREATE POLICY IF NOT EXISTS "appts_patient_insert"
  ON appointments FOR INSERT
  WITH CHECK (
    patient_id IN (SELECT id FROM patients WHERE user_id = auth.uid())
    OR clinic_id IN (SELECT get_user_clinic_ids())
  );

-- 7. Grant patient role the same table permissions as authenticated
--    (the existing GRANT to 'authenticated' already covers this since
--     Supabase auth users always have the 'authenticated' role in Postgres)
-- No extra GRANT needed — RLS policies above handle row-level scoping.
