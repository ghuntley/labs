"""Downloads the CC0 sources into a cache outside the repo.
python3 fetch.py [SRC]      (default $HG_SRC or /tmp/src)"""
import io, json, os, sys, time, urllib.request, zipfile
from concurrent.futures import ThreadPoolExecutor

SRC = os.environ.get('HG_SRC', '/tmp/src')
UA = {'User-Agent': 'the-hangover-asset-build/1.0'}


def get(url, path=None):
    if path and os.path.exists(path): return open(path, 'rb').read()
    for i in range(4):
        try:
            d = urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=180).read(); break
        except Exception:
            if i == 3: raise
            time.sleep(2 * (i + 1))
    if path:
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, 'wb') as f: f.write(d)
    return d


def folder(a): return f'{SRC}/tex/{a}'


ACG = {'Color': 'diff', 'NormalGL': 'nor', 'Roughness': 'rough', 'Displacement': 'disp', 'AmbientOcclusion': 'ao', 'Metalness': 'metal', 'Opacity': 'alpha'}
PH = {'Diffuse': 'diff', 'nor_gl': 'nor', 'Rough': 'rough', 'Displacement': 'disp', 'AO': 'ao', 'Metal': 'metal', 'arm': 'arm'}


def texture(a, res='1k'):
    d = folder(a)
    if os.path.exists(d + '/ok'): return d
    os.makedirs(d, exist_ok=True)
    if a[0].isupper():
        zf = zipfile.ZipFile(io.BytesIO(get(f'https://ambientcg.com/get?file={a}_{res.upper()}-JPG.zip')))
        for n in zf.namelist():
            k = n.rsplit('_', 1)[-1].split('.')[0]
            if k in ACG and n.endswith('.jpg'):
                with open(f'{d}/{ACG[k]}.jpg', 'wb') as f: f.write(zf.read(n))
    else:
        f = json.loads(get(f'https://api.polyhaven.com/files/{a}'))
        keys = dict(PH)
        if 'Diffuse' not in f:
            alt = next((k for k in f if 'col' in k.lower() or 'diff' in k.lower()), None)
            if alt: keys[alt] = 'diff'
        if 'arm' in f:
            for k in ('Rough', 'AO', 'Metal'): keys.pop(k)
        for k, v in keys.items():
            if k in f and res in f[k]:
                fm = f[k][res]; e = 'jpg' if 'jpg' in fm else 'png'
                get(fm[e]['url'], f'{d}/{v}.jpg')
    open(d + '/ok', 'w').close()
    return d


def hdri(a, res='2k'):
    p = f'{SRC}/hdri/{a}_{res}.hdr'
    if not os.path.exists(p):
        f = json.loads(get(f'https://api.polyhaven.com/files/{a}'))
        get(f['hdri'][res]['hdr']['url'], p)
    return p


def model(a, res='1k'):
    d = f'{SRC}/model/{a}'
    if not os.path.exists(d + '/ok'):
        f = json.loads(get(f'https://api.polyhaven.com/files/{a}'))['gltf'][res]['gltf']
        get(f['url'], f'{d}/{a}.gltf')
        for k, v in f['include'].items(): get(v['url'], f'{d}/{k}')
        open(d + '/ok', 'w').close()
    return f'{d}/{a}.gltf'


def many(fn, items, n=10):
    def safe(a):
        try: return fn(a)
        except Exception as e: print('FAILED', a, e, flush=True)
    with ThreadPoolExecutor(n) as ex: return list(ex.map(safe, items))


if __name__ == '__main__':
    if len(sys.argv) > 1: SRC = sys.argv[1]
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from sources import SCANS, EXTRA, SKIES
    many(texture, sorted(set(SCANS.values()) | set(EXTRA)))
    many(hdri, sorted(set(SKIES.values())), 6)
    print('fetched')
