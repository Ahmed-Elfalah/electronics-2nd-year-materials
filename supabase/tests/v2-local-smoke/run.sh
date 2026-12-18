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
