"""Tileable PBR surface layers for the shared world shader (js/fleet/surf.js).

  python3 tests/spaceballs/fleet/surfaces.py [cache dir] [--preview out.jpg]

Writes assets/fleet/surf_{a,n,r}.webp and js/fleet/layers.js. Each image is a grid of square tiles:
  a  albedo (sRGB), normalised so its mean is 0.5 linear and vertex tint sets the colour
  n  normal x, normal y, height (1 = top of the relief)
  r  roughness offset (0.5 = none), mask (emission or bare metal), cavity
Procedural layers are generated here; scanned layers come from Poly Haven (CC0).
"""
import sys, os, json, math, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.normpath(os.path.join(HERE, '../../../games/spaceballs'))
CACHE = next((a for a in sys.argv[1:] if not a.startswith('--') and not a.endswith('.jpg')), '/tmp/spaceballs-src')
N = 512


# ------------------------------------------------------------------ helpers
def rng(s): return np.random.default_rng(s)


def noise(n=N, f=8, seed=0, aniso=(1, 1)):
    """Tileable band-limited noise in 0..1 with about f cycles per tile."""
    r = rng(seed)
    w = r.standard_normal((n, n))
    k = np.fft.fftfreq(n) * n
    fy, fx = k[:, None] * aniso[1], k[None, :] * aniso[0]
    rr = np.sqrt(fx ** 2 + fy ** 2)
    band = np.exp(-(rr / f) ** 2) * (1 - np.exp(-(rr / (f * .35)) ** 2))
    a = np.fft.ifft2(np.fft.fft2(w) * band).real
    a = (a - a.mean()) / (a.std() + 1e-9)
    return np.clip(a * .2 + .5, 0, 1).astype(np.float32)


def fbm(n=N, f=4, seed=0, oct=5, gain=.55, aniso=(1, 1)):
    t = np.zeros((n, n), np.float32); a = 1; s = 0
    for i in range(oct):
        if f * 2 ** i > n / 2: break
        t += (noise(n, f * 2 ** i, seed * 31 + i, aniso) - .5) * a; s += a * a; a *= gain
    return np.clip(t / math.sqrt(s) * 1.1 + .5, 0, 1)


def blur(a, s): return ndimage.gaussian_filter(a, s, mode='wrap')


def grid(n=N):
    y, x = np.mgrid[0:n, 0:n].astype(np.float32) / n
    return x, y


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def gray(a): return np.repeat(a[..., None], 3, -1)


def cavity(h, s=6): return np.clip((blur(h, s) - h) * 4, 0, 1)


class L:
    """A layer under construction."""
    def __init__(self, alb=None, h=None, rough=None, mask=None, nrm=None, bump=4.0, cav=None, keep=False):
        z = np.zeros((N, N), np.float32)
        self.alb = np.full((N, N, 3), .5, np.float32) if alb is None else (gray(alb) if alb.ndim == 2 else alb).astype(np.float32)
        self.h = (z + 1) if h is None else h.astype(np.float32)
        self.rough = z if rough is None else rough.astype(np.float32)
        self.mask = z if mask is None else mask.astype(np.float32)
        self.nrm = nrm; self.bump = bump; self.cav = cav; self.keep = keep


def normals(h, k):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    # image rows run down; +v runs up
    n = np.stack([-dx, dy, np.ones_like(h)], -1)
    return n / np.linalg.norm(n, axis=-1, keepdims=True)


