# Pieces for the heart of Villa Straylight.
import math, random
import numpy as np
from straygeo import *
from kit import piece, family
import art, bl, kit, surf
import strayart as sa

DEPS = ('straygeo.py',)
LK = 6.0

PLAT = Mat('plain', '#c4c8d2', 0.3, 0.75)
GILT = Mat('plain', '#d8a848', 0.28, 1.0)
PEARL = Mat('plain', '#f2ece0', 0.22, 0.1, x=0.6)
LAPIS = Mat('plain', '#1e3aa8', 0.15, 0.1)
RUBY = Mat('plain', '#d0102a', 0.08, 0.2, e=0.5)
JADE = Mat('plain', '#18a070', 0.12, 0.1, e=0.15)


def _face():
    """The head of a scanned bust, turned to face +z."""
    m, maps = rawscan('marble_bust_01')
    a, cx, cz = -0.2047, -0.0216, 0.0099; c, s = math.cos(a), math.sin(a)
    R = np.array([[c, 0, -s], [0, 1, 0], [s, 0, c]])
    P = (m.P - (cx, 0, cz)) @ R.T; N = m.N @ R.T
    # level the eyes
    r = -0.06; Rz_ = np.array([[math.cos(r), -math.sin(r), 0], [math.sin(r), math.cos(r), 0], [0, 0, 1]]); o = A((0, 0.39, 0))
    P = (P - o) @ Rz_.T + o; N = N @ Rz_.T
    return Mesh(P, N, m.UV, m.I), maps


def _facemat(maps):
    if not surf.has_image('sl_face'):
        c = load_img(maps['c'], 'RGB', 512); l = sa.lum(c); n = load_img(maps['n'], 'RGB', 512)[..., :2] * 2 - 1
        hp = np.clip(l / np.maximum(sa.blur(l, 12, False), 0.05), 0.6, 1.2)
        surf.image('sl_face', np.repeat((0.82 * hp)[..., None], 3, 2).clip(0, 1), n, 0.32, 0.7)
    return surf.pic('sl_face', '#d0d4e0')


