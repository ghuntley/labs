# T-70 style X-wing. f = metres aft of the nose.
import math
import numpy as np
from kit import *

Z0 = 7.2
def z(f): return f - Z0

# f, half width, top, bottom, top half width, bottom half width, shoulder y, chine y
SEC = [
    (0.00, 0.17, -0.06, -0.12, 0.11, 0.11, -0.08, -0.10),
    (0.30, 0.23, 0.02, -0.20, 0.14, 0.13, -0.06, -0.12),
    (1.00, 0.30, 0.15, -0.33, 0.18, 0.16, -0.03, -0.17),
    (1.75, 0.35, 0.25, -0.42, 0.21, 0.19, 0.00, -0.21),
    (1.80, 0.33, 0.23, -0.42, 0.20, 0.19, 0.00, -0.21),
    (3.20, 0.43, 0.40, -0.50, 0.24, 0.23, 0.04, -0.24),
    (4.60, 0.55, 0.56, -0.56, 0.29, 0.29, 0.08, -0.26),
    (5.60, 0.65, 0.66, -0.60, 0.36, 0.33, 0.12, -0.28),
    (6.60, 0.76, 0.76, -0.64, 0.43, 0.38, 0.16, -0.30),
    (7.60, 0.86, 0.90, -0.70, 0.50, 0.44, 0.22, -0.32),
    (7.90, 0.90, 0.98, -0.74, 0.54, 0.48, 0.26, -0.34),
]

def sec(f):
    A = np.array(SEC)
    return [np.interp(f, A[:, 0], A[:, i]) for i in range(1, 8)]

def ring(f, w, top, bot, wt, wb, ys, yc, r=0.035):
    P = [(wt, top), (-wt, top), (-w, ys), (-w, yc), (-wb, bot), (wb, bot), (w, yc), (w, ys)]
    P = chamfer(P, r, 1)
    return np.column_stack([P, np.full(len(P), z(f))])

def surf(f, t, side=1):
    """Point on the upper sloped flank: t=0 at shoulder, 1 at top edge."""
    w, top, bot, wt, wb, ys, yc = sec(f)
    return V(side * (w + (wt - w) * t), ys + (top - ys) * t, z(f))

def plate_on(m, f0, f1, t0, t1, side, th, mat, bev=0.012):
    """A raised plate lying on the sloped flank."""
    def P(f, t, o):
        p = surf(f, t, side); w, top, bot, wt, wb, ys, yc = sec(f)
        n = norm(V(side * (top - ys), w - wt, 0)); return p + n * o
    a = [P(f0, t0, -0.01), P(f0, t1, -0.01), P(f1, t1, -0.01), P(f1, t0, -0.01)]
    e = 0.02
    b = [P(f0 + e, t0 + 0.03, th), P(f0 + e, t1 - 0.03, th), P(f1 - e, t1 - 0.03, th), P(f1 - e, t0 + 0.03, th)]
    m.loft([a, b], mat, cap0=False, cap1=True, smooth=20)

HINGE = 0.84
OPEN = 26.0


