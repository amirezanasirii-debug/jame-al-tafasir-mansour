import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  ORBIT_BREAKPOINTS,
  ORBIT_PALETTE,
  ORBIT_DESTINATIONS,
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

test('getSafeBottomPadding reserves bottom nav, dock height, and safe area for 1-pane mobile', () => {
  assert.equal(getSafeBottomPadding('desktop-3pane', 84, 16, 78), 24);
  assert.equal(getSafeBottomPadding('tablet-2pane', 84, 16, 78), 24);
  assert.equal(getSafeBottomPadding('mobile-1pane', 84, 16, 78), 198);
});

test('Orbit 6.1.0 palette and 5-item destinations use مطالعه/مصحف without تلاوت', () => {
  assert.deepEqual(ORBIT_PALETTE, { canvas: '#faf7f2', primary: '#0b3b34', gold: '#b69a61' });
  assert.equal(ORBIT_DESTINATIONS.length, 5);
  const labels = ORBIT_DESTINATIONS.map((d) => d.label);
  assert.ok(labels.includes('مطالعه'));
  assert.ok(labels.includes('مصحف'));
  const mjs = readFileSync(new URL('../dist/orbit-navigation.mjs', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../dist/orbit-navigation.css', import.meta.url), 'utf8');
  assert.doesNotMatch(mjs, /تلاوت/);
  assert.doesNotMatch(css, /تلاوت/);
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
  assert.match(css, /#faf7f2/);
  assert.match(css, /#0b3b34/);
  assert.match(css, /#b69a61/);
  assert.match(css, /padding-bottom:\s*calc\(var\(--orbit-nav-height/);
  assert.match(css, /\.quran-text[\s\S]*animation:\s*none\s*!important/);
  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)/);
  assert.equal(setupOrbitNavigation(), null);
});
