# Platform V2 — Master Review and Delivery Plan

**Date:** 2026-12-18 (Cairo)  
**Status:** Hybrid modular architecture direction approved by owner; detailed R02 design and live release gates remain open.
**Baseline:** main 0f1c854 (Project Brain merged); application baseline b6f1c1e (PR #10).  
**Current task:** V2-R01 is substantially complete but remains open. Repository, Drive inventory, live Supabase schema/security/operations review, and three-way folder/file-ID parity are complete through the Fel7o6 connection. Remaining: establish authoritative migration provenance/baseline (do not replay migrations), confirm whether the staging-named project is student-facing, and run authenticated browser/negative authorization tests. The empty migration listing is not proof of missing schema; migration-defined schema and seed data are substantially present. R02 architecture direction is approved; detailed engineering and release gates remain open.

## Goal

An independent educational platform: the owner manages study levels, terms, subjects, lecturers/sources, folders, subfolders, files, publication and notifications from the admin dashboard without AI, GitHub or hand-editing catalog JSON. Google Drive is the storage layer, not the normal student-facing file interface. Students browse, search, view PDFs and download individual files, selections or folders within the portal. All meaningful supported in-platform interactions appear as attributable, time-ordered events in the existing admin activity logs and student/session timelines, with transparent privacy limits.

## Current implementation vs target

The existing catalog is generated from JSON and used for backend seeding. Migration 015's scanner only checks previously registered folders. Its drive.ts ignores Google-native entries (including folders), and does not recursively discover new subfolders. The first scan is a baseline; later files can be reviewed as suggestions. The current student renderer in js/material-updates.js attaches published files to known DOM parents. The existing upload picker accepts a single PDF under a selected parent. Existing admin views, tracker, session RPCs and resource identities must be preserved. Read-only review verified the configured Supabase project, schema/security, scanner state and folder/file-ID parity. Current Pages deployment, complete per-file Drive permissions and authenticated UI behavior remain unverified.

Proposed target: database-managed published academic hierarchy and material tree, Drive as binary storage, a protected delivery API, a recursive synchronization/review layer, and a dynamic student UI. JSON remains the legacy source until an explicit migration/cutover is approved. Do not change AGENTS.md's current source-of-truth rules prematurely. Existing URLs, resource keys, UUIDs, student records and activity history must survive migration.

## Delivery stages and acceptance gates

| ID | Stage | Main deliverable | Acceptance gate |
|---|---|---|---|
| V2-R01 | Read-only baseline review | Inventory of source, deployed site, actual Supabase schema/migrations/RLS/functions, catalog and Drive roots; compare file/folder IDs, counts, duplicate/missing entries and permissions; inspect PR #5, existing tracking and UI | Evidence-backed report with gaps, no writes or secret exposure |
| V2-R02 | Architecture & product design | Decide canonical data model, identity mapping, access model, storage credentials, API/ZIP options and limits, retention, event schema, admin/student prototypes and migration plan | Owner approves design and cost/risk tradeoffs |
| V2-01 | Data & security foundation | Additive, tested schema for academic and material tree, draft/published states, resource mappings, sync state and event contract; safe backfill and compatibility layer | Existing catalog, auth, URLs, analytics and RLS regression tests pass in staging; rollback rehearsal |
| V2-02 | Academic Manager | Create/edit/order/hide/preview/publish levels, terms, subjects and sources through admin | Create a fourth-year level with two terms and subjects without source edits or deployment |
| V2-03 | Material Manager | Nested folders, file/folder upload, multi-select, import, rename, move, replace, hide, archive/restore, preview and publish; explicit Drive-vs-display name actions | Manage nested content from dashboard with stable identities and no duplicate writes |
| V2-04 | Drive Sync & Review | Initial inventory, bounded recursive scan, incremental changes if viable, manual sync, review queue for adds/moves/renames/missing entries, batch approval, retry and reconciliation | New Drive folder with children detected and published only after review; repeat scan idempotent; permission/failure does not cause deletion |
| V2-05 | Student Material Explorer | Responsive tree, collapsible folders, counts, breadcrumbs, Arabic search, stable deep links; dynamic content from published state | New academic/content structure appears without rebuilding frontend; hidden/draft nodes unavailable |
| V2-06 | In-platform PDF viewer & delivery | Protected file delivery, PDF.js feasibility/pinned dependency, byte-range or bounded alternative, page controls/search/copy/print/download/share | Representative PDFs open inside portal; unauthorized requests rejected; large/mobile files tested |
| V2-07 | Download Center | Single file, multiple selection, folder/subfolder ZIP, bounded subject download, progress/failure/cancel/retry; choose streamed or queued ZIP after load/cost review | Correct file names and folder structure; no hidden or unauthorized files; limits and partial failures handled |
| V2-08 | Activity Timeline & Analytics V2 | Extend existing tracker and admin logs with events across every preceding stage, filters, per-user/per-session/per-resource timelines, aggregates and CSV | Known scenario produces correct ordered, deduplicated records, including failures and estimated engagement; role/retention tests pass |
| V2-09 | Integration, migration & launch | Staging browser tests, load/access/privacy tests, backfill validation, backup, feature flags, rollback and owner acceptance | End-to-end fourth-year scenario works without AI/code changes; no regressions; explicit production approval |
| V2-10 | Handoff & operations | Admin guide, operational runbook, updated Project Brain, release evidence, monitoring and follow-up | Owner independently operates library and understands recovery and privacy settings |

Analytics is cross-cutting: define event contracts in V2-R02/V2-01 and instrument each feature as it is implemented. V2-08 integrates and validates; it is not the first time analytics is added. Design and implementation phases cannot be treated as completed solely because this document exists.

## Activity Timeline V2 — approved product requirement

Capture meaningful application interactions, not surveillance of everything on a device. Reuse existing activity_events/sessions semantics and evaluate additive changes during design. Candidate event groups:

- Auth/session: login success, authenticated entry, logout, session start/pause/resume/end or interruption, term selection. Anonymous login-gate events remain separate.
- Navigation: published subject/folder/subfolder open/close, back/breadcrumb navigation, allowlisted meaningful button/action IDs, notification open/read, filters and portal search usage.
- PDF: open request, successful render or error, viewer close, meaningful page views/navigation, zoom/fullscreen, PDF search used (length/result count only), copy action initiated/observed in the viewer (no copied content), print requested, share-link copy action, estimated foreground active viewing time.
- Downloads: request, selected item/folder IDs subject to bounds, ZIP preparation start/ready/error/cancel, server transfer outcome when observable. A browser download click or bytes served is not proof that a file was saved locally.
- Correlation: authenticated account (server-derived), session, event ID, server timestamp, bounded client time/sequence for ordering, level/term/course/resource IDs, event type, validated context/status. Keep payloads bounded, deduplicate retry events and distinguish client-reported actions from server-confirmed outcomes.

Admin: extend existing logs, student details, session details and resource drilldown. Provide filters by date, student, level, term, subject, resource and event type. Group noisy page/zoom/heartbeat interactions without losing meaningful timeline context. Use pagination, indexed queries and aggregation; avoid recording each mouse movement, scroll pixel or keystroke. Display clear interrupted/unknown states; sessions cannot guarantee an exact final second when the browser disconnects. No tracking outside the portal, screenshots, clipboard contents, raw search queries, hidden background behavior or reading downloaded documents offline. Do not claim active time or page views prove reading/comprehension.

Privacy gate: update the existing privacy notice before deployment; explain individual activity logging, purposes, fields, who can access, retention, correction/deletion requests and limits. Establish appropriate lawful basis/consent as required for the student population and institution. Proposed design default: retain identifiable detailed events for 90 days, then delete or aggregate/de-identify as appropriate, subject to owner approval and legal/institutional review. Restrict logs to authorized administrators via RLS/server checks; audit access/export; protect exports; don't expose telemetry to other students. Do not store copied text or raw PDF search terms.

## Key architecture proposals (subject to R02)

- Stable platform resource IDs plus mapped Drive IDs; preserve existing resource_key and historical UUIDs, including on rename/move. Handle shared/multiple references explicitly; no filename-based identity.
- Supabase is intended canonical metadata/publication source after approved migration; Drive holds bytes and physical storage hierarchy. Define conflict policy for external Drive edits versus admin display metadata.
- Only scan explicitly linked academic roots; preserve manual review before publication by default. Do not infer public permission or publish private/unapproved files. First full inventory must expose discrepancies for review rather than silently discarding them.
- Protected backend validates identity and published ancestors before file delivery, never exposes privileged credentials. Existing public Drive links need a separate permission/cutover review; hiding a link does not make it private.
- Use scoped Drive credentials, verify owner access and write capabilities, assess quotas, bandwidth, PDF delivery and ZIP limits before choosing a backend. Large archives may need a separate worker/queue and short-lived authorized retrieval.
- Archive/soft-hide missing items pending verification; never interpret a partial scan or API failure as deletion. Destructive Drive operations require explicit confirmation and audit.
- Existing application remains operational during migration. Use staging and feature flags; no production reset or migration 009 rerun.

## R02 architecture — owner-approved direction; detailed design pending

### Options considered

| Option | Advantages | Risks / trade-offs | Assessment |
|---|---|---|---|
| Direct student-facing Google Drive links | Lowest implementation effort; current links already work | No reliable in-portal viewer, platform-only authorization or delivery telemetry; file permissions remain the security boundary | Does not meet the approved product goal |
| Move all originals to Supabase Storage | Straightforward signed URLs and PDF.js integration | Requires migrating/revalidating the 347 MB current inventory and future growth; storage/egress costs and Drive coexistence/rollback complexity | Viable fallback if Drive API delivery is not reliable |
| Hybrid: Drive bytes + Supabase metadata + authenticated delivery broker | Preserves existing Drive storage and stable IDs; centralizes publication/authorization; supports PDF viewer and controlled download flow | Requires server-side Drive credentials, range/stream testing, quota monitoring and a separate strategy for large ZIP jobs | **Recommended**, subject to quota/cost proof |

### Recommended target

1. **Canonical metadata:** Supabase becomes the canonical source for levels, terms, courses, sources, nested resources, draft/published state, stable resource keys, Drive-ID mapping and audit history after an approved additive migration/cutover. Keep the current JSON catalog as a compatibility/fallback source until parity and rollback are proven.
2. **Binary storage:** Google Drive remains the original file store. The student frontend never receives service credentials. Do not change current Drive permissions until the protected delivery path and student authorization tests pass.
3. **Protected file delivery:** a Supabase Edge Function validates the student's JWT, published resource and all published ancestors, then streams the Drive object or returns a short-lived authorized delivery response. Google Drive supports partial downloads with the HTTP Range header for blob files; Google Workspace documents require export instead. Test byte-range requests, large files, CORS, caching and quota behavior before choosing streaming vs redirect. See the [Drive download/export guide](https://developers.google.com/workspace/drive/api/guides/manage-downloads).
4. **PDF experience:** use a pinned PDF.js version in the portal, with page navigation, search, copy/print actions and download. Emit allowlisted events; never store PDF text, copied text or raw search terms.
5. **ZIP downloads:** use an asynchronous bounded job/queue for multi-file and folder archives. Evaluate temporary Supabase Storage vs Cloudflare R2/worker only after measuring file sizes, memory/time limits, egress and expected concurrency. Do not build large ZIPs synchronously inside a normal Edge Function request: current hosted Edge Function limits include 256 MB memory, 2 seconds CPU and a 150-second request idle timeout (wall-clock limits vary by plan). See [Edge Function limits](https://supabase.com/docs/guides/functions/limits).
6. **Drive sync:** recurse only from explicitly approved roots; paginate fully; detect cycles, shortcuts, duplicates, moves, missing items and partial failures; enforce depth/file/byte limits; upsert by Drive ID; collect checksums where available; present add/move/rename/missing candidates for human approval. Never auto-delete or auto-publish on a partial scan.
7. **Activity timeline:** extend existing activity_events and sessions with allowlisted navigation, folder, PDF, search-used, copy-action, print, download-requested/completed/failed and admin actions. Derive user identity server-side, deduplicate retries, distinguish client-reported requests from server-confirmed delivery, and keep active time approximate. No raw search text, clipboard contents, keystrokes, screenshots or off-portal activity.
8. **Privacy:** update privacy.html before deploying viewer-level tracking. The current 90-day identifiable-event retention is a proposal, not an approved policy; obtain owner/institutional review before implementation.
9. **Migration safety:** first capture a schema baseline and reconcile the live objects/seeds with migrations 001–009 and 011–020. Do not replay the sequence, do not rerun migration 009, and do not mark versions applied without object-by-object evidence. Use additive migrations, feature flags, backups and rollback tests. Keep Postgres grants and RLS as separate controls: a grant makes an object reachable, while RLS filters rows. See [Supabase API security](https://supabase.com/docs/guides/api/securing-your-api).

### First security/sync fixes to prepare after R02 approval

- Retain public._test_table for now; its current zero-row/no-dependency state supports a non-destructive lockdown candidate: enable RLS and revoke browser-role table privileges from PUBLIC/anon/authenticated, retaining service_role only for server-side use.
- Revoke anon EXECUTE on public.is_admin() while preserving authenticated and service_role; preserve the four intentionally anonymous tracking RPCs.
- Revoke anon/authenticated from postgres-owned default privileges for future public tables, sequences and functions, then explicitly GRANT only intended roles in each migration. This addresses the root cause, not just the one exposed table; leave Supabase-managed supabase_admin defaults untouched.
- Correct scanner suggestion identity matching to exclude any resource with the same canonical Drive file ID, not only resources with non-NULL published_at; surface checksum-identical different IDs as duplicate candidates.
- Add explicit move/missing review for the 10 stale folder associations and register the seven missing Java folders only through an owner-approved import workflow.

**R02 acceptance before implementation:** owner approves the hybrid storage/delivery model, security/authorization matrix, ZIP execution/temporary-storage choice, migration-baseline process, event schema and retention policy, cost limits, rollback plan and test matrix. Until then, this section is a proposal only; no database, Drive, permission or production changes are performed.

## First review checklist (V2-R01)

1. Record main/PR/CI state and inventory the existing portal/admin/analytics code.
2. Verify the intended Supabase project and actual schema, migration history, RLS, RPCs, Edge Functions, cron and scanner health without writes.
3. Identify approved Drive roots and read-only credentials; inventory recursive hierarchy and metadata only, not PDF text. Compare to catalog JSON, generated registry and Supabase published records.
4. Classify matches, missing items, duplicates, renamed/moved entries, non-public/unavailable files, and empty/new folders. Separate known facts from unverified runtime behavior.
5. Smoke-test existing auth, material publish/view routes and current activity logs using approved test accounts; avoid production data mutations.
6. Assess backend file access, quotas, delivery/range support and ZIP constraints; prepare technical alternatives and risks for R02.

No coding, deployment, database writes, Drive writes or permission changes are part of R01. The review found 58 Drive folders, 126 current unique files (96 PDFs), 51/51 registry-to-database folder-ID matches, 50/50 scanner sources, and seven unregistered Java folders with 19 files. The live migration list is empty while migration-defined schema/data are substantially present; establish a safe baseline rather than replaying migrations. Authenticated browser tests and environment-role confirmation remain open.

## Final owner acceptance scenario

From admin only, create a new year and two terms, add subjects/sources, create and import nested folders, upload several files, preview and publish. A signed-in student opens the correct term, browses folders, opens a PDF within the portal, navigates pages, uses search, copies a link/text within the viewer, downloads a file and a ZIP selection, then leaves. Admin sees the attributable ordered interaction timeline with proper status and estimated active time, without collecting copied text or search text. Repeat import/sync without duplicates; rename and move without breaking old URLs; verify student cannot access drafts or hidden nodes. No AI, GitHub editing or external Drive UI required for ordinary management or student access.


## Owner approval — 2026-12-18

Owner approved the hybrid modular architecture on 2026-12-18: retain static GitHub Pages and the existing UI/Auth/tracker; Drive stores original files, Supabase manages canonical metadata and authorization after cutover, protected Edge Functions mediate delivery, PDF.js provides in-portal viewing. Large ZIP worker/provider is deferred until measured need and cost validation. This is directional approval, not authorization to mutate the live database or Drive permissions. R01 migration provenance, environment identity, full per-file permissions and authenticated browser/JWT tests remain open; detailed R02 design, retention, cost and release gates remain open.

Prepare and test the first narrowly scoped security patch in an isolated branch/database fixture; do not install it on the configured hosted project. PostgreSQL global default PUBLIC function EXECUTE is a separate issue from schema-specific anon/authenticated grants; a schema-local revoke cannot remove a global default. Review creator roles and explicit grants before a separate default-privilege patch.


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

The isolated review queue covers inspection and annotations. V2-04 remains open for service ingestion, scoped database mapping, provider acceptance and approved apply semantics. No student changes or hosted activation. See [verification and limits](docs/V2_04_REVIEW_UI.md). The 100% CI transition gate applies to each new head.

## V2-04 isolated sync — 2026-12-18

V2-04 now includes an isolated scan-to-review candidate. Ten main phases remain the denominator. Isolated foundations 01/02, open 03/04, ahead 05–10. This is not production readiness. See [isolated sync evidence and limits](docs/V2_04_ISOLATED_DRIVE_SYNC.md).

## V2-04 manual sync — 2026-12-18

Manual requests and staged approval are isolated V2-04 work. Eight phases remain open by development scope, including V2-03 and V2-04. See [manual sync and recovery](docs/V2_04_MANUAL_SYNC.md).

## V2-04 draft application — 2026-12-18

#34 passed 21/21 (50216803404). [Draft apply and restore](docs/V2_04_APPLY.md) adds explicit bindings, approved per-item creation, rename and move with audited reversal and conflict refusal. Local Node 50/50 and Chromium mock passed. Check the stacked PR for final CI. Hosted acceptance and publication remain open.

## V2-04 atomic batches — 2026-12-18

#35 verified 21/21 (50217465882). [Batch guide](docs/V2_04_BATCH_HISTORY.md) covers 2–20 approved items per page, scoped history and whole-operation undo. Local Node checks 50/50 and Chromium fixture passed. Check the stacked PR for final isolated CI. No hosted changes.

## V2-04 isolated scheduling — 2026-12-18

#36 passed 21/21 (50218205029). [Scheduler and monitoring](docs/V2_04_SCHEDULE.md) adds opt-in automatic dispatch, bounded 1/5-minute transient retries, permission holds and admin status. Local Node 51/51, Chromium fixture and four mock viewport checks passed. See stacked PR for final 100% gate. No live scheduling. Provider and release gates remain open.


## Owner-approved hard gate before V2-05 — 2026-12-18

Finish V2-03 and V2-04 acceptance gates first. Then stop development before V2-05 and review the existing student journey together with the owner: navigation friction, mobile/desktop RTL accessibility, finding resources, alternative design concepts, and task-based usability checks. The owner must explicitly approve the chosen UI/UX design before implementation of V2-05 or any later phase. Do not substitute a cosmetic redesign for a usability review. No automatic transition.

**Tracking is cross-cutting and a top priority.** For each implemented feature, define and test attributable, time-ordered, deduplicated events for meaningful supported in-platform navigation (level/term/course/folder), file opens, searches, download attempts and verified outcomes, PDF interactions, authentication/session activity, admin changes, uploads, scans, review decisions, failures, retries and cancellations where applicable. Preserve stable IDs and user/session/resource timelines, authorized analytics and aggregation, and correlate server-confirmed outcomes with client intents. Distinguish confirmed results from estimates or external handoffs. Anonymous data stays separate. Use data minimization, transparent notice and retention, role-scoped access; never collect credentials, JWTs, file contents, unrelated device/off-platform activity, or unnecessary personal data. Audit gaps in V2-03/04 before closing them, instrument V2-05 onward during implementation, and consolidate/validate in V2-08. This approval sets requirements, not evidence that telemetry is already implemented.
