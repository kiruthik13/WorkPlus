# Self-Hosted Supabase Setup & Cloud-to-Intranet Migration Plan

## 1. Compatibility Assessment of WorkPulse Migrations
All 8 forward-only migrations in `supabase/migrations/` (`202612140001` through `202612140008`) use standard PostgreSQL 15 features (`pgcrypto`, `gen_random_uuid()`, standard RLS, `SECURITY DEFINER SET search_path = public`, and `storage.buckets`), making them compatible with `supabase/postgres:15.8.1.044` and `supabase/storage-api:v1.11.13`.

## 2. Deployment & Initialization Steps (Staging / Approved Host)
1. Copy `infrastructure/intranet/.env.example` to `infrastructure/intranet/.env` and generate unique `POSTGRES_ADMIN_PASSWORD`, `WORKPULSE_RUNTIME_PASSWORD`, `JWT_SECRET`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`.
2. Mount internal TLS certificate & key at `infrastructure/intranet/certs/server.crt` and `server.key`.
3. Start database first (`docker compose up -d postgres`), then run `infrastructure/intranet/scripts/init-selfhosted-db.sh` as `postgres` admin.
4. Start remaining services (`docker compose up -d`).
5. Provision initial employees via `backend/scripts/provision-auth-users.js` (never reuse cloud dev passwords in production).

## 3. Cloud-to-Intranet Data Migration Rules
- Do **not** blindly copy `auth.users` or cloud dev credentials into production.
- Provision clean enterprise accounts in self-hosted GoTrue and link `profiles.auth_user_id`.
- Verify foreign-key integrity and table row counts after any approved data import.