def build(detail=1.0):
    m = Model(detail)
    hi = detail >= 1
    # ------------------------------------------------------------ forward fuselage
    fs = [s[0] for s in SEC]
    rings = [ring(f, *sec(f)) for f in fs]
    m.loft(rings, 'hull', cap0=True, cap1=False, smooth=30, capmat='dark')

    # nose sensor slot and chin
    m.box((0, -0.09, z(0.0)), (0.18, 0.03, 0.03), 'black', bev=0.005)
    # spine plates
    def topplate(f0, f1, k0, k1, th, mat='hull'):
        def q(f, k, o):
            w, top, bot, wt, *_ = sec(f); return [V(-wt * k, top + o, z(f)), V(wt * k, top + o, z(f))]
        a = q(f0, k0, -0.01); b = q(f1, k1, -0.01); c = q(f0 + .03, k0 * .9, th); d = q(f1 - .03, k1 * .9, th)
        m.loft([[a[0], a[1], c[1], c[0]], [b[0], b[1], d[1], d[0]]], mat, smooth=20)
    topplate(2.0, 3.0, 0.7, 0.75, 0.025)
    topplate(3.1, 4.3, 0.8, 0.8, 0.03)
    topplate(4.4, 4.95, 0.85, 0.85, 0.03)
    topplate(0.9, 1.5, 0.5, 0.6, 0.012, 'dark')
    for sd in (1, -1):
        plate_on(m, 2.1, 3.3, 0.25, 0.8, sd, 0.02, 'hull')
        plate_on(m, 3.45, 4.7, 0.2, 0.75, sd, 0.025, 'hull')
        plate_on(m, 4.85, 6.3, 0.12, 0.5, sd, 0.03, 'hull')
        plate_on(m, 6.45, 7.5, 0.1, 0.6, sd, 0.035, 'hull')
        # torpedo port on the chine
        w, top, bot, wt, wb, ys, yc = sec(5.3)
        m.cyl((sd * (w - 0.02), (ys + yc) / 2, z(5.3)), (sd * (w + 0.025), (ys + yc) / 2, z(5.3)), 0.12, 'dark', seg=16, bev=0.01)
        m.cyl((sd * (w + 0.0), (ys + yc) / 2, z(5.3)), (sd * (w + 0.035), (ys + yc) / 2, z(5.3)), 0.07, 'black', seg=12)
        # side strake
        pts = []
        for f in (2.2, 4.0, 5.0):
            w, top, bot, wt, wb, ys, yc = sec(f); pts.append(V(sd * (w + 0.005), yc + 0.06, z(f)))
        m.lod = 1; m.tube(pts, 0.022, 'steel', seg=6); m.lod = 0

    # ------------------------------------------------------------ canopy
    # (f, half base width, half roof width, base y, roof y)
    C = [(4.95, 0.25, 0.13, 0.57, 0.60), (5.5, 0.33, 0.19, 0.60, 0.80), (6.2, 0.40, 0.23, 0.66, 1.02),
         (6.75, 0.43, 0.25, 0.72, 1.13), (7.25, 0.45, 0.26, 0.78, 1.14), (7.8, 0.48, 0.30, 0.88, 1.01)]
    def cring(c, g=0.0):
        f, wb_, wt_, yb, yt = c
        P = chamfer([(wb_ + g, yb - 0.08), (wb_ + g, yb), (wt_ + g, yt + g), (-wt_ - g, yt + g), (-wb_ - g, yb), (-wb_ - g, yb - 0.08)], 0.03)
        return np.column_stack([P, np.full(len(P), z(f))])
    m.loft([cring(c) for c in C[:5]], 'glass', cap0=False, cap1=False, smooth=25)
    m.loft([cring(c, 0.012) for c in C[4:]], 'hull', cap0=False, cap1=True, smooth=25)
    # frame struts
    for idx in range(4):
        path = []
        for (f, wb_, wt_, yb, yt) in C[:5]:
            path.append([(wb_, yb + 0.01, z(f)), (wt_, yt, z(f)), (-wt_, yt, z(f)), (-wb_, yb + 0.01, z(f))][idx])
        m.tube(path, 0.032 if idx in (1, 2) else 0.04, 'hull', seg=6)
    for ci in (0, 3, 4):
        f, wb_, wt_, yb, yt = C[ci]
        m.tube(bez([(wb_, yb - 0.03, z(f)), (wb_, yb + 0.01, z(f)), (wt_, yt, z(f)), (0, yt + 0.005, z(f)), (-wt_, yt, z(f)), (-wb_, yb + 0.01, z(f)), (-wb_, yb - 0.03, z(f))], 2), 0.04 if ci != 3 else 0.03, 'hull', seg=6)
    # headrest fairing behind the canopy
    m.box((0, 1.04, z(7.55)), (0.40, 0.14, 0.5), 'hull', bev=0.03, top=0.85)

    # ------------------------------------------------------------ rear fuselage
    W, TOP, BOT, WT, WB, YS, YC = 0.90, 1.00, -0.76, 0.56, 0.50, 0.30, -0.34
    BAYW, BAYD = 0.32, 0.74
    def rring(f, k=1.0, bay=True, dy=0.0):
        w, top, bot, wt, wb, ys, yc = W * k, TOP * k + dy, BOT * k + dy, WT * k, WB * k, YS * k + dy, YC * k + dy
        bw = BAYW
        d = BAYD if bay else top - 0.004
        P = [(bw, top), (bw, d), (-bw, d), (-bw, top), (-wt, top), (-w, ys), (-w, yc), (-wb, bot), (wb, bot), (w, yc), (w, ys), (wt, top)]
        return P
    def R3(P, f): P = np.array(P); return np.column_stack([P, np.full(len(P), z(f))])
    def solid(f, k=1.0, dy=0.0):
        return ring(f, W * k, TOP * k + dy, BOT * k + dy, WT * k, WB * k, YS * k + dy, YC * k + dy)
    m.loft([rings[-1], solid(7.95)], 'hull', cap0=False, cap1=True, capmat='dark', smooth=30)
    bay = [R3(chamfer(rring(0), 0.03), f) for f in (7.95, 10.35)]
    # faces 0..5 are the trench (2 per corner)
    m.loft(bay, 'hull', cap0=False, cap1=False, smooth=30, mats=lambda i, j: 'dark' if 1 <= j <= 6 else 'hull')
    m.loft([solid(10.35), solid(10.95), solid(11.35, 0.95, -0.02), solid(11.55, 0.88, -0.03)], 'hull', cap0=True, cap1=False, capmat='dark', smooth=30)
    # recessed rear machinery
    o = solid(11.55, 0.88, -0.03); i1 = solid(11.55, 0.77, -0.03); i2 = solid(11.38, 0.73, -0.03)
    p = m.loft([o, i1, i2], 'hull', cap0=False, cap1=True, capmat='black', smooth=20, mats=lambda i, j: 'hull' if i == 0 else 'dark')
    # make sure the rim faces aft
    f0 = p.v[list(p.f[0])]
    if np.cross(f0[1] - f0[0], f0[2] - f0[1])[2] < 0: p.f = [q[::-1] for q in p.f]
    m.lathe([(z(11.38), 0.30), (z(11.46), 0.30), (z(11.48), 0.26), (z(11.48), 0.2), (z(11.52), 0.18), (z(11.52), 0.1), (z(11.56), 0.07), (z(11.56), 0)], 'steel', c=(0, 0.08, 0), seg=20,
            mats=['steel', 'steel', 'dark', 'steel', 'steel', 'dark', 'steel'])
    if hi:
        m.lod = 1; m.uvs = 0.6
        rng = np.random.default_rng(3)
        for k in range(16):
            a = k / 16 * 2 * math.pi + 0.2; rr = 0.40 + 0.06 * (k % 2)
            cx, cy = math.cos(a) * rr, 0.08 + math.sin(a) * rr * 1.05
            if k % 3 == 0: m.cyl((cx, cy, z(11.38)), (cx, cy, z(11.50)), 0.06, 'steel', seg=8)
            else: m.box((cx, cy, z(11.44)), (0.14, 0.09, 0.08 + rng.random() * 0.05), 'dark' if k % 2 else 'steel', bev=0.01, R=rot('z', math.degrees(a)))
        for k in range(8):
            a = k / 8 * 2 * math.pi
            m.box((math.cos(a) * 0.23, 0.08 + math.sin(a) * 0.23, z(11.49)), (0.1, 0.03, 0.03), 'dark', bev=0, R=rot('z', math.degrees(a)))
        m.lod = 0; m.uvs = 1
    # bay contents: droid + machinery
    m.greeble(T(0, BAYD, z(9.52)), 0.6, 1.55, 0.24, ['steel', 'dark', 'steel', 'grey'], n=24, seed=11, pipes=0.4)
    if hi:
        m.lod = 1
        for sd in (1, -1):
            m.tube(bez([(sd * 0.2, BAYD + 0.17, z(8.7)), (sd * 0.16, BAYD + 0.2, z(9.2)), (sd * 0.2, BAYD + 0.16, z(9.7)), (sd * 0.12, BAYD + 0.18, z(10.35))], 4), 0.03, 'copper', seg=6)
        m.lod = 0
    else:
        m.box((0, BAYD + 0.07, z(9.45)), (0.44, 0.14, 1.5), 'steel', bev=0)
    # droid
    dc = (0, 0, z(8.35))
    D = BAYD + 0.30
    m.lathe([(BAYD, 0.26), (D - 0.02, 0.26), (D, 0.245)], 'droid', c=dc, axis='y', seg=24)
    m.sphere((0, D, z(8.35)), 0.25, 'droidhead', seg=24, rings=8, a0=0, a1=90)
    m.box((0, D + 0.15, z(8.35) - 0.2), (0.1, 0.09, 0.08), 'black', bev=0.01, R=rot('x', 30))
    m.box((0.1, D + 0.08, z(8.35) - 0.215), (0.04, 0.03, 0.03), 'lamp', bev=0)
    # deck plates behind the bay
    m.box((0, TOP + 0.015, z(10.66)), (0.86, 0.04, 0.5), 'hull', bev=0.015, bottom=False)
    if hi:
        m.lod = 1
        for k in range(4): m.box((0, TOP + 0.04, z(10.51 + k * 0.1)), (0.5, 0.02, 0.045), 'dark', bev=0)
        m.lod = 0
    # belly keel
    m.box((0, BOT - 0.03, z(9.4)), (0.6, 0.1, 2.8), 'grey', bev=0.03)
    m.box((0, -0.61, z(6.4)), (0.4, 0.08, 2.4), 'grey', bev=0.03)

    # hinge blocks on the flanks
    for sd in (1, -1):
        m.box((sd * 0.92, -0.02, z(9.5)), (0.16, 0.56, 2.6), 'dark', bev=0.03)
        for f in (8.5, 9.5, 10.5):
            m.cyl((sd * 0.97, 0, z(f - 0.3)), (sd * 0.97, 0, z(f + 0.3)), 0.13, 'steel', seg=12, bev=0.02)
        # flank plating above and below the hinge
        m.lod = 1
        if hi:
            for k in range(6):
                m.box((sd * 0.735, 0.65, z(8.3 + k * 0.45)), (0.05, 0.34, 0.38), 'hull', bev=0.015, R=rot('z', sd * 26))
        m.lod = 0

    # ------------------------------------------------------------ wings
    # Built for the right side in the closed pose; `up` = +1 upper foil, -1 lower.
    for up in (1, -1):
        start = len(m.parts)
        m.group = 1 if up > 0 else 2
        wing(m, up, hi)
        m.group = 0
        for q in m.mirror_x(start): q.group += 2
    m.marks = {
        'hinge': [HINGE, 0.0],
        'open': OPEN,
        'muzzle': [[CX, 0.19, z(5.05)], [CX, -0.19, z(5.05)]],
        'exhaust': [[EX, EY, z(12.42), 0.27]],
        'droid': [0, BAYD + 0.4, z(8.35)],
    }
    return m

