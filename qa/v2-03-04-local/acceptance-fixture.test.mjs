import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {webcrypto} from 'node:crypto';

test('proposed fixture prepares with the documented canonical bytes', async () => {
  // Read the Git blob so checkout line-ending settings cannot change the fixture.
  const bytes = execFileSync('git', ['show', 'HEAD:qa/v2-03-04-local/fixtures/v2-acceptance-fixture-01.txt']);
  assert.equal(bytes.length, 48);
  const sandbox = {window: {crypto: webcrypto}};
  for (const name of ['upload-batch.js', 'upload-client.js']) {
    const url = new URL('../../js/admin/' + name, import.meta.url);
    runInNewContext(readFileSync(url, 'utf8'), sandbox);
  }
  const file = new File([bytes], 'v2-acceptance-fixture-01.txt');
  const batch = sandbox.window.AdminUploadBatch.plan([file]);
  const prepared = await sandbox.window.AdminUploadClient.prepare(batch);
  assert.equal(prepared.manifest.length, 1);
  assert.equal(prepared.manifest[0].title, file.name);
  assert.equal(prepared.manifest[0].bytes, 48);
  assert.equal(prepared.manifest[0].sha256, '7f260c60899c6c69be2d209d19dcf57adb8d53b956a12f08f15bb1a3fcadf2c3');
  assert.equal(prepared.contents.get(0), file);
});
