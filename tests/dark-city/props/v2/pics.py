"""Pictures laid on baked props. Draws on the tiles of ../art.py at a higher resolution and adds its own."""
import os, sys, pickle, importlib
import numpy as np
V2 = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [V2, os.path.dirname(V2)]
from paint import *
import paint
ART1 = importlib.import_module('art')
import native as nv

TILES = dict(ART1.TILES)
DIR = f'{nv.WORK}/art'; os.makedirs(DIR, exist_ok=True)


def tile(w, h, **kw):
    def deco(fn): TILES[fn.__name__] = (w, h, kw, fn); return fn
    return deco
def add(name, w, h, fn, **kw): TILES[name] = (w, h, kw, fn)
def fit(im, w, h, cx=.5, cy=.5): return ImageOps.fit(im, (int(w * paint.K), int(h * paint.K)), Image.LANCZOS, centering=(cx, cy))


def _more():
    if os.path.exists(f'{V2}/pics2.py') and 'pics2' not in sys.modules: importlib.import_module('pics2')


def render(name, k=2):
    _more()
    w, h, kw, fn = TILES[name]
    own = name not in ART1.TILES or ART1.TILES[name][3] is not fn
    stamp = int(os.path.getmtime(f'{V2}/pics2.py')) if own else 0
    f = f'{DIR}/{name}_{k}_{stamp}.pkl'
    if os.path.exists(f): return pickle.load(open(f, 'rb'))
    K0 = paint.K; paint.K = ART1.K = max(2, k * 2 if k < 3 else k)
    try:
        t = Tile(w, h, **{'seed': sum(map(ord, name)), **kw}); fn(t)
        sz = (int(w * k), int(h * k)); rs_ = lambda im: A(im.resize(sz, Image.LANCZOS))
        d = dict(c=rs_(t.im), **{c: rs_(v) for c, v in t.L.items()})
    finally: paint.K = ART1.K = K0
    if kw.get('alpha', 1) == 0:
        m = d['a'] > .3
        if m.any():
            idx = ndimage.distance_transform_edt(~m, return_distances=False, return_indices=True); d['c'] = d['c'][idx[0], idx[1]]
    pickle.dump(d, open(f + f'.{os.getpid()}', 'wb')); os.replace(f + f'.{os.getpid()}', f)
    return d
