# Pieces for the long grey beach inside the construct.
import math, random
import numpy as np
from straygeo import *
from kit import piece, family
import art, bl
import strayart3 as sa
import strayscan as ss

DEPS = ('straygeo.py', 'strayscan.py')
CONC = Mat('concrete', '#6e6e6c', sc=0.7)
CONC2 = Mat('boardform', '#5e5e5c', sc=0.6)
RUST = Mat('rust2', '#807870', sc=0.6)
WOOD = Mat('bark2', '#6a6864')
PLANK = Mat('bark2', '#5c5a56')


def _scan(g, src, tris, res, sat=0.15, gain=1.0, k=1.0, **o):
    X = ss.Mix(g); X.add(ss.scan(src, tris, res, sat=sat, gain=gain, **o), sc=k); return X.done()
family('sl_searock', _scan, 'coast_land_rocks_02', 2400, 1024, 0.15, 0.9, cell=1.0, maxpts=120)
family('sl_searock2', _scan, 'coast_rocks_05', 1800, 512, 0.15, 0.9, cell=0.8, maxpts=80)
family('sl_boulder', _scan, 'boulder_01', 700, 512, 0.15, 1.0, cell=0.5, maxpts=50)
family('sl_cliff', _scan, 'coastal_cliff_02', 3500, 1024, 0.15, 0.9, cell=3.0, maxpts=120)
family('sl_twigs', _scan, 'dry_branches_medium_01', 450, 256, 0.3, 1.1, lit='p')
family('sl_stump', _scan, 'tree_stump_02', 1000, 512, 0.25, 1.1, cell=0.5, maxpts=40)


def _rebar(g, R, p, d, n=4, L=0.6, spread=0.3):
    for _ in range(n):
        a = A(p) + (R.uniform(-spread, spread), 0, R.uniform(-spread, spread)); b = a + A(d) * L * 0.5; c = b + (A(d) + (R.uniform(-0.8, 0.8), R.uniform(-0.5, 0.5), R.uniform(-0.8, 0.8))) * L * 0.6
        g.tube(RUST, [a, b, c], 0.012, 4, caps=False)


def _chunk(seed, w, h, d, n=14):
    """A broken lump of concrete."""
    R = np.random.default_rng(seed); from scipy.spatial import ConvexHull
    P = np.sign(R.normal(size=(n, 3))) * R.uniform(0.55, 1, (n, 3)); P[:8] = np.array([[i, j, k] for i in (-1, 1) for j in (-1, 1) for k in (-1, 1)]) * R.uniform(0.7, 1, (8, 3))
    P = P * (w / 2, h / 2, d / 2); I = ConvexHull(P).simplices.copy()
    fn = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]); bad = (fn * P[I[:, 0]]).sum(1) < 0; I[bad] = I[bad][:, ::-1]
    return soup(P, I, 25)


def _rubble(g, seed, r=1.6):
    """Broken slabs and lumps of concrete with rebar."""
    R = random.Random(seed)
    g.add(CONC, _chunk(seed, 2.0, 0.3, 1.4), xf(0, 0.3, 0, 0.3, 0.25, 0.15))
    _rebar(g, R, (0.9, 0.4, -0.3), (1, 0.3, 0), 5, 0.7)
    for i in range(9):
        a = R.uniform(0, 6); d = R.uniform(0.6, r); k = R.uniform(0.2, 0.6)
        g.add(CONC if i % 2 else CONC2, _chunk(seed * 20 + i, k * 1.3, k * 0.7, k), xf(math.cos(a) * d, k * 0.15, math.sin(a) * d, R.uniform(0, 6), R.uniform(-0.4, 0.4)))
family('sl_rubble', _rubble, 1, cell=0.5, maxpts=50); family('sl_rubble2', _rubble, 2, 2.2, cell=0.5, maxpts=50)


