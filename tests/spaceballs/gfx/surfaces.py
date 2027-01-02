# Builds the sci-fi and interior surface library, and the extra skies.
#   python3 tests/spaceballs/gfx/surfaces.py [cache dir] [name ...]
# Most surfaces are generated here; a few borrow grain from CC0 Poly Haven scans.
# Output per surface, in assets/gfx/tex/:
#   <n>.webp    colour with cavity occlusion folded in
#   <n>_n.webp  normal x, normal y, roughness
#   <n>_h.webp  height (white on top); for masked surfaces R height, G metalness, B emission
# js/gfx/baked2.js records mean albedo and the extra skies.
import os, sys, json, math
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import textures as T

GAME = T.GAME
OUT = f'{GAME}/assets/gfx/tex'
CACHE = sys.argv[1] if len(sys.argv) > 1 else '/tmp/spaceballs-src'
T.CACHE = CACHE

rng = np.random.default_rng(1)
N = 512
yy = xx = None


def setup(n, seed):
    global rng, N, yy, xx
    rng = np.random.default_rng(seed); N = n
    yy, xx = (np.mgrid[0:n, 0:n].astype(np.float32) + .5) / n


def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def u8(a): return (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)
def mix(a, b, t):
    a, b = np.asarray(a, np.float32), np.asarray(b, np.float32)
    if np.ndim(t) == 2 and (a.ndim in (1, 3) or b.ndim in (1, 3)): t = t[..., None]
    return a + (b - a) * t
def blur(a, s): return ndimage.gaussian_filter(a, s, mode='wrap') if s > 0 else a
def col(h): h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)
def full(v): return np.full((N, N), v, np.float32)
def rgb(c): return np.ones((N, N, 3), np.float32) * np.asarray(c, np.float32)


def fbm(base=4, oct=5, gain=.5, aniso=(1, 1)):
    """Tileable noise, unit deviation. aniso=(y, x): larger stretches along that axis."""
    f = np.fft.fftfreq(N) * N; fy, fx = f[:, None] * aniso[0], f[None, :] * aniso[1]; r = np.hypot(fx, fy)
    spec = np.fft.fft2(rng.standard_normal((N, N)))
    amp = np.where(r < base * .5, 0, (np.maximum(r, base) / base) ** (-1 - (1 - gain) * 2)) * (r < base * 2 ** oct)
    a = np.fft.ifft2(spec * amp).real.astype(np.float32)
    return (a - a.mean()) / (a.std() + 1e-9)


def white(s=0):
    a = blur(rng.standard_normal((N, N)).astype(np.float32), s); return a / (a.std() + 1e-9)


def cells(k, jitter=.9):
    """Tileable Worley noise: distance to nearest, gap to second, cell id."""
    pts = (np.indices((k, k)).reshape(2, -1).T + .5 + (rng.random((k * k, 2)) - .5) * jitter) / k
    from scipy.spatial import cKDTree
    d, i = cKDTree(pts % 1, boxsize=1).query(np.stack([yy.ravel(), xx.ravel()], 1) % 1, k=2)
    return (d[:, 0].reshape(N, N) * k).astype(np.float32), ((d[:, 1] - d[:, 0]).reshape(N, N) * k).astype(np.float32), i[:, 0].reshape(N, N)


def scan(src, kind='Diffuse', n=None):
    f = T.files(src) if not os.path.exists(f'{CACHE}/tex/{src}_{kind}.jpg') else None
    p = f'{CACHE}/tex/{src}_{kind}.jpg'
    if f is not None:
        if kind not in f: return None
        T.get(f[kind]['1k']['jpg']['url'], p)
    n = n or N
    return np.asarray(Image.open(p).convert('RGB').resize((n, n), Image.LANCZOS), np.float32) / 255


def grain(src, s=16):
    """High-passed luminance of a scan, unit deviation."""
    a = scan(src).mean(-1); a = a - blur(a, s); return a / (a.std() + 1e-9)


# ------------------------------------------------------------------ a painter for hard surfaces
class Plate:
    def __init__(s, h=.5, c=.7, r=.5, m=0.):
        s.h, s.c, s.r, s.m, s.e = full(h), full(c), full(r), full(m), full(0)
        s.tint = np.ones((N, N, 3), np.float32)

    def win(s, x, y, w, h, pad=0):
        x, y, w, h = int(round(x)), int(round(y)), int(round(w)), int(round(h))
        ix = (np.arange(x - pad, x + w + pad)) % N; iy = (np.arange(y - pad, y + h + pad)) % N
        ly, lx = np.mgrid[-pad:h + pad, -pad:w + pad].astype(np.float32) + .5
        return np.ix_(iy, ix), lx, ly, w, h

    def put(s, I, mask, h=None, c=None, r=None, m=None, e=None, add=False, tint=None):
        if h is not None: s.h[I] = s.h[I] + h * mask if add else s.h[I] * (1 - mask) + h * mask
        for k, v in (('c', c), ('r', r), ('m', m), ('e', e)):
            if v is not None: A = getattr(s, k); A[I] = A[I] * (1 - mask) + v * mask
        if tint is not None: s.tint[I] = s.tint[I] * (1 - mask[..., None]) + np.asarray(tint, np.float32) * mask[..., None]

    def box(s, x, y, w, h, z, bev=2., rad=0., **k):
        """A bevelled block whose top sits at z (or is raised by z with add=True)."""
        I, lx, ly, w, h = s.win(x, y, w, h)
        if w < 1 or h < 1: return
        qx = np.abs(lx - w / 2) - (w / 2 - rad); qy = np.abs(ly - h / 2) - (h / 2 - rad)
        d = -(np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0))
        mask = np.clip(d / max(bev, .5), 0, 1)
        s.put(I, mask, z, **k)

    def frame(s, x, y, w, h, t, z, bev=1.5, **k):
        I, lx, ly, w, h = s.win(x, y, w, h)
        d = np.minimum(np.minimum(lx, w - lx), np.minimum(ly, h - ly))
        mask = np.clip(np.minimum(d, t - d) / max(bev, .5), 0, 1)
        s.put(I, mask, z, **k)

    def disc(s, x, y, R, z, bev=1.5, dome=False, **k):
        R2 = int(math.ceil(R)) + 1
        I, lx, ly, w, h = s.win(x - R2, y - R2, 2 * R2, 2 * R2)
        d = R - np.hypot(lx - R2, ly - R2)
        mask = np.sqrt(np.clip(1 - ((R - d) / R) ** 2, 0, 1)) if dome else np.clip(d / max(bev, .5), 0, 1)
        s.put(I, mask, z, **k)

    def pipe(s, x, y, L, R, z, horiz=True, **k):
        w, h = (L, 2 * R) if horiz else (2 * R, L)
        I, lx, ly, w, h = s.win(x, y, w, h)
        t = ((ly if horiz else lx) - R) / R
        prof = np.sqrt(np.clip(1 - t * t, 0, 1))
        base = s.h[I].copy()
        s.put(I, (prof > 0).astype(np.float32), None, **k)
        s.h[I] = np.maximum(base, z - .25 + prof * .25 * min(1, R / 6 + .4)) if True else base

    def slats(s, x, y, w, h, n, z0, z1, horiz=True, **k):
        I, lx, ly, w, h = s.win(x, y, w, h)
        t = ((ly / h) if horiz else (lx / w)) * n % 1
        prof = ss(0, .15, t) * (1 - t * .8) * ss(1, .9, t)
        s.put(I, np.ones_like(t), z0 + (z1 - z0) * prof, **k)

    def rivets(s, x, y, w, h, step, R=2., z=.06, inset=6):
        nx, ny = max(1, int((w - 2 * inset) / step)), max(1, int((h - 2 * inset) / step))
        for i in range(nx + 1):
            for j in (y + inset, y + h - inset): s.disc(x + inset + i * (w - 2 * inset) / nx, j, R, z, dome=True, add=True)
        for i in range(1, ny):
            for j in (x + inset, x + w - inset): s.disc(j, y + inset + i * (h - 2 * inset) / ny, R, z, dome=True, add=True)


