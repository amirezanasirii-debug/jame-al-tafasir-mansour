import {catalogs, interfaceLocale, localizedNumber, msg, uiAttr, uiText} from './i18n.mjs';

export const OBSERVATORY_KEY = 'mansour-observatory-v6';
const MAX_HISTORY = 20;

function t(key, fallback, ...args) {
  const lang = interfaceLocale();
  if (catalogs[lang]?.[key] ?? catalogs['fa-IR']?.[key]) return msg(key, ...args);
  return String(fallback).replace(/\{(\d+)\}/g, (_, n) => String(args[n] ?? ''));
}

function normalizeEntry(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const surah = Number(raw.surah);
  const verse = Number(raw.verse);
  if (!Number.isInteger(surah) || surah < 1 || surah > 114) return null;
  if (!Number.isInteger(verse) || verse < 1 || verse > 286) return null;
  return {
    surah,
    verse,
    surahName: typeof raw.surahName === 'string' ? raw.surahName.slice(0, 120) : '',
    tafsirId: typeof raw.tafsirId === 'string' ? raw.tafsirId.slice(0, 80) : '',
    tafsirTitle: typeof raw.tafsirTitle === 'string' ? raw.tafsirTitle.slice(0, 160) : '',
    timestamp: typeof raw.timestamp === 'string' && Number.isFinite(Date.parse(raw.timestamp))
      ? raw.timestamp
      : new Date().toISOString()
  };
}

export function loadObservatoryHistory(storage = globalThis.localStorage) {
  const empty = {format: OBSERVATORY_KEY, entries: [], lastSession: null, updatedAt: ''};
  try {
    const raw = storage?.getItem?.(OBSERVATORY_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.format !== OBSERVATORY_KEY || !Array.isArray(parsed.entries)) return empty;
    const entries = parsed.entries.map(normalizeEntry).filter(Boolean).slice(0, MAX_HISTORY);
    const lastSession = normalizeEntry(parsed.lastSession) || entries[0] || null;
    const updatedAt = typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '';
    return {format: OBSERVATORY_KEY, entries, lastSession, updatedAt};
  } catch {
    return empty;
  }
}

export function recordResearchHistory(entry, storage = globalThis.localStorage) {
  const clean = normalizeEntry(entry);
  const current = loadObservatoryHistory(storage);
  if (!clean) return current;
  const key = `${clean.surah}:${clean.verse}:${clean.tafsirId}`;
  const deduped = current.entries.filter(e => `${e.surah}:${e.verse}:${e.tafsirId}` !== key);
  const next = {
    format: OBSERVATORY_KEY,
    entries: [clean, ...deduped].slice(0, MAX_HISTORY),
    lastSession: clean,
    updatedAt: new Date().toISOString()
  };
  try {
    storage?.setItem?.(OBSERVATORY_KEY, JSON.stringify(next));
  } catch { /* Storage may be unavailable or full. */ }
  return next;
}

export function clearObservatoryHistory(storage = globalThis.localStorage) {
  const cleared = {format: OBSERVATORY_KEY, entries: [], lastSession: null, updatedAt: new Date().toISOString()};
  try {
    storage?.setItem?.(OBSERVATORY_KEY, JSON.stringify(cleared));
  } catch { /* Storage may be unavailable. */ }
  return cleared;
}

export function buildObservatorySnapshot({state, selected, tafsirLabel} = {}) {
  const cleanState = state && state.format === OBSERVATORY_KEY
    ? state
    : {format: OBSERVATORY_KEY, entries: [], lastSession: null, updatedAt: ''};
  const recentEntries = Array.isArray(cleanState.entries) ? cleanState.entries.slice(0, 5) : [];
  const activeSession = cleanState.lastSession
    || (selected && Number.isInteger(selected.surah_id) && Number.isInteger(selected.number)
      ? {
          surah: selected.surah_id,
          verse: selected.number,
          surahName: selected.surahName || '',
          tafsirId: '',
          tafsirTitle: typeof tafsirLabel === 'string' ? tafsirLabel : '',
          timestamp: cleanState.updatedAt || ''
        }
      : null);
  return {
    hasSession: Boolean(activeSession),
    activeSession,
    historyCount: Array.isArray(cleanState.entries) ? cleanState.entries.length : 0,
    recentEntries
  };
}

