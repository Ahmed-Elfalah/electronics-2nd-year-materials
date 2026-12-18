# V2-04 — Isolated automatic scans

Base #36 passed [21/21 checks](https://github.com/Ahmed77khaled/electronics-2nd-year-materials/actions/runs/50218205029) on 261ff5bd1234214967fc3665412965dc9174e8a1. The stacked PR records final verification. Every head requires 100% success before the next batch.

## Operation

- No seeded schedule, provider account, hosted deployment or change to the legacy scanner. Only an operator in the disposable environment configures the private schedule for an approved scope and explicitly enables it.
- An isolated trusted runner starts startDriveScheduler(options, report) with the same fixed inputs as the manual worker. It checks immediately and then 60 seconds after each settled tick. The returned stop callback cancels future checks. Use one configured runner per scope. No browser timers, server registration or new dependencies. A stopped runner cannot execute future scans.
- The database clock controls due times. Provisional interval 15 minutes, configurable 5–1440. Overdue intervals collapse into one job. Scope locks, active-request uniqueness and claim fencing cover competing ticks and manual requests. Disabled automatic dispatch still allows explicit manual jobs. No implicit approval or publication.
- The terminal transition atomically updates the schedule, including manual outcomes when configured. Network/deadline errors, expired claims, HTTP 408, 429, 500, 502, 503 and 504 wait one minute, then five minutes. After two additional attempts wait a full normal interval. No immediate compensating retry on an uncertain acknowledgement. A still-running claim must expire before recovery. An explicit manual request begins a fresh attempt.
- HTTP 401/403 and unclassified failures pause automatic dispatch. Check permissions and mappings, then request a manual scan. A successful scan clears the hold. Partial scans never imply deletion. Only safe reason codes appear in the UI.
- Open the admin review route and refresh results to read the current status, last success, last attempt, pending retry or next scheduled time, request origin and heartbeat warning after three minutes. This is a point-in-time view. The mock simulates status only.

## Verification

The Node timer test injects a clock and simulates a transport interruption. The Chromium fixture checks schedule, retry, blocked and stale indicators plus previous review workflows. PostgreSQL 17 integration uses synthetic REST responses and moves the due timestamp in a disposable database to test the policy without waiting real minutes. It verifies disabled default, access restrictions, exact backoff, permission hold, manual recovery, deduplication, heartbeat and unchanged legacy resources. Real elapsed scheduling, provider quotas, JWT, background runtime hosting, production monitoring and deployment remain unverified.

V2-03 still needs an approved temporary upload identity/root, transfer and recovery with real permissions, and content lifecycle acceptance. V2-04 still needs actual scanner identity and parity, hosted authorization, operational recovery and release approval. V2-01 and 02 count as implemented only within their isolated development scope. Eight of ten main phases remain open.
