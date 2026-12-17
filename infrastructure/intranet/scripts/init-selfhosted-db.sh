#!/usr/bin/env bash
set -euo pipefail

# Separate migration script: runs forward-only migrations as postgres admin,
# then provisions least-privileged workpulse_runtime role without modifying applied migrations.

: "${POSTGRES_ADMIN_URI:?Set POSTGRES_ADMIN_URI}"
: "${WORKPULSE_RUNTIME_PASSWORD:?Set WORKPULSE_RUNTIME_PASSWORD}"

MIGRATIONS_DIR="$(cd "$(dirname "$0")/../../../supabase/migrations" && pwd)"

for sql_file in "$MIGRATIONS_DIR"/*.sql; do
  echo "Applying migration: $(basename "$sql_file")"
  psql "$POSTGRES_ADMIN_URI" -v ON_ERROR_STOP=1 -f "$sql_file"
done

psql "$POSTGRES_ADMIN_URI" -v ON_ERROR_STOP=1 <<SQL
DO \$\$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'workpulse_runtime') THEN
    CREATE ROLE workpulse_runtime LOGIN PASSWORD '${WORKPULSE_RUNTIME_PASSWORD}' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
  ELSE
    ALTER ROLE workpulse_runtime WITH PASSWORD '${WORKPULSE_RUNTIME_PASSWORD}';
  END IF;
END
\$\$;
GRANT USAGE ON SCHEMA public TO workpulse_runtime;
GRANT EXECUTE ON FUNCTION auth_lookup_profile(uuid, text) TO workpulse_runtime;
GRANT workpulse_app TO workpulse_runtime;
SQL

echo "Self-hosted database initialization complete."
