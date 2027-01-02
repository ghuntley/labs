"""Shared helpers for the texture builders."""
import os, sys, json
import numpy as np
from PIL import Image
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.abspath(os.path.join(HERE, '../../../../games/shrek-2'))
OUT = os.path.join(GAME, 'assets/potion')
VIEW = os.path.join(GAME, 'acts/potion/view')
os.makedirs(OUT + '/tex', exist_ok=True)


def load(p, n=1024, mode='RGB'):
    im = Image.open(p).convert(mode)
    if n and im.size != (n, n): im = im.resize((n, n) if isinstance(n, int) else n, Image.LANCZOS)
    return np.asarray(im, np.float32) / 255


def img(a): return Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))


def save(a, name, q=78, size=None, lossless=False):
    im = a if isinstance(a, Image.Image) else img(a)
    if size: im = im.resize((size, size) if isinstance(size, int) else size, Image.LANCZOS)
    p = f'{OUT}/{name}.webp'; os.makedirs(os.path.dirname(p), exist_ok=True)
    im.save(p, quality=q, method=6, lossless=lossless, exact=True)
    return os.path.getsize(p)


def hexc(h):
    h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)


def lum(c): return c[..., 0] * 0.3 + c[..., 1] * 0.59 + c[..., 2] * 0.11


def fbm(n, base=4, oct=5, seed=0, aniso=(1, 1)):
    rng = np.random.default_rng(seed); out = np.zeros((n, n), np.float32); amp = 1
    for o in range(oct):
        fy, fx = max(1, int(base * aniso[0]) * 2 ** o), max(1, int(base * aniso[1]) * 2 ** o)
        if max(fy, fx) > n: break
        g = rng.random((fy, fx)).astype(np.float32)
        yy, xx = np.meshgrid(np.arange(n) * fy / n, np.arange(n) * fx / n, indexing='ij')
        out += ndimage.map_coordinates(g, [yy, xx], order=3, mode='grid-wrap') * amp; amp *= 0.5
    return (out - out.min()) / (out.max() - out.min() + 1e-9)


def blur(a, s): return ndimage.gaussian_filter(a, s, mode='wrap')


def normal_from(h, k=4.0):
    """OpenGL tangent normal xy in 0..1 from a height field (image rows run down)."""
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    l = np.sqrt(dx * dx + dy * dy + 1)
    return np.stack([0.5 - 0.5 * dx / l, 0.5 + 0.5 * dy / l], -1)


def norm01(h, lo=1, hi=99):
    a, b = np.percentile(h, [lo, hi]); return np.clip((h - a) / (b - a + 1e-6), 0, 1)


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
