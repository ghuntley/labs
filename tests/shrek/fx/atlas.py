"""Bakes the particle atlas assets/fx/atlas.webp and its index games/shrek/fx/atlas.js.
    python3 tests/shrek/fx/atlas.py [smoke|fire|flame ...]

The atlas is a 16 x 16 grid of 128 px cells.
  smoke*  16-frame flipbooks ray-marched from a 3D density field. R, G, B = light arriving from the
          right, the top and the left; A = coverage.
  fire*   16-frame flipbooks. R = heat, G = fine detail, B = soot; A = coverage.
  others  single sprites, straight colour and alpha.
"""
import os, sys, math, json
import numpy as np, cv2
from PIL import Image, ImageDraw
from scipy import ndimage
from multiprocessing import Pool
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../gfx'))
from fetch import out, GAME

C = 128; G = 16


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def noise3(n, cells, seed, octaves=4, gain=.5):
    r = np.random.default_rng(seed); f = np.fft.fftfreq(n) * n
    rad = np.sqrt(f[:, None, None] ** 2 + f[None, :, None] ** 2 + f[None, None, :] ** 2)
    acc = np.zeros((n, n, n), np.float32); amp = 1.
    for o in range(octaves):
        c = cells * 2 ** o
        if c > n / 2: break
        w = np.fft.fftn(r.standard_normal((n, n, n))) * np.exp(-((rad - c) ** 2) / (2 * (c * .5 + .5) ** 2))
        a = np.real(np.fft.ifftn(w)); acc += (a / a.std() * amp).astype(np.float32); amp *= gain
    return acc / acc.std()


def worley3(n, k, seed):
    r = np.random.default_rng(seed); pts = (np.stack(np.meshgrid(*[np.arange(k)] * 3, indexing='ij'), -1).reshape(-1, 3) + r.random((k ** 3, 3))) / k
    from scipy.spatial import cKDTree
    g = (np.stack(np.mgrid[0:n, 0:n, 0:n], -1).reshape(-1, 3) + .5) / n
    d, _ = cKDTree(pts, boxsize=1).query(g)
    return (1 - np.clip(d * k, 0, 1)).reshape(n, n, n).astype(np.float32)


V = 96
_cache = {}


def fields(seed):
    if seed not in _cache:
        _cache.clear()
        _cache[seed] = (noise3(V, 2, seed, 3), noise3(V, 2, seed + 1, 3), noise3(V, 2, seed + 2, 3), noise3(V, 4, seed + 3, 3, .45), worley3(V, 4, seed + 4) * .6 + worley3(V, 8, seed + 5) * .3 + worley3(V, 16, seed + 6) * .1)
    return _cache[seed]


def samp(F, x, y, z):
    return ndimage.map_coordinates(F, [x * V, y * V, z * V], order=1, mode='grid-wrap')


ax = np.linspace(-1, 1, V, dtype=np.float32)
X, Y, Z = np.meshgrid(ax, ax, ax, indexing='ij')   # x right, y up, z toward viewer


def transmit(D, axis, sign, k):
    """Light reaching each voxel from one side."""
    d = np.flip(D, axis) if sign > 0 else D
    t = np.exp(-np.cumsum(d, axis=axis) * k)
    return np.flip(t, axis) if sign > 0 else t


def to_img(a):  # (x, y) -> (row, col)
    return cv2.resize(np.ascontiguousarray(np.swapaxes(a, 0, 1)[::-1]).astype(np.float32), (C, C), interpolation=cv2.INTER_CUBIC)


def march(D, chans, k):
    """Front-to-back composite along z."""
    a = 1 - np.exp(-D * k); T = np.cumprod(1 - a[..., ::-1], axis=2)[..., ::-1]
    T = np.concatenate([T[..., 1:], np.ones_like(T[..., :1])], 2); w = a * T; A = w.sum(2)
    return [ (c * w).sum(2) / np.maximum(A, 1e-4) for c in chans], A


RAD = np.sqrt(X ** 2 + Y ** 2 + Z ** 2)


