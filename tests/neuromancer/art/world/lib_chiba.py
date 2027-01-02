# Pieces modelled for the Chiba sets.
import math, random
import numpy as np
import scene
from scene import *
from kit import piece, family
import art, bl, chibaart as ca
from lib_hero import LK, L, lc, sideext, slope, ring, bolts
from lib_props import BOT, label, _books




def remap(m, uv):
    m = m.copy(); u0, v0, u1, v1 = uv; m.UV = np.c_[u0 + m.UV[:, 0] * (u1 - u0), v0 + m.UV[:, 1] * (v1 - v0)]; return m
def topdisc(r, n=32):
    m = disc(r, n); m.UV = np.c_[m.P[:, 0] / r / 2 + 0.5, -m.P[:, 2] / r / 2 + 0.5]; return m
def soft(m, c):
    """Vertex shading by height: c(P) -> multiplier."""
    m = m.copy(); k = np.asarray(c(m.P)); m.C = np.repeat(k[:, None], 3, 1) if k.ndim == 1 else k; return m
def pint_(g, x, y, z, full=1.0):
    g.lathe(glass('#c0c8d0', 0.22), x, y, z, [(0.032, 0), (0.042, 0.15)], 10)
    if full > 0.05:
        h = 0.11 * full; g.cyl(Mat('plain', '#c07818', 0.1, x=1.0, e=0.12), x, y + 0.01, z, 0.031, h, 10, r2=0.031 + 0.008 * full, caps='t')
        g.cyl(Mat('plain', '#f0e8d8', 0.8), x, y + 0.01 + h, z, 0.031 + 0.008 * full, 0.018, 10, caps='t')
def bottle_(g, x, y, z, k='beer', c='#4a2408', f=1.0, lab=0, e=0.0, n=8):
    pr = [(a * f, b * f) for a, b in BOT[k]]
    with g.at(x, y, z, lab * 1.3):
        g.lathe(Mat('plain', c, 0.1, 0.0, x=0.6, e=e), 0, 0, 0, pr[1:], n)
        r = max(p[0] for p in pr); top = pr[-1][1]
        if k != 'flask': label(g, r + 0.002, top * 0.15, top * 0.5, lab % 16, 5)
        g.cyl(Mat('plain', ['#b09040', '#222222', '#802020'][lab % 3], 0.4, 0.5), 0, top - 0.03, 0, 0.017 * f, 0.035, 6, caps='t')


# ------------------------------------------------------------------ the Chatsubo
def _shelf(g, seed, w=1.0, e=0.35):
    """A crowded metre of backlit bottles."""
    R = random.Random(seed); x = -w / 2 + 0.045
    cols = ['#b06010', '#d08a20', '#8a3a0c', '#3a6a20', '#a8b8b0', '#7a1a14', '#c09030', '#2a5a7a', '#d8c8a0']
    while x < w / 2 - 0.04:
        bottle_(g, x, 0, R.uniform(-0.015, 0.015), R.choice(['whisky', 'whisky', 'wine', 'sake', 'flask']), R.choice(cols), R.uniform(0.8, 1.12), R.randrange(16), e, 6)
        x += R.uniform(0.085, 0.105)
for i in range(3): family(f'ch_shelf{i}', _shelf, i, cell=0.25)


def _pubtable(g, kind):
    """Heavy pub table on a cast-iron foot."""
    ir = iron('#232120', 0.55); h = 0.76
    g.lathe(ir, 0, 0, 0, [(0.3, 0), (0.3, 0.02), (0.12, 0.06), (0.06, 0.12), (0.045, 0.3), (0.065, 0.36), (0.04, 0.42), (0.04, 0.66), (0.16, h - 0.05)], 16)
    for i in range(4):
        a = i * PI / 2 + 0.78; g.tube(ir, spline([(math.cos(a) * 0.05, 0.2, math.sin(a) * 0.05), (math.cos(a) * 0.2, 0.08, math.sin(a) * 0.2), (math.cos(a) * 0.36, 0.02, math.sin(a) * 0.36)], 4), 0.025, 6, r2=0.018)
    top = art.M('ch_tabletop')
    if kind == 0:
        g.cyl(wood('#4a2c1a'), 0, h - 0.05, 0, 0.47, 0.048, 32, bev=0.012, caps='b'); g.add(top, topdisc(0.465), T(0, h, 0))
        g.cyl(brass('#a08040', 0.35), 0, h - 0.04, 0, 0.474, 0.025, 32, caps='')
    else:
        g.cb(wood('#4a2c1a'), 0, h - 0.055, 0, 0.84, 0.053, 0.84, 0.012); g.floor(top, -0.41, -0.41, 0.41, 0.41, h, uv=(0.15, 0.15, 0.85, 0.85))
        for s_ in (-1, 1): g.cb(ir, s_ * 0.42, h - 0.05, 0, 0.012, 0.04, 0.85, 0); g.cb(ir, 0, h - 0.05, s_ * 0.42, 0.85, 0.04, 0.012, 0)
family('ch_table0', _pubtable, 0); family('ch_table1', _pubtable, 1)


def _mess(g, seed):
    """What a long night leaves on a table."""
    R = random.Random(seed); spots = [(math.cos(a) * 0.27, math.sin(a) * 0.27) for a in np.linspace(0, TAU, 7)[:-1] + seed]
    for i, (x, z) in enumerate(spots):
        x += R.uniform(-0.04, 0.04); z += R.uniform(-0.04, 0.04); t = (i + seed) % 6
        if t in (0, 3): g.cyl(Mat('paper', '#c8b890'), x, 0, z, 0.05, 0.004, 10, caps='t'); pint_(g, x, 0.004, z, R.choice([1, 0.7, 0.3, 0.1]))
        elif t == 1: bottle_(g, x, 0, z, 'beer', R.choice(['#4a2408', '#1e4a1c']), 1, i + seed, 0.1); bottle_(g, x * 0.7 + 0.05, 0, z * 0.7, 'beer', '#4a2408', 1, i + 3, 0.1)
        elif t == 2:
            g.lathe(ceramic('#2a6a4a'), x, 0, z, [(0.05, 0), (0.07, 0.03), (0.06, 0.03), (0.045, 0.01), (0, 0.01)], 12)
        elif t == 4:
            g.lathe(glass('#c0c8d0', 0.25), x, 0, z, [(0.036, 0), (0.04, 0.09)], 10); g.cyl(Mat('plain', '#a85a10', 0.1, x=1.0, e=0.1), x, 0.01, z, 0.034, 0.035, 10, caps='t')
            with g.at(x * 0.6, 0.002, z * 1.1, R.uniform(0, 3)): g.floor(Mat('paper', '#d8d0c0'), -0.06, -0.06, 0.06, 0.06, 0.002)
        else:
            g.lathe(ceramic('#d8d0c0'), x, 0, z, [(0.03, 0), (0.07, 0.04), (0.065, 0.04), (0, 0.01)], 12); g.add(Mat('plain', '#a87840', 0.8), disc(0.055, 10), T(x, 0.03, z))
    # candle in a red glass
    g.lathe(Mat('plain', '#c02810', 0.2, e=1.6, mode='emit', z=1.0), 0, 0, 0, [(0.035, 0), (0.045, 0.04), (0.038, 0.08)], 12)
    g.ball(lampglow('#ffb050', 10), 0, 0.085, 0, 0.01, 6, sy=1.8)
    g.point((0, 0.16, 0), 1900, 0.25 * LK, 3.0, 0.03, key=False)
for i in range(3): family(f'ch_mess{i}', _mess, i, lit='p')

@piece()
def ch_tray(g):
    """Ratz's tray of draft Kirin."""
    g.lathe(steel('#8a8c90', 0.35), 0, 0, 0, [(0, 0), (0.2, 0), (0.21, 0.02), (0.2, 0.02), (0.19, 0.008), (0, 0.008)], 20)
    for i in range(6): a = i * TAU / 6; pint_(g, math.cos(a) * 0.12, 0.008, math.sin(a) * 0.12)
@piece()
def ch_pitcher(g):
    g.lathe(glass('#c0d0d8', 0.25), 0, 0, 0, [(0.07, 0), (0.075, 0.12), (0.065, 0.22), (0.075, 0.25)], 14)
    g.cyl(Mat('plain', '#a0c0c8', 0.05, x=1.0), 0, 0.01, 0, 0.066, 0.15, 12, caps='t')
    g.tube(glass('#c0d0d8', 0.3), spline([(0.07, 0.2, 0), (0.13, 0.17, 0), (0.12, 0.08, 0), (0.07, 0.06, 0)], 4), 0.01, 6)

