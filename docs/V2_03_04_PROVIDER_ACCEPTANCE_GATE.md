# V2-03 / V2-04 provider acceptance gate — 2026-12-18

## Verified starting point

- Main: [0f1c854](https://github.com/Ahmed77khaled/electronics-2nd-year-materials/commit/0f1c8540a82027f2913d4720d578f721c216f92e), merged Project Brain #11, not the V2 stack.
- Candidate: [PR #37](https://github.com/Ahmed77khaled/electronics-2nd-year-materials/pull/37), head `fa1081fc21b4327e9c035eb385741b579c1870cd`. Independently retrieved push [run 50218922256](https://github.com/Ahmed77khaled/electronics-2nd-year-materials/actions/runs/50218922256): completed, 21/21 successful jobs, no skipped, failed or pending jobs. Local 51/51 and Chromium four-width evidence is recorded in the PR comment, not rerun in this handoff.
- Read-only project inventory across both connected Supabase accounts found no separate active Electronics disposable project. The only active Electronics target is `electronics-materials-staging` (the existing portal config points to it). Do not use it as a disposable sandbox. Other projects are unrelated or inactive; do not repurpose them.
- No live Pages smoke, real Google OAuth/JWT, Drive write/readback, hosted worker, or provider permission validation was performed in this handoff.

## Entry gate (all required before any provider write)

- [ ] Owner approves a distinct disposable Supabase project and a dedicated temporary Drive root and test identity. Record project reference and root ID in private evidence, never credentials in Git.
- [ ] Compare the target project against the portal config and stop on equality. Confirm isolated test identities, no student data, and explicit cost/quota approval.
- [ ] Confirm access is limited to the test root; verify approved scopes and identity, including denied access outside the root. Establish a backup and cleanup policy for fixture data only.
- [ ] Establish schema baseline from the candidate and migration history. Never replay migration 009 or arbitrary legacy migrations on an existing database.
- [ ] Run current-head CI; all required jobs must be successful before advancing. Keep runtime and scheduler disabled by default.

## V2-03 real-provider acceptance matrix

| ID | Scenario | Acceptance |
|---|---|---|
| U01 | Real test admin session and non-admin/expired session | Admin succeeds; non-admin/expired denied; no writes |
| U02 | Single PDF plus nested folder manifest | Verified Drive IDs/parent/name/size/hash; same stable metadata IDs |
| U03 | Multi-chunk upload, interrupted connection and resume | Offset reconciles with provider; no duplicate objects/chunks |
| U04 | Lost acknowledgement after successful transfer | Probe exact reserved ID and verify before replay; no speculative recreation |
| U05 | Pause/resume/cancel and quota recovery | Guarded transitions, uncertain state retained for operator, no automatic deletion |
| U06 | Cross-root and unauthorized requests | Denied; no provider request outside approved root |
| U07 | Material lifecycle and visibility | Draft/hidden/archived items remain unavailable to students; explicit publication policy still required |

## V2-04 real-provider acceptance matrix

| ID | Scenario | Acceptance |
|---|---|---|
| S01 | Recursive read-only baseline against approved fixture tree | Exact IDs and parent relationships; no implicit changes |
| S02 | Add/rename/move/duplicate and repeat scan | Accurate review suggestions; repeated scan idempotent |
| S03 | Partial scan or permissions revoked | No implied deletion; permission hold; admin sees safe reason |
| S04 | Real elapsed schedule | Disabled initially; enabled explicitly; one dispatch per due scope; no duplicate manual/scheduled jobs |
| S05 | Transient failure | One-minute then five-minute retry, then normal cadence; no immediate replay after ambiguous acknowledgement |
| S06 | Worker stop/restart and stale heartbeat | Warning after threshold; fenced claims recover safely |
| S07 | Manual recovery after permission restored | Success clears hold; monitoring timestamps and next due are correct |
| S08 | Review, batch application and rollback | Explicit reviewed approval only; atomic draft change; audited reversal; no legacy mutation or publication |
| S09 | Real auth and scope restrictions | Student/anon denied admin and service RPCs; no secret exposure |

Use controlled fault injection for provider throttling rather than deliberately exhausting quotas; distinguish injected from actual provider evidence. Use real elapsed time for schedule/heartbeat acceptance, unlike PG17 due-date adjustment in #37. Record test ID, commit, environment, timestamps, expected/actual result, sanitized logs, and PASS/FAIL/BLOCKED. No test may be counted as passed while blocked or skipped. On failure stop the batch, disable the isolated schedule, retain audit evidence, and investigate; do not touch live resources.

## Exit gate

Both matrices must pass on the same approved candidate and disposable environment. Release is a separate decision: live baseline, backup, real browser/Pages and OAuth verification, migration provenance, operational recovery, rollback plan, owner approval. V2-01/02 implemented in isolated scope only; V2-03/04 remain open, and V2-05–10 remain pending. No new phase until current-head CI succeeds. This document is preparation, not evidence that real-provider acceptance has run.
