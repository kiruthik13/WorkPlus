-- WorkPulse Phase 4: Row Level Security, Least-Privileged Role & Performance Indexes

-- ============================================================================
-- 1. PERFORMANCE & FOREIGN KEY INDEXES
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_profiles_org_role ON profiles (organization_id, role);
CREATE INDEX IF NOT EXISTS idx_profiles_manager ON profiles (manager_id);
CREATE INDEX IF NOT EXISTS idx_teams_org_manager ON teams (organization_id, manager_id);
CREATE INDEX IF NOT EXISTS idx_teams_lead ON teams (lead_id);
CREATE INDEX IF NOT EXISTS idx_team_memberships_team_active ON team_memberships (team_id) WHERE left_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_projects_org_status ON projects (organization_id, status);
CREATE INDEX IF NOT EXISTS idx_tasks_org_status ON tasks (organization_id, status) WHERE is_archived = false;
CREATE INDEX IF NOT EXISTS idx_tasks_assignee ON tasks (assignee_id, status) WHERE is_archived = false;
CREATE INDEX IF NOT EXISTS idx_tasks_owner ON tasks (owner_id);
CREATE INDEX IF NOT EXISTS idx_tasks_team ON tasks (team_id, status);
CREATE INDEX IF NOT EXISTS idx_tasks_project ON tasks (project_id);
CREATE INDEX IF NOT EXISTS idx_tasks_parent ON tasks (parent_task_id);
CREATE INDEX IF NOT EXISTS idx_tasks_due_date ON tasks (organization_id, due_date) WHERE is_archived = false;
CREATE INDEX IF NOT EXISTS idx_work_logs_task ON work_logs (task_id);
CREATE INDEX IF NOT EXISTS idx_work_logs_employee ON work_logs (employee_id, logged_at);
CREATE INDEX IF NOT EXISTS idx_task_comments_task ON task_comments (task_id, created_at);
CREATE INDEX IF NOT EXISTS idx_task_status_history_task ON task_status_history (task_id, created_at);
CREATE INDEX IF NOT EXISTS idx_task_reviews_task ON task_reviews (task_id, reviewed_at);
CREATE INDEX IF NOT EXISTS idx_notifications_recipient_unread ON notifications (recipient_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_org_created ON audit_logs (organization_id, created_at DESC);

-- ============================================================================
-- 2. TRANSACTION-SCOPED RLS CONTEXT HELPERS
-- ============================================================================
CREATE OR REPLACE FUNCTION app_org_id() RETURNS uuid
LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT NULLIF(current_setting('app.current_org_id', true), '')::uuid;
$$;

CREATE OR REPLACE FUNCTION app_profile_id() RETURNS uuid
LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT NULLIF(current_setting('app.current_profile_id', true), '')::uuid;
$$;

CREATE OR REPLACE FUNCTION app_role() RETURNS text
LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT NULLIF(current_setting('app.current_role', true), '');
$$;

CREATE OR REPLACE FUNCTION app_is_management() RETURNS boolean
LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT app_role() IN ('cto', 'manager');
$$;

-- SECURITY DEFINER avoids infinite RLS recursion when team_memberships / profiles / teams policies check active team
CREATE OR REPLACE FUNCTION app_active_team_id() RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT team_id FROM team_memberships
  WHERE employee_id = app_profile_id() AND left_at IS NULL
  LIMIT 1;
$$;

-- ============================================================================
-- 3. LEAST-PRIVILEGED APPLICATION ROLE
-- ============================================================================
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'workpulse_app') THEN
    CREATE ROLE workpulse_app NOLOGIN;
  END IF;
END $$;

-- Block direct public PostgREST Data API access; all access is mediated by NestJS via workpulse_app
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC;

GRANT USAGE ON SCHEMA public TO workpulse_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO workpulse_app;
GRANT EXECUTE ON FUNCTION app_org_id(), app_profile_id(), app_role(), app_is_management(), app_active_team_id(), next_task_code(uuid) TO workpulse_app;

