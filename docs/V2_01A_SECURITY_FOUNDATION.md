# V2-01A — Security foundation candidate

Status: isolated CI verified (run 50195038756 on c2f778c); not applied to hosted project.

## Scope
- Narrow existing-object privilege cleanup, preserving authorized application paths and service access.
- Atomic transaction; guarded object identity, ownership, dependencies, function definition, and unexpected data.
- Roll back automatically on any preflight or postcondition failure.
- Existing portal, user data, tracking, and Google Drive remain unchanged.
- No default ACL changes in this candidate.

## Verification
Run `bash supabase/tests/v2-01a/run.sh` only in an environment with Docker; the script creates a disposable local PostgreSQL 17 database, not a hosted connection. It checks expected pre-patch failure, unexpected-data refusal/rollback, post-patch role access, catalog behavior, and repeat application. Synthetic tracking stand-ins verify grants only; they are not evidence of actual RPC behavior or live JWT security. The existing Node regression workflow runs separately.

## Gates before hosted application
1. Verify final-head CI and inspect SQL against actual schema and access paths.
2. Confirm target environment and reconcile migration provenance (do not blindly replay legacy SQL).
3. Inventory relevant live ACLs/dependencies and back up schema/data with tested recovery; prepare an exact privilege-restoration rollback from the approved pre-change snapshot.
4. Run actual authenticated student/admin/anonymous authorization tests using controlled accounts, without reading student content.
5. Obtain explicit approval for the identified hosted project and planned change window. Re-check preflight, apply as a reviewed migration only after baseline reconciliation, verify real access, and update the Project Brain with evidence.
6. Separately review default privileges (schema-scoped grants and PostgreSQL global PUBLIC function execution), remaining RPCs, RLS, and Drive delivery boundaries. Do not claim full security from this patch alone.

## Status vocabulary
Prepared != CI-verified != deployed != live-verified. No production approval is inferred from architectural approval.


CI history: run 50194936817 passed Node tests but failed a fixture call with six rather than seven arguments; corrected in c2f778c. Both jobs succeeded in 50195038756.
