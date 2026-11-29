import test from 'node:test';
import assert from 'node:assert/strict';
import {searchTafsirPassages, extractQueryTerms} from '../dist/tafsir-qa.mjs';

test('tafsir Q&A extracts terms and returns only matching verbatim passages', () => {
  const {core} = extractQueryTerms('شأن نزول این آیه چیست؟');
  assert.ok(core.includes('شان'));
  assert.ok(core.includes('نزول'));

  const sources = [
    {
      bookId: '317',
      bookTitle: 'تفسیر نمونه',
      volume: 1,
      page: 42,
      text: 'این آیه در مدینه نازل شد و شأن نزول آن درباره انفاق در راه خدا است.'
    },
    {
      bookId: '21',
      bookTitle: 'المیزان',
      volume: 2,
      page: 105,
      text: 'بحث لغوی درباره واژه صبر در آیه قبل گذشت.'
    }
  ];

  const hits = searchTafsirPassages('شأن نزول این آیه چیست؟', sources);
  assert.equal(hits.length, 1);
  assert.equal(hits[0].bookTitle, 'تفسیر نمونه');
  assert.equal(hits[0].page, 42);
  assert.match(hits[0].excerpt, /شأن نزول/);

  const empty = searchTafsirPassages('ستاره‌شناسی کهکشانی', sources);
  assert.equal(empty.length, 0);
});
