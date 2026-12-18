import test from 'node:test';
import assert from 'node:assert/strict';
import {snapshotProposals} from '../../supabase/functions/_shared/v2-drive-proposals.mjs';

// Synthetic names and IDs only. No reader, network, database or runtime is started.
const root = 'root00000001', folder = 'folder000001';
const a = 'file00000001', b = 'file00000002', missing = 'file00000003';
const hash = 'a'.repeat(64), md5 = 'b'.repeat(32);
const snapshot = {
  rootId: root, complete: true,
  entries: [
    {id: root, parentId: null, name: 'اختبار', kind: 'folder'},
    {id: folder, parentId: root, name: 'محاضرات', kind: 'folder'},
    {id: a, parentId: folder, name: 'دوائر رقمية.pdf', kind: 'file', size: 42, sha256: hash, md5},
    {id: b, parentId: folder, name: 'نسخة.pdf', kind: 'file', size: 42, sha256: hash, md5},
  ],
};
const baseline = [
  {id: root, parentId: null, name: 'اختبار', resourceKeys: ['root-key']},
  {id: a, parentId: root, name: 'الاسم السابق.pdf', kind: 'file', size: 42, resourceKeys: ['key-a', 'alias-a']},
  {id: missing, parentId: root, name: 'ملف سابق.pdf', resourceKeys: ['key-missing']},
];
const proposals = snapshotProposals(snapshot, baseline);
const find = (type, id) => proposals.find(p => p.type === type && p.driveId === id);

test('baseline order does not change proposals', () => {
  assert.deepEqual(snapshotProposals(snapshot, [...baseline].reverse()), proposals);
});
test('move and rename retain the same identity and Arabic names', () => {
  assert.deepEqual([find('move_candidate', a).from, find('move_candidate', a).to], [root, folder]);
  assert.equal(find('rename_candidate', a).priorName, 'الاسم السابق.pdf');
  assert.equal(find('rename_candidate', a).name, 'دوائر رقمية.pdf');
  assert.deepEqual(find('rename_candidate', a).resourceKeys, ['key-a', 'alias-a']);
});
test('two matching hashes yield one duplicate decision per file', () => {
  for (const id of [a, b]) {
    const rows = proposals.filter(p => p.type === 'duplicate_review' && p.driveId === id);
    assert.equal(rows.length, 1);
    assert.deepEqual(rows[0].peers.map(p => p.algorithm).sort(), ['md5', 'sha256']);
    assert(rows[0].peers.every(p => p.count === 2 && p.id !== id));
  }
});
test('partial observation does not report absence', () => {
  const partial = snapshotProposals({...snapshot, complete: false}, baseline);
  assert(!partial.some(p => p.type === 'not_observed_review'));
  assert(find('not_observed_review', missing));
});
test('inputs remain unchanged', () => {
  const s = structuredClone(snapshot), b = structuredClone(baseline);
  snapshotProposals(snapshot, baseline);
  assert.deepEqual(snapshot, s);
  assert.deepEqual(baseline, b);
});
