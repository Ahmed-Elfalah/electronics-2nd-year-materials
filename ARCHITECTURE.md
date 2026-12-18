# Architecture — Electronics 2nd Year Materials

## Runtime topology

- GitHub Pages serves static HTML, CSS, JavaScript, generated term pages, and registry files.
- Google Identity Services provides the sign-in credential.
- Supabase Auth validates identity and maintains the browser session.
- Supabase PostgreSQL stores catalog records, profiles, sessions, events, notifications, receipts, published resources, and Drive import metadata.
- Supabase RPCs mediate tracking, publishing, notifications, and privileged operations.
- Supabase Edge Functions handle admin account deletion and scheduled Drive scanning.
- Google Drive stores the actual materials. The portal stores and presents Drive links; it does not host the PDFs itself.
- There is no application server or frontend framework in this repository.

## Catalog-to-site pipeline

Source inputs:
- data/catalog.json — levels and term metadata.
- data/terms/year-2-t1.json — published second-year first-term subject/resource tree.
- data/terms/year-2-t2.json, year-3-t1.json, year-3-t2.json — planned terms.

Processing:
- scripts/catalog.js validates, normalizes, and flattens catalog data.
- scripts/build-portal.js renders term pages and registry outputs.
- templates/term-page.html and templates/term-materials.html provide page shells.
- templates/resource-registry.ts provides registry lookup behavior.
- scripts/seed-supabase.js imports catalog rows into Supabase using an elevated server-side key.

Generated outputs:
- index.html
- year-2/term-2/index.html
- year-3/term-1/index.html
- year-3/term-2/index.html
- data/resourceRegistry.js
- data/resource-registry.json
- data/resourceRegistry.ts

Edit catalog/templates and regenerate; do not hand-edit generated outputs.

## Student browser modules

- js/config.js — public Supabase URL/publishable key and public integration configuration.
- js/auth-ui.js — Google sign-in gate, profile controls, logout, and admin-link visibility.
- js/supabase-client.js — client initialization, auth helpers, UUID mapping, RPC wrappers.
- js/tracker.js — events, authenticated sessions, anonymous gate visits, focus/visibility/idle logic, heartbeats.
- js/portal-terms.js — term picker, saved preference, OAuth return preservation, shareable material handling.
- js/material-catalog.js and js/material-updates.js — dynamic published materials and shared-file display/preview.
- js/portal-notifications.js — student popup/inbox/read state.
- js/portal-search.js — Arabic-normalized search, category filters, keyboard shortcuts.
- js/credit-marquee.js — animated credits banner.

Preserve script load order in templates/term-page.html.

## Authentication and telemetry sequence

1. Signed-out visitor sees the mandatory Google login gate.
2. Anonymous tracker can create a random visitor UUID and per-tab session UUID and record a login-gate page view. This data is isolated from student activity.
3. Google Identity produces a credential; Supabase Auth validates it.
4. Authenticated-entry RPC records login_success and the first authenticated page_view.
5. Engagement session starts only after meaningful interaction while visible, focused, and authenticated.
6. Database derives session owner from auth.uid().
7. Events use the database session UUID, validated course/resource UUIDs, allowlisted event names, and compact allowlisted properties.
8. Heartbeats run approximately every 30 seconds; database credits no more than 45 seconds per recent heartbeat.
9. Blur, hidden tab, idle, sign-out, and unload flows pause/close sessions with in-flight heartbeat protection.

Portal active time is approximate and excludes external Drive/YouTube time.

## Admin dashboard

The admin app is a static hash-routed SPA:
- admin/index.html — shell.
- js/admin/contract.js — AdminData contract.
- js/admin/ui.js — shared formatting/rendering.
- js/admin/app.js — routes/views.
- js/admin/supabase-adapter.js — live data access.
- js/admin/mock-adapter.js — local fabricated preview.
- js/admin/materials.js — material publishing.
- js/admin/notifications.js — notifications and withdrawal.
- js/admin/drive-upload.js — Drive upload/selection.
- js/admin/drive-suggestions.js — Drive import suggestions.

Current routes: overview, users/user details, visitors, sessions/session details, logs, courses, resources, reports, materials, notifications.

If an AdminData method changes, update the contract, live adapter, mock adapter, UI, tests, and docs together.

## Material publishing and notifications

