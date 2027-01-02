# Modelled fittings and clutter shared across sets.
import math, random
import numpy as np
import scene  # installs the light helpers on Geo
from scene import *
from kit import piece, family
import art, bl

LK = 6.0
def L(g, p, c=3000, i=3, **k): g.point(p, c, i * LK, **k)
def lc(c): return tuple(float(v) for v in lin2srgb(kelvin(c))) if isinstance(c, (int, float)) else hexc(c)
def label(g, r, y0, y1, i, n=10, arc=2.2, atlas='labels', grid_=(4, 4)):
    m = lathe([(r, y0), (r, y1)], n, -arc / 2, arc / 2, uvfit=True); u0, v0, u1, v1 = art.sub(i, *grid_)
    m.UV = np.c_[u0 + m.UV[:, 0] * (u1 - u0), v0 + m.UV[:, 1] * (v1 - v0)]; g.add(art.M(atlas), m)
def face(g, mat, x, y, z, w, h, i, cols=4, rows=4, ry=0): g.panel(mat, x, y, z, w, h, ry, art.sub(i, cols, rows))
def legs4(g, mat, w, d, h, r=0.02, inset=0.05, r2=None, sq=False):
    for sx in (-1, 1):
        for sz in (-1, 1):
            x, z = sx * (w / 2 - inset), sz * (d / 2 - inset)
            if sq: g.cb(mat, x, 0, z, r * 2, h, r * 2, 0.004)
            else: g.cyl(mat, x, 0, z, r, h, 8, r2=r2, caps='')

# ------------------------------------------------------------------ tableware
BOT = {'wine': [(0, 0), (0.036, 0), (0.038, 0.01), (0.038, 0.19), (0.03, 0.22), (0.015, 0.25), (0.014, 0.31), (0, 0.31)],
       'whisky': [(0, 0), (0.04, 0), (0.043, 0.01), (0.043, 0.17), (0.035, 0.2), (0.016, 0.215), (0.015, 0.27), (0, 0.27)],
       'beer': [(0, 0), (0.03, 0), (0.032, 0.01), (0.032, 0.12), (0.014, 0.18), (0.013, 0.23), (0, 0.23)],
       'sake': [(0, 0), (0.04, 0), (0.045, 0.02), (0.045, 0.2), (0.02, 0.27), (0.016, 0.33), (0, 0.33)],
       'flask': [(0, 0), (0.03, 0), (0.055, 0.06), (0.05, 0.12), (0.016, 0.17), (0.015, 0.22), (0, 0.22)]}
def _bottle(g, kind, c, lab, cap='#b09040'):
    pr = BOT[kind]; g.lathe(Mat('plain', c, 0.08, 0.0, x=0.5), 0, 0, 0, pr, 12)
    r = max(p[0] for p in pr); top = pr[-1][1]
    if kind != 'flask': label(g, r + 0.0015, top * 0.15, top * 0.5, lab, 8)
    g.cyl(metal(cap, 0.3) if cap != '#222222' else plastic(cap), 0, top - 0.035, 0, 0.0165, 0.04, 8)
for i, (k, c) in enumerate([('wine', '#1c3018'), ('wine', '#3a1014'), ('whisky', '#8a4a10'), ('whisky', '#a8b0a8'), ('beer', '#4a2408'), ('beer', '#1e4a1c'), ('sake', '#2a3a50'), ('sake', '#d8d0c0'), ('flask', '#6a1a10'), ('whisky', '#c08020')]):
    family(f'bottle{i}', _bottle, k, c, i * 3 % 16, ['#b09040', '#222222', '#802020'][i % 3])
BOTTLES = [f'bottle{i}' for i in range(10)]

def _shelfrow(g, seed, w=1.0):
    """A metre of assorted bottles as one piece."""
    R = random.Random(seed); x = -w / 2 + 0.05
    while x < w / 2 - 0.04:
        k = R.choice(list(BOT)); c = R.choice(['#1c3018', '#3a1014', '#8a4a10', '#a8b0a8', '#4a2408', '#2a3a50', '#c08020', '#6a1a10', '#204060'])
        f = R.uniform(0.85, 1.15); pr = [(a * f, b * f) for a, b in BOT[k]]
        with g.at(x, 0, R.uniform(-0.02, 0.02), R.uniform(-0.5, 0.5)):
            g.lathe(Mat('plain', c, 0.1, 0.0, x=0.5), 0, 0, 0, pr[1:], 8)
            r = max(p[0] for p in pr); top = pr[-1][1]
            if k != 'flask': label(g, r + 0.002, top * 0.15, top * 0.5, R.randrange(16), 5)
            g.cyl(Mat('plain', R.choice(['#b09040', '#222222', '#802020']), 0.4, 0.5), 0, top - 0.03, 0, 0.017, 0.035, 6, caps='t')
        x += R.uniform(0.1, 0.14)
for i in range(3): family(f'bottlerow{i}', _shelfrow, i, cell=0.2)

@piece()
def tumbler(g):
    g.lathe(glass('#c0c8d0', 0.25), 0, 0, 0, [(0, 0), (0.036, 0), (0.04, 0.09)], 12); g.cyl(Mat('plain', '#a85a10', 0.1, x=1.0), 0, 0.012, 0, 0.034, 0.035, 10)
@piece()
def pint(g):
    g.lathe(glass('#c0c8d0', 0.2), 0, 0, 0, [(0, 0), (0.032, 0), (0.042, 0.15)], 12); g.cyl(Mat('plain', '#c88018', 0.1, x=1.0), 0, 0.01, 0, 0.031, 0.11, 10, r2=0.039, caps=''); g.cyl(Mat('plain', '#f0e8d8', 0.8), 0, 0.12, 0, 0.039, 0.02, 10)
@piece()
def wineglass(g):
    g.lathe(glass('#c0c8d0', 0.25), 0, 0, 0, [(0.035, 0), (0.004, 0.01), (0.004, 0.09), (0.035, 0.12), (0.04, 0.15), (0.032, 0.2)], 12); g.lathe(Mat('plain', '#4a0810', 0.1), 0, 0, 0, [(0.005, 0.095), (0.033, 0.122), (0.037, 0.145), (0, 0.145)], 10)
@piece()
def cup(g):
    c = ceramic('#f0eee8'); g.lathe(c, 0, 0, 0, [(0, 0), (0.05, 0.002), (0.075, 0.012), (0.07, 0.014), (0, 0.008)], 16)
    g.lathe(c, 0, 0.008, 0, [(0.022, 0), (0.036, 0.02), (0.042, 0.06), (0.039, 0.06), (0.033, 0.022), (0, 0.01)], 14)
    g.add(Mat('plain', '#1e1008', 0.1), disc(0.037, 12), T(0, 0.058, 0)); g.add(c, torus(0.018, 0.005, 10, 5), xf(0.045, 0.04, 0, rx=PI / 2))
@piece()
def mug(g):
    c = ceramic('#d8d8d8'); g.lathe(c, 0, 0, 0, [(0, 0), (0.04, 0), (0.042, 0.1), (0.038, 0.1), (0.036, 0.01), (0, 0.01)], 14); g.add(c, torus(0.028, 0.007, 10, 5), xf(0.045, 0.05, 0, rx=PI / 2))
