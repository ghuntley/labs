"""Image helpers shared by the render and props texture builds. Arrays are float32 in 0..1, row 0 at the top."""
import os, math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage
import fetch

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
GAME = os.path.join(REPO, 'games', 'the-hangover')


def C(h):
    h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)


def load(p, S, mode='RGB'):
    im = Image.open(p).convert(mode)
    size = (S, S) if isinstance(S, int) else S
    if im.size != size: im = im.resize(size, Image.LANCZOS)
    return np.asarray(im, np.float32) / 255


def img(a): return Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))


def arr(im): return np.asarray(im, np.float32) / 255


def save(a, p, q=80, **kw):
    os.makedirs(os.path.dirname(p), exist_ok=True)
    im = a if isinstance(a, Image.Image) else img(a)
    im.save(p, 'WEBP', quality=q, method=5, **kw)
    return os.path.getsize(p)


def lum(a): return a @ np.array([.3, .59, .11], np.float32)


def resize(a, N):
    if a.shape[0] == N and a.shape[1] == N: return a
    return arr(img(a).resize((N, N), Image.LANCZOS))


def z(a): return (a - a.mean()) / max(float(a.std()), 1e-4)


def blur(a, s, mode='wrap'):
    if a.ndim == 3: s = (s, s, 0) if np.isscalar(s) else (*s, 0)
    return ndimage.gaussian_filter(a, s, mode=mode)


def span(h, lo=1, hi=99):
    a, b = np.percentile(h, [lo, hi]); return np.clip((h - a) / max(float(b - a), 1e-5), 0, 1)


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def mix(a, b, t):
    if np.ndim(t) == 2 and (np.ndim(a) in (1, 3) or np.ndim(b) in (1, 3)): t = t[..., None]
    return a + (b - a) * t


def grid(S, H=None):
    H = H or S
    y, x = np.mgrid[0:H, 0:S].astype(np.float32)
    return (x + .5) / S, (y + .5) / H


def noise(S, f, seed=0, octaves=4, fy=None, gain=.5):
    """Value noise that wraps on both axes, in 0..1."""
    r = np.random.default_rng(seed); out = np.zeros((S, S), np.float32); amp = 1; tot = 0
    for o in range(octaves):
        nx = max(1, min(S, int(f * 2 ** o))); ny = max(1, min(S, int((fy or f) * 2 ** o)))
        g = r.random((ny, nx)).astype(np.float32)
        cy = (np.arange(S) + .5) * ny / S; cx = (np.arange(S) + .5) * nx / S
        out += amp * ndimage.map_coordinates(g, np.meshgrid(cy, cx, indexing='ij'), order=3 if nx < S else 1, mode='grid-wrap')
        tot += amp; amp *= gain
    out /= tot
    return (out - out.min()) / max(float(out.max() - out.min()), 1e-6)


def even(a, sd=.18): return np.clip(.5 + z(a) * sd, 0, 1)


