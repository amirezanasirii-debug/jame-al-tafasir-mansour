import {catalogs, interfaceLocale, msg, uiAttr, uiText} from './i18n.mjs';
import {searchText as normalize} from './research-core.mjs';

export const SAVED_SEARCHES_KEY = 'mansour-saved-searches-v1';
const MAX_SAVED = 30;
const MAX_HISTORY = 20;

function t(key, fallback, ...args) {
  const lang = interfaceLocale();
  if (catalogs[lang]?.[key] ?? catalogs['fa-IR']?.[key]) return msg(key, ...args);
  return String(fallback).replace(/\{(\d+)\}/g, (_, n) => String(args[n] ?? ''));
}

export function parseSearchQuery6(rawQuery) {
  const raw = String(rawQuery ?? '').trim();
  const phrases = [];
  const required = [];
  const excluded = [];
  const terms = [];

  const remainder = raw.replace(/"([^"]+)"/g, (_, phrase) => {
    const clean = normalize(phrase);
    if (clean) phrases.push(clean);
    return ' ';
  });

  for (const token of remainder.split(/\s+/).filter(Boolean)) {
    if (token.startsWith('+') && token.length > 1) {
      const clean = normalize(token.slice(1));
      if (clean) required.push(clean);
    } else if (token.startsWith('-') && token.length > 1) {
      const clean = normalize(token.slice(1));
      if (clean) excluded.push(clean);
    } else {
      const clean = normalize(token);
      if (clean) terms.push(clean);
    }
  }

  const isEmpty = !phrases.length && !required.length && !excluded.length && !terms.length;
  return {raw, phrases, required, excluded, terms, isEmpty};
}

export function matchesSearchQuery6(text, parsedOrRaw) {
  const parsed = typeof parsedOrRaw === 'string' ? parseSearchQuery6(parsedOrRaw) : parsedOrRaw;
  if (!parsed || parsed.isEmpty) return false;
  // Normalize only in the matching layer; never mutate source Quranic text.
  const hay = normalize(text);
  for (const p of parsed.phrases) if (!hay.includes(p)) return false;
  for (const r of parsed.required) if (!hay.includes(r)) return false;
  for (const term of parsed.terms) if (!hay.includes(term)) return false;
  for (const ex of parsed.excluded) if (hay.includes(ex)) return false;
  return true;
}

export function loadSavedSearches(storage = globalThis.localStorage) {
  const empty = {format: SAVED_SEARCHES_KEY, saved: [], history: []};
  try {
    const raw = storage?.getItem?.(SAVED_SEARCHES_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.format !== SAVED_SEARCHES_KEY) return empty;
    const cleanList = list => (Array.isArray(list) ? list : [])
      .filter(x => x && typeof x.query === 'string' && x.query.trim())
      .map(x => ({
        id: typeof x.id === 'string' && x.id ? x.id : x.query.trim(),
        query: x.query.trim().slice(0, 300),
        label: typeof x.label === 'string' ? x.label.slice(0, 120) : '',
        savedAt: typeof x.savedAt === 'string' ? x.savedAt : new Date().toISOString()
      }));
    return {
      format: SAVED_SEARCHES_KEY,
      saved: cleanList(parsed.saved).slice(0, MAX_SAVED),
      history: cleanList(parsed.history).slice(0, MAX_HISTORY)
    };
  } catch {
    return empty;
  }
}

export function saveSearchEntry(query, label = '', storage = globalThis.localStorage) {
  const cleanQuery = String(query ?? '').trim().slice(0, 300);
  const current = loadSavedSearches(storage);
  if (!cleanQuery) return current;
  const entry = {
    id: cleanQuery,
    query: cleanQuery,
    label: String(label ?? '').trim().slice(0, 120),
    savedAt: new Date().toISOString()
  };
  const saved = [entry, ...current.saved.filter(x => x.query !== cleanQuery)].slice(0, MAX_SAVED);
  const history = [entry, ...current.history.filter(x => x.query !== cleanQuery)].slice(0, MAX_HISTORY);
  const next = {format: SAVED_SEARCHES_KEY, saved, history};
  try {
    storage?.setItem?.(SAVED_SEARCHES_KEY, JSON.stringify(next));
  } catch { /* Storage may be unavailable. */ }
  return next;
}

export function removeSavedSearch(queryOrId, storage = globalThis.localStorage) {
  const current = loadSavedSearches(storage);
  const target = String(queryOrId ?? '').trim();
  const next = {
    format: SAVED_SEARCHES_KEY,
    saved: current.saved.filter(x => x.id !== target && x.query !== target),
    history: current.history
  };
  try {
    storage?.setItem?.(SAVED_SEARCHES_KEY, JSON.stringify(next));
  } catch { /* Storage may be unavailable. */ }
  return next;
}

export function setupSearchEngine6({host, getQuery, onSearch, toast} = {}) {
  if (!host) return null;
  const box = document.createElement('section');
  box.className = 'search-engine-6';
  uiAttr(box, 'aria-label', t('search6.saved_searches', 'جست‌وجوهای ذخیره‌شده'));

  const saveBtn = document.createElement('button');
  saveBtn.type = 'button';
  uiText(saveBtn, t('search6.save_query', 'ذخیرهٔ جست‌وجو'));

  const list = document.createElement('div');
  list.className = 'search6-list';
  box.append(saveBtn, list);
  host.append(box);

  function render() {
    const state = loadSavedSearches();
    list.replaceChildren();
    for (const item of state.saved) {
      const row = document.createElement('div');
      row.className = 'search6-item';
      const run = document.createElement('button');
      run.type = 'button';
      uiText(run, item.label || item.query);
      run.onclick = () => onSearch?.(item.query);
      const del = document.createElement('button');
      del.type = 'button';
      uiText(del, '×');
      uiAttr(del, 'aria-label', t('search6.remove', 'حذف جست‌وجو'));
      del.onclick = () => {
        removeSavedSearch(item.id);
        render();
      };
      row.append(run, del);
      list.append(row);
    }
  }

  saveBtn.onclick = () => {
    const q = String(getQuery?.() ?? '').trim();
    if (!q) return;
    saveSearchEntry(q);
    render();
    toast?.(t('search6.saved', 'جست‌وجو ذخیره شد.'));
  };

  render();
  return {render};
}
