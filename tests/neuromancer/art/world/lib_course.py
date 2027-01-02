# Stations, sentries, gates and obstacles for the courses.
import math, random
import numpy as np
from craftlib import *
from craftlib import mirror
from kit import piece as _piece, family as _family
from lib_late import crag

DEPS = ('craftlib.py',)
def piece(**k): return _piece(**{'free': 1, 'ground': False, 'maxpts': 40, 'lods': ((0.45, 0.03), (0.18, 0.08)), **k})
def family(n, f, *a, **k): _family(n, f, *a, **{'free': 1, 'ground': False, 'maxpts': 40, 'lods': ((0.45, 0.03), (0.18, 0.08)), **k})
def lit(e=5.0, c='#40e0ff'): return glow(c, e)
RED = '#ff3050'


def gem(r=1.0, h=1.4, n=6, girdle=0.0):
    prof = [(0, -h), (r, -girdle)] + ([(r, girdle)] if girdle else []) + [(0, h)]
    return lathe(prof, n, angle=5)


def ico(sub=1):
    t = (1 + 5 ** 0.5) / 2
    V = norm(A([(-1, t, 0), (1, t, 0), (-1, -t, 0), (1, -t, 0), (0, -1, t), (0, 1, t), (0, -1, -t), (0, 1, -t), (t, 0, -1), (t, 0, 1), (-t, 0, -1), (-t, 0, 1)]))
    F = np.array([(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)])
    for _ in range(sub):
        V = list(V); cache = {}; out = []
        def mid(a, b):
            k = (min(a, b), max(a, b))
            if k not in cache: cache[k] = len(V); V.append(norm(V[a] + V[b]))
            return cache[k]
        for a, b, c in F:
            ab, bc, ca = mid(a, b), mid(b, c), mid(c, a); out += [(a, ab, ca), (b, bc, ab), (c, ca, bc), (ab, bc, ca)]
        V, F = A(V), np.array(out)
    return V, F


def facets(V, F, R, inset=0.12, depth=(0.05, 0.25), r=1.0):
    """Each face of a polyhedron raised into its own bevelled tile."""
    P, I = [], []
    for f in F:
        q = V[f] * r; c = q.mean(0); n = norm(c); d = R.uniform(*depth) * r; o = len(P); k = len(f)
        inner = c + (q - c) * (1 - inset); top = c + (q - c) * (1 - inset * 2.2) + n * d
        P += list(inner - n * 0.05 * r) + list(inner) + list(top)
        for j in range(k):
            a, b = j, (j + 1) % k
            for l in (0, k): I += [(o + l + a, o + l + b, o + l + k + b), (o + l + a, o + l + k + b, o + l + k + a)]
        for j in range(1, k - 1): I.append((o + 2 * k, o + 2 * k + j, o + 2 * k + j + 1))
    P, I = A(P), np.array(I)
    m = soup(P, I, 20)
    return m


def edges_of(V, F):
    E = set()
    for f in F:
        for i in range(len(f)): a, b = int(f[i]), int(f[(i + 1) % len(f)]); E.add((min(a, b), max(a, b)))
    return sorted(E)


def cage(g, mat, V, F, r, w, n=4):
    g.add(mat, join([tube([V[a] * r, V[b] * r], w, n, caps=False) for a, b in edges_of(V, F)]))


def arcband(r0, r1, d, a0, a1, n=12, bev=0.0):
    """A curved slab in the xy plane."""
    return prism(np.vstack([arc(r1, a0, a1, n), arc(r0, a1, a0, n)]), d, bev)


# ------------------------------------------------------------------ gates and pickups
@piece(aor=0.6)
def c_gate(g):
    """Matrix gate of radius 5: a slender machined hoop with four clamp nodes and a hairline of light."""
    dk = Mat('brushed', '#2c3038', 0.3, 1.0); sh = Mat('clean', '#b4bac4', sc=0.6)
    g.add(dk, arcband(5.06, 5.2, 0.22, 0, TAU, 72))
    g.add(lit(3), arcband(5.02, 5.06, 0.08, 0, TAU, 72))
    for i in range(4):
        a = i * TAU / 4 + PI / 4
        g.add(sh, arcband(5.24, 5.36, 0.3, a + 0.12, a + 0.62, 8, 0.02))
        g.add(dk, arcband(5.3, 5.34, 0.12, a + 0.75, a + 1.45, 10))
        g.add(lit(2.5), arcband(5.4, 5.43, 0.06, a + 0.8, a + 1.1, 6))
        with g.at(rz=a):
            g.add(dk, prism([(4.92, 0), (5.15, -0.2), (5.75, -0.12), (6.05, 0), (5.75, 0.12), (5.15, 0.2)], 0.5, 0.04))
            g.add(sh, prism([(5.3, -0.16), (5.8, -0.08), (5.8, 0.08), (5.3, 0.16)], 0.62, 0.03))
            g.add(lit(5), prism([(5.0, 0), (5.2, -0.07), (5.2, 0.07)], 0.54))
            g.cc(dk, 5.5, 0, 0, 0.12, 0.1, 1.3, 0.02)
            for s in (-1, 1): g.cc(lit(4), 5.5, 0, s * 0.66, 0.08, 0.06, 0.04, 0)


@piece(aor=0.6)
def c_ring(g):
    """Navigation ring of radius 5: four compact beacons holding a faint hoop."""
    sh = enamel('#c8c8c0'); dk = iron('#30343a')
    for i in range(4):
        a = i * TAU / 4 + PI / 4
        with g.at(rz=a):
            g.add(sh, hard([sec(z, [(0, 1), (1, 0.3), (0.8, -1), (0, -1)], w, w, 0, 5.3) for z, w in ((-0.4, 0.06), (-0.2, 0.16), (0.2, 0.16), (0.4, 0.08))], 0.02))
            g.add(dk, arcband(5.12, 5.2, 0.16, -0.16, 0.16, 6)); g.add(lit(5), arcband(5.07, 5.12, 0.1, -0.14, 0.14, 6))
            g.rod(dk, (5.45, 0, 0), (5.9, 0, 0.2), 0.02, 4); g.ball(lit(6), 5.9, 0, 0.2, 0.06, 6)
        g.add(lit(2), arcband(5.13, 5.16, 0.04, a + 0.25, a + TAU / 4 - 0.25, 14))


@piece(aor=0.6)
def c_sqgate(g):
    """Square docking gate, half width 5."""
    dk = Mat('hull2', '#50545a'); sh = enamel('#b89030')
    for i in range(4):
        with g.at(rz=i * PI / 2):
            g.add(sh, prism([(5.0, 3.4), (5.0, 5.0), (3.4, 5.0), (3.4, 5.25), (5.25, 5.25), (5.25, 3.4)], 0.3, 0.03))
            g.add(lit(4), prism([(4.92, 3.5), (4.92, 4.92), (3.5, 4.92), (3.5, 5.0), (5.0, 5.0), (5.0, 3.5)], 0.14))
            g.cc(dk, 5.12, 0, 0, 0.1, 6.8, 0.1, 0.02); g.cc(lit(2), 5.06, 0, 0, 0.03, 6.0, 0.05, 0)
            g.cc(dk, 5.35, 5.35, 0, 0.4, 0.4, 0.7, 0.05); g.ball(lit(5), 5.35, 5.35, 0.38, 0.1, 8)