@piece()
def plate(g): g.lathe(ceramic('#f0eee8'), 0, 0, 0, [(0, 0.004), (0.08, 0.004), (0.13, 0.02), (0.128, 0.023), (0.08, 0.01), (0, 0.01)], 20)
@piece()
def ramen(g):
    g.lathe(ceramic('#8a1c14'), 0, 0, 0, [(0, 0), (0.04, 0), (0.045, 0.015), (0.09, 0.05), (0.1, 0.085), (0.095, 0.085), (0.085, 0.055)], 16)
    g.add(Mat('plain', '#b08040', 0.2), disc(0.09, 14), T(0, 0.07, 0)); g.ball(Mat('plain', '#f0e0c0', 0.4), 0.03, 0.072, 0.02, 0.02, 8, sy=0.5); g.ball(Mat('plain', '#4a7a30', 0.6), -0.03, 0.072, -0.01, 0.025, 8, sy=0.3)
    for o in (0, 0.015): g.rod(wood('#c0a070'), (-0.12, 0.09, o - 0.03), (0.12, 0.09, o - 0.01), 0.004, 4)
@piece()
def can(g):
    g.lathe(metal('#e0e0e0', 0.3), 0, 0, 0, [(0, 0.005), (0.026, 0), (0.033, 0.01), (0.033, 0.11), (0.027, 0.122), (0, 0.12)], 10)
@piece()
def ashtray(g):
    g.lathe(glass('#8090a0', 0.5), 0, 0, 0, [(0, 0), (0.06, 0), (0.065, 0.025), (0.05, 0.025), (0.045, 0.008), (0, 0.008)], 12)
    for i in range(3): g.add(paint('#d8b080'), rbox(0.008, 0.008, 0.03), xf(0.02 * math.cos(i * 2), 0.014, 0.02 * math.sin(i * 2), i * 2))
@piece()
def teapot(g):
    c = ceramic('#e8e4dc'); g.lathe(c, 0, 0, 0, [(0, 0), (0.05, 0), (0.085, 0.05), (0.08, 0.1), (0.045, 0.13), (0.04, 0.14), (0.01, 0.15), (0.012, 0.165), (0, 0.17)], 16)
    g.tube(c, spline([(0.07, 0.05, 0), (0.11, 0.07, 0), (0.14, 0.12, 0)], 4), 0.016, 8, r2=0.008); g.add(c, torus(0.04, 0.008, 12, 6), xf(-0.09, 0.07, 0, rx=PI / 2))
@piece()
def jar(g):
    g.cyl(glass('#c0c8c0', 0.3), 0, 0, 0, 0.05, 0.14, 12); g.cyl(Mat('spice', '#b06030'), 0, 0.005, 0, 0.045, 0.09, 10); g.cyl(brass(), 0, 0.14, 0, 0.052, 0.02, 12)

# ------------------------------------------------------------------ paper and small goods
def _books(g, seed, w=0.5, hmax=0.26):
    R = random.Random(seed); x = -w / 2; m = art.M('spines'); pg = Mat('plain', '#d8d0b8', 0.9)
    while x < w / 2 - 0.03:
        t = R.uniform(0.02, 0.055); h = R.uniform(0.7, 1.0) * hmax; d = h * R.uniform(0.62, 0.75); i = R.randrange(16); z = R.uniform(-0.01, 0.01)
        if R.random() < 0.06: x += 0.06; continue
        g.panel(m, x + t / 2, h / 2, z + d / 2, t, h, 0, art.sub(i, 16, 1, 0.05))
        u = art.sub(i, 16, 1, 0.3); side = (u[0], 0.3, u[0] + 0.002, 0.31)
        g.add(m, quad((x, 0, z - d / 2), (0, 0, d), (0, h, 0), uv=side)); g.add(m, quad((x + t, 0, z + d / 2), (0, 0, -d), (0, h, 0), uv=side))
        g.add(pg, quad((x, h, z + d / 2), (t, 0, 0), (0, 0, -d)))
        x += t + 0.002
for i in range(3): family(f'books{i}', _books, i, cell=0.15)
@piece()
def bookstack(g):
    R = random.Random(3); y = 0; m = art.M('spines')
    for _ in range(5):
        t = R.uniform(0.025, 0.05); w, d = R.uniform(0.2, 0.26), R.uniform(0.14, 0.18); i = R.randrange(16); u = art.sub(i, 16, 1, 0.3)
        with g.at(R.uniform(-0.02, 0.02), y, R.uniform(-0.02, 0.02), R.uniform(-0.3, 0.3)):
            b = rbox(w, t, d, 0.003).copy(); b.UV = np.tile([u[0], 0.3], (len(b.P), 1)); g.add(m, b, T(0, t / 2, 0))
            g.panel(Mat('plain', '#d8d0b8', 0.9), 0, t / 2, d / 2 + 0.001, w - 0.01, t - 0.008)
        y += t
@piece()
def papers(g):
    R = random.Random(1)
    for i in range(6): g.add(art.M('paper'), quad((-0.105, 0, 0.148), (0.21, 0, 0), (0, 0, -0.297), uv=(0, 0, 1, 1)), xf(R.uniform(-0.03, 0.03), 0.002 + i * 0.003, R.uniform(-0.03, 0.03), R.uniform(-0.4, 0.4)))
def _carton(g, i, w, h, d):
    m = art.M('goods'); u = art.sub(i)
    for (o, a, b) in (((-w / 2, 0, d / 2), (w, 0, 0), (0, h, 0)), ((w / 2, 0, -d / 2), (-w, 0, 0), (0, h, 0)), ((w / 2, 0, d / 2), (0, 0, -d), (0, h, 0)), ((-w / 2, 0, -d / 2), (0, 0, d), (0, h, 0))): g.add(m, quad(o, a, b, uv=u))
    g.add(m, quad((-w / 2, h, d / 2), (w, 0, 0), (0, 0, -d), uv=(u[0], u[1], u[0] + 0.01, u[1] + 0.01)))
for i, dm in enumerate([(0.16, 0.24, 0.06), (0.1, 0.14, 0.1), (0.2, 0.12, 0.14), (0.08, 0.2, 0.08)]): family(f'carton{i}', _carton, i * 5 + 1, *dm)
def _goodsrow(g, seed, w=1.0):
    R = random.Random(seed); x = -w / 2
    while x < w - w / 2 - 0.1:
        i = R.randrange(16); ww, hh, dd = R.uniform(0.08, 0.18), R.uniform(0.12, 0.28), R.uniform(0.06, 0.15)
        for _ in range(R.randint(1, 4)):
            if x + ww > w / 2: break
            with g.at(x + ww / 2, 0, R.uniform(-0.02, 0.02), R.uniform(-0.1, 0.1)):
                if i % 3 == 0:
                    r = ww / 2.4; g.cyl(metal('#c0c0c0'), 0, 0, 0, r, hh * 0.7, 10); label(g, r + 0.001, 0.01, hh * 0.7 - 0.01, i, 10, TAU * 0.999, 'goods')
                else: _carton(g, i, ww, hh, dd)
            x += ww + 0.01
        x += R.uniform(0, 0.05)
for i in range(3): family(f'goodsrow{i}', _goodsrow, i, cell=0.2)

