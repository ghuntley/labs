# Paths and colour helpers for the ship pipeline. Adapted from tests/neuromancer/art/world/common.py.
import os, sys, json, hashlib
sys.dont_write_bytecode = True
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, '../../..'))
for p in (os.path.join(HERE, '../art'), os.path.join(HERE, '../core')):
    if p not in sys.path: sys.path.append(p)
if HERE in sys.path: sys.path.remove(HERE)
sys.path.insert(0, HERE)
OUT = os.path.join(os.environ.get('BS_OUT', os.path.join(REPO, 'games/blindsight/assets')), 'ship')
SRC = os.environ.get('BS_SRC', '/tmp/wit/src')
WORK = os.path.join(os.environ.get('BS_WORK', '/tmp/bs/work'), 'ship')
LIB = os.environ.get('SHIP_LIB', '/tmp/v2')
os.makedirs(WORK, exist_ok=True); os.makedirs(OUT, exist_ok=True)
def srgb2lin(c):
    c = np.asarray(c, np.float32); return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4).astype(np.float32)
def lin2srgb(c):
    c = np.clip(np.asarray(c, np.float32), 0, 1); return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055).astype(np.float32)
def hexc(c):
    """sRGB 0..1 triple from '#rrggbb' or a triple."""
    if isinstance(c, str):
        c = c.lstrip('#')
        if len(c) == 3: c = ''.join(ch * 2 for ch in c)
        return tuple(int(c[i:i + 2], 16) / 255 for i in (0, 2, 4))
    return tuple(float(x) for x in c[:3])
def lin(c, k=1.0): return srgb2lin(hexc(c)) * k
def kelvin(t):
    """Approximate blackbody colour in linear RGB, brightest channel 1."""
    t = t / 100
    r = 255 if t <= 66 else 329.698727446 * ((t - 60) ** -0.1332047592)
    g = 99.4708025861 * np.log(t) - 161.1195681661 if t <= 66 else 288.1221695283 * ((t - 60) ** -0.0755148492)
    b = 255 if t >= 66 else 0 if t <= 19 else 138.5177312231 * np.log(t - 10) - 305.0447927307
    c = srgb2lin(np.clip([r, g, b], 0, 255) / 255); c = c / c.max()
    return c + (1 - c) * 0.2   # eyes adapt to lamp light, so pull it a little toward white
def lightc(c):
    return kelvin(c) if isinstance(c, (int, float)) else lin(c)


def u8(a): return (np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)
def save_img(a, path, q=85, lossless=False, **kw):
    from PIL import Image
    os.makedirs(os.path.dirname(path), exist_ok=True)
    im = a if isinstance(a, Image.Image) else Image.fromarray(a if a.dtype == np.uint8 else u8(a))
    if path.endswith('.webp'):
        if lossless: im.save(path, lossless=True, quality=90, method=4, exact=True)
        else: im.save(path, quality=q, method=5, **kw)
    else: im.save(path)
    return os.path.getsize(path)
def load_img(path, mode='RGB', size=None):
    from PIL import Image
    Image.MAX_IMAGE_PIXELS = None
    im = Image.open(path).convert(mode)
    if size:
        s = (size, size) if isinstance(size, int) else size
        if im.size != s: im = im.resize(s, Image.LANCZOS)
    return np.asarray(im, np.float32) / 255


def rnd(seed):
    if isinstance(seed, str): seed = int(hashlib.md5(seed.encode()).hexdigest()[:8], 16)
    return np.random.default_rng(seed)


def r3(v, n=3): return [round(float(x), n) for x in v]
