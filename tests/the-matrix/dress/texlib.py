"""Shared helpers for the dress texture builders: CC0 downloads, noise, drawing, packing.

    pip install --target /tmp/py numpy scipy pillow
    PYTHONPATH=/tmp/py python3 tests/the-matrix/dress/build_decals.py

Downloads are cached in $MX_DRESS_CACHE (default /tmp/mx-dress-cache) and never committed.
Images are float arrays (h, w[, c]) with row 0 at the top.
"""
import io, json, os, time, zipfile, urllib.request, glob, math, functools
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, '../../..'))
GAME = os.path.join(REPO, 'games/the-matrix')
OUT = os.path.join(GAME, 'assets/dress')
CACHE = os.environ.get('MX_DRESS_CACHE', '/tmp/mx-dress-cache')
os.makedirs(CACHE, exist_ok=True)
os.makedirs(OUT, exist_ok=True)
USED = {}  # source id -> description, for CREDITS.md


def fetch(url, name):
    p = os.path.join(CACHE, name)
    if os.path.exists(p) and os.path.getsize(p) > 0:
        return p
    os.makedirs(os.path.dirname(p), exist_ok=True)
    for i in range(5):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (labs texture build)'})
            data = urllib.request.urlopen(req, timeout=120).read()
            with open(p + '.part', 'wb') as f:
                f.write(data)
            os.replace(p + '.part', p)
            return p
        except Exception:
            if i == 4:
                raise
            time.sleep(2 + 3 * i)


def arr(im, mode=None):
    if im.mode in ('I;16', 'I', 'I;16B'):
        im = Image.fromarray((np.asarray(im).astype(np.float32) / 257).astype(np.uint8))
    if mode:
        im = im.convert(mode)
    return np.asarray(im).astype(np.float32) / 255.0


@functools.lru_cache(maxsize=None)
def acg(sid):
    """ambientCG asset -> dict c, n (GL -1..1), r, ao, m, h, a."""
    USED['acg:' + sid] = (sid, 'ambientCG', f'https://ambientcg.com/view?id={sid}')
    z = zipfile.ZipFile(fetch(f'https://ambientcg.com/get?file={sid}_1K-JPG.zip', f'acg/{sid}.zip'))
    names = z.namelist()

    def get(suffix, mode):
        for n in names:
            if n.endswith(f'_{suffix}.jpg') or n.endswith(f'_{suffix}.png'):
                return arr(Image.open(io.BytesIO(z.read(n))), mode)
        return None
    o = dict(c=get('Color', 'RGB'), n=get('NormalGL', 'RGB'), r=get('Roughness', 'L'), ao=get('AmbientOcclusion', 'L'),
             m=get('Metalness', 'L'), h=get('Displacement', 'L'), a=get('Opacity', 'L'))
    if o['n'] is not None:
        o['n'] = o['n'] * 2 - 1
    return o


@functools.lru_cache(maxsize=None)
def ph(sid):
    info = json.load(open(fetch(f'https://api.polyhaven.com/info/{sid}', f'ph/{sid}/info.json')))
    USED['ph:' + sid] = (info['name'], 'Poly Haven', f'https://polyhaven.com/a/{sid}')
    files = json.load(open(fetch(f'https://api.polyhaven.com/files/{sid}', f'ph/{sid}/files.json')))

    def get(keys, mode):
        for k in keys:
            if k in files and '1k' in files[k]:
                f = files[k]['1k']
                ext = 'jpg' if 'jpg' in f else 'png'
                return arr(Image.open(fetch(f[ext]['url'], f'ph/{sid}/{k}.{ext}')), mode)
        return None
    diff = [k for k in files if k.lower().startswith(('diff', 'col'))]
    o = dict(c=get(['Diffuse'] + diff, 'RGB'), n=get(['nor_gl'], 'RGB'), h=get(['Displacement'], 'L'), a=None, m=None, ao=None, r=None)
    arm = get(['arm'], 'RGB')
    if arm is not None:
        o['ao'], o['r'] = arm[..., 0], arm[..., 1]
        if arm[..., 2].max() > 0.05:
            o['m'] = arm[..., 2]
    else:
        o['r'], o['ao'], o['m'] = get(['Rough', 'rough'], 'L'), get(['AO'], 'L'), get(['Metal'], 'L')
    if o['n'] is not None:
        o['n'] = o['n'] * 2 - 1
    return o


