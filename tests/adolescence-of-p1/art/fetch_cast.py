# Downloads the Microsoft Rocketbox avatars (MIT) and motion capture used by the cast.
# python3 fetch_cast.py <cache dir>
import sys, os, json, urllib.request
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, os.path.dirname(__file__))
RAW = 'https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/'

def get(url): return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'labs-p1-art'}), timeout=180).read()
def save(job):
    url, path = job
    if os.path.exists(path): return
    os.makedirs(os.path.dirname(path), exist_ok=True)
    for i in range(4):
        try: d = get(url); open(path, 'wb').write(d); return
        except Exception as e: err = e
    print('FAIL', url, err)

if __name__ == '__main__':
    from cast_build import CAST
    from anim import NEW
    root = sys.argv[1]
    tree = [t['path'] for t in json.loads(get('https://api.github.com/repos/microsoft/Microsoft-Rocketbox/git/trees/master?recursive=1'))['tree']]
    want = {c['src'] for c in CAST.values()} | {'Male_Adult_12', 'Female_Adult_07'}
    clips = set(NEW.values()); jobs = []
    for p in tree:
        if not p.startswith('Assets/'): continue
        f = p.rsplit('/', 1)[-1]; parts = p.split('/')
        if p.startswith('Assets/Avatars/') and len(parts) > 5 and parts[3] in want and (f.endswith('_facial.fbx') or f.endswith('.tga')):
            jobs.append((RAW + p, f'{root}/rb/{parts[3]}/{f}'))
        elif f.endswith('.fbx') and f.split('.')[0] in clips:
            jobs.append((RAW + p, f'{root}/anim/{f}'))
    jobs.append((RAW + 'LICENSE.md', f'{root}/LICENSE.md'))
    with ThreadPoolExecutor(12) as ex: list(ex.map(save, jobs))
    print(len(jobs), 'files')
