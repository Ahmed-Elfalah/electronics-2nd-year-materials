# Project Changelog and Handoff History

GitHub commits and PR diffs remain the detailed source of truth.

## 2026-12-18 — V2 hybrid architecture approved

- Owner approved the hybrid modular architecture on 2026-12-18: retain static GitHub Pages and the existing UI/Auth/tracker; Drive stores original files, Supabase manages canonical metadata and authorization after cutover, protected Edge Functions mediate delivery, PDF.js provides in-portal viewing. Large ZIP worker/provider is deferred until measured need and cost validation. This is directional approval, not authorization to mutate the live database or Drive permissions. R01 migration provenance, environment identity, full per-file permissions and authenticated browser/JWT tests remain open; detailed R02 design, retention, cost and release gates remain open.
- Prior PR #12 head 5b79d889 passed workflow 50192866380. No production changes.

## 2026-12-18 — R01 three-way parity follow-up

- Reconciled 51 registry folder IDs with 51 database resource folder IDs (51/51); 50/50 scanner source folders are registered. The root folder is intentionally not a scanner source.
- Latest scan at 00:25:02.388 UTC: 107 current file IDs, 80/80 resource file IDs present, 27 scanner-only IDs. The scanner table holds 117 rows including 10 stale folder associations across 10 file IDs; these are move/location-history candidates, not deletions.
- Confirmed seven unregistered Java folders contain 19 files (12 PDFs, 7 other), absent from registry, scanner and resources. Total current Drive inventory reconciles to 126 unique files, 96 PDFs and approx. 347 MB.
- Confirmed three raw reviewable rows: one stale static resource association, one already-published Playbook copy, and one current Playbook copy with a different Drive ID but identical size/MD5 to the published copy. The scanner suggestion RPC does not checksum-deduplicate and only excludes resources with non-NULL published_at.
- Confirmed _test_table has no detected code/database dependencies, zero rows, RLS disabled and broad anon/authenticated/service_role grants. Postgres default privileges in public also grant anon/authenticated broad access to future tables, sequences and functions. is_admin() anon EXECUTE is unnecessary for inspected callers/policies; preserve the four anonymous tracking RPCs.
- Updated R01 evidence and roadmap. No SQL, migration, Drive write, file publication/deletion, permission change, or production setting change.

## 2026-12-18 — V2-R01 live Supabase review (Fel7o6)

- Connected to electronics-materials-staging (qgcabhbwlzalvfqpdzfl), ACTIVE_HEALTHY, and completed read-only schema, RLS, SECURITY DEFINER, views, extensions, Edge Function, cron, catalog and Drive scanner review.
- Found no discoverable live migration ledger despite 19 repo migrations; schema and seed data are substantially present, so this is a provenance/baseline gap, not proof of absent schema. Confirmed critical RLS-disabled public._test_table with broad anon/authenticated CRUD grants; 23 public SECURITY DEFINER functions (5 anon-executable, 20 authenticated-executable); disabled leaked-password protection; policy/performance findings; no Storage buckets; 50/50 registered Drive scan sources and 3 pending suggestions.
- Clarified that browser-context access was unavailable; authenticated UI and negative JWT/RLS tests remain open. Corrected live published-resource count to 79.
- Added V2_R01_SUPABASE_REVIEW.md. No database, secrets, function, cron or production settings changed.

## 2026-12-18 — V2-R01 partial review

- Recursively inventoried 58 folders in the published term Drive root; 126 non-folder entries, 96 PDFs and ~347 MB of reported sizes.
- Matched all 51 unique static registry folder IDs; found seven additional folders in Java (19 direct file entries, 12 PDF).
- Confirmed public reader permission on root and sampled PDF, and identified a possible duplicate Playbook with different IDs.
- Exact configured Supabase project denied read access; public Pages/admin web-reader attempts failed. Full live parity and authenticated smoke tests remain blocked.
- Added V2_R01_REVIEW.md; no code, data, permissions or live settings changed. R01 remains partial.

## 2026-12-18 — Platform V2 planning