class Canvas:
    """Draws wrapped rectangles and discs into height, tone and mask fields."""
    def __init__(self, base=.5, tone=1.0):
        self.h = np.full((N, N), base, np.float32); self.t = np.full((N, N), tone, np.float32)
        self.r = np.zeros((N, N), np.float32); self.m = np.zeros((N, N), np.float32)
        self.c = None

    def _ix(self, x, y, w, h):
        x, y, w, h = int(round(x)), int(round(y)), max(1, int(round(w))), max(1, int(round(h)))
        return np.ix_((np.arange(h) + y) % N, (np.arange(w) + x) % N), w, h

    def rect(self, x, y, w, h, z=None, tone=None, bev=2, rough=None, mask=None, add=False, mode='set'):
        ix, w, h = self._ix(x, y, w, h)
        if z is not None:
            yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
            d = np.minimum(np.minimum(xx, w - 1 - xx), np.minimum(yy, h - 1 - yy)) + .5
            e = np.clip(d / max(bev, .01), 0, 1) if bev else np.ones_like(d)
            cur = self.h[ix]
            tgt = cur + z if add else z
            v = cur + (tgt - cur) * e
            self.h[ix] = np.maximum(cur, v) if mode == 'max' else v
        if tone is not None: self.t[ix] = tone
        if rough is not None: self.r[ix] = rough
        if mask is not None: self.m[ix] = mask

    def disc(self, cx, cy, rad, z=None, tone=None, bev=2, dome=0, rough=None, mask=None, inner=0, add=False):
        R = int(math.ceil(rad)) + 1
        ix, w, h = self._ix(cx - R, cy - R, 2 * R, 2 * R)
        yy, xx = np.mgrid[0:h, 0:w].astype(np.float32) - R + .5
        d = np.sqrt(xx ** 2 + yy ** 2)
        inside = (d < rad) & (d >= inner)
        if z is not None:
            e = np.clip((rad - d) / max(bev, .01), 0, 1)
            if inner: e = np.minimum(e, np.clip((d - inner) / max(bev, .01), 0, 1))
            cur = self.h[ix]
            tgt = (cur + z if add else np.full_like(cur, z)) + dome * np.sqrt(np.clip(1 - (d / rad) ** 2, 0, 1))
            self.h[ix] = cur + (tgt - cur) * e
        for f, v in ((self.t, tone), (self.r, rough), (self.m, mask)):
            if v is not None:
                cur = f[ix]; cur[inside] = v; f[ix] = cur

    def pipe(self, x, y, length, rad, z, horiz=True, tone=None, rise=.2):
        L_, R = int(length), int(rad)
        w, h = (L_, 2 * R) if horiz else (2 * R, L_)
        ix, w, h = self._ix(x, y, w, h)
        yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
        d = ((yy if horiz else xx) + .5 - R) / R
        prof = z + rise * np.sqrt(np.clip(1 - d * d, 0, 1))
        cur = self.h[ix]; top = prof > cur
        self.h[ix] = np.where(top, prof, cur)
        if tone is not None: self.t[ix] = np.where(top, tone, self.t[ix])


def split(r, x, y, w, h, minsz, out, depth=0, stop=.12):
    if (w < minsz * 2 and h < minsz * 2) or (depth > 2 and r.random() < stop):
        out.append((x, y, w, h)); return
    vert = w > h if abs(w - h) > minsz * .5 else r.random() < .5
    if vert and w < minsz * 2: vert = False
    if not vert and h < minsz * 2: vert = True
    k = r.uniform(.3, .7)
    if vert:
        a = int(w * k); split(r, x, y, a, h, minsz, out, depth + 1, stop); split(r, x + a, y, w - a, h, minsz, out, depth + 1, stop)
    else:
        a = int(h * k); split(r, x, y, w, a, minsz, out, depth + 1, stop); split(r, x, y + a, w, h - a, minsz, out, depth + 1, stop)


def cells(seed, minsz, stop=.12, pre=2):
    r = rng(seed); out = []; s = N // pre
    for i in range(pre):
        for j in range(pre): split(r, i * s, j * s, s, s, minsz, out, 0, stop)
    return out, r


def finish_hard(c, seed, grime=.5, bump=5, streak=.3, cavk=1.0):
    h = c.h
    cav = np.clip(cavity(h, 3) * .7 + cavity(h, 10) * .8, 0, 1) * cavk
    n1 = fbm(N, 4, seed); n2 = fbm(N, 32, seed + 1, 3); st = fbm(N, 6, seed + 2, 4, aniso=(.15, 2.5))
    edge = np.clip((h - blur(h, 2)) * 6, 0, 1)
    t = c.t * (1 - .55 * cav) * (1 + (n1 - .5) * .35 * grime * 2) * (1 + (n2 - .5) * .12)
    t *= 1 - streak * ss(.55, .85, st) * grime
    t += edge * .12
    rough = c.r + cav * .25 + (n1 - .5) * .3 * grime - edge * .15
    return L(t, h, rough, c.m, bump=bump, cav=cav)


# ------------------------------------------------------------------ procedural layers
def paint():
    n1 = fbm(N, 6, 1); n2 = fbm(N, 64, 2, 3); n3 = noise(N, 160, 3)
    h = .8 + (n2 - .5) * .15 + (n3 - .5) * .1
    return L(1 + (n1 - .5) * .08 + (n2 - .5) * .04, h, (n1 - .5) * .2 + (n2 - .5) * .08, bump=.5, cav=h * 0)


