"""Helpers for painting the lead's textures."""
import os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, '..')]
import more

SRC = os.environ.get('TS_SRC', '/tmp/ts/src')
FONTS = {'plate': 'barlow/Barlow-SemiBold.ttf', 'narrow': 'barlowcondensed/BarlowCondensed-SemiBold.ttf', 'black': 'archivoblack/ArchivoBlack-Regular.ttf',
         'serif': 'oldstandardtt/OldStandard-Bold.ttf', 'serifr': 'oldstandardtt/OldStandard-Regular.ttf', 'type': 'specialelite/SpecialElite-Regular.ttf',
         'hand': 'coveredbyyourgrace/CoveredByYourGrace.ttf', 'sans': 'barlow/Barlow-Regular.ttf', 'bold': 'barlow/Barlow-Bold.ttf', 'italic': 'oldstandardtt/OldStandard-Italic.ttf'}


def font(k, sz):
    p = FONTS.get(k, k); return ImageFont.truetype(more.fetch(f'https://raw.githubusercontent.com/google/fonts/main/ofl/{p}', f'{SRC}/lead/{os.path.basename(p)}'), max(4, int(sz)))


def fit(d, xy, t, k, sz, fill, w=None, anchor='mm', **kw):
    f = font(k, sz)
    while w and d.textlength(t, font=f) > w and sz > 6: sz *= .95; f = font(k, sz)
    d.text(xy, t, font=f, fill=fill, anchor=anchor, **kw)


def C(h): return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255
def A(im): return np.asarray(im, np.float32) / 255
def I(a): return Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def fbm(h, w, f=4, seed=0, o=4):
    """Smooth noise in about 0..1, f cells across the shorter side."""
    r = np.random.default_rng(seed); out = np.zeros((h, w), np.float32); amp = 1; tot = 0; s = min(h, w)
    for i in range(o):
        n = f * 2 ** i; gh, gw = max(2, int(n * h / s) + 1), max(2, int(n * w / s) + 1)
        g = Image.fromarray(r.random((gh, gw)).astype(np.float32), 'F').resize((w, h), Image.BICUBIC)
        out += np.asarray(g) * amp; tot += amp; amp *= .5
    return out / tot


def grid(h, w):
    y, x = np.mgrid[0:h, 0:w].astype(np.float32); return (x + .5) / w, (y + .5) / h


def normals(h, k=2.):
    gy, gx = np.gradient(h.astype(np.float32)); n = np.dstack([-gx * k, gy * k, np.ones_like(h)])
    return n / np.linalg.norm(n, axis=-1, keepdims=True) * .5 + .5


class Sheet:
    """Collects painted cells into one atlas."""
    def __init__(s, atlas):
        s.a = atlas; W, H = atlas.W, atlas.H
        s.c = np.full((H, W, 3), .5, np.float32); s.n = np.dstack([np.full((H, W), .5), np.full((H, W), .5), np.ones((H, W))]).astype(np.float32)
        s.r = np.full((H, W), .6, np.float32); s.m = np.zeros((H, W), np.float32); s.o = np.ones((H, W), np.float32); s.h = np.full((H, W), .5, np.float32)

    def put(s, k, c, rough=.6, metal=0., h=None, bump=2., ao=1., pad=3):
        x, y, w, hh = s.a.box[k]
        if isinstance(c, Image.Image): c = A(c.convert('RGB').resize((w, hh), Image.LANCZOS))
        h = np.full((hh, w), .5, np.float32) if h is None else h
        for dst, v in ((s.c, c), (s.n, normals(h, bump)), (s.r, rough), (s.m, metal), (s.o, ao), (s.h, h)):
            v = np.broadcast_to(np.asarray(v, np.float32), (hh, w) + dst.shape[2:])
            e = ((pad, pad), (pad, pad)) + ((0, 0),) * (dst.ndim - 2)
            P = np.pad(v, e, mode='edge'); y0, x0 = max(0, y - pad), max(0, x - pad); y1, x1 = min(dst.shape[0], y + hh + pad), min(dst.shape[1], x + w + pad)
            dst[y0:y1, x0:x1] = P[y0 - y + pad:y1 - y + pad, x0 - x + pad:x1 - x + pad]

    def save(s, kind='scan', q=85, **o):
        more.surface('lead', s.a.name, s.c, tile=0, kind=kind, rough=s.r, normal=s.n, height=s.h, ao=s.o, metal=s.m, size=max(s.a.W, s.a.H), nsize=max(s.a.W, s.a.H), q=q, atlas=1, metalMap=1, **o)
