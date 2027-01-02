# Pieces for the beach inside the construct and the bunker above it.
import math, random
import numpy as np
from straygeo import *
from kit import piece, family
import art, bl
import strayart as sa

DEPS = ('straygeo.py',)
DRIFT = Mat('bark2', '#b0aaa0')
DRIFT2 = Mat('bark2', '#8a847c')
RUST = Mat('rust2', '#a09088', sc=0.6)
SOOT = Mat('plain', '#141210', 0.95)
ROPE = Mat('plain', '#8a7a5a', 0.95)


def blanket(i=0): return sa.M('sl_blanket', mode='cloth'), sa.sub(i, 2, 2)


@piece(cell=0.15, maxpts=200)
def sl_hearth(g):
    """A fireplace of rusted plate with a dented chimney; opening toward +z."""
    R = random.Random(3); w, d = 1.3, 0.7
    g.box(RUST, -w / 2, 0, -d / 2, w / 2, 0.12, d / 2 + 0.15, 0.01)
    g.box(RUST, -w / 2, 0.12, -d / 2, w / 2, 1.0, -d / 2 + 0.05, 0.01); g.quad(SOOT, (-w / 2 + 0.05, 0.12, -d / 2 + 0.055), (w - 0.1, 0, 0), (0, 0.88, 0))
    for sx in (-1, 1):
        g.box(RUST, sx * w / 2, 0.12, -d / 2, sx * (w / 2 - 0.05), 1.0, d / 2, 0.01)
        g.box(RUST, sx * w / 2, 0.12, d / 2 - 0.04, sx * (w / 2 - 0.2), 1.0, d / 2, 0.01)
        for y in np.arange(0.2, 1.0, 0.13): g.ball(iron('#3a302a'), sx * (w / 2 - 0.1), y, d / 2, 0.012, 5)
    g.box(RUST, -w / 2, 0.85, d / 2 - 0.04, w / 2, 1.0, d / 2 + 0.01, 0.01)
    # hood
    hood = loft([np.array([(x * a, y, z * b) for x, z in ((-1, -1), (-1, 1), (1, 1), (1, -1))]) for y, a, b in ((1.0, w / 2 + 0.03, d / 2 + 0.03), (1.05, w / 2 + 0.03, d / 2 + 0.03), (1.5, 0.16, 0.16))], caps=False)
    g.add(RUST, soup(hood.P, hood.I, 20)); g.add(SOOT, hood.flip())
    g.box(iron('#2a2420'), -w / 2 - 0.08, 0.98, d / 2, w / 2 + 0.08, 1.04, d / 2 + 0.14, 0.01)
    ch = displace(lathe([(0.14, y) for y in np.linspace(1.45, 2.7, 10)], 12), 0.02, 5, 3); g.add(RUST, ch)
    for y in (1.6, 2.1): g.cyl(iron('#3a302a'), 0, y, 0, 0.155, 0.05, 12, caps='')
    # grate and burning wood
    for i in range(6): x = -0.35 + i * 0.14; g.rod(iron('#201a16'), (x, 0.12, 0.25), (x, 0.3, 0.28), 0.012, 5)
    g.rod(iron('#201a16'), (-0.4, 0.25, 0.27), (0.4, 0.25, 0.27), 0.014, 5)
    g.floor(SOOT, -0.55, -0.3, 0.55, 0.3, 0.125)
    g.floor(sa.M('sl_embers', e=5, mode='add', z=1.0), -0.5, -0.28, 0.5, 0.28, 0.16, uv=(0, 0, 1, 1))
    for i in range(6):
        a = (-0.4 + R.uniform(0, 0.2), 0.17 + i * 0.025, R.uniform(-0.2, 0.15)); b = (0.4 - R.uniform(0, 0.2), 0.2 + R.uniform(0, 0.15), R.uniform(-0.2, 0.15))
        g.add(Mat('bark2', '#3a302a'), stick(R, a, b, 0.04))
    g.add(glow('#ff5a10', 2.5, z=1.0), lump(3, 8, 4), xf(0, 0.15, 0, s=(0.35, 0.06, 0.2)))


