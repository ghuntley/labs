"""Procedural core textures: sprites, marks, tileable noise and a rune strip. Writes core.bin."""
import os, sys
import numpy as np, cv2
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fxlib import sstep, blur, webp, kitpack

N = 128
yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)
X = (xx + .5) / N * 2 - 1; Y = 1 - (yy + .5) / N * 2
R = np.hypot(X, Y); TH = np.arctan2(Y, X)


def fnoise(n, beta=2.0, seed=0, aniso=(1, 1)):
    """Tileable fractal noise in 0..1."""
    r = np.random.default_rng(seed); w = r.standard_normal((n, n))
    fy = np.fft.fftfreq(n)[:, None] * aniso[1]; fx = np.fft.fftfreq(n)[None, :] * aniso[0]
    f = np.hypot(fx, fy); f[0, 0] = 1
    s = np.fft.ifft2(np.fft.fft2(w) / f ** (beta / 2)).real
    s = (s - s.mean()) / s.std()
    return np.clip(0.5 + s * 0.2, 0, 1).astype(np.float32)


def cells(n, k, seed=0):
    """Tileable cellular noise: (F1, F2-F1)."""
    r = np.random.default_rng(seed); P = r.random((k, k, 2))
    g = (np.mgrid[0:n, 0:n].astype(np.float32) + .5) / n * k
    ci = np.floor(g).astype(int); d1 = np.full((n, n), 9.); d2 = d1.copy()
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            i, j = ci[0] + a, ci[1] + b; p = P[i % k, j % k]
            d = np.hypot(i + p[..., 0] - g[0], j + p[..., 1] - g[1])
            d2 = np.where(d < d1, d1, np.minimum(d2, d)); d1 = np.minimum(d1, d)
    return d1.astype(np.float32), (d2 - d1).astype(np.float32)


def angular(th, seed, k):
    r = np.random.default_rng(seed); v = np.r_[r.random(k)]; v = np.r_[v, v[0]]
    t = (th / (2 * np.pi) + 0.5) * k
    return np.interp(t, np.arange(k + 1), v).astype(np.float32)


def canvas(n, ss=4): return np.zeros((n * ss, n * ss), np.uint8)
def down(c, n): return cv2.resize(c, (n, n), interpolation=cv2.INTER_AREA).astype(np.float32) / 255
def pt(p, n, ss=4): return (int((p[0] * .5 + .5) * n * ss), int((.5 - p[1] * .5) * n * ss))


def bolt_path(r, a, b, depth=5, jag=0.25):
    pts = [np.array(a, float), np.array(b, float)]
    for _ in range(depth):
        out = [pts[0]]
        for p, q in zip(pts, pts[1:]):
            d = q - p; nrm = np.array([-d[1], d[0]])
            out += [(p + q) / 2 + nrm * r.normal(0, jag), q]
        pts = out
    return pts


def draw_path(c, pts, w, n, val=255):
    cv2.polylines(c, [np.array([pt(p, n) for p in pts], np.int32)], False, val, max(1, int(w)), cv2.LINE_AA)


# ------------------------------------------------------------------ sprites: (mask, core, shade)
S = {}
def spr(f): S[f.__name__] = f; return f
def soft(k=2.5): return np.clip(1 - R, 0, 1) ** k
def gauss(s): return np.exp(-(R / s) ** 2) * sstep(1, 0.8, R)


@spr
def glow(): m = np.clip(0.65 * gauss(0.28) + 0.5 * soft(2.2), 0, 1); return m, gauss(0.16), None
@spr
def halo(): m = soft(3) ; return m, m * 0.3, None
@spr
def dot(): m = sstep(0.9, 0.5, R); return m, sstep(0.7, 0.1, R), 0.5 + 0.4 * Y
@spr
def mote(): m = np.clip(gauss(0.35) * 1.2, 0, 1); return m, gauss(0.2), None
@spr
def spark():  # along x, head at +x
    t = (X + 1) / 2; w = 0.15 + 0.2 * t
    m = np.exp(-(Y / w) ** 2) * sstep(0, 0.85, t) ** 1.3 * sstep(1, 0.8, t)
    return np.clip(m * 1.3, 0, 1), np.exp(-(Y / (w * .45)) ** 2) * sstep(0.4, 0.95, t), None
