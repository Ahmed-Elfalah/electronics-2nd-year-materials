/**
 * V2-05 Student Material Explorer — Pure Data Model, Filtering, Deep Links & Telemetry Helpers
 * Works identically in the browser (window.V2ExplorerModel) and Node tests (module.exports).
 * Supports both legacy catalog.json/terms/*.json and V2 canonical published tree shapes.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.V2ExplorerModel = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function isVisible(node) {
    if (!node || typeof node !== 'object') return false;
    if (node.archived === true) return false;
    if (node.hidden === true) return false;
    if (node.published === false) return false;
    if (typeof node.status === 'string' && !['published', 'available', 'soon'].includes(node.status)) {
      return false;
    }
    return true;
  }

  function isTermPublished(term) {
    if (!isVisible(term)) return false;
    if (typeof term.status === 'string') {
      return term.status === 'published' || term.status === 'available';
    }
    return term.published !== false;
  }

  function normalizeArabic(value) {
    return String(value || '')
      .toLowerCase()
      .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/[يى]/g, 'ي')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function safeExternalUrl(rawUrl) {
    if (!rawUrl || typeof rawUrl !== 'string') return null;
    try {
      const parsed = new URL(rawUrl.trim());
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
      return parsed.href;
    } catch (_err) {
      return null;
    }
  }

  function normalizeItem(rawItem, index) {
    if (!rawItem || typeof rawItem !== 'object') return null;
    if (!isVisible(rawItem)) return null;
    if (rawItem.display && rawItem.display.replacedBy) return null;

    const id = String(rawItem.id || rawItem.resource_key || `item_${index}`);
    const title = String(rawItem.title || rawItem.name || rawItem.label || id);
    const kind = String(rawItem.type || rawItem.kind || 'file');
    const url = safeExternalUrl(rawItem.url);
    const meta = rawItem.meta
      ? String(rawItem.meta)
      : kind === 'playlist'
        ? 'Links'
        : rawItem.sizeLabel
          ? String(rawItem.sizeLabel)
          : '';

    return {
      id,
      title,
      kind,
      url,
      meta,
      published: rawItem.published !== false
    };
  }

  function normalizeFolder(rawFolder, index) {
    if (!rawFolder || typeof rawFolder !== 'object') return null;
    if (!isVisible(rawFolder)) return null;

    const id = String(rawFolder.id || rawFolder.key || `folder_${index}`);
    const name = String(rawFolder.name || rawFolder.title || (rawFolder.display && rawFolder.display.label) || id);
    const desc = String(
      rawFolder.desc ||
      rawFolder.description ||
      (rawFolder.display && rawFolder.display.description) ||
      ''
    );
    const url = safeExternalUrl(rawFolder.url);

    const rawItems = Array.isArray(rawFolder.items) ? rawFolder.items : [];
    const items = rawItems.map(normalizeItem).filter(Boolean);

    const childFolders = [];
    const rawSubfolders = Array.isArray(rawFolder.subfolders) ? rawFolder.subfolders : [];
    const rawChips = Array.isArray(rawFolder.chips) ? rawFolder.chips : [];

    rawSubfolders.forEach((child, childIdx) => {
      const normalized = normalizeFolder(child, childIdx);
      if (normalized) childFolders.push(normalized);
    });

    rawChips.forEach((chip, chipIdx) => {
      if (!chip || typeof chip !== 'object' || !isVisible(chip)) return;
      const chipFolder = normalizeFolder({
        id: chip.id || `${id}_chip_${chipIdx}`,
        name: chip.name || chip.label || chip.title || `Subfolder ${chipIdx + 1}`,
        desc: chip.desc || chip.description || '',
        url: chip.url,
        published: chip.published,
        archived: chip.archived,
        hidden: chip.hidden,
        items: chip.items || [],
        subfolders: chip.subfolders || [],
        chips: chip.chips || []
      }, chipIdx);
      if (chipFolder) childFolders.push(chipFolder);
    });

    return {
      id,
      name,
      arLabel: rawFolder.arLabel ? String(rawFolder.arLabel) : '',
      desc,
      category: String(rawFolder.category || 'general'),
      url,
      items,
      subfolders: childFolders
    };
  }

  function normalizeSource(rawSource, index, fallbackName) {
    if (!rawSource || typeof rawSource !== 'object') return null;
    if (!isVisible(rawSource)) return null;

    const id = String(rawSource.id || rawSource.key || `source_${index}`);
    const name = String(rawSource.name || rawSource.title || fallbackName || id);
    const rawFolders = Array.isArray(rawSource.folders)
      ? rawSource.folders
      : Array.isArray(rawSource.subfolders)
        ? rawSource.subfolders
        : [];
    const folders = rawFolders.map(normalizeFolder).filter(Boolean);

    return {
      id,
      name,
      title: String(rawSource.title || name),
      badge: rawSource.badge && typeof rawSource.badge === 'object' ? {
        text: String(rawSource.badge.text || ''),
        tone: String(rawSource.badge.tone || 'neutral')
      } : null,
      url: safeExternalUrl(rawSource.url),
      folders
    };
  }

  function normalizeSubject(rawSubject, index) {
    if (!rawSubject || typeof rawSubject !== 'object') return null;
    if (!isVisible(rawSubject)) return null;

    const id = String(rawSubject.id || rawSubject.key || `subject_${index}`);
    const arTitle = String(rawSubject.nameAr || rawSubject.arTitle || rawSubject.title || id);
    const enTitle = String(rawSubject.nameEn || rawSubject.enTitle || '');
    const doctor = String(rawSubject.doctor || '');
    const rawSources = Array.isArray(rawSubject.sources)
      ? rawSubject.sources
      : Array.isArray(rawSubject.cards)
        ? rawSubject.cards
        : [];

    const sources = rawSources
      .map((src, srcIdx) => normalizeSource(src, srcIdx, doctor || arTitle))
      .filter(Boolean);

    return {
      id,
      code: String(rawSubject.code || ''),
      number: Number(rawSubject.number || index + 1),
      arTitle,
      enTitle,
      crumbLabel: String(rawSubject.crumbLabel || (sources[0] && sources[0].title) || arTitle),
      doctor,
      icon: String(rawSubject.icon || 'menu_book'),
      url: safeExternalUrl(rawSubject.url),
      sources
    };
  }

  /**
   * Build the canonical published-only student catalog from legacy catalog.json + term JSON map
   * OR directly from a V2 tree object `{ levels: [...] }`.
   */
  function buildCatalogTree(catalogData, termsByKey) {
    if (!catalogData || typeof catalogData !== 'object') {
      return { defaultTermKey: null, levels: [] };
    }

    const termMap = termsByKey && typeof termsByKey === 'object' ? termsByKey : {};
    const rawLevels = Array.isArray(catalogData.levels) ? catalogData.levels : [];

    const levels = rawLevels
      .filter(isVisible)
      .map((rawLevel, levelIdx) => {
        const levelKey = String(rawLevel.key || rawLevel.id || `level_${levelIdx}`);
        const rawTerms = Array.isArray(rawLevel.terms) && rawLevel.terms.length
          ? rawLevel.terms
          : Object.values(termMap).filter((t) => t && t.levelKey === levelKey);

        const normalizedTerms = rawTerms
          .filter(isVisible)
          .map((rawTerm, termIdx) => {
            const termKey = String(rawTerm.key || rawTerm.id || `${levelKey}-t${termIdx + 1}`);
            const available = isTermPublished(rawTerm);
            const rawSubjects = available && Array.isArray(rawTerm.subjects) ? rawTerm.subjects : [];
            const subjects = rawSubjects.map(normalizeSubject).filter(Boolean);

            return {
              key: termKey,
              levelKey,
              number: Number(rawTerm.number || termIdx + 1),
              name: String(rawTerm.name || (Number(rawTerm.number) === 2 ? 'الترم الثاني' : 'الترم الأول')),
              description: String(rawTerm.description || rawTerm.heroDesc || ''),
              status: available ? 'available' : 'soon',
              statusLabel: available ? 'متاح' : 'قريبًا',
              rootDriveUrl: rawTerm.rootDrive ? safeExternalUrl(rawTerm.rootDrive.url) : null,
              subjects
            };
          });

        // Ensure second term placeholder exists if a legacy level only lists term 1
        if (normalizedTerms.length === 1 && normalizedTerms[0].number === 1) {
          normalizedTerms.push({
            key: `${levelKey}-t2`,
            levelKey,
            number: 2,
            name: 'الترم الثاني',
            description: '',
            status: 'soon',
            statusLabel: 'قريبًا',
            rootDriveUrl: null,
            subjects: []
          });
        } else if (normalizedTerms.length === 0) {
          normalizedTerms.push(
            {
              key: `${levelKey}-t1`,
              levelKey,
              number: 1,
              name: 'الترم الأول',
              description: '',
              status: 'soon',
              statusLabel: 'قريبًا',
              rootDriveUrl: null,
              subjects: []
            },
            {
              key: `${levelKey}-t2`,
              levelKey,
              number: 2,
              name: 'الترم الثاني',
              description: '',
              status: 'soon',
              statusLabel: 'قريبًا',
              rootDriveUrl: null,
              subjects: []
            }
          );
        }

        normalizedTerms.sort((a, b) => a.number - b.number);

        return {
          key: levelKey,
          name: String(rawLevel.name || levelKey),
          shortName: String(rawLevel.shortName || rawLevel.name || levelKey),
          heading: String(rawLevel.heading || rawLevel.enHeroTitle || rawLevel.name || levelKey),
          order: Number(rawLevel.order || levelIdx + 1),
          terms: normalizedTerms
        };
      })
      .sort((a, b) => a.order - b.order);

    const defaultTermKey = catalogData.defaultTerm ||
      (levels[0] && levels[0].terms.find((t) => t.status === 'available')?.key) ||
      null;

    return { defaultTermKey, levels };
  }

  function countFoldersRecursive(folderList) {
    let total = 0;
    (folderList || []).forEach((folder) => {
      total += 1;
      if (Array.isArray(folder.subfolders) && folder.subfolders.length) {
        total += countFoldersRecursive(folder.subfolders);
      }
    });
    return total;
  }

  function countItemsRecursive(folderList) {
    let total = 0;
    (folderList || []).forEach((folder) => {
      total += Array.isArray(folder.items) ? folder.items.length : 0;
      if (Array.isArray(folder.subfolders) && folder.subfolders.length) {
        total += countItemsRecursive(folder.subfolders);
      }
    });
    return total;
  }

  function collectSearchIndex(subject) {
    const tokens = [
      subject.arTitle,
      subject.enTitle,
      subject.code,
      subject.doctor,
      subject.crumbLabel
    ];

    function walkFolders(folders) {
      (folders || []).forEach((folder) => {
        tokens.push(folder.name, folder.arLabel, folder.desc);
        (folder.items || []).forEach((item) => tokens.push(item.title));
        if (folder.subfolders) walkFolders(folder.subfolders);
      });
    }

    (subject.sources || []).forEach((source) => {
      tokens.push(source.name, source.title);
      walkFolders(source.folders);
    });

    return normalizeArabic(tokens.filter(Boolean).join(' '));
  }

  function filterSubjects(subjects, rawQuery) {
    const q = normalizeArabic(rawQuery);
    const list = Array.isArray(subjects) ? subjects : [];
    if (!q) return list.slice();
    const parts = q.split(' ').filter(Boolean);
    return list.filter((subject) => {
      const hay = collectSearchIndex(subject);
      return parts.every((part) => hay.includes(part));
    });
  }

  function findLocation(tree, termKey, subjectId, sourceId, folderIds) {
    let level = null;
    let term = null;

    for (const candidateLevel of (tree.levels || [])) {
      const foundTerm = (candidateLevel.terms || []).find((t) => t.key === termKey);
      if (foundTerm && foundTerm.status === 'available') {
        level = candidateLevel;
        term = foundTerm;
        break;
      }
    }

    if (!term) {
      for (const candidateLevel of (tree.levels || [])) {
        const available = (candidateLevel.terms || []).find((t) => t.status === 'available');
        if (available) {
          level = candidateLevel;
          term = available;
          break;
        }
      }
    }

    if (!term) {
      return { level: null, term: null, subject: null, source: null, folderChain: [] };
    }

    const subject = subjectId ? (term.subjects || []).find((s) => s.id === subjectId) || null : null;
    if (!subject) {
      return { level, term, subject: null, source: null, folderChain: [] };
    }

    const source = sourceId
      ? (subject.sources || []).find((src) => src.id === sourceId) || subject.sources[0] || null
      : (subject.sources.length === 1 ? subject.sources[0] : null);

    if (!source) {
      return { level, term, subject, source: null, folderChain: [] };
    }

    const folderChain = [];
    let cursor = source.folders || [];
    const requestedIds = Array.isArray(folderIds) ? folderIds.filter(Boolean) : [];

    for (const fid of requestedIds) {
      const match = cursor.find((f) => f.id === fid || f.name === fid);
      if (!match) break;
      folderChain.push(match);
      cursor = match.subfolders || [];
    }

    if (!folderChain.length && source.folders && source.folders.length) {
      folderChain.push(source.folders[0]);
    }

    return { level, term, subject, source, folderChain };
  }

  function buildDeepLinkHash(state) {
    const parts = [];
    if (state && state.termKey) parts.push(encodeURIComponent(state.termKey));
    if (state && state.subjectId) parts.push(encodeURIComponent(state.subjectId));
    if (state && state.sourceId) parts.push(encodeURIComponent(state.sourceId));
    if (state && Array.isArray(state.folderIds) && state.folderIds.length) {
      state.folderIds.forEach((fid) => {
        if (fid) parts.push(encodeURIComponent(fid));
      });
    }
    return parts.length ? `#${parts.join('/')}` : '';
  }

  function parseDeepLinkHash(hash) {
    const clean = String(hash || '').replace(/^#\/?/, '').trim();
    if (!clean) return { termKey: null, subjectId: null, sourceId: null, folderIds: [] };
    const segments = clean.split('/').filter(Boolean).map((seg) => {
      try {
        return decodeURIComponent(seg);
      } catch (_err) {
        return seg;
      }
    });
    return {
      termKey: segments[0] || null,
      subjectId: segments[1] || null,
      sourceId: segments[2] || null,
      folderIds: segments.slice(3)
    };
  }

  /**
   * Privacy-minimized telemetry event payload builder (no raw search text, no clipboard/file contents).
   */
  function createTelemetryEvent(eventType, context) {
    const ctx = context && typeof context === 'object' ? context : {};
    const base = {
      event_type: String(eventType || 'unknown'),
      occurred_at: new Date().toISOString()
    };

    if (ctx.levelKey) base.level_key = String(ctx.levelKey).slice(0, 64);
    if (ctx.termKey) base.term_key = String(ctx.termKey).slice(0, 64);
    if (ctx.subjectId) base.subject_id = String(ctx.subjectId).slice(0, 128);
    if (ctx.sourceId) base.source_id = String(ctx.sourceId).slice(0, 128);
    if (ctx.folderId) base.folder_id = String(ctx.folderId).slice(0, 128);
    if (ctx.itemId) base.item_id = String(ctx.itemId).slice(0, 128);

    if (eventType === 'explorer_search') {
      base.query_length = Number.isFinite(ctx.queryLength) ? Math.max(0, Math.floor(ctx.queryLength)) : 0;
      base.result_count = Number.isFinite(ctx.resultCount) ? Math.max(0, Math.floor(ctx.resultCount)) : 0;
    }

    if (eventType === 'download_selection_requested') {
      base.selected_count = Number.isFinite(ctx.selectedCount) ? Math.max(0, Math.floor(ctx.selectedCount)) : 0;
    }

    return base;
  }

  return {
    isVisible,
    isTermPublished,
    normalizeArabic,
    safeExternalUrl,
    buildCatalogTree,
    countFoldersRecursive,
    countItemsRecursive,
    filterSubjects,
    findLocation,
    buildDeepLinkHash,
    parseDeepLinkHash,
    createTelemetryEvent
  };
});
