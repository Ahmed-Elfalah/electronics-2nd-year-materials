# Agent Instructions — Electronics 2nd Year Materials

You are working in Ahmed77khaled/electronics-2nd-year-materials. This is the repository-wide operating contract for AI coding agents.

## Mandatory reading order

Before planning or changing anything, read:
1. PROJECT_BRAIN.md
2. PROJECT_STATUS.md
3. ARCHITECTURE.md
4. DECISIONS.md
5. ROADMAP.md
6. CHANGELOG.md
7. The source files, tests, migrations, and open PRs relevant to the task.

Do not rely on a chat summary when repository evidence is available. Do not assume this document or a status snapshot is newer than GitHub.

## Before starting

- Inspect the current main head, working branch, open PRs, and latest relevant CI run.
- Read the current implementation before editing.
- Identify whether a file is source, generated output, migration, or historical report.
- Check whether the change affects stable resource keys, Drive URLs, Supabase rows, RLS, or student analytics.
- Separate verified facts, inferences, and live-environment unknowns.

## Non-negotiable constraints

- Keep the portal static and lightweight: HTML, CSS, vanilla JavaScript. Do not introduce a framework, bundler, package manager, or runtime dependency without approval.
- Preserve Arabic RTL, correct LTR for URLs/IDs/email/code, keyboard accessibility, and mobile layout.
- Treat catalog files as source of truth. Do not hand-edit generated pages or registry outputs.
- Never rename or recycle an existing resource_key. It links HTML, analytics, Supabase resources, published files, and shareable URLs.
- Preserve course/resource parent relationships and the teaching-order folder hierarchy.
- Never commit service-role JWTs, sb_secret keys, OAuth client secrets, Drive import tokens, or other private credentials.
- Browser code may use only the configured Supabase publishable/anon key.
- Keep privileged writes behind narrow RPCs, RLS, or protected Edge Functions.
- Do not apply live migrations, run the privileged seeder against a live target, publish/withdraw real materials, delete accounts, or change Drive permissions without explicit user approval.
- Migration 009 is a one-time telemetry archive-and-reset operation. Never run or recommend it blindly. Inspect target migration history, archive state, and approval first.
- Migrations in Git do not prove they were applied to Supabase.
- A Pages URL in README does not prove the site is currently reachable.

## Source-of-truth rules

- Catalog: data/catalog.json and data/terms/*.json.
- Generated output: index.html, year-*/term-*/index.html, data/resourceRegistry.js, data/resource-registry.json, data/resourceRegistry.ts.
- Database schema: supabase/migrations/*.sql.
- Server functions: supabase/functions/**.
- Admin UI contract: js/admin/contract.js; the UI must call AdminData rather than Supabase directly.
- Current Git state: GitHub main, branches, PRs, and Actions. Live service state must be checked separately.
- PROJECT_BRAIN.md and PROJECT_STATUS.md are the current handoff docs. Older reports are historical unless revalidated.

## Validation

Run relevant checks, normally including:
- node scripts/build-portal.js --check
- node tests/test-suite.js
- node tests/test-multi-term-catalog.js
- node tests/test-shareable-sheet-pilot.js
- node tests/test-admin-resource-drilldown.js
- Applicable admin task acceptance tests
- node --check for changed JavaScript files
- Real browser smoke tests for user-visible changes when available
- Live Supabase/RLS tests for database changes; static text tests do not prove live enforcement

CI is .github/workflows/portal-tests.yml. It runs on pull requests to main, configured feature/fix branch pushes, and manual dispatch.

## Handoff duties

For every meaningful change:
1. Update PROJECT_STATUS.md when state, verification, or blockers change.
2. Update ROADMAP.md when priorities change.
3. Append a dated entry to CHANGELOG.md.
4. Update DECISIONS.md for durable architecture/product decisions.
5. Update relevant technical docs and tests.
6. Record PR/commit, CI, tests, and live verification separately.

Never mark work complete solely because it was committed. Use a dedicated branch and PR by default; do not merge or modify main unless the user asks.

## CI transition gate — user-approved 2026-12-18

Do not begin the next development batch until all required checks for the current candidate head have completed successfully. If any check fails, fix and rerun within the current batch; pending checks are not failures and are not final acceptance. Record final head/run and results. Isolated CI does not replace real provider/hosted release gates.
