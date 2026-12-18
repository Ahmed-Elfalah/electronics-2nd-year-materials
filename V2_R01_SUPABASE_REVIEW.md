# V2-R01 — Live Supabase and application review (Fel7o6)

**Date:** 2026-12-18  
**Project:** electronics-materials-staging  
**Ref:** qgcabhbwlzalvfqpdzfl  
**Organization:** yxtsqbguxawutcynwjyt  
**Connection:** Supabase account named **Fel7o6**  
**Project status:** ACTIVE_HEALTHY, PostgreSQL 17.11  
**Review mode:** Read-only. No schema, data, secrets, policies, functions, jobs, settings, or permissions were changed.

This report supplements [V2_R01_REVIEW.md](V2_R01_REVIEW.md), which covers the repository and Drive inventory. This pass finally obtained access through the second Supabase connection. It supersedes the earlier "Supabase access blocked" status for this project.

## 1. Key live findings

- 19 SQL migration files exist in the repository (001–009 and 011–020), but the Supabase MCP migration list returned an empty array. The conventional `supabase_migrations.schema_migrations` and `schema_migrations` ledgers were not found. **Schema/migration drift is a release blocker**: do not blindly replay the repository migrations on the live database.
- Public schema has 17 application tables, including one unused `public._test_table` with RLS disabled (critical linter finding). The tool reports zero rows in that table, but it is still exposed. Do not auto-enable RLS until confirming it is unused and deciding its policies or removing it in a separately approved cleanup.
- Security linter findings include five `SECURITY DEFINER` routines executable by anon, twenty executable by authenticated, disabled leaked-password protection, `pg_net` in public, two tables with duplicate permissive SELECT policies, four unindexed foreign keys, five unused indexes, six no-primary-key findings (mostly archive tables), and 13 RLS-enabled/no-policy findings (archive and intentionally RPC-only tables need classification).
- Most inspected SECURITY DEFINER routines set an empty search_path. Several contain explicit caller/session ownership checks or admin checks. The linter finding is a review trigger, not proof that all 25 routines are exploitable. However, anonymous grants should be narrowed where not needed, especially `is_admin()`; authenticated admin RPCs need per-function authorization verification.
- Drive scan configuration is live: 50/50 eligible catalog folders scanned, 50 source rows, 117 imported file rows, 3 pending suggestions; last scan timestamp 2026-12-18 00:00:04 UTC. This does not contradict the Drive/static registry finding of seven unregistered folder IDs: the scanner's source list is derived from registered catalog resources and therefore cannot discover an unregistered folder tree.
- 7 active courses/resources catalog entries (one general root + six subjects); 163 active resources, 79 published resource rows (subject breakdown below). The portal term is year-2-t1.
- No Supabase Storage buckets currently exist. Current files remain Drive-backed; this is consistent with the current storage architecture but must change deliberately if Drive becomes storage-only behind a controlled file-delivery service.
- One active pg_cron job, `drive-import-suggestions`, scheduled every five minutes; 5,911 historical run-detail rows; latest recorded run 2026-12-18 00:00 UTC. The live edge function `drive-import-scan` is ACTIVE v3 with `verify_jwt=false`, but its code validates a bearer token using constant-time comparison before using service credentials. Keep this control; add negative/positive integration tests and monitoring. `admin-delete-user` is ACTIVE v3 with JWT verification and explicit admin checks.
- Admin views inspected use `security_invoker=true` and `security_barrier=true`, and are not selectable by anon. Their row-level predicates call `is_admin()`.
- Auth tables contain 40 users and 40 profiles; no individual student records or emails were read in this review.

## 2. Live catalog and Drive scan state

| Course | Active resources | Published resources | Active folders |
|---|---:|---:|---:|
| general-term-1 | 1 | 0 | 1 |
| EMF | 37 | 23 | 5 |
| Logic Circuits | 29 | 15 | 5 |
| OOP Java | 31 | 10 | 7 |
| Electric Circuits | 25 | 12 | 6 |
| Math 5 | 10 | 3 | 4 |
| Humanities | 30 | 16 | 5 |
| **Total** | **163** | **79** | **33** |

