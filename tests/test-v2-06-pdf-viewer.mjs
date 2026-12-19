import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const rootDir = path.resolve(process.cwd());
const Model = require(path.join(rootDir, 'js', 'v2-pdf-viewer-model.js'));

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`PASS ${name}`);
}

test('clamps page numbers safely within [1, totalPages]', () => {
  assert.equal(Model.clampPage(0, 81), 1);
  assert.equal(Model.clampPage(-5, 81), 1);
  assert.equal(Model.clampPage(99, 81), 81);
  assert.equal(Model.clampPage(12, 81), 12);
  assert.equal(Model.clampPage('not-a-number', 81), 1);
});

test('clamps zoom bounds and wraps rotation cleanly', () => {
  assert.equal(Model.clampZoom(10), 50);
  assert.equal(Model.clampZoom(500), 300);
  assert.equal(Model.clampZoom(135), 135);
  assert.equal(Model.nextRotation(0, 90), 90);
  assert.equal(Model.nextRotation(270, 90), 0);
  assert.equal(Model.nextRotation(0, -90), 270);
});

test('validates protected delivery URLs and enforces optional origin allowlist', () => {
  assert.equal(Model.validateDeliveryUrl('javascript:alert(1)').ok, false);
  assert.equal(Model.validateDeliveryUrl('https://user:pass@example.com/file.pdf').ok, false);
  assert.equal(
    Model.validateDeliveryUrl('https://evil.example/file.pdf', ['https://delivery.example']).ok,
    false
  );
  assert.equal(
    Model.validateDeliveryUrl('https://delivery.example/pdf/123', ['https://delivery.example']).ok,
    true
  );
});

test('builds valid HTTP Range headers for partial PDF delivery', () => {
  assert.equal(Model.buildRangeHeader(0, 65535), 'bytes=0-65535');
  assert.equal(Model.buildRangeHeader(1024), 'bytes=1024-');
  assert.equal(Model.buildRangeHeader(500, 100), 'bytes=500-500');
});

test('classifies delivery HTTP errors with Arabic messages', () => {
  assert.equal(Model.classifyDeliveryError(401).code, 'unauthorized');
  assert.equal(Model.classifyDeliveryError(403).code, 'forbidden');
  assert.equal(Model.classifyDeliveryError(404).code, 'not_found');
  assert.equal(Model.classifyDeliveryError(416).code, 'range_not_satisfiable');
  assert.equal(Model.classifyDeliveryError(429).code, 'rate_limited');
  assert.equal(Model.classifyDeliveryError(503).code, 'server_error');
});

test('persists and restores last page safely using injected storage', () => {
  const store = new Map();
  const mockStorage = {
    setItem(k, v) { store.set(k, v); },
    getItem(k) { return store.has(k) ? store.get(k) : null; }
  };

  assert.equal(Model.saveLastPage(mockStorage, 'SUB_01_EMF_MAT_NOTEBOOK', 17, 81), true);
  assert.equal(Model.loadLastPage(mockStorage, 'SUB_01_EMF_MAT_NOTEBOOK', 81), 17);
  // Clamps if totalPages shrinks on a newer edition
  assert.equal(Model.loadLastPage(mockStorage, 'SUB_01_EMF_MAT_NOTEBOOK', 10), 10);
  assert.equal(Model.loadLastPage(mockStorage, 'MISSING', 10), null);
});

test('computes lazy adjacent thumbnail page window accurately', () => {
  assert.deepEqual(Model.getAdjacentPages(1, 10, 2), [1, 2, 3]);
  assert.deepEqual(Model.getAdjacentPages(5, 10, 2), [3, 4, 5, 6, 7]);
  assert.deepEqual(Model.getAdjacentPages(10, 10, 2), [8, 9, 10]);
});

test('minimizes PDF search telemetry (no raw query or clipboard content)', () => {
  const ev = Model.createPdfEvent('pdf_search_used', {
    resourceKey: 'SUB_01_EMF_MAT_NOTEBOOK',
    page: 3,
    totalPages: 81,
    query: 'معادلة ماكسويل السرية',
    queryLength: 21,
    resultCount: 4,
    copiedText: 'do not store'
  });
  assert.equal(ev.event_type, 'pdf_search_used');
  assert.equal(ev.query_length, 21);
  assert.equal(ev.result_count, 4);
  assert.equal('query' in ev, false);
  assert.equal('copiedText' in ev, false);
});

test('UI source avoids innerHTML and never leaks admin controls', () => {
  const uiCode = fs.readFileSync(path.join(rootDir, 'js', 'v2-pdf-viewer-ui.js'), 'utf8');
  assert.equal(/\.innerHTML\b/.test(uiCode), false);
  assert.equal(uiCode.includes('لوحة تحكم المشرف'), false);
  assert.equal(uiCode.includes('is_admin'), false);
});

console.log(`\nALL V2-06 PDF VIEWER TESTS PASSED: ${passed}/${passed}`);