# ------------------------------------------------------------------ furniture
def _table(g, w, d, h, top, leg, kind='four'):
    g.cb(top, 0, h - 0.04, 0, w, 0.04, d, 0.01, seg=2)
    if kind == 'four':
        legs4(g, leg, w, d, h - 0.04, 0.025, 0.07, sq=True)
        g.cb(leg, 0, h - 0.12, d / 2 - 0.07, w - 0.14, 0.08, 0.02, 0); g.cb(leg, 0, h - 0.12, -d / 2 + 0.07, w - 0.14, 0.08, 0.02, 0)
        for sx in (-1, 1): g.cb(leg, sx * (w / 2 - 0.07), h - 0.12, 0, 0.02, 0.08, d - 0.14, 0)
    elif kind == 'trestle':
        for sx in (-1, 1):
            x = sx * (w / 2 - 0.25); g.cb(leg, x, 0, 0, 0.06, 0.04, d * 0.8); g.cb(leg, x, h - 0.08, 0, 0.06, 0.04, d * 0.8); g.cb(leg, x, 0.04, 0, 0.05, h - 0.12, 0.08)
        g.cb(leg, 0, 0.3, 0, w - 0.5, 0.05, 0.04)
    g.mark('top', 0, h, 0)
family('table', _table, 1.4, 0.8, 0.76, wood('#7a5434'), wood('#5a3c24'))
family('worktable', _table, 2.2, 0.9, 0.8, Mat('ply'), iron('#3a3e44'), 'trestle')
family('longtable', _table, 2.4, 1.0, 0.78, Mat('walnut'), Mat('walnut'))
family('lowtable', _table, 1.1, 0.6, 0.42, Mat('walnut'), iron())
family('steeltable', _table, 1.6, 0.8, 0.9, steel('#b0b4b8', 0.3), steel('#909498'))
family('sidetable', _table, 0.5, 0.5, 0.55, wood('#6a4a30'), wood('#4a3020'))

def _rtable(g, r, h, top, leg):
    g.lathe(top, 0, h - 0.035, 0, [(0, 0), (r - 0.01, 0), (r, 0.01), (r, 0.025), (r - 0.01, 0.035), (0, 0.035)], 32)
    g.lathe(leg, 0, 0, 0, [(0, 0), (r * 0.6, 0), (r * 0.6, 0.015), (r * 0.3, 0.04), (0.04, 0.08), (0.03, h - 0.1), (0.1, h - 0.035)], 16)
    g.mark('top', 0, h, 0)
family('cafetable', _rtable, 0.4, 0.75, Mat('marble', mode='std'), iron('#1c1c1c'))
family('bartable', _rtable, 0.42, 0.76, wood('#5a3420'), iron('#1c1c1c'))
family('hightable', _rtable, 0.35, 1.05, wood('#4a2c1c'), chrome(r=0.2))
family('bistro', _rtable, 0.45, 0.75, Mat('bmarble', mode='std'), brass())

def _chair(g, seat, frame, kind='dining'):
    g.mark('seat', 0, 0.46, 0)
    if kind == 'dining':
        g.add(seat, cushion(0.44, 0.07, 0.44, 0.3, 5), T(0, 0.39, 0)); legs4(g, frame, 0.44, 0.44, 0.4, 0.014, 0.03, 0.018)
        for sx in (-1, 1): g.rod(frame, (sx * 0.19, 0.4, -0.19), (sx * 0.18, 0.9, -0.25), 0.015, 8)
        with g.at(0, 0.72, -0.235, rx=-0.12 + PI / 2): g.add(seat, cushion(0.42, 0.05, 0.3, 0.3, 5), T(0, -0.025, 0))
    elif kind == 'bent':
        g.cyl(seat, 0, 0.42, 0, 0.2, 0.04, 20, bev=0.01)
        for i in range(4): a = PI / 4 + i * PI / 2; g.rod(frame, (math.cos(a) * 0.24, 0, math.sin(a) * 0.24), (math.cos(a) * 0.16, 0.43, math.sin(a) * 0.16), 0.014, 6)
        g.torus(frame, 0, 0.25, 0, 0.19, 0.01, 20, 5)
        g.tube(frame, spline([(-0.13, 0.43, -0.13), (-0.17, 0.75, -0.2), (0, 0.9, -0.24), (0.17, 0.75, -0.2), (0.13, 0.43, -0.13)], 5), 0.014, 6)
        g.tube(frame, spline([(-0.08, 0.45, -0.17), (-0.09, 0.68, -0.21), (0, 0.76, -0.23), (0.09, 0.68, -0.21), (0.08, 0.45, -0.17)], 4), 0.01, 6)
    elif kind == 'shell':
        u, v = np.meshgrid(np.linspace(-1, 1, 13), np.linspace(0, 1, 15))
        prof = spline([(0, 0.44, 0.24), (0, 0.42, 0.0), (0, 0.47, -0.2), (0, 0.65, -0.25), (0, 0.85, -0.28)], 7)
        idx = (v * (len(prof) - 1)).astype(int); P = prof[idx].copy(); wdt = 0.23 - 0.04 * v
        P[..., 0] = u * wdt; P[..., 1] += u ** 2 * 0.04 * (1 - v); P[..., 2] += u ** 2 * 0.08 * v
        m = grid(P); g.add(seat, m); g.add(seat, m.flip().xf(T(0, -0.012, -0.012)))
        for sx in (-1, 1):
            for sz in (-1, 1): g.rod(frame, (sx * 0.22, 0, sz * 0.22), (sx * 0.12, 0.42, sz * 0.12), 0.011, 6)
    elif kind == 'office':
        for i in range(5):
            a = i * TAU / 5; g.beam(frame, (0, 0.1, 0), (math.cos(a) * 0.3, 0.06, math.sin(a) * 0.3), 0.04, 0.03); g.ball(rubber(), math.cos(a) * 0.3, 0.03, math.sin(a) * 0.3, 0.03, 8)
        g.cyl(chrome(), 0, 0.08, 0, 0.025, 0.3, 10); g.add(seat, cushion(0.5, 0.09, 0.48, 0.3, 6), T(0, 0.38, 0))
        g.tube(frame, [(0, 0.38, 0), (0, 0.4, -0.27), (0, 0.7, -0.3)], 0.02)
        with g.at(0, 0.8, -0.27, rx=PI / 2 - 0.15): g.add(seat, cushion(0.46, 0.08, 0.55, 0.3, 6), T(0, -0.04, 0))
        for sx in (-1, 1): g.tube(frame, fillet([(sx * 0.2, 0.4, 0), (sx * 0.28, 0.4, 0), (sx * 0.28, 0.64, 0)], 0.05, 3, False), 0.012); g.cc(rubber(), sx * 0.28, 0.65, 0.03, 0.06, 0.03, 0.25, 0.01)
    elif kind == 'club':
        g.cb(seat, 0, 0.08, 0, 0.8, 0.26, 0.8, 0.04, seg=2); g.add(seat, cushion(0.52, 0.14, 0.6, 0.3), T(0, 0.33, 0.08))
        g.cb(seat, 0, 0.3, -0.3, 0.8, 0.52, 0.2, 0.06, seg=3)
        for sx in (-1, 1): g.cb(seat, sx * 0.33, 0.3, 0.02, 0.15, 0.32, 0.78, 0.06, seg=3)
        legs4(g, frame, 0.8, 0.8, 0.09, 0.02, 0.08, 0.03)
    elif kind == 'fold':
        g.cb(seat, 0, 0.43, 0, 0.42, 0.025, 0.4, 0.008)
        for sx in (-1, 1): g.rod(frame, (sx * 0.22, 0, 0.22), (sx * 0.22, 0.85, -0.22), 0.012); g.rod(frame, (sx * 0.2, 0, -0.22), (sx * 0.2, 0.44, 0.15), 0.012)
        with g.at(0, 0.75, -0.17, rx=-0.45): g.cc(seat, 0, 0, 0, 0.42, 0.16, 0.02, 0.006)
