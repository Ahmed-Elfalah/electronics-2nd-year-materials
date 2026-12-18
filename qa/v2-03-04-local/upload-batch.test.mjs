import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

// Evaluate the candidate's local batch planner without mounting any UI.
const sandbox = {window: {}};
runInNewContext(readFileSync(new URL('../../js/admin/upload-batch.js', import.meta.url), 'utf8'), sandbox);
const batch = sandbox.window.AdminUploadBatch;
const files = [
  {name: 'دوائر.pdf', size: 12, webkitRelativePath: 'مقرر/محاضرات/دوائر.pdf'},
  {name: 'تمارين.txt', size: 8, webkitRelativePath: 'مقرر/تمارين.txt'},
];
const plan = () => batch.plan(files, {mode: 'folder'});
const plain = value => JSON.parse(JSON.stringify(value));

test('folder plan preserves Arabic names and parent-first ordering', () => {
  const p = plan();
  assert.equal(p.fileCount, 2);
  assert.equal(p.bytes, 20);
  assert.deepEqual(plain(p.nodes.map(n => [n.path, n.parent, n.kind])), [
    ['مقرر', null, 'folder'], ['مقرر/محاضرات', 'مقرر', 'folder'],
    ['مقرر/محاضرات/دوائر.pdf', 'مقرر/محاضرات', 'file'], ['مقرر/تمارين.txt', 'مقرر', 'file'],
  ]);
});
test('simulated sequence passes generated parent IDs to children', async () => {
  const calls = [];
  const result = await batch.run(plan(), async (node, parent) => {
    calls.push([node.path, parent]);
    return {id: `local-${calls.length}`};
  });
  assert.deepEqual(calls.map(c => c[1]), [null, 'local-1', 'local-2', 'local-1']);
  assert(plain(result).every(r => r.status === 'simulated'));
});
test('uncertain result stops later items without automatic retry', async () => {
  let calls = 0;
  const result = await batch.run(plan(), async () => {
    if (++calls === 2) throw Error('synthetic interrupted response');
    return {id: `local-${calls}`};
  });
  assert.equal(calls, 2);
  assert.deepEqual(plain(result.map(r => r.status)), ['simulated', 'uncertain', 'not-started', 'not-started']);
});
test('cancellation stops after the current item', async () => {
  let stop = false, calls = 0;
  const result = await batch.run(plan(), async () => ({id: `local-${++calls}`}), {
    cancelled: () => stop, onProgress: () => { stop = true; },
  });
  assert.equal(calls, 1);
  assert.deepEqual(plain(result.map(r => r.status)), ['simulated', 'not-started', 'not-started', 'not-started']);
});
