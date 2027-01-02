"""Battle School, the command simulations, the mind game and the colony, modelled in Blender.
  blender -b --python station.py -- [station|craft|realm|wild|clutter ...] [preview]
Models stand on y=0 and face +z. Craft are centred on the origin and fly toward +z."""
import os, sys, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bl
import numpy as np
import geo, kit
from geo import hexc, norm
from kit import Model, export
from pack import args
from trees import broadleaf, crown, tuft, hangers, grow, along

kit.SCALE.update(hull=3.0, deck=2.0, padded=1.2, chitin=2.5, grid=4.0, grass=3.0)
kit.MICRO = True
REG = {}
def model(group):
    def deco(f): REG.setdefault(group, []).append(f); return f
    return deco

HULL, DARK, MID, LIGHT, STEEL = '#a4acb4', '#3a4048', '#6c747c', '#c8ccd0', '#9aa0a8'
CYAN, AMBER, RED, GREEN = '#3a90c0', '#c07020', '#b02818', '#30a060'
SCR = [(0, .5, .5, 1), (.5, .5, 1, 1), (0, 0, .5, .5), (.5, 0, 1, .5)]


def screen(m, c, w, h, i=0, rot=(0, 0, 0), frame=True):
    with m(c, rot):
        if frame: m.box((0, 0, -0.02), (w + 0.06, h + 0.06, 0.04), 'gloss', '#22262c', 0.008)
        m.quad((0, 0, 0.003), w, h, 'screen', uv=SCR[i % 4])


def ring(m, c, r, t, mat='steel', col=STEEL, n=24, seg=6, rot=(0, 0, 0)):
    a = np.linspace(0, 2 * np.pi, n, endpoint=False)
    g = geo.tube(np.stack([np.cos(a) * r, np.zeros(n), np.sin(a) * r], 1), t, seg, closed=True)
    m.raw(g, mat, col, c, rot)


def loft(m, secs, mat='hull', col=HULL, n=12, p=2.0, smooth=True, caps=True, at=(0, 0, 0), rot=(0, 0, 0), cols=None):
    """A hull through cross-sections (z, half width, half height, y). p>2 squares it off."""
    a = np.linspace(0, 2 * np.pi, n + 1); ca, sa = np.cos(a), np.sin(a)
    ex = np.sign(ca) * np.abs(ca) ** (2 / p); ey = np.sign(sa) * np.abs(sa) ** (2 / p)
    P = np.array([[[w * e, y + h * f, z] for e, f in zip(ex, ey)] for z, w, h, y in secs])
    v, t, u = geo.grid(P)
    t = geo.outward(v, t, P.reshape(-1, 3).mean(0))
    m.raw((v, t, u), mat, col, at, rot, smooth=smooth, cols=cols(v) if cols else None)
    if caps:
        for i, s in ((0, -1), (-1, 1)):
            z, w, h, y = secs[i]
            if w < 1e-3: continue
            cv = np.concatenate([[[0, y, z]], P[i, :-1]]); k = np.arange(n); ct = np.stack([np.zeros(n, int), 1 + k, 1 + (k + 1) % n], 1)
            fn = np.cross(cv[1] - cv[0], cv[2] - cv[0])
            if fn[2] * s < 0: ct = ct[:, ::-1]
            m.raw((cv, ct, np.zeros((n + 1, 2))), mat, col, at, rot, smooth=False)


def wing(m, pts, t, mat='hull', col=HULL, at=(0, 0, 0), rot=(0, 0, 0), bev=0.0):
    """A flat plate outlined in (x, z), thickness along y."""
    m.prism([(x, -z) for x, z in pts], t, mat, col, at, (rot[0] - 90, rot[1], rot[2]), bev)


def fin(m, pts, t, mat='hull', col=HULL, at=(0, 0, 0), bev=0.0):
    """A vertical plate outlined in (z, y)."""
    m.prism([(-z, y) for z, y in pts], t, mat, col, at, (0, 90, 0), bev)


