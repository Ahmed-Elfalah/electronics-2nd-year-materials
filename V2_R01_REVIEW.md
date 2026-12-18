# V2-R01 — Baseline review and Drive parity findings

**Date:** 2026-12-18 (Cairo)  
**Status:** PARTIAL — repository and recursive Drive inventory completed; live Supabase and browser verification blocked.  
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

## 4. Live Supabase — BLOCKED

The repository config targets project ref qgcabhbwlzalvfqpdzfl. The connected Supabase account did not list that project. A read-only list_migrations request for the exact configured ref failed with “You do not have permission to perform this action” (MCP -32600). No alternate project was substituted. No SQL, migration, data change or student record access performed.

Therefore actual migration history, schema, RLS/grants, functions, scheduler/Vault presence, scanner state, published resource records and existing event data remain unverified. Full three-way Drive/catalog/database file parity is not possible until read access is restored. Do not disclose credentials; authorize the correct project/account with read-only access if possible. Verify through aggregate/schema-only queries, avoiding student identities in the review.

## 5. Live website — BLOCKED

Attempts to open the public Pages root and admin route through the available web reader returned “URL is not accessible via this tool.” This is not proof of an outage. Authenticated browser tests require a suitable browser and approved test accounts. No login, upload, publish, user deletion or other production test mutation was performed.

## 6. Review completion and next gate

| Task | State |
|---|---|
| Repository baseline and targeted code review | Complete |
| Scoped recursive Drive metadata inventory | Complete |
| Drive vs static registry folder-ID parity | Complete |
| Drive permissions | Partial: root and pilot sample verified |
| File-ID parity with live published database | Blocked |
| Supabase schema/migrations/RLS/function/cron review | Blocked |
| Authenticated browser smoke test and analytics validation | Blocked |
| Delivery API, OAuth/Drive credential model, ZIP feasibility, costs/quotas | Pending R02 after evidence |

Immediate next action: restore read access to the exact configured Supabase project, complete schema/aggregate parity review and approved browser smoke tests, then finish R01. R02 may document alternatives in parallel but do not approve a final architecture, perform live writes, or implement migration before evidence and owner approval. Keep the existing portal operating. See PLATFORM_V2_PLAN.md.


## Superseding update — 2026-12-18

The earlier Supabase access block in this report has been resolved. The owner identified the second connected Supabase account as **Fel7o6**. A live read-only review was completed against the exact configured project `qgcabhbwlzalvfqpdzfl` (electronics-materials-staging). See [V2_R01_SUPABASE_REVIEW.md](V2_R01_SUPABASE_REVIEW.md) for live schema, migration drift, RLS/security, Edge Functions, cron, catalog and scanner findings. No production writes were performed. R01 remains open pending migration reconciliation, full three-way parity and authenticated browser/authorization testing.