@piece(cell=0.06, maxpts=500, aor=0.12, lods=((0.5, 0.01), (0.2, 0.05)))
def sl_head(g):
    """The jewelled terminal: cloisonné over platinum, seed pearls and lapis, ruby eyes,
    a voice of gears and miniature organ pipes. Faces +z; built at 1:1.2 of its placed size."""
    m, maps = _face(); R = random.Random(12)
    # keep head and neck, drop the shoulders
    C = m.P[m.I].mean(1); keep = (C[:, 1] > 0.255) & (np.hypot(C[:, 0], C[:, 2] + 0.02) < 0.2)
    keep &= ~((C[:, 1] < 0.275) & (np.abs(C[:, 0]) > 0.075))
    m = sub(m, keep)
    from mesh import Geo2, lod
    q = Geo2(m.P, m.N, m.UV, np.zeros(len(m.P)), m.I, [{}]).take(lod(Geo2(m.P, m.N, m.UV, np.zeros(len(m.P)), m.I, [{}]), 6000, 0.01)); m = Mesh(q.P, q.N, q.UV, q.I)
    off = A((0, 0.02, 0.03)); m = Mesh(m.P + off, m.N, m.UV, m.I)
    g.add(_facemat(maps), m); B = caster(m)
    ctr = A((0, 0.41, 0.0)) + off

    def on(d, o=0.0):
        d = norm(d); h = hit(B, ctr + d * 0.4, -d); return None if h is None else (h[0] + d * o, norm(h[1] * 0.4 + d * 0.6))
    def sph(az, el): return A((math.sin(az) * math.cos(el), math.sin(el), math.cos(az) * math.cos(el)))

    # --- cloisonné coif fitted over the skull
    def rim(az):  # lowest elevation of the coif around the head
        k = abs(math.remainder(az, TAU)); return np.interp(k, [0, 0.5, 0.9, 1.3, 1.6, 2.0, PI], [0.5, 0.44, 0.25, 0.08, 0.05, -0.2, -0.45])
    na, ne = 40, 10; az = np.linspace(-PI, PI, na + 1); G = np.zeros((ne + 1, na + 1, 3))
    for i, a in enumerate(az):
        e0 = rim(a); D = np.array([sph(a, e0 + (PI / 2 - 0.02 - e0) * j / ne) for j in range(ne + 1)])
        P, _, ok = hits(B, ctr + D * 0.4, -D); r = np.where(ok, np.linalg.norm(P - ctr, axis=1), 0.1)
        G[:, i] = r[:, None]
    from scipy import ndimage
    r = ndimage.maximum_filter(G[..., 0], (3, 5), mode='wrap'); r = ndimage.gaussian_filter(r, 1.2, mode='wrap') + 0.006
    for i, a in enumerate(az):
        e0 = rim(a)
        for j in range(ne + 1): G[j, i] = ctr + sph(a, e0 + (PI / 2 - 0.001 - e0) * j / ne) * (r[j, i] + 0.004 * (1 - j / ne))
    G[:, -1] = G[:, 0]
    u, v = np.meshgrid(np.linspace(0, 1, na + 1), np.linspace(0, 0.5, ne + 1))
    g.add(sa.M('sl_enamel'), grid(G, np.stack([u, v], -1)))
    g.tube(GILT, G[0, :-1], 0.006, 6, loop=True); g.tube(GILT, G[2, :-1] + norm(G[2, :-1] - ctr) * 0.002, 0.003, 4, loop=True)
    # ribs of pearls and a jewelled band
    pearls = [strand(G[2:9, i] + norm(G[2:9, i] - ctr) * 0.003, 0.004, 5) for i in range(0, na, 5)]
    for i in range(0, na, 2):
        p = G[1, i]; n = norm(p - ctr)
        if i % 4: pearls.append(bead(0.005, 6).xf(T(*(p + n * 0.003))))
        else: g.add(RUBY if i % 8 else LAPIS, gem(0.008, 8), onto(p + n * 0.003, n)); g.add(GILT, torus(0.0085, 0.002, 8, 3), onto(p + n * 0.003, n))
    # diadem
    for k in range(-4, 5):
        i = na // 2 + k * 2; p = G[2, i]; n = norm(p - ctr); h = 0.06 * (1 - abs(k) / 6)
        up = norm(A((0, 1, 0)) + n * 0.5); q = p + up * h
        g.tube(GILT, [p, p + up * h * 0.5 + n * 0.006, q], 0.005, 6, r2=0.0015); g.ball(PEARL, *q, 0.006, 8)
        if k == 0:
            g.add(RUBY, gem(0.016, 10), onto(p + n * 0.008, n) @ Sc(0.8, 1, 1.3)); g.add(GILT, torus(0.017, 0.003, 16, 5), onto(p + n * 0.006, n) @ Sc(0.8, 1, 1.3))
        elif k < 4:
            j = i + 2; g.tube(GILT, [p + up * h * 0.3, (p + G[2, j]) / 2 + up * h * 0.6 + n * 0.008, G[2, j] + up * h * 0.3], 0.002, 4, caps=False)
    # finial
    top = G[-1, 0]; g.lathe(GILT, *top, [(0.02, -0.01), (0.022, 0.005), (0.008, 0.02), (0.012, 0.03), (0.004, 0.05), (0, 0.07)], 12); g.ball(LAPIS, top[0], top[1] + 0.03, top[2], 0.013, 10)

    # --- ruby eyes
    for sx in (-1, 1):
        h = hit(B, A((sx * 0.034, 0.39, 0.5)) + off, (0, 0, -1))
        if h: g.add(Mat('plain', '#ff1830', 0.05, 0.2, e=1.6), gem(0.0085, 10, 0.8), onto(h[0] - (0, 0, 0.002), (sx * 0.1, 0, 1)) @ Sc(1.35, 1, 0.8))
        # filigree at the temples
        pts = [on(sph(sx * a, e), 0.003) for a, e in ((0.75, 0.2), (0.85, 0.05), (0.95, -0.12), (0.9, -0.3), (0.75, -0.42))]
        pts = [q[0] for q in pts if q]
        if len(pts) > 2: g.tube(GILT, spline(pts, 4), 0.0022, 4); pearls.append(bead(0.005, 6).xf(T(*pts[-1])))
        # ear drops
        e = on(sph(sx * 1.62, -0.42))
        if e:
            p = e[0]; g.rod(GILT, p, p - (0, 0.03, 0), 0.0015, 4); g.ball(PEARL, *(p - (0, 0.015, 0)), 0.006, 8); g.add(LAPIS, gem(0.011, 8, 1.6), T(*(p - (0, 0.04, 0))))

    # --- the panel of five zircons at the back
    h = on(sph(PI, -0.05))
    if h:
        p = h[0] + (0, 0, -0.012)
        with g.at(m=align(p, p + (0, 0.1, -1))):
            g.cc(GILT, 0, 0, 0, 0.11, 0.04, 0.016, 0.004); g.cc(Mat('plain', '#101018', 0.3, 0.5), 0, 0, 0.008, 0.098, 0.03, 0.004, 0.001)
            for t in np.linspace(-0.038, 0.038, 5): g.add(Mat('plain', '#d8f0ff', 0.05, e=2.5), gem(0.0075, 8), onto((t, 0, 0.011), (0, 0, 1)))

    # --- gorget and shoulders
    nz = off[2] - 0.02
    g.lathe(GILT, 0, 0.2, nz, [(0.1, 0), (0.085, 0.02), (0.072, 0.05), (0.074, 0.075), (0.08, 0.085), (0.06, 0.09)], 32)
    for y, rr in ((0.225, 0.083), (0.25, 0.074), (0.272, 0.075)): g.torus(PLAT, 0, y, nz, rr, 0.005, 32, 6)
    for i in range(18):
        a = i * TAU / 18; n = A((math.sin(a), 0.3, math.cos(a))); g.add(LAPIS if i % 2 else RUBY, gem(0.007), onto(A((0, 0.238, nz)) + A((math.sin(a), 0, math.cos(a))) * 0.079, n))
    # breastplate
    secs = []
    prof = [(0.10, 0.11, 0.085), (0.125, 0.16, 0.1), (0.16, 0.2, 0.108), (0.19, 0.2, 0.102), (0.212, 0.16, 0.092), (0.228, 0.11, 0.082), (0.236, 0.08, 0.075)]
    th = np.linspace(0, TAU, 40, endpoint=False)
    for y, w, d in prof: secs.append(np.c_[np.sin(th) * w, np.full(40, y), nz + np.cos(th) * d])
    body = loft(secs, caps=False); g.add(sa.M('sl_enamel'), fit(body, (0, 0.5, 1, 0.66)))
    g.tube(GILT, secs[0], 0.007, 6, loop=True); g.tube(GILT, secs[3], 0.004, 4, loop=True)
    for i in range(0, 40, 5): g.tube(GILT, [s[i] * (1.01, 1, 1) for s in secs], 0.004, 5)
    # swags of pearls
    for k, (w, sag) in enumerate(((0.12, 0.07), (0.17, 0.1))):
        t = np.linspace(-1, 1, 20); x = t * w; y = 0.2 - sag * (1 - t ** 2) * 0.8
        z = nz + 0.112 * np.sqrt(np.clip(1 - (x / 0.215) ** 2, 0, 1)) + 0.006
        pearls.append(strand(np.c_[x, y, z], 0.005, 5))
    g.add(PEARL, join(pearls))
    # clockwork window in the breast
    with g.at(0, 0.165, nz + 0.108, sc=0.8):
        g.cyl(Mat('plain', '#0c0c12', 0.4, 0.5), 0, 0, -0.01, 0.045, 0.014, 24, axis='z'); g.torus(GILT, 0, 0, 0.006, 0.046, 0.006, 28, 6, axis='z')
        g.add(GILT, gear(0.024, 14, 0.006, 0.25, 4), T(-0.012, 0.008, 0.008)); g.add(PLAT, gear(0.016, 10, 0.006), T(0.02, -0.012, 0.01)); g.add(GILT, gear(0.011, 8, 0.006), T(0.018, 0.022, 0.009))
    # organ pipes fanned behind the shoulders, inside a gilt aureole
    with g.at(0, 0.2, nz - 0.13):
        for i in range(-7, 8):
            if abs(i) < 3: continue
            a = i * 0.17; d = A((math.sin(a), math.cos(a), 0)); L = 0.14 + 0.16 * math.cos(a * 0.8) ** 2 + 0.025 * (i % 2)
            with g.at(m=onto(d * 0.06, d)):
                g.lathe(PLAT if i % 2 else GILT, 0, 0, 0, [(0.004, 0), (0.009, 0.05), (0.010, L), (0.008, L), (0.008, L - 0.03)], 8)
                g.panel(Mat('plain', '#080808', 0.5), 0, L * 0.72, 0.0105, 0.01, 0.01)
            g.add(PEARL, bead(0.007, 6), T(*(d * (L + 0.075))))
    with g.at(0, 0.42, nz - 0.155):
        g.torus(GILT, 0, 0, 0, 0.21, 0.006, 40, 4, axis='z')
        for i in range(20):
            a = i * TAU / 20; d = A((math.cos(a), math.sin(a), 0))
            if d[1] < -0.6: continue
            g.add(LAPIS if i % 2 else RUBY, gem(0.009), onto(d * 0.21 + (0, 0, 0.006), (0, 0, 1)))
            g.rod(GILT, d * 0.215, d * (0.25 if i % 2 else 0.275), 0.004, 4, 0.0008, caps=False)
    g.rod(GILT, (0, 0.15, nz - 0.08), (0, 0.22, nz - 0.15), 0.01)
    # foot
    g.add(Mat('plain', '#14141c', 0.2, 0.3), lathe([(0, 0), (0.15, 0), (0.15, 0.03), (0.13, 0.04), (0.12, 0.06), (0.085, 0.075), (0.09, 0.09), (0.11, 0.1)], 40, angle=40), T(0, 0, nz) @ Sc(1, 1, 0.8))
    for y, rr in ((0.03, 0.15), (0.075, 0.087), (0.005, 0.152)): g.add(GILT, torus(rr, 0.005, 40, 5), T(0, y, nz) @ Sc(1, 1, 0.8))
    for i in range(16):
        a = i * TAU / 16; n = A((math.sin(a), 0.3, math.cos(a))); g.add(RUBY if i % 2 else LAPIS, gem(0.009), onto((math.sin(a) * 0.126, 0.05, nz + math.cos(a) * 0.101), n))


