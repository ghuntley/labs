"""Painting helpers for the lanes owner's surfaces. Plain Python with numpy, scipy and Pillow."""
import os, sys, math, json, random
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.normpath(os.path.join(HERE, '../..')))
import extkit

FONTS = {'script': 'ofl/pacifico/Pacifico-Regular.ttf', 'tall': 'ofl/bebasneue/BebasNeue-Regular.ttf', 'round': 'ofl/righteous/Righteous-Regular.ttf',
         'marker': 'apache/permanentmarker/PermanentMarker-Regular.ttf', 'slab': 'ofl/alfaslabone/AlfaSlabOne-Regular.ttf',
         'lobster': 'ofl/lobster/Lobster-Regular.ttf', 'brush': 'ofl/caveatbrush/CaveatBrush-Regular.ttf'}
FALLBACK = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
_fc = {}


def font(k, size):
    size = max(6, int(size))
    if (k, size) not in _fc:
        p = FALLBACK
        if k in FONTS:
            p = f'{extkit.SRC}/fonts/{os.path.basename(FONTS[k])}'
            try: extkit._get('https://raw.githubusercontent.com/google/fonts/main/' + FONTS[k], p)
            except Exception: p = FALLBACK
        elif k == 'sans': p = '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf'
        elif k == 'plain': p = '/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf'
        elif k == 'serif': p = '/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf'
        elif k == 'italic': p = '/usr/share/fonts/truetype/liberation/LiberationSans-BoldItalic.ttf'
        elif k == 'mono': p = '/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf'
        if not os.path.exists(p): p = FALLBACK
        _fc[(k, size)] = ImageFont.truetype(p, size)
    return _fc[(k, size)]


def rgb(c):
    if isinstance(c, str): c = c.lstrip('#'); return tuple(int(c[i:i + 2], 16) for i in (0, 2, 4))
    return tuple(int(v) for v in c)


def f3(c): return np.array(rgb(c), np.float32) / 255


def mixc(a, b, t): a, b = rgb(a), rgb(b); return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def text(d, xy, s, k, size, fill, maxw=None, anchor='mm', **kw):
    f = font(k, size)
    if maxw:
        w = d.textlength(s, font=f)
        if w > maxw: f = font(k, size * maxw / w)
    d.text(xy, s, font=f, fill=rgb(fill), anchor=anchor, **kw)
    return f


def arr(im): return np.asarray(im.convert('RGB'), np.float32) / 255
def img(a): return Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))
def lum(a): return a @ np.array([.3, .59, .11], np.float32)


