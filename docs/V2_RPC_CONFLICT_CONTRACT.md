# V2 RPC conflict contract — 2026-12-18

## Verified parent

PR #40 final repair head `d839cc5558c5389fa8d3d160de0013fd3fbdd42e`: [run 50223308004](https://github.com/Ahmed77khaled/electronics-2nd-year-materials/actions/runs/50223308004), 22/22 successful jobs. Native local Auth/RLS/material logs confirmed. No live release.

## Root cause and repair

The local material HTTP regression previously timed out on deliberately raised SQLSTATE 40001. Supabase's [troubleshooting note](https://supabase.com/kb/troubleshooting/high-cpu-and-infinite-transaction-retries-when-using-custom-error-codes-in-rpc-functions-77326b) explains retry behavior; [PostgREST documents PTxyz](https://docs.postgrest.org/en/stable/references/errors.html) for HTTP status mapping. Use PT409 for a deterministic business conflict, never impersonate a native database serialization failure. Real PostgreSQL serialization errors are not caught or rewritten.

This batch replaces 22 remaining explicit 40001 raises in eight candidate patches: academic lifecycle (1), snapshot/review (3), apply (5), batch (2), manual scan (5), drive sync (1), upload reconciliation (2), upload lifecycle including the later material RPC override (3). Together with the existing V2-03A repair there are 23 explicit guards. The predicates, transactions, locking, grants, idempotency, claim fencing, revisions and audit operations are unchanged. Update mock codes, SQL assertions, browser errors, runtime handling and tests consistently. PT409 is never treated as a transient database retry; an upload conflict becomes a reconciliation-required response without a speculative provider request. No timeout extension or test bypass.

## New evidence to collect on final head

- Static CI guard across the V2 candidate SQL inventory: no explicit custom 40001 raise; at least 23 PT409 guards.
- Real native local PostgREST academic stale-edit test: HTTP 409/PT409 and no state mutation; existing material test retained.
- Synthetic runtime conflict returns HTTP 409 and no Drive request. Existing PG17 upload, snapshot, Drive sync, batch and browser tests now expect the same conflict contract.
- All 22 required CI jobs must pass on the final head. These are isolated tests: real local Auth and academic/material RPCs, synthetic upload and Drive provider tests. Native local upload/session integration, real Drive and OAuth, provider root denial, tracking coverage and release gates remain open.

## Owner decisions

See [master plan](../PLATFORM_V2_PLAN.md): mandatory collaborative UX review and explicit approval BEFORE V2-05; comprehensive privacy-conscious in-platform telemetry per feature. No implementation of V2-05 or later in this batch. TrainerPro staging restoration is separately blocked by free-project quota. No hosted writes or migration deployment.