BRASS = brass('#b89048', 0.32)
WAL = Mat('dwood', '#c0a898')
PALE = Mat('dwood', '#ffffff')
BONE = Mat('plain', '#d8ccb0', 0.6)
CORK = Mat('plain', '#a07a50', 0.9)
PAPER = Mat('plain', '#d8ccb0', 0.85, x=0.5)


@piece(cell=0.15)
def sl_plinth(g):
    """Square pedestal of frosted glass, 1.5 m tall, with a brass lock plate."""
    fr = Mat('plain', '#8a9cb0', 0.35, 0, e=0.07, x=1.0)
    g.cb(Mat('bmarble', mode='std'), 0, 0, 0, 0.78, 0.08, 0.78, 0.015); g.cb(GILT, 0, 0.08, 0, 0.66, 0.03, 0.66, 0.008)
    g.cb(fr, 0, 0.11, 0, 0.5, 1.3, 0.5, 0.02, seg=2)
    for sx in (-1, 1):
        for sz in (-1, 1): g.cb(GILT, sx * 0.255, 0.11, sz * 0.255, 0.025, 1.3, 0.025, 0.005)
    for y in (0.3, 1.2): g.cb(GILT, 0, y, 0, 0.53, 0.02, 0.53, 0.005)
    g.cb(GILT, 0, 1.41, 0, 0.6, 0.04, 0.6, 0.01); g.cb(Mat('bmarble', mode='std'), 0, 1.45, 0, 0.66, 0.05, 0.66, 0.012)
    for k in range(4):
        with g.at(ry=k * PI / 2):
            for i in (-1, 0, 1): g.cb(GILT, i * 0.12, 0.36, 0.25, 0.01, 0.8, 0.006, 0)
    g.cc(GILT, 0, 1.31, 0.255, 0.12, 0.14, 0.015, 0.005); g.cyl(Mat('plain', '#050505', 0.5), 0, 1.32, 0.26, 0.014, 0.006, 12, axis='z'); g.cc(Mat('plain', '#050505', 0.5), 0, 1.3, 0.263, 0.01, 0.03, 0.006, 0)


