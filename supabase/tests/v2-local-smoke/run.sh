#!/usr/bin/env bash
set -euo pipefail
# Disposable local Supabase only. Never initialize inside the application checkout.
repo="$(cd "$(dirname "$0")/../../.." && pwd)"
command -v supabase >/dev/null
command -v docker >/dev/null
command -v node >/dev/null
test -z "${DOCKER_HOST:-}" || { echo "Explicit DOCKER_HOST is not allowed"; exit 1; }
endpoint="$(docker context inspect "$(docker context show)" --format '{{.Endpoints.docker.Host}}')"
case "$endpoint" in unix://*|npipe://*) ;; *) echo "Local Docker endpoint required"; exit 1;; esac
unset SUPABASE_ACCESS_TOKEN SUPABASE_DB_PASSWORD SUPABASE_PROJECT_ID SUPABASE_URL SUPABASE_SERVICE_ROLE_KEY SUPABASE_ANON_KEY
umask 077
scratch="$(mktemp -d)"
mkdir "$scratch/electronics-v2-smoke-$$"
cd "$scratch/electronics-v2-smoke-$$"
started=false
cleanup() {
  if [ "$started" = true ]; then
    if ! supabase stop --no-backup >"$scratch/stop.log" 2>&1; then
      echo "Local stack cleanup failed; inspect Docker before retrying" >&2
      return 1
    fi
  fi
  cd "$repo"
  rm -rf -- "$scratch"
}
trap cleanup EXIT
supabase init >"$scratch/init.log" 2>&1
test ! -e supabase/.temp/project-ref
project="$(sed -n 's/^project_id = "\([^"]*\)"$/\1/p' supabase/config.toml)"
test "$project" = "electronics-v2-smoke-$$"
container="supabase_db_$project"
if docker container inspect "$container" >/dev/null 2>&1; then echo "Refusing existing DB container"; exit 1; fi
# Default ports: never stop another local stack if the ports are already occupied.
node --input-type=module - <<'JS'
import net from "node:net";
for (const port of [54321,54322,54323,54324,54327,54329]) {
  const server = net.createServer();
  await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(port,"127.0.0.1",resolve)});
  await new Promise(resolve=>server.close(resolve));
}
JS
started=true
if ! supabase start >"$scratch/start.log" 2>&1; then
  echo "Local Supabase failed to start (raw log suppressed to avoid credentials)"; exit 1
fi
supabase status -o json >"$scratch/status.json" 2>"$scratch/status.log"
docker container inspect "$container" >/dev/null
docker exec -i "$container" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres <<'SQL'
create table public.local_isolation_probe (user_id uuid primary key, marker text not null);
alter table public.local_isolation_probe enable row level security;
revoke all on public.local_isolation_probe from public, anon, authenticated, service_role;
grant select on public.local_isolation_probe to anon, authenticated;
grant select, insert on public.local_isolation_probe to service_role;
create policy own_probe on public.local_isolation_probe for select to authenticated using ((select auth.uid()) = user_id);
notify pgrst, 'reload schema';
SQL
node "$repo/tests/test-v2-local-supabase-smoke.mjs" "$scratch/status.json"
echo "Local Supabase Auth + JWT + RLS smoke passed; no cloud or provider acceptance implied."

# Apply only the explicit additive candidate baseline, never legacy migrations.
sql() { docker exec -i "$container" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres "$@"; }
sql < "$repo/supabase/tests/v2-local-smoke/material-baseline.sql"
for patch in v2-01c-academic-candidate v2-02b-academic-lifecycle-candidate v2-03a-material-foundation-candidate; do
  sql < "$repo/supabase/patches/$patch.sql"
done
# Install only the isolated upload/session candidate stack after the native
# Auth + academic/material baseline. No Drive credentials or network calls.
for patch in \
  v2-03c2-upload-reservations-candidate \
  v2-03c2b-drive-verification-candidate \
  v2-03c2c-upload-lifecycle-candidate \
  v2-03c2d-broker-integration-candidate \
  v2-03c2e-runtime-auth-candidate \
  v2-03-upload-ui-session-candidate \
  v2-03-upload-reconciliation-candidate; do
  sql < "$repo/supabase/patches/$patch.sql"
done
sql -c "notify pgrst, 'reload schema';"
# Wait for PostgREST schema cache through a harmless check; no writes retried.
node --input-type=module - "$scratch/status.json" <<'JS'
import { readFileSync } from 'node:fs';
const config=JSON.parse(readFileSync(process.argv[2],'utf8'));
const url=new URL(config.API_URL);
if(url.protocol!=='http:' || !['localhost','127.0.0.1'].includes(url.hostname) || url.port!=='54321' || url.username || url.password) throw Error('Nonlocal URL');
for(let i=0;i<20;i++){
  const r=await fetch(new URL('/rest/v1/rpc/v2_list_academic_nodes',url),{method:'POST',redirect:'error',headers:{apikey:config.ANON_KEY,Authorization:'Bearer '+config.ANON_KEY,'Content-Type':'application/json'},body:JSON.stringify({p_kind:'source'}),signal:AbortSignal.timeout(5000)});
  const data=await r.json().catch(()=>null);
  if([401,403].includes(r.status) && data?.code==='42501') process.exit(0);
  if(r.status===404 && data?.code==='PGRST202') {await new Promise(r=>setTimeout(r,1000));continue;}
  throw Error('Unexpected schema cache/authorization response: '+r.status);
}
throw Error('Schema cache did not load');
JS
node "$repo/tests/test-v2-local-material-auth.mjs" "$scratch/status.json" "$container"
node "$repo/tests/test-v2-local-upload-auth.mjs" "$scratch/status.json" "$container"
