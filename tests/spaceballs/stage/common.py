# Paths, colour helpers and the asset container shared by the stage pipeline.
# The pipeline is adapted from tests/neuromancer/art/world.
import os, sys, json, struct, zlib, io, hashlib
for p in os.environ.get('SB_PYLIB', '/tmp/v2/bpy').split(':'):
    if p and os.path.isdir(p) and p not in sys.path and 'blender' in sys.executable: sys.path.append(p)
sys.dont_write_bytecode = True
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, '../../..'))
GAME = os.path.join(REPO, 'games/spaceballs')
ASSETS = os.path.join(GAME, 'assets')
OUT = os.path.join(ASSETS, 'stage')
SRC = os.environ.get('SB_SRC', '/tmp/src')      # downloaded sources
WORK = os.environ.get('SB_WORK', '/tmp/w')      # intermediates
LIB = os.environ.get('SB_LIB', '/tmp/v2')       # native helpers from setup.sh
os.makedirs(WORK, exist_ok=True)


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


class Pack:
    def __init__(self): self.buf = bytearray()
    def add(self, a):
        a = np.ascontiguousarray(a)
        while len(self.buf) % 4: self.buf.append(0)
        o = len(self.buf); self.buf += a.tobytes()
        return [o, int(a.size)]
    def save(self, path, meta):
        h = json.dumps(meta, separators=(',', ':'), default=lambda o: o.tolist() if hasattr(o, 'tolist') else float(o)).encode()
        while len(h) % 4: h += b' '
        data = b'SBS1' + struct.pack('<I', len(h)) + h + bytes(self.buf)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        open(path, 'wb').write(zlib.compress(data, 9))
        return os.path.getsize(path)


def delta16(a):
    """Planar delta coding of an (n, k) int array into uint16."""
    a = np.asarray(a).astype(np.int64).reshape(len(a), -1)
    d = np.diff(a, axis=0, prepend=np.zeros((1, a.shape[1]), np.int64))
    return (d.T & 0xffff).astype(np.uint16).ravel()
def planar8(a):
    a = np.asarray(a).reshape(len(a), -1); return np.ascontiguousarray(a.T).ravel()
def delta8(a):
    a = np.asarray(a).astype(np.int64).reshape(len(a), -1)
    d = np.diff(a, axis=0, prepend=np.zeros((1, a.shape[1]), np.int64))
    return (d.T & 0xff).astype(np.uint8).ravel()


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


def enc_hdr(x):
    """Irradiance -> 0..1. Decodes as (2^(14e)-1)/256."""
    return np.clip(np.log2(1 + np.maximum(x, 0) * 256) / 14, 0, 1)
def delta32(a):
    """(n,k) ints -> zigzag varint-free planar bytes of 32-bit deltas."""
    a = np.asarray(a).astype(np.int64).reshape(len(a), -1)
    d = np.diff(a, axis=0, prepend=np.zeros((1, a.shape[1]), np.int64))
    z = ((d << 1) ^ (d >> 63)).astype(np.uint32)
    return np.ascontiguousarray(z.T.copy().view(np.uint8).reshape(a.shape[1], len(a), 4).transpose(0, 2, 1)).ravel()
def r3(v, n=3): return [round(float(x), n) for x in v]