def _curio(g, R, kind, x, y, z, k=1.0):
    """One small found object standing at (x, y, z)."""
    with g.at(x, y, z, R.uniform(-0.5, 0.5), sc=k):
        if kind == 0:  # ball on a cup
            g.lathe(BRASS, 0, 0, 0, [(0.03, 0), (0.008, 0.02), (0.008, 0.06), (0.03, 0.08)], 8); g.ball(R.choice([CORK, Mat('plain', '#2a4a8a', 0.3), Mat('plain', '#a02a20', 0.3), BONE]), 0, 0.11, 0, 0.035, 10)
        elif kind == 1:  # vial
            g.cyl(glass('#c0d0d0', 0.2), 0, 0, 0, 0.022, 0.13, 8, caps=''); g.cyl(Mat('plain', R.choice(['#c08030', '#3060a0', '#a03030', '#d8d0b0', '#408060']), 0.8), 0, 0.003, 0, 0.019, R.uniform(0.04, 0.1), 8, caps='t'); g.cyl(CORK, 0, 0.125, 0, 0.016, 0.025, 6, caps='t')
        elif kind == 2:  # ring on a stand
            g.cyl(WAL, 0, 0, 0, 0.03, 0.015, 8, caps='t'); g.rod(BRASS, (0, 0, 0), (0, 0.06, 0), 0.004, 4); g.torus(BRASS, 0, 0.11, 0, 0.05, 0.006, 16, 4, axis='z')
        elif kind == 3:  # hourglass
            for yy in (0, 0.14): g.cyl(WAL, 0, yy, 0, 0.045, 0.012, 8)
            g.lathe(glass('#d0d8d8', 0.25), 0, 0.012, 0, [(0.03, 0), (0.035, 0.03), (0.005, 0.064), (0.035, 0.098), (0.03, 0.128)], 8); g.cyl(Mat('plain', '#c8a060', 0.9), 0, 0.014, 0, 0.028, 0.03, 8, r2=0.005)
            for i in range(3): a = i * 2.1; g.rod(BRASS, (math.cos(a) * 0.04, 0, math.sin(a) * 0.04), (math.cos(a) * 0.04, 0.14, math.sin(a) * 0.04), 0.003, 4, caps=False)
        elif kind == 4:  # bird skull
            g.ball(BONE, 0, 0.04, -0.02, 0.04, 8, sc=(0.9, 0.9, 1.2)); g.rod(BONE, (0, 0.04, 0.01), (0, 0.015, 0.14), 0.02, 6, 0.002)
            for sx in (-1, 1): g.ball(Mat('plain', '#151010', 0.9), sx * 0.028, 0.048, 0.0, 0.014, 6)
        elif kind == 5:  # cog
            g.add(BRASS, gear(0.06, 12, 0.012, 0.4), T(0, 0.06, 0))
        elif kind == 6:  # goblet
            g.lathe(glass('#c8d8e0', 0.25), 0, 0, 0, [(0.03, 0), (0.004, 0.01), (0.004, 0.07), (0.035, 0.1), (0.035, 0.15)], 8); g.ball(Mat('plain', R.choice(['#e0e0e0', '#c04030', '#3050a0']), 0.2), 0, 0.115, 0, 0.02, 6)
        elif kind == 7:  # stack of coins
            for i in range(R.randint(2, 5)): g.cyl(BRASS, R.uniform(-0.004, 0.004), i * 0.008, 0, 0.025, 0.007, 10, caps='t')
        elif kind == 8:  # spiral spring
            t = np.linspace(0, 1, 20); g.tube(Mat('plain', '#b0b0b8', 0.3, 1), np.c_[np.cos(t * 25) * 0.025, t * 0.14, np.sin(t * 25) * 0.025], 0.003, 3, caps=False)
        elif kind == 9:  # little tower of blocks
            for i in range(3):
                with g.at(0, i * 0.045, 0, R.uniform(0, 1)): g.cb(Mat('plain', R.choice(['#8a3028', '#2a4068', '#c8b890', '#4a6a48']), 0.7), 0, 0, 0, 0.05, 0.045, 0.05, 0.004)
        else:  # shell
            t = np.linspace(0, 1, 16); r = 0.05 * (1 - t) + 0.004
            g.tube(Mat('plain', '#d8b8a0', 0.5), np.c_[np.cos(t * 9) * r, 0.05 + np.sin(t * 9) * r, t * 0.02], r * 0.6, 6)