- Owner approved self-service academic/material management, Drive as storage, in-platform PDF viewing and downloads, and expanded student activity timelines.
- Documented staged review, delivery gates, privacy limits and migration constraints in PLATFORM_V2_PLAN.md; next task is V2-R01, read-only baseline review.
- No application code, database, Drive content or live settings changed.

## 2026-12-18 — Project Brain created

- Inspected repository tree, catalog, generated registry, JavaScript/admin modules, migration inventory, Edge Functions, tests, CI workflow, branches, PRs, and recent CI evidence.
- Added AI handoff and repository agent instructions.
- Recorded the current 83-entity catalog and eight additions from migration 016.
- Recorded stale PR #5 and unknown live Pages/Supabase/Drive deployment state.
- This documentation work does not change application code, catalog data, migrations, or live services.
- Opened PR #11 with 14 documentation/README files. GitHub Actions run 50177192847 passed on the initial documentation commit d608705. Final-head CI run 50177426084 also passed. PR #11 was squash-merged into main at 0f1c854.

## 2026-11-28 — Latest main baseline

Main commit b6f1c1e: “Organize course materials and polish PDF preview”.

Merged:
- PR #10 — course-material order and PDF preview polish.
- PR #9 — on-demand inline PDF preview pilot for the first Electric Circuits sheet.
- PR #8 — extend shareable portal links to published materials.
- PR #7 — pilot a shareable portal link for one sheet.
- PR #6 — resource-click activity drilldown in admin.

Other main-branch work on 2026-11-27 included exam-folder reorganization, consistent folder ordering, refreshed descriptions, saved term preferences, mobile folder cards, and credits/login-gate refinements.

Latest observed CI run for PR #10 head: 46178885921, successful.

## 2026-11-05 — Analytics and admin foundation

Merged:
- PR #1 — report user autocomplete and scoped exports.
- PR #2 — anonymous visitor analytics.
- PR #3 — authenticated entry analytics, login-gate distinction, and branding.
- PR #4 — protected admin user deletion.

Earlier foundation includes core analytics schema, secure tracking RPCs, admin views/authorization, backend hardening, metric accuracy, and anonymous visitor isolation.

## Open work at 2026-12-18 snapshot

- PR #5 is open and not in main. It proposes account email/event details in admin activity views and a tracker classification refinement.
- Live Supabase migration state, Drive scanner deployment/schedule, and Pages availability remain unverified.
- See PROJECT_STATUS.md and ROADMAP.md before continuing.


## V2-01A — 2026-12-18

2026-12-18 — V2-01A candidate: added isolated PostgreSQL fixture, transactional security SQL with preflight/verification and CI job. No live data or grants changed; no migration history modified.


## V2-01B — 2026-12-18

V2-01A isolated CI passed (50195038756, c2f778c). V2-01B candidate on fix/v2-01b-default-privileges addresses future public object defaults and postgres global PUBLIC routine EXECUTE; global effect on future routines across schemas requires explicit release review. Existing grants, other creator defaults and storage-specific defaults must be preserved. See docs/V2_01B_DEFAULT_PRIVILEGES.md. Isolated CI passed (50195659507); no hosted writes. Migration baseline, target, backup/restore, real RPC/JWT tests and explicit release approval remain open.


## V2-01C — 2026-12-18

V2-01B verified: run 50195659507 on d9d481a passed all three jobs. V2-01C candidate on feature/v2-01c-academic-foundation reuses existing level/term/course identities, adds draft source and create audit, provides bounded admin list/create RPCs, and keeps legacy catalog/permissions untouched. See docs/V2_01C_ACADEMIC_FOUNDATION.md. C isolated CI passed (50197575686). No hosted writes. Publication/edit/order/hide and real legacy analytics JWT authorization tests remain open; baseline, target identity, backup/restore and release gates remain open.


## V2-02A — 2026-12-18

V2-01C isolated CI passed all four jobs (50197575686, 027d818). V2-02A adds Academic Manager list/create screen, optional advanced identifiers, parent selector, search, safe text rendering, bounded pagination, error/uncertain-write states, mock/live AdminData methods and CI tests. No live deployment, data writes or publication. Edit/reorder/hide/publish, full hierarchy lifecycle, authenticated live browser and migration/backup gates remain open. See docs/V2_02_ACADEMIC_MANAGER.md.


