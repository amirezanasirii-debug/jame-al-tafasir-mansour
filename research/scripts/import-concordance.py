"""Create an offline root concordance from a read-only, licensed Quran.db snapshot."""
import json
import sqlite3
import sys
from pathlib import Path

dist = Path(__file__).resolve().parents[1] / 'dist'
verses = json.loads((dist/'content.json').read_text('utf8'))['ayahs']
canonical = {(a['surah_id'], a['number']) for a in verses}
db = sqlite3.connect(Path(sys.argv[1]).resolve().as_uri() + '?mode=ro', uri=True)
db.execute('pragma query_only=on')
roots, forms, index = {}, {}, {}
for s, v, pos, form, word, key, root in db.execute("""
    SELECT v.QuranSurahId, v.VerseNumber, a.WordNo, w.WordWithErabID, w.Word, r.RootID, r.Root
    FROM QuranRootAddress a
    JOIN QuranRoots r USING(RootID)
    JOIN QuranSurahVerses v USING(QuranSurahVerseId)
    JOIN QuranWordWithErabAddress b USING(QuranSurahVerseId,WordNo)
    JOIN QuranWordWithErab w USING(WordWithErabID)
    WHERE v.VerseNumber > 0
    ORDER BY v.QuranSurahId,v.VerseNumber,a.WordNo,r.RootID
"""):
    assert (s, v) in canonical and word.strip() and root.strip()
    roots[key] = root.strip('\u200f ')
    forms[form] = word.strip('\u200f ')
    row = index.setdefault(f'{s}:{v}', {}).setdefault(pos, [form])
    assert row[0] == form and key not in row[1:]
    row.append(key)
count = sum(len(row)-1 for chapter in index.values() for row in chapter.values())
expected, = db.execute('''SELECT count(*) FROM QuranRootAddress
    JOIN QuranSurahVerses USING(QuranSurahVerseId) WHERE VerseNumber>0''').fetchone()
assert count == expected and len(index) == len(canonical) == 6236
print(len(index), len(roots), len(forms), count)
payload = {'roots': roots, 'forms': forms, 'verses': index}
(dist/'concordance.json').write_bytes(json.dumps(payload, ensure_ascii=False, separators=(',', ':')).encode())