@functools.lru_cache(maxsize=None)
def _manifest():
    t = open(os.path.join(GAME, 'gfx/texmanifest.js')).read()
    out = {}
    for line in t.splitlines():
        line = line.strip().rstrip(',')
        if ': {' in line:
            k, v = line.split(': ', 1)
            out[k.strip('"\'')] = json.loads(v)
    return out


@functools.lru_cache(maxsize=None)
def lib(key):
    """A texture set of the shared gfx library (CC0 scans and procedural surfaces)."""
    USED['lib:' + key] = (key, 'gfx', '')
    man = _manifest()[key]
    base = os.path.join(GAME, 'assets/gfx/tex', key)
    o = dict(c=None, n=None, r=None, ao=None, m=None, h=None, a=None, size=man['size'])
    if 'c' in man['maps']:
        o['c'] = arr(Image.open(base + '_c.webp'), 'RGB')
    if 'n' in man['maps']:
        n = arr(Image.open(base + '_n.webp'), 'RGB')
        xy = (n[..., :2] * 2 - 1) * man.get('nk', 1)
        z = np.sqrt(np.maximum(1 - (xy ** 2).sum(-1), 0.05))
        o['n'] = np.dstack([xy, z]); o['h'] = n[..., 2]
    if 'o' in man['maps']:
        m = arr(Image.open(base + '_o.webp'), 'RGB')
        o['ao'], o['r'], o['m'] = m[..., 0], m[..., 1], m[..., 2]
    return o


def src(s):
    k, i = s.split(':')
    return {'acg': acg, 'ph': ph, 'lib': lib}[k](i)


# ------------------------------------------------------------------ colour
def to_lin(c):
    c = np.maximum(np.asarray(c, np.float32), 0)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def to_srgb(c):
    c = np.clip(np.asarray(c, np.float32), 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def hexc(h):
    if not isinstance(h, str):
        return np.asarray(h, np.float32)
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)


def rgb8(h, a=None):
    t = tuple(int(v * 255 + 0.5) for v in hexc(h))
    return t if a is None else t + (int(a * 255),)


def luma(c):
    return c[..., 0] * 0.2126 + c[..., 1] * 0.7152 + c[..., 2] * 0.0722


def mix(a, b, t):
    a, b, t = np.asarray(a, np.float32), np.asarray(b, np.float32), np.asarray(t, np.float32)
    if t.ndim == 2 and (a.ndim in (1, 3) or b.ndim in (1, 3)):
        t = t[..., None]
    return a + (b - a) * t


def desat(c, k):
    y = luma(c)[..., None]
    return y + (c - y) * (1 - k)


def recolor(c, target, keep=0.0, contrast=1.0):
    """Set the mean colour of an sRGB image, keeping its detail."""
    l = to_lin(c); y = luma(l)[..., None]
    m = l.mean((0, 1), keepdims=True); ym = max(float(luma(m).mean()), 1e-4)
    t = to_lin(hexc(target))
    rel = (y / ym) ** contrast
    out = t * rel
    if keep:
        out = out * (1 - keep) + t * (l / np.maximum(m, 1e-4)) * keep
    return to_srgb(out)


def solid(h, w, col):
    return np.ones((h, w, 3), np.float32) * hexc(col)


# ------------------------------------------------------------------ noise
def sstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def norm01(a, lo=1, hi=99):
    p0, p1 = np.percentile(a, [lo, hi])
    return np.clip((a - p0) / max(p1 - p0, 1e-6), 0, 1).astype(np.float32)


def fbm(h, w=None, seed=0, base=4, octaves=6, gain=0.5, aniso=(1, 1)):
    """Tileable fractal noise. `base` counts cycles across the shorter side... scaled by w."""
    w = w or h
    rng = np.random.default_rng(seed)
    F = np.fft.rfft2(rng.standard_normal((h, w)).astype(np.float32))
    s = max(h, w)
    fy = np.fft.fftfreq(h)[:, None] * s * aniso[1]
    fx = np.fft.rfftfreq(w)[None, :] * s * aniso[0]
    f = np.sqrt(fx * fx + fy * fy)
    beta = -np.log2(gain)
    amp = np.where(f < base * 0.7, 0, (np.maximum(f, 1e-3) / base) ** (-beta - 1.0)) * (f <= base * 2 ** octaves)
    return norm01(np.fft.irfft2(F * amp, s=(h, w)).real)