def _shadowbox(g, seed, w=0.6, h=0.6, d=0.22, cell=0, frame=0):
    """A glazed assemblage box, back at z=0, centred in x, standing on y=0."""
    R = random.Random(seed); t = 0.035
    fm = [WAL, Mat('paint', '#b8b0a0', 0.7, y=1.0), Mat('dwood', '#806050'), Mat('paint', '#3a4a5a', 0.7, y=1.0)][frame % 4]
    inner = Mat('paint', R.choice(['#8a8070', '#5a6a78', '#6a5a48', '#a09888']), 0.8)
    for sx in (-1, 1): g.box(fm, sx * w / 2, 0, 0, sx * (w / 2 - t), h, d, 0.006, skip='z')
    g.box(fm, -w / 2 + t, 0, 0, w / 2 - t, t, d, 0.006, skip='z'); g.box(fm, -w / 2 + t, h - t, 0, w / 2 - t, h, d, 0.006, skip='z')
    g.box(BRASS, -w / 2 + t, h - t - 0.006, d - 0.012, w / 2 - t, h - t, d, 0); g.box(BRASS, -w / 2 + t, t, d - 0.012, w / 2 - t, t + 0.006, d, 0)
    iw, ih = w - 2 * t, h - 2 * t
    g.panel(sa.M('sl_boxes', e=0.3), 0, h / 2, 0.02, iw, ih, 0, sa.sub(cell, 3, 3, 0.03))
    g.box(lampglow('#ffc890', 3), -iw * 0.3, h - t - 0.008, d * 0.55, iw * 0.3, h - t, d * 0.7, 0)
    # a shelf and things in front of the backing
    n = max(1, int(iw / 0.24))
    for i in range(n): _curio(g, R, R.randrange(11), -iw / 2 + iw * (i + 0.5) / n, t, d * 0.6, R.uniform(0.8, 1.15))
    if R.random() < 0.6:
        g.rod(BRASS, (-iw / 2, h * 0.72, d * 0.6), (iw / 2, h * 0.72, d * 0.6), 0.004, 4, caps=False)
        for i in range(R.randint(2, 4)): g.torus(R.choice([BRASS, BONE, Mat('plain', '#a02a20', 0.4)]), R.uniform(-iw * 0.4, iw * 0.4), h * 0.72 - 0.03, d * 0.6, 0.035, 0.006, 12, 4, axis='x')
    if R.random() < 0.3: g.quad(glass('#c0d0d8', 0.05), (-iw / 2, t, d - 0.01), (iw, 0, 0), (0, ih, 0))


