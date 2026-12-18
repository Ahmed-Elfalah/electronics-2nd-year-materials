# Roadmap — Electronics 2nd Year Materials

Re-check PROJECT_STATUS.md and GitHub before starting; branches and deployment state can change.

## Platform V2 — approved product direction

See [PLATFORM_V2_PLAN.md](PLATFORM_V2_PLAN.md) for the staged review and delivery plan, including admin-managed academic hierarchy, recursive Drive synchronization, in-platform PDF viewing, selection/folder downloads and privacy-aware student activity timelines. Current: V2-R01 read-only review and three-way folder/file-ID reconciliation are complete; see [V2_R01_REVIEW.md](V2_R01_REVIEW.md) and [V2_R01_SUPABASE_REVIEW.md](V2_R01_SUPABASE_REVIEW.md). Remaining R01 gates are migration provenance/baseline, confirmation whether the staging-named project is student-facing, and authenticated browser/JWT negative tests. Do not replay migrations or make hosted/Drive changes. R02 hybrid architecture direction approved by owner; detailed gates remain open. Prepare V2-01A security candidate in isolated test environment before any hosted change.

## P0 — Resolve current blockers and unknowns

### 1. Verify the live Supabase environment

- Confirm whether electronics-materials-staging is truly staging-only or currently student-facing; the public frontend config references this project.
- The live migration listing is empty, but migration-defined schema and seed data are substantially present. Establish an authoritative baseline from the live schema and repository; never replay migrations 001–020 blindly, and treat migration 009 as a one-time archive/reset.
- Read-only RLS/function review found a public RLS-disabled _test_table, an unnecessary anon EXECUTE grant on is_admin(), and postgres-owned default privileges in public that grant anon/authenticated broad access to future tables, sequences and functions. Prepare and test least-privilege candidate offline; apply only after baseline and environment-role gates; preserve the four intentional anonymous tracking RPCs.
- Verify RLS and function grants for tracking, notifications, publishing, and admin views with authenticated browser/JWT tests.
- Check whether migration 009 has run. If not, understand its archive/reset behavior, confirm backup/rollover state, and obtain explicit approval before applying.
- Reconcile migration files 001–009 and 011–020 against live objects/seeds before recording any baseline. Do not run the sequence as a batch.
- Verify admin-delete-user and drive-import-scan deployments.
- Verify Drive API restrictions, Edge Function secrets, Vault entries, and the five-minute cron schedule.
- Confirm migration 020 inserted the expected records; it depends on scanner data from migration 015.

**Acceptance:** Dated live checklist with project ref, applied migration versions, RLS/RPC results, deployed functions, Vault/cron state, and gaps. No secrets committed.

### 2. Reconcile open PR #5

- Rebase or recreate admin-account-activity-details on current main.
- Review all three changed files, especially tracker classification.
- Add tests for user email in activity rows and event-property chips in timelines.
- Run full portal/admin tests and obtain a green PR check.
- Merge only after review and CI pass.

**Acceptance:** Current base, reviewed diff, green CI, changes visible in main.

### 3. Reconcile resource count and tests

- Update RESOURCE_REGISTRY.md's detailed tables or replace them with a generated reference.
- Add explicit tests for 83 current entities and the eight keys introduced by migration 016.
- Verify catalog-to-SQL parity across migrations 003 and 016.
- Keep published PDF records from migrations 018–020 distinct from the 83 catalog hierarchy entities.

**Acceptance:** One authoritative count and consistent docs/tests.

### 4. Run a real deployment smoke test

Check Pages URL and deployed commit. Test login/OAuth return, term preference, gate/content lock, search, mobile layout, Drive/YouTube links, published files, shareable URL, first-sheet preview, notifications, admin denial/grant, reports, resource drilldown, material publishing, user deletion, and Drive suggestions if enabled.

**Acceptance:** Dated browser evidence tied to deployed commit and Supabase environment.

### 5. Reconcile Drive scanner state and missing Java folders

- Register/review the seven Java folders absent from the static registry: Assighment, sheets, Sheet 1–4, and quiz 1. They contain 19 files (12 PDFs, 7 other); do not auto-publish.
- Add explicit moved/missing review for 10 stale folder associations; never interpret a partial scan as deletion.
- Fix suggestion deduplication: match any existing resource by canonical Drive ID, not only rows with non-NULL published_at; add checksum-based duplicate candidates for different Drive IDs.
- Keep the existing 50 registered sources and 107 current file IDs intact until an approved import workflow is implemented.

**Acceptance:** repeated full/incremental scan produces an explainable 51-folder registry/DB match, 50 source scans, no duplicate publication, and a human-reviewable add/move/missing queue.

## P1 — Documentation and reliability

### 5. Update legacy operational docs

After live state is known, update ADMIN_DASHBOARD.md, supabase/TRACKING_RPCS.md, supabase/SEEDING.md, and privacy.html. Preserve old staging reports as historical evidence; add a newer report rather than rewriting old test results.

### 6. Improve browser-level testing

Current CI mainly uses Node/static/mocked acceptance tests. Add browser smoke tests for OAuth return, term preference, material URL restoration, notifications, PDF preview, and responsive admin flows if the maintenance cost is justified.

### 7. Review analytics scalability

Some admin analytics/report paths fetch and aggregate large event/session sets in application code. Measure query volume and latency with realistic data. If needed, move aggregation/pagination into guarded SQL views/RPCs and add indexes without changing metric semantics.

## P2 — Maintenance

### 8. Refresh CI runtime

The latest observed workflow emitted a Node.js 20 action-runtime deprecation warning for checkout/setup-node. Review supported action versions and Node runtime, then update with CI verification.

### 9. Prune historical branches

18 branches were visible at inspection time. Confirm no branch is needed by an open PR or deployment before deleting obsolete branches.

## Definition of done

A feature is complete only when source/generated output agree, relevant tests pass, live checks are performed where affected, security/privacy boundaries remain intact, PR/merge status is explicit, and PROJECT_STATUS.md/ROADMAP.md/CHANGELOG.md contain evidence and the next handoff.


## V2-01A — 2026-12-18

V2-01A candidate staged for review; verify disposable PostgreSQL CI, resolve migration provenance/target identity and backup/restore gates, then obtain explicit hosted deployment approval. V2-01B will separately address default privileges, including global PUBLIC function EXECUTE, and actual RPC authorization tests.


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

After the UI candidate passes all checks, reconcile a scoped direct-file baseline and connect the trusted scanner to the recorder in disposable tests. Keep the real environment, permission, backup and release gates open. No automatic import or publication. See [verification and limits](docs/V2_04_REVIEW_UI.md). The 100% CI transition gate applies to each new head.

## V2-04 isolated sync — 2026-12-18

Check all current-head jobs before continuing. Within V2-04, address manual sync, recovery and an explicit human-reviewed apply policy in isolation. Real provider, JWT, environment identity, backup and release gates remain open. Eight of ten main phases remain open by isolated-scope accounting. See [isolated sync evidence and limits](docs/V2_04_ISOLATED_DRIVE_SYNC.md).

## V2-04 manual sync — 2026-12-18

After the 100% current-head gate, address destination policy, conflict handling and rollback before content application. Real provider approval remains required. See [manual sync and recovery](docs/V2_04_MANUAL_SYNC.md).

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