def hull():
    """Broad armour plating: a few large plates, fine engraved lines, scattered small fittings."""
    c = Canvas(.62, .8)
    cs, r = cells(11, 90, .35, 2)
    for x, y, w, h in cs:
        z = r.uniform(.8, .9); tone = r.uniform(.93, 1.05) if r.random() > .15 else r.uniform(.84, .9)
        c.rect(x + 1, y + 1, w - 2, h - 2, z, tone, bev=2, rough=r.uniform(-.08, .08))
        # engraved sub-panels
        sub = []; split(r, x + 6, y + 6, w - 12, h - 12, 28, sub, 0, .4)
        for sx, sy, sw, sh in sub:
            k = r.random()
            if k < .3:
                c.rect(sx, sy, sw, sh, z - .06, tone * .93, bev=1); c.rect(sx + 1, sy + 1, sw - 2, sh - 2, z, tone * r.uniform(.96, 1.03), bev=1)
            elif k < .4 and sw > 30 and sh > 24:
                for i in range(sy + 6, sy + sh - 8, 5): c.rect(sx + 6, i, min(sw - 12, 40), 2, z - .2, tone * .6, bev=1)
            elif k < .55:
                for _ in range(r.integers(3, 9)):
                    bw, bh = r.integers(3, 12), r.integers(3, 10)
                    c.rect(sx + r.integers(2, max(3, sw - bw - 2)), sy + r.integers(2, max(3, sh - bh - 2)), bw, bh, z + r.uniform(.03, .1), tone * r.uniform(.85, 1.05), bev=1)
            elif k < .62:
                c.disc(sx + sw / 2, sy + sh / 2, min(sw, sh) * .3, z - .08, tone * .9, bev=1.5); c.disc(sx + sw / 2, sy + sh / 2, min(sw, sh) * .25, z + .03, tone, bev=1.5)
        if r.random() < .5:
            for i in range(x + 8, x + w - 6, 10): c.disc(i, y + 5, 1.3, z + .03, tone * .92, bev=1)
    return finish_hard(c, 12, .7, 4, .7, .6)


def greeble():
    c = Canvas(.12, .45)
    r = rng(21)
    cs, _ = cells(22, 24, .05, 4)
    for x, y, w, h in cs:
        z = r.uniform(.2, .6); tone = r.uniform(.7, 1.1)
        c.rect(x + 1, y + 1, w - 2, h - 2, z, tone, bev=2, rough=r.uniform(-.12, .12))
        k = r.random()
        if k < .2:
            horiz = w > h
            for i in range(3, (h if horiz else w) - 4, 5):
                if horiz: c.rect(x + 3, y + i, w - 6, 3, z + .12, tone * .9, bev=1)
                else: c.rect(x + i, y + 3, 3, h - 6, z + .12, tone * .9, bev=1)
        elif k < .32:
            rad = min(w, h) * .38; c.disc(x + w / 2, y + h / 2, rad, z + .1, tone * 1.05, dome=.25)
        else:
            for _ in range(int(w * h / 180) + 1):
                bw, bh = int(r.integers(3, 16)), int(r.integers(3, 16))
                c.rect(x + r.integers(0, max(1, w - bw)), y + r.integers(0, max(1, h - bh)), bw, bh, min(1, z + r.uniform(.05, .35)), tone * r.uniform(.7, 1.2), bev=1.2, mode='max')
    for _ in range(14):
        horiz = r.random() < .6; rad = int(r.integers(2, 6)); z = r.uniform(.45, .7)
        x, y, ln = r.integers(0, N), r.integers(0, N), r.integers(80, 300)
        for j in range(r.integers(1, 4)):
            o = j * (rad * 2 + 2)
            c.pipe(x + (0 if horiz else o), y + (o if horiz else 0), ln, rad, z, horiz, r.uniform(.7, 1.15), .15)
    for _ in range(10):
        c.disc(r.integers(0, N), r.integers(0, N), r.uniform(8, 20), .7, 1.05, dome=.28)
    c.h = np.clip(c.h, 0, 1)
    return finish_hard(c, 23, .7, 9, .4, 1.2)


def brushed():
    a = fbm(N, 8, 31, 5, aniso=(12, .08)); b = noise(N, 200, 32, (30, .5)); n1 = fbm(N, 4, 33)
    v = (a - .5) * .7 + (b - .5) * .6
    return L(1 + v * .25, .8 + v * .2, v * .25 + (n1 - .5) * .2, bump=.5, cav=v * 0)


def siding():
    x, y = grid()
    k = 16; f = (y * k) % 1
    # lapped aluminium siding with a fine groove
    h = .55 + .4 * ss(0, .12, f) * (1 - .5 * f) - .12 * np.exp(-((f - .55) / .03) ** 2)
    n1 = fbm(N, 4, 41); st = fbm(N, 5, 42, 4, aniso=(.2, 3)); n2 = fbm(N, 48, 43, 3)
    cav = cavity(h, 4)
    t = (1 - cav * .5) * (1 + (n1 - .5) * .12) * (1 - .12 * ss(.55, .9, st)) * (1 + (n2 - .5) * .06)
    return L(t, h, cav * .2 + (n1 - .5) * .2, bump=5, cav=cav)


