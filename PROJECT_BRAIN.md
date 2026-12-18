# Project Brain — Electronics 2nd Year Materials

**Repository:** Ahmed77khaled/electronics-2nd-year-materials  
**Product:** Electronics 2nd Year Resources  
**Audit snapshot:** 2026-12-18  
**Purpose:** Durable AI-readable context so a new assistant can continue without previous chat history.

## Current V2 direction (2026-12-18)

Owner approved the hybrid modular architecture on 2026-12-18: retain static GitHub Pages and the existing UI/Auth/tracker; Drive stores original files, Supabase manages canonical metadata and authorization after cutover, protected Edge Functions mediate delivery, PDF.js provides in-portal viewing. Large ZIP worker/provider is deferred until measured need and cost validation. This is directional approval, not authorization to mutate the live database or Drive permissions. R01 migration provenance, environment identity, full per-file permissions and authenticated browser/JWT tests remain open; detailed R02 design, retention, cost and release gates remain open.

Read [PLATFORM_V2_PLAN.md](PLATFORM_V2_PLAN.md), [V2_R01_REVIEW.md](V2_R01_REVIEW.md) and [V2_R01_SUPABASE_REVIEW.md](V2_R01_SUPABASE_REVIEW.md) before implementing. The current catalog remains authoritative until approved cutover.

## 1. Product summary

A static, Arabic-first learning-materials portal for Electronics Engineering students. It organizes Google Drive folders, PDFs, course resources, and YouTube playlists by study level, term, subject, lecturer, and resource type. Students sign in through Google Identity and Supabase Auth before accessing materials. A protected admin dashboard provides usage analytics, material publishing, student notifications, Drive import suggestions, and student activity views. GitHub Pages serves the frontend; Supabase provides authentication, PostgreSQL, RLS, RPCs, and Edge Functions.

## 2. Product capabilities

### Student portal
- Mandatory Google sign-in gate.
- Level/term picker; preferred term stored in Supabase Auth user metadata.
- Published subject/resource hierarchy with Drive and YouTube links.
- Arabic-normalized search, category filters, and keyboard shortcuts.
- Dynamic display of newly published files from Supabase.
- Notification popup and inbox with per-account read/dismiss state.
- Shareable material links that preserve the selected term/file through OAuth.
- Separate anonymous login-gate analytics and authenticated student engagement tracking.

### Admin portal
Current routes in js/admin/app.js:
- overview
- users and user details
- anonymous login-gate visitors
- sessions and session details
- activity logs
- course analytics
- resource analytics and resource activity drilldown
- CSV reports
- material publication
- notifications, sent-notification history, and withdrawal

The UI uses the AdminData contract; the Supabase adapter owns data access. Mock data is for local preview only. Database authorization, not UI visibility, protects admin data.

## 3. Catalog snapshot

Source files: data/catalog.json and data/terms/*.json.

Configured levels: year-2 and year-3.

Configured terms:
- year-2-t1 — published
- year-2-t2 — planned
- year-3-t1 — planned
- year-3-t2 — planned

Published year-2-t1 subjects:
1. Electromagnetic Fields (EMF) — Dr. Ragab El-Suhaimy.
2. Logic Circuits — Dr. Mohamed Abdelrahman.
3. OOP Java — Dr. Hala El-Hedidy.
4. Electric Circuits — Dr. Ramadan Abdel-Aal.
5. Engineering Mathematics 5 — Dr. Hamouda Abu El-Dahab.
6. Humanities — Dr. Mohamed Ismail.

The generated registry currently contains **83 indexed entities**: root 1, subjects 6, cards 6, subfolders 20, items 30, chips 18, playlists 2. Migration 003 seeds the original 75; migration 016 adds eight keys. The old 75 count is historical, not current.

## 4. Technology

- Static HTML/CSS and vanilla JavaScript; no frontend framework or bundler.
- Node.js scripts for catalog validation, page generation, and Supabase seeding.
- Supabase JS client, Auth, PostgreSQL, RLS, and RPCs.
- Google Identity Services for sign-in.
- Google Drive folders/files as the external materials store; Google Picker/Drive upload in admin.
- Supabase Edge Functions for protected account deletion and Drive scanning.
- GitHub Pages hosting and GitHub Actions tests.

There is no package.json or frontend dependency installation step in the current tree.

## 5. System map

Catalog JSON → scripts/catalog.js → scripts/build-portal.js → generated pages/registry → GitHub Pages.

Catalog JSON → scripts/seed-supabase.js → Supabase levels, terms, courses, and resources.

Student browser → Google Identity/Supabase Auth → static portal → SupabaseBridge → tracking, material, and notification RPCs → PostgreSQL.

Admin browser → admin shell/router → AdminData contract → Supabase adapter → guarded views/RPCs/Edge Functions.

Drive import → scheduled Edge Function → drive_import_sources/files → admin suggestions → human review → normal publish flow.

## 6. Critical concepts

### Stable catalog identity
resource_key values connect HTML elements, generated registry, Supabase resources, analytics, published files, and shareable URLs. Never casually rename or recycle them.

### Generated outputs
Do not hand-edit index.html, year-*/term-*/index.html, data/resourceRegistry.js, data/resource-registry.json, or data/resourceRegistry.ts. Edit catalog/templates and regenerate. Validate with node scripts/build-portal.js --check.

