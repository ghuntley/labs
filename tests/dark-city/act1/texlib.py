"""Helpers for painting the act 1 textures and pictures. Needs numpy, scipy and Pillow."""
import os, math, subprocess, functools
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageChops, ImageEnhance, ImageOps
from scipy import ndimage as ndi

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '../../../games/dark-city/assets/act1'))
SRC = os.environ.get('ACT1_SRC', '/tmp/act1src')
os.makedirs(OUT, exist_ok=True)

# Fonts are only rasterised into pictures.
FONTS = {
    'deco': ('ofl/limelight/Limelight-Regular.ttf', 'Limelight (OFL)'),
    'geo': ('ofl/josefinsans/JosefinSans%5Bwght%5D.ttf', 'Josefin Sans (OFL)'),
    'sans': ('ofl/oswald/Oswald%5Bwght%5D.ttf', 'Oswald (OFL)'),
    'cond': ('ofl/bebasneue/BebasNeue-Regular.ttf', 'Bebas Neue (OFL)'),
    'slab': ('ofl/alfaslabone/AlfaSlabOne-Regular.ttf', 'Alfa Slab One (OFL)'),
    'fat': ('ofl/abrilfatface/AbrilFatface-Regular.ttf', 'Abril Fatface (OFL)'),
    'serif': ('ofl/oldstandardtt/OldStandard-Regular.ttf', 'Old Standard TT (OFL)'),
    'serifb': ('ofl/oldstandardtt/OldStandard-Bold.ttf', 'Old Standard TT (OFL)'),
    'serifi': ('ofl/oldstandardtt/OldStandard-Italic.ttf', 'Old Standard TT (OFL)'),
    'fraktur': ('ofl/unifrakturmaguntia/UnifrakturMaguntia-Book.ttf', 'UnifrakturMaguntia (OFL)'),
    'type': ('apache/specialelite/SpecialElite-Regular.ttf', 'Special Elite (Apache-2.0)'),
    'courier': ('ofl/courierprime/CourierPrime-Regular.ttf', 'Courier Prime (OFL)'),
    'script': ('ofl/lobster/Lobster-Regular.ttf', 'Lobster (OFL)'),
    'brush': ('apache/yellowtail/Yellowtail-Regular.ttf', 'Yellowtail (Apache-2.0)'),
    'hand': ('ofl/labelleaurore/LaBelleAurore.ttf', 'La Belle Aurore (OFL)'),
    'cursive': ('ofl/cedarvillecursive/Cedarville-Cursive.ttf', 'Cedarville Cursive (OFL)'),
    'pen': ('ofl/caveat/Caveat%5Bwght%5D.ttf', 'Caveat (OFL)'),
    'scrawl': ('ofl/coveredbyyourgrace/CoveredByYourGrace.ttf', 'Covered By Your Grace (OFL)'),
    'marker': ('apache/permanentmarker/PermanentMarker-Regular.ttf', 'Permanent Marker (Apache-2.0)'),
    'child': ('ofl/gloriahallelujah/GloriaHallelujah.ttf', 'Gloria Hallelujah (OFL)'),
}
USED = set()


def fetch(url, path):
    if not os.path.exists(path):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        subprocess.run(['curl', '-sSfL', '--retry', '3', '-A', 'dark-city-act1-build/1.0', '-H', 'AIC-User-Agent: dark-city-act1-build', '-o', path + '.part', url], check=True)
        os.replace(path + '.part', path)
    return path


@functools.lru_cache(None)
def font(name, size, wght=None):
    USED.add(name)
    f = ImageFont.truetype(fetch('https://raw.githubusercontent.com/google/fonts/main/' + FONTS[name][0], f'{SRC}/fonts/{name}.ttf'), int(size))
    if wght:
        try: f.set_variation_by_axes([wght])
        except Exception: pass
    return f


def rng(seed): return np.random.default_rng(seed)


def noise(h, w, scale, seed=0, octaves=4, wrap=True, gain=0.5):
    """Fractal value noise in 0..1; `scale` is the size of the largest blobs in pixels."""
    r = rng(seed); out = np.zeros((h, w), np.float32); amp, tot = 1.0, 0.0
    for o in range(octaves):
        s = max(1.5, scale / 2 ** o)
        gh, gw = max(1, round(h / s)), max(1, round(w / s))
        g = r.random((gh, gw)).astype(np.float32)
        z = ndi.zoom(g, (h / gh, w / gw), order=3, mode='grid-wrap' if wrap else 'nearest', grid_mode=True)
        out += z[:h, :w] * amp; tot += amp; amp *= gain
    out /= tot
    lo, hi = np.percentile(out, 1), np.percentile(out, 99)
    return np.clip((out - lo) / (hi - lo + 1e-6), 0, 1)


