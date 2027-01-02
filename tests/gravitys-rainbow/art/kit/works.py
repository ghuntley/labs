# Underground works and industrial fittings: hewn galleries, rails, jigs, drums and caged lamps.
import math, random
import numpy as np
from town import *
from town import api, LK, lc, two, vaultprof, PROF, facing, centre
from lib_late import crag

RUST = Mat('rust3', '#a09088'); GIRDER = painted('#4a4e4c', 0.6); TIMBER = wood('#5a4634'); RAIL = steel('#6a6660', 0.45)


def horseshoe(hw, h, rise, n=20, foot=0.0):
    """Profile of a gallery: upright walls and a vaulted crown, left to right."""
    return [(-hw - foot, y) for y in np.linspace(0, h, max(2, int(h / 0.8)))[:-1]] + [(px, h + py) for px, py in vaultprof(hw, rise, n)] + [(hw + foot, y) for y in np.linspace(h, 0, max(2, int(h / 0.8)))[1:]]


@api
def gallery_rock(s, mat, hw, h, rise, z0, z1, amp=0.5, step=0.7, seed=1, wrap=0, gaps=(), n=22, lit='lm'):
    """A rough-hewn gallery along z. gaps: [(side, za, zb, top)] openings in the walls (side -1 left, +1 right)."""
    P = A(horseshoe(hw, h, rise, n)); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    zs = list(np.linspace(z1, z0, max(2, int((z1 - z0) / step) + 1)))
    for g in gaps: zs += [g[1], g[2]]
    zs = np.array(sorted(set(round(float(z), 3) for z in zs if z0 <= z <= z1), reverse=True))
    tops = sorted({g[3] for g in gaps})
    if tops:
        Q = [P[0]]
        for a, b in zip(P[:-1], P[1:]):
            for t in (tops if b[1] > a[1] else tops[::-1]):
                if min(a[1], b[1]) + 0.05 < t < max(a[1], b[1]) - 0.05: Q.append(a + (b - a) * (t - a[1]) / (b[1] - a[1]))
            Q.append(b)
        P = A(Q); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    G = np.stack([np.broadcast_to(P[:, 0], (len(zs), len(P))), np.broadcast_to(P[:, 1], (len(zs), len(P))), np.broadcast_to(zs[:, None], (len(zs), len(P)))], -1).astype(float)
    c = A((0, h * 0.6)); d = norm(P - c)
    if wrap:
        a = G[..., 2] / wrap * TAU; rr = wrap / TAU
        Q3 = np.stack([G[..., 0] + np.cos(a) * rr, G[..., 1], np.sin(a) * rr], -1)
    else: Q3 = G
    k = (fbm(Q3 * 0.22, 3, seed) - 0.5) * 3.0 + (fbm(Q3 * 0.9, 2, seed + 3) - 0.5) * 1.2
    k = (k * amp + amp * 0.4) * np.clip(G[..., 1] / 1.0 + 0.3, 0, 1)
    for (sd, za, zb, top) in gaps:
        m = (np.sign(G[..., 0]) == sd) * np.clip(1 - np.maximum(np.maximum(za - G[..., 2], G[..., 2] - zb), 0) / 1.5, 0, 1) * np.clip(1 - (G[..., 1] - top) / 1.5, 0, 1)
        k = k * (1 - m)
    G[..., 0] += d[:, 0] * k; G[..., 1] += d[:, 1] * k
    U, V = np.meshgrid(L, zs)
    m = grid(G, np.stack([U, V], -1), flip=True)
    if gaps:
        C = m.P[m.I].mean(1); keep = np.ones(len(C), bool)
        for (sd, za, zb, top) in gaps: keep &= ~((np.sign(C[:, 0]) == sd) & (C[:, 2] > za) & (C[:, 2] < zb) & (C[:, 1] < top))
        m = Mesh(m.P, m.N, m.UV, m.I[keep])
    s.add(M(mat), m, lit=lit)
    return [tuple(p) for p in P]