for i, (w, h) in enumerate(((0.62, 0.62), (0.5, 0.7), (0.8, 0.55), (0.56, 0.56), (0.7, 0.7), (0.46, 0.6), (0.66, 0.5), (0.6, 0.75), (0.75, 0.6))):
    family(f'sl_box{i}', _shadowbox, 100 + i, w, h, 0.2 + (i % 3) * 0.04, i, i, ground=False, cell=0.2, maxpts=60)


def _drawers(g, seed, w=1.2, h=0.9, d=0.4):
    """A cabinet of many small drawers, some pulled open. Back at z=0."""
    R = random.Random(seed); g.box(WAL.k(0.7), -w / 2, 0, 0, w / 2, h, d - 0.02, 0.01, skip='z'); g.box(WAL, -w / 2 - 0.02, h, 0, w / 2 + 0.02, h + 0.03, d + 0.02, 0.008, skip='z')
    y = 0.04
    while y < h - 0.1:
        rh = min(R.choice([0.12, 0.16, 0.2, 0.24]), h - y - 0.03); x = -w / 2 + 0.03
        while x < w / 2 - 0.12:
            cw = min(R.choice([0.2, 0.28, 0.4]), w / 2 - 0.03 - x); o = R.choice([0, 0, 0, 0.05, 0.12, 0.18])
            g.box(WAL.k(R.choice([0.8, 1.0])), x + 0.005, y + 0.005, d - 0.03, x + cw - 0.005, y + rh - 0.005, d + o, 0, skip='zY' if o else 'z')
            if o: g.floor(Mat('plain', '#1a1410', 0.9), x + 0.01, d - 0.02, x + cw - 0.01, d + o - 0.01, y + rh - 0.03)
            if o > 0.1: _curio(g, R, R.choice([7, 4, 10, 5]), x + cw / 2, y + rh - 0.03, d + o / 2, 0.7)
            g.ball(BRASS, x + cw / 2, y + rh / 2, d + o + 0.01, 0.012, 6)
            x += cw
        y += rh
