import test from 'node:test';
import assert from 'node:assert/strict';
import {
  OBSERVATORY_KEY,
  loadObservatoryHistory,
  recordResearchHistory,
  clearObservatoryHistory,
  buildObservatorySnapshot
} from '../dist/observatory-dashboard.mjs';

function makeStorage() {
  const map = new Map();
  return {
    getItem: k => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: k => map.delete(k)
  };
}

test('observatory-dashboard starts empty with zero fake data', () => {
  const storage = makeStorage();
  const state = loadObservatoryHistory(storage);
  assert.equal(state.format, OBSERVATORY_KEY);
  assert.deepEqual(state.entries, []);
  const snap = buildObservatorySnapshot({state, selected: null});
  assert.equal(snap.hasSession, false);
  assert.equal(snap.activeSession, null);
  assert.equal(snap.historyCount, 0);
  assert.deepEqual(snap.recentEntries, []);
});

test('recordResearchHistory deduplicates consecutive verse/tafsir and clearObservatoryHistory resets', () => {
  const storage = makeStorage();
  recordResearchHistory({surah: 2, verse: 255, surahName: 'البقرة', tafsirId: 'moyassar', tafsirTitle: 'التفسير الميسر'}, storage);
  recordResearchHistory({surah: 2, verse: 255, surahName: 'البقرة', tafsirId: 'moyassar', tafsirTitle: 'التفسير الميسر'}, storage);
  const state = loadObservatoryHistory(storage);
  assert.equal(state.entries.length, 1);
  const snap = buildObservatorySnapshot({state});
  assert.equal(snap.hasSession, true);
  assert.equal(snap.activeSession.surah, 2);
  assert.equal(snap.activeSession.verse, 255);

  const cleared = clearObservatoryHistory(storage);
  assert.deepEqual(cleared.entries, []);
});
