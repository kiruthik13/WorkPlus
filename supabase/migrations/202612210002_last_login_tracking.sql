-- Track last login timestamp per employee profile.
ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS last_login_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_profiles_org_last_login
  ON profiles (organization_id, last_login_at DESC NULLS LAST);

-- Narrow SECURITY DEFINER helper so login can safely stamp last_login_at
-- without relaxing profiles UPDATE RLS policies for regular employees.
CREATE OR REPLACE FUNCTION public.record_profile_login(
  p_org_id uuid,
  p_profile_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE profiles
  SET last_login_at = now()
  WHERE id = p_profile_id
    AND organization_id = p_org_id;
END;
$$;

REVOKE ALL ON FUNCTION public.record_profile_login(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_profile_login(uuid, uuid) TO workpulse_app;
