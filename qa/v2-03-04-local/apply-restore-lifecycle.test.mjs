import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import registry from '../../data/resourceRegistry.js';

function createMockAdminApi() {
  const window = {
    location: {hostname: 'localhost', protocol: 'http:', search: '?mock=1'},
    ResourceRegistry: registry,
  };
  const ctx = vm.createContext({
    window,
    document: {dispatchEvent() {}},
    CustomEvent: class {},
    console,
    setTimeout,
    clearTimeout,
    BigInt,
    Set,
  });
  for (const mod of ['contract', 'material-manager', 'mock-adapter']) {
    vm.runInContext(readFileSync(`js/admin/${mod}.js`, 'utf8'), ctx);
  }
  return new Proxy({}, {
    get(_, method) {
      return (...args) => window.AdminData.call(String(method), ...args);
    },
  });
}

test('single-item review, approve, apply, rollback (restore) and double-restore conflict', async () => {
  const api = createMockAdminApi();
  const [scope] = await api.listDriveReviewScopes();
  const page = await api.listDriveReview(scope.snapshot_id, '0', 20);
  const target = page.items[0];
  assert.equal(target.decision, 'pending');

  const reviewed = await api.reviewDriveProposal(scope.snapshot_id, target.id, target.revision, 'reviewed');
  assert.equal(reviewed.decision, 'reviewed');

  const approved = await api.approveDriveProposal(scope.snapshot_id, target.id, reviewed.revision);
  assert.equal(approved.decision, 'approved');

  const applied = await api.applyDriveChange(scope.snapshot_id, target.id, approved.revision, false);
  assert.equal(applied.decision, 'applied');

  const historyAfterApply = await api.driveHistory(scope.scope_key, null);
  assert.equal(historyAfterApply.length, 1);
  assert.equal(historyAfterApply[0].restored_at, null);
  assert.equal(historyAfterApply[0].items[0].id, target.id);

  // Stale revision must fail with PT409
  await assert.rejects(
    api.applyDriveChange(scope.snapshot_id, target.id, approved.revision, true),
    err => err && err.code === 'PT409'
  );

  // Valid rollback (restore)
  const restored = await api.applyDriveChange(scope.snapshot_id, target.id, applied.revision, true);
  assert.equal(restored.decision, 'restored');

  const historyAfterRestore = await api.driveHistory(scope.scope_key, null);
  assert.ok(historyAfterRestore[0].restored_at);

  // Double restore must fail with PT409
  await assert.rejects(
    api.applyDriveChange(scope.snapshot_id, target.id, restored.revision, true),
    err => err && err.code === 'PT409'
  );
});

test('batch apply, operation history, whole-batch undo and duplicate-undo refusal', async () => {
  const api = createMockAdminApi();
  const [scope] = await api.listDriveReviewScopes();
  const page = await api.listDriveReview(scope.snapshot_id, '0', 20);
  const batchTargets = page.items.slice(1, 3);
  assert.equal(batchTargets.length, 2);

  const approvedItems = [];
  for (const item of batchTargets) {
    const rev = await api.reviewDriveProposal(scope.snapshot_id, item.id, item.revision, 'reviewed');
    const app = await api.approveDriveProposal(scope.snapshot_id, item.id, rev.revision);
    approvedItems.push({id: item.id, revision: app.revision});
  }

  const batchReceipt = await api.applyDriveBatch(scope.snapshot_id, approvedItems);
  assert.equal(batchReceipt.count, 2);
  assert.ok(batchReceipt.operation);

  const historyBeforeUndo = await api.driveHistory(scope.scope_key, null);
  assert.equal(historyBeforeUndo[0].operation, batchReceipt.operation);
  assert.equal(historyBeforeUndo[0].restored_at, null);

  const undoReceipt = await api.restoreDriveOperation(scope.scope_key, batchReceipt.operation);
  assert.equal(undoReceipt.operation, batchReceipt.operation);
  assert.equal(undoReceipt.count, 2);

  const afterUndoPage = await api.listDriveReview(scope.snapshot_id, '0', 20);
  for (const item of batchTargets) {
    const updated = afterUndoPage.items.find(x => x.id === item.id);
    assert.equal(updated.decision, 'restored');
  }

  // Re-undoing the same operation must fail with PT409
  await assert.rejects(
    api.restoreDriveOperation(scope.scope_key, batchReceipt.operation),
    err => err && err.code === 'PT409'
  );
});
