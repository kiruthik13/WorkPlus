-- Forward-only migration: allow least-privileged workpulse_runtime (NOBYPASSRLS) to resolve actor identity after JWT verification
-- without granting BYPASSRLS or direct unrestricted table reads.

CREATE OR REPLACE FUNCTION auth_lookup_profile(p_auth_user_id uuid, p_email text)
RETURNS TABLE (
  id uuid,
  auth_user_id uuid,
  organization_id uuid,
  email text,
  name text,
  role workpulse_role,
  manager_id uuid,
  is_active boolean,
  team_id uuid,
  managed_team_ids uuid[]
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    p.id,
    p.auth_user_id,
    p.organization_id,
    p.email,
    p.name,
    p.role,
    p.manager_id,
    p.is_active,
    (SELECT tm.team_id FROM team_memberships tm WHERE tm.employee_id = p.id AND tm.left_at IS NULL LIMIT 1) AS team_id,
    COALESCE(ARRAY(SELECT t.id FROM teams t WHERE t.organization_id = p.organization_id AND (t.manager_id = p.id OR t.lead_id = p.id)), '{}') AS managed_team_ids
  FROM profiles p
  WHERE p.auth_user_id = p_auth_user_id OR lower(p.email) = lower(p_email)
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION auth_lookup_profile(uuid, text) FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO workpulse_runtime;
GRANT EXECUTE ON FUNCTION auth_lookup_profile(uuid, text) TO workpulse_runtime;
GRANT workpulse_app TO workpulse_runtime;
