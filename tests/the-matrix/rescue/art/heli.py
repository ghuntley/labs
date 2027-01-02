"""b212: twin-engine utility helicopter with a door-mounted rotary gun.
Origin on the ground under the mast, nose +Z, starboard -X."""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
from mathutils import Vector

Lo = layout(); K = Lo['B212']
b = B('heli', micro=0.006, least=0.01); R = random.Random(212)
FL, CE, RY, RR, SEAT = K['floor'], K['ceil'], K['rotorY'], K['rotorR'], K['seat']
DZ0, DZ1 = K['doorZ']

PAINT = T('skin', 2.4, '#2c5a66', tag='paint', roughK=0.85)
PAINT2 = P('#244a54', 'gloss'); PALE = P('#b8c4c0', 'satin'); DARK = P('#1c2022', 'metal'); GUNM = P('#2e3236', 'metal')
STEEL = P('#9aa0a2', 'metal'); BLACK = P('#141616', 'satin'); RUB = P('#101111', 'matte'); GREY = P('#5a6264', 'satin'); LGREY = P('#7c8486', 'satin')
INT = P('#4a5254', 'satin'); QUILT = T('quilt', 0.6, '#8a9294'); SEATM = T('fabric', 0.4, '#3a4038'); BRASS = P('#c09a40', 'metal')
LIVERY = T('livery', 1, '#c8ccc8', ao=False, noocc=1, opacity=0.85)
GLASS = P('#8fb0b0', 'glass'); SCREEN = T('screens', 1, ao=False, tag='cockpit', k=1.1); EXH = P('#5a5048', 'rough')


def lerp(a, c, t): return a + (c - a) * t
def sm(t): t = max(0, min(1, t)); return t * t * (3 - 2 * t)


# ------------------------------------------------------------------ hull surface
# stations: z, half width, belly, roof, squareness
ST = [
    (-8.25, 0.12, 1.92, 2.24, 2.6),
    (-7.6, 0.2, 1.74, 2.26, 3.0),
    (-6.0, 0.31, 1.52, 2.24, 3.2),
    (-4.2, 0.46, 1.26, 2.22, 3.4),
    (-3.0, 0.62, 1.05, 2.22, 3.6),
    (-2.6, 0.9, 0.82, 2.23, 4.0),
    (-2.2, 1.2, 0.52, 2.24, 5.0),
    (-1.8, 1.3, 0.42, 2.25, 5.5),
    (-1.0, 1.32, 0.40, 2.25, 5.5),
    (1.6, 1.32, 0.40, 2.25, 5.5),
    (2.2, 1.30, 0.41, 2.24, 5.0),
    (2.55, 1.27, 0.42, 2.18, 4.4),
    (2.9, 1.22, 0.44, 1.86, 3.8),
    (3.3, 1.14, 0.48, 1.46, 3.4),
    (3.6, 1.06, 0.53, 1.37, 3.4),
    (4.0, 0.9, 0.62, 1.28, 3.2),
    (4.3, 0.66, 0.74, 1.18, 3.0),
    (4.45, 0.4, 0.84, 1.09, 2.6),
    (4.5, 0.02, 0.95, 0.98, 2.0),
]


def station(z):
    if z <= ST[0][0]: return ST[0][1:]
    if z >= ST[-1][0]: return ST[-1][1:]
    for i in range(len(ST) - 1):
        if ST[i][0] <= z <= ST[i + 1][0]: break
    a, c = ST[i], ST[i + 1]; p0, p3 = ST[max(0, i - 1)], ST[min(len(ST) - 1, i + 2)]
    h = c[0] - a[0]; t = (z - a[0]) / h; out = []
    for k in range(1, 5):
        # monotone-ish cubic hermite
        def tan(q0, q1, q2):
            d0 = (q1[k] - q0[k]) / max(1e-6, q1[0] - q0[0]); d1 = (q2[k] - q1[k]) / max(1e-6, q2[0] - q1[0])
            return 0 if d0 * d1 <= 0 else 2 * d0 * d1 / (d0 + d1)
        m0, m1 = tan(p0, a, c) * h, tan(a, c, p3) * h
        out.append((2 * t ** 3 - 3 * t ** 2 + 1) * a[k] + (t ** 3 - 2 * t ** 2 + t) * m0 + (-2 * t ** 3 + 3 * t ** 2) * c[k] + (t ** 3 - t ** 2) * m1)
    return out


# Section parameter s: 0 belly centre, 0.5 widest point, 1 roof centre. The mapping is by angle on a superellipse,
# remapped so the flat side gets enough samples.
def sect(z, s):
    w, yb, yt, n = station(z)
    yc = (yb + yt) / 2; hh = (yt - yb) / 2
    # angle from -90 to +90
    a = -PI / 2 + PI * s
    ca, sa = math.cos(a), math.sin(a)
    # blend superellipse with a rounded box so the cabin sides stay flat
    e = 2 / n
    x = w * abs(ca) ** e; y = hh * math.copysign(abs(sa) ** e, sa)
    return x, yc + y


# Arc-length parameterisation per station keeps patches even.
_tab = {}
def table(z):
    key = round(z, 4)
    if key in _tab: return _tab[key]
    N = 96; pts = [sect(z, i / N) for i in range(N + 1)]; acc = [0]
    for i in range(N): acc.append(acc[-1] + math.dist(pts[i], pts[i + 1]))
    _tab[key] = (pts, acc); return _tab[key]


def hull(z, s, side=1, off=0.0):
    pts, acc = table(z); L = max(0, min(1, s)) * acc[-1]
    lo, hi = 0, len(acc) - 1
    while hi - lo > 1:
        m = (lo + hi) // 2
        if acc[m] < L: lo = m
        else: hi = m
    t = (L - acc[lo]) / max(1e-9, acc[hi] - acc[lo])
    x = lerp(pts[lo][0], pts[hi][0], t); y = lerp(pts[lo][1], pts[hi][1], t)
    p = Vector((x * side, y, z))
    if off: p += hnorm(z, s, side) * off
    return p


def hnorm(z, s, side=1):
    e = 0.01; s0, s1 = max(0, s - e), min(1, s + e)
    du = hull(z + 0.02, s, 1) - hull(z - 0.02, s, 1); dv = hull(z, s1, 1) - hull(z, s0, 1)
    n = dv.cross(du).normalized()   # dv ~ +y, du = +z -> +x
    return Vector((n.x * side, n.y, n.z))


def s_at(z, y):
    """Section parameter where the side passes height y."""
    pts, acc = table(z)
    for i in range(len(pts) - 1):
        if pts[i][1] <= y <= pts[i + 1][1]:
            t = (y - pts[i][1]) / max(1e-9, pts[i + 1][1] - pts[i][1]); return lerp(acc[i], acc[i + 1], t) / acc[-1]
    return 0 if y < pts[0][1] else 1


