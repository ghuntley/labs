# Pieces for the temple and other rough stone places: scanned boulders, earthenware, forged torch stands, worn masonry.
import math, random
import numpy as np
from geo import *
from kit import piece, family, scan
import sculpt
from sculpt import F, smin, smax, sstep, boxd, cyld, ln, fbm as nz

DEPS = ('sculpt.py',)
IRON = Mat('x_rust', '#3a3632', 0.62, 0.35, y=0.6)
STONE = rock('hewn', '#847e74')
COURSE = Mat('courses', '#807a70', y=0.0)
ROCKM = rock('cave', '#7c776f', sc=0.5)


def _rock(g, src, tris, sink=0.12):
    g.add(ROCKM, sculpt.scanned(src, tris, 2.0, sink=sink))
family('crag0', _rock, 'boulder_01', 700, ground=False)
family('crag1', _rock, 'namaqualand_boulder_04', 600, ground=False)
family('crag2', _rock, 'namaqualand_boulder_03', 600, ground=False)
family('pebble0', _rock, 'rock_07', 70, ground=False, lit='p')
family('pebble1', _rock, 'namaqualand_boulder_05', 70, ground=False, lit='p')


URNS = [[(0, 0), (0.16, 0), (0.2, 0.05), (0.33, 0.35), (0.36, 0.55), (0.3, 0.75), (0.17, 0.86), (0.15, 0.93), (0.2, 0.97), (0.2, 1.0), (0.15, 1.0), (0.12, 0.9), (0, 0.85)],
        [(0, 0), (0.12, 0), (0.13, 0.06), (0.26, 0.5), (0.27, 0.65), (0.2, 0.78), (0.09, 0.84), (0.08, 0.95), (0.13, 1.0), (0.07, 1.0), (0.06, 0.9), (0, 0.88)],
        [(0, 0), (0.25, 0), (0.45, 0.2), (0.55, 0.5), (0.5, 0.8), (0.4, 0.92), (0.44, 1.0), (0.38, 1.0), (0.36, 0.85), (0, 0.6)]]

def urn_mesh(g, kind, h=1.0, c="#b09a84", n=16):
    """Hand-thrown earthenware one metre tall, with throwing rings and a painted band."""
    P = URNS[kind]; out = spline(P[1:-3], 3)
    pr = [(max(a, 0.01) * h * (1 + 0.006 * math.sin(b * 60)), b * h) for a, b in out] + [(a * h, b * h) for a, b in P[-3:]]
    m = Mat('clay', c, 0.75, y=0.0)
    body = lathe([(0, 0)] + pr, n, angle=60)
    body.P[:, 0] *= 1 + 0.02 * np.sin(body.P[:, 1] * 5 + kind); body.P[:, 2] *= 1 - 0.015 * np.cos(body.P[:, 1] * 4 + kind)
    v = body.P[:, 1] / h; band = P[4][1]; a = np.arctan2(body.P[:, 0], body.P[:, 2])
    zig = band + 0.05 * np.abs(((a / TAU * 10) % 1) - 0.5) * 2
    k = np.where((np.abs(v - zig) < 0.035) | (np.abs(v - band + 0.1) < 0.025), 0.5, 1.0) * (0.72 + 0.28 * np.clip(v * 3, 0, 1))
    k = k * (1 + 0.25 * nz(body.P, 6, 2, kind))
    body.C = np.repeat(k[:, None], 3, 1); g.add(m, body)
    if kind == 1:
        for sg in (-1, 1): g.tube(m, spline([(sg * 0.08 * h, 0.93 * h, 0), (sg * 0.24 * h, 0.95 * h, 0), (sg * 0.24 * h, 0.74 * h, 0)], 5), 0.022 * h, 6)
for i in range(3): family(f'urn{i}', urn_mesh, i)


