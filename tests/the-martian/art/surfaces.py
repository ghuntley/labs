"""python3 surfaces.py <outdir> [names...]
Tileable PBR surfaces with real relief for parallax occlusion mapping.
  <name>.webp    albedo
  <name>_n.webp  normal x, y and roughness
  <name>_h.webp  height (R, G) and metalness (B)
Natural ground comes from photographed scans. Built surfaces are laid out here, panel by panel,
over scanned grain. Depths in metres must match RELIEF in games/the-martian/js/gfx/relief.js."""
import sys, os, math
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage
from fetch import CACHE, TEX

out = sys.argv[1] if len(sys.argv) > 1 else '.'
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
mix = lambda a, b, t: a + (b - a) * t


def save(a, name, q=82, size=None):
    p = f'{out}/{name}'; os.makedirs(os.path.dirname(p), exist_ok=True)
    im = a if isinstance(a, Image.Image) else Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))
    if size and size != im.width: im = im.resize((size, size), Image.LANCZOS)
    im.save(p, quality=q, method=5); print(name, os.path.getsize(p) // 1024, 'KB', flush=True)


def rd(k, m, n, tile=1):
    im = Image.open(f'{CACHE}/ph/{TEX[k]}/{m}.jpg').convert('RGB').resize((n // tile, n // tile), Image.LANCZOS)
    return np.tile(np.asarray(im, np.float32) / 255, (tile, tile, 1))


def disp(k, n, tile=1):
    p = f'{CACHE}/ph/{TEX[k]}/disp.png'
    a = np.asarray(Image.open(p if os.path.exists(p) else p[:-3] + 'jpg')).astype(np.float32)
    if a.ndim == 3: a = a[..., 0]
    a = np.asarray(Image.fromarray(a).resize((n // tile, n // tile), Image.BICUBIC))
    return np.tile(a, (tile, tile))


def blur(a, s): return ndimage.gaussian_filter(a, s, mode='wrap')


def n01(a, lo=1, hi=99):
    l, h = np.percentile(a, [lo, hi]); return np.clip((a - l) / max(h - l, 1e-9), 0, 1).astype(np.float32)


def spectral(n, beta, seed, lo=1, hi=1e9, aniso=(1, 1)):
    rng = np.random.default_rng(seed); f = np.fft.fftfreq(n) * n; fx, fy = np.meshgrid(f, f)
    r = np.hypot(fx * aniso[0], fy * aniso[1]); r[0, 0] = 1
    amp = 1 / r ** (beta / 2); amp[(r < lo) | (r > hi)] = 0
    a = np.fft.ifft2(amp * np.exp(2j * np.pi * rng.random((n, n)))).real
    return ((a - a.mean()) / a.std()).astype(np.float32)


def lum(a): return a @ np.array([.3, .59, .11], np.float32)


def grade(a, tint, contrast=1.0, keep=0.25):
    """Re-tint a scan while keeping its detail."""
    L = lum(a); d = (L / L.mean()) ** contrast
    chroma = a / np.maximum(L[..., None], .02); chroma /= chroma.reshape(-1, 3).mean(0)
    return np.array(tint, np.float32) * d[..., None] * (1 + (chroma - 1) * keep * 2)


def grad(h):
    """Slope of an image-space field along +u (right) and +v (up)."""
    return (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * .5, (np.roll(h, 1, 0) - np.roll(h, -1, 0)) * .5


def cavity(h, radii=(3, 10, 30), k=1.0):
    """Horizon-style occlusion from a height field in 0..1."""
    o = np.zeros_like(h)
    for r in radii: o += np.maximum(blur(h, r) - h, 0)
    return np.clip(1 - o * k * 2.2, 0, 1)


def emit(name, alb, h, rough, slope, detail=None, metal=None, ao=1.0, q=78, hn=None, soft=.7, size=None, nq=74):
    """slope: relief depth divided by tile width, so normals agree with the parallax."""
    n = h.shape[0]
    h = np.clip(h, 0, 1).astype(np.float32)
    hs = blur(h, soft) if soft else h
    gx, gy = grad(hs * slope * n)
    nx, ny = -gx, -gy
    if detail is not None: nx, ny = nx + detail[..., 0], ny + detail[..., 1]
    l = np.sqrt(nx ** 2 + ny ** 2 + 1); nx, ny = nx / l, ny / l
    occ = cavity(hs, (n / 300, n / 90, n / 30), ao)
    alb = alb * (.55 + .45 * occ)[..., None]
    rough = np.broadcast_to(np.asarray(rough, np.float32), h.shape)
    save(alb, f't/{name}.webp', q, size)
    save(np.dstack([nx * .5 + .5, ny * .5 + .5, rough]), f't/{name}_n.webp', nq, size)
    hh = hs if hn is None or hn == n else np.asarray(Image.fromarray(hs).resize((hn, hn), Image.LANCZOS))
    if metal is None: save(hh, f't/{name}_h.webp', 90)
    else:
        mm = np.broadcast_to(np.asarray(metal, np.float32), h.shape)
        if hh.shape != h.shape: mm = np.asarray(Image.fromarray(np.ascontiguousarray(mm)).resize(hh.shape[::-1], Image.LANCZOS))
        save(np.dstack([hh, hh, mm]), f't/{name}_h.webp', 92)


def fine(k, n, s=1.0, tile=1, cut=6):
    """High-frequency slopes of a scanned normal map."""
    nr = rd(k, 'nor', n, tile) * 2 - 1
    g = nr[..., :2] / np.maximum(nr[..., 2:], .3)
    g = np.clip(g, -2, 2)
    return np.dstack([g[..., 0] - blur(g[..., 0], cut), g[..., 1] - blur(g[..., 1], cut)]) * s


def relief(k, n, cut=.08, lo=.5, hi=99.8, gamma=1.0, tile=1):
    """Scanned displacement without its broad swell."""
    h = disp(k, n, tile)
    if cut: h = h - blur(h, cut * n)
    return n01(h, lo, hi) ** gamma


# ------------------------------------------------------------------ natural ground
def stones(n, count, rmin, rmax, seed, flat=.6):
    """Scattered angular pebbles as a height field."""
    rng = np.random.default_rng(seed); H = np.zeros((n, n), np.float32); M = np.zeros((n, n), np.float32)
    for _ in range(count):
        r = rmin + (rmax - rmin) * rng.random() ** 3; cx, cy = rng.integers(0, n, 2); R = int(r * 1.5) + 2
        y, x = np.mgrid[-R:R + 1, -R:R + 1].astype(np.float32)
        a = rng.uniform(0, 6.3); e = rng.uniform(.6, 1)
        u, v = (x * math.cos(a) + y * math.sin(a)) / r, (-x * math.sin(a) + y * math.cos(a)) / (r * e)
        d = np.full_like(u, -9)
        for i in range(7):
            t = i / 7 * 6.283 + rng.uniform(-.3, .3); d = np.maximum(d, (u * math.cos(t) + v * math.sin(t)) / rng.uniform(.75, 1.05))
        d = mix(d, np.hypot(u, v), .35)
        s = np.clip(1 - d, 0, 1) ** flat * (r / rmax) ** .8
        s = np.minimum(s, (r / rmax) ** .8 * (.55 + .25 * u * rng.uniform(-1, 1)))
        iy, ix = (np.arange(-R, R + 1) + cy) % n, (np.arange(-R, R + 1) + cx) % n
        sub = H[np.ix_(iy, ix)]; win = s > sub
        H[np.ix_(iy, ix)] = np.where(win, s, sub); M[np.ix_(iy, ix)] = np.where(win, rng.uniform(.3, 1), M[np.ix_(iy, ix)])
    return H, M


def ripples(n, k, seed):
    """Wind ripples: gentle windward slope, steep lee, with forks."""
    y, x = np.mgrid[0:n, 0:n].astype(np.float32) / n
    warp = spectral(n, 3.4, seed, 1, 10) * .5 + spectral(n, 3, seed + 1, 4, 16) * .08
    ph = (x * k + y * (k // 3) + warp) * 2 * np.pi
    r = .5 + .5 * np.sin(ph + .7 * np.sin(ph))  # skewed: long windward face, short lee
    return r.astype(np.float32)


def sand():
    n = 1024
    a = grade(rd('sand', 'diff', n), (.64, .435, .30), 1.05, .15)
    g = relief('sand', n, .06, 1, 99.7)
    swell = n01(spectral(n, 3.2, 9, 2, 16))
    st, m = stones(n, 150, 3, 16, 3)
    h = .1 + g * .5 + swell * .3
    h = np.maximum(h, blur(h, 8) + st * .6 * (st > 0))
    h = n01(h, .2, 99.95)
    a = np.where((st > .02)[..., None], a * (.7 + .4 * m)[..., None] * np.array([.97, .97, 1.0]), a)
    rough = rd('sand', 'arm', n)[..., 1]
    emit('sand', a, h, np.where(st > .02, .7, .85 + .15 * rough), .06 / 3.2, fine('sand', n, .5), ao=.8, soft=1.0)


def dune():
    """Wind-rippled sand of the crater floors."""
    n = 1024
    a = grade(rd('sand', 'diff', n), (.64, .44, .30), .7, .1)
    g = relief('sand', n, .04, 1, 99.7)
    rip = ripples(n, 20, 4); amp = .15 + .85 * n01(spectral(n, 3, 9, 2, 8) + .4 * spectral(n, 2.5, 15, 6, 20))
    swell = n01(spectral(n, 3.2, 12, 1, 8))
    h = n01(rip * amp * .45 + swell * .35 + g * .3, .2, 99.9)
    a = a * (.97 + .05 * rip * amp)[..., None]
    emit('dune', a, h, .9 + .08 * g, .03 / 4, fine('sand', n, .4), ao=.3, soft=1.5, hn=512, size=768)


def gravel():
    n = 1024
    src = rd('gravel', 'diff', n)
    h = relief('gravel', n, .07, 1, 99.8, 1.1)
    a = grade(src, (.58, .40, .28), .85, .12)
    # dust settles in the hollows, stone tops stay darker and greyer
    top = ss(.45, .8, blur(h, 1.5))
    dust = np.array([.60, .41, .29], np.float32) * (.9 + .2 * n01(spectral(n, 2, 5, 8)))[..., None]
    a = mix(a, dust, ((1 - top) * .4)[..., None]) * (1 - .1 * top)[..., None]
    rough = rd('gravel', 'arm', n)[..., 1]
    emit('gravel', a, h, mix(.95, .6 + .3 * rough, top), .075 / 2.6, fine('gravel', n, .45), ao=.8, soft=1.2)


def cliff():
    n = 1024
    a = grade(rd('cliff', 'diff', n), (.55, .37, .26), 1.0, .15)
    h = relief('cliff', n, .12, .5, 99.7)
    emit('cliff', a, h, .8 + .2 * rd('cliff', 'arm', n)[..., 1], .06, fine('cliff', n, .6), ao=.9, soft=1.0)


def rock():
    n = 1024
    a = grade(rd('rock', 'diff', n), (.42, .30, .24), 1.1, .15)
    h = relief('rock', n, .1, .5, 99.7)
    emit('rock', a, h, .7 + .3 * rd('rock', 'arm', n)[..., 1], .06, fine('rock', n, .6), ao=.9, soft=1.2)


def soil():
    n = 1024
    a = grade(rd('soil', 'diff', n), (.50, .35, .25), 1.1, .3)
    g = relief('soil', n, .08, 1, 99.7)
    y, x = np.mgrid[0:n, 0:n].astype(np.float32) / n
    fur = .5 + .5 * np.sin((x * 4 + spectral(n, 3, 2, 1, 6) * .05) * 2 * np.pi)
    c1, m1 = stones(n, 500, 5, 26, 11, .45); c2, _ = stones(n, 1500, 2, 8, 12, .5)
    clod = blur(np.maximum(c1, c2 * .6), 1.2)
    h = n01(g * .45 + fur * .35 + clod * .45, .5, 99.9)
    a = a * (.8 + .35 * h)[..., None] * (1 + .15 * (m1 - .5) * (c1 > 0))[..., None]
    emit('soil', a, h, mix(.75, .98, h), .07 / 1.6, fine('soil', n, .5), ao=.7, soft=1.0, hn=512, nq=68)


# ------------------------------------------------------------------ built surfaces
class Sheet:
    """A tile of n pixels covering `size` metres, drawn in metres."""
    def __init__(s, n, size, seed, col, rough=.5, metal=0., h=.8):
        s.n, s.size, s.px = n, size, size / n; s.rng = np.random.default_rng(seed); s.seed = seed
        y, x = np.mgrid[0:n, 0:n].astype(np.float32); s.x, s.y = (x + .5) * s.px, (y + .5) * s.px
        s.alb = np.ones((n, n, 3), np.float32) * np.array(col, np.float32)
        s.r = np.full((n, n), rough, np.float32); s.m = np.full((n, n), metal, np.float32); s.h = np.full((n, n), h, np.float32)
        s.edge = np.zeros((n, n), np.float32)

    def noise(s, beta=2.5, lo=2, hi=1e9, k=0, aniso=(1, 1)): return spectral(s.n, beta, s.seed * 31 + k, lo, hi, aniso)

    def box(s, x0, y0, w, h, r=0.):
        """Signed distance (metres, negative inside) to a rounded rectangle, wrapping."""
        dx = (s.x - x0 - w / 2 + s.size / 2) % s.size - s.size / 2; dy = (s.y - y0 - h / 2 + s.size / 2) % s.size - s.size / 2
        qx, qy = np.abs(dx) - w / 2 + r, np.abs(dy) - h / 2 + r
        return np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r

    def local(s, x0, y0, w, h):
        return (s.x - x0 - w / 2 + s.size / 2) % s.size - s.size / 2, (s.y - y0 - h / 2 + s.size / 2) % s.size - s.size / 2

    def cov(s, d): return np.clip(.5 - d / s.px, 0, 1)

    def fill(s, c, col=None, r=None, m=None, h=None):
        if col is not None: s.alb = mix(s.alb, np.array(col, np.float32), c[..., None])
        if r is not None: s.r = mix(s.r, r, c)
        if m is not None: s.m = mix(s.m, m, c)
        if h is not None: s.h = mix(s.h, h, c)

    def panel(s, x0, y0, w, h, top, col=None, r=None, m=None, bev=.008, gap=.004, rad=.01, floor=.15):
        d = s.box(x0 + gap, y0 + gap, w - 2 * gap, h - 2 * gap, rad)
        s.fill(s.cov(d - gap * 1.5), h=floor)
        prof = np.sqrt(np.clip(-d / bev, 0, 1))
        s.fill(s.cov(d), col, r, m, mix(floor, top, prof))
        s.edge = np.maximum(s.edge, np.exp(-((d + bev * .6) / (bev * .9)) ** 2) * (d < 0))
        return d

    def inset(s, x0, y0, w, h, depth, col=None, r=None, m=None, bev=.006, rad=.01):
        d = s.box(x0, y0, w, h, rad); prof = ss(0, bev, -d)
        s.h = s.h - depth * prof; s.fill(s.cov(d), col, r, m)
        s.edge = np.maximum(s.edge, np.exp(-(d / (bev * .8)) ** 2) * .8)
        return d

    def dot(s, cx, cy, rad, dh, col=None, r=None, m=None, slot=False):
        R = int(rad / s.px) + 3; ix, iy = int(cx / s.px), int(cy / s.px)
        ys, xs = np.arange(iy - R, iy + R + 1), np.arange(ix - R, ix + R + 1)
        X, Y = np.meshgrid((xs + .5) * s.px - cx, (ys + .5) * s.px - cy); d = np.hypot(X, Y) - rad
        c = s.cov(d); I = np.ix_(ys % s.n, xs % s.n)
        dome = np.sqrt(np.clip(1 - (np.hypot(X, Y) / rad) ** 2, 0, 1))
        if slot: dome = dome * (1 - .7 * (np.abs(X * .8 + Y * .6) < rad * .18))
        s.h[I] = s.h[I] + dh * dome
        if col is not None: s.alb[I] = mix(s.alb[I], np.array(col, np.float32), c[..., None])
        if r is not None: s.r[I] = mix(s.r[I], r, c)
        if m is not None: s.m[I] = mix(s.m[I], m, c)

    def bolts(s, x0, y0, w, h, inset=.03, pitch=.25, rad=.008, dh=.12, col=(.6, .6, .6)):
        nx, ny = max(1, round((w - 2 * inset) / pitch)), max(1, round((h - 2 * inset) / pitch))
        pts = {(x0 + inset + (w - 2 * inset) * i / nx, y0 + j) for i in range(nx + 1) for j in (inset, h - inset)}
        pts |= {(x0 + j, y0 + inset + (h - 2 * inset) * i / ny) for i in range(ny + 1) for j in (inset, w - inset)}
        for px, py in sorted(pts): s.dot(px, py, rad, dh, col, .35, 1., True)

    def text(s, txt, cx, cy, hgt, col, font='BarlowCondensed-SemiBold.ttf', wear=.5):
        f = ImageFont.truetype(f'{CACHE}/fonts/{font}', max(8, int(hgt / s.px * 1.35)))
        im = Image.new('L', (s.n, s.n)); ImageDraw.Draw(im).text((cx / s.px, cy / s.px), txt, 255, f, anchor='mm')
        c = np.asarray(im, np.float32) / 255 * (1 - wear * ss(.3, 1.5, s.noise(1.5, 20, k=77)))
        s.fill(c * .9, col, .55, 0.)

    def vent(s, x0, y0, w, h, pitch=.025, vertical=False):
        d = s.inset(x0, y0, w, h, .25, (.05, .05, .055), .7, 0., .004, .008)
        lx, ly = s.local(x0, y0, w, h); t = ((lx if vertical else ly) / pitch) % 1
        slat = ss(.1, .3, t) * (1 - ss(.75, .9, t)) * (d < -.006)
        s.h = s.h + slat * (.08 + .14 * t); s.fill(slat * .8, (.32, .33, .34), .45, .6)

    def wear(s, k=1., bare=(.62, .62, .63), grime=.5, scratches=1., dirt=(.16, .13, .11)):
        # paint chips off raised edges
        chip = ss(.55, .75, s.edge * (.55 + .45 * s.noise(1.8, 12, k=1)) * k + .12 * s.noise(1.2, 60, k=2) * (s.edge > .2))
        s.fill(chip, bare, .32, 1.); s.h = s.h - chip * .03
        if scratches:
            sc = scratch(s.n, int(160 * scratches), s.seed)
            s.fill(sc * .7, bare, .3, .8); s.h = s.h - sc * .04
        # grime gathers in recesses and drifts over the faces
        low = np.clip((blur(s.h, s.n / 60) - s.h) * 4, 0, 1)
        g = np.clip(low * .8 + ss(.2, 2.2, s.noise(2.6, 2, k=3)) * .5, 0, 1) * grime
        s.alb = mix(s.alb, s.alb * .5 + np.array(dirt, np.float32) * .5, g[..., None]); s.r = s.r + g * .25; s.m = s.m * (1 - g * .6)
        s.r = np.clip(s.r + s.noise(2.2, 4, k=4) * .05 + s.noise(1, 80, k=5) * .02, .05, 1)
        s.alb = s.alb * (1 + s.noise(2.4, 3, k=6) * .035)[..., None]


def scratch(n, count, seed, length=.08):
    rng = np.random.default_rng(seed + 100); im = Image.new('L', (n * 2, n * 2)); d = ImageDraw.Draw(im)
    for _ in range(count):
        x, y = rng.uniform(0, n * 2, 2); a = rng.normal(.4, .5) if rng.random() < .7 else rng.uniform(0, 6.3)
        L = n * 2 * length * rng.uniform(.2, 1.3); bend = rng.normal(0, .5); v = int(rng.uniform(60, 255))
        pts = [(x, y)]
        for i in range(8): a += bend / 8; x += math.cos(a) * L / 8; y += math.sin(a) * L / 8; pts.append((x, y))
        for ox in (-2 * n, 0, 2 * n):
            for oy in (-2 * n, 0, 2 * n): d.line([(p + ox, q + oy) for p, q in pts], v, 2)
    return np.asarray(im.resize((n, n), Image.LANCZOS), np.float32) / 255


def layout(rng, x, y, w, h, depth, lo):
    """Recursive split into panels."""
    if depth == 0 or max(w, h) < lo * 2: return [(x, y, w, h)]
    t = rng.choice([.3, .4, .5, .5, .6, .7])
    if (w > h * 1.2) or (w * 1.2 > h and rng.random() < .5):
        if w < lo * 2: return [(x, y, w, h)]
        c = round(w * t * 20) / 20; return layout(rng, x, y, c, h, depth - 1, lo) + layout(rng, x + c, y, w - c, h, depth - 1, lo)
    if h < lo * 2: return [(x, y, w, h)]
    c = round(h * t * 20) / 20; return layout(rng, x, y, w, c, depth - 1, lo) + layout(rng, x, y + c, w, h - c, depth - 1, lo)


def hull():
    """Outer plating of a spacecraft: 4 m tile."""
    s = Sheet(1024, 4.0, 5, (.1, .1, .1), .6, .5, .1); R = s.rng; labels = ['NO STEP', 'H-07', 'RCS 4']; stripe = 1
    for (x, y, w, h) in layout(R, 0, 0, 4, 4, 4, .8):
        t = R.random(); g = R.uniform(.72, .80); top = R.uniform(.62, .78)
        col = (g, g * .99, g * .97) if t < .85 else (.55, .56, .58)
        s.panel(x, y, w, h, top, col, R.uniform(.38, .55), .15 if t < .85 else .6, bev=.02, gap=.012, rad=.03, floor=.1)
        s.bolts(x, y, w, h, .06, .3, .014, .1)
        k = R.random()
        if min(w, h) > .7 and k < .3: s.inset(x + w * .2, y + h * .2, w * .6, h * .6, .18, tuple(np.array(col) * .93), bev=.015, rad=.05); s.bolts(x + w * .2, y + h * .2, w * .6, h * .6, .04, .4, .012, .08)
        elif min(w, h) > .6 and k < .45: s.vent(x + .15, y + .15, min(w - .3, .8), min(h - .3, .5), .05, R.random() < .5)
        elif k < .62 and w > .7 and labels: s.text(labels.pop(), x + w / 2, y + h / 2, .11, (.12, .12, .14) if t < .85 else (.8, .8, .8))
        elif k > .85 and stripe: stripe = 0; s.fill(s.cov(s.box(x + .1, y + h * .5 - .04, w - .2, .08)), (.75, .3, .08), .5, 0.)
    s.h = s.h + s.noise(3, 2, 10, k=9) * .02
    s.wear(1.0, grime=.45, scratches=1.2)
    emit('hull', s.alb, s.h, s.r, .05 / 4, fine('worn', 1024, .25, 2), s.m, ao=1.2)


def wall():
    """Interior bulkhead lining: 2 m tile."""
    s = Sheet(1024, 2.0, 8, (.08, .08, .08), .6, .3, .1); R = s.rng; labels = ['ECS 2', 'O2', 'PWR 28V']
    for (x, y, w, h) in layout(R, 0, 0, 2, 2, 4, .35):
        g = R.uniform(.66, .74); col = (g, g, g * 1.02); k = R.random()
        s.panel(x, y, w, h, R.uniform(.7, .8), col, .5, 0., bev=.012, gap=.006, rad=.02, floor=.1)
        s.bolts(x, y, w, h, .035, .5, .009, .08)
        if min(w, h) > .45 and k < .3: s.vent(x + .1, y + .1, w - .2, min(.3, h - .2), .025)
        elif min(w, h) > .45 and k < .65:
            s.inset(x + .08, y + .08, w - .16, h - .16, .15, tuple(np.array(col) * .95), bev=.01, rad=.03)
            s.inset(x + w / 2 - .06, y + h - .16, .12, .035, .3, (.2, .2, .22), .4, .8, .004, .01)
        elif k < .85 and labels: s.text(labels.pop(), x + w / 2, y + h * .4, .05, (.15, .16, .2))
        elif k > .93: s.fill(s.cov(s.box(x + .08, y + .08, .16, .06)), (.8, .6, .1), .5, 0.)
    s.wear(.7, grime=.35, scratches=.6)
    emit('wall', s.alb, s.h, s.r, .025 / 2, fine('worn', 1024, .2, 2), s.m, ao=1.2)


def deck():
    """Floor plates with tread and fixings: 2 m tile."""
    s = Sheet(1024, 2.0, 3, (.16, .16, .16), .6, .5, .1); R = s.rng
    tread = relief('plate', 1024, .02, 2, 99.5, tile=4)
    for j in range(2):
        for i in range(2):
            x, y = i + .5 * j, j; g = R.uniform(.50, .55)
            d = s.panel(x, y, 1, 1, .7, (g, g, g * 1.03), .5, .55, bev=.008, gap=.004, rad=.015, floor=.3)
            inner = ss(.07, .08, -d)
            if (i + j) % 2 == 0: s.h = s.h + tread * .16 * inner
            else:
                lx, ly = s.local(x, y, 1, 1); rib = ss(.3, .5, np.abs((lx / .04) % 1 - .5) * 2) * inner
                s.h = s.h + rib * .08; s.fill(inner * (1 - rib) * .25, (.3, .3, .31), .7, .3)
            s.bolts(x, y, 1, 1, .035, .31, .011, .1)
            for sx in (-.25, .25): s.inset(x + .5 + sx - .05, y + .5 - .015, .1, .03, .4, (.05, .05, .05), .8, 0., .004, .012)
    s.wear(1.0, grime=.35, scratches=1.2, dirt=(.3, .2, .14))
    scuff = ss(.5, 2, s.noise(2.5, 3, k=12)); s.r = np.clip(s.r - scuff * .15, .2, 1)
    emit('deck', s.alb, s.h, s.r, .02 / 2, fine('worn', 1024, .3, 2), s.m, ao=1.2)


def canvas():
    """Pressure fabric of the Hab: welded gores, load tapes and creases. 2 m tile."""
    n = 1024; s = Sheet(n, 2.0, 21, (.80, .79, .76), .8)
    wr = s.noise(3.0, 3, 24, k=1, aniso=(1, 2.5)); crease = 1 - np.abs(s.noise(3.2, 3, 14, k=2, aniso=(4, 1)))
    h = np.zeros((n, n), np.float32)
    for i in range(2):
        for j in range(2):
            x, y = i * 1.0, j * 1.0 + i * .5
            lx, ly = s.local(x, y, 1, 1); d = s.box(x, y, 1, 1)
            puff = np.sqrt(np.clip(1 - (lx * 2) ** 2, 0, 1)) * (.6 + .4 * np.sqrt(np.clip(1 - (ly * 2) ** 2, 0, 1)))
            c = s.cov(d); h = mix(h, .25 + .5 * puff, c)
            s.fill(c, tuple(np.array([.80, .79, .76]) * s.rng.uniform(.96, 1.02)))
    tape = np.zeros((n, n), np.float32)
    for i in range(2):
        tape = np.maximum(tape, s.cov(s.box(i - .03, -1, .06, 4)))
        for j in range(2): tape = np.maximum(tape, s.cov(s.box(i, j + i * .5 - .02, 1, .04)))
    tape = blur(tape, 1.5)
    stitch = ((s.y / .012) % 1 < .6) * (np.abs(np.abs((s.x + .5) % 1 - .5) - .02) < .0015)
    h = h + wr * .05 - blur(ss(.6, 1, crease), 6) * .05 * (1 - tape)
    h = mix(h, .36, tape) - stitch * .04
    weave = lum(rd('canvas', 'diff', n, 4)); weave = weave / weave.mean()
    a = s.alb * (weave ** .6)[..., None]; a = mix(a, a * .92, tape[..., None]) * (1 - .3 * stitch)[..., None]
    stain = ss(1, 2.5, s.noise(2.8, 2, k=5)); a = mix(a, a * np.array([.85, .75, .65]), (stain * .5)[..., None])
    emit('canvas', a, n01(h, .1, 99.9), .78 + .1 * weave * .5 - tape * .15, .02 / 2, fine('canvas', n, .5, 4), ao=.5, soft=1.0)


def quilt():
    """Quilted insulation blanket: 1 m tile."""
    n = 512; s = Sheet(n, 1.0, 4, (.78, .79, .80), .85)
    u, v = (s.x + s.y) * 5, (s.x - s.y) * 5
    fu, fv = np.abs(u % 1 - .5) * 2, np.abs(v % 1 - .5) * 2
    puff = (1 - fu ** 2.5) * (1 - fv ** 2.5); puff = np.sqrt(np.clip(puff, 0, 1))
    h = .1 + .75 * puff + s.noise(2.5, 6, 60) * .04 * puff
    seam = ss(.9, 1, np.maximum(fu, fv))
    weave = lum(rd('canvas', 'diff', n, 2)); weave /= weave.mean()
    a = s.alb * (weave ** .5)[..., None] * (1 - .25 * seam)[..., None]
    emit('quilt', a, h, .85 - .1 * puff, .015, fine('canvas', n, .5, 2), ao=.6, soft=1.0)


def foil():
    """Crinkled multi-layer insulation: 1 m tile."""
    n = 512; rng = np.random.default_rng(7)
    from scipy.spatial import cKDTree
    P = rng.uniform(0, n, (260, 2)); T = np.concatenate([P + [i * n, j * n] for i in (-1, 0, 1) for j in (-1, 0, 1)])
    y, x = np.mgrid[0:n, 0:n]; d, idx = cKDTree(T).query(np.column_stack([x.ravel(), y.ravel()]), 2)
    tilt = rng.normal(0, 1, (260, 2))[idx[:, 0] % 260]; off = np.column_stack([x.ravel(), y.ravel()]) - T[idx[:, 0]]
    h = ((tilt * off).sum(1) * .01).reshape(n, n).astype(np.float32)
    h = blur(h, 1.5) + spectral(n, 3, 3, 2) * .5 - np.exp(-(d[:, 1] - d[:, 0]).reshape(n, n) / 2) * .15
    h = n01(h, .5, 99.5)
    a = np.ones((n, n, 3), np.float32) * np.array([.95, .72, .35]) * (.85 + .2 * h)[..., None]
    emit('foil', a, h, .22 + .2 * n01(spectral(n, 2, 8, 4)), .03, None, 1., ao=.5, soft=1.0)


def carpet():
    """Quarter-turned carpet tiles: 2 m tile."""
    n = 1024; src = grade(rd('carpet', 'diff', 512), (.40, .41, .44), .6, .05); g = relief('carpet', 512, .05)
    nr = fine('carpet', 512, .5)
    a = np.zeros((n, n, 3), np.float32); h = np.zeros((n, n), np.float32); D = np.zeros((n, n, 2), np.float32); R = np.random.default_rng(2)
    for i in range(4):
        for j in range(4):
            oy, ox = R.integers(0, 256, 2); sl = np.s_[oy:oy + 256, ox:ox + 256]; A, G, N = src[sl], g[sl], nr[sl]
            if (i + j) % 2: A, G, N = A.transpose(1, 0, 2), G.T, np.dstack([-N[..., 1].T, -N[..., 0].T])
            t = np.s_[j * 256:j * 256 + 256, i * 256:i * 256 + 256]; a[t] = A * R.uniform(.93, 1.05); h[t] = G; D[t] = N
    y, x = np.mgrid[0:n, 0:n]; e = np.minimum(np.minimum(x % 256, 255 - x % 256), np.minimum(y % 256, 255 - y % 256)).astype(np.float32)
    h = (.35 + .65 * h) * (.3 + .7 * ss(0, 4, e))
    worn = ss(.3, 2, spectral(n, 3, 5, 1)); a = a * (1 + worn * .08)[..., None] * (.75 + .25 * ss(0, 3, e))[..., None]
    emit('carpet', a, h, .95 - worn * .1, .008 / 2, D, ao=.6, hn=512, size=768, nq=65, q=72)


def walnut():
    """Book-matched wall panelling with shadow gaps: 2 m tile."""
    n = 1024; s = Sheet(n, 2.0, 6, (.05, .03, .02), .8, 0, .1)
    src = grade(rd('walnut', 'diff', n), (.40, .25, .15), 1.0, .05); src = np.rot90(src).copy()
    g = np.rot90(relief('walnut', n, .03)).copy(); nr = fine('walnut', n, 1.0); nr = np.dstack([-np.rot90(nr[..., 1]), np.rot90(nr[..., 0])])
    a = s.alb.copy(); D = np.zeros((n, n, 2), np.float32)
    for i in range(4):
        for j, (y, hh) in enumerate(((0, 1.3), (1.3, .7)) if i % 2 else ((.4, 1.3), (1.7, .7))):
            sh = (int(s.rng.integers(n)), int(s.rng.integers(n)))
            A, G, N = (np.roll(q, sh, (0, 1)) for q in (src, g, nr))
            d = s.panel(i * .5, y, .5, hh, .8, None, .42, 0., bev=.006, gap=.006, rad=.002, floor=.05)
            c = s.cov(d); a = mix(a, A * s.rng.uniform(.85, 1.12), c[..., None]); s.h = s.h + (G - .5) * .06 * c; D = mix(D, N, c[..., None])
    s.alb = a; s.r = np.clip(s.r + s.noise(2.5, 3) * .06 + (g - .5) * .1, .2, 1)
    emit('walnut', s.alb, s.h, s.r, .015 / 2, D, ao=1.0, hn=512)


def plaster():
    n = 512; a = grade(rd('plaster', 'diff', n), (.78, .77, .75), .6, .05)
    h = relief('plaster', n, .08, 1, 99.5)
    emit('plaster', a, h, .75 + .2 * rd('plaster', 'arm', n)[..., 1], .002, fine('plaster', n, .6), ao=.2, soft=1.5)


def concrete():
    """Sealed hangar floor, saw-cut into slabs: 4 m tile."""
    n = 1024; a = grade(rd('concrete', 'diff', n, 2), (.50, .50, .50), .9, .05)
    g = relief('concrete', n, .05, 1, 99.7, tile=2); r = rd('concrete', 'arm', n, 2)[..., 1]
    y, x = np.mgrid[0:n, 0:n]; e = np.minimum(np.minimum(x % 512, 511 - x % 512), np.minimum(y % 512, 511 - y % 512)).astype(np.float32)
    e = e + spectral(n, 1.5, 3, 30) * .6
    cut = ss(1, 4, e); h = (.6 + .4 * g) * cut
    stain = ss(.8, 2.4, spectral(n, 2.8, 4, 2)); polish = ss(-.5, 1.5, spectral(n, 3, 6, 1))
    a = a * (1 - .25 * stain)[..., None] * (.5 + .5 * cut)[..., None]
    emit('concrete', a, h, np.clip(.35 + .4 * r - .15 * polish - .1 * stain + (1 - cut) * .5, .15, 1), .012 / 4 * 2, fine('concrete', n, .8, 2), ao=.8, hn=512, size=768, nq=68)


def ceiling():
    """Suspended acoustic tiles in a T-bar grid: 2.4 m tile."""
    n = 512; s = Sheet(n, 2.4, 9, (.85, .85, .85), .4, .3, .9)
    g = relief('ceiling', n, .05, 1, 99.5, tile=2); a = grade(rd('ceiling', 'diff', n, 2), (.80, .80, .80), .8, .05)
    for i in range(4):
        for j in range(2):
            d = s.box(i * .6 + .014, j * 1.2 + .014, .572, 1.172, .004); c = s.cov(d)
            s.h = mix(s.h, .35 + .3 * g + .1 * ss(.02, 0, -d), c); s.fill(c, None, .95, 0.)
            s.alb = mix(s.alb, a * s.rng.uniform(.95, 1.02), c[..., None])
    emit('ceiling', s.alb, s.h, s.r, .03 / 2.4, fine('ceiling', n, .8, 2), s.m, ao=1.0)


def acoustic():
    """Fabric-wrapped baffles for control rooms: 2.4 m tile."""
    n = 1024; s = Sheet(n, 2.4, 13, (.04, .04, .05), .9, 0, .05)
    f = lum(rd('felt', 'diff', n, 4)); f = f / f.mean(); fg = relief('felt', n, .03, tile=4)
    for i in range(4):
        for j in range(2):
            x, y = i * .6, j * 1.2 + (i % 2) * .6; g = s.rng.uniform(.5, .62)
            d = s.panel(x, y, .6, 1.2, s.rng.uniform(.75, .95), (g, g, g * 1.03), .95, 0., bev=.03, gap=.015, rad=.02, floor=.05)
            c = s.cov(d); s.alb = s.alb * mix(1, f ** .8, c)[..., None]; s.h = s.h + (fg - .5) * .05 * c
    emit('acoustic', s.alb, s.h, s.r, .05 / 2.4, fine('felt', n, .5, 4), ao=1.0, hn=512, size=768)


# ------------------------------------------------------------------ shared layers
def wear():
    """Imperfections laid over every hard surface: R smudges, G scratches, B grime."""
    n = 512
    smudge = n01(spectral(n, 2.6, 31, 3) + .5 * spectral(n, 2, 32, 12, aniso=(1, 3)), 20, 99)
    # fingerprints: small whorls
    rng = np.random.default_rng(3); y, x = np.mgrid[0:n, 0:n].astype(np.float32)
    for _ in range(26):
        cx, cy = rng.uniform(0, n, 2); dx, dy = (x - cx + n / 2) % n - n / 2, (y - cy + n / 2) % n - n / 2
        r = np.hypot(dx, dy * .75); smudge = np.maximum(smudge, np.exp(-(r / 9) ** 2) * (.6 + .4 * np.sin(r * 2.2)) * .9)
    sc = np.maximum(scratch(n, 220, 5, .15), scratch(n, 500, 6, .03) * .6)
    grime = n01(spectral(n, 2.4, 33, 2) * .7 + spectral(n, 1.6, 34, 16) * .3, 5, 99.5)
    save(np.dstack([smudge, sc, grime]), 't/wear.webp', 85)


def grain():
    """Close-up micro surface for models: normal x, y and a speckle."""
    n = 512; h = relief('worn', n, .03) * .5 + n01(spectral(n, 1.8, 41, 24)) * .5
    gx, gy = grad(blur(h, .6) * 3)
    l = np.sqrt(gx ** 2 + gy ** 2 + 1)
    save(np.dstack([-gx / l * .5 + .5, -gy / l * .5 + .5, n01(spectral(n, 2, 42, 6))]), 't/grain.webp', 85)


ALL = [sand, dune, gravel, cliff, rock, soil, hull, wall, deck, canvas, quilt, foil, carpet, walnut, plaster, concrete, ceiling, acoustic, wear, grain]

if __name__ == '__main__':
    for f in ALL:
        if len(sys.argv) < 3 or f.__name__ in sys.argv[2:]: f()