def blur(a, s, wrap=False):
    if a.ndim == 3: return np.stack([blur(a[..., i], s, wrap) for i in range(a.shape[2])], -1)
    return ndi.gaussian_filter(a, s, mode='wrap' if wrap else 'nearest')


def sstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def col(c):
    if isinstance(c, str): c = c.lstrip('#'); return np.array([int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)
    c = np.array(c, np.float32); return c / 255 if c.max() > 1.5 else c


def solid(h, w, c): return np.ones((h, w, 3), np.float32) * col(c)
def mix(a, b, t):
    t = np.asarray(t, np.float32)
    if t.ndim == 2: t = t[..., None]
    return a + (b - a) * t
def arr(im): return np.asarray(im, np.float32) / 255
def img(a):
    a = np.clip(a * 255 + 0.5, 0, 255).astype(np.uint8)
    return Image.fromarray(a)


def normal_map(hgt, strength=4.0, wrap=True):
    m = 'wrap' if wrap else 'nearest'
    dx = ndi.sobel(hgt, 1, mode=m) / 8 * strength; dy = ndi.sobel(hgt, 0, mode=m) / 8 * strength
    n = np.stack([-dx, dy, np.ones_like(hgt)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n * 0.5 + 0.5


def cavity(hgt, s=6, wrap=True):
    return np.clip(1 - np.maximum(0, blur(hgt, s, wrap) - hgt) * 3, 0, 1)


def save(name, a, q=82, size=None):
    im = a if isinstance(a, Image.Image) else img(a)
    if size: im = im.resize(size, Image.LANCZOS)
    p = os.path.join(OUT, name + '.webp'); im.save(p, 'WEBP', quality=q, method=6)
    print(f'{name}.webp {im.size[0]}x{im.size[1]} {os.path.getsize(p) // 1024}K')


def save_surface(name, albedo, hgt, rough, metal=None, strength=4.0, pom=False, half=True, wrap=True):
    """Colour, normal and a packed map: R occlusion (or height for parallax), G roughness, B metal."""
    h, w = hgt.shape
    full = lambda v: np.broadcast_to(np.asarray(v, np.float32), (h, w))
    save(name, albedo)
    sz = (w // 2, h // 2) if half else None
    save(name + '_n', normal_map(hgt, strength, wrap), 88, sz)
    r = hgt if pom else cavity(hgt, 6, wrap)
    save(name + '_m', np.stack([r, full(rough), full(0 if metal is None else metal)], -1), 85, sz)


class Mask:
    """Supersampled drawing into a float mask."""
    def __init__(s, w, h, ss=2):
        s.w, s.h, s.k = w, h, ss; s.im = Image.new('L', (w * ss, h * ss), 0); s.d = ImageDraw.Draw(s.im)
    def P(s, pts): return [(x * s.k, y * s.k) for x, y in pts]
    def line(s, pts, wd=2, v=255): s.d.line(s.P(pts), fill=v, width=max(1, round(wd * s.k)), joint='curve'); return s
    def poly(s, pts, v=255): s.d.polygon(s.P(pts), fill=v); return s
    def ell(s, x, y, rx, ry=None, v=255, wd=0):
        ry = rx if ry is None else ry; k = s.k; b = [(x - rx) * k, (y - ry) * k, (x + rx) * k, (y + ry) * k]
        if wd: s.d.ellipse(b, outline=v, width=max(1, round(wd * k)))
        else: s.d.ellipse(b, fill=v)
        return s
    def rect(s, x0, y0, x1, y1, v=255, wd=0, r=0):
        k = s.k; b = [x0 * k, y0 * k, x1 * k, y1 * k]
        kw = dict(outline=v, width=max(1, round(wd * k))) if wd else dict(fill=v)
        if r: s.d.rounded_rectangle(b, r * k, **kw)
        else: s.d.rectangle(b, **kw)
        return s
    def arc(s, x, y, rx, ry, a0, a1, wd=2, v=255):
        k = s.k; s.d.arc([(x - rx) * k, (y - ry) * k, (x + rx) * k, (y + ry) * k], a0, a1, fill=v, width=max(1, round(wd * k))); return s
    def text(s, x, y, t, f, size, v=255, anchor='mm', maxw=None, wght=None, spacing=0):
        draw_text(s.d, x * s.k, y * s.k, t, f, size * s.k, v, anchor, maxw and maxw * s.k, wght, spacing * s.k); return s
    def get(s): return arr(s.im.resize((s.w, s.h), Image.LANCZOS))


def draw_text(d, x, y, t, f, size, fill, anchor='mm', maxw=None, wght=None, spacing=0, **kw):
    F = font(f, size, wght)
    width = lambda F: (sum(F.getlength(c) for c in t) + spacing * (len(t) - 1)) if spacing else F.getlength(t)
    if maxw and width(F) > maxw:
        k = maxw / width(F); F = font(f, max(4, int(size * k)), wght); spacing *= k
    if not spacing:
        d.text((x, y), t, font=F, fill=fill, anchor=anchor, **kw); return F
    W = width(F); x0 = x - W / 2 if anchor[0] == 'm' else x - W if anchor[0] == 'r' else x
    for c in t:
        d.text((x0, y), c, font=F, fill=fill, anchor='l' + anchor[1], **kw); x0 += F.getlength(c) + spacing
    return F


def bez(p0, p1, p2, p3=None, n=24):
    t = np.linspace(0, 1, n)[:, None]; P = [np.array(p, float) for p in (p0, p1, p2, p3) if p is not None]
    if len(P) == 3: q = (1 - t) ** 2 * P[0] + 2 * (1 - t) * t * P[1] + t ** 2 * P[2]
    else: q = (1 - t) ** 3 * P[0] + 3 * (1 - t) ** 2 * t * P[1] + 3 * (1 - t) * t ** 2 * P[2] + t ** 3 * P[3]
    return [tuple(v) for v in q]


def spiral_pts(x, y, R, turns=5, ph=0, r0=0, sx=1, n=None, d=1):
    n = n or int(turns * 80)
    return [(x + math.cos(ph + d * i / n * turns * 6.2832) * (r0 + (R - r0) * i / n) * sx, y + math.sin(ph + d * i / n * turns * 6.2832) * (r0 + (R - r0) * i / n)) for i in range(n + 1)]


def leaf(m, x, y, L, W, a, v=255, bend=0.0):
    """A pointed leaf from (x, y) heading along angle a."""
    ca, sa = math.cos(a), math.sin(a); L1, L2 = [], []
    for i in range(13):
        t = i / 12; wd = W * math.sin(math.pi * t) ** 0.8; off = bend * L * t * t
        for sg, out in ((1, L1), (-1, L2)):
            u, q = L * t, off + sg * wd; out.append((x + ca * u - sa * q, y + sa * u + ca * q))
    m.poly(L1 + L2[::-1], v)


def curl(m, x, y, R, a, turns=1.3, wd=3, d=1, v=255):
    pts = []
    for i in range(40):
        t = i / 39; r = R * (1 - 0.85 * t); th = a + d * t * turns * 6.2832; pts.append((x + math.cos(th) * r, y + math.sin(th) * r))
    m.line(pts, wd, v); return pts


def aged(a, seed=1, k=1.0, edge=1.0):
    """Yellowing, foxing and darkened edges on an RGB float image."""
    h, w = a.shape[:2]; r = rng(seed)
    n = noise(h, w, max(h, w) / 3, seed, 5, False); f = noise(h, w, 6, seed + 1, 2, False)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    e = np.minimum(np.minimum(xx, w - 1 - xx), np.minimum(yy, h - 1 - yy)) / (min(h, w) * 0.12)
    t = np.clip((sstep(0.45, 1.0, n) * 0.5 + (1 - sstep(0, 1.2, e + (n - 0.5))) * 0.8 * edge) * k, 0, 1)
    out = a * mix(np.ones(3, np.float32), col('#a88a5c'), t * 0.8)
    out = out * (1 - (f[..., None] - 0.5) * 0.08 * k)
    spots = np.zeros((h, w), np.float32)
    for _ in range(int(30 * k)):
        spots[r.integers(h), r.integers(w)] = 1
    spots = np.clip(blur(spots, max(1.5, w / 300)) * 60, 0, 1)
    return mix(out, out * col('#8a6030'), spots * 0.6)


def vignette(a, k=0.5):
    h, w = a.shape[:2]; yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    d = np.hypot((xx / w - 0.5) * 2, (yy / h - 0.5) * 2) / 1.414
    return a * (1 - k * sstep(0.3, 1.0, d))[..., None]


def grain(a, k=0.04, seed=0):
    return np.clip(a + (rng(seed).standard_normal(a.shape[:2]).astype(np.float32) * k)[..., None], 0, 1)


def cover(im, w, h, fx=0.5, fy=0.5):
    k = max(w / im.width, h / im.height); im = im.resize((max(w, round(im.width * k)), max(h, round(im.height * k))), Image.LANCZOS)
    x, y = int((im.width - w) * fx), int((im.height - h) * fy); return im.crop((x, y, x + w, y + h))


def grid(h, w):
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32); return xx, yy