Drive import: eligible sources 50; scanned 50; stored sources 50; imported files 117; currently reviewable and not dismissed 3. A scheduled job runs every five minutes. The discrepancy between 33 active folders in the live course aggregation and 50 scanner source rows is not necessarily a fault: source eligibility is based on active catalog folder resources across published terms, while the course aggregation counts active resources for this single term. Verify exact mapping and historical terms before changing it.

## 3. Security findings — must be addressed before broadening access

### Critical: public table without RLS

`public._test_table` has RLS disabled, zero rows, no primary key, and is exposed in the public schema. Supabase's security check says anon/authenticated can access all rows when grants exist. Do not apply remediation automatically because enabling RLS without policies changes access. Confirm table is obsolete, inspect grants and dependencies, then remove it or enable RLS with intentionally selected policies in a reviewed migration.

Candidate remediation if retaining the table:
```sql
ALTER TABLE public._test_table ENABLE ROW LEVEL SECURITY;
```
This SQL alone intentionally blocks API access absent policies; do not run until the table's purpose and intended access are confirmed.

### Warning: SECURITY DEFINER RPC execute grants

- Five routines are callable by anon: anonymous visitor start/heartbeat/end, anonymous event tracking, and `is_admin()`. Anonymous tracking endpoints appear deliberately designed for visitors and include anonymous-only checks, identifier validation, event allowlists, property allowlists, and rate limiting. Preserve these flows if still required; test abuse cases. Revoke anon execution from `is_admin()` unless there is a documented public use.
- Twenty routines are callable by authenticated. Some admin functions explicitly call `is_admin()`; some student functions check `auth.uid()` and bind the operation to the current user's session/receipt. Audit every RPC contract against its caller. Do not blanket-revoke or convert all to invoker: that would break legitimate portal flows and could undermine admin behavior. Add automated authorization tests for student A vs student B, anon vs signed-in, admin vs non-admin.
- Empty search_path is configured for inspected definer functions, which is positive. Continue schema-qualifying objects.

### Other security/configuration findings

- Leaked password protection is disabled; enable after confirming Auth plan/support and testing sign-up/password reset.
- `pg_net` installed in public; move to an extension schema only after checking dependent cron functions and grants.
- 13 RLS-enabled tables have no policies. These include archive tables and RPC-only control/notification tables. Classify each as intended deny-all, service-role-only, or missing policies; never add blanket authenticated SELECT.
- Admin summary/analytics views use invoker security + barrier and explicit admin predicates; keep regression tests that prove anon/non-admin cannot read.
- One `vault.secrets` relation reports two rows. Secret values were not queried. Never export or put secrets in GitHub or client-side config.

## 4. Performance and data hygiene

- Duplicate permissive SELECT policies exist on `courses` and `resources` for authenticated users: admin-manage plus read-active. This may be intentional (OR semantics), but causes redundant policy evaluation. Simplify only after confirming admin visibility of inactive rows remains intact.
- Four unindexed FKs: anonymous_activity_events.course_id, anonymous_activity_events.resource_id, portal_notification_receipts.notification_id, portal_notifications.resource_id. Check existing index coverage and query plans; add indexes only if workload warrants.
- Five indexes are currently unused according to statistics. Do not delete solely from this finding; statistics may have reset or workloads may be seasonal. Measure over a representative period.
- Six tables without primary keys: five pre-launch archive tables plus _test_table. Archive immutability and query patterns should determine whether PKs are needed; avoid unnecessary rewrites of historical analytics.
- No migration ledger found despite 19 migration files in GitHub. Establish authoritative baseline and reconcile schema with migration files before any future DDL. Do not run all migrations against staging.

## 5. Product and reliability gaps confirmed