family('dchair', _chair, leather('#5a2a1c'), wood('#3a2416'))
family('dchair2', _chair, cloth('#8a8478', 'weave'), wood('#8a6a48'))
family('bentchair', _chair, wood('#4a2c1a'), wood('#3a2214'), 'bent')
family('shellchair', _chair, plastic('#e8e6e0', 0.3), chrome(r=0.2), 'shell')
family('shellchair2', _chair, plastic('#c84a2a', 0.3), wood('#b08a60'), 'shell')
family('officechair', _chair, leather('#1e1e20'), chrome(r=0.25), 'office')
family('clubchair', _chair, leather('#6a3a22'), wood('#2a1a10'), 'club')
family('clubchair2', _chair, cloth('#c8c0b0', 'boucle'), wood('#2a1a10'), 'club')
family('foldchair', _chair, enamel('#6a6e70'), steel(), 'fold')

def _stool(g, seat, frame, h=0.75):
    g.lathe(seat, 0, h - 0.07, 0, [(0, 0), (0.17, 0), (0.19, 0.02), (0.185, 0.055), (0.15, 0.075), (0, 0.08)], 20)
    g.lathe(frame, 0, 0, 0, [(0, 0), (0.2, 0), (0.2, 0.015), (0.05, 0.05), (0.03, 0.1), (0.03, h - 0.1), (0.1, h - 0.07)], 16); g.torus(frame, 0, 0.3, 0, 0.17, 0.012, 20, 6)
    for i in range(3): a = i * TAU / 3; g.rod(frame, (0, 0.3, 0), (math.cos(a) * 0.17, 0.3, math.sin(a) * 0.17), 0.008, 4)
family('stool', _stool, leather('#7a1c1c'), chrome(r=0.15)); family('stool2', _stool, leather('#e0e0e0'), chrome(r=0.15))

def _sofa(g, w, mat, n=2, leg=None):
    leg = leg or wood('#2a1a10'); d = 0.9; g.mark('seat', 0, 0.45, 0.05)
    g.cb(mat, 0, 0.1, 0, w, 0.22, d, 0.03, seg=2); legs4(g, leg, w, d, 0.11, 0.02, 0.08, 0.03)
    cw = (w - 0.36) / n
    for i in range(n):
        x = -w / 2 + 0.18 + cw * (i + 0.5); g.add(mat, cushion(cw - 0.01, 0.14, 0.68, 0.25), T(x, 0.31, 0.1))
        with g.at(x, 0.62, -0.24, rx=PI / 2 - 0.2): g.add(mat, cushion(cw - 0.01, 0.16, 0.45, 0.35), T(0, -0.08, 0))
    g.cb(mat, 0, 0.3, -d / 2 + 0.08, w, 0.5, 0.16, 0.05, seg=2)
    for sx in (-1, 1): g.cb(mat, sx * (w / 2 - 0.09), 0.1, 0, 0.18, 0.52, d, 0.06, seg=3)
family('couch', _sofa, 2.0, cloth('#e0e0e0', 'weave')); family('couch_l', _sofa, 2.0, leather('#5a3424')); family('couch_v', _sofa, 2.2, cloth('#e0e0e0', 'velvet'), 3, gold())
@piece()
def pillow1(g): g.add(cloth('#e8e8e8'), pillow(0.45, 0.45, 0.16), T(0, 0.08, 0))
@piece()
def zabuton(g): g.add(cloth('#e0e0e0'), cushion(0.55, 0.08, 0.55, 0.6))

def _bed(g, w, l, frame, cover, head=1.1):
    """Head toward -z."""
    g.cb(frame, 0, 0.08, 0, w + 0.08, 0.24, l + 0.08, 0.02); g.cb(paint('#151515'), 0, 0, 0, w - 0.2, 0.08, l - 0.2, 0)
    g.cb(frame, 0, 0.08, -l / 2 - 0.06, w + 0.2, head, 0.1, 0.03, seg=2)
    mat_ = rbox(w, 0.24, l, 0.06, 2).xf(T(0, 0.42, 0)); g.add(cloth('#f0eee8'), mat_)
    pil = [pillow(w / 2 - 0.12, 0.42, 0.16).xf(xf(sx * w / 4, 0.6, -l / 2 + 0.3, rx=0.15)) for sx in (-1, 1)]
    for p in pil: g.add(cloth('#f4f2ec'), p)
    col_ = [rbox(w, 0.3, l, 0.05, 1).xf(T(0, 0.39, 0)), rbox(w + 0.1, 0.3, l + 0.1).xf(T(0, 0.15, 0))]
    c = bl.cloth(w + 0.7, l * 0.72 + 0.35, (0, 0.62, l * 0.14 + 0.17), col_, n=36, frames=45, jitter=0.06, seed=3)
    g.add(cover, c); g.add(cover, c.flip())
    g.add(cloth('#f4f2ec'), rbox(w + 0.02, 0.05, 0.3, 0.024, 2), T(0, 0.565, -l * 0.2))
family('bed', _bed, 1.9, 2.1, cloth('#6a645c', 'weave'), cloth('#f0f0f0', 'fabric'))
family('bed2', _bed, 1.9, 2.1, Mat('walnut'), cloth('#e8e8e8', 'quilt'))
def _futon(g, w=1.8, l=2.1):
    g.add(cloth('#d8d4c8'), cushion(w, 0.16, l, 0.15, 10, 0.06))
    for sx in (-1, 1): g.add(cloth('#e8e4dc'), pillow(0.6, 0.38, 0.13), xf(sx * 0.42, 0.22, -l / 2 + 0.3, sx * 0.1))
    col_ = [rbox(w, 0.16, l, 0.05).xf(T(0, 0.08, 0)), rbox(6, 0.1, 6).xf(T(0, -0.05, 0)), sphere(0.3).xf(xf(0.2, 0.1, 0.3, s=(1.5, 0.6, 1)))]
    c = bl.cloth(w + 0.3, l * 0.7, (0.05, 0.4, 0.3), col_, n=36, frames=45, ry=0.12, jitter=0.15, seed=5); m = cloth('#e0e0e0', 'fabric'); g.add(m, c); g.add(m, c.flip())
family('futon', _futon)
@piece()
def bedroll(g):
    g.add(cloth('#5a5048', 'tweed'), cushion(1.0, 0.12, 2.0, 0.2, 8, 0.05)); g.add(cloth('#8a8478'), pillow(0.6, 0.35, 0.14), T(0, 0.18, -0.75))
    col_ = [rbox(1.0, 0.12, 2.0, 0.04).xf(T(0, 0.06, 0)), rbox(6, 0.1, 6).xf(T(0, -0.05, 0)), sphere(0.25).xf(xf(0.1, 0.05, 0.4, s=(1.4, 0.7, 1.2)))]
    c = bl.cloth(1.5, 1.4, (0.1, 0.4, 0.35), col_, n=30, frames=45, ry=0.3, jitter=0.2, seed=8); m = cloth('#6a3a30', 'tweed'); g.add(m, c); g.add(m, c.flip())