def torch(g, h=2.8, s=1.0):
    """A tall forged stand: a twisted square shaft on three scrolled feet, carrying a flared cup bound with straps."""
    top = h - 0.46 * s
    path = [(0.004 * math.sin(t * 7), 0.3 + (top - 0.28) * t, 0.004 * math.cos(t * 5)) for t in np.linspace(0, 1, 10)]
    sq = [(0.026 * s, 0), (0, 0.026 * s), (-0.026 * s, 0), (0, -0.026 * s)]
    # twist the section along the shaft
    P = []
    for i, p in enumerate(path):
        a = i * 0.5; P.append([(p[0] + x * math.cos(a) - z * math.sin(a), p[1], p[2] + x * math.sin(a) + z * math.cos(a)) for x, z in sq])
    P = A(P); V = P.reshape(-1, 3); I = grid_idx(4, len(path), wrap_u=True)
    m = soup(V, I, 30)
    if (m.N * (m.P * (1, 0, 1))).sum() < 0: m = m.flip()
    g.add(IRON, m)
    for i in range(3):
        a = i * TAU / 3 + 0.4; c, d = math.cos(a), math.sin(a)
        pts = [(0.01, 0.5), (0.05, 0.4), (0.12, 0.27), (0.2, 0.12), (0.27, 0.03), (0.33, 0.015), (0.36, 0.05)]
        g.tube(IRON, spline([(c * r * s, y, d * r * s) for r, y in pts], 2), 0.017 * s, 5)
    for y in (0.5, top - 0.1, (top + 0.5) / 2): g.lathe(IRON, 0, y - 0.03, 0, [(0.02 * s, 0), (0.04 * s, 0.015), (0.042 * s, 0.045), (0.02 * s, 0.06)], 10)
    cup = [(0.025 * s, 0), (0.04 * s, 0.03 * s), (0.07 * s, 0.2 * s), (0.115 * s, 0.44 * s), (0.13 * s, 0.46 * s), (0.128 * s, 0.48 * s), (0.108 * s, 0.48 * s), (0.1 * s, 0.42 * s)]
    g.lathe(IRON, 0, top, 0, cup, 16, angle=50)
    g.torus(IRON, 0, top + 0.22 * s, 0, 0.076 * s, 0.01 * s, 16, 5)
    for i in range(4):
        a = i * TAU / 4; c, d = math.cos(a), math.sin(a)
        g.tube(IRON, [(c * (r + 0.006) * s, top + y * s, d * (r + 0.006) * s) for r, y in ((0.04, 0.03), (0.072, 0.2), (0.118, 0.44), (0.14, 0.5), (0.13, 0.56))], 0.008 * s, 4)
    g.add(Mat('x_ash', '#ffffff'), disc(0.102 * s, 12), T(0, h - 0.03, 0))
family('torch', torch, 2.8, 1.0, lods=((0.6, 0.01), (0.3, 0.05)))
family('torch2', torch, 2.6, 1.4, lods=((0.6, 0.01), (0.3, 0.05)))


def chips(R, H, c, n=4, depth=(0.03, 0.1)):
    out = []
    for _ in range(n):
        s = R.choice([-1, 1], 3).astype(float); s[R.integers(0, 3)] *= R.uniform(-0.8, 0.8)
        nn = norm(np.sign(s) * (np.abs(s) > 0.9) + R.normal(size=3) * 0.25); p = A(c) + A(H) * s
        out.append((nn, p @ nn - R.uniform(*depth)))
    return out
def chipped(d, P, ch, k=0.015):
    for nn, c in ch: d = smax(d, P @ nn - c, k)
    return d


