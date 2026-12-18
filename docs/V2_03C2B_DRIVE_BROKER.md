# V2-03C2B — Drive protocol and readback verification

Candidate only. Prior reservation CI 10/10 verified. CI verified 11/11 (50204327820, 5a59eac). No hosted calls, deployment or actual credentials.

## Implemented
Server-only injectable REST adapter: generateIds, metadata-only folder creation, resumable file initiation, 1 MiB chunks (final chunk can be smaller), empty PUT offset probe, metadata GET reconciliation. Fixed Google HTTPS origin and upload path for session URIs, no redirects or automatic retries; reject malformed offsets and missing/mismatched evidence. 409/expired sessions require reconciliation; 404 may mean inaccessible rather than missing. HTTP completion is not verification. Verify independent readback of reserved ID, exact name, parent, portalNode marker, binary vs folder MIME type, size and SHA-256; no fallback to unverified checksum. This checks integrity, not malware safety. No raw token/session logging. Injected fetcher tests simulate provider responses, not actual network behavior.

Service-only descriptor and verification RPCs derive expected metadata from reserved records, ensure current admin membership, source and configured root, verified parent before child, store allowlisted verification evidence atomically; identical replay returns same node. Trusted service must actually call Drive; DB consistency cannot establish provenance of arbitrary service-role input. No browser grant. Verified evidence is point-in-time, not student publication or proof of current permission. Existing reservation status API still reports allocated, not verified; integrate state display later. Existing metadata nodes remain locked.

## Remaining activation gates
Implement broker endpoint with real JWT, current session and owner check for every operation, scoped OAuth server identity, dedicated approved root and parent permission validation. Persist encrypted session URI and acknowledged offset; handle interrupted init, expired sessions, concurrency and reselect/hash original bytes. Never hand session URLs to browser or accept arbitrary client-supplied URLs. Validate actual Drive API behavior in disposable root (including generateIds support, SHA-256 availability and session URL format); no access or secret values needed for this fixture. Finish reservation lifecycle: block unrelated insert/move into pending folders, enforce rate/byte limits, cancel/expire with explicit reconciliation; no auto deletion, no permanent lock release until verified mapping/lifecycle design. Add malware policy and actual MIME/content validation. No publication, nested existing folder target, student delivery or upload UI activation yet. Confirm migration provenance, target, backups, actual JWT/RLS and explicit deployment approval.

References: https://developers.google.com/workspace/drive/api/guides/manage-uploads ; https://developers.google.com/workspace/drive/api/reference/rest/v3/files . Supabase changelog markdown inaccessible in this review; no new hosted Supabase API dependency.

## Tests
Node injected fetch fixture exercises generate ID, resumable start, chunk, interruption, acknowledged offset query, completion/readback, conflicts/expired sessions, invalid URLs/redirects, metadata mismatch. Disposable PostgreSQL fixture checks service-only grants, parent verification, wrong size/hash/parent/marker refusal, replay and evidence counts; no real JWT or Drive. Prior suites unchanged.


See [V2_03C2C_UPLOAD_LIFECYCLE.md](V2_03C2C_UPLOAD_LIFECYCLE.md) for checkpoints and control.
