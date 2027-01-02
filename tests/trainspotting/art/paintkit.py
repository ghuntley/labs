"""Shared tools for painting textures, posters and decals: wrapping noise, scans, cells and type."""
import os, math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from scipy import ndimage
from scipy.spatial import cKDTree
from sources import PERIOD

SRC = os.environ.get('TS_SRC', '/tmp/ts/src')


def C(h):
    if not isinstance(h, str): return np.asarray(h, np.float32)
    return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255


def rgb(h, k=1.): return tuple(int(v) for v in np.clip(C(h) * 255 * k, 0, 255))
def lum(a): return a @ np.array([.3, .59, .11], np.float32)
def z(a): return (a - a.mean()) / max(float(a.std()), 1e-4)
def blur(a, s): return ndimage.gaussian_filter(a, s if a.ndim == 2 or isinstance(s, tuple) else (s, s, 0), mode='wrap')
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def mix(a, b, t):
    a, b = (C(a) if isinstance(a, str) else a), (C(b) if isinstance(b, str) else b)
    if isinstance(t, np.ndarray) and t.ndim == 2 and (np.ndim(a) in (1, 3) or np.ndim(b) in (1, 3)): t = t[..., None]
    return a * (1 - t) + b * t
def span(h, lo=1, hi=99):
    a, b = np.percentile(h, [lo, hi]); return np.clip((h - a) / max(b - a, 1e-4), 0, 1)
def fill(S, c): return np.ones((S, S, 3), np.float32) * C(c)
def im8(a): return Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))
def arr(im, S=None):
    if S is not None and im.size != ((S, S) if isinstance(S, int) else S): im = im.resize((S, S) if isinstance(S, int) else S, Image.LANCZOS)
    return np.asarray(im, np.float32) / 255
def save(a, p, q=78, **k): (a if isinstance(a, Image.Image) else im8(a)).save(p, 'WEBP', quality=q, method=5, **k)
def rs(a, N): return a if a.shape[0] == N else arr(im8(a), N)


def noise(S, f, seed=0, o=4, fy=None):
    """Fractal value noise in 0..1 that wraps on both axes."""
    r = np.random.default_rng(seed); out = np.zeros((S, S), np.float32); amp = 1; tot = 0
    for i in range(o):
        nx = max(2, min(S, int(f * 2 ** i))); ny = max(2, min(S, int((fy or f) * 2 ** i)))
        g = r.random((ny, nx)).astype(np.float32)
        cy = (np.arange(S) + .5) * ny / S; cx = (np.arange(S) + .5) * nx / S
        out += amp * ndimage.map_coordinates(g, np.meshgrid(cy, cx, indexing='ij'), order=3, mode='grid-wrap'); tot += amp; amp *= .5
    return span(out / tot, .2, 99.8)


def grain(S, seed=0, s=.8): return z(blur(np.random.default_rng(seed).random((S, S)).astype(np.float32), s))
def uv(S):
    y, x = (np.mgrid[0:S, 0:S].astype(np.float32) + .5) / S; return x, y


def cells(S, n, seed=0, warp=None):
    """Wrapping Voronoi: distance to the nearest point, to the second, and the index."""
    r = np.random.default_rng(seed); P = r.random((n, 2))
    x, y = uv(S)
    if warp is not None: x, y = (x + warp[0]) % 1, (y + warp[1]) % 1
    d, i = cKDTree(P, boxsize=1).query(np.stack([x.ravel() % 1, y.ravel() % 1], 1) * .999999, 2)
    return d[:, 0].reshape(S, S).astype(np.float32), d[:, 1].reshape(S, S).astype(np.float32), i[:, 0].reshape(S, S)


