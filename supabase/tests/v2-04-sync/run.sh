#!/usr/bin/env bash
set -euo pipefail
# Reuse the entire disposable PG17 chain, including both original snapshot runs.
source "$(dirname "$0")/../v2-04-snapshot/run.sh"
sql < supabase/tests/v2-04-sync/resources.sql
sql < supabase/patches/v2-04-drive-sync-candidate.sql
sql < supabase/patches/v2-04-manual-sync-candidate.sql
sql < supabase/patches/v2-04-apply-candidate.sql
sql < supabase/patches/v2-04-batch-candidate.sql
sql < supabase/patches/v2-04-schedule-candidate.sql
V2_FIXTURE_CONTAINER="$container" node tests/test-v2-drive-sync-e2e.mjs
