-- Forward-only migration: allow Supabase pooler role (postgres) to switch into least-privileged workpulse_app
-- and provision private storage bucket for task attachments.

GRANT workpulse_app TO postgres;

INSERT INTO storage.buckets (id, name, public)
VALUES ('workpulse-attachments', 'workpulse-attachments', false)
ON CONFLICT (id) DO NOTHING;
