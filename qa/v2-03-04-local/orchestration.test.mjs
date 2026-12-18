import test from 'node:test';
import assert from 'node:assert/strict';
import {runDriveSync, saveDriveScan} from '../../supabase/functions/_shared/v2-drive-sync.mjs';

// Disposable in-memory fixtures. The RPC is a test double, not PostgreSQL.
const root = 'root00000001', file = 'file00000001', scope = 'fixture';
const registry = {
  rootDrive: {id: 'root-key', driveId: root, url: `https://drive.google.com/drive/folders/${root}`},
  subjects: [],
  flatIndex: {'root-key': {termKey: 'term', courseSlug: 'course', parentKey: null, driveId: root,
    url: `https://drive.google.com/drive/folders/${root}`}},
};
const context = {scope, rootId: root, term: 'term', fingerprint: 'a'.repeat(64), previous: [],
  resources: [{uuid: '00000000-0000-4000-8000-000000000001', key: 'root-key', parent: null,
    course: 'course', kind: 'folder', url: registry.rootDrive.url}]};
function reader(interrupted = false) {
  return {approvedRoot: root,
    async getRoot() { return {id: root, name: 'اختبار', mimeType: 'application/vnd.google-apps.folder', trashed: false}; },
    async listPage() {
      if (interrupted) throw Object.assign(Error('synthetic interruption'), {code: 'NETWORK'});
      return {files: [{id: file, name: 'محاضرة.pdf', mimeType: 'application/pdf', parents: [root], trashed: false, size: '42'}]};
    }};
}
const options = rpc => ({rpc, reader: reader(), registry, scope, baselineRef: 'b'.repeat(40),
  id: '00000000-0000-4000-8000-000000000002', capturedAt: '2026-12-18T00:00:00Z'});

test('scan, prepare, retain and save run in sequence', async () => {
  const events = [];
  let retained, stored;
  const rpc = async (name, args) => {
    events.push(name);
    if (name === 'v2_drive_sync_context') return {data: context};
    assert.equal(name, 'v2_commit_drive_scan');
    stored = structuredClone(args);
    assert.deepEqual(stored, retained);
    return {data: {id: args.p_id, generation: 1, complete: args.p_inventory.complete}};
  };
  const result = await runDriveSync({...options(rpc), retain: async p => { events.push('retain'); retained = p; }});
  assert.deepEqual(events, ['v2_drive_sync_context', 'retain', 'v2_commit_drive_scan']);
  assert.equal(result.complete, true);
  assert(stored.p_proposals.some(p => p.type === 'new_file' && p.driveId === file && p.folderId === root));
});

test('uncertain save does not automatically repeat the submission', async () => {
  let retained, submissions = 0;
  const rpc = async (name, args) => {
    if (name === 'v2_drive_sync_context') return {data: context};
    submissions++;
    if (submissions === 1) throw Error('synthetic lost acknowledgement');
    return {data: {id: args.p_id, generation: 1, complete: args.p_inventory.complete}};
  };
  await assert.rejects(runDriveSync({...options(rpc), retain: async p => { retained = p; }}), /lost acknowledgement/);
  assert.equal(submissions, 1);
  const receipt = await saveDriveScan(rpc, retained);
  assert.equal(receipt.id, retained.p_id);
  assert.equal(submissions, 2);
});

test('partial scan is saved as partial', async () => {
  const rpc = async (name, args) => name === 'v2_drive_sync_context' ? {data: context} :
    {data: {id: args.p_id, generation: 1, complete: args.p_inventory.complete}};
  const result = await runDriveSync({...options(rpc), reader: reader(true)});
  assert.equal(result.complete, false);
});
