# Pieces for the hoarded corridors of Villa Straylight and Ashpool's chamber.
import math, random
import numpy as np
from straygeo import *
from kit import piece, family
import art, bl
import strayart2 as sa
import strayscan as ss

DEPS = ('straygeo.py', 'strayscan.py')
WD = Mat('dwood', '#b0a8a0', r=0.32)
WD2 = Mat('dwood', '#807c78', r=0.4)
BR = brass('#a88448', 0.38)
STEEL = painted('#6a6e72', 0.5, 0.7)
SILVER = metal('#b8bcc4', 0.35)


def relief(g, mat, name, r, x, y, z, w, h, d=0.08, n=20):
    """A picture pushed out into shallow relief, centred at (x, y)."""
    D = sa.depth(name, r, n, n); u, v = np.meshgrid(np.linspace(0, 1, n + 1), np.linspace(0, 1, n + 1))
    D[0] = D[-1] = 0; D[:, 0] = D[:, -1] = 0
    m = grid(np.stack([x + (u - 0.5) * w, y + (v - 0.5) * h, z + D * d], -1), np.stack([r[0] + u * (r[2] - r[0]), r[1] + v * (r[3] - r[1])], -1))
    m.N = norm(m.N + (0, 0, 1.5)); g.add(mat, m)


def _case(g, seed, cell=0, w=1.5, h=2.3, d=0.46):
    """Archaic glass-fronted museum case of glossy brown wood; back at z=0."""
    name = 'sl_curio' if cell < 4 else 'sl_curio2'; r = sa.sub(cell % 4, 2, 2, 0.035)
    g.box(WD2, -w / 2, 0.1, 0, w / 2, 0.82, d - 0.03, 0.01, skip='z')
    g.box(WD2.k(0.7), -w / 2 - 0.02, 0, 0, w / 2 + 0.02, 0.12, d, 0.015, skip='zy')
    for sx in (-1, 1):
        a, b = sorted((sx * 0.02, sx * (w / 2 - 0.05)))
        g.box(WD, a, 0.17, d - 0.03, b, 0.76, d - 0.01, 0.008, skip='z')
        g.box(WD, a + 0.09, 0.26, d - 0.01, b - 0.09, 0.67, d + 0.008, 0.015, skip='z')
        g.ball(BR, sx * 0.07, 0.5, d + 0.005, 0.018, 8)
        g.box(WD, sx * w / 2, 0.86, 0, sx * (w / 2 - 0.07), h, d, 0.01, skip='z')
        g.cyl(WD, sx * (w / 2 - 0.035), 0.9, d, 0.025, h - 0.95, 8, caps='')
    g.box(WD, -w / 2 - 0.04, 0.82, 0, w / 2 + 0.04, 0.87, d + 0.05, 0.015, skip='z')
    for i, (o, t) in enumerate(((0.0, 0.06), (0.03, 0.04), (0.06, 0.05), (0.08, 0.03))):
        y = h + sum((0.06, 0.04, 0.05, 0.03)[:i]); g.box(WD, -w / 2 - o, y, 0, w / 2 + o, y + t, d + o, 0.01, skip='z')
    if seed % 2: g.ext(WD, [(-0.45, 0), (0.45, 0)] + [(0.45 * math.cos(a), 0.2 * math.sin(a)) for a in np.linspace(0.2, PI - 0.2, 9)], 0.05, 0, h + 0.18, d - 0.06, bev=0.01)
    else:
        for sx in (-1, 1): g.lathe(WD, sx * (w / 2 - 0.05), h + 0.18, d - 0.02, [(0.04, 0), (0.05, 0.03), (0.02, 0.07), (0.045, 0.12), (0.01, 0.22), (0, 0.23)], 8)
    iw = w - 0.14; ih = h - 0.87
    g.box(WD2.k(0.5), -iw / 2, 0.87, 0, iw / 2, h, 0.1, 0, skip='z')
    relief(g, sa.M(name, e=0.3), name, r, 0, 0.87 + ih / 2, 0.14, iw, ih, 0.07)
    g.box(WD, -0.018, 0.87, d - 0.04, 0.018, h, d - 0.005, 0.005)
    for sx in (-1, 1): g.box(BR, sx * 0.03, 1.5, d - 0.01, sx * 0.045, 1.62, d + 0.01, 0)
    g.box(lampglow('#ffd8a8', 3), -iw * 0.4, h - 0.02, d * 0.7, iw * 0.4, h, d * 0.8, 0)
    g.quad(glass('#c0d0d8', 0.05), (-iw / 2, 0.87, d - 0.02), (iw, 0, 0), (0, ih, 0))
