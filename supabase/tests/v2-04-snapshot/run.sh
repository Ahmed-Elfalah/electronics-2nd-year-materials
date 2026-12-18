#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../../.."
container="v2-04-snapshot-pg-${GITHUB_RUN_ID:-$$}"
trap 'docker rm -f "$container" >/dev/null 2>&1 || true' EXIT
docker run --rm -d --name "$container" -e POSTGRES_PASSWORD=fixture-only postgres:17 >/dev/null
ready=false
for _ in $(seq 1 60); do
  if docker exec "$container" pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1 && docker exec "$container" psql -X -U postgres -d postgres -Atc 'select 1' >/dev/null 2>&1; then ready=true; break; fi
  sleep 1
done
test "$ready" = true
sql() { docker exec -i "$container" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres "$@"; }
sql < supabase/tests/v2-01c/fixture.sql
sql < supabase/patches/v2-01c-academic-candidate.sql
sql < supabase/patches/v2-02b-academic-lifecycle-candidate.sql
sql < supabase/tests/v2-01c/assertions.sql
sql < supabase/tests/v2-02b/assertions.sql
sql < supabase/tests/v2-02b/assertions.sql
sql < supabase/patches/v2-03a-material-foundation-candidate.sql
sql < supabase/tests/v2-03a/assertions.sql
sql < supabase/tests/v2-03a/assertions.sql
sql < supabase/patches/v2-03c2-upload-reservations-candidate.sql
sql < supabase/tests/v2-03c2/assertions.sql
sql < supabase/tests/v2-03c2/assertions.sql
sql < supabase/patches/v2-03c2b-drive-verification-candidate.sql
sql < supabase/tests/v2-03c2b/assertions.sql
sql < supabase/tests/v2-03c2b/assertions.sql
sql < supabase/patches/v2-03c2c-upload-lifecycle-candidate.sql
sql < supabase/tests/v2-03c2c/assertions.sql
sql < supabase/tests/v2-03c2c/assertions.sql
sql < supabase/patches/v2-03c2d-broker-integration-candidate.sql
sql < supabase/tests/v2-03c2d/assertions.sql
sql < supabase/tests/v2-03c2d/assertions.sql
sql < supabase/tests/v2-03c2e/auth-fixture.sql
sql < supabase/patches/v2-03c2e-runtime-auth-candidate.sql
sql < supabase/tests/v2-03c2e/assertions.sql
sql < supabase/tests/v2-03c2e/assertions.sql
sql < supabase/patches/v2-03-upload-ui-session-candidate.sql
sql < supabase/tests/v2-03-upload-ui/assertions.sql
sql < supabase/tests/v2-03-upload-ui/assertions.sql
sql < supabase/patches/v2-03-upload-reconciliation-candidate.sql
sql < supabase/tests/v2-03-reconciliation/assertions.sql
sql < supabase/tests/v2-03-reconciliation/assertions.sql
echo 'V2 reconciliation assertions passed twice'

sql < supabase/patches/v2-03-upload-e2e-candidate.sql
sql < supabase/patches/v2-04-snapshot-review-candidate.sql
sql < supabase/tests/v2-04-snapshot/assertions.sql
sql < supabase/tests/v2-04-snapshot/assertions.sql
