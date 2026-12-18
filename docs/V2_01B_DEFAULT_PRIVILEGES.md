# V2-01B — Future-object privilege foundation

Status: candidate only; not applied to hosted Supabase. Depends on V2-01A, verified by run 50195038756 at c2f778c. V2-01B isolated CI verified: run 50195659507, all three jobs successful on d9d481a.

## Evidence and scope

Live read-only pg_default_acl review on 2026-12-18 confirmed postgres-owned future public and storage tables, sequences and functions receive broad explicit anon/authenticated/service_role grants. No postgres global default ACL entry was returned. PostgreSQL's built-in PUBLIC routine EXECUTE still applies absent a global override. A schema-local revoke cannot override it. Reference: https://www.postgresql.org/docs/17/sql-alterdefaultprivileges.html

Candidate removes explicit browser defaults in public for postgres-created tables, sequences and routines, retaining service_role defaults. Separately it removes the built-in global PUBLIC routine EXECUTE default for postgres; this has a cross-schema effect on FUTURE routines and is not a change to storage-specific ACL entries. Existing objects and other creators (including managed supabase_admin) are unchanged. No blanket changes to existing RPC grants. Unexpected global/custom ACLs abort the transaction.

## Tests

Disposable PG17 tests: reproduce exposure before patch; reject unexpected global grants; test future tables/sequences/routines, explicit authorized grants with RLS, anon denial, existing ACL preservation, service role, storage-specific defaults and other creator behavior; repeat apply. The fixture is synthetic, not full hosted Supabase. It does not establish safety for all current RPCs or other roles.

## Release blockers

Before applying, inventory all creators/role membership/global defaults and future creation paths across schemas, including extensions and storage; assess whether global PUBLIC removal can break future routines and obtain specific approval. If the global change cannot be approved, retain the scoped revocations and require explicit REVOKE PUBLIC on each new routine in its creation transaction; do not claim future routines are private by default. Check exact live grants, compare effective privileges with pgTAP or controlled roles, rehearse recovery using a captured ACL snapshot, reconcile migration baseline and confirm live target. Do not apply this candidate directly to hosted database. Existing SQL migrations may rely on implicit defaults; do not replay legacy migrations. Each new migration must explicitly grant only necessary roles, enable RLS for exposed tables, test ownership/authorization, and avoid reliance on implicit PUBLIC execution.

Remaining: full existing RPC authorization matrix (including student isolation, admin and intentional anonymous tracking), migration baseline and backup/restore, environment identity, real JWT/browser tests; R02 delivery and privacy decisions. Next V2-01C: academic model and authorization contracts on an isolated fixture, subject to design review.
