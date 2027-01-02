# Downloads the Microsoft Rocketbox avatars (MIT) named in cast_build.py.
# python3 fetch_cast.py <dir>
import sys, os, json, re, urllib.request
from concurrent.futures import ThreadPoolExecutor
src = sys.argv[1]
want = set(re.findall(r"src='(\w+)'", open(os.path.join(os.path.dirname(__file__), 'cast_build.py')).read()))
import time
def get(u):
    for i in range(8):
        try: return urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'labs-art'}), timeout=180).read()
        except Exception:
            if i == 7: raise
            time.sleep(5 * (i + 1))
tree = json.loads(get('https://api.github.com/repos/microsoft/Microsoft-Rocketbox/git/trees/master?recursive=1'))['tree']
jobs = []
for e in tree:
    p = e['path']; s = p.split('/')
    if e['type'] == 'blob' and p.startswith('Assets/Avatars/') and s[3] in want and (p.endswith('.tga') or p.endswith('.fbx')) and 'facial' not in p and ' ' not in p:
        jobs.append((p, f'{src}/{s[3]}/{s[-1]}'))
def fetch(j):
    p, o = j
    if os.path.exists(o): return
    os.makedirs(os.path.dirname(o), exist_ok=True)
    d = get('https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/' + p)
    open(o + '.tmp', 'wb').write(d); os.rename(o + '.tmp', o)
with ThreadPoolExecutor(4) as ex: list(ex.map(fetch, jobs))
print(len(jobs), 'files')
