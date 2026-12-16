import test from 'node:test';
import assert from 'node:assert/strict';
import {createCourtStore, COURT_KEY, emptyCourt, validateCourt, courtMarkdown} from '../dist/research-court.mjs';

test('two pinned verses and a manual citation survive reload without changing legacy notes', () => {
  const map = new Map([['mansour-notebook-v1', 'unchanged']]);
  const storage = {getItem: key => map.get(key) ?? null, setItem: (key, value) => map.set(key, value)};
  const store = createCourtStore(storage);
  const source = {id: 's1', ayahId: 1, kind: 'کتاب', title: 'اثر', author: 'مؤلف',
    edition: 'چاپ اول', locator: 'جلد ۱، صفحه ۲', excerpt: 'نقل'};
  assert.equal(store.save({...emptyCourt(), pins: [1, 8], sources: [source], question: 'پرسش'}), 'saved');
  assert.deepEqual(createCourtStore(storage).model.pins, [1, 8]);
  assert.equal(map.get('mansour-notebook-v1'), 'unchanged');
  const ayahs = Array.from({length: 8}, (_, i) => ({surah_id: i === 7 ? 2 : 1,
    number: i === 7 ? 1 : i + 1, text_original: 'متن آیه <script>'}));
  const markdown = courtMarkdown(store.model, ayahs,
    [{name_ar: 'الفاتحة'}, {name_ar: 'البقرة'}]);
  assert.match(markdown, /مأخذ دستی \/ تأییدنشده/);
  assert.match(markdown, /البقرة 1/);
  assert.match(markdown, /جلد ۱، صفحه ۲/);
  assert.throws(() => validateCourt({...store.model, pins: [1, 8, 9]}));
});

test('third pin, orphan citation and conflicting storage are refused', () => {
  assert.throws(() => validateCourt({...emptyCourt(), pins: [1, 2, 3]}));
  assert.throws(() => validateCourt({...emptyCourt(), pins: [1],
    sources: [{id: 'x', ayahId: 2, title: 'x', locator: '1'}]}));
  const map = new Map();
  const storage = {getItem: key => map.get(key) ?? null, setItem: (key, value) => map.set(key, value)};
  const store = createCourtStore(storage);
  storage.setItem(COURT_KEY, 'external-edit');
  assert.equal(store.save({...emptyCourt(), pins: [1]}), 'conflict');
  assert.equal(storage.getItem(COURT_KEY), 'external-edit');
});