@piece()
def hospbed(g):
    f = chrome(r=0.25); g.cb(enamel('#c8ccd0'), 0, 0.36, 0, 1.0, 0.06, 2.0, 0.01); g.add(cloth('#e8ecec'), cushion(0.95, 0.16, 1.95, 0.1, 8, 0.05), T(0, 0.42, 0))
    legs4(g, f, 1.0, 2.0, 0.36, 0.02, 0.06)
    for sz in (-1, 1): g.tube(f, fillet([(-0.48, 0.4, sz), (-0.48, 0.95, sz), (0.48, 0.95, sz), (0.48, 0.4, sz)], 0.08, 3, False), 0.018); g.cc(plastic('#a8b8c0'), 0, 0.72, sz, 0.8, 0.3, 0.03, 0.01)
    for sx in (-1, 1): g.tube(f, fillet([(sx * 0.52, 0.45, -0.6), (sx * 0.52, 0.8, -0.6), (sx * 0.52, 0.8, 0.3), (sx * 0.52, 0.45, 0.3)], 0.06, 3, False), 0.012)
    g.add(cloth('#f0f0f0'), pillow(0.6, 0.38, 0.13), T(0, 0.64, -0.72)); g.add(cloth('#8aa0b0'), cushion(1.0, 0.06, 1.2, 0.2, 8, 0.03), T(0, 0.57, 0.35))
@piece()
def ivpole(g):
    f = chrome(r=0.2); g.cyl(f, 0, 0.05, 0, 0.012, 1.9, 6)
    for i in range(5): a = i * TAU / 5; g.rod(f, (0, 0.1, 0), (math.cos(a) * 0.28, 0.04, math.sin(a) * 0.28), 0.012)
    g.rod(f, (-0.15, 1.93, 0), (0.15, 1.93, 0), 0.008); g.add(Mat('plain', '#c0d8e8', 0.2, x=1.0), pillow(0.14, 0.24, 0.05), xf(0.13, 1.78, 0, rx=PI / 2))

def _cabinet(g, w, h, d, body, top, n=2, kind='doors'):
    g.cb(paint('#151515'), 0, 0, 0, w - 0.06, 0.08, d - 0.06, 0); g.cb(body, 0, 0.08, 0, w, h - 0.11, d, 0.006); g.cb(top, 0, h - 0.03, 0.01, w + 0.03, 0.03, d + 0.03, 0.008)
    if kind == 'doors':
        cw = w / n
        for i in range(n):
            x = -w / 2 + cw * (i + 0.5); g.cb(body, x, 0.1, d / 2, cw - 0.012, h - 0.15, 0.02, 0.005); g.cb(brass(), x + (cw / 2 - 0.05) * (1 if i % 2 == 0 else -1), h * 0.55, d / 2 + 0.02, 0.015, 0.12, 0.02, 0.004)
    else:
        ch = (h - 0.14) / n
        for i in range(n): y = 0.1 + i * ch; g.cb(body, 0, y, d / 2, w - 0.03, ch - 0.012, 0.02, 0.005); g.cc(brass(), 0, y + ch / 2, d / 2 + 0.02, min(0.16, w * 0.3), 0.015, 0.02, 0.004)
    g.mark('top', 0, h, 0)
family('nightstand', _cabinet, 0.5, 0.55, 0.42, wood('#6a4a30'), wood('#6a4a30'), 2, 'drawers')
family('sideboard', _cabinet, 1.8, 0.85, 0.45, Mat('walnut'), Mat('marble', mode='std'), 4)
family('dresser', _cabinet, 1.2, 0.9, 0.5, wood('#7a5a40'), wood('#7a5a40'), 4, 'drawers')
family('filecab', _cabinet, 0.47, 1.32, 0.62, enamel('#7a7e78'), enamel('#7a7e78'), 4, 'drawers')

def _execdesk(g):
    w = Mat('walnut'); g.cb(w, 0, 0.74, 0, 2.0, 0.05, 1.0, 0.012, seg=2); g.cb(leather('#1e3a2a'), 0, 0.79, 0, 1.0, 0.004, 0.55, 0)
    for sx in (-1, 1):
        g.cb(w, sx * 0.7, 0, 0, 0.5, 0.74, 0.9, 0.01)
        for i in range(3): g.cb(w, sx * 0.7, 0.08 + i * 0.22, 0.45, 0.44, 0.2, 0.02, 0.006); g.cc(brass(), sx * 0.7, 0.18 + i * 0.22, 0.47, 0.12, 0.015, 0.02)
        g.cb(w, sx * 0.7, 0.12, -0.455, 0.4, 0.52, 0.02, 0.015)
    g.cb(w, 0, 0.25, -0.4, 0.9, 0.49, 0.03, 0.005)
piece('execdesk')(_execdesk)

def _bookcase(g, w=1.2, h=2.2, d=0.36, n=5, body=None, seed=0):
    body = body or Mat('walnut'); R = random.Random(seed)
    for sx in (-1, 1): g.cb(body, sx * (w / 2 - 0.02), 0, 0, 0.04, h, d, 0.006)
    g.cb(body.k(0.6), 0, 0, -d / 2 + 0.01, w, h, 0.02, 0); g.cb(body, 0, h - 0.05, 0.01, w + 0.06, 0.06, d + 0.03, 0.012); g.cb(body, 0, 0, 0, w, 0.1, d, 0.006)
    sh = (h - 0.15) / n
    for i in range(n):
        y = 0.1 + i * sh
        if i: g.cb(body, 0, y - 0.03, 0, w - 0.08, 0.03, d - 0.02, 0.004)
        x = -w / 2 + 0.05
        while x < w / 2 - 0.2:
            ww = min(R.uniform(0.3, 0.6), w / 2 - 0.05 - x)
            if R.random() < 0.88:
                with g.at(x + ww / 2, y, 0.02): _books(g, R.randrange(999), ww, min(0.3, sh - 0.06))
            x += ww
family('bookcase', _bookcase, cell=0.3); family('bookcase2', _bookcase, 1.2, 2.2, 0.36, 5, None, 7, cell=0.3)
def _shelfunit(g, w=1.2, h=2.0, d=0.45, n=5, m=None):
    m = m or enamel('#5a6068')
    for sx in (-1, 1):
        for sz in (-1, 1): g.cb(m, sx * (w / 2 - 0.02), 0, sz * (d / 2 - 0.02), 0.04, h, 0.04, 0.004)
    for i in range(n): y = 0.12 + i * (h - 0.15) / (n - 1); g.cb(m, 0, y - 0.03, 0, w, 0.03, d, 0.004)
    g.rod(m, (-w / 2, 0.1, -d / 2), (w / 2, h, -d / 2), 0.006, 4); g.rod(m, (w / 2, 0.1, -d / 2), (-w / 2, h, -d / 2), 0.006, 4)
family('shelfunit', _shelfunit)

# ------------------------------------------------------------------ lighting props
@piece()
def floorlamp(g):
    g.lathe(brass(), 0, 0, 0, [(0, 0), (0.15, 0), (0.15, 0.02), (0.03, 0.04), (0.012, 0.06), (0.012, 1.4)], 16)
    g.lathe(lampglow(lc(2700), 2.0), 0, 1.3, 0, [(0.22, 0), (0.17, 0.3)], 24); g.lathe(lampglow(lc(2700), 4), 0, 1.3, 0, [(0.218, 0), (0.168, 0.3)], 24, inside=True); L(g, (0, 1.45, 0), 2700, 2.5, rad=0.12)