def patch(c, m, side, nu=8, nv=6, off=0.0, inward=False, tile=2.4):
    """Skin patch over a quad in (z, s): c = [(z,s) x4] ordered (z0,s0),(z1,s0),(z1,s1),(z0,s1)."""
    V, N, U, F = [], [], [], []
    for j in range(nv + 1):
        v = j / nv
        for i in range(nu + 1):
            u = i / nu
            z = lerp(lerp(c[0][0], c[1][0], u), lerp(c[3][0], c[2][0], u), v); s = lerp(lerp(c[0][1], c[1][1], u), lerp(c[3][1], c[2][1], u), v)
            n = hnorm(z, s, side); V.append(hull(z, s, side) + n * off); N.append(tuple(-n if inward else n)); U.append((z / tile + (0.37 if side < 0 else 0), s * 4.2 / tile))
    for j in range(nv):
        for i in range(nu):
            a = j * (nu + 1) + i; f = (a, a + nu + 1, a + nu + 2, a + 1)
            if (side < 0) != inward: f = f[::-1]
            F.append(f)
    b.emit(V, F, m, normals=N, uvs=U)


def rect(z0, z1, s0, s1): return [(z0, s0), (z1, s0), (z1, s1), (z0, s1)]


def outline(c, side, n=6, off=0.0):
    out = []
    for k in range(4):
        a, d = c[k], c[(k + 1) % 4]
        for i in range(n): out.append(tuple(hull(lerp(a[0], d[0], i / n), lerp(a[1], d[1], i / n), side, off)))
    return out


