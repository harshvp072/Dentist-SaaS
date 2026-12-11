DO $$
DECLARE
  v_clinic_id UUID;
  v_plan_id   UUID;
BEGIN
  INSERT INTO clinics (owner_id, name, slug, city, state, is_active)
  VALUES (
    'd9c8e9e4-071e-4924-92c8-a69279fabdc5',
    'Harsh Dental Clinic',
    'harsh-dental-clinic-' || substring(gen_random_uuid()::text, 1, 6),
    'Faridabad',
    'Haryana',
    true
  )
  RETURNING id INTO v_clinic_id;

  INSERT INTO clinic_members (clinic_id, user_id, role, is_active)
  VALUES (v_clinic_id, 'd9c8e9e4-071e-4924-92c8-a69279fabdc5', 'clinic_owner', true);

  SELECT id INTO v_plan_id FROM subscription_plans WHERE slug = 'starter' LIMIT 1;
  INSERT INTO subscriptions (clinic_id, plan_id, status, trial_ends_at)
  VALUES (v_clinic_id, v_plan_id, 'trial', now() + interval '14 days');

  INSERT INTO clinic_website_settings (clinic_id, is_published)
  VALUES (v_clinic_id, false);

  RAISE NOTICE 'Done. Clinic ID = %', v_clinic_id;
END $$;