@piece()
def banklamp(g):
    g.lathe(brass(), 0, 0, 0, [(0, 0), (0.09, 0), (0.09, 0.015), (0.02, 0.04), (0.012, 0.05), (0.012, 0.36)], 16)
    with g.at(0, 0.36, 0.05, rz=PI / 2):
        g.lathe(Mat('plain', '#1a6a3a', 0.1, e=0.25), 0, 0, 0, [(0.07, -0.13), (0.075, -0.12), (0.075, 0.12), (0.07, 0.13)], 12, a0=-PI / 2, a1=PI / 2)
        g.lathe(lampglow('#fff0c0', 4), 0, 0, 0, [(0.068, -0.12), (0.068, 0.12)], 12, a0=-PI / 2, a1=PI / 2, inside=True)
    g.spot((0, 0.33, 0.06), (0, -1, 0.2), 3000, 1.2 * LK, 120, rad=0.04)
@piece()
def streetlamp(g):
    m = iron('#23262a'); g.lathe(m, 0, 0, 0, [(0, 0), (0.16, 0), (0.16, 0.1), (0.11, 0.2), (0.1, 0.7), (0.07, 0.8), (0.05, 3.6), (0.08, 3.65), (0.06, 3.7)], 12)
    g.lathe(lampglow(lc(2600), 6), 0, 3.7, 0, [(0.08, 0), (0.17, 0.4)], 8); g.lathe(m, 0, 4.1, 0, [(0.22, 0), (0.2, 0.04), (0.05, 0.2), (0.02, 0.3), (0, 0.35)], 8)
    for i in range(4): a = i * PI / 2 + PI / 4; g.rod(m, (math.cos(a) * 0.085, 3.7, math.sin(a) * 0.085), (math.cos(a) * 0.175, 4.1, math.sin(a) * 0.175), 0.01, 4)
    L(g, (0, 3.9, 0), 2600, 9, rad=0.15, rng=22)
@piece()
def streetlamp2(g):
    m = steel('#6a6e72'); g.cyl(m, 0, 0, 0, 0.09, 6, 10, r2=0.05); g.tube(m, spline([(0, 5.8, 0), (0, 6.3, 0.3), (0, 6.4, 1.4)], 5), 0.04, 8)
    g.cc(m, 0, 6.4, 1.6, 0.3, 0.12, 0.7, 0.04, seg=2); g.ceil(lampglow('#ffb060', 10), -0.11, 1.35, 0.11, 1.85, 6.335)
    g.spot((0, 6.25, 1.6), (0, -1, 0), '#ffb060', 40 * LK, 120, 60, rng=25, rad=0.15)

# ------------------------------------------------------------------ containers and street furniture
def _case(g, w, h, d, c, kind='cargo'):
    m = enamel(c); g.cb(m, 0, 0, 0, w, h, d, min(w, h, d) * 0.06, seg=2); k = iron('#2a2c30')
    for sx in (-1, 1):
        g.cb(k, sx * w * 0.3, -0.0, 0, w * 0.06, h + 0.012, d + 0.016, 0.005)
        g.cc(steel(), sx * w * 0.3, h * 0.7, d / 2 + 0.012, 0.05, 0.08, 0.02, 0.004)
    g.cc(k, 0, h * 0.72, 0, w + 0.006, 0.012, d + 0.006, 0)
    g.cc(rubber(), w / 2 + 0.01, h * 0.5, 0, 0.03, 0.04, d * 0.4, 0.01); g.cc(rubber(), -w / 2 - 0.01, h * 0.5, 0, 0.03, 0.04, d * 0.4, 0.01)
    if kind == 'cargo': g.panel(art.M('warn0'), 0, h * 0.4, d / 2 + 0.003, h * 0.3, h * 0.3)
family('cargo', _case, 1.0, 0.7, 0.7, '#c8c8c0'); family('cargo2', _case, 0.8, 0.5, 0.5, '#6a7050'); family('cargo3', _case, 0.6, 0.4, 0.4, '#b06a20', 'x'); family('cargo4', _case, 1.2, 1.0, 1.0, '#4a5a6a')
@piece()
def canister(g):
    g.lathe(enamel('#b8bcc0'), 0, 0, 0, [(0, 0), (0.16, 0), (0.18, 0.03), (0.18, 0.9), (0.14, 1.02), (0.05, 1.08), (0.05, 1.15), (0, 1.15)], 20)
    g.cyl(paint('#c8a020'), 0, 0.6, 0, 0.183, 0.12, 20, caps=''); g.torus(iron(), 0, 1.16, 0, 0.06, 0.012, 12, 5)
@piece()
def pallet(g):
    w = Mat('rplanks')
    for i in range(7): g.cb(w, 0, 0.12, -0.45 + i * 0.15, 1.2, 0.022, 0.1, 0.003)
    for x in (-0.55, 0, 0.55):
        g.cb(w, x, 0, 0, 0.1, 0.022, 1.0, 0.003)
        for z in (-0.45, 0, 0.45): g.cb(w, x, 0.022, z, 0.1, 0.1, 0.1, 0.003)
@piece()
def dumpster(g):
    m = enamel('#2e4a3a'); g.ext(m, [(-0.6, 0.15), (0.6, 0.15), (0.65, 1.25), (-0.65, 1.4)], 1.9, x=-0.95, axis='x', bev=0.02)
    for sx in (-1, 1):
        with g.at(sx * 0.48, 1.34, 0, rx=0.115): g.cc(plastic('#1c1c1e', 0.6), 0, 0.03, 0, 0.94, 0.05, 1.36, 0.015)
        for sz in (-1, 1): g.cyl(rubber(), sx * 0.8, 0.08, sz * 0.45, 0.08, 0.05, 10, axis='x')
        g.cc(m, sx * 1.0, 0.9, 0, 0.1, 0.15, 0.9, 0.01)
    for i in range(5): g.cc(m, -0.8 + i * 0.4, 0.7, 0.63, 0.05, 1.0, 0.04, 0.005)
@piece()
def bin(g):
    g.lathe(steel('#7a8084', 0.45), 0, 0, 0, [(0, 0), (0.24, 0), (0.28, 0.85), (0.3, 0.86), (0.3, 0.9), (0.27, 0.9)], 20)
    for y in (0.25, 0.55): g.torus(steel('#6a7074'), 0, y, 0, 0.255 + y * 0.045, 0.012, 20, 5)
    g.add(plastic('#151515', 0.4), displace(sphere(0.26, 12, sy=0.4), 0.04, 8), T(0, 0.86, 0))
