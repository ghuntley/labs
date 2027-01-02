"""Downloads the Rocketbox avatars named in cast.py into $HD_SRC. Then:
  blender -b --python dump_fbx.py -- $HD_SRC/dump $HD_SRC/rb/*/*.fbx
  python cast.py
The motion library (assets/anim.bin) is the one retargeted by tests/snow-crash/art/anims.py."""
import json, os, re
from urllib import request
from concurrent.futures import ThreadPoolExecutor

SRC = os.environ.get('HD_SRC', '/tmp/hda/src')
here = os.path.dirname(os.path.abspath(__file__))
AVATARS = set(re.findall(r"'([A-Z][a-z]+_[A-Za-z]+_\d\d)'", open(os.path.join(here, 'cast.py')).read()))
get = lambda u: request.urlopen(request.Request(u, headers={'User-Agent': 'labs-howling-dark/1.0'}), timeout=120).read()
tree = json.loads(get('https://api.github.com/repos/microsoft/Microsoft-Rocketbox/git/trees/master?recursive=1'))['tree']
jobs = []
for e in tree:
    p = e['path']; s = p.split('/')
    if e['type'] == 'blob' and p.startswith('Assets/Avatars/') and s[3] in AVATARS and not any(k in p for k in ('facial', 'specular', ' ', 'wrink')) and not p.endswith('.png'):
        jobs.append((p, f'{SRC}/rb/{s[3]}/{s[-1]}'))


def fetch(j):
    p, o = j
    if os.path.exists(o): return
    os.makedirs(os.path.dirname(o), exist_ok=True)
    open(o, 'wb').write(get('https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/' + p))


with ThreadPoolExecutor(8) as ex: list(ex.map(fetch, jobs))
print(len(jobs), 'files')
