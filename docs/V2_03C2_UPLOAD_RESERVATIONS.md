# V2-03C2A — Durable reservation foundation
Candidate only, stacked on C1. C1 CI 9/9 verified. C2A CI verified 10/10 (50203103356, 014aac0).

## Implemented
Private RLS-enabled root/batch/item tables; no direct browser or service table grants. Approved root configuration by reviewed operator only, no real root populated. Admin reservation RPC binds request UUID to actor, source, target, exact JSONB manifest. Atomic creation of metadata placeholders and audit via existing guarded RPC; same request returns same IDs; changed request or other actor refused. Parent-first manifest indices, file size/count/aggregate/node limits, safe title/extension/hash declaration, normalized sibling collision checks and existing depth enforcement. Hashes are declarations, not verified bytes. A reservation locks its nodes and ancestor paths against ordinary lifecycle updates/deletion. Internal service-role-only provider allocation records a unique immutable ID, derives expected parent from configured root or previously allocated parent, rejects removed admin or changed root, and returns expected byte/hash declaration. Allocated does not mean created or uploaded. No actual provider calls or browser activation. Existing portal untouched.

## Decisions and limitations
Root-only initial target (nested existing folder mapping needs verified provider identity); five outstanding batches per admin (provisional, deliberately no release/expiry in this foundation). Folder creation under a reservation and name changes from out-of-band writers must be addressed before activation; current trigger freezes updates/deletes, not ordinary inserts below reserved folders. No cancellation/cleanup, verified-content transition or resumable offsets implemented. No auto-delete. No global claims of idempotency for provider transfer. No live service credentials. Review service trust boundary and JWT/session validation, per-source quotas/rate limits, concurrent legacy writers, DB collation, root ownership, provider id generation, recovery and expiry before release. Store only declared SHA-256 and size, no bytes or tokens.

## Verification
Disposable PG17 role fixture tests exact replay, mismatched payload, second-admin isolation, duplicate and bad-parent atomic rollback, path freeze, student/anon denial, browser denied allocation, service-only allocation replay and parent binding. Existing suites retained. No hosted migration or real Drive calls. PostgreSQL normalize docs: https://www.postgresql.org/docs/17/functions-string.html . Drive ID generation reference: https://developers.google.com/workspace/drive/api/guides/create-file . Supabase changelog markdown unavailable; no new hosted API used.

## Next C2B
Broker adapter with provider-generated IDs, real metadata readback (name/parent/appProperties/size/hash), resumable chunk offset and recovery; test mock provider fault cases first, then explicitly approved disposable Drive root with authenticated JWT. Add verified mapping state, cancellation/expiry/reconciliation and lifecycle guards, then wire real UI. No release before prior migration, backup, permission and authorization gates.


C2B adds transport primitives and verified evidence; see [V2_03C2B_DRIVE_BROKER.md](V2_03C2B_DRIVE_BROKER.md).
