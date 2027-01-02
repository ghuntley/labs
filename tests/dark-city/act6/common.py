"""Shared by the scripts that make the assets of the opening.
Sources and work files live in $ACT6_SRC (/tmp/act6). `fetch.py` fills it."""
import os, sys, json, math, urllib.request
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '../tools'))
sys.dont_write_bytecode = True
from pack import Pack  # noqa: E402

OUT = os.path.normpath(os.path.join(HERE, '../../../games/dark-city/assets/act6'))
SRC = os.environ.get('ACT6_SRC', '/tmp/act6')
WORK = f'{SRC}/work'
os.makedirs(OUT, exist_ok=True); os.makedirs(WORK, exist_ok=True)

# Measurements shared with js/acts/act6/reel.js and watch.js. The dial has radius 1 and faces +Z.
SUB_Y, SUB_R = -0.50, 0.30
CASE, CROWN = 1.17, 0.30          # outer radius of the case; how far above three o'clock the crown sits
BACK, MID = -0.56, -0.17          # depth of the back of the case and of its middle
LID_OPEN = 1.72                   # radians the lid stands open
UNIT = 0.021                      # metres to one unit


def get(url, path):
    if os.path.exists(path) and os.path.getsize(path): return open(path, 'rb').read()
    d = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 dark-city-asset-build/1.0'}), timeout=300).read()
    os.makedirs(os.path.dirname(path), exist_ok=True)
    open(path + '.part', 'wb').write(d); os.replace(path + '.part', path)
    return d