@spr
def streak():
    m = np.exp(-(Y / 0.3) ** 2) * np.clip(1 - X ** 2, 0, 1) ** 1.5
    return m, np.exp(-(Y / 0.1) ** 2) * np.clip(1 - X ** 2, 0, 1), None
@spr
def bolt():
    d = np.hypot(np.maximum(np.abs(X) - 0.6, 0) / 0.38, Y / 0.9)
    m = np.clip(1 - d, 0, 1) ** 1.6
    return m, sstep(0.45, 0.1, d), None
@spr
def ring(): m = np.exp(-((R - 0.8) / 0.06) ** 2); return m, np.exp(-((R - 0.8) / 0.025) ** 2), None
@spr
def shock():
    n = angular(TH, 3, 40)
    m = sstep(0.35, 0.85, R) * sstep(0.95, 0.86, R) * (0.7 + 0.3 * n)
    return m, np.exp(-((R - 0.86) / 0.03) ** 2), None
@spr
def glint():
    a = np.exp(-np.abs(Y) * 28) * np.clip(1 - np.abs(X), 0, 1) ** 2 + np.exp(-np.abs(X) * 28) * np.clip(1 - np.abs(Y), 0, 1) ** 2
    return np.clip(a + gauss(0.15), 0, 1), gauss(0.12), None
@spr
def flare():
    a = np.exp(-np.abs(Y) * 40) * np.clip(1 - np.abs(X), 0, 1) ** 2.5
    return np.clip(a + gauss(0.12) + 0.3 * soft(4), 0, 1), gauss(0.1), None


def burst(seed, k=18, lo=0.35):
    r = np.random.default_rng(seed); m = np.zeros_like(R)
    for _ in range(k):
        a = r.uniform(0, 2 * np.pi); L = r.uniform(lo, 0.98); w = r.uniform(0.02, 0.07)
        u = X * np.cos(a) + Y * np.sin(a); v = -X * np.sin(a) + Y * np.cos(a)
        t = np.clip(u / L, 0, 1)
        m = np.maximum(m, (u > 0) * np.exp(-(v / (w * (1 - t) + 0.004)) ** 2) * (1 - t) ** 0.8)
    return np.clip(m + gauss(0.2), 0, 1), np.clip(gauss(0.16) + m * 0.5 * (1 - R), 0, 1), None
S['burst'] = lambda: burst(1); S['burst2'] = lambda: burst(7, 11, 0.5)


@spr
def flash():
    n = angular(TH, 11, 23) * 0.6 + angular(TH, 12, 61) * 0.4
    m = np.clip(1 - R / (0.45 + 0.55 * n), 0, 1) ** 1.5
    return np.clip(m * 1.4, 0, 1), gauss(0.22), None


@spr
def muzzle():  # side view, from -x to +x
    t = np.clip((X + 1) / 2, 0, 1); n = fnoise(N, 3.0, 5, (3, 1))
    w = 0.5 * np.sin(np.pi * t ** 0.6) * (1 - t * 0.5) + 0.02
    m = sstep(1, 0.2, np.abs(Y) / w + (n - 0.5) * 1.2) * sstep(1, 0.6, t)
    return m, sstep(0.6, 0, np.abs(Y) / w) * sstep(0.7, 0.1, t), None


@spr
def drop(): m = sstep(0.8, 0.6, R); return m * 0.8, np.exp(-(((X + .25) ** 2 + (Y - .3) ** 2) / 0.03)), 0.4 + 0.5 * sstep(0.3, 0.8, R)
@spr
def bubble():
    m = np.clip(np.exp(-((R - 0.78) / 0.07) ** 2) * 0.8 + 0.12 * sstep(0.8, 0.7, R) + np.exp(-(((X + .35) ** 2 + (Y - .4) ** 2) / 0.015)), 0, 1)
    return m, m * 0.5, None
