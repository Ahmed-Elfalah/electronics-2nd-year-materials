#!/usr/bin/env bash
set -euo pipefail
# Only a disposable local Postgres container; no hosted credentials or URL.
cd "$(dirname "$0")/../../.."
container="v2-01a-pg-${GITHUB_RUN_ID:-$$}"
trap 'docker rm -f "$container" >/dev/null 2>&1 || true' EXIT
docker run --rm -d --name "$container" -e POSTGRES_PASSWORD=fixture-only postgres:17 >/dev/null
for _ in $(seq 1 60); do
  if docker exec "$container" pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1; then
    if docker exec "$container" psql -X -U postgres -d postgres -Atc 'select 1' >/dev/null 2>&1; then break; fi
  fi
  sleep 1
done
sql() { docker exec -i "$container" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres "$@"; }
base=supabase/tests/v2-01a
patch=supabase/patches/v2-01a-candidate.sql
sql < "$base/fixture.sql"
if out=$(sql < "$base/assertions.sql" 2>&1); then
  echo "FAIL: assertions unexpectedly passed before patch"; exit 1
fi
grep -q 'V2_RED_EXPECTED' <<< "$out"
echo "Expected pre-patch denial assertion failed"
# Fail closed if unexpected data has appeared; transaction must roll back.
sql -c 'insert into public._test_table values (1)'
if out=$(sql < "$patch" 2>&1); then
  echo "FAIL: patch accepted unexpected table data"; exit 1
fi
grep -q 'V2_PREFLIGHT' <<< "$out"
test "$(sql -Atc "select relrowsecurity from pg_class where oid='public._test_table'::regclass")" = f
test "$(sql -Atc "select has_function_privilege('anon','public.is_admin()','EXECUTE')")" = t
sql -c 'delete from public._test_table'
sql < "$patch"
sql < "$base/assertions.sql"
# Repeat safely; no content changes and no required grants lost.
sql < "$patch"
sql < "$base/assertions.sql"
echo "V2-01A red/green, fail-closed and repeat-apply checks passed"