@piece()
def ch_barstool(g):
    """Worn leather bar stool with a low back."""
    ir = iron('#2a2624', 0.5); le = leather('#5e1a16')
    for i in range(4):
        a = i * PI / 2 + PI / 4; g.rod(ir, (math.cos(a) * 0.22, 0, math.sin(a) * 0.22), (math.cos(a) * 0.13, 0.7, math.sin(a) * 0.13), 0.014, 6)
    g.torus(brass('#a08040', 0.4), 0, 0.28, 0, 0.185, 0.012, 20, 5)
    g.lathe(le, 0, 0.69, 0, [(0, 0), (0.18, 0), (0.2, 0.03), (0.19, 0.07), (0.12, 0.085), (0, 0.088)], 20)
    g.lathe(le, 0, 0.84, 0, [(0.2, 0), (0.215, 0.05), (0.2, 0.1)], 10, a0=PI - 1.0, a1=PI + 1.0); g.lathe(le, 0, 0.84, 0, [(0.19, 0), (0.2, 0.05), (0.19, 0.1)], 10, a0=PI - 1.0, a1=PI + 1.0, inside=True)
    for a in (PI - 0.6, PI + 0.6): g.rod(ir, (math.sin(a) * 0.19, 0.72, math.cos(a) * 0.19), (math.sin(a) * 0.205, 0.88, math.cos(a) * 0.205), 0.01, 5)

@piece()
def ch_pubchair(g):
    w = wood('#3e2616'); g.mark('seat', 0, 0.46, 0)
    g.cb(w, 0, 0.4, 0, 0.44, 0.04, 0.42, 0.01); g.add(leather('#4a1a14'), cushion(0.4, 0.04, 0.38, 0.3, 3), T(0, 0.425, 0))
    for sx in (-1, 1):
        g.rod(w, (sx * 0.2, 0, 0.2), (sx * 0.18, 0.42, 0.17), 0.018, 6, 0.022); g.tube(w, [(sx * 0.2, 0, -0.24), (sx * 0.18, 0.42, -0.18), (sx * 0.19, 0.95, -0.26)], 0.02, 6)
        g.rod(w, (sx * 0.19, 0.16, 0.19), (sx * 0.19, 0.16, -0.21), 0.01, 5)
    g.cb(w, 0, 0.8, -0.245, 0.4, 0.12, 0.025, 0.008)
    for x in (-0.09, 0, 0.09): g.rod(w, (x, 0.44, -0.19), (x, 0.8, -0.24), 0.01, 5)

@piece(ground=False)
def ch_pendant(g):
    """Enamel factory shade; bulb at the origin, cord rising 1.25 m."""
    sh = enamel('#1f3a30'); pr = [(0.26, -0.06), (0.265, -0.045), (0.24, -0.02), (0.16, 0.08), (0.09, 0.13), (0.07, 0.2), (0.04, 0.24), (0, 0.25)]
    g.lathe(sh, 0, 0, 0, pr, 14); g.lathe(Mat('plain', '#e8dcc0', 0.5, e=0.5), 0, 0, 0, pr[1:6:2], 14, inside=True)
    g.ball(lampglow(lc(2400), 9), 0, 0.0, 0, 0.05, 8, sy=1.2); g.cyl(brass(), 0, 0.24, 0, 0.025, 0.06, 6, caps='')
    g.rod(rubber(), (0, 0.3, 0), (0, 1.25, 0), 0.006, 4, caps=False)

def _lantern(g, i, e=1.8):
    r = 0.2; pr = [(r * (0.5 + 0.5 * math.sin(a) ** 0.8), -r * 1.4 * math.cos(a)) for a in np.linspace(0.05, PI - 0.05, 8)]
    g.add(art.lit('ch_lantern', e, z=1.0), remap(lathe(pr, 10, uvfit=True), art.sub(i, 4, 1, 0.005)))
    for sg in (-1, 1): g.cyl(paint('#111111'), 0, sg * r * 1.4 - 0.03, 0, r * 0.52, 0.06, 8)
for i in range(4): family(f'ch_lantern{i}', _lantern, i, ground=False, lit='p')

@piece()
def ch_jukebox(g):
    """An arched jukebox."""
    body = wood('#5a2a18'); out = [(-0.42, 0), (0.42, 0), (0.42, 1.1)] + [(math.cos(a) * 0.42, 1.1 + math.sin(a) * 0.42) for a in np.linspace(0.2, PI - 0.2, 11)] + [(-0.42, 1.1)]
    g.ext(body, out, 0.55, z=-0.3, bev=0.03, seg=2)
    inner = [(x * 0.86, 0.12 + y * 0.86) for x, y in out]; m = cap(inner, 0.256); m.UV = np.c_[m.P[:, 0] / 0.72 + 0.5, (m.P[:, 1] - 0.12) / 1.31]
    g.add(art.lit('ch_juke', 1.6, z=1.0), m)
    for sx in (-1, 1): g.cyl(chrome(r=0.2), sx * 0.4, 0.1, 0.25, 0.025, 1.0, 8)
    g.cb(chrome(r=0.2), 0, 0.72, 0.28, 0.6, 0.06, 0.08, 0.01)
    g.alight((0, 0.9, 0.5), 0.7, 1.2, (0, 0, 1), '#ff9040', 1.6 * LK / 0.84, rng=6)

def _beercrate(g, c, n=3):
    R = random.Random(n * 7 + len(c))
    for i in range(n):
        with g.at(R.uniform(-0.02, 0.02), i * 0.3, R.uniform(-0.02, 0.02), R.uniform(-0.08, 0.08)):
            m = plastic(c if i % 2 == 0 else '#8a6a18', 0.5)
            g.cb(m, 0, 0, 0, 0.46, 0.03, 0.36, 0)
            for s_ in (-1, 1):
                g.cb(m, 0, 0, s_ * 0.17, 0.46, 0.14, 0.02, 0); g.cb(m, 0, 0.24, s_ * 0.17, 0.46, 0.06, 0.02, 0)
                g.cb(m, s_ * 0.22, 0, 0, 0.02, 0.3, 0.36, 0)
                for x in (-0.21, -0.07, 0.07, 0.21): g.cb(m, x, 0.14, s_ * 0.17, 0.04, 0.1, 0.02, 0)
            g.cb(Mat('plain', '#3a1c08', 0.15), 0, 0.03, 0, 0.4, 0.2, 0.3, 0, skip='y')
            if i == n - 1:
                for a in range(5):
                    for b in range(4): g.cyl(Mat('plain', '#3a1c08', 0.15), -0.16 + a * 0.08, 0.23, -0.12 + b * 0.08, 0.02, 0.06, 5, r2=0.012, caps='t')
family('ch_crates', _beercrate, '#8a1c14', 4); family('ch_crates2', _beercrate, '#1e4a7a', 2)

@piece()
def ch_keg(g):
    g.lathe(steel('#a0a4a8', 0.35), 0, 0, 0, [(0.17, 0), (0.19, 0.03), (0.19, 0.15), (0.2, 0.17), (0.19, 0.19), (0.19, 0.4), (0.2, 0.42), (0.19, 0.44), (0.19, 0.58), (0.15, 0.6), (0.14, 0.56), (0, 0.56)], 18)
    g.cyl(brass(), 0, 0.56, 0, 0.03, 0.06, 8)

@piece(ground=False)
def ch_coat(g):
    """A coat on a hook; hook at the origin, wall at z=0."""
    u, v = np.meshgrid(np.linspace(0, TAU, 17), np.linspace(0, 1, 9))
    w = 0.03 + 0.2 * np.minimum(1, v * 4) ** 0.7 * (1 - 0.15 * v); d = 0.02 + 0.07 * np.minimum(1, v * 5)
    fold = 1 + 0.12 * np.sin(u * 7 + 1) * v
    P = np.stack([np.sin(u) * w * fold, -v * 0.95 - 0.03 * np.sin(u * 5) * v, 0.09 + np.cos(u) * d * fold], -1)
    g.add(cloth('#ffffff'), grid(P, flip=True)); g.rod(brass(), (0, 0, 0), (0, 0.02, 0.1), 0.01, 5)

@piece()
def ch_shipwheel(g):
    w = wood('#5a3620'); g.torus(w, 0, 0, 0.05, 0.32, 0.025, 28, 6, axis='z'); g.cyl(brass(), 0, 0, 0, 0.07, 0.09, 12, axis='z')
    for i in range(8):
        a = i * TAU / 8; g.rod(w, (0, 0, 0.05), (math.cos(a) * 0.46, math.sin(a) * 0.46, 0.05), 0.016, 6, 0.012)


# ------------------------------------------------------------------ Deane
def _zig(g, mat, x, y0, y1, z, w=0.12, step=0.16):
    """A column of stepped chevrons."""
    n = int((y1 - y0) / step)
    for j in range(n):
        y = y0 + j * step; s = w / 6
        pts = [(-3, 0), (3, 0), (3, 1), (2, 1), (2, 2), (1, 2), (1, 3), (-1, 3), (-1, 2), (-2, 2), (-2, 1), (-3, 1)]
        g.ext(mat, [(a * s, b * s * 1.2) for a, b in pts], 0.025, x, y, z, caps='t')

