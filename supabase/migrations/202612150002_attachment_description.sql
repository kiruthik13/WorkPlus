-- Forward-only migration: add optional description/caption to task_attachments
ALTER TABLE task_attachments
  ADD COLUMN IF NOT EXISTS description text;
