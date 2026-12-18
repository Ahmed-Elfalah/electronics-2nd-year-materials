# Continuation Handoff — V2-03 / V2-04 Acceptance

**Date:** 2026-12-18  
**Repository:** `https://github.com/Ahmed77khaled/electronics-2nd-year-materials`  
**Evidence Branch:** `codex/v2-03-04-local-evidence`  
**Base Candidate PRs:**
- PR #41 (`fix/v2-rpc-business-conflicts`, OPEN): `8b86dfcb00e5f40c81d16b36ed053098756f7991`
- PR #42 (`fix/v2-local-upload-session-auth`, OPEN): `30936417c84cecb1b1102520a03cbe2d0c056d6d` (22/22 CI passed)
- `main`: `0f1c8540a82027f2913d4720d578f721c216f92e`

---

## 1. What is already verified (do not re-run unless code changes)

All isolated local and synthetic checks passed on `codex/v2-03-04-local-evidence`:
- **Synthetic QA suite (`qa/v2-03-04-local/`):** **26/26 passed** (file preparation, batch planning, inventory matching, review, save orchestration, simulated scheduling, acceptance fixture dry run, and `applyDriveChange` / `applyDriveBatch` / `restoreDriveOperation` rollback + `PT409` conflict refusal). Log: `qa/v2-03-04-local/consolidated-local-results.log`.
- **Repository Node & catalog suite:** **28/28 passed** (27 Node test scripts from `.github/workflows/portal-tests.yml` + `node scripts/build-portal.js --check`).
- **Headless Chrome mock-mode UI smoke:** **5/5 passed** (`V2_BROWSER_PASS` for `v2-02-academic-browser.html`, `v2-03-material-browser.html`, `v2-03c-upload-browser.html`, `v2-03-upload-panel-browser.html`, `v2-04-review-browser.html`).
- **Local disposable PostgreSQL 17 Docker fixtures:** **11/11 passed** (`v2-03a`, `v2-03c2`, `v2-03c2b`, `v2-03c2c`, `v2-03c2d`, `v2-03c2e`, `v2-03-upload-ui`, `v2-03-reconciliation`, `v2-03-e2e`, `v2-04-snapshot`, `v2-04-sync`).
- **Not run locally:** `supabase/tests/v2-local-smoke/run.sh` (`supabase start` stack) — `Supabase CLI` is not installed locally and `D:\` has `4.98 GB` free (this suite already passed 22/22 in GitHub Actions for PR #42).

Local host notes:
- `Docker Desktop` (`4.103.0`, WSL2 backend) is installed at `D:\Docker` with data root `D:\DockerData\wsl`.
- Clean isolated repo checkout used for evidence: `C:\Users\msi\.gemini\antigravity\scratch\e2ym-v2-03-04`. (Do not touch `C:\Users\msi\.gemini\antigravity\scratch\electronics-2nd-year-materials` which has separate uncommitted work.)

---

## 2. Separate acceptance environment (created by owner, pending confirmation)

The owner created a dedicated, isolated Supabase project for acceptance testing:
- **Project name:** `electronics-v2-acceptance`
- **Project ref:** `rudbosmvjphqioqkusiz`
- **Google Drive test folder:** `Electronics V2 Testing` (link shared privately with the owner; **never** commit the folder URL/ID or any credentials to GitHub).

---

## 3. Exact next steps (stop gate before any write)

Before executing anything against `electronics-v2-acceptance` (`rudbosmvjphqioqkusiz`) or Google Drive:
1. **Confirm Drive identity & least-privilege scope:** Ask the owner/operator to confirm that the test application identity (Service Account or OAuth) is configured and restricted to `Electronics V2 Testing` only.
2. **Confirm explicit owner approval** for:
   - Applying only the isolated V2-03/04 candidate patches to `electronics-v2-acceptance` (`rudbosmvjphqioqkusiz`).
   - Running a **read-only** Drive check on `Electronics V2 Testing` first.
   - Running the single-file bounded acceptance fixture (`v2-acceptance-fixture-01.txt`: upload + metadata/byte readback comparison, no automatic retry).
3. **Document results** on `codex/v2-03-04-local-evidence` (with private IDs/secrets redacted).
4. **Hard stop after V2-03/04:** Do **not** start `V2-05` until V2-03/04 acceptance is closed and the owner completes the student-journey UX review.

---

## 4. Non-negotiable constraints

- Never touch `electronics-materials-staging` (`qgcabhbwlzalvfqpdzfl`), production, or student data.
- Never commit secrets, JWTs, service-role keys, OAuth secrets, or private Drive folder IDs/URLs to GitHub.
- Never merge to `main`, force-push, deploy, or enable production/scheduled runtimes.
- Remaining stages: **8 of 10** (`V2-03` through `V2-10`).

---

## 5. Copy-paste prompt for the next AI

```text
Continue V2-03/V2-04 acceptance in Ahmed77khaled/electronics-2nd-year-materials from branch `codex/v2-03-04-local-evidence`.
First read `docs/V2_03_04_CONTINUATION_HANDOFF.md`, `docs/V2_03_04_LOCAL_QA.md`, and `docs/V2_REMAINING_GATES.md`.
Do not re-run the already-passing local synthetic/Node/Chrome/PG17 suites unless code changes.
The owner created separate acceptance project `electronics-v2-acceptance` (ref: `rudbosmvjphqioqkusiz`).
Before any hosted SQL, runtime activation, or Google Drive read/write:
1. Confirm with the owner that the Drive test identity is scoped to `Electronics V2 Testing` only.
2. Obtain explicit approval to apply V2-03/04 candidate patches to `rudbosmvjphqioqkusiz`, run a read-only Drive check first, and then run `v2-acceptance-fixture-01.txt`.
Never touch `electronics-materials-staging`, student data, or `main`. Never commit secrets or private folder IDs. Do not start V2-05.
```