def ss(a, b, x):
    t = np.clip((np.asarray(x) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def mix(a, b, t):
    t = np.asarray(t); a = np.asarray(a); b = np.asarray(b)
    if t.ndim == 2 and (a.ndim in (1, 3) or b.ndim in (1, 3)): t = t[..., None]
    elif t.ndim == 1 and a.ndim == 2: t = t[:, None]
    return a * (1 - t) + b * t


def norm(a, lo=.5, hi=99.5):
    l, h = np.percentile(a, [lo, hi]); return np.clip((a - l) / (h - l + 1e-9), 0, 1)


def rgb(h): return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)


def spectral(shape, beta=1.5, seed=0, fmin=1, fmax=1e9, stretch=None):
    """Tileable noise with a 1/f^beta spectrum, in 0..1."""
    shape = (shape, shape) if np.isscalar(shape) else tuple(shape)
    r = np.random.default_rng(seed)
    f = np.meshgrid(*[np.fft.fftfreq(s) * s for s in shape], indexing='ij')
    if stretch: f = [x * k for x, k in zip(f, stretch)]
    k = np.sqrt(sum(x ** 2 for x in f))
    amp = np.where((k >= fmin) & (k <= fmax), 1 / np.maximum(k, 1) ** beta, 0)
    ph = r.standard_normal(shape) + 1j * r.standard_normal(shape)
    return norm(np.real(np.fft.ifftn(amp * ph)).astype(np.float32))


def vnoise(shape, scale, seed=0, tile=True):
    """Smooth value noise in 0..1 with features about `scale` pixels across."""
    from scipy import ndimage as nd
    shape = (shape, shape) if np.isscalar(shape) else tuple(shape)
    sy, sx = (scale, scale) if np.isscalar(scale) else scale
    gh, gw = max(1, int(round(shape[0] / sy))), max(1, int(round(shape[1] / sx)))
    g = np.random.default_rng(seed).random((gh, gw)).astype(np.float32)
    z = nd.zoom(g, (shape[0] / gh, shape[1] / gw), order=3, mode='grid-wrap' if tile else 'reflect', grid_mode=True)
    return np.clip(z[:shape[0], :shape[1]], 0, 1)


def fbm(shape, scale, octaves=5, seed=0, gain=.5, tile=True):
    shape = (shape, shape) if np.isscalar(shape) else tuple(shape)
    out = np.zeros(shape, np.float32); amp = 1; tot = 0
    sy, sx = (scale, scale) if np.isscalar(scale) else scale
    for i in range(octaves):
        if min(sy, sx) < 1.5: break
        out += amp * vnoise(shape, (sy, sx), seed * 31 + i, tile); tot += amp; amp *= gain; sy /= 2; sx /= 2
    return np.clip((out / tot - .5) * 1.8 + .5, 0, 1)


def warp(a, dx, dy, mode='grid-wrap'):
    from scipy import ndimage as nd
    y, x = np.mgrid[0:a.shape[0], 0:a.shape[1]].astype(np.float32)
    return nd.map_coordinates(a, [y + dy, x + dx], order=1, mode=mode)


def normal_map(h, strength=1., tile=True):
    """OpenGL tangent-space normals from a height image whose rows run downward."""
    if tile: dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * .5; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * .5
    else: dy, dx = np.gradient(h)
    n = np.stack([-dx * strength, dy * strength, np.ones_like(h)], -1)
    return n / np.linalg.norm(n, axis=-1, keepdims=True) * .5 + .5


def blend_normals(a, b):
    """Lays detail normals b over a, both in 0..1."""
    a = a * 2 - 1; b = b * 2 - 1
    n = np.stack([a[..., 0] + b[..., 0], a[..., 1] + b[..., 1], a[..., 2] * b[..., 2]], -1)
    return n / np.linalg.norm(n, axis=-1, keepdims=True) * .5 + .5


def save(name, a, q=88, lossless=False):
    from PIL import Image
    if not isinstance(a, Image.Image):
        a = np.asarray(a)
        if a.dtype != np.uint8: a = (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)
        a = Image.fromarray(a)
    p = f'{OUT}/{name}.webp'
    a.save(p, 'WEBP', quality=q, method=6, lossless=lossless, exact=True)
    print(name, a.size, f'{os.path.getsize(p) / 1e3:.0f}K', flush=True)
    return a


def image(path, size=None, mode='RGB'):
    from PIL import Image
    im = Image.open(path).convert(mode)
    if size: im = im.resize((size, size) if np.isscalar(size) else size, Image.LANCZOS)
    return np.asarray(im, np.float32) / 255


def resize(a, shape):
    from PIL import Image
    if a.ndim == 3: return np.stack([resize(a[..., i], shape) for i in range(a.shape[2])], -1)
    return np.asarray(Image.fromarray(a.astype(np.float32), 'F').resize((shape[1], shape[0]), Image.BICUBIC))


def bleed(a, mask):
    """Fills texels outside `mask` from the nearest inside."""
    from scipy import ndimage as nd
    idx = nd.distance_transform_edt(~mask, return_distances=False, return_indices=True)
    return a[tuple(idx)]


# ---------------------------------------------------------------- meshes
def _delta(a):
    a = a.astype(np.int64); return (np.diff(a, axis=0, prepend=np.zeros((1, a.shape[1]), np.int64)) & 0xffff).T


class Meshes:
    """A bundle of meshes read by js/acts/act6/models.js."""
    def __init__(s, **meta): s.pk = Pack(**meta); s.list = {}; s.tris = 0

    def add(s, name, p, n, t, uv=None, c=None, ao=None, **meta):
        p = np.asarray(p, np.float64); n = np.asarray(n, np.float64); t = np.asarray(t, np.int64).reshape(-1, 3)
        # order vertices as first met, which packs better
        _, first = np.unique(t.ravel(), return_index=True); order = t.ravel()[np.sort(first)]
        remap = np.full(len(p), -1); remap[order] = np.arange(len(order)); t = remap[t]
        p, n = p[order], n[order]
        lo = p.min(0); sc = np.maximum(p.max(0) - lo, 1e-6) / 65535
        k = f'{len(s.list)}.'
        rec = dict(k=k, lo=[float(f'{x:.7g}') for x in lo], sc=[float(f'{x:.7g}') for x in sc], **meta)
        s.pk.add(k + 'p', _delta(np.round((p - lo) / sc)), 'u2')
        n = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
        s.pk.add(k + 'n', np.round(n * 127).T, 'i1')
        if uv is not None:
            uv = np.asarray(uv, np.float64)[order]; u0 = uv.min(0); us = np.maximum(uv.max(0) - u0, 1e-6) / 65535
            rec['u0'] = [float(f'{x:.7g}') for x in u0]; rec['us'] = [float(f'{x:.7g}') for x in us]
            s.pk.add(k + 'u', _delta(np.round((uv - u0) / us)), 'u2')
        if c is not None: s.pk.add(k + 'c', np.round(np.clip(np.asarray(c)[order], 0, 1) * 255).T, 'u1')
        if ao is not None: s.pk.add(k + 'a', np.round(np.clip(np.asarray(ao)[order], 0, 1) * 255), 'u1')
        idx = t.ravel()
        if len(p) < 65536: s.pk.add(k + 'i', np.diff(idx, prepend=0) & 0xffff, 'u2')
        else: s.pk.add(k + 'i', idx, 'u4')
        s.list[name] = rec; s.tris += len(t)

    def save(s, name):
        s.pk.meta['meshes'] = s.list; s.pk.save(f'{OUT}/{name}.bin'); print(f'  {len(s.list)} meshes, {s.tris} triangles')


# The front of the hotel, in metres from the middle of the lit window. Agrees with js/acts/act6/hotel.js.
HW, SW, WIN_R = 5.0, 0.9, 0.62
CORNICE, ROOF = -2.5, 17.5
UPPER = (-HW, CORNICE, HW, ROOF)            # the stretch each map covers: x0, y0, x1, y1
LOWER = (-HW, CORNICE - 21, HW, CORNICE - 1)
