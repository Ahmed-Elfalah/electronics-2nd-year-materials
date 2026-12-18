# V2-03C2C — Durable upload lifecycle

Candidate only. C2B 11/11 verified. CI verified 12/12 (50204951432, d5934fb). No actual provider traffic, deployed endpoint or hosted SQL.

## Implemented
Owner-only status and revisioned control (pause/resume/cancel_requested), transactional control audit; status contains only item IDs/states/acknowledged and expected sizes, no session secrets. Service-only checkpoint read/write requires matching actor; current admin/source/root checks via descriptor. Expected revision, monotonic acknowledged bytes, session/uncertain/reconcile/needs_verification states; verified readback clears session and sets final count. Service item updates blocked when paused or cancellation requested. Previous verified batches exempted from outstanding quota. Ordinary material create/move under reserved folders blocked; reservation creates parent-first nodes with equivalent checks and audit in the same transaction. Privileged out-of-band writes remain outside these RPC guards. Verified/unfinished nodes remain locked.

Server-side WebCrypto AES-256-GCM envelope, random 96-bit IV, AAD binds request ID, ordinal, provider ID and key ID; rejects wrong context, tampering and invalid URL. Key must come from future secret store, never from browser. SQL validates only envelope shape, not authenticity; trusted broker must encrypt/decrypt. No real key or URL persisted by this work.

## Deliberate boundaries
Cancel means request to stop further operations, NOT provider cancellation or deletion; already in-flight requests can complete externally. Preserve checkpoint/evidence/locks, keep cancelled unresolved batches within outstanding quota. No automatic expiry/release or restart of expired sessions; reconcile before any new external creation. Resume should query acknowledged offset before another chunk, not trust browser offsets. Revision checks prevent stale DB updates but do NOT serialize external concurrent requests. Add per-item operation lease/fencing and check current JWT/session/ownership before every provider operation; handle crash between provider action and checkpoint commit; use current owner status and no external retry without reconciliation. No endpoint or UI wiring yet. Root-only targets and provider permission/ownership review remain. Need provider readback and upload tests on approved disposable root, MIME/malware policy, rate limits, key rotation/recovery, actual Supabase JWT/RLS, backup and migration baseline. No automatic deletion, publication or live deployment.

References: https://developers.google.com/workspace/drive/api/guides/manage-uploads and https://supabase.com/docs/guides/database/functions . Changelog markdown unavailable during review.

## Tests
Node WebCrypto round-trip/tamper/wrong-context and wrong-key tests. Disposable PostgreSQL 17 fixture checks parent insert/move denial, browser and cross-admin isolation, session-envelope format, revision/offset, pause/resume, cancellation and preserved evidence. Prior fixtures run separately. These are not actual provider or hosted JWT tests.