def normal_from(h, k=2.0, mode='wrap'):
    """OpenGL normal map (green up) from a height field. k scales the slope in pixels."""
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * .5 * k if mode == 'wrap' else np.gradient(h, axis=1) * k
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * .5 * k if mode == 'wrap' else np.gradient(h, axis=0) * k
    n = np.stack([-dx, dy, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n * .5 + .5


def blend_n(a, b, kb=1.0):
    n = (a[..., :2] * 2 - 1) + (b[..., :2] * 2 - 1) * kb
    n = np.clip(n, -.97, .97)
    zz = np.sqrt(np.maximum(1 - (n ** 2).sum(-1, keepdims=True), .05))
    o = np.concatenate([n, zz], -1); return o / np.linalg.norm(o, axis=-1, keepdims=True) * .5 + .5


def cavity(h, k=1.0):
    S = h.shape[0]
    c = (np.maximum(blur(h, S / 96) - h, 0) * 2.4 + np.maximum(blur(h, S / 24) - h, 0) * 1.3) * k
    return np.clip(1 - c, .3, 1)


def scan(a, S):
    """All maps of one scan as a dict: col, nor, rough, h, ao, metal, alpha."""
    d = fetch.texture(a); has = lambda k: os.path.exists(f'{d}/{k}.jpg')
    g = lambda k: load(f'{d}/{k}.jpg', S, 'L')
    o = {'col': load(f'{d}/diff.jpg', S) if has('diff') else np.full((S, S, 3), .5, np.float32)}
    o['nor'] = load(f'{d}/nor.jpg', S) if has('nor') else None
    if has('arm'):
        arm = load(f'{d}/arm.jpg', S); o['ao'], o['rough'], o['metal'] = arm[..., 0], arm[..., 1], arm[..., 2]
    else:
        o['rough'] = g('rough') if has('rough') else None
        o['ao'] = g('ao') if has('ao') else None
        o['metal'] = g('metal') if has('metal') else None
    o['h'] = g('disp') if has('disp') else None
    o['alpha'] = g('alpha') if has('alpha') else None
    if o['h'] is None: o['h'] = span(blur(lum(o['col']), S / 500))
    if o['rough'] is None: o['rough'] = np.full((S, S), .7, np.float32)
    if o['nor'] is None: o['nor'] = normal_from(o['h'], 4)
    return o


def grade(col, sat=1.0, gain=1.0, to=None, contrast=1.0):
    """Recolour in display space. `to` moves the mean colour onto a target."""
    L = lum(col)[..., None]
    col = L + (col - L) * sat
    m = col.reshape(-1, 3).mean(0)
    col = m + (col - m) * contrast
    if to is not None: col = col * (C(to) / np.maximum(m, .02)) if np.ndim(to) == 0 else col * (to / np.maximum(m, .02))
    return np.clip(col * gain, 0, 1)


def calibrate(rough, mean, spread, h):
    d = rough - rough.mean(); s = float(d.std())
    if s < spread: d = z(d) * .5 - z(h) * .7
    d = z(d) * max(spread, min(s, spread * 2.2))
    return np.clip(mean + d, .04, 1)


def strengthen(nor, least, most=.2):
    n = nor[..., :2] * 2 - 1; s = float(n.std())
    k = np.clip(s, least, most) / max(s, 1e-4); k = min(k, 6)
    n = np.clip(n * k, -.97, .97)
    zz = np.sqrt(np.maximum(1 - (n ** 2).sum(-1, keepdims=True), .05))
    o = np.concatenate([n, zz], -1); return o / np.linalg.norm(o, axis=-1, keepdims=True) * .5 + .5


def voronoi(S, n, seed=0, jitter=.9):
    """Wrapping cellular noise on an n x n lattice. Returns (f1, f2, id) in cell units."""
    r = np.random.default_rng(seed)
    pts = (r.random((n, n, 2)).astype(np.float32) - .5) * jitter + .5
    x, y = grid(S); x = x * n; y = y * n
    ix, iy = np.floor(x).astype(int), np.floor(y).astype(int)
    f1 = np.full((S, S), 9, np.float32); f2 = f1.copy(); idn = np.zeros((S, S), np.int32)
    for oy in (-1, 0, 1):
        for ox in (-1, 0, 1):
            cx, cy = ix + ox, iy + oy; wx, wy = cx % n, cy % n
            d = np.hypot(cx + pts[wy, wx, 0] - x, cy + pts[wy, wx, 1] - y)
            closer = d < f1
            f2 = np.where(closer, f1, np.minimum(f2, d)); idn = np.where(closer, wy * n + wx, idn); f1 = np.where(closer, d, f1)
    return f1, f2, idn


def tiles(S, nx, ny, bond=0.0, seed=0):
    """Grid of tiles. Returns (u, v) inside each tile in 0..1, edge distance in tile-height units, and a random id 0..1."""
    x, y = grid(S); Y = y * ny; row = np.floor(Y).astype(int)
    X = x * nx + (row % 2) * bond; col = np.floor(X).astype(int)
    u, v = X - col, Y - row
    r = np.random.default_rng(seed).random((ny, nx)).astype(np.float32)
    e = np.minimum(np.minimum(u, 1 - u) * ny / nx, np.minimum(v, 1 - v))
    return u, v, e, r[row % ny, col % nx]


def bleed(col, alpha):
    """Spreads colour under transparent texels so that filtering leaves no fringe."""
    m = alpha > .5
    if m.all() or not m.any(): return col
    idx = ndimage.distance_transform_edt(~m, return_distances=False, return_indices=True)
    return col[idx[0], idx[1]]


def sprites(a, S=1024, least=400):
    """Cuts the separate pieces out of an atlas scan. Returns RGBA arrays."""
    d = fetch.texture(a)
    im = Image.open(f'{d}/diff.jpg'); size = im.size
    col = load(f'{d}/diff.jpg', size); al = load(f'{d}/alpha.jpg', size, 'L')
    lab, n = ndimage.label(ndimage.binary_dilation(al > .4, iterations=3))
    out = []
    for i, sl in enumerate(ndimage.find_objects(lab)):
        m = (lab[sl] == i + 1)
        if m.sum() < least: continue
        out.append(np.dstack([col[sl], al[sl] * m]))
    return out


FONTS = {'sans': ['LiberationSans-Regular', 'DejaVuSans', 'Arial'], 'bold': ['LiberationSans-Bold', 'DejaVuSans-Bold', 'Arial Bold'],
         'serif': ['LiberationSerif-Regular', 'DejaVuSerif', 'Times New Roman'], 'serifb': ['LiberationSerif-Bold', 'DejaVuSerif-Bold', 'Times New Roman Bold'],
         'italic': ['LiberationSerif-BoldItalic', 'DejaVuSerif-BoldItalic', 'Times New Roman Bold Italic'], 'mono': ['LiberationMono-Regular', 'DejaVuSansMono', 'Courier New'],
         'heavy': ['LiberationSans-BoldItalic', 'DejaVuSans-BoldOblique', 'Arial Bold Italic']}
_fonts = {}


def font(kind, size):
    from PIL import ImageFont
    import glob
    if kind not in _fonts:
        _fonts[kind] = None
        for n in FONTS[kind]:
            hits = [h for root in ('/usr/share/fonts', '/Library/Fonts', '/System/Library/Fonts', 'C:/Windows/Fonts') for h in glob.glob(f'{root}/**/{n}.*', recursive=True)]
            if hits: _fonts[kind] = hits[0]; break
    return ImageFont.truetype(_fonts[kind], int(size)) if _fonts[kind] else ImageFont.load_default(int(size))


def text(d, xy, s, kind, size, fill, anchor='mm', fit=None, **kw):
    """Draws text, shrinking it to `fit` pixels wide if needed."""
    f = font(kind, size)
    if fit:
        w = d.textlength(s, font=f)
        if w > fit: f = font(kind, max(6, size * fit / w))
    d.text(xy, s, font=f, fill=fill, anchor=anchor, **kw)
