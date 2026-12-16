import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validateNoorVerse, createNoorSearch} from '../dist/noor-corpus.mjs';

const sample = () => JSON.parse(readFileSync(new URL('../dist/noor-corpus/1/1.json', import.meta.url), 'utf8'));
test('corpus rejects false completeness, malformed records and invalid addresses', () => {
  for (const change of [s => s.expected++, s => s.expected = null,
    s => s.error = {message: 'incomplete page'}, s => s.unverified = true,
    s => s.items[0] = null, s => s.items[0] = 'not a record']) {
    const data = sample(); change(data.categories.translations);
    assert.throws(() => validateNoorVerse(data, 1, 1));
  }
  for (const [surah, verse] of [[0, 1], [115, 1], [1, 0], [1, 1.5]]) {
    const data = sample(); Object.assign(data, {surah, verse});
    assert.throws(() => validateNoorVerse(data, surah, verse));
  }
});
test('cached Quran research search preserves original records, order and normalization', () => {
  const rows = Object.freeze([
    Object.freeze({Text: 'كِتاب يَحيى', BookTitle: 'تفسير اول'}),
    Object.freeze({Text: 'نور', AuthorFullName: 'پدیدآورنده دوم'}),
    Object.freeze({Text: 'نور', BookTitle: 'کتاب سوم'})
  ]);
  const before = JSON.stringify(rows), find = createNoorSearch(rows);
  assert.deepEqual(find('کتاب یحیی'), [rows[0]]);
  assert.deepEqual(find('تفسیر اول'), [rows[0]]);
  assert.deepEqual(find('پدیدآورنده دوم'), [rows[1]]);
  assert.deepEqual(find('نور'), [rows[1], rows[2]]);
  assert.deepEqual(find(''), rows);
  assert.deepEqual(find('ناموجود'), []);
  assert.equal(JSON.stringify(rows), before);
});
