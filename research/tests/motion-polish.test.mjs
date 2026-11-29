import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {setupMotionPolish} from '../dist/motion-polish.mjs';

test('motion-polish keeps Quran surfaces static and honors reduced motion', () => {
  const css = readFileSync(new URL('../dist/motion-polish.css', import.meta.url), 'utf8');
  assert.match(css, /\.view:not\(#reader\):not\(\[hidden\]\)/);
  assert.match(css, /\.quran-text[\s\S]*animation:\s*none\s*!important/);
  assert.match(css, /\.mushaf-leaf[\s\S]*transition:\s*none\s*!important/);
  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)/);
  assert.equal(typeof setupMotionPolish, 'function');
  setupMotionPolish();
  const mushaf = readFileSync(new URL('../dist/mushaf-page.mjs', import.meta.url), 'utf8');
  assert.match(mushaf, /touchstart/);
  assert.match(mushaf, /touchend/);
  const search = readFileSync(new URL('../dist/library-search.mjs', import.meta.url), 'utf8');
  assert.match(search, /panel\.open=true/);
  assert.match(search, /requestSubmit/);
});
