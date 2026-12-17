-- Forward-only migration: add company operational settings columns to existing organizations table
-- and deactivation reason/audit support on profiles without adding redundant status columns.

ALTER TABLE organizations
  ADD COLUMN IF NOT EXISTS timezone text NOT NULL DEFAULT 'Asia/Kolkata',
  ADD COLUMN IF NOT EXISTS working_days text[] NOT NULL DEFAULT ARRAY['Mon','Tue','Wed','Thu','Fri'],
  ADD COLUMN IF NOT EXISTS standard_working_hours numeric(4,2) NOT NULL DEFAULT 8.00 CHECK (standard_working_hours > 0 AND standard_working_hours <= 16),
  ADD COLUMN IF NOT EXISTS default_weekly_capacity_minutes integer NOT NULL DEFAULT 2400 CHECK (default_weekly_capacity_minutes > 0 AND default_weekly_capacity_minutes <= 5040),
  ADD COLUMN IF NOT EXISTS require_review_by_default boolean NOT NULL DEFAULT true;

ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS deactivated_reason text,
  ADD COLUMN IF NOT EXISTS deactivated_at timestamptz;
