"""Paths, colour and image helpers shared by the build toolkit."""
import os, sys, json, hashlib, math
import numpy as np

sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
KIT = os.path.abspath(os.path.join(HERE, '../..'))
REPO = os.path.abspath(os.path.join(KIT, '../..'))
HOME = os.environ.get('KIT_HOME', '/tmp/kit')
SRC = os.environ.get('BUILD_SRC', f'{HOME}/src/build')        # downloaded sources
WORK = os.environ.get('BUILD_WORK', f'{HOME}/work/build')     # caches and intermediates
LIB = os.environ.get('BUILD_LIB', f'{HOME}/lib/build')        # unpacked prop library
NATIVE = f'{HOME}/native/build'
for d in (SRC, WORK, LIB, NATIVE):
    os.makedirs(d, exist_ok=True)


def srgb2lin(c):
    c = np.asarray(c, np.float32)
    return np.where(c <= 0.04045, c / 12.92, ((np.maximum(c, 0) + 0.055) / 1.055) ** 2.4).astype(np.float32)


def lin2srgb(c):
    c = np.clip(np.asarray(c, np.float32), 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055).astype(np.float32)


def hexc(c):
    """sRGB 0..1 triple from '#rrggbb' or a triple."""
    if isinstance(c, str):
        c = c.lstrip('#')
        if len(c) == 3: c = ''.join(ch * 2 for ch in c)
        return tuple(int(c[i:i + 2], 16) / 255 for i in (0, 2, 4))
    return tuple(float(x) for x in c[:3])


def lin(c, k=1.0):
    """Linear colour. Strings are sRGB hex; triples are taken as linear already."""
    return (srgb2lin(hexc(c)) if isinstance(c, str) else np.asarray(c[:3], np.float32)) * k


def kelvin(t):
    """Blackbody colour in linear RGB, brightest channel 1, eased toward white as adapted eyes see it."""
    t = t / 100
    r = 255 if t <= 66 else 329.698727446 * ((t - 60) ** -0.1332047592)
    g = 99.4708025861 * math.log(t) - 161.1195681661 if t <= 66 else 288.1221695283 * ((t - 60) ** -0.0755148492)
    b = 255 if t >= 66 else 0 if t <= 19 else 138.5177312231 * math.log(t - 10) - 305.0447927307
    c = srgb2lin(np.clip([r, g, b], 0, 255) / 255); c = c / c.max()
    return c + (1 - c) * 0.18


def lightc(c):
    return kelvin(c) if isinstance(c, (int, float)) else lin(c)


def u8(a): return (np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)


def save_img(a, path, q=85, lossless=False, **kw):
    from PIL import Image
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    im = a if isinstance(a, Image.Image) else Image.fromarray(a if a.dtype == np.uint8 else u8(a))
    if path.endswith('.webp'):
        if lossless: im.save(path, lossless=True, quality=80, method=4, exact=True)
        else: im.save(path, quality=q, method=4, **kw)
    elif path.endswith('.jpg'): im.save(path, quality=q)
    else: im.save(path)
    return os.path.getsize(path)


def load_img(path, mode='RGB', size=None):
    import io
    from PIL import Image
    Image.MAX_IMAGE_PIXELS = None
    im = Image.open(io.BytesIO(path) if isinstance(path, (bytes, bytearray)) else path)
    if im.mode in ('I;16', 'I'):
        a = np.asarray(im, np.float32) / 65535
        im = Image.fromarray(u8(a))
    im = im.convert(mode)
    if size:
        s = (size, size) if isinstance(size, int) else tuple(size)
        if im.size != s: im = im.resize(s, Image.LANCZOS)
    return np.asarray(im, np.float32) / 255


def seed_of(s):
    return s if isinstance(s, (int, np.integer)) else int(hashlib.md5(str(s).encode()).hexdigest()[:8], 16)


def rnd(seed): return np.random.default_rng(seed_of(seed))


def r3(v, n=4): return [round(float(x), n) for x in v]


def jdump(o, path=None, indent=None):
    def d(x):
        if hasattr(x, 'tolist'): return x.tolist()
        if isinstance(x, (set, tuple)): return list(x)
        return float(x)
    s = json.dumps(o, default=d, indent=indent, separators=None if indent else (',', ':'))
    if path:
        os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
        open(path, 'w').write(s)
    return s


def jclean(o): return json.loads(jdump(o))
