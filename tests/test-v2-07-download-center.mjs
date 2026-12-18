import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const rootDir = path.resolve(process.cwd());
const Model = require(path.join(rootDir, 'js', 'v2-download-model.js'));

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`PASS ${name}`);
}

test('chooses direct download for single item and skips ZIP overhead', () => {
  const plan = Model.planDownload([
    { id: 'f1', title: 'Lecture 1.pdf', folderPath: ['OOP'], sizeBytes: 2 * 1024 * 1024, published: true }
  ]);
  assert.equal(plan.strategy, 'direct');
  assert.equal(plan.totalFiles, 1);
  assert.equal(plan.parts.length, 1);
});

test('chooses single zip for multiple items within limits', () => {
  const plan = Model.planDownload([
    { id: 'f1', title: 'Lec 1.pdf', folderPath: ['OOP', 'Lectures'], sizeBytes: 5 * 1024 * 1024 },
    { id: 'f2', title: 'Lec 2.pdf', folderPath: ['OOP', 'Lectures'], sizeBytes: 7 * 1024 * 1024 }
  ]);
  assert.equal(plan.strategy, 'zip');
  assert.equal(plan.totalFiles, 2);
  assert.equal(plan.parts.length, 1);
});

test('splits oversized selection into safe bounded parts', () => {
  const plan = Model.planDownload([
    { id: 'f1', title: 'A.pdf', sizeBytes: 60 * 1024 * 1024 },
    { id: 'f2', title: 'B.pdf', sizeBytes: 60 * 1024 * 1024 },
    { id: 'f3', title: 'C.pdf', sizeBytes: 20 * 1024 * 1024 }
  ], { maxZipBytes: 100 * 1024 * 1024 });

  assert.equal(plan.strategy, 'split');
  assert.equal(plan.parts.length, 2);
  assert.equal(plan.parts[0].length, 1);
  assert.equal(plan.parts[1].length, 2);
  assert.equal(Model.buildArchiveName('EMF', 0, 2), 'EMF-part-1-of-2.zip');
  assert.equal(Model.buildArchiveName('EMF', 1, 2), 'EMF-part-2-of-2.zip');
});

test('prevents Zip Slip and deduplicates colliding filenames', () => {
  assert.equal(
    Model.sanitizeZipEntryPath(['../../etc', 'C:\\Windows', 'Lectures'], '../secret.pdf'),
    'etc/C_/Windows/Lectures/secret.pdf'
  );
  const used = new Set();
  assert.equal(Model.deduplicateEntryPath('EMF/Lec.pdf', used), 'EMF/Lec.pdf');
  assert.equal(Model.deduplicateEntryPath('EMF/Lec.pdf', used), 'EMF/Lec (2).pdf');
  assert.equal(Model.deduplicateEntryPath('EMF/Lec.pdf', used), 'EMF/Lec (3).pdf');
});

test('filters out hidden, draft, archived and playlist items before planning', () => {
  const plan = Model.planDownload([
    { id: 'ok', title: 'Allowed.pdf', published: true, sizeBytes: 1024 },
    { id: 'hid', title: 'Hidden.pdf', hidden: true, sizeBytes: 1024 },
    { id: 'drf', title: 'Draft.pdf', published: false, sizeBytes: 1024 },
    { id: 'arc', title: 'Archived.pdf', archived: true, sizeBytes: 1024 },
    { id: 'yt', title: 'YouTube Playlist', kind: 'playlist' }
  ]);
  assert.equal(plan.strategy, 'direct');
  assert.equal(plan.totalFiles, 1);
  assert.equal(plan.items[0].id, 'ok');
  assert.equal(plan.skippedCount.unauthorizedOrHidden, 3);
  assert.equal(plan.skippedCount.nonDownloadable, 1);
});

test('tracks partial failure progress and isolates retry-failed items', () => {
  const items = [
    { id: '1', status: 'completed' },
    { id: '2', status: 'failed' },
    { id: '3', status: 'completed' },
    { id: '4', status: 'pending' }
  ];
  const sum = Model.summarizeProgress(items);
  assert.equal(sum.completed, 2);
  assert.equal(sum.failed, 1);
  assert.equal(sum.pending, 1);
  assert.equal(sum.percent, 75);
  assert.deepEqual(Model.getFailedItems(items).map((i) => i.id), ['2']);
});

test('telemetry never claims local disk save is verified', () => {
  const ev = Model.createDownloadEvent('download_zip_ready', {
    strategy: 'zip',
    archiveName: 'EMF.zip',
    fileCount: 3,
    totalBytes: 15000000
  });
  assert.equal(ev.event_type, 'download_zip_ready');
  assert.equal(ev.delivery_outcome_verified, false);
});

test('UI source avoids innerHTML and never leaks admin controls', () => {
  const uiCode = fs.readFileSync(path.join(rootDir, 'js', 'v2-download-center-ui.js'), 'utf8');
  assert.equal(/\.innerHTML\b/.test(uiCode), false);
  assert.equal(uiCode.includes('لوحة تحكم المشرف'), false);
  assert.equal(uiCode.includes('is_admin'), false);
});

console.log(`\nALL V2-07 DOWNLOAD CENTER TESTS PASSED: ${passed}/${passed}`);
