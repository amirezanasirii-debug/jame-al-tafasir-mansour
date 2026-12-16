import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validateNoorVerse,hasNoorContent} from '../dist/noor-corpus.mjs';

test('additional texts stay verse-scoped and excerpts do not imply completeness', () => {
  const data = JSON.parse(readFileSync(new URL('../dist/noor-corpus/1/1.json', import.meta.url), 'utf8'));
  validateNoorVerse(data, 1, 1);
  assert.deepEqual(Object.fromEntries(['translations', 'commentaries']
    .map(key => [key, [data.categories[key].received, data.categories[key].expected,
      data.categories[key].complete]])), {
    translations: [150, 150, true],
    commentaries: [363, 363, false]
  });
  for (const [kind, section] of Object.entries(data.categories)) {
    assert.ok(section.items.some(item => typeof (item.Text || item.Title ||
      item.ProperNameAbout) === 'string' && (item.Text || item.Title || item.ProperNameAbout).length > 0), kind);
    assert.ok(section.pages.every(page => !page.url &&
      /^[a-f0-9]{64}$/.test(page.sha256)));
  }
  assert.equal(data.categories.words.unverified, true);
  assert.equal(data.categories.words.complete, false);
  assert.deepEqual(Object.keys(data.categories),['translations','commentaries','words']);
  assert.ok(data.categories.commentaries.items.some(item=>item.detail && item.Text.length>300));
  assert.throws(() => validateNoorVerse(data, 1, 2));
  assert.equal(hasNoorContent(data), true);
  assert.equal(hasNoorContent({categories:{translations:{complete:false,received:0}}}), false);
});