1. Static catalog and registered folder sources remain the discovery boundary. Seven Drive folders identified in the first review (all Java; 19 direct entries, 12 PDFs) are not in the static registry, and the live scanner only processes 50 registered sources. Implement recursive folder discovery with explicit review/approval and stable Drive-ID mapping.
2. Existing scanner ignores Google-native items/folders, has a single-folder scan boundary and does not create catalog hierarchy. Add recursion, pagination/incomplete-search detection, cycle/duplicate protection, depth/item/size limits, retry/backoff, cancellation, resumable jobs, partial-failure reporting and idempotent upsert.
3. Admin upload flow accepts one PDF in a selected existing parent; it does not create folders, recursively upload, bulk import, or manage arbitrary hierarchy. Build self-service academic/material manager with draft/publish/rollback and audit trail.
4. Student materials renderer attaches new files only to known DOM folder anchors and opens Drive externally. It is not a true dynamic tree or private file library. Build in-platform tree and PDF viewer with server-mediated file access.
5. No Storage buckets exist. Define controlled storage/delivery strategy before making Drive private or removing public links. Consider quotas, large files, signed URLs, range requests, caching, abuse protection and cost.
6. No folder/selection archive download service exists. Build async ZIP jobs with size/count limits, queueing, expiry, cancellation, progress and checksum validation.
7. Existing tracking is real and substantial (sessions + authenticated/anonymous events); do not replace it. Expand via allowlisted events for PDF open/page/close, download requested/completed/failed, folder actions and viewer search/print. Never capture copied text, raw search text, clipboard contents or keystrokes. Distinguish a download request from confirmed completion.
8. Privacy notice currently describes external Drive navigation; update it before new viewer-level telemetry. Define data minimization, retention, access controls, student notice, deletion/subject request workflow and audit-log protections.

## 6. Deployment and code/repo parity

- Live Edge Functions: `drive-import-scan` ACTIVE v3 (`verify_jwt=false`, custom bearer token check in handler); `admin-delete-user` ACTIVE v3 (`verify_jwt=true`, caller JWT and admin_users check, blocks deleting self/admin targets).
- One active cron schedule: every five minutes. Add alerting for repeated failures, timeouts, stale last scan, partial scan and backlog growth.
- GitHub main currently contains migration files 001–020 (missing 010 intentionally/legacy sequence); live MCP migration history is empty. Resolve this before migrations become an operational source of truth.
- Main branch is not protected (GitHub branch API reported protected=false). Require CI, PR review, security scan, migration validation and deployment approval before production merges.
- Existing application config uses a public Supabase publishable key in frontend (expected) and Google Picker client/key; confirm Google Picker API key HTTP referrer restrictions and OAuth consent/scopes. No service-role key was observed in the fetched frontend config. Never expose service-role/secret keys.
- The live project is named `electronics-materials-staging`; verify whether this is truly the intended student-facing deployment before any production-affecting work.

## 7. Required gates added to Platform V2

- **R01 completion:** compare live schema/functions/policies/views/triggers/extensions/cron/Edge Functions with repo; reconcile migration drift; compare Drive folders/files with both registry and live DB; test current site using admin/student/anon accounts; validate scan health and event tracking.
- **R02 architecture:** threat model, data-flow map, storage/privacy decision, migration baseline, backup/restore and rollback plan, performance/cost budgets, error taxonomy, observability and acceptance tests.
- **Before every release:** schema diff and migration dry-run; RLS and RPC authorization matrix; anon exposure scan; secret scan; Edge Function auth tests; Drive sync parity; browser E2E; accessibility; load/large-file/ZIP tests; backup/restore; rollback drill; CI green.
- **Operational quality:** health dashboard, error budget, retries/idempotency, dead-letter handling, audit trail, structured logs with redaction, alerts and runbooks.
- **Definition of done:** no unresolved critical security findings; every warning either fixed or documented with owner/rationale/expiry; no unexplained Drive/catalog/DB parity gaps; zero unauthorized student cross-access; all existing portal flows pass regression tests; privacy notice and retention approved; deployment and rollback verified.

