"""Tileable procedural texture helpers (numpy + Pillow)."""
import os, numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.abspath(os.path.join(HERE, '../../../../games/the-matrix/assets/finale/tex'))
os.makedirs(OUT, exist_ok=True)


def rng(seed): return np.random.default_rng(seed)


def noise(n, cells, seed=0, m=None):
    """Tileable value noise in 0..1. cells may be (cy, cx)."""
    m = m or n; cy, cx = (cells, cells) if np.isscalar(cells) else cells
    g = rng(seed).random((cy, cx)).astype(np.float32)
    y = np.arange(n) * cy / n; x = np.arange(m) * cx / m
    return ndimage.map_coordinates(g, np.meshgrid(y, x, indexing='ij'), order=3, mode='grid-wrap').astype(np.float32)


def fbm(n, cells=4, octaves=5, seed=0, gain=0.5, m=None):
    cy, cx = (cells, cells) if np.isscalar(cells) else cells
    acc = 0; amp = 1; tot = 0
    for o in range(octaves):
        if cy > n or cx > (m or n): break
        acc = acc + amp * noise(n, (cy, cx), seed + o * 101, m); tot += amp; amp *= gain; cy *= 2; cx *= 2
    a = acc / tot; return ((a - a.min()) / (a.max() - a.min() + 1e-9)).astype(np.float32)


def blur(a, s): return ndimage.gaussian_filter(a, s, mode='wrap')


def sstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def hexc(h): h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)


def mix(a, b, t):
    t = np.asarray(t, np.float32)
    if t.ndim == 2: t = t[..., None]
    return a + (b - a) * t


def normal_map(h, k=2.0):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    n = np.dstack([-dx, dy, np.ones_like(h)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
    return n * 0.5 + 0.5


def img(a):
    a = np.clip(np.asarray(a) * 255 + 0.5, 0, 255).astype(np.uint8)
    return Image.fromarray(a)


def arr(im): return np.asarray(im).astype(np.float32) / 255


def save(name, a, q=80, size=None):
    im = a if isinstance(a, Image.Image) else img(a)
    if size and im.size[0] != size: im = im.resize((size, round(im.size[1] * size / im.size[0])), Image.LANCZOS)
    p = os.path.join(OUT, name + '.webp'); im.save(p, 'WEBP', quality=q, method=6)
    print(f'{name}.webp {im.size} {os.path.getsize(p) // 1024} KiB')


def pbr(name, col, h, rough, metal, ao=None, k=2.0, q=78, nsize=None, osize=None):
    """Write <name>_c, <name>_n and <name>_o (R ao, G rough, B metal)."""
    save(name + '_c', col, q)
    save(name + '_n', normal_map(h, k), q, nsize)
    if ao is None: ao = np.ones_like(h)
    save(name + '_o', np.dstack([ao, np.broadcast_to(rough, h.shape), np.broadcast_to(metal, h.shape)]), q, osize or nsize)


FONTS = {
    'sans': '/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf',
    'bold': '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',
    'serif': '/usr/share/fonts/truetype/liberation/LiberationSerif-Regular.ttf',
    'serifb': '/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf',
    'serifi': '/usr/share/fonts/truetype/liberation/LiberationSerif-BoldItalic.ttf',
    'mono': '/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf',
    'heavy': '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
    'slab': '/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf',
    'cjk': '/usr/share/fonts/truetype/wqy/wqy-microhei.ttc',
}


def font(kind, px):
    p = FONTS.get(kind, kind)
    if not os.path.exists(p): p = FONTS['bold']
    return ImageFont.truetype(p, int(px))