def column(g, seed=0, r=0.64, h=4.4):
    """A stout column of thin stone courses, each a little out of true, on a worn plinth under a chipped stepped capital."""
    R = np.random.default_rng(seed); y1 = h - 0.8
    ch = chips(R, (0.74, 0.15, 0.74), (0, 0.15, 0), 5)
    def base(P):
        d = boxd(P - (0, 0.1, 0), (0.74, 0.2, 0.74), 0.04); d = chipped(d, P, ch)
        t = np.hypot(np.hypot(P[:, 0], P[:, 2]) - r * 1.02, P[:, 1] - 0.38) - 0.09
        d = smin(d, np.minimum(t, cyld(P - (0, 0.38, 0), r * 1.0, 0.1)), 0.03)
        return d + nz(P + seed * 5, 5, 3, seed) * 0.025
    g.add(STONE, sculpt.mesh(F(base), (-0.85, -0.05, -0.85), (0.85, 0.55, 0.85), h=0.025, tris=700, keep=lambda C: C[:, 1] > 0.0, cav=0.4))
    # the shaft: one slightly bellied course after another
    y0 = 0.46; n = 12; hh = (y1 - y0) / n; ms = []
    circ = 2 * hh * 8; off = R.uniform(0, 2)
    for i in range(n):
        t = (i + 0.5) / n; rr = r * (1 - 0.06 * t + 0.012 * math.sin(t * PI)) + R.uniform(-0.008, 0.008); a = y0 + i * hh
        m = lathe([(rr - 0.008, a), (rr, a + 0.015), (rr + 0.003, a + hh / 2), (rr, a + hh - 0.015), (rr - 0.008, a + hh)], 24, angle=60)
        m.UV = np.c_[m.UV[:, 0] * circ / (TAU * (rr + 0.003)) + off + R.uniform(0, 2), (i + (m.P[:, 1] - a) / hh) * 0.25]
        m.P = m.P + (R.uniform(-0.006, 0.006), 0, R.uniform(-0.006, 0.006))
        tone = R.uniform(0.94, 1.04) * (0.82 + 0.18 * min(1, i / 4))
        m.C = np.repeat((tone * (1 + 0.12 * nz(m.P, 2, 2, seed)))[:, None], 3, 1); ms.append(m)
    g.add(COURSE, join(ms))
    ch2 = chips(R, (0.93, 0.16, 0.93), (0, y1 + 0.7, 0), 5, (0.03, 0.08)) + chips(R, (0.81, 0.08, 0.81), (0, y1 + 0.46, 0), 3)
    def capital(P):
        q = P - (0, y1, 0); rad = np.hypot(q[:, 0], q[:, 2])
        neck = np.maximum(rad - (r * 0.95 + 0.07 * sstep(0.02, 0.05, q[:, 1]) * sstep(0.17, 0.14, q[:, 1]) + 0.2 * sstep(0.16, 0.36, q[:, 1])), np.maximum(-q[:, 1], q[:, 1] - 0.42))
        d = smin(neck, boxd(q - (0, 0.46, 0), (0.81, 0.08, 0.81), 0.03), 0.02)
        d = smin(d, boxd(q - (0, 0.7, 0), (0.93, 0.16, 0.93), 0.04), 0.02)
        return chipped(d, P, ch2) + nz(P + seed * 5, 5, 3, seed + 1) * 0.016
    g.add(STONE, sculpt.mesh(F(capital), (-1.02, y1 - 0.05, -1.02), (1.02, y1 + 0.92, 1.02), h=0.025, tris=1400, cav=0.4))
family('tpier', column, 1, maxpts=500, lods=((0.45, 0.01), (0.2, 0.04)))
family('tpier2', column, 2, maxpts=500, lods=((0.45, 0.01), (0.2, 0.04)))


def archring(g, mat, hw, sp, cr, t=0.4, d=1.5, n=11, seed=0):
    """Hand-cut voussoirs round an elliptical arch in the xy plane, centred on z=0."""
    R = random.Random(seed); ry = cr - sp; ms = []
    for i in range(n):
        a0, a1 = PI * i / n + 0.004, PI * (i + 1) / n - 0.004; key = i == n // 2; tt = t * (1.25 if key else R.uniform(0.95, 1.05))
        j = R.uniform(-0.01, 0.015)
        pts = [((hw + j) * math.cos(a), sp + (ry + j) * math.sin(a)) for a in (a0, a1)] + [((hw + tt) * math.cos(a), sp + (ry + tt) * math.sin(a)) for a in (a1, a0)]
        dd = d + R.uniform(-0.05, 0.05) + (0.1 if key else 0)
        m = extrude(fillet(pts, 0.03, 1), dd, bev=0.04, seg=2, z0=-dd / 2 + R.uniform(-0.02, 0.02), angle=60)
        m = sculpt.worn(m, 0.012, 4, i + seed)
        m.C = np.full((len(m.P), 3), R.uniform(0.84, 1.08)); ms.append(m)
    g.add(mat, join(ms))

def _bay(g, hw, sp, cr, n):
    archring(g, STONE, hw, sp, cr, 0.42, 1.55, n, n)
    for e in (-1, 1):
        k = max(1, round(sp / 0.45))
        for i in range(k):
            g.add(STONE, sculpt.hewn(0.44, sp / k, 1.52, i + e + 5, 0.04, 0.012, 160, 24), T(e * (hw + 0.22), (i + 0.5) * sp / k, 0))
family('tarch', _bay, 0.88, 1.25, 2.45, 9, ground=False, maxpts=300, lods=((0.5, 0.02), (0.25, 0.05)))
family('tarch2', _bay, 2.3, 0.85, 3.25, 15, ground=False, maxpts=500, lods=((0.5, 0.02), (0.25, 0.05)))


def _block(g, seed, w=1.0, h=0.5, d=0.6):
    g.add(STONE, sculpt.hewn(w, h, d, seed, 0.04, 0.015, 260, 32, 4), T(0, h / 2, 0))
