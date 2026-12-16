"""Verify the frozen supplement independently from the network and rebuild counts."""
import hashlib
import json
from pathlib import Path
import re
import sys
ROOT=Path(__file__).resolve().parents[1]
DIST=ROOT/'dist'
BASE='c8d548299cfefcf9993a1d5e200c7e305ca897a57f611113f909df8db6a8d237'
EXCLUDE=re.compile(r'نهج[\s‌]*البلاغ|nahj[\s-]*(?:al[\s-]*)?balagh',re.I)
def read(p):return json.loads(p.read_text(encoding='utf-8'))
def save(p,d):
    tmp=p.with_suffix('.next')
    tmp.write_text(json.dumps(d,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
    tmp.replace(p)

def scrub_legacy_support():
    # The 6.2.3 archive also contains a legacy bundle for index.html.
    legacy=DIST/'assets/index-DOtCXCmT.js'
    if not legacy.exists():return
    text=legacy.read_text(encoding='utf-8')
    clean=re.sub(r'const Jh="[0-9]{16}";','const Jh="";',text)
    if clean!=text:
        legacy.write_text(clean,encoding='utf-8',newline='\n')

def scope():
    scrub_legacy_support()
    # Keep every word and identifier, omit whole unrelated definitions. Never edit user data.
    p=DIST/'vocabulary.json'
    vocab=read(p)
    for entry in vocab['entries']:
        entry['definitions']=[d for d in entry['definitions'] if not EXCLUDE.search(d['x'])]
    save(p,vocab)
    p=DIST/'najm/002255.json'
    archive=read(p)
    archive['tafsirBooksShown']=[t for t in archive['tafsirBooksShown'] if not EXCLUDE.search(t)]
    summary=archive['generatedSummary']
    summary['text']='\n'.join(t for t in summary['text'].split('\n') if not EXCLUDE.search(t))
    save(p,archive)

def freeze():
    if hashlib.sha256((DIST/'content.json').read_bytes()).hexdigest()!=BASE:raise ValueError('Canonical text changed')
    keys={(a['surah_id'],a['number']) for a in read(DIST/'content.json')['ayahs']}
    if len(keys)!=6236:raise ValueError('Quran addresses')
    root=DIST/'noor-corpus'
    kinds=['translations','commentaries','words']
    counts={k:dict(completeVerses=0,items=0) for k in kinds}
    actual={k:dict(verses=0,texts=0) for k in kinds}
    coverage=[];seen=set();excerpts=0
    for p in sorted(root.glob('[0-9]*/*.json'),key=lambda f:(int(f.parent.name),int(f.stem))):
        doc=read(p)
        s,v=doc['surah'],doc['verse']
        if (s,v) not in keys or p!=root/str(s)/f'{v}.json':raise ValueError(p)
        completed=[]
        for kind,section in doc['categories'].items():
            rows=section['items']
            if section['received']!=len(rows) or not rows:raise ValueError(p)
            accepted=0
            for row in rows:
                key=row['key']
                if not key.startswith(f'{s}:{v}:{kind}:') or key in seen:raise ValueError(key)
                seen.add(key)
                text=row['Text']
                if not text.strip() or EXCLUDE.search(text) or re.search(r'(?i)https?://|<!doctype|<(html|script|iframe)\b',text):raise ValueError(key)
                if kind=='commentaries' and not row['detail']:excerpts+=1
                else:accepted+=1
            if section['complete']:
                if section['expected']!=len(rows) or section.get('unverified'):raise ValueError(p)
                completed.append(kind)
                counts[kind]['completeVerses']+=1
            counts[kind]['items']+=len(rows)
            actual[kind]['verses']+=int(accepted>0)
            actual[kind]['texts']+=accepted
        coverage.append(dict(surah=s,verse=v,completeKinds=completed))
    manifest=dict(format='mansour-noor-corpus-v1',fullCorpus=False,coverage=coverage,failedVerseFiles=0,
                  counts=counts,verifiedTexts=actual,commentaryExcerpts=excerpts)
    if '--write' in sys.argv:save(root/'manifest.json',manifest)
    elif read(root/'manifest.json')!=manifest:raise ValueError('Stale verse manifest')
    print(len(coverage),actual,'excerpts',excerpts)
if __name__=='__main__':
    if '--write' in sys.argv:scope()
    freeze()