@api
def lining(s, mat, hw, h, rise, z0, z1, n=20):
    """A concreted length of gallery."""
    P = horseshoe(hw, h, rise, n); s.tunnel(M(mat), P, z0, z1); return P


@api
def rib(s, mat, hw, h, rise, z, w=0.4, d=0.25, n=14):
    P = horseshoe(hw + 0.6, h, rise + 0.6, n); I = horseshoe(hw - d, h, rise - d, n)
    s.ext(M(mat), P + I[::-1], w, z=z - w / 2, bev=0.02)


@api
def rails(s, x, z0, z1, gauge=1.0, y=0.0, step=0.7, ballast=True, cheap=False):
    """Narrow-gauge track along z."""
    sl = rbox(gauge + 0.6, 0.1, 0.2, 0, skip='y'); ms = []
    for z in np.arange(z0 + step / 2, z1, step): ms.append(sl.xf(xf(x + s.R.uniform(-0.03, 0.03), y + 0.04, z, s.R.uniform(-0.03, 0.03))))
    s.add(wood('#3e3228'), join(ms), lit='vl')
    for sx in (-1, 1):
        px = x + sx * gauge / 2
        s.box(RAIL, px - 0.03, y + 0.15, z0, px + 0.03, y + 0.19, z1, 0, lit='vl')
        s.box(RUST, px - 0.012, y + 0.09, z0, px + 0.012, y + 0.15, z1, 0, skip='yY', lit='vl')
    if ballast:
        s.add(Mat('gravel', '#4a4642'), grid(np.array([[(x + o, y + hh, z) for o, hh in ((-gauge / 2 - 0.9, -0.01), (-gauge / 2 - 0.4, 0.06), (gauge / 2 + 0.4, 0.06), (gauge / 2 + 0.9, -0.01))] for z in (z1, z0)])), lit='vl')


@api
def cagelamp(s, x, y, z, top=None, c=2600, i=6, r=14, **k):
    """Industrial pendant: enamel shade over a caged bulb."""
    top = top or y + 2; sh = enamel('#3a4440')
    s.rod(rubber(), (x, y + 0.2, z), (x, top, z), 0.01, 4, caps=False)
    pr = [(0.32, -0.02), (0.3, 0.03), (0.12, 0.16), (0.05, 0.2), (0.05, 0.3), (0, 0.3)]
    s.lathe(sh, x, y, z, pr, 14); s.lathe(paint('#d8d0c0', 0.5), x, y, z, pr[:4], 14, inside=True)
    s.ball(lampglow(lc(c), 10), x, y - 0.02, z, 0.06, 8, sy=1.3)
    for j in range(4):
        a = j * TAU / 4; s.tube(iron(), [(x + math.cos(a) * q, y + hh, z + math.sin(a) * q) for q, hh in ((0.1, 0.05), (0.1, -0.08), (0.02, -0.15))], 0.006, 3, caps=False)
    if i: return s.spot((x, y - 0.2, z), (0, -1, 0), c, i * LK * 1.6, k.pop('cone', 120), 50, rng=r * 1.6, rad=0.08, **k)


@api
def bulklamp(s, x, y, z, ry=0.0, c=2600, i=3, r=10, **k):
    """Caged bulkhead lamp on a wall facing ry."""
    with s.at(x, y, z, ry):
        s.cyl(iron(), 0, 0, 0, 0.11, 0.06, 10, axis='z'); s.ball(lampglow(lc(c), 9), 0, 0, 0.12, 0.07, 8, sc=(1, 1, 1.3))
        for a in (0, PI / 2):
            with s.at(rz=a): s.tube(iron(), [(-0.1, 0, 0.05), (-0.09, 0, 0.18), (0, 0, 0.25), (0.09, 0, 0.18), (0.1, 0, 0.05)], 0.008, 3, caps=False)
        if i: return s.lamp(0, 0, 0.45, c, i, r=r, rad=0.08, **k)


