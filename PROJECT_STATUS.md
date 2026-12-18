# Project Status — Electronics 2nd Year Materials

**Snapshot date:** 2026-12-18  
**Scope:** Repository inspection only; not a live production certification.

## V2 owner approval — 2026-12-18

Owner approved the hybrid modular architecture on 2026-12-18: retain static GitHub Pages and the existing UI/Auth/tracker; Drive stores original files, Supabase manages canonical metadata and authorization after cutover, protected Edge Functions mediate delivery, PDF.js provides in-portal viewing. Large ZIP worker/provider is deferred until measured need and cost validation. This is directional approval, not authorization to mutate the live database or Drive permissions. R01 migration provenance, environment identity, full per-file permissions and authenticated browser/JWT tests remain open; detailed R02 design, retention, cost and release gates remain open.

PR #12 prior head 5b79d889: workflow 50192866380 completed successfully. Next: prepare V2-01A candidate on a separate branch; no live deployment.

## Executive status

The main branch contains a substantial static student portal, multi-term catalog, Supabase tracking/admin system, material publishing, notifications, Drive import suggestion code, and shareable PDF support. Latest observed application-code baseline is 2026-11-28; Project Brain documentation was subsequently merged. Code/CI baseline is in good shape, but documentation and live-environment status require reconciliation.

**Overall:** PR #10 CI passed; PR #5 remains open and not mergeable; Supabase and Drive have now been reviewed read-only. Pages deployment and authenticated browser behavior remain unverified.

## GitHub state

