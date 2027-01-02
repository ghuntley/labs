"""CC0 surface scans from Poly Haven, fetched once into a cache and used as the base of painted textures.
Every scan used here is credited in games/shrek/assets/swamp/CREDITS.md."""
import os, json, urllib.request
import numpy as np
from PIL import Image

CACHE = os.environ.get('SCANS', '/tmp/scan')
MAPS = {'diff': 'Diffuse', 'nor': 'nor_gl', 'rough': 'Rough', 'disp': 'Displacement', 'ao': 'AO'}


def _get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'swamp-texture-build'}), timeout=60).read()


def path(name, kind='diff', res='1k'):
    os.makedirs(CACHE, exist_ok=True)
    p = os.path.join(CACHE, f'{name}_{kind}_{res}.jpg')
    if not os.path.exists(p):
        files = json.loads(_get(f'https://api.polyhaven.com/files/{name}'))
        m = files[MAPS[kind]][res]; f = m.get('jpg') or m.get('png')
        open(p, 'wb').write(_get(f['url']))
    return p


def scan(name, kind='diff', n=512, tiles=1):
    """The scan as floats 0..1, repeated `tiles` times across an n x n square."""
    k = n // tiles
    im = Image.open(path(name, kind)).convert('RGB' if kind in ('diff', 'nor') else 'L').resize((k, k), Image.LANCZOS)
    a = np.asarray(im).astype(np.float32) / 255
    a = np.tile(a, (tiles, tiles, 1) if a.ndim == 3 else (tiles, tiles))
    return a if a.shape[0] == n else np.asarray(Image.fromarray((a * 255).astype(np.uint8)).resize((n, n))).astype(np.float32) / 255


def luma(a): return a[..., 0] * .3 + a[..., 1] * .59 + a[..., 2] * .11


def detail(a):
    """Brightness of a scan about 1."""
    l = luma(a) if a.ndim == 3 else a
    return l / max(1e-3, l.mean())
