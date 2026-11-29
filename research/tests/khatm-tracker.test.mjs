import test from 'node:test';
import assert from 'node:assert/strict';
import {
  KHATM_KEY,
  getKhatmStats,
  markKhatmPage,
  normalizeKhatmState,
  resetKhatmState
} from '../dist/khatm-tracker.mjs';

test('zero-data rule returns empty pagesRead, 0 todayCount, and 0 percent', () => {
  const empty = normalizeKhatmState(null);
  assert.equal(empty.format, KHATM_KEY);
  assert.deepEqual(empty.pagesRead, []);
  const stats = getKhatmStats(empty, '2026-11-29');
  assert.equal(stats.pagesReadCount, 0);
  assert.equal(stats.todayCount, 0);
  assert.equal(stats.percent, 0);
});

test('markKhatmPage deduplicates pages, tracks dailyLog, and computes 604-page percentage', () => {
  let state = normalizeKhatmState(null);
  state = markKhatmPage(state, 1, '2026-11-29');
  state = markKhatmPage(state, 2, '2026-11-29');
  state = markKhatmPage(state, 2, '2026-11-29');
  state = markKhatmPage(state, 999, '2026-11-29');
  const stats = getKhatmStats(state, '2026-11-29');
  assert.equal(stats.pagesReadCount, 2);
  assert.equal(stats.todayCount, 2);
  assert.equal(stats.percent, Math.round((2 / 604) * 1000) / 10);

  const cleared = resetKhatmState();
  const clearedStats = getKhatmStats(cleared, '2026-11-29');
  assert.equal(clearedStats.pagesReadCount, 0);
  assert.equal(clearedStats.todayCount, 0);
  assert.equal(clearedStats.percent, 0);
});