@piece()
def bollard(g): g.lathe(iron('#30343a'), 0, 0, 0, [(0.1, 0), (0.1, 0.05), (0.08, 0.08), (0.08, 0.85), (0.06, 0.9), (0, 0.92)], 14); g.cyl(paint('#c8a020'), 0, 0.7, 0, 0.082, 0.06, 14, caps='')
@piece()
def cone(g): g.cb(rubber(), 0, 0, 0, 0.36, 0.03, 0.36, 0.01); g.cyl(plastic('#e85a10'), 0, 0.03, 0, 0.14, 0.65, 14, r2=0.03); g.cyl(plastic('#e8e8e8'), 0, 0.35, 0, 0.088, 0.12, 14, r2=0.068, caps='')
@piece()
def hydrant(g):
    m = enamel('#a02018'); g.lathe(m, 0, 0, 0, [(0.16, 0), (0.16, 0.05), (0.11, 0.07), (0.11, 0.55), (0.14, 0.57), (0.14, 0.6), (0.1, 0.68), (0.03, 0.74), (0.03, 0.78), (0, 0.78)], 14)
    g.cyl(m, -0.2, 0.42, 0, 0.05, 0.4, 10, axis='x'); g.cyl(m, 0, 0.4, 0.08, 0.07, 0.12, 10, axis='z')
@piece()
def acunit(g):
    """Wall-mounted condenser; back at z=0."""
    m = enamel('#c8c4b8'); g.box(m, -0.4, -0.28, 0.05, 0.4, 0.28, 0.35, 0.015); g.panel(art.M('grille', '#c8c4b8'), -0.1, 0, 0.353, 0.48, 0.48)
    for sx in (-0.3, 0.3): g.box(iron(), sx - 0.02, -0.31, 0, sx + 0.02, -0.28, 0.38, 0); g.beam(iron(), (sx, -0.6, 0.01), (sx, -0.3, 0.3), 0.03)
    g.pipe(Mat('plain', '#d8d0c0', 0.8), [(0.4, -0.1, 0.15), (0.55, -0.1, 0.15), (0.55, -0.1, 0.04), (0.55, 0.6, 0.04), (0.55, 0.6, 0)], 0.025)
@piece()
def parkbench(g):
    w = wood('#7a5434'); k = iron()
    for i in range(4): g.cb(w, 0, 0.42, -0.18 + i * 0.12, 1.8, 0.035, 0.1, 0.006)
    for i in range(3):
        with g.at(0, 0.58 + i * 0.13, -0.26 - i * 0.03, rx=-0.22): g.cc(w, 0, 0, 0, 1.8, 0.1, 0.03, 0.006)
    for sx in (-0.75, 0.75): g.tube(k, fillet([(sx, 0, 0.22), (sx, 0.41, 0.18), (sx, 0.41, -0.24), (sx, 0.92, -0.36)], 0.06, 3, False), 0.02); g.rod(k, (sx, 0, -0.25), (sx, 0.41, -0.2), 0.02); g.tube(k, [(sx, 0.42, 0.18), (sx, 0.62, 0.18), (sx, 0.62, -0.28)], 0.015)
    g.mark('seat', 0, 0.46, 0)
@piece()
def suitcase(g):
    g.cb(leather('#5a3a24'), 0, 0, 0, 0.65, 0.45, 0.22, 0.03, seg=2); g.tube(leather('#2a1a10'), [(-0.08, 0.45, 0), (-0.06, 0.5, 0), (0.06, 0.5, 0), (0.08, 0.45, 0)], 0.012)
    for sx in (-0.2, 0.2): g.cb(leather('#2a1a10'), sx, -0.002, 0, 0.04, 0.455, 0.226, 0.005)
@piece()
def duffel(g):
    m = displace(superellipsoid(0.7, 0.34, 0.36, 0.6, 0.5), 0.015, 6); g.add(cloth('#2a3040', 'weave'), m, T(0, 0.16, 0))
    for sx in (-0.15, 0.15): g.add(cloth('#151515'), torus(0.175, 0.012, 16, 4), xf(sx, 0.16, 0, rz=PI / 2))
@piece()
def shopbag(g):
    g.cb(Mat('paper', '#e8e4dc'), 0, 0, 0, 0.36, 0.4, 0.16, 0.005)
    for sz in (-0.06, 0.06): g.tube(cloth('#202020'), spline([(-0.07, 0.4, sz), (0, 0.52, sz), (0.07, 0.4, sz)], 4), 0.005, 4)

# ------------------------------------------------------------------ tech
def _crt(g, c='#c8c0a8', scr='data0', w=0.4):
    m = plastic(c, 0.45); h = w * 0.85
    g.lathe(m, 0, 0, 0, [(0, 0), (0.12, 0), (0.12, 0.02), (0.06, 0.05)], 16)
    secs = []
    for z, k in ((-w * 0.55, 0.55), (-w * 0.2, 0.8), (w * 0.15, 1.0), (w * 0.4, 1.0)):
        r = rrect(w * k, h * k, 0.03 * k + 0.01, 3); secs.append(np.c_[r[:, 0], r[:, 1] + 0.05 + h / 2, np.full(len(r), z)])
    g.add(m, loft(secs)); g.panel(plastic('#1a1a1a'), 0, 0.05 + h / 2, w * 0.4 + 0.002, w * 0.9, h * 0.86)
    g.panel(art.scr(scr, 1.8, z=1.0), 0, 0.05 + h / 2 + 0.01, w * 0.4 + 0.005, w * 0.78, h * 0.7); g.mark('screen', 0, 0.06 + h / 2, w * 0.4 + 0.01, w * 0.78, h * 0.7)
    g.alight((0, 0.05 + h / 2, w * 0.4 + 0.08), w * 0.7, h * 0.6, (0, 0, 1), '#80b0ff', 0.5 * LK / (w * h * 0.42))
for i, (c, s_) in enumerate([('#c8c0a8', 'data0'), ('#2a2a2e', 'data2'), ('#b8b0a0', 'data1'), ('#3a3c40', 'data4')]): family(f'crt{i}', _crt, c, s_)
def _flatmon(g, scr='data2', w=0.6):
    h = w * 0.62; k = plastic('#18181a', 0.35); g.cb(k, 0, 0, 0, 0.22, 0.015, 0.16, 0.005); g.cb(k, 0, 0, -0.04, 0.04, 0.2, 0.02, 0.004)
    g.cc(k, 0, 0.12 + h / 2, -0.01, w + 0.03, h + 0.03, 0.03, 0.006); g.panel(art.scr(scr, 1.8, z=1.0), 0, 0.12 + h / 2, 0.007, w, h); g.mark('screen', 0, 0.12 + h / 2, 0.012, w, h)
    g.alight((0, 0.12 + h / 2, 0.08), w, h, (0, 0, 1), '#80b0ff', 0.6 * LK / (w * h))
for i, s_ in enumerate(['data2', 'data0', 'data3', 'data5']): family(f'mon{i}', _flatmon, s_)
@piece()
def keyboard(g):
    g.cb(plastic('#2a2a2c'), 0, 0, 0, 0.44, 0.025, 0.15, 0.006); g.floor(art.M('keys'), -0.21, -0.068, 0.21, 0.068, 0.026, uv=(0, 0, 1, 1))