@piece(cell=0.3)
def ch_aztec(g):
    """Neo-Aztec bookcase: a stepped temple front in dark lacquer and gilt."""
    dk = wood('#3a2014'); dk2 = wood('#24140c'); au = gold('#b08a40', 0.38); jade = Mat('plain', '#2e6a58', 0.3)
    # plinth with frieze
    g.cb(dk2, 0, 0, 0, 1.5, 0.12, 0.56, 0.015); g.cb(dk, 0, 0.12, 0, 1.42, 0.42, 0.5, 0.012)
    g.panel(art.M('ch_fret'), 0, 0.33, 0.253, 1.3, 0.32); g.cb(au, 0, 0.54, 0, 1.48, 0.04, 0.54, 0.008)
    g.box(dk2, -0.66, 0.58, -0.24, 0.66, 2.2, -0.2, 0)
    # battered side piers
    for sx in (-1, 1):
        g.ext(dk, [(sx * 0.5, 0.58), (sx * 0.72, 0.58), (sx * 0.64, 2.2), (sx * 0.5, 2.2)], 0.48, z=-0.24, bev=0.012)
        _zig(g, au, sx * 0.585, 0.66, 2.1, 0.24, 0.1, 0.18)
    R = random.Random(4)
    for j in range(4):
        y = 0.58 + j * 0.405
        if j: g.cb(dk, 0, y - 0.035, 0, 1.02, 0.035, 0.44, 0.006); g.cb(au, 0, y - 0.025, 0.222, 1.0, 0.012, 0.008, 0)
        if j == 2:
            m = topdisc(0.17, 28).xf(Rx(PI / 2)); g.add(art.M('ch_sun'), m, T(0, y + 0.185, 0.12)); g.cyl(dk2, 0, y + 0.185, 0.06, 0.175, 0.055, 28, axis='z', caps='')
            for sx in (-1, 1):
                with g.at(sx * 0.36, y, 0.05): _books(g, 20 + sx, 0.24, 0.3)
        else:
            for q in (-1, 1):
                with g.at(q * 0.25, y, 0.06): _books(g, R.randrange(99), 0.48, 0.32)
    # stepped crown
    g.cb(dk, 0, 2.2, 0, 1.44, 0.1, 0.54, 0.012); g.cb(au, 0, 2.3, 0, 1.36, 0.03, 0.5, 0.005)
    y = 2.33
    for i, (w, h) in enumerate(((1.24, 0.16), (0.96, 0.15), (0.68, 0.14), (0.42, 0.13))):
        d = 0.48 - i * 0.06; g.cb(dk if i % 2 == 0 else dk2, 0, y, -0.02 * i, w, h, d, 0.01)
        g.panel(art.M('ch_fret'), 0, y + h / 2, -0.02 * i + d / 2 + 0.003, w - 0.06, h - 0.03, 0, (0, 0, min(1, (w - 0.06) / ((h - 0.03) * 4)), 1))
        y += h
    g.ext(au, [(-0.12, 0), (0.12, 0), (0, 0.16)], 0.06, 0, y, -0.1, bev=0.01); g.ball(jade, 0, y + 0.05, -0.035, 0.035, 10)

@piece(cell=0.3)
def ch_files(g):
    """Tall pale-wood card cabinet."""
    w = wood('#a88860'); g.cb(w.k(0.7), 0, 0, 0, 1.0, 0.12, 0.5, 0.01); g.cb(w, 0, 0.12, 0, 1.04, 2.2, 0.52, 0.01)
    g.panel(art.M('ch_drawers'), 0, 1.22, 0.263, 0.98, 2.1)
    R = random.Random(1)
    for (i, j, o) in ((1, 6, 0.12), (3, 4, 0.2), (0, 7, 0.08)):
        x = -0.49 + (i + 0.5) * 0.245; y = 0.17 + (j + 0.5) * 0.21
        g.cc(w, x, y, 0.26 + o / 2 - 0.05, 0.22, 0.18, o + 0.1, 0.005); g.panel(art.M('ch_drawers'), x, y, 0.263 + o, 0.24, 0.21, 0, (i / 4, j / 10, (i + 1) / 4, (j + 1) / 10))
    g.cb(w.k(0.85), 0, 2.32, 0.01, 1.12, 0.08, 0.58, 0.015); g.cb(w, 0, 2.4, 0.02, 1.18, 0.05, 0.62, 0.012)

@piece(cell=0.25)
def ch_desk(g):
    """A vast desk of painted steel. The sitter is at -z."""
    m = painted('#5a6458', 0.45, 0.8); top = Mat('plain', '#2c3a30', 0.45); ch = chrome('#b0b4b8', 0.3)
    W, D, H = 2.3, 1.1, 0.78
    body = rbox(W - 0.1, 0.7, D - 0.1).xf(T(0, 0.39, 0)); knee = rbox(0.8, 0.62, 1.0).xf(T(0, 0.3, -0.2))
    g.add(m, bl.cut(body, knee, bev=0.015))
    g.cb(ch, 0, 0.735, 0, W, 0.04, D, 0.012, seg=2); g.floor(top, -W / 2 + 0.03, -D / 2 + 0.03, W / 2 - 0.03, D / 2 - 0.03, H - 0.003)
    g.cb(iron(), 0, 0, 0, W - 0.2, 0.05, D - 0.2, 0)
    for sx in (-1, 1):
        for j in range(3):
            y = 0.18 + j * 0.2; g.cc(m.k(1.08), sx * 0.75, y, -D / 2 + 0.045, 0.56, 0.17, 0.02, 0.006); g.cc(ch, sx * 0.75, y, -D / 2 + 0.03, 0.14, 0.02, 0.02, 0.004)
        g.cc(m.k(0.9), sx * 0.72, 0.4, D / 2 - 0.045, 0.6, 0.5, 0.015, 0.006)
        for j in range(3): g.cc(ch, sx * 0.72, 0.52 - j * 0.05, D / 2 - 0.035, 0.4, 0.012, 0.01, 0)
    g.cc(m.k(0.9), 0, 0.4, D / 2 - 0.045, 0.7, 0.5, 0.015, 0.006)

@piece()
def ch_banklamp(g):
    """Old brass lamp with a rectangular dark green shade."""
    b = brass('#b08a40', 0.3); g.cb(b, 0, 0, 0, 0.2, 0.03, 0.14, 0.01, seg=2); g.cb(b, 0, 0.03, 0, 0.14, 0.02, 0.1, 0.008)
    g.tube(b, spline([(0, 0.05, -0.03), (0, 0.3, -0.05), (0, 0.42, 0.0), (0, 0.42, 0.06)], 5), 0.011, 8)
    with g.at(0, 0.4, 0.08, rx=0.25):
        prof = [(-0.08, -0.05), (0.08, -0.05), (0.05, 0.04), (-0.05, 0.04)]
        sideext(g, Mat('plain', '#0e4a26', 0.12, e=0.35), prof, 0.3, bev=0.008, caps='tb')
        g.ceil(lampglow('#ffe0a0', 3), -0.14, -0.07, 0.14, 0.07, -0.053)
        for sx in (-1, 1): g.cc(b, sx * 0.155, 0, 0, 0.015, 0.03, 0.03, 0.004)
    g.rod(b, (0.08, 0.36, 0.1), (0.08, 0.26, 0.1), 0.002, 4)
    g.spot((0, 0.32, 0.1), (0, -1, 0.15), 2700, 1.0 * LK, 115, 50, rad=0.05)