@api
def drum(s, x, z, y=0.0, c='#4a5244', ry=0.0, lying=False):
    m = enamel(c); pr = [(0, 0), (0.28, 0), (0.29, 0.02), (0.29, 0.28), (0.305, 0.3), (0.29, 0.32), (0.29, 0.58), (0.305, 0.6), (0.29, 0.62), (0.29, 0.88), (0.27, 0.88), (0.27, 0.86), (0, 0.86)]
    with s.at(x, y, z, ry):
        if lying: s.add(m, lathe(pr, 14), xf(0, 0.3, -0.44, rx=PI / 2))
        else: s.add(m, lathe(pr, 14))


@api
def shellring(s, x, y, z, r=0.85, L=3.0, ry=0.0, c='#8a8c88', arc_=TAU, tilt=0.0):
    """An empty cylindrical casing, open at both ends. Axis along local z."""
    m = steel(c, 0.45)
    with s.at(x, y, z, ry, rx=tilt):
        two(s, m, lathe([(r, -L / 2), (r, L / 2)], 20, 0, arc_), Rx(PI / 2))
        for o in np.linspace(-L / 2 + 0.05, L / 2 - 0.05, max(2, int(L / 0.8) + 1)):
            s.add(steel('#6a6c6a', 0.5), torus(r - 0.02, 0.025, 20, 4, 0, arc_), xf(0, 0, o, rx=PI / 2))
        n = int(10 * arc_ / TAU)
        for i in range(n + (1 if arc_ < TAU else 0)):
            a = i * arc_ / n; px, py = math.sin(a) * (r - 0.02), -math.cos(a) * (r - 0.02)
            s.rod(steel('#6a6c6a', 0.5), (px, py, -L / 2), (px, py, L / 2), 0.015, 4, caps=False)


@api
def cradle(s, x, z, ry=0.0, L=3.0, r=0.9, h=1.3, mat=None):
    """A wheeled assembly cradle along local z."""
    m = mat or GIRDER
    with s.at(x, 0, z, ry):
        for sx in (-1, 1):
            s.box(m, sx * 0.6 - 0.06, 0.3, -L / 2, sx * 0.6 + 0.06, 0.45, L / 2, 0.01)
            for sz in (-1, 1):
                s.cyl(iron(), sx * 0.55 - 0.05, 0.2, sz * (L / 2 - 0.4), 0.2, 0.1, 12, axis='x')
        for o in (-L / 2 + 0.4, L / 2 - 0.4):
            s.box(m, -0.7, 0.32, o - 0.06, 0.7, 0.44, o + 0.06, 0.01)
            for sx in (-1, 1): s.beam(m, (sx * 0.6, 0.4, o), (sx * r * 0.95, h, o), 0.1, 0.1)
            s.add(m, torus(r + 0.05, 0.05, 12, 5, -PI / 2, PI / 2), xf(0, h, o, rx=PI / 2))
            s.beam(m, (-0.6, 0.45, o), (0.6, 0.45, o + (0.0)), 0.08, 0.08)
        for sx in (-1, 1): s.beam(m, (sx * 0.6, 0.45, -L / 2 + 0.4), (sx * r * 0.9, h * 0.9, L / 2 - 0.4), 0.05, 0.05, 0)


@api
def jig(s, x, z, ry=0.0, L=4.0, r=1.1, h=1.6):
    """An empty assembly jig: a frame of hoops and stringers."""
    m = GIRDER
    with s.at(x, 0, z, ry):
        for sx in (-1, 1):
            s.ibeam((sx * 1.1, 0.15, -L / 2), (sx * 1.1, 0.15, L / 2), 0.3, m)
            for o in np.linspace(-L / 2 + 0.2, L / 2 - 0.2, 4): s.beam(m, (sx * 1.1, 0.3, o), (sx * r, h, o), 0.12, 0.12)
            s.beam(m, (sx * r, h, -L / 2), (sx * r, h, L / 2), 0.1, 0.14)
        for i, o in enumerate(np.linspace(-L / 2 + 0.2, L / 2 - 0.2, 5)):
            s.torus(m, 0, h, o, r, 0.05, 24, 5, axis='z', **({'a0': 0, 'a1': PI * 1.3} if i == 3 else {}))
            s.beam(m, (-1.1, 0.2, o), (1.1, 0.2, o), 0.1, 0.15)
            for a in (0.6, 2.5, 3.8, 5.7): s.rod(steel(), (math.cos(a) * r, h + math.sin(a) * r, o), (math.cos(a) * (r - 0.2), h + math.sin(a) * (r - 0.2), o), 0.02, 5)
        for a in (1.2, 1.9, 4.7): s.rod(m, (math.cos(a) * r, h + math.sin(a) * r, -L / 2), (math.cos(a) * r, h + math.sin(a) * r, L / 2), 0.03, 5)