## 8. Next actions

1. Confirm whether `electronics-materials-staging` is the correct live project and whether its data is staging or currently student-facing.
2. Reconcile the empty migration ledger with 19 repository migrations. Produce a baseline snapshot/diff; do not replay blindly.
3. Review _test_table purpose/grants/dependencies; decide retain-with-RLS or remove. User approval required before applying remediation.
4. Review each SECURITY DEFINER ACL and auth/admin ownership checks; preserve intended anonymous tracking and admin workflows.
5. Run authenticated browser smoke tests and controlled negative authorization tests.
6. Complete three-way Drive vs registry vs live resources parity; explain 7 missing Java folders and 3 pending scan suggestions.
7. Only after R01 is complete, approve R02 architecture.

**No production changes were made during this review.**


## 9. Reconciliation follow-up — repository migrations vs live database

The repository migration files were read individually (001–009 and 011–020). The live public schema contains the expected portal foundations: profiles, courses, resources, sessions, activity events, anonymous visitor/session/event tables, notification/receipt tables, study levels/terms, Drive scan source/file tables, and the pre-launch archive. The live resource count is 163; the Drive scanner contains 50 source folders and 117 file rows. This is broadly consistent with the staged migrations and seed/batch additions.

**Important correction to the earlier interpretation:** an empty Supabase migration listing and missing conventional migration-ledger relation prove that deployment provenance is unavailable through the current database history interface; they do **not** by themselves prove schema drift or that migrations were never applied. The schema and seed rows show that substantial migration-defined objects/data are present. Treat this as a migration-history/baseline reconciliation blocker, not as evidence that the database is empty or safe to replay. Do not run migrations 001–020 against this live database.

### Confirmed privilege detail for the critical table

A direct catalog query confirmed `public._test_table` has RLS disabled and grants to both `anon` and `authenticated` for SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES and TRIGGER (among other privileges). It has zero rows, no primary key, no foreign keys, and is not created by the reviewed repository migrations. This is a genuine exposure, not just an advisory based on a hypothetical grant. It should be isolated with RLS/revoked API privileges or removed only after checking application references and dependencies. No remediation was applied.

### SECURITY DEFINER ACL inventory — exact live state

The live catalog contains 23 public SECURITY DEFINER functions. Five are executable by `anon`: the four anonymous-visitor tracking/session RPCs and `is_admin()`. Twenty are executable by `authenticated`. The anonymous tracking RPCs are intentionally public-facing and their bodies include visitor/session binding and input validation; retain them subject to abuse tests. `is_admin()` is used by RLS policies and the admin UI, but its anon grant is not required by the inspected application: the frontend calls it only after obtaining a signed-in user. Removing only the anon grant is a candidate least-privilege fix, but should be applied via a reviewed migration after the migration baseline is established. All inspected definer functions set an empty search_path. No function bodies or ACLs were modified.

### Runtime validation boundary

The browser connector could not access the originating browser context in this session. Consequently, authenticated admin/student UI smoke tests and live negative cross-student authorization tests were **not run**. SQL catalog inspection is not a substitute for exercising JWT/RLS behavior. Use approved test accounts and the actual student-facing URL once the browser session is available. No account was signed in, no student-specific rows were read, and no writes were made.

### Corrected count

The live resources query returns 163 active resource rows and **79** rows with non-null `published_at` (not 80). This correction supersedes the earlier typo in this report.


## 10. 2026-12-18 security and Drive parity follow-up

### Confirmed _test_table exposure and dependency check

A second catalog inspection confirmed that public._test_table:
- has RLS disabled and zero rows;
- has no primary key, foreign keys, indexes, or triggers;
- has no references from database views, materialized views, functions, or triggers;
- has no references in the reviewed default-branch application source;
- grants broad table privileges to anon, authenticated, and service_role (as well as its owner).

