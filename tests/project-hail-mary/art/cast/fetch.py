# Download the Rocketbox avatars and clips named in roster.py.  python3 fetch.py <root>
import sys, os, json, urllib.request
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from roster import CAST, CLIPS
root = sys.argv[1]; os.makedirs(root, exist_ok=True)
B = 'https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/'
tree = os.path.join(root, 'tree.json')
if not os.path.exists(tree): urllib.request.urlretrieve('https://api.github.com/repos/microsoft/Microsoft-Rocketbox/git/trees/master?recursive=1', tree)
paths = [p['path'] for p in json.load(open(tree))['tree'] if p['type'] == 'blob']
av = {c['src'] for c in CAST.values()} | {c['body'] for c in CAST.values() if 'body' in c}
clips = {f'{s}_{c[0]}.max.fbx' for c in CLIPS.values() for s in 'fm'}
want = [p for p in paths if p == 'LICENSE.md' or (p.startswith('Assets/Avatars/') and p.split('/')[3] in av and (p.endswith('_facial.fbx') or '/Textures/' in p))
        or (p.startswith('Assets/Animations/') and p.split('/')[-1] in clips)]
def get(q):
    d = os.path.join(root, q)
    if os.path.exists(d): return
    os.makedirs(os.path.dirname(d), exist_ok=True)
    for i in range(5):
        try: data = urllib.request.urlopen(B + q, timeout=180).read(); open(d + '.t', 'wb').write(data); os.replace(d + '.t', d); return
        except Exception as e: err = e
    raise err
with ThreadPoolExecutor(12) as ex: list(ex.map(get, want))
print(len(want), 'files')