@api
def gantry(s, hw, y, z, mat=None, hook=3.0, hx=0.0):
    """Overhead travelling crane across a gallery."""
    m = mat or painted('#6a5a30', 0.6)
    for o in (-0.5, 0.5): s.ibeam((-hw, y, z + o), (hw, y, z + o), 0.6, m)
    s.cb(m, hx, y + 0.3, z, 1.4, 0.6, 1.5, 0.03); s.cyl(iron(), hx - 0.5, y + 1.0, z, 0.25, 1.0, 10, axis='x')
    for o in (-0.12, 0.12): s.rod(iron(), (hx + o, y, z), (hx + o, y - hook, z), 0.015, 4, caps=False)
    s.cb(m, hx, y - hook - 0.4, z, 0.4, 0.45, 0.25, 0.03); s.add(iron(), torus(0.15, 0.04, 10, 5, 0, 4.5), xf(hx, y - hook - 0.6, z, rx=PI / 2))


@api
def catwalk(s, x0, x1, z0, z1, y, mat=None, side=1):
    m = mat or GIRDER
    s.box(Mat('diamond', '#707070'), x0, y - 0.05, z0, x1, y, z1, 0)
    xe = x1 if side > 0 else x0
    s.railing(m, [(xe, z0), (xe, z1)], 1.0, y, 2.5)
    for z in np.arange(z0 + 0.5, z1, 3.0): s.beam(m, (x0 if side > 0 else x1, y - 1.0, z), (xe, y - 0.08, z), 0.08, 0.08, 0)


@api
def spool(s, x, z, ry=0.0, r=0.7, w=0.8):
    with s.at(x, r, z, ry):
        for sx in (-1, 1): s.cyl(Mat('planks', '#8a7050'), sx * w / 2 - 0.03, 0, 0, r, 0.06, 18, axis='x')
        s.cyl(rubber('#202020'), -w / 2, 0, 0, r * 0.7, w, 16, axis='x', caps='')


@api
def cablerun(s, x, y, z0, z1, n=4, span=5.0, sag=0.35):
    zs = np.linspace(z0, z1, max(2, round((z1 - z0) / span) + 1))
    for a, b in zip(zs[:-1], zs[1:]):
        for i in range(n): s.cable(rubber('#141414' if i % 3 else '#3a2a20'), (x, y - i * 0.08, a), (x, y - i * 0.08, b), sag * (0.8 + 0.2 * i), 0.018, 6)
    for a in zs: s.cc(iron(), x, y - n * 0.04, a, 0.12, n * 0.1 + 0.1, 0.05, 0)


@api
def workbench(s, x, z, ry=0.0, w=2.4):
    with s.at(x, 0, z, ry):
        s.cb(Mat('table', '#8a7860'), 0, 0.82, 0, w, 0.08, 0.8, 0.01); s.cb(Mat('planks', '#6a5844'), 0, 0.25, 0, w - 0.2, 0.03, 0.6, 0)
        for sx in (-1, 1):
            for sz in (-1, 1): s.cb(GIRDER, sx * (w / 2 - 0.1), 0, sz * 0.32, 0.07, 0.82, 0.07, 0.005)
    return 0.9