def smoke(args):
    seed, i, n = args; t = i / (n - 1)
    nx, ny, nz, fine, wor = fields(seed); r = np.random.default_rng(seed)
    grow = .78 + .2 * (1 - (1 - t) ** 2)
    w = .05 + .06 * t
    sx, sy, sz = X * .4 + .5, Y * .4 + .5 - t * .1, Z * .4 + .5 + t * .06
    qx = X + samp(nx, sx, sy, sz) * w; qy = Y + samp(ny, sx, sy, sz) * w; qz = Z + samp(nz, sx, sy, sz) * w
    D = np.zeros_like(X)
    for b in range(14):  # a cluster of billows drifting outward
        a_ = b * 2.4 + r.uniform(0, .5); e = 1 - 2 * (b + .5) / 14; q_ = math.sqrt(1 - e * e)
        d = np.array([q_ * math.cos(a_), e, q_ * math.sin(a_)]) * (0 if b == 0 else r.uniform(.3, .42)) * (.85 + .35 * t)
        rad = (r.uniform(.26, .36) if b else .5) * grow * 1.15
        D += np.exp(-((qx - d[0]) ** 2 + (qy - d[1]) ** 2 + (qz - d[2]) ** 2) / (rad * rad) * 1.5)
    det = samp(wor, sx * 1.1, sy * 1.1, sz * 1.1)
    D = ss(.25, 1.1, D * (.55 + det) + samp(fine, sx, sy, sz) * .08 - t * .3) * ss(.98, .8, RAD)
    L = [ndimage.gaussian_filter(transmit(D, a_, s_, .06), 2.5) for a_, s_ in ((0, 1), (1, 1), (0, -1))]
    ch, A = march(D, L, .12 * (1 - .5 * t))
    return fill(np.dstack([to_img(c) for c in ch] + [to_img(A)]))


def fire(args):
    """A rolling billow of flame: full body, soft lobes, bright filaments."""
    seed, i, n = args; t = i / (n - 1)
    nx, ny, nz, fine, wor = fields(seed); r = np.random.default_rng(seed)
    grow = .72 + .25 * (1 - (1 - t) ** 2.5)
    sx, sy, sz = X * .4 + .5, Y * .4 + .5 - t * .2, Z * .4 + .5 + t * .12
    w = .1 + .08 * t
    qx = X + samp(nx, sx, sy, sz) * w; qy = Y + samp(ny, sx, sy, sz) * w; qz = Z + samp(nz, sx, sy, sz) * w
    D = np.zeros_like(X)
    for b in range(10):
        a_ = b * 2.4 + r.uniform(0, .6); e = 1 - 2 * (b + .5) / 10; q_ = math.sqrt(1 - e * e)
        d = np.array([q_ * math.cos(a_), e, q_ * math.sin(a_)]) * (0 if b == 0 else .36) * grow
        rad = (r.uniform(.28, .38) if b else .5) * grow
        D += np.exp(-((qx - d[0]) ** 2 + (qy - d[1]) ** 2 + (qz - d[2]) ** 2) / (rad * rad) * 1.6)
    det = samp(wor, sx * 1.2, sy * 1.2, sz * 1.2)
    fil = np.clip(1 - np.abs(samp(fine, qx * .5 + .5, qy * .5 + .5 - t * .2, qz * .5 + .5)) * 1.6, 0, 1) ** 2
    body = ss(.2, .9, D * (.7 + .7 * det) - t * .35) * ss(.98, .8, RAD)
    heat = np.clip(.25 + D * .35 + (det - .45) * .9 + fil * .35, 0, 1.2) * (1.15 - .55 * t)
    soot = np.clip(t * 1.5 - .6, 0, 1) * np.clip(1.2 - D, 0, 1)
    ch, A = march(body, [heat, fil, soot], .1)
    return fill(np.dstack([to_img(c) for c in ch] + [to_img(A)]))