@spr
def flake():
    n = fnoise(N, 3.4, 21); m = sstep(0.85, 0.3, R + (n - 0.5) * 0.8)
    return m, m * 0.2, 0.6 + 0.3 * Y
@spr
def bokeh(): m = sstep(0.9, 0.75, R) * (0.75 + 0.25 * sstep(0.4, 0.85, R)); return m, m * 0, None


def poly(seed, k, squash=1.0):
    r = np.random.default_rng(seed); c = canvas(N)
    a = np.sort(r.uniform(0, 2 * np.pi, k)) if k > 3 else np.array([0.2, 2.6, 3.6]) + r.uniform(-.2, .2, 3)
    rad = r.uniform(0.55, 0.95, k)
    cv2.fillPoly(c, [np.array([pt((np.cos(t) * q, np.sin(t) * q * squash), N) for t, q in zip(a, rad)], np.int32)], 255, cv2.LINE_AA)
    m = down(c, N); return m, m * 0.3, np.where(X * 0.6 + Y > 0.05, 0.85, 0.35)
S['chip'] = lambda: poly(3, 6); S['shard'] = lambda: poly(4, 3, 0.6)


@spr
def grit():
    r = np.random.default_rng(8); c = canvas(N)
    for _ in range(90):
        a = r.uniform(0, 6.3); d = abs(r.normal(0, 0.38))
        if d > 0.9: continue
        cv2.circle(c, pt((np.cos(a) * d, np.sin(a) * d), N), int(r.uniform(3, 11)), int(r.uniform(120, 255)), -1, cv2.LINE_AA)
    m = down(c, N); return m, m * 0, None


@spr
def leaf():
    w = 0.45 * np.maximum(np.sin(np.pi * np.clip((Y + 0.9) / 1.8, 0, 1)), 0) ** 0.8
    m = sstep(0.03, -0.03, np.abs(X) - w) * (np.abs(Y) < 0.9)
    return m, m * 0, 0.45 + 0.25 * (X > 0) - 0.3 * np.exp(-(X / 0.03) ** 2)
@spr
def pixel(): m = ((np.abs(X) < 0.8) & (np.abs(Y) < 0.8)).astype(np.float32); return m, m * 0.4, None


def crackle(seed):
    r = np.random.default_rng(seed); c = canvas(N)
    for i in range(6):
        a = i / 6 * 6.28 + r.uniform(-.4, .4); L = r.uniform(0.6, 0.95)
        p = bolt_path(r, (0, 0), (np.cos(a) * L, np.sin(a) * L), 5, 0.22); draw_path(c, p, 7, N)
        for _ in range(2):
            s = p[r.integers(6, 24)]; b = a + r.uniform(-1, 1)
            draw_path(c, bolt_path(r, s, s + 0.3 * np.array([np.cos(b), np.sin(b)]), 4, 0.25), 4, N, 180)
    core = down(c, N); return np.clip(core + blur(core, 4) * 2.5, 0, 1), core, None
S['crackle'] = lambda: crackle(2); S['crackle2'] = lambda: crackle(9)


@spr
def ripple():
    m = sum(np.exp(-((R - q) / 0.035) ** 2) * s for q, s in ((0.85, 1), (0.65, 0.55), (0.47, 0.3)))
    return np.clip(m, 0, 1), m * 0.5, 0.5 + 0.5 * np.sin(R * 30)


@spr
def crown():  # splash seen from the side, base at the bottom
    r = np.random.default_rng(4); c = canvas(N)
    for _ in range(26):
        a = r.uniform(-1.1, 1.1); L = r.uniform(0.5, 1.6) * (1 - abs(a) * 0.3); x0 = np.sin(a) * 0.3
        pts = [(x0 + np.sin(a) * L * t * 0.6, -0.9 + np.cos(a) * L * t - 0.5 * t * t * abs(a)) for t in np.linspace(0, 1, 12)]
        for i in range(11): cv2.line(c, pt(pts[i], N), pt(pts[i + 1], N), 200, int(16 * (1 - i / 12)) + 2, cv2.LINE_AA)
        cv2.circle(c, pt(pts[-1], N), 7, 255, -1, cv2.LINE_AA)
    m = blur(down(c, N), 0.8); return m, m * 0.4, 0.6 + 0.3 * Y


