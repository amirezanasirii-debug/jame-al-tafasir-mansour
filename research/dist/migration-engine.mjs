export const BACKUP_V6_KEY = 'mansour-backup-v6';

const DATA_KEYS = {
  notes: 'mansour-notebook-v1',
  research: 'mansour-research-v1',
  khatm: 'mansour-khatm-v1',
  settings: 'mansour-research-v1-prefs',
  savedSearches: 'mansour-saved-searches-v1'
};

function readJson(storage, key) {
  try {
    const raw = storage?.getItem?.(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function createMigrationBackup(storage = globalThis.localStorage) {
  const research = readJson(storage, DATA_KEYS.research);
  const notes = readJson(storage, DATA_KEYS.notes);
  const khatm = readJson(storage, DATA_KEYS.khatm);
  const settings = readJson(storage, DATA_KEYS.settings);
  const savedSearches = readJson(storage, DATA_KEYS.savedSearches);

  const backup = {
    format: BACKUP_V6_KEY,
    version: '6.0.0',
    createdAt: new Date().toISOString(),
    data: {
      notes,
      research,
      bookmarks: Array.isArray(research?.bookmarks) ? [...research.bookmarks] : [],
      khatm,
      settings,
      savedSearches
    }
  };

  try {
    storage?.setItem?.(BACKUP_V6_KEY, JSON.stringify(backup));
  } catch { /* Storage may be unavailable. */ }

  return backup;
}

export function validateBackupV6(raw) {
  if (!raw || typeof raw !== 'object' || raw.format !== BACKUP_V6_KEY) {
    throw Error('قالب پشتیبان نسخهٔ ۶ معتبر نیست.');
  }
  if (typeof raw.version !== 'string' || !raw.version.trim()) {
    throw Error('نسخهٔ پشتیبان نامعتبر است.');
  }
  if (typeof raw.createdAt !== 'string' || !Number.isFinite(Date.parse(raw.createdAt))) {
    throw Error('تاریخ پشتیبان نامعتبر است.');
  }
  if (!raw.data || typeof raw.data !== 'object' || Array.isArray(raw.data)) {
    throw Error('داده‌های پشتیبان معتبر نیستند.');
  }
  const {notes, research, bookmarks, khatm, settings, savedSearches} = raw.data;
  if (notes !== null && notes !== undefined && typeof notes !== 'object') throw Error('بخش یادداشت‌ها نامعتبر است.');
  if (research !== null && research !== undefined && typeof research !== 'object') throw Error('بخش پژوهش نامعتبر است.');
  if (bookmarks !== undefined && !Array.isArray(bookmarks)) throw Error('بخش نشانک‌ها نامعتبر است.');
  if (khatm !== null && khatm !== undefined && typeof khatm !== 'object') throw Error('بخش ختم نامعتبر است.');
  if (settings !== null && settings !== undefined && typeof settings !== 'object') throw Error('بخش تنظیمات نامعتبر است.');
  if (savedSearches !== null && savedSearches !== undefined && typeof savedSearches !== 'object') throw Error('بخش جست‌وجوها نامعتبر است.');
  return raw;
}

export function restoreBackupV6(backup, storage = globalThis.localStorage) {
  const valid = validateBackupV6(backup);
  const restoredKeys = [];

  const writeSection = (storageKey, value) => {
    if (value === null || value === undefined) return;
    storage?.setItem?.(storageKey, JSON.stringify(value));
    restoredKeys.push(storageKey);
  };

  writeSection(DATA_KEYS.notes, valid.data.notes);
  if (valid.data.research) {
    const mergedResearch = Array.isArray(valid.data.bookmarks) && !Array.isArray(valid.data.research.bookmarks)
      ? {...valid.data.research, bookmarks: valid.data.bookmarks}
      : valid.data.research;
    writeSection(DATA_KEYS.research, mergedResearch);
  } else if (Array.isArray(valid.data.bookmarks) && valid.data.bookmarks.length) {
    writeSection(DATA_KEYS.research, {format: 'mansour-research-v1', notes: [], bookmarks: valid.data.bookmarks});
  }
  writeSection(DATA_KEYS.khatm, valid.data.khatm);
  writeSection(DATA_KEYS.settings, valid.data.settings);
  writeSection(DATA_KEYS.savedSearches, valid.data.savedSearches);

  return {restoredKeys, restoredAt: new Date().toISOString()};
}

export function runSafeMigrationV6(migrateFn, storage = globalThis.localStorage) {
  const backup = createMigrationBackup(storage);
  try {
    const result = typeof migrateFn === 'function' ? migrateFn(backup, storage) : null;
    return {ok: true, backup, result};
  } catch (error) {
    try {
      restoreBackupV6(backup, storage);
    } catch { /* Best-effort rollback. */ }
    return {ok: false, rolledBack: true, error};
  }
}
