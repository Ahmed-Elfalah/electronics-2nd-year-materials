/**
 * V2-05 Student Material Explorer — Responsive RTL UI Controller
 * Uses safe DOM creation (textContent / createElement) — no raw HTML string injection.
 * No admin links are ever rendered in the student UI.
 */
(function (root) {
  'use strict';

  const Model = root.V2ExplorerModel;
  if (!Model) {
    throw new Error('V2ExplorerModel must be loaded before v2-explorer-ui.js');
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function bdi(text, dir) {
    const node = document.createElement('bdi');
    if (dir) node.setAttribute('dir', dir);
    node.textContent = String(text);
    return node;
  }

  function createExplorerApp(config) {
    const container = config.container;
    const onTelemetry = typeof config.onTelemetry === 'function' ? config.onTelemetry : function () {};
    const onPreviewItem = typeof config.onPreviewItem === 'function' ? config.onPreviewItem : null;
    const onDownloadSelection = typeof config.onDownloadSelection === 'function' ? config.onDownloadSelection : null;
    const onLogout = typeof config.onLogout === 'function' ? config.onLogout : null;
    const studentName = config.studentName ? String(config.studentName) : 'طالب';
    const notifications = Array.isArray(config.notifications) ? config.notifications.map((n) => ({ ...n })) : [];

    let tree = Model.buildCatalogTree(config.catalogData || { levels: [] }, config.termsByKey || {});
    let view = 'home'; // 'home' | 'sources' | 'explorer'
    let termModalOpen = false;
    let activeTermKey = tree.defaultTermKey;
    let activeSubjectId = null;
    let activeSourceId = null;
    let activeFolderIds = [];
    let searchQuery = '';
    const selectedItemIds = new Set();
    let toastTimer = null;
    const THEME_KEY = 'e2ym_v2_theme';

    function getSavedTheme() {
      try {
        return root.localStorage && root.localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light';
      } catch (_err) {
        return 'light';
      }
    }

    function applyTheme(theme) {
      const next = theme === 'dark' ? 'dark' : 'light';
      document.documentElement.setAttribute('data-theme', next);
      try {
        if (root.localStorage) root.localStorage.setItem(THEME_KEY, next);
      } catch (_err) {}
      return next;
    }

    let currentTheme = applyTheme(getSavedTheme());

    function renderThemeToggle() {
      const btn = el('button', 'v2-icon-btn', currentTheme === 'dark' ? '☀️' : '🌙');
      btn.type = 'button';
      btn.setAttribute('aria-label', currentTheme === 'dark' ? 'تفعيل الوضع الفاتح' : 'تفعيل الوضع الداكن');
      btn.setAttribute('title', currentTheme === 'dark' ? 'الوضع الفاتح' : 'الوضع الداكن');
      btn.addEventListener('click', () => {
        currentTheme = applyTheme(currentTheme === 'dark' ? 'light' : 'dark');
        btn.textContent = currentTheme === 'dark' ? '☀️' : '🌙';
        btn.setAttribute('aria-label', currentTheme === 'dark' ? 'تفعيل الوضع الفاتح' : 'تفعيل الوضع الداكن');
        btn.setAttribute('title', currentTheme === 'dark' ? 'الوضع الفاتح' : 'الوضع الداكن');
      });
      return btn;
    }

    function emit(eventType, extra) {
      const loc = Model.findLocation(tree, activeTermKey, activeSubjectId, activeSourceId, activeFolderIds);
      const leafFolder = loc.folderChain[loc.folderChain.length - 1] || null;
      const payload = Model.createTelemetryEvent(eventType, {
        levelKey: loc.level && loc.level.key,
        termKey: loc.term && loc.term.key,
        subjectId: loc.subject && loc.subject.id,
        sourceId: loc.source && loc.source.id,
        folderId: leafFolder && leafFolder.id,
        ...extra
      });
      onTelemetry(payload);
    }

    function showToast(message) {
      let toast = container.querySelector('.v2-toast');
      if (!toast) {
        toast = el('div', 'v2-toast');
        toast.setAttribute('role', 'status');
        toast.setAttribute('aria-live', 'polite');
        container.appendChild(toast);
      }
      toast.textContent = message;
      toast.hidden = false;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => {
        if (toast) toast.hidden = true;
      }, 2600);
    }

    function syncHash() {
      if (!config.syncHash) return;
      const hash = view === 'terms'
        ? ''
        : Model.buildDeepLinkHash({
          termKey: activeTermKey,
          subjectId: view === 'home' ? null : activeSubjectId,
          sourceId: view === 'explorer' ? activeSourceId : null,
          folderIds: view === 'explorer' ? activeFolderIds : []
        });
      if (root.location && root.location.hash !== hash) {
        if (root.history && root.history.replaceState) {
          root.history.replaceState(null, '', hash || root.location.pathname + root.location.search);
        } else {
          root.location.hash = hash;
        }
      }
    }

    function applyHash(hash) {
      const parsed = Model.parseDeepLinkHash(hash);
      if (!parsed.termKey) return false;
      const loc = Model.findLocation(tree, parsed.termKey, parsed.subjectId, parsed.sourceId, parsed.folderIds);
      if (!loc.term) return false;
      activeTermKey = loc.term.key;
      if (loc.subject) {
        activeSubjectId = loc.subject.id;
        if (loc.source) {
          activeSourceId = loc.source.id;
          activeFolderIds = loc.folderChain.map((f) => f.id);
          view = 'explorer';
        } else {
          view = loc.subject.sources.length >= 2 ? 'sources' : 'explorer';
        }
      } else {
        view = 'home';
      }
      return true;
    }

    function renderFooter() {
      const footer = el('footer', 'v2-footer');
      const wrap = el('div', 'v2-container');
      const banner = el('div', 'credit-banner');
      banner.setAttribute('dir', 'ltr');
      banner.tabIndex = 0;

      const win = el('div', 'credit-window');

      const buildCreditCopy = (isStatic) => {
        const p = el('p', isStatic ? 'credit-copy credit-static' : 'credit-copy');
        p.setAttribute('lang', 'en');
        p.append('Organized & Compiled by ');
        const strong = el('strong', '', 'Ahmed Elfalah');
        const year = el('span', 'credit-year', ' · 2026');
        p.append(strong, year);
        return p;
      };

      win.appendChild(buildCreditCopy(true));

      const track = el('div', 'credit-track');
      track.setAttribute('aria-hidden', 'true');
      const lanes = el('div', 'credit-lanes');
      const lane = el('div', 'credit-lane');

      for (let i = 0; i < 3; i += 1) {
        const pulse = el('span', 'credit-pulse');
        lane.append(buildCreditCopy(false), pulse);
      }

      lanes.append(lane, lane.cloneNode(true));
      track.appendChild(lanes);
      win.appendChild(track);
      banner.appendChild(win);
      wrap.appendChild(banner);
      footer.appendChild(wrap);
      return footer;
    }

    function renderUserPill(loc) {
      const pill = el('div', 'v2-user-pill');
      const avatar = el('span', 'v2-avatar', studentName.trim().charAt(0).toUpperCase() || 'ط');
      avatar.setAttribute('aria-hidden', 'true');

      const meta = el('div', 'v2-user-meta');
      const greet = el('span', 'v2-user-greeting');
      greet.append('أهلاً يا ', el('span', 'v2-cyan', studentName), ' 👋');

      const termLabel = loc.level && loc.term
        ? `${loc.level.shortName} · ${loc.term.name} ⌄`
        : 'اختيار الترم ⌄';
      const termBtn = el('button', 'v2-term-btn', termLabel);
      termBtn.type = 'button';
      termBtn.addEventListener('click', () => {
        termModalOpen = true;
        renderTermModal();
      });

      meta.append(greet, termBtn);

      const logoutBtn = el('button', 'v2-btn v2-btn-ghost-dark', 'تسجيل الخروج');
      logoutBtn.type = 'button';
      logoutBtn.style.minHeight = '32px';
      logoutBtn.style.padding = '4px 12px';
      logoutBtn.style.fontSize = '12px';
      logoutBtn.addEventListener('click', () => {
        emit('logout_clicked');
        if (onLogout) onLogout();
        else showToast('تم تسجيل الخروج (وضع المعاينة)');
      });

      pill.append(avatar, meta, logoutBtn);
      return pill;
    }

    function renderNotificationsBell() {
      const wrap = el('div', 'v2-notif-wrap');
      const unreadCount = notifications.filter((n) => n.unread).length;

      const bell = el('button', 'v2-icon-btn', '🔔');
      bell.type = 'button';
      bell.setAttribute('aria-label', 'الإشعارات');
      bell.setAttribute('aria-expanded', 'false');

      if (unreadCount > 0) {
        bell.appendChild(el('span', 'v2-notif-badge', String(unreadCount)));
      }

      const popover = el('div', 'v2-notif-popover');
      popover.hidden = true;

      const head = el('div', 'v2-notif-head');
      head.appendChild(el('span', 'v2-notif-title', 'أحدث الإشعارات'));
      const markBtn = el('button', 'v2-link-btn', 'تحديد كمقروء');
      markBtn.type = 'button';
      markBtn.addEventListener('click', () => {
        notifications.forEach((n) => { n.unread = false; });
        emit('notifications_marked_read');
        render();
      });
      head.appendChild(markBtn);
      popover.appendChild(head);

      if (!notifications.length) {
        popover.appendChild(el('p', 'v2-empty', 'لا توجد إشعارات جديدة حاليًا.'));
      } else {
        notifications.forEach((n) => {
          const item = el('button', 'v2-notif-item');
          item.type = 'button';
          item.append(
            el('span', 'v2-notif-item-ctx', n.context || ''),
            el('span', 'v2-notif-item-msg', n.message || '')
          );
          item.addEventListener('click', () => {
            n.unread = false;
            popover.hidden = true;
            bell.setAttribute('aria-expanded', 'false');
            emit('notification_opened', { subjectId: n.subjectId, sourceId: n.sourceId, folderId: n.folderId });
            if (n.subjectId) {
              openSubject(n.subjectId, n.sourceId, n.folderIds || []);
            } else {
              render();
            }
          });
          popover.appendChild(item);
        });
      }

      bell.addEventListener('click', (e) => {
        e.stopPropagation();
        const nextOpen = popover.hidden;
        popover.hidden = !nextOpen;
        bell.setAttribute('aria-expanded', String(nextOpen));
        if (nextOpen) emit('notifications_opened');
      });

      wrap.append(bell, popover);
      return wrap;
    }

    function openSubject(subjectId, sourceId, folderIds) {
      const loc = Model.findLocation(tree, activeTermKey, subjectId, sourceId, folderIds);
      if (!loc.subject) return;
      activeSubjectId = loc.subject.id;

      if (!sourceId && loc.subject.sources.length >= 2) {
        activeSourceId = null;
        activeFolderIds = [];
        view = 'sources';
        emit('subject_source_picker_opened', { subjectId: loc.subject.id });
      } else if (loc.source) {
        activeSourceId = loc.source.id;
        activeFolderIds = loc.folderChain.map((f) => f.id);
        view = 'explorer';
        emit('folder_opened', {
          subjectId: loc.subject.id,
          sourceId: loc.source.id,
          folderId: activeFolderIds[activeFolderIds.length - 1]
        });
      } else {
        view = 'explorer';
      }
      syncHash();
      render();
    }

    function closeTermModal() {
      termModalOpen = false;
      const existing = container.querySelector('.v2-modal-backdrop');
      if (existing) existing.remove();
    }

    function renderTermModal() {
      const existing = container.querySelector('.v2-modal-backdrop');
      if (existing) existing.remove();
      if (!termModalOpen) return;

      const backdrop = el('div', 'v2-modal-backdrop');
      backdrop.setAttribute('role', 'dialog');
      backdrop.setAttribute('aria-modal', 'true');
      backdrop.setAttribute('aria-labelledby', 'v2-term-modal-title');
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) closeTermModal();
      });

      const modal = el('div', 'v2-term-modal');
      const head = el('div', 'v2-modal-head');
      const title = el('h2', 'v2-modal-title', 'اختار الفرقة والترم');
      title.id = 'v2-term-modal-title';
      const closeBtn = el('button', 'v2-modal-close', '×');
      closeBtn.type = 'button';
      closeBtn.setAttribute('aria-label', 'إغلاق');
      closeBtn.addEventListener('click', closeTermModal);
      head.append(title, closeBtn);
      modal.appendChild(head);

      tree.levels.forEach((level) => {
        const group = el('div', 'v2-modal-level');
        group.appendChild(el('span', 'v2-modal-level-title', level.name));
        const row = el('div', 'v2-modal-terms-row');

        level.terms.forEach((term) => {
          const isCurrent = term.key === activeTermKey && term.status === 'available';
          const btn = el('button', `v2-modal-term-btn${isCurrent ? ' is-current' : ''}`);
          btn.type = 'button';
          btn.appendChild(el('span', '', term.name));

          if (term.status !== 'available') {
            btn.disabled = true;
            btn.setAttribute('aria-disabled', 'true');
            btn.appendChild(el('span', 'v2-pill v2-pill-info', term.statusLabel));
          } else {
            if (!isCurrent) {
              btn.appendChild(el('span', 'v2-pill v2-pill-success', term.statusLabel));
            }
            btn.addEventListener('click', () => {
              activeTermKey = term.key;
              activeSubjectId = null;
              activeSourceId = null;
              activeFolderIds = [];
              searchQuery = '';
              view = 'home';
              termModalOpen = false;
              emit('term_selected', { levelKey: level.key, termKey: term.key });
              syncHash();
              render();
            });
          }
          row.appendChild(btn);
        });

        group.appendChild(row);
        modal.appendChild(group);
      });

      backdrop.appendChild(modal);
      container.appendChild(backdrop);
      closeBtn.focus();
    }

    function renderHomeView(rootEl, loc) {
      const bannerWrap = el('div', 'v2-container v2-banner-wrap');
      const banner = el('header', 'v2-banner');
      const topRow = el('div', 'v2-banner-top');
      const leftTools = el('div');
      leftTools.style.display = 'flex';
      leftTools.style.alignItems = 'center';
      leftTools.style.gap = '8px';
      leftTools.append(renderNotificationsBell(), renderThemeToggle());
      topRow.append(leftTools, renderUserPill(loc));

      const hero = el('div', 'v2-hero');
      const heroEn = el('h1', 'v2-hero-en', loc.level ? loc.level.heading : 'Electronics Resources');
      heroEn.setAttribute('dir', 'ltr');
      const heroAr = el('span', 'v2-hero-ar', `${loc.level ? loc.level.name : ''} — هندسة إلكترونيات — ${loc.term ? loc.term.name : ''}`);
      const bar = el('span', 'v2-cyan-bar');
      bar.setAttribute('aria-hidden', 'true');
      const heroDesc = el('p', 'v2-hero-desc', (loc.term && loc.term.description) || 'كل اللي محتاجه للترم من محاضرات وشيتات ومراجع وامتحانات، في مكان واحد.');
      hero.append(heroEn, heroAr, bar, heroDesc);

      banner.append(topRow, hero);
      bannerWrap.appendChild(banner);

      const main = el('main', 'v2-container v2-main');

      // Search card
      const searchCard = el('div', 'v2-card v2-search-card');
      const searchInput = el('input', 'v2-search-input');
      searchInput.type = 'search';
      searchInput.value = searchQuery;
      searchInput.placeholder = 'دوّر على مادة، دكتور، مجلد، شيت، فاينل... (عربي / English)';
      searchInput.setAttribute('aria-label', 'البحث في المواد والمجلدات');

      const statusText = el('div', 'v2-search-status');
      const grid = el('div', 'v2-grid-3');

      function renderSubjectsGrid() {
        const allSubjects = (loc.term && loc.term.subjects) || [];
        const matched = Model.filterSubjects(allSubjects, searchQuery);
        grid.replaceChildren();

        if (!matched.length) {
          statusText.textContent = 'لا توجد نتائج مطابقة لبحثك.';
          const emptyCard = el('div', 'v2-card v2-empty', 'جرّب البحث باسم مادة أو دكتور أو كلمة مثل Sheets أو Exams.');
          grid.appendChild(emptyCard);
          return;
        }

        statusText.textContent = searchQuery.trim()
          ? `تم العثور على ${matched.length} مادة مطابقة`
          : `المواد المتاحة: ${allSubjects.length}`;

        matched.forEach((subj) => {
          const card = el('article', 'v2-card v2-subject-card');
          const top = el('div');
          top.style.display = 'flex';
          top.style.flexDirection = 'column';
          top.style.gap = '10px';

          const head = el('div', 'v2-subject-head');
          head.appendChild(el('span', 'v2-subject-icon', subj.code || String(subj.number)));

          const isMulti = subj.sources.length >= 2;
          const badgeText = isMulti
            ? `${subj.sources.length} دكاترة`
            : subj.doctor || (subj.sources[0] && subj.sources[0].name) || '';
          if (badgeText) {
            head.appendChild(el('span', `v2-pill ${isMulti ? 'v2-pill-info' : 'v2-pill-muted'}`, badgeText));
          }

          const title = el('h2', 'v2-subject-title', subj.arTitle);
          const enTitle = el('span', 'v2-subject-en');
          enTitle.setAttribute('dir', 'ltr');
          enTitle.textContent = subj.enTitle;

          const tagsRow = el('div', 'v2-tags-row');
          tagsRow.setAttribute('dir', 'ltr');
          const previewFolders = (subj.sources[0] && subj.sources[0].folders) || [];
          previewFolders.slice(0, 4).forEach((f) => {
            tagsRow.appendChild(el('span', 'v2-tag', f.name));
          });

          top.append(head, title, enTitle, tagsRow);

          const actionBtn = el('button', 'v2-btn v2-btn-primary v2-btn-block', isMulti ? 'اختر الدكتور ←' : 'افتح المادة ←');
          actionBtn.type = 'button';
          actionBtn.addEventListener('click', () => openSubject(subj.id));

          card.append(top, actionBtn);
          grid.appendChild(card);
        });
      }

      let searchTimer = null;
      searchInput.addEventListener('input', () => {
        searchQuery = searchInput.value;
        renderSubjectsGrid();
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => {
          const matched = Model.filterSubjects((loc.term && loc.term.subjects) || [], searchQuery);
          emit('explorer_search', {
            queryLength: searchQuery.trim().length,
            resultCount: matched.length
          });
        }, 300);
      });

      searchCard.append(searchInput, statusText);
      renderSubjectsGrid();

      main.append(searchCard, grid);
      rootEl.append(bannerWrap, main, renderFooter());
    }

    function renderSourcePickerView(rootEl, loc) {
      const subj = loc.subject;
      if (!subj) {
        view = 'home';
        render();
        return;
      }

      const bannerWrap = el('div', 'v2-container v2-banner-wrap');
      const banner = el('header', 'v2-banner');
      const topRow = el('div', 'v2-banner-top');

      const backBtn = el('button', 'v2-btn v2-btn-ghost-dark', '→ الرئيسية');
      backBtn.type = 'button';
      backBtn.addEventListener('click', () => {
        view = 'home';
        activeSubjectId = null;
        syncHash();
        render();
      });

      topRow.append(backBtn, el('span', 'v2-pill v2-pill-info', `${subj.sources.length} دكاترة`));

      const hero = el('div', 'v2-hero');
      const en = el('span', 'v2-mono v2-cyan', subj.enTitle);
      en.setAttribute('dir', 'ltr');
      hero.append(
        en,
        el('h1', 'v2-hero-en', 'اختر الدكتور أو مصدر الماتريال'),
        el('span', 'v2-cyan-bar'),
        el('p', 'v2-hero-desc', 'اختر الدكتور لعرض محاضراته، سكاشنه، امتحاناته، وكويزاته بالترتيب.')
      );

      banner.append(topRow, hero);
      bannerWrap.appendChild(banner);

      const main = el('main', 'v2-container v2-main');
      const grid = el('div', 'v2-grid-3');

      subj.sources.forEach((src) => {
        const card = el('article', 'v2-card v2-subject-card');
        const folderCount = Model.countFoldersRecursive(src.folders);
        const fileCount = Model.countItemsRecursive(src.folders);

        const top = el('div');
        top.style.display = 'flex';
        top.style.flexDirection = 'column';
        top.style.gap = '10px';

        const head = el('div', 'v2-subject-head');
        head.appendChild(el('span', 'v2-subject-icon', 'DR'));
        if (src.badge && src.badge.text) {
          const tone = src.badge.tone === 'success' ? 'v2-pill-success' : src.badge.tone === 'warning' ? 'v2-pill-warning' : 'v2-pill-info';
          head.appendChild(el('span', `v2-pill ${tone}`, src.badge.text));
        }

        const tagsRow = el('div', 'v2-tags-row');
        tagsRow.setAttribute('dir', 'ltr');
        src.folders.slice(0, 4).forEach((f) => tagsRow.appendChild(el('span', 'v2-tag', f.name)));

        top.append(
          head,
          el('h2', 'v2-subject-title', src.name),
          el('span', 'v2-item-meta', `${folderCount} مجلدات · ${fileCount} ملف`),
          tagsRow
        );

        const openBtn = el('button', 'v2-btn v2-btn-primary v2-btn-block', 'فتح محتوى الدكتور ←');
        openBtn.type = 'button';
        openBtn.addEventListener('click', () => openSubject(subj.id, src.id, []));

        card.append(top, openBtn);
        grid.appendChild(card);
      });

      main.appendChild(grid);
      rootEl.append(bannerWrap, main, renderFooter());
    }

    function renderExplorerView(rootEl, loc) {
      if (!loc.subject || !loc.source) {
        view = 'home';
        render();
        return;
      }

      const activeFolder = loc.folderChain[loc.folderChain.length - 1] || null;
      const parentFolder = loc.folderChain.length > 1 ? loc.folderChain[loc.folderChain.length - 2] : null;
      const topFolder = loc.folderChain[0] || null;

      const topbar = el('header', 'v2-topbar');
      const inner = el('div', 'v2-container v2-topbar-inner');
      const start = el('div', 'v2-topbar-start');

      const homeBtn = el('button', 'v2-btn v2-btn-ghost-dark', '→ الرئيسية');
      homeBtn.type = 'button';
      homeBtn.addEventListener('click', () => {
        view = 'home';
        activeSubjectId = null;
        activeSourceId = null;
        activeFolderIds = [];
        syncHash();
        render();
      });

      start.append(homeBtn, el('h1', 'v2-topbar-title', loc.subject.arTitle));

      const zipBtn = el('button', 'v2-btn v2-btn-primary', 'تحميل المحدد (ZIP)');
      zipBtn.type = 'button';
      zipBtn.addEventListener('click', () => {
        const ids = Array.from(selectedItemIds);
        emit('download_selection_requested', { selectedCount: ids.length });
        if (onDownloadSelection) onDownloadSelection(ids, loc);
        else showToast(`جاهز لتصدير ZIP (${ids.length} عنصر محدد) — يُفعّل في V2-07`);
      });

      inner.append(start, renderThemeToggle(), zipBtn);
      topbar.appendChild(inner);

      const main = el('main', 'v2-container v2-main v2-has-mobile-bar');

      // Breadcrumbs
      const bc = el('nav', 'v2-breadcrumbs');
      bc.setAttribute('aria-label', 'مسار المجلد');
      const addCrumb = (label, onClick, isLtr, isCurrent) => {
        if (bc.childNodes.length > 0) {
          const sep = el('span', '', '‹');
          sep.setAttribute('aria-hidden', 'true');
          bc.appendChild(sep);
        }
        const node = onClick
          ? el('button', 'v2-crumb-btn', label)
          : el('span', isCurrent ? 'v2-crumb-current' : '', label);
        if (onClick) {
          node.type = 'button';
          node.addEventListener('click', onClick);
        }
        if (isLtr) node.setAttribute('dir', 'ltr');
        bc.appendChild(node);
      };

      addCrumb('الرئيسية', () => { view = 'home'; activeSubjectId = null; syncHash(); render(); });
      if (loc.level) addCrumb(loc.level.name, () => { termModalOpen = true; renderTermModal(); });
      if (loc.term) addCrumb(loc.term.name, null);
      addCrumb(loc.subject.crumbLabel, loc.subject.sources.length >= 2 ? () => { view = 'sources'; syncHash(); render(); } : null);
      if (loc.subject.sources.length >= 2) {
        addCrumb(loc.source.name, () => { activeFolderIds = []; syncHash(); render(); });
      }
      loc.folderChain.forEach((folder, idx) => {
        const isLast = idx === loc.folderChain.length - 1;
        addCrumb(
          folder.name,
          isLast ? null : () => {
            activeFolderIds = loc.folderChain.slice(0, idx + 1).map((f) => f.id);
            emit('breadcrumb_navigated', { folderId: folder.id });
            syncHash();
            render();
          },
          true,
          isLast
        );
      });

      // Mobile folder tabs
      const mobileTabs = el('div', 'v2-mobile-tabs');
      loc.source.folders.forEach((folder) => {
        const isActive = topFolder && topFolder.id === folder.id;
        const tab = el('button', `v2-mobile-tab${isActive ? ' is-active' : ''}`, folder.name);
        tab.type = 'button';
        tab.setAttribute('dir', 'ltr');
        tab.addEventListener('click', () => {
          activeFolderIds = [folder.id];
          emit('folder_opened', { folderId: folder.id });
          syncHash();
          render();
        });
        mobileTabs.appendChild(tab);
      });

      // Layout: Desktop Sidebar + Main Explorer Content
      const layout = el('div', 'v2-explorer-layout');
      const sidebar = el('aside', 'v2-card v2-tree-panel');
      sidebar.appendChild(el('h2', 'v2-subject-title', 'المجلدات'));

      loc.source.folders.forEach((folder) => {
        const isActive = topFolder && topFolder.id === folder.id;
        const btn = el('button', `v2-tree-btn${isActive ? ' is-active' : ''}`);
        btn.type = 'button';
        btn.setAttribute('dir', 'ltr');
        btn.append(
          el('span', '', folder.name),
          el('span', 'v2-item-meta', String(Model.countItemsRecursive([folder])))
        );
        btn.addEventListener('click', () => {
          activeFolderIds = [folder.id];
          emit('folder_opened', { folderId: folder.id });
          syncHash();
          render();
        });
        sidebar.appendChild(btn);
      });

      const content = el('div', 'v2-explorer-main');

      // Active folder header card + nested subfolder cards
      const headerCard = el('div', 'v2-card');
      const headerTop = el('div', 'v2-subject-head');
      const titleGroup = el('div');
      titleGroup.style.display = 'flex';
      titleGroup.style.alignItems = 'center';
      titleGroup.style.gap = '10px';
      titleGroup.style.flexWrap = 'wrap';
      if (parentFolder) {
        const backToParentBtn = el('button', 'v2-btn v2-btn-soft', `→ رجوع إلى ${parentFolder.name}`);
        backToParentBtn.type = 'button';
        backToParentBtn.style.minHeight = '34px';
        backToParentBtn.style.padding = '4px 12px';
        backToParentBtn.style.fontSize = '12px';
        backToParentBtn.addEventListener('click', () => {
          activeFolderIds = loc.folderChain.slice(0, -1).map((f) => f.id);
          emit('breadcrumb_navigated', { folderId: parentFolder.id });
          syncHash();
          render();
        });
        titleGroup.appendChild(backToParentBtn);
      }
      const fTitle = el('h2', 'v2-subject-title', activeFolder ? activeFolder.name : '');
      fTitle.setAttribute('dir', 'ltr');
      titleGroup.appendChild(fTitle);
      const selPill = el('span', 'v2-pill v2-pill-info', `تم تحديد ${selectedItemIds.size}`);
      headerTop.append(titleGroup, selPill);
      headerCard.appendChild(headerTop);

      if (activeFolder && activeFolder.desc) {
        const fDesc = el('p', 'v2-hero-desc', activeFolder.desc);
        fDesc.style.color = 'var(--v2-muted)';
        fDesc.style.marginTop = '6px';
        headerCard.appendChild(fDesc);
      }

      const subParent = activeFolder && activeFolder.subfolders.length
        ? activeFolder
        : parentFolder && parentFolder.subfolders.length
          ? parentFolder
          : null;

      if (subParent) {
        const subGrid = el('div', 'v2-subfolder-grid');
        subParent.subfolders.forEach((sf) => {
          const isSubActive = activeFolder && activeFolder.id === sf.id;
          const btn = el('button', `v2-subfolder-btn${isSubActive ? ' is-active' : ''}`);
          btn.type = 'button';
          const nameSpan = el('span', '', sf.name);
          nameSpan.setAttribute('dir', 'ltr');
          btn.appendChild(nameSpan);
          if (sf.arLabel) {
            btn.appendChild(el('span', '', sf.arLabel));
          } else {
            btn.appendChild(el('span', 'v2-item-meta', String(sf.items.length)));
          }
          btn.addEventListener('click', () => {
            const baseIdx = loc.folderChain.findIndex((f) => f.id === subParent.id);
            const prefix = baseIdx >= 0 ? loc.folderChain.slice(0, baseIdx + 1).map((f) => f.id) : [];
            activeFolderIds = prefix.concat([sf.id]);
            emit('subfolder_opened', { folderId: sf.id });
            syncHash();
            render();
          });
          subGrid.appendChild(btn);
        });
        headerCard.appendChild(subGrid);
      }

      content.appendChild(headerCard);

      // Items list
      const itemsList = el('div', 'v2-items-list');
      const items = (activeFolder && activeFolder.items) || [];

      const mobileBar = el('div', 'v2-mobile-bar');
      const mobileCount = el('span', 'v2-item-title', `تم تحديد ${selectedItemIds.size}`);
      const mobileZipBtn = el('button', 'v2-btn v2-btn-primary', 'تحميل المحدد (ZIP)');
      mobileZipBtn.type = 'button';
      mobileZipBtn.addEventListener('click', () => zipBtn.click());
      mobileBar.append(mobileCount, mobileZipBtn);

      function updateSelectionLabels() {
        const text = `تم تحديد ${selectedItemIds.size}`;
        selPill.textContent = text;
        mobileCount.textContent = text;
      }

      if (!items.length) {
        const emptyText = activeFolder && activeFolder.subfolders.length
          ? 'اختر مجلدًا فرعيًا من الأعلى لعرض الملفات.'
          : 'لا توجد عناصر منشورة داخل هذا المجلد حاليًا.';
        itemsList.appendChild(el('div', 'v2-card v2-empty', emptyText));
      } else {
        items.forEach((item) => {
          const row = el('div', 'v2-card v2-item-row');
          const label = el('label', 'v2-item-label');
          const cb = document.createElement('input');
          cb.type = 'checkbox';
          cb.className = 'v2-item-cb';
          cb.checked = selectedItemIds.has(item.id);
          cb.addEventListener('change', () => {
            if (cb.checked) selectedItemIds.add(item.id);
            else selectedItemIds.delete(item.id);
            updateSelectionLabels();
          });

          const textWrap = el('div');
          textWrap.style.minWidth = '0';
          const titleSpan = el('div', 'v2-item-title');
          titleSpan.appendChild(bdi(item.title));
          textWrap.appendChild(titleSpan);
          if (item.meta) {
            const metaSpan = el('div', 'v2-item-meta', item.meta);
            metaSpan.setAttribute('dir', 'ltr');
            textWrap.appendChild(metaSpan);
          }

          label.append(cb, textWrap);

          const actions = el('div', 'v2-item-actions');
          const previewBtn = el('button', 'v2-btn v2-btn-soft', 'معاينة');
          previewBtn.type = 'button';
          previewBtn.addEventListener('click', () => {
            emit('item_preview_requested', { itemId: item.id });
            if (onPreviewItem) onPreviewItem(item, loc);
            else showToast('عارض PDF داخل البوابة سيتم تفعيله في V2-06');
          });
          actions.appendChild(previewBtn);

          if (item.url) {
            const dlLink = el('a', 'v2-btn v2-btn-primary', 'فتح');
            dlLink.href = item.url;
            dlLink.target = '_blank';
            dlLink.rel = 'noopener noreferrer';
            dlLink.addEventListener('click', () => emit('item_external_open', { itemId: item.id }));
            actions.appendChild(dlLink);
          } else {
            const dlBtn = el('button', 'v2-btn v2-btn-primary', 'تحميل');
            dlBtn.type = 'button';
            dlBtn.addEventListener('click', () => {
              emit('download_selection_requested', { itemId: item.id, selectedCount: 1 });
              if (onDownloadSelection) onDownloadSelection([item.id], loc);
              else showToast('مركز التحميل المباشر سيتم تفعيله في V2-07');
            });
            actions.appendChild(dlBtn);
          }

          row.append(label, actions);
          itemsList.appendChild(row);
        });
      }

      content.appendChild(itemsList);
      layout.append(sidebar, content);
      main.append(bc, mobileTabs, layout);
      rootEl.append(topbar, main, mobileBar, renderFooter());
    }

    function render() {
      container.replaceChildren();
      const loc = Model.findLocation(tree, activeTermKey, activeSubjectId, activeSourceId, activeFolderIds);
      if (loc.term && activeTermKey !== loc.term.key) {
        activeTermKey = loc.term.key;
      }

      if (view === 'sources') renderSourcePickerView(container, loc);
      else if (view === 'explorer') renderExplorerView(container, loc);
      else renderHomeView(container, loc);

      if (termModalOpen) renderTermModal();
    }

    // Close notifications popover & term modal on Escape or outside click
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (termModalOpen) {
          closeTermModal();
          return;
        }
        const pop = container.querySelector('.v2-notif-popover');
        const bell = container.querySelector('.v2-icon-btn');
        if (pop && !pop.hidden) {
          pop.hidden = true;
          if (bell) bell.setAttribute('aria-expanded', 'false');
        }
      }
    });

    document.addEventListener('click', (e) => {
      const pop = container.querySelector('.v2-notif-popover');
      const wrap = container.querySelector('.v2-notif-wrap');
      const bell = container.querySelector('.v2-icon-btn');
      if (pop && !pop.hidden && wrap && !wrap.contains(e.target)) {
        pop.hidden = true;
        if (bell) bell.setAttribute('aria-expanded', 'false');
      }
    });

    if (config.syncHash && root.location && root.location.hash) {
      applyHash(root.location.hash);
    }

    render();

    return {
      render,
      setCatalog(newCatalogData, newTermsByKey) {
        tree = Model.buildCatalogTree(newCatalogData, newTermsByKey);
        render();
      },
      getState() {
        return {
          view,
          activeTermKey,
          activeSubjectId,
          activeSourceId,
          activeFolderIds: activeFolderIds.slice(),
          selectedCount: selectedItemIds.size
        };
      }
    };
  }

  root.V2ExplorerUI = { createExplorerApp };
})(typeof window !== 'undefined' ? window : globalThis);
