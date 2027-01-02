# Resolves authoring materials into the surface records the runtime draws, and keeps the
# registry of unique (non-tiling) images: scanned props, signs, pictures, decals.
import os, json, re, io
import numpy as np
from common import *
import tex
from geo import Mat, MODES
MODES.setdefault('caustic', 23)   # x: strength of moving water light, y: its scale

IMG = f'{WORK}/img'
os.makedirs(IMG, exist_ok=True)

def safe(n): return re.sub(r'[^a-zA-Z0-9_]+', '_', n).strip('_').lower()

def bleed(c, o, thr=0.3):
    from scipy import ndimage
    m = o > thr
    if m.any() and not m.all():
        i = ndimage.distance_transform_edt(~m, return_distances=False, return_indices=True); return c[i[0], i[1]]
    return c

def image(name, c, n=None, r=0.6, m=0.0, o=None, h=None, d=0.0, tile=False, size=1.0, mode='std', q=82, src=None):
    """Register a unique image. c: sRGB HxWx3. n: xy -1..1 (GL). Sizes should be powers of two."""
    name = safe(name); c = np.asarray(c, np.float32); H, W = c.shape[:2]
    if is_layer(name): raise ValueError(f'picture {name} has the name of a tiling layer')
    full = lambda v: np.full((H, W), v, np.float32) if np.isscalar(v) else np.asarray(v, np.float32)
    flat = n is None and np.isscalar(r) and np.isscalar(m) and h is None
    M = dict(c=c, r=full(r), m=full(m), n=np.zeros((H, W, 2), np.float32) if n is None else np.asarray(n, np.float32))
    if o is not None: M['o'] = full(o); M['c'] = bleed(c, M['o'])
    if h is not None and d: M['h'] = full(h)
    import cv2
    sm = cv2.resize(srgb2lin(M['c']), (64, 64), interpolation=cv2.INTER_AREA)
    a = cv2.resize(M['o'], (64, 64), interpolation=cv2.INTER_AREA) if o is not None else np.ones((64, 64), np.float32)
    avg = (sm * a[..., None]).sum((0, 1)) / max(a.sum(), 1e-3)
    i = dict(size=size, avg=[round(float(x), 4) for x in avg], r=round(float(M['r'].mean()), 3), m=round(float(M['m'].mean()), 3), mmap=bool(M['m'].std() > 0.08),
             neutral=False, mode=mode, cut=o is not None, atlas=not tile, res=max(W, H), w=W, h=H, flat=flat, q=q)
    if 'h' in M: i['d'] = d
    if src: i['src'] = src
    np.savez(f'{IMG}/{name}.npz', **{k: v.astype(np.float16) for k, v in M.items()})
    np.save(f'{IMG}/{name}.npy', np.dstack([sm, a]).astype(np.float32))
    json.dump(i, open(f'{IMG}/{name}.json', 'w')); _ii[name] = i
    return name

_ii = {}
_reg = []
def is_layer(name):
    if name.startswith('ph:'): return tex.ensure(name)
    if name not in tex.L and not _reg:
        import gentex; gentex.register(tex.T); _reg.append(1)
    return name in tex.L
def has_image(name): return os.path.exists(f'{IMG}/{safe(name)}.json')
def is_image(name): return name in _ii or (not is_layer(name) and os.path.exists(f'{IMG}/{name}.json'))
def info(name):
    if name in _ii: return _ii[name]
    if not is_layer(name) and os.path.exists(f'{IMG}/{name}.json'):
        _ii[name] = json.load(open(f'{IMG}/{name}.json')); return _ii[name]
    return tex.info(name)
def small(name): return np.load(f'{IMG}/{name}.npy') if is_image(name) else tex.small(name)
def maps(name): return {k: v.astype(np.float32) for k, v in (np.load(f'{IMG}/{name}.npz') if is_image(name) else tex.layer(name)).items()}

def pic(name, c='#ffffff', **k):
    """Material showing a registered image once across 0..1 UVs."""
    k.setdefault('uv', 'keep'); return Mat(safe(name), c, **k)

UNLIT = {'emit', 'win', 'facade', 'screen', 'add', 'back', 'sky', 'flick', 'pulse'}
NOCAST = {'glass', 'decal', 'add', 'water', 'back', 'emit', 'flick', 'pulse', 'screen'}

def resolve(mat):
    """-> dict(t, c[3] linear multiplier, r, m, e, mode, x)"""
    i = info(mat.tex); mode = mat.mode or i.get('mode', 'std')
    if i.get('cut') and mode in ('std', 'cloth'): mode = 'cut'
    c = lin(mat.c)
    if i.get('neutral'): c = c / max(i['avg'][1], 0.05)
    r = i['r'] if mat.r is None else mat.r
    m = i['m'] if mat.m is None else mat.m
    atlas = bool(i.get('atlas'))
    dx, dy, dz = DEFAULTS.get(mode, (0.0, 0.5, 0.0))
    if mode in ('std', 'floor', 'grime') and atlas: dy = 0.0
    x, y, z = (float(d if v is None else v) for v, d in ((mat.x, dx), (mat.y, dy), (mat.z, dz)))
    return dict(t=mat.tex, c=[round(float(v), 4) for v in c], r=float(r), m=float(m), e=float(mat.e), mode=mode, x=x, y=y, z=z,
                rk=mat.r is None, mm=bool(i.get('mmap') and mat.m is None), cast=bool(mat.cast and mode not in NOCAST), tile=0 if (atlas or mat.uv == 'keep') else i['size'])
DEFAULTS = {'win': (1.0, 0.0, 0.0), 'facade': (0.4, 0.0, 0.0), 'decal': (1.0, 0.0, 0.0), 'glass': (0.25, 0.0, 0.0), 'leaf': (0.0, 0.0, 1.0), 'water': (0.2, 0.0, 0.0),
            'cloth': (0.0, 0.0, 0.0), 'back': (0, 0, 0), 'emit': (0, 0, 0), 'screen': (0, 0, 0), 'add': (0, 0, 0), 'flick': (0.3, 0, 0), 'pulse': (0.3, 0, 0), 'cut': (0, 0, 0), 'wet': (0, 0, 0), 'sand': (0, 0, 0), 'caustic': (0.6, 0.25, 0)}

def albedo(s):
    i = info(s['t']); return np.minimum(np.array(i['avg']) * np.array(s['c']), 0.95)