def normal_from(h, k=2.0):
    dx = ndimage.sobel(h, 1, mode='wrap') * k; dy = ndimage.sobel(h, 0, mode='wrap') * k
    n = np.stack([-dx, dy, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n * .5 + .5


def addn(a, b, k=1.):
    """Lays the detail of normal map b over a."""
    n = (a[..., :2] * 2 - 1) + (b[..., :2] * 2 - 1) * k
    n = np.clip(n, -.95, .95); zz = np.sqrt(np.maximum(1 - (n ** 2).sum(-1, keepdims=True), .05))
    o = np.concatenate([n, zz], -1); return o / np.linalg.norm(o, axis=-1, keepdims=True) * .5 + .5


def cavity(h):
    S = h.shape[0]; c = np.maximum(blur(h, S / 64) - h, 0) * 2.2 + np.maximum(blur(h, S / 16) - h, 0) * 1.2
    return np.clip(1 - c, .35, 1)


_scans = {}
class Scan:
    def __init__(s, k, S, rep=1):
        d = f'{SRC}/ph/{PERIOD.get(k, k)}'; t = S // rep
        L = lambda m: np.tile(arr(Image.open(f'{d}/{m}.jpg').convert('RGB'), t), (rep, rep, 1))
        s.col, s.nor, arm, h = L('diff'), L('nor'), L('arm'), L('disp')[..., 0]
        s.ao, s.rough, s.metal = arm[..., 0], arm[..., 1], arm[..., 2]
        s.h = span(h); s.L = lum(s.col)
    def det(s, k=10): return z(s.L - blur(s.L, s.L.shape[0] / k))
    def hdet(s, k=10): return z(s.h - blur(s.h, s.h.shape[0] / k))
def scan(k, S, rep=1):
    key = (k, S, rep)
    if key not in _scans: _scans[key] = Scan(k, S, rep)
    return _scans[key]


def warp(a, dx, dy):
    S = a.shape[0]; y, x = np.mgrid[0:S, 0:S].astype(np.float32)
    f = lambda c: ndimage.map_coordinates(c, [y + dy, x + dx], order=1, mode='grid-wrap')
    return f(a) if a.ndim == 2 else np.dstack([f(a[..., i]) for i in range(a.shape[2])])


_fonts = {}
def font(k, sz):
    key = (k, int(sz))
    if key not in _fonts: _fonts[key] = ImageFont.truetype(f'{SRC}/fonts/{k}.ttf', max(4, int(sz)))
    return _fonts[key]


def text(d, xy, t, k='anton', sz=60, fill='white', w=None, anchor='mm', **kw):
    """Draws text, shrunk to fit width w."""
    f = font(k, sz)
    if w:
        tw = d.textlength(t, font=f)
        if tw > w: f = font(k, sz * w / tw)
    d.text(xy, t, font=f, fill=fill, anchor=anchor, **kw)
    return f


class Tile:
    """A supersampled canvas whose drawing wraps at the edges."""
    def __init__(s, S, bg, k=2, mode='RGB'):
        s.S, s.k, s.N = S, k, S * k; s.im = Image.new(mode, (s.N, s.N), bg); s.d = ImageDraw.Draw(s.im)
    def each(s, x, y, r, fn):
        """Calls fn(X, Y) in canvas pixels for every wrapped copy of a motif at (x, y) in 0..1 reaching r."""
        N = s.N
        for ox in (-1, 0, 1):
            for oy in (-1, 0, 1):
                X, Y = (x + ox), (y + oy)
                if -r < X < 1 + r and -r < Y < 1 + r: fn(X * N, Y * N)
    def stamp(s, im, x, y):
        """Pastes an RGBA image centred at (x, y)."""
        w, h = im.size
        s.each(x, y, max(w, h) / s.N / 2 + .01, lambda X, Y: s.im.paste(im, (int(round(X - w / 2)), int(round(Y - h / 2))), im))
    def arr(s): return arr(s.im, s.S)


def courses(S, rows, seed=0, lens=(.2, .4), fixed=None, bond=.5):
    """A wrapping bond of blocks. rows: count or list of relative heights.
    Returns distance to the nearest joint (in tile units), block id, and position within the block (u, v)."""
    r = random.Random(seed)
    hs = np.array([1.] * rows if isinstance(rows, int) else rows, float); hs /= hs.sum(); ys = np.r_[0, np.cumsum(hs)]
    c = (np.arange(S) + .5) / S
    D = np.zeros((S, S), np.float32); I = np.zeros((S, S), np.int32); U = np.zeros((S, S), np.float32); V = np.zeros((S, S), np.float32)
    n = 0
    for j in range(len(hs)):
        if fixed: L = np.full(fixed, 1 / fixed); off = (j % 2) * bond / fixed
        else:
            L = []
            while sum(L) < 1 - lens[0] * .5: L.append(r.uniform(*lens))
            L = np.array(L) / sum(L); off = r.random()
        xs = np.r_[0, np.cumsum(L)]
        q = (c + off) % 1; i = np.clip(np.searchsorted(xs, q, 'right') - 1, 0, len(L) - 1)
        dl = q - xs[i]; dr = xs[i + 1] - q
        m = (c >= ys[j]) & (c < ys[j + 1]); yy = c[m]
        dt = yy - ys[j]; db = ys[j + 1] - yy
        D[m] = np.minimum(np.minimum(dl, dr)[None], np.minimum(dt, db)[:, None])
        I[m] = n + i[None]; U[m] = (dl / L[i])[None]; V[m] = (dt / hs[j])[:, None]; n += len(L)
    return D, I, U, V, n
