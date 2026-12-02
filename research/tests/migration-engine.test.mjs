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
    setItem: (k, v) => map.set(k, String(v)),
    removeItem:k=>map.delete(k)
  };
}

test('migration-engine backs up and restores all user data safely', () => {
  const storage = makeStorage({
    'mansour-notebook-v1': JSON.stringify({format: 'mansour-notebook-v1', notes: [{id:'n1',title:'فیش',text:'فیش اول',tags:'',updatedAt:'2026-11-30T00:00:00Z'}]}),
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

test('failed migration restores exact raw strings and removes originally absent keys',()=>{
  const raw=' {"format":"mansour-research-v1", "notes":[], "bookmarks":[1]} ',storage=makeStorage({'mansour-research-v1':raw});
  const result=runSafeMigrationV6((_b,s)=>{s.setItem('mansour-research-v1','{}');s.setItem('mansour-notebook-v1','{}');throw Error('failure')},storage);
  assert.equal(result.rolledBack,true);assert.equal(storage.getItem('mansour-research-v1'),raw);assert.equal(storage.getItem('mansour-notebook-v1'),null);
});
test('migration never runs without a durable backup and never claims a failed rollback succeeded',()=>{
  let called=false;
  const storage=makeStorage();storage.setItem=()=>{throw Error('quota')};
  assert.equal(runSafeMigrationV6(()=>{called=true},storage).backupFailed,true);assert.equal(called,false);
  const other=makeStorage({'mansour-research-v1':'{unreadable'});
  const result=runSafeMigrationV6((_b,s)=>{s.setItem('mansour-research-v1','changed');s.setItem=()=>{throw Error('disk')};throw Error('failure')},other);
  assert.equal(result.rolledBack,false);assert.deepEqual(result.rollbackFailures,['mansour-research-v1']);
});
test('restore validates nested notes before touching any stored key',()=>{
  const storage=makeStorage({'mansour-research-v1':'keep'});
  assert.throws(()=>restoreBackupV6({format:BACKUP_V6_KEY,version:'6',createdAt:new Date().toISOString(),data:{notes:{format:'mansour-notebook-v1',notes:[{id:'broken'}]}}},storage));
  assert.equal(storage.getItem('mansour-research-v1'),'keep');
});

test('bookmark-only restore preserves existing notes and refuses unreadable research',()=>{
  const current={format:'mansour-research-v1',notes:[{id:'existing',ayahId:1,text:'Keep my note'}],bookmarks:[2]};
  const storage=makeStorage({'mansour-research-v1':JSON.stringify(current)});
  const backup={format:BACKUP_V6_KEY,version:'6',createdAt:new Date().toISOString(),data:{bookmarks:[1]}};
  restoreBackupV6(backup,storage);
  assert.deepEqual(JSON.parse(storage.getItem('mansour-research-v1')),{...current,bookmarks:[2,1]});
  storage.setItem('mansour-research-v1','{damaged');
  assert.throws(()=>restoreBackupV6(backup,storage));
  assert.equal(storage.getItem('mansour-research-v1'),'{damaged');
});
