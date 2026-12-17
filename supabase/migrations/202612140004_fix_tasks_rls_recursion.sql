-- Forward-only migration: break RLS recursion between tasks and child tables (task_collaborators, etc.)

CREATE OR REPLACE FUNCTION app_is_task_in_org(target_task_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM tasks t
    WHERE t.id = target_task_id AND t.organization_id = app_org_id()
  );
$$;

REVOKE ALL ON FUNCTION app_is_task_in_org(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app_is_task_in_org(uuid) TO workpulse_app;

DROP POLICY IF EXISTS task_collaborators_org ON task_collaborators;
CREATE POLICY task_collaborators_org ON task_collaborators
  FOR ALL USING (app_is_task_in_org(task_id));

DROP POLICY IF EXISTS task_dependencies_org ON task_dependencies;
CREATE POLICY task_dependencies_org ON task_dependencies
  FOR ALL USING (app_is_task_in_org(task_id));

DROP POLICY IF EXISTS task_checklists_org ON task_checklists;
CREATE POLICY task_checklists_org ON task_checklists
  FOR ALL USING (app_is_task_in_org(task_id));

DROP POLICY IF EXISTS task_tags_org ON task_tags;
CREATE POLICY task_tags_org ON task_tags
  FOR ALL USING (app_is_task_in_org(task_id));