def noise(h, w=None, f=4, o=4, seed=0, gain=.5):
    """Tileable fractal value noise in 0..1. f: cells across (int or (fy, fx))."""
    w = w or h; fy, fx = (f, f) if np.isscalar(f) else f
    r = np.random.default_rng(seed); out = np.zeros((h, w), np.float32); amp, tot = 1., 0.
    for _ in range(o):
        gy, gx = max(1, int(fy)), max(1, int(fx))
        g = r.random((gy, gx)).astype(np.float32)
        y = np.arange(h) * gy / h; x = np.arange(w) * gx / w
        y0 = y.astype(int); x0 = x.astype(int); ty = y - y0; tx = x - x0
        ty = (ty * ty * (3 - 2 * ty))[:, None]; tx = (tx * tx * (3 - 2 * tx))[None, :]
        y1 = (y0 + 1) % gy; x1 = (x0 + 1) % gx
        a = g[y0][:, x0]; b = g[y0][:, x1]; c = g[y1][:, x0]; d = g[y1][:, x1]
        out += amp * ((a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty)
        tot += amp; amp *= gain; fy *= 2; fx *= 2
    out /= tot
    lo, hi = np.percentile(out, [1, 99]); return np.clip((out - lo) / max(hi - lo, 1e-5), 0, 1).astype(np.float32)


def grain(h, w=None, seed=0, s=.7):
    w = w or h; a = np.random.default_rng(seed).random((h, w)).astype(np.float32)
    a = ndimage.gaussian_filter(a, s, mode='wrap'); return (a - a.mean()) / (a.std() + 1e-6)


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def blur(a, s, wrap=True): return ndimage.gaussian_filter(a, s, mode='wrap' if wrap else 'nearest')


def grid(h, w=None):
    w = w or h; y, x = np.mgrid[0:h, 0:w].astype(np.float32); return x, y


def lerp(a, b, t):
    t = np.asarray(t, np.float32)
    if t.ndim == 2: t = t[..., None]
    return np.asarray(a, np.float32) * (1 - t) + np.asarray(b, np.float32) * t


def age(im, k=.3, seed=0, edge=True):
    """Grime, fading and edge darkening over a painted panel."""
    a = arr(im); h, w = a.shape[:2]
    n = noise(h, w, 3, 5, seed); g = grain(h, w, seed + 1)
    a = a * (1 - k * .35 * n[..., None]) * (1 + .025 * g[..., None])
    if edge:
        x, y = grid(h, w); e = np.minimum(np.minimum(x, w - 1 - x), np.minimum(y, h - 1 - y)) / (min(h, w) * .12)
        a = a * (1 - k * .5 * (1 - ss(0, 1, e))[..., None])
    return img(a)


def star(cx, cy, r0, r1, n, rot=0, alt=None):
    P = []
    for i in range(n * 2):
        a = rot + i * math.pi / n; r = r0 if i % 2 else (alt if alt and (i // 2) % 2 else r1)
        P.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return P


def pin_shape(cx, base, h):
    """Outline of a bowling pin standing on `base`."""
    prof = [(0, 2.03), (.75, 2.83), (1.5, 3.42), (2.25, 3.91), (3.375, 4.51), (4.5, 4.766), (5.875, 4.563), (7.25, 3.703), (8, 3), (8.625, 2.472), (9.375, 1.965), (10, 1.797), (10.875, 1.87), (11.75, 2.094), (12.625, 2.406), (13.5, 2.547), (14.1, 2.36), (14.6, 1.75), (14.9, .95), (15, 0)]
    R = [(cx + d / 30 * h, base - y / 15 * h) for y, d in prof]
    return R + [(2 * cx - x, y) for x, y in R[::-1]]


def draw_pin(d, cx, base, h, body='#f4efe4', band='#c8281e'):
    d.polygon(pin_shape(cx, base, h), fill=rgb(body))
    for y0, y1, wd in ((9.3, 9.9, .066), (10.3, 10.9, .064)):
        d.rectangle([cx - wd * h, base - y1 / 15 * h, cx + wd * h, base - y0 / 15 * h], fill=rgb(band))


def glowtext(size, draw, bg='#000000', spread=10, k=1.4):
    """Neon: `draw(d)` paints strokes; returns them with a halo."""
    im = Image.new('RGB', size, (0, 0, 0)); draw(ImageDraw.Draw(im))
    a = arr(im); g1 = arr(im.filter(ImageFilter.GaussianBlur(spread))); g2 = arr(im.filter(ImageFilter.GaussianBlur(spread / 3)))
    core = np.minimum(a * 1.0 + (lum(a)[..., None] > .05) * .25, 1)
    return img(f3(bg) + core + g1 * k + g2 * .6)


class Atlas:
    """Packs painted panels into one sheet. Call `done()` before reading `im`, `rough`, `hgt`."""
    def __init__(s, W, H, bg='#202020', pad=6):
        s.W, s.H, s.pad, s.bg = W, H, pad, bg; s.im = Image.new('RGB', (W, H), rgb(bg)); s.R = {}; s.q = []
        s.rough = np.full((H, W), .6, np.float32); s.hgt = np.full((H, W), .5, np.float32); s.metal = np.zeros((H, W), np.float32)

    def add(s, name, im, rough=.6, hgt=None, metal=0.):
        s.q.append((name, im.convert('RGB'), rough, hgt, metal)); return name

    def done(s):
        if not s.q: return s
        q = s.q
        while True:
            try: return s._pack()
            except AssertionError:
                rs = lambda v, sz: v if v is None or np.isscalar(v) else np.asarray(Image.fromarray(np.asarray(v, np.float32)).resize(sz, Image.BILINEAR))
                q = [(n, im.resize(sz, Image.LANCZOS), rs(r, sz), rs(h, sz), rs(m, sz)) for n, im, r, h, m in q for sz in [(int(im.size[0] * .94), int(im.size[1] * .94))]]
                s.q = q; s.R = {}

    def _pack(s):
        P = s.pad; sky = np.zeros(s.W, int)
        s.im = Image.new('RGB', (s.W, s.H), rgb(s.bg)); s.rough[:] = .6; s.hgt[:] = .5; s.metal[:] = 0
        for name, im, rough, hgt, metal in sorted(s.q, key=lambda e: -e[1].size[1]):
            w, h = im.size; ww, hh = w + 2 * P, h + 2 * P; best = None
            for x in sorted(set([0] + list(np.nonzero(np.diff(sky))[0] + 1))):
                if x + ww > s.W: continue
                y = int(sky[x:x + ww].max())
                if best is None or y < best[1]: best = (int(x), y)
            assert best and best[1] + hh <= s.H, f'atlas full at {name}'
            X, Y = best; sky[X:X + ww] = Y + hh; x, y = X + P, Y + P
            a = np.pad(np.asarray(im), ((P, P), (P, P), (0, 0)), mode='edge'); s.im.paste(Image.fromarray(a), (X, Y))
            for dst, v in ((s.rough, rough), (s.hgt, hgt), (s.metal, metal)):
                if v is None: continue
                dst[Y:Y + hh, X:X + ww] = v if np.isscalar(v) else np.pad(np.asarray(v, np.float32), P, mode='edge')
            s.R[name] = (x, y, w, h)
        s.q = []; return s

    def rects(s):
        s.done(); e = 1.5
        return {k: [round((x + e) / s.W, 5), round(1 - (y + h - e) / s.H, 5), round((x + w - e) / s.W, 5), round(1 - (y + e) / s.H, 5)] for k, (x, y, w, h) in s.R.items()}


def ph(asset, size=1024, key='diff'):
    d = f'{extkit.SRC}/ph/{asset}'
    if not os.path.exists(d + '/ok2'):
        F = json.loads(extkit._get(f'https://api.polyhaven.com/files/{asset}'))
        url = lambda k: F[k]['1k']['jpg']['url']
        diff = next((k for k in ('Diffuse', 'diff', 'col_1', 'Color') if k in F), None) or next(k for k in F if 'col' in k.lower() or 'diff' in k.lower())
        extkit._get(url(diff), d + '/diff.jpg'); extkit._get(url('nor_gl'), d + '/nor.jpg')
        if 'Displacement' in F and 'jpg' in F['Displacement'].get('1k', {}): extkit._get(url('Displacement'), d + '/disp.jpg')
        if 'arm' in F: extkit._get(url('arm'), d + '/arm.jpg')
        elif 'Rough' in F: extkit._get(url('Rough'), d + '/rough.jpg')
        open(d + '/ok2', 'w').close()
    return arr(Image.open(f'{d}/{key}.jpg').convert('RGB').resize((size, size), Image.LANCZOS))


def half(a): return np.asarray(a, np.float32)[::2, ::2] if np.ndim(a) == 2 else a
