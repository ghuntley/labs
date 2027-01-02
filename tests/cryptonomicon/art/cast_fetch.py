# Downloads the Rocketbox avatars named in roster.py and extracts them with Blender.
# The heads of the leads keep their full 2048 px textures in tx3.
# usage: cast_fetch.py <work dir>
import io, json, os, subprocess, sys, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from roster import BODIES, HEADS

REV = '0943055db6ec570bcef9f2c8b41c9e5467c808f9'
HERE = os.path.dirname(os.path.abspath(__file__))

def get(url):
    for i in range(4):
        try: return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'labs-cryptonomicon/1.0'}), timeout=180).read()
        except Exception:
            if i == 3: raise

def main(work):
    for d in ('fbx', 'cast2', 'tx2', 'tx3'): os.makedirs(f'{work}/{d}', exist_ok=True)
    tree = f'{work}/rb.json'
    if not os.path.exists(tree): open(tree, 'wb').write(get(f'https://api.github.com/repos/microsoft/Microsoft-Rocketbox/git/trees/{REV}?recursive=1'))
    paths = [e['path'] for e in json.load(open(tree))['tree'] if e['type'] == 'blob' and e['path'].startswith('Assets/Avatars/')]
    bodies, heads = {b[0] for b in BODIES.values()}, {h[0] for h in HEADS.values()}
    leads = {h[0] for h in HEADS.values() if h[1].get('hero')}
    jobs = []
    for p in paths:
        s = p.split('/')
        if len(s) < 6: continue
        n, b = s[3], s[-1]
        if n not in bodies | heads: continue
        if b.endswith('_facial.fbx'): jobs.append((p, f'{work}/fbx/{n}.fbx'))
        elif b.endswith('.tga') and ((n in bodies and '_body_' in b) or (n in heads and ('_head_' in b or '_opacity_' in b))):
            jobs.append((p, f'{work}/tx2/{n}__{b[:-4]}.png'))
            if n in leads and '_body_' not in b: jobs.append((p, f'{work}/tx3/{n}__{b[:-4]}.png'))
    def one(j):
        p, out = j
        if os.path.exists(out): return
        d = get(f'https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/{REV}/' + urllib.parse.quote(p))
        if out.endswith('.fbx'): open(out, 'wb').write(d); return
        im = Image.open(io.BytesIO(d)); im = im.convert('RGBA' if 'opacity' in out else 'RGB')
        if im.width > 1024 and '/tx3/' not in out: im = im.resize((1024, 1024 * im.height // im.width), Image.LANCZOS)
        im.save(out)
    with ThreadPoolExecutor(12) as ex: list(ex.map(one, jobs))
    def extract(n):
        out = f'{work}/cast2/{n}.npz'
        if os.path.exists(out): return
        r = subprocess.run(['blender', '-b', '--python', f'{HERE}/cast_blender.py', '--', f'{work}/fbx/{n}.fbx', out], capture_output=True, text=True)
        print(n, 'ok' if os.path.exists(out) else r.stdout[-800:] + r.stderr[-800:], flush=True)
    with ThreadPoolExecutor(4) as ex: list(ex.map(extract, sorted(bodies | heads)))

if __name__ == '__main__': main(sys.argv[1])