def _groyne(g, seed, L=10):
    """A rotting timber groyne running along x."""
    R = random.Random(seed); n = int(L / 1.6)
    for i in range(n + 1):
        x = i * 1.6; h = R.uniform(0.7, 1.5) * (1 - i / n * 0.5)
        g.add(WOOD, stick(R, (x, -1.0, 0), (x + R.uniform(-0.1, 0.1), h, R.uniform(-0.1, 0.1)), 0.14, 0.02, 8, 5, 0.85, 0.1))
        if i < n:
            for j in range(4):
                if R.random() < 0.35 + j * 0.12: continue
                g.add(PLANK, rbox(1.7, 0.22, 0.07), xf(x + 0.8, -0.1 + j * 0.24, 0.16, 0, 0, R.uniform(-0.06, 0.06)))
family('sl_groyne', _groyne, 1, cell=0.8, maxpts=50)


@piece(cell=0.8, maxpts=80)
def sl_wreck(g):
    """The ribs and keel of a wrecked boat, half sunk; keel along z."""
    R = random.Random(6); L = 9
    g.add(WOOD, stick(R, (0, 0.1, -L / 2), (0, 0.1, L / 2), 0.16, 0.01, 6, 6, 0.9, 0.1))
    for i in range(13):
        t = i / 12; z = (t - 0.5) * L * 0.9; w = 1.9 * math.sin(PI * (0.08 + 0.84 * t)) ** 0.7
        for sx in (-1, 1):
            end = R.uniform(0.5, 1.0) if sx > 0 else R.uniform(0.3, 0.9)
            P = [(sx * w * math.sin(a * PI / 2) ** 0.8, 0.1 + 2.0 * (1 - math.cos(a * PI / 2)) * (0.8 + 0.4 * abs(t - 0.5)), z) for a in np.linspace(0, end, 7)]
            g.tube(WOOD, P, 0.06, 5)
    for j in range(5):
        a = 0.15 + j * 0.13
        for sx in (-1, 1):
            t0 = R.uniform(0, 0.4); t1 = t0 + R.uniform(0.25, 0.55); P = []
            for t in np.linspace(t0, t1, 7):
                w = 1.9 * math.sin(PI * (0.08 + 0.84 * t)) ** 0.7
                P.append((sx * (w * math.sin(a * PI / 2) ** 0.8 + 0.06), 0.1 + 2.0 * (1 - math.cos(a * PI / 2)) * (0.8 + 0.4 * abs(t - 0.5)), (t - 0.5) * L * 0.9))
            P = A(P); up = A((sx * 0.1 * (1 - a), 0.24, 0))
            m = grid(np.stack([P, P + up])); two(g, PLANK, m)
    g.add(WOOD, stick(R, (0, 0.1, L / 2), (0, 2.6, L / 2 + 1.2), 0.13, 0.03, 6, 5))
    g.add(WOOD, stick(R, (0, 0, 0.5), (1.2, 4.5, 0.0), 0.12, 0.02, 6, 5, 0.6))


