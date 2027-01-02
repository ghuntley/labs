"""Helpers shared by the texture builders."""
import os, sys, math
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from scipy import ndimage
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sources import SCANS

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.environ.get('PROPS_SRC', '/tmp/dcprops')
GAME = os.path.normpath(os.path.join(HERE, '../../../games/dark-city'))
OUT = f'{GAME}/assets/props'
os.makedirs(OUT, exist_ok=True)


def C(h): return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255
def T(h, k=1.): return tuple(int(min(255, max(0, int(h[i:i + 2], 16) * k))) for i in (1, 3, 5))
def A(im): return np.asarray(im, np.float32) / 255
def I(a): return Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))
def lum(a): return a[..., :3] @ np.array([.3, .59, .11], np.float32)
def z(a): return (a - a.mean()) / max(float(a.std()), 1e-4)
def blur(a, s, mode='wrap'): return ndimage.gaussian_filter(a, s, mode=mode)
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def mix(a, b, t): return a + (b - a) * t


def span(h, lo=1, hi=99):
    a, b = np.percentile(h, [lo, hi]); return np.clip((h - a) / max(b - a, 1e-4), 0, 1).astype(np.float32)


def save(a, name, q=82, **k):
    im = a if isinstance(a, Image.Image) else I(a)
    im.save(f'{OUT}/{name}', 'WEBP', quality=q, method=6, **k)
    print(name, im.size, f'{os.path.getsize(f"{OUT}/{name}") / 1e3:.0f}K', flush=True)


def rs(a, w, h=None):
    h = h or w
    if a.shape[0] == h and a.shape[1] == w: return a
    if a.ndim == 3: return np.stack([rs(a[..., i], w, h) for i in range(a.shape[2])], -1)
    return np.asarray(Image.fromarray(a.astype(np.float32), 'F').resize((w, h), Image.LANCZOS if w < a.shape[1] else Image.BICUBIC), np.float32)


def noise(S, f, seed=0, o=4, fy=None, H=None):
    """Tileable value noise in 0..1."""
    H = H or S; r = np.random.default_rng(seed); out = np.zeros((H, S), np.float32); amp = 1; tot = 0
    for i in range(o):
        nx = max(1, int(f * 2 ** i)); ny = max(1, int((fy or f) * 2 ** i))
        g = r.random((ny, nx)).astype(np.float32)
        cy = (np.arange(H) + .5) * ny / H; cx = (np.arange(S) + .5) * nx / S
        out += amp * ndimage.map_coordinates(g, np.meshgrid(cy, cx, indexing='ij'), order=3, mode='grid-wrap'); tot += amp; amp *= .5
    out /= tot; return ((out - out.min()) / (out.max() - out.min())).astype(np.float32)


def normal_from(h, k=2.0, mode='wrap'):
    """OpenGL normal xy in -1..1 from a height field (rows run down)."""
    dx = ndimage.sobel(h, 1, mode=mode) * k / 8; dy = ndimage.sobel(h, 0, mode=mode) * k / 8
    n = np.stack([-dx, dy, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n[..., :2]


def strength(n, s):
    """Scales normal xy so that its spread is s."""
    return np.clip(n * (s / max(float(n.std()), 1e-5)), -.95, .95)


def cavity(h, mode='wrap'):
    S = h.shape[0]; c = np.maximum(blur(h, S / 64, mode) - h, 0) * 2.2 + np.maximum(blur(h, S / 16, mode) - h, 0) * 1.2
    return np.clip(1 - c, .3, 1)


def scan(k, m='diff', S=512, rot=0, crop=None):
    d = f'{SRC}/ph/{SCANS[k]}'
    p = f'{d}/{m}.jpg'
    if not os.path.exists(p):
        if m == 'disp': return lum(scan(k, 'diff', S, rot, crop))
        return np.full((S, S, 3), .6, np.float32)
    im = Image.open(p).convert('RGB')
    if crop: w, h = im.size; im = im.crop((int(crop[0] * w), int(crop[1] * h), int(crop[2] * w), int(crop[3] * h)))
    a = A(im.resize((S, S), Image.LANCZOS))
    if m in ('disp',): a = a[..., 0]
    if rot:
        a = np.rot90(a, rot).copy()
        if m == 'nor':
            x, y = a[..., 0] * 2 - 1, a[..., 1] * 2 - 1
            for _ in range(rot % 4): x, y = -y, x
            a = np.dstack([x * .5 + .5, y * .5 + .5, a[..., 2]])
    return a


def art(k, box=(0, 0, 1, 1)):
    im = Image.open(f'{SRC}/art/{k}.jpg').convert('RGB'); w, h = im.size
    return im.crop((int(box[0] * w), int(box[1] * h), int(box[2] * w), int(box[3] * h)))


_fonts = {}
def font(k, sz):
    key = (k, int(sz))
    if key not in _fonts:
        f = ImageFont.truetype(f'{SRC}/fonts/{k}.ttf', int(sz))
        if k in ('sans', 'hand'):
            try: f.set_variation_by_axes([600])
            except Exception: pass
        _fonts[key] = f
    return _fonts[key]


def tileable(a, m=.15):
    """Hides the seams of a crop by cross-fading with a half-shifted copy."""
    S = a.shape[0]; t = np.abs(np.linspace(-1, 1, S)); w = 1 - ss(1 - m * 2, 1, t)
    W = (w[:, None] * w[None, :]).astype(np.float32)
    if a.ndim == 3: W = W[..., None]
    return a * W + np.roll(a, (S // 2, S // 2), (0, 1)) * (1 - W)
