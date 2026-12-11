-- =============================================================================
-- DentFlow — Fix handle_new_user trigger to respect role metadata
-- Run in Supabase SQL Editor
-- =============================================================================

-- Drop and recreate the trigger function to read role from user metadata.
-- When signUpAsPatient() is called it passes { role: 'patient' } in raw_user_meta_data.
-- Without this fix the trigger always inserts 'clinic_owner', causing a brief
-- mismatch that required a separate UPDATE call.

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
DROP FUNCTION IF EXISTS handle_new_user();

CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role TEXT;
BEGIN
  -- Read role from metadata, default to clinic_owner for dentist registrations
  v_role := COALESCE(
    NEW.raw_user_meta_data->>'role',
    'clinic_owner'
  );

  -- Validate — only allow known roles to prevent injection
  IF v_role NOT IN ('super_admin','clinic_owner','dentist','receptionist','staff','patient') THEN
    v_role := 'clinic_owner';
  END IF;

  INSERT INTO public.profiles (id, full_name, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    v_role
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
EXCEPTION
  WHEN OTHERS THEN
    RAISE WARNING 'handle_new_user: could not insert profile for %: %', NEW.id, SQLERRM;
    RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION handle_new_user();
