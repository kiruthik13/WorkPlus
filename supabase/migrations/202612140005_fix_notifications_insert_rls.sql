-- Forward-only migration: allow org-scoped notification insertion by actor while keeping SELECT/UPDATE/DELETE strictly recipient-only

DROP POLICY IF EXISTS notifications_recipient_only ON notifications;

CREATE POLICY notifications_select_recipient_only ON notifications
  FOR SELECT USING (organization_id = app_org_id() AND recipient_id = app_profile_id());

CREATE POLICY notifications_update_recipient_only ON notifications
  FOR UPDATE USING (organization_id = app_org_id() AND recipient_id = app_profile_id());

CREATE POLICY notifications_delete_recipient_only ON notifications
  FOR DELETE USING (organization_id = app_org_id() AND recipient_id = app_profile_id());

CREATE POLICY notifications_insert_org_actor ON notifications
  FOR INSERT WITH CHECK (
    organization_id = app_org_id()
    AND (actor_id = app_profile_id() OR recipient_id = app_profile_id())
  );
