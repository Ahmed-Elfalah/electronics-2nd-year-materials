import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const rootDir = path.resolve(process.cwd());
const ExplorerModel = require(path.join(rootDir, 'js', 'v2-explorer-model.js'));
const PdfModel = require(path.join(rootDir, 'js', 'v2-pdf-viewer-model.js'));
const DownloadModel = require(path.join(rootDir, 'js', 'v2-download-model.js'));
const Timeline = require(path.join(rootDir, 'js', 'v2-timeline-model.js'));

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`PASS ${name}`);
}

test('accepts cross-stage events from V2-05, V2-06 and V2-07', () => {
  const e1 = ExplorerModel.createTelemetryEvent('explorer_search', {
    levelKey: 'year-2',
    termKey: 'year-2-t1',
    queryLength: 5,
    resultCount: 2
  });
  const e2 = PdfModel.createPdfEvent('pdf_open_requested', {
    resourceKey: 'SUB_01_EMF_MAT_NOTEBOOK',
    page: 1,
    totalPages: 24
  });
  const e3 = DownloadModel.createDownloadEvent('download_zip_ready', {
    strategy: 'zip',
    archiveName: 'EMF.zip',
    fileCount: 3
  });

  const clean = Timeline.sortChronological([e3, e1, e2]);
  assert.equal(clean.length, 3);
  const dlEvent = clean.find((e) => e.event_type === 'download_zip_ready');
  assert.ok(dlEvent);
  assert.equal(dlEvent.delivery_outcome_verified, false);
});

test('strips disallowed sensitive fields and rejects unknown event types', () => {
  const sanitized = Timeline.sanitizeEvent({
    event_type: 'pdf_search_used',
    occurred_at: '2026-12-19T00:00:00.000Z',
    resource_key: 'doc1',
    query: 'secret text',
    copiedText: 'do not store',
    jwt: 'eyJ.fake.token',
    password: '123',
    query_length: 11,
    result_count: 3
  });
  assert.ok(sanitized);
  assert.equal('query' in sanitized, false);
  assert.equal('copiedText' in sanitized, false);
  assert.equal('jwt' in sanitized, false);
  assert.equal('password' in sanitized, false);
  assert.equal(sanitized.query_length, 11);

  assert.equal(Timeline.sanitizeEvent({ event_type: 'keystroke_logged' }), null);
});

test('deduplicates retried events by event_id or 1-second signature bucket', () => {
  const events = [
    { event_id: 'abc', event_type: 'pdf_open_requested', occurred_at: '2026-12-19T00:00:01.000Z', resource_key: 'r1' },
    { event_id: 'abc', event_type: 'pdf_open_requested', occurred_at: '2026-12-19T00:00:05.000Z', resource_key: 'r1' },
    { event_type: 'folder_opened', occurred_at: '2026-12-19T00:00:10.100Z', folder_id: 'f1', user_id: 'u1' },
    { event_type: 'folder_opened', occurred_at: '2026-12-19T00:00:10.800Z', folder_id: 'f1', user_id: 'u1' },
    { event_type: 'folder_opened', occurred_at: '2026-12-19T00:00:15.000Z', folder_id: 'f1', user_id: 'u1' }
  ];
  const deduped = Timeline.deduplicateEvents(events);
  assert.equal(deduped.length, 3);
});

test('groups consecutive noisy PDF page views without losing order', () => {
  const events = [
    { event_type: 'pdf_open_requested', occurred_at: '2026-12-19T00:00:01.000Z', resource_key: 'r1' },
    { event_type: 'pdf_page_viewed', occurred_at: '2026-12-19T00:00:02.000Z', resource_key: 'r1', page: 1 },
    { event_type: 'pdf_page_viewed', occurred_at: '2026-12-19T00:00:04.000Z', resource_key: 'r1', page: 3 },
    { event_type: 'pdf_page_viewed', occurred_at: '2026-12-19T00:00:06.000Z', resource_key: 'r1', page: 6 },
    { event_type: 'pdf_print_requested', occurred_at: '2026-12-19T00:00:08.000Z', resource_key: 'r1' }
  ];
  const grouped = Timeline.groupNoisyEvents(events);
  assert.equal(grouped.length, 3);
  assert.equal(grouped[1].event_type, 'pdf_page_viewed');
  assert.equal(grouped[1].count, 3);
  assert.equal(grouped[1].min_page, 1);
  assert.equal(grouped[1].max_page, 6);
});

test('filters events by date, student, term, subject and event type', () => {
  const events = [
    { event_type: 'pdf_open_requested', occurred_at: '2026-12-18T10:00:00.000Z', user_id: 'u1', term_key: 'year-2-t1', subject_id: 'emf' },
    { event_type: 'download_requested', occurred_at: '2026-12-19T10:00:00.000Z', user_id: 'u2', term_key: 'year-2-t1', subject_id: 'oop' }
  ];
  assert.equal(Timeline.filterEvents(events, { date: '2026-12-18' }).length, 1);
  assert.equal(Timeline.filterEvents(events, { userId: 'u2', eventType: 'download_requested' }).length, 1);
  assert.equal(Timeline.filterEvents(events, { subjectId: 'math5' }).length, 0);
});

test('computes accurate KPIs and flags downloads as unverified local saves', () => {
  const metrics = Timeline.computeMetrics([
    { event_type: 'pdf_open_requested', occurred_at: '2026-12-19T00:00:01.000Z', session_id: 's1' },
    { event_type: 'download_requested', occurred_at: '2026-12-19T00:00:05.000Z', session_id: 's1' },
    { event_type: 'download_item_failed', occurred_at: '2026-12-19T00:00:06.000Z', session_id: 's1' },
    { event_type: 'pdf_viewer_closed', occurred_at: '2026-12-19T00:05:01.000Z', session_id: 's1', estimated_active_ms: 300000 }
  ]);
  assert.equal(metrics.sessionsCount, 1);
  assert.equal(metrics.pdfOpens, 1);
  assert.equal(metrics.downloadRequests, 1);
  assert.equal(metrics.downloadFailures, 1);
  assert.equal(metrics.estimatedActiveMs, 300000);
  assert.equal(metrics.downloadsVerifiedSaved, false);
});

test('protects CSV exports against formula injection', () => {
  assert.equal(Timeline.safeCsvCell('=CMD|"/C calc"!A0'), "'=CMD|\"/C calc\"!A0".includes('"') ? `"'=CMD|""/C calc""!A0"` : "'=CMD");
  assert.equal(Timeline.safeCsvCell('+SUM(1,2)'), "\"'+SUM(1,2)\"");
  const csv = Timeline.exportCsv([
    { event_type: 'pdf_open_requested', occurred_at: '2026-12-19T00:00:00.000Z', user_id: '=evil()' }
  ]);
  assert.equal(csv.includes("'=evil()"), true);
});

test('applies 90-day retention window cleanly', () => {
  const now = Date.parse('2026-12-19T00:00:00.000Z');
  const events = [
    { event_type: 'pdf_open_requested', occurred_at: '2026-12-01T00:00:00.000Z' },
    { event_type: 'pdf_open_requested', occurred_at: '2026-08-01T00:00:00.000Z' } // > 90 days old
  ];
  const kept = Timeline.filterWithinRetention(events, now, 90);
  assert.equal(kept.length, 1);
});

console.log(`\nALL V2-08 ACTIVITY TIMELINE TESTS PASSED: ${passed}/${passed}`);