def vent():
    x, y = grid()
    f = (y * 12) % 1
    h = np.where(f < .7, .3 + f, .15)
    frame = ((x * 2) % 1 < .04).astype(np.float32)
    h = np.maximum(h, frame)
    h = blur(h, .8); cav = cavity(h, 6)
    t = (.35 + .65 * h) * (1 + (fbm(N, 8, 51) - .5) * .3)
    return L(t, h, cav * .2, bump=6, cav=cav)


def tread():
    x, y = grid(); k = 8
    u, v = (x * k) % 1 - .5, (y * k) % 1 - .5
    par = ((np.floor(x * k) + np.floor(y * k)) % 2) * 2 - 1
    a, b = (u + v * par) * .707, (u - v * par) * .707
    d = np.minimum(np.abs(b - .13), np.abs(b + .13))
    bar = ss(.07, .03, d) * ss(.36, .28, np.abs(a))
    seam = ss(.012, .004, np.minimum(np.minimum(x, 1 - x), np.minimum(y, 1 - y)))
    h = .6 + .4 * bar - .5 * seam
    n1 = fbm(N, 6, 61); n2 = fbm(N, 40, 62, 3)
    cav = cavity(h, 4)
    t = (1 - cav * .5) * (1 + bar * .15) * (1 + (n1 - .5) * .4) * (1 + (n2 - .5) * .15)
    return L(t, h, -bar * .15 + cav * .2 + (n1 - .5) * .3, bump=5, cav=cav)


def windows():
    """Hull plating with rows of lit windows (mask = light)."""
    c = Canvas(.62, .8); r = rng(71)
    cs, _ = cells(72, 64, .3)
    for x, y, w, h in cs:
        z = r.uniform(.8, .9); tone = r.uniform(.92, 1.05)
        c.rect(x + 1, y + 1, w - 2, h - 2, z, tone, bev=2)
        for j in range(y + 10, y + h - 12, 14):
            if r.random() < .5: continue
            on = r.random() < .5; i = x + 8
            while i < x + w - 12:
                if r.random() < .15: on = not on
                lit = on and r.random() < .8
                c.rect(i, j, 4, 3, z - .1, .5 if not lit else 1.0, bev=1, mask=r.uniform(.4, 1) if lit else 0)
                i += 7
    return finish_hard(c, 73, .5, 5)


def plaid():
    x, y = grid()
    def bands(t, spec):
        o = np.zeros_like(t)
        for a, b, v in spec: o = np.where(((t * 2) % 1 >= a) & ((t * 2) % 1 < b), v, o)
        return o
    spec = [(0, .3, 1), (.42, .47, 2), (.6, .75, 3), (.85, .87, 2)]
    A, B = bands(x, spec), bands(y, spec)
    pal = np.array([[.55, .12, .1], [.12, .2, .14], [.85, .75, .5], [.15, .15, .3]], np.float32)
    weave = ((np.floor(x * 128) + np.floor(y * 128)) % 2)
    col = np.where(weave[..., None] > 0, pal[A.astype(int)], pal[B.astype(int)])
    col = (col * .6 + (pal[A.astype(int)] + pal[B.astype(int)]) * .2) ** 2.2
    n = fbm(N, 32, 81, 3)
    h = .7 + .2 * np.sin(x * math.pi * 256) * np.sin(y * math.pi * 256) + (fbm(N, 4, 82) - .5) * .5
    return L(col * (1 + (n - .5) * .3)[..., None], np.clip(h, 0, 1), (n - .5) * .1, bump=2, keep=True)