def split(x, y, w, h, lo, hi, out, bias=1.):
    """Recursive subdivision into panels."""
    if (w <= hi and h <= hi and rng.random() < .35 * bias) or (w < 2 * lo and h < 2 * lo):
        out.append((x, y, w, h)); return out
    if (w > h * rng.uniform(.7, 1.4) and w >= 2 * lo) or h < 2 * lo:
        k = int(rng.uniform(lo, w - lo)); split(x, y, k, h, lo, hi, out, bias); split(x + k, y, w - k, h, lo, hi, out, bias)
    else:
        k = int(rng.uniform(lo, h - lo)); split(x, y, w, k, lo, hi, out, bias); split(x, y + k, w, h - k, lo, hi, out, bias)
    return out


def cavity(h, s=4): return np.clip((blur(h, s) - h) * 4, 0, 1)
def edge(h, s=2): return np.clip((h - blur(h, s)) * 6, 0, 1)


def finish(P, ao=.55, wear=.25, grime=.12, streak=.08, chips=0.):
    """Occlusion, worn edges and grime over a painted plate."""
    h = P.h; k = N / 1024
    occ = np.clip(cavity(h, 3 * k + 1) * .7 + cavity(h, 12 * k + 2) * .8, 0, 1)
    ed = edge(h, 2 * k + .5) * ss(-.6, 1, fbm(24, 4))
    c = P.c * (1 - occ * ao)
    c = c + ed * wear * .5
    g = ss(-.5, 2, fbm(4, 6)); st = ss(.3, 2.2, fbm(6, 4, aniso=(10, .6)))
    c = c * (1 - g * grime - st * streak) * (1 + white(.7) * .012)
    r = P.r + g * .12 + occ * .15 - ed * .15 + fbm(16, 3) * .03
    m = np.clip(P.m + ed * wear * 2, 0, 1)
    if chips:
        ch = ss(1.6, 2.2, fbm(20, 4) + edge(h, 5 * k + 1) * 3) * chips
        c = mix(c, .85, ch); m = np.maximum(m, ch); r = mix(r, .3, ch)
    return c[..., None] * P.tint, r, h, m, P.e


# ------------------------------------------------------------------ hard surfaces
def hull():
    P = Plate(.35, .45, .6)
    for x, y, w, h in split(0, 0, N, N, 60, 300, []):
        z = rng.uniform(.6, .85); c = rng.uniform(.66, .8) if rng.random() > .12 else rng.uniform(.5, .6)
        r = rng.uniform(.38, .6); m = .25 if rng.random() > .15 else .8
        P.box(x + 2, y + 2, w - 4, h - 4, z, bev=3, c=c, r=r, m=m)
        kind = rng.random(); i = 14
        if kind < .22 and w > 90 and h > 90:  # access hatch
            hw, hh = w * rng.uniform(.35, .6), h * rng.uniform(.35, .6); hx, hy = x + (w - hw) * rng.uniform(.2, .8), y + (h - hh) * rng.uniform(.2, .8)
            P.box(hx - 2, hy - 2, hw + 4, hh + 4, z - .12, bev=1.5, rad=8, c=c * .6); P.box(hx, hy, hw, hh, z + .03, bev=2, rad=6, c=c * 1.05)
            P.box(hx + hw / 2 - 8, hy + hh - 12, 16, 5, z - .1, bev=1, c=.3)
        elif kind < .36 and w > 80 and h > 70:  # vent
            vw, vh = w * .6, h * .5; vx, vy = x + (w - vw) / 2, y + (h - vh) / 2
            P.box(vx - 4, vy - 4, vw + 8, vh + 8, z - .2, bev=2, c=.3)
            P.slats(vx, vy, vw, vh, max(3, int(vh / 9)), z - .3, z - .05, c=c * .8)
        elif kind < .55:  # raised sub plates
            for _ in range(rng.integers(1, 4)):
                sw, sh = w * rng.uniform(.2, .5), h * rng.uniform(.15, .45)
                P.box(x + i + rng.uniform(0, max(1, w - sw - 2 * i)), y + i + rng.uniform(0, max(1, h - sh - 2 * i)), sw, sh, min(1, z + rng.uniform(.06, .14)), bev=2.5, c=c * rng.uniform(.9, 1.08))
        elif kind < .68 and w > 100:  # engraved lines
            for j in range(rng.integers(2, 5)): P.box(x + i, y + i + j * 8, w * .5, 3, z - .1, bev=1, c=c * .7)
        elif kind < .72:  # painted marking
            t = [(1.15, .85, .75), (1.1, 1.03, .8), (.88, .95, 1.05)][rng.integers(3)]
            P.box(x + 4, y + h * .4, w - 8, max(8, h * .12), z, bev=1, tint=t)
        elif kind < .9 and w > 80 and h > 80:  # a pocket of machinery
            pw, ph = int(w * .55), int(h * .45); px, py = int(x + w * .2), int(y + h * .3)
            P.box(px, py, pw, ph, z - .25, bev=2, c=.35)
            for a, b, cw, ch in split(px + 3, py + 3, pw - 6, ph - 6, 8, 30, []):
                if rng.random() < .8: P.box(a + 1, b + 1, cw - 2, ch - 2, z - rng.uniform(.02, .15), bev=1.5, c=c * rng.uniform(.7, 1))
        else:  # fine engraved panel lines
            for a, b, cw, ch in split(x + 8, y + 8, w - 16, h - 16, 30, 120, []): P.frame(a, b, cw, ch, 3, z - .06, bev=1, c=c * .8)
        if rng.random() < .45: P.rivets(x, y, w, h, 22, 2.2, .07, 9)
        elif rng.random() < .5:
            for a in (x + 10, x + w - 10):
                for b in (y + 10, y + h - 10): P.disc(a, b, 3, -.08, add=True, c=c * .7)
    c, r, h, m, e = finish(P, wear=.3, grime=.14, streak=.1)
    return dict(c=c, r=r, h=h, m=m, bump=5)