def rock(m, rad, seed, mat='cragrock', col='#a0a0a0', seg=16, ground=False, rough=0.25):
    r = np.random.default_rng(seed)
    v, t, u = geo.ellipsoid((0, 0, 0), (1, 1, 1), seg + 6, seg * 2 // 3 + 4)
    d = 1 + rough * geo.noise3(v * 1.1, seed) + 0.1 * geo.noise3(v * 3, seed + 1) + 0.04 * geo.noise3(v * 8, seed + 2)
    v = v * d[:, None]
    for _ in range(6):
        n = norm(r.normal(size=3)); k = r.uniform(0.65, 0.9); o = v @ n - k; v = v - np.maximum(o, 0)[:, None] * n * 0.8
    for _ in range(5):  # craters
        n = norm(r.normal(size=3)); s = r.uniform(0.2, 0.4); dd = np.linalg.norm(norm(v) - n, axis=1) / s
        v = v * (1 - 0.12 * np.exp(-dd ** 2 * 2) + 0.04 * np.exp(-((dd - 1) ** 2) * 8))[:, None]
    v = v * rad
    if ground: v[:, 1] = np.maximum(v[:, 1], -rad[1] * 0.3) + rad[1] * 0.25
    g = np.clip(0.8 + 0.2 * (v[:, 1] / rad[1]) + 0.2 * geo.noise3(v / max(rad) * 4, seed), 0.5, 1.1)
    m.raw((v, t, u), mat, uvs=0.6, cols=np.clip(hexc(col) * g[:, None], 0, 1))


def legs4(m, w, d, h, t=0.04, col=STEEL, mat='steel', inset=0.05):
    for sx in (-1, 1):
        for sz in (-1, 1): m.box((sx * (w / 2 - inset), h / 2, sz * (d / 2 - inset)), (t, h, t), mat, col)


def seams(m, c, w, h, nx, ny, rot=(0, 0, 0), col='#14161a', t=0.012):
    """Recessed joints dividing a face (facing +z) into nx by ny panels."""
    with m(c, rot):
        for i in range(1, nx): m.box((-w / 2 + w * i / nx, 0, 0), (t, h, t), 'plain', col)
        for j in range(1, ny): m.box((0, -h / 2 + h * j / ny, 0), (w, t, t), 'plain', col)


def antenna(m, at, L, r=0.03):
    x, y, z = at; m.tube([at, (x, y + L, z)], [r, r * 0.3], 'steel', STEEL, 4, caps=False)
    m.tube([(x - L * .15, y + L * .6, z), (x + L * .15, y + L * .6, z)], r * 0.5, 'steel', STEEL, 3, caps=False)
    m.ball((x, y + L, z), r * 1.5, 'glow', RED, 4)


def greebles(m, r, n, x, y, z, s, mat='hull', cols=(MID, DARK, HULL)):
    for _ in range(n):
        c = (r.uniform(*x), r.uniform(*y), r.uniform(*z)); k = r.uniform(*s)
        m.box(c, (k * r.uniform(.6, 1.6), k * r.uniform(.4, 1), k * r.uniform(.8, 2.4)), mat, cols[r.integers(len(cols))])


# ================================================================== Battle School
@model('station')
def bunk(m):
    """Two stacked bunks along x, open toward +z, with lockers at one end."""
    m.box((0, 1.1, -0.45), (2.1, 2.2, 0.06), 'hull', MID)
    for s in (-1, 1): m.box((s * 1.03, 1.1, 0), (0.06, 2.2, 0.95), 'hull', HULL, 0.01)
    m.box((0, 2.2, 0), (2.12, 0.06, 0.95), 'hull', HULL, 0.01)
    for i, y in enumerate((0.32, 1.3)):
        m.box((0, y, 0), (2.0, 0.08, 0.88), 'metal', MID, 0.01)
        m.box((0, y + 0.1, 0), (1.94, 0.13, 0.82), 'linen', '#c8c8c0', 0.04, seg=2)
        m.box((0.3, y + 0.12, 0), (1.36, 0.14, 0.85), 'linen', '#5c6a78' if i else '#6a6458', 0.04, seg=2)
        m.box((-0.72, y + 0.21, 0), (0.36, 0.1, 0.55), 'linen', '#d8d8d0', 0.04, seg=2)
        m.box((0, y + 0.82, -0.38), (1.2, 0.03, 0.05), 'glow', '#806040')
        m.box((0.1, y + 0.5, -0.41), (0.5, 0.25, 0.03), 'hull', DARK)
    m.box((0, 0.14, 0), (2.0, 0.28, 0.86), 'hull', DARK); seams(m, (0, 0.14, 0.43), 2.0, 0.26, 3, 1)
    for x in (-0.66, 0, 0.66): m.box((x, 0.2, 0.44), (0.2, 0.025, 0.02), 'steel', STEEL)
    for s in (-1, 1): seams(m, (s * 1.06, 1.1, 0), 0.9, 2.1, 1, 3, (0, 90 * s, 0))
    m.box((-0.3, 2.3, -0.1), (0.7, 0.14, 0.5), 'linen', '#5a6470', 0.04, seg=2); m.box((0.5, 2.33, 0), (0.4, 0.2, 0.4), 'gloss', '#4e5a50', 0.02, rot=(0, 10, 0))
    for s in (-1, 1): m.tube([(0.75 + s * 0.18, 0.3, 0.47), (0.75 + s * 0.18, 1.5, 0.47)], 0.018, 'steel', STEEL, 6)
    for k in range(4): m.tube([(0.57, 0.5 + k * 0.28, 0.47), (0.93, 0.5 + k * 0.28, 0.47)], 0.015, 'steel', STEEL, 6)
    m.box((0, 1.42, 0.45), (1.0, 0.04, 0.03), 'steel', STEEL)


@model('station')
def locker(m):
    for i in range(3):
        x = (i - 1) * 0.5
        m.box((x, 1.0, 0), (0.49, 2.0, 0.5), 'hull', HULL, 0.01)
        m.box((x, 1.05, 0.255), (0.4, 1.7, 0.02), 'metal', '#8a929a', 0.006)
        m.box((x + 0.12, 1.2, 0.27), (0.09, 0.11, 0.01), 'glow', '#2a6a90')
        for k in range(4): m.box((x, 1.65 + k * 0.05, 0.268), (0.24, 0.02, 0.01), 'plain', '#202428')
        m.box((x, 0.4, 0.268), (0.3, 0.06, 0.01), 'plain', '#c8a040'); m.box((x - 0.14, 1.05, 0.28), (0.025, 0.2, 0.03), 'steel', STEEL)
        seams(m, (x, 1.05, 0.266), 0.4, 1.7, 1, 3, t=0.008)
    m.box((0, 2.04, 0), (1.54, 0.08, 0.54), 'hull', MID, 0.01); m.tube([(-0.7, 2.12, -0.15), (0.7, 2.12, -0.15)], 0.03, 'steel', STEEL, 6)


@model('station')
def messtable(m):
    m.box((0, 0.72, 0), (3.0, 0.05, 0.9), 'smooth', '#c8ccd0', 0.015)
    for x in (-1.1, 1.1):
        m.box((x, 0.36, 0), (0.08, 0.7, 0.5), 'steel', MID, 0.01); m.box((x, 0.38, 0), (0.06, 0.05, 1.7), 'steel', MID)
    for s in (-1, 1): m.box((0, 0.43, s * 0.72), (2.9, 0.05, 0.32), 'gloss', '#4a5a6a', 0.015)
    r = np.random.default_rng(2)
    for i in range(5):
        x = -1.1 + i * 0.55; z = 0.24 * (1 if i % 2 else -1)
        m.box((x, 0.755, z), (0.38, 0.02, 0.28), 'gloss', '#8a7a60', 0.005, rot=(0, r.uniform(-8, 8), 0))
        m.ball((x - 0.08, 0.78, z), (0.07, 0.03, 0.06), 'plain', ['#c8a060', '#a05a30', '#7a9a50'][i % 3], 8)
        m.cyl((x + 0.1, 0.76, z), 0.035, 0.1, 'gloss', '#d8d8d0', 8)


@model('station')
def holotable(m):
    """Game room table. The hologram above it is drawn by the game."""
    m.lathe([(0, 0), (0.7, 0), (0.7, 0.08), (0.4, 0.2), (0.35, 0.6), (0.95, 0.78), (1.0, 0.82), (1.0, 0.9), (0.9, 0.92), (0.85, 0.88), (0, 0.88)], (0, 0, 0), 'hull', DARK, 32)
    m.cyl((0, 0.88, 0), 0.8, 0.01, 'glow', '#0c2a40', 32); m.cyl((0, 0.84, 0), 1.01, 0.03, 'glow', CYAN, 32, caps=False)
    for i in range(4):
        with m((0, 0, 0), (0, i * 90 + 45, 0)):
            m.box((0, 0.86, 1.08), (0.5, 0.08, 0.22), 'gloss', '#2a2e34', 0.02)
            m.cyl((0.1, 0.9, 1.1), 0.015, 0.12, 'steel', STEEL, 6); m.ball((0.1, 1.03, 1.1), 0.035, 'gloss', '#c03020', 8)
            for k in range(3): m.cyl((-0.15 + k * 0.07, 0.9, 1.1), 0.022, 0.02, 'glow', [AMBER, CYAN, GREEN][k], 8)


@model('station')
def cabinet2(m):
    """An upright game cabinet."""
    fin(m, [(-0.4, 0), (0.3, 0), (0.3, 0.8), (0.5, 0.9), (0.5, 1.0), (0.2, 1.05), (0.0, 1.6), (0.3, 1.75), (0.3, 2.0), (-0.4, 2.0)], 0.8, 'gloss', '#2c3444', bev=0.02)
    screen(m, (0, 1.33, 0.105), 0.66, 0.52, 0, (-20, 0, 0), False)
    m.box((0, 1.88, 0.305), (0.7, 0.16, 0.01), 'glow', '#a04080')
    for s in (-1, 1): m.box((s * 0.405, 1.0, -0.05), (0.01, 1.6, 0.06), 'glow', CYAN)
    m.cyl((-0.15, 1.0, 0.38), 0.015, 0.1, 'steel', STEEL, 6); m.ball((-0.15, 1.11, 0.38), 0.03, 'gloss', '#c03020', 8)
    for k in range(3): m.cyl((0.05 + k * 0.08, 1.0, 0.38), 0.025, 0.02, 'glow', [AMBER, GREEN, CYAN][k], 8)


@model('station')
def hatch(m):
    """A pressure door set in the wall at z=0."""
    o = [(-0.75, 0), (0.75, 0), (0.75, 1.9), (0.45, 2.25), (-0.45, 2.25), (-0.75, 1.9)]
    m.prism([(x * 1.25, y * 1.1) for x, y in o], 0.16, 'hull', MID, (0, 0, 0.08), bev=0.02)
    m.prism(o, 0.06, 'metal', '#8c949c', (0, 0, 0.15), bev=0.01)
    m.box((0, 1.12, 0.185), (0.02, 2.2, 0.01), 'plain', '#15181c')
    for s in (-1, 1):
        seams(m, (s * 0.37, 1.0, 0.18), 0.7, 1.6, 1, 4)
        for k in range(5): m.cyl((s * 0.85, 0.3 + k * 0.38, 0.16), 0.025, 0.02, 'steel', STEEL, 6, rot=(90, 0, 0))
        m.box((s * 0.36, 1.5, 0.185), (0.3, 0.5, 0.01), 'glass', '#1c2834')
        m.box((s * 0.36, 0.5, 0.185), (0.5, 0.1, 0.01), 'plain', '#c89a30')
        m.box((s * 0.85, 1.0, 0.17), (0.04, 1.4, 0.02), 'glow', CYAN)
    m.box((0, 2.36, 0.17), (0.6, 0.06, 0.02), 'glow', GREEN)
    m.tube([(-1.2, 0, 0.06), (-1.2, 2.3, 0.06), (-0.8, 2.65, 0.06), (0.8, 2.65, 0.06), (1.2, 2.3, 0.06), (1.2, 1.4, 0.06)], 0.03, 'steel', MID, 6)
    m.box((1.15, 1.25, 0.04), (0.2, 0.3, 0.08), 'gloss', '#22262c', 0.01); screen(m, (1.15, 1.27, 0.082), 0.15, 0.2, 3, frame=False)


@model('station')
def frame3(m):
    """A structural rib spanning a 5 m corridor, 3.2 m high."""
    for s in (-1, 1):
        m.prism([(s * 2.5, 0), (s * 2.2, 0), (s * 2.2, 2.3), (s * 1.5, 3.0), (0, 3.0), (0, 3.25), (s * 2.5, 3.25)][::s], 0.3, 'hull', MID, bev=0.02)
        m.box((s * 2.19, 1.2, 0), (0.03, 1.2, 0.08), 'glow', '#50708a')
        m.box((s * 2.2, 0.2, 0), (0.12, 0.4, 0.4), 'metal', DARK, 0.01)
        for k in range(4): m.box((s * 2.35, 0.6 + k * 0.5, 0), (0.34, 0.05, 0.36), 'metal', DARK)
        m.tube([(s * 2.1, 2.95, -0.3), (s * 1.2, 2.9, -0.3)], 0.04, 'steel', STEEL, 6)
    m.box((0, 2.98, 0), (1.6, 0.04, 0.12), 'glow', '#8098a8')


@model('station')
def pipes(m):
    """A 4 m run of conduit along x, against a wall at z=0."""
    for i, (y, r, c) in enumerate(((0, 0.07, STEEL), (0.18, 0.05, '#a08060'), (0.32, 0.04, '#607888'), (-0.16, 0.03, '#808890'))):
        m.tube([(-2, y, 0.12), (2, y, 0.12)], r, 'steel', c, 8, caps=False)
        for x in (-1, 1): m.tube([(x - 0.04, y, 0.12), (x + 0.04, y, 0.12)], r * 1.3, 'steel', MID, 8)
    for x in (-1.6, 0, 1.6): m.box((x, 0.08, 0.08), (0.06, 0.62, 0.16), 'metal', DARK)
    m.bake = dict(ground=False)


@model('station')
def seatpod(m):
    """Shuttle acceleration couch."""
    m.box((0, 0.15, 0), (0.4, 0.3, 0.4), 'metal', DARK, 0.02)
    m.box((0, 0.38, 0.02), (0.56, 0.12, 0.55), 'leather', '#8a9aa8', 0.04, seg=2)
    m.box((0, 0.85, -0.3), (0.56, 0.95, 0.12), 'leather', '#8a9aa8', 0.04, seg=2, rot=(-12, 0, 0))
    m.box((0, 0.85, -0.38), (0.62, 1.05, 0.06), 'hull', HULL, 0.02, rot=(-12, 0, 0))
    m.box((0, 1.3, -0.36), (0.32, 0.22, 0.14), 'leather', '#a0a8b0', 0.05, seg=2, rot=(-12, 0, 0))
    for s in (-1, 1):
        m.box((s * 0.31, 0.55, 0), (0.07, 0.08, 0.45), 'hull', HULL, 0.02); m.box((s * 0.31, 0.45, -0.1), (0.05, 0.2, 0.1), 'metal', MID)
        m.box((s * 0.14, 0.95, -0.255), (0.06, 0.7, 0.015), 'plain', '#c08030', rot=(-12, 0, 0))


@model('station')
def chair2(m):
    m.cyl((0, 0, 0), 0.22, 0.03, 'steel', MID, 16); m.cyl((0, 0.03, 0), 0.035, 0.38, 'steel', STEEL, 8)
    m.box((0, 0.43, 0), (0.46, 0.07, 0.46), 'gloss', '#4a5664', 0.025, seg=2)
    m.box((0, 0.72, -0.23), (0.44, 0.42, 0.05), 'gloss', '#4a5664', 0.02, seg=2, rot=(-8, 0, 0))
    m.box((0, 0.52, -0.25), (0.08, 0.2, 0.03), 'steel', STEEL)


@model('station')
def deskpad(m):
    """A student's desk: a thin glowing slate."""
    m.box((0, 0.008, 0), (0.34, 0.016, 0.24), 'gloss', '#2a2e34', 0.004); screen(m, (0, 0.018, 0), 0.31, 0.21, 3, (-90, 0, 0), False)


@model('station')
def classdesk(m):
    m.box((0, 0.66, -0.15), (0.7, 0.04, 0.5), 'gloss', '#d8d4c8', 0.015)
    for s in (-1, 1): m.box((s * 0.3, 0.33, -0.15), (0.04, 0.64, 0.06), 'steel', STEEL); m.box((s * 0.3, 0.02, 0.1), (0.05, 0.04, 0.7), 'steel', STEEL)
    screen(m, (0, 0.682, -0.15), 0.44, 0.3, 2, (-90, 0, 0), False)
    m.box((0, 0.41, 0.38), (0.38, 0.04, 0.36), 'gloss', '#5a7a9a', 0.012); m.box((0, 0.66, 0.56), (0.36, 0.26, 0.03), 'gloss', '#5a7a9a', 0.01, rot=(8, 0, 0))
    for s in (-1, 1): m.box((s * 0.15, 0.2, 0.38), (0.03, 0.4, 0.03), 'steel', STEEL)
    m.box((0, 0.5, 0.56), (0.05, 0.2, 0.02), 'steel', STEEL)


@model('station')
def examchair(m):
    m.cyl((0, 0, 0), 0.35, 0.06, 'steel', STEEL, 20); m.cyl((0, 0.06, 0), 0.1, 0.36, 'steel', STEEL, 12)
    m.box((0, 0.46, 0), (0.56, 0.12, 0.56), 'gloss', '#6a9aa0', 0.04, seg=2)
    m.box((0, 0.85, -0.3), (0.54, 0.75, 0.1), 'gloss', '#6a9aa0', 0.04, seg=2, rot=(-10, 0, 0))
    m.box((0, 1.3, -0.38), (0.26, 0.2, 0.1), 'gloss', '#6a9aa0', 0.04, seg=2)
    for s in (-1, 1): m.box((s * 0.33, 0.66, 0), (0.07, 0.05, 0.4), 'gloss', '#d8dcdc', 0.02); m.box((s * 0.31, 0.56, -0.1), (0.03, 0.2, 0.05), 'steel', STEEL)


@model('station')
def medrig(m):
    """The arm that removes a monitor."""
    m.box((0, 0.05, 0), (0.6, 0.1, 0.6), 'gloss', '#d0d4d8', 0.02); m.cyl((0, 0.1, 0), 0.06, 1.7, 'steel', STEEL, 10)
    m.box((0, 1.2, 0.1), (0.5, 0.6, 0.2), 'gloss', '#e0e4e8', 0.03); screen(m, (0, 1.25, 0.202), 0.4, 0.36, 1, frame=False)
    m.tube([(0, 1.8, 0), (0, 2.0, 0.4), (0, 1.8, 0.9), (0, 1.5, 1.0)], 0.035, 'gloss', '#e0e4e8', 8, n=10)
    m.lathe([(0, 0), (0.12, 0), (0.14, 0.06), (0.05, 0.14), (0, 0.14)], (0, 1.38, 1.0), 'gloss', '#e0e4e8', 16); m.cyl((0, 1.375, 1.0), 0.09, 0.01, 'glow', CYAN, 16)


@model('station')
def medcab(m):
    m.box((0, 0.45, 0), (1.8, 0.9, 0.6), 'gloss', '#dfe3e6', 0.015); seams(m, (0, 0.48, 0.3), 1.8, 0.8, 3, 1, col='#60666c'); seams(m, (0, 1.85, 0.06), 1.8, 0.66, 3, 1, col='#60666c'); m.box((0, 0.92, 0.02), (1.86, 0.04, 0.66), 'smooth', '#8090a0', 0.01)
    for i in range(3): m.box(((i - 1) * 0.6, 0.48, 0.305), (0.54, 0.7, 0.01), 'gloss', '#cfd5da'); m.box(((i - 1) * 0.6, 0.75, 0.32), (0.2, 0.02, 0.02), 'steel', STEEL)
    m.box((0, 1.85, -0.12), (1.8, 0.7, 0.36), 'gloss', '#dfe3e6', 0.015)
    for i in range(3): m.box(((i - 1) * 0.6, 1.85, 0.065), (0.5, 0.56, 0.01), 'glass', '#506878')
    for i in range(4): m.cyl((-0.6 + i * 0.12, 0.94, -0.1), 0.04, 0.14 + (i % 2) * 0.05, 'gloss', ['#e8e8e8', '#80a0c0'][i % 2], 8)
    m.box((0.5, 1.05, -0.05), (0.4, 0.22, 0.3), 'gloss', '#b8c0c8', 0.02); screen(m, (0.5, 1.06, 0.102), 0.3, 0.15, 1, frame=False)


@model('station')
def brieftable(m):
    """Briefing table with a projected star chart."""
    m.box((0, 0.4, 0), (1.6, 0.8, 0.7), 'hull', DARK, 0.03, taper=(1.3, 1.3))
    m.box((0, 0.86, 0), (3.2, 0.12, 1.5), 'hull', MID, 0.04, seg=2)
    screen(m, (0, 0.922, 0), 2.6, 1.1, 2, (-90, 0, 0), False)
    for s in (-1, 1): m.box((0, 0.86, s * 0.755), (3.0, 0.03, 0.01), 'glow', CYAN)


@model('station')
def wallscreen(m):
    m.box((0, 0, 0.05), (3.2, 1.8, 0.1), 'hull', DARK, 0.02)
    screen(m, (-0.75, 0, 0.103), 1.45, 1.6, 2, frame=False); screen(m, (0.75, 0.41, 0.103), 1.45, 0.78, 1, frame=False); screen(m, (0.75, -0.41, 0.103), 1.45, 0.78, 0, frame=False)
    m.bake = dict(ground=False)


@model('station')
def terminal(m):
    m.box((0, 0.45, 0), (1.2, 0.9, 0.6), 'hull', MID, 0.02, taper=(1, 1.1)); seams(m, (0, 0.45, 0.318), 1.1, 0.8, 2, 2, (2, 0, 0))
    m.prism([(-0.35, 0), (0.35, 0), (0.35, 0.2), (-0.35, 0.06)], 1.3, 'hull', HULL, (0, 0.9, 0), (0, 90, 0))
    screen(m, (0, 1.035, 0.02), 1.1, 0.55, 1, (-79, 0, 0), False)
    m.box((0, 1.2, -0.28), (0.1, 0.4, 0.08), 'metal', DARK)
    screen(m, (0, 1.6, -0.25), 1.2, 0.65, 0, (-8, 0, 0))


@model('station')
def cmdchair(m):
    """The commander's seat in the simulator."""
    m.lathe([(0, 0), (0.5, 0), (0.5, 0.06), (0.2, 0.15), (0.12, 0.35), (0, 0.35)], (0, 0, 0), 'steel', MID, 20)
    m.box((0, 0.42, 0), (0.6, 0.12, 0.6), 'leather', '#7a8090', 0.04, seg=2)
    m.box((0, 0.95, -0.33), (0.62, 1.1, 0.12), 'leather', '#7a8090', 0.05, seg=2, rot=(-10, 0, 0))
    m.box((0, 0.95, -0.42), (0.7, 1.2, 0.08), 'hull', DARK, 0.03, rot=(-10, 0, 0))
    for s in (-1, 1):
        m.box((s * 0.38, 0.62, 0.05), (0.14, 0.08, 0.6), 'hull', DARK, 0.02); m.box((s * 0.36, 0.5, -0.1), (0.06, 0.2, 0.2), 'metal', DARK)
        screen(m, (s * 0.38, 0.663, 0.15), 0.1, 0.25, 3, (-90, 0, 0), False)
        m.box((s * 0.36, 1.0, -0.4), (0.02, 0.9, 0.03), 'glow', CYAN, rot=(-10, 0, 0))


@model('station')
def cmddesk(m):
    m.box((0, 0.76, 0), (1.8, 0.06, 0.85), 'hull', MID, 0.02)
    for s in (-1, 1): m.box((s * 0.7, 0.37, 0), (0.36, 0.74, 0.75), 'hull', DARK, 0.02)
    for s in (-1, 1): seams(m, (s * 0.7, 0.37, -0.377), 0.34, 0.7, 1, 3, (0, 180, 0))
    m.box((0, 0.5, 0.38), (1.1, 0.45, 0.04), 'hull', DARK); m.box((0, 0.6, 0.405), (0.9, 0.03, 0.01), 'glow', AMBER)
    screen(m, (-0.3, 0.792, -0.1), 0.6, 0.4, 3, (-90, 0, 0), False)
    with m((0.5, 0.79, 0.15), (0, 200, 0)): m.box((0, 0.1, 0), (0.06, 0.2, 0.06), 'steel', STEEL); screen(m, (0, 0.35, 0), 0.6, 0.36, 0)


@model('station')
def cot(m):
    m.box((0, 0.2, 0), (1.0, 0.4, 2.0), 'hull', MID, 0.02)
    for s in (-1, 1): seams(m, (s * 0.5, 0.2, 0), 1.9, 0.36, 3, 1, (0, 90 * s, 0))
    m.box((0, 0.47, 0), (0.94, 0.14, 1.94), 'linen', '#c0c0b8', 0.04, seg=2)
    m.box((0, 0.49, 0.3), (0.97, 0.15, 1.36), 'linen', '#6a6e78', 0.04, seg=2)
    m.box((0, 0.59, -0.72), (0.6, 0.1, 0.36), 'linen', '#d8d8d0', 0.04, seg=2)
    m.box((0, 0.6, -1.02), (1.04, 1.2, 0.06), 'hull', HULL, 0.01); m.box((0, 1.05, -0.98), (0.6, 0.03, 0.03), 'glow', '#806040')


@model('station')
def cargo(m):
    m.box((0, 0.5, 0), (1.2, 1.0, 1.0), 'hull', '#8a8a70', 0.04)
    for s in (-1, 1): m.box((s * 0.4, 0.5, 0), (0.1, 1.04, 1.04), 'metal', DARK, 0.01)
    for sx in (-1, 1):
        for sy in (0.06, 0.94):
            for sz in (-1, 1): m.box((sx * 0.56, sy, sz * 0.46), (0.14, 0.14, 0.14), 'metal', DARK, 0.02)
    seams(m, (0, 0.5, 0.5), 1.1, 0.9, 1, 3); seams(m, (0.6, 0.5, 0), 0.9, 0.9, 2, 2, (0, 90, 0)); seams(m, (-0.6, 0.5, 0), 0.9, 0.9, 2, 2, (0, -90, 0))
    m.box((0, 0.6, 0.508), (0.4, 0.2, 0.01), 'plain', '#c8a040'); m.box((0, 0.3, 0.505), (0.2, 0.04, 0.01), 'glow', GREEN)


@model('station')
def rack(m):
    m.box((0, 1.1, 0), (0.9, 2.2, 0.8), 'hull', DARK, 0.02)
    r = np.random.default_rng(5)
    for k in range(3): m.tube([(-0.25 + k * 0.25, 2.2, -0.2), (-0.25 + k * 0.25, 2.4, -0.25), (-0.2 + k * 0.25, 2.5, -0.5)], 0.03, 'gloss', '#1c1e22', 5, n=6)
    for i in range(10):
        y = 0.25 + i * 0.19; m.box((0, y, 0.405), (0.76, 0.15, 0.02), 'metal', '#50565e')
        for k in range(r.integers(2, 6)): m.box((-0.3 + k * 0.07, y, 0.418), (0.03, 0.03, 0.01), 'glow', [GREEN, CYAN, AMBER][r.integers(3)])


@model('station')
def banner(m):
    """An army's hanging colours; tinted per army."""
    m.tube([(-0.6, 0, 0.05), (0.6, 0, 0.05)], 0.025, 'steel', '#c8a850', 6)
    m.drape((0, -0.9, 0.06), 1.0, 1.8, 'linen', '#ffffff', 5, 0.02)
    m.prism([(0, 0.3), (0.22, 0), (0, -0.3), (-0.22, 0)], 0.01, 'glow', '#806040', (0, -0.7, 0.1))
    m.bake = dict(ground=False)


@model('station')
def weightbench(m):
    m.box((0, 0.45, 0), (0.34, 0.08, 1.3), 'leather', '#6a6a70', 0.03, seg=2)
    for z in (-0.5, 0.5): m.box((0, 0.22, z), (0.06, 0.42, 0.06), 'steel', DARK); m.box((0, 0.03, z), (0.5, 0.06, 0.08), 'steel', DARK)
    for s in (-1, 1): m.box((s * 0.5, 0.55, -0.5), (0.06, 1.1, 0.06), 'steel', DARK)
    m.box((0, 0.03, -0.5), (1.1, 0.06, 0.08), 'steel', DARK)
    m.tube([(-0.9, 1.12, -0.45), (0.9, 1.12, -0.45)], 0.018, 'steel', '#c0c0c0', 8)
    for s in (-1, 1):
        for k in range(2): m.cyl((s * (0.68 + k * 0.06), 1.12, -0.45), 0.2 - k * 0.05, 0.05, 'gloss', '#26282c', 16, rot=(0, 0, -90 * s))


@model('station')
def dumbrack(m):
    for s in (-1, 1): m.box((s * 0.9, 0.4, 0), (0.06, 0.8, 0.5), 'steel', DARK, taper=(1, 0.5))
    for j, (y, z) in enumerate(((0.45, 0.1), (0.78, -0.08))):
        m.box((0, y, z), (1.8, 0.04, 0.3), 'steel', MID)
        for i in range(6):
            x = -0.7 + i * 0.28; r = 0.05 + i * 0.008
            m.tube([(x, y + 0.02 + r, z - 0.1), (x, y + 0.02 + r, z + 0.1)], 0.015, 'steel', STEEL, 6)
            for s in (-1, 1): m.cyl((x, y + 0.02 + r, z + s * 0.1 - 0.03), r, 0.06, 'gloss', '#26282c', 6, rot=(90, 0, 0))


@model('station')
def punchbag(m):
    m.lathe([(0, 0), (0.16, 0.02), (0.19, 0.1), (0.19, 1.0), (0.16, 1.08), (0, 1.1)], (0, 0.6, 0), 'leather', '#c06050', 16)
    for i in range(4): a = i * 1.57; m.tube([(math.cos(a) * 0.15, 1.66, math.sin(a) * 0.15), (0, 2.1, 0)], 0.01, 'steel', STEEL, 4)
    m.tube([(0, 2.1, 0), (0, 4.5, 0)], 0.012, 'steel', STEEL, 4)


@model('station')
def rope(m):
    m.tube([(0, 4.5, 0), (0.03, 3, 0), (-0.02, 1.5, 0.02), (0, 0.4, 0)], 0.025, 'linen', '#c0a880', 6, n=10); m.ball((0, 0.4, 0), 0.05, 'linen', '#c0a880', 8)


@model('station')
def pullbar(m):
    for s in (-1, 1): m.box((s * 0.8, 1.2, 0), (0.08, 2.4, 0.08), 'steel', DARK); m.box((s * 0.8, 0.04, 0), (0.1, 0.08, 1.0), 'steel', DARK)
    m.tube([(-0.8, 2.3, 0), (0.8, 2.3, 0)], 0.02, 'steel', '#c0c0c0', 8)
    for y in (0.6, 1.0, 1.4): m.tube([(-0.8, y, -0.02), (0.8, y, -0.02)], 0.015, 'steel', STEEL, 6)


@model('station')
def counter2(m):
    """Mess serving line."""
    m.box((0, 0.45, 0), (4, 0.9, 0.8), 'steel', '#a0a6ac', 0.02); seams(m, (0, 0.42, 0.4), 4, 0.8, 6, 1); m.box((0, 0.85, 0.55), (4, 0.04, 0.3), 'steel', STEEL)
    for i in range(6):
        m.box((-1.6 + i * 0.64, 0.91, 0), (0.55, 0.03, 0.5), 'steel', '#70767c'); m.box((-1.6 + i * 0.64, 0.93, 0), (0.48, 0.03, 0.42), 'plain', ['#c8a060', '#7a9a50', '#a05a30', '#d8d0b0'][i % 4])
    for s in (-1, 1): m.box((s * 1.95, 1.15, 0.3), (0.04, 0.5, 0.04), 'steel', STEEL)
    m.box((0, 1.4, 0.2), (4, 0.03, 0.4), 'glass', '#607080'); m.box((0, 1.38, 0.1), (3.8, 0.02, 0.05), 'glow', '#a08050')


@model('station')
def computer(m):
    """The family desk terminal."""
    m.box((0, 0.72, 0), (1.5, 0.05, 0.75), 'wood', '#b08a60', 0.01); legs4(m, 1.5, 0.75, 0.7, 0.05, '#8a6848', 'wood')
    m.box((0.5, 0.5, 0), (0.4, 0.4, 0.65), 'wood', '#a07a50', 0.01)
    m.box((0, 0.76, 0.12), (0.5, 0.025, 0.2), 'gloss', '#30343a', 0.008)
    m.box((0, 0.85, -0.2), (0.08, 0.22, 0.06), 'gloss', '#30343a'); m.box((0, 0.755, -0.2), (0.3, 0.02, 0.2), 'gloss', '#30343a')
    screen(m, (0, 1.12, -0.17), 0.8, 0.46, 3); screen(m, (-0.58, 1.05, -0.08), 0.36, 0.4, 2, (0, 25, 0))
    m.cyl((0.55, 0.745, 0.15), 0.04, 0.1, 'gloss', '#a04030', 10)
    for i in range(3): m.box((-0.5, 0.765 + i * 0.04, 0.2), (0.24, 0.04, 0.18), 'plain', ['#7a3a30', '#3a5a7a', '#c8b890'][i], rot=(0, i * 9, 0))


@model('station')
def mask(m):
    """A child's toy Formic mask."""
    m.ball((0, 0.15, 0), (0.12, 0.15, 0.1), 'gloss', '#4a6a3a', 14)
    for s in (-1, 1):
        m.ball((s * 0.06, 0.18, 0.08), (0.045, 0.06, 0.03), 'gloss', '#101010', 10, rot=(0, 0, s * 20))
        m.tube([(s * 0.05, 0.27, 0), (s * 0.1, 0.38, 0.03), (s * 0.16, 0.4, 0.08)], 0.008, 'gloss', '#2a3a20', 5, n=6)
        m.tube([(s * 0.04, 0.05, 0.07), (s * 0.05, 0.0, 0.12), (s * 0.01, -0.02, 0.14)], [0.015, 0.012, 0.003], 'gloss', '#2a3a20', 5)


@model('station')
def toyrocket(m):
    m.lathe([(0, 0.05), (0.06, 0.05), (0.07, 0.2), (0.06, 0.35), (0.03, 0.45), (0, 0.5)], (0, 0, 0), 'gloss', '#e0e0d8', 12)
    m.lathe([(0.062, 0.35), (0.032, 0.45), (0, 0.505)], (0, 0, 0), 'gloss', '#c03020', 12)
    for i in range(3):
        with m((0, 0, 0), (0, i * 120, 0)): fin(m, [(0.05, 0.2), (0.14, 0.0), (0.05, 0.06)], 0.01, 'gloss', '#c03020')


@model('station')
def star(m):
    """A Battle Room star: a 2 m block, scaled in the game."""
    m.box((0, 0, 0), (1.9, 1.9, 1.9), 'hull', '#8a929c', 0.12, uvs=0.5)
    r = np.random.default_rng(31)
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (-1, 1): m.box((sx * 0.86, sy * 0.86, sz * 0.86), (0.26, 0.26, 0.26), 'metal', '#4a525c', 0.05)
    for ax in range(3):
        for a in (-1, 1):
            for b in (-1, 1):
                c = [0, 0, 0]; s = [0.05, 0.05, 0.05]; o = [i for i in range(3) if i != ax]
                c[o[0]] = a * 0.93; c[o[1]] = b * 0.93; s[ax] = 1.6
                m.box(c, s, 'glow', '#4a6a90')
    for k, rot in enumerate(((0, 0, 0), (0, 90, 0), (0, 180, 0), (0, 270, 0), (90, 0, 0), (-90, 0, 0))):
        with m((0, 0, 0), rot):
            m.box((0, 0, 0.96), (1.1, 1.1, 0.06), 'metal', '#5a626c', 0.02)
            m.box((0, 0, 0.995), (0.5, 0.5, 0.02), 'hull', '#a0a8b0')
            for s in (-1, 1):
                m.tube([(s * 0.68, -0.35, 0.95), (s * 0.68, -0.3, 1.04), (s * 0.68, 0.3, 1.04), (s * 0.68, 0.35, 0.95)], 0.025, 'steel', STEEL, 5)
                for j in range(3): m.box((r.uniform(-.5, .5), s * 0.7, 0.97), (r.uniform(.08, .25), 0.1, r.uniform(.04, .1)), 'hull', [MID, DARK, HULL][j])
            seams(m, (0, 0, 0.99), 1.08, 1.08, 2, 2, t=0.01)
    m.bake = dict(ground=False, rays=8)


@model('station')
def gate(m):
    """A Battle Room gate, 6 m across, facing +z."""
    for s in (-1, 1):
        m.box((s * 3.5, 0, 0.4), (1.0, 8, 0.8), 'hull', MID, 0.1); m.box((0, s * 3.5, 0.4), (6.2, 1.0, 0.8), 'hull', MID, 0.1)
        m.box((s * 3.0, 0, 0.6), (0.12, 6, 0.5), 'glow', '#ffffff'); m.box((0, s * 3.0, 0.6), (6, 0.12, 0.5), 'glow', '#ffffff')
        for t in (-1, 1): m.box((s * 2.7, t * 2.7, 0.85), (0.5, 0.5, 0.2), 'glow', '#ffffff', 0.05)
    m.box((0, 0, 0.05), (6, 6, 0.1), 'plain', '#05070a')
    for s in (-1, 1):
        for k in range(-2, 3):
            m.box((s * 4.2, k * 1.5, 0.3), (0.5, 0.6, 0.6), 'metal', DARK, 0.05); m.box((k * 1.5, s * 4.2, 0.3), (0.6, 0.5, 0.6), 'metal', DARK, 0.05)
        seams(m, (s * 3.5, 0, 0.8), 0.9, 7.8, 1, 6, t=0.04); seams(m, (0, s * 3.5, 0.8), 6, 0.9, 5, 1, t=0.04)
    for i in range(8):
        a = i * math.pi / 4 + 0.39; x, y = math.cos(a) * 5.2, math.sin(a) * 5.2
        m.tube([(x - 0.4, y, 0), (x - 0.4, y, 0.5), (x + 0.4, y, 0.5), (x + 0.4, y, 0)], 0.06, 'steel', '#c8a040', 6)
    m.bake = dict(ground=False, rays=8)


# ================================================================== craft
def engine(m, at, r, col='#60a0ff', L=None):
    L = L or r * 2
    with m(at, (-90, 0, 0)):
        m.lathe([(r * 0.7, -L), (r, -L * 0.5), (r, 0), (r * 0.8, 0), (r * 0.6, -L * 0.3)], (0, 0, 0), 'steel', '#50555c', 10)
        m.cyl((0, -L * 0.25, 0), r * 0.7, 0.01, 'glow', col, 10)


@model('craft')
def fighter(m):
    """I.F. fighter, low poly for instancing. About 2 m long."""
    loft(m, [(-1, .16, .12, 0), (-0.5, .26, .17, 0), (0.3, .18, .13, 0), (1.1, .02, .02, -0.03)], 'hull', '#d0d4d8', 6, 3, False, caps=False)
    m.box((0, 0.14, 0.15), (0.14, 0.1, 0.4), 'glass', '#203040', taper=(0.6, 0.5))
    for s in (-1, 1):
        wing(m, [(s * .15, .3), (s * .95, -.6), (s * .95, -.85), (s * .15, -.8)], 0.05, 'hull', '#a8b0b8')
        m.box((s * .95, 0, -.6), (0.08, 0.1, 0.7), 'hull', '#808890')
        m.box((s * .55, 0.03, -.5), (0.3, 0.02, 0.08), 'glow', '#ffffff')
    fin(m, [(-0.9, .1), (-1.0, .45), (-0.8, .45), (-0.4, .1)], 0.04, 'hull', '#a8b0b8')
    m.box((0, 0, -1.0), (0.26, 0.16, 0.06), 'glow', '#ffffff')
    for s in (-1, 1): m.box((s * .95, 0, -.05), (0.03, 0.03, 0.5), 'hull', '#606870', bev=-1); m.box((s * .3, -0.12, -.5), (0.1, 0.1, 0.6), 'hull', '#707880', bev=-1)
    m.bake = dict(ground=False, rays=4)


@model('craft')
def drone(m):
    """Formic fighter: a seed-shaped hull with swept mandibles."""
    loft(m, [(-0.9, .05, .05, 0), (-0.5, .3, .2, 0), (0, .34, .22, 0), (0.5, .2, .14, 0), (0.8, .03, .03, 0)], 'chitin', '#90a080', 8, 2, True, caps=False)
    for s in (-1, 1):
        m.tube([(s * .2, 0, -.3), (s * .7, .05, -.1), (s * .8, 0, .5), (s * .5, -.05, 1.0)], [.14, .12, .07, .01], 'chitin', '#708060', 5, flat=0.5, caps=False)
        m.tube([(s * .15, .1, -.5), (s * .4, .35, -.9), (s * .45, .4, -1.2)], [.08, .05, .01], 'chitin', '#708060', 4, caps=False)
        m.ball((s * .2, .08, .4), (.07, .06, .12), 'glow', '#ffffff', 6)
    m.ball((0, 0, -.8), (.12, .1, .15), 'glow', '#ffffff', 6)
    m.bake = dict(ground=False, rays=4)


@model('craft')
def starship(m):
    """I.F. starship, 20 m long."""
    r = np.random.default_rng(7)
    loft(m, [(-10, 1.6, 1.2, 0), (-7, 2.2, 1.6, 0), (-2, 2.0, 1.5, 0), (4, 1.3, 1.0, 0), (8, .8, .6, -.1), (10.5, .1, .1, -.2)], 'hull', '#b0b6bc', 8, 4, False)
    m.box((0, 1.9, -4), (1.6, 1.0, 4), 'hull', '#9098a0', 0.1, taper=(0.8, 0.8)); m.box((0, 2.7, -4.5), (0.9, 0.7, 1.6), 'hull', '#a0a8b0', 0.08)
    m.box((0, 2.75, -3.69), (0.7, 0.15, 0.05), 'glow', '#80c0ff')
    m.tube([(0, 3, -4.5), (0, 4.5, -5)], [0.08, 0.02], 'steel', STEEL, 4)
    for s in (-1, 1):
        wing(m, [(s * 1.5, 1), (s * 5, -4), (s * 5, -7), (s * 1.5, -7)], 0.5, 'hull', '#98a0a8', bev=0.1)
        loft(m, [(-8.5, .7, .7, 0), (-5, .8, .8, 0), (-3, .3, .3, 0)], 'hull', '#a0a6ac', 8, 2.5, at=(s * 5, 0, 0))
        engine(m, (s * 5, 0, -8.8), 0.65); engine(m, (s * 0.8, 0, -10.4), 0.75)
        m.box((s * 2.05, 0.2, -3), (0.1, 0.12, 6), 'glow', '#5080c0')
        for k in range(5): m.box((s * 1.2, 1.25 - k * 0.05, -0.5 + k * 1.3), (0.5, 0.3, 0.7), 'hull', MID, 0.05)
    greebles(m, r, 40, (-1.2, 1.2), (-1.7, -1.3), (-8, 2), (0.3, 0.8))
    for s in (-1, 1):
        greebles(m, r, 14, (s * 2.0 - .1, s * 2.0 + .1), (-0.9, -0.2), (-8, -1), (0.25, 0.6))
        greebles(m, r, 8, (s * 3.2 - .8, s * 3.2 + .8), (0.25, 0.35), (-6, -3), (0.2, 0.4))
        m.tube([(s * 1.0, -0.6, 2), (s * 0.9, -0.5, 11.5)], [0.12, 0.04], 'steel', STEEL, 4)
        for k in range(4): m.box((s * 1.9, -1.9, -7 + k * 0.5), (0.06, 1.2, 0.4), 'metal', DARK, rot=(0, 0, s * 30))
        antenna(m, (s * 0.6, 2.3, -5.5), 1.6 + s * 0.4, 0.05)
    for k in range(6): m.box((0, 0, -9 + k * 1.6), (4.3 - max(0, k - 3) * 0.3, 0.2, 0.25), 'metal', DARK)
    greebles(m, r, 10, (-0.6, 0.6), (1.0, 1.3), (0, 5), (0.2, 0.4))
    m.bake = dict(ground=False, rays=6)


@model('craft')
def hiveship(m):
    """Formic carrier."""
    t = np.linspace(0, 1, 18)
    secs = [(-10 + 20 * u, 0.1 + 3.2 * math.sin(u * math.pi) ** 0.8 * (1 + 0.12 * math.sin(u * 40)), 0.1 + 2.2 * math.sin(u * math.pi) ** 0.8 * (1 + 0.12 * math.sin(u * 40)), 0.6 * math.sin(u * 3)) for u in t]
    loft(m, secs, 'chitin', '#a09070', 14, 2, True, caps=False)
    for s in (-1, 1):
        for k in range(3):
            z = -4 + k * 4
            m.tube([(s * 2, 0, z), (s * 5, 0.5 - k * .3, z + 1), (s * 6.5, 0, z + 4), (s * 5.5, -.5, z + 7)], [.8, .6, .35, .05], 'chitin', '#807050', 7, n=10, flat=0.6)
        for k in range(6): m.ball((s * (2.6 - abs(k - 2.5) * .25), 0.8, -5 + k * 2), (0.3, 0.25, 0.5), 'glow', '#50c060', 6)
    for k in range(5): m.tube([(0, 1.8, -5 + k * 2.4), (0, 3.6, -6 + k * 2.4), (0, 4.2, -7.5 + k * 2.4)], [.5, .25, .03], 'chitin', '#807050', 6, n=6)
    m.ball((0, 0, -9.6), (0.8, 0.6, 0.8), 'glow', '#50c060', 8)
    for k in range(7):  # overlapping carapace plates and feelers
        z = -6 + k * 2; w = 3.2 * math.sin((z + 10) / 20 * math.pi) ** 0.8
        m.ball((0, 0.6 * math.sin((z + 10) / 20 * 3) + w * 0.55, z), (w * 0.8, 0.35, 1.3), 'chitin', '#6a5c44', 10, rot=(-12, 0, 0))
        for s in (-1, 1): m.tube([(s * w * 0.5, -w * 0.5, z), (s * w * 0.8, -w * 0.9 - 0.8, z - 1.5)], [0.2, 0.02], 'chitin', '#6a5c44', 4, caps=False)
    m.bake = dict(ground=False, rays=6)


@model('craft')
def asteroid(m): rock(m, (1, 0.8, 0.9), 3, seg=24); m.bake = dict(ground=False, rays=6)
@model('craft')
def asteroid2(m): rock(m, (1.2, 0.7, 0.8), 11, col='#a89888', rough=0.35, seg=24); m.bake = dict(ground=False, rays=6)


@model('craft')
def mine(m):
    m.ball((0, 0, 0), 0.6, 'chitin', '#806050', 10)
    for i in range(10):
        y = 1 - 2 * (i + .5) / 10; a = i * 2.4; rr = math.sqrt(1 - y * y); d = np.array([math.cos(a) * rr, y, math.sin(a) * rr])
        m.tube([d * 0.5, d * 1.1], [0.12, 0.01], 'chitin', '#604030', 4, caps=False)
    m.ball((0, 0.55, 0), 0.2, 'glow', '#ff4020', 6); m.ball((0, -0.55, 0), 0.2, 'glow', '#ff4020', 6)
    m.bake = dict(ground=False, rays=4)


@model('craft')
def copter(m):
    """Survey craft of the colony."""
    loft(m, [(-2.2, .3, .3, .2), (-1.4, .8, .7, 0), (0, 1.0, .85, 0), (1.2, .85, .7, -.1), (2.0, .4, .35, -.25), (2.3, .05, .05, -.3)], 'gloss', '#d8d4c8', 16, 2.4)
    loft(m, [(0.5, .9, .72, .12), (1.2, .88, .66, .02), (1.9, .5, .36, -.12), (2.2, .1, .1, -.2)], 'glass', '#1c2a38', 14, 2.4)
    m.tube([(0, .3, -2), (0, .5, -5.5)], [.3, .12], 'gloss', '#d8d4c8', 8)
    fin(m, [(-5.6, .4), (-6.0, 1.6), (-5.5, 1.6), (-4.8, .5)], 0.08, 'gloss', '#c06030')
    m.box((0, -0.2, -0.3), (2.04, 0.14, 1.6), 'gloss', '#c06030')
    m.cyl((0, 0.8, -0.2), 0.25, 0.4, 'steel', MID, 10, r2=0.12)
    for s in (-1, 1):
        m.tube([(s * 1.0, -1.2, -1.5), (s * 1.0, -1.2, 1.3), (s * 1.0, -1.0, 1.7)], 0.05, 'steel', MID, 6)
        for z in (-0.8, 0.7): m.tube([(s * 0.6, -0.6, z), (s * 1.0, -1.2, z)], 0.04, 'steel', MID, 6)
        m.ball((s * 1.02, 0.1, -0.6), 0.06, 'glow', '#ff3020' if s > 0 else '#30ff60', 6)
    antenna(m, (0.3, 0.7, -1.0), 0.6, 0.015); m.box((0, -0.85, 0.8), (0.4, 0.2, 0.5), 'metal', DARK, 0.04); m.ball((0, -1.0, 1.2), 0.18, 'glass', '#1c2a38', 10)
    for s in (-1, 1): m.box((s * 0.75, 0.55, -1.1), (0.4, 0.4, 1.2), 'hull', '#b8b4a8', 0.1); m.box((s * 0.6, 0.5, -4.6), (1.2, 0.05, 0.4), 'gloss', '#c06030')
    m.bake = dict(ground=False, rays=8)


@model('craft')
def rotor(m):
    m.cyl((0, -0.05, 0), 0.2, 0.12, 'steel', DARK, 10)
    for i in range(4):
        with m((0, 0, 0), (0, i * 90, 0)): m.box((2.2, 0, 0), (4.2, 0.03, 0.28), 'gloss', '#30343a')
    m.bake = dict(ground=False, rays=2)


@model('craft')
def battlestation(m):
    """Battle School seen from outside: stacked wheels on a spine. About 60 m across."""
    r = np.random.default_rng(1)
    m.lathe([(0, -30), (2, -28), (3, -20), (4, -10), (4, 10), (3, 20), (2, 28), (0, 30)], (0, 0, 0), 'hull', HULL, 16)
    for y, R, w in ((-12, 22, 2.2), (0, 30, 3.0), (12, 22, 2.2)):
        ring(m, (0, y, 0), R, w, 'hull', '#b8bec4', 64, 10)
        ring(m, (0, y, 0), R + w * 0.98, 0.25, 'glow', '#c09050', 64, 4)
        ring(m, (0, y + w * 0.7, 0), R + w * 0.72, 0.15, 'glow', '#6080a0', 64, 4)
        for i in range(6):
            a = i * math.pi / 3 + y; d = np.array([math.cos(a), 0, math.sin(a)])
            m.tube([d * 3 + [0, y, 0], d * R + [0, y, 0]], 0.9, 'hull', MID, 8, caps=False)
            m.box(d * R + [0, y, 0], (w * 2.6, w * 2.6, w * 2.6), 'hull', '#9098a0', 0.4, rot=(0, -math.degrees(a), 0))
    m.box((0, 0, 0), (12, 12, 12), 'hull', '#a0a8b0', 1.0)
    for y, R, w in ((-12, 22, 2.2), (0, 30, 3.0), (12, 22, 2.2)):
        for i in range(36):  # modules and masts studding each wheel
            a = i / 36 * 2 * math.pi + r.uniform(-.05, .05); d = np.array([math.cos(a), 0, math.sin(a)]); up = 1 if i % 2 else -1
            k = r.uniform(0.8, 2.2); m.box(d * (R + r.uniform(-.5, .8) * w) + [0, y + up * w * 0.9, 0], (k, k * 0.7, k * 1.5), 'hull', [MID, HULL, '#808890'][i % 3], 0.1, rot=(0, -math.degrees(a), 0))
            if i % 6 == 3: m.tube([d * R + [0, y, 0], d * (R + 7) + [0, y, 0]], [0.2, 0.05], 'steel', STEEL, 4, caps=False)
        ring(m, (0, y, 0), R * 0.55, 0.5, 'steel', MID, 40, 5)
    for i in range(30):
        a = r.uniform(0, 6.28); y = r.uniform(-26, 26); R = 4 - abs(y) * 0.07
        m.box((math.cos(a) * R, y, math.sin(a) * R), (1.5, r.uniform(1, 4), 1.5), 'hull', [MID, DARK, HULL][i % 3], 0.1, rot=(0, -math.degrees(a), 0))
    antenna(m, (0, 29, 0), 12, 0.3); m.tube([(0, -29, 0), (0, -40, 0)], [0.3, 0.05], 'steel', STEEL, 4)
    for s in (-1, 1):
        for i in range(4):
            with m((0, s * 24, 0), (0, i * 90 + 45, 0)):
                m.tube([(0, 0, 0), (14, 0, 0)], 0.3, 'steel', STEEL, 6); m.box((10, 0, 0), (9, 0.15, 5), 'glass', '#1a2a50')
    m.bake = dict(ground=False, rays=6)


@model('craft')
def tug(m):
    """An interplanetary tug towing barges."""
    r = np.random.default_rng(3)
    m.tube([(0, 0, -30), (0, 0, 20)], 0.8, 'steel', MID, 8)
    loft(m, [(18, 2, 2, 0), (22, 3.5, 3, 0), (27, 3, 2.5, 0), (30, 1, 1, 0)], 'hull', '#c0b8a8', 12, 3)
    m.box((0, 1.2, 28.3), (3, 0.6, 1), 'glow', '#80b0e0', rot=(30, 0, 0))
    for k in range(7):
        for s in (-1, 1):
            m.box((s * 3.4, 0, 12 - k * 5.5), (4.5, 4.5, 5), 'hull', ['#a08060', '#708090', '#909080'][(k + s) % 3], 0.3)
            m.box((s * 5.7, 0, 12 - k * 5.5), (0.1, 0.3, 3), 'glow', '#a07030')
            for j in (-1.5, 0, 1.5): m.box((s * 3.4, 0, 12 - k * 5.5 + j), (4.7, 4.7, 0.2), 'metal', DARK)
            greebles(m, r, 3, (s * 3.4 - 1.5, s * 3.4 + 1.5), (2.3, 2.5), (10.5 - k * 5.5, 13.5 - k * 5.5), (0.5, 1.0))
    antenna(m, (0, 2.8, 23), 5, 0.15)
    m.cyl((0, 0, -26), 4, 5, 'hull', MID, 16, r2=2, rot=(90, 0, 0))
    for i in range(3): a = i * 2.09; engine(m, (math.cos(a) * 2, math.sin(a) * 2, -32), 1.6, '#ff9040', 6)
    m.bake = dict(ground=False, rays=4)


# ================================================================== the mind game and home
@model('realm')
def goblet(m):
    """A giant's glass, 2.4 m tall."""
    m.lathe([(0, 0), (0.6, 0), (0.6, 0.06), (0.15, 0.2), (0.1, 0.9), (0.5, 1.2), (0.75, 1.7), (0.8, 2.4), (0.75, 2.4), (0.7, 1.7), (0.45, 1.25), (0, 1.1)], (0, 0, 0), 'glass', '#8090a0', 28)
    m.lathe([(0, 1.15), (0.44, 1.27), (0.69, 1.7), (0.72, 2.15), (0, 2.15)], (0, 0, 0), 'gloss', '#ffffff', 28)
    ring(m, (0, 2.4, 0), 0.78, 0.03, 'steel', '#d8b860', 28)


@model('realm')
def foam(m):
    r = np.random.default_rng(1)
    for i in range(16): a = r.uniform(0, 6.28); d = r.uniform(0, 0.6); m.ball((math.cos(a) * d, 2.15 + r.uniform(0, .2), math.sin(a) * d), r.uniform(.12, .25), 'gloss', '#f0f4e8', 8)


@model('realm')
def shards(m):
    r = np.random.default_rng(4)
    for i in range(22):
        a = r.uniform(0, 6.28); d = r.uniform(0.2, 2.2); s = r.uniform(.08, .3)
        m.prism([(0, 0), (s, s * .3), (s * .4, s * 1.4)], 0.03, 'glass', '#a0b0c0', (math.cos(a) * d, 0.03, math.sin(a) * d), (-90 + r.uniform(-20, 20), r.uniform(0, 360), 0))
    m.cyl((0, 0, 0), 1.6, 0.015, 'gloss', '#ffffff', 20)


@model('realm')
def loaf(m):
    v, t, u = geo.ellipsoid((0, 0, 0), (2.4, 1.3, 1.5), 24, 14)
    v[:, 1] = np.maximum(v[:, 1], -0.5) + 0.5
    cut = (np.abs(((v[:, 0] + v[:, 2] * 0.4) % 1.1) - 0.55) < 0.12) & (v[:, 1] > 1.0); v[cut] *= [1, 0.94, 1]
    g = np.clip(v[:, 1] / 1.8, 0, 1)[:, None]
    m.raw((v, t, u), 'plain', cols=hexc('#e8c890') * (1 - g) + hexc('#a8682c') * g)


@model('realm')
def butter(m):
    m.lathe([(0, 0), (1.6, 0), (2.2, 0.2), (2.2, 0.25), (1.6, 0.1), (0, 0.1)], (0, 0, 0), 'gloss', '#e8e4dc', 24)
    m.box((0, 0.6, 0), (2.2, 1.0, 1.2), 'wax', '#f0d878', 0.08, seg=2)


@model('realm')
def playground(m):
    """Slide, swings and climbing frame."""
    red, yel, blu = '#c04030', '#e0b030', '#3a6ab0'
    for sx in (-1, 1):
        for sz in (-1, 1): m.cyl((sx * 0.7, 0, sz * 0.7), 0.06, 3.0, 'steel', blu, 8)
    m.box((0, 1.8, 0), (1.5, 0.1, 1.5), 'planks', '#c0a080'); m.cyl((0, 3.0, 0), 1.3, 0.9, 'gloss', red, 4, r2=0, rot=(0, 45, 0))
    for k in range(6): m.box((0, 0.3 + k * 0.28, -0.75 - (5 - k) * 0.12), (1.0, 0.05, 0.2), 'gloss', yel)
    for s in (-1, 1): m.tube([(s * 0.5, 0, -1.5), (s * 0.5, 2.4, -0.7)], 0.04, 'steel', blu, 6)
    pts = geo.spline([(0, 1.82, 0.7), (0, 1.6, 1.4), (0, 0.5, 3.0), (0, 0.3, 3.8)], 12)
    for s in (-1, 1): m.tube(pts + [s * 0.38, 0.12, 0], 0.05, 'gloss', yel, 6)
    m.tube(pts, 0.4, 'steel', '#c8ccd0', 8, flat=0.08)
    # swings
    with m((4.5, 0, 0)):
        m.tube([(-2, 2.6, 0), (2, 2.6, 0)], 0.06, 'steel', red, 8)
        for s in (-1, 1):
            for z in (-1, 1): m.tube([(s * 2, 2.6, 0), (s * 2.3, 0, z * 1.1)], 0.05, 'steel', red, 8)
        for x in (-1, 0, 1):
            for s in (-1, 1): m.tube([(x + s * 0.22, 2.6, 0), (x + s * 0.22, 0.55, 0)], 0.012, 'steel', STEEL, 4, caps=False)
            m.box((x, 0.55, 0), (0.5, 0.04, 0.22), 'plain', '#303030')
    # climbing dome
    with m((-4, 0, 0.5)):
        for k in range(3): ring(m, (0, 0.5 + k * 0.55, 0), 1.7 * math.cos((k + 1) * 0.42), 0.03, 'steel', yel, 16, 5)
        for i in range(8):
            a = i * math.pi / 8; arc = [(math.cos(a) * 1.8 * math.cos(b), 1.8 * math.sin(b), math.sin(a) * 1.8 * math.cos(b)) for b in np.linspace(0, math.pi, 10)]
            m.tube(arc, 0.03, 'steel', blu, 5, caps=False)


@model('realm')
def well(m):
    m.lathe([(0.8, 0), (1.1, 0), (1.1, 0.85), (1.15, 0.9), (1.15, 1.0), (0.78, 1.0), (0.8, 0.9), (0.8, 0.1)], (0, 0, 0), 'fieldstone', '#ffffff', 20)
    m.cyl((0, 0.4, 0), 0.8, 0.01, 'gloss', '#0a1418', 16)
    for i in range(14): a = i / 14 * 6.283; m.box((math.sin(a) * 0.97, 1.02, math.cos(a) * 0.97), (0.4, 0.1 + (i % 3) * 0.02, 0.42), 'fieldstone', '#e0d8d0', rot=(0, math.degrees(a), 0))
    for s in (-1, 1): m.box((s * 1.0, 1.6, 0), (0.14, 1.6, 0.14), 'darkwood')
    m.tube([(-1, 1.8, 0), (1, 1.8, 0)], 0.08, 'wood', '#8a6848', 8); m.tube([(0, 1.8, 0), (0, 1.3, 0)], 0.012, 'plain', '#a89878', 4)
    m.lathe([(0, 0), (0.14, 0), (0.18, 0.28), (0.16, 0.28), (0.12, 0.03), (0, 0.03)], (0, 1.05, 0), 'wood', '#8a6848', 10)
    for s in (-1, 1): m.box((0, 2.65, s * 0.5), (2.6, 0.08, 1.3), 'shingle', '#7a5a50', rot=(s * 35, 0, 0))


@model('realm')
def serpent(m):
    t = np.linspace(0, 1, 60); a = t * 14; r = 0.55 * (1 - t) + 0.12
    pts = np.stack([np.cos(a) * r, 0.06 + t * 0.12, np.sin(a) * r], 1)
    end = pts[-1]; neck = geo.spline([end, end + [0, 0.25, 0.05], end + [0, 0.5, 0.0], end + [0, 0.62, 0.12]], 10)
    P = np.concatenate([pts, neck[1:]]); R = np.concatenate([np.linspace(0.01, 0.07, 60), np.linspace(0.07, 0.05, 9)])
    m.tube(P, R, 'gloss', '#3a6a40', 8)
    h = P[-1]; m.ball(h + [0, 0.01, 0.06], (0.07, 0.05, 0.12), 'gloss', '#3a6a40', 10)
    for s in (-1, 1): m.ball(h + [s * 0.05, 0.04, 0.1], 0.015, 'glow', '#c0a020', 6)
    for k in range(5, 60, 4): m.ball(P[k] + [0, R[k] * 0.8, 0], (R[k] * .6, R[k] * .3, R[k] * .6), 'gloss', '#a08a40', 6)


@model('realm')
def tallmirror(m):
    """A standing mirror; the glass is separate so that it can be lifted away."""
    for s in (-1, 1): m.box((s * 0.55, 1.2, 0), (0.12, 2.0, 0.12), 'steel', '#b89850', 0.03); m.box((s * 0.55, 0.1, 0), (0.16, 0.2, 0.5), 'darkwood', bev=0.02)
    m.box((0, 0.25, 0), (1.2, 0.12, 0.12), 'steel', '#b89850', 0.03)
    arc = [(math.cos(a) * 0.55, 2.2 + math.sin(a) * 0.4, 0) for a in np.linspace(0, math.pi, 12)]
    m.tube(arc, 0.06, 'steel', '#b89850', 8); m.ball((0, 2.65, 0), 0.1, 'steel', '#b89850', 10)


@model('realm')
def mirrorglass(m):
    poly = [(-0.5, 0.3), (0.5, 0.3)] + [(math.cos(a) * 0.5, 2.2 + math.sin(a) * 0.36) for a in np.linspace(0, math.pi, 12)]
    m.prism(poly, 0.03, 'mirror', '#c8d0d8')


@model('realm')
def cocoon(m):
    v, t, u = geo.ellipsoid((0, 0, 0), (0.2, 0.3, 0.2), 20, 14)
    d = 1 + 0.05 * np.sin(v[:, 1] * 90 + np.arctan2(v[:, 2], v[:, 0]) * 3) + 0.06 * geo.noise3(v * 8, 2)
    m.raw((v * d[:, None], t, u), 'wax', '#f0e8d8')
    r = np.random.default_rng(2)
    for i in range(14):
        a = r.uniform(0, 6.28); b = a + r.uniform(1, 3)
        m.tube([(math.cos(a) * .2, r.uniform(-.2, .2), math.sin(a) * .2), (math.cos((a + b) / 2) * .23, r.uniform(-.1, .1), math.sin((a + b) / 2) * .23), (math.cos(b) * .2, r.uniform(-.2, .2), math.sin(b) * .2)], 0.006, 'glow', '#a09888', 3, n=6, caps=False)
    m.bake = dict(ground=False, rays=2)


@model('realm')
def niche(m):
    """A recess in a stone wall."""
    m.box((0, 1.3, -0.3), (1.3, 1.6, 0.1), 'fieldstone', '#605850')
    for s in (-1, 1): m.box((s * 0.7, 1.3, 0), (0.25, 1.9, 0.7), 'blocks', '#a09890', 0.03); m.box((0, 1.3 + s * 0.9, 0), (1.65, 0.25, 0.75), 'blocks', '#a09890', 0.03)
    m.lathe([(0, 0), (0.2, 0), (0.12, 0.1), (0.1, 0.4), (0.3, 0.5), (0.3, 0.55), (0, 0.52)], (0, 0.52, 0), 'blocks', '#b0a898', 14)


@model('realm')
def wolf(m):
    """A storybook wolf of shadow."""
    c = '#3a3640'
    loft(m, [(-0.6, .05, .05, .62), (-0.45, .17, .2, .62), (0, .16, .19, .62), (0.35, .2, .25, .66), (0.55, .12, .15, .75)], 'fur', c, 10)
    m.tube([(0, .7, .45), (0, .9, .65)], [.15, .12], 'fur', c, 8)
    loft(m, [(0.6, .1, .11, .95), (0.75, .14, .13, .95), (0.9, .08, .08, .9), (1.08, .04, .04, .88)], 'fur', c, 8)
    for s in (-1, 1):
        m.cyl((s * .08, 1.04, .7), .05, .16, 'fur', c, 4, r2=0); m.ball((s * .08, .98, .86), .025, 'glow', '#ffb020', 6)
        m.tube([(s * .11, .6, .35), (s * .12, .3, .38), (s * .12, 0, .42)], [.08, .05, .04], 'fur', c, 6)
        m.tube([(s * .11, .6, -.42), (s * .13, .32, -.32), (s * .12, .15, -.48), (s * .12, 0, -.45)], [.1, .06, .04, .04], 'fur', c, 6)
    m.tube([(0, .65, -.55), (0, .55, -.85), (0, .35, -1.05)], [.05, .09, .02], 'fur', c, 6, n=6)


@model('realm')
def bridge(m):
    for i in range(14):
        u = i / 13; z = (u - .5) * 7; y = math.sin(u * math.pi) * 1.0
        m.box((0, y, z), (1.8, 0.08, 0.48), 'planks', '#c0a080', rot=(-math.degrees(math.atan(math.cos(u * math.pi) * math.pi / 7)), 0, 0))
        if i % 3 == 0:
            for s in (-1, 1): m.box((s * 0.9, y + 0.2, z), (0.1, 1.4, 0.1), 'wood', '#a04030')
    for s in (-1, 1): m.tube([(s * 0.9, math.sin(u * math.pi) + 0.9, (u - .5) * 7) for u in np.linspace(0, 1, 10)], 0.05, 'wood', '#a04030', 6)


@model('realm')
def pier(m):
    """A lake dock running 10 m toward -z; deck at y=0."""
    for i in range(33): m.box((0, -0.04, -i * 0.3), (2.2, 0.08, 0.27), 'planks', '#c8b8a0')
    for s in (-1, 1):
        m.box((s * 0.9, -0.18, -4.8), (0.12, 0.2, 10), 'darkwood')
        for k in range(5): m.cyl((s * 1.15, -3, -k * 2.4), 0.11, 3.5 if k in (0, 4) else 3.1, 'darkwood', '#c0b0a0', 8)


@model('realm')
def raft(m):
    r = np.random.default_rng(3)
    for i in range(9):
        x = (i - 4) * 0.36; L = 3.4 + r.uniform(-.2, .2)
        m.tube([(x, -0.16, -L / 2), (x, -0.16, L / 2)], 0.18, 'pinebark', '#e0c8b0', 10)
    for z in (-1.1, 1.1): m.box((0, 0.03, z), (3.2, 0.06, 0.25), 'planks', '#d0c0a8')
    for i in range(8): m.box((0, 0.08, -1.3 + i * 0.37), (3.0, 0.04, 0.34), 'planks', '#e0d0b8', rot=(0, r.uniform(-1.5, 1.5), 0))
    m.tube([(1.2, 0.13, -1), (0.9, 0.13, 1.2)], 0.03, 'wood', '#c0a070', 6); m.box((0.88, 0.13, 1.4), (0.2, 0.03, 0.5), 'wood', '#c0a070', rot=(0, -8, 0))
    m.bake = dict(ground=False)


@model('realm')
def goalpost(m):
    y = '#e8c830'
    m.tube([(0, 0, -1.5), (0, 2.4, -1.5), (0, 3.0, -0.8), (0, 3.0, 0)], 0.12, 'gloss', y, 8, n=10)
    m.tube([(-2.8, 3.0, 0), (2.8, 3.0, 0)], 0.08, 'gloss', y, 8)
    for s in (-1, 1): m.tube([(s * 2.8, 3.0, 0), (s * 2.8, 9, 0)], 0.07, 'gloss', y, 8)
    m.cyl((0, 0, -1.5), 0.3, 1.8, 'gloss', '#2a4a8a', 10)


@model('realm')
def bleachers(m):
    for i in range(7):
        m.box((0, 0.45 + i * 0.4, -i * 0.7), (14, 0.06, 0.3), 'steel', '#b8bcc0'); m.box((0, 0.05 + i * 0.4 + 0.1, 0.3 - i * 0.7), (14, 0.05, 0.5), 'steel', '#909498')
        for x in range(-6, 7, 3): m.box((x, (0.45 + i * 0.4) / 2, -i * 0.7), (0.08, 0.45 + i * 0.4, 0.08), 'steel', '#606468')
    m.tube([(-7, 3.9, -4.5), (7, 3.9, -4.5)], 0.04, 'steel', STEEL, 6)
    for x in range(-7, 8, 2): m.tube([(x, 0, -4.5), (x, 3.9, -4.5)], 0.04, 'steel', STEEL, 6)


@model('realm')
def lightpole(m):
    m.cyl((0, 0, 0), 0.25, 18, 'steel', '#808488', 8, r2=0.15)
    for j in range(2):
        m.box((0, 17 + j * 1.1, 0.2), (4, 0.1, 0.1), 'steel', '#808488')
        for i in range(5): m.box((-1.6 + i * 0.8, 17.4 + j * 1.1, 0.3), (0.6, 0.6, 0.3), 'metal', DARK); m.quad((-1.6 + i * 0.8, 17.4 + j * 1.1, 0.46), 0.5, 0.5, 'lamp', '#c8c8b8')


@model('realm')
def schoolhouse(m):
    m.box((0, 4, 0), (40, 8, 14), 'brick', '#ffffff'); m.box((0, 8.2, 0), (40.6, 0.5, 14.6), 'concrete', '#d0c8b8'); m.box((0, 0.4, 0), (40.3, 0.8, 14.3), 'concrete', '#b0a898')
    for i in range(12):
        x = -18 + i * 3.27
        for y in (2.3, 5.8):
            if abs(x) < 3 and y < 3: continue
            m.box((x, y, 7.02), (2.2, 1.8, 0.1), 'concrete', '#d8d0c0'); m.quad((x, y, 7.08), 1.9, 1.5, 'glass', '#2a3440'); m.box((x, y, 7.1), (0.06, 1.5, 0.05), 'plain', '#d8d0c0')
    m.box((0, 3.4, 8.5), (7, 0.4, 3), 'concrete', '#d8d0c0'); m.box((0, 1.5, 7.05), (4, 2.6, 0.1), 'glass', '#202830')
    for s in (-1, 1): m.box((s * 3.2, 1.7, 9.7), (0.4, 3.4, 0.4), 'concrete', '#d8d0c0')
    for i in range(6): m.box((-15 + i * 6, 9 + (i % 2) * 0.3, -2 + (i % 3) * 2), (2.5, 1.2 + (i % 2) * 0.6, 2), 'metal', '#9098a0')
    for i in range(13): m.box((-19.6 + i * 3.27, 4.4, 7.1), (0.4, 7.2, 0.3), 'brick')
    m.box((12, 10.5, -4), (1.5, 5, 1.5), 'brick'); antenna(m, (-12, 8.4, -3), 5, 0.08)
    m.cyl((8, 0, 12), 0.08, 10, 'steel', '#c0c0c0', 6); m.drape((8.9, 9.3, 12), 1.7, 1.0, 'linen', '#3a5a9a', 3, 0.08)


@model('realm')
def mansion(m):
    """A white clapboard house with a columned porch."""
    W, D, H = 14, 9, 6.4; wh = '#f4f2ec'
    m.box((0, -0.5, 0), (W + .2, 2, D + .2), 'brick')
    m.box((0, 0.5 + H / 2, 0), (W, H, D), 'siding', wh)
    m.prism([(-D / 2, 0), (D / 2, 0), (0, 3)], W, 'siding', wh, (0, H + .5, 0), (0, 90, 0))
    L = math.hypot(D / 2, 3); a = math.degrees(math.atan2(3, D / 2))
    for s in (-1, 1): m.box((0, H + 2.05, s * D / 4), (W + 1, 0.2, L + 0.7), 'shingle', '#4a4e56', rot=(s * a, 0, 0))
    m.box((0, 0.4, D / 2 + 1.5), (W, 0.3, 3), 'planks', '#c8c0b0')
    for i in range(6): m.cyl((-6.5 + i * 2.6, 0.5, D / 2 + 2.7), 0.22, H, 'plaster', wh, 12, r2=0.18)
    m.box((0, H + 0.7, D / 2 + 1.5), (W + .4, 0.5, 3.4), 'plaster', wh)
    m.prism([(-4, 0), (4, 0), (0, 2)], 3.2, 'plaster', wh, (0, H + .95, D / 2 + 1.5))
    for s in (-1, 1): m.box((s * 2.05, H + 2.0, D / 2 + 1.5), (4.9, 0.15, 3.6), 'shingle', '#4a4e56', rot=(0, 0, -s * 26.5))
    for x in (-5.2, -2.6, 0, 2.6, 5.2):
        for y in (2.2, 5.3):
            if x == 0 and y < 3: continue
            m.quad((x, y, D / 2 + .03), 1.1, 1.8, 'glass', '#202a36'); m.box((x, y, D / 2 + .05), (0.06, 1.8, 0.05), 'wood', wh); m.box((x, y, D / 2 + .05), (1.1, 0.06, 0.05), 'wood', wh)
            for s in (-1, 1): m.box((x + s * 0.82, y, D / 2 + .04), (0.45, 1.9, 0.05), 'wood', '#2e3a34')
    m.box((0, 1.8, D / 2 + .04), (1.4, 2.6, 0.1), 'wood', '#2e3a34')
    for i in range(3): m.box((0, 0.4 - i * 0.18, D / 2 + 3.2 + i * 0.35), (3, 0.2, 0.35), 'concrete', '#d0ccc0')
    for s in (-1, 1):
        m.box((s * 5, H + 2.5, 0), (1, 4, 1), 'brick'); m.box((s * 5, H + 4.55, 0), (1.2, 0.2, 1.2), 'concrete', '#b0a898')
        m.box((s * 4.6, H + 2.2, 2.6), (1.4, 1.6, 1.6), 'siding', wh); m.prism([(-0.9, 0), (0.9, 0), (0, 0.8)], 1.9, 'shingle', '#4a4e56', (s * 4.6, H + 3.0, 2.6)); m.quad((s * 4.6, H + 2.3, 3.42), 0.8, 1.0, 'glass', '#202a36')
        m.box((s * 4.2, 1.5, D / 2 + 2.7), (5, 0.08, 0.1), 'wood', wh)
        for i in range(16): m.box((s * (1.8 + i * 0.31), 1.0, D / 2 + 2.7), (0.05, 1.0, 0.05), 'wood', wh, bev=-1)


@model('realm')
def campfire(m):
    for i in range(9): a = i * 0.7; m.ball((math.cos(a) * .45, .06, math.sin(a) * .45), (.12, .09, .1), 'rock', '#c0c0c0', 6, bump=.3, seed=i)
    for i in range(5): a = i * 1.26; m.tube([(math.cos(a) * .3, .03, math.sin(a) * .3), (0, .35, 0)], .035, 'bark', '#806050', 5)
    m.cyl((0, 0, 0), 0.35, 0.03, 'glow', '#a03010', 10)


@model('realm')
def canoe(m):
    loft(m, [(-2.2, .02, .05, .45), (-1.5, .3, .2, .25), (0, .42, .22, .2), (1.5, .3, .2, .25), (2.2, .02, .05, .45)], 'wood', '#b05a3a', 10)
    m.box((0, 0.41, 0), (0.6, 0.02, 2.4), 'darkwood')


# ================================================================== large scenery and the colony
def turret(m, x, z, r, h, roof='#4a5a8a', wall='#d8d0c0', y0=0):
    m.cyl((x, y0, z), r, h, 'blocks', wall, 16, r2=r * 0.9)
    m.cyl((x, y0 + h, z), r * 1.15, r * 0.5, 'blocks', wall, 16)
    m.lathe([(r * 1.3, 0), (r * 0.8, r * 0.8), (r * 0.3, r * 2.2), (0, r * 3.4)], (x, y0 + h + r * 0.5, z), 'shingle', roof, 16)
    m.cyl((x, y0 + h + r * 3.6, z), r * 0.04, r * 1.2, 'steel', '#d8b860', 4)
    for i in range(12):
        a = i / 12 * 6.283; m.box((x + math.sin(a) * r * 1.05, y0 + h - r * 0.15, z + math.cos(a) * r * 1.05), (r * 0.2, r * 0.35, r * 0.2), 'blocks', wall, rot=(0, math.degrees(a), 0))
    m.cyl((x, y0 + h * 0.5, z), r * 1.02, r * 0.12, 'blocks', wall, 16)
    for i in range(4):
        a = i * 1.57 + x; m.box((x + math.sin(a) * r * 0.93, y0 + h * 0.75, z + math.cos(a) * r * 0.93), (r * 0.25, r * 0.6, r * 0.1), 'glow', '#c08030', rot=(0, math.degrees(a), 0))


@model('wild')
def castle(m):
    """The Queen of Hearts' castle."""
    m.box((0, 6, 0), (24, 12, 16), 'blocks', '#e0d0c8')
    for i in range(12):
        for s in (-1, 1): m.box((-11 + i * 2, 12.6, s * 7.7), (1.1, 1.2, 0.6), 'blocks', '#e0d0c8')
    for sx in (-1, 1):
        for sz in (-1, 1): turret(m, sx * 12, sz * 8, 3, 16, '#b03a48', '#e0d0c8')
    turret(m, 0, 0, 5, 24, '#b03a48', '#e0d0c8'); turret(m, -6, -2, 2.2, 20, '#c04a58', '#e0d0c8'); turret(m, 6, 1, 2.2, 19, '#c04a58', '#e0d0c8')
    m.box((0, 3, 8.05), (4, 6, 0.2), 'darkwood')
    heart = [(math.sin(t) ** 3 * 2, (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) / 8) for t in np.linspace(0, 2 * math.pi, 24, endpoint=False)]
    m.prism(heart, 0.4, 'gloss', '#c02030', (0, 9, 8.2))
    m.bake = dict(rays=4)


@model('wild')
def tower(m):
    """The tower at the End of the World, 60 m tall."""
    rock(m, (22, 14, 22), 5, col='#a8a0a0', ground=True)
    turret(m, 0, 0, 7, 50, '#3a4a7a', '#c8c0b8', 5)
    for i in range(3): a = i * 2.1; turret(m, math.cos(a) * 9, math.sin(a) * 9, 3, 22 + i * 5, '#4a5a8a', '#c8c0b8', 5)
    m.bake = dict(rays=4)


@model('wild')
def gianthill(m):
    """A long hill shaped like a body lying on its back, head toward -z."""
    x, z = np.meshgrid(np.linspace(-16, 16, 48), np.linspace(-30, 30, 80), indexing='ij')
    def b(cx, cz, rx, rz, h): return h * np.exp(-(((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2) ** 1.5)
    h = b(0, -22, 4, 4.5, 7) + b(0, -22.5, 1, 1.4, 1.8) + b(0, -10, 7, 7, 8) + b(0, -1, 6.5, 6, 8.5) + b(-3.5, 14, 3, 11, 5) + b(3.5, 14, 3, 11, 5) + b(-3.5, 25, 2.2, 2, 5) + b(3.5, 25, 2.2, 2, 5) + b(-9, -6, 2.4, 9, 4) + b(9, -6, 2.4, 9, 4)
    P = np.stack([x, h, z], -1); P[..., 1] += geo.noise3(P * 0.15, 3) * 0.8 * (h > 0.5) - 0.6
    v, t, u = geo.grid(P, flip=True)
    g = np.clip(v[:, 1] / 8, 0, 1)[:, None]
    m.raw((v, t, u), 'grass', cols=np.clip(np.array([0.5, 1.0, 0.6]) * (0.8 + 0.4 * g), 0, 1))
    m.bake = dict(rays=4)


@model('wild')
def hive(m):
    """A Formic dwelling with a heavy, low roof."""
    r = np.random.default_rng(6)
    mod = lambda A, R, Y: (R * (1 + 0.06 * np.sin(A * 5) + 0.04 * np.sin(A * 11 + Y)), Y)
    m.lathe([(3.2, -0.5), (3.1, 1.0), (2.8, 2.0), (2.4, 2.4)], (0, 0, 0), 'chitin', '#d8c0a0', 24, mod=mod)
    m.lathe([(2.4, 2.2), (4.0, 2.2), (4.3, 2.6), (3.8, 3.4), (2.6, 4.3), (1.2, 4.8), (0, 5.0)], (0, 0, 0), 'chitin', '#a08868', 24, mod=mod)
    for i in range(10):
        a = i * 0.628 + 0.3; d = np.array([math.sin(a), 0, math.cos(a)])
        m.tube([d * 3.6 + [0, -0.3, 0], d * 3.3 + [0, 1.2, 0], d * 3.9 + [0, 2.4, 0]], [.3, .2, .25], 'chitin', '#907858', 6, n=6)
    m.tube([(0, 0, 2.6), (0, 0.6, 3.4)], [1.1, 1.0], 'chitin', '#c0a888', 12, caps=False)
    m.ball((0, 0.9, 3.25), (0.8, 1.0, 0.3), 'plain', '#120c08', 12)
    for s in (-1, 1): m.ball((s * 1.9, 1.5, 2.35), (0.3, 0.3, 0.2), 'glow', '#a06020', 8)
    for i in range(16):  # shingles of shell around the eaves and vents on the crown
        a = i / 16 * 6.283; m.ball((math.sin(a) * 3.9, 3.0 + (i % 2) * 0.3, math.cos(a) * 3.9), (0.8, 0.18, 0.7), 'chitin', '#907858', 8, rot=(30, math.degrees(a), 0))
    for i in range(3):
        a = i * 2.1 + 1; m.tube([(math.sin(a) * 1.2, 4.4, math.cos(a) * 1.2), (math.sin(a) * 1.5, 5.6 + i * 0.3, math.cos(a) * 1.5)], [0.35, 0.18], 'chitin', '#a08868', 8)


@model('wild')
def stakes(m):
    r = np.random.default_rng(8)
    for i in range(12):
        x = (i - 5.5) * 0.5; L = r.uniform(2.2, 3.2)
        m.tube([(x, -0.3, -0.3), (x + r.uniform(-.2, .2), L * 0.7, L * 0.7)], [0.1, 0.01], 'bark', '#d8c0a0', 6)
    m.tube([(-3, 0.7, 0.6), (3, 0.7, 0.6)], 0.12, 'bark', '#c0a888', 6)
    for x in (-2, 0, 2): m.tube([(x, -0.2, 1.4), (x, 1.2, 0.2)], 0.08, 'bark', '#c0a888', 5)


@model('wild')
def mill(m):
    m.lathe([(0, 0), (1.6, 0), (1.6, 0.6), (1.4, 0.7), (0, 0.7)], (0, 0, 0), 'fieldstone', '#ffffff', 20)
    m.cyl((-0.3, 1.6, 0.3), 0.95, 0.5, 'granite', '#b0a898', 18, rot=(0, 0, -90))
    m.tube([(-1.8, 1.6, 0.55), (1.8, 1.6, 0.55)], 0.08, 'bark', '#c0a888', 6); m.cyl((0, 0.7, 0), 0.12, 1.4, 'bark', '#c0a888', 8)
    for i in range(4):
        a = i * 1.57 + 0.78; m.tube([(math.cos(a) * 2.6, 0, math.sin(a) * 2.6), (math.cos(a) * 2.3, 3.2, math.sin(a) * 2.3)], 0.15, 'bark', '#c0a888', 6)
    m.lathe([(3.4, 3.0), (3.5, 3.3), (1.5, 4.3), (0, 4.6)], (0, 0, 0), 'chitin', '#a08868', 16); m.lathe([(0, 4.3), (3.4, 3.0)], (0, 0, 0), 'chitin', '#806850', 16)
    for i in range(3): m.ball((2.0 + (i % 2) * .5, .3 + (i // 2) * .4, 1.8), (.35, .3, .28), 'linen', '#c8b898', 8, bump=.1, seed=i)
    for i in range(2):
        with m((-2.6, 0, 1.2 + i * 1.3)):
            m.box((0, 0.7, 0), (1.0, 0.05, 1.0), 'planks', '#c0a080'); legs4(m, 1, 1, 0.7, 0.06, '#a08060', 'wood')
            for k in range(9): m.ball(((k % 3 - 1) * .28, .8, (k // 3 - 1) * .28), .1, 'plain', '#8a4a50', 6)


@model('wild')
def slings(m):
    for s in (-1, 1): m.tube([(s * 1.6, -0.2, 0), (s * 1.5, 1.5, 0), (s * 1.2, 2.4, 0)], [.12, .09, .07], 'bark', '#c0a888', 6, n=6)
    m.tube([(-1.6, 2.3, 0), (0, 2.5, 0), (1.6, 2.3, 0)], 0.08, 'bark', '#c0a888', 6, n=6)
    for i, c in enumerate(('#b07a50', '#7a8a60', '#c0a060')):
        x = (i - 1) * 0.85
        m.lathe([(0, 0), (0.2, 0.05), (0.3, 0.25), (0.28, 0.45), (0.22, 0.55)], (x, 0.9, 0), 'linen', c, 12, sz=0.8)
        m.lathe([(0.22, 0.55), (0.26, 0.3), (0, 0.1)], (x, 0.9, 0), 'linen', '#6a5040', 12, sz=0.8)
        for s in (-1, 1): m.tube([(x + s * 0.22, 1.42, 0), (x, 2.42, 0)], 0.015, 'linen', '#a89070', 4, caps=False)


@model('wild')
def podtree(m):
    """A tree of the colony world: a swollen trunk under a broad parasol crown."""
    r = np.random.default_rng(12)
    m.lathe([(0.9, -0.5), (0.6, 0.5), (0.75, 1.8), (0.4, 3.5), (0.3, 6), (0.15, 8)], (0, 0, 0), 'bark', '#d8c8c0', 10)
    hang = []
    for i in range(7):
        a = i * 0.9; d = np.array([math.cos(a), 0.5, math.sin(a)])
        limb = grow(r, (0, 6.5 + (i % 3) * 0.5, 0), d, 3.6, 5, -0.35, 0.08); m.tube(limb, np.linspace(0.18, 0.04, 6), 'bark', '#d8c8c0', 5, caps=False)
        for q in limb[2:]: crown(m, q + [0, 0.2, 0], (1.5, 0.45, 1.5), 'oak', 5, 2.2, int(r.integers(999)), (0.8, 1.0, 0.85))
        hang.append(limb[4])
        m.tube([limb[3], limb[3] - [0, 0.8, 0]], 0.015, 'bark', '#c0a888', 3, caps=False); m.ball(limb[3] - [0, 1.0, 0], (.14, .22, .14), 'gloss', '#8a4a50', 6)
    m.bake = dict(rays=4)


@model('wild')
def podfar(m):
    m.cyl((0, -1, 0), 0.7, 8, 'bark', '#d8c8c0', 5, r2=0.3, caps=False)
    crown(m, (0, 8, 0), (4, 1.0, 4), 'oak', 16, 4.0, 3, (0.8, 1.0, 0.85)); m.bake = dict(rays=2)


@model('wild')
def spire(m):
    """A tall crystal hanging from the cavern sky, pointing down from y=0."""
    r = np.random.default_rng(21)
    for i in range(11):
        a = r.uniform(0, 6.28); d = 0 if i == 0 else r.uniform(4, 14); L = 60 if i == 0 else r.uniform(15, 40); w = L * 0.12
        with m((math.cos(a) * d, 0, math.sin(a) * d), (180 + math.sin(a) * d, 0, math.cos(a) * d)):
            v, t, u = geo.lathe([(w, 0), (w * 0.9, L * 0.7), (0, L)], 6); m.raw((v, t, u), 'glow', ['#3a4a90', '#5a3a90', '#2a6a90'][i % 3], smooth=False)
    m.bake = dict(ground=False, rays=2)


@model('wild')
def village(m):
    r = np.random.default_rng(5)
    for i in range(9):
        a = i * 2.4; d = 6 + i * 3
        with m((math.cos(a) * d, 0, math.sin(a) * d), (0, r.uniform(0, 360), 0)):
            m.box((0, 1.5, 0), (6, 5, 5), 'plaster', '#e0d0b0'); m.prism([(-3, 0), (3, 0), (0, 3)], 6.6, 'shingle', '#a05a40', (0, 4, 0), (0, 90, 0))
            m.quad((0, 2, 2.55), 1.2, 1.2, 'glow', '#c08030'); m.box((1.8, 6, 1), (0.8, 3, 0.8), 'fieldstone')
    m.bake = dict(rays=2)


@model('wild')
def lander(m):
    """A colony lander resting on four legs."""
    m.lathe([(0, 2), (3, 2), (4.5, 3.5), (4.5, 6), (3, 9), (1.2, 11), (0, 11.3)], (0, 0, 0), 'hull', '#d0ccc4', 20)
    m.cyl((0, 5, 0), 4.55, 0.5, 'gloss', '#c06030', 20, caps=False)
    for i in range(4):
        with m((0, 0, 0), (0, i * 90 + 45, 0)):
            m.tube([(4, 4, 0), (6.5, 0.2, 0)], 0.25, 'steel', MID, 6); m.tube([(3, 2.2, 0), (6.3, 0.4, 0)], 0.15, 'steel', MID, 6); m.cyl((6.5, 0, 0), 0.8, 0.25, 'steel', DARK, 10)
            m.lathe([(0.9, 0.8), (0.5, 2.1)], (1.8, 0, 0), 'steel', DARK, 10)
    antenna(m, (0.6, 10.8, 0), 3, 0.08); ring(m, (0, 6, 0), 4.5, 0.15, 'steel', MID, 20)
    for i in range(8):
        a = i * 0.785 + 0.39; m.box((math.sin(a) * 4.5, 4.2, math.cos(a) * 4.5), (1.0, 1.0, 0.6), 'hull', MID, 0.08, rot=(0, math.degrees(a), 0))
    m.box((0, 4.5, 4.5), (1.6, 2.2, 0.2), 'glow', '#806040'); m.box((0, 1.7, 6.3), (1.6, 0.15, 5), 'deck', '#a0a0a0', rot=(42, 0, 0))


@model('wild')
def hiverib(m):
    """An organic arch spanning a tunnel in Eros, 5 m wide and 3 m high."""
    a = np.linspace(0, math.pi, 16); pts = np.stack([np.cos(a) * 2.6, np.sin(a) ** 0.8 * 3.0 - 0.2, np.sin(a * 3) * 0.15], 1)
    m.tube(pts, 0.16 + 0.14 * np.abs(np.cos(a)) ** 3 + 0.03 * np.sin(a * 9), 'chitin', '#c0a888', 8, flat=1.4, up=(0, 0, 1))
    for i in (2, 5, 10, 13): m.tube([pts[i], pts[i] * [0.93, 0.95, 1] + [0, 0, 0.5]], [0.08, 0.01], 'chitin', '#a08868', 5, caps=False)
    m.bake = dict(rays=6)


# ================================================================== clutter: small things the game scatters
def coil(m, c, r, t, turns=3, col='#202226'):
    a = np.linspace(0, turns * 2 * np.pi, int(turns * 14))
    pts = np.stack([np.cos(a) * r, t + a / 6.283 * t * 1.6, np.sin(a) * r], 1) + c
    m.tube(pts, t, 'gloss', col, 5)


@model('clutter')
def toolbox(m):
    m.box((0, 0.11, 0), (0.5, 0.22, 0.24), 'gloss', '#a83a28', 0.015); m.box((0, 0.16, 0), (0.51, 0.012, 0.25), 'plain', '#202020')
    m.tube([(-0.12, 0.22, 0), (-0.1, 0.27, 0), (0.1, 0.27, 0), (0.12, 0.22, 0)], 0.012, 'steel', STEEL, 5)
    for s in (-1, 1): m.box((s * 0.16, 0.16, 0.125), (0.04, 0.06, 0.01), 'steel', STEEL)


@model('clutter')
def canisters(m):
    for i, (x, z, h, c) in enumerate(((-0.14, 0, 0.7, '#6a7a88'), (0.12, 0.04, 0.55, '#b08a40'), (0.0, -0.16, 0.8, '#5a6a58'))):
        m.lathe([(0, 0), (0.11, 0), (0.12, 0.03), (0.12, h - 0.1), (0.08, h - 0.02), (0.03, h), (0.03, h + 0.06), (0, h + 0.06)], (x, 0, z), 'gloss', c, 12)
        m.cyl((x, h * 0.6, z), 0.123, 0.06, 'plain', '#d8d8d0', 12, caps=False); m.cyl((x, h + 0.06, z), 0.05, 0.015, 'steel', '#a03020', 8)


@model('clutter')
def casebox(m):
    m.box((0, 0.2, 0), (0.6, 0.4, 0.4), 'gloss', '#4e5a50', 0.03); m.box((0.05, 0.52, 0), (0.45, 0.24, 0.34), 'gloss', '#6a6e74', 0.025, rot=(0, 12, 0))
    for x in (-0.2, 0, 0.2): m.box((x, 0.2, 0), (0.04, 0.41, 0.42), 'gloss', '#3e4a40')
    m.box((0.1, 0.25, 0.212), (0.12, 0.07, 0.005), 'plain', '#d0c8b0')


@model('clutter')
def cablecoil(m):
    coil(m, (0, 0, 0), 0.22, 0.022, 4)
    m.tube([(0.22, 0.02, 0), (0.4, 0.02, 0.15), (0.6, 0.02, 0.05), (0.8, 0.02, 0.2)], 0.02, 'gloss', '#202226', 5, n=10)
    m.box((0.84, 0.03, 0.22), (0.1, 0.06, 0.06), 'gloss', '#c08a30', rot=(0, -30, 0))


@model('clutter')
def duffel(m):
    v, t, u = geo.ellipsoid((0, 0.16, 0), (0.36, 0.17, 0.18), 14, 8); v = v + (geo.noise3(v * 9, 4) * 0.015)[:, None]; v[:, 1] = np.maximum(v[:, 1], 0.01)
    m.raw((v, t, u), 'linen', '#5a6470')
    for s in (-1, 1): m.tube([(s * 0.14, 0.05, 0.17), (s * 0.14, 0.3, 0.1), (s * 0.05, 0.4, 0), (s * 0.14, 0.3, -0.1), (s * 0.14, 0.05, -0.17)], 0.012, 'linen', '#2a2e34', 4, n=10)


@model('clutter')
def bin(m):
    m.lathe([(0, 0), (0.14, 0), (0.17, 0.45), (0.18, 0.46), (0.16, 0.47), (0.13, 0.05), (0, 0.05)], (0, 0, 0), 'steel', '#80868c', 14)
    m.ball((0.03, 0.4, 0), 0.08, 'plain', '#d8d8d0', 6, bump=0.3)


@model('clutter')
def wallbox(m):
    m.box((0, 0, 0.07), (0.4, 0.5, 0.14), 'metal', '#8a9098', 0.015); m.box((0, 0, 0.145), (0.32, 0.42, 0.01), 'metal', '#7a8088')
    m.box((0.1, 0, 0.16), (0.02, 0.1, 0.02), 'steel', STEEL); m.box((-0.08, 0.14, 0.152), (0.04, 0.02, 0.01), 'glow', GREEN); m.box((-0.02, 0.14, 0.152), (0.04, 0.02, 0.01), 'glow', AMBER)
    for x in (-0.1, 0.08): m.tube([(x, -0.25, 0.05), (x, -1.3, 0.05)], 0.02, 'steel', MID, 6)
    m.bake = dict(ground=False)


@model('clutter')
def conduit(m):
    for i, x in enumerate((-0.08, 0, 0.07)): m.tube([(x, -1.4, 0.04), (x, 1.6, 0.04)], 0.025 - i * 0.004, 'steel', [STEEL, '#a08060', MID][i], 6, caps=False)
    for y in (-0.8, 0.2, 1.1): m.box((0, y, 0.04), (0.26, 0.04, 0.08), 'metal', DARK)
    m.box((0, 0.6, 0.06), (0.2, 0.2, 0.12), 'metal', '#8a9098', 0.01)
    m.bake = dict(ground=False)


@model('clutter')
def extinguisher(m):
    m.box((0, 0, 0.01), (0.24, 0.7, 0.02), 'gloss', '#a02820')
    m.lathe([(0, -0.3), (0.07, -0.3), (0.075, -0.28), (0.075, 0.12), (0.04, 0.18), (0.02, 0.2), (0.02, 0.26), (0, 0.26)], (0, 0, 0.1), 'gloss', '#c02820', 12)
    m.box((0.03, 0.27, 0.1), (0.12, 0.02, 0.03), 'gloss', '#202020', rot=(0, 0, 10)); m.tube([(0, 0.22, 0.1), (-0.1, 0.15, 0.12), (-0.1, -0.1, 0.12)], 0.012, 'gloss', '#202020', 5, n=8)
    m.bake = dict(ground=False)


@model('clutter')
def wallvent(m):
    m.box((0, 0.5, 0.02), (0.7, 0.4, 0.04), 'metal', '#8a9098', 0.01); m.box((0, 0.5, 0.041), (0.62, 0.32, 0.005), 'plain', '#101214')
    for i in range(7): m.box((0, 0.37 + i * 0.043, 0.05), (0.6, 0.008, 0.04), 'metal', '#9aa0a8', rot=(35, 0, 0))
    m.bake = dict(ground=False)


@model('clutter')
def switchplate(m):
    m.box((0, -0.1, 0.006), (0.08, 0.12, 0.012), 'gloss', '#e0dcd0', 0.003); m.box((0, -0.1, 0.016), (0.015, 0.03, 0.015), 'gloss', '#d0ccc0')
    m.box((0.3, -0.95, 0.006), (0.08, 0.12, 0.012), 'gloss', '#e0dcd0', 0.003)
    m.bake = dict(ground=False)


BOOKS = ['#7a3a30', '#3a5a7a', '#c8b890', '#4a6a48', '#6a4a6a', '#b08040']
@model('clutter')
def books(m):
    r = np.random.default_rng(1); y = 0
    for i in range(6):
        h = r.uniform(0.03, 0.06)
        with m((r.uniform(-.02, .02), y + h / 2, r.uniform(-.02, .02)), (0, r.uniform(-15, 15), 0)):
            m.box((0, 0, 0), (0.26, h, 0.19), 'plain', BOOKS[i], 0.004); m.box((0.006, 0, 0.004), (0.255, h * 0.8, 0.185), 'plain', '#e0d8c4')
        y += h


@model('clutter')
def shoes(m):
    for i, (x, z, a, c) in enumerate(((-0.15, 0, 10, '#5a4030'), (-0.03, 0.03, -5, '#5a4030'), (0.16, -0.02, 25, '#c8c8c0'), (0.27, 0.05, 15, '#c8c8c0'))):
        with m((x, 0, z), (0, a, 0)):
            m.box((0, 0.012, 0), (0.09, 0.024, 0.25), 'plain', '#e0e0d8', 0.01); m.ball((0, 0.045, 0.02), (0.045, 0.04, 0.11), 'leather' if i < 2 else 'linen', c, 10); m.ball((0, 0.07, -0.06), (0.04, 0.05, 0.06), 'leather' if i < 2 else 'linen', c, 8)


@model('clutter')
def basket(m):
    m.lathe([(0, 0), (0.18, 0), (0.22, 0.4), (0.23, 0.42), (0.2, 0.42), (0.17, 0.05), (0, 0.05)], (0, 0, 0), 'carpet', '#b89868', 14)
    m.ball((0, 0.38, 0), (0.2, 0.1, 0.2), 'linen', '#8a9ab0', 10, bump=0.25, seed=2)


@model('clutter')
def plantpot(m):
    m.lathe([(0, 0), (0.13, 0), (0.18, 0.32), (0.2, 0.33), (0.2, 0.37), (0.17, 0.37), (0.16, 0.33), (0, 0.33)], (0, 0, 0), 'plain', '#a8603c', 14)
    crown(m, (0, 0.75, 0), (0.3, 0.4, 0.3), 'oak', 14, 0.45, 5)
    m.tube([(0, 0.3, 0), (0.02, 0.8, 0)], 0.015, 'bark', '#a08060', 4)


@model('clutter')
def toys(m):
    r = np.random.default_rng(3)
    for i in range(7):
        s = r.uniform(0.05, 0.08); m.box((r.uniform(-.25, .25), s / 2 + (0.07 if i > 5 else 0), r.uniform(-.2, .2)), (s, s, s), 'wood', ['#d04030', '#e0b030', '#3a6ab0', '#4a9a50'][i % 4], 0.006, rot=(0, r.uniform(0, 90), 0))
    m.ball((0.3, 0.1, 0.1), 0.1, 'gloss', '#d05040', 12)


@model('clutter')
def backpack(m):
    m.box((0, 0.2, 0), (0.3, 0.4, 0.18), 'linen', '#3a5a8a', 0.06, seg=2); m.box((0, 0.13, 0.1), (0.22, 0.18, 0.07), 'linen', '#c06030', 0.03, seg=2)
    for s in (-1, 1): m.tube([(s * 0.08, 0.36, -0.08), (s * 0.1, 0.2, -0.16), (s * 0.12, 0.04, -0.08)], 0.015, 'linen', '#2a3a5a', 4, n=6)


@model('clutter')
def papers(m):
    r = np.random.default_rng(6)
    for i in range(6): m.box((r.uniform(-.3, .3), 0.004 + i * 0.002, r.uniform(-.25, .25)), (0.21, 0.002, 0.29), 'plain', '#e8e6e0', rot=(0, r.uniform(0, 180), 0))
    m.ball((0.2, 0.04, 0.2), 0.04, 'plain', '#e0ded8', 6, bump=0.35)


@model('clutter')
def rubble(m):
    r = np.random.default_rng(9)
    for i in range(9):
        s = r.uniform(0.04, 0.16)
        with m((r.uniform(-.4, .4), 0, r.uniform(-.3, .3))): rock(m, (s, s * 0.7, s * 0.9), i, col='#a09890', seg=4, ground=True)


@model('clutter')
def candles(m):
    for x, z, h in ((0, 0, 0.3), (0.12, 0.06, 0.2), (-0.1, 0.08, 0.14), (0.03, 0.16, 0.1)):
        m.cyl((x, 0, z), 0.04, h, 'wax', '#e8dcc0', 10); m.ball((x, h + 0.03, z), (0.012, 0.028, 0.012), 'glow', '#ffa040', 6)
        m.cyl((x, 0, z), 0.06, 0.01, 'wax', '#e8dcc0', 10)


@model('clutter')
def twigs(m):
    r = np.random.default_rng(2)
    for i in range(5):
        a = r.uniform(0, 6.28); L = r.uniform(0.3, 0.8); c = np.array([r.uniform(-.3, .3), 0.02, r.uniform(-.3, .3)]); d = np.array([math.cos(a), 0, math.sin(a)]) * L / 2
        m.tube([c - d, c + [0, 0.03, 0], c + d], [0.015, 0.012, 0.005], 'bark', '#c0a890', 4, caps=False)
        m.tube([c + [0, 0.03, 0], c + d * 0.6 + np.array([-d[2], 0.05, d[0]]) * 0.5], [0.008, 0.003], 'bark', '#c0a890', 3, caps=False)


@model('clutter')
def mushrooms(m):
    r = np.random.default_rng(4)
    for i in range(6):
        x, z, s = r.uniform(-.25, .25), r.uniform(-.25, .25), r.uniform(0.6, 1.5)
        m.cyl((x, 0, z), 0.02 * s, 0.12 * s, 'wax', '#e8e0c8', 6, r2=0.015 * s, caps=False)
        m.lathe([(0.02 * s, 0.11 * s), (0.07 * s, 0.11 * s), (0.06 * s, 0.14 * s), (0.03 * s, 0.17 * s), (0, 0.175 * s)], (x, 0, z), 'wax', '#b8402c' if i % 3 else '#c8a070', 10)


@model('clutter')
def stones(m):
    r = np.random.default_rng(12)
    for i in range(6):
        s = r.uniform(0.05, 0.2)
        with m((r.uniform(-.5, .5), 0, r.uniform(-.5, .5))): rock(m, (s, s * 0.6, s * 0.8), 20 + i, col='#989088', seg=4, ground=True)


@model('clutter')
def greeble(m):
    """A cluster of machinery for breaking up a hull, about 2 m across, standing on y=0."""
    r = np.random.default_rng(15)
    for i in range(9):
        w, h, d = r.uniform(.2, .7), r.uniform(.1, .5), r.uniform(.2, .8)
        m.box((r.uniform(-.8, .8), h / 2, r.uniform(-.8, .8)), (w, h, d), 'hull', [MID, DARK, HULL][i % 3], 0.02)
    for z in (-0.5, 0.4): m.tube([(-1, 0.12, z), (1, 0.12, z)], 0.06, 'steel', STEEL, 6)
    m.tube([(0.5, 0, 0.5), (0.5, 1.4, 0.5)], [0.04, 0.01], 'steel', STEEL, 4); m.cyl((-0.4, 0, -0.1), 0.25, 0.6, 'metal', MID, 10)
    m.bake = dict(rays=4)


if __name__ == '__main__':
    a = args(); pv = 'preview' in a; groups = [g for g in a if g in REG] or list(REG)
    for g in groups:
        bl.reset(); ms = []
        for f in REG[g]:
            kit.MICRO = f.__name__ not in ('fighter', 'drone', 'mine', 'village', 'podfar', 'castle')
            m = Model(f.__name__); f(m); ms.append(m)
        export(g, ms, preview=pv, rays=10)
