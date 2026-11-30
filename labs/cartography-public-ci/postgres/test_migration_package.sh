#!/usr/bin/env bash
# Disposable second DB only; never pass remote credentials.
set -euo pipefail
[[ "$PGHOST" == 127.0.0.1 && "$PGDATABASE" == cnefe_lab ]]
src="$1"
work="$2"
python3 -B "$src/postgres/render_migration.py" "$work" "$work/migration"
psql -X -v ON_ERROR_STOP=1 -c 'CREATE DATABASE cnefe_migration_lab;'
export PGDATABASE=cnefe_migration_lab
psql -X -v ON_ERROR_STOP=1 <<'SQL'
CREATE SCHEMA auth;
CREATE TABLE auth.users(id uuid PRIMARY KEY,banned_until timestamptz,deleted_at timestamptz,is_anonymous boolean NOT NULL);
CREATE TABLE auth.sessions(id uuid PRIMARY KEY,user_id uuid NOT NULL REFERENCES auth.users(id),not_after timestamptz);
GRANT USAGE ON SCHEMA auth TO service_role;
REVOKE ALL ON ALL TABLES IN SCHEMA auth FROM PUBLIC,anon,authenticated,service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon,authenticated,service_role;
SQL
psql -X -v ON_ERROR_STOP=1 -f "$work/migration/migration-candidate.sql" > "$work/migration/apply.log"
# Verify identical real-data search ranking and complete candidate safety again.
cd "$work"
psql -X -v ON_ERROR_STOP=1 -f "$src/postgres/benchmark.sql"
# Refuse a repeated migration rather than replacing or deleting existing objects.
if psql -X -v ON_ERROR_STOP=1 -f "$work/migration/migration-candidate.sql" > "$work/migration/reapply.log" 2>&1; then
  echo MIGRATION_REAPPLY_UNEXPECTEDLY_SUCCEEDED; exit 1
fi
psql -X -v ON_ERROR_STOP=1 <<'SQL'
DO $check$
BEGIN
 IF (SELECT count(*) FROM apois_cnefe_lab.street)<>11112 OR (SELECT count(*) FROM apois_cnefe_lab.alias)<>4131 THEN RAISE EXCEPTION 'reapply changed data';END IF;
 IF has_table_privilege('service_role','auth.sessions','SELECT') OR has_table_privilege('service_role','auth.users','SELECT') OR has_function_privilege('authenticated','public.apois_cnefe_lab_search_quota_v1(uuid,text,text,integer)','EXECUTE') THEN RAISE EXCEPTION 'privileges expanded';END IF;
END $check$;
SET ROLE service_role;
DO $check$
BEGIN
 IF public.apois_cnefe_lab_search_quota_v1('11111111-1111-4111-8111-111111111111','Rua Exemplo','2611101',20)->>'allowed' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'quota RPC unavailable';END IF;
 IF public.apois_cnefe_lab_session_current_v1('11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222') IS DISTINCT FROM false THEN RAISE EXCEPTION 'missing session accepted';END IF;
END $check$;
RESET ROLE;
SQL
echo POSTGRES_CNEFE_ATOMIC_MIGRATION_REAPPLY_REJECTED_OK