def noise1(n, cells, seed=0):
    rng = np.random.default_rng(seed)
    g = rng.random(cells + 3)
    x = np.linspace(0, cells, n)
    return ndimage.map_coordinates(g, [x + 1], order=3, mode='nearest').astype(np.float32)


def worley(n, cells, seed=0, jitter=1.0):
    from scipy.spatial import cKDTree
    rng = np.random.default_rng(seed)
    gy, gx = np.mgrid[0:cells, 0:cells]
    pts = (np.stack([gy, gx], -1).reshape(-1, 2) + 0.5 + (rng.random((cells * cells, 2)) - 0.5) * jitter) % cells
    tree = cKDTree(pts, boxsize=cells)
    q = (np.stack(np.mgrid[0:n, 0:n], -1).reshape(-1, 2) + 0.5) / n * cells
    d, i = tree.query(q, k=2)
    return d[:, 0].reshape(n, n).astype(np.float32), d[:, 1].reshape(n, n).astype(np.float32), i[:, 0].reshape(n, n)


def blur(a, s, wrap=False):
    if s <= 0:
        return a
    sig = (s, s, 0) if a.ndim == 3 else s
    return ndimage.gaussian_filter(a, sig, mode='wrap' if wrap else 'nearest')


def warp(a, dx, dy, wrap=False):
    h, w = a.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    co = [yy + dy, xx + dx]
    mode = 'grid-wrap' if wrap else 'nearest'
    if a.ndim == 3:
        return np.stack([ndimage.map_coordinates(a[..., i], co, order=1, mode=mode) for i in range(a.shape[2])], -1)
    return ndimage.map_coordinates(a, co, order=1, mode=mode)


def grid(h, w=None):
    """x, y in 0..1."""
    w = w or h
    return np.meshgrid((np.arange(w, dtype=np.float32) + 0.5) / w, (np.arange(h, dtype=np.float32) + 0.5) / h)


def cgrid(h, w=None):
    """x, y in -1..1, y down."""
    x, y = grid(h, w)
    return x * 2 - 1, y * 2 - 1


def edge(h, w=None, m=0.08):
    """Fade to 0 at the borders."""
    x, y = grid(h, w)
    return sstep(0, m, np.minimum(np.minimum(x, 1 - x), np.minimum(y, 1 - y)))


def radial(h, w=None):
    x, y = cgrid(h, w)
    return np.sqrt(x * x + y * y)


def resize(a, h, w=None):
    w = w or h
    if a is None:
        return None
    if a.shape[0] == h and a.shape[1] == w:
        return a
    if a.ndim == 2:
        return np.asarray(Image.fromarray(a.astype(np.float32), 'F').resize((w, h), Image.LANCZOS if h < a.shape[0] else Image.BICUBIC), np.float32)
    return np.stack([resize(a[..., i], h, w) for i in range(a.shape[2])], -1)


def tile(a, h, w, scale=1.0, off=(0, 0)):
    """Sample a tileable image over an h x w area; `scale` repeats per max(h, w)."""
    n = max(16, int(round(max(h, w) / scale)))
    t = resize(a, n, n)
    yy = (np.arange(h) + off[1]) % n; xx = (np.arange(w) + off[0]) % n
    return t[yy][:, xx]


def nrm(h, k=1.0, wrap=False):
    """GL normal (y up) from a height field."""
    if wrap:
        dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 0.5; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 0.5
    else:
        dy, dx = np.gradient(h)
    n = np.dstack([-dx * k, dy * k, np.ones_like(h)])
    return n / np.linalg.norm(n, axis=-1, keepdims=True)


def nblend(a, b):
    n = np.dstack([a[..., 0] + b[..., 0], a[..., 1] + b[..., 1], a[..., 2] * b[..., 2]])
    return n / np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-5)


def nscale(n, k):
    n = n.copy(); n[..., :2] *= k; n[..., 2] = np.maximum(n[..., 2], 0.1)
    return n / np.linalg.norm(n, axis=-1, keepdims=True)