export function setupObservatoryDashboard({host, selected, tafsir, go, view, onOpenQA, toast} = {}) {
  const target = host || document.querySelector('#home .welcome-copy') || document.getElementById('home');
  if (!target) return null;

  const root = document.createElement('section');
  root.className = 'obs-dashboard';
  uiAttr(root, 'aria-label', t('observatory.title', 'رصدخانهٔ پژوهش'));

  const commandStrip = document.createElement('div');
  commandStrip.className = 'obs-command-strip';
  const sessionCard = document.createElement('article');
  sessionCard.className = 'obs-session-card obs-hero-card';
  const quickBar = document.createElement('nav');
  quickBar.className = 'obs-quick-bar';
  uiAttr(quickBar, 'aria-label', t('observatory.quick_access', 'دسترسی سریع'));
  const historyWrap = document.createElement('section');
  historyWrap.className = 'obs-history';

  const isAndroidAdaptive = document.body.classList.contains('android-adaptive')
    && Boolean(document.querySelector('.adaptive-cover'));

  if (isAndroidAdaptive) {
    root.append(commandStrip, quickBar, historyWrap);
  } else {
    root.append(commandStrip, sessionCard, quickBar, historyWrap);
  }
  target.append(root);

  const makeBtn = (parent, label, cls, onClick) => {
    const b = document.createElement('button');
    b.type = 'button';
    if (cls) b.className = cls;
    uiText(b, label);
    b.onclick = onClick;
    parent.append(b);
    return b;
  };

  makeBtn(commandStrip, t('observatory.cmd_search', 'جست‌وجوی پیشرفته'), 'obs-cmd-btn', () => {
    view?.('reader');
    document.getElementById('search')?.focus();
  });
  makeBtn(commandStrip, t('observatory.cmd_notebook', 'دفتر پژوهش'), 'obs-cmd-btn', () => view?.('notebook'));
  makeBtn(commandStrip, t('observatory.cmd_library', 'کتابخانه'), 'obs-cmd-btn', () => view?.('library'));
  makeBtn(commandStrip, t('observatory.cmd_settings', 'تنظیمات'), 'obs-cmd-btn', () => view?.('settings'));

  for (const [dest, label, onAction] of [
    ['reader', t('observatory.quick_reader', 'قرآن و تفسیر'), null],
    ['reader', t('observatory.quick_qa', 'پرسش و پاسخ هوشمند'), () => {
      if(onOpenQA)return onOpenQA();
      view?.('reader');
      document.querySelector('#tabs [data-tab="qa"]')?.click();
    }],
    ['words', t('observatory.quick_words', 'واژه‌نامه'), null],
    ['mizan', t('observatory.quick_mizan', 'المیزان'), null],
    ['notes', t('observatory.quick_notes', 'نشان‌ها و یادداشت‌ها'), null]
  ]) {
    makeBtn(quickBar, label, 'obs-quick-btn', onAction || (() => view?.(dest)));
  }

  function render() {
    const state = loadObservatoryHistory();
    const snap = buildObservatorySnapshot({state, selected: null});

    sessionCard.replaceChildren();
    const badge = document.createElement('span');
    badge.className = 'obs-hero-badge';
    uiText(badge, t('observatory.current_study', 'مطالعهٔ جاری'));
    sessionCard.append(badge);

    if (snap.hasSession && snap.activeSession) {
      const s = snap.activeSession;
      const title = document.createElement('h3');
      title.className = 'obs-hero-title';
      const label = `${s.surahName || s.surah} · ${t('observatory.verse', 'آیهٔ')} ${String(localizedNumber(s.verse))}`
        + (s.tafsirTitle ? ` — ${s.tafsirTitle}` : '');
      uiText(title, label);
      sessionCard.append(title);
      makeBtn(sessionCard, t('observatory.continue_study', 'ادامهٔ مطالعه ←'), 'obs-resume-btn', () => {
        go?.(s.surah, s.verse);
        view?.('reader');
      });
    } else {
      const empty = document.createElement('p');
      empty.className = 'obs-hero-empty';
      uiText(empty, t('observatory.no_session', 'هنوز جلسهٔ فعالی ثبت نشده است.'));
      sessionCard.append(empty);
    }

    historyWrap.replaceChildren();
    const hHead = document.createElement('div');
    hHead.className = 'obs-history-head';
    const hTitle = document.createElement('h4');
    uiText(hTitle, t('observatory.history', 'تاریخچهٔ پژوهش'));
    hHead.append(hTitle);

    if (snap.recentEntries.length) {
      makeBtn(hHead, t('observatory.clear_history', 'پاکسازی تاریخچه'), 'obs-clear-btn', () => {
        clearObservatoryHistory();
        render();
        toast?.(t('observatory.history_cleared', 'تاریخچهٔ پژوهش پاک شد.'));
      });
    }
    historyWrap.append(hHead);

    if (!snap.recentEntries.length) {
      const empty = document.createElement('p');
      empty.className = 'obs-empty';
      uiText(empty, t('observatory.no_history', 'موردی در تاریخچه ثبت نشده است.'));
      historyWrap.append(empty);
      return;
    }

    const list = document.createElement('div');
    list.className = 'obs-history-list';
    for (const item of snap.recentEntries) {
      const label = `${item.surahName || item.surah} · ${String(localizedNumber(item.verse))}`
        + (item.tafsirTitle ? ` (${item.tafsirTitle})` : '');
      makeBtn(list, label, 'obs-history-item', () => {
        go?.(item.surah, item.verse);
        view?.('reader');
      });
    }
    historyWrap.append(list);
  }

  document.addEventListener('mansour-verse', () => {
    const a = selected?.();
    if (!a) return;
    const tInfo = tafsir?.();
    recordResearchHistory({
      surah: a.surah_id,
      verse: a.number,
      surahName: a.surah_name || '',
      tafsirId: tInfo?.id || '',
      tafsirTitle: tInfo?.title || ''
    });
    render();
  });

  render();
  return {render};
}