for i in range(8): family(f'sl_case{i}', _case, i, i, cell=0.4, maxpts=50)


def _frame(g, X, x, y, z, k, lean, name, ry=0):
    """Gilt frame with a painting, standing on y and leaning back."""
    q = ss.scan('fancy_picture_frame_02', 700, 512, skipmat='canvas', origin='wall')
    with g.at(x, y + 0.38 * k, z, ry, -lean, sc=k):
        X.add(q); g.panel(art.M(name), 0, 0.005, 0.012, 0.44, 0.54); g.box(WD2, -0.25, -0.3, -0.01, 0.25, 0.3, 0.005, 0)


def _rugroll(g, x, y, z, L, r, i, axis='z'):
    m = cyl(r, L, 12, caps=''); g.add(art.M(f'rug{i}', '#b0a8a0', mode='cloth'), fit(m, (0, 0, 0.6, 1)), xf(x, y, z, rx=PI / 2) if axis == 'z' else xf(x, y, z, rz=-PI / 2))
    capm = Mat('fabric', '#5a4a3a', mode='cloth')
    for e in (0, L):
        g.add(capm, disc(r, 12) if e else disc(r, 12).flip(), xf(x, y, z + e, rx=PI / 2) if axis == 'z' else xf(x + e, y, z, rz=-PI / 2))


