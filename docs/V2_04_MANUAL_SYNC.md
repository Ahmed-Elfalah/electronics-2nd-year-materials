# V2-04 — Manual sync and staged approval

Isolated follow-up to [#33](https://github.com/Ahmed77khaled/electronics-2nd-year-materials/pull/33) after [21/21 checks passed](https://github.com/Ahmed77khaled/electronics-2nd-year-materials/actions/runs/50215819015) at 0b1352b0357c01a41978715e2eb9d626c1f8a738. See the stacked PR for the final run and head. No new batch until 100% pass.

## Operator flow

1. Open the local admin mock at `admin/index.html?mock=1#/drive-review`. Choose a configured scope. **بدء فحص** submits a request. **تحديث النتائج** reads status and saved results without submitting another scan. The local mock simulates completion in memory.
2. Refresh while queued or running. Existing results remain visible. If acknowledgement is uncertain refresh before retrying. Failed, partial or expired requests offer **إعادة الفحص**. Recheck configuration and provider permissions if failures recur. A new scan starts a fresh set of decisions.
3. Inspect each proposal and record review. For a complete current scan choose **اعتماد التغيير** and confirm. Cancel leaves the decision reviewed. Reopening or deferring an approved proposal creates another audited decision. Approval is a staged decision only. There is no publication, import, deletion, move or update of student-facing materials.

## Trust and recovery

- Candidate patch after the isolated sync patch. Private RLS request table records requester, scope, generation, times and outcome. The current admin session can request only a configured scope and matching generation. The browser never supplies credentials, a root, inventory or worker token. One active request per scope. A repeated request while active returns the same ticket.
- An isolated trusted runner calls `processManualScan(options)` with the same service-side inputs as the previous sync test. Each invocation claims at most one request. The server sets its UUID and secret claim token. Snapshot commit and terminal status are atomic. A stale or expired claim cannot finish. No scheduler, HTTP handler or hosted worker is installed.
- The provisional five-minute deadline includes queue time. Expiry is shown on read and recorded on replacement. A definite preparation failure preserves the previous snapshot. Provider traversal failures record a partial scan with absence suppressed. Unknown commit outcomes are read back, never blindly compensated. A lost worker waits for expiry. No automatic retries or raw error disclosure.
- Only the dedicated approval RPC admits a reviewed revision on the current complete snapshot. It rechecks the mapping fingerprint and blocks approval during a replacement request or after failure. Authorization and revision checks are server-side. The same admin can review and approve. No two-person policy was assumed. Approvals are scoped to their original snapshot and never carry forward automatically.

## Tests and remaining work

[First run](https://github.com/Ahmed77khaled/electronics-2nd-year-materials/actions/runs/50216661779) exposed a fixture bug when the second worker received SQL NULL. The psql bridge stripped the empty result and read the preceding session configuration line. It now explicitly encodes null, and the worker rejects malformed claims before scanning. The competing-worker assertion remains in place.

Run the Node job in portal-tests.yml, `bash tests/run-v2-04-browser.sh` and `bash supabase/tests/v2-04-sync/run.sh`. The Chromium fixture covers queued refresh, confirmation cancellation, approval readback and reopening. The PG17 test retains the original five-generation assertions and adds three more generations with synthetic provider responses. It checks role denial, duplicate requests, claim fencing, failed and partial retries, lost acknowledgement, reviewed-only approval, drift, audit and unchanged resources.

The mock browser and disposable PostgreSQL service tests run separately. No real Drive, JWT, hosted RPC or environment acceptance. Actual content application requires a separately approved destination and conflict policy, rollback and live release gates. V2-03 and V2-04 stay open, followed by V2-05 through V2-10.
