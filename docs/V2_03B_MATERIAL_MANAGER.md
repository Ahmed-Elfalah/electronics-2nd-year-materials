# V2-03B — Material Manager UI

Candidate, not deployed. Prior V2-03A CI verified 7/7 (50200679841). CI verified 8/8 (50201662128, d21d9dd).

## Scope
New admin route #/material-manager, distinct from existing publisher. Select source with level/term/course context; native expandable folder tree, breadcrumb navigation, search within current folder; create folder or explicitly empty file metadata placeholder; edit name/order, same-source move, archive/restore. No deletion, real upload, publication, preview, or legacy catalog modifications. Archived source or unavailable academic ancestor is read-only. Server remains authorization and consistency authority. AdminData adapter calls existing V2-03A RPCs; missing backend is unavailable, never fake success. Mock is localhost/file only, nonpersistent, with synthetic IDs and guards.

## Safety
Read 100-row UUID cursor pages up to 50 pages, 15s read timeout per page; refuse incomplete/malformed trees, cross-source parent, file parent, cycles, excessive depth, live child under archived ancestor. No writes until complete tree read. No automatic retry after uncertain result; refresh required. Server validates revisions, source, subtree and title constraints, with transactional audit. UI uses textContent for dynamic labels; no uploaded bytes or secrets. Existing source visibility constraints and advisory locks still require integration verification.

## Verification
Node checks request validation, malformed graph detection, pagination, exact RPC argument mapping, mock lifecycle and conflicts. Chromium local mock fixture at 390px verifies navigation, folder/file metadata creation, safe text, rename/move stable ID, archive/restore, search, mobile horizontal overflow and stale route handling. Existing regression and PG17 jobs unchanged. These do not prove live auth, actual Drive uploads, or entire dashboard E2E.

## Next
V2-03C: single/multiple/folder uploads with server-side validation, authorized Drive storage root, verified ID mapping, quotas, progress, idempotency/recovery and partial failures. V2-04: recursive sync and legacy resource identity reconciliation. Preserve existing published content. No deployment until migration baseline, target, backup/restore, live JWT authorization and explicit approval.