def _hulk(g, seed, w=14, h=30, d=12):
    """The gutted frame of a concrete building: slabs, columns and a few standing walls."""
    R = random.Random(seed); fl = 3.6; n = int(h / fl); nx, nz = max(2, int(w / 4.5)), max(2, int(d / 4.5))
    cut = R.uniform(0.3, 0.7); side = R.choice([-1, 1])
    def alive(i, k):  # how many floors survive over column i
        t = i / nx if side > 0 else 1 - i / nx
        return int(n * (1 - cut * t) * (0.85 + 0.3 * ((i * 7 + k * 3 + seed) % 5) / 5))
    X = lambda i: -w / 2 + w * i / nx; Z = lambda k: -d / 2 + d * k / nz
    for i in range(nx + 1):
        for k in range(nz + 1):
            g.cb(CONC2, X(i), -2, Z(k), 0.7, alive(i, k) * fl + 2 + R.uniform(0, 2.5), 0.7, 0, skip='y')
    for f in range(1, n + 1):
        y = f * fl
        for i in range(nx):
            for k in range(nz):
                if f > min(alive(i, k), alive(i + 1, k + 1)) or R.random() < 0.12: continue
                cx, cz = (X(i) + X(i + 1)) / 2, (Z(k) + Z(k + 1)) / 2; bw, bd = w / nx, d / nz
                if R.random() < 0.08: g.add(CONC, rbox(bw, 0.35, bd), xf(cx, y - 1, cz, 0, 0.5 * R.choice([-1, 1]), 0.3))
                else: g.cb(CONC, cx, y - 0.35, cz, bw + 0.3, 0.35, bd + 0.3, 0)
                for (on, px, pz, ry, L_) in ((k == nz - 1, cx, Z(nz), 0, bw), (k == 0, cx, Z(0), PI, bw), (i == nx - 1, X(nx), cz, PI / 2, bd), (i == 0, X(0), cz, -PI / 2, bd)):
                    if not on or f >= alive(i, k): continue
                    r = R.random()
                    with g.at(px, y, pz, ry):
                        if r < 0.45:
                            g.cb(CONC2, 0, 0, 0, L_, 1.0, 0.3, 0); g.cb(CONC2, -L_ / 2 + 0.6, 1.0, 0, 1.2, fl - 1.35, 0.3, 0)
                            if r < 0.25: g.cb(CONC2, 0.6, fl - 0.9, 0, L_ - 1.2, 0.55, 0.3, 0)
                        elif r < 0.6: g.cb(CONC, 0, 0, 0, L_, fl - 0.35, 0.3, 0)
                        elif r < 0.75: g.cb(CONC2, -L_ * 0.2, 0, 0, L_ * 0.6, 1.0, 0.3, 0)
    # the lift core outlasts the rest
    g.cb(CONC, -side * w * 0.2, -2, 0, 4, h + 6, 4, 0, skip='y')
    g.add(CONC, _chunk(seed, w * 1.3, 6, d * 1.3, 20), T(0, 0, 0))
family('sl_hulk', _hulk, 1, lit='p'); family('sl_hulk2', _hulk, 2, 20, 18, 12, lit='p')


@piece(lit='p')
def sl_stack(g):
    """A snapped industrial chimney."""
    g.lathe(CONC2, 0, -2, 0, [(5, 0), (4.2, 10), (3.2, 40), (3.0, 48)], 14); g.lathe(CONC, 0, -2, 0, [(2.7, 48), (3.0, 48)][::-1] + [(2.6, 40)], 14)
    for y in (15, 30): g.cyl(RUST, 0, y, 0, 4.4 - y * 0.025, 0.8, 14, caps='')


@piece(lit='p')
def sl_jetsam(g):
    """Flotsam on the tide line: a float, a plank, a tin and a length of rope."""
    R = random.Random(3)
    g.add(PLANK, rbox(1.6, 0.05, 0.2), xf(0, 0.03, 0, 0.4, 0, 0.03))
    g.add(PLANK, rbox(0.9, 0.04, 0.15), xf(0.5, 0.03, 0.6, 1.9))
    g.ball(Mat('paint', '#6a5044', 0.6), -0.6, 0.08, 0.5, 0.14, 10, sy=0.85)
    g.add(Mat('paint', '#8a8884', 0.9), _chunk(4, 0.4, 0.15, 0.3), xf(0.7, 0.05, -0.4, 1))
    g.tube(Mat('plain', '#5a5448', 0.9), spline([(-1, 0.02, -0.5), (-0.4, 0.02, -0.3), (-0.2, 0.02, -0.8), (0.4, 0.02, -0.7), (0.6, 0.02, -1.1)], 4), 0.015, 4, caps=False)
    g.add(RUST, cyl(0.08, 0.22, 10), xf(-0.2, 0.07, 0.9, 1, PI / 2))
