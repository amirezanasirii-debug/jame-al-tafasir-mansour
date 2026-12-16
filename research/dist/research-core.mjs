import {validateRows} from './bookmark-folders.mjs';
export function normalize(text){return String(text??'').normalize('NFKD').replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g,'').replace(/[أإآٱ]/g,'ا').replace(/[يى]/g,'ی').replace(/ك/g,'ک').replace(/ة/g,'ه').replace(/[\u200c\u200d]/g,' ').replace(/\s+/g,' ').trim().toLowerCase();}
export function matches(text,query){const terms=normalize(query).split(' ').filter(Boolean);const hay=normalize(text);return terms.every(t=>hay.includes(t));}
export function validateBackup(data){if(!data||data.format!=='mansour-research-v1'||!Array.isArray(data.notes)||!Array.isArray(data.bookmarks))throw Error('فرمت پشتیبان معتبر نیست');if(data.notes.length>20000||data.bookmarks.length>6236)throw Error('حجم پشتیبان بیش از حد مجاز است');for(const n of data.notes){if(!Number.isInteger(n.ayahId)||n.ayahId<1||n.ayahId>6236||typeof n.text!=='string'||n.text.length>100000||typeof n.id!=='string')throw Error('یادداشت نامعتبر است');}for(const id of data.bookmarks)if(!Number.isInteger(id)||id<1||id>6236)throw Error('نشان نامعتبر است');if(data.bookmarkRows!==undefined)validateRows(data.bookmarkRows);return data;}

// Normalization is for the search index only. Display, citations and stored originals are unchanged.
export function searchText(value) {
  return normalize(value).replace(/ءا/g,'ا');
}

// null is a normal search, false is an address outside the canonical verse range.
export function verseReference(query,surahs) {
  const digits=String(query).replace(/[۰-۹٠-٩]/g,d=>String(d.charCodeAt(0)%16));
  const parts=/^\s*([0-9]+)\s*:\s*([0-9]+)\s*$/.exec(digits);
  if(!parts)return null;
  const surah=Number(parts[1]),verse=Number(parts[2]);
  return verse>=1 && verse<=surahs[surah-1]?.ayah_count ? [surah,verse] : false;
}

// Keep local entries first. Conflicting imports get their own ID, stable on re-import.
function mergeRecords(current,incoming,signature) {
  const records=[],ids=new Set(),seen=new Set();
  for(const record of [...current,...incoming]) {
    const key=signature(record);
    let id=record.id;
    if(ids.has(id)){
      if(seen.has(key))continue;
      do {id=crypto.randomUUID()} while(ids.has(id));
    }
    records.push(id===record.id?record:{...record,id});
    ids.add(id);seen.add(key);
  }
  return records;
}

export function mergeBackup(current,incoming) {
  validateBackup(current);
  validateBackup(incoming);
  const notes=mergeRecords(current.notes,incoming.notes,n=>JSON.stringify([n.ayahId,n.text]));
  const rows=mergeRecords(current.bookmarkRows||[],incoming.bookmarkRows||[],
    r=>JSON.stringify([r.ayah,r.folder,r.color]));
  const bookmarks=[...new Set([...current.bookmarks,...incoming.bookmarks,...rows.map(r=>r.ayah)])];
  return validateBackup({format:current.format,notes,bookmarks,...(rows.length?{bookmarkRows:rows}:{})});
}
