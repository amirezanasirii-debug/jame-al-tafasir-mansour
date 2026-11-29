import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  ORBIT_BREAKPOINTS,
  resolveOrbitMode,
  getSafeBottomPadding,
  createVerseAnchor,
  preserveVerseAnchor,
  setupOrbitNavigation
} from '../dist/orbit-navigation.mjs';

test('resolveOrbitMode maps desktop, tablet, mobile, and androidAdaptive cleanly', () => {
  assert.equal(resolveOrbitMode(1440), 'desktop-3pane');
  assert.equal(resolveOrbitMode(ORBIT_BREAKPOINTS.desktop), 'desktop-3pane');
  assert.equal(resolveOrbitMode(900), 'tablet-2pane');
  assert.equal(resolveOrbitMode(ORBIT_BREAKPOINTS.tablet), 'tablet-2pane');
  assert.equal(resolveOrbitMode(412), 'mobile-1pane');
  assert.equal(resolveOrbitMode(1440, { androidAdaptive: true }), 'mobile-1pane');
});

test('getSafeBottomPadding reserves dock height and safe area for 1-pane mobile', () => {
  assert.equal(getSafeBottomPadding('desktop-3pane', 84, 16), 24);
  assert.equal(getSafeBottomPadding('tablet-2pane', 84, 16), 24);
  assert.equal(getSafeBottomPadding('mobile-1pane', 84, 16), 116);
});

test('createVerseAnchor and preserveVerseAnchor retain surah_id, verse_number, and ayahId', () => {
  const anchor = createVerseAnchor({ surah_id: 2, verse_number: 255, ayahId: 262 });
  assert.deepEqual(anchor, { surah_id: 2, verse_number: 255, ayahId: 262 });

  let scrolledTo = null;
  const fakeNode = { id: 'ayah-262' };
  const result = preserveVerseAnchor(null, anchor, {
    findElement: (a) => (a.surah_id === 2 && a.verse_number === 255 && a.ayahId === 262 ? fakeNode : null),
    scrollToElement: (el) => { scrolledTo = el; }
  });

  assert.equal(result.restored, true);
  assert.deepEqual(result.anchor, { surah_id: 2, verse_number: 255, ayahId: 262 });
  assert.equal(scrolledTo, fakeNode);
});

test('orbit-navigation.css protects Quran text from dock overlap and honors reduced motion', () => {
  const css = readFileSync(new URL('../dist/orbit-navigation.css', import.meta.url), 'utf8');
  assert.match(css, /padding-bottom:\s*calc\(var\(--orbit-dock-height/);
  assert.match(css, /\.quran-text[\s\S]*animation:\s*none\s*!important/);
  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)/);
  assert.equal(setupOrbitNavigation(), null);
});
