"""Downloads the CC0 scans used by act 2 into $POT_SRC (default /tmp/src).
Sources are Poly Haven ids, or 'acg:<id>' for ambientCG."""
import io, json, os, sys, time, zipfile, urllib.request
from concurrent.futures import ThreadPoolExecutor

SRC = os.environ.get('POT_SRC', '/tmp/src')

# name -> source
TEX = {
    'rubble': 'stone_wall',
    'flag': 'large_floor_tiles_02',
    'marble': 'acg:Marble014',
}
# Scanned leaves assembled into the foliage atlas.
LEAVES = ['LeafSet026', 'LeafSet009', 'LeafSet029']


def get(url, path=None):
    if path and os.path.exists(path) and os.path.getsize(path): return path
    for i in range(5):
        try:
            d = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 s2-potion-build'}), timeout=120).read(); break
        except Exception:
            if i == 4: raise
            time.sleep(2 + 2 * i)
    if not path: return d
    os.makedirs(os.path.dirname(path), exist_ok=True); open(path, 'wb').write(d); return path


def acg(a):
    d = f'{SRC}/acg/{a}'
    if not os.path.isdir(d):
        zipfile.ZipFile(io.BytesIO(get(f'https://ambientcg.com/get?file={a}_1K-JPG.zip'))).extractall(d)
    return d


def maps(src):
    """-> dict of diff, nor, rough, ao, disp paths (some may be missing)."""
    if src.startswith('acg:'):
        a = src[4:]; d = acg(a); out = {}
        for k, n in (('diff', 'Color'), ('nor', 'NormalGL'), ('rough', 'Roughness'), ('ao', 'AmbientOcclusion'), ('disp', 'Displacement'), ('alpha', 'Opacity')):
            p = f'{d}/{a}_1K-JPG_{n}.jpg'
            if os.path.exists(p): out[k] = p
        return out
    d = f'{SRC}/ph/{src}'
    f = json.load(open(get(f'https://api.polyhaven.com/files/{src}', f'{d}/files.json')))
    diff = next((k for k in ('Diffuse', 'diff', 'col_1', 'col1', 'Color') if k in f), None) or next(k for k in f if 'diff' in k.lower() or 'col' in k.lower())
    out = {}
    for k, n in (('diff', diff), ('nor', 'nor_gl'), ('rough', 'Rough'), ('ao', 'AO'), ('disp', 'Displacement')):
        if n in f: out[k] = get(f[n]['1k']['jpg']['url'], f'{d}/{k}.jpg')
    return out


def model(src, res='1k'):
    """Downloads a Poly Haven model as glTF. -> path of the .gltf"""
    d = f'{SRC}/phm/{src}'
    f = json.load(open(get(f'https://api.polyhaven.com/files/{src}', f'{d}/files.json')))
    g = f['gltf'][res]['gltf']
    for rel, inc in g.get('include', {}).items(): get(inc['url'], f'{d}/{rel}')
    for k in ('Alpha', 'alpha', 'arm'):
        if k in f and res in f[k]:
            fmt = 'jpg' if 'jpg' in f[k][res] else 'png'
            get(f[k][res][fmt]['url'], f'{d}/{k.lower()}.{fmt}')
    return get(g['url'], f'{d}/{src}.gltf')


if __name__ == '__main__':
    jobs = [(maps, s) for s in TEX.values()] + [(acg, a) for a in LEAVES]
    with ThreadPoolExecutor(10) as ex:
        for (fn, a), r in zip(jobs, ex.map(lambda j: j[0](j[1]), jobs)): print(a, sorted(r) if isinstance(r, dict) else '')