EX, EY = 1.92, 0.44
CX = 5.75


def half_lathe(m, prof, mat, up, c, seg=20, mats=None, capmat='dark', inner=True):
    """Half cylinder about the z axis through c, on the `up` side of the split plane."""
    a0, a1 = (0, 180) if up > 0 else (180, 360)
    m.lathe(prof, mat, c=c, seg=seg, a0=a0, a1=a1, mats=mats)
    if inner:
        # flat cap on the split plane
        L = [(c[0] + r, t) for t, r in prof]; Rr = [(c[0] - r, t) for t, r in prof[::-1]]
        poly = [p for p in L + Rr]
        clean = [poly[0]]
        for p in poly[1:]:
            if abs(p[0] - clean[-1][0]) + abs(p[1] - clean[-1][1]) > 1e-6: clean.append(p)
        if abs(clean[0][0] - clean[-1][0]) + abs(clean[0][1] - clean[-1][1]) < 1e-6: clean.pop()
        P = np.array(clean)
        if area2(P) < 0: P = P[::-1]
        v = np.column_stack([P[:, 0], np.full(len(P), c[1]), P[:, 1]])
        # CCW in (x,z) faces -y
        tris = earclip(P)
        if up < 0: tris = [t[::-1] for t in tris]
        q = Part(v, tris, capmat); q.closed = False; m.add(q)