def flatn(h, w):
    n = np.zeros((h, w, 3), np.float32); n[..., 2] = 1; return n


def cavity(h, s=4, k=2.0, wrap=False):
    return np.clip(1 - np.maximum(blur(h, s, wrap) - h, 0) * k - np.maximum(blur(h, s * 4, wrap) - h, 0) * k * 0.5, 0, 1)


def dilate(c, a, thr=0.02):
    """Spread colour into empty pixels so filtering leaves no fringes."""
    m = a > thr
    if m.all() or not m.any():
        return c
    idx = ndimage.distance_transform_edt(~m, return_distances=False, return_indices=True)
    out = c[idx[0], idx[1]]
    soft = blur(out, 3)
    return np.where(m[..., None] if c.ndim == 3 else m, c, soft)


def islands(a, min_px=400, thr=0.3, grow=3):
    """Bounding boxes (y0, x0, y1, x1) of separate shapes in a mask, largest first."""
    lab, n = ndimage.label(ndimage.binary_dilation(a > thr, iterations=grow) if grow else a > thr)
    out = []
    for i, sl in enumerate(ndimage.find_objects(lab)):
        area = (lab[sl] == i + 1).sum()
        if area >= min_px:
            out.append((area, (sl[0].start, sl[1].start, sl[0].stop, sl[1].stop), lab[sl] == i + 1))
    out.sort(key=lambda t: -t[0])
    return [(b, m) for _, b, m in out]


def bbox(a, thr=0.03, pad=2):
    ys, xs = np.where(a > thr)
    h, w = a.shape
    return max(0, ys.min() - pad), max(0, xs.min() - pad), min(h, ys.max() + pad + 1), min(w, xs.max() + pad + 1)


# ------------------------------------------------------------------ drawing
FONTS = {
    'sans': 'LiberationSans-Regular.ttf', 'bold': 'LiberationSans-Bold.ttf', 'italic': 'LiberationSans-BoldItalic.ttf',
    'serif': 'LiberationSerif-Regular.ttf', 'serifb': 'LiberationSerif-Bold.ttf', 'serifi': 'LiberationSerif-BoldItalic.ttf',
    'mono': 'LiberationMono-Regular.ttf', 'monob': 'LiberationMono-Bold.ttf', 'heavy': 'DejaVuSans-Bold.ttf',
    'slab': 'DejaVuSerif-Bold.ttf', 'round': 'DejaVuSans.ttf',
}


@functools.lru_cache(maxsize=None)
def font(kind, px):
    f = FONTS.get(kind, kind)
    hits = glob.glob(f'/usr/share/fonts/**/{f}', recursive=True) + glob.glob(os.path.join(CACHE, 'fonts', f))
    return ImageFont.truetype(hits[0], max(6, int(px))) if hits else ImageFont.load_default(max(6, int(px)))