## V2-02B — 2026-12-18

V2-02A verified 5/5 jobs (50198992775, d72ca205). V2-02B adds draft-only edit/order, reversible archive/restore, revision conflict checks, parent/child guards, transaction audit snapshots, UI/adapter/mock and PG17/Chromium tests. Legacy/published nodes read-only; publication, hard-delete, reparent and renumber explicitly unavailable. Term ordering remains term number. No live writes or deploy. CI verified 6/6 (50200139939); V2-03 material manager must honor lifecycle ancestors, and cutover still requires protected read path, legacy migration reconciliation, backup, real JWT/browser tests and explicit release approval. See docs/V2_02B_ACADEMIC_LIFECYCLE.md.


## V2-03A — 2026-12-18

V2-02B CI verified 6/6 (50200139939, 3f4e311). V2-03A introduces isolated draft material metadata tree, source/parent constraints, stable UUIDs, edit/move/archive/restore, depth and cycle guards, revision checks, transactional audit and source-archive protection. Files are metadata placeholders only; no Drive bytes, upload, delivery, publication or legacy registry modification. CI verified 7/7 (50200679841). V2-03B UI, V2-03C verified Drive mapping and bulk upload, V2-04 recursive sync and legacy identity reconciliation remain open. Existing resource IDs must be preserved when onboarding legacy materials; no automated cutover. Live baseline, backups, real auth and release gates remain open.


## V2-03B — 2026-12-18

V2-03A verified 7/7 (50200679841, 2ffc501). V2-03B adds RTL material metadata manager, source selector with academic context, expandable folder tree, breadcrumb, current-folder search, create/edit/move/archive/restore, safe text, bounded paging and malformed-tree refusal. Live adapter calls existing candidate RPCs through AdminData; mock local only. Node/Chromium acceptance verified 8/8 (50201662128). Files are empty metadata placeholders, not uploaded or published. V2-03C provider-backed upload and verified mapping, V2-04 legacy reconciliation, actual JWT, backup and release gates remain open. No hosted writes or deploy.


## V2-03C1 — 2026-12-18

V2-03B verified 8/8 (50201662128, d21d9dd). V2-03C1 adds local single/multiple/folder manifest preflight, explicit provisional quotas, path/duplicate checks including archived siblings, parent-first planning, sequential mock-only metadata simulation with per-item outcomes and stop-on-uncertainty/cancellation. No file bytes transferred, no live upload capability, no live writes. C1 CI verified 9/9 (50202307506). C2 requires durable server reservations, provider-issued IDs, authorized root mapping, verified bytes/metadata, resumable transfer and recovery. See docs/V2_03C_UPLOAD_WORKFLOW.md.


## V2-03C2A — 2026-12-18

V2-03C1 verified 9/9 (50202307506, dc0de8b). V2-03C2A adds isolated durable batch reservations (exact JSONB replay, actor/source binding, root-only approved mapping, atomic metadata reservation, strict manifest checks, provisional server quotas, path freeze and service-only immutable provider ID allocation). No verified/uploaded state, actual Drive transport, cancellation/release, nested existing folder mapping, or browser wiring. Five outstanding batches per actor is a provisional fixture guard; no production use until expiry/recovery is designed. C2A CI verified 10/10 (50203103356). See docs/V2_03C2_UPLOAD_RESERVATIONS.md. No hosted writes, provider calls or merge.


## V2-03C2B — 2026-12-18

V2-03C2A verified 10/10 (50203103356, 014aac0). V2-03C2B adds server-only candidate Google Drive REST transport (generate ID, create folder, initiate resumable, send 1 MiB chunks, query acknowledged offsets, reconcile metadata; no automatic retry) and service-only verification RPCs storing allowlisted evidence after matching reservation ID, name, parent, marker, type, size and SHA-256. Parent must be verified before child descriptor. No deployed route or real provider calls. Session persistence, cancellation/expiry, rate limits, insert/move-under-reservation guards, JWT caller binding, UI activation and live provider tests remain open. CI verified 11/11 (50204327820). See docs/V2_03C2B_DRIVE_BROKER.md.