def foil(m, stations, up, mat='hull', inner='inner', th=0.12, split='lead'):
    """stations: (x, f_lead, f_trail, thickness). Flat side on the split plane."""
    rings = []
    for (x, fl, ft, t) in stations:
        c = ft - fl
        # profile (f, y) from the split plane around the outer skin
        if split == 'lead':   # lower foil: sharp leading edge, blunt trailing edge
            pr = [(fl, 0.0), (fl + 0.10 * c, 0.75 * t), (fl + 0.25 * c, t), (ft - 0.03, t), (ft, t - 0.03), (ft, 0.0)]
        else:                 # upper foil: blunt leading edge, tapered trailing edge
            pr = [(fl, 0.0), (fl, t - 0.03), (fl + 0.03, t), (fl + 0.6 * c, t), (ft - 0.02, 0.45 * t), (ft, 0.3 * t), (ft, 0.0)]
        rings.append(np.array([(x, up * y, z(f)) for f, y in pr]))
    n = len(rings[0])
    m.loft(rings, mat, smooth=30, mats=lambda i, j: inner if j == n - 1 else mat)


def wing(m, up, hi):
    s = up
    c = (EX, 0, 0)
    # ---- engine cowl (half drum)
    prof = [(z(8.55), 0.0), (z(8.55), 0.76), (z(8.12), 0.80), (z(8.0), 0.84), (z(8.0), 0.90), (z(8.07), 0.97), (z(8.42), 0.98),
            (z(8.46), 0.93), (z(8.56), 0.93), (z(8.60), 0.96), (z(9.05), 0.93), (z(9.3), 0.84), (z(9.42), 0.72), (z(9.5), 0.70),
            (z(10.1), 0.66), (z(10.5), 0.58), (z(10.62), 0.50), (z(10.66), 0.0)]
    mats = ['black', 'dark', 'steel', 'steel', 'hull', 'hull', 'steel', 'dark', 'steel', 'hull', 'hull', 'grey', 'steel', 'hull', 'hull', 'grey', 'dark']
    half_lathe(m, prof, 'hull', s, c, seg=22, mats=mats)
    half_lathe(m, [(z(8.18), 0.0), (z(8.28), 0.17), (z(8.56), 0.26)], 'steel', s, c, seg=12, inner=False)
    half_lathe(m, [(z(8.5), 0.5), (z(8.36), 0.52), (z(8.5), 0.55)], 'steel', s, c, seg=16, inner=False)
    if hi:
        m.lod = 1; m.uvs = 0.5
        for k in range(13):
            a = 7 + k * 13.8
            A = math.radians(a if s > 0 else a + 180)
            R = rot('z', math.degrees(A)) @ rot('x', 35)
            m.box((EX + math.cos(A) * 0.51, math.sin(A) * 0.51, z(8.42)), (0.52, 0.02, 0.16), 'steel', bev=0, R=R)
        # cowl straps
        for a in (35, 90, 145):
            A = math.radians(a) * s
            m.box((EX + math.cos(A) * 0.69, math.sin(A) * 0.69, z(9.85)), (0.06, 0.16, 0.6), 'grey', bev=0.015, R=rot('z', math.degrees(A)))
        m.lod = 0; m.uvs = 1
    # ---- exhaust (full circle)
    ec = (EX, s * EY, 0)
    ep = [(z(10.2), 0.42), (z(10.75), 0.40), (z(10.95), 0.31), (z(11.3), 0.30), (z(11.35), 0.335), (z(11.5), 0.335), (z(11.55), 0.30),
          (z(11.95), 0.30), (z(12.0), 0.33), (z(12.42), 0.33), (z(12.47), 0.30), (z(12.47), 0.265), (z(12.36), 0.25), (z(12.36), 0.0)]
    em = ['hull', 'hull', 'steel', 'steel', 'grey', 'steel', 'hull', 'burnt', 'burnt', 'burnt', 'burnt', 'dark', 'glow']
    m.lathe(ep, 'hull', c=ec, seg=24, mats=em)
    if hi:
        m.lod = 1; m.uvs = 0.5
        for k in range(14):
            A = k / 14 * 2 * math.pi
            m.box((EX + math.cos(A) * 0.335, s * EY + math.sin(A) * 0.335, z(12.21)), (0.03, 0.035, 0.38), 'burnt', bev=0, R=rot('z', math.degrees(A)))
        for k in range(4):
            A = math.radians(25 + k * 43) * s
            m.tube(bez([(EX + math.cos(A) * 0.62, math.sin(A) * 0.62, z(10.2)), (EX + math.cos(A) * 0.5, s * 0.2 + math.sin(A) * 0.45, z(10.75)), (EX + math.cos(A) * 0.32, s * EY + math.sin(A) * 0.32, z(11.05))], 3), 0.035, 'steel', seg=6)
        m.lod = 0; m.uvs = 1

    # ---- root structure between fuselage and engine
    def yb(a, b): return (a, b) if s > 0 else (-b, -a)
    y0, y1 = yb(0.0, 0.24)
    m.slab([(0.86, z(8.3)), (1.4, z(8.2)), (1.4, z(10.9)), (0.86, z(10.9))], y0, y1, 'grey', bev=0.03)
    for f in (8.6, 9.5, 10.4):
        m.box((1.08, s * 0.29, z(f)), (0.4, 0.14, 0.42), 'hull', bev=0.03)

    # ---- outboard root housing
    X1, X2 = 2.4, 3.4
    fa, fb = (8.5, 10.8) if s > 0 else (8.3, 10.6)
    def block(x0, x1, f0, f1, t0, t1, mat='hull', ch=0.07, cut=0.0, nose=0.3, b0=0.0):
        def rr(x, t, ff0, ff1):
            pr = [(ff0, b0), (ff0, b0 + (t - b0) * 0.5), (ff0 + nose, t), (ff1 - ch, t), (ff1, t - ch), (ff1, b0)]
            return np.array([(x, s * y, z(f)) for f, y in pr])
        m.loft([rr(x0, t0, f0, f1), rr(x1, t1, f0 + cut, f1 - cut * 0.3)], mat, smooth=30, mats=lambda i, j: 'inner' if j == 5 else mat)
    block(X1, X2, fa, fb, 0.46, 0.30, cut=0.15)
    block(X2, X2 + 0.12, fa + 0.3, fb - 0.15, 0.30, 0.2, 'grey', nose=0.2)
    block(2.62, 3.18, fa + 0.4, fb - 0.2, 0.56, 0.47, 'hull', b0=0.2, nose=0.35)
    block(2.74, 3.04, fa + 0.85, fa + 1.45, 0.61, 0.57, 'grey', b0=0.4, nose=0.12, ch=0.03)
    if hi:
        m.lod = 1
        for k in range(4):
            m.box((2.9, s * 0.52, z(fb - 0.72 + k * 0.11)), (0.38, 0.05, 0.05), 'dark', bev=0, R=rot('z', -s * 9))
        m.cyl((3.3, s * 0.36, z(fa + 0.5)), (3.3, s * 0.36, z(fb - 0.2)), 0.045, 'steel', seg=8)
        m.lod = 0
        flipm = lambda x, f: T(x, 0, z(f)) if s < 0 else RT(rot('z', 180), (x, 0, z(f)))
        m.greeble(flipm(3.0, (fa + fb) / 2 + 0.05), 0.75, 1.8, 0.1, ['steel', 'dark', 'grey'], n=14, seed=20 + s, pipes=0.45)
        m.greeble(flipm(EX, 9.55), 0.9, 1.8, 0.09, ['steel', 'dark', 'steel'], n=12, seed=30 + s, pipes=0.5)

    # ---- blade
    XR, XT = 3.4, CX - 0.07
    def lead(x): return 8.5 + (x - XR) / (XT - XR) * 0.32
    def trail(x): return 11.3 + (x - XR) / (XT - XR) * -0.62
    MID = 9.75
    if s > 0:
        foil(m, [(XR - 0.1, MID, trail(XR), 0.16), (4.5, MID, trail(4.5), 0.13), (XT, MID, trail(XT), 0.11)], s, split='trail')
        foil(m, [(XR, MID + 0.06, MID + 0.5, 0.22), (4.3, MID + 0.06, MID + 0.36, 0.16)], s, mat='hull', split='trail')
        ch0, ch1 = MID + 0.15, MID + 0.6
    else:
        foil(m, [(XR - 0.1, lead(XR), MID, 0.16), (4.5, lead(4.5), MID, 0.13), (XT, lead(XT), MID, 0.11)], s, split='lead')
        foil(m, [(XR, MID - 0.5, MID - 0.08, 0.22), (4.3, MID - 0.38, MID - 0.08, 0.16)], s, mat='hull', split='trail')
        m.fin([(z(9.05), 0), (z(9.65), 0), (z(9.65), 0.2), (z(9.4), 0.2)], 4.1, 4.16, 'grey', bev=0.01)
        m.cyl((4.13, 0.14, z(8.95)), (4.13, 0.14, z(9.72)), 0.055, 'steel', seg=8)
        ch0, ch1 = MID - 0.62, MID - 0.15
    if hi:
        # spar channel on the split face
        m.lod = 1; m.uvs = 0.6
        yy = -s * 0.02
        for f in (ch0, ch1): m.box((4.5, yy, z(f)), (2.1, 0.05, 0.05), 'grey', bev=0)
        m.cyl((3.5, -s * 0.035, z(ch0 + 0.15)), (5.5, -s * 0.035, z(ch0 + 0.15)), 0.03, 'steel', seg=6)
        for k in range(7):
            m.box((3.65 + k * 0.29, -s * 0.025, z((ch0 + ch1) / 2 + 0.06)), (0.12 + 0.08 * (k % 2), 0.05, 0.2), 'steel' if k % 3 else 'dark', bev=0)
        m.lod = 0; m.uvs = 1
    # tip knuckle
    m.box((XT, s * 0.11, z(9.8 if s > 0 else 9.6)), (0.24, 0.24, 1.5 if s > 0 else 1.4), 'hull', bev=0.06)

    # ---- cannon
    cc = (CX, s * 0.19, 0)
    cp = [(z(5.0), 0.0), (z(5.0), 0.025), (z(5.55), 0.028), (z(5.6), 0.07), (z(5.8), 0.08), (z(5.85), 0.045), (z(6.9), 0.047), (z(6.95), 0.068),
          (z(8.1), 0.072), (z(8.15), 0.11), (z(8.25), 0.11), (z(8.3), 0.18), (z(8.6), 0.19), (z(8.65), 0.17), (z(8.8), 0.17), (z(8.85), 0.215),
          (z(10.6), 0.215), (z(10.7), 0.15), (z(11.0), 0.15), (z(11.05), 0.12), (z(11.05), 0.08), (z(11.0), 0.0)]
    cm = ['steel', 'steel', 'steel', 'grey', 'steel', 'steel', 'steel', 'hull', 'steel', 'steel', 'steel', 'grey', 'steel', 'dark', 'hull', 'hull', 'hull', 'grey', 'steel', 'steel', 'black']
    m.lathe(cp, 'hull', c=cc, seg=16, mats=cm)
    for k in range(2):
        A = math.radians(90 + k * 180)
        d = V(math.cos(A), math.sin(A), 0); o = V(cc[0], cc[1], z(5.75))
        path = [o + d * r + V(0, 0, dz) for r, dz in ((0.05, 0.0), (0.15, 0.02), (0.24, 0.1), (0.28, 0.24))]
        m.tube(bez(path, 3) if hi else path, 0.025, 'steel', seg=6)
    if hi:
        m.lod = 1
        m.box((CX, s * 0.40, z(9.75)), (0.12, 0.05, 1.2), 'grey', bev=0.015)
        for k in range(3): m.cyl((CX, s * 0.19, z(9.0 + k * 0.12)), (CX, s * 0.19, z(9.05 + k * 0.12)), 0.23, 'steel', seg=16)
        m.lod = 0


