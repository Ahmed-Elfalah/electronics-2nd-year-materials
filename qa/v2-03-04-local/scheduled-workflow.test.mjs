import test from 'node:test';
import assert from 'node:assert/strict';
import {startDriveScheduler} from '../../supabase/functions/_shared/v2-drive-scheduler.mjs';

// All provider, database and timer interactions are in-memory doubles.
const root = 'root00000001', scope = 'fixture';
const id = '00000000-0000-4000-8000-000000000002';
const registry = {
  rootDrive: {id: 'root-key', driveId: root, url: `https://drive.google.com/drive/folders/${root}`},
  subjects: [], flatIndex: {'root-key': {termKey: 'term', courseSlug: 'course', parentKey: null,
    driveId: root, url: `https://drive.google.com/drive/folders/${root}`}},
};
const context = {scope, rootId: root, term: 'term', fingerprint: 'a'.repeat(64), previous: [],
  resources: [{uuid: '00000000-0000-4000-8000-000000000001', key: 'root-key', parent: null,
    course: 'course', kind: 'folder', url: registry.rootDrive.url}]};
const reader = {approvedRoot: root,
  async getRoot() { return {id: root, name: 'اختبار', mimeType: 'application/vnd.google-apps.folder', trashed: false}; },
  async listPage() { return {files: [{id: 'file00000001', name: 'محاضرة.pdf', mimeType: 'application/pdf',
    parents: [root], trashed: false, size: '42'}]}; }};
function fakeClock() {
  let seq = 0;
  const pending = new Map();
  return {pending, setTimeout(fn, delay) { const key = ++seq; pending.set(key, {fn, delay}); return key; },
    clearTimeout(key) { pending.delete(key); }, async fire() {
      const [key, item] = pending.entries().next().value;
      pending.delete(key); await item.fn();
    }};
}

test('scheduled scan prepares and records a synthetic result, then polls idle', async () => {
  const clock = fakeClock(), calls = [], reports = [];
  let ticks = 0, saved, first;
  const initial = new Promise(resolve => { first = resolve; });
  const rpc = async (name, args) => {
    calls.push(name);
    if (name === 'v2_tick_drive_schedule') return {data: {state: ++ticks === 1 ? 'queued' : 'idle'}};
    if (name === 'v2_claim_drive_scan') return {data: {id, token: '00000000-0000-4000-8000-000000000003'}};
    if (name === 'v2_drive_sync_context') return {data: context};
    assert.equal(name, 'v2_finish_drive_scan');
    saved = structuredClone(args.p_payload);
    return {data: {state: 'complete', receipt: {id}}};
  };
  const stop = startDriveScheduler({rpc, reader, registry, scope, baselineRef: 'b'.repeat(40)}, state => {
    reports.push(state); first();
  }, clock);
  await initial;
  assert.deepEqual(reports, ['complete']);
  assert(saved.p_proposals.some(p => p.type === 'new_file' && p.driveId === 'file00000001'));
  assert.deepEqual(calls, ['v2_tick_drive_schedule', 'v2_claim_drive_scan', 'v2_drive_sync_context', 'v2_finish_drive_scan']);
  assert.equal([...clock.pending.values()][0].delay, 60000);
  await clock.fire();
  assert.deepEqual(reports, ['complete', 'idle']);
  stop();
  assert.equal(clock.pending.size, 0);
});

test('an unconfirmed tick waits for the next scheduled poll', async () => {
  const clock = fakeClock(), reports = [];
  let calls = 0, done;
  const initial = new Promise(resolve => { done = resolve; });
  const stop = startDriveScheduler({scope, rpc: async () => { calls++; throw Error('synthetic outage'); }},
    state => { reports.push(state); done(); }, clock);
  await initial;
  assert.equal(calls, 1);
  assert.deepEqual(reports, ['unconfirmed']);
  assert.equal([...clock.pending.values()][0].delay, 60000);
  stop();
  assert.equal(clock.pending.size, 0);
});