def _hoard(g, seed):
    """A heap of crated and uncrated loot against a wall; back at z=0, about 2 m wide."""
    X = ss.Mix(g); chest = ss.scan('chest', 900); crate = ss.scan('old_military_crate', 700, 512, only='_a$', sat=0.5, gain=0.85)
    if seed == 1:
        X.add(chest, -0.45, 0, 0.35, 0.05, 1.2)
        X.add(crate, -0.45, 0.72, 0.33, -0.1, 1.1)
        X.add(ss.scan('avase', 800), -0.5, 1.05, 0.33, 0.4, 1.1)
        _frame(g, X, 0.5, 0, 0.3, 1.6, 0.16, 'art13'); _frame(g, X, 0.62, 0, 0.5, 1.0, 0.22, 'art1', -0.1)
        X.add(ss.scan('bvase', 800), 0.12, 0, 0.6, 0, 1.0)
    elif seed == 2:
        for i in range(5): _rugroll(g, -0.85 + (i % 3) * 0.25 + (i // 3) * 0.125, 0.12 + (i // 3) * 0.215, 0.05 + 0.03 * i, 0.7, 0.12, i % 4)
        X.add(crate, 0.5, 0, 0.33, -0.05, 1.2); X.add(crate, 0.52, 0.36, 0.32, 0.08, 1.2)
        X.add(ss.scan('horsehead', 900), 0.45, 0.72, 0.33, 0.6, 1.3)
        X.add(ss.scan('bpot', 600), 0.8, 0.72, 0.4, 0, 0.9)
        _frame(g, X, -0.6, 0.45, 0.2, 1.4, 0.1, 'art12')
    else:
        X.add(chest, -0.3, 0, 0.35, -0.04, 1.3)
        # a dust sheet thrown over a tall crate
        cols = [rbox(6, 0.1, 6).xf(T(0, -0.05, 0)), rbox(0.6, 1.2, 0.5).xf(T(0.75, 0.6, 0.4)), sphere(0.25).xf(T(0.7, 1.25, 0.4))]
        c = bl.cloth(2.6, 2.6, (0.75, 1.6, 0.4), cols, n=24, frames=60, ry=0.4, jitter=0.05, seed=3).copy()
        c.P[:, 2] = np.where(c.P[:, 2] < 0.1, 0.1 - (0.1 - c.P[:, 2]) * 0.1, c.P[:, 2]); c.P[:, 2] = np.where(c.P[:, 2] > 0.7, 0.7 + (c.P[:, 2] - 0.7) * 0.3, c.P[:, 2])
        dx = c.P[:, 0] - 0.75; c.P[:, 0] = 0.75 + np.where(np.abs(dx) > 0.35, np.sign(dx) * (0.35 + (np.abs(dx) - 0.35) * 0.3), dx)
        two(g, cloth('#7a7468'), resmooth(c))
        X.add(ss.scan('lion_head', 1200, 256), -0.4, 0.78, 0.35, 0.3, 1.2)
        X.add(ss.scan('bvase', 800), -0.05, 0.78, 0.3, 0, 0.7)
        _frame(g, X, -1.0, 0, 0.55, 1.1, 0.2, 'art14', 0.2)
    return X.done()
for i in (1, 2, 3): family(f'sl_hoard{i}', _hoard, i, cell=0.4, maxpts=60, lods=((0.4, 0.04), (0.15, 0.1)))


@piece(ground=False, cell=0.4, maxpts=30)
def sl_masks(g):
    """Masks of beaten silver in a shallow case; back at z=0, centred."""
    r = sa.sub(2, 2, 2, 0.035); r = (r[0], r[1] + (r[3] - r[1]) * 0.34, r[2], r[3]); w, h = 1.4, 0.92
    g.cc(WD2, 0, 0, 0.03, w, h, 0.06, 0)
    for (a, b, c, d) in ((-w / 2 - 0.06, h / 2, w / 2 + 0.06, h / 2 + 0.06), (-w / 2 - 0.06, -h / 2 - 0.06, w / 2 + 0.06, -h / 2), (-w / 2 - 0.06, -h / 2, -w / 2, h / 2), (w / 2, -h / 2, w / 2 + 0.06, h / 2)):
        g.box(WD, a, b, 0, c, d, 0.18, 0.01, skip='z')
    relief(g, sa.M('sl_curio', e=0.25), 'sl_curio', r, 0, 0, 0.065, w, h, 0.035, 24)


@piece(ground=False, lit='p')
def sl_globe(g):
    """Dull brass bracket holding a globe of white light; back at z=0."""
    g.lathe(BR, 0, 0, 0, [(0.1, 0), (0.1, 0.015), (0.07, 0.03), (0.03, 0.05), (0, 0.05)], 10, axis='z')
    g.tube(BR, spline([(0, 0, 0.04), (0, -0.08, 0.2), (0, -0.04, 0.33), (0, 0.05, 0.36)], 4), 0.016, 6)
    g.tube(BR, spline([(0, -0.05, 0.12), (0, -0.14, 0.2), (0, -0.12, 0.26), (0, -0.08, 0.23)], 3), 0.008, 4)
    g.lathe(BR, 0, 0.03, 0.36, [(0.02, 0), (0.04, 0.02), (0.09, 0.07), (0.08, 0.075)], 12); g.ball(lampglow('#fff0dc', 5), 0, 0.21, 0.36, 0.14, 12)


@piece(cell=0.5, maxpts=50)
def sl_rib(g):
    """An organic concrete rib spanning a 5.4 m corridor, 4.5 m high."""
    c = Mat('sl_vault', '#7c766e'); P = []
    for t in np.linspace(0, 1, 29):
        a = PI * (1 - t); x = math.cos(a); y = math.sin(a)
        P.append((2.62 * math.copysign(abs(x) ** 0.6, x), 4.42 * abs(y) ** 0.8, 0))
    P = A([(-2.62, -0.1, 0)] + P[1:-1] + [(2.62, -0.1, 0)])
    sc = np.array([1.5 - 0.7 * math.sin(i / (len(P) - 1) * PI) for i in range(len(P))])
    t = norm(np.gradient(P, axis=0)); n = np.c_[t[:, 1], -t[:, 0], 0 * t[:, 0]]
    a = np.linspace(-PI / 2, PI / 2, 9); prof = np.c_[0.3 * np.sin(a), 0.3 * np.cos(a) - 0.05]
    prof = np.vstack([(-0.3, -0.5), prof, (0.3, -0.5)])
    Q = P[:, None] + (n[:, None] * prof[None, :, 1:] + A((0, 0, 1)) * prof[None, :, :1]) * sc[:, None, None]
    m = grid(Q); i = len(m.P) // 2
    g.add(c, m if m.N[i] @ n[len(P) // 2] > 0 else m.flip())


@piece(cell=0.6, maxpts=30)
def sl_ganglia(g):
    """Bundled colour-coded cables, 6 m along z, hanging about y=0."""
    R = random.Random(5)
    for i, c in enumerate(('#6a2018', '#1a2e5a', '#8a6a20', '#202020', '#2a4a32', '#8a8a84', '#202020', '#4a3050')):
        o = (i % 4 - 1.5) * 0.06; p = (i // 4) * 0.05; ph = R.uniform(0, 6); sag = R.uniform(0.06, 0.3)
        P = [(o * (1 + 0.6 * abs(math.sin(z * PI / 3))) + 0.03 * math.sin(z * 1.5 + ph), -p - sag * abs(math.sin(z * PI / 3)), z) for z in np.linspace(-3, 3, 13)]
        g.tube(rubber(c, 0.55), P, R.uniform(0.015, 0.03), 4, caps=False)
    for z in (-3, 0, 3): g.cc(STEEL, 0, -0.02, z * 0.99, 0.32, 0.16, 0.04, 0.005)


@piece(cell=0.4, maxpts=40)
def sl_toolcab(g):
    """Grey steel tool cabinet with shallow drawers, one open; back at z=0."""
    g.box(STEEL, -0.45, 0.08, 0, 0.45, 1.6, 0.55, 0.012, skip='z'); g.box(STEEL.k(0.6), -0.42, 0, 0, 0.42, 0.08, 0.5, 0, skip='zy'); y = 1.56
    for i in range(9):
        h = 0.1 + i * 0.014; o = 0.22 if i == 4 else 0.07 if i == 6 else 0
        g.box(STEEL.k(0.9), -0.42, y - h + 0.008, 0.5, 0.42, y - 0.004, 0.57 + o, 0.005, skip='z'); g.box(SILVER, -0.3, y - 0.035, 0.57 + o, 0.3, y - 0.02, 0.595 + o, 0)
        g.panel(Mat('plain', '#c8c0a8', 0.8), 0.3, y - h * 0.6, 0.572 + o, 0.08, 0.03)
        if o > 0.2:
            g.floor(Mat('plain', '#151515', 0.9), -0.4, 0.56, 0.4, 0.56 + o, y - 0.003)
            for k in range(5): g.box(SILVER, -0.3 + k * 0.13, y - 0.003, 0.6, -0.28 + k * 0.13, y + 0.005, 0.74, 0)
        y -= h


@piece(ground=False)
def sl_grille(g):
    """Hinged ornate grille of tarnished brass, standing ajar; back at z=0."""
    g.box(Mat('plain', '#050505', 1), -0.9, 0.2, 0, 0.9, 1.8, 0.02, 0); b = brass('#7a6038', 0.45)
    for (a, c, d, e) in ((-1, 0.1, 1, 0.2), (-1, 1.8, 1, 1.9), (-1, 0.2, -0.9, 1.8), (0.9, 0.2, 1, 1.8)): g.box(b, a, c, 0, d, e, 0.06, 0.01)
    with g.at(-0.9, 0.2, 0.06, -0.4):
        for (a, c, d, e) in ((0, 0, 1.8, 0.05), (0, 1.55, 1.8, 1.6), (0, 0, 0.05, 1.6), (1.75, 0, 1.8, 1.6)): g.box(b, a, c, -0.02, d, e, 0.02, 0.005)
        for i in range(1, 9): g.rod(b, (i * 0.2, 0, 0), (i * 0.2, 1.6, 0), 0.012, 4, caps=False)
        for i in range(4):
            for j in range(3): g.torus(b, 0.3 + i * 0.4, 0.3 + j * 0.5, 0, 0.18, 0.012, 14, 4, axis='z'); g.ball(b, 0.3 + i * 0.4, 0.3 + j * 0.5, 0, 0.03, 6)


@piece(cell=0.4, maxpts=40)
def sl_chest(g):
    """A broad chest of apothecary drawers, some ajar; back at z=0."""
    X = ss.Mix(g); q = ss.scan('vintage_wooden_drawer_01', 1200, 512, tint='#b09888')
    X.add(q, 0, 0, 0.34, 0, (1, 1, 0.66)); X.add(ss.scan('avase', 800), -0.5, 1.09, 0.3); X.add(ss.scan('bpot', 600), 0.4, 1.09, 0.3, 1)
    return X.done()


@piece(cell=0.5, maxpts=40)
def sl_whale(g):
    X = ss.Mix(g); g.cb(Mat('bmarble', mode='std'), 0, 0, 0, 0.9, 0.8, 0.9, 0.02); g.cb(BR, 0, 0.78, 0, 0.93, 0.03, 0.93, 0.005); g.cb(Mat('bmarble', mode='std'), 0, 0.81, 0, 0.96, 0.05, 0.96, 0.01)
    X.add(ss.scan('bronze_whale_statue', 2000, 512), 0, 0.86, 0, 0, 1.3); return X.done()


# ------------------------------------------------------------------ Ashpool's chamber
@piece(cell=0.15, maxpts=240, lods=((0.5, 0.02), (0.2, 0.06)))
def sl_armchair(g):
    """Huge creased leather armchair on square chrome legs."""
    X = ss.Mix(g); q = ss.scan('mid_century_lounge_chair', 9000, 1024)
    q = ss.keep(q, ss.centres(q)[:, 1] > 0.27)
    def f(P):
        P = P.copy(); up = np.maximum(P[:, 1] - 0.5, 0)
        P[:, 2] += up * 0.5; P[:, 1] += up * 0.75 - 0.06; P[:, 0] *= 1.15 + up * 0.35; P[:, 2] -= 0.12; return P
    X.add(ss.recolour(ss.warp(q, f), '#b09888', r=0.55, rk=False))
    ch = chrome('#c8ccd0', 0.18)
    for sx in (-1, 1):
        for sz in (-0.2, 0.22): g.cb(ch, sx * 0.3, 0, sz, 0.07, 0.3, 0.07, 0.008)
        g.cb(ch, sx * 0.3, 0.25, 0.01, 0.05, 0.05, 0.44, 0.005)
    for sz in (-0.2, 0.22): g.cb(ch, 0, 0.25, sz, 0.6, 0.05, 0.05, 0.005)
    g.add(Mat('bleather', '#806050'), rbox(0.66, 0.1, 0.52, 0.04, 2), T(0, 0.31, 0.02))
    g.mark('seat', 0, 0.44, 0.05)
    return X.done()


def _pelt(seed, w, d, f, n=16):
    """A sheepskin: a lumpy four-lobed hide lying over f."""
    a, r = np.meshgrid(np.linspace(0, TAU, 33), np.linspace(0.02, 1, 7))
    R_ = 1 + 0.18 * np.cos(a * 4 + 0.8) + 0.1 * np.sin(a * 7 + seed) + (noise2(np.cos(a) * 3, np.sin(a) * 3, seed) - 0.5) * 0.3
    x = np.cos(a) * r * R_ * w / 2; z = np.sin(a) * r * R_ * d / 2
    y = f(x, z) + 0.05 * np.sqrt(np.clip(1 - r ** 4, 0, 1)) + (noise2(x * 6, z * 6, seed) - 0.5) * 0.04
    m = grid(np.stack([x, y, z], -1), np.stack([x, z], -1)); return m if m.N[:, 1].mean() > 0 else m.flip()


@piece(cell=0.3, maxpts=160)
def sl_brassbed(g):
    """Wide brass bed heaped with sheepskins and carpet pillows; head toward -z."""
    R = random.Random(4); W, Ln = 2.2, 2.4
    post = [(0.03, 0), (0.05, 0.05), (0.035, 0.1), (0.035, 0.4), (0.055, 0.45), (0.035, 0.5)]
    for sz, h in ((-1, 1.7), (1, 1.0)):
        z = sz * Ln / 2
        for sx in (-1, 1):
            g.lathe(BR, sx * W / 2, 0, z, post + [(0.035, h - 0.1), (0.05, h - 0.05), (0.03, h), (0.07, h + 0.06), (0.06, h + 0.11), (0.015, h + 0.16), (0, h + 0.2)], 10)
        top = lambda x: h - 0.12 + 0.18 * math.cos(x / W * PI)
        g.tube(BR, [(x, top(x), z) for x in np.linspace(-W / 2, W / 2, 15)], 0.025, 8)
        g.tube(BR, [(x, top(x) - 0.14, z) for x in np.linspace(-W / 2, W / 2, 15)], 0.014, 6)
        g.rod(BR, (-W / 2, 0.4, z), (W / 2, 0.4, z), 0.025, 8)
        for i in range(1, 12):
            x = -W / 2 + i * W / 12; g.rod(BR, (x, 0.4, z), (x, top(x), z), 0.011, 6, caps=False)
            g.torus(BR, x, top(x) - 0.07, z, 0.055, 0.008, 10, 4, axis='z')
            if i % 2: g.ball(BR, x, 0.4 + (h - 0.6) * 0.6, z, 0.03, 8, sy=1.5)
    for sx in (-1, 1): g.cb(BR, sx * W / 2, 0.3, 0, 0.03, 0.12, Ln, 0.005)
    mat = rbox(W - 0.1, 0.3, Ln - 0.1, 0.06, 2).xf(T(0, 0.47, 0)); g.add(cloth('#8a7a68'), mat)
    cols = [rbox(8, 0.1, 8).xf(T(0, -0.05, 0)), mat, sphere(0.4).xf(xf(0.3, 0.6, 0.2, s=(1.2, 0.3, 1.5)))]
    c = bl.cloth(3.0, 2.3, (0.1, 0.85, 0.05), cols, n=36, frames=60, ry=0.06, jitter=0.12, seed=2)
    two(g, cloth('#4a1418', 'velvet'), c)
    f = lambda x, z: 0.7 + 0.06 * np.exp(-((x - 0.3) ** 2 + (z - 0.2) ** 2) * 3)
    for i, (x, z, cc) in enumerate(((0.25, 0.55, '#d8ccb4'), (-0.45, 0.1, '#b8a890'), (0.45, -0.15, '#cfc0a0'), (-0.4, 0.7, '#c8b898'), (0.05, 0.15, '#a89880'))):
        g.add(cloth(cc, 'sl_fleece'), _pelt(i, 1.3, 1.0, lambda a, b: f(a + x, b + z) - 0.3 * np.clip((np.abs(a + x) - 1.0) * 5, 0, 1)), xf(x, 0.015 * i, z))
    for i in range(6):
        p = displace(pillow(0.7, 0.5, 0.24, 10), 0.012, 6, i)
        g.add(art.M(f'rug{i % 4}', '#c8c0b8', mode='cloth'), fit(p, (0.1, 0.2, 0.9, 0.8)), xf(-0.68 + (i % 3) * 0.68 + (i // 3) * 0.1, 0.9 - (i // 3) * 0.08, -0.95 + (i // 3) * 0.28, R.uniform(-0.25, 0.25), 1.05 - (i // 3) * 0.3))


def _screen(g, w, h, bulge, k, e=1.1):
    u, v = np.meshgrid(np.linspace(-1, 1, 7), np.linspace(-1, 1, 7)); r = sa.sub(k, 2, 2, 0.03)
    s = 1 - 0.08 * (np.abs(u) * np.abs(v)) ** 2
    P = np.stack([u * s * w / 2, v * s * h / 2, bulge * (1 - (u ** 2 + v ** 2) / 2)], -1)
    g.add(sa.M('sl_screens', e=e, mode='screen', z=1.0, x=k * 0.23), grid(P, np.stack([r[0] + (u + 1) / 2 * (r[2] - r[0]), r[1] + (v + 1) / 2 * (r[3] - r[1])], -1)))


def _tv(g, X, kind, x, y, z, k, scr, ry=0):
    with g.at(x, y, z, ry, sc=k):
        if kind == 0:
            X.add(ss.scan('tv', 450))
            if scr is not None:
                with g.at(-0.055, 0.255, 0.205): _screen(g, 0.36, 0.3, 0.02, scr)
        else:
            X.add(ss.scan('tv2', 450))
            if scr is not None:
                with g.at(0, 0.245, 0.158): _screen(g, 0.3, 0.24, 0.018, scr)


@piece(cell=0.3, maxpts=80)
def sl_monitors(g):
    """Grey steel rack of old monitors; back at z=0."""
    X = ss.Mix(g); R = random.Random(3)
    for sx in (-1, 1):
        for z in (0.05, 0.6): g.cb(STEEL, sx * 0.95, 0, z, 0.04, 2.5, 0.04, 0.004)
        g.rod(STEEL, (sx * 0.95, 0.2, 0.05), (sx * 0.95, 1.3, 0.6), 0.008, 4); g.rod(STEEL, (sx * 0.95, 1.3, 0.6), (sx * 0.95, 2.4, 0.05), 0.008, 4)
    lay = [[(0, 0), (0, None), (0, 2)], [(1, 3), (1, 0), (1, None), (1, 2)], [(0, 1), (0, 0), (0, 3)], [(1, 2), (0, None)]]
    for j, row in enumerate(lay):
        y = 0.15 + j * 0.6; g.box(STEEL, -0.97, y - 0.03, 0.03, 0.97, y, 0.62, 0.004)
        for i, (kind, scr) in enumerate(row):
            x = (i - (len(row) - 1) / 2) * (1.85 / max(len(row), 3))
            _tv(g, X, kind, x, y, 0.36, 0.98 if kind == 0 else 1.1, scr, R.uniform(-0.07, 0.07))
    for i in range(6): g.cable(rubber('#151515'), (-0.8 + i * 0.3, 2.2, 0.1), (-0.6 + i * 0.25, 0.1, 0.08), 0.2, 0.01)
    return X.done()


@piece(cell=0.3)
def sl_hifi(g):
    """A huge mid-century entertainment console; back at z=0."""
    w, h, d, y0 = 2.5, 1.1, 0.6, 0.2
    for sx in (-1, 1):
        for z in (0.1, 0.5): g.cyl(WD2, sx * 1.05, 0, z, 0.025, y0, 8, r2=0.045); g.cyl(BR, sx * 1.05, 0, z, 0.027, 0.06, 8, r2=0.032)
    g.box(Mat('walnut', '#c0a090'), -w / 2, y0, 0, w / 2, y0 + h, d, 0.02, skip='z')
    g.box(Mat('walnut', '#c0a090'), -w / 2 - 0.03, y0 + h, 0, w / 2 + 0.03, y0 + h + 0.04, d + 0.03, 0.012, skip='z')
    def part(u0, v0, u1, v1, z, e=0.0):  # v measured down the picture
        x0, x1 = (u0 - 0.5) * w, (u1 - 0.5) * w; ya, yb = y0 + (1 - v1) * h, y0 + (1 - v0) * h
        g.quad(sa.M('sl_hifi', e=e) if e else sa.M('sl_hifi'), (x0, ya, z), (x1 - x0, 0, 0), (0, yb - ya, 0), uv=(u0, 1 - v1, u1, 1 - v0))
        if z > d + 0.01: g.box(Mat('walnut', '#a08878'), x0, ya, d, x1, yb, z - 0.001, 0, skip='zZ')
    part(0, 0, 1, 1, d + 0.002)
    part(0, 0, 1, 0.13, d + 0.03); part(0, 0.85, 1, 1, d + 0.03); part(0, 0.13, 0.28, 0.85, d + 0.02); part(0.73, 0.13, 1, 0.85, d + 0.02)
    part(0.365, 0.6, 0.645, 0.775, d + 0.006, 0.6)
    for (u, v) in ((0.325, 0.607), (0.325, 0.66), (0.325, 0.713), (0.325, 0.766), (0.683, 0.632), (0.683, 0.74)):
        g.cyl(BR, (u - 0.5) * w, y0 + (1 - v) * h, d, 0.028 if u < 0.5 else 0.04, 0.03, 12, axis='z', bev=0.005)


@piece(cell=0.4, maxpts=50)
def sl_records(g):
    """Shelves of antique disc recordings in crumbling sleeves; back at z=0."""
    R = random.Random(9); g.box(WD2, -0.9, 0, 0, 0.9, 2.4, 0.3, 0.01, skip='z')
    r = sa.sub(0, 2, 2, 0.01); H_ = r[3] - r[1]; W_ = r[2] - r[0]
    rows = [(r[3] - H_ * 0.35, r[3] - H_ * 0.01), (r[3] - H_ * 0.92, r[3] - H_ * 0.45)]
    for j in range(6):
        y = 0.1 + j * 0.38; g.box(WD, -0.9, y - 0.03, 0.2, 0.9, y, 0.42, 0.005)
        for i in range(3):
            v0, v1 = rows[(i + j) % 2]; u0 = r[0] + R.uniform(0, 0.5) * W_; x0 = -0.86 + i * 0.575; z = 0.38 + R.uniform(-0.02, 0.02)
            g.quad(sa.M('sl_misc'), (x0, y, z), (0.57, 0, 0), (0, 0.34, 0), uv=(u0, v0, u0 + 0.5 * W_, v1))
            g.floor(Mat('plain', '#3a3028', 0.8), x0, 0.3, x0 + 0.57, z, y + 0.34)
    for x in (-0.9, -0.29, 0.29, 0.9): g.box(WD, x - 0.025, 0, 0.2, x + 0.025, 2.4, 0.43, 0.005)
    g.box(WD, -0.95, 2.38, 0, 0.95, 2.48, 0.47, 0.015); g.box(WD2, -0.9, 0, 0.2, 0.9, 0.08, 0.4, 0)


@piece(cell=0.3, maxpts=80)
def sl_bench(g):
    """Wide worktable littered with slabs of silicon."""
    X = ss.Mix(g); R = random.Random(7); g.cb(WD, 0, 0.78, 0, 2.4, 0.07, 1.0, 0.012)
    for sx in (-1, 1):
        for sz in (-1, 1): g.lathe(WD2, sx * 1.08, 0, sz * 0.4, [(0.035, 0), (0.04, 0.1), (0.06, 0.2), (0.04, 0.3), (0.05, 0.6), (0.06, 0.66)], 10); g.cb(WD2, sx * 1.08, 0.66, sz * 0.4, 0.11, 0.12, 0.11, 0.005)
        g.cb(WD2, sx * 1.08, 0.15, 0, 0.05, 0.06, 0.8, 0.005)
    g.cb(WD2, 0, 0.68, 0, 2.1, 0.1, 0.84, 0.005); g.cb(WD2, 0, 0.15, 0, 2.16, 0.06, 0.05, 0.005)
    pcb = ss.scan('circuit_board', 900, 512, skipmat='alpha')
    for (x, z, a, k) in ((-0.3, 0.2, 0.3, 1.1), (0.0, -0.22, 1.2, 1.0), (-0.95, 0.25, 2.5, 0.9), (-0.3, 0.18, 0.9, 0.7)):
        X.add(pcb, x, 0.86 + (0.05 if k == 0.7 else 0), z, a, k)
    for i in range(10):
        w = R.uniform(0.14, 0.28); x, z = R.choice([-0.6, -0.45, 0.15, 1.05, 0.1]) + R.uniform(-0.05, 0.05), R.uniform(-0.4, 0.4)
        with g.at(x, 0.85 + i * 0.004, z, R.uniform(0, 3)):
            g.cb(Mat('plain', '#20242c', 0.3, 0.6), 0, 0, 0, w, 0.015, w * 0.8, 0); g.floor(sa.M('sl_chiprug', e=0.15), -w / 2 + 0.01, -w * 0.4 + 0.01, w / 2 - 0.01, w * 0.4 - 0.01, 0.017, uv=(0.1 * (i % 5), 0.2, 0.1 * (i % 5) + 0.3, 0.5))
    X.add(ss.scan('meter', 800), -1.0, 0.85, -0.3, 0.4)
    for i in range(4): g.cable(rubber(['#602020', '#151515', '#203060', '#806020'][i], 0.5), (-0.8 + i * 0.2, 0.87, 0.1), (0.35, 0.87, -0.1 + i * 0.05), -0.03, 0.005)
    return X.done()


@piece(cell=0.2)
def sl_bottles(g):
    """A brass table crowded with half a dozen liquors and glasses."""
    from lib_props import _bottle, tumbler
    X = ss.Mix(g)
    g.lathe(BR, 0, 0, 0, [(0, 0), (0.28, 0), (0.28, 0.02), (0.2, 0.05), (0.06, 0.12), (0.04, 0.3), (0.07, 0.36), (0.04, 0.42), (0.04, 0.58), (0.12, 0.64), (0.4, 0.67), (0.42, 0.69), (0.42, 0.73), (0.4, 0.73), (0.39, 0.7), (0, 0.7)], 28)
    for i, (k, c) in enumerate((('whisky', '#6a3408'), ('flask', '#4a1408'), ('wine', '#14200e'), ('whisky', '#8a9088'), ('whisky', '#8a5a14'), ('wine', '#2a0c10'))):
        a = i * 1.05 + 0.3
        with g.at(math.cos(a) * 0.24, 0.7, math.sin(a) * 0.24, a, sc=1.1): _bottle(g, k, c, i * 3 % 16)
    for i in range(2):
        with g.at(math.cos(i * 2.5 + 0.5) * 0.1, 0.7, math.sin(i * 2.5 + 0.5) * 0.1): tumbler(g)
    X.add(ss.scan('brass_goblets', 500, 256, only='_01$'), 0.0, 0.7, -0.08, 0, 0.7)
    return X.done()


@piece(lit='p')
def sl_strewn(g):
    """Empties, loose papers and fallen books on the floor."""
    from lib_props import _bottle
    X = ss.Mix(g); R = random.Random(5)
    for i in range(7): g.add(art.M('paper', '#a09888'), quad((-0.1, 0, 0.14), (0.2, 0, 0), (0, 0.005, -0.28), uv=(0, 0, 1, 1)), xf(R.uniform(-0.6, 0.6), 0.02 + i * 0.002, R.uniform(-0.5, 0.5), R.uniform(0, 6)))
    for i, c in enumerate(('#14200e', '#6a3408')):
        with g.at(R.uniform(-0.4, 0.4), 0.06, R.uniform(-0.3, 0.3), R.uniform(0, 6), rz=PI / 2): _bottle(g, 'wine', c, i * 5)
    from lib_props import bookstack
    with g.at(0.35, 0.02, -0.3, 0.7): bookstack(g)
    return X.done()


def _painting(g, name):
    X = ss.Mix(g); _frame(g, X, 0, -0.38, 0, 1.0, 0, name); return X.done()
for i, n in enumerate(('art12', 'art13', 'art14', 'art3', 'art0', 'art1')): family(f'sl_painting{i}', _painting, n, ground=False, maxpts=20)