BAKE = dict(ao=1.4, bevel=0.05, lod=0.22)
PAINT = dict(paint=True, cell=(1.5, 0.8), grime=0.85, vary=0.12, odd=0.18)


def proj(g, u, v, ax):
    x, y, zz = np.abs(g.p[:, 0]), g.p[:, 1], g.p[:, 2]
    f = zz + Z0
    wingp = g.g > 0
    # wrap panels around the engine drums and cannons
    r = np.hypot(x - EX, y)
    drum = wingp & (r < 1.02) & (f < 10.7) & (np.abs(g.n[:, 2]) < 0.7) & (np.abs(y) > 0.02)
    ang = np.arctan2(np.abs(y), x - EX)
    u = np.where(drum, zz, u); v = np.where(drum, ang * 0.9, v); ax = np.where(drum, 5, ax)
    rc = np.hypot(x - CX, np.abs(y) - 0.19)
    can = wingp & (rc < 0.26) & (x > CX - 0.24)
    u = np.where(can, zz, u); v = np.where(can, np.arctan2(np.abs(y) - 0.19, x - CX) * 0.2, v); ax = np.where(can, 6, ax)
    return u, v, ax


def markings(g, S):
    from tex import ss, mix, fbm, h1, panels
    x, y, zz = np.abs(g.p[:, 0]), g.p[:, 1], g.p[:, 2]
    f = zz + Z0
    body = g.g == 0; wingp = ~body; upper = (g.g == 1) | (g.g == 3)
    hull = g.is_('hull')
    A = np.array(SEC)
    w = np.interp(f, A[:, 0], A[:, 1]); top = np.interp(f, A[:, 0], A[:, 2]); wt = np.interp(f, A[:, 0], A[:, 4]); ys = np.interp(f, A[:, 0], A[:, 6]); yc = np.interp(f, A[:, 0], A[:, 7])
    t = (y - ys) / np.maximum(top - ys, 1e-3)   # 0 shoulder .. 1 deck
    pm = np.zeros(len(x), np.float32)
    # flank stripe sweeping up toward the cockpit
    lo = 0.18 + 0.25 * ss(3.0, 6.5, f)
    pm = np.maximum(pm, body * (f > 1.9) * (f < 7.7) * (t > lo) * (t < lo + 0.38) * (y > ys))
    pm = np.maximum(pm, body * (f > 2.0) * (f < 4.95) * (x < wt * 0.55) * (y > top - 0.05))
    # chevrons on the nose
    pm = np.maximum(pm, body * (np.abs(f - 1.2 - x * 0.8) < 0.09) * (y > ys))
    # rear deck rails
    pm = np.maximum(pm, body * (f > 7.95) * (f < 11.0) * (x > 0.40) * (x < 0.52) * (y > 0.95))
    pm = np.maximum(pm, body * (f > 7.95) * (f < 11.3) * (np.abs(y - 0.48) < 0.07) * (x > 0.7))
    # engine band
    r = np.hypot(x - EX, y)
    pm = np.maximum(pm, wingp * (r < 1.05) * (f > 8.14) * (f < 8.36))
    pm = np.maximum(pm, wingp * (r < 1.05) * (f > 8.66) * (f < 8.74))
    # wing stripes
    ay = np.abs(y)
    blade = wingp & (x > 3.55) & (x < CX - 0.25)
    stripes = ((x - 4.55) % 0.3 < 0.17) & (x > 4.55) & (x < 5.4)
    pm = np.maximum(pm, blade * upper * stripes * (f > 10.05))
    pm = np.maximum(pm, blade * upper * (f > 9.85) * (f < 10.0))
    pm = np.maximum(pm, blade * ~upper * stripes * (f < 9.5))
    pm = np.maximum(pm, blade * ~upper * (f > 9.58) * (f < 9.7))
    pm = np.maximum(pm, wingp * (x > 2.6) * (x < 3.2) * (ay > 0.44) * (f > 9.0) * (f < 9.25))
    pm = np.maximum(pm, wingp * (x > CX - 0.3) * (f > 10.2) * (f < 10.45))
    pm = (pm * hull).astype(np.float32)

    alb, rough, metal, H = S['alb'], S['rough'], S['metal'], S['H']
    # darker replacement panels and a grey nose underside
    under = body & hull & (y < yc + 0.02)
    alb[under] *= 0.72
    nose = body & hull & (f < 1.78)
    alb[nose] *= 0.8
    # droid livery
    dh = g.is_('droidhead', 'droid')
    da = np.arctan2(g.p[:, 0], zz - z(8.35))
    seg_ = (np.floor((da + 3.2) / 0.785) % 2 == 0) & (y > 1.08) & (y < 1.2)
    alb[dh & seg_] = (0.05, 0.12, 0.4); metal[dh & seg_] = 0.2; rough[dh & seg_] = 0.4
    alb[dh & (y > 1.25)] = (0.05, 0.12, 0.4)
    # heat tint on the nozzles
    b = g.is_('burnt')
    k = ss(11.95, 12.47, f)
    tint = mix(np.array([0.30, 0.24, 0.18]), np.array([0.12, 0.12, 0.22]), ss(0, 0.5, k))
    tint = mix(tint, np.array([0.06, 0.055, 0.06]), ss(0.5, 1, k))
    alb[b] = tint[b]
    # inner faces: denser machinery pattern
    inn = g.is_('inner')
    d2, pid2, lu, lv, pw, ph = panels(zz + 20, x + 20, 0.5, 0.3, seed=9, depth=2)
    rr = h1(pid2, 5)
    rib = (rr < 0.4) * (np.sin(lu * 90) > 0)
    H = np.where(inn, H + (rr - 0.5) * 0.012 + rib * 0.006 - (d2 < 0.012) * 0.008, H)
    alb[inn] *= (0.6 + 0.8 * rr[inn])[:, None] * (1 - 0.5 * (d2[inn] < 0.012))[:, None]
    # soot behind engines and along the aft hull
    soot = wingp * ss(10.6, 12.0, f) * (np.hypot(x - EX, ay - EY) < 0.6) * 0.7
    soot = np.maximum(soot, body * ss(10.6, 11.6, f) * 0.45)
    soot = np.maximum(soot, wingp * (x > CX - 0.3) * ss(7.5, 5.8, f) * 0.6)
    soot = np.maximum(soot, body * (f > 5.0) * (f < 6.6) * np.exp(-((y - (ys + yc) / 2) / 0.12) ** 2) * ss(6.6, 5.3, f) * 0.6)
    S.update(paint=pm, alb=alb, rough=rough, metal=metal, H=H, soot=soot.astype(np.float32))
    return S
