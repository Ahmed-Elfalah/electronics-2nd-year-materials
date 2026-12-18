# V2-03/04 — proposed first provider acceptance check

**Status: prepared, not executed or approved.** The local synthetic checks passed. The real-provider check remains open.

## Local dry run

`node --test qa/v2-03-04-local/acceptance-fixture.test.mjs` passed **1/1**. The test reads the canonical Git blob, prepares it with the candidate's local upload planner, and checks its name, size and digest. [Output](../qa/v2-03-04-local/acceptance-fixture-results.log). It does not invoke transfer or contact Drive.

## Test fixture

- Repository file: [v2-acceptance-fixture-01.txt](../qa/v2-03-04-local/fixtures/v2-acceptance-fixture-01.txt).
- Canonical Git content is 48 bytes, with one LF line ending. SHA-256 `7f260c60899c6c69be2d209d19dcf57adb8d53b956a12f08f15bb1a3fcadf2c3`.
- Content is synthetic. No student or production material is needed.

## Proposed scope

1. Establish an owner-approved disposable test environment, distinct from the portal's configured project. The test folder was supplied privately; its URL is excluded from this public repository.
2. Confirm the actual test application identity and intended access with the owner. These are not established by the local tests or by viewing the folder in a browser.
3. Request separate approval for any temporary test runtime and the single-file operation. The proposed operation is to upload only the fixture above to the approved test folder, then read back its metadata and bytes for comparison. Stop on any unexpected result. Do not retry automatically.
4. Record the candidate SHA, time, result, expected versus actual size and digest, and a redacted evidence reference. Do not include credentials, student data or private folder identifiers in GitHub.
5. Leave the test file in place unless the owner separately approves moving that exact test file to Trash. No automatic cleanup, publishing or catalog change is proposed.

The environment, identity and access confirmation remain unresolved. No provider request, runtime activation, upload, cleanup or deployment was performed for this proposal. This single check would not close V2-03/04; remaining functional acceptance cases still require evidence. V2-05 remains stopped pending the agreed student-journey design review.