## V2-03C2C — 2026-12-18

V2-03C2B verified 11/11 (50204327820, 5a59eac). V2-03C2C adds owner-only pause/resume/cancel-request and status, revisioned persistent checkpoint, service-only actor-bound access, AES-256-GCM session envelope with context binding, verified-state cleanup, and guards for ordinary insert/move into reserved paths. Cancellation preserves records/locks and requires manual reconciliation; does not terminate an in-flight network call, delete Drive objects, or free quota. Completed verified batches no longer count toward five outstanding limit. No deployed endpoint, real session keys, UI activation, expiry or live traffic. C2C CI verified 12/12 (50204951432). Next integrate authenticated bounded broker endpoint and per-item leases/fencing before activation; see docs/V2_03C2C_UPLOAD_LIFECYCLE.md.


## V2-03C2D — 2026-12-18

V2-03C2C verified 12/12 (50204951432, d5934fb). V2-03C2D adds server-only injectable request handler and durable non-expiring per-item operation claim with token fencing, owner/root/current-admin checks, bounded binary body, encrypted session integration, safe results, and explicit reconciliation after uncertain transfer. Revokes direct service access to lower-level broker RPCs. No deployed route, real JWT adapter, provider traffic, UI activation, or automatic abandoned-claim release. C2D CI verified 13/13 (50205664668). Next: actual runtime adapter with verified JWT/session/root permissions, operator reconciliation, rate limits, and UI integration. See docs/V2_03C2D_BROKER_INTEGRATION.md.


## V2-03C2E — 2026-12-18

V2-03C2D verified 13/13 (50205664668, 0857bce). V2-03C2E candidate adds disabled-by-default server runtime REST adapter, exact browser origin/CORS, remote Auth user lookup plus user-context current admin/session RPC, provisional 60 admissions/minute per admin, credential separation, and safe owner-only blocked-operation diagnostics. No runtime registration or UI activation. CI verified 14/14 (50206389704). Current stage count: 10 main phases V2-01 through V2-10; 01/02 isolated foundation/draft scope implemented, 03 in progress, 04–10 remaining. R01/R02 and production gates still open; not a weighted completion percentage. Remaining material gates: approved disposable Drive root/identity, provider permission checks, safe operator reconciliation/expiry and quota release, real JWT and browser end-to-end upload, UI wiring. Consolidate remaining upload work rather than adding more nominal main phases. See docs/V2_03C2E_RUNTIME_AUTH.md.


## V2-03 upload closure — 2026-12-18

V2-03C2E final CI 14/14 verified (50206389704, faa5f5a); previously pending node-tests and v2-02b-postgres-fixture both passed. No repair needed. V2-03 closure candidate adds deterministic browser SHA-256 manifest, root-only injected upload driver, explicit same-request replay/probe after interruption, bounded progress and local hash preview in Material Manager. Driver transport remains unwired, no live transfer. Risk register and release gates consolidated; no new main phase. See docs/V2_03_UPLOAD_CLOSURE.md and docs/V2_RISK_REGISTER.md. CI verified 14/14 (50207106811).


## V2-03 upload UI integration — 2026-12-18

PR #26 verified 14/14 (50207106811, 4232e3e). V2-03 candidate adds disabled-by-default browser transport, current-session wrappers for reserve/status/control and owner/source recent request list, UI controls for receipt/reselect/transfer/pause/resume/cancel/blockers. No live route or upload enabled. CI verified 16/16 (50209077186). Test root/identity, runtime deployment, provider permissions, operator reconciliation/quota release and actual JWT/browser/Drive test remain blockers. See docs/V2_03_UPLOAD_UI_INTEGRATION.md.


## V2-03 reconciliation — 2026-12-18

