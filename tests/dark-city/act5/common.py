"""Image helpers for the act 5 asset build."""
import os, sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from PIL import Image
from scipy import ndimage
from src import *


def font(name, size, weight=None):
    from PIL import ImageFont
    p = f'{SRC}/fonts/{os.path.basename(FONTS[name])}'
    get('https://raw.githubusercontent.com/google/fonts/main/' + FONTS[name], p)
    f = ImageFont.truetype(p, int(size))
    if weight:
        try: f.set_variation_by_axes([weight])
        except Exception: pass
    return f


def img(path, size=None, mode='RGB'):
    im = Image.open(path).convert(mode)
    if size:
        size = (size, size) if isinstance(size, int) else size
        if im.size != tuple(size): im = im.resize(size, Image.LANCZOS)
    return np.asarray(im, np.float32) / 255


def arr(im): return np.asarray(im, np.float32) / 255
def u8(a): return Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))


def save(a, name, q=80, **kw):
    p = os.path.join(OUT, name + '.webp'); os.makedirs(os.path.dirname(p), exist_ok=True)
    (a if isinstance(a, Image.Image) else u8(a)).save(p, 'WEBP', quality=q, method=5, **kw)
    return os.path.getsize(p)


def lum(a): return a @ np.array([.3, .59, .11], np.float32)
def C(h): return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255
def z(a): return (a - a.mean()) / max(float(a.std()), 1e-4)
def blur(a, s, mode='wrap'): return ndimage.gaussian_filter(a, s, mode=mode)
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def rs(a, n):
    n = (n, n) if isinstance(n, int) else n
    if (a.shape[1], a.shape[0]) == tuple(n): return a
    return arr(u8(a).resize(n, Image.LANCZOS))


def span(h, lo=1, hi=99):
    a, b = np.percentile(h, [lo, hi]); return np.clip((h - a) / max(b - a, 1e-4), 0, 1)


def mix(a, b, t):
    t = np.asarray(t, np.float32)
    if t.ndim == 2 and (np.ndim(a) in (1, 3) or np.ndim(b) in (1, 3)): t = t[..., None]
    return a * (1 - t) + b * t


def noise(S, f, seed=0, octaves=4, fy=None):
    """Value noise that wraps on both axes. S is a side or (h, w)."""
    H, W = (S, S) if isinstance(S, int) else S
    r = np.random.default_rng(seed); out = np.zeros((H, W), np.float32); amp = 1; tot = 0
    for o in range(octaves):
        nx = max(2, int(f * 2 ** o)); ny = max(2, int((fy or f) * 2 ** o))
        if nx > W or ny > H: break
        g = r.random((ny, nx)).astype(np.float32)
        cy = (np.arange(H) + .5) * ny / H; cx = (np.arange(W) + .5) * nx / W
        out += amp * ndimage.map_coordinates(g, np.meshgrid(cy, cx, indexing='ij'), order=3, mode='grid-wrap'); tot += amp; amp *= .5
    out /= tot; return ((out - out.min()) / (out.max() - out.min())).astype(np.float32)


def grid(S):
    H, W = (S, S) if isinstance(S, int) else S
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    return (xx + .5) / W, (yy + .5) / H


def normal_from(h, k=2.0, mode='wrap'):
    dx = ndimage.sobel(h, 1, mode=mode) * k / 8; dy = ndimage.sobel(h, 0, mode=mode) * k / 8
    n = np.stack([-dx, dy, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n * .5 + .5


def unit(n):
    l = np.linalg.norm(n, axis=-1, keepdims=True); n = n / np.maximum(l / .95, 1)
    zz = np.sqrt(np.maximum(1 - (n ** 2).sum(-1, keepdims=True), .05))
    return np.concatenate([n, zz], -1) * .5 + .5


def add_normals(a, b, k=1.0): return unit((a[..., :2] * 2 - 1) + (b[..., :2] * 2 - 1) * k)