@spr
def ray():  # along x, bright at -x
    t = (X + 1) / 2; w = 0.25 + 0.5 * t
    m = np.exp(-(Y / w) ** 2 * 2) * (1 - t) ** 1.5 * sstep(0, 0.08, t) * sstep(1, 0.8, np.abs(Y))
    return m, m * 0.5, None


@spr
def swirl():
    n = fnoise(N, 3.4, 31)
    s = np.sin(TH * 3 + R * 9 + n * 6) * 0.5 + 0.5
    m = s ** 3 * sstep(1, 0.5, R) * sstep(0.05, 0.4, R)
    return m, m ** 2, None


@spr
def mist():
    n = fnoise(N, 3.3, 41); return sstep(1, 0.1, R + (n - 0.5) * 0.8) * 0.8, np.zeros_like(R), 0.5 + 0.3 * Y - (n - .5)


@spr
def ember():
    n = fnoise(N, 3.5, 51); m = sstep(0.7, 0.4, R + (n - 0.5)); return m, sstep(0.5, 0, R), None


@spr
def coals():
    d1, d2 = cells(N, 11, 5); n = fnoise(N, 3.0, 52)
    m = sstep(1, 0.4, R + (n - .5) * .8)
    hot = np.clip((1 - d1 * 1.3) * (0.4 + n * 1.4) - 0.2, 0, 1) * sstep(0, 0.15, d2)
    return m * np.clip(hot * 1.5, 0, 1), hot * m, None


def glyph(r, c, cx, cy, s, n, w):
    """An invented rune: strokes on a small lattice."""
    G = [(i, j) for i in (-1, 0, 1) for j in (-1.4, -0.5, 0.5, 1.4)]
    P = lambda g: (cx + g[0] * s * 0.6, cy + g[1] * s * 0.7)
    cur = G[r.integers(len(G))]
    cv2.line(c, pt(P((0, -1.4)), n), pt(P((0, 1.4)), n), 255, w, cv2.LINE_AA) if r.random() < 0.6 else None
    for _ in range(r.integers(3, 6)):
        nxt = G[r.integers(len(G))]
        if r.random() < 0.2: cv2.circle(c, pt(P(nxt), n), int(s * 0.3 * n * 2), 255, w, cv2.LINE_AA)
        else: cv2.line(c, pt(P(cur), n), pt(P(nxt), n), 255, w, cv2.LINE_AA)
        cur = nxt


def rune(seed):
    c = canvas(N); glyph(np.random.default_rng(seed), c, 0, 0, 0.65, N, 13); core = down(c, N)
    return np.clip(core + blur(core, 5) * 1.5, 0, 1), core, None
for i in range(4): S[f'rune{i}'] = (lambda i=i: rune(100 + i))


# ------------------------------------------------------------------ marks: (coverage, heat, shade)
M = 256
my, mx = np.mgrid[0:M, 0:M].astype(np.float32); MX = (mx + .5) / M * 2 - 1; MY = 1 - (my + .5) / M * 2
MR = np.hypot(MX, MY); MT = np.arctan2(MY, MX)


def cracks(seed, k=8, L=0.9, w=6, rings=0):
    r = np.random.default_rng(seed); c = canvas(M); paths = []
    for i in range(k):
        a = i / k * 6.28 + r.uniform(-.3, .3); l = L * r.uniform(0.5, 1)
        p = bolt_path(r, (np.cos(a) * .05, np.sin(a) * .05), (np.cos(a) * l, np.sin(a) * l), 5, 0.12); paths.append(p)
        for j in range(len(p) - 1): cv2.line(c, pt(p[j], M), pt(p[j + 1], M), 255, max(1, int(w * (1 - j / len(p)) + 1)), cv2.LINE_AA)
        for _ in range(2):
            s = p[r.integers(8, 24)]; b = a + r.choice([-1, 1]) * r.uniform(.4, .9)
            draw_path(c, bolt_path(r, s, s + 0.25 * np.array([np.cos(b), np.sin(b)]), 4, 0.15), 2, M, 200)
    for q in range(rings):
        for p, p2 in zip(paths, paths[1:] + paths[:1]):
            if r.random() < 0.7: draw_path(c, bolt_path(r, p[8 + q * 8], p2[8 + q * 8], 3, 0.1), 3, M, 200)
    return down(c, M)