@piece()
def ch_clockwork(g):
    """A clockwork typewriter in pieces."""
    k = enamel('#1c1e1c'); b = brass('#c09a48', 0.3); R = random.Random(6)
    sideext(g, k, [(-0.16, 0), (0.16, 0), (0.16, 0.05), (0.02, 0.11), (-0.04, 0.12), (-0.16, 0.16)], 0.36, bev=0.012)
    for j in range(4):
        for i in range(9):
            if R.random() < 0.2: continue
            g.cyl(Mat('plain', '#d8d0b8', 0.3), -0.14 + i * 0.035 + (j % 2) * 0.012, 0.06 + j * 0.016, 0.14 - j * 0.035, 0.012, 0.012, 8, caps='t')
    def gear(x, y, z, r, rx=0.0, n=14):
        pts = [(math.cos(a) * r * (1 if (i // 2) % 2 else 0.82), math.sin(a) * r * (1 if (i // 2) % 2 else 0.82)) for i, a in enumerate(np.linspace(0, TAU, n * 4, endpoint=False))]
        g.add(b, extrude(pts, 0.008, holes=[circle(r * 0.35, 8)]), xf(x, y, z, R.uniform(0, 3), -PI / 2 + rx))
    for i in range(5): gear(R.uniform(-0.1, 0.1), 0.12 + i * 0.01, -0.1 + R.uniform(-0.03, 0.03), R.uniform(0.03, 0.06), R.uniform(0.6, 1.5))
    for i in range(7): gear(R.choice([-1, 1]) * R.uniform(0.22, 0.36), 0.0, R.uniform(-0.15, 0.2), R.uniform(0.015, 0.045), 0, 10)
    g.cyl(rubber(), 0.22, 0.03, -0.2, 0.028, 0.4, 12, axis='x'); g.cyl(b, 0.2, 0.03, -0.2, 0.035, 0.03, 10, axis='x')
    for i in range(12): a = -1 + i / 11 * 2; g.rod(steel(), (math.sin(a) * 0.1, 0.11, 0.0), (math.sin(a) * 0.03, 0.17, -0.08), 0.003, 3)

@piece()
def ch_scrolls(g):
    """Cassettes and scrolls of yellowed printout."""
    R = random.Random(3); p = art.M('ch_printout')
    for i, (x, z, a) in enumerate(((-0.2, 0, 0.3), (0.15, -0.1, -0.5))):
        with g.at(x, 0, z, a):
            g.add(Mat('paper', '#d8c8a0'), cyl(0.045, 0.24, 14), T(-0.12, 0.045, 0) @ Rz(-PI / 2))
            t = np.linspace(0, 1, 12); u = np.array([-0.12, 0.12]); U, V = np.meshgrid(u, t)
            P = np.stack([U, 0.004 + 0.03 * np.maximum(0, np.sin(V * 9)) * (1 - V) + 0.04 * (1 - V) ** 6, 0.03 + V * 0.4], -1)
            g.add(p, grid(P, np.stack([U / 0.24 + 0.5, V], -1), flip=True))
    for i in range(9):
        with g.at(R.uniform(-0.3, 0.3), (i % 3) * 0.016 if i < 6 else 0, 0.25 + R.uniform(-0.05, 0.1) if i >= 6 else -0.2, R.uniform(0, 3) if i >= 6 else R.uniform(-0.2, 0.2)):
            if i < 6:
                with g.at((i // 3) * 0.5 - 0.35, 0, 0): g.cb(plastic('#1a1a1c'), 0, 0, 0, 0.1, 0.015, 0.064, 0.002); g.floor(Mat('plain', R.choice(['#d8d0b0', '#c06030', '#6080a0']), 0.6), -0.04, -0.02, 0.04, 0.015, 0.0155)
            else: g.cb(plastic('#1a1a1c'), 0, 0, 0, 0.1, 0.015, 0.064, 0.002); g.floor(Mat('plain', '#d8d0b0', 0.6), -0.04, -0.02, 0.04, 0.015, 0.0155)

@piece()
def ch_ginger(g):
    """A dish of ginger sweets in blue checks."""
    g.lathe(ceramic('#e8e4d8'), 0, 0, 0, [(0.04, 0), (0.1, 0.04), (0.095, 0.042), (0, 0.01)], 16); R = random.Random(2)
    for i in range(10):
        a = i * 2.4; r = 0.02 + 0.05 * (i / 10); m = rbox(0.045, 0.018, 0.02).copy()
        m.UV = np.c_[(m.P[:, 0] / 0.045 + 0.5), (m.P[:, 2] / 0.02 + 0.5) * 0.5 + (m.P[:, 1] / 0.018 + 0.5) * 0.5]
        g.add(art.M('ch_check'), m, xf(math.cos(a) * r, 0.03 + (0.015 if i < 4 else 0), math.sin(a) * r, R.uniform(0, 3), 0.2))

@piece()
def ch_swivel(g):
    """Wooden swivel chair."""
    w = wood('#6a4428'); g.mark('seat', 0, 0.47, 0)
    for i in range(4):
        a = i * PI / 2 + 0.78; g.tube(w, spline([(0, 0.2, 0), (math.cos(a) * 0.2, 0.14, math.sin(a) * 0.2), (math.cos(a) * 0.32, 0.04, math.sin(a) * 0.32)], 4), 0.03, 6, r2=0.02); g.ball(iron(), math.cos(a) * 0.32, 0.025, math.sin(a) * 0.32, 0.025, 8)
    g.cyl(w, 0, 0.15, 0, 0.05, 0.12, 10); g.cyl(iron(), 0, 0.27, 0, 0.02, 0.15, 8)
    g.slab(w, rrect(0.5, 0.48, 0.12, 4), 0.04, 0.42, bev=0.012); g.add(leather('#3a4a30'), cushion(0.42, 0.03, 0.4, 0.3, 3), T(0, 0.455, 0))
    arc_ = [(math.sin(a) * 0.27, math.cos(a) * 0.27) for a in np.linspace(PI * 0.45, PI * 1.55, 15)]
    g.tube(w, [(x, 0.68 + 0.25 * max(0, -z / 0.27) ** 2, z) for x, z in arc_], 0.022, 8)
    for x, z in arc_[::2]: g.rod(w, (x * 0.85, 0.45, z * 0.85), (x, 0.68 + 0.25 * max(0, -z / 0.27) ** 2, z), 0.011, 5)

@piece()
def ch_kandtable(g):
    """Low scarlet-lacquered table after Kandinsky."""
    red = Mat('plain', '#b01410', 0.22); k = Mat('plain', '#141414', 0.3)
    out = [(-0.62, -0.3), (-0.2, -0.42), (0.55, -0.36), (0.64, 0.1), (0.3, 0.4), (-0.5, 0.36)]
    g.slab(red, fillet(out, 0.12, 4), 0.04, 0.42, bev=0.01)
    g.cyl(k, -0.4, 0, -0.15, 0.025, 0.42, 10); g.cyl(Mat('plain', '#d8a018', 0.3), 0.38, 0, 0.12, 0.07, 0.42, 16)
    g.slab(Mat('plain', '#2048a0', 0.3), [(0.2, -0.3), (0.45, -0.28), (0.3, -0.1)], 0.42); g.rod(k, (-0.45, 0.0, 0.25), (-0.3, 0.42, 0.2), 0.02, 8)
    g.rod(k, (-0.4, 0.15, -0.15), (0.38, 0.25, 0.12), 0.012, 6)
    g.add(Mat('plain', '#e0b020', 0.25), disc(0.13, 24), T(-0.05, 0.462, 0.05)); g.add(k, disc(0.06, 16), T(0.02, 0.463, 0.1))
    g.beam(k, (-0.5, 0.463, 0.2), (0.5, 0.463, -0.2), 0.012, 0.003, 0); g.beam(k, (-0.3, 0.463, -0.3), (0.1, 0.463, 0.33), 0.008, 0.003, 0)

def _bulblamp(g, c1, c2):
    """Bulbous cartoon table lamp."""
    a = Mat('plain', c1, 0.25); b = Mat('plain', c2, 0.25)
    g.lathe(a, 0, 0, 0, [(0, 0), (0.1, 0), (0.11, 0.03), (0.06, 0.07), (0.04, 0.1)], 18)
    g.ball(b, 0, 0.17, 0, 0.1, 18, sy=0.85); g.ball(a, 0, 0.29, 0, 0.055, 14); g.cyl(b, 0, 0.33, 0, 0.015, 0.08, 8)
    pr = [(0.05, 0), (0.16, 0.03), (0.2, 0.1), (0.18, 0.18), (0.1, 0.24), (0.03, 0.26), (0, 0.26)]
    g.lathe(lampglow('#ffd8a8', 1.1), 0, 0.38, 0, pr, 22); g.torus(a, 0, 0.47, 0, 0.2, 0.012, 22, 5); g.ball(b, 0, 0.66, 0, 0.03, 10)
    L(g, (0, 0.5, 0), 2800, 0.9, rad=0.15, rng=6)
family('ch_bulblamp', _bulblamp, '#2048a0', '#e0b020'); family('ch_bulblamp2', _bulblamp, '#e0b020', '#1a1a1a')

@piece(cell=0.4)
def ch_module(g):
    """White fibreglass shipping module."""
    f = Mat('fiberglass', '#d8d6cc', r=0.35)
    g.add(f, rbox(1.2, 0.78, 0.8, 0.09, 3), T(0, 0.39, 0))
    g.cb(f.k(0.8), 0, 0.5, 0, 1.215, 0.04, 0.815, 0.015)
    for sx in (-1, 1):
        g.cc(steel('#808488'), sx * 0.38, 0.52, 0.41, 0.06, 0.12, 0.02, 0.005); g.cc(rubber('#303030'), sx * 0.6, 0.4, 0, 0.02, 0.05, 0.25, 0.005)
    g.panel(art.M('ch_label'), 0, 0.28, 0.403, 0.42, 0.28)

@piece(ground=False)
def ch_meltclock(g):
    """A clock whose face sags all the way to the floor. Hangs with its top near y=2.3; wall at z=0."""
    n = 28; u, v = np.meshgrid(np.linspace(-1, 1, n), np.linspace(-1, 1, n))
    def warp(x, y):
        s = np.clip((0.3 - y) / 1.3, 0, 1)
        X = x * 0.6 * (1 - 0.3 * np.sin(s * PI) ** 2) + 0.18 * np.sin(s * 3) * s
        Y = 1.75 + y * 0.5 - s ** 1.6 * 1.25
        over = np.clip(0.06 - Y, 0, None); Y = np.maximum(Y, 0.03 + 0.0 * Y)
        Z = 0.05 + 0.04 * np.sin(x * 5 + s * 6) * s + over * 1.5 + 0.08 * s
        X = X + np.sign(x) * over * 0.8 * np.abs(x)
        return X, Y, Z
    r = np.sqrt(u ** 2 + v ** 2); k = np.where(r > 1, 1 / np.maximum(r, 1e-6), 1); x, y = u * k, v * k
    X, Y, Z = warp(x, y); P = np.stack([X, Y, Z + 0.03 * (1 - np.minimum(r, 1) ** 2)], -1)
    g.add(art.M('clock', '#e8dcc0', r=0.35), grid(P, np.stack([x * 0.5 + 0.5, y * 0.5 + 0.5], -1)))
    t = np.linspace(0, TAU, 64, endpoint=False); X, Y, Z = warp(np.cos(t), np.sin(t)); g.tube(gold('#b08a40', 0.3), np.stack([X, Y, Z], -1), 0.03, 8, loop=True)
    for a, l in ((0.8, 0.6), (3.6, 0.85)):
        q = np.linspace(0, l, 8); X, Y, Z = warp(np.sin(a) * q, np.cos(a) * q); g.tube(glow('#60e0ff', 3, z=1.0), np.stack([X, Y, Z + 0.06], -1), 0.012, 5)


# ------------------------------------------------------------------ street
@piece(ground=False)
def ch_ac(g):
    """Cheap condenser for upper floors; back at z=0."""
    m = enamel('#a8a498'); g.box(m, -0.4, -0.28, 0.04, 0.4, 0.28, 0.34, 0, skip='z'); g.panel(art.M('grille', '#a8a498'), -0.1, 0, 0.343, 0.46, 0.46)
    g.box(iron(), -0.42, -0.31, 0, 0.42, -0.28, 0.36, 0, skip='z')

@piece()
def ch_pole(g):
    """Concrete utility pole crowded with transformers."""
    c = Mat('concrete', '#8a8880'); g.cyl(c, 0, 0, 0, 0.17, 10, 10, r2=0.11, caps='t')
    for y in (8.6, 9.4):
        g.cb(iron('#3a3a3a'), 0, y, 0, 1.8, 0.08, 0.08, 0)
        for x in (-0.8, -0.4, 0.4, 0.8): g.cyl(ceramic('#c8c8c0'), x, y + 0.08, 0, 0.04, 0.14, 6, caps='t')
    for sx in (-1, 1):
        g.cyl(enamel('#7a8084'), sx * 0.45, 6.6, 0, 0.26, 0.9, 12, bev=0.03); g.cb(iron(), sx * 0.25, 7.0, 0, 0.4, 0.06, 0.06, 0)
        g.cable(rubber(), (sx * 0.45, 7.5, 0), (sx * 0.8, 8.7, 0), 0.1, 0.015, 5)
    g.cb(enamel('#6a7074'), 0, 5.2, 0.25, 0.4, 0.6, 0.25, 0.01); g.torus(rubber(), 0, 6.0, 0.25, 0.25, 0.03, 12, 4, axis='z')
    for j in range(5): g.cyl(paint('#c8a020' if j % 2 else '#181818'), 0, 0.3 + j * 0.3, 0, 0.172 - j * 0.002, 0.3, 10, caps='')
    g.panel(art.M('ch_tall'), 0, 2.6, 0.17, 0.26, 1.04, 0, ca.talluv(5))

@piece()
def ch_aframe(g):
    """Standing light-box sign."""
    g.cb(iron(), 0, 0, 0, 0.5, 0.08, 0.4, 0.01); g.cb(enamel('#2a2a2c'), 0, 0.08, 0, 0.46, 1.1, 0.26, 0.02)
    for ry, z in ((0, 0.133), (PI, -0.133)): g.panel(art.lit('ch_tall', 1.3, z=1.0), 0, 0.63, z, 0.4, 1.0, ry, (3 / 8 + 0.002, 0.25, 4 / 8 - 0.002, 0.85))
    L(g, (0, 0.7, 0.4), '#ffb080', 0.8, rng=4)

@piece()
def ch_bike(g):
    """A parked city bicycle, along x."""
    k = enamel('#3a5a6a'); t = rubber()
    for x in (-0.52, 0.52): g.torus(t, x, 0.33, 0, 0.31, 0.02, 18, 4, axis='z'); g.rod(steel(), (x, 0.03, 0), (x, 0.63, 0), 0.004, 3); g.rod(steel(), (x - 0.3, 0.33, 0), (x + 0.3, 0.33, 0), 0.004, 3)
    for a, b in (((-0.52, 0.33), (-0.05, 0.3)), ((-0.05, 0.3), (-0.2, 0.85)), ((-0.52, 0.33), (-0.18, 0.75)), ((-0.05, 0.3), (0.36, 0.8)), ((0.36, 0.8), (0.52, 0.33)), ((0.36, 0.8), (0.32, 1.02))): g.rod(k, (*a, 0), (*b, 0), 0.016, 5)
    g.rod(steel(), (0.3, 1.02, -0.28), (0.3, 1.02, 0.28), 0.012, 5); g.cb(leather('#1a1a1a'), -0.22, 0.86, 0, 0.24, 0.06, 0.14, 0.02); g.cb(steel('#606060'), 0.55, 0.78, 0, 0.3, 0.22, 0.34, 0)

@piece()
def ch_fishtank(g):
    """Stacked tanks of blue carp."""
    g.cb(iron('#2a2e34'), 0, 0, 0, 1.6, 0.5, 0.6, 0.01)
    for j in range(2):
        for i in range(2):
            x, y = -0.4 + i * 0.8, 0.55 + j * 0.62
            g.cb(paint('#0a1420'), x, y, -0.05, 0.76, 0.56, 0.45, 0)
            g.panel(art.lit('ch_carp', 1.5, z=1.0), x, y + 0.28, 0.18, 0.72, 0.5, 0, (i * 0.5 + 0.03, 0.36 + j * 0.32, i * 0.5 + 0.47, 0.64 + j * 0.32))
            g.panel(glass('#80c0ff', 0.1), x, y + 0.28, 0.28, 0.74, 0.54); g.cb(iron('#2a2e34'), x, y + 0.55, 0, 0.8, 0.06, 0.6, 0.005)
    for sx in (-1, 0, 1): g.cb(iron('#2a2e34'), sx * 0.79, 0.5, 0.28, 0.04, 1.3, 0.04, 0)
    g.alight((0, 1.1, 0.5), 1.5, 1.1, (0, 0, 1), '#3090ff', 2.5 * LK / 1.65, rng=7)

@piece(ground=False)
def ch_cage(g):
    """Bamboo cricket cage hanging from the origin."""
    b = wood('#b08a50'); g.rod(rubber(), (0, 0, 0), (0, -0.15, 0), 0.004, 3)
    g.cyl(b, 0, -0.42, 0, 0.1, 0.025, 10); g.lathe(b, 0, -0.2, 0, [(0.1, 0), (0.06, 0.04), (0, 0.06)], 10)
    for i in range(10): a = i * TAU / 10; g.rod(b, (math.cos(a) * 0.095, -0.4, math.sin(a) * 0.095), (math.cos(a) * 0.095, -0.2, math.sin(a) * 0.095), 0.005, 3, caps=False)

@piece()
def ch_gacha(g):
    """A bank of capsule machines."""
    R = random.Random(1)
    for i in range(3):
        for j in range(2):
            x, y = (i - 1) * 0.42, 0.3 + j * 0.62; c = R.choice(['#c02020', '#2060c0', '#e0b020', '#30a060', '#e0e0e0'])
            g.cb(plastic(c, 0.35), x, y, 0, 0.4, 0.28, 0.4, 0.015); g.cb(plastic(c, 0.35), x, y + 0.56, 0, 0.4, 0.05, 0.4, 0.01)
            g.cb(plastic('#d8d0c8'), x, y + 0.28, -0.02, 0.36, 0.28, 0.34, 0)
            g.panel(art.M('goods', e=0.15), x, y + 0.42, 0.155, 0.36, 0.28, 0, (i * 0.25, j * 0.25, i * 0.25 + 0.5, j * 0.25 + 0.5))
            g.cyl(chrome(r=0.3), x + 0.08, y + 0.15, 0.2, 0.04, 0.02, 8, axis='z', caps='t'); g.panel(paint('#111111'), x - 0.08, y + 0.1, 0.203, 0.1, 0.1)
    g.cb(iron(), 0, 0, 0, 1.26, 0.3, 0.4, 0.01)


@piece(ground=False)
def ch_lifering(g):
    """Life ring on a wall; back at z=0."""
    for i in range(8):
        g.add(Mat('plain', '#c8c0b0' if i % 2 else '#b03a20', 0.6), torus(0.28, 0.07, 5, 8, i * TAU / 8, (i + 1) * TAU / 8), T(0, 0, 0.08) @ Rx(PI / 2))
    g.torus(cloth('#8a7a58'), 0, 0, 0.08, 0.37, 0.012, 24, 4, axis='z')


# ------------------------------------------------------------------ Jarre de Thé
@piece()
def ch_tulip(g):
    """One-piece moulded café chair on a pedestal."""
    p = plastic('#d8cfc0', 0.32); g.mark('seat', 0, 0.46, 0)
    g.lathe(p, 0, 0, 0, [(0.24, 0), (0.24, 0.015), (0.1, 0.06), (0.04, 0.2), (0.05, 0.34), (0.16, 0.4)], 20)
    u, v = np.meshgrid(np.linspace(-PI, PI, 25), np.linspace(0, 1, 9))
    back = np.clip(-np.cos(u), 0, 1) ** 1.5 * 0.8 + 0.2 * np.abs(np.sin(u))
    r = 0.27 * np.sin(np.minimum(v * 1.6, 1) * PI / 2) + 0.04 * v * back
    y = 0.39 + 0.06 * v + np.maximum(v - 0.55, 0) * 2.2 * (0.08 + 0.42 * back)
    P = np.stack([np.sin(u) * r, y, np.cos(u) * r], -1); m = grid(P)
    g.add(p, m); g.add(p, m.flip()); g.add(cloth('#8a2a24', 'fabric'), cushion(0.36, 0.04, 0.36, 0.4, 3), T(0, 0.425, 0.01))

@piece()
def ch_teatable(g):
    p = plastic('#d8cfc0', 0.32)
    g.lathe(p, 0, 0, 0, [(0.28, 0), (0.28, 0.015), (0.1, 0.08), (0.045, 0.3), (0.05, 0.6), (0.2, 0.72)], 20)
    g.cyl(p, 0, 0.715, 0, 0.43, 0.04, 32, bev=0.015, caps='b'); g.add(art.M('ch_memphis'), topdisc(0.42), T(0, 0.757, 0))

@piece(lit='p')
def ch_teaset(g):
    k = iron('#1e1c1c', 0.6)
    g.lathe(k, 0, 0, 0, [(0, 0), (0.06, 0), (0.09, 0.05), (0.08, 0.1), (0.04, 0.12), (0.045, 0.125), (0.01, 0.14), (0, 0.15)], 14)
    g.tube(k, [(0.08, 0.05, 0), (0.12, 0.08, 0), (0.14, 0.12, 0)], 0.015, 6, r2=0.008); g.add(k, torus(0.08, 0.006, 12, 4, PI, TAU), T(0, 0.11, 0) @ Rx(PI / 2))
    for a in (1.6, 4.4):
        x, z = math.cos(a) * 0.24, math.sin(a) * 0.24
        g.lathe(ceramic('#e8e0d0'), x, 0, z, [(0, 0), (0.06, 0.008), (0, 0.008)], 12); g.lathe(ceramic('#e8e0d0'), x, 0.008, z, [(0.02, 0), (0.035, 0.05), (0.032, 0.05)], 12)
        g.add(Mat('plain', '#1a0e08', 0.1), disc(0.031, 10), T(x, 0.05, z))
    g.cyl(glass('#c0c8d0', 0.25), -0.2, 0, 0.12, 0.03, 0.11, 10, caps=''); g.lathe(glass('#a0a0a0', 0.4), 0.18, 0, -0.15, [(0.05, 0), (0.06, 0.025), (0, 0.01)], 10)
    g.cyl(ceramic('#30302c'), -0.12, 0, -0.2, 0.025, 0.14, 8, r2=0.015); g.rod(Mat('plain', '#4a6a30'), (-0.12, 0.14, -0.2), (-0.08, 0.34, -0.22), 0.004, 4); g.ball(Mat('plain', '#c02030', 0.6), -0.08, 0.35, -0.22, 0.025, 8)

@piece(ground=False)
def ch_akari(g):
    """Ribbed paper globe; hangs with its centre at the origin."""
    pr = [(0.24 * math.sin(a) + 0.02 + 0.004 * (j % 2), -0.2 * math.cos(a)) for j, a in enumerate(np.linspace(0.2, PI - 0.2, 15))]
    m = lathe(pr, 18); m = soft(m, lambda P: 0.55 + 0.45 * np.cos(np.clip(P[:, 1] / 0.2, -1, 1) * 1.4))
    g.add(lampglow('#ffc890', 1.3), m); g.rod(rubber(), (0, 0.2, 0), (0, 1.2, 0), 0.005, 4, caps=False)


# ------------------------------------------------------------------ Coffin 92
@piece()
def ch_cooler(g):
    """Styrofoam cooler, lid askew, with a spun aluminium flask."""
    f = Mat('foam', '#d8d8d0')
    body = bl.cut(rbox(0.5, 0.34, 0.36).xf(T(0, 0.17, 0)), rbox(0.42, 0.34, 0.28).xf(T(0, 0.22, 0)), bev=0.01)
    g.add(f, body)
    for i in range(3): g.add(Mat('paper', '#c8c0b0'), rbox(0.12, 0.2, 0.24, 0.01), xf(-0.13 + i * 0.13, 0.17, 0, 0.05 * i))
    g.lathe(metal('#c8ccd0', 0.3), 0.1, 0.2, 0.02, [(0.05, 0), (0.055, 0.02), (0.055, 0.2), (0.03, 0.25), (0.02, 0.27), (0.02, 0.31), (0, 0.31)], 16)
    g.cyl(plastic('#b02020'), 0.1, 0.5, 0.02, 0.024, 0.03, 10)
    g.add(f, rbox(0.52, 0.05, 0.38, 0.012), xf(-0.12, 0.37, -0.05, 0.35, 0, 0.12))

@piece()
def ch_hitachi(g):
    """Pocket computer."""
    b = plastic('#8a8478', 0.4); g.cb(b, 0, 0, 0, 0.24, 0.025, 0.13, 0.006)
    g.floor(art.M('keys', '#b0a898'), -0.11, -0.01, 0.11, 0.055, 0.027, uv=(0, 0, 1, 1))
    with g.at(0, 0.025, -0.06, rx=-0.3):
        g.cb(b, 0, 0, 0, 0.24, 0.12, 0.015, 0.005); g.panel(art.lit('data0', 1.5, z=1.0), 0, 0.062, 0.009, 0.2, 0.09)
    g.cb(plastic('#202020'), 0.13, 0.005, 0.02, 0.03, 0.012, 0.05, 0.002)

@piece()
def ch_jacket(g):
    """A jacket dropped in a heap."""
    c = bl.cloth(0.8, 0.7, (0, 0.35, 0), [rbox(2, 0.1, 2).xf(T(0, -0.05, 0)), sphere(0.16).xf(xf(0.05, 0.02, 0, s=(1.3, 0.8, 1)))], n=22, frames=40, ry=0.4, jitter=0.25, seed=5, shrink=0.1)
    m = cloth('#4a4a34', 'fabric'); g.add(m, c); g.add(m, c.flip())


# ------------------------------------------------------------------ alleys
@piece()
def ch_fishtubs(g):
    """Stacked foam fish boxes and tubs behind a sushi stall."""
    f = Mat('foam', '#c8c8c0'); R = random.Random(3)
    for i, (x, z, n) in enumerate(((0, 0, 4), (0.62, 0.05, 3), (0.3, 0.5, 1))):
        for j in range(n):
            with g.at(x, j * 0.2, z, R.uniform(-0.1, 0.1)):
                g.cb(f, 0, 0, 0, 0.56, 0.19, 0.38, 0.01); g.cb(f.k(0.9), 0, 0.15, 0, 0.58, 0.05, 0.4, 0.008); g.panel(Mat('plain', '#2050a0', 0.5), 0, 0.08, 0.192, 0.2, 0.06)
    g.lathe(plastic('#2a5a9a', 0.5), -0.6, 0, 0.1, [(0.25, 0), (0.32, 0.4), (0.3, 0.4), (0.24, 0.03), (0, 0.03)], 16)

@piece()
def ch_tinshelf(g):
    """Shelf of empty horseradish tins; back at z=0."""
    w = wood('#5a4a3a')
    for sx in (-0.6, 0.6): g.cb(w, sx, 0, 0.18, 0.04, 1.7, 0.34, 0)
    R = random.Random(8)
    for j in range(4):
        y = 0.15 + j * 0.48; g.cb(w, 0, y - 0.03, 0.18, 1.24, 0.03, 0.36, 0)
        for i in range(7):
            if R.random() < 0.25: continue
            x = -0.48 + i * 0.16; g.cyl(metal('#a0a098', 0.4), x, y, 0.2, 0.065, 0.2, 10, caps='t')
            with g.at(x, y, 0.2): label(g, 0.067, 0.04, 0.16, 7 + (i % 2) * 4, 6, 3.0)

@piece()
def ch_gas(g):
    for i, x in enumerate((-0.2, 0.2)):
        m = enamel('#8a8c88' if i else '#7a4a3a'); g.lathe(m, x, 0, 0, [(0.14, 0), (0.16, 0.05), (0.16, 1.0), (0.12, 1.1), (0.04, 1.15), (0, 1.15)], 14)
        g.cyl(m, x, 1.1, 0, 0.09, 0.14, 10, caps=''); g.cyl(brass(), x, 1.15, 0, 0.02, 0.06, 6)
        g.tube(rubber(), spline([(x, 1.2, 0), (x, 1.4, -0.1), (0, 1.5, -0.18)], 4), 0.012, 5)
    g.cb(steel(), 0, 1.45, -0.18, 0.15, 0.12, 0.08, 0.01); g.rod(iron(), (-0.4, 0.8, 0.17), (0.4, 0.8, 0.17), 0.008, 4)

@piece()
def ch_exhaust(g):
    """Kitchen extract duct climbing a wall; back at z=0."""
    m = steel('#7a746a', 0.5); g.box(m, -0.3, 2.2, 0, 0.3, 2.7, 0.6, 0.02); g.box(m, -0.22, 2.7, 0.1, 0.22, 7, 0.5, 0.01)
    for y in np.arange(3.2, 7, 1.1): g.box(m.k(0.8), -0.25, y, 0.08, 0.25, y + 0.05, 0.53, 0)
    g.cyl(m, 0.3, 2.45, 0.3, 0.2, 0.3, 12, axis='x'); g.panel(art.M('grille', '#555555'), 0.61, 2.45, 0.3, 0.36, 0.36, E_)

@piece()
def ch_chipboard(g):
    """Broken lengths of damp chipboard."""
    R = random.Random(4)
    for i in range(7):
        w, d = R.uniform(0.5, 1.4), R.uniform(0.2, 0.6)
        g.add(Mat('cardboard', R.choice(['#8a7a68', '#6a5e50', '#a09078'])), rbox(w, 0.02, d), xf(R.uniform(-0.4, 0.4), 0.02 + i * 0.022, R.uniform(-0.3, 0.3), R.uniform(0, 3), R.uniform(-0.06, 0.06), R.uniform(-0.06, 0.06)))

@piece(lit='p')
def ch_coil(g):
    """A loose coil of dead fibre."""
    t = np.linspace(0, TAU * 5, 90); r = 0.3 + 0.06 * np.sin(t * 0.7) + 0.02 * np.sin(t * 2.3)
    P = np.stack([np.cos(t) * r + 0.03 * np.sin(t * 0.4), 0.012 + t * 0.0015, np.sin(t) * r * 0.8], -1)
    P = np.vstack([P, [P[-1] + (0.3, -0.03, 0.1), P[-1] + (0.7, -0.045, 0.0)]]); g.tube(rubber('#6a5a30', 0.6), P, 0.009, 4)

def _drums(g, seed):
    """Fallen fluted column drums and a broken capital."""
    R = random.Random(seed); st = Mat('marble', '#b8b0a0', mode='std', r=0.6)
    def drum(r, l):
        a = np.linspace(0, TAU, 49)[:-1]; rr = r * (1 - 0.06 * np.abs(np.sin(a * 10)))
        return loft([np.c_[np.cos(a) * rr * k, np.full(48, y), -np.sin(a) * rr * k] for y, k in ((0, 0.96), (0.03, 1), (l - 0.03, 1), (l, 0.96))], angle=50)
    for i, (x, y, z, a) in enumerate(((0, 0.3, 0, 0.2), (0.1, 0.3, 0.65, -0.1), (0.05, 0.78, 0.33, 0.1), (1.2, 0.25, 0.2, 1.2))):
        r = 0.3 if i < 3 else 0.25; g.add(st, drum(r, R.uniform(0.7, 1.1)), xf(x - 0.4, y, z, a + seed, 0, -PI / 2))
    g.add(st, rbox(0.7, 0.25, 0.7, 0.04), xf(-0.9, 0.14, 0.5, 0.5, 0.1)); g.add(st, cyl(0.28, 0.2, 16, 0.36), xf(-0.9, 0.25, 0.5, 0.5, 0.1))
family('ch_drums', _drums, 0, cell=0.4)

@piece(cell=0.6)
def ch_loco(g):
    """The gutted boiler of an old locomotive, lying along x."""
    r = Mat('rust', '#a09080'); k = iron('#2a2624')
    g.cyl(r, -2.2, 1.5, 0, 0.85, 4.0, 20, axis='x', caps='b'); g.lathe(r, 1.8, 1.5, 0, [(0.85, 0), (0.8, 0)], 20, axis='x')
    g.lathe(k, -2.2, 1.5, 0, [(0.8, 0), (0.8, 4.0)], 20, axis='x', inside=True)
    for x in (-1.8, -0.6, 0.6, 1.6): g.torus(k, x, 1.5, 0, 0.86, 0.04, 20, 4, axis='x')
    g.lathe(k, 1.2, 2.2, 0, [(0.25, 0), (0.2, 0.6), (0.32, 0.9), (0.28, 0.9)], 12); g.lathe(r, -0.4, 2.25, 0, [(0.35, 0), (0.3, 0.3), (0.15, 0.45), (0, 0.47)], 12)
    g.box(r, -3.4, 0.7, -1.0, -2.2, 1.6, 1.0, 0.02)
    for sx in (-1, 1):
        g.box(r, -3.4, 1.6, sx * 1.0 - 0.03, -3.2, 3.0, sx * 1.0 + 0.03, 0); g.box(r, -2.4, 1.6, sx * 1.0 - 0.03, -2.2, 3.0, sx * 1.0 + 0.03, 0)
        for x in (-1.5, 0, 1.4): g.torus(k, x, 0.6, sx * 0.8, 0.55, 0.06, 16, 4, axis='z'); g.rod(k, (x - 0.55, 0.6, sx * 0.8), (x + 0.55, 0.6, sx * 0.8), 0.03, 4); g.rod(k, (x, 0.05, sx * 0.8), (x, 1.15, sx * 0.8), 0.03, 4)
    with g.at(-2.8, 3.05, 0, rz=0.12): g.cc(r, 0, 0, 0, 1.6, 0.06, 2.3, 0)

@piece()
def ch_teastand(g):
    """Tulip glasses on a hanging tea tray, on a stool."""
    w = wood('#6a4428'); g.cb(w, 0, 0.4, 0, 0.4, 0.04, 0.4, 0.01)
    for sx in (-1, 1):
        for sz in (-1, 1): g.cb(w, sx * 0.16, 0, sz * 0.16, 0.04, 0.4, 0.04, 0)
    g.cyl(brass(), 0, 0.44, 0, 0.2, 0.015, 16)
    for i in range(5):
        a = i * TAU / 5; g.lathe(Mat('plain', '#a03a10', 0.1, x=1, e=0.2), math.cos(a) * 0.12, 0.455, math.sin(a) * 0.12, [(0.02, 0), (0.028, 0.03), (0.02, 0.06), (0.028, 0.09)], 8)
    g.lathe(brass(), 0.0, 0.455, 0, [(0.05, 0), (0.06, 0.08), (0.03, 0.12), (0.045, 0.16), (0.02, 0.22), (0, 0.23)], 10)


# ------------------------------------------------------------------ arcade
def _racer(g, i, c):
    """Sit-down driving cabinet."""
    b = plastic(c, 0.35); k = plastic('#16161a', 0.5)
    g.cb(k, 0, 0, 0.1, 0.9, 0.12, 1.7, 0.02)
    sideext(g, b, [(-0.75, 0.1), (-0.2, 0.1), (-0.15, 0.85), (-0.35, 1.0), (-0.45, 1.6), (-0.3, 1.7), (-0.3, 2.0), (-0.75, 2.0)], 0.95, bev=0.02)
    slope(g, art.scr(f'game{i}', 2.0, z=1.0, x=i / 7), (-0.35, 1.03), (-0.44, 1.57), 0.8, 0.01)
    g.panel(art.lit('ch_marq', 2.0, z=1.0), 0, 1.85, -0.295, 0.88, 0.24, 0, ca.marquv(i))
    g.add(rubber(), torus(0.16, 0.02, 14, 5), xf(0, 0.98, -0.12, 0, 1.1)); g.rod(k, (0, 0.9, -0.25), (0, 0.98, -0.12), 0.03, 6)
    g.cb(k, 0, 0.12, 0.6, 0.4, 0.3, 0.4, 0.02); g.add(b, cushion(0.55, 0.14, 0.5, 0.3, 3), T(0, 0.4, 0.6))
    with g.at(0, 0.5, 0.85, rx=0.25): g.cb(b, 0, 0, 0, 0.6, 0.85, 0.12, 0.05); g.cb(k, 0, 0.1, -0.07, 0.42, 0.6, 0.04, 0.01)
    g.alight((0, 1.3, -0.25), 0.7, 0.5, (0, 0.1, 1), c, 1.6 * LK / 0.35, rng=7)
family('ch_racer', _racer, 2, '#d03020'); family('ch_racer2', _racer, 5, '#2050c0')

@piece()
def ch_claw(g):
    """Prize crane."""
    b = plastic('#d8d0d8', 0.35); R = random.Random(2)
    g.cb(b, 0, 0, 0, 1.0, 0.85, 0.9, 0.03); g.cb(b, 0, 1.75, 0, 1.0, 0.3, 0.9, 0.03)
    g.panel(art.lit('ch_marq', 2.0, z=1.0), 0, 1.9, 0.453, 0.9, 0.22, 0, ca.marquv(3))
    for sx in (-1, 1):
        for sz in (-1, 1): g.cb(b, sx * 0.47, 0.85, sz * 0.42, 0.05, 0.9, 0.05, 0)
    g.panel(art.lit('ch_flags', 0.8, z=1.0), 0, 1.3, -0.42, 0.9, 0.9)
    g.add(glass('#c0d0e0', 0.12), rbox(0.96, 0.9, 0.86, skip='yY'), T(0, 1.3, 0))
    for i in range(14): g.ball(Mat('plain', R.choice(['#f0a0c0', '#a0d0f0', '#f0e090', '#b0e0a0', '#f0f0f0']), 0.8, e=0.25), R.uniform(-0.35, 0.35), 0.93 + (i // 7) * 0.1, R.uniform(-0.3, 0.3), 0.1, 8)
    g.rod(chrome(), (0.1, 1.75, 0), (0.1, 1.5, 0), 0.01, 4); g.lathe(chrome(), 0.1, 1.38, 0, [(0.08, 0), (0.03, 0.12)], 6)
    g.cb(plastic('#c03070'), 0, 0.8, 0.5, 0.6, 0.08, 0.15, 0.02); g.panel(paint('#101010'), -0.25, 0.45, 0.453, 0.3, 0.3)
    g.alight((0, 1.3, 0.6), 0.8, 0.8, (0, 0, 1), '#ffb0e0', 1.5 * LK / 0.64, rng=7)

@piece()
def ch_pachi(g):
    """A bank of three pachinko machines with stools."""
    g.cb(plastic('#2a2a30', 0.4), 0, 0, -0.1, 1.8, 0.7, 0.5, 0.01); g.cb(plastic('#2a2a30', 0.4), 0, 0.7, -0.15, 1.8, 1.0, 0.4, 0.01)
    g.cb(plastic('#c0a040', 0.3), 0, 1.7, -0.1, 1.84, 0.3, 0.5, 0.01)
    for i in range(3):
        x = -0.6 + i * 0.6; g.panel(art.lit('ch_pachi', 1.8, ['#ffffff', '#a0ffd0', '#ffd0a0'][i], z=1.0), x, 1.2, 0.055, 0.54, 0.9)
        g.panel(art.lit('ch_marq', 2.0, z=1.0), x, 1.85, 0.153, 0.56, 0.16, 0, ca.marquv(4 + i))
        g.cyl(chrome(r=0.3), x, 0, 0.55, 0.03, 0.5, 6, caps=''); g.cyl(plastic('#a02040'), x, 0.5, 0.55, 0.17, 0.08, 12)
    g.alight((0, 1.2, 0.3), 1.6, 0.8, (0, 0, 1), '#ff80c0', 2.5 * LK / 1.28, rng=7)

def _bigcab(g, i, c):
    """Deluxe twin cabinet with a tall lit topper."""
    b = enamel(c); k = plastic('#141416', 0.4)
    prof = [(-0.45, 0), (0.3, 0), (0.3, 0.8), (0.5, 0.9), (0.5, 0.98), (0.2, 1.05), (0.0, 1.75), (0.3, 1.9), (0.3, 2.25), (-0.45, 2.25)]
    sideext(g, k, prof, 1.4)
    for sx in (-1, 1): sideext(g, b, prof, 0.05, sx * 0.72, bev=0.01); g.tube(lampglow(c, 3), [(sx * 0.75, y, z) for z, y in prof[1:-1]], 0.012, 4)
    slope(g, art.scr(f'game{i}', 2.0, z=1.0, x=0.3 * i), (0.18, 1.1), (0.02, 1.7), 1.2, 0.01)
    g.panel(art.lit('ch_marq', 2.2, z=1.0), 0, 2.07, 0.305, 1.3, 0.32, 0, ca.marquv(i))
    slope(g, art.M('cockpitp'), (0.49, 0.985), (0.22, 1.048), 1.3, uv=(0, 0, 0.6, 0.2))
    for x in (-0.4, 0.25): g.rod(chrome(), (x, 1.0, 0.36), (x, 1.1, 0.36), 0.01, 5); g.ball(plastic('#d01818', 0.2), x, 1.11, 0.36, 0.03, 8)
    g.alight((0, 1.4, 0.35), 1.1, 0.6, (0, 0.2, 1), ca.MARQ[i][1], 2.5 * LK / 0.66, rng=8)
family('ch_bigcab', _bigcab, 0, '#c02818'); family('ch_bigcab2', _bigcab, 1, '#2060c0')

@piece()
def ch_changer(g):
    g.cb(enamel('#b08a20'), 0, 0, 0, 0.6, 1.6, 0.45, 0.02); g.panel(art.lit('ch_wide', 1.5, z=1.0), 0, 1.42, 0.228, 0.54, 0.2, 0, ca.wideuv(2))
    g.panel(steel(), 0, 1.05, 0.228, 0.4, 0.4); g.panel(glow('#40ff80', 3), -0.1, 1.15, 0.232, 0.1, 0.03); g.panel(paint('#101010'), 0, 0.6, 0.228, 0.25, 0.15)


# ------------------------------------------------------------------ dome and port
@piece()
def ch_can(g):
    """Stage lamp on a yoke, aimed down."""
    k = iron('#202024'); g.cb(k, 0, 0, 0, 0.4, 0.04, 0.06, 0)
    for sx in (-1, 1): g.cb(k, sx * 0.2, -0.3, 0, 0.03, 0.3, 0.06, 0)
    g.cyl(k, 0, -0.55, 0, 0.16, 0.4, 10, r2=0.13, caps='t'); g.add(lampglow('#fff0e0', 8), disc(0.14, 10).flip(), T(0, -0.54, 0))

@piece()
def ch_barrier(g):
    """Concrete jersey barrier along x."""
    sideext(g, Mat('concrete', '#8a8884'), [(-0.3, 0), (0.3, 0), (0.3, 0.08), (0.12, 0.3), (0.08, 0.85), (-0.08, 0.85), (-0.12, 0.3), (-0.3, 0.08)], 2.4)
    for x in (-0.8, 0, 0.8): g.cb(paint('#b08a20', 0.7), x, 0.85, 0, 0.4, 0.01, 0.16, 0)

@piece()
def ch_spool(g):
    """Cable drum lying on its side."""
    w = Mat('rplanks', '#a08870')
    for x in (-0.55, 0.47): g.cyl(w, x, 0.9, 0, 0.9, 0.08, 18, axis='x')
    g.cyl(rubber('#2a2a2a'), -0.47, 0.9, 0, 0.6, 0.94, 16, axis='x', caps='')
    for i in range(8): g.torus(rubber('#303030'), -0.4 + i * 0.115, 0.9, 0, 0.6, 0.05, 14, 4, axis='x')

@piece()
def ch_bitt(g):
    """Mooring bitt."""
    k = iron('#2a2c2e'); g.cb(k, 0, 0, 0, 1.0, 0.08, 0.5, 0.02)
    for x in (-0.28, 0.28): g.lathe(k, x, 0.08, 0, [(0.18, 0), (0.14, 0.1), (0.13, 0.45), (0.2, 0.5), (0.2, 0.56), (0, 0.58)], 12)
    g.torus(Mat('hessian', '#a09070'), 0.28, 0.3, 0, 0.17, 0.04, 12, 5)

@piece()
def ch_fender(g):
    g.torus(rubber('#18181a'), 0, 0, 0, 0.45, 0.2, 16, 6, axis='z'); g.rod(iron(), (0, 0.5, 0), (0, 1.3, -0.1), 0.02, 4)
