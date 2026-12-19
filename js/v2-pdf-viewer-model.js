/**
 * V2-06 In-Portal PDF Viewer — Pure State, Delivery Contract, Storage & Telemetry Helpers
 * Works identically in browser (window.V2PdfViewerModel) and Node tests (module.exports).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.V2PdfViewerModel = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const PINNED_PDFJS_VERSION = '4.10.38';
  const MIN_ZOOM = 50;
  const MAX_ZOOM = 300;
  const ZOOM_STEP = 15;
  const LAST_PAGE_PREFIX = 'e2ym_v2_pdf_last_page_';

  const ALLOWLISTED_EVENTS = new Set([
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
    'pdf_viewer_closed'
  ]);

  function clampPage(page, totalPages) {
    const total = Number.isFinite(totalPages) && totalPages > 0 ? Math.floor(totalPages) : 1;
    const num = Number.isFinite(Number(page)) ? Math.floor(Number(page)) : 1;
    return Math.max(1, Math.min(total, num));
  }

  function clampZoom(zoom) {
    const num = Number.isFinite(Number(zoom)) ? Math.round(Number(zoom)) : 100;
    return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, num));
  }

  function nextRotation(current, delta) {
    const base = Number.isFinite(Number(current)) ? Number(current) : 0;
    const step = Number.isFinite(Number(delta)) ? Number(delta) : 90;
    return ((base + step) % 360 + 360) % 360;
  }

  function createViewerState(options) {
    const opts = options && typeof options === 'object' ? options : {};
    const totalPages = Number.isFinite(opts.totalPages) && opts.totalPages > 0 ? Math.floor(opts.totalPages) : 1;
    return {
      resourceKey: String(opts.resourceKey || ''),
      title: String(opts.title || 'مستند PDF'),
      page: clampPage(opts.initialPage || 1, totalPages),
      totalPages,
      zoom: clampZoom(opts.initialZoom || 100),
      fitMode: opts.fitMode === 'page' || opts.fitMode === 'manual' ? opts.fitMode : 'width',
      rotation: nextRotation(opts.rotation || 0, 0),
      sidebarOpen: opts.sidebarOpen !== false,
      searchOpen: false,
      searchResultCount: 0,
      fullscreen: false
    };
  }

  function validateDeliveryUrl(rawUrl, allowedOrigins) {
    if (!rawUrl || typeof rawUrl !== 'string') return { ok: false, reason: 'missing_url', url: null };
    let parsed;
    try {
      parsed = new URL(rawUrl.trim());
    } catch (_err) {
      return { ok: false, reason: 'invalid_url', url: null };
    }
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { ok: false, reason: 'unsupported_scheme', url: null };
    }
    if (parsed.username || parsed.password) {
      return { ok: false, reason: 'credentials_in_url', url: null };
    }
    if (Array.isArray(allowedOrigins) && allowedOrigins.length > 0) {
      if (!allowedOrigins.includes(parsed.origin)) {
        return { ok: false, reason: 'origin_not_allowed', url: null };
      }
    }
    return { ok: true, reason: null, url: parsed.href };
  }

  function buildRangeHeader(startByte, endByte) {
    const start = Number.isFinite(Number(startByte)) ? Math.max(0, Math.floor(Number(startByte))) : 0;
    if (endByte === undefined || endByte === null || endByte === '') {
      return `bytes=${start}-`;
    }
    const end = Math.max(start, Math.floor(Number(endByte)));
    return `bytes=${start}-${end}`;
  }

  function classifyDeliveryError(statusCode) {
    const status = Number(statusCode);
    if (status === 401) {
      return { code: 'unauthorized', messageAr: 'انتهت جلسة الدخول. سجّل دخولك مرة أخرى لفتح الملف.' };
    }
    if (status === 403) {
      return { code: 'forbidden', messageAr: 'الملف غير متاح أو غير منشور حاليًا.' };
    }
    if (status === 404) {
      return { code: 'not_found', messageAr: 'الملف غير موجود أو تم نقله.' };
    }
    if (status === 416) {
      return { code: 'range_not_satisfiable', messageAr: 'تعذّر قراءة جزء الملف المطلوب. أعد تحميل الصفحة.' };
    }
    if (status === 429) {
      return { code: 'rate_limited', messageAr: 'طلبات كثيرة في وقت قصير. انتظر لحظات وحاول مجددًا.' };
    }
    if (status >= 500 && status <= 599) {
      return { code: 'server_error', messageAr: 'خدمة عرض الملفات غير متاحة حاليًا. حاول بعد قليل.' };
    }
    return { code: 'unknown_error', messageAr: 'تعذّر فتح ملف الـPDF حاليًا.' };
  }

  function saveLastPage(storage, resourceKey, page, totalPages) {
    if (!storage || !resourceKey) return false;
    try {
      const safePage = clampPage(page, totalPages);
      storage.setItem(`${LAST_PAGE_PREFIX}${resourceKey}`, JSON.stringify({
        page: safePage,
        updatedAt: Date.now()
      }));
      return true;
    } catch (_err) {
      return false;
    }
  }

  function loadLastPage(storage, resourceKey, totalPages) {
    if (!storage || !resourceKey) return null;
    try {
      const raw = storage.getItem(`${LAST_PAGE_PREFIX}${resourceKey}`);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !Number.isFinite(Number(parsed.page))) return null;
      return clampPage(parsed.page, totalPages);
    } catch (_err) {
      return null;
    }
  }

  function getAdjacentPages(currentPage, totalPages, radius) {
    const r = Number.isFinite(Number(radius)) ? Math.max(0, Math.floor(Number(radius))) : 2;
    const cur = clampPage(currentPage, totalPages);
    const max = Number.isFinite(totalPages) && totalPages > 0 ? Math.floor(totalPages) : 1;
    const pages = [];
    for (let p = Math.max(1, cur - r); p <= Math.min(max, cur + r); p += 1) {
      pages.push(p);
    }
    return pages;
  }

  /**
   * Privacy-minimized PDF telemetry event builder.
   * NEVER stores raw search terms, PDF text content, or clipboard contents.
   */
  function createPdfEvent(eventType, context) {
    const type = ALLOWLISTED_EVENTS.has(eventType) ? eventType : 'pdf_open_requested';
    const ctx = context && typeof context === 'object' ? context : {};
    const event = {
      event_type: type,
      occurred_at: new Date().toISOString()
    };

    if (ctx.resourceKey) event.resource_key = String(ctx.resourceKey).slice(0, 128);
    if (ctx.levelKey) event.level_key = String(ctx.levelKey).slice(0, 64);
    if (ctx.termKey) event.term_key = String(ctx.termKey).slice(0, 64);
    if (ctx.subjectId) event.subject_id = String(ctx.subjectId).slice(0, 128);
    if (Number.isFinite(Number(ctx.page))) event.page = Math.max(1, Math.floor(Number(ctx.page)));
    if (Number.isFinite(Number(ctx.totalPages))) event.total_pages = Math.max(1, Math.floor(Number(ctx.totalPages)));

    if (type === 'pdf_zoom_changed' && Number.isFinite(Number(ctx.zoom))) {
      event.zoom = clampZoom(ctx.zoom);
    }
    if (type === 'pdf_rotated' && Number.isFinite(Number(ctx.rotation))) {
      event.rotation = nextRotation(ctx.rotation, 0);
    }
    if (type === 'pdf_fit_mode_changed' && ctx.fitMode) {
      event.fit_mode = ctx.fitMode === 'page' || ctx.fitMode === 'manual' ? ctx.fitMode : 'width';
    }
    if (type === 'pdf_fullscreen_toggled') {
      event.fullscreen = Boolean(ctx.fullscreen);
    }
    if (type === 'pdf_search_used') {
      event.query_length = Number.isFinite(Number(ctx.queryLength)) ? Math.max(0, Math.floor(Number(ctx.queryLength))) : 0;
      event.result_count = Number.isFinite(Number(ctx.resultCount)) ? Math.max(0, Math.floor(Number(ctx.resultCount))) : 0;
    }
    if (type === 'pdf_render_failed' && ctx.errorCode) {
      event.error_code = String(ctx.errorCode).slice(0, 64);
    }
    if (type === 'pdf_viewer_closed' && Number.isFinite(Number(ctx.activeMs))) {
      event.estimated_active_ms = Math.max(0, Math.floor(Number(ctx.activeMs)));
    }

    return event;
  }

  return {
    PINNED_PDFJS_VERSION,
    MIN_ZOOM,
    MAX_ZOOM,
    ZOOM_STEP,
    ALLOWLISTED_EVENTS,
    clampPage,
    clampZoom,
    nextRotation,
    createViewerState,
    validateDeliveryUrl,
    buildRangeHeader,
    classifyDeliveryError,
    saveLastPage,
    loadLastPage,
    getAdjacentPages,
    createPdfEvent
  };
});
