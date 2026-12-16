"""Build source-addressed offline evidence from successful Noor skill responses.

Usage: python scripts/build-noor-evidence.py /path/to/recovered/responses
Raw responses stay beside the input; original text and exact API provenance travel with each card.
"""
import sys,json,pathlib,hashlib
root=pathlib.Path(sys.argv[1]);records=[];coverage=[]
def load(name):
 p=root/(name+'.json')
 if not p.exists():return None
 d=json.loads(p.read_text(encoding='utf-8'))
 if not d.get('ok') or d.get('http_status')!=200 or d.get('issues'):return None
 coverage.append({'preset':name,'retrievedAt':d['retrieved_at'],'url':d['request']['url'],'sha256':d['sha256'],'scope':'single-response'})
 return d
def add(d,kind,key,title,text,book='',volume=None,page=None,sourceURL='',context=''):
 if not isinstance(text,str) or not text.strip():return
 identity=json.dumps([d['request']['url'],kind,key,text,book,volume,page,sourceURL,context],ensure_ascii=False)
 records.append({'id':hashlib.sha256(identity.encode()).hexdigest()[:24],'nativeId':str(key),'kind':kind,'title':title,'text':text,
 'book':book,'volume':volume,'page':page,'sourceURL':sourceURL,'context':context,'requestURL':d['request']['url'],
 'retrievedAt':d['retrieved_at'],'responseSha256':d['sha256']})
for name,kind in [('quran-commentaries','tafsir-excerpt'),('quran-translations','translation')]:
 d=load(name)
 if not d:continue
 for row in d['response']['Data']['ResultSet1']:
  add(d,kind,row['Id'],row['BookTitle'],row['Text'],row['BookTitle'],row.get('VolumeNumber'),row.get('BookFromPage'),context='3:159')
d=load('quran-words')
if d:
 for word in d['response']['Data']['DataList']:
  for group in word.get('List',[]):
   for row in group.get('DataList',[]):add(d,'word',row.get('Id'),word['Title'],row.get('Text'),row.get('BookTitle',''),row.get('VolumeNumber'),row.get('BookFromPage'),context='3:159')
d=load('quran-vocabulary')
if d:
 for row in d['response']['Data']['vocabularyInfo']:add(d,'word',row['WordId'],row['WordTitle'],row.get('Description'),context='word:'+str(row['WordId']))
unique={}
for record in records:
 if record['id'] in unique:unique[record['id']]['occurrenceCount']+=1
 else:unique[record['id']]={**record,'occurrenceCount':1}
out=pathlib.Path(__file__).resolve().parents[1]/'dist/evidence/noor.json';out.parent.mkdir(parents=True,exist_ok=True)
out.write_text(json.dumps({'format':'mansour-noor-evidence-v1','completeCorpus':False,'coverage':coverage,'rawRecordCount':len(records),'records':list(unique.values())},ensure_ascii=False),encoding='utf-8')
print(json.dumps({'records':len(unique),'rawRecords':len(records),'responses':len(coverage),'output':str(out)},ensure_ascii=True))
