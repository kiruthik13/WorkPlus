-- Forward-only migration: Allow Team Leads to view active/paused work timer sessions
-- for employees in their own led team or direct reports (read-only SELECT).

CREATE POLICY work_sessions_team_lead_select ON work_sessions
  FOR SELECT
  USING (
    organization_id = app_org_id()
    AND app_role() = 'team_lead'
    AND (
      employee_id IN (
        SELECT tm.employee_id FROM team_memberships tm
        WHERE tm.team_id = app_active_team_id() AND tm.left_at IS NULL
      )
      OR employee_id IN (
        SELECT p.id FROM profiles p
        WHERE p.organization_id = app_org_id() AND p.manager_id = app_profile_id()
      )
    )
  );