This is a confirmed exposure, not just a linter warning. Do not drop the table automatically. The least-destructive candidate remediation is to enable RLS and revoke direct table privileges from PUBLIC, anon, and authenticated, while retaining service_role access unless a separate server-dependency review proves it unnecessary. This preserves the object and its contents while removing browser-role access. No remediation was applied.

### Default-privilege root cause

The live pg_default_acl catalog shows that objects created by role postgres in schema public receive default privileges for anon, authenticated and service_role:
- tables: all table privileges;
- sequences: read/write/use privileges;
- functions: EXECUTE.

This explains why a manually created public._test_table inherited broad browser-role access, and why public.is_admin() retained an anon grant even though migration 001 revoked only PUBLIC and then granted authenticated. The repository migrations generally use explicit GRANT/REVOKE statements for application tables and RPCs; migration 008 intentionally grants anon to the four anonymous visitor/session/event RPCs.

Candidate hardening after migration-baseline reconciliation: revoke anon and authenticated from postgres-owned default privileges on public tables, sequences and functions, then require each future migration to grant only the exact roles it needs. Existing object grants are not changed by ALTER DEFAULT PRIVILEGES. Preserve service_role defaults only if the owner accepts that server-side trust boundary; do not alter Supabase-managed supabase_admin defaults or storage/graphql schemas as part of this scoped fix. Audit every existing migration and integration path before applying.

### Exact is_admin() privilege and caller review

The live public.is_admin() function is STABLE SECURITY DEFINER, uses an empty search_path, and returns only whether auth.uid() exists in public.admin_users. Its explicit ACL grants EXECUTE to anon, authenticated, and service_role.

The inspected callers and policies support removing only the anonymous grant:
- js/auth-ui.js calls is_admin() while rendering the signed-in account menu.
- js/admin/supabase-adapter.js first verifies getCurrentUser() and only then calls the RPC.
- Every inspected RLS policy that calls is_admin() is scoped to authenticated.
- Migration 006 separates anon and authenticated policies on courses/resources so anonymous requests do not invoke is_admin().

Candidate remediation: revoke EXECUTE on public.is_admin() from anon (and PUBLIC defensively), while retaining/granting it to authenticated and service_role. Preserve the four anonymous visitor/session/event RPCs; their public execution is intentional and must not be blanket-revoked. No function ACL or body was changed.

### Scanner/resource file-ID reconciliation

The latest Drive scan at 2026-12-18 00:25:02.388 UTC scanned 50/50 registered source folders. drive_import_files has 117 rows: 107 match the latest scan and 10 are stale folder associations. The 10 stale rows correspond to 10 Drive IDs found in another source folder during the latest scan, so they represent possible moves/location-history, not confirmed deletions.

There are 80 distinct Drive file IDs in resources; all 80 are present in the latest scan. The latest scan has 107 distinct current file IDs, of which 27 have no resource row. The resource_key column is NULL for all 117 scanner rows.

Three raw rows remain reviewable=true and not dismissed. Their current states differ:
1. Final 2025-2026.pdf has an existing static resource row (published_at is NULL) but its scanner association is stale.
2. The Material H.I.E Java-Exam-Playbook.pdf copy is already published and is excluded by the current suggestion RPC.
3. The lecturer-root Java-Exam-Playbook.pdf copy has a different Drive ID and no resource row, but its size and MD5 exactly match the published Material H.I.E copy. This is a byte-identical duplicate candidate.

The current list_drive_import_suggestions() predicate requires the file to be present in the latest scan and excludes only resources with non-NULL published_at. It does not compare file checksums. A current static-catalog file with published_at NULL could therefore be offered again, and a byte-identical file with a different Drive ID is not deduplicated. The function's expected current candidate is the lecturer-root duplicate; its authenticated admin RPC response was not exercised in this read-only review.

### R01 boundary

These findings are evidence for R02 design and the first security/sync remediation plan. They do not authorize a hosted migration, Drive write, file deletion, permission change, or production deployment. The empty migration ledger remains a provenance problem; do not replay migrations 001–020 or run migration 009 until the target role and authoritative baseline are confirmed.