def both(c, side, nu=8, nv=6, inner=INT, th=0.05):
    patch(c, PAINT, side, nu, nv); patch(c, inner, side, max(1, nu // 2), max(1, nv // 2), -th, True, 0.5)


def window(c, side, nu=6, nv=5, r=0.022):
    patch(c, GLASS, side, nu, nv, -0.012)
    b.tube(outline(c, side, 6, -0.01), r, RUB, 6, closed=True)


def frame_around(outer, inner, side, lining=INT, n=6):
    """Skin between an outer and an inner (z,s) quad."""
    for k in range(4):
        k2 = (k + 1) % 4
        q = [outer[k], outer[k2], inner[k2], inner[k]]
        both(q, side, n, 2, lining)


# ------------------------------------------------------------------ fuselage
b.part('body')
ZC = 0.3
S_LO, S_HI = s_at(ZC, FL + 0.02), s_at(ZC, 1.98)
ZR = -1.25   # rear of the lined cabin
for sd in (-1, 1):
    # tail boom and aft body
    patch(rect(-8.25, -3.0, 0, 1), PAINT, sd, 14, 12)
    patch(rect(-3.0, ZR, 0, 1), PAINT, sd, 12, 20)
    # cabin
    both(rect(ZR, DZ0, 0, 1), sd, 3, 20, QUILT)
    both(rect(DZ0, DZ1, 0, S_LO), sd, 8, 6)
    both(rect(DZ0, DZ1, S_HI, 1), sd, 8, 6, QUILT)
    # door jambs
    for z, d in ((DZ0, 1), (DZ1, -1)):
        o = [hull(z, lerp(S_LO, S_HI, i / 10), sd) for i in range(11)]; i_ = [hull(z, lerp(S_LO, S_HI, i / 10), sd, -0.06) for i in range(11)]
        b.loft([o, i_], INT, closed=False, smooth=0, flip=(d * sd) < 0)
        b.tube([tuple(p) for p in o], 0.025, PAINT2, 6)
    for s_, d in ((S_LO, 1), (S_HI, -1)):
        o = [hull(lerp(DZ0, DZ1, i / 8), s_, sd) for i in range(9)]; i_ = [hull(lerp(DZ0, DZ1, i / 8), s_, sd, -0.06) for i in range(9)]
        b.loft([o, i_], INT, closed=False, smooth=0, flip=(d * sd) > 0)
        b.tube([tuple(p) for p in o], 0.025, PAINT2 if d < 0 else STEEL, 6)
    # cockpit door with window
    z0, z1 = DZ1, 2.62
    both(rect(z0, z1, 0, S_LO), sd, 5, 6)
    both(rect(z0, z1, S_HI, 1), sd, 5, 6)
    sw0, sw1 = s_at(2.0, 1.22), s_at(2.0, 1.93)
    outer = rect(z0, z1, S_LO, S_HI); inner = [(z0 + 0.1, sw0), (z1 - 0.06, sw0), (z1 - 0.2, sw1), (z0 + 0.1, sw1)]
    frame_around(outer, inner, sd); window(inner, sd)
    b.tube(outline(rect(z0 + 0.04, z1 - 0.02, S_LO + 0.01, S_HI - 0.005), sd, 6, 0.002), 0.008, BLACK, 4, closed=True)
    hp = hull(z0 + 0.2, s_at(z0, 1.12), sd, 0.02); b.box(hp.x, hp.y, hp.z, 0.03, 0.03, 0.14, STEEL, bev=0.008)
    # windscreen and chin bubble
    za, zb, zc = 2.62, 3.36, 4.12
    sm_ = 0.52
    outer = rect(za, zb, sm_, 1); inner = [(za + 0.07, sm_ + 0.06), (zb - 0.05, sm_ + 0.07), (zb - 0.02, 0.975), (za + 0.1, 0.975)]
    frame_around(outer, inner, sd, INT, 8); window(inner, sd, 8, 8, 0.025)
    both(rect(za, zb, 0, sm_), sd, 6, 10)
    outer = rect(zb, zc, 0, 0.5); inner = [(zb + 0.08, 0.1), (zc - 0.12, 0.16), (zc - 0.2, 0.4), (zb + 0.1, 0.44)]
    frame_around(outer, inner, sd, INT, 6); window(inner, sd, 6, 5)
    both(rect(zb, zc, 0.5, 1), sd, 6, 8)
    patch(rect(zc, 4.5, 0, 1), PAINT, sd, 6, 12)
    # wiper
    w0 = hull(zb - 0.08, 0.9, sd, 0.02); w1 = hull(za + 0.35, 0.72, sd, 0.03); w2 = hull(za + 0.2, 0.66, sd, 0.03)
    b.rod(tuple(w0), tuple(w1), 0.008, BLACK, 4); b.rod(tuple(hull(zb - 0.2, 0.8, sd, 0.03)), tuple(w2), 0.01, BLACK, 4)
    # slid-back cabin door
    dz0, dz1 = DZ0 - 1.5, DZ0 + 0.02
    def dpt(u, v, off=0.07):
        # the door is a flat slab riding outside the tapering body
        z = lerp(dz0, dz1, u); s = lerp(S_LO, S_HI, v); p = hull(max(z, -1.2), s, sd, off); return (p.x, p.y, z)
    def dpanel(u0, u1, v0, v1, m, off=0.07, inw=False):
        f = lambda u, v: dpt(lerp(u0, u1, u), lerp(v0, v1, v), off)
        if (sd > 0) != inw: b.grid(4, 6, lambda u, v: f(v, u), m)
        else: b.grid(6, 4, f, m)
    for (u0, u1, v0, v1) in ((0, 1, 0, 0.45), (0, 1, 0.92, 1), (0, 0.08, 0.45, 0.92), (0.47, 0.55, 0.45, 0.92), (0.92, 1, 0.45, 0.92)):
        dpanel(u0, u1, v0, v1, PAINT); dpanel(u0, u1, v0, v1, INT, 0.03, True)
    for (u0, u1) in ((0.08, 0.47), (0.55, 0.92)):
        dpanel(u0, u1, 0.45, 0.92, GLASS, 0.05)
        b.tube([dpt(u0, 0.45, 0.06), dpt(u1, 0.45, 0.06), dpt(u1, 0.92, 0.06), dpt(u0, 0.92, 0.06)], 0.018, RUB, 5, closed=True)
    b.tube([dpt(0, 0, 0.05), dpt(1, 0, 0.05)] + [dpt(1, i / 6, 0.05) for i in range(1, 7)] + [dpt(0, 1, 0.05)] + [dpt(0, 1 - i / 6, 0.05) for i in range(1, 6)], 0.025, PAINT2, 6, closed=True)
    b.rod(dpt(-0.1, 1.01, 0.04), (dpt(1, 1, 0.04)[0], dpt(1, 1)[1] + 0.02, DZ1), 0.018, DARK, 6)
    p = dpt(0.9, 0.35, 0.09); b.box(p[0], p[1], p[2], 0.03, 0.04, 0.16, STEEL, bev=0.008)
    # filler cap, vents, steps
    p = hull(-1.6, s_at(-1.6, 0.9), sd, 0.0)
    with b.at(p.x, p.y, p.z, rz=-sd * PI / 2): b.cyl(0, -0.02, 0, 0.07, 0.04, STEEL, 12)
    for z in (0.9,):
        p = hull(z, s_at(z, 0.5), sd); b.box(p.x + sd * 0.05, p.y, z, 0.12, 0.03, 0.3, DARK)

# tail cap
b.ball(0, 2.08, -8.25, 0.14, PAINT2, 10)


def seam(pts, sd, r=0.004, m=BLACK, closed=False):
    """Panel joint laid on the skin through (z, s) points."""
    out = []; k = len(pts)
    for i in range(k if closed else k - 1):
        a, c = pts[i], pts[(i + 1) % k]
        for j in range(5): out.append(tuple(hull(lerp(a[0], c[0], j / 5), lerp(a[1], c[1], j / 5), sd, 0.001)))
    if not closed: out.append(tuple(hull(*pts[-1], sd, 0.001)))
    b.tube(out, r, m, 4, closed=closed)


def onskin(z, s, sd, off=0.0):
    """Frame on the skin: +Z out of the hull, +Y roughly up."""
    n = hnorm(z, s, sd); p = hull(z, s, sd) + n * off
    up = Vector((0, 1, 0)) if abs(n.y) < 0.95 else Vector((0, 0, 1))
    x = up.cross(n).normalized(); y = n.cross(x)
    M = Matrix((x, y, n)).transposed().to_4x4(); M.translation = p
    class C:
        def __enter__(c): b.stack.append(b.stack[-1] @ M); return b
        def __exit__(c, *e): b.stack.pop()
    return C()


def skinmark(cell, z0, z1, s0, s1, sd, m=MARK, atlas=4):
    """Decal wrapped over the hull, reading left to right from outside."""
    u, v = (cell % atlas) / atlas, 1 - (cell // atlas + 1) / atlas; e = 0.004; w = 1 / atlas - 2 * e
    nu, nv = 6, 4; V, N, U, F = [], [], [], []
    for j in range(nv + 1):
        for i in range(nu + 1):
            t = i / nu; z = lerp(z1, z0, t) if sd > 0 else lerp(z0, z1, t); s = lerp(s0, s1, j / nv)
            n = hnorm(z, s, sd); V.append(hull(z, s, sd) + n * 0.004); N.append(tuple(n)); U.append((u + e + t * w, v + e + j / nv * w))
    for j in range(nv):
        for i in range(nu):
            a = j * (nu + 1) + i; F.append((a, a + 1, a + nu + 2, a + nu + 1))
    b.emit(V, F, m, normals=N, uvs=U)


def livery(i, z0, z1, y0, y1, sd):
    zm = (z0 + z1) / 2; skinmark(i, z0, z1, s_at(zm, y0), s_at(zm, y1), sd, LIVERY, 2)


# ---- skin fittings: access panels, latches, seams, markings
for sd in (-1, 1):
    livery(0, -4.75, -3.25, 1.72, 2.1, sd)                     # registration on the boom
    livery(2, 1.95, 2.35, 0.74, 1.14, sd)                      # crest on the cockpit door
    livery(3, -7.0, -6.1, 1.82, 2.05, sd)
    with b.fine():
        for z in (-3.15, -4.8, -5.9, -7.4): seam([(z, 0.02), (z, 0.5), (z, 0.98)], sd)
        seam([(4.12, 0.5), (4.12, 0.98)], sd)
        # nose avionics hatch
        seam([(3.5, 0.62), (4.0, 0.62), (4.0, 0.9), (3.5, 0.9)], sd, closed=True)
        for z in (3.58, 3.92):
            with onskin(z, 0.64, sd): b.box(0, 0, 0.004, 0.06, 0.025, 0.012, STEEL)
        # baggage and service hatches on the aft body
        for (za_, zb_, ya, yb) in ((-3.05, -2.5, 1.25, 1.75), (-3.65, -3.3, 1.4, 1.62)):
            c4 = [(za_, s_at(za_, ya)), (zb_, s_at(zb_, ya)), (zb_, s_at(zb_, yb)), (za_, s_at(za_, yb))]
            seam(c4, sd, closed=True)
            with onskin(zb_ - 0.08, s_at(zb_, (ya + yb) / 2), sd): b.box(0, 0, 0.004, 0.03, 0.08, 0.012, STEEL)
        # cockpit door hinges and a static port
        for y in (0.85, 1.75):
            with onskin(2.6, s_at(2.6, y), sd): b.box(0, 0, 0.01, 0.04, 0.1, 0.025, PAINT2)
        with onskin(3.0, s_at(3.0, 1.2), sd): b.box(0, 0, 0.003, 0.05, 0.05, 0.008, STEEL)
        # kick steps and grab handle beside the door
        with onskin(DZ1 + 0.06, s_at(DZ1, 1.3), sd):
            b.tube(bend([(0, -0.15, 0), (0, -0.13, 0.05), (0, 0.13, 0.05), (0, 0.15, 0)], 0.02, 3), 0.011, STEEL, 6)
        with onskin(1.9, s_at(1.9, 0.52), sd): b.box(0, 0, 0.04, 0.22, 0.025, 0.1, DARK)
        # lower door rail and rollers
        b.rod(tuple(hull(-2.4, S_LO - 0.02, sd, 0.03)), tuple(hull(DZ0, S_LO - 0.02, sd, 0.03)), 0.012, DARK, 6)
        for z in (-2.2, -1.0):
            p = hull(-1.2, S_HI, sd, 0.05); b.box(p.x, p.y + 0.01, z, 0.04, 0.06, 0.08, GUNM)
        # stiffener along the slid door
        p0, p1 = hull(-1.2, lerp(S_LO, S_HI, 0.42), sd, 0.075), hull(-1.2, lerp(S_LO, S_HI, 0.42), sd, 0.075)
        b.box(p0.x, p0.y, DZ0 - 0.74, 0.012, 0.03, 1.45, PAINT2)

# ------------------------------------------------------------------ engine cowling
def cowl_ring(z, w, y0, y1, n=20, e=0.6):
    pts = []
    for i in range(n):
        a = 2 * PI * i / n; ca, sa = math.cos(a), math.sin(a)
        pts.append((w * math.copysign(abs(ca) ** e, ca), (y0 + y1) / 2 + (y1 - y0) / 2 * math.copysign(abs(sa) ** e, sa), z))
    return pts

CW = [(1.25, 0.25, 2.15, 2.25), (1.05, 0.42, 2.1, 2.5), (0.7, 0.55, 2.1, 2.72), (0.2, 0.62, 2.1, 2.86), (-0.8, 0.66, 2.1, 2.92), (-1.8, 0.64, 2.1, 2.9), (-2.4, 0.58, 2.12, 2.86), (-2.6, 0.54, 2.2, 2.84)]
def cowl(zs, n=24):
    rings = []
    for i in range(len(zs) - 1):
        for k in range(3):
            t = k / 3; rings.append(cowl_ring(*[lerp(zs[i][j], zs[i + 1][j], t) for j in range(4)], n))
    rings.append(cowl_ring(*zs[-1], n)); return rings
b.loft(cowl(CW), PAINT, cap0=True, cap1=True, uv=True, flip=True)
# transmission fairing hump
b.loft(cowl([(0.75, 0.2, 2.5, 2.7), (0.4, 0.34, 2.5, 3.02), (-0.3, 0.36, 2.5, 3.06), (-0.8, 0.25, 2.5, 2.9)]), PAINT2, cap0=True, cap1=True, flip=True)
for sd in (-1, 1):
    # intakes
    with b.at(sd * 0.6, 2.62, -0.75, rz=-sd * 0.25):
        b.rbox(0, 0, 0, 0.16, 0.36, 0.7, 0.06, PAINT2, 2)
        b.box(sd * 0.075, 0, 0, 0.03, 0.26, 0.56, T('louvre', 0.3, '#50585c'))
    # exhausts
    with b.at(sd * 0.26, 2.6, -2.45, ry=sd * 0.18, rx=-PI / 2 + 0.08):
        b.lathe([(0.2, 0), (0.19, 0.3), (0.17, 0.42), (0.15, 0.42)], EXH, 18)
        b.lathe([(0.15, 0.42), (0.14, 0.0), (0, 0.0)], P('#080808', 'matte'), 18)
    for k in range(5):
        with b.at(sd * 0.655, 2.45 + k * 0.05, -1.75, rz=sd * 0.5): b.box(0, 0, 0, 0.03, 0.008, 0.4, BLACK)
    b.box(sd * 0.64, 2.4, -0.1, 0.03, 0.03, 0.12, STEEL)
    with b.fine():
        for z in (-0.3, -1.3, -2.2): b.box(sd * 0.655, 2.36, z, 0.02, 0.035, 0.09, STEEL)
        with b.at(sd * 0.26, 2.6, -2.45, ry=sd * 0.18, rx=-PI / 2 + 0.08):
            b.lathe([(0.195, 0.12), (0.205, 0.13), (0.205, 0.16), (0.195, 0.17)], STEEL.k(0.6), 18)
            b.lathe([(0.17, 0.41), (0.178, 0.42), (0.17, 0.435), (0.15, 0.43)], EXH, 18)
        with b.at(sd * 0.6, 2.62, -0.75, rz=-sd * 0.25):
            for y in (-0.14, 0.14): b.box(sd * 0.085, y, 0, 0.03, 0.025, 0.6, PAINT2)
            for z in (-0.29, 0.29): b.box(sd * 0.085, 0, z, 0.03, 0.3, 0.025, PAINT2)
# cowling joints
with b.fine():
    for (z, w, y0, y1) in ((0.2, 0.62, 2.1, 2.86), (-1.3, 0.65, 2.1, 2.91), (-2.4, 0.58, 2.12, 2.86)):
        ring_ = [p for p in cowl_ring(z, w + 0.002, y0, y1 + 0.002, 24) if p[1] > 2.25]
        b.tube(ring_, 0.005, BLACK, 4)
    b.tube([(0, 2.925, -0.9), (0, 2.905, -1.8), (0, 2.865, -2.4)], 0.012, PAINT2, 6)
    b.lathe([(0.09, 2.89), (0.08, 2.92), (0, 2.92)], DARK, 10, 0, 0, -1.6)
# mast and swashplate
b.lathe([(0.22, 3.0), (0.16, 3.12), (0.08, 3.16), (0.07, RY)], DARK, 16)
b.lathe([(0.07, 3.25), (0.24, 3.27), (0.24, 3.33), (0.07, 3.35)], STEEL, 18)
for i in range(3):
    a = i * 2.09; b.rod((0.2 * math.cos(a), 3.02, 0.2 * math.sin(a)), (0.2 * math.cos(a), 3.28, 0.2 * math.sin(a)), 0.02, GUNM, 6)
    b.rod((0.2 * math.cos(a), 3.02, 0.2 * math.sin(a)), (0.2 * math.cos(a), 3.14, 0.2 * math.sin(a)), 0.032, STEEL.k(0.5), 8)
with b.fine():
    for i in range(8): b.bolt(0.19 * math.cos(i * 0.785), 3.04, 0.19 * math.sin(i * 0.785), 0.012, STEEL, '+y')
    b.lathe([(0.1, 3.16), (0.1, 3.2), (0.075, 3.21)], GUNM, 12)

# ------------------------------------------------------------------ tail
fin = [(-6.8, 2.15), (-8.2, 1.95), (-9.0, 3.8), (-8.25, 3.85)]
with b.at(ry=-PI / 2):   # slab x -> world z
    b.slab(fin, 0.16, PAINT, bev=0.04)
    # diagonal pale stripes
    def edge(t, k):
        f = (lerp(fin[0][0], fin[3][0], t), lerp(fin[0][1], fin[3][1], t)); r_ = (lerp(fin[1][0], fin[2][0], t), lerp(fin[1][1], fin[2][1], t))
        return (lerp(f[0], r_[0], k), lerp(f[1], r_[1], k))
    for t in (0.3, 0.47, 0.64):
        b.slab([edge(t, 0.08), edge(t + 0.12, 0.92), edge(t + 0.2, 0.92), edge(t + 0.08, 0.08)], 0.17, PALE)
    # ventral fin
    b.slab([(-7.5, 1.8), (-8.2, 1.95), (-8.3, 1.6)], 0.06, PAINT2)
    # trim tab line
    b.slab([edge(0.1, 0.8), edge(0.1, 0.81), edge(0.95, 0.81), edge(0.95, 0.8)], 0.164, BLACK)
tx, ty, tz = K['tailRotor']
with b.at(0, ty, tz, rz=-math.copysign(PI / 2, tx)):
    b.lathe([(0.14, 0), (0.12, 0.12), (0.05, 0.2), (0.04, abs(tx))], DARK, 12)
b.ball(0, 3.88, -8.7, 0.05, P('#ff2010', 'glow'), 8)
b.tube([(-0.0, 1.75, -7.9), (0, 1.45, -8.3), (0, 1.5, -8.45)], 0.02, DARK, 6, True)
# stabiliser
for sd in (-1, 1):
    with b.at(sd * 0.3, 1.8, -5.2):
        prof = [(0.35, 0), (0.2, 0.04), (-0.1, 0.035), (-0.35, 0), (-0.1, -0.03), (0.2, -0.035)]
        r0 = [(0, y, z) for z, y in prof]; r1 = [(sd * 1.15, y * 0.7, z * 0.75 - 0.08) for z, y in prof]
        b.loft([r0, r1], PAINT2, cap1=True, flip=sd > 0)
        b.ball(sd * 1.15, 0, -0.05, 0.03, P('#ff2010' if sd > 0 else '#20ff60', 'glow'), 6)
        with b.fine():
            b.box(sd * 0.6, 0.036, -0.2, 1.0, 0.006, 0.008, BLACK)   # elevator hinge line
            b.box(sd * 0.06, 0, 0, 0.1, 0.1, 0.5, PAINT2)
# drive shaft cover
b.loft([cowl_ring(z, 0.1, station(z)[2] - 0.05, station(z)[2] + 0.1, 10) for z in (-2.6, -4, -5.5, -7.2)], PAINT2, cap1=True, flip=True)
with b.fine():
    for z in (-3.4, -4.3, -5.2, -6.1, -6.9):
        yt = station(z)[2]; b.loft([cowl_ring(z + 0.01, 0.104, yt - 0.05, yt + 0.104, 10), cowl_ring(z - 0.01, 0.104, yt - 0.05, yt + 0.104, 10)], BLACK, flip=True)
    # towel-rail antenna under the boom
    for z in (-5.6, -6.6): b.rod((0, station(z)[1] + 0.02, z), (0, station(z)[1] - 0.12, z), 0.008, DARK, 4)
    b.rod((0, station(-5.6)[1] - 0.12, -5.6), (0, station(-6.6)[1] - 0.12, -6.6), 0.006, DARK, 4)
# antennas, beacons, lights
b.rod((0, 2.24, 1.7), (0, 2.75, 1.35), 0.012, BLACK, 5, r2=0.004)
with b.at(ry=-PI / 2):
    b.slab([(-4.6, 1.36), (-4.9, 1.4), (-5.0, 1.05), (-4.85, 1.05)], 0.02, BLACK)
    b.slab([(0.2, 0.42), (-0.1, 0.42), (-0.2, 0.2), (-0.05, 0.2)], 0.02, BLACK)
b.lathe([(0.07, 2.9), (0.06, 2.98), (0, 3.02)], P('#ff2010', 'glow'), 10, 0, 0, -1.6)
b.lathe([(0, 0.3), (0.06, 0.33), (0.07, 0.41)], P('#ff2010', 'glow'), 10, 0, 0, 1.2)
b.rod((0.3, 2.2, 2.3), (0.3, 2.32, 2.3), 0.012, DARK, 5); b.rod((0.3, 2.32, 2.25), (0.3, 2.32, 2.75), 0.012, STEEL, 5)
with b.at(0, 0.6, 3.85, rx=PI * 0.75): b.cyl(0, 0, 0, 0.1, 0.06, DARK, 12); b.cyl(0, 0.06, 0, 0.08, 0.01, P('#fff4d8', 'glow'), 12)
# wire cutters
b.beam((0, 2.2, 2.4), (0, 2.5, 2.75), 0.02, 0.06, DARK); b.beam((0, 0.5, 3.2), (0, 0.25, 3.5), 0.02, 0.06, DARK)

# ------------------------------------------------------------------ skids
for sd in (-1, 1):
    x = sd * 1.35
    b.tube(spline([(x, 0.05, -1.5), (x, 0.05, 0), (x, 0.05, 1.9), (x, 0.1, 2.4), (x, 0.32, 2.7)], 5), 0.045, DARK, 10, True)
    for z in (-0.7, 1.5):
        b.tube(spline([(0, 0.42, z), (sd * 0.7, 0.42, z), (sd * 1.1, 0.33, z), (x, 0.07, z)], 5), 0.045, DARK, 10)
        b.box(x, 0.08, z, 0.13, 0.1, 0.2, GUNM, bev=0.02)
        with b.fine():
            for dz in (-0.06, 0.06): b.bolt(x + sd * 0.065, 0.09, z + dz, 0.012, STEEL, '+x' if sd > 0 else '-x')
            b.box(sd * 0.75, 0.41, z, 0.16, 0.1, 0.16, GUNM)
    b.box(x, 0.005, 0.3, 0.07, 0.02, 3.2, STEEL)
    # boarding step
    b.box(sd * 1.42, 0.3, 0.4, 0.14, 0.03, 1.6, GUNM, bev=0.01)
    for z in (-0.3, 1.1): b.rod((sd * 1.38, 0.3, z), (x, 0.08, z), 0.02, DARK, 6)
    with b.fine():
        for k in range(8): b.box(sd * 1.42, 0.317, -0.3 + k * 0.2, 0.11, 0.004, 0.12, RUB)
        b.tube(arc((x, 0.12, 2.2), 0.03, 0, PI, 6, 'yz'), 0.007, STEEL, 4)

# ------------------------------------------------------------------ interior
b.mm(-1.27, FL - 0.06, ZR, 1.27, FL, 3.3, T('grime', 1.5, '#4c5456'))
for k in range(7): b.box(-0.9 + k * 0.3, FL + 0.003, 0.2, 0.03, 0.006, 2.6, STEEL.k(0.7))
with b.fine():
    # floor panel joints and tie-down rings
    for z in (-0.5, 0.4, 1.3): b.box(0, FL + 0.001, z, 2.5, 0.003, 0.008, BLACK)
    for x in (-0.75, -0.15, 0.45, 1.05):
        for z in (-0.95, 0.0, 0.85):
            b.cyl(x, FL, z, 0.035, 0.004, DARK, 10); b.tube(arc((x, FL + 0.008, z), 0.022, 0, 2 * PI, 10, 'xz')[:-1], 0.005, STEEL, 4, closed=True)
for sd in (-1, 1): b.box(sd * 1.27, FL - 0.02, (DZ0 + DZ1) / 2, 0.08, 0.06, DZ1 - DZ0, STEEL, bev=0.01)
# rear bulkhead with transmission pylon
b.mm(-1.25, FL, ZR - 0.05, 1.25, CE + 0.1, ZR, QUILT)
b.mm(-0.42, FL, ZR, 0.42, CE + 0.1, ZR + 0.32, QUILT.k(0.85), bev=0.04)
b.box(0, 1.4, ZR + 0.325, 0.5, 0.6, 0.01, INT, bev=0.004)
with b.fine():
    b.plate(0, 1.4, ZR + 0.33, 0.4, 0.48, GREY, gap=BLACK, bolts=STEEL)
    b.mark('warning', 0, 1.5, ZR + 0.34, 0.14)
    b.mark('vent', 0, 1.27, ZR + 0.34, 0.26)
    for sd in (-1, 1):
        b.box(sd * 0.43, (FL + CE) / 2, ZR + 0.32, 0.03, CE - FL, 0.03, GREY)   # corner trim
        b.box(sd * 0.85, FL + 0.06, ZR + 0.01, 0.8, 0.12, 0.02, GREY)
for sd in (-1, 1):
    for y in (1.2, 1.65):
        with b.at(sd * 0.85, y, ZR, rx=PI / 2): b.cyl(0, 0, 0, 0.13, 0.015, BLACK, 16); b.cyl(0, 0, 0, 0.15, 0.008, STEEL, 16, caps=False)
# ceiling
b.floor(-0.95, ZR, 0.95, 2.4, CE, QUILT, down=True)
for z in (-0.6, 0.3, 1.2): b.box(0, CE - 0.02, z, 1.9, 0.04, 0.05, INT)
with b.fine():
    for sd in (-1, 1):
        b.box(sd * 0.6, CE - 0.012, 0.5, 0.04, 0.024, 3.4, GREY)
        b.tube([(sd * 0.7, CE - 0.03, ZR), (sd * 0.7, CE - 0.03, 1.8)], 0.012, BLACK, 5)
        for z in (-0.6, 0.3, 1.2): b.box(sd * 0.7, CE - 0.03, z + 0.06, 0.04, 0.04, 0.02, STEEL)
b.box(0.5, CE - 0.01, 0.9, 0.2, 0.03, 0.12, P('#c8d8d0', 'glow'))
# troop bench on the port side, folded
with b.at(0.95, FL, -0.75):
    b.box(0, 0.42, 0, 0.5, 0.04, 0.4, SEATM)
    for sx in (-0.22, 0.22): b.rod((sx, 0, 0.18), (sx, 0.42, 0.18), 0.015, STEEL, 6)
# extinguisher and first aid
b.cyl(0.55, FL + 0.5, ZR + 0.1, 0.06, 0.4, P('#a01810', 'gloss'), 12, bev=0.02); b.box(0.55, FL + 0.93, ZR + 0.1, 0.05, 0.06, 0.08, BLACK)
with b.fine():
    b.cyl(0.55, FL + 0.7, ZR + 0.1, 0.064, 0.03, STEEL, 12, caps=False); b.box(0.55, FL + 0.71, ZR + 0.02, 0.08, 0.06, 0.04, DARK)
    b.tube(spline([(0.58, FL + 0.93, ZR + 0.1), (0.64, FL + 0.88, ZR + 0.12), (0.63, FL + 0.65, ZR + 0.12)], 4), 0.01, RUB, 5, True)
    b.box(-0.85, 1.1, ZR + 0.115, 0.05, 0.02, 0.012, STEEL)
    # webbing and a stowed kit bag behind the bench
    b.rbox(0.95, FL + 0.13, -0.85, 0.36, 0.24, 0.4, 0.06, SEATM.k(1.3), 2, 0.01)
    for z in (-0.95, -0.75): b.box(0.95, FL + 0.13, z, 0.39, 0.27, 0.03, BLACK)
b.box(-0.85, 1.0, ZR + 0.06, 0.3, 0.22, 0.1, P('#8a9088', 'satin'), bev=0.01); b.box(-0.85, 1.0, ZR + 0.112, 0.12, 0.03, 0.005, P('#a01810')); b.box(-0.85, 1.0, ZR + 0.112, 0.03, 0.12, 0.005, P('#a01810'))
# rope anchor
rx_, ry_, rz_ = K['rope']
b.box(rx_ + 0.15, FL + 0.02, rz_, 0.12, 0.04, 0.12, STEEL); b.tube(arc((rx_ + 0.15, FL + 0.06, rz_), 0.04, 0, PI, 8), 0.01, STEEL, 5)

# cockpit
def scr(i, w, h, x=0, y=0, z=0):
    u, v = (i % 2) * 0.5, 0.5 - (i // 2) * 0.5
    b.quad((x - w / 2, y - h / 2, z), (x + w / 2, y - h / 2, z), (x + w / 2, y + h / 2, z), (x - w / 2, y + h / 2, z), SCREEN, uv=(u + 0.005, v + 0.005, u + 0.495, v + 0.495))

for (px, py, pz) in (K['pilot'], K['copilot']):
    with b.at(px, py, pz):
        b.blk(0, 0, 0, 0.4, SEAT - 0.1, 0.42, INT, bev=0.02)
        b.rbox(0, SEAT - 0.05, 0.02, 0.5, 0.1, 0.5, 0.04, SEATM, 2, 0.01)
        with b.at(0, SEAT, -0.24, rx=-0.17):
            b.rbox(0, 0.36, -0.03, 0.48, 0.72, 0.1, 0.04, SEATM, 2, 0.01)
            b.box(0, 0.4, -0.09, 0.54, 0.86, 0.03, INT, bev=0.01)
            for s in (-1, 1): b.box(s * 0.27, 0.3, 0.0, 0.03, 0.6, 0.2, INT, bev=0.01)
            b.rbox(0, 0.86, -0.04, 0.26, 0.18, 0.1, 0.04, SEATM, 2)
            for s in (-1, 1): b.box(s * 0.1, 0.45, 0.03, 0.05, 0.5, 0.01, P('#2a2c28', 'matte'))
            with b.fine():
                for y in (0.15, 0.4, 0.65): b.box(0, y, -0.108, 0.44, 0.03, 0.012, GREY)
                for s in (-1, 1):
                    for y in (0.05, 0.78): b.bolt(s * 0.23, y, -0.105, 0.01, STEEL, '-z')
                    b.box(s * 0.1, 0.3, 0.037, 0.06, 0.04, 0.008, STEEL)
        with b.fine():
            for s in (-1, 1): b.box(s * 0.15, 0.01, 0, 0.03, 0.02, 0.6, STEEL)
        # cyclic and collective
        b.lathe([(0.08, 0), (0.03, 0.1)], RUB, 10, 0, 0, 0.5)
        b.tube(spline([(0, 0.05, 0.5), (0, 0.4, 0.5), (0, 0.58, 0.42), (0, 0.66, 0.4)], 4), 0.015, BLACK, 6)
        b.rbox(0, 0.7, 0.4, 0.045, 0.13, 0.06, 0.015, BLACK, 2); b.box(0, 0.77, 0.4, 0.02, 0.01, 0.02, P('#c02010'))
        b.rod((0.3, 0.15, -0.2), (0.3, 0.5, 0.2), 0.018, BLACK, 6); b.rod((0.3, 0.47, 0.16), (0.3, 0.55, 0.26), 0.024, RUB, 8)
        for s in (-1, 1):
            with b.at(s * 0.15, 0.12, 0.68, rx=-0.6): b.box(0, 0, 0, 0.1, 0.16, 0.02, GUNM)
# instrument panel
with b.at(0, 1.24, 3.1, ry=PI):
    with b.at(rx=-0.2):
        b.slab([(-0.82, -0.2), (0.82, -0.2), (0.82, 0.1), (0.68, 0.22), (-0.68, 0.22), (-0.82, 0.1)], 0.05, BLACK, bev=0.01)
        scr(0, 0.58, 0.33, 0.48, 0.0, 0.028); scr(0, 0.58, 0.33, -0.48, 0.0, 0.028); scr(1, 0.32, 0.33, 0, 0.0, 0.028)
        b.box(0, 0.24, 0.04, 1.36, 0.04, 0.14, RUB, bev=0.015)
    b.box(0, -0.02, -0.2, 1.2, 0.26, 0.36, BLACK, bev=0.05)
b.mm(-0.17, FL, 2.0, 0.17, 1.0, 3.15, BLACK, bev=0.02)
with b.at(0, 1.003, 2.6, rx=-PI / 2):
    with b.at(rz=PI): scr(2, 0.3, 0.9)
with b.at(0, 1.08, 3.08, ry=PI):
    with b.at(rx=-0.7): b.box(0, 0, 0, 0.34, 0.2, 0.04, BLACK); scr(3, 0.3, 0.17, 0, 0, 0.022)
# overhead console
b.box(0, CE - 0.05, 2.2, 0.36, 0.1, 0.7, BLACK, bev=0.02)
with b.at(0, CE - 0.102, 2.2, rx=PI / 2): scr(2, 0.3, 0.6)
for s in (-1, 1): b.rod((s * 0.05, CE - 0.1, 2.0), (s * 0.05, CE - 0.2, 2.05), 0.01, STEEL, 5)
# centre post
b.tube([tuple(hull(lerp(2.62, 3.36, i / 6), 1.0, 1, -0.03)) for i in range(7)], 0.03, INT, 6)

# ------------------------------------------------------------------ main rotor (origin at hub)
b.part('rotor', solo=1)
b.lathe([(0.07, -0.25), (0.14, -0.12), (0.16, 0.05), (0.1, 0.12), (0.04, 0.3), (0, 0.32)], GUNM, 16)
b.box(0, 0, 0, 0.7, 0.12, 0.2, STEEL, bev=0.02)
# stabiliser bar
b.rod((0, -0.22, -1.4), (0, -0.22, 1.4), 0.022, STEEL, 6)
for s in (-1, 1):
    with b.at(0, -0.22, s * 1.4, rx=PI / 2): b.lathe([(0, -0.12), (0.04, -0.05), (0.04, 0.05), (0, 0.12)], GUNM, 8)
    b.rod((s * 0.15, -0.45, s * 0.15), (s * 0.25, -0.05, s * 0.2), 0.012, STEEL, 5)
    with b.at(ry=0 if s > 0 else PI):
        with b.at(0.3, 0, 0, rz=-PI / 2): b.cyl(0, 0, 0, 0.08, 0.45, GUNM, 10, r2=0.06)
        b.box(0.25, 0, 0.14, 0.06, 0.04, 0.2, STEEL)
        with b.fine(0):
            b.cyl(0.62, -0.07, 0, 0.025, 0.14, STEEL, 8)
            b.box(0.95, 0, -0.02, 0.4, 0.075, 0.2, GUNM)
            for x in (0.85, 1.05): b.bolt(x, 0.037, -0.02, 0.014, STEEL, '+y')
            b.rod((0.2, 0.08, -0.08), (0.7, 0.05, -0.12), 0.02, DARK, 6)   # drag damper
            b.box(4.5, -0.012 * 4.5 * 4.5 * 0.25, -0.39, 0.6, 0.008, 0.08, GREY)   # trim tab
        def foil(x, ch, th, droop):
            pts = [(0.35, 0), (0.3, 0.7), (0.1, 1), (-0.3, 0.6), (-0.65, 0), (-0.3, -0.4), (0.1, -0.6), (0.3, -0.5)]
            return [(x, y * th + droop, z * ch) for z, y in pts]
        xs = [0.7, 1.2, 3, 5, RR - 0.5, RR]
        rings = [foil(x, 0.3 if x < 1 else 0.55, 0.05 if x < 1 else 0.035, -0.012 * x * x * 0.25) for x in xs]
        b.loft(rings[:-1], P('#2a2e30', 'satin'), cap0=True, flip=True)
        b.loft(rings[-2:], P('#b0a040', 'satin'), cap1=True, flip=True)

b.part('trotor', solo=1)
with b.at(rz=PI / 2): b.cyl(0, -0.06, 0, 0.08, 0.12, GUNM, 10)
for s in (-1, 1):
    with b.at(rx=0 if s > 0 else PI):
        b.box(0, 0.7, 0, 0.03, 1.2, 0.28, P('#2a2e30', 'satin'), bev=0.01); b.box(0, 1.22, 0, 0.035, 0.16, 0.285, PALE)

# ------------------------------------------------------------------ door gun
gx, gy, gz = K['gun']; gw, gh, gd = K['grip']; MZ = K['muzzle']
b.part('mount', solo=1)   # in aircraft coordinates
b.cyl(gx + 0.08, FL, gz, 0.12, 0.04, GUNM, 12)
b.tube(bend([(gx + 0.08, FL, gz), (gx + 0.08, gy - 0.4, gz), (gx, gy - 0.3, gz), (gx, gy - 0.2, gz)], 0.06), 0.035, GUNM, 10, True)
b.rod((gx + 0.08, gy - 0.45, gz), (gx + 0.5, FL, gz + 0.3), 0.02, GUNM, 6); b.rod((gx + 0.08, gy - 0.45, gz), (gx + 0.5, FL, gz - 0.3), 0.02, GUNM, 6)
# gunner stool and ammo can
nx, ny, nz = K['gunner']
b.cyl(nx, FL, nz, 0.04, SEAT - 0.06, GUNM, 8); b.cyl(nx, FL, nz, 0.18, 0.03, GUNM, 12); b.cyl(nx, FL + SEAT - 0.07, nz, 0.2, 0.07, SEATM, 16, bev=0.02)
ax, az = gx + 0.45, gz - 0.75
b.blk(ax, FL, az, 0.45, 0.42, 0.5, P('#3c4434', 'satin'), bev=0.015)
b.blk(ax, FL + 0.42, az, 0.47, 0.04, 0.52, P('#343c2e', 'satin'), bev=0.01)
b.blk(ax + 0.55, FL, az - 0.05, 0.4, 0.3, 0.4, P('#3c4434', 'satin'), bev=0.015)
with b.fine(0):
    for (cx_, cz_, w_, h_, d_) in ((ax, az, 0.45, 0.42, 0.5), (ax + 0.55, az - 0.05, 0.4, 0.3, 0.4)):
        for k in (-1, 1):
            b.box(cx_ + k * w_ * 0.3, FL + h_ / 2, cz_ + d_ / 2 + 0.005, 0.03, h_ - 0.06, 0.012, P('#343c2e', 'satin'))
            b.box(cx_ + k * w_ * 0.3, FL + h_ - 0.05, cz_ + d_ / 2 + 0.015, 0.04, 0.07, 0.015, STEEL)
        b.mark('warning', cx_, FL + h_ * 0.45, cz_ + d_ / 2 + 0.003, 0.16)
        b.tube(bend([(cx_ + w_ / 2, FL + h_ * 0.7, cz_ - 0.08), (cx_ + w_ / 2 + 0.03, FL + h_ * 0.7, cz_ - 0.07), (cx_ + w_ / 2 + 0.03, FL + h_ * 0.7, cz_ + 0.07), (cx_ + w_ / 2, FL + h_ * 0.7, cz_ + 0.08)], 0.01, 2), 0.008, DARK, 5)
    for i in range(4): b.bolt(gx + 0.08 + 0.09 * math.cos(i * 1.57 + 0.78), FL + 0.04, gz + 0.09 * math.sin(i * 1.57 + 0.78), 0.012, STEEL, '+y')
    b.cyl(gx + 0.08, gy - 0.5, gz, 0.045, 0.06, STEEL.k(0.6), 10)
# feed chute: segmented arc from the can up to the gun's left side
chute = spline([(ax, FL + 0.46, az), (ax - 0.05, FL + 0.95, az + 0.05), (gx + 0.2, gy + 0.12, gz - 0.5), (gx + 0.05, gy + 0.05, gz - 0.2), (gx + 0.05, gy, gz - 0.12)], 7)
for i in range(len(chute) - 1):
    A_, C_ = Vector(chute[i]), Vector(chute[i + 1]); d = C_ - A_
    q = Vector((0, 1, 0)).rotation_difference(d.normalized())
    b.stack.append(b.stack[-1] @ Matrix.Translation((A_ + C_) / 2) @ q.to_matrix().to_4x4())
    b.box(0, 0, 0, 0.1, d.length * 0.8, 0.05, STEEL if i % 2 else GUNM); b.stack.pop()
# spent brass on the floor
for i in range(40):
    with b.at(R.uniform(-1.2, -0.5), FL + 0.006, R.uniform(-0.6, 1.3), ry=R.random() * 6, rz=PI / 2): b.cyl(0, 0, 0, 0.006, 0.05, BRASS, 5)

b.part('yoke', solo=1)   # origin at pivot, barrel along +Z
b.cyl(0, -0.22, 0, 0.04, 0.06, GUNM, 10)
b.tube(bend([(-0.15, 0, 0), (-0.15, -0.17, 0), (0.15, -0.17, 0), (0.15, 0, 0)], 0.05), 0.02, GUNM, 8, True)

b.part('gunbody', solo=1)
with b.at(rx=PI / 2):   # local +y -> +z
    b.lathe([(0, -0.36), (0.1, -0.36), (0.12, -0.33), (0.125, -0.05), (0.11, 0.05), (0.1, 0.12), (0, 0.12)], GUNM, 20)
    for k in range(4): b.cyl(0, -0.3 + k * 0.07, 0, 0.13, 0.015, STEEL.k(0.6), 20, caps=False)
    b.cyl(0, -0.42, 0, 0.07, 0.07, DARK, 14)
with b.at(0.0, 0.15, -0.3, rx=PI / 2): b.cyl(0, 0, 0, 0.05, 0.24, DARK, 12, bev=0.01)
b.box(0.14, 0, -0.05, 0.1, 0.1, 0.14, GUNM, bev=0.01)
b.box(0, -0.14, -0.1, 0.08, 0.08, 0.12, DARK)
for s in (-1, 1):
    b.rod((s * 0.1, 0, 0), (s * 0.17, 0, 0), 0.025, STEEL, 8)
    b.tube(bend([(s * 0.06, 0, -0.36), (s * gw, gh - 0.07, -gd), (s * gw, gh + 0.07, -gd), (s * 0.06, 0.05, -0.36)], 0.03), 0.012, GUNM, 6)
    b.cyl(s * gw, gh - 0.06, -gd, 0.02, 0.12, RUB, 10)
b.box(0, gh + 0.02, -gd + 0.06, 0.1, 0.05, 0.03, P('#a01810'), bev=0.005)
with b.fine(0):
    with b.at(rx=PI / 2):
        for i in range(8): b.bolt(0.085 * math.cos(i * 0.785), -0.36, 0.085 * math.sin(i * 0.785), 0.008, STEEL, '-y')
    b.tube(spline([(0, 0.15, -0.3), (0.05, 0.17, -0.36), (0.1, 0.05, -0.4), (0.05, -0.1, -0.3), (0, -0.14, -0.16)], 4), 0.01, RUB, 5)
    for s in (-1, 1):
        for k in range(5): b.cyl(s * gw, gh - 0.05 + k * 0.024, -gd, 0.022, 0.008, RUB, 10, caps=False)
    b.box(0.192, 0, -0.05, 0.006, 0.07, 0.1, DARK)
# ring sight
b.rod((0, 0.12, 0.05), (0, 0.17, 0.05), 0.008, GUNM, 5)
for r_ in (0.07, 0.04): b.tube(arc((0, 0.24, 0.05), r_, 0, 2 * PI, 24)[:-1], 0.004, GUNM, 4, closed=True)
b.rod((-0.07, 0.24, 0.05), (0.07, 0.24, 0.05), 0.003, GUNM, 4); b.rod((0, 0.17, 0.05), (0, 0.31, 0.05), 0.003, GUNM, 4)

b.part('barrels', solo=1)
with b.at(rx=PI / 2):
    for i in range(6):
        a = i * PI / 3; x, z = 0.065 * math.cos(a), 0.065 * math.sin(a)
        b.lathe([(0.02, 0.1), (0.017, 0.3), (0.016, MZ), (0.011, MZ), (0.011, MZ - 0.05), (0, MZ - 0.05)], P('#5a6066', 'metal'), 10, x, 0, z)
    b.cyl(0, 0.1, 0, 0.03, MZ - 0.16, GUNM, 10)
    for y in (0.4, MZ - 0.1):
        with b.at(0, y, 0, rx=-PI / 2):
            b.slab(circle(0.1, 24), 0.03, STEEL, holes=[circle(0.035, 14)] + [circle(0.017, 8, 0.065 * math.cos(i * PI / 3), -0.065 * math.sin(i * PI / 3)) for i in range(6)])
        b.cyl(0, y - 0.02, 0, 0.102, 0.04, GUNM, 24, caps=False)

b.finish(ao=dict(dist=0.8, rays=14, k=0.6))