-- ============================================================================
-- 4. ENABLE & FORCE ROW LEVEL SECURITY
-- ============================================================================
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE organizations FORCE ROW LEVEL SECURITY;
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE profiles FORCE ROW LEVEL SECURITY;
ALTER TABLE teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE teams FORCE ROW LEVEL SECURITY;
ALTER TABLE team_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE team_memberships FORCE ROW LEVEL SECURITY;
ALTER TABLE team_transfer_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE team_transfer_history FORCE ROW LEVEL SECURITY;
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE projects FORCE ROW LEVEL SECURITY;
ALTER TABLE milestones ENABLE ROW LEVEL SECURITY;
ALTER TABLE milestones FORCE ROW LEVEL SECURITY;
ALTER TABLE tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE tasks FORCE ROW LEVEL SECURITY;
ALTER TABLE work_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE work_sessions FORCE ROW LEVEL SECURITY;
ALTER TABLE work_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE work_logs FORCE ROW LEVEL SECURITY;
ALTER TABLE task_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE task_comments FORCE ROW LEVEL SECURITY;
ALTER TABLE task_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE task_attachments FORCE ROW LEVEL SECURITY;
ALTER TABLE task_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE task_status_history FORCE ROW LEVEL SECURITY;
ALTER TABLE task_assignment_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE task_assignment_history FORCE ROW LEVEL SECURITY;
ALTER TABLE task_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE task_reviews FORCE ROW LEVEL SECURITY;
ALTER TABLE strategic_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE strategic_approvals FORCE ROW LEVEL SECURITY;
ALTER TABLE weekly_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE weekly_reports FORCE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications FORCE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs FORCE ROW LEVEL SECURITY;
ALTER TABLE idempotency_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE idempotency_keys FORCE ROW LEVEL SECURITY;

-- Organizations: visible only to current org context
CREATE POLICY org_isolation ON organizations
  FOR ALL USING (id = app_org_id());

-- Profiles: org-scoped; members/leads only see self, their team, or their manager/CTO
CREATE POLICY profiles_org_isolation ON profiles
  FOR SELECT USING (
    organization_id = app_org_id()
    AND (
      app_is_management()
      OR id = app_profile_id()
      OR role IN ('cto', 'manager')
      OR id IN (SELECT employee_id FROM team_memberships WHERE team_id = app_active_team_id() AND left_at IS NULL)
      OR id IN (SELECT lead_id FROM teams WHERE id = app_active_team_id())
    )
  );

CREATE POLICY profiles_org_write ON profiles
  FOR ALL USING (organization_id = app_org_id() AND (app_is_management() OR id = app_profile_id()));

-- Teams: org-scoped; team_lead/member only see their own team
CREATE POLICY teams_isolation ON teams
  FOR SELECT USING (
    organization_id = app_org_id()
    AND (app_is_management() OR id = app_active_team_id() OR lead_id = app_profile_id())
  );

CREATE POLICY teams_write ON teams
  FOR ALL USING (organization_id = app_org_id() AND app_is_management());

CREATE POLICY team_memberships_isolation ON team_memberships
  FOR ALL USING (
    organization_id = app_org_id()
    AND (app_is_management() OR team_id = app_active_team_id() OR employee_id = app_profile_id())
  );

CREATE POLICY team_transfer_isolation ON team_transfer_history
  FOR ALL USING (organization_id = app_org_id() AND (app_is_management() OR employee_id = app_profile_id()));

CREATE POLICY projects_isolation ON projects
  FOR ALL USING (organization_id = app_org_id());

CREATE POLICY milestones_isolation ON milestones
  FOR ALL USING (organization_id = app_org_id());

-- Tasks: strict org + team/visibility isolation
CREATE POLICY tasks_select_isolation ON tasks
  FOR SELECT USING (
    organization_id = app_org_id()
    AND (
      app_is_management()
      OR assignee_id = app_profile_id()
      OR owner_id = app_profile_id()
      OR created_by = app_profile_id()
      OR visibility = 'company'
      OR (team_id IS NOT NULL AND team_id = app_active_team_id() AND visibility <> 'private')
      OR EXISTS (SELECT 1 FROM task_collaborators tc WHERE tc.task_id = tasks.id AND tc.employee_id = app_profile_id())
    )
  );

CREATE POLICY tasks_write_isolation ON tasks
  FOR ALL USING (
    organization_id = app_org_id()
    AND (
      app_is_management()
      OR assignee_id = app_profile_id()
      OR owner_id = app_profile_id()
      OR created_by = app_profile_id()
      OR (app_role() = 'team_lead' AND team_id = app_active_team_id())
    )
  );

