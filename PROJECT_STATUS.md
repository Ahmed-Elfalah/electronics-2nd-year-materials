# Project Status — Electronics 2nd Year Materials

**Snapshot date:** 2026-12-18  
**Scope:** Repository inspection only; not a live production certification.

## Executive status

The main branch contains a substantial static student portal, multi-term catalog, Supabase tracking/admin system, material publishing, notifications, Drive import suggestion code, and shareable PDF support. Latest observed application-code baseline is 2026-11-28; Project Brain documentation was subsequently merged. Code/CI baseline is in good shape, but documentation and live-environment status require reconciliation.

**Overall:** PR #10 CI passed; PR #5 remains open and not mergeable; current Pages/Supabase/Drive runtime state was not verified.

## GitHub state

- Public repository; default branch main.
- Main SHA at the Platform V2 planning review: 0f1c8540a82027f2913d4720d578f721c216f92e (merged Project Brain documentation).
- Application-code baseline b6f1c1e: 2026-11-28 19:00:59 UTC — “Organize course materials and polish PDF preview (#10)”.
- PRs #1–#4 and #6–#10 are merged.
- PR #5 remains open: “Show account email and event details in admin analytics”.
- PR #11 (Project Brain, 14 documentation/readme files) is merged into main at 0f1c854.
- PR #5 branch: admin-account-activity-details. GitHub reported mergeable=false; the reason was not established. No Actions run or combined status was found for its head. Do not assume its changes are in main.
- PR #5 touches js/admin/app.js, js/admin/supabase-adapter.js, and js/tracker.js. It adds event-property chips to user/session timelines, user email in the activity table, a clearer session-ended label, and a tracker classification refinement.
- 18 branches were visible at inspection time, including historical feature/fix branches. No cleanup was performed.

## Latest CI evidence

Latest successful workflow found:
- Workflow: Portal Security and Regression Tests.
- Latest verified PR #11 final-head run: 50177426084, completed successfully.
- Earlier PR #11 initial-head run: 50177192847.
- PR #11 initial documentation commit: d608705; final head: 6a2c67b.
- Job: node-tests; conclusion: success on the initial documentation commit.
- The final-head run was subsequently found and succeeded before merge.
- The immediately preceding application-code baseline also passed on PR #10 head commit 51ff3e0 in run 46178885921.

Explicit test totals in that run:
- Core suite 37/37.
- Task 1 admin loading 14/14.
- Task 3 metrics 10/10.
- Task 4 filters/export 13/13.
- Task 5 report autocomplete 6/6.
- Task 6 anonymous visitors 10/10.
- Task 7 authenticated entry/live refresh 8/8.
- Task 8 protected user deletion 7/7.
- Generated-page check, multi-term catalog, shareable-sheet, and resource-drilldown checks also passed.

The explicit totals add to 105. Other workflow checks do not print a numeric total. This is evidence for the PR #10 head snapshot, not a live Supabase test or a fresh run on the main merge commit.

The workflow does not trigger on arbitrary main pushes. It triggers on configured feature/fix branch pushes, pull requests to main, and manual dispatch. The run log emitted a Node.js 20 action-runtime deprecation warning for checkout/setup-node actions; it was a warning, not a test failure.

## Catalog facts

- Levels: year-2 and year-3.
- Terms: year-2-t1 published; year-2-t2, year-3-t1, year-3-t2 planned.
- Published year-2-t1 has six subjects.
- Generated registry: 83 entities — root 1, subject 6, card 6, subfolder 20, item 30, chip 18, playlist 2.
- Migration 003 contains the original 75 keys; migration 016 adds eight.
- RESOURCE_REGISTRY.md and older reports still describe 75 and are historical.

## Live services — not verified in this audit

### GitHub Pages
README documents:
https://ahmed77khaled.github.io/electronics-2nd-year-materials/

The URL and currently served commit were not independently verified as reachable. Check GitHub Pages/deployment settings or a real browser before claiming deployment availability.

### Supabase
- Browser config points to project ref qgcabhbwlzalvfqpdzfl.
- Browser config uses a publishable key.
- The initial Project Brain audit did not query the live database. During V2-R01, read-only access succeeded via Fel7o6; see the detailed audit report. No SQL writes were performed.
- FINAL_STAGING_VERIFICATION_REPORT.md (2026-11-05) reports migrations 001–005 applied to an electronics-materials-staging project.
- supabase/TRACKING_RPCS.md reports migrations 007 and 008 present/applied in its verified environment and says migration 009 had not yet been applied to production at the time of that document.
- There is no reliable current evidence confirming whether 009 or 011–020 are applied to the current target project.
- Migration 010 is absent from the repository tree.
- Edge Function deployment, Drive scanner secrets, Vault values, and cron schedule were not checked.

Do not run a migration just because it exists in Git. Inspect the target project's migration history first. Migration 009 needs special handling because its first application archives and clears telemetry.

### Google Drive and OAuth
The repository contains Google Identity/Picker integration and Drive links. Actual OAuth provider settings, API-key restrictions, file permissions, and scanner credentials were not verified.

## Documentation drift

- RESOURCE_REGISTRY.md — historical 75-entity snapshot; current generated count is 83.
- FINAL_STAGING_VERIFICATION_REPORT.md — dated 2026-11-05; not current production evidence.
- supabase/TRACKING_RPCS.md — migration inventory stops at 009.
- supabase/SEEDING.md — covers setup through 015, not the later 016–020 additions.
- ADMIN_DASHBOARD.md — route/module inventory predates the current materials and notifications modules.

## Platform V2 planning

The owner approved the goal of managing academic and material structures without AI, using Drive as storage, providing in-platform file viewing/downloads and extending the individual student activity timeline. See [PLATFORM_V2_PLAN.md](PLATFORM_V2_PLAN.md). This is a proposed engineering plan; implementation has not started. V2-R01 is substantially advanced. Repository/Drive inventory is complete; live Supabase read-only review now succeeded through the Fel7o6 connection. See [V2_R01_REVIEW.md](V2_R01_REVIEW.md) and [V2_R01_SUPABASE_REVIEW.md](V2_R01_SUPABASE_REVIEW.md). Live project electronics-materials-staging (qgcabhbwlzalvfqpdzfl) is ACTIVE_HEALTHY. Drive: 58 folders, 51 registry matches, seven absent from static registry (all Java), 126 non-folder entries, 96 PDFs, ~347 MB. Live audit found 19 migration files in repo and no discoverable live migration ledger; the expected migration-defined schema/data is substantially present, so blind replay is prohibited. One critical public RLS-disabled _test_table has broad anon/authenticated CRUD grants. The public SECURITY DEFINER inventory contains 23 functions: 5 anon-executable (four intended anonymous tracking RPCs plus is_admin) and 20 authenticated-executable. Browser context was unavailable, so UI and JWT/RLS negative tests remain unrun. No writes were made. Remaining R01 gates: migration baseline reconciliation, full three-way Drive/catalog/DB parity, confirm environment role, authenticated browser and negative authorization tests. No production changes.

## Immediate next step

Verify the actual Supabase target and applied migration history, RLS, Edge Functions, Vault secrets, and cron schedule before further live database work. In parallel, reconcile PR #5 and align registry documentation/tests with the current 83-entity catalog.

## Verification log

| Date | Scope | Result |
|---|---|---|
| 2026-12-18 | Repository tree, catalog, source, migrations, tests, PRs, branches, latest CI | Reviewed; live Pages/Supabase/Drive not verified |
| 2026-12-18 | Project Brain PR #11 | 14 documentation/readme files; CI run 50177192847 succeeded; PR merged; final-head CI run 50177426084 succeeded |
| 2026-11-28 | PR #10 CI head commit | Workflow run 46178885921 succeeded |
| 2026-11-05 | Historical staging/security report | 001–005 staging verification reported; see original report |