### Authentication and tracking
- js/auth-ui.js controls the mandatory sign-in gate.
- js/supabase-client.js wraps Auth, UUID mapping, and RPCs.
- js/tracker.js handles events, sessions, anonymous gate visits, focus/visibility/idle behavior, and heartbeats.
- Anonymous IDs are random browser UUIDs, not names or verified people. The anonymous flow measures the login gate only and is isolated from student activity.
- Authenticated engagement begins after meaningful interaction. Login/page-entry events are separate from engagement sessions.
- Heartbeat credit is capped at 45 seconds; portal active time is approximate and excludes external Drive/YouTube time.

### Admin modules
- admin/index.html — shell.
- js/admin/contract.js — AdminData contract.
- js/admin/ui.js — shared rendering/formatting.
- js/admin/app.js — routes and views.
- js/admin/supabase-adapter.js — live data access.
- js/admin/mock-adapter.js — local mock data.
- js/admin/materials.js and drive-upload.js — publishing workflow.
- js/admin/notifications.js — notifications and withdrawal.
- js/admin/drive-suggestions.js — new-file suggestions.

### Publishing and notifications
Migrations 011–014 add publishing, notifications, withdrawal, and term-aware behavior. Published files become child resources under an existing stable folder key. General notifications appear across published terms; file notifications are term-scoped. Withdrawing a notification does not delete its file.

### Drive import
Migration 015 adds scanner state and suggestion tables/RPCs. The drive-import-scan Edge Function uses Drive API access and a private shared token. The first scan establishes a baseline; later files become admin suggestions. Intended scheduling is every five minutes via pg_cron/pg_net and Supabase Vault. Live deployment/secrets/schedule are unverified.

### Shareable PDFs
Migrations 018–020 add allowlisted published PDF resources. A material query parameter preserves the target file through sign-in. Inline PDF preview is a pilot for the first Electric Circuits sheet only; other files retain Drive links.

## 7. Migration inventory

Present in the repository:
- 001 core analytics schema and initial RLS.
- 002 secure tracking RPCs and client write revocations.
- 003 original course/resource seed (seven course rows; 75 original resources).
- 004 admin analytics views.
- 005 admin authorization on views.
- 006 least-privilege hardening.
- 007 analytics metric accuracy.
- 008 isolated anonymous login-gate analytics.
- 009 one-time telemetry archive/reset and authenticated entry events.
- 011 material publishing.
- 012 notifications and per-user receipts.
- 013 notification withdrawal.
- 014 levels/terms and term-aware materials/notifications.
- 015 Drive import suggestions.
- 016 exam-folder reorganization and eight additional resource keys.
- 017 admin resource activity drilldown.
- 018 first shareable PDF pilot record.
- 019 first batch of shareable materials.
- 020 remaining reviewed PDF records.

No 010 migration file exists in the current tree. Do not infer or invent one. Git presence does not prove a migration is applied to a live database.

