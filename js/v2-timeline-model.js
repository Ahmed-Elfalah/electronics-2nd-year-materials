/**
 * V2-08 Activity Timeline & Analytics V2 — Pure Normalization, Deduplication,
 * Noisy-Event Grouping, Filtering, Retention & Safe CSV Export Engine.
 * Works identically in browser (window.V2TimelineModel) and Node tests (module.exports).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.V2TimelineModel = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const DEFAULT_RETENTION_DAYS = 90;

  const ALLOWLISTED_EVENTS = new Set([
    // Auth / session
    'login_succeeded',
    'authenticated_entry',
    'logout_clicked',
    'session_interrupted',
    'term_selected',
    // V2-05 Explorer
    'subject_source_picker_opened',
    'folder_opened',
    'subfolder_opened',
    'breadcrumb_navigated',
    'notifications_opened',
    'notification_opened',
    'notifications_marked_read',
    'explorer_search',
    'item_preview_requested',
    'item_external_open',
    'download_selection_requested',
    // V2-06 PDF Viewer
    'pdf_open_requested',
    'pdf_render_succeeded',
    'pdf_render_failed',
    'pdf_page_viewed',
    'pdf_zoom_changed',
    'pdf_fit_mode_changed',
    'pdf_rotated',
    'pdf_fullscreen_toggled',
    'pdf_search_used',
    'pdf_print_requested',
    'pdf_share_copied',
    'pdf_download_requested',
    'pdf_viewer_closed',
    // V2-07 Download Center
    'download_requested',
    'download_batch_started',
    'download_item_succeeded',
    'download_item_failed',
    'download_cancelled',
    'download_zip_ready',
    'download_retry_requested'
  ]);

  const DISALLOWED_FIELDS = new Set([
    'query',
    'rawQuery',
    'raw_query',
    'searchText',
    'search_text',
    'copiedText',
    'copied_text',
    'clipboard',
    'password',
    'token',
    'access_token',
    'refresh_token',
    'jwt',
    'pdfContent',
    'pdf_content',
    'fileContent',
    'file_content'
  ]);

  function sanitizeEvent(rawEvent) {
    if (!rawEvent || typeof rawEvent !== 'object') return null;
    const type = String(rawEvent.event_type || rawEvent.eventType || '').trim();
    if (!ALLOWLISTED_EVENTS.has(type)) return null;

    const clean = {};
    Object.keys(rawEvent).forEach((key) => {
      if (DISALLOWED_FIELDS.has(key)) return;
      const val = rawEvent[key];
      if (val === undefined) return;
      if (typeof val === 'string') clean[key] = val.slice(0, 256);
      else if (typeof val === 'number' || typeof val === 'boolean' || val === null) clean[key] = val;
    });

    clean.event_type = type;
    if (!clean.occurred_at) clean.occurred_at = new Date().toISOString();

    // Enforce honest download outcome flag
    if (type.startsWith('download_')) {
      clean.delivery_outcome_verified = false;
    }

    return clean;
  }

  function sortChronological(events) {
    return (Array.isArray(events) ? events : [])
      .map(sanitizeEvent)
      .filter(Boolean)
      .sort((a, b) => Date.parse(a.occurred_at) - Date.parse(b.occurred_at));
  }

  /**
   * Deduplicates retried client events by event_id when present,
   * or by (user_id, event_type, target_id, 1-second timestamp bucket).
   */
  function deduplicateEvents(events) {
    const sorted = sortChronological(events);
    const seen = new Set();
    const out = [];

    sorted.forEach((ev) => {
      let key;
      if (ev.event_id) {
        key = `id:${ev.event_id}`;
      } else {
        const ms = Date.parse(ev.occurred_at);
        const bucket = Number.isFinite(ms) ? Math.floor(ms / 1000) : ev.occurred_at;
        const target = ev.resource_key || ev.item_id || ev.folder_id || ev.subject_id || '';
        const user = ev.user_id || '';
        const page = ev.page !== undefined ? ev.page : '';
        key = `sig:${user}|${ev.event_type}|${target}|${page}|${bucket}`;
      }
      if (!seen.has(key)) {
        seen.add(key);
        out.push(ev);
      }
    });

    return out;
  }

  /**
   * Groups consecutive noisy PDF page/zoom events on the same resource
   * into concise timeline entries while preserving exact order.
   */
  function groupNoisyEvents(events) {
    const deduped = deduplicateEvents(events);
    const grouped = [];

    deduped.forEach((ev) => {
      const isNoisy = ev.event_type === 'pdf_page_viewed' || ev.event_type === 'pdf_zoom_changed';
      const prev = grouped[grouped.length - 1];
      if (
        isNoisy &&
        prev &&
        prev.event_type === ev.event_type &&
        (prev.resource_key || '') === (ev.resource_key || '')
      ) {
        prev.count = (prev.count || 1) + 1;
        prev.ended_at = ev.occurred_at;
        if (ev.event_type === 'pdf_page_viewed' && Number.isFinite(Number(ev.page))) {
          const p = Number(ev.page);
          prev.min_page = Math.min(prev.min_page, p);
          prev.max_page = Math.max(prev.max_page, p);
        }
        return;
      }

      const entry = { ...ev, count: 1 };
      if (ev.event_type === 'pdf_page_viewed' && Number.isFinite(Number(ev.page))) {
        entry.min_page = Number(ev.page);
        entry.max_page = Number(ev.page);
      }
      grouped.push(entry);
    });

    return grouped;
  }

  function filterEvents(events, filters) {
    const f = filters && typeof filters === 'object' ? filters : {};
    return deduplicateEvents(events).filter((ev) => {
      if (f.date && String(ev.occurred_at).slice(0, 10) !== f.date) return false;
      if (f.userId && ev.user_id !== f.userId) return false;
      if (f.levelKey && ev.level_key !== f.levelKey) return false;
      if (f.termKey && ev.term_key !== f.termKey) return false;
      if (f.subjectId && ev.subject_id !== f.subjectId) return false;
      if (f.resourceKey && ev.resource_key !== f.resourceKey) return false;
      if (f.eventType && ev.event_type !== f.eventType) return false;
      return true;
    });
  }

  function computeMetrics(events) {
    const clean = deduplicateEvents(events);
    const sessions = new Set();
    let pdfOpens = 0;
    let downloadRequests = 0;
    let downloadFailures = 0;
    let estimatedActiveMs = 0;

    clean.forEach((ev) => {
      if (ev.session_id) sessions.add(ev.session_id);
      if (ev.event_type === 'pdf_open_requested') pdfOpens += 1;
      if (ev.event_type === 'download_requested' || ev.event_type === 'download_selection_requested' || ev.event_type === 'pdf_download_requested') {
        downloadRequests += 1;
      }
      if (ev.event_type === 'download_item_failed') downloadFailures += 1;
      if (ev.event_type === 'pdf_viewer_closed' && Number.isFinite(Number(ev.estimated_active_ms))) {
        estimatedActiveMs += Math.max(0, Number(ev.estimated_active_ms));
      }
    });

    return {
      totalEvents: clean.length,
      sessionsCount: sessions.size,
      pdfOpens,
      downloadRequests,
      downloadFailures,
      estimatedActiveMs,
      downloadsVerifiedSaved: false
    };
  }

  /**
   * Neutralizes spreadsheet formula injection (`=`, `+`, `-`, `@`, `\t`, `\r`).
   */
  function safeCsvCell(value) {
    const raw = value === null || value === undefined ? '' : String(value);
    const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    if (/[",\n\r]/.test(neutralized)) {
      return `"${neutralized.replace(/"/g, '""')}"`;
    }
    return neutralized;
  }

  function exportCsv(events) {
    const columns = [
      'occurred_at',
      'event_type',
      'user_id',
      'session_id',
      'level_key',
      'term_key',
      'subject_id',
      'resource_key',
      'page',
      'query_length',
      'result_count',
      'delivery_outcome_verified'
    ];
    const rows = [columns.join(',')];
    deduplicateEvents(events).forEach((ev) => {
      rows.push(columns.map((col) => safeCsvCell(ev[col])).join(','));
    });
    return rows.join('\n');
  }

  function filterWithinRetention(events, nowMs, retentionDays) {
    const days = Number.isFinite(Number(retentionDays)) && Number(retentionDays) > 0
      ? Number(retentionDays)
      : DEFAULT_RETENTION_DAYS;
    const reference = Number.isFinite(Number(nowMs)) ? Number(nowMs) : Date.now();
    const cutoff = reference - days * 24 * 60 * 60 * 1000;
    return deduplicateEvents(events).filter((ev) => {
      const ts = Date.parse(ev.occurred_at);
      return Number.isFinite(ts) && ts >= cutoff;
    });
  }

  return {
    DEFAULT_RETENTION_DAYS,
    ALLOWLISTED_EVENTS,
    DISALLOWED_FIELDS,
    sanitizeEvent,
    sortChronological,
    deduplicateEvents,
    groupNoisyEvents,
    filterEvents,
    computeMetrics,
    safeCsvCell,
    exportCsv,
    filterWithinRetention
  };
});
