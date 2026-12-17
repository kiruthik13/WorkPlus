-- Forward-only migration: enforce task-level visibility isolation on task child tables
-- (attachments, comments, work_logs, reviews, status_history, assignment_history)

DROP POLICY IF EXISTS task_attachments_isolation ON task_attachments;
CREATE POLICY task_attachments_isolation ON task_attachments
  FOR ALL USING (
    organization_id = app_org_id()
    AND EXISTS (SELECT 1 FROM tasks t WHERE t.id = task_attachments.task_id)
  );

DROP POLICY IF EXISTS task_comments_isolation ON task_comments;
CREATE POLICY task_comments_isolation ON task_comments
  FOR ALL USING (
    organization_id = app_org_id()
    AND EXISTS (SELECT 1 FROM tasks t WHERE t.id = task_comments.task_id)
  );

DROP POLICY IF EXISTS work_logs_isolation ON work_logs;
CREATE POLICY work_logs_isolation ON work_logs
  FOR ALL USING (
    organization_id = app_org_id()
    AND EXISTS (SELECT 1 FROM tasks t WHERE t.id = work_logs.task_id)
  );

DROP POLICY IF EXISTS task_reviews_isolation ON task_reviews;
CREATE POLICY task_reviews_isolation ON task_reviews
  FOR ALL USING (
    organization_id = app_org_id()
    AND EXISTS (SELECT 1 FROM tasks t WHERE t.id = task_reviews.task_id)
  );

DROP POLICY IF EXISTS task_status_history_isolation ON task_status_history;
CREATE POLICY task_status_history_isolation ON task_status_history
  FOR ALL USING (
    organization_id = app_org_id()
    AND EXISTS (SELECT 1 FROM tasks t WHERE t.id = task_status_history.task_id)
  );

DROP POLICY IF EXISTS task_assignment_history_isolation ON task_assignment_history;
CREATE POLICY task_assignment_history_isolation ON task_assignment_history
  FOR ALL USING (
    organization_id = app_org_id()
    AND EXISTS (SELECT 1 FROM tasks t WHERE t.id = task_assignment_history.task_id)
  );
