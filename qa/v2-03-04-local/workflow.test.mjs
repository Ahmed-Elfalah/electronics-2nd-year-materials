import test from 'node:test';
import assert from 'node:assert/strict';
import {scanDriveTree} from '../../supabase/functions/_shared/v2-drive-inventory.mjs';
import {snapshotProposals} from '../../supabase/functions/_shared/v2-drive-proposals.mjs';

// Local synthetic provider. No network, credentials, database or application server.
const root = 'root00000001', folder = 'folder000001', target = 'folder000002';
const file = 'file00000001', copy = 'file00000002', old = 'file00000003';
const folderType = 'application/vnd.google-apps.folder';
const digest = 'c'.repeat(64);
const entry = (id, name, mimeType, parent, extra = {}) => ({
  id, name, mimeType, trashed: false, ...(parent ? {parents: [parent]} : {}), ...extra,
});
const rootEntry = entry(root, 'مجلد الاختبار', folderType);
const fileEntry = (id, name, parent) => entry(id, name, 'application/pdf', parent, {size: '42', sha256Checksum: digest});
const initial = new Map([
  [root, [[entry(folder, 'محاضرات', folderType, root), entry(target, 'تمارين', folderType, root)]]],
  [folder, [[fileEntry(file, 'دوائر.pdf', folder), fileEntry(old, 'قديم.pdf', folder)]]],
  [target, [[]]],
]);
const changed = new Map([
  [root, [[entry(folder, 'محاضرات', folderType, root)], [entry(target, 'تمارين', folderType, root)]]],
  [folder, [[]]],
  [target, [[fileEntry(file, 'دوائر محدثة.pdf', target), fileEntry(copy, 'نسخة.pdf', target)]]],
]);
function localReader(pages, failAt = null) {
  const calls = [];
  return {
    approvedRoot: root, calls,
    async getRoot() { return rootEntry; },
    async listPage(parent, token) {
      const index = token ? Number(token) : 0;
      calls.push([parent, index]);
      if (parent === failAt) throw Object.assign(new Error('synthetic interruption'), {code: 'NETWORK'});
      const list = pages.get(parent);
      if (!list || !list[index]) throw Error('invalid fixture page');
      return {files: list[index], ...(index + 1 < list.length ? {nextPageToken: String(index + 1)} : {})};
    },
  };
}
const first = await scanDriveTree(localReader(initial), root);
const baseline = first.entries.map(e => ({...e, resourceKeys: [`key-${e.id}`]}));
const reader = localReader(changed);
const second = await scanDriveTree(reader, root);
const proposals = snapshotProposals(second, baseline);

test('initial inventory captures the synthetic hierarchy', () => {
  assert.equal(first.complete, true);
  assert.equal(first.entries.length, 5);
  assert.equal(first.folders, 3);
});
test('second inventory follows pages and nested folders', () => {
  assert.equal(second.complete, true);
  assert(reader.calls.some(([id, page]) => id === root && page === 1));
  assert.equal(second.entries.length, 5);
});
test('workflow maps a moved and renamed file to its original identity', () => {
  const move = proposals.find(p => p.type === 'move_candidate' && p.driveId === file);
  const rename = proposals.find(p => p.type === 'rename_candidate' && p.driveId === file);
  assert.deepEqual([move.from, move.to], [folder, target]);
  assert.equal(rename.priorName, 'دوائر.pdf');
  assert.equal(rename.name, 'دوائر محدثة.pdf');
  assert.deepEqual(rename.resourceKeys, [`key-${file}`]);
});
test('new copy and missing file produce review suggestions', () => {
  assert(proposals.some(p => p.type === 'new_file' && p.driveId === copy));
  assert(proposals.some(p => p.type === 'duplicate_review' && p.driveId === copy));
  assert(proposals.some(p => p.type === 'not_observed_review' && p.driveId === old));
});
test('interrupted scan retains observations without suggesting missing files', async () => {
  const partial = await scanDriveTree(localReader(changed, target), root);
  assert.equal(partial.complete, false);
  assert.deepEqual(partial.errors, ['NETWORK']);
  assert(!snapshotProposals(partial, baseline).some(p => p.type === 'not_observed_review'));
});
