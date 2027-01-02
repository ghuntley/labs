"""Helpers shared by the texture and decal builders."""
import os, math
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '../../..'))
SRC = os.environ.get('SRC', '/tmp/src')
OUT = os.environ.get('OUT', os.path.join(ROOT, 'games/dark-city/assets/gfx'))
META = os.path.join(ROOT, 'games/dark-city/js/gfx/meta.js')


def srcdir(a): return f'{SRC}/acg/{a}' if a[0].isupper() else f'{SRC}/ph/{a}'


def has(a, k): return os.path.exists(f'{srcdir(a)}/{k}.jpg')


def load(a, k='diff', S=512):
    im = Image.open(f'{srcdir(a)}/{k}.jpg').convert('RGB')
    if im.size != (S, S): im = im.resize((S, S), Image.LANCZOS)
    return np.asarray(im, np.float32) / 255


def gray(a, k, S=512, default=None):
    if not has(a, k): return None if default is None else np.full((S, S), default, np.float32)
    return load(a, k, S)[..., 0]


def u8(a): return Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))


def save(a, p, q=80, **kw):
    os.makedirs(os.path.dirname(p), exist_ok=True); u8(a).save(p, 'WEBP', quality=q, method=5, **kw)


def lum(a): return a @ np.array([.3, .59, .11], np.float32)


def C(h): return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255


def rs(a, N):
    if a.shape[0] == N: return a
    return np.asarray(u8(a).resize((N, N), Image.LANCZOS), np.float32) / 255


def z(a): return (a - a.mean()) / max(float(a.std()), 1e-4)


def blur(a, s): return ndimage.gaussian_filter(a, s, mode='wrap')


def span(h, lo=1, hi=99):
    a, b = np.percentile(h, [lo, hi]); return np.clip((h - a) / max(b - a, 1e-4), 0, 1)


def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def mix(a, b, t):
    t = np.asarray(t, np.float32)
    if t.ndim == 2 and (np.ndim(a) in (1, 3) or np.ndim(b) in (1, 3)): t = t[..., None]
    return a * (1 - t) + b * t


def noise(S, f, seed=0, octaves=4, fy=None):
    """Value noise that wraps on both axes."""
    r = np.random.default_rng(seed); out = np.zeros((S, S), np.float32); amp = 1; tot = 0
    for o in range(octaves):
        nx = max(2, int(f * 2 ** o)); ny = max(2, int((fy or f) * 2 ** o))
        if nx > S: break
        g = r.random((ny, nx)).astype(np.float32)
        cy = (np.arange(S) + .5) * ny / S; cx = (np.arange(S) + .5) * nx / S
        out += amp * ndimage.map_coordinates(g, np.meshgrid(cy, cx, indexing='ij'), order=3, mode='grid-wrap'); tot += amp; amp *= .5
    out /= tot; return ((out - out.min()) / (out.max() - out.min())).astype(np.float32)


def grid(S):
    yy, xx = (np.mgrid[0:S, 0:S].astype(np.float32) + .5) / S
    return xx, yy


