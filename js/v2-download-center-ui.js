/**
 * V2-07 Smart Download Center — Responsive RTL Modal / Mobile Bottom Sheet Controller
 * Safe DOM APIs only (createElement / textContent, zero DOM HTML injection).
 */
(function (root) {
  'use strict';

  const Model = root.V2DownloadModel;
  if (!Model) {
    throw new Error('V2DownloadModel must be loaded before v2-download-center-ui.js');
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  const STATUS_META = {
    pending: { label: 'بانتظار', cls: 'dl-badge-muted' },
    downloading: { label: 'جارٍ التجهيز', cls: 'dl-badge-info' },
    completed: { label: 'مكتمل', cls: 'dl-badge-success' },
    failed: { label: 'فشل', cls: 'dl-badge-error' },
    cancelled: { label: 'ملغي', cls: 'dl-badge-warning' }
  };

  function strategyLabel(strategy, partCount) {
    if (strategy === 'direct') return { label: 'تحميل مباشر (أسرع)', cls: 'dl-badge-success' };
    if (strategy === 'split') return { label: `مقسّم إلى ${partCount} أجزاء آمنة`, cls: 'dl-badge-warning' };
    if (strategy === 'zip') return { label: 'أرشيف ZIP واحد', cls: 'dl-badge-info' };
    return { label: 'لا توجد عناصر متاحة', cls: 'dl-badge-muted' };
  }

  function createDownloadCenter(config) {
    const container = config.container;
    const onClose = typeof config.onClose === 'function' ? config.onClose : null;
    const onTelemetry = typeof config.onTelemetry === 'function' ? config.onTelemetry : function () {};
    const onExecuteItem = typeof config.onExecuteItem === 'function' ? config.onExecuteItem : null;
    const label = config.label || 'electronics-materials';

    const plan = Model.planDownload(config.items || [], {
      maxZipBytes: config.maxZipBytes,
      maxZipFiles: config.maxZipFiles
    });

    let activeController = null;
    let running = false;

    function emit(eventType, extra) {
      onTelemetry(Model.createDownloadEvent(eventType, {
        strategy: plan.strategy,
        fileCount: plan.totalFiles,
        totalBytes: plan.totalBytes,
        ...extra
      }));
    }

    const backdrop = el('div', 'dl-backdrop');
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-labelledby', 'v2-dl-title');

    const dialog = el('div', 'dl-dialog');
    const handle = el('div', 'dl-handle');
    handle.appendChild(el('span'));

    const header = el('header', 'dl-header');
    const title = el('h2', 'dl-title', 'مركز التحميل الذكي');
    title.id = 'v2-dl-title';
    const closeBtn = el('button', 'dl-close-btn', '×');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'إغلاق');
    closeBtn.addEventListener('click', () => {
      if (activeController) activeController.abort();
      if (onClose) onClose();
    });
    header.append(title, closeBtn);

    const body = el('div', 'dl-body');

    // Summary row
    const summary = el('div', 'dl-summary');
    const strat = strategyLabel(plan.strategy, plan.parts.length);
    summary.appendChild(el('span', `dl-badge ${strat.cls}`, strat.label));
    const stats = el('span', 'dl-mono', `${plan.totalFiles} ملف · ${Model.formatBytes(plan.totalBytes)}`);
    stats.setAttribute('dir', 'ltr');
    summary.appendChild(stats);
    body.appendChild(summary);

    if (plan.skippedCount.unauthorizedOrHidden > 0) {
      body.appendChild(
        el(
          'p',
          'dl-note',
          `تم استبعاد ${plan.skippedCount.unauthorizedOrHidden} عنصر مخفي أو غير منشور لحماية الصلاحيات.`
        )
      );
    }

    // Progress bar
    const progressWrap = el('div', 'dl-progress-wrap');
    progressWrap.hidden = true;
    const progressHead = el('div', 'dl-progress-head');
    const progressStatus = el('span', '', 'جارٍ تجهيز الملفات...');
    const progressPct = el('span', 'dl-mono', '0%');
    progressHead.append(progressStatus, progressPct);
    const track = el('div', 'dl-progress-track');
    const fill = el('div', 'dl-progress-fill');
    track.appendChild(fill);
    progressWrap.append(progressHead, track);
    body.appendChild(progressWrap);

    // List container
    const listEl = el('div', 'dl-list');
    body.appendChild(listEl);

    // Honest privacy/delivery note
    body.appendChild(
      el(
        'p',
        'dl-note',
        'تجهيز الملف أو بدء التحميل لا يثبت حفظه على جهازك — راجع مجلد Downloads للتأكد.'
      )
    );

    // Footer buttons
    const footer = el('footer', 'dl-footer');
    const cancelBtn = el('button', 'dl-btn dl-btn-danger', 'إلغاء');
    cancelBtn.type = 'button';
    cancelBtn.hidden = true;
    cancelBtn.addEventListener('click', () => {
      if (activeController) {
        activeController.abort();
        emit('download_cancelled');
      }
    });

    const retryBtn = el('button', 'dl-btn', 'إعادة المحاولة للفاشل فقط');
    retryBtn.type = 'button';
    retryBtn.hidden = true;
    retryBtn.addEventListener('click', () => {
      const failed = Model.getFailedItems(plan.items);
      if (failed.length) {
        emit('download_retry_requested', { failedCount: failed.length });
        runItems(failed);
      }
    });

    const startBtn = el(
      'button',
      'dl-btn dl-btn-primary',
      plan.strategy === 'direct'
        ? 'تحميل الملف مباشرة'
        : plan.strategy === 'split'
          ? `بدء التحميل (${plan.parts.length} أجزاء)`
          : 'بدء تحميل ZIP'
    );
    startBtn.type = 'button';
    startBtn.disabled = plan.items.length === 0;
    startBtn.addEventListener('click', () => {
      emit('download_requested', { archiveName: Model.buildArchiveName(label, 0, plan.parts.length) });
      runItems(plan.items);
    });

    footer.append(cancelBtn, retryBtn, startBtn);
    dialog.append(handle, header, body, footer);
    backdrop.appendChild(dialog);
    container.replaceChildren(backdrop);

    function renderList() {
      listEl.replaceChildren();
      if (!plan.items.length) {
        listEl.appendChild(el('p', 'dl-note', 'اختر ملفًا واحدًا أو أكثر من متصفح المواد للبدء.'));
        return;
      }
      plan.items.forEach((item) => {
        const row = el('div', 'dl-row');
        const meta = el('div', 'dl-row-meta');
        const pathEl = el('span', 'dl-row-path', item.entryPath);
        pathEl.setAttribute('dir', 'ltr');
        const sizeEl = el('span', 'dl-row-size', Model.formatBytes(item.sizeBytes));
        meta.append(pathEl, sizeEl);

        const st = STATUS_META[item.status] || STATUS_META.pending;
        const badge = el('span', `dl-badge ${st.cls}`, st.label);
        row.append(meta, badge);
        listEl.appendChild(row);
      });
    }

    function updateProgressUI(statusText) {
      const sum = Model.summarizeProgress(plan.items);
      progressWrap.hidden = false;
      progressStatus.textContent = statusText || `اكتمل ${sum.completed} من ${sum.total}`;
      progressPct.textContent = `${sum.percent}%`;
      fill.style.width = `${sum.percent}%`;
      retryBtn.hidden = running || sum.failed === 0;
    }

    async function runItems(targetItems) {
      if (running || !targetItems.length) return;
      running = true;
      activeController = typeof AbortController !== 'undefined' ? new AbortController() : null;
      startBtn.disabled = true;
      retryBtn.hidden = true;
      cancelBtn.hidden = false;

      emit('download_batch_started', { fileCount: targetItems.length });

      for (const item of targetItems) {
        if (activeController && activeController.signal.aborted) {
          item.status = 'cancelled';
          continue;
        }
        item.status = 'downloading';
        renderList();
        updateProgressUI(`جارٍ تجهيز: ${item.title}`);

        try {
          if (onExecuteItem) {
            await onExecuteItem(item, activeController ? activeController.signal : undefined);
          } else {
            await new Promise((resolve) => setTimeout(resolve, 180));
          }
          if (activeController && activeController.signal.aborted) {
            item.status = 'cancelled';
          } else {
            item.status = 'completed';
            emit('download_item_succeeded', { itemId: item.id });
          }
        } catch (err) {
          item.status = activeController && activeController.signal.aborted ? 'cancelled' : 'failed';
          item.errorMessage = err && err.message ? String(err.message) : 'error';
          if (item.status === 'failed') {
            emit('download_item_failed', { itemId: item.id, errorCode: 'item_fetch_failed' });
          }
        }

        renderList();
        updateProgressUI();
      }

      running = false;
      cancelBtn.hidden = true;
      startBtn.disabled = false;
      const finalSum = Model.summarizeProgress(plan.items);
      if (finalSum.failed > 0) {
        updateProgressUI(`اكتمل ${finalSum.completed} · فشل ${finalSum.failed} (يمكنك إعادة المحاولة)`);
      } else if (finalSum.cancelled > 0) {
        updateProgressUI(`تم الإلغاء (${finalSum.completed} مكتمل)`);
      } else {
        emit('download_zip_ready', {
          archiveName: Model.buildArchiveName(label, 0, plan.parts.length),
          fileCount: finalSum.completed
        });
        updateProgressUI('تم تجهيز التحميل بنجاح');
      }
    }

    renderList();

    return {
      getPlan() { return plan; },
      start() { return runItems(plan.items); },
      cancel() { if (activeController) activeController.abort(); }
    };
  }

  root.V2DownloadCenterUI = { createDownloadCenter };
})(typeof window !== 'undefined' ? window : globalThis);
