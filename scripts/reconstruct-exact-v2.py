"""Reconstruct exact tested installers without private keys; fail closed on hashes."""
import argparse,hashlib,json,zipfile,zlib
from pathlib import Path

def sha(path):
 h=hashlib.sha256()
 with path.open('rb') as f:
  for chunk in iter(lambda:f.read(4*1024*1024),b''):h.update(chunk)
 return h.hexdigest()
def filename(value):
 if not value or Path(value).name!=value or '/' in value or '\\' in value:raise ValueError('Unsafe filename')
 return value
def reconstruct(args):
 assert sha(args.patch)==args.sha256,'Patch hash mismatch'
 with zipfile.ZipFile(args.patch) as patch:
  manifest=json.loads(patch.read('manifest.json'))
  assert manifest['format']=='mansour-exact-release-delta-v2'
  assert manifest['targetTag']==args.target_tag
  for item in manifest['files']:
   base=args.base/filename(item['baseFile']);assert sha(base)==item['baseSha256'],'Base hash mismatch'
   literals=patch.read(filename(item['literalFile']));total=0;digest=hashlib.sha256()
   target=None
   if args.output:
    args.output.mkdir(parents=True,exist_ok=True);target=(args.output/filename(item['file'])).open('xb')
   def emit(data):
    nonlocal total
    total+=len(data);digest.update(data)
    if target:target.write(data)
   try:
    with base.open('rb') as f:
     for op in item['operations']:
      length=op['length'];assert isinstance(length,int) and length>0
      if 'recompress' in op:
       assert 0<=op['recompress']<=base.stat().st_size-op['baseLength']
       assert op['baseMethod'] in (0,8) and 0<=op['rawLength']<=512*1024*1024 and op['level']==6
       f.seek(op['recompress']);data=f.read(op['baseLength']);assert len(data)==op['baseLength']
       raw=data if op['baseMethod']==0 else zlib.decompress(data,-15)
       assert len(raw)==op['rawLength']
       c=zlib.compressobj(op['level'],zlib.DEFLATED,-15);encoded=c.compress(raw)+c.flush()
       assert len(encoded)==length,'Deflate output differs';emit(encoded)
      elif 'copy' in op:
       assert 0<=op['copy']<=base.stat().st_size-length
       f.seek(op['copy']);remaining=length
       while remaining:
        data=f.read(min(remaining,4*1024*1024));assert data;emit(data);remaining-=len(data)
      else:
       assert 0<=op['literal']<=len(literals)-length
       emit(literals[op['literal']:op['literal']+length])
    assert total==item['bytes'],'Output size mismatch'
    assert digest.hexdigest()==item['sha256'],'Output hash mismatch'
   finally:
    if target:target.close()
   print(json.dumps({'file':item['file'],'bytes':total,'sha256':digest.hexdigest(),'verified':True}),flush=True)
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--patch',type=Path,required=True);p.add_argument('--sha256',required=True);p.add_argument('--base',type=Path,required=True);p.add_argument('--output',type=Path);p.add_argument('--target-tag',required=True);reconstruct(p.parse_args())