- Public repository; default branch main.
- Main SHA at the Platform V2 planning review: 0f1c8540a82027f2913d4720d578f721c216f92e (merged Project Brain documentation).
- Application-code baseline b6f1c1e: 2026-11-28 19:00:59 UTC — “Organize course materials and polish PDF preview (#10)”.
- PRs #1–#4 and #6–#10 are merged.
- PR #5 remains open: “Show account email and event details in admin analytics”.
- PR #11 (Project Brain, 14 documentation/readme files) is merged into main at 0f1c854.
- PR #5 branch: admin-account-activity-details. GitHub reported mergeable=false; the reason was not established. No Actions run or combined status was found for its head. Do not assume its changes are in main.
- PR #5 touches js/admin/app.js, js/admin/supabase-adapter.js, and js/tracker.js. It adds event-property chips to user/session timelines, user email in the activity table, a clearer session-ended label, and a tracker classification refinement.
- 18 branches were visible at inspection time, including historical feature/fix branches. No cleanup was performed.

## Latest CI evidence

Latest successful workflow found:
- Workflow: Portal Security and Regression Tests.
- Latest verified PR #11 final-head run: 50177426084, completed successfully.
- Earlier PR #11 initial-head run: 50177192847.
- PR #11 initial documentation commit: d608705; final head: 6a2c67b.
- Job: node-tests; conclusion: success on the initial documentation commit.
- The final-head run was subsequently found and succeeded before merge.
- The immediately preceding application-code baseline also passed on PR #10 head commit 51ff3e0 in run 46178885921.

Explicit test totals in that run:
- Core suite 37/37.
- Task 1 admin loading 14/14.
- Task 3 metrics 10/10.
- Task 4 filters/export 13/13.
- Task 5 report autocomplete 6/6.
- Task 6 anonymous visitors 10/10.
- Task 7 authenticated entry/live refresh 8/8.
- Task 8 protected user deletion 7/7.
- Generated-page check, multi-term catalog, shareable-sheet, and resource-drilldown checks also passed.

The explicit totals add to 105. Other workflow checks do not print a numeric total. This is evidence for the PR #10 head snapshot, not a live Supabase test or a fresh run on the main merge commit.

The workflow does not trigger on arbitrary main pushes. It triggers on configured feature/fix branch pushes, pull requests to main, and manual dispatch. The run log emitted a Node.js 20 action-runtime deprecation warning for checkout/setup-node actions; it was a warning, not a test failure.

## Catalog facts

- Levels: year-2 and year-3.
- Terms: year-2-t1 published; year-2-t2, year-3-t1, year-3-t2 planned.
- Published year-2-t1 has six subjects.
- Generated registry: 83 entities — root 1, subject 6, card 6, subfolder 20, item 30, chip 18, playlist 2.
- Migration 003 contains the original 75 keys; migration 016 adds eight.
- RESOURCE_REGISTRY.md and older reports still describe 75 and are historical.

## Live services — initial status (superseded by R01 follow-up)

### GitHub Pages
README documents:
https://ahmed77khaled.github.io/electronics-2nd-year-materials/

The URL and currently served commit were not independently verified as reachable. Check GitHub Pages/deployment settings or a real browser before claiming deployment availability.

### Supabase
- Browser config points to project ref qgcabhbwlzalvfqpdzfl.
- Browser config uses a publishable key.
- The initial Project Brain audit did not query the live database. During V2-R01, read-only access succeeded via Fel7o6; see the detailed audit report. No SQL writes were performed.
- FINAL_STAGING_VERIFICATION_REPORT.md (2026-11-05) reports migrations 001–005 applied to an electronics-materials-staging project.
- supabase/TRACKING_RPCS.md reports migrations 007 and 008 present/applied in its verified environment and says migration 009 had not yet been applied to production at the time of that document.
- There is no reliable current evidence confirming whether 009 or 011–020 are applied to the current target project.
- Migration 010 is absent from the repository tree.
- Edge Function deployment, Drive scanner secrets, Vault values, and cron schedule were not checked.

Do not run a migration just because it exists in Git. Inspect the target project's migration history first. Migration 009 needs special handling because its first application archives and clears telemetry.

### Google Drive and OAuth
The repository contains Google Identity/Picker integration and Drive links. Actual OAuth provider settings, API-key restrictions, file permissions, and scanner credentials were not verified.

## Documentation drift

- RESOURCE_REGISTRY.md — historical 75-entity snapshot; current generated count is 83.
- FINAL_STAGING_VERIFICATION_REPORT.md — dated 2026-11-05; not current production evidence.
- supabase/TRACKING_RPCS.md — migration inventory stops at 009.
- supabase/SEEDING.md — covers setup through 015, not the later 016–020 additions.
- ADMIN_DASHBOARD.md — route/module inventory predates the current materials and notifications modules.

## Platform V2 planning

The owner approved the goal of managing academic and material structures without AI, using Drive as storage, providing in-platform file viewing/downloads and extending the individual student activity timeline. See [PLATFORM_V2_PLAN.md](PLATFORM_V2_PLAN.md). This is a proposed engineering plan; implementation has not started. V2-R01 is substantially advanced. Repository/Drive inventory is complete; live Supabase read-only review now succeeded through the Fel7o6 connection. See [V2_R01_REVIEW.md](V2_R01_REVIEW.md) and [V2_R01_SUPABASE_REVIEW.md](V2_R01_SUPABASE_REVIEW.md). Live project electronics-materials-staging (qgcabhbwlzalvfqpdzfl) is ACTIVE_HEALTHY. Drive: 58 folders, 51 registry matches, seven absent from static registry (all Java), 126 non-folder entries, 96 PDFs, ~347 MB. Live audit found 19 migration files in repo and no discoverable live migration ledger; the expected migration-defined schema/data is substantially present, so blind replay is prohibited. One critical public RLS-disabled _test_table has broad anon/authenticated CRUD grants. The public SECURITY DEFINER inventory contains 23 functions: 5 anon-executable (four intended anonymous tracking RPCs plus is_admin) and 20 authenticated-executable. Browser context was unavailable, so UI and JWT/RLS negative tests remain unrun. No writes were made. Remaining R01 gates: migration baseline reconciliation, full three-way Drive/catalog/DB parity, confirm environment role, authenticated browser and negative authorization tests. No production changes.

## Immediate next step

Verify the actual Supabase target and applied migration history, RLS, Edge Functions, Vault secrets, and cron schedule before further live database work. In parallel, reconcile PR #5 and align registry documentation/tests with the current 83-entity catalog.

## Verification log

| Date | Scope | Result |
|---|---|---|
| 2026-12-18 | Repository tree, catalog, source, migrations, tests, PRs, branches, latest CI | Reviewed; live Pages/Supabase/Drive not verified |
| 2026-12-18 | Project Brain PR #11 | 14 documentation/readme files; CI run 50177192847 succeeded; PR merged; final-head CI run 50177426084 succeeded |
| 2026-11-28 | PR #10 CI head commit | Workflow run 46178885921 succeeded |
| 2026-11-05 | Historical staging/security report | 001–005 staging verification reported; see original report |


## 2026-12-18 — R01 parity and security follow-up

**Branch/PR state:** main remains at the reviewed baseline 0f1c8540a82027f2913d4720d578f721c216f92e. PR #12 remains a draft on docs/platform-v2-review-plan; its current head is 908d482043171ff2e31ed894706bbf39176d412f. No combined status checks or workflow runs are recorded for this latest docs-only head. PR #5 remains open and mergeable=false, based on an older main SHA (785e319...); do not merge it blindly.

**Drive / registry / database parity:**
- 58 folders inventoried; 51 folder IDs in the registry and 51 in resources, exact match.
- 50/50 scanner source folders are in the registry; the term root is not a scan source.
- 107 distinct current file IDs in registered scanner sources; all 80 resource file IDs are present in that current scan; 27 current scan IDs have no resource row.
- 7 unregistered Java folders contain 19 files (12 PDFs, 7 other); none are represented in the registry, scanner table or resources.
- Scanner table has 117 rows: 107 latest-scan rows and 10 stale folder associations across 10 IDs. Do not treat stale associations as deletions; implement explicit move review.
- Current unique Drive inventory reconciles to 126 files (107 registered-source IDs + 19 files in the seven unregistered folders), 96 PDFs, approx. 347 MB.

**Live Supabase:** electronics-materials-staging (qgcabhbwlzalvfqpdzfl) is ACTIVE_HEALTHY, PostgreSQL 17.11. The live migration list remains empty despite substantial migration-defined schema/data being present. Treat this as migration provenance/baseline debt; do not replay migrations 001–020 or migration 009. The public _test_table is RLS-disabled, empty, has no detected dependencies or code references, and grants broad access to anon, authenticated, and service_role. Postgres default privileges in public also grant browser roles broad access to future tables, sequences and functions. is_admin() is SECURITY DEFINER and grants anon execution even though inspected callers and RLS policies require authenticated users. No hosted changes were made.

**Scanner review:** three raw rows are reviewable; one is a stale association for a static resource, one is already published, and one is a current lecturer-root copy of Java-Exam-Playbook.pdf with a different Drive ID but identical MD5 to the published copy. The suggestion RPC filters by latest scan and non-NULL published_at; it does not checksum-deduplicate and could re-offer a current static resource whose published_at is NULL. No file was published or deleted.

**R01 gates still open:** migration baseline/provenance, confirmation whether the staging-named Supabase project is currently student-facing (the public frontend config points to it), and authenticated browser/JWT negative tests. Browser connector could not access the originating browser context. The R01 three-way folder/file-ID reconciliation is now complete. No SQL, data, secret, Drive permission or production changes were made.


## V2-01A — 2026-12-18

V2-01A candidate prepared: narrowly scoped transactional SQL, fail-closed checks, and disposable PostgreSQL 17 regression fixture. No hosted database writes. CI must be inspected on the final candidate head; live browser/JWT authorization, migration provenance, backup/restore, and environment confirmation are still open.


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

Candidate feature/v2-04-review-ui adds the isolated RTL queue and annotation workflow. Local checks passed (46/46 Node commands, Chromium fixture and four admin viewport profiles). Find the exact final head and run on the stacked draft PR. No live Auth, Drive or hosted DB tests, no merge or deployment. See [verification and limits](docs/V2_04_REVIEW_UI.md). The 100% CI transition gate applies to each new head.

## V2-04 isolated sync — 2026-12-18

PR #32 at d5c5aa6 passed 20/20 (50214392112). New candidate feature/v2-04-isolated-drive-sync passed 49/49 local Node commands. Exact final head and Actions evidence belong on its stacked PR. No live DB, provider, real JWT or deployment. V2-03 and V2-04 remain open. See [isolated sync evidence and limits](docs/V2_04_ISOLATED_DRIVE_SYNC.md).

## V2-04 manual sync — 2026-12-18

PR #33 verified 21/21 (50215819015, 0b1352b). Manual candidate on feature/v2-04-manual-sync. Local Chromium mock passed at four widths. See the stacked PR for final CI, including disposable PostgreSQL. No deployment. See [manual sync and recovery](docs/V2_04_MANUAL_SYNC.md).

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
