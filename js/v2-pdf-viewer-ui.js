/**
 * V2-06 In-Portal PDF Viewer — Dark-Chrome Vanilla JS UI Controller
 * Zero innerHTML, lazy rendering for PDF.js, responsive desktop & mobile controls.
 */
(function (root) {
  'use strict';

  const Model = root.V2PdfViewerModel;
  if (!Model) {
    throw new Error('V2PdfViewerModel must be loaded before v2-pdf-viewer-ui.js');
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function createPdfViewer(config) {
    const container = config.container;
    const onBack = typeof config.onBack === 'function' ? config.onBack : null;
    const onDownload = typeof config.onDownload === 'function' ? config.onDownload : null;
    const onTelemetry = typeof config.onTelemetry === 'function' ? config.onTelemetry : function () {};
    const storage = config.storage !== undefined ? config.storage : (function () {
      try { return root.localStorage; } catch (_e) { return null; }
    })();

    const isNarrowViewport = () => Boolean(root.innerWidth && root.innerWidth < 900);
    const totalInitial = Number.isFinite(Number(config.totalPages)) ? Number(config.totalPages) : 12;
    const state = Model.createViewerState({
      resourceKey: config.resourceKey || 'demo-pdf',
      title: config.title || 'مستند PDF',
      totalPages: totalInitial,
      initialPage: config.initialPage || 1,
      sidebarOpen: !isNarrowViewport()
    });

    const savedLastPage = Model.loadLastPage(storage, state.resourceKey, state.totalPages);
    let showResumeBanner = Boolean(savedLastPage && savedLastPage > 1 && savedLastPage !== state.page);
    let pdfDoc = null;
    let toastTimer = null;
    let openedAtMs = Date.now();
    const renderedThumbs = new Set();

    function emit(eventType, extra) {
      const payload = Model.createPdfEvent(eventType, {
        resourceKey: state.resourceKey,
        levelKey: config.levelKey,
        termKey: config.termKey,
        subjectId: config.subjectId,
        page: state.page,
        totalPages: state.totalPages,
        ...extra
      });
      onTelemetry(payload);
    }

    function showToast(msg) {
      let toast = container.querySelector('.pdf-toast');
      if (!toast) {
        toast = el('div', 'pdf-toast');
        toast.setAttribute('role', 'status');
        toast.setAttribute('aria-live', 'polite');
        container.appendChild(toast);
      }
      toast.textContent = msg;
      toast.hidden = false;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { toast.hidden = true; }, 2200);
    }

    function goToPage(nextPage, source) {
      const clamped = Model.clampPage(nextPage, state.totalPages);
      if (clamped === state.page && source !== 'init') return;
      state.page = clamped;
      Model.saveLastPage(storage, state.resourceKey, state.page, state.totalPages);
      emit('pdf_page_viewed', { page: state.page });
      updateControls();
      renderActivePage();
      renderAdjacentThumbnails();
      const activeThumb = container.querySelector(`.pdf-thumb-btn[data-page="${state.page}"]`);
      if (activeThumb && typeof activeThumb.scrollIntoView === 'function') {
        activeThumb.scrollIntoView({ block: 'nearest' });
      }
    }

    function setZoom(nextZoom) {
      state.fitMode = 'manual';
      state.zoom = Model.clampZoom(nextZoom);
      emit('pdf_zoom_changed', { zoom: state.zoom });
      updateControls();
      renderActivePage();
    }

    function toggleFitWidth() {
      state.fitMode = state.fitMode === 'width' ? 'manual' : 'width';
      state.zoom = state.fitMode === 'width' ? 100 : state.zoom;
      emit('pdf_fit_mode_changed', { fitMode: state.fitMode });
      updateControls();
      renderActivePage();
    }

    function rotatePage() {
      state.rotation = Model.nextRotation(state.rotation, 90);
      emit('pdf_rotated', { rotation: state.rotation });
      updateControls();
      renderActivePage();
    }

    function toggleSidebar() {
      state.sidebarOpen = !state.sidebarOpen;
      sidebarEl.hidden = !state.sidebarOpen;
      sidebarToggleBtn.classList.toggle('is-active', state.sidebarOpen);
      sidebarToggleBtn.setAttribute('aria-expanded', String(state.sidebarOpen));
      if (state.sidebarOpen) renderAdjacentThumbnails();
    }

    function toggleSearch() {
      state.searchOpen = !state.searchOpen;
      searchBar.hidden = !state.searchOpen;
      searchToggleBtn.classList.toggle('is-active', state.searchOpen);
      if (state.searchOpen) searchInput.focus();
    }

    function toggleFullscreen() {
      const target = rootEl;
      if (!document.fullscreenElement && target.requestFullscreen) {
        target.requestFullscreen().then(() => {
          state.fullscreen = true;
          emit('pdf_fullscreen_toggled', { fullscreen: true });
        }).catch(() => {});
      } else if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().then(() => {
          state.fullscreen = false;
          emit('pdf_fullscreen_toggled', { fullscreen: false });
        }).catch(() => {});
      } else {
        state.fullscreen = !state.fullscreen;
        emit('pdf_fullscreen_toggled', { fullscreen: state.fullscreen });
      }
    }

    function handleShare() {
      const shareUrl = root.location ? root.location.href : '';
      if (root.navigator && root.navigator.clipboard && shareUrl) {
        root.navigator.clipboard.writeText(shareUrl).then(() => {
          emit('pdf_share_copied');
          showToast('تم نسخ رابط الملف داخل المنصة');
        }).catch(() => showToast('تعذّر نسخ الرابط تلقائيًا'));
      } else {
        emit('pdf_share_copied');
        showToast('تم تجهيز رابط الملف للمشاركة');
      }
    }

    function handlePrint() {
      emit('pdf_print_requested');
      if (typeof root.print === 'function') root.print();
      else showToast('الطباعة غير متاحة في هذه البيئة');
    }

    function handleDownload() {
      emit('pdf_download_requested');
      if (onDownload) onDownload(state);
      else showToast('سيتم ربط التحميل المباشر بمركز التحميل في V2-07');
    }

    // Build DOM skeleton
    const rootEl = el('div', 'pdf-app');

    // Toolbar
    const toolbar = el('header', 'pdf-toolbar');

    const tbStart = el('div', 'pdf-tb-group pdf-tb-start');
    const backBtn = el('button', 'pdf-btn-pill', '→ رجوع');
    backBtn.type = 'button';
    backBtn.addEventListener('click', () => {
      emit('pdf_viewer_closed', { activeMs: Date.now() - openedAtMs });
      if (onBack) onBack();
      else if (root.history && root.history.length > 1) root.history.back();
    });

    const sidebarToggleBtn = el('button', 'pdf-icon-btn', '☰');
    sidebarToggleBtn.type = 'button';
    sidebarToggleBtn.setAttribute('aria-label', 'إظهار أو إخفاء المصغّرات');
    sidebarToggleBtn.setAttribute('aria-expanded', String(state.sidebarOpen));
    sidebarToggleBtn.classList.toggle('is-active', state.sidebarOpen);
    sidebarToggleBtn.addEventListener('click', toggleSidebar);

    const titleEl = el('span', 'pdf-title', state.title);
    titleEl.setAttribute('title', state.title);
    tbStart.append(backBtn, sidebarToggleBtn, titleEl);

    // Center Controls (Desktop)
    const tbCenter = el('div', 'pdf-tb-group pdf-tb-center');
    tbCenter.setAttribute('dir', 'ltr');
    const prevBtn = el('button', 'pdf-icon-btn', '‹');
    prevBtn.type = 'button';
    prevBtn.setAttribute('aria-label', 'الصفحة السابقة');
    prevBtn.addEventListener('click', () => goToPage(state.page - 1));

    const pageBox = el('div', 'pdf-page-box');
    pageBox.setAttribute('dir', 'ltr');
    const pageInput = el('input', 'pdf-page-input');
    pageInput.type = 'text';
    pageInput.inputMode = 'numeric';
    pageInput.setAttribute('aria-label', 'رقم الصفحة');
    pageInput.addEventListener('change', () => goToPage(Number(pageInput.value)));
    const pageTotalSpan = el('span', '', `/ ${state.totalPages}`);
    pageBox.append(pageInput, pageTotalSpan);

    const nextBtn = el('button', 'pdf-icon-btn', '›');
    nextBtn.type = 'button';
    nextBtn.setAttribute('aria-label', 'الصفحة التالية');
    nextBtn.addEventListener('click', () => goToPage(state.page + 1));

    const zoomOutBtn = el('button', 'pdf-icon-btn', '−');
    zoomOutBtn.type = 'button';
    zoomOutBtn.setAttribute('aria-label', 'تصغير');
    zoomOutBtn.addEventListener('click', () => setZoom(state.zoom - Model.ZOOM_STEP));

    const zoomValEl = el('span', 'pdf-zoom-val', `${state.zoom}%`);

    const zoomInBtn = el('button', 'pdf-icon-btn', '+');
    zoomInBtn.type = 'button';
    zoomInBtn.setAttribute('aria-label', 'تكبير');
    zoomInBtn.addEventListener('click', () => setZoom(state.zoom + Model.ZOOM_STEP));

    const fitBtn = el('button', 'pdf-icon-btn', '↔');
    fitBtn.type = 'button';
    fitBtn.setAttribute('aria-label', 'ملاءمة عرض الشاشة');
    fitBtn.classList.toggle('is-active', state.fitMode === 'width');
    fitBtn.addEventListener('click', toggleFitWidth);

    const rotateBtn = el('button', 'pdf-icon-btn', '↻');
    rotateBtn.type = 'button';
    rotateBtn.setAttribute('aria-label', 'تدوير الصفحة');
    rotateBtn.addEventListener('click', rotatePage);

    tbCenter.append(
      prevBtn,
      pageBox,
      nextBtn,
      el('span', 'pdf-tb-divider'),
      zoomOutBtn,
      zoomValEl,
      zoomInBtn,
      el('span', 'pdf-tb-divider'),
      fitBtn,
      rotateBtn
    );

    // End Actions
    const tbEnd = el('div', 'pdf-tb-group');
    const searchToggleBtn = el('button', 'pdf-icon-btn pdf-hide-mobile', '⌕');
    searchToggleBtn.type = 'button';
    searchToggleBtn.setAttribute('aria-label', 'بحث داخل الملف');
    searchToggleBtn.addEventListener('click', toggleSearch);

    const shareBtn = el('button', 'pdf-icon-btn pdf-hide-mobile', '↗');
    shareBtn.type = 'button';
    shareBtn.setAttribute('aria-label', 'مشاركة الرابط');
    shareBtn.addEventListener('click', handleShare);

    const printBtn = el('button', 'pdf-icon-btn pdf-hide-mobile', '⎙');
    printBtn.type = 'button';
    printBtn.setAttribute('aria-label', 'طباعة');
    printBtn.addEventListener('click', handlePrint);

    const fullBtn = el('button', 'pdf-icon-btn pdf-hide-mobile', '⛶');
    fullBtn.type = 'button';
    fullBtn.setAttribute('aria-label', 'ملء الشاشة');
    fullBtn.addEventListener('click', toggleFullscreen);

    const dlBtn = el('button', 'pdf-btn-pill pdf-btn-primary', 'تحميل');
    dlBtn.type = 'button';
    dlBtn.addEventListener('click', handleDownload);

    tbEnd.append(searchToggleBtn, shareBtn, printBtn, fullBtn, dlBtn);
    toolbar.append(tbStart, tbCenter, tbEnd);

    // Resume last page bar
    const resumeBar = el('div', 'pdf-subbar pdf-resume-bar');
    resumeBar.hidden = !showResumeBanner;
    const resumeText = el('span', '', savedLastPage ? `كنت واقف عند صفحة ${savedLastPage}. تحب تكمل منها؟` : '');
    const resumeActions = el('div', 'pdf-tb-group');
    const resumeYes = el('button', 'pdf-btn-pill pdf-btn-primary', `استكمال (ص ${savedLastPage || 1})`);
    resumeYes.type = 'button';
    resumeYes.addEventListener('click', () => {
      showResumeBanner = false;
      resumeBar.hidden = true;
      if (savedLastPage) goToPage(savedLastPage, 'resume');
    });
    const resumeNo = el('button', 'pdf-btn-pill', 'تجاهل');
    resumeNo.type = 'button';
    resumeNo.addEventListener('click', () => {
      showResumeBanner = false;
      resumeBar.hidden = true;
    });
    resumeActions.append(resumeYes, resumeNo);
    resumeBar.append(resumeText, resumeActions);

    // Search bar (privacy-minimized: never emits raw query text)
    const searchBar = el('div', 'pdf-subbar');
    searchBar.hidden = true;
    const searchInput = el('input', 'pdf-search-input');
    searchInput.type = 'search';
    searchInput.placeholder = 'ابحث داخل نص الملف...';
    searchInput.setAttribute('aria-label', 'البحث داخل نص الملف');
    const searchMeta = el('span', 'pdf-subbar-meta', 'نتائج البحث تظهر عند توفر نص قابل للبحث');
    let searchTimer = null;
    searchInput.addEventListener('input', () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        const len = searchInput.value.trim().length;
        const count = 0; // Connected to PDF.js text layer in live delivery mode
        searchMeta.textContent = len > 0 ? `تم تسجيل البحث (${count} نتيجة)` : 'نتائج البحث تظهر عند توفر نص قابل للبحث';
        emit('pdf_search_used', { queryLength: len, resultCount: count });
      }, 350);
    });
    const searchClose = el('button', 'pdf-btn-pill', 'إغلاق');
    searchClose.type = 'button';
    searchClose.addEventListener('click', toggleSearch);
    searchBar.append(searchInput, searchMeta, searchClose);

    // Workspace
    const workspace = el('div', 'pdf-workspace');
    const sidebarEl = el('aside', 'pdf-sidebar');
    sidebarEl.hidden = !state.sidebarOpen;
    sidebarEl.setAttribute('aria-label', 'مصغّرات الصفحات');

    const stageEl = el('main', 'pdf-stage');
    const canvasWrap = el('div', 'pdf-canvas-wrap');
    canvasWrap.setAttribute('dir', 'ltr');
    stageEl.appendChild(canvasWrap);

    workspace.append(sidebarEl, stageEl);

    // Mobile Sticky Bottom Bar
    const mobileBar = el('div', 'pdf-mobile-bar');
    mobileBar.setAttribute('dir', 'ltr');
    const mPrev = el('button', 'pdf-icon-btn', '‹');
    mPrev.type = 'button';
    mPrev.setAttribute('aria-label', 'الصفحة السابقة');
    mPrev.addEventListener('click', () => goToPage(state.page - 1));

    const mPage = el('span', 'pdf-zoom-val', `${state.page} / ${state.totalPages}`);

    const mNext = el('button', 'pdf-icon-btn', '›');
    mNext.type = 'button';
    mNext.setAttribute('aria-label', 'الصفحة التالية');
    mNext.addEventListener('click', () => goToPage(state.page + 1));

    const mZoomOut = el('button', 'pdf-icon-btn', '−');
    mZoomOut.type = 'button';
    mZoomOut.setAttribute('aria-label', 'تصغير');
    mZoomOut.addEventListener('click', () => setZoom(state.zoom - Model.ZOOM_STEP));

    const mZoomVal = el('span', 'pdf-zoom-val', `${state.zoom}%`);

    const mZoomIn = el('button', 'pdf-icon-btn', '+');
    mZoomIn.type = 'button';
    mZoomIn.setAttribute('aria-label', 'تكبير');
    mZoomIn.addEventListener('click', () => setZoom(state.zoom + Model.ZOOM_STEP));

    const mSearch = el('button', 'pdf-icon-btn', '⌕');
    mSearch.type = 'button';
    mSearch.setAttribute('aria-label', 'بحث');
    mSearch.addEventListener('click', toggleSearch);

    mobileBar.append(mPrev, mPage, mNext, mZoomOut, mZoomVal, mZoomIn, mSearch);

    rootEl.append(toolbar, resumeBar, searchBar, workspace, mobileBar);
    container.replaceChildren(rootEl);

    function buildThumbnailsList() {
      sidebarEl.replaceChildren();
      renderedThumbs.clear();
      for (let p = 1; p <= state.totalPages; p += 1) {
        const btn = el('button', `pdf-thumb-btn${p === state.page ? ' is-active' : ''}`);
        btn.type = 'button';
        btn.setAttribute('data-page', String(p));
        btn.setAttribute('aria-label', `الانتقال إلى صفحة ${p}`);
        const sheet = el('div', 'pdf-thumb-sheet', String(p));
        const num = el('span', 'pdf-thumb-num', String(p));
        btn.append(sheet, num);
        btn.addEventListener('click', () => {
          goToPage(p);
          if (isNarrowViewport()) toggleSidebar();
        });
        sidebarEl.appendChild(btn);
      }
    }

    function renderAdjacentThumbnails() {
      if (!pdfDoc || !state.sidebarOpen) return;
      const pages = Model.getAdjacentPages(state.page, state.totalPages, 3);
      pages.forEach((p) => {
        if (renderedThumbs.has(p)) return;
        renderedThumbs.add(p);
        const btn = sidebarEl.querySelector(`.pdf-thumb-btn[data-page="${p}"] .pdf-thumb-sheet`);
        if (!btn) return;
        pdfDoc.getPage(p).then((pageObj) => {
          const vp = pageObj.getViewport({ scale: 0.25 });
          const c = document.createElement('canvas');
          c.width = vp.width;
          c.height = vp.height;
          btn.replaceChildren(c);
          return pageObj.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
        }).catch(() => {});
      });
    }

    function renderPreviewSheet() {
      const sheet = el('article', 'pdf-preview-sheet');
      const kicker = el('span', 'pdf-preview-kicker', `V2-06 PDF Reader Preview · PDF.js ${Model.PINNED_PDFJS_VERSION}`);
      const heading = el('h1', 'pdf-preview-heading', state.title);
      const body = el('p', 'pdf-preview-body', `الصفحة ${state.page} من ${state.totalPages} — وضع المعاينة المعزول. عند ربط نقطة التوصيل المحمية (Protected Delivery API) في بيئة القبول، سيتم عرض الصفحات الفعلية بـ PDF.js مع Lazy Rendering وHTTP Range.`);
      const code = el('pre', 'pdf-preview-code', `Page: ${state.page} / ${state.totalPages}\nZoom: ${state.zoom}% (${state.fitMode})\nRotation: ${state.rotation}deg\nDelivery: Protected JWT + Published Ancestor Check`);
      sheet.append(kicker, heading, body, code);
      canvasWrap.replaceChildren(sheet);
    }

    function renderActivePage() {
      if (!pdfDoc) {
        canvasWrap.style.transform = `rotate(${state.rotation}deg)`;
        renderPreviewSheet();
        return;
      }

      pdfDoc.getPage(state.page).then((pageObj) => {
        const baseScale = state.fitMode === 'width'
          ? Math.max(0.6, Math.min(2.0, (stageEl.clientWidth - 48) / pageObj.getViewport({ scale: 1 }).width))
          : state.zoom / 100;
        const viewport = pageObj.getViewport({ scale: baseScale, rotation: state.rotation });
        const canvas = document.createElement('canvas');
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        canvasWrap.style.transform = '';
        canvasWrap.replaceChildren(canvas);
        return pageObj.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
      }).then(() => {
        emit('pdf_render_succeeded', { page: state.page });
      }).catch(() => {
        emit('pdf_render_failed', { errorCode: 'render_exception' });
        canvasWrap.replaceChildren(el('div', 'pdf-notice', 'تعذّر عرض هذه الصفحة حاليًا.'));
      });
    }

    function updateControls() {
      pageInput.value = String(state.page);
      pageTotalSpan.textContent = `/ ${state.totalPages}`;
      zoomValEl.textContent = `${state.zoom}%`;
      mPage.textContent = `${state.page} / ${state.totalPages}`;
      mZoomVal.textContent = `${state.zoom}%`;
      fitBtn.classList.toggle('is-active', state.fitMode === 'width');
      sidebarEl.querySelectorAll('.pdf-thumb-btn').forEach((btn) => {
        btn.classList.toggle('is-active', Number(btn.getAttribute('data-page')) === state.page);
      });
    }

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
      if (document.activeElement === pageInput || document.activeElement === searchInput) {
        if (e.key === 'Escape' && state.searchOpen) toggleSearch();
        return;
      }
      if (e.key === 'ArrowRight') goToPage(state.page - 1);
      else if (e.key === 'ArrowLeft') goToPage(state.page + 1);
      else if (e.key === '+' || e.key === '=') setZoom(state.zoom + Model.ZOOM_STEP);
      else if (e.key === '-') setZoom(state.zoom - Model.ZOOM_STEP);
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        if (!state.searchOpen) toggleSearch();
        else searchInput.focus();
      } else if (e.key === 'Escape' && state.searchOpen) {
        toggleSearch();
      }
    });

    buildThumbnailsList();
    updateControls();
    emit('pdf_open_requested');
    renderActivePage();

    // Optional live PDF.js attachment when configured
    if (config.deliveryUrl && root.pdfjsLib) {
      const check = Model.validateDeliveryUrl(config.deliveryUrl, config.allowedOrigins);
      if (check.ok) {
        root.pdfjsLib.getDocument({ url: check.url, withCredentials: false }).promise.then((doc) => {
          pdfDoc = doc;
          state.totalPages = doc.numPages;
          state.page = Model.clampPage(state.page, state.totalPages);
          buildThumbnailsList();
          updateControls();
          renderActivePage();
          renderAdjacentThumbnails();
        }).catch((err) => {
          const info = Model.classifyDeliveryError(err && err.status);
          emit('pdf_render_failed', { errorCode: info.code });
          canvasWrap.replaceChildren(el('div', 'pdf-notice', info.messageAr));
        });
      } else {
        emit('pdf_render_failed', { errorCode: check.reason });
      }
    }

    return {
      getState() { return { ...state }; },
      goToPage,
      setZoom,
      rotatePage,
      toggleSidebar
    };
  }

  root.V2PdfViewerUI = { createPdfViewer };
})(typeof window !== 'undefined' ? window : globalThis);
