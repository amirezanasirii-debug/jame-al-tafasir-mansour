import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BACKUP_V6_KEY,
  createMigrationBackup,
  validateBackupV6,
  restoreBackupV6,
  runSafeMigrationV6
} from '../dist/migration-engine.mjs';

function makeStorage(seed = {}) {
  const map = new Map(Object.entries(seed));
  return {
    getItem: k => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v))
  };
}

test('migration-engine backs up and restores all user data safely', () => {
  const storage = makeStorage({
    'mansour-notebook-v1': JSON.stringify({format: 'mansour-notebook-v1', notes: [{id: 'n1', text: 'فیش اول'}]}),
    'mansour-research-v1': JSON.stringify({format: 'mansour-research-v1', notes: [], bookmarks: [255]}),
    'mansour-khatm-v1': JSON.stringify({format: 'mansour-khatm-v1', pagesRead: [1, 2], dailyLog: {}, updatedAt: '2026-11-30T00:00:00Z'}),
    'mansour-research-v1-prefs': JSON.stringify({surah: 2, verse: 255}),
    'mansour-saved-searches-v1': JSON.stringify({format: 'mansour-saved-searches-v1', saved: [{id: 'q1', query: 'الرحمن'}], history: []})
  });

  const backup = createMigrationBackup(storage);
  assert.equal(backup.format, BACKUP_V6_KEY);
  assert.deepEqual(backup.data.bookmarks, [255]);
  validateBackupV6(backup);

  const rollback = runSafeMigrationV6((_b, st) => {
    st.setItem('mansour-khatm-v1', JSON.stringify({corrupted: true}));
    throw new Error('simulated failure');
  }, storage);

  assert.equal(rollback.ok, false);
  assert.equal(rollback.rolledBack, true);
  assert.deepEqual(JSON.parse(storage.getItem('mansour-khatm-v1')).pagesRead, [1, 2]);
  assert.throws(() => validateBackupV6({format: 'bad'}), /معتبر نیست/);

  const restored = restoreBackupV6(backup, makeStorage());
  assert.equal(restored.restoredKeys.length, 5);
});