@api
def rubblepile(s, x, z, r=1.5, h=0.6, mat=None, n=14):
    """Broken rock."""
    mat = mat or Mat('hewn', '#a0a0a0'); s.mound(x, z, r, r * 0.8, h, mat, 8)
    for i in range(n):
        a, t = s.R.uniform(0, TAU), s.R.uniform(0.1, 1.1); k = s.R.uniform(0.1, 0.35) * r * 0.7
        s.add(mat, crag(i % 5, 8, 6), xf(x + math.cos(a) * t * r, h * max(0, 1 - t) * 0.8, z + math.sin(a) * t * r * 0.8, a, s=(k, k * 0.7, k)), lit='vl')


@api
def tram(s, x, y, z, ry=0.0, roll=0.0, L=9.0, c='#b8a878', burnt=0.5):
    """A wrecked 1920s tramcar along local z."""
    body = painted(c, 0.7); low = painted('#7a5a3a', 0.7); W = 1.1
    with s.at(x, y, z, ry, rz=roll):
        s.cb(iron('#2a2624'), 0, 0.45, 0, 1.8, 0.3, L - 1.5, 0.02)
        for o in (-1.6, 1.6):
            for sx in (-1, 1): s.cyl(iron(), sx * 0.75 - 0.06, 0.4, o, 0.4, 0.12, 12, axis='x')
        s.cb(Mat('boards2', '#605040'), 0, 0.75, 0, 2.2, 0.1, L, 0.01)
        n = 7
        for sx in (-1, 1):
            s.cb(low, sx * W, 0.85, 0, 0.06, 1.0, L - 2.4, 0.01)
            s.cb(body, sx * W, 2.75, 0, 0.06, 0.3, L - 2.4, 0.01)
            for i in range(n + 1):
                if s.R.random() < burnt * 0.3: continue
                s.cb(body, sx * W, 1.85, -L / 2 + 1.2 + i * (L - 2.4) / n, 0.07, 0.9, 0.1, 0.005)
            s.cb(body, sx * W, 2.3, 0, 0.04, 0.04, L - 2.4, 0)
        for sz in (-1, 1):
            s.add(low, lathe([(W, 0.85), (W, 1.85)], 8, -PI / 2 + (0 if sz > 0 else PI), PI / 2 + (0 if sz > 0 else PI)), T(0, 0, sz * (L / 2 - 0.9)))
            s.add(low, lathe([(W, 0.85), (W, 1.85)], 8, -PI / 2 + (0 if sz > 0 else PI), PI / 2 + (0 if sz > 0 else PI), inside=True), T(0, 0, sz * (L / 2 - 0.9)))
            for a in (-1.3, -0.45, 0.45, 1.3): s.cb(body, math.sin(a) * W, 1.85, sz * (L / 2 - 0.9 + math.cos(a) * W), 0.08, 1.2, 0.08, 0)
            s.cyl(iron(), 0, 1.3, sz * (L / 2 + 0.18), 0.15, 0.1, 10, axis='z' if sz > 0 else '-z')
        prof = [(W + 0.1 - (2 * W + 0.2) * t, 3.05 + 0.35 * math.sin(t * PI)) for t in np.linspace(0, 1, 9)]
        G = np.array([[(px, py, zz) for px, py in prof] for zz in (L / 2, -L / 2)])
        two(s, Mat('rust3', '#807870'), grid(G))
        s.cb(Mat('rust3', '#807870'), 0, 3.35, 0, 1.0, 0.25, L - 3, 0.03)
        s.rod(iron(), (0, 3.6, -1), (0.4, 5.2, 3.5), 0.03, 5)