def flame(args):
    """Looping upright tongue of flame."""
    seed, i, n = args; t = i / n
    nx, ny, nz, fine, wor = fields(seed)
    h = np.clip((Y + .92) / 1.84, 0, 1)
    sx, sy, sz = X * .35 + .5, Y * .3 - t, Z * .35 + .5
    w = .02 + .22 * h ** 1.3
    qx = X + samp(nx, sx, sy, sz) * w; qz = Z + samp(nz, sx, sy, sz) * w; qy = h + samp(ny, sx, sy, sz) * .07 * h
    q = np.clip(qy, 0, 1)
    base = np.clip(q / .25, 0, 1)
    prof = .62 * np.sqrt(base * (2 - base)) * np.clip(1 - (q - .2) / .8, 0, 1) ** .75
    R = np.sqrt(qx ** 2 + qz ** 2) / np.maximum(prof, 1e-3)
    det = samp(fine, sx, sy - t, sz); fil = np.clip(1 - np.abs(det) * 1.5, 0, 1)
    D = ss(0, .8, (1 - R) * 1.8 + det * .5 * h - h * .15) * ss(0, .06, h) * ss(1, .75, h)
    heat = np.clip(1.1 - R * .6 - h * .7 + (fil - .4) * .3, 0, 1)
    ch, A = march(D, [heat, fil, np.zeros_like(D)], .14)
    return fill(np.dstack([to_img(c) for c in ch] + [to_img(A)]))


def fill(img):
    """Bleed colour into empty texels so filtering leaves no dark fringe."""
    img = np.clip(img, 0, 1); m = img[..., 3] > .03
    if m.any() and not m.all():
        ind = ndimage.distance_transform_edt(~m, return_distances=False, return_indices=True)
        img[..., :3] = img[..., :3][ind[0], ind[1]]
    img[:2, :, 3] = img[-2:, :, 3] = 0; img[:, :2, 3] = img[:, -2:, 3] = 0
    return img


# ------------------------------------------------------------------ sprites
S = 256
yy, xx = (np.mgrid[0:S, 0:S] + .5) / S * 2 - 1; yy = -yy
RR = np.hypot(xx, yy); AA = np.arctan2(yy, xx)


def white(a, c=(1, 1, 1)):
    return np.dstack([np.broadcast_to(np.array(c, float), (S, S, 3)), np.clip(a, 0, 1)])


def grey(v, a): return np.dstack([v, v, v, np.clip(a, 0, 1)])


def n2(cells, seed, o=4):
    from gen import fbm
    return fbm(S, cells, o, seed)


def drawn(fn, blur=0):
    im = Image.new('L', (S * 2, S * 2), 0); fn(ImageDraw.Draw(im), S * 2)
    a = np.asarray(im.resize((S, S), Image.LANCZOS), float) / 255
    return ndimage.gaussian_filter(a, blur) if blur else a


def shaded(a, k=6, base=.75):
    """Soft embossed shading for cartoon shapes."""
    h = ndimage.gaussian_filter(a, k); gy, gx = np.gradient(h)
    return np.clip(base + (gx + gy) * k * 3 + .12 * (yy), 0, 1.2)


def star(n, r0, r1, rot=math.pi / 2, jit=0, seed=0):
    r = np.random.default_rng(seed)
    def f(d, s):
        pts = []
        for i in range(n * 2):
            a = rot + i * math.pi / n; q = (r0 if i % 2 == 0 else r1) * (1 + r.uniform(-jit, jit))
            pts.append((s / 2 + math.cos(a) * q * s / 2, s / 2 - math.sin(a) * q * s / 2))
        d.polygon(pts, fill=255)
    return drawn(f)


def heart_mask(k=1.):
    x, y = xx * 1.35 / k, yy * 1.35 / k + .1
    return ss(.05, -.05, (x * x + y * y - 1) ** 3 - x * x * y ** 3)


