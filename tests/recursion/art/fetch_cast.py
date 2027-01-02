# Downloads the Microsoft Rocketbox avatars (MIT) named in cast_build.py.
# python3 fetch_cast.py <dir>
import json, os, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, os.path.dirname(__file__))
from cast_build import CAST
root = sys.argv[1]
get = lambda u: urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'labs-recursion-art'}), timeout=180).read()
tree = [x['path'] for x in json.loads(get('https://api.github.com/repos/microsoft/Microsoft-Rocketbox/git/trees/master?recursive=1'))['tree']]
want = {c['src'] for c in CAST.values()}
jobs = []
for p in tree:
    s = p.split('/')
    if len(s) == 6 and s[0] == 'Assets' and s[1] == 'Avatars' and s[3] in want and (s[5] == s[3] + '.fbx' or s[5].endswith('.tga')):
        jobs.append((p, f'{root}/{s[3]}/{s[5]}'))
def run(j):
    p, o = j
    if os.path.exists(o): return
    os.makedirs(os.path.dirname(o), exist_ok=True); d = get('https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/' + p)
    open(o + '.tmp', 'wb').write(d); os.rename(o + '.tmp', o)
with ThreadPoolExecutor(12) as ex: list(ex.map(run, jobs))
print(len(jobs), 'files')