def normal_from(h, k=2.0, mode='wrap'):
    dx = ndimage.sobel(h, 1, mode=mode) * k; dy = ndimage.sobel(h, 0, mode=mode) * k
    n = np.stack([-dx, dy, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n * .5 + .5


def add_normals(a, b, k=1.0):
    n = (a[..., :2] * 2 - 1) + (b[..., :2] * 2 - 1) * k
    l = np.linalg.norm(n, axis=-1, keepdims=True); n = n / np.maximum(l / .95, 1)
    zz = np.sqrt(np.maximum(1 - (n ** 2).sum(-1, keepdims=True), .05))
    return np.concatenate([n, zz], -1) * .5 + .5


def cavity(h):
    S = h.shape[0]; c = np.maximum(blur(h, S / 64) - h, 0) * 2.2 + np.maximum(blur(h, S / 16) - h, 0) * 1.2
    return 1 - .65 * (1 - np.exp(-c / .65))


def tile(a, n): return np.tile(a, (n, n) + ((1,) if a.ndim == 3 else ()))


def cells(S, n, seed=0, jitter=.9):
    """Wrapping Worley cells: distance to nearest, to second nearest, and the id of the nearest."""
    r = np.random.default_rng(seed)
    pts = (np.stack(np.meshgrid(np.arange(n), np.arange(n), indexing='ij'), -1) + .5 + (r.random((n, n, 2)) - .5) * jitter) / n
    xx, yy = grid(S); ci = (yy * n).astype(int); cj = (xx * n).astype(int)
    d1 = np.full((S, S), 9, np.float32); d2 = d1.copy(); idn = np.zeros((S, S), np.int32)
    for di in (-1, 0, 1):
        for dj in (-1, 0, 1):
            i = (ci + di) % n; j = (cj + dj) % n
            dy = pts[i, j, 0] - yy; dx = pts[i, j, 1] - xx
            dy -= np.round(dy); dx -= np.round(dx)
            d = np.hypot(dx, dy).astype(np.float32) * n
            closer = d < d1
            d2 = np.where(closer, d1, np.minimum(d2, d)); idn = np.where(closer, i * n + j, idn); d1 = np.where(closer, d, d1)
    return d1, d2, idn


class Wrap:
    """A drawing surface whose strokes wrap around the edges."""
    def __init__(self, S, k=2, mode='L', bg=0):
        self.S, self.k, self.N = S, k, S * k
        self.im = Image.new(mode, (self.N, self.N), bg); self.d = ImageDraw.Draw(self.im)

    def _each(self, pts, fn):
        P = np.asarray(pts, np.float32) * self.k
        lo, hi = P.min(0), P.max(0)
        for ox in (-self.N, 0, self.N):
            for oy in (-self.N, 0, self.N):
                if hi[0] + ox < -20 or lo[0] + ox > self.N + 20 or hi[1] + oy < -20 or lo[1] + oy > self.N + 20: continue
                fn([tuple(p) for p in (P + (ox, oy))])

    def poly(self, pts, fill=255): self._each(pts, lambda p: self.d.polygon(p, fill=fill))
    def line(self, pts, fill=255, w=2): self._each(pts, lambda p: self.d.line(p, fill=fill, width=max(1, int(w * self.k)), joint='curve'))
    def disc(self, x, y, r, fill=255, ry=None):
        ry = ry or r
        self._each([(x - r, y - ry), (x + r, y + ry)], lambda p: self.d.ellipse([p[0], p[1]], fill=fill))
    def ring(self, x, y, r, fill=255, w=2):
        self._each([(x - r, y - r), (x + r, y + r)], lambda p: self.d.ellipse([p[0], p[1]], outline=fill, width=max(1, int(w * self.k))))
    def arr(self): return np.asarray(self.im.resize((self.S, self.S), Image.LANCZOS), np.float32) / 255


def leaf(x, y, a, L, W, bend=0., n=10, lobes=0):
    """Outline of a leaf or petal from (x, y) toward angle a."""
    t = np.linspace(0, 1, n * 2)
    ang = a + bend * t
    cx = x + np.concatenate([[0], np.cumsum(np.cos(ang[:-1]) * L / (len(t) - 1))]); cy = y + np.concatenate([[0], np.cumsum(np.sin(ang[:-1]) * L / (len(t) - 1))])
    w = W * np.sin(np.pi * t ** .8) ** .9
    if lobes: w = w * (1 - .35 * np.abs(np.sin(np.pi * t * lobes)))
    nx, ny = -np.sin(ang), np.cos(ang)
    left = np.stack([cx + nx * w, cy + ny * w], 1); right = np.stack([cx - nx * w, cy - ny * w], 1)
    return np.concatenate([left, right[::-1]])


def scroll(x, y, a, L, curl=5., n=40, grow=1.):
    """A stem that winds into a volute."""
    pts = [(x, y)]; s = L / n
    for i in range(n):
        t = i / n; a += curl / n * (.3 + 2.2 * t ** 2); st = s * (1 - .6 * t)
        x += math.cos(a) * st; y += math.sin(a) * st; pts.append((x, y))
    return np.array(pts)


def taper(w, pts, w0, w1, fill=255):
    n = len(pts)
    for i in range(n - 1):
        ww = w0 + (w1 - w0) * i / (n - 1)
        w.line([pts[i], pts[i + 1]], fill, ww); w.disc(pts[i][0], pts[i][1], ww / 2, fill)


def font(name, size):
    from sources import FONTS
    return ImageFont.truetype(f'{SRC}/fonts/{os.path.basename(FONTS[name])}', int(size))


def read_meta():
    import json
    return json.loads(open(META).read().split('=', 1)[1].rstrip().rstrip(';')) if os.path.exists(META) else {}


def write_meta(m):
    import json
    open(META, 'w').write('// Generated by tests/dark-city/gfx/build_*.py\nexport const META = ' + json.dumps(m, separators=(',', ':'), sort_keys=True) + ';\n')
