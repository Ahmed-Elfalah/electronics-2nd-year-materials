# V2-R01 — Baseline review and Drive parity findings

**Date:** 2026-12-18 (Cairo)  
**Status:** PARTIAL — repository, recursive Drive inventory, live Supabase read-only audit, and three-way folder/file-ID reconciliation completed; migration provenance, environment role, and authenticated browser tests remain open.  
**Baseline:** main 0f1c854 (documentation), app b6f1c1e; plan PR #12.  
**Mode:** Read-only inspection of the live content and repo, documentation changes only. No production writes, no Drive permission changes, no student data retrieved.

## 1. Repository and CI

- Confirmed main at 0f1c8540a82027f2913d4720d578f721c216f92e. PR #11 is merged; application code baseline remains PR #10 (b6f1c1e).
- PR #5 (account email and event details) remains open at 6f789d03a63e789fdb5425fdc6b24f7115989; mergeability not yet calculated in the current response. Earlier not-mergeable finding is historical, not a fresh result. Do not merge it blindly.
- PR #12 is the draft Platform V2 plan. Its head before the review report, 6044041, passed CI run [50181682731](https://github.com/Ahmed77khaled/electronics-2nd-year-materials/actions/runs/50181682731). This is not live integration evidence.
- The current catalog registry contains 83 indexed entities, 51 unique Drive folder references, and zero direct /file/ URL references in the static registry. These are not counts of live published file records; the latter are fetched from Supabase.
- Code sources: js/config.js, js/admin/drive-upload.js, js/material-catalog.js, js/material-updates.js, js/tracker.js, js/supabase-client.js, supabase/functions/drive-import-scan/{index,drive}.ts, supabase/migrations/011–020, privacy.html, data/resource-registry.json.

## 2. Actual Google Drive inventory — second year / first term

Recursively listed the documented term root and all discovered folders using metadata-only Drive access. 58 folders including the root were visited; all folder listings completed without continuation tokens or reported listing errors. No PDF bodies or unrelated Drive folders were read. This is a point-in-time count of entries visible to the connected account, not a guarantee of concurrent consistency or of the backend scanner's access.

| Subject | Non-folder entries | PDF entries | Bytes reported |
|---|---:|---:|---:|
| OOP Java | 54 | 27 | 74,206,893 |
| EMF | 25 | 23 | 169,771,482 |
| Humanities | 16 | 16 | 34,861,893 |
| Math 5 | 4 | 3 | 24,676,421 |
| Electric Circuits | 12 | 12 | 16,237,911 |
| Logic Circuits | 15 | 15 | 27,400,243 |
| **Total** | **126** | **96** | **347,154,843** |

30 non-PDF entries; approx 347 MB (331 MiB) of reported file sizes. Counts are entries in folder listings, not a unique-file/hash inventory, and missing sizes would not be included. The current scoped root has six subject folders and one lecturer folder per subject. Future terms are outside this scoped audit.

### Folder parity with static registry

| Metric | Count |
|---|---:|
| Drive folders including root | 58 |
| Unique registry Drive folder IDs | 51 |
| Folder IDs matched | 51 |
| Actual folders absent from static registry | 7 |
| Registry folder IDs not found in this traversal | 0 |

All seven missing folder IDs are in Java. Under Material H.I.E / Sheets: Assignment (Drive spelling: Assighment), sheets, and its four Sheet 1–4 subfolders. Under Other Material / Exams / Quizzes: quiz 1. Those seven folders directly contain 19 entries in total (12 PDF, 7 other). They exist in Drive but are not registered in the static catalog, so the current dynamic material renderer cannot independently create their folder nodes. This does not assert that every contained file is missing from the live platform; Supabase must be compared separately.

### Duplicate candidate

Java-Exam-Playbook.pdf occurs in two locations (lecturer root and Material H.I.E), with different Drive IDs but identical reported size (6,950,064 bytes). Treat as a candidate duplicate, not confirmed byte-identical. Check checksums or version metadata before any future reconciliation. Do not delete either file automatically.

### Access boundary

Root folder and one sampled Electric Circuits pilot PDF both have an anyone/reader permission, according to Drive metadata. Most listing responses did not establish complete permission metadata for each child. The connected account can list the entire observed hierarchy, but this does not prove the backend's API key or service identity can read it. The public share settings mean a student-facing UI gate is not a file-level security boundary for these public URLs. Any future move to private storage requires an approved permission/compatibility plan; do not change sharing now.

