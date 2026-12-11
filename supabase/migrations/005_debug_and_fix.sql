-- =============================================================================
-- DentFlow — Debug & Manual Fix
-- Run each block separately in Supabase SQL Editor
-- =============================================================================

-- ── BLOCK 1: Diagnose — run this first ───────────────────────────────────────
-- Shows all profiles, clinics, and member links

SELECT 'profiles' as tbl, id::text, full_name as info, created_at FROM profiles ORDER BY created_at DESC LIMIT 5;
SELECT 'clinics' as tbl, id::text, name as info, created_at FROM clinics ORDER BY created_at DESC LIMIT 5;
SELECT 'clinic_members' as tbl, cm.id::text, (p.full_name || ' → ' || c.name) as info, cm.created_at
FROM clinic_members cm
JOIN profiles p ON p.id = cm.user_id
JOIN clinics c ON c.id = cm.clinic_id
ORDER BY cm.created_at DESC LIMIT 5;


-- ── BLOCK 2: Fix — ONLY run this if Block 1 shows a clinic but NO clinic_member ─
-- Replace 'YOUR-USER-ID' and 'YOUR-CLINIC-ID' with actual UUIDs from Block 1

/*
INSERT INTO clinic_members (clinic_id, user_id, role, is_active)
VALUES ('YOUR-CLINIC-ID', 'YOUR-USER-ID', 'clinic_owner', true)
ON CONFLICT (clinic_id, user_id) DO UPDATE SET is_active = true, role = 'clinic_owner';
*/


-- ── BLOCK 3: Fix — if NO clinic exists at all, create one manually ────────────
-- Replace 'YOUR-USER-ID' with your profile id from Block 1

/*
DO $$
DECLARE
  v_clinic_id UUID;
  v_plan_id   UUID;
BEGIN
  -- Create clinic
  INSERT INTO clinics (owner_id, name, slug, city, state, is_active)
  VALUES ('YOUR-USER-ID', 'My Dental Clinic', 'my-dental-clinic-' || substring(gen_random_uuid()::text, 1, 6), 'Faridabad', 'Haryana', true)
  RETURNING id INTO v_clinic_id;

  -- Link as owner
  INSERT INTO clinic_members (clinic_id, user_id, role, is_active)
  VALUES (v_clinic_id, 'YOUR-USER-ID', 'clinic_owner', true);

  -- Start trial
  SELECT id INTO v_plan_id FROM subscription_plans WHERE slug = 'starter' LIMIT 1;
  INSERT INTO subscriptions (clinic_id, plan_id, status, trial_ends_at)
  VALUES (v_clinic_id, v_plan_id, 'trial', now() + interval '14 days');

  -- Create website settings
  INSERT INTO clinic_website_settings (clinic_id, is_published)
  VALUES (v_clinic_id, false);

  RAISE NOTICE 'Created clinic %', v_clinic_id;
END $$;
*/