PR #27 final CI 16/16 verified (50209077186, 7e0202a). V2-03 reconciliation adds owner finalization only for never-started cancelled batches, quota release without deleting metadata/recycling names, unresolved-first request list, private operator recovery/quarantine functions gated by explicit maintenance quiescence and evidence reference, audit and stale-token fencing. No automatic timeout takeover, provider cleanup or hosted writes. CI verified 17/17 (50209819777). Remaining gates: approved disposable test environment/root/identity, deploy disabled runtime in test, actual JWT/Drive end-to-end and content policy; operator attestations require real quiescence, not proved by SQL. See docs/V2_03_RECONCILIATION.md.


## V2-03 isolated integration — 2026-12-18

PR #28 final CI 17/17 verified (50209819777, 15a17b4). V2-03 isolated E2E uses actual disposable PG17 with the candidate client/runtime/broker and synthetic Auth/Drive HTTP behavior; tests nested folders, multi-chunk transfer, lost acknowledgement after provider acceptance, pause/resume, hash readback, no duplicate chunks and legacy preservation. Fixed normal folder creation transition to needs_verification rather than ambiguous reconciliation (requires readback). CI verified 18/18 (50210439477). Connected project inventory for this account shows only electronics-materials-staging, which is the configured current portal target, not an isolated disposable environment. No hosted writes or Drive changes. See docs/V2_03_ISOLATED_E2E.md for explicit remaining real test environment/identity/approval gates.


## V2-04 read-only inventory — 2026-12-18

PR #29 final CI 18/18 verified (50210439477, 0604b0f), including cross-layer E2E. V2-04 development starts in parallel while V2-03 real provider acceptance remains blocked by separate test environment/root/identity. Read-only recursive inventory and review classifier candidate: exact IDs, pagination, bounds, no shortcut traversal, incomplete scan suppression for absence, move/rename/content/alias/duplicate review; no automated deletion, publication, scheduled deployment or database mutations. CI verified 18/18 (50211111455). See docs/V2_04_DRIVE_INVENTORY.md.


## V2-04 snapshot review — 2026-12-18

PR #30 final CI 18/18 verified (50211111455, 06c4004). User gate: never advance to another batch before all checks on current head pass. V2-04 adds registry identity baseline (51 exact IDs, no inferred provider labels/parents), immutable scoped observations, service-only snapshot recording, session-guarded paginated review RPCs, latest-generation and revision fencing, audited review/defer decisions. Decisions are annotations only, never imports/publish/deletion. PR #31 CI verified 19/19 (50212150631, 094e62f). See docs/V2_04_SNAPSHOT_REVIEW.md. At that point scanner integration, DB mapping and review UI remained open. No live changes.

## V2-04 admin review UI — 2026-12-18

Added the Arabic review queue, exact catalog context, filters, guarded annotation actions, mock and RPC adapters, duplicate evidence builder, Node coverage and a Chromium CI job. No hosted writes or publication. See [verification and limits](docs/V2_04_REVIEW_UI.md). The 100% CI transition gate applies to each new head.

## V2-04 isolated sync — 2026-12-18

Connected recursive inventory, scoped legacy file matching, snapshot persistence and admin readback. Added a service-only SQL candidate, Node tests and a disposable PostgreSQL integration job. No hosted changes, migrations or student changes. See [isolated sync evidence and limits](docs/V2_04_ISOLATED_DRIVE_SYNC.md).

## V2-04 manual sync — 2026-12-18

Added manual scan controls, status and retry, claim expiry, reviewed-only approval, audit readback and expanded browser/PG17 tests. See [manual sync and recovery](docs/V2_04_MANUAL_SYNC.md).

## V2-04 draft application — 2026-12-18

#34 passed 21/21 (50216803404). [Draft apply and restore](docs/V2_04_APPLY.md) adds explicit bindings, approved per-item creation, rename and move with audited reversal and conflict refusal. Local Node 50/50 and Chromium mock passed. Check the stacked PR for final CI. Hosted acceptance and publication remain open.

## V2-04 atomic batches — 2026-12-18

#35 verified 21/21 (50217465882). [Batch guide](docs/V2_04_BATCH_HISTORY.md) covers 2–20 approved items per page, scoped history and whole-operation undo. Local Node checks 50/50 and Chromium fixture passed. Check the stacked PR for final isolated CI. No hosted changes.

