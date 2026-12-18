# V2-03 / V2-04 — Read-only review

## Scope

No production access, provider mutations, deployment, merge, runtime activation or V2-05 work was performed.

## GitHub evidence

| PR | Head SHA | CI |
| --- | --- | --- |
| [41](https://github.com/Ahmed77khaled/electronics-2nd-year-materials/pull/41) | `8b86dfcb00e5f40c81d16b36ed053098756f7991` | [22/22 successful](https://github.com/Ahmed77khaled/electronics-2nd-year-materials/actions/runs/50224935169) |
| [42](https://github.com/Ahmed77khaled/electronics-2nd-year-materials/pull/42) | `30936417c84cecb1b1102520a03cbe2d0c056d6d` | [22/22 successful](https://github.com/Ahmed77khaled/electronics-2nd-year-materials/actions/runs/50274394386) |

Both runs report the corresponding head SHA. These are existing CI results, not new executions. The local checkout is a different branch at `fa1081fc21b4327e9c035eb385741b579c1870cd`; its tests were not inferred from either run.

## Drive observation

The owner supplied the dedicated test folder. The browser displayed the matching folder title and an empty-folder view. The folder URL and account details are omitted from this public repository. This does not establish application access or provider acceptance.

## Outstanding

- Application provider access and actual provider acceptance remain unverified.
- No provider requests from the application, uploads, moves, deletions or scheduled operations were run.
- No hosted database changes or runtime activation were made.
- V2-05 remains stopped pending the student-journey design review and owner agreement.

## Owner update

The owner reported a successful read-only check. No dated result or application output was supplied, so this is an owner-reported result, not independently verified provider acceptance. No write or runtime activation is authorized by this update.

## Functional evidence inventory

Source: [isolated sync](https://github.com/Ahmed77khaled/electronics-2nd-year-materials/blob/30936417c84cecb1b1102520a03cbe2d0c056d6d/docs/V2_04_ISOLATED_DRIVE_SYNC.md), [schedule](https://github.com/Ahmed77khaled/electronics-2nd-year-materials/blob/30936417c84cecb1b1102520a03cbe2d0c056d6d/docs/V2_04_SCHEDULE.md), [upload integration](https://github.com/Ahmed77khaled/electronics-2nd-year-materials/blob/30936417c84cecb1b1102520a03cbe2d0c056d6d/docs/V2_03_ISOLATED_E2E.md).

| Area | Existing evidence | Real provider status |
| --- | --- | --- |
| Upload and resume | Documented synthetic upload fixture; #42 CI successful | Not independently verified |
| Inventory and review | Documented synthetic tree, repeat scan, rename, move and partial scan | Not independently verified |
| Scheduling | Documented injected-clock and synthetic response tests | Real elapsed scheduling unverified |
| Approval and application | Existing isolated candidate; #42 CI successful | No real mutation approved or run |

This inventory summarizes existing documentation and CI. No new tests were executed. Provider acceptance remains open. The existing staging project is not established as disposable. No application source or hosted systems were changed during the local review.

## Functional acceptance checklist

Reference: [provider acceptance gate](https://github.com/Ahmed77khaled/electronics-2nd-year-materials/blob/30936417c84cecb1b1102520a03cbe2d0c056d6d/docs/V2_03_04_PROVIDER_ACCEPTANCE_GATE.md). The [V2-04 CI job](https://github.com/Ahmed77khaled/electronics-2nd-year-materials/actions/runs/50274394386/job/155064531008) passed on the candidate. Its documented fixtures use synthetic provider responses.

| Case | Existing functional evidence | Actual provider acceptance |
| --- | --- | --- |
| S01 inventory | Synthetic paginated tree and saved snapshot | Unverified |
| S02 changes | Synthetic move, rename, checksum and duplicate cases | Unverified |
| S03 partial scan | Synthetic partial observation; absence is suppressed | Unverified |
| S04 schedule | Injected clock and due-time fixture | Real elapsed time unverified |
| S05 retry | Simulated transport failures and retry intervals | Real provider behavior unverified |
| S06 heartbeat | Fixture stale-heartbeat scenario | Real worker unverified |
| S07 recovery | Fixture manual recovery | Real provider recovery unverified |
| S08 apply and restore | Disposable database batch and reversal fixtures | No real application approved or run |

See [apply](https://github.com/Ahmed77khaled/electronics-2nd-year-materials/blob/30936417c84cecb1b1102520a03cbe2d0c056d6d/docs/V2_04_APPLY.md) and [batch history](https://github.com/Ahmed77khaled/electronics-2nd-year-materials/blob/30936417c84cecb1b1102520a03cbe2d0c056d6d/docs/V2_04_BATCH_HISTORY.md) for the documented limits. The browser's mock review screen does not demonstrate a live provider connection.

No new runtime, provider write or database operation was performed during this review. All real-provider cases remain open. A separate disposable environment and explicit approval for any mutation remain necessary under the handoff.

### CI step-level confirmation

GitHub's job metadata for [155064531008](https://github.com/Ahmed77khaled/electronics-2nd-year-materials/actions/runs/50274394386/job/155064531008) reports the step “Exercise isolated Drive scan, mapping, persistence and review on PostgreSQL 17” successful at `30936417c84cecb1b1102520a03cbe2d0c056d6d`. This is step-level evidence; separate individual pass results for each S-case were not extracted. No CI rerun was requested.

## Supplemental offline functional check

Executed `node --test qa/v2-03-04-local/supplemental.test.mjs` with Node `v24.18.0`. Result: 5 passed, 0 failed, 0 skipped. The standalone fixture checks baseline-order independence, simultaneous move and rename with Arabic names, combined digest review, partial-observation absence suppression and input preservation.

The original local test copies were taken from candidate `30936417c84cecb1b1102520a03cbe2d0c056d6d`. Their Git blob IDs were verified against GitHub before execution.

| Module | Git blob ID |
| --- | --- |
| `v2-drive-inventory.mjs` | `dac7437165bf64d2cbd242b866e0daf464fc07b2` |
| `v2-drive-proposals.mjs` | `131f3f4baf4c38565f56c4a4b1910f82861f5ac4` |

Only the pure proposal transformation was invoked. No reader, HTTP request, database, application runtime or provider mutation was started. These supplemental checks do not establish end-to-end provider acceptance. The original local fixture used verified source copies. This repository version imports the unchanged candidate modules directly.

## Local prerequisite inventory

The current shell resolves Node `v24.18.0` and Git `2.55.0.windows.2`. `Get-Command` did not resolve `docker` or `supabase` on PATH. This is a command availability check only. It does not establish whether those tools are installed elsewhere. No service was started and no installation was attempted.

The documented PostgreSQL/Supabase integration cannot be initiated with the currently resolved tools. A separate approved disposable environment is still needed for real-provider acceptance. The existing staging project must not be treated as disposable.

## Approved local synthetic workflow

After the owner approved a temporary local test environment with synthetic data, an offline Node workflow was executed in `qa/v2-03-04-local/`. It uses the candidate's scan, proposal preparation and save orchestration with in-memory reader and RPC doubles. No Google Drive request, hosted database, application server or deployed runtime was started. PostgreSQL/Supabase integration remains unverified locally.

Command: `node --test qa/v2-03-04-local/workflow.test.mjs qa/v2-03-04-local/orchestration.test.mjs`.

Result: **8 passed, 0 failed, 0 skipped**. [Captured output](../qa/v2-03-04-local/local-workflow-results.log). Tests cover paginated inventory, nested folders, move and rename mapping, duplicates, partial scans, preparation and retained-envelope ordering, uncertain save without automatic resubmission, and explicit replay against the test double. The double does not establish actual database durability or idempotency.

Additional candidate modules were copied and verified against GitHub's blob IDs at `30936417c84cecb1b1102520a03cbe2d0c056d6d`:

| Module | Git blob ID |
| --- | --- |
| `v2-drive-baseline.mjs` | `70f2e5f7d4a54dd0caf3ce5947c7bd73b2bc731b` |
| `v2-drive-sync.mjs` | `45ef8dc820de3bc8ec71b80e0b36025c1bf2b166` |

The synthetic registry, commit reference and RPC receipts in the test are fixtures. They are not evidence of a live scan, actual PostgreSQL execution, or V2-03 upload acceptance. Application source remains unchanged.

## Local V2-03 batch workflow

After the owner approved local synthetic testing, the candidate's batch planner was evaluated without mounting the UI or enabling transport. The local copy of `upload-batch.js` matches Git blob `0f253aba5c88421af6f6180d5876115afbda661f` at the candidate SHA.

Command: `node --test qa/v2-03-04-local/upload-batch.test.mjs`.

Result: **4 passed, 0 failed, 0 skipped**. [Output](../qa/v2-03-04-local/upload-batch-results.log). The tests cover parent-first Arabic folder planning, synthetic parent IDs, stopping after an uncertain response, and cancellation between items. No real file was uploaded.

The shell also did not resolve `psql`, `postgres`, `initdb`, `pg_ctl`, `docker` or `supabase`. No PostgreSQL/Supabase service was started. Actual database integration, browser-to-provider upload and Drive acceptance remain unverified. The local test doubles cannot establish those results.

## Local file preparation

Executed `node --test qa/v2-03-04-local/file-preparation.test.mjs`: **4 passed, 0 failed, 0 skipped**. [Captured output](../qa/v2-03-04-local/file-preparation-results.log). The fixture uses synthetic `File` objects to check stable manifest ordering, byte counts and SHA-256 values, progress, and changed-length handling. No transfer was invoked.

The candidate's `upload-client.js` copy matches Git blob `908a5e714ca7433acad97c108f2ab8d04bb301a9`. The test runs its preparation function with Node Web Crypto and does not exercise a real browser or provider.

## Scheduled workflow and consolidated run

`node --test qa/v2-03-04-local/scheduled-workflow.test.mjs` passed **2/2**. The fixture runs the candidate scheduler through a synthetic scan and in-memory save, then an idle poll. It also checks that an unconfirmed tick waits for the next simulated poll. The clock is simulated, so real elapsed timing was not measured.

The scheduler and manual orchestration copies match candidate Git blobs `157bd3ecfc2d46d7e2e81eb79da81678dd18fe7d` and `67d4298c9a9af8b5ee0b527e3b598929600235c0`, respectively.

The consolidated command ran all six local test files together:

```text
node --test qa/v2-03-04-local/supplemental.test.mjs qa/v2-03-04-local/workflow.test.mjs qa/v2-03-04-local/orchestration.test.mjs qa/v2-03-04-local/upload-batch.test.mjs qa/v2-03-04-local/file-preparation.test.mjs qa/v2-03-04-local/scheduled-workflow.test.mjs
```

**23 passed, 0 failed, 0 skipped.** [Consolidated output](../qa/v2-03-04-local/all-local-results.log). The total includes the earlier local checks; it is not 23 additional tests. All provider, database and clock interactions are doubles. No production, deployment, merge, runtime activation or V2-05 work occurred. Real provider and PostgreSQL/Supabase acceptance remain open.

## Repository handoff

This branch adds documentation, synthetic test fixtures and logs only. Tests in `qa/v2-03-04-local/` import the candidate modules directly. The candidate parent is `30936417c84cecb1b1102520a03cbe2d0c056d6d`. No provider acceptance or release is claimed.

## Local verification continuation (2026-12-18)

- **Verified base SHAs before execution:**
  - `codex/v2-03-04-local-evidence`: `025011760765a99e0f81cfaf6867e1890c33ecb9`
  - PR #41 (`fix/v2-rpc-business-conflicts`): `8b86dfcb00e5f40c81d16b36ed053098756f7991`
  - PR #42 (`fix/v2-local-upload-session-auth`): `30936417c84cecb1b1102520a03cbe2d0c056d6d`
  - `main`: `0f1c8540a82027f2913d4720d578f721c216f92e`
- **Local tool availability:** `node` v24.18.0, `git` 2.55.0.windows.2, `gh` 2.96.0, Google Chrome (headless). `docker`, `supabase`, `psql`, `postgres`, `pg_ctl`, and `initdb` are not installed on this machine, so local PostgreSQL 17 / Supabase CLI stacks could not be started locally.
- **Repository Node & catalog suite:** Executed all 27 Node test scripts from `.github/workflows/portal-tests.yml` (`node-tests` job) plus `node scripts/build-portal.js --check` against `025011760765a99e0f81cfaf6867e1890c33ecb9`: **28/28 passed, 0 failed**.
- **Headless Chrome browser smoke suite:** Executed all 5 V2 mock-mode browser fixtures (`tests/v2-02-academic-browser.html`, `tests/v2-03-material-browser.html`, `tests/v2-03c-upload-browser.html`, `tests/v2-03-upload-panel-browser.html`, `tests/v2-04-review-browser.html`) with Chrome `--headless=new --window-size=390,844`: **5/5 passed (`V2_BROWSER_PASS`)**.
- **Apply & rollback synthetic lifecycle (`qa/v2-03-04-local/apply-restore-lifecycle.test.mjs`):** Verified single-item review → approve → apply → restore (rollback) → `PT409` stale-revision and double-restore conflict refusal, plus batch apply → `driveHistory` → whole-batch `restoreDriveOperation` undo → duplicate-undo `PT409` refusal against `js/admin/contract.js` + `js/admin/mock-adapter.js`: **2/2 passed**.
- **Consolidated synthetic QA suite:** Executed all 8 test files in `qa/v2-03-04-local/` covering file preparation, batch planning, inventory matching, review, save orchestration, simulated scheduling, acceptance fixture dry run, and apply/rollback: **26/26 passed, 0 failed, 0 skipped**. [Consolidated log](../qa/v2-03-04-local/consolidated-local-results.log).
- **Remaining blockers (unchanged):** No live Google Drive requests, hosted database writes, migrations, runtime activations, deployments, merges, or V2-05 work were performed. Real provider acceptance remains blocked pending an owner-approved disposable test environment (separate from `electronics-materials-staging`), confirmed test application identity/permissions on `Electronics V2 Testing`, and explicit approval for the bounded fixture write.

## Local PostgreSQL / Supabase feasibility check (from `48230dcecca2ed6afe8f83d4b67fa3c6f5ec8728`)

- **Result:** Cannot run local PostgreSQL 17 or local Supabase CLI stack on this Windows host right now.
- **Verified host checks:**
  - `Docker Desktop` (`C:\Program Files\Docker\Docker\Docker Desktop.exe` and `docker.exe`): not installed.
  - `PostgreSQL` (`C:\Program Files\PostgreSQL`, `C:\Program Files (x86)\PostgreSQL`, `psql`, `postgres`, `pg_ctl`, `initdb`): not installed.
  - `Supabase CLI`: not installed.
  - `WSL`: `wsl.exe` exists, but `wsl -l -v` reports no installed Linux distributions.
  - `winget`: available (`C:\Users\msi\AppData\Local\Microsoft\WindowsApps\winget.exe`).
- **Why remaining unrun tests are blocked locally:** `tests/test-v2-drive-sync-e2e.mjs`, `tests/test-v2-upload-e2e.mjs`, `tests/test-v2-local-supabase-smoke.mjs`, `tests/test-v2-local-material-auth.mjs`, `tests/test-v2-local-upload-auth.mjs`, and `supabase/tests/*/run.sh` require Docker (`V2_FIXTURE_CONTAINER` / PG17 container) and/or `supabase start` (`http://127.0.0.1:54321`) + Bash.
- **Missing tools needed for local DB execution:**
  1. **Docker Desktop** (with WSL2 backend enabled and a Linux distro, e.g. `wsl --install`) — required by both `supabase start` and all `supabase/tests/*/run.sh` PG17 fixture scripts.
  2. **Supabase CLI** (e.g., `v2.98.2` as used in CI) — required for `supabase/tests/v2-local-smoke/run.sh`.
  3. **Git Bash / WSL Bash** — required to execute `supabase/tests/*/run.sh`.
- **Additional requirements for real Google Drive acceptance:**
  1. A non-secret reference to an owner-approved disposable test Supabase/database environment (never `electronics-materials-staging`).
  2. Confirmation from the authorized operator that the test application OAuth/service identity is configured and scoped to `Electronics V2 Testing` only.
  3. Explicit owner approval to enable the temporary test runtime and run the single-file fixture `v2-acceptance-fixture-01.txt` (upload + readback comparison, no automatic retry).

## Local PostgreSQL 17 Docker fixture execution (2026-12-18)

With owner approval, Docker Desktop (`4.103.0`, Docker Engine `29.10.2`, WSL2 backend) was installed on `D:\Docker` with WSL2 data root on `D:\DockerData\wsl` (no Windows reboot required; `com.docker.service` started).

Executed all 11 V2-03 and V2-04 disposable PostgreSQL 17 (`postgres:17`) fixture suites via Git Bash against `8e3eefb4eb138d32ba8721786cb4e05b6905a48d`:
- `supabase/tests/v2-03a/run.sh` — **PASS**
- `supabase/tests/v2-03c2/run.sh` — **PASS**
- `supabase/tests/v2-03c2b/run.sh` — **PASS**
- `supabase/tests/v2-03c2c/run.sh` — **PASS**
- `supabase/tests/v2-03c2d/run.sh` — **PASS**
- `supabase/tests/v2-03c2e/run.sh` — **PASS**
- `supabase/tests/v2-03-upload-ui/run.sh` — **PASS**
- `supabase/tests/v2-03-reconciliation/run.sh` — **PASS**
- `supabase/tests/v2-03-e2e/run.sh` — **PASS** (cross-layer client/runtime/broker + PG17 + synthetic Drive/Auth HTTP)
- `supabase/tests/v2-04-snapshot/run.sh` — **PASS**
- `supabase/tests/v2-04-sync/run.sh` — **PASS** (51 registry IDs + 3 file IDs, 5/8 generations, apply/restore, atomic batches, scheduler)

**Result:** **11/11 passed, 0 failed.**

### Remaining local stack note
- `supabase/tests/v2-local-smoke/run.sh` (full multi-container `supabase start` stack) was not run locally because `Supabase CLI` is not installed and `D:\` currently has `4.98 GB` free after pulling `postgres:17` (a full `supabase start` stack requires additional image storage). That suite previously passed on GitHub Actions for PR #42 (`30936417c84cecb1b1102520a03cbe2d0c056d6d`, 22/22).
- No production data, `electronics-materials-staging`, Google Drive writes, merges, deployments, or V2-05 work were performed.

## Separate acceptance DB setup (`rudbosmvjphqioqkusiz`, 2026-12-18)

With explicit owner confirmation, the isolated V2-03/04 candidate schema was applied to the separate acceptance project `electronics-v2-acceptance` (`rudbosmvjphqioqkusiz`):
- Pre-check confirmed `0` tables in `public`.
- Applied `batch1.sql` (`material-baseline.sql`, `v2-01c`, `v2-02b`, `v2-03a`) and `batch2.sql` (`v2-03c2`..`v2-03-upload-reconciliation`): both returned `HTTP 201` / `Success. No rows returned`.
- Applied `batch3-v2-04.sql` (`v2-03-upload-e2e`, `v2-04-snapshot-review`, `v2-04-drive-sync`, `v2-04-manual-sync`, `v2-04-apply`, `v2-04-batch`, `v2-04-schedule`) via owner SQL Editor run: returned `Success. No rows returned`.
- **Real read-only Google Drive check (PASS):** Deployed isolated Edge Function `v2-drive-acceptance` to `rudbosmvjphqioqkusiz` using the dedicated Service Account secret (`e2ym-v2-test`). Read-only request returned `ok: true`, `mode: "read_only"`, folder name `Electronics V2 Testing`, `mimeType: "application/vnd.google-apps.folder"`, `trashed: false`, `file_count: 0`. No folder ID, URL, or credentials are recorded here.
- **Single-file upload acceptance check (`v2-acceptance-fixture-01.txt`, initial SA attempt — BLOCKED):** Attempted once via `v2-drive-acceptance` using Service Account (`action: "write_fixture"`). Google Drive returned `HTTP 403` / `reason: "storageQuotaExceeded"`: *"Service Accounts do not have storage quota. Leverage shared drives, or use OAuth delegation instead."*
- **Single-file upload & readback acceptance check (`v2-acceptance-fixture-01.txt`, OAuth 2.0 — PASS):** Switched `v2-drive-acceptance` on `rudbosmvjphqioqkusiz` to OAuth 2.0 refresh token (`GDRIVE_CLIENT_ID`, `GDRIVE_CLIENT_SECRET`, `GDRIVE_REFRESH_TOKEN`), enabled Google Drive API on the test Cloud project, and shared `Electronics V2 Testing` with the test OAuth account as Editor. Response: `ok: true`, `mode: "write_fixture"`, `name: "v2-acceptance-fixture-01.txt"`, `mimeType: "text/plain"`, `expected_size: 48`, `actual_size: 48`, `expected_sha256: "7f260c60899c6c69be2d209d19dcf57adb8d53b956a12f08f15bb1a3fcadf2c3"`, `actual_sha256: "7f260c60899c6c69be2d209d19dcf57adb8d53b956a12f08f15bb1a3fcadf2c3"`, `sha256_match: true`. No credentials, tokens, or private folder IDs are recorded here.
- **Security follow-up:** Rotate/reset the temporary test OAuth client secret and refresh token used during interactive setup.
- **Owner decision (2026-12-18):** Approved closing V2-03 and V2-04 pilot acceptance based on the verified local suites (26/26 synthetic, 28/28 Node, 5/5 headless Chrome, 11/11 PG17 Docker) and the real `Electronics V2 Testing` read-only + `v2-acceptance-fixture-01.txt` OAuth upload/SHA-256 readback check.
- **V2-05 pre-implementation UX review approved:**
  1. Hierarchical folder tree navigation (subject → lectures/sheets/exams → files) with breadcrumbs.
  2. Inline PDF preview inside the portal with a direct download button; external links (YouTube/Drive) open in a new tab.
  3. Unified Arabic search bar at the top with quick filter chips (All / PDF / Videos / Exams) optimized for mobile and desktop.
- **Remaining stages:** 6 of 10 (`V2-05` through `V2-10`).
