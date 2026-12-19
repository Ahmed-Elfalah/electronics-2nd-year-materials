/**
 * V2-07 Smart Download Center — Pure Planner, Path Sanitizer, Batching & Telemetry Helpers
 * Works identically in browser (window.V2DownloadModel) and Node tests (module.exports).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.V2DownloadModel = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const DEFAULT_MAX_ZIP_BYTES = 100 * 1024 * 1024; // 100 MiB provisional browser budget
  const DEFAULT_MAX_ZIP_FILES = 50;

  const ALLOWLISTED_EVENTS = new Set([
    'download_requested',
    'download_batch_started',
    'download_item_succeeded',
    'download_item_failed',
    'download_cancelled',
    'download_zip_ready',
    'download_retry_requested'
  ]);

  function isItemDownloadable(item) {
    if (!item || typeof item !== 'object') return false;
    if (item.archived === true || item.hidden === true || item.published === false) return false;
    if (item.kind === 'playlist' || item.type === 'playlist') return false;
    return Boolean(item.id && (item.title || item.name));
  }

  function sanitizeSegment(segment) {
    const cleaned = String(segment || '')
      .replace(/[\u0000-\u001F\u007F]/g, '')
      .replace(/[<>:"/\\|?*]/g, '_')
      .replace(/^\.+$/, '')
      .replace(/^[a-zA-Z]:/, '')
      .trim()
      .replace(/\s+/g, ' ');
    return cleaned.slice(0, 120) || 'item';
  }

  /**
   * Prevents Zip Slip (`../`, absolute paths, drive letters, backslashes)
   * while preserving readable Arabic/English names.
   */
  function sanitizeZipEntryPath(folderSegments, fileName) {
    const folders = Array.isArray(folderSegments)
      ? folderSegments
        .flatMap((seg) => String(seg || '').split(/[\\/]+/))
        .map((seg) => seg.trim())
        .filter((seg) => seg && seg !== '.' && seg !== '..')
        .map(sanitizeSegment)
      : [];

    const rawFile = String(fileName || 'file.pdf').split(/[\\/]+/).pop() || 'file.pdf';
    const safeFile = sanitizeSegment(rawFile);
    return folders.length ? `${folders.join('/')}/${safeFile}` : safeFile;
  }

  function deduplicateEntryPath(entryPath, usedPaths) {
    if (!usedPaths.has(entryPath)) {
      usedPaths.add(entryPath);
      return entryPath;
    }

    const slashIdx = entryPath.lastIndexOf('/');
    const dir = slashIdx >= 0 ? entryPath.slice(0, slashIdx + 1) : '';
    const base = slashIdx >= 0 ? entryPath.slice(slashIdx + 1) : entryPath;
    const dotIdx = base.lastIndexOf('.');
    const stem = dotIdx > 0 ? base.slice(0, dotIdx) : base;
    const ext = dotIdx > 0 ? base.slice(dotIdx) : '';

    let counter = 2;
    while (usedPaths.has(`${dir}${stem} (${counter})${ext}`)) {
      counter += 1;
    }
    const unique = `${dir}${stem} (${counter})${ext}`;
    usedPaths.add(unique);
    return unique;
  }

  function formatBytes(bytes) {
    const num = Number.isFinite(Number(bytes)) && Number(bytes) > 0 ? Number(bytes) : 0;
    if (num < 1024) return `${num} B`;
    if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
    if (num < 1024 * 1024 * 1024) return `${(num / (1024 * 1024)).toFixed(1)} MB`;
    return `${(num / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }

  /**
   * Plans the smartest safe download mode:
   * - 0 eligible items -> 'empty'
   * - 1 eligible item -> 'direct' (skip ZIP overhead)
   * - within byte & file limits -> 'zip'
   * - exceeds byte or file limits -> 'split' (safe multi-part batches)
   */
  function planDownload(rawItems, options) {
    const opts = options && typeof options === 'object' ? options : {};
    const maxBytes = Number.isFinite(Number(opts.maxZipBytes)) && Number(opts.maxZipBytes) > 0
      ? Number(opts.maxZipBytes)
      : DEFAULT_MAX_ZIP_BYTES;
    const maxFiles = Number.isFinite(Number(opts.maxZipFiles)) && Number(opts.maxZipFiles) > 0
      ? Math.floor(Number(opts.maxZipFiles))
      : DEFAULT_MAX_ZIP_FILES;

    const usedPaths = new Set();
    const skippedCount = { unauthorizedOrHidden: 0, nonDownloadable: 0 };
    const eligible = [];

    (Array.isArray(rawItems) ? rawItems : []).forEach((item) => {
      if (!item || typeof item !== 'object') {
        skippedCount.nonDownloadable += 1;
        return;
      }
      if (item.archived === true || item.hidden === true || item.published === false) {
        skippedCount.unauthorizedOrHidden += 1;
        return;
      }
      if (!isItemDownloadable(item)) {
        skippedCount.nonDownloadable += 1;
        return;
      }

      const rawPath = sanitizeZipEntryPath(item.folderPath || [], item.fileName || item.title);
      const entryPath = deduplicateEntryPath(rawPath, usedPaths);
      const sizeBytes = Number.isFinite(Number(item.sizeBytes)) && Number(item.sizeBytes) > 0
        ? Math.floor(Number(item.sizeBytes))
        : 0;

      eligible.push({
        id: String(item.id),
        title: String(item.title || item.name),
        entryPath,
        sizeBytes,
        status: 'pending',
        errorMessage: null
      });
    });

    const totalBytes = eligible.reduce((sum, it) => sum + it.sizeBytes, 0);

    if (eligible.length === 0) {
      return {
        strategy: 'empty',
        items: [],
        parts: [],
        totalFiles: 0,
        totalBytes: 0,
        skippedCount,
        maxBytes,
        maxFiles
      };
    }

    if (eligible.length === 1) {
      return {
        strategy: 'direct',
        items: eligible,
        parts: [eligible],
        totalFiles: 1,
        totalBytes,
        skippedCount,
        maxBytes,
        maxFiles
      };
    }

    if (eligible.length <= maxFiles && totalBytes <= maxBytes) {
      return {
        strategy: 'zip',
        items: eligible,
        parts: [eligible],
        totalFiles: eligible.length,
        totalBytes,
        skippedCount,
        maxBytes,
        maxFiles
      };
    }

    // Partition into safe parts respecting both maxFiles and maxBytes
    const parts = [];
    let currentPart = [];
    let currentBytes = 0;

    eligible.forEach((item) => {
      const wouldExceedCount = currentPart.length >= maxFiles;
      const wouldExceedBytes = currentPart.length > 0 && currentBytes + item.sizeBytes > maxBytes;
      if (wouldExceedCount || wouldExceedBytes) {
        parts.push(currentPart);
        currentPart = [];
        currentBytes = 0;
      }
      currentPart.push(item);
      currentBytes += item.sizeBytes;
    });
    if (currentPart.length > 0) parts.push(currentPart);

    return {
      strategy: 'split',
      items: eligible,
      parts,
      totalFiles: eligible.length,
      totalBytes,
      skippedCount,
      maxBytes,
      maxFiles
    };
  }

  function getFailedItems(items) {
    return (Array.isArray(items) ? items : []).filter((it) => it && it.status === 'failed');
  }

  function summarizeProgress(items) {
    const list = Array.isArray(items) ? items : [];
    const total = list.length;
    if (!total) return { total: 0, completed: 0, failed: 0, cancelled: 0, pending: 0, percent: 0 };

    let completed = 0;
    let failed = 0;
    let cancelled = 0;
    let pending = 0;

    list.forEach((it) => {
      if (it.status === 'completed') completed += 1;
      else if (it.status === 'failed') failed += 1;
      else if (it.status === 'cancelled') cancelled += 1;
      else pending += 1;
    });

    const settled = completed + failed + cancelled;
    const percent = Math.round((settled / total) * 100);
    return { total, completed, failed, cancelled, pending, percent };
  }

  function buildArchiveName(label, partIndex, totalParts) {
    const safeStem = sanitizeSegment(label || 'electronics-materials').replace(/\s+/g, '-');
    if (Number(totalParts) > 1) {
      return `${safeStem}-part-${Number(partIndex) + 1}-of-${Number(totalParts)}.zip`;
    }
    return `${safeStem}.zip`;
  }

  /**
   * Privacy-minimized, honest download telemetry builder.
   * Note: download_zip_ready / download_requested NEVER claims proof of local disk save.
   */
  function createDownloadEvent(eventType, context) {
    const type = ALLOWLISTED_EVENTS.has(eventType) ? eventType : 'download_requested';
    const ctx = context && typeof context === 'object' ? context : {};
    const event = {
      event_type: type,
      occurred_at: new Date().toISOString(),
      delivery_outcome_verified: false
    };

    if (ctx.strategy) event.strategy = String(ctx.strategy);
    if (ctx.archiveName) event.archive_name = String(ctx.archiveName).slice(0, 140);
    if (ctx.itemId) event.item_id = String(ctx.itemId).slice(0, 128);
    if (Number.isFinite(Number(ctx.fileCount))) event.file_count = Math.max(0, Math.floor(Number(ctx.fileCount)));
    if (Number.isFinite(Number(ctx.totalBytes))) event.total_bytes = Math.max(0, Math.floor(Number(ctx.totalBytes)));
    if (Number.isFinite(Number(ctx.failedCount))) event.failed_count = Math.max(0, Math.floor(Number(ctx.failedCount)));
    if (ctx.errorCode) event.error_code = String(ctx.errorCode).slice(0, 64);

    return event;
  }

  return {
    DEFAULT_MAX_ZIP_BYTES,
    DEFAULT_MAX_ZIP_FILES,
    ALLOWLISTED_EVENTS,
    isItemDownloadable,
    sanitizeZipEntryPath,
    deduplicateEntryPath,
    formatBytes,
    planDownload,
    getFailedItems,
    summarizeProgress,
    buildArchiveName,
    createDownloadEvent
  };
});