def greeble():
    P = Plate(.08, .4, .6, .3)
    for x, y, w, h in split(0, 0, N, N, 90, 300, []):
        kind = rng.random()
        P.box(x + 3, y + 3, w - 6, h - 6, .18, bev=3, c=.5)
        if kind < .3:  # pipe run
            horiz = w > h; span = h if horiz else w; L = (w if horiz else h) - 8; o = 8
            while o < span - 20:
                R = int(rng.integers(4, 13)); R = min(R, int((span - o - 6) / 2))
                if R < 3: break
                z = rng.uniform(.5, .85); c = rng.uniform(.55, .85)
                px, py = (x + 4, y + o) if horiz else (x + o, y + 4)
                P.pipe(px, py, L, R, z, horiz, c=c, r=.4, m=.6)
                for q in range(int(rng.integers(10, 60)), L - 10, int(rng.integers(50, 120))):
                    if horiz: P.pipe(px + q, py - 2, 8, R + 2, z + .08, True, c=c * .8)
                    else: P.pipe(px - 2, py + q, 8, R + 2, z + .08, False, c=c * .8)
                o += 2 * R + int(rng.integers(2, 8))
        elif kind < .45:
            P.box(x + 10, y + 10, w - 20, h - 20, .6, bev=4, c=.75)
            P.slats(x + 20, y + 20, w - 40, h - 40, max(4, int((h - 40) / 10)), .3, .62, rng.random() < .5, c=.65)
        elif kind < .58:
            P.box(x + 8, y + 8, w - 16, h - 16, .45, bev=4, c=.7)
            R = min(w, h) * .32
            P.disc(x + w / 2, y + h / 2, R, .7, bev=4, c=.8); P.disc(x + w / 2, y + h / 2, R * .7, .55, bev=3, c=.55); P.disc(x + w / 2, y + h / 2, R * .4, .3, dome=True, add=True, c=.8)
        else:
            for a, b, cw, ch in split(x + 6, y + 6, w - 12, h - 12, 14, 90, [], .8):
                if rng.random() < .12: continue
                z = rng.uniform(.3, .95); c = rng.uniform(.55, .88); g = int(rng.integers(1, 4))
                if rng.random() < .15 and min(cw, ch) > 20: P.disc(a + cw / 2, b + ch / 2, min(cw, ch) / 2 - g, z, bev=3, c=c, m=.5)
                else:
                    P.box(a + g, b + g, cw - 2 * g, ch - 2 * g, z, bev=2.5, c=c, r=rng.uniform(.35, .65), m=.3 if rng.random() < .8 else .8)
                    if cw > 30 and ch > 30 and rng.random() < .6:
                        if rng.random() < .5: P.box(a + cw * .25, b + ch * .25, cw * .5, ch * .5, min(1, z + .1), bev=2, c=c * 1.05)
                        else: P.slats(a + 6, b + 6, cw - 12, ch - 12, max(2, int((ch - 12) / 7)), z - .12, z, c=c * .85)
    c, r, h, m, e = finish(P, ao=.7, wear=.3, grime=.1, streak=.05)
    c = c * (.6 + .4 * ss(0, .8, h))[..., None]
    return dict(c=c, r=r, h=h, m=m, bump=7)


def panel():
    """Clean interior wall cladding: tall panels, inset fields, a service strip."""
    P = Plate(.3, .35, .6)
    W = N // 4
    for i in range(4):
        x = i * W
        for y, h in ((0, 600), (600, 120), (720, 304)):
            c = .74 + rng.uniform(-.03, .03)
            P.box(x + 3, y + 3, W - 6, h - 6, .8, bev=5, rad=6, c=c, r=.42)
            if h == 600:
                if i % 2 == 0:
                    P.box(x + 28, y + 40, W - 56, h - 80, .62, bev=6, rad=14, c=c * .95)
                    P.box(x + 44, y + 56, W - 88, h - 112, .7, bev=4, rad=8, c=c)
                else:
                    P.box(x + 30, y + 60, W - 60, 150, .55, bev=4, rad=6, c=.4)
                    P.slats(x + 38, y + 68, W - 76, 134, 12, .4, .7, c=c * .9)
                    P.box(x + 30, y + 260, W - 60, 280, .7, bev=4, rad=8, c=c * .97)
                    P.box(x + W - 70, y + 380, 14, 50, .5, bev=2, rad=4, c=.3)
            elif h == 120:
                P.box(x + 12, y + 30, W - 24, 60, .5, bev=3, c=.45, m=.6, r=.35)
                for j in range(6): P.box(x + 24 + j * 36, y + 42, 24, 36, .68, bev=2, c=.6, m=.7, r=.35)
            else:
                P.box(x + 24, y + 30, W - 48, h - 60, .9, bev=6, rad=8, c=c)
            for a in (x + 16, x + W - 16):
                for b in (y + 16, y + h - 16): P.disc(a, b, 4, -.1, add=True, c=.5, m=.8)
    c, r, h, m, e = finish(P, ao=.5, wear=.15, grime=.05, streak=.03)
    return dict(c=c, r=r, h=h, m=m, bump=6)


def deckplate():
    P = Plate(.3, .3, .7, .4)
    S = N // 4
    for i in range(4):
        for j in range(4):
            x, y = i * S, j * S; c = rng.uniform(.62, .74); k = (i * 3 + j * 5) % 7
            P.box(x + 3, y + 3, S - 6, S - 6, .8, bev=4, c=c, r=rng.uniform(.35, .5), m=.55)
            if k == 0:
                P.box(x + 30, y + 30, S - 60, S - 60, .3, bev=3, c=.2)
                for q in range(14): P.box(x + 34 + q * 13.6, y + 34, 7, S - 68, .75, bev=1.5, c=c)
            elif k in (2, 5):
                P.box(x + 24, y + 24, S - 48, S - 48, .72, bev=3, c=c * .9, r=.6, m=.2)
                for a in range(10):
                    for b in range(10): P.disc(x + 38 + a * 20 + (b % 2) * 6, y + 38 + b * 20, 4, .08, dome=True, add=True)
            else:
                P.frame(x + 26, y + 26, S - 52, S - 52, 5, .68, c=c * .8)
                if k == 3: P.box(x + S / 2 - 30, y + 50, 60, 16, .55, bev=2, rad=6, c=.3)
            for a in (x + 14, x + S - 14):
                for b in (y + 14, y + S - 14): P.disc(a, b, 5, .1, dome=True, add=True, c=.8, m=.9)
    c, r, h, m, e = finish(P, ao=.6, wear=.35, grime=.12, streak=0)
    r = r - ss(0, 1.5, fbm(3, 4)) * .12
    return dict(c=c, r=r, h=h, m=m, bump=6)


