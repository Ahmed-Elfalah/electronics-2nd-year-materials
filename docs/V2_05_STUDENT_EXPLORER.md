# V2-05 — Student Material Explorer (Isolated Implementation)

**Branch:** `feature/v2-05-student-explorer`  
**Stack:** Pure HTML / CSS / Vanilla JS (no Tailwind CDN, no bundler/framework)

## Delivered Files
- `js/v2-explorer-model.js` — Canonical published-tree normalizer (supports both legacy `data/catalog.json` + `data/terms/*.json` and future V2 nested Supabase JSON), Arabic search normalization, deep-link hash serialization/parsing, recursive counters, `safeExternalUrl`, and privacy-minimized telemetry event builders.
- `js/v2-explorer-ui.js` — Responsive RTL student UI implementing the owner-approved Stitch reference (rounded Deep Navy `#0F214D` header, cyan `#22D3EE` divider, single glass greeting/term/logout pill, notification bell with popover and `Escape`/outside-click close, dynamic single-source vs multi-source picker, collapsible folder tree on desktop, scrollable tabs on mobile, nested subfolder cards, multi-select checkboxes, mobile sticky ZIP bar). Built exclusively with safe DOM APIs (`createElement`/`textContent`, zero `innerHTML`). No admin links are rendered in the student UI.
- `css/v2-explorer.css` — Vanilla CSS with approved design tokens and responsive desktop/mobile layouts.
- `explorer/index.html` — Isolated V2-05 entry page reading `data/catalog.json` and `data/terms/year-2-t1.json` without modifying legacy `index.html`.
- `tests/test-v2-05-student-explorer.mjs` — Automated contract and security tests for the explorer model and UI source.

## Out of Scope (Next Phases)
- **V2-06:** In-portal PDF viewer (`PDF.js`) & protected byte-range delivery.
- **V2-07:** Smart Download Center & bounded ZIP packaging.
- **V2-08:** End-to-end Activity Timeline & Analytics V2 integration/validation.
- **Cutover:** Wiring `explorer/` to live Supabase published endpoints and replacing legacy `index.html` remains gated on V2-09.