family('sl_drawers', _drawers, 1, cell=0.25, maxpts=80); family('sl_drawers2', _drawers, 2, 0.9, 0.9, 0.4, cell=0.25, maxpts=80)


@piece(ground=False, cell=0.3, maxpts=120)
def sl_orrery(g):
    """An armillary sphere, centred on the origin."""
    for i, (r, ax, az) in enumerate(((1.0, 0, 0), (0.98, PI / 2, 0), (0.96, PI / 2, PI / 2), (0.9, 0.41, 0.3), (0.7, 1.1, 1.0), (0.5, 0.6, 2.0))):
        with g.at(ry=az, rx=ax):
            g.add(BRASS, lathe([(r, -0.025), (r + 0.012, -0.025), (r + 0.012, 0.025), (r, 0.025), (r, -0.025)], 64, angle=30))
            if i == 3:
                for k in range(48): a = k * TAU / 48; g.add(GILT, rbox(0.01, 0.07 if k % 4 == 0 else 0.03, 0.01), xf(math.cos(a) * (r + 0.015), 0, math.sin(a) * (r + 0.015), -a))
    g.rod(BRASS, (0, -1.15, 0), (0, 1.3, 0), 0.012, 6)
    for i, (r, a, c, s) in enumerate(((0.5, 0.5, '#b05a30', 0.06), (0.7, 2.6, '#3a6aa0', 0.08), (0.9, 4.2, '#c8b088', 0.1), (0.7, 5.3, '#d8d8d0', 0.04))):
        p = (math.cos(a) * r, 0, math.sin(a) * r); g.ball(Mat('plain', c, 0.4), *p, s, 14)
        if i == 2: g.add(BRASS, disc(0.17, 24, 0.12), xf(*p, rx=0.4)); g.add(BRASS, disc(0.17, 24, 0.12).flip(), xf(*p, rx=0.4))


