"""Run from research with Python 3.10+ and the public 6.2.3 Windows portable ZIP.
Restores only absent baseline files. Run scripts/freeze-edition.py --write next.
"""
from pathlib import Path, PurePosixPath
import hashlib,shutil,sys,zipfile

root=Path(__file__).resolve().parents[1]/'dist'
archive=Path(sys.argv[1])
digest=hashlib.sha256()
with archive.open('rb') as f:
    for block in iter(lambda:f.read(1024*1024),b''):digest.update(block)
if digest.hexdigest()!='793b6a26028418306e0783376348ecb7ccce2b1788e92c670d8d06affe033f00':
    raise ValueError('Expected official 6.2.3 portable ZIP')
with zipfile.ZipFile(archive) as z:
    for info in z.infolist():
        parts=PurePosixPath(info.filename).parts
        if info.is_dir() or parts[1:4]!=('resources','app','dist'):continue
        output=root.joinpath(*parts[4:]).resolve()
        if not output.is_relative_to(root):raise ValueError(info.filename)
        if output.exists():continue
        output.parent.mkdir(exist_ok=True,parents=True)
        with z.open(info) as src, output.open('xb') as dest:shutil.copyfileobj(src,dest)
print('Restored baseline assets, existing files preserved.')
