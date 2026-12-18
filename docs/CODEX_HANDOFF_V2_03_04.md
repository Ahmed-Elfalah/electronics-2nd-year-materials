# Codex Handoff — Platform V2-03 / V2-04
Date: 2026-12-18
Repository: https://github.com/Ahmed77khaled/electronics-2nd-year-materials
Owner: Ahmed77khaled

## Mission and hard stop
Continue the isolated implementation and acceptance work for **V2-03 Material Manager / Upload** and **V2-04 Google Drive Sync**. Do not begin V2-05. The owner requires a hard stop after V2-03/04 for a joint review of the existing student journey and co-design of UX before any V2-05 implementation.

Use GitHub account **Ahmed77khaled**. Use designated Supabase testing identity **Fel7o6**. Never reveal or commit passwords, service-role keys, OAuth secrets, refresh tokens, JWTs, or other credentials. Keep all testing isolated from student/live data. Do not deploy hosted SQL, activate upload runtime/UI, register a runtime, publish materials, merge PRs, or change production settings. No automatic retries of provider operations. Document every change, decision, failure, and recovery. A gate passes only when all 22 required CI jobs succeed on the exact current PR head; skipped jobs are not successes.

## Dedicated Google Drive test folder
The owner confirms the test folder was already shared: **Electronics V2 Testing**. The exact URL/ID was redacted in the retrievable conversation history and is not reproduced here. Recover the original shared URL from the owner's earlier conversation. If Codex cannot access it, stop before any provider request and ask the owner to paste the folder URL. Never guess or substitute a folder. Confirm exact folder ID, owner, OAuth identity, and effective least-privilege permissions before any test. Begin read-only.

Previously identified Supabase project: `electronics-materials-staging`, project ref `qgcabhbwlzalvfqpdzfl`. Do not assume this is a disposable test project or use it for experiments without explicit owner authorization. No secrets are included here.

## Verified PR baseline

### PR #41 — parent
- https://github.com/Ahmed77khaled/electronics-2nd-year-materials/pull/41
- Parent/base SHA for PR #42: `8b86dfcb00e5f40c81d16b36ed053098756f7991`
- Push run: https://github.com/Ahmed77khaled/electronics-2nd-year-materials/actions/runs/50224935169

### PR #42 — native local upload/session authorization
- https://github.com/Ahmed77khaled/electronics-2nd-year-materials/pull/42
- Branch: `fix/v2-local-upload-session-auth`
- Base branch: `fix/v2-rpc-business-conflicts`
- Current verified head at handoff preparation: `30936417c84cecb1b1102520a03cbe2d0c056d6d`
- Exact-head push workflow: https://github.com/Ahmed77khaled/electronics-2nd-year-materials/actions/runs/50274394386
- Result: **22/22 successful, 0 failed, 0 skipped**.
- PR is open, Draft, and unmerged. Keep it that way unless the owner explicitly instructs otherwise.
- Verification comment (recorded once): https://github.com/Ahmed77khaled/electronics-2nd-year-materials/pull/42#issuecomment-7837484857

Re-fetch PR #41/#42 and verify current heads and run SHA before continuing. If PR #42 head has changed, the above 22/22 no longer proves the new head.

### What PR #42 proves
The disposable local Supabase CLI stack passed:
- Real local Supabase Auth users, signed JWTs and native `auth.sessions` session binding.
- Admin / student / anonymous authorization separation.
- Root-bound reservation and exact idempotent replay.
- Owner pause/resume and stale revision rejection (`PT409` / HTTP 409).
- Service-only broker claim/finish fencing.
- Encrypted-shape session checkpoint persistence without exposing the envelope in owner status.
- Revoked-session denial.
- Existing local Auth/RLS and academic/material RPC checks in the same smoke job.

This is local Supabase RPC/auth evidence only. It is **not** proof of real Google Drive access, provider permission/readback, browser upload, or production readiness. Synthetic provider/root IDs were used; no Google Drive HTTP call was made.

Earlier correction runs (historical only):
- 50272278639: 21/22; SQL dependency ordering failed before upload assertions.
- 50272755801: 21/22; test incorrectly expected anonymous authorization to return null; actual anonymous EXECUTE denial was correct (HTTP 401 / SQLSTATE 42501).
- 50273256936: 21/22; local smoke omitted the upload session wrapper patch required by reconciliation.
- Final corrected head: 50274394386, 22/22.

## V2-03 — Material Manager / Upload
Locally verified: isolated candidate SQL/auth/session RPC integration above.

Still open:
1. Resolve the owner's exact **Electronics V2 Testing** folder URL/ID and verify owner/permissions.
2. Confirm the dedicated test identity and least-privilege access to that folder only.
3. Audit candidate RPCs, deterministic conflict handling, state transitions, content validation, and recovery semantics.
4. Verify real provider permission checks and safe metadata readback without exposing credentials or file contents.
5. Run authenticated browser-to-Drive E2E using synthetic test files in the approved test folder only.
6. Verify idempotency, cancellation, partial failure, retry boundaries, orphan cleanup, pause/resume, and operator reconciliation.
7. Keep upload runtime disabled unless a later activation step is explicitly authorized.

