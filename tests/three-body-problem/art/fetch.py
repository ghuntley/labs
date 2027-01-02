"""Downloads the Microsoft Rocketbox avatars (MIT) used by cast.py into $AM_SRC.
Then: blender -b --python dump_fbx.py -- $AM_SRC/dump $AM_SRC/rb/*/*.fbx
      blender -b --python dump_face.py -- $AM_SRC/face $AM_SRC/face/*_facial.fbx && python cast.py"""
import os, re, json
from urllib import request
from concurrent.futures import ThreadPoolExecutor
SRC = os.environ.get('AM_SRC', '/tmp/am/src')
here = os.path.dirname(os.path.abspath(__file__))
import sys
AV = set(sys.argv[1:]) or set(re.findall(r"'([A-Z][a-z]+_[A-Za-z]+_\d\d)'", open(f'{here}/cast.py').read()))
get = lambda u: request.urlopen(request.Request(u, headers={'User-Agent': 'labs-three-body-problem/1.0'}), timeout=120).read()
try: tree = json.loads(get('https://api.github.com/repos/microsoft/Microsoft-Rocketbox/git/trees/master?recursive=1'))['tree']
except Exception:  # rate limited: ask git instead
    import subprocess, tempfile
    d = tempfile.mkdtemp(); subprocess.run(['git', 'clone', '-q', '--bare', '--filter=blob:none', '--depth', '1', 'https://github.com/microsoft/Microsoft-Rocketbox', d], check=True)
    tree = [{'type': 'blob', 'path': p} for p in subprocess.run(['git', '-C', d, 'ls-tree', '-r', '--name-only', 'HEAD', 'Assets/Avatars'], capture_output=True, text=True, check=True).stdout.splitlines()]
jobs = [(e['path'], f"{SRC}/rb/{e['path'].split('/')[3]}/{e['path'].split('/')[-1]}") for e in tree
        if e['type'] == 'blob' and e['path'].startswith('Assets/Avatars/') and e['path'].split('/')[3] in AV
        and not any(k in e['path'] for k in ('facial', 'body_specular', ' ', 'wrink', '.png'))]
# the versions carrying facial blend shapes
jobs += [(e['path'], f"{SRC}/face/{e['path'].split('/')[-1]}") for e in tree
         if e['type'] == 'blob' and e['path'].startswith('Assets/Avatars/') and e['path'].split('/')[3] in AV and e['path'].endswith('_facial.fbx')]
def fetch(j):
    p, o = j
    if os.path.exists(o): return
    os.makedirs(os.path.dirname(o), exist_ok=True); d = get('https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/' + p); open(o, 'wb').write(d)
with ThreadPoolExecutor(8) as ex: list(ex.map(fetch, jobs))
print(len(AV), 'avatars', len(jobs), 'files')
