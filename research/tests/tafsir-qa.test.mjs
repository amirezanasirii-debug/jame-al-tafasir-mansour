import test from 'node:test';
import assert from 'node:assert/strict';
import {searchTafsirPassages, extractQueryTerms, passageRanges} from '../dist/tafsir-qa.mjs';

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

test('Q&A preserves exact source offsets, repeated phrases and whitespace',()=>{
  const text='  رحمت خدا  در این آیه\n\n  رحمت خدا  در این آیه\n'+('کلمه  '.repeat(150));
  const spans=passageRanges(text);
  assert.ok(spans.length>3);
  for(const s of spans)assert.equal(text.slice(s.start,s.end),s.excerpt);
  assert.notEqual(spans[0].start,spans[1].start);
  const hits=searchTafsirPassages('رحمت',[{bookId:'moyassar',bookTitle:'source',text,ref:{source:'moyassar',documentId:'content.json'}}]);
  assert.equal(hits.length,2);
  for(const h of hits)assert.equal(text.slice(h.ref.range.start,h.ref.range.end),h.excerpt);
});
