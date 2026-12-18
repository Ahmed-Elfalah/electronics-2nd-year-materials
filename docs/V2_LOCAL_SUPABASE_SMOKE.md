# Local Supabase smoke gate — 2026-12-18

## Why
The approved free hosted sandbox could not be provisioned after the approved temporary TrainerPro staging pause. Supabase also refused restoration of that staging project because the administrator has two active free projects. The owner approved local Supabase CLI + Docker instead. This does not resolve the staging restoration blocker. See PR #38 conversation.

## Scope
A new required CI job runs CLI 2.98.2 in an ephemeral GitHub-hosted Ubuntu runner with local Docker. It initializes a uniquely named empty temporary directory (not the repository's existing Supabase config), refuses a non-local Docker endpoint, checks common ports and existing DB container, never links to a hosted project, and accepts only a loopback API URL. No live migrations, production credentials, student records, or Drive content are used. Cleanup stops only this scratch stack without backup and removes its temporary directory. No application dependency is added.

The smoke creates two random synthetic users with the actual local Auth API, logs in using real passwords, verifies both JWTs at Auth, creates a probe table in the disposable local database, and checks PostgREST row ownership, anon isolation, cross-user isolation, forbidden writes and tampered JWT denial. Secrets/tokens stay in memory or a restricted scratch directory; they are not printed or committed. The fixture is not the application schema. CI must be 100% green on final head before moving forward.

## Run locally
Prerequisites: Node.js 22, Docker running locally, Bash (WSL2 on Windows), and Supabase CLI 2.98.2. See [official CLI setup](https://supabase.com/docs/guides/local-development/cli/getting-started). Use a clean Docker environment with default ports free; never run on a shared production Docker host. From the checked-out candidate:

```bash
bash -n supabase/tests/v2-local-smoke/run.sh
node --check tests/test-v2-local-supabase-smoke.mjs
node --check tests/test-v2-local-material-auth.mjs
bash supabase/tests/v2-local-smoke/run.sh
```

The CI job runs this automatically; local Docker is not available in the chat execution container. Do not confuse the local smoke with a full product integration test.

## Next gates
After all checks pass, adapt the candidate baseline to real local Auth/PostgREST without recreating built-in roles/auth schema or applying migration 009 blindly. Verify actual application admin/session RPCs, then deploy candidate handlers locally with default-off configuration, then validate the dedicated Drive runtime identity and real test-root permissions. Only then run U01–U07/S01–S09 from the provider acceptance matrix. No real-provider test is passed yet. Hosted production release and TrainerPro staging restoration are separate unresolved gates.


## Material authorization batch — 2026-12-18

Parent PR #39 head `dc4411b65eb4be5c558c0ac4c5c92709688929a6` passed [run 50221570836](https://github.com/Ahmed77khaled/electronics-2nd-year-materials/actions/runs/50221570836), all 22/22 jobs; actual logs confirmed the local Auth/RLS probe. The next batch adds a minimal synthetic legacy catalog using native Supabase roles and Auth functions, and applies the existing candidate SQL files in order: V2-01C, V2-02B, V2-03A. It does not replace native Auth, load student data, apply legacy migration 009, or introduce new product SQL.

The local integration test creates distinct admin and student identities, uses real JWTs against PostgREST RPCs, and checks:
- Admin creates a draft source, folder and file metadata, lists and edits nodes, archives/restores, and rejects stale revisions.
- Student and anonymous callers cannot create or list materials; student edits and direct reads of protected draft/admin tables are denied.
- A student modifying their own user metadata and obtaining a fresh JWT cannot acquire admin privileges.

The fixture is intentionally a minimal legacy baseline, not a full production clone. File metadata is not a Drive upload. No actual provider acceptance, OAuth or hosted release is claimed. The new branch requires all 22 CI jobs on its final head to pass before the next batch; no changes to live services. The next isolated target is candidate upload/session RPC integration with real local Auth. TrainerPro staging restoration remains blocked separately.

### Material conflict regression and repair

Intermediate run [50222456242](https://github.com/Ahmed77khaled/electronics-2nd-year-materials/actions/runs/50222456242) completed 21/22: the native local Supabase job timed out after 10 seconds at the stale material revision RPC, after successfully applying all three SQL patches and reaching the stale-edit assertion. Supabase's [official troubleshooting note](https://supabase.com/kb/troubleshooting/high-cpu-and-infinite-transaction-retries-when-using-custom-error-codes-in-rpc-functions-77326b) identifies application-raised SQLSTATE 40001 as a cause of repeated PostgREST transactions. The observed timeout is consistent with that behavior, not independently traced at the server. Fix the material candidate to raise PT409 (HTTP 409), leaving the optimistic revision guard intact. Update the SQL assertion, mock, unit test and RTL conflict message; the editor still requires a refresh before retry. The native HTTP test now asserts PT409/409 and verifies no row mutation after rejection. No timeouts increased, no tests bypassed.

A read-only inspection also found deterministic 40001 conflicts in the academic lifecycle and Drive review/apply/batch candidates. These are separate remaining release blockers: audit all candidate RPCs, mocks, error mapping and tests before real provider acceptance, replacing deterministic business conflicts with non-retryable codes while preserving actual database serialization errors. Do not begin that next batch until this material repair's final CI is 22/22. No production changes. TrainerPro staging restoration remains unresolved.


## Native local upload/session RPC integration — candidate, 2026-12-18

The next isolated test extends the disposable Supabase CLI stack after the existing native Auth + V2-01C/02B/03A academic/material baseline. It applies the candidate-only V2-03C2A reservation, C2B verification, C2C lifecycle, V2-03 reconciliation, C2D broker-claim and C2E runtime-authorization SQL patches in dependency order. It does not apply legacy migration 009 or any hosted migration.

A separate test creates synthetic admin/student users through the actual local Auth API, validates real JWTs and session_id claims, and exercises upload authorization against native auth.sessions, admin/student/anonymous isolation, root-bound reservation and exact replay, owner pause/resume and stale revision refusal, service-only claim/finish fencing, an encrypted-shape session checkpoint, safe status output and revoked-session denial. The provider ID and encrypted checkpoint are synthetic fixtures only. No Drive HTTP request, OAuth credential, provider root, real file bytes, hosted project or deployed runtime is used. The runtime remains disabled and unregistered.

The local smoke remains a disposable integration baseline, not provider acceptance or release evidence. After the final head passes every required CI job, separately review the actual Drive test identity/root and permissions before any provider acceptance test. Do not auto-retry external operations, enable the upload UI, publish materials, or deploy hosted SQL.


### Final implementation record — PR #42

PR #42 (`fix/v2-local-upload-session-auth`) final head `46a0636ea67a3a519ac6917e3c0510151a3cfcdc` passed push workflow [50273791942](https://github.com/Ahmed77khaled/electronics-2nd-year-materials/actions/runs/50273791942): **22/22 jobs successful, 0 failed, 0 skipped**. The native local Supabase job passed real Auth JWT/session binding, admin/student/anonymous isolation, reservation replay, owner controls, stale revision conflict, service claim fencing, encrypted-shape checkpoint and revoked-session denial. No Drive/provider request was made. PR remains Draft and unmerged. This closes the local Auth/session RPC test gate only, not real provider acceptance or release.


### First CI dependency correction — 2026-12-18

Initial PR #42 push run [50272278639](https://github.com/Ahmed77khaled/electronics-2nd-year-materials/actions/runs/50272278639) completed 21/22: 21 successful, zero skipped, and the disposable local Supabase job failed while compiling the reconciliation candidate because it references v2_upload_private.operations before the C2D broker patch creates that table. The native Auth/RLS and existing academic/material smoke passed; the upload test script passed syntax validation but was not reached. Corrected the candidate patch order to C2A → C2B → C2C → C2D → reconciliation → C2E. Also aligned the test assertions with PostgREST PT409/HTTP 409 and the expected 55000 blocked-operation response. A new exact-head 22-job run is required; no rerun of the prior run, hosted writes, provider calls or deployment.


### Anonymous authorization assertion correction — 2026-12-18

PR #42 dependency-order correction reached the local upload test; the second exact-head run [50272755801](https://github.com/Ahmed77khaled/electronics-2nd-year-materials/actions/runs/50272755801) completed 21/22. All SQL candidate patches applied, local Auth/RLS and material RPC tests passed, and the upload test reached its authorization assertions. It correctly found that anonymous users have no EXECUTE grant on v2_upload_authorize (HTTP 401 / SQLSTATE 42501); the test had incorrectly expected a null result. Updated the assertion to require denial, matching the C2E grant boundary (authenticated only). No application permissions were broadened. A new full 22-job run on the corrected head is required.


### Upload entrypoint wrapper dependency — 2026-12-18

The third candidate head run [50273256936](https://github.com/Ahmed77khaled/electronics-2nd-year-materials/actions/runs/50273256936) completed 21/22. Candidate SQL application and native Auth/material tests passed. The upload test exposed that the reconciliation patch intentionally calls v2_get_upload_reservation_internal, which is created by the preceding v2-03-upload-ui-session-candidate patch that renames the direct reservation/status/control functions and wraps them with current-session authorization. The local smoke had omitted that required patch. Added it after C2E and before reconciliation, matching the established V2-03 test stack. No permission broadening or provider traffic; next full CI must verify the corrected exact head.
