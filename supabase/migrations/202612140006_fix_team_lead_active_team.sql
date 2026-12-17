-- Forward-only migration: resolve active team for both Team Members (team_memberships) and Team Leads (teams.lead_id)

CREATE OR REPLACE FUNCTION app_active_team_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT team_id FROM team_memberships WHERE employee_id = app_profile_id() AND left_at IS NULL LIMIT 1),
    (SELECT id FROM teams WHERE lead_id = app_profile_id() LIMIT 1)
  );
$$;

REVOKE ALL ON FUNCTION app_active_team_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app_active_team_id() TO workpulse_app;