@piece(ground=False, lit='p')
def sl_crane(g):
    """A folded paper crane, centred."""
    V = [(0, 0, 0.05), (0, 0, -0.05), (0, 0.03, 0), (0, -0.03, 0), (0.13, 0.05, -0.02), (-0.13, 0.05, -0.02), (0, 0.07, 0.1), (0, 0.06, 0.13), (0, 0.07, -0.11)]
    F = [(0, 2, 4), (2, 1, 4), (2, 0, 5), (1, 2, 5), (0, 4, 3), (3, 4, 1), (5, 0, 3), (3, 1, 5), (0, 3, 6), (6, 2, 0), (6, 7, 0), (1, 8, 3), (8, 1, 2)]
    m = soup(V, F, 10); two(g, Mat('plain', '#f0e8d8', 0.8, x=0.8), m)


def _flotsam(g, seed):
    """A loose cloud of keepsakes adrift in free fall."""
    R = random.Random(seed)
    for i in range(14):
        p = (R.uniform(-1, 1), R.uniform(-0.4, 0.4), R.uniform(-1, 1))
        with g.at(*p, R.uniform(0, 6), R.uniform(0, 6), R.uniform(0, 6)):
            k = i % 7
            if k == 0: g.cyl(BRASS, 0, 0, 0, 0.03, 0.006, 10)
            elif k == 1: g.add(BRASS, gear(0.05, 10, 0.01, 0.4))
            elif k == 2: g.ball(R.choice([PEARL, LAPIS, CORK]), 0, 0, 0, 0.025, 8)
            elif k == 3: g.torus(BRASS, 0, 0, 0, 0.04, 0.005, 14, 4)
            elif k == 4: two(g, PAPER, quad((-0.05, 0, 0.07), (0.1, 0, 0), (0, 0.02, -0.14)))
            elif k == 5: g.rod(BRASS, (0, 0, -0.05), (0, 0, 0.05), 0.005, 5); g.torus(BRASS, 0, 0, -0.065, 0.018, 0.005, 10, 4); g.cc(BRASS, 0.012, 0, 0.04, 0.02, 0.005, 0.015, 0)
            else: _curio(g, R, R.choice([1, 4, 10]), 0, 0, 0, 0.8)
family('sl_flotsam', _flotsam, 1, ground=False, lit='p'); family('sl_flotsam2', _flotsam, 2, ground=False, lit='p')


@piece(ground=False, cell=0.3, maxpts=60)
def sl_mobile(g):
    """A hanging mobile of rings and spheres, from y=0."""
    R = random.Random(3); g.rod(BRASS, (0, 0, 0), (0, -0.5, 0), 0.004, 4)
    def arm(p, L, a, depth):
        d = A((math.cos(a), 0, math.sin(a))) * L; g.rod(BRASS, p - d, p + d, 0.005, 4)
        for s in (-1, 1):
            q = p + d * s; e = q - (0, R.uniform(0.15, 0.35), 0); g.rod(BRASS, q, e, 0.003, 3, caps=False)
            if depth and s > 0 or depth > 1: arm(e, L * 0.6, a + 1.3 * s, depth - 1)
            elif R.random() < 0.5: g.ball(R.choice([PEARL, LAPIS, GILT, Mat('plain', '#a02a20', 0.3)]), *(e - (0, 0.05, 0)), R.uniform(0.04, 0.07), 10)
            else: g.add(BRASS, torus(0.08, 0.006, 16, 4), xf(*(e - (0, 0.08, 0)), a, PI / 2))
    arm(A((0, -0.5, 0)), 0.6, 0.3, 2)
