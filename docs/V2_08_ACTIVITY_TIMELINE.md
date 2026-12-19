# V2-08 — Activity Timeline & Analytics V2 (Isolated Implementation)

**Branch:** `feature/v2-08-activity-timeline`  
**Stack:** Pure Vanilla JS (browser & Node compatible)

## Delivered Files
- `js/v2-timeline-model.js` — Cross-stage allowlisted event normalizer spanning **V2-05**, **V2-06**, **V2-07**, and auth/session events. Strips disallowed fields (`query`, `copiedText`, `clipboard`, `jwt`, `password`, file contents), deduplicates retries, groups consecutive noisy PDF page/zoom events, supports multi-filter queries, computes KPI metrics (explicitly noting downloads are requests, not proven local saves), protects CSV exports from formula injection, and provides a configurable 90-day retention filter.
- `tests/test-v2-08-activity-timeline.mjs` — Cross-stage integration tests validating compatibility with `v2-explorer-model.js`, `v2-pdf-viewer-model.js`, and `v2-download-model.js`.

## Remaining Gates Before Production
- Update `privacy.html` and obtain explicit owner approval for the proposed 90-day retention policy before enabling live telemetry collection.
- Wire authenticated `is_admin()` server-side RPCs and RLS policies during **V2-09** cutover on `ahmedkhaledelfalah7`.