@piece(aor=0.3, nolod=1)
def c_bit(g):
    """A packet of data."""
    g.add(lit(5), gem(0.42, 0.7, 4)); chr_ = chrome('#d0d8e0', 0.15)
    g.add(chr_, lathe([(0.62, -0.04), (0.7, 0), (0.62, 0.04), (0.56, 0), (0.62, -0.04)], 4, angle=5))
    for s in (-1, 1): g.add(chr_, gem(0.12, 0.14, 4), T(0, s * 0.95, 0))
    V = A([(0.6, 0, 0), (0, 0, 0.6), (-0.6, 0, 0), (0, 0, -0.6), (0, 0.95, 0), (0, -0.95, 0)])
    cage(g, lit(3), V, [(i, (i + 1) % 4, 4) for i in range(4)] + [(i, (i + 1) % 4, 5) for i in range(4)], 1.0, 0.018, 3)


@piece(aor=0.3)
def c_cell(g):
    """A power cell pickup for the physical courses."""
    st = steel('#b0b4b8', 0.3)
    g.cyl(lit(5), 0, -0.45, 0, 0.26, 0.9, 12, caps='')
    for s in (-1, 1):
        g.lathe(st, 0, 0, 0, [(0, -0.75), (0.2, -0.75), (0.36, -0.62), (0.36, -0.45), (0.26, -0.42)] if s < 0 else [(0.26, 0.42), (0.36, 0.45), (0.36, 0.62), (0.2, 0.75), (0, 0.75)], 12, angle=30)
    for i in range(4): a = i * PI / 2; g.rod(st, (math.cos(a) * 0.32, -0.45, math.sin(a) * 0.32), (math.cos(a) * 0.32, 0.45, math.sin(a) * 0.32), 0.03, 5)
    g.torus(st, 0, 0, 0, 0.55, 0.03, 24, 5)


@piece(aor=0.3)
def c_coin(g):
    """An old gold coin."""
    gd = gold('#e0b050', 0.25)
    zlathe(g, gd, [(0, -0.06), (0.8, -0.06), (0.85, -0.1), (1, -0.1), (1, 0.1), (0.85, 0.1), (0.8, 0.06), (0, 0.06)], n=32, angle=30)
    for s in (-1, 1):
        pts = [(math.cos(i * TAU / 16) * (0.6 if i % 2 == 0 else 0.25), math.sin(i * TAU / 16) * (0.6 if i % 2 == 0 else 0.25)) for i in range(16)]
        g.ext(gd, pts, 0.05, z=0.05 if s > 0 else -0.1, bev=0.015)
    g.add(lit(3, '#ffc040'), torus(1.02, 0.03, 32, 4), Rx(PI / 2))


# ------------------------------------------------------------------ matrix hazards and foes
def _mine(g, seed):
    """Black ice: a knot of armoured facets around a burning heart. Radius 1."""
    R = random.Random(seed); V, F = ico(1 if seed % 2 else 0)
    if seed == 3: V = norm(V * (1, 1.3, 1))
    g.add(lit(5, RED), soup(V * 0.72, F, 10))
    g.add(Mat('brushed', '#23262e', 0.25, 1.0, y=1.0), facets(V, F, R, 0.1, (0.08, 0.3), 0.8))
    for i in R.sample(range(len(V)), 8):
        d = V[i]; g.rod(chrome('#9098a8', 0.2), d * 0.8, d * R.uniform(1.2, 1.45), 0.07, 5, 0.005)
for i in range(3): family(f'c_mine{i}', _mine, i + 1, aor=0.6)


@piece(aor=0.6)
def c_orbmine(g):
    """A corrupted custodial sphere."""
    g.ball(lit(4, RED), 0, 0, 0, 0.7, 20)
    dk = Mat('brushed', '#2a2c34', 0.25, 1.0)
    for i in range(6):
        a = i * TAU / 6; g.add(dk, lathe([(math.cos(t), math.sin(t)) for t in np.linspace(-1.2, 1.2, 9)], 5, a + 0.08, a + TAU / 6 - 0.08))
        g.add(dk, lathe([(math.cos(t) * 0.9, math.sin(t) * 0.9) for t in np.linspace(-1.2, 1.2, 9)], 5, a + 0.08, a + TAU / 6 - 0.08, inside=True))
    g.torus(chrome('#a0a8b8', 0.2), 0, 0, 0, 1.12, 0.04, 32, 6); g.torus(lit(5, RED), 0, 0, 0, 1.2, 0.015, 32, 4)


@piece(aor=0.6)
def c_sentry(g):
    """Killer ice: an eye in a black carapace, looking toward +z. Radius about 1."""
    dk = Mat('brushed', '#1e2028', 0.22, 1.0, y=1.0); sh = Mat('clean', '#6a6e78', sc=0.4)
    g.ball(Mat('brushed', '#15161c', 0.3, 1.0), 0, 0, 0, 0.55, 20)
    zlathe(g, chrome('#b0b8c8', 0.15), [(0.42, 0.35), (0.46, 0.5), (0.36, 0.62), (0.28, 0.58)], n=24, angle=30)
    g.add(lit(9, RED), sphere(0.3, 16, 8, t0=0.3), T(0, 0, 0.36) @ Rx(PI / 2))
    g.add(paint('#050505', 0.2), gem(0.1, 0.2, 4), xf(0, 0, 0.66, s=(0.5, 1, 0.3)))
    for i in range(5):
        a = i * TAU / 5
        B = Body([(-1.1, 0.05, 0.05, 0.2), (-0.5, 0.3, 0.12, 0.62), (0.1, 0.34, 0.12, 0.72), (0.6, 0.2, 0.08, 0.62), (1.0, 0.02, 0.02, 0.42)], 0.8)
        g.add(dk if i % 2 else sh, B.skin(nz=12, na=10), Rz(a))
        g.add(lit(5, RED), tube(B.line(-0.8, 0.8, PI / 2, 10, 0.01), 0.02, 4, caps=False), Rz(a))
    g.rod(dk, (0, 0, -0.5), (0, 0, -1.6), 0.15, 8, 0.01)


@piece(aor=0.5)
def c_sentryring(g):
    dk = Mat('brushed', '#2a2c34', 0.25, 1.0)
    for i in range(3):
        a = i * TAU / 3
        g.add(dk, arcband(1.05, 1.25, 0.18, a + 0.15, a + TAU / 3 - 0.15, 10, 0.03)); g.add(lit(6, RED), arcband(1.0, 1.05, 0.08, a + 0.2, a + TAU / 3 - 0.2, 10))
        with g.at(rz=a + 1.0): g.add(chrome('#a0a8b8', 0.2), prism([(1.2, -0.15), (1.75, 0.25), (1.2, 0.15)], 0.06, 0.02))


