# Platform V2 risk and release register
2026-12-18. All rows open unless noted; candidates passing isolated tests do not close hosted release risks. Evidence is historical where noted, refresh before release. Owner roles proposed, not assigned individuals.

| ID | Priority | Evidence / risk | Closure gate | Owner role / phase |
|---|---|---|---|---|
| R01 | Critical | Migration ledger absent in prior inspection; migration 009 destructive reset | Export schema and authoritative history, diff and rehearse without replaying 009 | DB owner / 09 |
| R02 | Critical | Hosted target and real Auth/browser paths not fully verified | Confirm environment, actual student/admin/anon JWT tests, backup restore rehearsal | DB owner / 09 |
| R03 | High | _test_table RLS and is_admin grants / default ACLs identified; A/B candidates only | Review global PUBLIC execute effect, all role creators, apply only approved migration and verify grants | Security / 01,09 |
| R04 | Critical | Upload root/credential identity unapproved; no live transfer yet | Approve disposable root, verify identity and parent permission, live integration | Storage owner / 03 |
| R05 | High | Abandoned upload claims intentionally block, cancelled batches retain locks/quota | Candidate owner unused-finalization and operator reconciliation/quarantine implemented; verify real maintenance quiescence, recovery/expiry and retention before activation; no blind retries/deletion | Backend / 03 |
| R06 | High | Verified hashes are integrity evidence, not malware or MIME validation | Server content policy, unsafe content rejection, provider readback test | Security / 03 |
| R07 | High | Historical 7 unregistered Java folders, 19 absent IDs; 27 scanner-only IDs not inherently faults, 10 stale associations | Fresh recursive exact-ID inventory and human review; no deletion on partial scan | Catalog / 04 |
| R08 | High | Duplicate Playbook size/MD5 match (not direct byte comparison) | Review aliases and duplicate candidate with stable resource mapping | Catalog / 04 |
| R09 | Critical | Existing public Drive links can bypass protected portal | Review permission changes and backend identity, migrate with explicit approval and test direct denial | Storage / 06,09 |
| R10 | High | Legacy keys and links tie analytics to content | Preserve stable resource_key/UUID and mapping parity; no silent rewrite | Catalog / 04,05 |
| R11 | High | Deep tree, concurrent mutations, partial scans, Unicode collisions | Adversarial hierarchy tests, scan completeness and atomicity, Arabic names | Backend / 03,04 |
| R12 | High | Large files, quotas, range requests and ZIP pressure | Measured delivery, resource limits, safe ZIP paths, failure tests; budget approval | Backend / 06,07 |
| R13 | High | Expanded student timeline identifiable telemetry | Approve privacy notice/retention (90 days only proposal), minimization, deletion and auth tests | Privacy / 08 |
| R14 | High | Existing RPC/analytics authorizations and PR #5 overlap | Review actual function/grants and legacy PR before merge; test cross-student isolation | Security / 08,09 |
| R15 | Medium | Node20/action deprecation, browser/RTL compatibility | Review runtime upgrade separately, actual device QA and repeat CI | QA / 09 |
| R16 | High | Recovery/observability, backup and operational handoff | Redacted logs, restore test, runbook, operator training, explicit release approval | Operations / 09,10 |

No automatic production changes authorized. CI evidence is separate from actual hosted verification.