def grate():
    P = Plate(0, .06, .9, 0)
    for i in range(32): P.box(i * 16 + 4, -4, 7, N + 8, .9, bev=2, c=.7, r=.4, m=.8)
    for j in range(8): P.box(-4, j * 64 + 28, N + 8, 6, .75, bev=1.5, c=.6, r=.45, m=.8)
    for j in (0, 256): P.box(-4, j - 8, N + 8, 16, 1, bev=3, c=.72, r=.4, m=.8)
    c, r, h, m, e = finish(P, ao=.5, wear=.3, grime=.15, streak=0)
    return dict(c=c, r=r, h=h, m=m, bump=6)


def tread():
    k = 8; u, v = xx * k, yy * k; fu, fv = u % 1 - .5, v % 1 - .5
    s = np.where((np.floor(u) + np.floor(v)) % 2 == 0, 1, -1)
    a, b = (fu + fv * s) * .707, (fu - fv * s) * .707
    d = np.hypot(np.maximum(np.abs(a) - .28, 0) * 1.2, b * 2.6)
    h = .3 + .6 * ss(.32, .16, d)
    g = grain('metal_plate', 10)
    c = (.62 + g * .04 + ss(.5, .9, h) * .15) * (1 - ss(0, 2, fbm(4, 5)) * .15)
    r = .45 - ss(.5, .9, h) * .15 + g * .04 + fbm(6, 4) * .06
    return dict(c=rgb(1) * c[..., None], r=r, h=h, bump=4)


def vent():
    P = Plate(.1, .12, .8)
    P.slats(0, 0, N, N, 16, .2, .9, c=.7, r=.45, m=.5)
    for x in (0, 256): P.box(x - 10, -4, 20, N + 8, 1, bev=3, c=.75, r=.4, m=.5)
    c, r, h, m, e = finish(P, ao=.6, wear=.2, grime=.1, streak=0)
    c = c * (.35 + .65 * ss(.15, .8, h))[..., None]
    return dict(c=c, r=r, h=h, m=m, bump=6)


def rivet():
    P = Plate(.4, .4, .6, .5)
    for j in range(4):
        for i in range(2):
            x, y = i * 256 + (j % 2) * 128, j * 128; c = rng.uniform(.62, .74)
            P.box(x + 1, y + 1, 254, 126, .7 + rng.uniform(-.05, .05), bev=3, c=c, r=rng.uniform(.4, .55), m=.6)
            P.rivets(x, y, 256, 128, 20, 3.2, .22, 10)
    P.h += fbm(8, 3) * .015
    c, r, h, m, e = finish(P, ao=.5, wear=.3, grime=.1, streak=.08)
    return dict(c=c, r=r, h=h, m=m, bump=5)


def ribs():
    """Ribbed siding, as on a motorhome or a bulkhead."""
    t = (yy * 16) % 1
    h = ss(0, .25, t) * ss(1, .7, t)
    h = h * .8 + .1
    seam = ss(3 / N, 0, np.abs(((xx * 2 + .5) % 1) - .5) / 2)
    h = h - seam * .3
    c = (.75 - seam * .3) * (.8 + .2 * h) * (1 - ss(0, 2, fbm(4, 5)) * .08)
    return dict(c=rgb(1) * c[..., None], r=.4 + fbm(8, 3) * .05 + (1 - h) * .1, h=h, bump=5)


def windows():
    """Plating with rows of lit ports, for distant hulls and towers."""
    P = Plate(.4, .4, .6, .3)
    for j in range(8):
        y = j * 64
        for x, _, w, _ in split(0, 0, N, 64, 60, 200, []):
            c = rng.uniform(.55, .75); P.box(x + 1, y + 1, w - 2, 62, .7 + rng.uniform(0, .15), bev=2, c=c, r=.5, m=.3)
            if rng.random() < .75:
                lit = rng.uniform(.3, .95); t = [(1, .85, .65), (.75, .88, 1), (1, .95, .9)][rng.integers(3)]
                for q in range(x + 8, x + w - 14, 12):
                    on = rng.random() < lit
                    P.box(q, y + 24, 8, 12, .5, bev=1, c=.9 if on else .15, e=rng.uniform(.5, 1) if on else 0, tint=t if on else (1, 1, 1), r=.2)
    c, r, h, m, e = finish(P, ao=.5, wear=.2, grime=.1, streak=.05)
    c = mix(c, P.tint * P.c[..., None], (e > .1).astype(np.float32))
    return dict(c=c, r=r, h=h, m=m, e=e, bump=5)


