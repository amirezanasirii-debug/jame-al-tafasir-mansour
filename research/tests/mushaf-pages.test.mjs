import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {indexPages} from '../dist/mushaf-page.mjs';

test('all canonical verses appear exactly once on the 604 shipped pages in reading order', () => {
  const content = JSON.parse(readFileSync(new URL('../dist/content.json',import.meta.url),'utf8'));
  const pages = indexPages(content.ayahs);
  assert.deepEqual([...pages.keys()],Array.from({length:604},(_,i)=>i+1));
  assert.deepEqual([...pages.values()].flat().map(v=>v.id),content.ayahs.map(v=>v.id));
  assert.equal(new Set(content.ayahs.map(v=>v.id)).size,6236);
  assert.equal(pages.get(1).length,7);
  assert.equal(pages.get(2).length,5);
  assert.deepEqual([...new Set(pages.get(604).map(v=>v.surah_id))],[112,113,114]);
  for (const verse of content.ayahs) assert.ok(pages.get(verse.page).includes(verse));
});