@piece(aor=0.5)
def c_leech(g):
    """Glitch system: a glittering leech of shifting planes, head toward +z."""
    R = random.Random(4); dk = Mat('brushed', '#202430', 0.15, 1.0)
    n = 11
    for i in range(n):
        t = i / (n - 1); z = 1.3 - t * 2.8; r = 0.55 * math.sin(min(1, t * 1.15 + 0.12) * PI) ** 0.7 + 0.05
        for j in range(5):
            a = j * TAU / 5 + i * 0.5; L = 0.5 + r
            leaf = gem(r * 0.45, L * 0.5, 4).xf(Sc(1, 1, 0.12))
            M = T(math.cos(a) * r * 0.6, math.sin(a) * r * 0.6, z) @ Rz(a - PI / 2) @ Rx(-PI / 2 + 0.45) @ Rx(PI) @ Ry(PI / 2)
            g.add(lit(R.uniform(2, 6), RED) if (i + j) % 3 else dk, leaf, M)
    g.add(dk, Body([(-1.5, 0.02, 0.02), (-0.5, 0.2, 0.2), (0.6, 0.25, 0.25), (1.3, 0.1, 0.1)]).skin(nz=12, na=8))
    g.torus(lit(8, RED), 0, 0, 1.35, 0.22, 0.05, 16, 5, axis='z')
    for i in range(8): a = i * TAU / 8; g.rod(chrome(), (math.cos(a) * 0.22, math.sin(a) * 0.22, 1.35), (math.cos(a) * 0.08, math.sin(a) * 0.08, 1.6), 0.03, 4, 0.003)


@piece(aor=4)
def c_core(g):
    """The shared core of a raid. Radius 10."""
    R = random.Random(9); V, F = ico(2)
    g.add(lit(6, RED), soup(V * 7.6, F, 10))
    g.add(Mat('hull2', '#2c3038', sc=2.5, y=1.0), facets(V, F, R, 0.09, (0.06, 0.22), 8.2))
    V0, F0 = ico(0)
    for d in V0:
        with g.at(m=align(d * 8, d * 20)):
            g.add(Mat('clean', '#80868f', sc=2), lathe([(1.6, 0), (1.4, 1.5), (0.7, 2.2), (0.5, 4), (0, 6.5)], 6, angle=20), Rx(PI / 2))
            g.add(lit(8, RED), torus(1.0, 0.12, 12, 4), T(0, 0, 2.0) @ Rx(PI / 2))
    cage(g, lit(4, RED), V0, F0, 11.5, 0.07, 4)


@piece(aor=3)
def c_corering(g):
    """Gimbal ring of radius 16."""
    dk = Mat('hull', '#40444c', sc=2); sh = Mat('clean', '#9098a4', sc=2)
    for i in range(12):
        a = i * TAU / 12
        g.add(dk if i % 2 else sh, arcband(15.4, 16.6, 1.6 if i % 2 else 1.0, a + 0.03, a + TAU / 12 - 0.03, 6, 0.1))
        g.add(lit(6, RED), arcband(15.25, 15.4, 0.5, a + 0.06, a + TAU / 12 - 0.06, 6))
        if i % 3 == 0:
            with g.at(rz=a): g.cc(sh, 16.6, 0, 0, 2.4, 2.0, 2.6, 0.2); g.cc(lit(6, RED), 17.85, 0, 0, 0.1, 1.2, 1.6, 0)


@piece(aor=1)
def c_emitter(g):
    """Emitter at the end of a trace beam, firing along +y."""
    dk = Mat('hull2', '#30343c', sc=0.8); sh = Mat('clean', '#8a909a', sc=0.8)
    g.lathe(dk, 0, 0, 0, [(0, -3), (1.2, -2.4), (2.0, -1), (2.0, 0.5), (1.4, 1.2), (1.0, 1.2), (0.8, 0.6), (0, 0.6)], 8, angle=20)
    g.add(lit(10, RED), disc(0.85, 12), T(0, 0.7, 0))
    for i in range(4):
        with g.at(ry=i * PI / 2): g.add(sh, prism([(1.6, -1.5), (2.8, -0.5), (2.6, 1.5), (1.2, 3.2), (1.5, 1.0)], 0.4, 0.06)); g.cc(lit(5, RED), 2.75, 0.4, 0, 0.1, 1.4, 0.44, 0)


