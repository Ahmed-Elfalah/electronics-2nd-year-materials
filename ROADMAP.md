# Roadmap — Electronics 2nd Year Materials

Re-check PROJECT_STATUS.md and GitHub before starting; branches and deployment state can change.

## Platform V2 — approved product direction

See [PLATFORM_V2_PLAN.md](PLATFORM_V2_PLAN.md) for the staged review and delivery plan, including admin-managed academic hierarchy, recursive Drive synchronization, in-platform PDF viewing, selection/folder downloads and privacy-aware student activity timelines. Current: V2-R01 substantially advanced; see [V2_R01_REVIEW.md](V2_R01_REVIEW.md) and [V2_R01_SUPABASE_REVIEW.md](V2_R01_SUPABASE_REVIEW.md). Fel7o6 Supabase read-only audit completed. Reconcile migration provenance without replaying existing migrations, finish three-way file-ID parity and browser/auth tests before R02 approval. Do not start implementation or production changes before the design review and acceptance gates. The existing P0 tasks below feed that review.

## P0 — Resolve current blockers and unknowns

### 1. Verify the live Supabase environment

- Confirm the intended staging/production project.
- Inspect migration history and actual schema before applying anything.
- Verify RLS and function grants for tracking, notifications, publishing, and admin views.
- Check whether migration 009 has run. If not, understand its archive/reset behavior, confirm backup/rollover state, and obtain explicit approval before applying.
- Verify migrations 011–020 in dependency order.
- Verify admin-delete-user and drive-import-scan deployments.
- Verify Drive API restrictions, Edge Function secrets, Vault entries, and the five-minute cron schedule.
- Confirm migration 020 inserted the expected records; it depends on scanner data from migration 015.

**Acceptance:** Dated live checklist with project ref, applied migration versions, RLS/RPC results, deployed functions, Vault/cron state, and gaps. No secrets committed.

### 2. Reconcile open PR #5

- Rebase or recreate admin-account-activity-details on current main.
- Review all three changed files, especially tracker classification.
- Add tests for user email in activity rows and event-property chips in timelines.
- Run full portal/admin tests and obtain a green PR check.
- Merge only after review and CI pass.

**Acceptance:** Current base, reviewed diff, green CI, changes visible in main.

### 3. Reconcile resource count and tests

- Update RESOURCE_REGISTRY.md's detailed tables or replace them with a generated reference.
- Add explicit tests for 83 current entities and the eight keys introduced by migration 016.
- Verify catalog-to-SQL parity across migrations 003 and 016.
- Keep published PDF records from migrations 018–020 distinct from the 83 catalog hierarchy entities.

**Acceptance:** One authoritative count and consistent docs/tests.

### 4. Run a real deployment smoke test

Check Pages URL and deployed commit. Test login/OAuth return, term preference, gate/content lock, search, mobile layout, Drive/YouTube links, published files, shareable URL, first-sheet preview, notifications, admin denial/grant, reports, resource drilldown, material publishing, user deletion, and Drive suggestions if enabled.

**Acceptance:** Dated browser evidence tied to deployed commit and Supabase environment.

## P1 — Documentation and reliability

### 5. Update legacy operational docs

After live state is known, update ADMIN_DASHBOARD.md, supabase/TRACKING_RPCS.md, supabase/SEEDING.md, and privacy.html. Preserve old staging reports as historical evidence; add a newer report rather than rewriting old test results.

### 6. Improve browser-level testing

Current CI mainly uses Node/static/mocked acceptance tests. Add browser smoke tests for OAuth return, term preference, material URL restoration, notifications, PDF preview, and responsive admin flows if the maintenance cost is justified.

### 7. Review analytics scalability

Some admin analytics/report paths fetch and aggregate large event/session sets in application code. Measure query volume and latency with realistic data. If needed, move aggregation/pagination into guarded SQL views/RPCs and add indexes without changing metric semantics.

## P2 — Maintenance

### 8. Refresh CI runtime

The latest observed workflow emitted a Node.js 20 action-runtime deprecation warning for checkout/setup-node. Review supported action versions and Node runtime, then update with CI verification.

### 9. Prune historical branches

18 branches were visible at inspection time. Confirm no branch is needed by an open PR or deployment before deleting obsolete branches.

## Definition of done

A feature is complete only when source/generated output agree, relevant tests pass, live checks are performed where affected, security/privacy boundaries remain intact, PR/merge status is explicit, and PROJECT_STATUS.md/ROADMAP.md/CHANGELOG.md contain evidence and the next handoff.
