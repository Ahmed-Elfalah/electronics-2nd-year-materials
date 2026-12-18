import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {webcrypto, createHash} from 'node:crypto';

const sandbox = {window: {crypto: webcrypto}};
for (const name of ['upload-batch.js', 'upload-client.js']) {
  runInNewContext(readFileSync(new URL('../../js/admin/' + name, import.meta.url), 'utf8'), sandbox);
}
const {AdminUploadBatch: batch, AdminUploadClient: client} = sandbox.window;
function file(name, text, path) {
  const f = new File([text], name);
  Object.defineProperty(f, 'webkitRelativePath', {value: path});
  return f;
}
const a = file('دوائر.txt', 'محتوى تجريبي', 'مقرر/محاضرات/دوائر.txt');
const b = file('تمارين.txt', 'synthetic text', 'مقرر/تمارين.txt');
const plain = value => JSON.parse(JSON.stringify(value));

test('manifest ordering is stable when selection order changes', async () => {
  const first = await client.prepare(batch.plan([a, b], {mode: 'folder'}));
  const second = await client.prepare(batch.plan([b, a], {mode: 'folder'}));
  assert.deepEqual(plain(first.manifest), plain(second.manifest));
  assert.deepEqual(plain(first.manifest.map(n => n.parent_index)), [null, 0, 0, 2]);
});
test('manifest hashes and byte counts match synthetic file contents', async () => {
  const prepared = await client.prepare(batch.plan([a, b], {mode: 'folder'}));
  for (const [i, f] of prepared.contents) {
    const bytes = Buffer.from(await f.arrayBuffer());
    assert.equal(prepared.manifest[i].bytes, bytes.length);
    assert.equal(prepared.manifest[i].sha256, createHash('sha256').update(bytes).digest('hex'));
  }
  assert.equal(prepared.contents.size, 2);
});
test('preparation reports file progress and retains file references', async () => {
  const progress = [];
  const prepared = await client.prepare(batch.plan([a, b], {mode: 'folder'}), {
    onProgress: (done, total) => progress.push([done, total]),
  });
  assert.deepEqual(progress.at(-1), [2, 2]);
  assert([...prepared.contents.values()].includes(a));
  assert([...prepared.contents.values()].includes(b));
});
test('changed file length stops preparation', async () => {
  const f = {name: 'sample.txt', size: 4, async arrayBuffer() { return new ArrayBuffer(3); }};
  await assert.rejects(client.prepare(batch.plan([f])), e => e.code === 'FILE_CHANGED');
});