def marks():
    out = []; n1, n2, n3 = fnoise(M, 3.0, 1), fnoise(M, 2.4, 2), fnoise(M, 3.4, 3)
    st = angular(MT, 5, 48) * .6 + angular(MT, 6, 130) * .4
    _, ce = cells(M, 14, 3)
    # 0 scorch
    a = sstep(0.95, 0.25, MR + (n1 - .5) * .7 + (st - .5) * .5 * MR) * (0.75 + 0.5 * n2)
    heat = sstep(0.6, 0.1, MR) * np.clip((1 - sstep(0, 0.12, ce)) * 0.8 + (n2 - .55) * 3, 0, 1)
    out.append((a, heat, n2))
    # 1 blaster scorch
    a = np.clip(sstep(0.5, 0.2, MR + (n1 - .5) * .4) + sstep(0.95, 0.3, MR + (st - .5) * .9) * 0.6, 0, 1)
    out.append((a, sstep(0.35, 0.0, MR + (n2 - .5) * .3) * (0.45 + 0.55 * (1 - sstep(0, 0.2, ce))) + sstep(0.15, 0, MR) * 0.4, n2))
    # 2 stone hole
    hole = sstep(0.2, 0.13, MR + (n2 - .5) * .15); rim = sstep(0.55, 0.3, MR + (n1 - .5) * .6)
    out.append((np.clip(hole + rim * .55 + cracks(1, 6, .9, 5) * .8, 0, 1), hole * 0, 0.6 * (1 - hole) + 0.3 * n2))
    # 3 metal hole
    hole = sstep(0.3, 0.24, MR); out.append((np.clip(hole + np.exp(-((MR - .4) / .12) ** 2) * .6 + sstep(.9, .3, MR) * .25, 0, 1), sstep(.45, .2, MR), 1 - hole))
    # 4 wood hole
    e = np.hypot(MX * 0.55, MY * 1.3); fib = fnoise(M, 2.6, 9, (6, 1))
    out.append((np.clip(sstep(.25, .15, np.hypot(MX * .8, MY)) + sstep(.6, .3, e + (fib - .5)) * .6, 0, 1), e * 0, fib))
    # 5 crack
    cr = cracks(7, 11, 0.95, 12, 2); out.append((np.clip(cr + sstep(.3, .1, MR + (n1 - .5) * .4) * .8 + blur(cr, 6) * .8, 0, 1), cr * sstep(1, .3, MR), n2))
    # 6 footprint, toe toward +x
    sole = sstep(1, .8, np.hypot((MX - .35) / .5, MY / .3)); heel = sstep(1, .8, np.hypot((MX + .55) / .28, MY / .24)); mid = sstep(1, .8, np.hypot((MX + .1) / .4, (MY - .08) / .17))
    tread = 0.75 + 0.25 * (np.sin(MX * 50) > 0)
    out.append((np.maximum(np.maximum(sole, heel), mid * .7) * tread, MX * 0, n2))
    # 7 blood
    r = np.random.default_rng(3); c = canvas(M)
    for _ in range(40):
        t = r.uniform(0, 6.3); d = abs(r.normal(0, .35)); cv2.circle(c, pt((np.cos(t) * min(d, .85), np.sin(t) * min(d, .85)), M), int(r.uniform(6, 40) * (1.1 - min(d, 1))), 255, -1, cv2.LINE_AA)
    out.append((np.clip(down(c, M) + sstep(.3, .22, MR + (n1 - .5) * .6), 0, 1), MX * 0, n2))
    # 8 frost
    _, c2 = cells(M, 20, 8); out.append((sstep(.95, .3, MR + (n1 - .5) * .8) * np.clip(.4 + (1 - sstep(0, .1, c2)) * .5 + (st - .5), 0, 1), MX * 0, n2))
    # 9 wet, 10 soot
    out.append((sstep(.8, .5, MR + (n3 - .5) * 1.2), MX * 0, n2))
    out.append((sstep(.95, .1, MR + (n1 - .5) * .9) * (.6 + .8 * n2), MX * 0, n2))
    return out