## 3. Current functional gaps confirmed in code

| ID | Finding | Priority |
|---|---|---|
| R01-F01 | Academic hierarchy and folder layout rely on JSON/generated registry; admin is not an independent academic manager. | High |
| R01-F02 | Scanner checks already registered sources, ignores Google-native entries including folders, does not recursively discover new folder trees. | High |
| R01-F03 | Student material-updates attaches published files to known parent DOM nodes; no arbitrary dynamic nested tree. | High |
| R01-F04 | Admin Drive picker accepts one PDF only and checks the selected parent; no folder creation/recursive or multi-file upload. | High |
| R01-F05 | PDF preview is limited to the pilot; external Drive links are still ordinary access paths. | High |
| R01-F06 | No protected in-platform bulk/folder ZIP delivery pipeline. The observed 347 MB root and ~170 MB EMF subtree require explicit capacity/streaming/queue assessment. | High |
| R01-F07 | Existing tracking records meaningful portal events and approximate active time, but does not cover the planned PDF viewer or download workflow. Extend validated event contract and preserve historical IDs. | High |
| R01-F08 | Privacy notice (version 2026-11-05) describes outbound-link tracking and expressly states the platform does not know reading behavior on Drive. Update notice and retention/access policy before V2 telemetry deployment. | High |
| R01-F09 | Distinct Drive IDs can share names and sizes. Stable platform ID, Drive mapping, conflict/dedup policy needed; filenames are not identity. | Medium |
| R01-F10 | Public Drive permissions on sampled root/file and static links limit enforceable platform-only access. | High |

Existing student auth, RLS/RPC design, notification behavior, admin adapter, resource UUIDs and keys, and activity history are reuse/preservation requirements, not features to discard. Anonymous tracking must remain separate. Future event capture should cover meaningful allowlisted UI events, use server-confirmed delivery outcomes when observable, never capture copied text/raw search terms/keystrokes, and distinguish active viewing from reading comprehension.

## 4. Live Supabase — initial access block (superseded)

The first pass could not access the configured project. Access was subsequently restored through the Fel7o6 Supabase connection and a read-only audit was completed against the exact configured ref qgcabhbwlzalvfqpdzfl. See [V2_R01_SUPABASE_REVIEW.md](V2_R01_SUPABASE_REVIEW.md). The migration list remains empty and the schema/migration provenance is unresolved. No SQL, migration, data change or student record access was performed.

Therefore actual migration history, schema, RLS/grants, functions, scheduler/Vault presence, scanner state, published resource records and existing event data remain unverified. Full three-way Drive/catalog/database file parity is not possible until read access is restored. Do not disclose credentials; authorize the correct project/account with read-only access if possible. Verify through aggregate/schema-only queries, avoiding student identities in the review.

## 5. Live website and authenticated browser — still blocked

The available browser connector reported that the originating browser context is unavailable. The public Pages URL and currently served commit therefore remain unverified; this is not proof of an outage. Authenticated admin/student and negative JWT/RLS tests require a connected browser session and approved test accounts. No login, upload, publish, user deletion or other production test mutation was performed.

## 6. Review completion and next gate

| Task | State |
|---|---|
| Repository baseline and targeted code review | Complete |
| Scoped recursive Drive metadata inventory | Complete: 58 folders, 126 current unique files, 96 PDFs, approx. 347 MB reported |
| Drive vs static registry folder-ID parity | Complete: 51 registered IDs match 51 database folder IDs; 7 additional Drive folders are unregistered |
| Database resource-folder IDs vs static registry | Complete: 51/51 exact match |
| Scanner-source folder parity | Complete: 50/50 registered sources scanned; the term root is intentionally not a scanner source |
| Registered file-ID parity | Complete: all 80 resource file IDs are present in the latest scan; 27 current scan IDs have no resource row |
| Unregistered Java subtree | Confirmed: 7 missing folders contain 19 files (12 PDFs, 7 other); none are in the registry, scanner table, or resources |
| Scanner stale/move reconciliation | Confirmed: 117 stored rows comprise 107 current rows plus 10 stale folder associations across 10 file IDs; no automatic cleanup performed |
| Supabase schema, RLS, grants, functions, Edge Functions and cron review | Complete, read-only; migration provenance remains unresolved |
| Drive permissions | Partial: root and sampled PDF are public/reader; complete per-file permission classification remains open |
| Migration provenance/baseline | Open: live migration listing is empty although migration-defined schema/data are substantially present; do not replay migrations |
| Confirm staging vs student-facing role | Open: project is named staging but the public frontend config references the same project; current Pages deployment is unverified |
| Authenticated browser smoke test and negative authorization tests | Blocked: no originating browser context; no credentials requested or used |
| Delivery API, PDF range behavior, ZIP feasibility and cost | Pending R02 architecture review |