class Canvas:
    """Supersampled drawing surface. Coordinates are in output pixels."""

    def __init__(self, w, h, bg=None, ss=2):
        self.w, self.h, self.ss = w, h, ss
        self.mode = 'L' if bg is None else 'RGB'
        self.im = Image.new(self.mode, (w * ss, h * ss), 0 if bg is None else rgb8(bg))
        self.d = ImageDraw.Draw(self.im)

    def _c(self, c):
        if self.mode == 'L':
            return int(255 * (1 if c is None else c))
        return rgb8(c)

    def _p(self, pts):
        return [(x * self.ss, y * self.ss) for x, y in pts]

    def rect(self, x0, y0, x1, y1, c=None, r=0, outline=None, width=1):
        b = [x0 * self.ss, y0 * self.ss, x1 * self.ss, y1 * self.ss]
        kw = dict(fill=None if (outline is not None and c is None) else self._c(c))
        if outline is not None:
            kw.update(outline=self._c(outline), width=max(1, int(width * self.ss)))
        if r:
            self.d.rounded_rectangle(b, r * self.ss, **kw)
        else:
            self.d.rectangle(b, **kw)
        return self

    def ell(self, cx, cy, rx, ry=None, c=None, outline=None, width=1):
        ry = rx if ry is None else ry
        b = [(cx - rx) * self.ss, (cy - ry) * self.ss, (cx + rx) * self.ss, (cy + ry) * self.ss]
        kw = dict(fill=None if (outline is not None and c is None) else self._c(c))
        if outline is not None:
            kw.update(outline=self._c(outline), width=max(1, int(width * self.ss)))
        self.d.ellipse(b, **kw)
        return self

    def poly(self, pts, c=None):
        self.d.polygon(self._p(pts), fill=self._c(c)); return self

    def line(self, pts, c=None, width=2, cap=True):
        P = self._p(pts); W = max(1, int(round(width * self.ss))); col = self._c(c)
        self.d.line(P, fill=col, width=W, joint='curve')
        if cap and W > 2:
            for x, y in (P[0], P[-1]):
                self.d.ellipse([x - W / 2, y - W / 2, x + W / 2, y + W / 2], fill=col)
        return self

    def text(self, x, y, s, px, c=None, kind='bold', anchor='mm', fit=None, squeeze=1.0, track=0):
        """Draw text centred (anchor 'mm') or left ('lm'). `fit` limits width; `squeeze` condenses."""
        f = font(kind, px * self.ss)
        tw = f.getlength(s) + track * self.ss * max(0, len(s) - 1)
        asc, desc = f.getmetrics()
        th = asc + desc
        tmp = Image.new('L', (int(tw) + 8, th + 8), 0); td = ImageDraw.Draw(tmp)
        if track:
            cx = 4
            for ch in s:
                td.text((cx, 4), ch, font=f, fill=255); cx += f.getlength(ch) + track * self.ss
        else:
            td.text((4, 4), s, font=f, fill=255)
        k = squeeze
        if fit and tw * k > fit * self.ss:
            k = fit * self.ss / tw
        if abs(k - 1) > 0.01:
            tmp = tmp.resize((max(1, int(tmp.width * k)), tmp.height), Image.LANCZOS)
        bb = f.getbbox('H')
        mid = 4 + (bb[1] + bb[3]) / 2
        X = x * self.ss - (tmp.width / 2 if anchor[0] == 'm' else 4 if anchor[0] == 'l' else tmp.width - 4)
        Y = y * self.ss - mid
        self.im.paste(self._c(c), (int(X), int(Y)), tmp)
        return tmp.width / self.ss

    def out(self):
        im = self.im.resize((self.w, self.h), Image.LANCZOS) if self.ss != 1 else self.im
        return arr(im)


def greek(cv, x0, y0, x1, y1, c, rng, lh=5, cols=1, gap=8, fill=0.5):
    """Columns of unreadable body text."""
    cw = (x1 - x0 - gap * (cols - 1)) / cols
    for i in range(cols):
        x = x0 + i * (cw + gap); y = y0; left = rng.integers(3, 12)
        while y + lh * fill <= y1:
            left -= 1
            end = x + cw * (rng.uniform(0.3, 0.8) if left <= 0 else 1)
            xx = x
            while xx < end - 2:
                l = min(rng.uniform(lh * 0.8, lh * 3.2), end - xx)
                cv.rect(xx, y, xx + l, y + max(0.8, lh * fill * 0.8), c)
                xx += l + lh * 0.55
            y += lh
            if left <= 0:
                left = rng.integers(3, 12); y += lh * 0.6


def spline(pts, n=8):
    p = np.asarray(pts, np.float32)
    if len(p) < 3:
        return [tuple(q) for q in p]
    P = np.vstack([p[0] * 2 - p[1], p, p[-1] * 2 - p[-2]])
    out = []
    for i in range(len(p) - 1):
        a, b, c, d = P[i:i + 4]
        for t in np.linspace(0, 1, n, endpoint=False):
            out.append(tuple(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)))
    out.append(tuple(p[-1]))
    return out


def to8(a):
    return (np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)


def save(a, name, q=82, lossless=False, aq=90):
    path = os.path.join(OUT, name)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    im = Image.fromarray(to8(a))
    if lossless:
        im.save(path, 'WEBP', lossless=True, quality=90, method=4, exact=True)
    else:
        im.save(path, 'WEBP', quality=q, method=5, alpha_quality=aq, exact=True)
    return os.path.getsize(path)


def record_sources(tag):
    p = os.path.join(HERE, 'sources.json')
    d = json.load(open(p)) if os.path.exists(p) else {}
    d[tag] = sorted(USED)
    json.dump(d, open(p, 'w'), indent=0, sort_keys=True)