def tapestry():
    """Woven floral tapestry for the princess's matched luggage: cabbage roses and leaves on oatmeal."""
    S = 3; W = N * S; r = rng(91)
    im = Image.new('RGB', (W, W), (222, 208, 184)); d = ImageDraw.Draw(im)
    hm = Image.new('L', (W, W), 90); e = ImageDraw.Draw(hm)
    def sh(c, k): return tuple(int(max(0, min(255, v * k))) for v in c)
    def poly(pts, c, z=160):
        xs = [p[0] for p in pts]; ys = [p[1] for p in pts]
        for ox in (-W, 0, W):
            if max(xs) + ox < 0 or min(xs) + ox > W: continue
            for oy in (-W, 0, W):
                if max(ys) + oy < 0 or min(ys) + oy > W: continue
                q = [(x + ox, y + oy) for x, y in pts]; d.polygon(q, fill=c); e.polygon(q, fill=z)
    def petal(cx, cy, a, ln, wd, off=0.):
        ca, sa = math.cos(a), math.sin(a); P = []
        for i in range(13):
            t = i / 12; w = wd * math.sin(math.pi * t) ** .8; P.append((off + t * ln, w))
        P += [(x, -y) for x, y in P[-2:0:-1]]
        return [(cx + x * ca - y * sa, cy + x * sa + y * ca) for x, y in P]
    def disc(cx, cy, rad, c, z=160): poly([(cx + rad * math.cos(i * .4), cy + rad * math.sin(i * .4)) for i in range(16)], c, z)
    greens = [(128, 138, 100), (112, 124, 96), (146, 148, 108), (122, 134, 116)]
    def leaf(cx, cy, a, ln):
        g = greens[r.integers(4)]; k = r.uniform(.85, 1.15)
        poly(petal(cx, cy, a, ln, ln * .3), sh(g, k * .8), 130); poly(petal(cx, cy, a + .05, ln * .9, ln * .2), sh(g, k * 1.1), 150)
        poly(petal(cx, cy, a, ln * .85, ln * .03), sh(g, k * 1.45), 160)
    def rose(cx, cy, R, c):
        for ring in range(5):
            f = 1 - ring * .19; n = 7 - ring; a0 = r.uniform(0, 6)
            for i in range(n):
                a = a0 + i * 6.283 / n + r.uniform(-.2, .2)
                poly(petal(cx, cy, a, R * f, R * f * .62), sh(c, .78 + ring * .02), 170 + ring * 12)
                poly(petal(cx, cy, a, R * f * .8, R * f * .52, R * f * .16), sh(c, 1.18 - ring * .1), 180 + ring * 12)
                poly(petal(cx, cy, a, R * f * .5, R * f * .36, R * f * .1), sh(c, .95 - ring * .08), 180 + ring * 12)
        disc(cx, cy, R * .13, sh(c, .55), 230)
    def daisy(cx, cy, R, c):
        a0 = r.uniform(0, 6)
        for i in range(6): poly(petal(cx, cy, a0 + i * 1.047, R, R * .4), sh(c, r.uniform(.85, 1.1)), 170)
        disc(cx, cy, R * .3, (190, 140, 50), 200)
    roses = [(196, 112, 112), (214, 150, 146), (184, 98, 104), (226, 178, 166), (204, 128, 112)]
    small = [(140, 146, 176), (214, 184, 120), (236, 226, 206), (176, 136, 156)]
    # scattered sprigs fill the ground
    for _ in range(170):
        x, y = r.uniform(0, W, 2); a = r.uniform(0, 6.3); ln = r.uniform(60, 120)
        for i in range(3): leaf(x + math.cos(a) * i * ln * .5, y + math.sin(a) * i * ln * .5, a + (i % 2 - .5) * 1.4, ln * r.uniform(.6, 1))
    for _ in range(110):
        x, y = r.uniform(0, W, 2); daisy(x, y, r.uniform(18, 30), small[r.integers(4)])
    k = 5; st = W / k
    for i in range(k):
        for j in range(k):
            cx = (i + .5 + (j % 2) * .4) * st + r.uniform(-50, 50); cy = (j + .5) * st + r.uniform(-50, 50)
            for q in range(11): leaf(cx, cy, q * .57 + r.uniform(-.2, .2), r.uniform(100, 150))
            a = r.uniform(0, 6.3)
            rose(cx + math.cos(a) * 85, cy + math.sin(a) * 85, r.uniform(45, 58), roses[r.integers(5)])
            rose(cx + math.cos(a + 2.3) * 90, cy + math.sin(a + 2.3) * 90, r.uniform(36, 46), roses[r.integers(5)])
            rose(cx, cy, r.uniform(68, 84), roses[r.integers(5)])
    col = (np.asarray(im.resize((N, N), Image.LANCZOS), np.float32) / 255) ** 2.2
    hgt = np.asarray(hm.resize((N, N), Image.LANCZOS), np.float32) / 255
    x, y = grid(); weave = np.sin(x * math.pi * 256) * np.sin(y * math.pi * 256)
    n = fbm(N, 8, 91); n2 = fbm(N, 90, 92, 2)
    lum = (col * [.3, .6, .1]).sum(-1, keepdims=True); col = (lum + (col - lum) * .62) * np.array([1.08, 1.04, .96], np.float32)
    col = col * (1 + (n - .5) * .25 + weave * .12 + (n2 - .5) * .3)[..., None]
    return L(col, np.clip(.4 + blur(hgt, 1.2) * .45 + weave * .1, 0, 1), (n - .5) * .15, bump=2.5, keep=True)


