# V2-03 — Reconciliation and cancellation closure candidate
PR #27 16/16 verified. PR #28 verified 17/17 (50209819777, 15a17b4).

## Implemented
Owner with current admin session can finalize a cancelled request only if there are no provider allocations, pending claims, sessions, acknowledgements or verified bytes. Idempotent finalization frees one outstanding-batch quota slot; existing nodes and names remain reserved. UI displays eligibility and requires confirmation. Unresolved requests sorted first. No deletion or permission change. Cancelled finalization is terminal; same UUID still replays historical status. Operator-only private-schema security-invoker functions require postgres, exact claim token (recovery), explicit quiescence attestation and nonsecret evidence reference. Active abandoned claim recovery preserves checkpoint and makes allocated items reconcile/probe/readback before writes; stale token cannot finish. Cancelled batch quarantine archives claim evidence to private audit, frees outstanding counter, preserves provider IDs, records, ciphertext and path locks. Not equivalent to deleting, moving or making Drive objects private. No automatic cleanup or expiry.

## Maintenance runbook (test only; no live action authorized)
1. Disable upload ingress, stop/drain every broker instance, confirm no in-flight external calls or delayed worker retries. A timeout or old timestamp alone is insufficient. Keep disabled throughout reconciliation.
2. Independently inspect provider identity, expected root, existing objects and session/readback evidence using authorized operator tooling. Do not treat 404 as proof of absence. Record a nonsecret incident reference, no URLs/tokens/PII in the reference.
3. Review exact request, item ordinal, current claim token and control revision in private DB session. For active batch recovery call private operator_recover_claim; for cancelled batch with unresolved external objects use operator_finalize_cancelled only after approval to quarantine. These SQL functions trust the operator's attestation; they cannot prove actual external quiescence.
4. Verify audit and saved state. Confirm stale worker cannot finish. Reopen ingress only after reviewing deployment and permissions. If provider evidence is missing or ambiguous, maintain lock/quarantine and escalate. Never issue new provider creation on an unverified existing allocated ID. For an unallocated item the prior operation was ID generation only.
5. Retain metadata/paths; no automatic deletion or name reuse. Review retention, encrypted session expiry, storage cost and mapping release separately. Quarantined or verified folders are not available for normal edits until material mapping lifecycle is completed.

## Tests
PG17 fixture exercises quota exhaustion and release, idempotency, stale revision, browser operator denial, wrong token/quiescence, recovery fencing, readback rather than blind start, allocated-owner rejection and cancelled quarantine audit/evidence preservation. Earlier suites retained. Node and browser regression run separately. No provider or live session test.

## Remaining activation blockers
Dedicated disposable Supabase/Drive setup and approved provider identity/root, runtime registration/configuration, actual JWT/Drive browser integration, permission and content policy, backup/baseline. No hosted migrations, deployment, Drive calls or merge. Do not enable transport. No new main stage; V2-03 remains current.