def sprites():
    o = {}
    o['glow'] = white(np.exp(-RR * RR * 5) * ss(1, .7, RR))
    o['dot'] = white(ss(.9, .3, RR))
    o['disc'] = white(ss(.92, .86, RR))
    o['core'] = white(np.clip(np.exp(-RR * RR * 30) + np.exp(-RR * RR * 6) * .35, 0, 1) * ss(1, .7, RR))
    sp = np.exp(-np.abs(xx) * 28) * np.exp(-np.abs(yy) * 3.2) + np.exp(-np.abs(yy) * 28) * np.exp(-np.abs(xx) * 3.2)
    o['sparkle'] = white(np.clip(sp + np.exp(-RR * RR * 40) + np.exp(-RR * RR * 8) * .25, 0, 1) * ss(1, .6, RR))
    u, v = (xx + yy) * .707, (xx - yy) * .707
    sp2 = sp + .5 * (np.exp(-np.abs(u) * 30) * np.exp(-np.abs(v) * 5) + np.exp(-np.abs(v) * 30) * np.exp(-np.abs(u) * 5))
    o['glint'] = white(np.clip(sp2 + np.exp(-RR * RR * 30), 0, 1) * ss(1, .6, RR))
    o['streak'] = white(np.exp(-xx * xx * 40) * ss(1, .2, np.abs(yy)))
    o['ring'] = white(np.exp(-((RR - .8) / .07) ** 2))
    o['ring_soft'] = white(ss(.95, .8, RR) * ss(.2, .85, RR) ** 2)
    o['shock'] = white(np.clip(ss(.97, .9, RR) * ss(.35, .9, RR) ** 2.5 * (.8 + .15 * n2(4, 3, 3)), 0, 1))
    o['ripple'] = white(np.clip(np.exp(-((RR - .85) / .04) ** 2) + .6 * np.exp(-((RR - .62) / .04) ** 2) + .3 * np.exp(-((RR - .42) / .04) ** 2), 0, 1))
    rays = np.interp(AA, np.linspace(-3.15, 3.15, 48), np.random.default_rng(4).random(48))
    o['rays'] = white(np.clip(rays ** 3 * 1.5, 0, 1) * ss(1, .1, RR) * ss(0, .2, RR) + np.exp(-RR * RR * 10) * .6)
    o['flash'] = white(np.clip(np.exp(-RR * RR * 8) + sp * .8 + rays ** 4 * ss(1, .2, RR) * .7, 0, 1) * ss(1, .8, RR))
    # cartoon
    m = star(5, .92, .45); m = ss(.3, .7, ndimage.gaussian_filter(m, 5)); inner = ss(.5, .8, ndimage.gaussian_filter(m, 7))
    o['star'] = grey(np.clip(shaded(m, 10, .85) * (.55 + .45 * inner), 0, 1), m)
    m = star(11, .95, .5, jit=.25, seed=2); inner = star(11, .6, .32, jit=.25, seed=2)
    o['bonk'] = grey(.62 + .38 * ndimage.gaussian_filter(inner, 1.5), m)
    m = heart_mask(); o['heart'] = grey(np.clip(shaded(m, 12, .8) + np.exp(-((xx + .35) ** 2 + (yy - .35) ** 2) * 30) * .5, 0, 1), m)
    edge = np.exp(-((ndimage.gaussian_filter(heart_mask(.85), 9) - .5) / .22) ** 2)
    o['heart_ring'] = grey(.7 + .3 * np.clip(n2(8, 5) * .5 + .5, 0, 1), np.clip(edge * (.85 + .2 * n2(4, 6, 3)), 0, 1))

    def note(d, s, two=False):
        k = s / 100
        def head(x, y): d.ellipse([(x - 13) * k, (y - 10) * k, (x + 13) * k, (y + 10) * k], fill=255); d.rectangle([(x + 8) * k, (y - 55) * k, (x + 13) * k, y * k], fill=255)
        if two: head(28, 75); head(70, 68); d.polygon([(36 * k, 20 * k), (83 * k, 13 * k), (83 * k, 25 * k), (36 * k, 32 * k)], fill=255)
        else: head(40, 75); d.polygon([(48 * k, 18 * k), (75 * k, 35 * k), (72 * k, 50 * k), (66 * k, 38 * k), (50 * k, 32 * k)], fill=255)
    o['note'] = white(drawn(note)); o['notes'] = white(drawn(lambda d, s: note(d, s, True)))
    # liquids
    drop = np.where(yy < -.2, np.hypot(xx, yy + .2) - .5, np.abs(xx) - .5 * np.clip(1 - (yy + .2) / 1.1, 0, 1) ** 1.3)
    m = ss(.03, -.03, drop) * (yy < .9)
    o['drop'] = grey(np.clip(.7 + .2 * yy + np.exp(-((xx + .18) ** 2 + (yy + .1) ** 2) * 60), 0, 1), m)
    o['blob'] = grey(np.clip(.55 + .35 * (-xx * .5 + yy * .7) + np.exp(-((xx + .3) ** 2 + (yy - .35) ** 2) * 40) * .8, 0, 1), ss(.85, .75, RR))
    o['bubble'] = white(np.clip(ss(.6, .85, RR) * ss(.92, .86, RR) * .8 + .08 * (RR < .88) + np.exp(-((xx + .35) ** 2 + (yy - .4) ** 2) * 50) + .4 * np.exp(-((xx - .4) ** 2 + (yy + .4) ** 2) * 60), 0, 1))
    r = np.random.default_rng(8); sp_ = 1 - RR / (.45 + .08 * n2(3, 9, 3))
    for i in range(14):
        a = r.uniform(0, 6.28); d = r.uniform(.5, .85); q = r.uniform(.03, .09); sp_ = np.maximum(sp_, 1 - np.hypot(xx - math.cos(a) * d, yy - math.sin(a) * d) / q)
    m = ss(0, .1, sp_); o['splat'] = grey(np.clip(shaded(m, 6, .75), 0, 1), m)
    # crown splash seen from the side
    crown = np.zeros_like(xx)
    for i in range(9):
        x0 = (i - 4) / 4.5; hgt = r.uniform(.5, 1.3) * (1 - abs(x0) * .3); t = (yy + .8) / hgt
        crown = np.maximum(crown, ss(.16, .05, np.abs(xx - x0 * (.5 + .5 * t)) / (1.1 - np.clip(t, 0, 1))) * ss(1, .7, t) * (t > 0))
    crown = np.maximum(crown, ss(.5, .1, np.abs(xx)) * ss(.4, 0, np.abs(yy + .75)))
    o['splash'] = grey(np.clip(.75 + .25 * n2(10, 3), 0, 1), np.clip(crown * (.85 + .15 * n2(5, 12, 3)), 0, 1))
    # bits
    t = (yy + .9) / 1.8; wdt = .42 * np.sin(np.pi * np.clip(t, 0, 1)) ** .8
    m = ss(.03, -.03, np.abs(xx) - wdt) * ((t > 0) & (t < 1))
    o['leaf'] = grey(np.clip((.75 + .2 * (xx > 0)) - .25 * np.exp(-np.abs(xx) * 40) - .12 * (np.sin((yy - np.abs(xx)) * 30) > .8), 0, 1), m)
    wdt = .6 * np.sin(np.pi * np.clip(t, 0, 1) ** 1.4) ** .7; m = ss(.03, -.03, np.abs(xx) - wdt) * ((t > 0) & (t < 1)) * (1 - ss(.15, 0, np.hypot(xx, yy - .92)))
    o['petal'] = grey(np.clip(.65 + .35 * t, 0, 1), m)
    cx = xx - .15 * np.sin(t * 3); wdt = .3 * np.sin(np.pi * np.clip((t - .12) / .88, 0, 1)) ** .6
    vane = ss(.03, -.03, np.abs(cx) - wdt) * (.75 + .25 * (np.sin((yy - np.abs(cx) * 1.2) * 60) > -.6))
    o['feather'] = grey(np.clip(.8 + .2 * np.sin((yy - np.abs(cx) * 1.2) * 60) - .3 * np.exp(-np.abs(cx) * 50), 0, 1), np.maximum(vane, ss(.03, .01, np.abs(cx)) * (np.abs(yy) < .92)))
    o['confetti'] = grey(.8 + .2 * xx, ((np.abs(xx) < .8) & (np.abs(yy) < .45)).astype(float))
    m = ((np.abs(xx) < .65) & (np.abs(yy) < .85)).astype(float)
    o['paper'] = grey(np.where((np.sin(yy * 40) > .5) & (np.abs(xx) < .5) & (np.abs(yy) < .7), .7, 1.) * (.9 + .1 * xx), m)
    m = ss(.85, .8, RR); o['coin'] = grey(np.clip(.7 + .25 * (yy - xx) * .7 + .2 * np.exp(-((RR - .68) / .05) ** 2) + .15 * star(5, .45, .2), 0, 1), m)
    for i in range(3):
        rr = np.random.default_rng(20 + i); k = 7 + i
        angs = np.sort(rr.uniform(0, 6.28, k)); rads = rr.uniform(.45, .9, k)
        m = drawn(lambda d, s: d.polygon([(s / 2 + math.cos(a) * q * s / 2, s / 2 + math.sin(a) * q * s / 2) for a, q in zip(angs, rads)], fill=255))
        o[f'chip{i}'] = grey(np.clip(.6 + .3 * (yy - xx) + .15 * n2(6, 30 + i), 0, 1), m)
    m = drawn(lambda d, s: d.polygon([(s * .5, s * .02), (s * .6, s * .4), (s * .56, s * .98), (s * .42, s * .7), (s * .44, s * .3)], fill=255))
    o['splinter'] = grey(np.clip(.7 + .3 * np.sin(xx * 60) * .5 + xx, 0, 1), m)
    m = drawn(lambda d, s: d.polygon([(s * .3, s * .05), (s * .85, s * .6), (s * .2, s * .95)], fill=255))
    o['shard'] = white(m * (.35 + .65 * (1 - ndimage.gaussian_filter(m, 6))) + m * .3 * (np.abs(xx + yy * .5 - .1) < .06))
    m = ss(.03, -.03, np.abs(xx) - .07) * (np.abs(yy) < .95); o['straw'] = grey(.8 + .2 * np.sin(yy * 9), m)
    # butterfly, wings spread
    wing = np.maximum(ss(1, .9, np.hypot((np.abs(xx) - .45) / .45, (yy - .25 - (np.abs(xx) - .45) * .5) / .4)), ss(1, .9, np.hypot((np.abs(xx) - .35) / .3, (yy + .35) / .3)))
    body = ss(1, .8, np.hypot(xx / .06, yy / .5))
    o['butterfly'] = grey(np.clip((.55 + .45 * ss(.9, .3, np.hypot(np.abs(xx) - .3, yy))) * (1 - body * .8) - .3 * (np.sin(np.arctan2(yy, np.abs(xx)) * 14) > .9), 0, 1), np.maximum(wing, body))
    # wisp, swirl, bolt, mist
    w_ = np.exp(-((xx - .3 * np.sin(yy * 3)) / (.18 + .1 * (yy + 1))) ** 2) * ss(1, .3, np.abs(yy))
    o['wisp'] = white(np.clip(w_ * (.75 + .2 * n2(3, 40, 3)), 0, 1))
    sw = (np.sin(AA * 3 + RR * 12) * .5 + .5) ** 3 * ss(1, .5, RR) * ss(.05, .3, RR)
    o['swirl'] = white(sw)
    def bolt(d, s, seed):
        rr = np.random.default_rng(seed); p = [(s / 2, 0)]
        for i in range(1, 13): p.append((s / 2 + rr.normal(0, s * .08) * math.sin(i / 12 * 3.14), i / 12 * s))
        d.line(p, fill=255, width=int(s * .025))
        for j in (4, 7):
            q = [p[j]]
            for i in range(4): q.append((q[-1][0] + rr.normal(s * .05 * (1 if j == 4 else -1), s * .03), q[-1][1] + s * .06))
            d.line(q, fill=255, width=int(s * .012))
    for i in range(2):
        m = drawn(lambda d, s: bolt(d, s, 50 + i)); o[f'bolt{i}'] = white(np.clip(m + ndimage.gaussian_filter(m, 8) * 2.5, 0, 1))
    o['mist'] = white(np.clip(ss(1, .1, RR) * (.65 + .2 * n2(2, 60, 3)), 0, 1))
    o['puff'] = grey(np.clip(.75 + .25 * yy - .06 * n2(3, 61, 3), 0, 1), ss(.0, .5, (1 - RR * 1.2) + .12 * n2(3, 62, 3)))
    # cartoon cloud
    cl = np.zeros_like(xx)
    for x, y, q in ((-.45, -.1, .38), (0, .15, .5), (.45, -.1, .38), (0, -.2, .4), (-.2, .3, .3), (.25, .3, .3)): cl = np.maximum(cl, ss(.03, -.03, np.hypot(xx - x, yy - y) - q))
    o['cloud'] = grey(np.clip(shaded(cl, 14, .85), 0, 1), cl)
    o['beam'] = white(np.exp(-xx * xx * 8) * ss(1, .5, np.abs(yy)))
    o['arc'] = white(np.exp(-((RR - .75) / (.1 * (1 - np.abs(AA - 1.57) / 1.6).clip(.05))) ** 2) * (np.abs(AA - 1.57) < 1.5))
    # magic sigil
    def sigil(d, s):
        c = s / 2
        for q, w in ((.95, 6), (.86, 3), (.55, 4)): d.ellipse([c - q * c, c - q * c, c + q * c, c + q * c], outline=255, width=w * 2)
        for k in range(2):
            pts = [(c + math.cos(a) * .86 * c, c + math.sin(a) * .86 * c) for a in [k * math.pi / 3 + i * 2.0944 for i in range(4)]]; d.line(pts, fill=255, width=6)
        for i in range(24): a = i / 24 * 6.283; d.line([(c + math.cos(a) * .88 * c, c + math.sin(a) * .88 * c), (c + math.cos(a) * .93 * c, c + math.sin(a) * .93 * c)], fill=255, width=5)
    m = drawn(sigil); o['sigil'] = white(np.clip(m + ndimage.gaussian_filter(m, 5), 0, 1))
    # candle flame
    t = (yy + .8) / 1.7; wdt = .32 * np.sin(np.pi * np.clip(t, 0, 1) ** .6) * (1 - np.clip(t, 0, 1) * .5)
    f = np.clip(1 - np.abs(xx) / np.maximum(wdt, 1e-3), 0, 1) * ((t > 0) & (t < 1))
    o['candle'] = np.dstack([np.clip(f * 1.3 * (1.1 - t * .6), 0, 1), f, np.zeros_like(f), ss(0, .5, f)])
    o['ember'] = white(np.clip(np.exp(-RR * RR * 14) * 1.2 + np.exp(-RR * RR * 4) * .2, 0, 1) * ss(1, .7, RR))
    o['zzz'] = white(drawn(lambda d, s: d.line([(s * .25, s * .25), (s * .75, s * .25), (s * .25, s * .75), (s * .75, s * .75)], fill=255, width=int(s * .12), joint='curve')))
    return o