## V2-04 isolated scheduling — 2026-12-18

#36 passed 21/21 (50218205029). [Scheduler and monitoring](docs/V2_04_SCHEDULE.md) adds opt-in automatic dispatch, bounded 1/5-minute transient retries, permission holds and admin status. Local Node 51/51, Chromium fixture and four mock viewport checks passed. See stacked PR for final 100% gate. No live scheduling. Provider and release gates remain open.


## V2-03/04 provider acceptance preparation — 2026-12-18

PR #37 head `fa1081fc21b4327e9c035eb385741b579c1870cd` independently verified: push [run 50218922256](https://github.com/Ahmed77khaled/electronics-2nd-year-materials/actions/runs/50218922256), 21/21 successful jobs. Main remains `0f1c854` (#11). Read-only inventory across both connected Supabase accounts found no distinct active disposable Electronics project; current portal target is not a sandbox. [Provider acceptance gate](docs/V2_03_04_PROVIDER_ACCEPTANCE_GATE.md) records entry requirements, U01–U07 and S01–S09, and exit criteria. No live writes or tests; V2-03/04 remain open. This documentation batch requires its own final CI before any further batch.


## Local Supabase smoke gate — 2026-12-18

#38 final CI verified 21/21 (50219608485, `3ed29310df6e1f33bf0a538c650dca78a9bf11ec`). Owner approved local CLI + Docker after hosted free-project creation and temporary staging restoration were rejected by quota. [Local smoke](docs/V2_LOCAL_SUPABASE_SMOKE.md) adds a separate disposable CI stack with real local Auth, JWT and RLS probe, no hosted credentials, and cleanup. The local chat runner cannot execute Docker; new head CI is the verification gate. This is infrastructure smoke only, not product schema, Drive or full provider acceptance. V2-03/04 and staging restoration remain open. No live changes.


## Local material authorization — 2026-12-18

#39 final head `dc4411b65eb4be5c558c0ac4c5c92709688929a6` passed [22/22](https://github.com/Ahmed77khaled/electronics-2nd-year-materials/actions/runs/50221570836), including real local Auth/RLS logs. The next isolated batch integrates candidate V2-01C/02B/03A SQL with native Auth and tests admin, student, anonymous, direct-table and fresh-JWT privilege-escalation paths. See [local smoke and material authorization](docs/V2_LOCAL_SUPABASE_SMOKE.md). The minimal catalog fixture is not a production clone. No Drive/provider writes, live changes or release; final-head CI must pass 22/22 before moving on to upload/session RPCs. TrainerPro staging restore remains blocked by quota.


### Local material conflict repair — 2026-12-18

Intermediate #40 run 50222456242: 21/22; local material stale-revision request timed out. Official Supabase guidance identifies custom 40001 business errors as retry triggers. Candidate material conflict now PT409/HTTP 409; SQL and mock assertions, Arabic UI and native HTTP no-mutation check updated. See [regression notes](docs/V2_LOCAL_SUPABASE_SMOKE.md). Academic and Drive deterministic conflicts are known follow-up release blockers; audit after current repair reaches 22/22. No live changes or provider acceptance.


## RPC conflict audit and mandatory UX gate — 2026-12-18

PR #40 final `d839cc5558c5389fa8d3d160de0013fd3fbdd42e` verified [22/22](https://github.com/Ahmed77khaled/electronics-2nd-year-materials/actions/runs/50223308004), including native local material RPCs. [Conflict contract](docs/V2_RPC_CONFLICT_CONTRACT.md) replaces 22 remaining deterministic 40001 raises in eight candidate patches with PT409, aligns UI/runtime/tests and adds regression checks. Final-head 22/22 CI required before upload/session native local integration. Owner approved [hard stop before V2-05](PLATFORM_V2_PLAN.md): finish V2-03/04 then jointly design student UX; explicit approval before implementation. Tracking/monitoring is cross-cutting per feature with confirmed vs estimated outcomes, attribution, privacy and retention safeguards; validate gaps before closing V2-03/04. Real provider acceptance, release, and TrainerPro staging restoration remain unresolved. No hosted changes.
