-- =============================================================================
-- DentFlow — Fix signup trigger (database error saving new user)
-- Paste into Supabase SQL Editor and click Run
-- =============================================================================

-- Drop the old trigger and function first
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
DROP FUNCTION IF EXISTS handle_new_user();

-- Recreate with:
--   SECURITY DEFINER  → runs as postgres, bypasses RLS on profiles
--   SET search_path   → prevents search_path injection
--   Exception handler → prevents the entire signup from failing
--                       if the profile row already exists
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    'clinic_owner'
  )
  ON CONFLICT (id) DO NOTHING;   -- safe if trigger fires twice

  RETURN NEW;
EXCEPTION
  WHEN OTHERS THEN
    -- Log but never block the signup
    RAISE WARNING 'handle_new_user: could not insert profile for %: %', NEW.id, SQLERRM;
    RETURN NEW;
END;
$$;

-- Re-attach the trigger
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION handle_new_user();