SEQS = [('smoke0', smoke, 11), ('smoke1', smoke, 23), ('smoke2', smoke, 37), ('fire0', fire, 41), ('fire1', fire, 53), ('fire2', fire, 67), ('flame0', flame, 71), ('flame1', flame, 83)]


def job(a):
    f, seed, i = a; return f((seed, i, 16))


if __name__ == '__main__':
    atlas = np.zeros((G * C, G * C, 4), np.float32); index = {}
    only = sys.argv[1:]   # e.g. `fire flame` rebakes just those rows of an existing atlas
    if only: atlas = np.asarray(Image.open(out('assets/fx/atlas.webp')).convert('RGBA'), np.float32) / 255
    def put(k, img): atlas[k // G * C:(k // G + 1) * C, k % G * C:(k % G + 1) * C] = img
    todo = [(j * 16 + i, (f, s, i)) for j, (name, f, s) in enumerate(SEQS) if not only or name.rstrip('0123456789') in only for i in range(16)]
    with Pool(4) as p: frames = p.map(job, [a for _, a in todo], chunksize=8)
    for (k, _), fr in zip(todo, frames): put(k, fr)
    for j, (name, _, _) in enumerate(SEQS): index[name] = j * 16
    k = len(SEQS) * 16
    for name, img in sprites().items():
        index[name] = k; put(k, fill(cv2.resize(img.astype(np.float32), (C, C), interpolation=cv2.INTER_AREA))); k += 1
    im = Image.fromarray((np.nan_to_num(atlas).clip(0, 1) * 255 + .5).astype(np.uint8))
    im.save(out('assets/fx/atlas.webp'), 'WEBP', quality=88, alpha_quality=90, method=5, exact=True)
    open(os.path.join(GAME, 'fx/atlas.js'), 'w').write('// Generated by tests/shrek/fx/atlas.py. Flipbooks hold 16 frames each.\nexport const GRID = 16;\nexport const SPR = ' + json.dumps(index) + ';\n')
    if os.path.isdir('/tmp/ov'):
        bg = Image.new('RGBA', im.size, (40, 50, 70, 255)); bg.alpha_composite(im); bg.convert('RGB').save('/tmp/ov/fx.jpg', quality=85)
    print(k, 'cells', os.path.getsize(out('assets/fx/atlas.webp')) // 1024, 'KiB')
