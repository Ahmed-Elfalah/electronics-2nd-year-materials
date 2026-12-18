# V2-02B — Academic draft lifecycle

Candidate on feature/v2-02b-academic-lifecycle, stacked on PR #16. Prior V2-02A CI verified 5/5 (50198992775). No hosted writes.

## Decisions
- Existing static catalog remains authoritative. Legacy rows and any published/non-draft nodes are read-only in this candidate; only nodes created via V2 RPC are eligible. No hard-delete, reparent, key changes, renumbering or publication. Term order is fixed by term number; other draft nodes have numeric sort order.
- Private lifecycle table records archive flag, revision and immutable parent key. Archive is a reversible administrative draft state, NOT a student-facing access revocation or Drive deletion. Child-first archive and parent-first restore; creation under archived parent refused. Existing source status remains draft, courses inactive, terms planned. Future student delivery MUST check every ancestor and lifecycle before publication. Current legacy access paths are unchanged.
- A transaction-level advisory lock serializes participating V2 create/change calls; expected revisions prevent stale edits; database admin check derives actor from auth.uid(); audit has before/after snapshots in same transaction. The lock cannot serialize legacy direct table writers; reconcile their grants and lifecycle ownership before cutover. Backfill only from recorded V2 creates with matching current draft identity; fixture tests exercise fresh install. Baseline reconciliation must verify no stale audit IDs/reused keys before any live upgrade.
- Private table and view are not browser-accessible, explicit RPC grants only authenticated, server admin check, fixed search_path. Review privileged public RPC exposure and managed schemas before release. No service keys.
- UI lists legacy rows as read-only and hides archived parents from creation selectors; supports inline edit, archive, restore, conflict/uncertain-write refresh. No automatic write retry. Mock only local/file, nonpersistent.

## Verification
Candidate SQL outside automatic migrations; disposable PG17 tests apply C then B and test prior C behavior, admin vs student/anon, revisions, child-first archive, parent-first restore, rejected publish, unchanged legacy identity, audit atomicity and repeat fixture rollback. Node tests check RPC contract and mock semantics. Chromium mock interaction tests exercise edit/archive/restore, stable keys and previous list/create flow. Full authenticated deployment and legacy authorization not established. CI verified 6/6 (50200139939, 3f4e311).

## Next gates
Proceed with V2-03 draft material manager development only after candidate CI. Complete legacy content onboarding/edit/publish policy and actual protected read/ancestor checks before student cutover. R01 migration ledger/target, backup and recovery, real JWT tests, Drive permission audit, privacy and cost decisions still open. Do not apply SQL to hosted project or deploy without explicit release approval.