def _woodpile(g, seed, w=1.4, h=0.7):
    R = random.Random(seed); ms = [[], []]
    for i in range(int(w * h * 40)):
        t = R.random() ** 1.5; y = 0.04 + t * h; z = R.uniform(-1, 1) * 0.3 * (1 - t * 0.7); x = R.uniform(-0.2, 0.2); L = w * R.uniform(0.5, 1.0)
        ms[i % 2].append(stick(R, (x - L / 2, y, z), (x + L / 2, y + R.uniform(-0.05, 0.1), z + R.uniform(-0.15, 0.15)), R.uniform(0.025, 0.06), 0.05, 5, 4))
    g.add(DRIFT, join(ms[0])); g.add(DRIFT2, join(ms[1]))
family('sl_woodpile', _woodpile, 1, cell=0.3, maxpts=60); family('sl_woodpile2', _woodpile, 2, 1.0, 0.45, cell=0.3, maxpts=40)


def _branch(g, seed, L=2.2):
    """A gnarled, leaning length of driftwood standing on end."""
    R = random.Random(seed); P = [A((0, 0, 0))]
    for i in range(5): P.append(P[-1] + (R.uniform(-0.12, 0.12), L / 5, R.uniform(-0.08, 0.08)))
    Q = spline(P, 3); g.tube(DRIFT, Q, np.linspace(0.07, 0.025, len(Q)), 7)
    for j in (5, 8, 11):
        e = Q[j] + (R.uniform(-0.5, 0.5), R.uniform(0.3, 0.6), R.uniform(-0.2, 0.2)); g.add(DRIFT2, stick(R, Q[j], e, 0.03, 0.1, 5, 4, 0.3))
family('sl_branch', _branch, 1); family('sl_branch2', _branch, 2, 1.7)


def heap(w, d, f, uv, seed=0, n=18, amp=0.05, round_=0.8):
    """A rumpled blanket lying over the height field f, its outline pulled round."""
    m = cloth_sheet(w, d, lambda x, z: 0 * x, n, n, uv); x, z = m.P[:, 0] / (w / 2), m.P[:, 2] / (d / 2)
    k = 1 - round_ * 0.3 * (x ** 2 * z ** 2) * 2; X, Z = x * k * w / 2, z * k * d / 2
    fold = np.abs(np.sin(X * 7 + Z * 3 + noise2(X * 2, Z * 2, seed) * 6)) * amp + (noise2(X * 5, Z * 5, seed + 3) - 0.5) * amp
    edge = np.clip((1 - np.maximum(np.abs(x), np.abs(z))) * 5, 0, 1)
    m.P = np.c_[X, (f(X, Z) + fold) * (0.25 + 0.75 * edge) + 0.01, Z]; m.N = vnormals(m.P, m.I); return m


@piece(cell=0.2, maxpts=160)
def sl_nest(g):
    """A nest of blankets and shredded foam; the sitter faces +x."""
    R = random.Random(8)
    def base(x, z):
        r = np.hypot(x, z / 1.15); back = np.clip((0.1 - x) * 1.6, 0, 1.2)
        return 0.08 * np.clip(1.6 - r, 0, 1) + 0.32 * back * np.exp(-((r - 0.85) / 0.28) ** 2)
    foam = [lump(i, 6, 4, 0.5).xf(xf(math.cos(a) * r, 0.04, math.sin(a) * r * 1.15, a, s=(0.1, 0.06, 0.08))) for i in range(18) for a, r in [(R.uniform(1.2, 5.0), R.uniform(1.0, 1.2))]]
    g.add(Mat('plain', '#8a8070', 0.95), join(foam))
    for i, (w, d, x, z, ry, k) in enumerate(((2.1, 2.5, -0.1, 0, 0.05, 2), (1.5, 1.5, -0.35, 0.45, 0.5, 0), (1.4, 1.3, -0.4, -0.55, -0.4, 1), (1.0, 1.1, 0.2, 0.8, 1.2, 3), (0.9, 1.0, 0.1, -0.85, 2.0, 0))):
        c, sn = math.cos(ry), math.sin(ry)
        f = lambda X, Z: base(x + X * c + Z * sn, z - X * sn + Z * c) + 0.025 * i
        m, uv = blanket(k); g.add(m, heap(w, d, f, uv, i, 16, 0.05 + 0.01 * i), xf(x, 0, z, ry))
    for (x, z, k) in ((-0.72, -0.35, 3), (-0.7, 0.3, 1), (-0.45, -0.85, 0)):
        m, uv = blanket(k); g.add(m, fit(pillow(0.62, 0.44, 0.24, 7), uv), xf(x, 0.42, z, PI / 2 + z, 0.6))
    m, uv = blanket(2); g.add(m, fit(cyl(0.13, 0.8, 10, bev=0.04), uv), xf(-0.3, 0.14, 1.2, 0.2, rz=PI / 2))


