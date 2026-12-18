# Platform V2 — Master Review and Delivery Plan

**Date:** 2026-12-18 (Cairo)  
**Status:** Product direction approved; engineering design proposed; no implementation or production changes authorized by this plan.  
**Baseline:** main 0f1c854 (Project Brain merged); application baseline b6f1c1e (PR #10).  
**Current task:** V2-R01, substantially advanced but not yet complete. See [V2_R01_REVIEW.md](V2_R01_REVIEW.md) and [V2_R01_SUPABASE_REVIEW.md](V2_R01_SUPABASE_REVIEW.md). Repository/Drive inventory and live Supabase schema/security/operations review are complete through the Fel7o6 connection. Remaining: establish authoritative migration provenance/baseline (do not replay migrations), finish three-way Drive/catalog/DB file-ID parity, confirm staging vs student-facing role, and run authenticated browser/negative authorization tests. The empty migration listing is not proof of missing schema; the migration-defined schema and seed data are substantially present. R02 is not approved.

## Goal

An independent educational platform: the owner manages study levels, terms, subjects, lecturers/sources, folders, subfolders, files, publication and notifications from the admin dashboard without AI, GitHub or hand-editing catalog JSON. Google Drive is the storage layer, not the normal student-facing file interface. Students browse, search, view PDFs and download individual files, selections or folders within the portal. All meaningful supported in-platform interactions appear as attributable, time-ordered events in the existing admin activity logs and student/session timelines, with transparent privacy limits.

## Current implementation vs target

The existing catalog is generated from JSON and used for backend seeding. Migration 015's scanner only checks previously registered folders. Its drive.ts ignores Google-native entries (including folders), and does not recursively discover new subfolders. The first scan is a baseline; later files can be reviewed as suggestions. The current student renderer in js/material-updates.js attaches published files to known DOM parents. The existing upload picker accepts a single PDF under a selected parent. Existing admin views, tracker, session RPCs and resource identities must be preserved. Live configuration, permissions and database/Drive parity have not been verified.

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

## First review checklist (V2-R01)

1. Record main/PR/CI state and inventory the existing portal/admin/analytics code.
2. Verify the intended Supabase project and actual schema, migration history, RLS, RPCs, Edge Functions, cron and scanner health without writes.
3. Identify approved Drive roots and read-only credentials; inventory recursive hierarchy and metadata only, not PDF text. Compare to catalog JSON, generated registry and Supabase published records.
4. Classify matches, missing items, duplicates, renamed/moved entries, non-public/unavailable files, and empty/new folders. Separate known facts from unverified runtime behavior.
5. Smoke-test existing auth, material publish/view routes and current activity logs using approved test accounts; avoid production data mutations.
6. Assess backend file access, quotas, delivery/range support and ZIP constraints; prepare technical alternatives and risks for R02.

No coding, deployment, database writes, Drive writes or permission changes are part of R01. The review found 58 Drive folders (51 registered, seven unregistered), 126 file entries including 96 PDFs, and approximately 347 MB of reported sizes. The target Supabase project denied migration-history access; do not substitute a different project. Record evidence and blockers in PROJECT_STATUS.md and the next review report.

## Final owner acceptance scenario

From admin only, create a new year and two terms, add subjects/sources, create and import nested folders, upload several files, preview and publish. A signed-in student opens the correct term, browses folders, opens a PDF within the portal, navigates pages, uses search, copies a link/text within the viewer, downloads a file and a ZIP selection, then leaves. Admin sees the attributable ordered interaction timeline with proper status and estimated active time, without collecting copied text or search text. Repeat import/sync without duplicates; rename and move without breaking old URLs; verify student cannot access drafts or hidden nodes. No AI, GitHub editing or external Drive UI required for ordinary management or student access.