# ------------------------------------------------------------------ space
@piece(aor=14, lods=((0.5, 0.02), (0.25, 0.05)))
def c_freeside(g):
    """Freeside: a blunt white spindle 200 units long, Villa Straylight grown over the +z tip."""
    R = random.Random(31)
    H = [Mat('clean', c, sc=6) for c in ('#d8d6d0', '#c4c4c0', '#b0b2b4')] + [Mat('hull', '#8a8e94', sc=5), Mat('hull2', '#5a5e66', sc=4)]
    prof = lambda z: 24 * max(0.0, 1 - (abs(z) / 100) ** 3.0) ** 0.55
    zs = np.linspace(-99, 99, 67)
    g.add(H[0], shade(lathe([(max(0.6, prof(z)), z) for z in zs], 64), lambda P, N: 0.85 + 0.25 * fbm(P * 0.05, 3, 2)), Rx(PI / 2))
    for z in range(-80, 61, 10):
        r = prof(z); m = H[3] if z % 20 else H[4]
        zlathe(g, m, [(r * 0.99, z - 1.3), (r + 0.7, z - 0.9), (r + 0.7, z + 0.9), (r * 0.99, z + 1.3)], n=64, angle=30)
        if z % 20 == 0: zlathe(g, glow('#ffe0b0', 2.5), [(r + 0.72, z - 0.15), (r + 0.72, z + 0.15)], n=64)
    glassm = Mat('plain', '#1a2a3a', 0.08, 0.9)
    for i in range(8):
        a = i * TAU / 8
        with g.at(rz=a):
            # longitudinal spine
            P = [(prof(z) + 0.3, 0, z) for z in np.linspace(-88, 66, 30)]; g.sweep(H[4], rrect(1.4, 1.6, 0.3, 1), P, closed=True, up=(0, 1, 0))
            for j, z in enumerate(range(-65, 60, 10)):
                r = prof(z); kind = (i + j // 3) % 4
                F = np.array([[0, 0, 1, r - 0.6], [1, 0, 0, 0], [0, 1, 0, z], [0, 0, 0, 1.0]])  # x around the hull, y along it, z outward
                with g.at(m=F):
                    w = r * 0.3
                    if kind == 0:   # long glazed gallery
                        g.box(H[1], 1.5, -3.6, 0, w * 2, 3.6, 0.8, 0.2); g.box(glassm, 2.2, -3.0, 0.8, w * 2 - 0.7, 3.0, 1.0, 0)
                        for q in range(6): g.box(glow(R.choice(['#ffd8a0', '#a0d0ff', '#ffe8c0']), 1.6), 2.6 + q * (w * 2 - 4) / 6, -2.6, 1.0, 3.0 + q * (w * 2 - 4) / 6, 2.6, 1.03, 0)
                    elif kind == 1: greeble(g, R, 1.5, -3.6, w * 2, 3.6, 16, H, (0.3, 1.8), (0.8, 3.0), 0, [glow('#ffd8a0', 3), glow('#ff4030', 4)])
                    elif kind == 2:
                        g.add(H[2], sphere(3.2, 16, 8, 0.5, t0=0), T(w, 0, 0) @ Rx(PI / 2)); g.torus(glow('#a0d0ff', 2), w, 0, 0.3, 3.3, 0.12, 20, 4, axis='z')
                        for q in (-1, 1): g.cyl(H[3], w + q * 4.5, 0, 0, 1.0, 1.5, 10, axis='z', caps='t')
                    else:
                        for q in range(4): g.box(H[(q + i) % 3], 1.5 + q * w / 2, -3.5, 0, 1.2 + (q + 1) * w / 2, 3.5, 0.4 + 0.3 * (q % 2), 0)
                        g.box(H[4], 1.5, -0.4, 0, w * 2, 0.4, 1.0, 0)
            if i % 2:
                for z in (-40, 0, 40):   # mirror and radiator arrays
                    with g.at(4, 0, 0):
                        g.rod(H[3], (18, 0, z), (42, 0, z), 0.5, 6)
                        g.box(Mat('solar', sc=4), 24, -0.12, z - 12, 41, 0.12, z + 12, 0)
                        for q in (-12, 0, 12): g.box(H[3], 24, -0.25, z + q - 0.2, 41, 0.25, z + q + 0.2, 0)
                        g.box(H[3], 41, -0.3, z - 12, 41.5, 0.3, z + 12, 0); g.ball(blink('#ff3020', 10, 0.2), 42.3, 0, z, 0.6, 6)
            else:
                for z in (-20, 20):
                    g.cyl(H[1], 23, 0, z, 3, 5, 16, axis='x'); g.cyl(H[4], 28, 0, z, 2, 3, 12, axis='x'); g.add(H[0], sphere(2.4, 12, 8), T(32, 0, z))
    # the public docks at -z
    zlathe(g, H[3], [(0, -122), (3, -122), (3.5, -120), (3.5, -96)], n=20)
    g.torus(H[1], 0, 0, -112, 12, 1.8, 40, 10, axis='z'); g.torus(glow('#ffe0b0', 3), 0, 0, -112, 13.85, 0.2, 40, 4, axis='z')
    for i in range(6):
        a = i * TAU / 6; c, s_ = math.cos(a), math.sin(a); g.rod(H[3], (0, 0, -112), (c * 12, s_ * 12, -112), 0.7, 8)
        g.rod(H[2], (c * 13, s_ * 13, -112), (c * 20, s_ * 20, -112), 0.8, 8); g.ball(blink('#40ff80', 8, 0.3), c * 20.5, s_ * 20.5, -112, 0.6, 6)
    # Villa Straylight
    S = [Mat('concrete', '#8a8070', sc=3), Mat('blocks', '#a09888', sc=2.5), Mat('concrete', '#5a5652', sc=3), Mat('ashlar', '#b0a48c', sc=2.5), Mat('patina', sc=4)]
    core = displace(lathe([(prof(z) * 1.02 + 1.5 if z < 90 else max(0.5, prof(90) + 1.5 - (z - 90) * 0.4), z) for z in np.linspace(62, 128, 23)], 32), 2.5, 0.12, 5, 3)
    g.add(S[2], core, Rx(PI / 2))
    def rad(z): return prof(z) + 1 if z < 90 else max(1, prof(90) + 1 - (z - 90) * 0.4)
    for i in range(150):
        z = R.uniform(64, 122); a = R.uniform(0, TAU); r = rad(z) * R.uniform(0.85, 1.05); s = R.uniform(1.5, 5) * (1.2 - (z - 64) / 100)
        out = norm(A((math.cos(a), math.sin(a), 0.5 + (z - 64) / 40 + R.uniform(-0.3, 0.3))))
        p = A((math.cos(a) * r, math.sin(a) * r, z))
        with g.at(m=align(p, p + out) @ Rx(PI / 2) @ Ry(R.uniform(0, 3))):
            m = R.choice(S[:4]); k = R.random(); h = s * R.uniform(1.2, 3)
            if k < 0.35:
                g.box(m, -s / 2, -s, -s / 2, s / 2, h, s / 2, 0, skip='y'); g.lathe(R.choice(S[2:]), 0, h, 0, [(s * 0.75, 0), (0, s * R.uniform(1, 2.5))], 4, a0=PI / 4, a1=PI / 4 + TAU, angle=10)
            elif k < 0.7:
                g.cyl(m, 0, -s, 0, s * 0.45, h + s, 8, caps=''); g.lathe(R.choice(S[2:]), 0, h, 0, [(s * 0.58, 0), (s * 0.3, s), (0, s * 2.6)], 8, angle=30)
            elif k < 0.85:
                g.cyl(m, 0, -s, 0, s * 0.8, s * 1.6, 12, caps=''); g.add(S[4], sphere(s * 0.8, 12, 6, 0.9, t0=0), T(0, s * 0.6, 0)); h = s * 0.6; s *= 1.6
            else:
                g.box(m, -s, -s, -s * 0.4, s, h * 0.6, s * 0.4, 0, skip='y'); h *= 0.6
                for q in (-1, 0, 1): g.lathe(m, q * s, h, 0, [(s * 0.2, 0), (0, s)], 4, angle=10)
                s *= 0.8
            for q in range(R.randint(1, 3)): g.cc(glow(R.choice(['#ffb860', '#ffc880', '#ff9040']), 4), 0, h * R.uniform(0.2, 0.8), 0, s * 0.14, s * 0.4, s * 1.04, 0)
    zlathe(g, S[2], [(5, 110), (3.5, 122), (1.5, 134), (0.2, 146)], n=8, angle=20)
    for z in (118, 126, 133): g.torus(S[1], 0, 0, z, 5 - (z - 110) * 0.16, 0.4, 8, 4, axis='z')


@piece(aor=8)
def c_dock(g):
    """The private dock of Straylight, mouth toward +z at the origin."""
    R = random.Random(3); st = Mat('concrete', '#7a7268', sc=3); dk = Mat('hull2', '#4a4c50', sc=3); hl = Mat('hull', '#80848a', sc=3); hz = Mat('hazard', sc=3)
    g.ext(st, chamfer_rect(70, 60, 14), 60, z=-60, holes=[chamfer_rect(40, 30, 5)], bev=1.0)
    g.ext(hl, chamfer_rect(48, 38, 7), 4, z=-1, holes=[chamfer_rect(40, 30, 5)], bev=0.5)
    g.add(dk, cap(chamfer_rect(40, 30, 5), -45))
    for z in range(-40, 0, 8):
        g.ext(dk, chamfer_rect(40.5, 30.5, 5), 1.5, z=z, holes=[chamfer_rect(37, 27, 4)])
        for sx in (-1, 1): g.cc(glow('#ffd8a0', 5), sx * 18.4, 0, z + 4, 0.3, 8, 1.0, 0); g.cc(glow('#ffd8a0', 5), 0, sx * 13.4, z + 4, 12, 0.3, 1.0, 0)
    for sx in (-1, 1):
        g.cc(hz, 0, sx * 17, 3.1, 30, 2.5, 0.3, 0); g.cc(hz, sx * 22, 0, 3.1, 2.5, 20, 0.3, 0)
        for sy in (-1, 1):
            g.ball(blink('#ff3020', 14, 0.4), sx * 23, sy * 18, 3.5, 1.0, 8)
            # grappling arms
            a, b, c = A((sx * 30, sy * 22, -5)), A((sx * 42, sy * 30, 20)), A((sx * 34, sy * 24, 45))
            g.ball(dk, *a, 4, 12); g.beam(hl, a, b, 3.5, 3.5, 0.4); g.ball(dk, *b, 3, 12); g.beam(hl, b, c, 2.5, 2.5, 0.3); g.rod(dk, c, c + (-sx * 6, -sy * 4, 6), 1.2, 6, 0.3)
    for i in range(40):
        a = R.uniform(0, TAU); z = R.uniform(-70, -10); r = R.uniform(32, 45); s = R.uniform(5, 14)
        with g.at(math.cos(a) * r, math.sin(a) * r * 0.9, z, R.uniform(-0.4, 0.4), R.uniform(-0.3, 0.3), a):
            m = R.choice([st, Mat('blocks', '#a09888', sc=3), dk]); g.cc(m, 0, 0, 0, s, s, s * 2, 0.5)
            if R.random() < 0.5: g.lathe(m, 0, 0, s, [(s * 0.6, 0), (0, s * 1.8)], 6, axis='z', angle=10)
            g.cc(glow('#ffb860', 4), 0, 0, s * 1.01, s * 0.15, s * 0.5, 0.2, 0)
    greeble(g, R, -30, 20, 30, 28, 20, [dk, hl], (0.5, 3), (1.5, 5)); greeble(g, R, -30, -28, 30, -20, 20, [dk, hl], (0.5, 3), (1.5, 5))
    g.cc(st, 0, 0, -80, 60, 50, 50, 3)


@piece(aor=10, lods=((0.5, 0.02), (0.25, 0.05)))
def c_zion(g):
    """Zion cluster: a patchwork torus about the y axis with shanty growth along its hub."""
    R = random.Random(41)
    C = [Mat('hull', '#8a7c68', sc=3), Mat('mplates2', sc=3), Mat('rust2', '#c0b0a0', sc=3), Mat('corr', '#7a8078', sc=3), Mat('rpaint', sc=3), Mat('container', '#6a7078', sc=2), Mat('sheet', '#8a8478', sc=3)]
    A3 = [enamel('#a83a28'), enamel('#c8a030'), enamel('#3a7040')]
    ir = iron('#3a3836'); win = [glow('#ffc070', 4), glow('#ffb060', 4), glow('#ffe0a0', 3)]
    n = 30
    for i in range(n):
        a = i * TAU / n
        with g.at(math.cos(a) * 30, 0, math.sin(a) * 30, -a):
            r = 5 + R.uniform(-0.6, 1.0); m = R.choice(C)
            if R.random() < 0.7: zlathe(g, m, [(r * 0.9, -3.6), (r, -3.0), (r, 3.0), (r * 0.9, 3.6)], n=14, angle=30)
            else: g.cc(m, 0, 0, 0, r * 1.8, r * 1.7, 6.8, 0.5)
            g.torus(ir, 0, 0, 3.3, r * 0.95, 0.35, 14, 4, axis='z')
            for q in range(5):
                b = R.uniform(0, TAU)
                with g.at(rz=b):
                    w, d, h = R.uniform(1.5, 4), R.uniform(1.5, 4.5), R.uniform(0.4, 2.5)
                    g.cc(R.choice(C + A3), r + h / 2 - 0.3, 0, R.uniform(-1.5, 1.5), h, w, d, 0.1)
            for q in range(R.randint(1, 4)): g.cc(R.choice(win), r + 0.02, R.uniform(-1.5, 1.5), R.uniform(-2.5, 2.5), 0.3, 0.7, 1.0, 0)
            if i % 5 == 0:
                for j, m2 in enumerate(A3): zlathe(g, m2, [(r + 0.08, -1.5 + j), (r + 0.08, -0.5 + j)], n=14)
            if i % 7 == 3: g.rod(ir, (r, 0, 0), (r + 8, 0, 0), 0.15, 4); g.ball(blink('#ff3020', 10, 0.3), r + 8, 0, 0, 0.5, 6)
    for i in range(5):
        a = i * TAU / 5 + 0.3; e = A((math.cos(a) * 27, 0, math.sin(a) * 27))
        g.rod(R.choice(C), e * 0.2, e, 1.3, 10)
        for t in (0.4, 0.6, 0.8): g.rod(ir, e * t, e * (t + 0.03), 1.6, 10)
        g.rod(ir, (0, 10, 0), e * 0.9, 0.15, 4); g.rod(ir, (0, -10, 0), e * 0.9, 0.15, 4)
    y = -40
    while y < 40:
        h = R.uniform(4, 10); r = R.uniform(3, 7.5) * (1.2 if abs(y) < 12 else 0.8)
        g.lathe(R.choice(C), 0, y, 0, [(0, 0), (r * 0.85, 0), (r, 0.8), (r, h - 0.8), (r * 0.85, h), (0, h)], 16, angle=30); y += h * 0.95
    for i in range(60):
        a = R.uniform(0, TAU); yy = R.choice([-1, 1]) * R.uniform(10, 40); d = R.uniform(6, 15); c = A((math.cos(a) * d, yy, math.sin(a) * d))
        with g.at(*c, R.uniform(0, 3), R.uniform(-0.5, 0.5) + (PI / 2 if R.random() < 0.3 else 0)):
            m = R.choice(C + A3[:1] + [C[0]]); s = R.uniform(1.8, 3.6); L = R.uniform(5, 11)
            if R.random() < 0.55: zlathe(g, m, [(0, -L / 2), (s * 0.7, -L / 2), (s, -L / 2 + 0.8), (s, L / 2 - 0.8), (s * 0.7, L / 2), (0, L / 2)], n=12, angle=30)
            else: g.cc(m, 0, 0, 0, s * 1.7, s * 1.7, L, 0.3); s *= 0.85
            g.cc(R.choice(win), 0, 0, R.uniform(-L / 4, L / 4), s * 2.06, 0.6, 1.2, 0)
        g.rod(ir, c, (0, yy * 0.8, 0), 0.5, 6)
    g.torus(C[2], 0, 30, 0, 14, 2.6, 28, 10)
    for i in range(4): a = i * PI / 2; g.rod(ir, (0, 30, 0), (math.cos(a) * 13, 30, math.sin(a) * 13), 0.7, 6)
    for i in range(12): a = i * TAU / 12; g.cc(R.choice(win), math.cos(a) * 16.6, 30, math.sin(a) * 16.6, 0.8, 0.8, 0.8, 0)
    for i, sy in enumerate((1, -1)):
        lattice(g, ir, (0, sy * 38, 0), (0, sy * 58, 0), 2.0, 0.2, 3)
        for k in range(3):
            with g.at(0, sy * (46 + k * 5), 0, k * 1.1 + i): g.cc(Mat('solar', sc=3), 0, 0, 0, 26, 0.2, 4, 0)
        g.ball(blink('#ff3020', 12, 0.25), 0, sy * 58.5, 0, 0.8, 8)
    with g.at(0, 20, 8, rx=1.2): dish(g, enamel('#c8c0b0'), 5)


def _junk(g, seed):
    """Orbital debris about two units across."""
    R = random.Random(seed); hl = Mat('hull', '#9a9a98', sc=0.5, y=1); dk = Mat('hull2', '#5a5c60', sc=0.5); ir = iron('#3a3a3c')
    k = seed % 4
    if k == 0:   # torn hull plate
        u, v = np.meshgrid(np.linspace(-1, 1, 9), np.linspace(-0.7, 0.7, 7)); e = 1 - 0.25 * fbm(np.stack([u * 3, v * 3, u * 0 + seed], -1), 2, seed)
        P = np.stack([u * e, 0.4 * u ** 2 + 0.1 * np.sin(v * 5), v * e], -1); m = grid(P)
        g.add(hl, m); g.add(Mat('rust2', sc=0.5), m.flip())
        for j in (1, 3, 5): g.tube(ir, P[j] - (0, 0.04, 0), 0.04, 4)
        g.tube(rubber(), spline([(0.2, 0, 0), (0.5, -0.4, 0.3), (1.0, -0.5, 0.8)], 5), 0.03, 4)
    elif k == 1:  # dead satellite
        g.cc(Mat('foil', '#d0a850'), 0, 0, 0, 0.8, 0.8, 1.0, 0.06, seg=2)
        with g.at(0, 0.4, 0, rx=0.3): dish(g, enamel('#d0d0c8'), 0.5)
        g.cc(Mat('solar', sc=0.5), 1.3, 0, 0, 1.4, 0.04, 0.7, 0); g.rod(ir, (0.4, 0, 0), (0.7, 0, 0), 0.03)
        with g.at(-0.5, 0, 0, rz=0.7): g.cc(Mat('solar', sc=0.5), -0.5, 0, 0, 0.9, 0.04, 0.7, 0)
        nozzle(g, 0, 0, 0.5, 0.2, 0.3, ir, '#000000', 0.01, 10); g.ball(blink('#ff3020', 8, 0.3), 0.3, -0.42, 0.3, 0.06, 6)
    elif k == 2:  # ruptured tank
        zlathe(g, enamel('#b8b4a8'), [(0, -1.1), (0.4, -1.0), (0.6, -0.7), (0.6, 0.5)], n=18)
        zlathe(g, ir, [(0.57, -0.7), (0.57, 0.5)], n=18, inside=True)
        for z in (-0.5, 0.2): g.torus(dk, 0, 0, z, 0.61, 0.04, 18, 4, axis='z')
        for i in range(9):
            a = i * TAU / 9; c, s_ = math.cos(a), math.sin(a); L = R.uniform(0.1, 0.4)
            m = Mesh([(c * 0.6 - s_ * 0.2, s_ * 0.6 + c * 0.2, 0.5), (c * 0.6 + s_ * 0.2, s_ * 0.6 - c * 0.2, 0.5), (c * (0.62 + L * 0.4), s_ * (0.62 + L * 0.4), 0.5 + L)], [(c, s_, 0)] * 3, [(0, 0), (1, 0), (0.5, 1)], [(0, 1, 2)])
            g.add(Mat('rust2'), m); g.add(Mat('rust2'), m.flip())
        zlathe(g, enamel('#c06020'), [(0.605, -0.3), (0.605, -0.1)], n=18)
    else:         # girder with a crate
        lattice(g, enamel('#b08020'), (-1.3, 0, 0), (1.3, 0.2, 0.1), 0.4, 0.04, 0.45)
        with g.at(0.3, 0.55, 0, 0.3, 0.1): g.cc(Mat('container', '#4a6a7a', sc=0.4), 0, 0, 0, 1.0, 0.7, 0.7, 0.03); g.cc(ir, 0, 0, 0, 1.04, 0.1, 0.74, 0.01)
        g.ball(dk, -0.8, -0.3, 0.1, 0.35, 12)
for i in range(4): family(f'c_junk{i}', _junk, i, aor=0.8)


def _asteroid(g, seed):
    m = crag(seed, 40, 26, 0.35, 1.3); m = displace(m, 0.06, 5, seed, 3); m.UV = m.UV * 3
    g.add(Mat('rock', '#7a7672'), shade(m, lambda P, N: 0.7 + 0.6 * fbm(P * 2, 3, seed)))
family('c_rock0', _asteroid, 11, aor=0.8); family('c_rock1', _asteroid, 12, aor=0.8)


@piece(aor=6)
def c_sat(g):
    """A working relay platform drifting off the flight path."""
    R = random.Random(8); hl = Mat('hull', '#b0b0ac', sc=1.5); dk = Mat('hull2', '#60646a', sc=1.5)
    zlathe(g, hl, [(0, -8), (2.5, -8), (3, -7), (3, 7), (2.5, 8), (0, 8)], n=20, angle=30)
    for z in (-4, 0, 4): g.torus(dk, 0, 0, z, 3.05, 0.25, 20, 5, axis='z')
    lattice(g, steel('#808488'), (-22, 0, 0), (22, 0, 0), 1.2, 0.12, 1.6)
    for sx in (-1, 1):
        for x in (9, 17):
            for sz in (-1, 1): g.cc(Mat('solar', sc=2), sx * x, 0, sz * 6, 7, 0.15, 10, 0)
        g.ball(blink('#ff3020' if sx < 0 else '#30ff60', 12, 0.3), sx * 22.5, 0, 0, 0.5, 8)
    with g.at(0, 3, -3, rx=-0.5): dish(g, enamel('#d8d8d0'), 4.5)
    g.ball(Mat('foil', '#d0a850'), 0, -3.5, 3, 2, 12)
    for i in range(8): a = i * TAU / 8; g.cc(glow('#ffe0b0', 4), math.cos(a) * 3, math.sin(a) * 3, 2, 0.4, 0.4, 1.2, 0)


# ------------------------------------------------------------------ road furniture
@piece(ground=True, aor=0.6)
def c_pylon(g):
    """Gate post for the Freeside road, 3.4 m."""
    w = Mat('fiberglass', '#e8e8e4', r=0.3); k = iron('#30343a')
    g.lathe(k, 0, 0, 0, [(0.4, 0), (0.4, 0.08), (0.2, 0.2), (0, 0.2)], 16, angle=30)
    g.lathe(w, 0, 0.15, 0, [(0.16, 0), (0.12, 1.5), (0.1, 3.0), (0.14, 3.1), (0.14, 3.3), (0, 3.4)], 12)
    for y in (0.6, 1.4, 2.2): g.cyl(lit(6), 0, y, 0, 0.155 - y * 0.02, 0.5, 12, caps='')
    g.ball(lit(8), 0, 3.55, 0, 0.16, 12)


@piece(ground=True, aor=0.6)
def c_post(g):
    """Gilded gate post for Straylight."""
    b = brass('#c09a50', 0.3)
    g.lathe(b, 0, 0, 0, [(0.3, 0), (0.3, 0.06), (0.12, 0.15), (0.06, 0.4), (0.05, 2.6), (0.1, 2.7), (0.16, 2.85), (0, 2.85)], 14)
    for y in (0.8, 1.6, 2.3): g.ball(b, 0, y, 0, 0.09, 10)
    g.lathe(lit(5, '#ffc060'), 0, 2.85, 0, [(0.1, 0), (0.16, 0.15), (0.12, 0.35), (0, 0.45)], 12)
    g.lathe(b, 0, 3.25, 0, [(0.14, 0), (0.03, 0.12), (0, 0.3)], 10)


@piece(ground=True, aor=0.6)
def c_roadwork(g):
    """Barrier and cones."""
    w = enamel('#e8e8e4'); o = enamel('#f05a14')
    for sx in (-0.9, 0.9):
        g.beam(w, (sx, 0, -0.35), (sx, 1.25, 0), 0.06); g.beam(w, (sx, 0, 0.35), (sx, 1.25, 0), 0.06); g.cc(rubber(), sx, 0.04, 0, 0.2, 0.08, 0.9, 0.02)
        g.cyl(iron(), sx, 1.25, 0, 0.06, 0.08, 8); g.ball(blink('#ffa020', 8, 0.7), sx, 1.42, 0, 0.11, 10)
    for y in (0.6, 1.0):
        for i in range(8): g.cc(o if i % 2 else w, -1.05 + i * 0.3, y, 0.36 - y * 0.28, 0.3, 0.24, 0.05, 0.008)
    for x, z in ((-1.2, 0.8), (1.1, 0.9), (0.1, 1.1)):
        g.cc(o, x, 0.02, z, 0.42, 0.04, 0.42, 0.01); g.lathe(o, x, 0.04, z, [(0.17, 0), (0.03, 0.75), (0, 0.75)], 14)
        g.lathe(Mat('plain', '#f0f0f0', 0.3), x, 0.04, z, [(0.118, 0.3), (0.09, 0.45)], 14)


@piece(ground=True, aor=0.6)
def c_planter(g):
    """A stone planter left in the road."""
    st = Mat('travertine', '#e0d8c8'); g.cb(st, 0, 0, 0, 1.9, 0.8, 1.1, 0.04, seg=2); g.cb(st, 0, 0.8, 0, 2.05, 0.12, 1.25, 0.03); g.floor(Mat('soil'), -0.9, -0.5, 0.9, 0.5, 0.925)
    from lib_nature import _bush
    for x, s, l in ((-0.5, 1, 'bougain'), (0.5, 2, 'leaves_a'), (0, 3, 'blossom')):
        with g.at(x, 0.85, 0): _bush(g, s, 0.6, l, 30)
    for sx in (-0.8, 0.8): g.cc(glow('#ffa020', 5), sx, 0.6, 0.56, 0.15, 0.08, 0.02, 0)


@piece(ground=True, aor=0.6)
def c_trolley(g):
    """Hotel luggage trolley."""
    b = brass(); g.cb(cloth('#6a1a20', 'carpet'), 0, 0.2, 0, 1.3, 0.08, 0.7, 0.02)
    for sx in (-0.62, 0.62):
        g.tube(b, [(sx, 0.25, -0.3), (sx, 1.6, -0.3), (sx, 1.9, 0), (sx, 1.6, 0.3), (sx, 0.25, 0.3)], 0.02, 6)
        for sz in (-0.28, 0.28): g.cyl(rubber(), sx * 0.9 - 0.03, 0.1, sz, 0.1, 0.06, 10, axis='x')
    g.rod(b, (-0.62, 1.9, 0), (0.62, 1.9, 0), 0.02)
    for (x, y, w, h, d, c) in ((-0.25, 0.28, 0.7, 0.5, 0.5, '#6a4028'), (0.38, 0.28, 0.4, 0.7, 0.3, '#2a3a5a'), (-0.2, 0.78, 0.55, 0.3, 0.4, '#8a6a40'), (-0.25, 1.08, 0.4, 0.2, 0.3, '#5a1a1a')):
        g.cb(leather(c), x, y, 0, w, h, d, 0.03, seg=2); g.cb(leather('#201810'), x, y - 0.005, 0, 0.04, h + 0.01, d + 0.01, 0)


@piece(ground=True, aor=0.6)
def c_hoard(g):
    """A heap of Straylight's impedimenta: crates, a rolled carpet, a shrouded shape."""
    R = random.Random(6); w = Mat('planks', '#a08868', sc=0.5)
    for (x, y, z, s, a) in ((-0.4, 0, 0, 0.9, 0.1), (0.5, 0, 0.1, 0.8, -0.2), (-0.3, 0.9, 0, 0.7, 0.4), (0.1, 0, -0.7, 0.6, 0.3)):
        with g.at(x, y, z, a):
            g.cb(w, 0, 0, 0, s, s, s, 0.015)
            for q in (-1, 1):
                g.cb(w.k(0.7), q * s * 0.42, -0.005, 0, s * 0.12, s + 0.01, s + 0.03, 0.005); g.cb(w.k(0.7), 0, s / 2 + q * s * 0.42 - s * 0.06, 0, s + 0.03, s * 0.12, s + 0.02, 0.005)
            label(g, 'T-A S.A.', 0, s / 2, s / 2 + 0.004, s * 0.16, '#201810')
    g.add(cloth('#7a2a24', 'carpetpat', sc=0.5), cyl(0.16, 1.8, 14), xf(0.5, 0.95, 0.1, 0.5, rz=PI / 2) @ T(0, -0.9, 0))
    g.add(cloth('#a89c88'), displace(lathe([(0.45, 0), (0.4, 0.5), (0.3, 1.2), (0.32, 1.5), (0.15, 1.75), (0.16, 1.95), (0, 2.1)], 16), 0.06, 4, 3), T(0.55, 0, -0.55))


# ------------------------------------------------------------------ elsewhere
@piece(aor=0.5)
def c_star(g):
    """A nine-pointed shuriken, one unit across the points."""
    pts = [(math.cos(i * TAU / 18) * (1.0 if i % 2 == 0 else 0.38), math.sin(i * TAU / 18) * (1.0 if i % 2 == 0 else 0.38)) for i in range(18)]
    P = [(x, y, 0) for x, y in pts] + [(math.cos(i * TAU / 18) * 0.16, math.sin(i * TAU / 18) * 0.16, s * 0.07) for s in (1, -1) for i in range(18)]
    I = []
    for i in range(18):
        j = (i + 1) % 18; I += [(i, j, 18 + j), (i, 18 + j, 18 + i), (j, i, 36 + j), (i, 36 + i, 36 + j), (18 + i, 18 + j, 36 + j), (18 + i, 36 + j, 36 + i)]
    g.add(chrome('#d0d8e8', 0.14), soup(P, I, 10))


@piece(ground=True, aor=4)
def c_turret(g):
    """Ground laser emplacement in the snow."""
    c = Mat('concrete', '#6a6e74', sc=2); m = Mat('hull', '#4a5048', sc=1.5)
    g.lathe(c, 0, -2, 0, [(9, 0), (8, 4), (6, 6), (0, 6)], 8, angle=20)
    g.cyl(m, 0, 4, 0, 3.5, 2, 16); g.add(m, sphere(3.6, 16, 10, 0.8, t0=-0.2), T(0, 6.5, 0))
    for sx in (-1, 1): g.cyl(iron(), sx * 1.2, 8, 0, 0.5, 7, 10); g.cyl(m, sx * 1.2, 9, 0, 0.8, 1.5, 10); g.add(glow('#ff2010', 12), disc(0.45, 10), T(sx * 1.2, 15.02, 0))
    g.ball(blink('#ff2010', 12, 0.5), 0, 9.6, -2, 0.4, 8)
    g.add(Mat('snow'), lathe([(11, -1), (8.5, 1.5), (7.5, 2.2)], 12))


def _spruce(g, seed, h=14.0, n=6, k=9):
    """Snow-laden spruce for distant forest."""
    R = random.Random(seed); g.cyl(Mat('bark', '#605850'), 0, -1, 0, 0.35, h * 0.5, 5, r2=0.2, caps='')
    green = Mat('plain', '#1c2a26', 0.9, x=0.3); snow = Mat('snow', '#d0d8e8', sc=0.6)
    for i in range(n):
        t = i / n; y = h * (0.12 + 0.8 * t); r = h * 0.2 * (1 - t * 0.85)
        a = np.arange(k) * TAU / k + i; rr = r * np.array([R.uniform(0.75, 1.15) for _ in range(k)])
        rim = np.c_[np.cos(a) * rr, y - np.array([R.uniform(0, 0.6) for _ in range(k)]), np.sin(a) * rr]
        mid = np.c_[np.cos(a) * rr * 0.55, np.full(k, y + h * 0.6 / n), np.sin(a) * rr * 0.55]; top = np.tile([0, y + h * 1.44 / n, 0], (k, 1))
        close = lambda q: np.vstack([q, q[:1]])
        g.add(green, outward(grid(np.array([close(rim), close(mid)])), (0, y, 0)))
        g.add(snow, outward(grid(np.array([close(mid * (1.04, 1, 1.04) + (0, 0.08, 0)), close(top)])), (0, y, 0)))
        g.add(green, outward(grid(np.array([close(rim), close(np.tile([0, y + 0.5, 0], (k, 1)))])), (0, y + 5, 0)))
family('c_spruce', _spruce, 1, free=0, ground=True, lit='p', cell=3, maxpts=40); family('c_spruce2', _spruce, 2, 10.0, free=0, ground=True, lit='p', cell=3, maxpts=40)
family('c_spruce3', _spruce, 3, 14.0, 3, 6, free=0, ground=True, lit='p', cell=3, maxpts=40)


@piece(ground=True, aor=20, nolod=1)
def c_kirensk(g):
    """The Kirensk computer nexus seen from afar: bunkers, radomes and masts on a snowfield."""
    R = random.Random(12); cc = Mat('concrete', '#6a707a', sc=5); dk = Mat('hull2', '#40464e', sc=5); wh = Mat('concrete2', '#b0b6c0', sc=5); sn = Mat('snow', '#c8d0e0', sc=4)
    g.add(sn, lathe([(330, -20), (260, 4), (150, 8), (0, 9)], 24))
    # central keep
    g.lathe(cc, 0, 0, 0, [(70, 0), (60, 40), (45, 44), (40, 80), (28, 84), (24, 110), (0, 112)], 8, angle=20)
    for y, r in ((20, 65.5), (62, 42.8), (98, 26.4)): g.lathe(glow('#ffb060', 4), 0, y, 0, [(r, 0), (r - 0.6, 2.5)], 8, angle=20)
    lattice(g, dk, (0, 110, 0), (0, 190, 0), 6, 0.6, 10); g.ball(blink('#ff2010', 20, 0.3), 0, 192, 0, 3, 8)
    for i in range(26):
        a = R.uniform(0, TAU); d = R.uniform(90, 250); x, z = math.cos(a) * d, math.sin(a) * d * 0.7
        with g.at(x, 0, z, R.choice([0, 0, 0.4, 1.57])):
            k = R.random()
            if k < 0.5:
                w, h, l = R.uniform(20, 50), R.uniform(12, 45), R.uniform(15, 40)
                g.cb(R.choice([cc, dk]), 0, -5, 0, w, h + 5, l, 0); g.cb(sn, 0, h, 0, w + 1, 1.5, l + 1, 0)
                for y in np.arange(8, h - 3, 9):
                    if R.random() < 0.7: g.cb(glow(R.choice(['#ffb060', '#ffd090', '#80c0ff']), 3), 0, y, 0, w + 0.6, 1.6, l * R.uniform(0.4, 0.9), 0)
            elif k < 0.75:
                r = R.uniform(14, 28); g.cyl(cc, 0, -5, 0, r * 0.8, 18, 12, caps=''); g.add(wh, soup(*ico(2), 5), xf(0, 13 + r * 0.6, 0, s=r))
            elif k < 0.9:
                h = R.uniform(60, 130); lattice(g, dk, (0, 0, 0), (0, h, 0), 5, 0.5, 12); g.ball(blink('#ff2010', 20, R.random() * 0.5), 0, h + 2, 0, 2.2, 6)
                g.ball(glow('#ff2010', 10), 0, h * 0.6, 0, 1.6, 6)
            else:
                g.cyl(cc, 0, -5, 0, 6, 30, 10); g.add(wh, lathe([(0, 0), (10, 2), (22, 9)], 16), xf(0, 28, 0, rx=0.8))
                g.add(wh, lathe([(0, 0), (10, 2), (22, 9)], 16, inside=True), xf(0, 28, 0, rx=0.8))


@piece(ground=True, aor=30, nolod=1)
def c_ruins(g):
    """The city, or ruin, at the end of the beach."""
    R = random.Random(5); cc = Mat('concrete', '#5c5c60', sc=6); dk = Mat('concrete2', '#48484c', sc=6)
    m = displace(lathe([(520, -30), (420, 6), (250, 16), (0, 20)], 32), 8, 0.02, 3, 3); g.add(Mat('rock', '#55555a', sc=8), m, Sc(1.3, 1, 0.6))
    for i in range(70):
        x = R.gauss(0, 200); z = R.gauss(0, 90); k = math.exp(-(x / 260) ** 2)
        w = R.uniform(14, 34); h = R.uniform(30, 90) + k * R.uniform(40, 200); mat = R.choice([cc, dk])
        with g.at(x, 0, z, R.uniform(0, 3), R.uniform(-0.07, 0.07), R.uniform(-0.1, 0.1)):
            t = R.random(); b = h * R.uniform(0.5, 0.8)
            if t < 0.55:
                g.box(mat, -w / 2, -10, -w / 2, w / 2, b, w / 2, 0, skip='y')
                for q in range(9):
                    a, c = -w / 2 + (q % 3) * w / 3, -w / 2 + (q // 3) * w / 3
                    g.box(mat, a, b, c, a + w / 3, b + (h - b) * R.uniform(0.1, 1) * (0.4 + 0.3 * (q % 3)), c + w / 3, 0, skip='y')
                for y in np.arange(15, b, 14): g.box(dk, -w / 2 - 0.8, y, -w / 2 - 0.8, w / 2 + 0.8, y + 1.5, w / 2 + 0.8, 0, skip='yY')
            elif t < 0.8:   # a gutted frame
                for sx in (-1, 1):
                    for sz in (-1, 1): g.cb(mat, sx * w / 2, -10, sz * w / 2, 3, h * R.uniform(0.6, 1) + 10, 3, 0)
                for y in np.arange(10, h * 0.8, 10):
                    if R.random() < 0.8: g.box(mat, -w / 2, y, -w / 2, w / 2 * R.uniform(0, 1), y + 1.5, w / 2, 0)
                g.box(dk, -w / 5, -10, -w / 5, w / 5, h * 0.9, w / 5, 0, skip='y')
            else:
                g.lathe(mat, 0, -10, 0, [(w * 0.6, 0), (w * 0.45, b), (w * 0.2, h), (0.5, h * 1.25)], 8, angle=20)
            if R.random() < 0.3:
                for _ in range(3): g.cc(glow('#ffb070', 6), R.uniform(-w / 3, w / 3), R.uniform(10, b * 0.8), w / 2 + 0.3, 2.5, 3, 0.6, 0)