def _hangcloth(g, seed, w=1.4, h=1.6, k=0):
    """A blanket nailed up against the cold; back at z=0, top at y=0."""
    m, uv = blanket(k); c = hanging(w, h, seed, 5, 0.04, nx=20, ny=8, uv=uv, sag=0.12, ragged=0.08)
    c.P[:, 2] += 0.06 + 0.04 * (-c.P[:, 1] / h); g.add(m, c)
    for sx in (-1, 1): g.ball(iron(), sx * w / 2, 0, 0.07, 0.015, 5)
for i, (w, h) in enumerate(((1.5, 1.7), (1.2, 1.4), (1.8, 1.2), (1.1, 1.8))): family(f'sl_rag{i}', _hangcloth, i, w, h, i, ground=False, cell=0.3, maxpts=40)


def _label(g, r, a):
    n = art.sign('EMERG. RATION', '#1a1a14', '#b0a880', 'stencil', sub='HI-PRO TYPE AG-8', border=False, wear=0.4, ar=1.6)[0]
    g.add(art.M(n, '#b0a898'), lathe([(r + 0.004, 0.62), (r + 0.004, 0.86)], 6, a - 0.45, a + 0.45, uvfit=True))


@piece(cell=0.3)
def sl_drum(g):
    """A fat fibre shipping canister, torn open to show yellow ration packets."""
    f = Mat('cardboard', '#8a8478'); r, h = 0.42, 1.0
    g.add(f, lathe([(r, 0), (r, h)], 20, 0.5, TAU - 0.5)); g.add(f, lathe([(r, 0), (r, 0.35)], 4, -0.5, 0.5)); g.add(f, lathe([(r, 0.8), (r, h)], 4, -0.5, 0.5))
    g.add(f.k(0.5), lathe([(r - 0.01, 0), (r - 0.01, h)], 20, inside=True))
    for y in (0.02, 0.5, h - 0.02): g.add(steel('#707070'), torus(r + 0.005, 0.015, 20, 4, 0.5 if y == 0.5 else 0, TAU - 0.5 if y == 0.5 else TAU), T(0, y, 0))
    g.cyl(f.k(0.8), 0, h, 0, r + 0.01, 0.03, 20)
    R = random.Random(1); y = Mat('plain', '#c8a030', 0.4)
    g.cb(y.k(0.6), 0, 0.3, 0.1, 0.5, 0.55, 0.3, 0)
    for i in range(15): g.add(y, rbox(0.15, 0.06, 0.1), xf(-0.14 + (i % 3) * 0.14, 0.4 + (i // 3) * 0.085, 0.33 - abs(i % 3 - 1) * 0.04, R.uniform(-0.3, 0.3), R.uniform(-0.3, 0.3)))
    _label(g, r, 2.2)


@piece(cell=0.3)
def sl_drum2(g):
    f = Mat('cardboard', '#807a70'); r, h = 0.42, 1.0
    g.cyl(f, 0, 0, 0, r, h, 20, caps='t')
    for y in (0.02, 0.5, h - 0.02): g.torus(steel('#707070'), 0, y, 0, r + 0.005, 0.015, 20, 4)
    _label(g, r, 0)


@piece(lit='p')
def sl_packets(g):
    R = random.Random(4)
    for i in range(6): g.add(Mat('plain', '#c09a30', 0.4), rbox(0.16, 0.04, 0.11, 0.012), xf(R.uniform(-0.2, 0.2), 0.02 + (i // 4) * 0.04, R.uniform(-0.15, 0.15), R.uniform(0, 3)))


@piece()
def sl_watercan(g):
    """Plastic canister of rainwater."""
    p = Mat('plain', '#8aa0a8', 0.4, x=0.8); g.add(p, superellipsoid(0.36, 0.5, 0.26, 0.35, n=12, m=8), T(0, 0.25, 0))
    g.cyl(Mat('plain', '#a03020', 0.4), 0.1, 0.49, 0, 0.04, 0.05, 8); g.tube(p, [(-0.12, 0.48, 0), (-0.1, 0.56, 0), (0.02, 0.56, 0), (0.03, 0.48, 0)], 0.015, 5)


@piece(lit='p')
def sl_keepsakes(g):
    """Red lighter, green-handled knife and the knotted scarf."""
    g.add(Mat('plain', '#c01818', 0.3), rbox(0.025, 0.014, 0.08), xf(0.2, 0.008, 0.1, 0.6))
    with g.at(-0.1, 0.01, 0.15, -0.4): g.cc(Mat('plain', '#2a7a40', 0.5), 0, 0, 0, 0.03, 0.02, 0.11, 0.005); g.cc(chrome(r=0.3), 0, 0, 0.1, 0.025, 0.004, 0.1, 0)
    t = np.linspace(0, TAU * 1.3, 30); P = np.c_[np.cos(t) * 0.14 + t * 0.01, 0.03 + 0.01 * np.sin(t * 3), np.sin(t) * 0.11 - 0.1]
    g.add(sa.M('sl_chiprug', mode='cloth'), fit(tube(P, 0.028, 6), (0.3, 0.3, 0.6, 0.6)))


@piece(cell=0.3, ground=False)
def sl_salvage(g):
    """Beachcombed salvage hung on a driftwood rail; back at z=0, rail at y=0."""
    R = random.Random(6); g.add(DRIFT, stick(R, (-0.9, 0, 0.08), (0.9, 0.03, 0.08), 0.035, 0.02))
    u, v = np.meshgrid(np.linspace(-0.8, 0.8, 9), np.linspace(0, 1, 7))
    P = np.stack([u * (1 - 0.2 * v), -v * 1.1 - 0.15 * np.sin((u + 0.8) * 4) * (1 - v * 0.5), 0.1 + 0.05 * np.sin(u * 7 + v * 3)], -1)
    g.add(Mat('netting', '#8a8070', sc=0.5), grid(P))
    for i, c in enumerate(('#8a4a28', '#a8a498', '#8a7438', '#3a5060')):
        x = -0.65 + i * 0.42; y = -R.uniform(0.3, 0.8); g.rod(ROPE, (x, 0, 0.1), (x, y, 0.16), 0.006, 3, caps=False)
        g.ball(Mat('plain', c, 0.5), x, y - 0.1, 0.18, R.uniform(0.08, 0.13), 10, sy=1.2)
    for i in range(3):
        x = -0.4 + i * 0.4; g.rod(ROPE, (x, 0, 0.1), (x, -1.0, 0.14), 0.005, 3, caps=False); g.add(DRIFT2, stick(R, (x - 0.1, -1.0, 0.14), (x + 0.12, -1.05, 0.15), 0.02))
    for k in range(3): g.add(ROPE, torus(0.16 - k * 0.01, 0.015, 14, 4), xf(0.75, -0.2, 0.12 + k * 0.03, rx=PI / 2))


@piece(cell=0.3)
def sl_plankshelf(g):
    """Shelves knocked together from salvaged boards; back at z=0."""
    R = random.Random(9); w = Mat('rplanks', '#a09890')
    for sx in (-0.7, 0.7): g.add(DRIFT, stick(R, (sx, 0, 0.3), (sx * 0.98, 1.8, 0.25), 0.04, 0.02)); g.add(DRIFT, stick(R, (sx, 0, 0.05), (sx, 1.8, 0.05), 0.04, 0.02))
    for i, y in enumerate((0.4, 0.95, 1.5)):
        g.add(w, rbox(1.6, 0.04, 0.36), xf(0, y, 0.18, rz=R.uniform(-0.02, 0.02)))
        for j in range(5):
            x = -0.6 + j * 0.3 + R.uniform(-0.05, 0.05); k = R.randrange(4)
            if k == 0: g.cyl(RUST, x, y + 0.02, 0.18, 0.05, 0.13, 8, caps='t')
            elif k == 1: g.lathe(Mat('plain', R.choice(['#2a4a30', '#5a3a18', '#6a8088']), 0.15), x, y + 0.02, 0.18, [(0.04, 0), (0.04, 0.18), (0.015, 0.24), (0.015, 0.3), (0, 0.3)], 8)
            elif k == 2: g.add(Mat('plain', '#c09a30', 0.4), rbox(0.16, 0.12, 0.11, 0.01), xf(x, y + 0.08, 0.18, R.uniform(-0.3, 0.3)))
            else: g.add(Mat('plain', '#c8c0b0', 0.7), lump(j + i, 7, 4), xf(x, y + 0.06, 0.18, s=(0.08, 0.05, 0.06)))
