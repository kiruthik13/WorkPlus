-- Forward-only migration: Allow Team Leads to SELECT their direct reports
-- (required for INSERT ... RETURNING id before team_memberships row is created).

CREATE POLICY profiles_team_lead_select_reports ON profiles
  FOR SELECT
  USING (
    organization_id = app_org_id()
    AND app_role() = 'team_lead'
    AND manager_id = app_profile_id()
  );