@api
def lorry(s, x, y, z, ry=0.0, roll=0.0, c='#5a4a3a', tilt=True):
    """A burnt-out army lorry, nose toward +z."""
    m = painted(c, 0.75); d = iron('#2a2624', 0.8)
    with s.at(x, y, z, ry, rz=roll):
        for sx in (-0.45, 0.45): s.cb(d, sx, 0.6, 0, 0.1, 0.2, 5.8, 0)
        for o in (2.0, -1.2, -2.2):
            for sx in (-1, 1):
                s.cyl(d, sx * 0.95 - 0.12, 0.45, o, 0.45, 0.24, 14, axis='x'); s.cyl(m, sx * 0.95 - 0.13, 0.45, o, 0.25, 0.26, 8, axis='x')
        s.cb(m, 0, 0.85, 2.2, 1.1, 0.75, 1.4, 0.08); s.cb(d, 0, 0.9, 2.92, 0.9, 0.6, 0.04, 0)
        for sx in (-1, 1):
            s.add(m, lathe([(0.6, -0.2), (0.6, 0.2)], 8, 0, PI), xf(sx * 0.95, 0.5, 2.0, rz=PI / 2))
            s.add(m, lathe([(0.6, -0.2), (0.6, 0.2)], 8, 0, PI, inside=True), xf(sx * 0.95, 0.5, 2.0, rz=PI / 2))
            s.cb(m, sx * 0.95, 0.85, 0.9, 0.05, 0.8, 1.2, 0.01)
            for o in (0.32, 1.48): s.cb(m, sx * 0.93, 1.65, o, 0.06, 0.6, 0.06, 0)
        s.cb(m, 0, 0.85, 0.3, 1.9, 1.4, 0.05, 0.01); s.cb(m, 0, 2.25, 0.9, 1.95, 0.08, 1.3, 0.03); s.cb(m, 0, 0.85, 1.5, 1.9, 0.8, 0.05, 0.01)
        s.cb(d, 0, 0.7, 3.05, 2.1, 0.15, 0.1, 0.01)
        s.cb(Mat('boards2', '#504438'), 0, 1.0, -1.4, 2.2, 0.1, 3.3, 0.01)
        for sx in (-1, 1):
            s.cb(Mat('boards2', '#504438'), sx * 1.08, 1.1, -1.4, 0.05, 0.5, 3.3, 0)
        for i, o in enumerate((0.1, -0.9, -1.9, -2.9)):
            if tilt or i < 2: s.tube(d, [(-1.08, 1.6, o), (-1.08, 2.5, o), (-0.7, 2.85 - (0.3 if i == 2 else 0), o), (0.7, 2.85, o + (0.2 if i == 2 else 0)), (1.08, 2.5, o), (1.08, 1.6, o)], 0.02, 4)
        s.cb(Mat('boards2', '#504438'), 0, 1.1, -3.03, 2.2, 0.5, 0.05, 0)


@api
def brickstack(s, x, z, ry=0.0, w=1.6, h=1.2, d=0.8, mat=None):
    """Salvaged bricks stacked by the clearance gangs."""
    mat = mat or Mat('rbrick', '#b0a098')
    with s.at(x, 0, z, ry):
        s.cb(mat, 0, 0, 0, w, h, d, 0.01, skip='y')
        b = rbox(0.24, 0.07, 0.12, 0, skip='y')
        s.add(mat, join([b.xf(xf(s.R.uniform(-w / 2 + 0.1, w / 2 - 0.1), h + 0.035, s.R.uniform(-d / 2 + 0.06, d / 2 - 0.06), s.R.uniform(-0.3, 0.3))) for _ in range(10)]))
        s.add(mat, join([b.xf(xf(s.R.uniform(-w / 2, w / 2), 0.035, d / 2 + s.R.uniform(0.1, 0.5), s.R.uniform(0, 3))) for _ in range(6)]))


@api
def signpost(s, x, z, ry, lines, w=2.2, fg='#1a1a1a', bg='#d8d4c4', h=1.6):
    """A hand-painted board on two posts."""
    with s.at(x, 0, z, ry):
        for sx in (-1, 1): s.cb(wood('#5a4a38'), sx * (w / 2 - 0.2), 0, -0.06, 0.1, h + 0.6, 0.1, 0.005)
        hh = w * 0.5; s.cc(wood('#5a4a38'), 0, h + 0.6 - hh / 2, 0.0, w, hh, 0.04, 0.005)
        s.panel(art.M(pics.notice(lines, fg, bg, 'cond', (768, 384), True, 0.8)), 0, h + 0.6 - hh / 2, 0.025, w - 0.04, hh - 0.04)
