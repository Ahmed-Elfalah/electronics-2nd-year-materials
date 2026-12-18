# V2-04 — Applying and reversing approved draft metadata

Stacked on #34 after 21/21 passed at 9925355314e6ea77354d3057b83b657405dec223 (50216803404). Check the stacked PR for final CI. The 100% transition gate still applies.

## Operation

- In the disposable chain after manual sync, an operator binds an exact Drive folder ID to a draft source in the configured term. A null node is a source anchor. Link existing nodes explicitly with their current revision. No automatic mapping by title. No bindings seeded in the product.
- Review, approve and separately confirm application per proposal. Apply parents first. New folders and file metadata receive stable draft UUIDs. Moves require the expected original binding and a mapped destination within the same source. Renames require the prior observed name to match the draft. Refresh before retrying uncertain outcomes.
- Undo children before parents. Restore reverts name or parent, and archives newly created nodes to preserve identity, history and reserved names. A fresh approved addition can restore an unchanged matching archive. Revision numbers only increase. An intervening edit or another application to the same node blocks undo of the old effect. Resolve conflicts explicitly. No forced overwrite or destructive deletion.
- The current queue provides buttons for the current snapshot. For a superseded snapshot the authenticated restore RPC still accepts the original snapshot ID, proposal ID and applied revision with p_restore true. There is no historical picker. One transaction per proposal, no multi-item batch rollback.

## Controls and evidence

The session-guarded RPC verifies generation, full scan, mapping fingerprint, approval revision, source and binding, and reuses material lifecycle locks and mutation RPCs. Private effects capture before, after and restoration with actors. Applied and restored rows cannot be reset through ordinary review. Missing, duplicate, alias, unsupported and binary changes remain review-only. The server refuses ambiguous IDs and reserved uploads. No byte transfer, legacy resource writes, Drive mutations or student publication.

Local Node job commands and Chromium mock fixture cover interface state. The mock simulates decisions only. Run bash supabase/tests/v2-04-sync/run.sh in a disposable Docker environment for real PostgreSQL 17 tree changes through AdminData with synthetic provider and auth. Check parent order, stale decisions, student denial, reverse order, UUID preservation, name and location restoration, intervening edits and legacy resource equivalence. No hosted changes. Real account tests, operator mapping, historical UI, production rollback rehearsal and release approval remain open.