def fur():
    a = fbm(N, 16, 101, 5, aniso=(.25, 3)); b = noise(N, 180, 102, (.3, 4)); n1 = fbm(N, 4, 103)
    v = (a - .5) + (b - .5) * .6
    return L(1 + v * .25 + (n1 - .5) * .2, np.clip(.7 + v * .4, 0, 1), v * .2, bump=1.0, cav=v * 0)


def scales():
    """Overlapping armour shingles, for the maid's gown."""
    c = Canvas(.3, .6); r = rng(111)
    rows, cols = 8, 6; hh, ww = N / rows, N / cols
    for j in range(rows):
        for i in range(cols):
            x = i * ww + (ww / 2 if j % 2 else 0); y = j * hh
            tone = r.uniform(.85, 1.1)
            c.rect(x + 2, y + 2, ww - 4, hh - 4, .8 + r.uniform(0, .1), tone, bev=4, rough=r.uniform(-.1, .1))
            c.rect(x + 12, y + 12, ww - 24, hh - 24, .72, tone * .92, bev=3)
            for q in (8, ww - 8): c.disc(x + q, y + 8, 2.5, .95, 1.1, bev=1)
    return finish_hard(c, 112, .6, 6, .6)


def rubber():
    x, y = grid()
    n = fbm(N, 60, 121, 3); n1 = fbm(N, 6, 122)
    return L(1 + (n - .5) * .2 + (n1 - .5) * .2, .7 + (n - .5) * .4, (n1 - .5) * .2, bump=.8, cav=n * 0)


def tyre():
    x, y = grid()
    # v around? tread blocks across u, circumference along v
    f = (y * 16 + np.abs(x - .5) * 2) % 1
    groove = ss(.08, .18, f) * ss(1, .92, f) * ss(.03, .08, np.abs(((x * 4 + .5) % 1) - .5))
    h = .3 + .7 * groove
    h = blur(h, 1)
    n = fbm(N, 20, 131)
    return L((.5 + .5 * h) * (1 + (n - .5) * .4), h, (n - .5) * .2, bump=5, cav=1 - h)


def chisel():
    """Gouged, hammered stone for the temple idol: overlapping scoops with sharp ridges between."""
    from scipy.spatial import cKDTree
    r = rng(141); x, y = grid()
    wx = (x + (fbm(N, 6, 142, 3) - .5) * .05) % 1; wy = (y + (fbm(N, 6, 143, 3) - .5) * .05) % 1
    def scoops(n, ax=1.):
        pts = r.uniform(0, 1, (n, 2)); tree = cKDTree(pts * [1, ax], boxsize=[1, ax])
        d, i = tree.query(np.stack([wx.ravel(), wy.ravel() * ax], 1), k=2)
        k = math.sqrt(n * ax)
        return (d[:, 0] * k).reshape(N, N), ((d[:, 1] - d[:, 0]) * k).reshape(N, N), i[:, 0].reshape(N, N)
    d, e, i = scoops(420, .7); d2, e2, _ = scoops(1600)
    depth = r.uniform(.6, 1.2, 420)[i]
    h = np.clip(d * 1.1, 0, 1) ** 1.5 * depth * .75 + np.clip(d2, 0, 1) * .2 + (fbm(N, 40, 144, 3) - .5) * .3
    h = blur(h, .8); h = (h - h.min()) / (h.max() - h.min())
    n1 = fbm(N, 5, 145); n2 = fbm(N, 60, 146, 2)
    alb = (.72 + h * .5) * (1 + (n1 - .5) * .35 + (n2 - .5) * .2)
    return L(alb, h, (.5 - h) * .3, bump=7, cav=np.clip((.5 - h) * 1.5, 0, 1))


# ------------------------------------------------------------------ scanned layers
def get(url, path=None):
    if path and os.path.exists(path) and os.path.getsize(path): return path
    req = urllib.request.Request(url, headers={'User-Agent': 'spaceballs-build/1.0'})
    for i in range(4):
        try: data = urllib.request.urlopen(req, timeout=120).read(); break
        except Exception:
            if i == 3: raise
    if not path: return json.loads(data)
    import threading
    os.makedirs(os.path.dirname(path), exist_ok=True); tmp = f'{path}.{os.getpid()}.{threading.get_ident()}'; open(tmp, 'wb').write(data); os.replace(tmp, path)
    return path


ACG = {'Diffuse': 'Color', 'nor_gl': 'NormalGL', 'Displacement': 'Displacement', 'Rough': 'Roughness', 'AO': 'AmbientOcclusion', 'Metal': 'Metalness', 'Opacity': 'Opacity'}


