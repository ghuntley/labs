"""Shared helpers for the models built for this game.
Models stand on y=0 and face +z. Craft are centred on the origin and fly toward +z."""
import os, sys, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bl
import numpy as np
import geo, kit
from geo import hexc, norm
from kit import Model, export
from pack import args

kit.SCALE.update(hull=3.0, deck=2.0, padded=1.2, grid=4.0, grass=3.0, sand=3, snow=3, cracked=3, regolith=3, rust=2.5, plate=2, corrugated=2.5,
                 tiles=1.5, terrazzo=2, greytiles=2.5, greybrick=2, rooftile=2.5, parquet=2, mud=3)
kit.SHARP |= {'clear', 'petal', 'greybrick', 'rooftile', 'chrome'}
kit.NOAO |= {'clear', 'petal'}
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


def truss(m, a, b, w, n=6, r=0.05, mat='steel', col=STEEL, seg=4):
    """A square lattice girder from a to b."""
    a, b = np.asarray(a, float), np.asarray(b, float); d = norm(b - a)
    u = norm(np.cross(d, [0, 1, 0] if abs(d[1]) < 0.9 else [1, 0, 0])) * w / 2; v = norm(np.cross(d, u)) * w / 2
    C = [u + v, u - v, -u - v, -u + v]
    for c in C: m.tube([a + c, b + c], r, mat, col, seg, caps=False)
    for i in range(n):
        p, q = a + (b - a) * i / n, a + (b - a) * (i + 1) / n
        for k in range(4):
            c0, c1 = C[k], C[(k + 1) % 4]
            m.tube([p + (c0 if i % 2 else c1), q + (c1 if i % 2 else c0)], r * 0.6, mat, col, 3, caps=False)


def run(lite=()):
    a = args(); pv = 'preview' in a; groups = [g for g in a if g in REG] or list(REG)
    only = [g for g in a if g not in REG and g != 'preview']
    for g in groups:
        bl.reset(); ms = []
        for f in REG[g]:
            if only and f.__name__ not in only: continue
            kit.MICRO = f.__name__ not in lite
            m = Model(f.__name__); f(m); ms.append(m)
        if ms: export(g if not only else 'test', ms, preview=pv, rays=10)
