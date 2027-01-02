"""Shared paths, image helpers and packing for the offline nature tools."""
import os, sys, json, math
import numpy as np
import cv2
from PIL import Image
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
KIT = os.path.abspath(os.path.join(HERE, '..', '..'))
if os.path.dirname(HERE) not in sys.path:
    sys.path.insert(0, os.path.dirname(HERE))
import kitpack  # noqa: E402

HOME = os.environ.get('KIT_HOME', '/tmp/kit')
SRC = os.environ.get('NATURE_SRC', os.path.join(HOME, 'src', 'nature'))
WORK = os.environ.get('NATURE_WORK', os.path.join(HOME, 'work', 'nature'))
OUT = os.environ.get('NATURE_OUT', os.path.join(HOME, 'lib', 'nature'))
for _d in (SRC, WORK, OUT):
    os.makedirs(_d, exist_ok=True)


def out_path(rel, root=None):
    p = os.path.join(root or OUT, rel)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    return p


def srgb_to_lin(c):
    c = np.asarray(c, np.float32)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4).astype(np.float32)


def lin_to_srgb(c):
    c = np.clip(np.asarray(c, np.float32), 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055).astype(np.float32)


def lum(c):
    return c[..., 0] * 0.2126 + c[..., 1] * 0.7152 + c[..., 2] * 0.0722


def load(path, size=None, gray=False):
    """Image as float32 0..1, RGB(A) or single channel. Handles 16-bit PNGs."""
    a = cv2.imread(path, cv2.IMREAD_UNCHANGED)
    if a is None:
        a = np.asarray(Image.open(path))
        a = a.astype(np.float32) / (65535 if a.dtype == np.uint16 else 255)
    else:
        a = a.astype(np.float32) / (65535 if a.dtype == np.uint16 else 255 if a.dtype == np.uint8 else 1)
        if a.ndim == 3:
            a = a[..., [2, 1, 0, 3]] if a.shape[2] == 4 else a[..., ::-1]
    if gray and a.ndim == 3:
        a = a[..., 0]
    if not gray and a.ndim == 2:
        a = np.repeat(a[..., None], 3, -1)
    if size is not None:
        a = resize(a, size)
    return np.ascontiguousarray(a, np.float32)


def resize(a, size):
    w, h = (size, size) if isinstance(size, int) else size
    if a.shape[1] == w and a.shape[0] == h:
        return a
    interp = cv2.INTER_AREA if w < a.shape[1] else cv2.INTER_CUBIC
    if a.ndim == 3 and a.shape[2] > 4:
        return np.dstack([cv2.resize(np.ascontiguousarray(a[..., i:i + 4]), (w, h), interpolation=interp) for i in range(0, a.shape[2], 4)])
    return cv2.resize(a, (w, h), interpolation=interp)


def save(path, a, q=88, lossless=False):
    """Saves float 0..1 (already encoded) as webp/png/jpg."""
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    if a.dtype != np.uint8:
        a = (np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)
    im = Image.fromarray(a)
    if path.endswith('.webp'):
        im.save(path, quality=q, method=5, lossless=lossless, exact=True, alpha_quality=90)
    elif path.endswith('.jpg'):
        im.convert('RGB').save(path, quality=q)
    else:
        im.save(path)
    return os.path.getsize(path)


def dilate(rgb, mask):
    """Fills pixels outside mask with the nearest colour inside, softened, so mips have no fringes."""
    m = mask > 0.5
    if not m.any() or m.all():
        return rgb
    _, (iy, ix) = ndimage.distance_transform_edt(~m, return_indices=True)
    f = rgb[iy, ix]
    blur = cv2.GaussianBlur(f, (0, 0), 6)
    d = ndimage.distance_transform_edt(~m)
    k = np.clip((d - 2) / 12, 0, 1)
    if rgb.ndim == 3:
        k = k[..., None]
    return np.where(m[..., None] if rgb.ndim == 3 else m, rgb, f * (1 - k) + blur * k).astype(np.float32)


def norm(v):
    v = np.asarray(v, np.float64)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def blur_wrap(a, s):
    if a.ndim == 3:
        return np.stack([ndimage.gaussian_filter(a[..., i], s, mode='wrap') for i in range(a.shape[2])], -1)
    return ndimage.gaussian_filter(a, s, mode='wrap')


def tile_noise(n, cells, seed=0, octaves=4, gain=0.5):
    """Tileable fractal value noise in 0..1."""
    r = np.random.default_rng(seed)
    acc = np.zeros((n, n), np.float32); amp = 1; tot = 0
    for o in range(octaves):
        c = max(1, int(cells * 2 ** o))
        g = r.random((c, c)).astype(np.float32)
        z = ndimage.zoom(np.pad(g, 3, mode='wrap'), n / c, order=3, mode='grid-wrap', grid_mode=True)
        off = int(round(3 * n / c))
        acc += z[off:off + n, off:off + n] * amp; tot += amp; amp *= gain
    acc /= tot
    return (acc - acc.min()) / max(1e-6, acc.max() - acc.min())


def normal_from_height(h, strength=1.0, wrap=True):
    """Tangent-space normal (OpenGL, +y up in the image) from a height map."""
    mode = 'wrap' if wrap else 'nearest'
    dx = ndimage.sobel(h, 1, mode=mode) / 8 * strength
    dy = ndimage.sobel(h, 0, mode=mode) / 8 * strength
    n = np.stack([-dx, dy, np.ones_like(h)], -1)
    return (n / np.linalg.norm(n, axis=-1, keepdims=True)).astype(np.float32)


def read_meta(path):
    return kitpack.load(path)[0]
