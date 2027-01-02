"""Shared paths and helpers for the art build. Sources are cached in $HS_SRC."""
import json, os, tempfile, time
from urllib import request
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.normpath(os.path.join(HERE, '../../../games/hammers-slammers'))
OUT = os.path.join(GAME, 'assets')
SRC = os.environ.get('HS_SRC', os.path.join(tempfile.gettempdir(), 'hammers-src'))


def get(url, path=None):
    if path and os.path.exists(path): return path
    for i in range(5):
        try:
            d = request.urlopen(request.Request(url, headers={'User-Agent': 'Mozilla/5.0 asset-fetch'}), timeout=120).read(); break
        except Exception:
            if i == 4: raise
            time.sleep(2 + i * 3)
    if not path: return d
    os.makedirs(os.path.dirname(path), exist_ok=True)
    open(path, 'wb').write(d)
    return path


def ph(asset): return json.load(open(get(f'https://api.polyhaven.com/files/{asset}', f'{SRC}/{asset}/files.json')))


def ph_tex(a):
    f = ph(a); out = {}
    diff = next((k for k in ('Diffuse', 'diff', 'col_1', 'col1', 'Color') if k in f), None) or next(k for k in f if 'diff' in k.lower())
    for key, k in (('a', diff), ('n', 'nor_gl'), ('arm', 'arm'), ('d', 'Displacement')):
        if k in f: out[key] = get(f[k]['1k']['jpg']['url'], f'{SRC}/{a}/{key}.jpg')
    return out


def ph_hdri(a, res='2k'): return get(ph(a)['hdri'][res]['hdr']['url'], f'{SRC}/{a}/{res}.hdr')


def ph_model(a):
    g = ph(a)['gltf']['1k']['gltf']; root = f'{SRC}/{a}'
    for rel, inc in g.get('include', {}).items(): get(inc['url'], f'{root}/{rel}')
    return get(g['url'], f'{root}/{a}.gltf')


def save(a, name, q=80, size=None, **kw):
    im = a if isinstance(a, Image.Image) else Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))
    if size: im = im.resize(size, Image.LANCZOS)
    p = os.path.join(OUT, name); os.makedirs(os.path.dirname(p), exist_ok=True)
    im.save(p, 'WEBP', quality=q, method=6, **kw)
    return p


def rd(p, n, mode='RGB'): return np.asarray(Image.open(p).convert(mode).resize((n, n), Image.LANCZOS), np.float32) / 255
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def lin(c): return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def C(h): h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)
