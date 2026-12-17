-- Forward-only migration: Track per-user email changes (maximum 2 changes allowed per employee).

ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS email_change_count integer NOT NULL DEFAULT 0
  CHECK (email_change_count >= 0 AND email_change_count <= 2);