for i in range(3): family(f'block{i}', _block, 20 + i)


# ------------------------------------------------------------------ carving
def _blur(a, s):
    import cv2; return cv2.GaussianBlur(a.astype(np.float32), (0, 0), s)

def knotwork(S=256):
    """Height field of a carved medallion: interlaced strands inside a beaded ring, worn by age."""
    y, x = (np.mgrid[0:S, 0:S].astype(np.float32) / (S - 1)) * 2 - 1
    r = np.hypot(x, y); a = np.arctan2(y, x)
    ring = lambda c, w: np.sqrt(np.clip(1 - ((r - c) / w) ** 2, 0, 1))
    H = ring(0.92, 0.08) * 1.0
    H = np.maximum(H, 0.75 * ring(0.78, 0.045) * (0.55 + 0.45 * np.abs(np.cos(a * 16))))
    for k in range(6):
        t = k * TAU / 6; cx, cy = 0.33 * math.cos(t), 0.33 * math.sin(t)
        d = np.hypot(x - cx, y - cy); b = np.arctan2(y - cy, x - cx) - t
        band = np.sqrt(np.clip(1 - ((d - 0.33) / 0.07) ** 2, 0, 1))
        groove = 1 - 0.25 * np.clip(1 - ((d - 0.33) / 0.015) ** 2, 0, 1)
        H = np.maximum(H, band * groove * (0.7 + 0.25 * np.sin(b * 3)) * (r < 0.74))
    H = np.maximum(H, np.sqrt(np.clip(1 - (r / 0.14) ** 2, 0, 1)) * 1.1)
    P = np.stack([x, y, x * 0], -1)
    H = _blur(H, S / 300) * (0.9 + 0.25 * nz(P, 3, 3, 4)) + 0.06 * nz(P, 14, 2, 8)
    return H, r < 1.0

def medallion(g, rad, depth=0.12, tris=2500, mat=None):
    H, M = knotwork(); m = sculpt.relief(H, rad * 2, rad * 2, depth * rad, tris, M)
    h = m.P[:, 2] / (depth * rad); m.C = np.repeat((0.55 + 0.5 * np.clip(h, 0, 1))[:, None], 3, 1)
    g.add(mat or STONE.but(sc=0.5), m)

def glyphs(w=256, h=128, seed=5):
    """Height field of a framed panel of invented glyphs."""
    from PIL import Image, ImageDraw
    im = Image.new('L', (w, h), 0); d = ImageDraw.Draw(im); R = random.Random(seed)
    d.rectangle([4, 4, w - 5, h - 5], outline=255, width=6)
    for j in range(3):
        for i in range(8):
            cx, cy = 26 + i * 29, 28 + j * 36
            for _ in range(R.randint(2, 4)):
                t = R.randrange(5); a, b = cx + R.randint(-8, 8), cy + R.randint(-10, 10)
                if t == 0: d.line([a, cy - 12, a, cy + 12], fill=255, width=4)
                elif t == 1: d.line([cx - 9, b, cx + 9, b], fill=255, width=4)
                elif t == 2: d.ellipse([a - 5, b - 5, a + 5, b + 5], outline=255, width=3)
                elif t == 3: d.line([cx - 9, cy + 11, cx, cy - 11, cx + 9, cy + 11], fill=255, width=3)
                else: d.arc([cx - 10, cy - 12, cx + 10, cy + 12], 180, 360, fill=255, width=4)
    m = np.asarray(im, np.float32) / 255
    y, x = np.mgrid[0:h, 0:w].astype(np.float32) / 64; P = np.stack([x, y, x * 0], -1)
    return 1 - _blur(m, 1.3) * (0.8 + 0.5 * nz(P, 2, 2, seed)) + 0.15 * nz(P, 8, 2, seed + 1)

def tablet(g, w, h, depth=0.03, tris=1500):
    H = glyphs(); m = sculpt.relief(H, w, h, depth, tris); k = np.clip(m.P[:, 2] / depth, 0, 1)
    m.C = np.repeat((0.6 + 0.4 * k)[:, None], 3, 1); g.add(STONE, m)


