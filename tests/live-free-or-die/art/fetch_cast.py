# python3 fetch_cast.py : downloads the Rocketbox avatars named in roster.py.
import json, os
from concurrent.futures import ThreadPoolExecutor
from fetch import get, CACHE
from roster import FACES
tree = json.load(open(get('https://api.github.com/repos/microsoft/Microsoft-Rocketbox/git/trees/master?recursive=1', f'{CACHE}/rb.json')))['tree']
want = {a for a, _, _ in FACES.values()}; jobs = []
for e in tree:
    p = e['path']; s = p.split('/')
    if e['type'] == 'blob' and p.startswith('Assets/Avatars/') and len(s) > 4 and s[3] in want and (p.endswith('_facial.fbx') or p.endswith('.tga')) and ' ' not in p and 'wrink' not in p:
        jobs.append(('https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/' + p, f'{CACHE}/rb/{s[3]}/{s[-1]}'))
def one(j):
    os.makedirs(os.path.dirname(j[1]), exist_ok=True); get(*j)
with ThreadPoolExecutor(8) as ex: list(ex.map(one, jobs))
get('https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/LICENSE.md', f'{CACHE}/rb/LICENSE.md')
print(len(jobs), 'files')