-- Task execution & history follow task org scope
CREATE POLICY work_sessions_isolation ON work_sessions
  FOR ALL USING (organization_id = app_org_id() AND (app_is_management() OR employee_id = app_profile_id()));

CREATE POLICY work_logs_isolation ON work_logs
  FOR ALL USING (organization_id = app_org_id());

CREATE POLICY task_comments_isolation ON task_comments
  FOR ALL USING (organization_id = app_org_id());

CREATE POLICY task_attachments_isolation ON task_attachments
  FOR ALL USING (organization_id = app_org_id());

CREATE POLICY task_status_history_isolation ON task_status_history
  FOR ALL USING (organization_id = app_org_id());

CREATE POLICY task_assignment_history_isolation ON task_assignment_history
  FOR ALL USING (organization_id = app_org_id());

CREATE POLICY task_reviews_isolation ON task_reviews
  FOR ALL USING (organization_id = app_org_id());

CREATE POLICY strategic_approvals_isolation ON strategic_approvals
  FOR ALL USING (organization_id = app_org_id());

CREATE POLICY weekly_reports_isolation ON weekly_reports
  FOR ALL USING (organization_id = app_org_id() AND (app_is_management() OR employee_id = app_profile_id()));

-- Notifications: strict recipient-only visibility
CREATE POLICY notifications_recipient_only ON notifications
  FOR ALL USING (organization_id = app_org_id() AND recipient_id = app_profile_id());

CREATE POLICY audit_logs_org_isolation ON audit_logs
  FOR ALL USING (organization_id = app_org_id());

CREATE POLICY idempotency_keys_actor_isolation ON idempotency_keys
  FOR ALL USING (organization_id = app_org_id() AND actor_id = app_profile_id());

-- Enable & force RLS on remaining child/join tables
ALTER TABLE employee_skills ENABLE ROW LEVEL SECURITY;
ALTER TABLE employee_skills FORCE ROW LEVEL SECURITY;
CREATE POLICY employee_skills_org ON employee_skills FOR ALL USING (organization_id = app_org_id());

ALTER TABLE leave_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE leave_records FORCE ROW LEVEL SECURITY;
CREATE POLICY leave_records_org ON leave_records FOR ALL USING (organization_id = app_org_id() AND (app_is_management() OR employee_id = app_profile_id()));

ALTER TABLE project_teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE project_teams FORCE ROW LEVEL SECURITY;
CREATE POLICY project_teams_org ON project_teams FOR ALL USING (
  EXISTS (SELECT 1 FROM projects p WHERE p.id = project_teams.project_id AND p.organization_id = app_org_id())
);

ALTER TABLE task_collaborators ENABLE ROW LEVEL SECURITY;
ALTER TABLE task_collaborators FORCE ROW LEVEL SECURITY;
CREATE POLICY task_collaborators_org ON task_collaborators FOR ALL USING (
  EXISTS (SELECT 1 FROM tasks t WHERE t.id = task_collaborators.task_id AND t.organization_id = app_org_id())
);

ALTER TABLE task_dependencies ENABLE ROW LEVEL SECURITY;
ALTER TABLE task_dependencies FORCE ROW LEVEL SECURITY;
CREATE POLICY task_dependencies_org ON task_dependencies FOR ALL USING (
  EXISTS (SELECT 1 FROM tasks t WHERE t.id = task_dependencies.task_id AND t.organization_id = app_org_id())
);

ALTER TABLE task_checklists ENABLE ROW LEVEL SECURITY;
ALTER TABLE task_checklists FORCE ROW LEVEL SECURITY;
CREATE POLICY task_checklists_org ON task_checklists FOR ALL USING (
  EXISTS (SELECT 1 FROM tasks t WHERE t.id = task_checklists.task_id AND t.organization_id = app_org_id())
);

ALTER TABLE task_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE task_tags FORCE ROW LEVEL SECURITY;
CREATE POLICY task_tags_org ON task_tags FOR ALL USING (
  EXISTS (SELECT 1 FROM tasks t WHERE t.id = task_tags.task_id AND t.organization_id = app_org_id())
);