def _shrine(g, kind):
    """A rock-cut altar facing +z, its back sunk into the wall."""
    R = np.random.default_rng(40 + kind)
    parts = [((0, 0.42, -0.5), (0.75, 0.48, 1.02)), ((0, 0.975, -0.45), (0.86, 0.075, 1.1))]
    if kind == 0: parts.append(((0, 1.9, -0.85), (0.72, 0.9, 0.75)))
    else: parts += [((0, 1.27, -0.8), (0.6, 0.23, 0.8)), ((0, 1.72, -0.95), (0.4, 0.23, 0.65))]
    ch = []
    for c, hh in parts: ch += [q for q in chips(R, hh, c, 8, (0.03, 0.09))]
    def f(P):
        d = np.full(len(P), 9.0)
        for i, (c, hh) in enumerate(parts):
            q = chipped(boxd(P - c, hh, 0.04), P, ch[i * 8:i * 8 + 8]); d = np.minimum(d, q)
        if kind == 0: d = np.minimum(d, cyld((P - (0, 2.75, -0.85))[:, [0, 2, 1]], 0.72, 0.75, 0.05))
        d = smax(d, -boxd(P - (0, 0.47, 0.53), (0.62, 0.31, 0.05), 0.01), 0.01)
        return d + nz(P + kind * 9, 4, 3, kind) * 0.02
    g.add(STONE, sculpt.mesh(F(f), (-1, -0.05, -1.7), (1, 3.6 if kind == 0 else 2.1, 0.8), h=0.03, tris=1500, keep=lambda C: (C[:, 1] > 0) & (C[:, 2] > -1.55), cav=0.45))
    with g.at(0, 0.47, 0.485): tablet(g, 1.22, 0.61, 0.03, 900)
    if kind == 0:
        with g.at(0, 2.45, -0.09): medallion(g, 0.62, 0.16, 1600)
family('shrine0', _shrine, 0, maxpts=400); family('shrine1', _shrine, 1, maxpts=400)


# ------------------------------------------------------------------ bedding
def pelt_mesh(w, d, height, edge, n=18, m=28, seed=0, e=3.0):
    """A hide lying on the floor. height(x, z) -> y; edge(a) -> outline radius factor at angle a."""
    u, v = np.meshgrid(np.linspace(-1, 1, n + 1), np.linspace(1, -1, m + 1))
    # a square grid pushed out to a rounded outline
    r = np.maximum(np.abs(u), np.abs(v)); a = np.arctan2(v, u)
    k = (np.abs(np.cos(a)) ** e + np.abs(np.sin(a)) ** e) ** (-1 / e) * edge(a)
    X, Z = np.cos(a) * r * k * w / 2, np.sin(a) * r * k * d / 2
    Y = np.maximum(height(X, Z), 0.0) * sstep(1.0, 0.6, r) ** 0.8 + 0.004
    return grid(np.stack([X, Y, Z], -1), np.stack([X + seed * 0.37, -Z + seed * 0.21], -1))


def _bed(g, seed):
    """Sheepskins heaped into a bed with a rolled bolster at the head (-z), and a darker pelt thrown over the foot."""
    from surf import fur
    R = np.random.default_rng(seed + 3); ph = R.uniform(0, 6, 4)
    def outline(a, s=0):
        # the four legs of a hide reach out at the corners
        legs = 0.16 * np.maximum(np.cos(4 * (a - PI / 4) + 0.3 * s), 0) ** 3
        return 0.94 + legs + 0.06 * np.sin(a * 3 + ph[s]) + 0.05 * np.sin(a * 7 + ph[s + 1]) + 0.03 * np.sin(a * 13 + ph[0])
    def hgt(X, Z):
        P = np.stack([X, X * 0 + seed, Z], -1)
        lump = nz(P, 1.8, 3, seed) * 0.09
        # pressed flat where the sleeper lies, heaped along the sides and rolled up under the head
        side = 0.08 * sstep(0.2, 0.5, np.abs(X)); head = 0.1 * np.exp(-((Z + 1.0) / 0.22) ** 2)
        return 0.025 + side + head + lump * (0.15 + sstep(0.15, 0.5, np.abs(X)))
    def shade(m, k=1.0):
        tone = (1 + 0.5 * nz(m.P, 1.3, 3, seed + 9)) * k
        m.C = np.stack([tone * 1.04, tone, tone * 0.94], 1); return m
    g.add(fur(['#b4aa9a', '#a39680'][seed % 2], 0.075, 0.7), shade(pelt_mesh(1.5, 2.55, hgt, outline, seed=seed)))
    sg = 1 if seed % 2 else -1
    # the bolster: a rolled skin
    b = superellipsoid(0.8, 0.2, 0.4, 0.7, 0.6, 18, 8); b = displace(b, 0.05, 4, seed + 2)
    b = b.xf(xf(0.04 * sg, 0.1, -1.02, 0.15 * sg)); b.UV = np.c_[b.P[:, 0] + 0.3, b.P[:, 2] * 0.8 + b.P[:, 1] * 0.8]
    g.add(fur(['#9a8c78', '#b8ae9c'][seed % 2], 0.07, 0.7), shade(b))
    # a second skin over the foot
    def h2(X, Z):
        P = np.stack([X, X * 0, Z], -1)
        return 0.11 + 0.06 * sstep(0.15, 0.5, np.abs(X + sg * 0.15)) + 0.08 * nz(P, 2.5, 2, seed + 4) + 0.025 * np.sin(X * 8 + Z * 5 + seed)
    t = pelt_mesh(1.4, 0.85, h2, lambda a: outline(a, 2), 16, 10, seed + 5, 2.5)
    g.add(fur(['#6a5442', '#7a6c5e'][seed % 2], 0.07, 0.7), shade(t.xf(xf(sg * 0.2, 0.0, 1.0, sg * 0.3))))
