"""CC0 scans from Poly Haven (https://polyhaven.com, CC0 1.0), fetched once into a cache and reused by the
texture and model generators. Every id used here is listed in assets/awakening/CREDITS.md."""
import os, json, urllib.request
from concurrent.futures import ThreadPoolExecutor

CACHE = os.environ.get('AWK_SCANS', '/tmp/awk-scans'); os.makedirs(CACHE, exist_ok=True)


def fetch(url, path):
    if os.path.exists(path) and os.path.getsize(path): return path
    os.makedirs(os.path.dirname(path), exist_ok=True)
    for k in range(4):
        try:
            b = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'labs-matrix-build/1.0'}), timeout=180).read(); break
        except Exception:
            if k == 3: raise
    open(path + '.part', 'wb').write(b); os.replace(path + '.part', path); return path


def files(i): return json.load(open(fetch(f'https://api.polyhaven.com/files/{i}', f'{CACHE}/{i}.json')))


def tex(i, res='1k', size=None, rot=0):
    """{c, n, h, r, ao, m} of a scanned surface as float arrays in 0..1. n is OpenGL tangent space in -1..1."""
    import numpy as np
    from PIL import Image
    f = files(i); out = {}
    pick = lambda *ks: next((f[k][res] for k in ks if k in f and res in f[k]), None)
    def load(m, mode):
        if not m: return None
        u = (m.get('jpg') or m.get('png'))['url']; im = Image.open(fetch(u, f'{CACHE}/{i}/{os.path.basename(u)}')).convert(mode)
        if rot: im = im.rotate(rot, expand=True)
        if size: im = im.resize(size if isinstance(size, tuple) else (size, size), Image.LANCZOS)
        return np.asarray(im, np.float32) / 255
    out['c'] = load(pick('Diffuse', 'diff', 'col_1', 'col_01', 'Color'), 'RGB')
    n = load(pick('nor_gl'), 'RGB') * 2 - 1
    for _ in range((rot // 90) % 4): n = np.dstack([-n[..., 1], n[..., 0], n[..., 2]])
    out['n'] = n; out['h'] = load(pick('Displacement', 'disp'), 'L')
    arm = load(pick('arm'), 'RGB')
    if arm is not None: out['ao'], out['r'], out['m'] = arm[..., 0], arm[..., 1], arm[..., 2]
    else:
        out['r'] = load(pick('Rough', 'rough'), 'L'); out['ao'] = load(pick('AO', 'ao'), 'L'); out['m'] = load(pick('Metal', 'metal'), 'L')
    return out


def model(i, res='1k'):
    """Path of the glTF of a scanned model."""
    g = files(i)['gltf'][res]['gltf']; d = f'{CACHE}/{i}'
    jobs = [(g['url'], f'{d}/{os.path.basename(g["url"])}')] + [(v['url'], f'{d}/{k}') for k, v in g['include'].items()]
    with ThreadPoolExecutor(6) as ex: list(ex.map(lambda j: fetch(*j), jobs))
    return jobs[0][1]


if __name__ == '__main__':
    import sys
    with ThreadPoolExecutor(6) as ex: list(ex.map(lambda i: tex(i) if 'Diffuse' in files(i) else model(i), sys.argv[1:]))
