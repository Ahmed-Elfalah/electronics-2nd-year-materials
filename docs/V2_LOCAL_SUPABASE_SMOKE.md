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
bash supabase/tests/v2-local-smoke/run.sh
```

The CI job runs this automatically; local Docker is not available in the chat execution container. Do not confuse the local smoke with a full product integration test.

## Next gates
After all checks pass, adapt the candidate baseline to real local Auth/PostgREST without recreating built-in roles/auth schema or applying migration 009 blindly. Verify actual application admin/session RPCs, then deploy candidate handlers locally with default-off configuration, then validate the dedicated Drive runtime identity and real test-root permissions. Only then run U01–U07/S01–S09 from the provider acceptance matrix. No real-provider test is passed yet. Hosted production release and TrainerPro staging restoration are separate unresolved gates.
