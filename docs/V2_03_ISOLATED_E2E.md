# V2-03 — Integrated disposable upload test

Prior reconciliation PR #28 verified 17/17, run 50209819777. PR #29 CI verified 18/18 (50210439477, 0604b0f).

## What is integrated
A fresh Docker PostgreSQL 17 runs the accumulated candidate patches and rolled-back regression fixtures. Actual browser client module, runtime authorization adapter, broker, session crypto and SQL RPCs participate in one test; only Auth token verification and Google HTTP responses are synthetic. Node 22 constructs real File objects with deterministic content and simulates an acknowledged provider write whose response is lost. Two nested folders/two files, one over 1 MiB; verifies resume using same request ID and provider offset, actual SHA-256 over synthetic bytes, no repeated chunks/objects, pause/control enforcement, no leaked provider/session fields, final database evidence and untouched legacy course. Fix normal folder creation to enter needs_verification (not ambiguous reconcile) so the client performs independent readback without a manual restart. A failed/unknown provider response still reconciles. This is not a hosted JWT/Drive or browser end-to-end test.

## Environment inventory and activation gate
Read-only list_projects on the account containing the portal returned only electronics-materials-staging (qgcabhbwlzalvfqpdzfl), also configured in js/config.js. Despite the name, it is not a disposable target. No separate approved project/root/identity was identified on this account. Do not replay historical migrations or copy production student data. Need explicit selection/approval of a disposable Supabase project or local full Supabase stack, a private test Drive root outside the academic tree, a server OAuth identity with limited approved access, test admin/student accounts, and secret provisioning through the approved store. No secrets in Git or chat. Confirm cost/quotas before provisioning any hosted resource. First run synthetic PDF/text only; verify permissions, revoked sessions, actual upload/readback, mismatch and reconciliation. Provider content/MIME/malware policy and mapping lifecycle remain release blockers. Disable transport afterward; review cleanup separately, no automatic provider deletion. Existing risk register and backup/migration provenance gates remain.

No real network calls are made by the integrated fixture; no runtime registration or hosted writes/merge in this change. V2-03 remains in progress; subsequent seven main stages unchanged.


V2-04 read-only work may proceed independently of unresolved real provider upload acceptance.