**Migration 009 warning:** Its first run archives existing telemetry and clears live tracking tables under a fixed rollover key. It preserves Auth users, profiles, admin roles, courses, and resources. Verify target history/archive and obtain explicit approval before applying it.

## 8. Security boundaries

- Browser config uses a Supabase publishable key; privileged keys are server-side only.
- Seeding reads elevated credentials from environment variables.
- Tracking writes use narrow RPCs and derive identity from auth.uid().
- Admin analytics use RLS and is_admin() guards.
- Anonymous gate analytics are isolated from student records.
- admin-delete-user verifies the caller JWT and database admin role and blocks self/admin deletion.
- Drive scanner has its own private token.
- Never move privileged logic to browser JavaScript.

## 9. What is not yet verified

See PROJECT_STATUS.md. The repository audit did not query live Pages, Supabase migration history/RLS, OAuth settings, Drive permissions, Edge Function deployments, Vault secrets, or cron jobs. The last audited application-code commit is b6f1c1e from 2026-11-28; GitHub may have changed since the audit. PR #5 was open and not mergeable at inspection time. The Project Brain documentation was merged via PR #11 at 0f1c854; final-head CI run 50177426084 passed.

## Platform V2 — future direction

The owner approved the product goal of self-service academic/material administration, recursive Drive synchronization, in-platform PDF viewing and folder/selection downloads, and detailed privacy-aware student activity timelines. See [PLATFORM_V2_PLAN.md](PLATFORM_V2_PLAN.md). This is planning, not current capability; the existing catalog and security constraints remain in effect until an approved migration.

## 10. Continuation sequence

Read AGENTS.md and PROJECT_STATUS.md first. Verify GitHub state. Confirm the intended Supabase environment before database work. Follow ROADMAP.md. Work on a branch/PR, run tests, and update status/roadmap/changelog with evidence.


## V2-01A — 2026-12-18

V2-01A candidate is under review on fix/v2-01a-security-foundation. It is not a migration or a live change. See docs/V2_01A_SECURITY_FOUNDATION.md for gates and verification.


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

The admin route #/drive-review shows saved observations, exact academic context, possible duplicates and review decisions. Use local mock mode for demonstration. The provider pipeline is still disconnected. Current catalog and existing release gates remain authoritative. See [verification and limits](docs/V2_04_REVIEW_UI.md). The 100% CI transition gate applies to each new head.

## V2-04 isolated sync — 2026-12-18

Use the server-only sync orchestrator and scoped context/commit pair for isolated scan tests. Leave the legacy scheduled scanner and browser permissions unchanged. The integration fixture includes exact resource mapping and real PostgreSQL with synthetic providers. See [isolated sync evidence and limits](docs/V2_04_ISOLATED_DRIVE_SYNC.md).

## V2-04 manual sync — 2026-12-18

The admin mock now simulates manual scanning. The service worker is injected in isolated tests only, with no live registration. See [manual sync and recovery](docs/V2_04_MANUAL_SYNC.md).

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


## Native local upload/session authorization — 2026-12-18

PR #42 final head `46a0636ea67a3a519ac6917e3c0510151a3cfcdc` passed push [run 50273791942](https://github.com/Ahmed77khaled/electronics-2nd-year-materials/actions/runs/50273791942): **22/22 jobs successful, 0 failed, 0 skipped**. The disposable local Supabase CLI stack applied candidate V2-03C2A/B/C, C2D, C2E, upload-session wrappers and reconciliation in dependency order. Real local Auth JWT/session tests passed admin/student/anonymous isolation, reservation replay, owner pause/resume and PT409 stale revision, service-only claim/finish fencing, encrypted-shape checkpoint and revoked-session denial. No Google Drive/provider request, hosted write, runtime registration, UI activation, publication or deployment. PR #42 remains Draft and unmerged. This closes the local Auth/session RPC verification gate only; V2-03/04 remain open for approved Drive test root/identity, real provider permission/readback, authenticated browser/Drive E2E, content safety and operator reconciliation. Owner-approved hard stop before V2-05 remains unchanged.
