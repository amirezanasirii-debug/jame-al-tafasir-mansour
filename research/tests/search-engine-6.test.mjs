import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SAVED_SEARCHES_KEY,
  parseSearchQuery6,
  matchesSearchQuery6,
  loadSavedSearches,
  saveSearchEntry,
  removeSavedSearch
} from '../dist/search-engine-6.mjs';

function makeStorage() {
  const map = new Map();
  return {
    getItem: k => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v))
  };
}

test('search-engine-6 parses exact phrases and boolean + / - operators', () => {
  const parsed = parseSearchQuery6('"بسم الله" +الرحمن -الشيطان');
  assert.deepEqual(parsed.phrases, ['بسم الله']);
  assert.deepEqual(parsed.required, ['الرحمن']);
  assert.deepEqual(parsed.excluded, ['الشیطان']);

  assert.equal(matchesSearchQuery6('بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ', '"بسم الله" +الرحمن -الشيطان'), true);
  assert.equal(matchesSearchQuery6('بِسْمِ اللَّهِ الشَّيْطَانِ الرَّحْمَٰنِ', '"بسم الله" +الرحمن -الشيطان'), false);
});

test('search-engine-6 saves and removes searches in mansour-saved-searches-v1', () => {
  const storage = makeStorage();
  const empty = loadSavedSearches(storage);
  assert.equal(empty.format, SAVED_SEARCHES_KEY);
  assert.deepEqual(empty.saved, []);

  saveSearchEntry('+الرحمن -الشيطان', 'آیات رحمت', storage);
  const afterSave = loadSavedSearches(storage);
  assert.equal(afterSave.saved.length, 1);
  assert.equal(afterSave.saved[0].label, 'آیات رحمت');

  const afterRemove = removeSavedSearch('+الرحمن -الشيطان', storage);
  assert.equal(afterRemove.saved.length, 0);
});