1. Admin chooses level, term, subject, and valid destination folder.
2. Admin supplies a Drive file and title.
3. Frontend calls AdminData.publishMaterial.
4. Adapter invokes the protected publication RPC.
5. Database validates admin membership, title, Drive URL, destination, and course/term relationship.
6. File is inserted as a published child resource with a key derived from destination resource key and Drive file ID.
7. Student portal fetches published files for the current term and adds them to the matching folder.
8. Optional notification is created during publication. General notifications are cross-term; file notifications are term-scoped.
9. Admin may withdraw a notification; the file remains published.

## Drive import scanner

Migration 015 creates scanner tables and RPCs. get_drive_import_sources derives watched folders from published catalog folders. The drive-import-scan Edge Function reads Drive metadata and submits scan results. First scan establishes a baseline; later new files become admin suggestions. The admin reviews each suggestion and uses the normal publish workflow.

Intended schedule is every five minutes via pg_cron/pg_net, with endpoint/token in Supabase Vault and function secrets. Live setup is not proven by source code.

## Database model

Core analytics: profiles, admin_users, courses, resources, sessions, activity_events.

Anonymous gate analytics: anonymous_visitors, anonymous_sessions, anonymous_activity_events.

Notifications: portal_notifications, portal_notification_receipts.

Terms: study_levels, portal_terms, courses.term_key.

Drive import: drive_import_sources, drive_import_files.

Exact schema, indexes, constraints, policies, and grants live in migration SQL.

## Security model

- RLS is enabled on protected tables.
- Browser roles do not have broad direct write access to tracking/admin data.
- Tracking uses narrow SECURITY DEFINER RPCs; identity comes from auth.uid().
- Admin views/functions check is_admin().
- admin-delete-user validates caller JWT and database admin membership, and blocks self/admin deletion.
- Drive scanner uses a separate private token.
- Never ship privileged keys to browser assets or Git.

Static tests do not prove live PostgreSQL RLS enforcement.

## Deployment

- Static host: GitHub Pages.
- CI: .github/workflows/portal-tests.yml.
- Generated consistency check: node scripts/build-portal.js --check.
- Main regression suite: node tests/test-suite.js.
- Workflow also runs multi-term, shareable-sheet, resource-drilldown, and admin acceptance tests.

CI does not test live Supabase, Google OAuth, Drive permissions, Vault, cron, or current Pages reachability.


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

Admin #/drive-review reads bounded snapshot pages and writes review annotations via AdminData and existing guarded RPCs. The server-side snapshotProposals helper enriches proposals with names, locations and duplicate evidence. No recorder deployment or browser ingest. See [verification and limits](docs/V2_04_REVIEW_UI.md). The 100% CI transition gate applies to each new head.

## V2-04 isolated sync — 2026-12-18

The trusted runDriveSync service reads term-scoped identities, scans an approved root, prepares proposals and saves them through a fingerprint-checked service RPC. AdminData still uses the session-guarded review RPCs. See [isolated sync evidence and limits](docs/V2_04_ISOLATED_DRIVE_SYNC.md).

## V2-04 manual sync — 2026-12-18

Manual requests use AdminData and a private scoped queue. A trusted worker claims a request and commits the result and outcome together. See [manual sync and recovery](docs/V2_04_MANUAL_SYNC.md).

## V2-04 draft application — 2026-12-18

#34 passed 21/21 (50216803404). [Draft apply and restore](docs/V2_04_APPLY.md) adds explicit bindings, approved per-item creation, rename and move with audited reversal and conflict refusal. Local Node 50/50 and Chromium mock passed. Check the stacked PR for final CI. Hosted acceptance and publication remain open.

## V2-04 atomic batches — 2026-12-18

#35 verified 21/21 (50217465882). [Batch guide](docs/V2_04_BATCH_HISTORY.md) covers 2–20 approved items per page, scoped history and whole-operation undo. Local Node checks 50/50 and Chromium fixture passed. Check the stacked PR for final isolated CI. No hosted changes.

## V2-04 isolated scheduling — 2026-12-18

#36 passed 21/21 (50218205029). [Scheduler and monitoring](docs/V2_04_SCHEDULE.md) adds opt-in automatic dispatch, bounded 1/5-minute transient retries, permission holds and admin status. Local Node 51/51, Chromium fixture and four mock viewport checks passed. See stacked PR for final 100% gate. No live scheduling. Provider and release gates remain open.
