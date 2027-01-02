"""Downloads the Microsoft Rocketbox avatars (MIT) used by cast.py into $AM_SRC.
Then: blender -b --python dump_fbx.py -- $AM_SRC/dump $AM_SRC/rb/*/*.fbx && python cast.py"""
import os, re, json
from urllib import request
from concurrent.futures import ThreadPoolExecutor
SRC = os.environ.get('AM_SRC', '/tmp/am/src')
here = os.path.dirname(os.path.abspath(__file__))
AV = set(re.findall(r"'((?:Business_|Medical_|Construction_|Security_)?(?:Fe)?[Mm]ale_(?:Adult_)?\d\d)'", open(f'{here}/cast.py').read()))
get = lambda u: request.urlopen(request.Request(u, headers={'User-Agent': 'labs-antimemetics/1.0'}), timeout=120).read()
tree = json.loads(get('https://api.github.com/repos/microsoft/Microsoft-Rocketbox/git/trees/master?recursive=1'))['tree']
jobs = [(e['path'], f"{SRC}/rb/{e['path'].split('/')[3]}/{e['path'].split('/')[-1]}") for e in tree
        if e['type'] == 'blob' and e['path'].startswith('Assets/Avatars/') and e['path'].split('/')[3] in AV
        and not any(k in e['path'] for k in ('facial', 'specular', ' ', 'wrink', '.png'))]
def fetch(j):
    p, o = j
    if os.path.exists(o): return
    os.makedirs(os.path.dirname(o), exist_ok=True); d = get('https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/' + p); open(o, 'wb').write(d)
with ThreadPoolExecutor(8) as ex: list(ex.map(fetch, jobs))
print(len(AV), 'avatars', len(jobs), 'files')
