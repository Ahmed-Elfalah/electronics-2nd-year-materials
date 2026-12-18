#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../../.."
container="v2-01b-pg-${GITHUB_RUN_ID:-$$}"
trap 'docker rm -f "$container" >/dev/null 2>&1 || true' EXIT
docker run --rm -d --name "$container" -e POSTGRES_PASSWORD=fixture-only postgres:17 >/dev/null
ready=false
for _ in $(seq 1 60); do
  if docker exec "$container" pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1 && docker exec "$container" psql -X -U postgres -d postgres -Atc 'select 1' >/dev/null 2>&1; then ready=true; break; fi
  sleep 1
done
test "$ready" = true
sql() { docker exec -i "$container" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres "$@"; }
base=supabase/tests/v2-01b
patch=supabase/patches/v2-01b-candidate.sql
sql < "$base/fixture.sql"
if out=$(sql < "$base/assertions.sql" 2>&1); then echo "Unexpected prepatch success"; exit 1; fi
grep -q 'V2B_RED_EXPECTED' <<< "$out"
echo "Expected prepatch exposure reproduced"
sql -c 'alter default privileges for role postgres grant select on tables to external_consumer'
if out=$(sql < "$patch" 2>&1); then echo "Unexpected global ACL accepted"; exit 1; fi
grep -q 'V2B_PREFLIGHT' <<< "$out"
sql -c 'alter default privileges for role postgres revoke select on tables from external_consumer'
test "$(sql -Atc "select count(*) from pg_default_acl d cross join lateral aclexplode(d.defaclacl) a where d.defaclrole='postgres'::regrole and d.defaclnamespace='public'::regnamespace and a.grantee='anon'::regrole")" -gt 0
sql < "$patch"
sql < "$base/assertions.sql"
sql < "$patch"
sql < "$base/assertions.sql"
echo "V2-01B red/green, global-ACL refusal and repeat-apply checks passed"
