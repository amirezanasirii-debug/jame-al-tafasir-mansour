"""Package this research source with an existing Windows Electron runtime.

Usage: python scripts/package-windows.py --runtime C:/.../portable --output C:/.../new-folder
The output must not exist. Runtime and source are never changed.
"""
import argparse
import json
import shutil
import zipfile
import subprocess
from pathlib import Path

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--runtime', required=True, type=Path)
parser.add_argument('--output', required=True, type=Path)
args = parser.parse_args()
source = Path(__file__).resolve().parents[1]
runtime, output = args.runtime.resolve(), args.output.resolve()
archive = Path(str(output)+'.zip')
if output.exists() or archive.exists():
    raise SystemExit('Choose a new output path; existing files will not be overwritten.')
if output.is_relative_to(runtime) or output.is_relative_to(source):
    raise SystemExit('Output must be outside runtime and source.')
if not (runtime/'resources').is_dir() or not list(runtime.glob('*.exe')):
    raise SystemExit('A complete extracted Windows Electron runtime is required.')
required = ['research.html', 'research.mjs', 'content.json', 'offline/manifest.json', 'mushaf-page.css', 'line-hints.mjs']
for name in required:
    if not (source/'dist'/name).is_file():
        raise SystemExit(f'Missing offline research asset: {name}')
def ignore(folder, names):
    return ['app', 'app.asar'] if Path(folder).resolve() == runtime/'resources' else []
shutil.copytree(runtime, output, ignore=ignore)
app = output/'resources'/'app'
app.mkdir(parents=True, exist_ok=True)
for folder in ['dist', 'desktop']:
    shutil.copytree(source/folder, app/folder)
shutil.copy2(source/'package.json', app/'package.json')
# Install the production dependency graph outside the workspace using the release lock.
shutil.copy2(source/'pnpm-lock.yaml', app/'pnpm-lock.yaml')
subprocess.run([shutil.which('pnpm') or 'pnpm', 'install', '--ignore-workspace',
                '--prod', '--ignore-scripts', '--frozen-lockfile', '--config.node-linker=hoisted'],
               cwd=app, check=True)
subprocess.run(['node','-e',"require('@google/genai')"], cwd=app, check=True)
shutil.copy2(source/'PORTABLE_README_FA.md', output/'README-fa.md')
with zipfile.ZipFile(archive, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=6) as z:
    for file in output.rglob('*'):
        if file.is_relative_to(app/'node_modules') and file != app/'node_modules' and file.relative_to(app/'node_modules').parts[0].startswith('.'):
            continue
        if file.is_file():
            z.write(file, file.relative_to(output.parent))
print(json.dumps({'version':json.loads((app/'package.json').read_text(encoding='utf-8'))['version'],
                  'portable':str(output), 'archive':str(archive)}, indent=2))