Immediate next action: complete the remaining R01 gates (migration baseline/provenance, environment role, and authenticated browser tests), then obtain owner approval of the R02 architecture. No production writes, Drive writes, permission changes, migrations, or student-record reads were performed.

## Superseding update — 2026-12-18

The earlier Supabase access block in this report has been resolved. The owner identified the second connected Supabase account as **Fel7o6**. A live read-only review was completed against the exact configured project `qgcabhbwlzalvfqpdzfl` (electronics-materials-staging). See [V2_R01_SUPABASE_REVIEW.md](V2_R01_SUPABASE_REVIEW.md) for live schema, migration drift, RLS/security, Edge Functions, cron, catalog and scanner findings. No production writes were performed. R01 remains open pending migration reconciliation, full three-way parity and authenticated browser/authorization testing.


## Superseding update — 2026-12-18 three-way parity follow-up

### Folder and file identity reconciliation

The live Drive tree, static registry and Supabase resources now reconcile as follows:

| Measure | Result |
|---|---:|
| Drive folders inventoried | 58 |
| Static registry folder IDs | 51 |
| Database resource folder IDs | 51 |
| Registry ↔ database folder-ID match | 51/51 |
| Scanner source folders | 50 |
| Scanner sources matched to registry | 50/50 |
| Distinct current file IDs in registered scanner sources | 107 |
| Distinct file IDs referenced by resource rows | 80 |
| Resource file IDs present in latest scan | 80/80 |
| Current scanner file IDs without a resource row | 27 |
| Files in the seven unregistered folders | 19 (12 PDF, 7 other) |
| Total current unique Drive files accounted for | 126 (107 + 19) |

The 51st registry/database folder ID is the term root and is intentionally not a scanner source. The seven unregistered folders are all under Java: Assighment, sheets, Sheet 1, Sheet 2, Sheet 3, Sheet 4, and quiz 1. Their 19 files are absent from both drive_import_files and resources; do not publish them automatically.

### Scanner freshness and move behavior

The scanner table has 117 rows: 107 rows match the latest source scan and 10 are stale folder associations. Each stale association belongs to one of 10 Drive file IDs that is present in another source folder in the latest scan. These are move/location-history candidates, not evidence that the underlying file was deleted. The current scanner keeps the stale association but does not surface an explicit move-review action. resource_key is NULL on all 117 scanner rows.

All 80 distinct file IDs referenced by resources are present in the latest scan. The remaining 27 current scanner file IDs have no resource row. There are three raw reviewable=true rows:
- Final 2025-2026.pdf: stale source-folder association; a static resource row exists with published_at IS NULL.
- Java-Exam-Playbook.pdf in Material H.I.E: current and already published.
- Java-Exam-Playbook.pdf in the lecturer root: current and not in resources; it has a different Drive ID but the same size and MD5 as the existing Material H.I.E copy, so the content is byte-identical.

The list_drive_import_suggestions() function filters to rows seen in the latest scan and excludes resources with non-NULL published_at. Based on the current row states, the published copy and stale association are filtered out; the unmatched lecturer-root copy is the only current candidate expected to be returned. The function does not compare checksums, and it would not exclude a current static-catalog resource whose published_at is NULL. The authenticated RPC response itself was not exercised because browser/admin context is unavailable.

No folder/file was deleted, moved, published, or permission-modified. The duplicate-content file and all 19 unregistered files remain untouched pending an approved review workflow.

### Latest scan and security evidence

The latest recorded scan is 2026-12-18 00:25:02.388 UTC, with 50/50 sources scanned. The exact live security findings and proposed least-privilege remediations are in [V2_R01_SUPABASE_REVIEW.md](V2_R01_SUPABASE_REVIEW.md). R01 remains open only for the explicit gates above; architecture and implementation are not approved until R02 review.
