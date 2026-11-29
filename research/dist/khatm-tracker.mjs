import {localizedNumber, msg, uiAttr, uiText} from './i18n.mjs';

export const KHATM_KEY = 'mansour-khatm-v1';
export const TOTAL_QURAN_PAGES = 604;

function todayKey(dateIso) {
  if (typeof dateIso === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateIso)) return dateIso;
  return new Date().toISOString().slice(0, 10);
}

function normalizePages(list) {
  if (!Array.isArray(list)) return [];
  const unique = new Set();
  for (const item of list) {
    const n = Number(item);
    if (Number.isInteger(n) && n >= 1 && n <= TOTAL_QURAN_PAGES) unique.add(n);
  }
  return [...unique].sort((a, b) => a - b);
}

export function normalizeKhatmState(raw) {
  if (!raw || typeof raw !== 'object' || raw.format !== KHATM_KEY) {
    return {format: KHATM_KEY, pagesRead: [], dailyLog: {}, updatedAt: ''};
  }
  const pagesRead = normalizePages(raw.pagesRead);
  const dailyLog = {};
  if (raw.dailyLog && typeof raw.dailyLog === 'object' && !Array.isArray(raw.dailyLog)) {
    for (const [day, pages] of Object.entries(raw.dailyLog)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) continue;
      const clean = normalizePages(pages);
      if (clean.length) dailyLog[day] = clean;
    }
  }
  const updatedAt = typeof raw.updatedAt === 'string' ? raw.updatedAt : '';
  return {format: KHATM_KEY, pagesRead, dailyLog, updatedAt};
}

export function markKhatmPage(state, page, dateIso) {
  const current = normalizeKhatmState(state);
  const p = Number(page);
  if (!Number.isInteger(p) || p < 1 || p > TOTAL_QURAN_PAGES) return current;
  const day = todayKey(dateIso);
  const pagesRead = normalizePages([...current.pagesRead, p]);
  const dayPages = normalizePages([...(current.dailyLog[day] || []), p]);
  return {
    format: KHATM_KEY,
    pagesRead,
    dailyLog: {...current.dailyLog, [day]: dayPages},
    updatedAt: new Date().toISOString()
  };
}

export function resetKhatmState() {
  return {
    format: KHATM_KEY,
    pagesRead: [],
    dailyLog: {},
    updatedAt: new Date().toISOString()
  };
}

export function getKhatmStats(state, dateIso) {
  const s = normalizeKhatmState(state);
  const day = todayKey(dateIso);
  const pagesReadCount = s.pagesRead.length;
  const percent = Math.round((pagesReadCount / TOTAL_QURAN_PAGES) * 1000) / 10;
  const todayPages = Array.isArray(s.dailyLog[day]) ? s.dailyLog[day] : [];
  return {
    pagesReadCount,
    totalPages: TOTAL_QURAN_PAGES,
    percent,
    todayCount: todayPages.length,
    pagesRead: s.pagesRead,
    todayPages
  };
}

function loadKhatmState() {
  try {
    const raw = globalThis.localStorage?.getItem(KHATM_KEY);
    return raw ? normalizeKhatmState(JSON.parse(raw)) : normalizeKhatmState(null);
  } catch {
    return normalizeKhatmState(null);
  }
}

function saveKhatmState(state) {
  try {
    globalThis.localStorage?.setItem(KHATM_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function setupKhatmTracker({selected, toast}) {
  const host =
    document.querySelector('#home .session-sidebar') ||
    document.querySelector('#home .welcome-copy') ||
    document.getElementById('home');
  if (!host) return null;

  let state = loadKhatmState();

  const card = document.createElement('section');
  card.className = 'source-card khatm-tracker';
  uiAttr(card, 'aria-label', msg('khatm.title'));

  const heading = document.createElement('h3');
  uiText(heading, msg('khatm.title'));

  const summary = document.createElement('p');
  summary.className = 'khatm-summary';

  const track = document.createElement('div');
  track.className = 'khatm-progress-track';
  track.setAttribute('role', 'progressbar');
  track.setAttribute('aria-valuemin', '0');
  track.setAttribute('aria-valuemax', String(TOTAL_QURAN_PAGES));
  uiAttr(track, 'aria-label', msg('khatm.progress_label'));

  const fill = document.createElement('div');
  fill.className = 'khatm-progress-fill';
  track.append(fill);

  const todayEl = document.createElement('p');
  todayEl.className = 'khatm-today';

  const live = document.createElement('p');
  live.className = 'khatm-live';
  live.setAttribute('role', 'status');
  live.setAttribute('aria-live', 'polite');

  const actions = document.createElement('div');
  actions.className = 'khatm-actions';

  const markBtn = document.createElement('button');
  markBtn.type = 'button';
  markBtn.className = 'primary';
  uiText(markBtn, msg('khatm.mark_current_page'));

  const resetBtn = document.createElement('button');
  resetBtn.type = 'button';
  uiText(resetBtn, msg('khatm.reset_stats'));

  actions.append(markBtn, resetBtn);
  card.append(heading, summary, track, todayEl, actions, live);
  host.append(card);

  function render() {
    const stats = getKhatmStats(state);
    uiText(
      summary,
      msg('khatm.progress_summary', localizedNumber(stats.pagesReadCount), localizedNumber(stats.percent))
    );
    uiText(todayEl, msg('khatm.today_summary', localizedNumber(stats.todayCount)));
    track.setAttribute('aria-valuenow', String(stats.pagesReadCount));
    fill.style.width = `${stats.percent}%`;
    resetBtn.disabled = stats.pagesReadCount === 0;
  }

  markBtn.onclick = () => {
    const current = selected?.();
    const page = Number(current?.page);
    if (!Number.isInteger(page) || page < 1 || page > TOTAL_QURAN_PAGES) return;
    state = markKhatmPage(state, page);
    saveKhatmState(state);
    render();
    const notice = msg('khatm.page_marked', localizedNumber(page));
    uiText(live, notice);
    toast?.(notice);
  };

  resetBtn.onclick = () => {
    if (!globalThis.confirm?.(String(msg('khatm.confirm_reset')))) return;
    state = resetKhatmState();
    saveKhatmState(state);
    render();
    const notice = msg('khatm.reset_done');
    uiText(live, notice);
    toast?.(notice);
  };

  render();
  return {render, getState: () => state};
}
