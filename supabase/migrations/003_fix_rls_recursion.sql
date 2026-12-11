-- =============================================================================
-- DentFlow — Fix RLS Infinite Recursion on clinic_members
-- Paste this entire block into Supabase SQL Editor and click Run
-- =============================================================================

-- ----------------------------------------------------------------
-- STEP 1: Drop only the two recursive policies that caused the
--         infinite loop. All other policies stay untouched.
-- ----------------------------------------------------------------
DROP POLICY IF EXISTS "cm_member_read"  ON clinic_members;
DROP POLICY IF EXISTS "cm_owner_manage" ON clinic_members;
DROP POLICY IF EXISTS "subs_owner_manage" ON subscriptions;

-- ----------------------------------------------------------------
-- STEP 2: Replace the helper function IN-PLACE (no DROP needed).
--         SECURITY DEFINER + SET search_path means it executes as
--         the postgres superuser and bypasses RLS on clinic_members,
--         breaking the recursive cycle.
-- ----------------------------------------------------------------
CREATE OR REPLACE FUNCTION get_user_clinic_ids()
RETURNS SETOF UUID
LANGUAGE SQL
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT clinic_id
  FROM   clinic_members
  WHERE  user_id  = auth.uid()
    AND  is_active = true;
$$;

-- ----------------------------------------------------------------
-- STEP 3: Recreate clinic_members policies without recursion.
--         Ownership is determined from the clinics table
--         (clinics.owner_id = auth.uid()), never from
--         clinic_members itself.
-- ----------------------------------------------------------------

-- A user can always see their own membership row
CREATE POLICY "cm_self_read"
  ON clinic_members FOR SELECT
  USING (user_id = auth.uid() OR is_super_admin());

-- An owner can see ALL member rows for their clinic
CREATE POLICY "cm_owner_read_all"
  ON clinic_members FOR SELECT
  USING (
    clinic_id IN (SELECT id FROM clinics WHERE owner_id = auth.uid())
    OR is_super_admin()
  );

-- An owner can add members to their clinic
CREATE POLICY "cm_owner_insert"
  ON clinic_members FOR INSERT
  WITH CHECK (
    clinic_id IN (SELECT id FROM clinics WHERE owner_id = auth.uid())
  );

-- An owner can update member rows in their clinic
CREATE POLICY "cm_owner_update"
  ON clinic_members FOR UPDATE
  USING (
    clinic_id IN (SELECT id FROM clinics WHERE owner_id = auth.uid())
    OR is_super_admin()
  );

-- An owner can remove members from their clinic
CREATE POLICY "cm_owner_delete"
  ON clinic_members FOR DELETE
  USING (
    clinic_id IN (SELECT id FROM clinics WHERE owner_id = auth.uid())
    OR is_super_admin()
  );

-- ----------------------------------------------------------------
-- STEP 4: Recreate the subscriptions owner policy using
--         clinics.owner_id (same recursion fix).
-- ----------------------------------------------------------------
CREATE POLICY "subs_owner_manage"
  ON subscriptions FOR ALL
  USING (
    clinic_id IN (SELECT id FROM clinics WHERE owner_id = auth.uid())
    OR is_super_admin()
  );