for i in range(2): family(f'furs{i}', _bed, i, maxpts=200, aor=0.3, lods=((0.5, 0.03), (0.25, 0.1)))


def _stool(g):
    """A rough three-legged stool of split timber."""
    W = Mat('x_wood', '#5e4634', 0.7, y=0.5)
    top = lathe([(0, 0.36), (0.2, 0.36), (0.215, 0.375), (0.215, 0.405), (0.2, 0.42), (0, 0.42)], 20, angle=50)
    g.add(W, sculpt.worn(top, 0.006, 8, 3))
    for i in range(3):
        a = i * TAU / 3; c, s = math.cos(a), math.sin(a)
        g.rod(W, (c * 0.11, 0.37, s * 0.11), (c * 0.2, 0.0, s * 0.2), 0.026, 7, r2=0.02)
        b = a + TAU / 3
        g.rod(W, (c * 0.165, 0.14, s * 0.165), (math.cos(b) * 0.165, 0.14, math.sin(b) * 0.165), 0.012, 5)
piece('stool3')(_stool)


def _books(g):
    R = random.Random(2); y = 0
    for j, (w, t, d, c) in enumerate(((0.17, 0.045, 0.24, '#5a2a22'), (0.15, 0.035, 0.21, '#3a4638'), (0.13, 0.03, 0.19, '#6e5a34'))):
        with g.at(R.uniform(-0.01, 0.01), y, 0, R.uniform(-0.35, 0.35)):
            L = Mat('x_leather', c, 0.6, y=0.5)
            g.box(L, -w / 2, 0, -d / 2, w / 2, 0.005, d / 2, 0.002); g.box(L, -w / 2, t - 0.005, -d / 2, w / 2, t, d / 2, 0.002)
            g.box(L, -w / 2, 0, -d / 2, -w / 2 + 0.008, t, d / 2, 0.003)
            g.box(Mat('plain', '#c8b898', 0.9), -w / 2 + 0.006, 0.005, -d / 2 + 0.005, w / 2 - 0.005, t - 0.005, d / 2 - 0.005, 0)
        y += t
piece('books', lit='p')(_books)


def candle_mesh(r, h, n=10, seed=0):
    """A burnt-down candle with an uneven rim; v runs up to the flame."""
    R = np.random.default_rng(seed); a = np.linspace(0, TAU, n + 1)
    rim = 1 + 0.06 * np.sin(a * 2 + seed) + 0.04 * np.sin(a * 3 + seed * 2); rim[-1] = rim[0]
    rows = [(1.12, 0.0), (1.0, 0.08), (1.0, 0.55), (1.0, 0.85), (0.97, 1.0), (0.75, 0.97), (0.0, 0.9)]
    P = np.array([[(r * k * math.sin(t), h * (y * (1 + (rm - 1) * y ** 4)), r * k * math.cos(t)) for t, rm in zip(a, rim)] for k, y in rows])
    UV = np.stack(np.meshgrid(a / TAU, [min(1, y) for _, y in rows]), -1)
    return grid(P, UV)

def _votive(g): g.add(wax('#d8c4a0', 1.6), candle_mesh(0.03, 0.15, 8, 1))
piece('votive', lit='p', lods=((1, 0), (0.5, 0.1)))(_votive)
