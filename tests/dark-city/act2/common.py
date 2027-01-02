"""Shared helpers for baking act2 textures."""
import os, sys, io, gzip, json, struct, urllib.request
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as nd

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.abspath(os.path.join(HERE, '../../../games/dark-city/assets/act2'))
SRC = os.environ.get('DC_SRC', '/tmp/src')
os.makedirs(OUT, exist_ok=True)


def save(name, a, q=85, lossless=False):
    a = np.asarray(a)
    if a.dtype != np.uint8: a = (np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)
    im = Image.fromarray(a)
    p = os.path.join(OUT, name)
    im.save(p, 'WEBP', quality=q, method=6, lossless=lossless, exact=True)
    print(name, im.size, f'{os.path.getsize(p) / 1e3:.0f}K')
    return im


def pack(name, views, **meta):
    T = {'f4': 'f32', 'i2': 'i16', 'u2': 'u16', 'u1': 'u8', 'i1': 'i8', 'u4': 'u32'}
    v, blobs, off = {}, [], 0
    for k, a in views.items():
        a = np.ascontiguousarray(a); b = a.astype(a.dtype.newbyteorder('<')).tobytes()
        v[k] = [T[a.dtype.str[1:]], off, a.size]; pad = (-len(b)) % 4; blobs.append(b + b'\0' * pad); off += len(b) + pad
    h = json.dumps({**meta, 'views': v}, separators=(',', ':')).encode(); h += b' ' * ((-len(h)) % 4)
    p = os.path.join(OUT, name)
    open(p, 'wb').write(gzip.compress(b'DCY1' + struct.pack('<I', len(h)) + h + b''.join(blobs), 9, mtime=0))
    print(name, f'{os.path.getsize(p) / 1e3:.0f}K')


def noise(shape, scale, seed=0, tile=False):
    """Smooth value noise in 0..1 with features about `scale` pixels across."""
    r = np.random.default_rng(seed); h, w = shape
    sy, sx = (scale, scale) if np.isscalar(scale) else scale
    gh, gw = max(1, int(round(h / sy))), max(1, int(round(w / sx)))
    g = r.random((gh, gw))
    if tile:
        g2 = np.pad(g, 2, mode='wrap')
        z = nd.zoom(g2, (h / gh, w / gw), order=3, mode='grid-wrap', grid_mode=True)
        oy, ox = int(round(2 * h / gh)), int(round(2 * w / gw))
        return np.clip(z[oy:oy + h, ox:ox + w], 0, 1)
    return np.clip(nd.zoom(g, (h / gh, w / gw), order=3, mode='reflect', grid_mode=True)[:h, :w], 0, 1)


def fbm(shape, scale, oct=5, seed=0, gain=0.5, tile=False):
    out = np.zeros(shape); amp = 1; tot = 0
    for i in range(oct):
        s = scale / 2 ** i if np.isscalar(scale) else (scale[0] / 2 ** i, scale[1] / 2 ** i)
        if (s if np.isscalar(s) else min(s)) < 1.5: break
        out += amp * noise(shape, s, seed * 31 + i, tile); tot += amp; amp *= gain
    out /= tot
    return np.clip((out - 0.5) * 1.8 + 0.5, 0, 1)


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def mix(a, b, t):
    t = np.asarray(t)
    if t.ndim == 2: t = t[..., None]
    return np.asarray(a) * (1 - t) + np.asarray(b) * t


def normal_map(h, strength=1.0, tile=False):
    """Tangent-space normals (OpenGL) from a height image whose rows run downward."""
    mode = 'wrap' if tile else 'nearest'
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 0.5 * strength if tile else nd.sobel(h, 1, mode=mode) / 8 * strength
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 0.5 * strength if tile else nd.sobel(h, 0, mode=mode) / 8 * strength
    n = np.stack([-dx, dy, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n * 0.5 + 0.5


def canvas(shape, ss_=2):
    im = Image.new('L', (shape[1] * ss_, shape[0] * ss_), 0); return im, ImageDraw.Draw(im)


def arr(im, shape=None):
    if shape and im.size != (shape[1], shape[0]): im = im.resize((shape[1], shape[0]), Image.LANCZOS)
    return np.asarray(im).astype(np.float64) / 255


def srgb(c):
    c = np.clip(c, 0, 1); return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def get(url, path):
    if os.path.exists(path) and os.path.getsize(path): return open(path, 'rb').read()
    d = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 dark-city-asset-build/1.0'}), timeout=200).read()
    os.makedirs(os.path.dirname(path), exist_ok=True); open(path, 'wb').write(d); return d
