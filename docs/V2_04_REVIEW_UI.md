# V2-04 — Admin Drive review queue

Development candidate on `feature/v2-04-review-ui`, stacked on #31 at `094e62f4e2121a336b2e409f242a916ff503dd99`. Its [19/19 checks](https://github.com/Ahmed77khaled/electronics-2nd-year-materials/actions/runs/50212150631) finished successfully before this batch. Check the new PR for the final tested head and run. No merge or deployment.

## Operator walkthrough

1. For local preview only, open `admin/index.html?mock=1#/drive-review` on localhost. The banner identifies synthetic examples. Reloading the whole document resets them.
2. Choose the scope. Check the generation, capture time in browser local time and completeness. Refresh reads the latest saved results. It does not start a Drive scan.
3. Filter the current page by decision or change type. Inspect the previous and observed destinations, earlier name, exact IDs and available keys. Unmapped locations stay explicit. A partial scan cannot support absence. Even a complete observation cannot prove deletion.
4. Mark reviewed, defer or return to pending. This records only a review annotation. There is no import, move, publish, merge, delete or permission action here.
5. Refresh after a conflict or unconfirmed save. Recheck the decision before trying again. An authorization failure clears results. Superseded results appear read-only when encountered. This screen has no historical snapshot picker.

## Implementation and boundaries

- The static admin shell loads `js/admin/drive-review.js`. Content is created with DOM text nodes and isolated bidirectional names. Registry lookups match exact Drive IDs against the current generated catalog and follow stable parent keys to level, term, course, lecturer and folders where available. Multiple matches are retained. This context is a display aid, never a stored destination, historical catalog reconstruction or assignment to a draft academic source.
- `AdminData.listDriveReviewScopes`, `listDriveReview(snapshot, after, limit)` and `reviewDriveProposal(snapshot, id, revision, decision)` map to the three guarded RPCs in [the snapshot candidate](V2_04_SNAPSHOT_REVIEW.md). The UI uses `AdminData.call`. Mock state is in memory. Each request reads 20 items plus one lookahead, using the last displayed decimal string as the next cursor. Filters apply to those 20. Decisions require matching response identity and revision. Current-session, generation, revision and audit enforcement remain server-side.
- The pure server helper `snapshotProposals(snapshot, baseline)` in `supabase/functions/_shared/v2-drive-proposals.mjs` builds the existing recorder's `p_proposals`. It carries observed and prior names, physical parent IDs, stable keys and the nearest observed baseline folder for unregistered subtrees. Old minimal proposals still render with available IDs. It adds a duplicate review per involved ID with one peer per matching digest and group size. Two hash matches on one file share one decision. Separate change kinds for that ID retain separate decisions. Equal size and digest only suggest duplication.
- The [isolated sync follow-up](V2_04_ISOLATED_DRIVE_SYNC.md) now supplies orchestration for disposable tests. Live integration is still pending. The future trusted caller must supply the scoped baseline and inventory and enforce existing recorder limits (30,000 proposals and 8 MB JSON text limit for proposals). Oversized submissions must fail without truncation. No browser ingest, provider calls, new schema, keys, dependency, generated files or student changes.

## Verification and remaining gates

- Local Node workflow commands including syntax, generated catalog consistency and `node tests/test-v2-drive-review.mjs` passed (46/46). The new test checks classifier output, duplicate merging, nested mapping, aliases, partial observations, invalid pages, large cursors and RPC names/arguments against a stub.
- Chromium fixture `tests/v2-04-review-browser.html` passed locally. CI runs `bash tests/run-v2-04-browser.sh`. It covers review, deferral, reopening, safe long text, paging, conflict, uncertain response, session rejection, partial and superseded scans and empty scopes.
- Full local admin shell in Playwright Chromium at 1440×930, 768×1024, 390×844 and 320×700. Verified list and expanded duplicate details, keyboard disclosure, decision readback, refresh and navigation away/back. No measured horizontal overflow in review controls or page/console errors. External scripts and fonts stubbed for offline mock mode. No physical device or live Auth test.
- Before release, reconcile the actual scoped DB file baseline with registry keys, integrate service ingestion, verify repeat scans in an approved disposable environment and exercise real JWT/Drive, permissions and hosted authorization. Manual sync, batch apply, retention and release approval remain open. No progress to another batch until all current-head checks pass.