def grid(tiles, cols, n, padpx):
    rows = -(-len(tiles) // cols); C = n + 2 * padpx
    img = np.zeros((rows * C, cols * C, 3), np.float32); rects = []
    for i, t in enumerate(tiles):
        x, y = (i % cols) * C + padpx, (i // cols) * C + padpx
        t = np.dstack([np.clip(np.broadcast_to(ch, (n, n)), 0, 1) for ch in t])
        g = np.arange(n); e = sstep(0, 3, np.minimum(g, n - 1 - g)); t[..., 0] *= e[:, None] * e[None, :]
        img[y - padpx:y + n + padpx, x - padpx:x + n + padpx] = np.pad(t, ((padpx, padpx), (padpx, padpx), (0, 0)), mode='edge')
        rects.append((x, y, n, n))
    return img, rects


def noise_tex(n=256):
    a = fnoise(n, 3.0, 71); b = fnoise(n, 2.5, 72); d1, d2 = cells(n, 8, 73)
    ridge = 1 - np.abs(fnoise(n, 3.2, 74) - .5) * 5
    return np.dstack([a, b, np.clip(1 - d1, 0, 1)]), np.dstack([np.clip(ridge, 0, 1), fnoise(n, 2.8, 75, (1, 5)), 1 - sstep(0, .25, d2)])


def rune_strip(w=1024, h=64):
    """A horizontally tiling band of invented glyphs."""
    ss = 4; c = np.zeros((h * ss, w * ss), np.uint8); r = np.random.default_rng(77); k = 24
    for i in range(k):
        t = canvas(h); glyph(r, t, 0, 0, 0.62, h, 14)
        x0 = int((i + .5) * w / k * ss - h * ss / 2); seg = t[:, 8 * ss:-8 * ss]
        xs = (np.arange(seg.shape[1]) + x0 + 8 * ss) % (w * ss); c[:, xs] = np.maximum(c[:, xs], seg)
    return cv2.resize(c, (w, h), interpolation=cv2.INTER_AREA).astype(np.float32) / 255


def build(out, preview=None):
    names = list(S); tiles = []
    for nme in names:
        m, core, sh = S[nme](); tiles.append((m, core, np.full_like(R, .5) if sh is None else sh))
    img, rects = grid(tiles, 8, N, 8)
    mk, mrects = grid([(a, h, np.where(a > 0.01, 0.5 + (sh - 0.5) * 0.6, 0.5)) for a, h, sh in marks()], 4, M, 8)
    n1, n2 = noise_tex(); rs = rune_strip()
    P = kitpack.Pack(kind='fxcore', v=1, id='core', layout='mask', frames=len(names), size=[img.shape[1], img.shape[0]], still=True, names=names,
                     marks={'size': [mk.shape[1], mk.shape[0]], 'cols': 4, 'rows': mk.shape[0] // (M + 16), 'cell': M + 16, 'pad': 8})
    P.add('table', np.array([[*r, 0, 0, 1, 1, i / len(names)] for i, r in enumerate(rects)], np.float32))
    P.add('a', webp(img, 85)); P.add('marks', webp(mk, 72)); P.add('noise', webp(n1, 85)); P.add('noise2', webp(n2, 85)); P.add('runes', webp(rs, 85))
    print('core:', P.save(os.path.join(out, 'core.bin'), 6) // 1024, 'KB')
    if preview:
        Image.fromarray((img[..., 0] * 255).astype(np.uint8)).save(os.path.join(preview, 'sprites.jpg'))
        Image.fromarray((mk * 255).astype(np.uint8)).save(os.path.join(preview, 'marks.jpg'))
        Image.fromarray((rs * 255).astype(np.uint8)).save(os.path.join(preview, 'runes.jpg'))