def maps(src, res='1k'):
    """Paths of a scanned material's maps, keyed Diffuse, nor_gl, Displacement, arm or Rough, AO, Metal.
    `src` is a Poly Haven id, or 'acg:<id>' for ambientCG. Both are CC0."""
    if src.startswith('acg:'):
        import zipfile, glob
        i = src[4:]; d = f'{CACHE}/acg/{i}' + ('' if res == '1k' else '_' + res)
        if not glob.glob(f'{d}/*_Color.jpg'):
            z = get(f'https://ambientcg.com/get?file={i}_{res.upper()}-JPG.zip', d + '.zip')
            with zipfile.ZipFile(z) as Z: Z.extractall(d, [n for n in Z.namelist() if n.endswith('.jpg') and '/' not in n])
        return {k: g[0] for k, v in ACG.items() if (g := glob.glob(f'{d}/*_{v}.jpg'))}
    f = json.load(open(get(f'https://api.polyhaven.com/files/{src}', f'{CACHE}/tex/{src}.json'))); out = {}
    for k in ('Diffuse', 'nor_gl', 'arm', 'Displacement', 'Rough', 'AO', 'Metal'):
        kk = k if k in f else (next((q for q in f if q.lower().startswith('col')), None) if k == 'Diffuse' else None)
        if kk and res in f[kk]:
            e = f[kk][res]; e = e.get('jpg') or e.get('png')
            out[k] = get(e['url'], f'{CACHE}/tex/{src}_{kk}{"" if res == "1k" else "_" + res}.{e["url"].rsplit(".", 1)[1]}')
    return out


def scan(src, sat=0.0, contrast=1.0, rep=1, relief=1.0, drift=0, flat=False, keep=False, rot=False):
    f = maps(src)
    def m(k, mode='RGB'):
        if k not in f: return None
        im = Image.open(f[k]).convert(mode)
        if rot: im = im.rotate(90)
        s = N // rep; a = np.asarray(im.resize((s, s), Image.LANCZOS), np.float32) / 255
        return np.tile(a, (rep, rep, 1) if a.ndim == 3 else (rep, rep))
    D = m('Diffuse'); Nn = m('nor_gl'); A = m('arm'); H = m('Displacement', 'L')
    if A is None:
        R = m('Rough', 'L'); R = np.full((N, N), .7, np.float32) if R is None else R
        O = m('AO', 'L'); O = np.ones((N, N), np.float32) if O is None else O
        Mt = m('Metal', 'L') if src.startswith('acg:') else None
        A = np.stack([O, R, O * 0 if Mt is None else Mt], -1)
    lin = D ** 2.2 * (.5 + .5 * A[..., :1])
    g = (lin * [.3, .6, .1]).sum(-1, keepdims=True)
    mean = g.mean()
    if not keep:
        lin = g + (lin - g) * sat
        lin = mean + (lin - mean) * contrast
        lin = np.maximum(lin, mean * .08)
    nrm = Nn * 2 - 1
    if rot: nrm = np.stack([-nrm[..., 1], nrm[..., 0], nrm[..., 2]], -1)
    nrm[..., :2] *= relief
    if H is None or flat: h = np.full((N, N), .8, np.float32) + (g[..., 0] / mean - 1) * .05
    else:
        h = blur(H, 1.2)
        if drift: h = h - blur(h, N / drift)
        lo, hi = np.percentile(h, [2, 85]); h = np.clip((h - lo) / max(hi - lo, 1e-3), 0, 1)
    rough = (A[..., 1] - A[..., 1].mean()) * 1.2
    return L(lin, h, rough, nrm=nrm, cav=np.clip((1 - A[..., 0]) * 1.5, 0, 1), keep=keep)


# ------------------------------------------------------------------ wear sheet
def wear(path):
    """r: blotchy grime, g: scratches and chips, b: vertical streaks."""
    n = 512
    g = fbm(n, 3, 901, 6)
    g = np.clip((g - .5) * 1.6 + .5, 0, 1)
    S = 2; im = Image.new('L', (n * S, n * S), 0); d = ImageDraw.Draw(im); r = rng(902)
    for _ in range(170):
        x, y = r.uniform(0, n * S, 2); a = r.uniform(0, math.pi) if r.random() < .5 else r.normal(.3, .25); ln = r.uniform(10, 120) * S
        v = int(r.uniform(80, 255))
        for ox in (-n * S, 0, n * S):
            for oy in (-n * S, 0, n * S):
                d.line([x + ox, y + oy, x + ox + math.cos(a) * ln, y + oy + math.sin(a) * ln], fill=v, width=int(r.integers(1, 3)))
    sc = np.asarray(im.resize((n, n), Image.LANCZOS), np.float32) / 255
    chips = ss(.68, .74, fbm(n, 24, 903, 4)) * ss(.45, .6, fbm(n, 5, 904))
    st = fbm(n, 5, 905, 5, aniso=(.12, 3)); st = ss(.5, .85, st) * ss(.3, .6, fbm(n, 3, 906))
    out = np.stack([g, np.maximum(sc, chips * .8), st], -1)
    Image.fromarray((out * 255).astype(np.uint8)).save(path, quality=82, method=6)


