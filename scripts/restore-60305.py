from pathlib import Path
import hashlib,sys,subprocess,zipfile,zlib,json,re
def sha(b):return hashlib.sha256(b).hexdigest()
def filehash(p):
 d=hashlib.sha256()
 with p.open('rb') as src:
  for b in iter(lambda:src.read(1048576),b''):d.update(b)
 return d.hexdigest()
root,base,package,out=map(Path,sys.argv[1:5])
assert filehash(package)=='cd098cacafef117b500047adc990508a4618e7f64f9716b4487390d2ecb8416f'
before=base/'Mansour-Research-6.2.3-Windows-Portable.zip'
assert filehash(before)=='793b6a26028418306e0783376348ecb7ccce2b1788e92c670d8d06affe033f00'
with zipfile.ZipFile(package) as z:
 chunks=json.loads(z.read('parts.json'));manifest=z.read('manifest.json');lit=bytearray(z.read('bytes.bin'))
with zipfile.ZipFile(before) as z:
 def read(name):return z.read('Mansour-Research-6.2.3-Windows-Portable/resources/app/dist/'+name)
 vocab=json.loads(read('vocabulary.json'))
 skip=re.compile(r'نهج[\s‌]*البلاغ|nahj[\s-]*(?:al[\s-]*)?balagh',re.I)
 for entry in vocab['entries']:
  entry['definitions']=[d for d in entry['definitions'] if not skip.search(d['x'])]
 extra={'vocabulary.json':json.dumps(vocab,ensure_ascii=False,separators=(',',':')).encode(),'assets/index-DOtCXCmT.js':re.sub(rb'const Jh="[0-9]{16}";',b'const Jh="";',read('assets/index-DOtCXCmT.js'))}
stream=subprocess.Popen(['git','-C',str(root),'cat-file','--batch'],stdin=subprocess.PIPE,stdout=subprocess.PIPE)
for start,n,name,h in chunks:
 if name in extra:raw=extra[name]
 else:
  stream.stdin.write(('HEAD:research/dist/'+name+'\n').encode());stream.stdin.flush()
  fields=stream.stdout.readline().decode().strip().split()
  raw=stream.stdout.read(int(fields[-1]));assert stream.stdout.read(1)==b'\n'
 if name=='research-core.mjs':raw=raw[:-1]+b'\r\n'
 if name=='line-hints.mjs':raw=raw.replace(b'\n',b'\r\n')
 buf=zlib.compress(raw,6)[2:-4]
 assert len(buf)==n and sha(buf)==h,(name,zlib.ZLIB_RUNTIME_VERSION)
 lit[start:start+n]=buf
stream.stdin.close();assert stream.wait()==0
patch=out/'expanded.zip'
with zipfile.ZipFile(patch,'w') as z:
 z.writestr('bytes.bin',lit);z.writestr('manifest.json',manifest)
cmd=[sys.executable,str(root/'scripts/reconstruct-research-release.py'),'--patch',str(patch),'--sha256',filehash(patch),'--base',str(base),'--target-tag','research-v6.3.0']
subprocess.run(cmd+(['--verify-only'] if '--verify-only' in sys.argv else ['--output',str(out)]),check=True)
