"""Build the verse-scoped offline reading edition. Raw inputs stay outside dist."""
from pathlib import Path
import argparse, copy, hashlib, html, importlib.util, json, re, time

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('corpus', ROOT/'scripts/import-noor-corpus.py')
corpus = importlib.util.module_from_spec(spec)
spec.loader.exec_module(corpus)
KINDS = ('translations','commentaries','words')
BASE = 'c8d548299cfefcf9993a1d5e200c7e305ca897a57f611113f909df8db6a8d237'
PILOT = [(2,41),(3,159)]
EXTRA = [(2,42),(2,43),(3,160),(3,161)]
EXCLUDED = re.compile(r'نهج[\s‌]*البلاغ|nahj[\s-]*(?:al[\s-]*)?balagh',re.I)

def clean(value):
    if not isinstance(value, str): return ''
    text = html.unescape(value)
    if re.search(r'(?i)<!doctype|<(html|head|body|script|iframe|style)\b|access denied|bad gateway|error \d\d\d|captcha|متن نمونه|lorem ipsum', text): return ''
    text = re.sub(r'(?i)<(?:br\b[^>]*|/p|/div)>','\n',text)
    text = re.sub(r'<[^>]+>', '', text).strip()
    if re.search(r'(?i)https?://|www\.',text) or EXCLUDED.search(text) or not any(c.isalpha() for c in text): return ''
    return text

def record(s,v,kind,row,detail=None):
    text = clean((detail or row).get('Text'))
    book = row.get('BookId') or row.get('TranslationBookId')
    if not text or not book or not row.get('Id') or not clean(row.get('BookTitle')): return None
    if detail is not None and (detail.get('Id')!=row['Id'] or detail.get('NoorlibId')!=row.get('NoorlibId')
        or not detail.get('ByGroupFromNumber',v)<=v<=detail.get('ByGroupToNumber',v)):
        raise ValueError('Mismatched commentary detail')
    item = {k:row[k] for k in ('Id','BookId','TranslationBookId','AuthorFullName','BookTitle','BookFromPage','BookToPage','VolumeNumber','WordId','WordTitle','WordRoots','Roots') if row.get(k)}
    key = [s,v,kind,book,row['Id']]
    if kind=='words': key.extend([row.get('WordId'),hashlib.sha256(text.encode()).hexdigest()[:20]])
    item.update(Text=text,key=':'.join(map(str,key)))
    if kind=='commentaries':item['detail']=detail is not None
    return item

class Reader:
    def __init__(self,cache):
        self.tool = corpus.noor_tool()
        self.cache=cache
        self.last=0

    def get(self,s,v,kind,page=1,cid=None):
        request=copy.deepcopy(self.tool.PRESETS['quran-'+kind])
        if cid: request['params']['id']=cid
        else: request['params'].update(surahId=s,ayahNumber=v,pageSize=100,pageNumber=page)
        file=self.cache/f'{s}-{v}-{kind}-{cid or page}.json'
        if file.exists():return corpus.read_json(file)
        time.sleep(max(0,1.0-(time.monotonic()-self.last)))
        result=self.tool.request(request,timeout=35)
        self.last=time.monotonic()
        print(s,v,kind,page,result['http_status'],flush=True)
        body=result.get('response')
        if not result.get('ok') or not isinstance(body,dict) or body.get('IsSuccess') is False or not isinstance(body.get('Data'),dict):
            raise RuntimeError(f"Stopped at {s}:{v} {kind} status {result.get('http_status')} {result.get('issues',[])[:1]}")
        corpus.write_json(file,result)
        return result

    def listed(self,s,v,kind):
        rows=[]; pages=[]; seen=set()
        for page in range(1,101):
            result=self.get(s,v,kind,page)
            data=result['response']['Data']
            pages.append({'sha256':result['sha256']})
            if kind=='words':
                for group in data['DataList']:
                    for part in group['List']:
                        rows.extend(dict(r,WordTitle=group['Title'],WordRoots=group.get('Roots',[])) for r in part['DataList'])
                return rows,pages,None
            batch=data['ResultSet1']
            if not batch:break
            count=batch[0]['ResultCount']
            if page==1: expected=count
            if count!=expected or type(count) is not int:raise ValueError('Inconsistent total')
            for row in batch:
                if row['Id'] in seen:raise ValueError('Repeated page row')
                seen.add(row['Id']);rows.append(row)
            if len(rows)>=expected or kind=='commentaries':break
        return rows,pages,expected if rows else 0

def build_verse(reader, raw, s, v, ayah_id, details):
    document = corpus.load_verse(raw/str(s)/f'{v}.json',s,v)
    sections = {}
    for kind in KINDS:
        old=document['categories'].get(kind)
        if old:
            rows=old['items'];pages=[{'sha256':p['sha256']} for p in old['pages']];total=old.get('expected')
        else:
            rows,pages,total=reader.listed(s,v,kind)
        items={}
        for i,row in enumerate(rows):
            if row.get('AyahId') is None:continue
            if row.get('AyahId')!=ayah_id: raise ValueError(f'Wrong verse in {s}:{v} {kind}')
            detail=None
            if kind=='commentaries' and i<details:
                result=reader.get(s,v,'commentary',cid=row['Id'])
                pages.append({'sha256':result['sha256']})
                detail=result['response']['Data']
            elif kind=='commentaries' and not old:break
            item=record(s,v,kind,row,detail)
            if item:items[item['key']]=item
        if not items:continue
        complete=kind=='translations' and len(items)==total
        sections[kind]=dict(items=list(items.values()),kind=kind,received=len(items),expected=total,
                            complete=complete,unverified=kind=='words',pages=pages)
    return dict(format='mansour-noor-verse-v1',surah=s,verse=v,categories=sections)

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('raw',type=Path)
    parser.add_argument('cache',type=Path)
    parser.add_argument('--expand',action='store_true')
    args=parser.parse_args()
    if args.raw.resolve()==corpus.OUT.resolve() or args.cache.resolve().is_relative_to(ROOT/'dist'):
        parser.error('Use independent inputs and cache outside packaged data')
    base=(ROOT/'dist/content.json').read_bytes()
    if hashlib.sha256(base).hexdigest()!=BASE:raise ValueError('Canonical text changed')
    ids={(a['surah_id'],a['number']):a['id'] for a in json.loads(base)['ayahs']}
    reader=Reader(args.cache)
    old=sorted((int(p.parent.name),int(p.stem)) for p in args.raw.glob('[0-9]*/[0-9]*.json'))
    targets = PILOT + (EXTRA if args.expand else []) + old
    for s,v in targets:
        # The service reserves an additional basmala address except in surahs 1 and 9.
        aid=ids[s,v]+s-1-int(s>=9)
        count=2 if (s,v) not in old else int(args.expand)
        doc=build_verse(reader,args.raw,s,v,aid,count)
        if (s,v) not in old and set(doc['categories'])!=set(KINDS): raise ValueError('Partial pilot')
        corpus.write_json(corpus.OUT/str(s)/f'{v}.json',doc)
        print('saved',s,v,{k:part['received'] for k,part in doc['categories'].items()},flush=True)
    import subprocess,sys
    subprocess.run([sys.executable,str(ROOT/'scripts/freeze-edition.py'),'--write'],check=True)

if __name__=='__main__':main()