# ------------------------------------------------------------------ packing
def srgb(a):
    a = np.clip(a, 0, 1); return np.where(a <= .0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - .055)


def pack(layers, out, cols=4, preview=None):
    names = list(layers); rows = math.ceil(len(names) / cols)
    A = np.zeros((rows * N, cols * N, 3), np.uint8); B = A.copy(); C = A.copy()
    meta = {}
    for i, k in enumerate(names):
        l = layers[k]
        alb = l.alb.astype(np.float32)
        lum = (alb * [.3, .6, .1]).sum(-1).mean()
        if l.keep: gain = 1.0
        else:
            # store with mean 0.4 linear; the shader multiplies back so tint 1 gives the tint
            alb = alb * (.4 / lum); gain = 2.5
            peak = np.percentile(alb, 99.5)
            if peak > 1: alb = alb / peak; gain *= peak
        nrm = l.nrm if l.nrm is not None else normals(l.h, l.bump)
        cav = l.cav if l.cav is not None else cavity(l.h, 5) * .5
        y, x = (i // cols) * N, (i % cols) * N
        q = lambda v: (np.clip(v, 0, 1) * 255 + .5).astype(np.uint8)
        A[y:y + N, x:x + N] = q(srgb(alb))
        B[y:y + N, x:x + N] = q(np.stack([nrm[..., 0] * .5 + .5, nrm[..., 1] * .5 + .5, l.h], -1))
        C[y:y + N, x:x + N] = q(np.stack([l.rough + .5, l.mask, cav], -1))
        meta[k] = [i, round(float(gain), 3)]
    os.makedirs(os.path.dirname(out), exist_ok=True)
    Image.fromarray(A).save(out + '_a.webp', quality=78, method=6)
    Image.fromarray(B).save(out + '_n.webp', quality=72, method=6)
    Image.fromarray(C).resize((cols * N // 2, rows * N // 2), Image.LANCZOS).save(out + '_r.webp', quality=80, method=6)
    if preview:
        # lit preview
        P = A.astype(np.float32) / 255; n = B.astype(np.float32) / 255 * 2 - 1
        sh = np.clip(.6 + (-n[..., 0] * .8 + n[..., 1] * .8) * 1.5, 0, 1.5)[..., None]
        Image.fromarray((np.clip(P * sh + (C[..., 1:2] / 255.) * [1, .7, .3], 0, 1) * 255).astype(np.uint8)).save(preview, quality=85)
    print(out, [os.path.getsize(out + s) // 1024 for s in ('_a.webp', '_n.webp', '_r.webp')], 'K')
    return {'cols': cols, 'rows': rows, 'size': N, 'layers': meta}


FLEET = {
    'paint': paint, 'hull': hull, 'greeble': greeble, 'brushed': brushed, 'siding': siding, 'vent': vent, 'tread': tread,
    'windows': windows, 'plaid': plaid, 'tapestry': tapestry, 'fur': fur, 'scales': scales, 'rubber': rubber, 'tyre': tyre,
    'cloth': lambda: scan('rough_linen', 0, 2.0, 1, 1.6, flat=True),
    'leather': lambda: scan('leather_white', 0, 1.6, 1, 1.4, flat=True),
    'stone': lambda: scan('sandstone_cracks', .3, 1.1, 1, 1.2, drift=4),
    'chisel': chisel,
    'wood': lambda: scan('oak_veneer_01', .5, 1.3, 1, 1.0, flat=True),
    'rust': lambda: scan('rust_coarse_01', 1, 1.0, 1, 1.0, drift=6, keep=True),
}


def build(table):
    with ThreadPoolExecutor(4) as ex: return dict(zip(table, ex.map(lambda f: f(), table.values())))


if __name__ == '__main__':
    pv = sys.argv[sys.argv.index('--preview') + 1] if '--preview' in sys.argv else None
    meta = pack(build(FLEET), f'{GAME}/assets/fleet/surf', 4, pv)
    wear(f'{GAME}/assets/fleet/wear.webp')
    open(f'{GAME}/js/fleet/layers.js', 'w').write('// Generated by tests/spaceballs/fleet/surfaces.py\nexport const LAYERS = ' + json.dumps(meta) + ';\n')