def console():
    """Banks of switches, lamps and readouts."""
    P = Plate(.4, .3, .6)
    pal = [(1, .25, .15), (1, .7, .2), (.3, 1, .4), (.35, .65, 1), (1, .95, .85)]
    for x, y, w, h in split(0, 0, N, N, 80, 200, []):
        P.box(x + 2, y + 2, w - 4, h - 4, .6, bev=3, c=.42, r=.5, m=.2)
        kind = rng.random()
        if kind < .45:
            s = int(rng.choice([12, 16, 20])); pc = pal[rng.integers(5)]
            for a in range(x + 12, x + w - s - 6, s):
                for b in range(y + 12, y + h - s - 6, s):
                    t = pc if rng.random() < .7 else pal[rng.integers(5)]; on = rng.random() < .6
                    P.box(a, b, s - 4, s - 4, .8, bev=1.5, rad=2, c=1 if on else .35, tint=t, e=1 if on else 0, r=.25)
        elif kind < .65:
            P.box(x + 10, y + 10, w - 20, h - 20, .5, bev=2, rad=6, c=.08, r=.15)
            t = pal[rng.choice([1, 2, 3])]
            for b in range(y + 18, y + h - 20, 8): P.box(x + 18, b, rng.uniform(.2, 1) * (w - 36), 4, .5, bev=.5, c=1, tint=t, e=.8)
        elif kind < .82:
            n = max(1, (w - 16) // 36); R = min(14, (h - 20) / 2)
            for i in range(n):
                cx, cy = x + 26 + i * 36, y + h / 2
                P.disc(cx, cy, R, .75, bev=2, c=.8, m=.9, r=.3); P.disc(cx, cy, R - 3, .65, bev=1, c=.95, m=0, e=.35, tint=(1, .9, .7))
                P.box(cx - 1, cy - R + 5, 3, R - 4, .7, bev=.5, c=.1, e=0)
        else:
            for a in range(x + 14, x + w - 20, 18):
                P.box(a, y + 16, 6, h - 32, .4, bev=1, c=.1)
                P.box(a - 4, y + 18 + rng.uniform(0, max(1, h - 50)), 14, 12, .95, bev=2, c=.85, m=.8, r=.3)
    c, r, h, m, e = finish(P, ao=.5, wear=.2, grime=.05, streak=0)
    c = mix(c, P.tint * P.c[..., None], (e > .1).astype(np.float32))
    return dict(c=c, r=r, h=h, m=m, e=e, bump=5)


def brushed():
    s = fbm(4, 6, .7, aniso=(.15, 30)) * .6 + fbm(32, 3, .7, aniso=(.1, 40)) * .6
    sm = fbm(3, 4)
    c = .78 + s * .035 - ss(.5, 2, sm) * .05
    return dict(c=rgb(1) * c[..., None], r=.32 + s * .04 + ss(0, 2, sm) * .1, h=.5 + s * .08, bump=1.2)


def paint():
    """Paint over metal: orange peel, the odd chip and scratch."""
    peel = fbm(40, 3)
    ch = ss(3.3, 3.5, fbm(32, 3) + fbm(3, 2) * .5)
    c = .78 + fbm(4, 4) * .008 + peel * .004
    c = mix(c, .6, ch)
    return dict(c=rgb(1) * c[..., None], r=mix(.45 + fbm(6, 4) * .03 + peel * .015, .3, ch), h=.7 - ch * .3 + peel * .015, m=ch * .9 + .05, bump=1.2)


def facade():
    """Tower cladding at night: bands of windows, some lit."""
    P = Plate(.6, .5, .6, .2)
    for j in range(16):
        P.box(-4, j * 32 + 23, N + 8, 7, .9, bev=2, c=.6)
        floor_on = rng.uniform(.05, .5); ft = [(1, .82, .6), (.75, .87, 1), (1, .9, .75)][rng.integers(3)]
        for i in range(16):
            on = rng.random() < floor_on; t = ft if rng.random() < .8 else (1, .7, .45)
            P.box(i * 32 + 4, j * 32 + 5, 24, 15, .3, bev=1.5, c=.8 if on else .12, r=.12, m=0 if on else .6, e=rng.uniform(.35, 1) if on else 0, tint=t if on else (1, 1, 1))
            if on and rng.random() < .5: P.box(i * 32 + 4, j * 32 + 5, 24, rng.uniform(3, 10), .35, bev=1, e=.25)
            P.box(i * 32 + 15, j * 32 + 5, 2, 15, .5, bev=.5, c=.3, e=0, tint=(1, 1, 1))
    c, r, h, m, e = finish(P, ao=.5, wear=.1, grime=.15, streak=.1)
    c = mix(c, P.tint * P.c[..., None], (e > .1).astype(np.float32))
    return dict(c=c, r=r, h=h, m=m, e=e, bump=5)


# ------------------------------------------------------------------ soft and domestic
def carpet():
    g = grain('dirty_carpet', 8)
    pile = white(.8) * .6 + fbm(64, 2) * .6
    h = pile * .5 + g * .5
    c = .72 + h * .05 + fbm(4, 3) * .02
    return dict(c=rgb(1) * c[..., None], r=full(.95), h=.5 + h * .15, bump=2.5)


def shag():
    """Deep 70s pile."""
    im = Image.new('L', (N, N), 60); d = ImageDraw.Draw(im)
    for _ in range(9000):
        x, y = rng.uniform(0, N, 2); a = rng.uniform(0, 6.28); L = rng.uniform(8, 20); v = int(rng.uniform(90, 255))
        pts = [(x + math.cos(a + i * .25) * L * i / 4, y + math.sin(a + i * .25) * L * i / 4) for i in range(5)]
        for ox in (-N, 0, N):
            for oy in (-N, 0, N):
                if -30 < x + ox < N + 30 and -30 < y + oy < N + 30: d.line([(p + ox, q + oy) for p, q in pts], fill=v, width=3)
    h = blur(np.asarray(im, np.float32) / 255, .8)
    h = np.clip((h - .3) / .6 + fbm(6, 3) * .08, 0, 1)
    return dict(c=rgb(1) * (.45 + .4 * h)[..., None], r=full(.97), h=h, bump=4)


def vinyl():
    _, gap, _ = cells(48)
    pebble = ss(0, .35, gap)
    crease = ss(.8, 0, np.abs(fbm(2, 2, aniso=(1, 2.5)))) * ss(-.5, 1.5, fbm(2, 2))
    h = .6 + pebble * .12 - crease * .15 + fbm(6, 3) * .05
    c = .76 + pebble * .03 - crease * .02
    return dict(c=rgb(1) * c[..., None], r=.38 + (1 - pebble) * .1 + fbm(5, 3) * .05, h=h, bump=2.5)


def tufted():
    """Channel-stitched upholstery."""
    k = 6; t = (xx * k) % 1
    puff = np.sqrt(np.clip(1 - (2 * t - 1) ** 2, 0, 1)) ** .7
    _, gap, _ = cells(40)
    wr = fbm(8, 3, aniso=(.4, 3)) * (1 - puff)
    stitch = ((np.abs(t - .06) < .008) | (np.abs(t - .94) < .008)) & ((yy * 64) % 1 < .6)
    h = puff * .85 + .08 + ss(0, .35, gap) * .03 + wr * .06
    c = (.55 + .25 * puff) * np.where(stitch, 1.15, 1)
    return dict(c=rgb(1) * c[..., None], r=.42 + (1 - puff) * .2, h=h, bump=8)


def woodgrain(src, vertical=True):
    a = scan(src)
    gx = np.abs(np.diff(a.mean(-1), axis=1)).mean(); gy = np.abs(np.diff(a.mean(-1), axis=0)).mean()
    if (gy > gx) == vertical: a = a.transpose(1, 0, 2)
    return a


def paneling():
    """70s random-plank veneer panelling with dark grooves."""
    src = woodgrain('sapele_veneer'); src2 = woodgrain('teak_veneer')
    widths = [128, 64, 96, 128, 64, 160, 96, 64, 128, 96]
    C = np.zeros((N, N, 3), np.float32); H = full(.8); x = 0
    base = col('#6e5440')
    for i, w in enumerate(widths):
        s = src if i % 3 else src2
        o = int(rng.integers(0, N - w)); strip = np.roll(s[:, o:o + w], int(rng.integers(N)), 0)
        l = strip.mean(-1); l = (l - l.mean()) / (l.std() + 1e-6)
        tone = base * rng.uniform(.78, 1.18) * np.array([1, rng.uniform(.95, 1.05), rng.uniform(.9, 1.1)])
        C[:, x:x + w] = tone * (1 + l[..., None] * .16)
        H[:, x:x + w] = .8 + l * .02
        d = np.minimum(np.arange(w), w - 1 - np.arange(w)).astype(np.float32)
        g = ss(0, 6, d)
        H[:, x:x + w] = .2 + (H[:, x:x + w] - .2) * g
        C[:, x:x + w] *= (.25 + .75 * ss(0, 5, d))[None, :, None]
        x += w
    return dict(c=C, r=.5 + (1 - H) * .3 + fbm(8, 3) * .04, h=H, bump=6)


def veneer():
    a = woodgrain('american_walnut_veneer'); l = a.mean(-1); l = (l - l.mean()) / l.std()
    return dict(c=col('#74503a') * (1 + l[..., None] * .18), r=.35 + l * .03, h=.5 + l * .05, bump=1.5)


def fabric():
    k = 96; u, v = xx * k, yy * k
    over = ((np.floor(u) + np.floor(v)) % 2) == 0
    w = np.where(over, np.sin((u % 1) * math.pi), np.sin((v % 1) * math.pi))
    g = grain('poly_wool_herringbone', 10)
    h = .5 + w * .15 + g * .08
    c = .72 + (w - .6) * .08 + g * .04 + fbm(6, 3) * .015
    return dict(c=rgb(1) * c[..., None], r=full(.9), h=h, bump=2)


def plaid():
    """A woven tartan."""
    sett = [(0, 40, '#8c1c1c'), (40, 48, '#1a1a1a'), (48, 80, '#1f4a2c'), (80, 84, '#d8b040'), (84, 116, '#1f4a2c'), (116, 124, '#1a1a1a'), (124, 150, '#8c1c1c'), (150, 156, '#e8e0d0'), (156, 200, '#1c2a5a'), (200, 206, '#8c1c1c'), (206, 256, '#1c2a5a')]
    band = np.zeros((256, 3), np.float32)
    for a, b, c in sett: band[a:b] = col(c)
    band = np.tile(band, (2, 1))
    i, j = np.mgrid[0:N, 0:N]
    tw = ((i // 2 + j // 2) % 4) < 2
    C = np.where(tw[..., None], band[j], band[i])
    C = C * .75 + (band[j] + band[i]) * .125
    w = np.sin(((i + j) % 8) / 8 * math.pi)
    l = C.mean(-1, keepdims=True); C = l + (C - l) * .7
    return dict(c=C * (.85 + .2 * w[..., None]), r=full(.9), h=.4 + w * .3, bump=1.5)


def checker():
    k = 4; u, v = xx * k, yy * k; fu, fv = u % 1, v % 1
    dark = ((np.floor(u) + np.floor(v)) % 2) == 1
    d = np.minimum(np.minimum(fu, 1 - fu), np.minimum(fv, 1 - fv)) * N / k
    g = ss(.5, 3, d)
    speck = ss(1.8, 2.4, white(1)) * .08
    tone = rng.uniform(.95, 1.05, (k, k))[np.floor(v).astype(int), np.floor(u).astype(int)]
    C = np.where(dark[..., None], col('#1c1c1e') + speck[..., None], col('#d8d2c4') - speck[..., None]) * tone[..., None]
    wear = ss(-.5, 1.5, fbm(3, 5))
    C = mix(C * (1 - wear[..., None] * .1), col('#4a4640'), 1 - g)
    return dict(c=C, r=.22 + wear * .2 + (1 - g) * .5, h=.3 + .6 * g, bump=3)


def formica():
    """Speckled laminate with a boomerang print."""
    im = Image.new('L', (N, N), 0); d = ImageDraw.Draw(im)
    for _ in range(46):
        x, y = rng.uniform(0, N, 2); a = rng.uniform(0, 6.28); L = rng.uniform(10, 18)
        pts = [(math.cos(a) * L, math.sin(a) * L), (0, 0), (math.cos(a + 2.1) * L, math.sin(a + 2.1) * L)]
        for ox in (-N, 0, N):
            for oy in (-N, 0, N): d.line([(x + p + ox, y + q + oy) for p, q in pts], fill=255, width=4, joint='curve')
    m = blur(np.asarray(im, np.float32) / 255, .7)
    c = .8 - m * .22 - ss(2, 2.6, white(.8)) * .15
    return dict(c=rgb(1) * c[..., None], r=.25 + fbm(5, 3) * .04, h=full(.5) + white(1) * .02, bump=1)


def ceiling():
    k = 2; fu, fv = (xx * k) % 1, (yy * k) % 1
    d = np.minimum(np.minimum(fu, 1 - fu), np.minimum(fv, 1 - fv)) * N / k
    bar = ss(7, 5, d)
    pits = ss(1.2, 2, fbm(48, 3)) + ss(2, 2.5, white(1))
    h = np.where(d < 6, 1., .6 + ss(6, 14, d) * .15 - pits * .2)
    c = mix(.78 - pits * .2, .85, bar)
    return dict(c=rgb(1) * c[..., None], r=mix(full(.92), .4, bar), h=blur(h, .7), bump=4)


def ivory():
    """White marble in large slabs."""
    w1, w2 = fbm(2, 6), fbm(3, 5)
    v = np.abs(np.sin((xx * 2 + yy * 1 + w1 * .35) * math.pi * 2))
    vein = ss(.12, 0, v) * .7 + ss(.05, 0, np.abs(np.sin((xx * 3 - yy * 2 + w2 * .5) * math.pi * 2))) * .35
    k = 2; fu, fv = (xx * k) % 1, (yy * k) % 1
    d = np.minimum(np.minimum(fu, 1 - fu), np.minimum(fv, 1 - fv)) * N / k
    g = ss(.5, 2.5, d)
    C = mix(rgb(col('#e6e0d6')) * (1 + fbm(4, 4)[..., None] * .02), col('#9a9088'), vein * .6)
    C = mix(C, col('#8a8278'), (1 - g) * .8)
    return dict(c=C, r=.16 + vein * .05 + (1 - g) * .5 + fbm(4, 3) * .03, h=.4 + .5 * g, bump=3)


def wainscot():
    """Raised and fielded palace panelling."""
    P = Plate(.5, .8, .4)
    for i in range(2):
        x = i * 256
        for y, h in ((0, 340), (340, 172)):
            P.frame(x + 24, y + 24, 208, h - 48, 14, .85, bev=6)
            P.box(x + 44, y + 44, 168, h - 88, .4, bev=2)
            P.box(x + 56, y + 56, 144, h - 112, .8, bev=16)
    P.box(-4, 334, N + 8, 12, 1, bev=4)
    c, r, h, m, e = finish(P, ao=.35, wear=0, grime=.03, streak=0)
    return dict(c=c, r=r, h=h, bump=6)


def rug():
    """A palace carpet: crimson field, gold trellis."""
    k = 4; u, v = (xx * k) % 1 - .5, (yy * k) % 1 - .5
    dia = np.abs(u) + np.abs(v); r = np.hypot(u, v); th = np.arctan2(v, u)
    line = ss(.03, .015, np.abs(dia - .5))
    rose = ss(.2, .18, r + .05 * np.cos(th * 8)) * (1 - ss(.1, .08, r) * .7)
    leaf = ss(.05, .03, np.abs(dia - .36)) * (np.cos(th * 4) > .3)
    gold = np.clip(line + rose + leaf, 0, 1)
    pile = white(.8)
    C = mix(rgb(col('#6e1420')), col('#c89a48'), gold * .85)
    C = mix(C, col('#2a1830'), ss(.08, .06, r))
    return dict(c=C * (1 + pile[..., None] * .06), r=full(.95), h=.4 + gold * .3 + pile * .08, bump=2.5)


def subway():
    rows, cols_ = 8, 4; v = yy * rows; u = xx * cols_ + (np.floor(v) % 2) * .5
    fu, fv = u % 1, v % 1
    d = np.minimum(np.minimum(fu, 1 - fu) * N / cols_, np.minimum(fv, 1 - fv) * N / rows)
    g = ss(1.5, 7, d)
    tone = rng.uniform(.95, 1.03, (rows, cols_))[np.floor(v).astype(int) % rows, np.floor(u).astype(int) % cols_]
    c = mix(full(.45), .82 * tone, ss(1, 2.5, d))
    return dict(c=rgb(1) * c[..., None], r=mix(full(.9), .12, ss(1, 3, d)), h=g * .9, bump=4)


# ------------------------------------------------------------------ outdoors
def dune():
    """Wind ripples over fine sand."""
    w = fbm(2, 2, aniso=(1, 2)); w2 = fbm(4, 2, aniso=(1, 3))
    def wave(k, j, o):
        t = (yy * k + xx * j + w * .28 + w2 * .06 + o) % 1
        return np.where(t < .72, (t / .72) ** 1.3, ((1 - t) / .28) ** 1.1)  # long windward slope, short lee
    # two wave trains cross-faded, so crests fork and merge
    sel = ss(-.4, .4, fbm(2, 2, aniso=(1, 1.5)))
    rip = blur(mix(wave(16, 2, 0), wave(18, 1, .3), sel), 3)
    amp = .6 + .4 * ss(-1.5, 1, fbm(3, 2))
    g = grain('dense_sand', 6)
    fine = white(.8)
    h = np.clip(.15 + rip * .7 * amp + g * .02, 0, 1)
    base = col('#c4a48c')
    C = base * (1 + (rip - .5)[..., None] * .06 * amp[..., None] + g[..., None] * .03 + fine[..., None] * .015 + fbm(3, 3)[..., None] * .02)
    return dict(c=C, r=full(.93), h=h, fine=blur(g, 1) * .012, bump=7)


def asphalt():
    a = scan('asphalt_02'); n = scan('asphalt_02', 'nor_gl'); arm = scan('asphalt_02', 'arm'); d = scan('asphalt_02', 'Displacement')
    h = d[..., 0]; lo, hi = np.percentile(h, [2, 95])
    return dict(c=a * (.5 + .5 * arm[..., :1]), r=arm[..., 1], h=np.clip((h - lo) / (hi - lo), 0, 1), n=n)


def cinder():
    a = scan('concrete_block_wall'); n = scan('concrete_block_wall', 'nor_gl'); arm = scan('concrete_block_wall', 'arm'); d = scan('concrete_block_wall', 'Displacement')
    h = d[..., 0]; lo, hi = np.percentile(h, [2, 80]); l = a.mean(-1, keepdims=True)
    return dict(c=(l + (a - l) * .3) * 1.5 * (.5 + .5 * arm[..., :1]), r=arm[..., 1], h=np.clip((h - lo) / (hi - lo), 0, 1), n=n)


def sandstone():
    """Weathered ashlar courses in warm sandstone."""
    P = Plate(.2, .45, .9)
    y = 0
    for ch in (112, 144, 128, 128):
        x = int(rng.integers(0, N)); end = x + N
        while x < end:
            w = int(rng.integers(120, 230))
            if end - x - w < 100: w = end - x
            P.box(x + 1, y + 1, w - 2, ch - 2, rng.uniform(.7, .9), bev=6, rad=5, c=rng.uniform(.66, .8), tint=(1, rng.uniform(.95, 1.02), rng.uniform(.9, 1.03)))
            x += w
        y += ch
    src = scan('sandstone_cracks'); n = grain('sandstone_cracks', 12)
    chip = ss(1., 2., fbm(10, 4)) * edge(P.h, 8)
    P.h = P.h + n * .03 + fbm(6, 5) * .04 - chip * .25
    P.c = P.c * (1 + n * .07 + fbm(4, 3) * .05)
    c, r, h, m, e = finish(P, ao=.6, wear=.12, grime=.14, streak=.08)
    l = src.mean(-1, keepdims=True)
    return dict(c=c * col('#dcc8b0') * (1 + (src / l.clip(.05) - 1) * .3), r=full(.9) + n * .03, h=h, bump=6)


def carved():
    """Temple wall: courses of blocks carrying bands of invented glyphs."""
    P = Plate(.3, .5, .9)
    im = Image.new('L', (N, N), 0); d = ImageDraw.Draw(im)
    for j in range(4):
        y = j * 128
        for i in range(2):
            x = i * 256 + (j % 2) * 128
            P.box(x + 2, y + 2, 252, 124, .8 + rng.uniform(-.04, .04), bev=6, c=rng.uniform(.68, .8))
        if j % 2 == 0:
            P.box(-4, y + 22, N + 8, 84, .68, bev=4, c=.66)
            for q in range(8):
                cx, cy = q * 64 + 32, y + 64; k = rng.integers(7)
                if k == 0: d.ellipse([cx - 16, cy - 16, cx + 16, cy + 16], outline=255, width=6); d.ellipse([cx - 5, cy - 5, cx + 5, cy + 5], fill=255)
                elif k == 1: d.polygon([(cx, cy - 24), (cx + 20, cy + 20), (cx - 20, cy + 20)], outline=255, width=6)
                elif k == 2:
                    for o in (-14, 0, 14): d.line([(cx - 20 + s * 10, cy + o + (5 if s % 2 else -5)) for s in range(5)], fill=255, width=5)
                elif k == 3: d.arc([cx - 22, cy - 14, cx + 22, cy + 22], 180, 360, fill=255, width=6); d.arc([cx - 22, cy - 22, cx + 22, cy + 14], 0, 180, fill=255, width=6); d.ellipse([cx - 6, cy - 6, cx + 6, cy + 6], fill=255)
                elif k == 4: d.line([(cx, cy - 26), (cx, cy + 26)], fill=255, width=6); d.line([(cx - 16, cy - 10), (cx + 16, cy - 10)], fill=255, width=6); d.ellipse([cx - 10, cy + 8, cx + 10, cy + 28], outline=255, width=5)
                elif k == 5:
                    for s in range(3): d.rectangle([cx - 20 + s * 6, cy + 12 - s * 14, cx + 20 - s * 6, cy + 22 - s * 14], fill=255)
                else: d.arc([cx - 18, cy - 24, cx + 18, cy + 12], 90, 400, fill=255, width=6); d.line([(cx, cy + 12), (cx + 14, cy + 26)], fill=255, width=6)
    g = blur(np.asarray(im, np.float32) / 255, 1.5)
    n = grain('sandstone_cracks', 12)
    P.h = P.h - g * .3 + n * .025 + fbm(8, 4) * .03
    P.c = P.c * (1 + n * .06)
    c, r, h, m, e = finish(P, ao=.6, wear=.1, grime=.15, streak=.06)
    return dict(c=c * col('#e8c8a0'), r=full(.88) + n * .03, h=h, bump=6)


def regolith():
    """Cratered moon dust."""
    h = fbm(4, 6) * .08 + .5
    for _ in range(40):
        cx, cy, R = rng.random(), rng.random(), rng.uniform(.015, .12) ** 1
        dx = (xx - cx + .5) % 1 - .5; dy = (yy - cy + .5) % 1 - .5; q = np.hypot(dx, dy) / R
        h += (-(1 - np.minimum(q, 1) ** 2) * .25 * (q < 1) + np.exp(-((q - 1) ** 2) / .05) * .1) * (R * 6 + .3)
    h = np.clip(h, 0, 1)
    return dict(c=rgb(1) * (.55 + (h - .5) * .4 + white(.8) * .02)[..., None], r=full(.95), h=h, bump=10)


SURF = {  # name: (size, normal size, height size)
    'hull': (1024, 1024, 512), 'greeble': (1024, 1024, 512), 'panel': (1024, 512, 512), 'deckplate': (1024, 512, 512),
    'grate': (512, 512, 256), 'tread': (512, 512, 256), 'vent': (512, 256, 256), 'rivet': (512, 512, 256), 'ribs': (512, 256, 256),
    'windows': (512, 256, 512), 'console': (512, 512, 512), 'brushed': (512, 512, 0), 'paint': (512, 256, 256), 'facade': (512, 512, 512),
    'carpet': (512, 512, 0), 'shag': (512, 512, 256), 'vinyl': (512, 512, 0), 'tufted': (512, 512, 256), 'paneling': (1024, 512, 512), 'veneer': (512, 256, 0),
    'fabric': (512, 512, 0), 'plaid': (512, 256, 0), 'checker': (512, 256, 256), 'formica': (512, 256, 0), 'ceiling': (512, 512, 256), 'ivory': (512, 256, 0),
    'wainscot': (512, 512, 256), 'rug': (512, 256, 0), 'subway': (512, 512, 256),
    'dune': (1024, 512, 512), 'asphalt': (512, 512, 256), 'cinder': (512, 512, 256), 'sandstone': (512, 512, 512), 'carved': (512, 512, 512), 'regolith': (512, 512, 256),
}


def rs(a, n):
    if a.shape[0] == n: return a
    if a.ndim == 2: return np.asarray(Image.fromarray(a.astype(np.float32), 'F').resize((n, n), Image.LANCZOS))
    return np.stack([rs(a[..., i], n) for i in range(a.shape[2])], -1)


def build(item):
    i, name = item; n, ns, hs = SURF[name]
    setup(n, 100 + sum(map(ord, name)))
    S = globals()[name]()
    C = np.clip(np.broadcast_to(S['c'], (n, n, 3)), 0, 1).astype(np.float32)
    R = np.clip(np.broadcast_to(S['r'], (n, n)), .04, 1).astype(np.float32)
    H = np.clip(S['h'], 0, 1).astype(np.float32)
    if 'n' in S: nx, ny = S['n'][..., 0] * 2 - 1, S['n'][..., 1] * 2 - 1
    else:
        hh = blur(H, .6) + S.get('fine', 0); k = S.get('bump', 4) * n / 512
        gx = (np.roll(hh, -1, 1) - np.roll(hh, 1, 1)) * .5 * k; gy = (np.roll(hh, -1, 0) - np.roll(hh, 1, 0)) * .5 * k
        l = np.sqrt(gx * gx + gy * gy + 1); nx, ny = -gx / l, gy / l
    cs = n if name in ('hull', 'greeble', 'paneling') else min(n, 512)
    Image.fromarray(u8(rs(C, cs))).save(f'{OUT}/{name}.webp', quality=80, method=6)
    Image.fromarray(u8(rs(np.stack([nx * .5 + .5, ny * .5 + .5, R], -1), ns))).save(f'{OUT}/{name}_n.webp', quality=82, method=6)
    if hs:
        Hs = rs(blur(H, n / hs * .5), hs)
        if 'm' in S or 'e' in S:
            M = rs(np.broadcast_to(S.get('m', full(0)), (n, n)), hs); E = rs(np.broadcast_to(S.get('e', full(0)), (n, n)), hs)
            Image.fromarray(u8(np.stack([Hs, M, E], -1))).save(f'{OUT}/{name}_h.webp', quality=90, method=6)
        else: Image.fromarray(u8(Hs), 'L').save(f'{OUT}/{name}_h.webp', quality=85, method=6)
    mean = [round(float(v), 3) for v in (C.reshape(-1, 3) ** 2.2).mean(0)]
    return name, mean


# ------------------------------------------------------------------ skies and lighting environments
SKY = {'azure': ('qwantani_puresky', 0.5), 'noon': ('qwantani_noon_puresky', 0.55), 'afternoon': ('qwantani_late_afternoon_puresky', 0.45)}
ROOM = {'hangar': 'hangar_interior', 'soundstage': 'studio_small_09', 'softbox': 'studio_small_03', 'ballroom': 'dancing_hall', 'gallery': 'entrance_hall',
        'boiler': 'boiler_room', 'crypt': 'sepulchral_chapel_basement', 'bistro': 'warm_restaurant', 'garage': 'parking_garage', 'rooftop': 'rooftop_night', 'lobby': 'newman_lobby'}


def room(item):
    name, src = item
    a = T.read_hdr(T.get(T.files(src)['hdri']['1k']['hdr']['url'], f'{CACHE}/sky/{src}.hdr'))
    a = a.reshape(256, 2, 512, 2, 3).mean((1, 3))
    L = T.lum(a); a = a * (0.3 / np.minimum(L, np.median(L) * 20).mean())
    T.encode(a, 8.0, f'{GAME}/assets/gfx/sky/{name}.webp', 80)
    return name, {'range': 8.0, 'room': 1}


def sky(item):
    name, info = T.sky(item)
    return name, info


if __name__ == '__main__':
    want = sys.argv[2:]
    path = f'{GAME}/js/gfx/baked2.js'
    old = {'SKIES2': {}, 'ALBEDO2': {}}
    if os.path.exists(path):
        for line in open(path):
            if line.startswith('export const'): k, v = line[13:].split(' = '); old[k] = json.loads(v.rstrip().rstrip(';'))
    todo = [(i, n) for i, n in enumerate(SURF) if not want or n in want]
    with ProcessPoolExecutor(4) as ex: old['ALBEDO2'].update(ex.map(build, todo))
    with ThreadPoolExecutor(4) as ex:
        old['SKIES2'].update(ex.map(sky, [s for s in SKY.items() if not want or s[0] in want or 'skies' in want]))
        old['SKIES2'].update(ex.map(room, [s for s in ROOM.items() if not want or s[0] in want or 'skies' in want]))
    with open(path, 'w') as o:
        o.write('// Generated by tests/spaceballs/gfx/surfaces.py\n')
        for k, v in old.items(): o.write(f'export const {k} = ' + json.dumps(v) + ';\n')
