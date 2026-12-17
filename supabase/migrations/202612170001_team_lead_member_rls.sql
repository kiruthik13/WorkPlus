-- Forward-only migration: Allow Team Leads to provision Team Member accounts
-- into the specific team they lead (with strict role and manager_id constraints).

CREATE POLICY profiles_team_lead_insert_member ON profiles
  FOR INSERT
  WITH CHECK (
    organization_id = app_org_id()
    AND app_role() = 'team_lead'
    AND role = 'member'
    AND manager_id = app_profile_id()
    AND EXISTS (
      SELECT 1
      FROM teams t
      WHERE t.organization_id = app_org_id()
        AND t.lead_id = app_profile_id()
    )
  );

CREATE POLICY team_memberships_team_lead_insert ON team_memberships
  FOR INSERT
  WITH CHECK (
    organization_id = app_org_id()
    AND app_role() = 'team_lead'
    AND EXISTS (
      SELECT 1
      FROM teams t
      WHERE t.id = team_id
        AND t.organization_id = app_org_id()
        AND t.lead_id = app_profile_id()
    )
  );
