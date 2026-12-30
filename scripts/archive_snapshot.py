"""Create or verify a private source snapshot, with separate local media inventory."""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parents[1]


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def html_digest(path):
    return hashlib.sha256(path.read_bytes().replace(b'\r\n',b'\n')).hexdigest()


def create(path):
    files = subprocess.check_output(['git','ls-files','-z','--','scripts','data','qa','docs/assets',
                                     'LICENSE','AGENTS.md','DESIGN.md','REBUILD_NOTES.md','practice'],
                                    cwd=ROOT).decode().strip('\0').split('\0')
    manifest = {'source':{}, 'media':{}, 'html':html_digest(ROOT/'docs/index.html'),
                'rights':'Private recovery only. See LICENSE. External video, music and artwork rights remain with their owners.'}
    with zipfile.ZipFile(path,'x',compression=zipfile.ZIP_DEFLATED) as z:
        for name in files:
            p = ROOT/name
            if p.is_symlink() or not p.is_file():
                raise ValueError(name)
            if name.startswith('docs/assets/') or p.suffix.lower() in ('.webp','.png','.jpg','.woff2','.mp3','.mp4'):
                manifest['media'][name] = sha(p)
            elif p.suffix in ('.py','.json','.md','.js','.css','.html','.tsv') or name=='LICENSE':
                z.write(p,name)
                manifest['source'][name] = sha(p)
        z.writestr('inventory.json',json.dumps(manifest,ensure_ascii=False,indent=2))


def verify(path,media):
    with tempfile.TemporaryDirectory() as tmp, zipfile.ZipFile(path) as z:
        root = Path(tmp)
        inventory = json.loads(z.read('inventory.json'))
        for group in ('source','media'):
            for name,expected in inventory[group].items():
                destination = (root/name).resolve()
                if not destination.is_relative_to(root.resolve()):
                    raise ValueError(name)
                destination.parent.mkdir(parents=True,exist_ok=True)
                if group=='source':
                    destination.write_bytes(z.read(name))
                else:
                    original = (media/name).resolve()
                    if not original.is_relative_to(media.resolve()) or not original.is_file():
                        raise ValueError('Missing local asset: '+name)
                    shutil.copyfile(original,destination)
                if sha(destination)!=expected:
                    raise ValueError('Mismatch: '+name)
        for script in ('scripts/audit_catalog.py','scripts/build_site.py','qa/check_archive.py'):
            subprocess.run([sys.executable,'-E','-X','utf8',script],cwd=root,check=True)
        if html_digest(root/'docs/index.html')!=inventory['html']:
            raise ValueError('Rebuilt page differs from snapshot')
        print('Rebuilt identical HTML (normalized LF).',len(inventory['source']),'sources,',
              len(inventory['media']),'separate asset files. ZIP SHA256:',sha(path))


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('path',type=Path)
    parser.add_argument('--verify',action='store_true',help='Only for a trusted local snapshot. Runs its build and QA.')
    parser.add_argument('--media-root',type=Path,default=ROOT)
    args = parser.parse_args()
    if not args.verify:
        create(args.path)
    verify(args.path,args.media_root)