## V2-04 — Google Drive Sync
Existing docs to read:
- `docs/V2_04_ISOLATED_DRIVE_SYNC.md`
- `docs/V2_04_MANUAL_SYNC.md`
- `docs/V2_04_APPLY.md`
- `docs/V2_04_BATCH_HISTORY.md`
- `docs/V2_04_SCHEDULE.md`
- `docs/V2_04_REVIEW_UI.md`

Isolated scan/review, manual sync, staged approval, draft apply/restore, atomic batches, and opt-in scheduling/monitoring have candidate work documented. **Real provider acceptance remains open**; do not infer readiness from mock/fixture tests.

Acceptance sequence:
1. Confirm approved Drive folder and identity, read-only scope first.
2. Inventory files/folders without mutation; record deterministic snapshot and safe metadata only.
3. Verify scan-to-review mapping and stable resource IDs; detect additions, changes, moves, renames and deletions without applying them.
4. Verify manual sync and staged approval; no unattended writes.
5. Verify per-item apply, atomic batches, reversible operations, audit history and conflict refusal using synthetic objects in the test folder.
6. Verify scheduling remains opt-in, bounded, observable and permission-aware; never enable against production.
7. Verify provider readback after every approved test mutation and test compensating recovery/undo.
8. Test permission loss, revoked credentials, rate limits, network interruption, duplicate delivery and partial failure safely.
9. Complete evidence-based risk review and obtain owner approval before any provider mutation.

## Monitoring / tracking — cross-cutting top priority
Audit V2-03/04 for attributable, time-ordered, deduplicated events for supported in-platform navigation (level/term/course/folder), file opens, searches, download attempts and verified outcomes, PDF interactions, auth/session activity, admin changes, uploads, scans, review decisions, failures, retries and cancellations where applicable.

- Distinguish client intent from server-confirmed outcomes.
- Distinguish confirmed results from estimates and external handoffs.
- Preserve stable resource/user/session correlation IDs and authorized timelines.
- Keep anonymous activity separate.
- Apply data minimization, transparent notice, retention rules and role-scoped access.
- Never log credentials, JWTs, file contents, unrelated device/off-platform activity, or unnecessary personal data.
- Audit gaps before closing V2-03/04; do not claim telemetry is complete without implementation and tests.

## First actions for Codex
1. Fetch PR #41/#42, branches, and workflow runs. Confirm PR #42 current head and that run 50274394386 belongs to SHA 30936417c84cecb1b1102520a03cbe2d0c056d6d.
2. Read `PROJECT_BRAIN.md`, `PLATFORM_V2_PLAN.md`, `docs/V2_LOCAL_SUPABASE_SMOKE.md`, and all V2-03/V2-04 documents listed above.
3. Recover the exact previously shared Drive test-folder URL/ID. If unavailable, ask the owner for it; do not guess.
4. Inspect connected Google Drive/OAuth identity without displaying secrets. Confirm access is limited to the intended test folder. Start read-only.
5. Produce an acceptance matrix: requirement, implementation location, test method, evidence link, status (verified / failed / blocked / not tested), owner approval needed.
6. Review security/data integrity before provider mutation. No live changes.
7. Before any real Drive write/upload/move/rename/delete, scheduled run, hosted SQL change, UI activation, or deployment, present exact proposed test, target folder, identity, permissions, rollback and expected evidence; wait for owner approval.
8. After each approved isolated batch, update docs and run full CI on the exact resulting head. Do not auto-rerun.
9. Stop after V2-03/04 acceptance. Prepare a UX review package; do not start V2-05.

## Stop conditions
Stop and report if the Drive URL/ID is unavailable or ambiguous; OAuth identity/scope exceeds the approved folder; any step touches live/student data or hosted staging without approval; provider mutation cannot be read back or reversed; any CI job fails/is skipped/belongs to another SHA; a test risks exposing secrets/tokens/file content/personal data; or a proposed change enables runtime/UI, publication, deployment, merge, or V2-05.

## Owner context
- Test Drive folder name: **Electronics V2 Testing** (shared earlier; exact URL/ID unavailable in this extracted handoff).
- Supabase test identity: **Fel7o6**.
- Staging project reference: `electronics-materials-staging` / `qgcabhbwlzalvfqpdzfl`; do not treat it as disposable.
- Hard stop before V2-05 is owner-approved and mandatory.
- Every change/decision/problem must be documented.

## Suggested Codex kickoff prompt
> Continue V2-03/V2-04 in Ahmed77khaled/electronics-2nd-year-materials using this handoff as binding context. First verify current PR #41/#42 heads and exact-head CI; read the listed project docs. Recover the previously shared **Electronics V2 Testing** Drive folder URL/ID; if it is not available in this conversation, ask me for the link and do not guess. Use Fel7o6 only for isolated testing, never expose secrets, and never touch student/live data or hosted staging without explicit approval. Begin with read-only Drive permission and metadata verification, then prepare an evidence-backed acceptance matrix. Do not perform any provider mutation until you show me the exact proposed test, target folder, identity, permissions, rollback, and expected evidence and receive approval. Document every step. No deployment, publication, runtime/UI activation, merge, automatic retry, or V2-05.