def _gear(g, seed, w=0.45, h=0.14, d=0.35):
    """A box of rack electronics."""
    R = random.Random(seed); c = R.choice(['#2a2c30', '#8a8c88', '#b8b0a0', '#3a4048', '#1c1c1e']); m = enamel(c)
    g.cb(m, 0, 0, 0, w, h, d, 0.008); z = d / 2
    g.panel(plastic('#151517'), 0, h / 2, z + 0.002, w - 0.03, h - 0.03)
    for i in range(R.randint(2, 5)): g.cyl(R.choice([chrome(r=0.3), plastic('#111111')]), -w / 2 + 0.05 + i * 0.05, h * 0.4, z, 0.014, 0.02, 8, axis='z')
    if R.random() < 0.7: g.panel(art.lit(R.choice(['leds', 'data0', 'data1']), 1.5, z=1.0), w * 0.22, h / 2, z + 0.004, w * 0.35, h * 0.55)
    else: g.panel(art.M('vent', '#777777'), w * 0.22, h / 2, z + 0.004, w * 0.35, h * 0.6)
    for sx in (-1, 1): g.rod(steel(), (sx * (w / 2 - 0.012), h * 0.2, z + 0.02), (sx * (w / 2 - 0.012), h * 0.8, z + 0.02), 0.006, 5)
for i in range(4): family(f'gear{i}', _gear, i, 0.45, [0.09, 0.14, 0.18, 0.12][i])
def _gearstack(g, seed):
    R = random.Random(seed); y = 0
    for _ in range(R.randint(4, 7)):
        h = R.uniform(0.08, 0.25); w = R.uniform(0.4, 0.6)
        with g.at(R.uniform(-0.04, 0.04), y, R.uniform(-0.03, 0.03), R.uniform(-0.12, 0.12)): _gear(g, R.randrange(999), w, h, R.uniform(0.3, 0.42))
        y += h
for i in range(3): family(f'gearstack{i}', _gearstack, i)
def _server(g, seed=0):
    k = enamel('#1e2024'); g.cb(k, 0, 0, 0, 0.62, 2.0, 0.9, 0.01)
    for sx in (-1, 1): g.cb(steel('#505458'), sx * 0.29, 0.02, 0.455, 0.04, 1.96, 0.03, 0.005)
    g.panel(art.M('servers'), 0, 1.0, 0.452, 0.54, 1.9, 0, (0.1 * seed, 0, 0.6 + 0.1 * seed, 1)); g.panel(art.M('leds', e=2.5, mode='add', z=1.0), 0, 1.0, 0.456, 0.5, 1.8, 0, (0, 0, 1, 1))
    for sx in (-1, 1): g.panel(art.M('vent', '#555555'), sx * 0.312, 1.5, 0, 0.5, 0.4, sx * PI / 2)
family('server', _server, 0); family('server2', _server, 3)
def _console(g, c='#5a6068', scr='data2', pan='cockpitp', w=1.2):
    m = enamel(c); out = [(-0.35, 0), (0.25, 0), (0.25, 0.68), (0.42, 0.76), (0.42, 0.82), (0.05, 1.0), (-0.08, 1.5), (-0.35, 1.5)]
    g.ext(m, [(-a, b) for a, b in out], w, x=-w / 2, axis='x', bev=0.015)
    g.add(art.M(pan), quad((-w / 2 + 0.06, 0.826, 0.415), (w - 0.12, 0, 0), (0, 0.172, -0.355), uv=(0, 0, 1, 0.5)))
    g.add(art.scr(scr, 1.8, z=1.0), quad((-w / 2 + 0.15, 1.05, 0.045), (w - 0.3, 0, 0), (0, 0.4, -0.104), uv=(0, 0, 1, 1)))
    g.alight((0, 1.25, 0.15), w * 0.7, 0.4, (0, 0.2, 1), '#80b0ff', 0.8 * LK / (w * 0.28))
family('ctrl', _console); family('ctrl2', _console, '#8a8478', 'data1', 'breakers'); family('ctrl3', _console, '#d8d8d4', 'data4', 'luxpanel')
@piece()
def locker(g):
    m = enamel('#6a7480'); g.cb(m, 0, 0, 0, 0.9, 2.0, 0.55, 0.008)
    for i in range(2):
        for j in range(4):
            x, y = -0.22 + i * 0.44, 0.06 + j * 0.48; g.cb(m.k(1.1), x, y, 0.28, 0.42, 0.46, 0.02, 0.006); g.cc(chrome(r=0.3), x + 0.14, y + 0.23, 0.3, 0.02, 0.1, 0.03)
            g.cc(glow('#30ff60' if (i + j) % 3 else '#ff3020', 3), x + 0.14, y + 0.36, 0.292, 0.02, 0.02, 0.005, 0); g.panel(art.M('vent', '#888888'), x - 0.05, y + 0.1, 0.292, 0.2, 0.08)
@piece()
def speaker(g):
    g.cb(Mat('leather', '#1c1c1c', r=0.7), 0, 0, 0, 0.8, 1.3, 0.6, 0.02)
    for y in (0.36, 0.95): g.panel(art.M('speaker'), 0, y, 0.303, 0.56 if y < 0.5 else 0.4, 0.56 if y < 0.5 else 0.4)
    for sx in (-1, 1):
        for y in (0.03, 1.27): g.cc(steel(), sx * 0.38, y, 0.28, 0.07, 0.07, 0.07, 0.01)
@piece()
def phone(g):
    m = plastic('#b02018', 0.3); g.ext(m, [(-0.11, 0), (0.11, 0), (0.11, 0.04), (0.02, 0.09), (-0.11, 0.09)], 0.2, x=-0.1, axis='x', bev=0.01)
    g.tube(m, spline([(-0.12, 0.1, -0.05), (0, 0.13, -0.05), (0.12, 0.1, -0.05)], 4), 0.022, 8)
@piece()
def wallphone(g):
    """Back at z=0, centred."""
    s_ = steel('#b8bcc0', 0.3); g.box(s_, -0.14, -0.3, 0, 0.14, 0.3, 0.12, 0.015); g.box(plastic('#151515'), -0.02, -0.05, 0.12, 0.1, 0.12, 0.125, 0)
    for i in range(3):
        for j in range(4): g.cc(chrome(), 0.0 + i * 0.04, 0.09 - j * 0.035, 0.128, 0.025, 0.022, 0.01, 0.003)
    g.panel(lampglow('#60c0ff', 2), 0.04, 0.2, 0.123, 0.12, 0.05)
    k = plastic('#151515', 0.3); g.tube(k, spline([(-0.08, 0.14, 0.16), (-0.08, 0.02, 0.19), (-0.08, -0.1, 0.16)], 4), 0.022, 8)
    for y in (0.14, -0.1): g.cyl(k, -0.08, y, 0.13, 0.035, 0.04, 10, axis='z')
    g.cable(steel(), (-0.08, -0.12, 0.15), (-0.05, -0.3, 0.08), 0.35, 0.006)
@piece()
def vending(g):
    m = enamel('#b02020'); g.cb(m, 0, 0, 0, 1.0, 1.85, 0.7, 0.02, seg=2); g.panel(art.lit('vendfront', 1.6, z=1.0), 0, 1.0, 0.353, 0.9, 1.55)
    g.box(plastic('#111111'), -0.35, 0.08, 0.35, 0.35, 0.2, 0.36, 0); g.alight((0, 1.1, 0.5), 0.9, 1.4, (0, 0, 1), '#d8e8ff', 2.0 * LK / 1.26)
@piece()
def fridge(g):
    m = enamel('#d8d8d0'); g.cb(m, 0, 0, 0, 0.7, 1.75, 0.65, 0.03, seg=2); g.cc(paint('#222222'), 0, 1.2, 0.326, 0.68, 0.01, 0.005, 0)
    for y in (0.95, 1.4): g.cc(chrome(), 0.28, y, 0.35, 0.02, 0.25, 0.03, 0.008)
