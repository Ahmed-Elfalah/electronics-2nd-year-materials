# V2-09 & V2-10 — Launch Checklist, Migration Guide & Operations Runbook

**Date:** 2026-12-19  
**Branch:** `docs/v2-09-10-launch-handoff`  
**Status:** Preparation complete — **NO** merge to `main`, **NO** production cutover, **NO** Drive deletion performed.

---

## 1. Final Account Ownership Map

| Role | Account | Responsibility |
|---|---|---|
| **Code & Admin Login** | `ahmed.khaled.elfalah@gmail.com` | GitHub repository ownership + personal admin login (`is_admin()`). |
| **Platform Operations** | `ahmedkhaledelfalah7` | Supabase Organization/Project **Owner** (granted), Google Cloud OAuth/API project, and official Google Drive storage root. |

> **Security rule:** Never commit OAuth client secrets, refresh tokens, API keys, service account JSON files, or private folder IDs to GitHub.

---

## 2. Delivered Stacked Branches (Ready for PR Review)

| Stage | Branch | Verified Head SHA | Automated Checks |
|---|---|---|---|
| V2-01 → V2-04 Evidence | `codex/v2-03-04-local-evidence` | `7ff292fb48f9f68bd2fc6e9cd749468a667a21cc` | Local 26/26, Node 28/28, Chrome 5/5, PG17 11/11, Real Drive read + OAuth upload/SHA-256 readback PASS |
| V2-05 Student Material Explorer | `feature/v2-05-student-explorer` | `17543fc28a663d1a03e40688d6e2f42172cd3c9d` | 9/9 PASS |
| V2-06 Dark-Chrome PDF Viewer | `feature/v2-06-pdf-viewer` | `99df89d6b6dc6852067fd38a6b3f377d3d9d4811` | 9/9 PASS |
| V2-07 Smart Download Center | `feature/v2-07-download-center` | `77b95878d31880b14bf541bdc91a1d255a031d54` | 8/8 PASS |
| V2-08 Activity Timeline V2 | `feature/v2-08-activity-timeline` | `27e97b215a2be11806dd070f54f917f704269667` | 8/8 PASS |

---

## 3. V2-09 — Pre-Launch & Cutover Checklist

1. **Privacy draft removed per owner request:** `docs/PRIVACY_V2_DRAFT.html` was removed completely. Existing root `privacy.html` remains untouched.
2. **UI smoke review:** Open `explorer/`, `viewer/`, and `downloads/` locally over HTTP on both desktop (`1360px`) and mobile (`390px`) to confirm visual polish and navigation flow.
3. **Database & backup baseline:** Export a fresh backup of the target Supabase database before applying any additive migration or cutover. **Never** rerun migration `009`.
4. **Drive copy & ID re-mapping (only when ready to move storage):**
   - Keep existing materials on `ahmed.khaled.elfalah@gmail.com` untouched until cutover verification finishes.
   - Copy the full folder hierarchy into the official storage root on `ahmedkhaledelfalah7`.
   - Update `drive_file_id` / `drive_folder_id` mappings while preserving every platform `resource_key` and `UUID`.
   - Verify 100% of files open and download from `ahmedkhaledelfalah7`.
   - Only **after** full verification, remove old copies from `ahmed.khaled.elfalah@gmail.com`.
5. **Protected delivery Edge Function:**
   - Enable Google Drive API & OAuth 2.0 refresh token on `ahmedkhaledelfalah7` Cloud project (standalone Service Accounts lack personal Drive upload quota).
   - Verify JWT validation + published-ancestor check + `HTTP Range` byte-range responses for representative PDFs (small, large, mobile).
   - Verify unauthorized (`401`), draft/hidden (`403`), and missing (`404`) requests are rejected.
6. **PR review & cutover:** Open PRs, verify CI passes 100%, merge into `main` only after explicit owner approval, and keep the previous static `index.html` rollback commit noted.

---

## 4. Rollback Plan

- **Frontend rollback:** Revert the cutover merge commit on `main` (GitHub Pages automatically serves the previous `index.html` + `data/`).
- **Database rollback:** Additive migrations keep legacy tables intact; restore from pre-cutover backup only if required.
- **Storage rollback:** Existing Drive links on `ahmed.khaled.elfalah@gmail.com` remain valid until the owner explicitly deletes them after cutover acceptance.

---

## 5. V2-10 — Day-to-Day Admin Operations Runbook

1. **Adding a new level/term/subject:** Use Admin → Academic Management (`draft` first → preview as student → `publish`).
2. **Adding or updating materials:** Upload/organize in Drive under the linked root → run manual Drive Sync → review items in the **Review Queue** → approve to draft → publish.
   - *Safety rule:* New Drive files are **never** auto-published, and partial scans **never** delete items.
3. **Monitoring student activity:** Use Admin → Activity Timeline with filters (`date`, `user`, `level`, `term`, `subject`, `event_type`). Remember:
   - Search logs store **length and result count only** (no raw search text).
   - Download logs record **requests/readiness**, not proof of local disk save.
   - Active reading duration is **approximate** foreground time.
4. **Incident handling:** If a Drive upload or sync returns an uncertain result, do **not** retry blindly; run reconciliation/probe first, check `audit history`, and verify SHA-256 parity before re-attempting.
5. **Credential rotation:** Rotate OAuth refresh tokens or Edge Function secrets periodically inside Supabase Dashboard → Edge Functions → Secrets. Never paste secrets into GitHub issues, PRs, or commits.

---

## 6. Planned Admin Access Control Backlog (Owner Requests — Pending Implementation)

> All rules below must be enforced **server-side** (PostgreSQL RLS + protected Edge Function delivery), never solely in client-side UI.

1. **Delete user with explicit history option:**
   - Admin chooses between **Remove account & keep anonymized/audit activity history** or **Remove account & purge activity logs**.
2. **Per-student subject access rules (allowlist / denylist):**
   - Grant or restrict specific subjects (or terms) per student, enforced server-side in catalog queries, PDF delivery, and ZIP downloads.
3. **Temporary or permanent suspension (Ban):**
   - Suspend a student for a chosen duration (**days + hours** -> `suspended_until` timestamp) or indefinitely, with optional internal reason and automatic expiry.
4. **Account-scoped Maintenance / Empty-state view:**
   - Optionally return an empty/maintenance state for a specific account while server-side APIs withhold all published subjects, metadata, and file bytes.

### Approved Admin Operations Priorities (Owner Selection — 2026-12-19)
- **Report Issue per file:** Students flag broken/outdated/missing-page files directly into an Admin queue.
- **Scheduled Publish:** Prepare drafts ahead of time and auto-publish at a chosen date/time.
- **Helper / Editor Role:** Trusted helpers can upload **drafts only**; only the owner can review, publish, or delete.
- **One-click Catalog JSON Export:** Download the full platform hierarchy metadata as a single JSON backup.
- **Orphan / Duplicate (`SHA-256`) Alerts:** Highlight identical files across subjects or uploaded files missing folder assignment.

### Deferred / Optional & Explicitly Out-of-Scope
- **Optional later:** Student Bookmarks (`★`), Pinned Subject Notes (post-launch), PWA Offline (TBD).
- **Out of scope:** Per-subject study progress checkboxes (portal is a material library, not an LMS) and a separate "What's New" strip (covered by the Notifications bell).
