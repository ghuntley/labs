"""gov-lobby: granite hall, checkpoint, lift bank and the destructible pillar skins."""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *

Lo = layout(); L = Lo['LOBBY']; BK = L['bank']
b = B('lobby', micro=0.008, least=0.03, most=20); R = random.Random(11)
SOFT = T('marks', 1, '#ffffff', tag='soft', ao=False, noocc=1, opacity=0.45)
X, Z0, Z1, H, GZ, EH = L['x'], L['z0'], L['z1'], L['h'], L['gate'], L['entryH']
PX, PS = L['pillarX'], L['pillarS']

GR = T('granite', 1.1); GRD = T('granite', 1.1, '#a0a6a2'); MB = T('marble', 3.2, '#ffffff'); MBD = T('marble', 3.2, '#4c5450'); MBW = T('marble', 4.0, '#d0d8d2')
GAP = P('#15181a', 'matte'); CEIL = T('panel', 3, '#7c8680'); STEEL = T('brushed', 1.2, '#8a908e'); DARK = P('#25292b', 'metal'); BLACK = P('#121414', 'satin')
BRONZE = P('#2c2a24', 'metal'); GLOW = P('#cfe8dc', 'glow'); GLASS = P('#a8c0b8', 'glass'); GREY = P('#2e3232', 'satin'); LGREY = P('#454a48', 'satin')
CORE = T('concrete', 2, '#8a8c86'); SCREEN = T('screens', 1, ao=False); SIGN = T('signs', 1, ao=False)


def clad(a, c, y0, y1, m=GR, w=1.5, h=1.35, holes=(), depth=0.04, back=True):
    """Stone cladding from a to c, facing like B.wall."""
    Ln = math.dist(a, c); ang = math.atan2(-(c[1] - a[1]), c[0] - a[0])
    nu = max(1, round(Ln / w)); nv = max(1, round((y1 - y0) / h)); pw, ph = Ln / nu, (y1 - y0) / nv
    with b.at(a[0], 0, a[1], ry=ang):
        for i in range(nu):
            for j in range(nv):
                rects = [(i * pw, (i + 1) * pw, y0 + j * ph, y0 + (j + 1) * ph)]
                for hu0, hu1, hv0, hv1 in holes:
                    nxt = []
                    for (p0, p1, q0, q1) in rects:
                        if hu1 <= p0 or hu0 >= p1 or hv1 <= q0 or hv0 >= q1: nxt.append((p0, p1, q0, q1)); continue
                        if hu0 > p0: nxt.append((p0, hu0, q0, q1))
                        if hu1 < p1: nxt.append((hu1, p1, q0, q1))
                        m0, m1 = max(p0, hu0), min(p1, hu1)
                        if hv0 > q0: nxt.append((m0, m1, q0, hv0))
                        if hv1 < q1: nxt.append((m0, m1, hv1, q1))
                    rects = nxt
                for (u0, u1, v0, v1) in rects:
                    if u1 - u0 < 0.02 or v1 - v0 < 0.02: continue
                    if back: b.quad((u0, v0, -depth), (u1, v0, -depth), (u1, v1, -depth), (u0, v1, -depth), GAP)
                    b.jit(); g = 0.005
                    b.mm(u0 + g, v0 + g, -depth, u1 - g, v1 - g, 0, m.k(R.uniform(0.9, 1.05)), bev=0.008, skip='z')
        b.uvoff = (0, 0)


def sign(i, w, h, x, y, z):
    """Cell i of the 2x8 sign atlas drawn by the view."""
    u, v = (i % 2) * 0.5, 1 - (i // 2 + 1) / 8
    b.quad((x - w / 2, y - h / 2, z), (x + w / 2, y - h / 2, z), (x + w / 2, y + h / 2, z), (x - w / 2, y + h / 2, z), SIGN, uv=(u, v, u + 0.5, v + 0.125))


def scr(i, w, h, x, y, z):
    u, v = (i % 2) * 0.5, 0.5 - (i // 2) * 0.5
    b.quad((x - w / 2, y - h / 2, z), (x + w / 2, y - h / 2, z), (x + w / 2, y + h / 2, z), (x - w / 2, y + h / 2, z), SCREEN, uv=(u + 0.01, v + 0.01, u + 0.49, v + 0.49))


# ------------------------------------------------------------------ floor
b.part('floor', noshadow=1)
def strip(x0, x1, z0, z1, m, pitch=1.5, off=0.0):
    """A run of polished slabs. Each slab sits a hair off true, so reflections break at the joints."""
    n = max(1, round((z1 - z0) / pitch)); w = x1 - x0; nx = max(1, round(w / 1.6))
    for k in range(n):
        za, zb = z0 + (z1 - z0) * k / n, z0 + (z1 - z0) * (k + 1) / n
        for i in range(nx):
            xa, xb = x0 + w * i / nx, x0 + w * (i + 1) / nx
            b.jit(); g = 0.003
            V = [(xa + g, 0, zb - g), (xb - g, 0, zb - g), (xb - g, 0, za + g), (xa + g, 0, za + g)]
            t = tuple(Vector((R.gauss(0, 0.006), 1, R.gauss(0, 0.006))).normalized())
            b.emit(V, [(0, 1, 2, 3)], m.k(R.uniform(0.9, 1.06)), normals=[t] * 4)
    b.uvoff = (0, 0)
    b.floor(x0, z0, x1, z1, -0.004, MBD.k(0.3))
edges = [(-X, -PX - 0.65, MB), (-PX - 0.65, -PX + 0.65, MBD), (-PX + 0.65, -2.3, MB), (-2.3, -1.4, MBD), (-1.4, 1.4, MB), (1.4, 2.3, MBD), (2.3, PX - 0.65, MB), (PX - 0.65, PX + 0.65, MBD), (PX + 0.65, X, MB)]
for e in edges: strip(e[0], e[1], Z0, Z1, e[2])
for e in ((-BK['x'], -1.5, MB), (-1.5, -0.9, MBD), (-0.9, 0.9, MB), (0.9, 1.5, MBD), (1.5, BK['x'], MB)): strip(e[0], e[1], BK['z0'], Z0, e[2], 1.4)
b.part('static')

doors = L['sideDoors']
def side_wall(s):
    # west wall runs +Z -> -Z to face +X
    a, c = ((-X, Z1), (-X, Z0)) if s < 0 else ((X, Z0), (X, Z1))
    U = (lambda z: Z1 - z) if s < 0 else (lambda z: z - Z0)
    def span(za, zb): return (min(U(za), U(zb)), max(U(za), U(zb)))
    holes = [(*span(z - 1.0, z + 1.0), 0, 2.7) for z in doors]
    # recessed bays between deep granite piers; the breakable panels (ruin.py) hang in the first three
    bays = [(-22.5, -19.5), (-11.5, -8.5), (0.5, 3.5), (13.0, 17.0), (19.0, 22.5)]
    holes += [(*span(za, zb), 0.0, 3.9) for za, zb in bays]
    clad(a, c, 0, H, GR, holes=holes)
    ang = math.atan2(-(c[1] - a[1]), c[0] - a[0])
    with b.at(a[0], 0, a[1], ry=ang):
        for bi, (za, zb) in enumerate(bays):
            u0, u1 = span(za, zb); d = 0.14
            clad((u0, -d), (u1, -d), 0, 3.9, GRD if bi < 3 else GRD.k(0.85), w=1.0, h=1.3, back=False)
            b.mm(u0, 3.9, -d, u1, 3.94, 0, GRD); b.mm(u0 - 0.03, 0, -d, u0, 3.9, 0, GRD); b.mm(u1, 0, -d, u1 + 0.03, 3.9, 0, GRD)
            b.floor(u0, -d, u1, 0, 0, MBD)
            b.mm(u0 + 0.15, 3.87, -0.1, u1 - 0.15, 3.9, -0.05, GLOW.k(0.8))
            b.mm(u0, 0, -d, u1, 0.12, -d + 0.015, DARK, skip='zy')
        for z in doors:
            u0, u1 = span(z - 1.0, z + 1.0); uc = (u0 + u1) / 2
            # recessed vestibule with steel doors standing open
            b.mm(u0 - 0.1, 0, -3, u0, 2.8, 0, GRD); b.mm(u1, 0, -3, u1 + 0.1, 2.8, 0, GRD); b.mm(u0 - 0.1, 2.7, -3, u1 + 0.1, 2.8, 0, GRD)
            b.mm(u0, 0, -3.1, u1, 2.7, -3, P('#30383a', 'matte')); b.floor(u0, -3, u1, 0, 0, MBD)
            b.mm(uc - 0.5, 2.66, -2, uc + 0.5, 2.7, -1.2, GLOW)
            for sg in (-1, 1):
                with b.at(uc + sg * 0.98, 0, -0.3, ry=sg * 1.35): b.mm(-0.95 if sg > 0 else 0, 0.02, -0.03, 0 if sg > 0 else 0.95, 2.65, 0.03, STEEL, bev=0.01)
            b.box(uc, 3.0, 0.03, 0.5, 0.2, 0.06, DARK); sign(2, 0.44, 0.11, uc, 3.0, 0.062)
            for u in (u0 - 0.06, u1 + 0.06): b.blk(u, 0, 0.02, 0.12, 2.82, 0.04, DARK)   # portal surround
            b.box(uc, 2.76, 0.02, 2.24, 0.12, 0.042, DARK)
        # skirting along the granite and grilles high on the piers
        cuts = sorted([(h[0], h[1]) for h in holes]); u = 0
        for (h0, h1) in cuts + [(Z1 - Z0, Z1 - Z0)]:
            if h0 - u > 0.05: b.mm(u, 0, 0, h0, 0.14, 0.015, DARK, skip='zy')
            u = max(u, h1)
        for z in (-6.3, 6.5, 11.5, 18): b.mark('vent', U(z), 4.5, 0.9, 0.6)
        # shadow gap under the ceiling
        b.mm(0, 4.86, 0, Z1 - Z0, 4.9, 0.01, GAP, skip='z')
    # upper wall of the entrance hall
    a2, c2 = ((-X, Z1), (-X, GZ)) if s < 0 else ((X, GZ), (X, Z1))
    clad(a2, c2, H, EH, GR)
for s in (-1, 1): side_wall(s)

# north wall with the opening to the lifts
clad((-X, Z0), (-BK['x'], Z0), 0, H, GR); clad((BK['x'], Z0), (X, Z0), 0, H, GR)
clad((-BK['x'], Z0), (BK['x'], Z0), BK['h'], H, GRD, h=1.2)
b.mm(-BK['x'] - 0.3, BK['h'] - 0.02, Z0 - 0.4, BK['x'] + 0.3, BK['h'] + 0.25, Z0 + 0.08, DARK, bev=0.01)
for s in (-1, 1):
    b.mm(s * BK['x'], 0, Z0 - 0.4, s * (BK['x'] + 0.3), BK['h'], Z0 + 0.08, GRD, bev=0.01)
    # directory boards
    with b.at(s * 6.6, 0, Z0):
        b.box(0, 1.8, 0.03, 1.8, 1.3, 0.06, DARK, bev=0.01)
        for k in range(4): sign(4 + k, 1.6, 0.4 / 1.4, 0, 2.25 - k * 0.3, 0.062)
# a lit recess high over the way to the lifts, the bright end of the hall
b.mm(-1.3, BK['h'] + 0.4, Z0, 1.3, H - 0.45, Z0 + 0.03, DARK)
b.mm(-1.2, BK['h'] + 0.47, Z0 + 0.03, 1.2, H - 0.52, Z0 + 0.04, GLOW)
for k in range(-2, 3): b.mm(k * 0.48 - 0.02, BK['h'] + 0.47, Z0 + 0.04, k * 0.48 + 0.02, H - 0.52, Z0 + 0.06, DARK)

# ------------------------------------------------------------------ ceiling
# Deep coffers between stone beams. Light comes from slots let into each coffer.
b.part('roof'); b.micro = 0
def ceil_run(z0, z1):
    for s in (-1, 1):
        lo_, hi_ = sorted((s * (PX + 0.65), s * X))
        b.floor(lo_, z0, hi_, z1, H - 0.4, CEIL.k(0.7), cell=1.5, down=True)
        b.mm(s * (PX - 0.65), H - 0.75, z0, s * (PX + 0.65), H, z1, GRD, skip='Y')
        b.mm(s * (PX - 0.65), H - 0.75, z0, s * (PX - 1.15), H - 0.5, z1, CEIL.k(0.8), skip='Y')
        b.mm(s * (PX - 1.15), H - 0.5, z0, s * (PX - 1.2), H - 0.42, z1, CEIL)
        b.mm(s * (PX - 1.2), H - 0.42, z0, s * (PX - 1.5), H - 0.36, z1, CEIL.k(0.9), skip='Y')
        b.wall((s * (PX - 1.5), z0 if s > 0 else z1), (s * (PX - 1.5), z1 if s > 0 else z0), H - 0.36, H, CEIL.k(0.8))
    b.floor(-PX + 1.5, z0, PX - 1.5, z1, H, CEIL, cell=1.2, down=True)
    rows = [Z0] + sorted(L['pillarZ']) + [GZ]
    for z in L['pillarZ']:
        b.mm(-PX + 0.65, H - 0.5, z - 0.45, PX - 0.65, H, z + 0.45, GRD.k(0.9), skip='Y')
        b.mm(-PX + 0.65, H - 0.56, z - 0.3, PX - 0.65, H - 0.5, z + 0.3, GRD.k(0.75), skip='Y')
        for s in (-1, 1): b.mm(s * (PX + 0.65), H - 0.7, z - 0.4, s * X, H - 0.4, z + 0.4, GRD.k(0.85), skip='Y')
    for za, zb in zip(rows, rows[1:]):
        zc = (za + zb) / 2; ln = min(3.4, zb - za - 1.6)
        for x in (-1.3, 1.3):
            b.mm(x - 0.24, H - 0.03, zc - ln / 2 - 0.06, x + 0.24, H, zc + ln / 2 + 0.06, DARK, skip='Y')
            b.floor(x - 0.18, zc - ln / 2, x + 0.18, zc + ln / 2, H - 0.035, GLOW, down=True)
            for k in range(1, 6): b.mm(x - 0.18, H - 0.05, zc - ln / 2 + k * ln / 6 - 0.01, x + 0.18, H - 0.035, zc - ln / 2 + k * ln / 6 + 0.01, DARK, skip='Y')
        for s in (-1, 1):
            b.mm(s * 6.7 - 0.16, H - 0.43, zc - 1.2, s * 6.7 + 0.16, H - 0.4, zc + 1.2, DARK, skip='Y')
            b.floor(s * 6.7 - 0.11, zc - 1.15, s * 6.7 + 0.11, zc + 1.15, H - 0.435, GLOW.k(0.8), down=True)
ceil_run(Z0, GZ)
for z in range(int(Z0) + 1, int(GZ), 3):   # joints across the side ceilings
    for s in (-1, 1): b.floor(min(s * (PX + 0.9), s * X), z - 0.008, max(s * (PX + 0.9), s * X), z + 0.008, H - 0.403, GAP, down=True)
b.part('static'); b.micro = 0.008
# entrance hall
b.floor(-X, GZ, X, Z1, EH, CEIL, cell=1.5, down=True)
clad((-X, GZ), (X, GZ), H - 0.75, EH, GRD)
b.mm(-X, H - 0.8, GZ - 0.3, X, H - 0.7, GZ + 0.1, DARK)
sign(0, 6.4, 1.6 * 0.75, 0, 6.5, GZ + 0.02)
for z in (14, 18, 22): b.mm(-X, EH - 0.5, z - 0.3, X, EH, z + 0.3, GRD, skip='Y')
for x in (-4.3, 4.3): b.mm(x - 0.3, EH - 0.45, GZ, x + 0.3, EH, Z1, GRD, skip='Y')

# ------------------------------------------------------------------ entrance glazing
rv = L['rev']
with b.at(0, 0, Z1, ry=PI):
    # stone piers and tall gridded windows
    for x in (-X + 0.4, -2.6, 2.6, X - 0.4): b.blk(x, 0, 0, 0.9, EH, 0.8, GR, bev=0.02)
    for (xa, xb) in ((-X + 0.85, -3.05), (3.05, X - 0.85)):
        b.mm(xa, 0, -0.3, xb, 0.5, 0.3, GRD, bev=0.02)
        n = 4
        for i in range(n + 1): b.blk(xa + (xb - xa) * i / n, 0.5, 0, 0.08, EH - 0.5, 0.2, BRONZE)
        for y in (0.5, 2.6, 4.4, 6.2, EH - 0.1): b.mm(xa, y, -0.08, xb, y + 0.08, 0.08, BRONZE)
        b.quad((xa, 0.5, 0), (xb, 0.5, 0), (xb, EH, 0), (xa, EH, 0), GLASS)
    b.mm(-2.2, 2.9, -0.3, 2.2, 3.3, 0.3, BRONZE)
    for x in (-2.15, -1.1, 0, 1.1, 2.15): b.blk(x, 3.3, 0, 0.08, EH - 3.3, 0.2, BRONZE)
    for y in (4.8, 6.4): b.mm(-2.2, y, -0.08, 2.2, y + 0.08, 0.08, BRONZE)
    b.quad((-2.2, 3.3, 0), (2.2, 3.3, 0), (2.2, EH, 0), (-2.2, EH, 0), GLASS)
    b.box(0, 3.1, 0.32, 0.5, 0.2, 0.05, DARK); sign(2, 0.44, 0.11, 0, 3.1, 0.35)
# revolving door drum
r = rv['r']
b.cyl(0, 2.6, Z1, r + 0.08, 0.35, BRONZE, 40, bev=0.02)
for a0 in (-0.75, PI - 0.75):
    b.lathe([(r, 0.1), (r, 2.6)], GLASS, 12, 0, 0, Z1, a0=a0, a1=a0 + 1.5)
    b.lathe([(r + 0.03, 0), (r + 0.03, 0.12), (r - 0.03, 0.12), (r - 0.03, 0)], BRONZE, 12, 0, 0, Z1, a0=a0, a1=a0 + 1.5)
    for a in (a0, a0 + 1.5): b.cyl(r * math.cos(a), 0, Z1 - r * math.sin(a), 0.04, 2.6, BRONZE, 8)
b.lathe([(r, 0.004), (r - 0.06, 0.004)], BRONZE, 40, 0, 0, Z1)
# outside: steps and a plaza edge
b.part('outside', noshadow=1, nopom=1); b.micro = 0
b.floor(-60, Z1, 60, Z1 + 14, -0.02, T('pavers', 4, '#b0b0a8'))
for k in range(4): b.mm(-14, -0.8, Z1 + 14 + k * 0.4, 14, -0.2 - k * 0.15, Z1 + 14.4 + k * 0.4, CORE)
b.floor(-200, Z1 + 15, 200, Z1 + 60, -0.8, P('#3a3c3c', 'matte'))
for x in (-12, -6, 6, 12): b.cyl(x, 0, Z1 + 10, 0.25, 0.9, STEEL, 12, bev=0.05)
b.part('static'); b.micro = 0.008

b.part('revdoor', solo=1)
b.cyl(0, 0, 0, 0.06, 2.6, BRONZE, 12)
for k in range(4):
    with b.at(ry=k * PI / 2 + PI / 4):
        b.mm(0.05, 0.03, -0.03, r - 0.05, 0.25, 0.03, BRONZE); b.mm(0.05, 2.5, -0.03, r - 0.05, 2.58, 0.03, BRONZE); b.mm(r - 0.12, 0.03, -0.03, r - 0.05, 2.58, 0.03, BRONZE)
        b.quad((0.05, 0.25, 0), (r - 0.1, 0.25, 0), (r - 0.1, 2.5, 0), (0.05, 2.5, 0), GLASS)
        b.rod((0.5, 1.05, 0.08), (r - 0.2, 1.05, 0.08), 0.018, STEEL)
b.part('static')

# ------------------------------------------------------------------ checkpoint
xr = L['xray']
BODY = P('#3a3f40', 'satin'); BODY2 = P('#2a2e30', 'satin'); TRIM = P('#55595a', 'metal')
def crt(i, w=0.4, h=0.32):
    """A tube monitor on a swivel foot, screen toward +Z."""
    b.cyl(0, 0, 0, 0.13, 0.025, BODY2, 14); b.cyl(0, 0.025, 0, 0.06, 0.04, BODY2, 10)
    y = 0.06 + h / 2 + 0.03
    b.rbox(0, y, 0.08, w + 0.07, h + 0.08, 0.12, 0.015, BODY, 1)
    b.loft([[(sx * (w / 2 + 0.02), y + sy * (h / 2 + 0.02), 0.03) for sx, sy in ((1, -1), (1, 1), (-1, 1), (-1, -1))],
            [(sx * w * 0.28, y + sy * h * 0.3, -0.3) for sx, sy in ((1, -1), (1, 1), (-1, 1), (-1, -1))]], BODY2, smooth=0, cap1=True, flip=True)
    scr(i, w, h, 0, y, 0.142)
    b.box(w / 2 - 0.03, y - h / 2 - 0.022, 0.142, 0.012, 0.008, 0.004, P('#40ff80', 'glow'))

with b.at(xr['x'], 0, xr['z']):
    w, d = xr['sx'], xr['sz']
    # cabinet on a plinth, tunnel housing, hood
    b.blk(0, 0, 0, w - 0.16, 0.1, 1.6, BLACK)
    b.blk(0, 0.1, 0, w - 0.06, 0.62, 1.7, BODY2, bev=0.015)
    for s in (-1, 1):
        b.blk(s * (w / 2 - 0.13), 0.72, 0, 0.26, 0.8, 1.7, BODY, bev=0.02)
        b.mm(s * 0.385, 0.78, -0.86, s * 0.4, 1.52, 0.86, BLACK)
    b.blk(0, 1.5, 0, w, 0.32, 1.74, BODY, bev=0.025, skip='')
    b.blk(0, 1.82, 0, w - 0.2, 0.05, 1.4, BODY2, bev=0.01)
    for s in (-1, 1):
        b.box(0, 1.66, s * 0.872, 1.0, 0.1, 0.01, BODY2)
        b.box(-0.3, 1.66, s * 0.879, 0.3, 0.03, 0.004, P('#8a9290'))
        for k, cc in enumerate(('#ff4020', '#ffb020', '#40e080')): b.box(0.25 + k * 0.07, 1.66, s * 0.88, 0.035, 0.035, 0.008, P(cc, 'glow'))
    b.cyl(w / 2 - 0.25, 1.87, -0.4, 0.04, 0.03, BLACK, 10); b.cyl(w / 2 - 0.25, 1.9, -0.4, 0.03, 0.06, P('#ff5020', 'glow'), 10)
    b.mm(-0.38, 0.7, -d / 2, 0.38, 0.78, d / 2, BLACK, bev=0.01)
    for s in (-1, 1):
        b.mm(s * 0.38, 0.68, -d / 2, s * 0.44, 0.84, d / 2, STEEL, bev=0.01)
        for q in (-1, 1):
            b.blk(q * 0.36, 0, s * (d / 2 - 0.1), 0.05, 0.7, 0.05, DARK); b.blk(q * 0.36, 0, s * (d / 2 - 0.1), 0.1, 0.015, 0.1, DARK)
        b.box(0, 0.25, s * (d / 2 - 0.1), 0.72, 0.04, 0.04, DARK)
        # lead curtain
        for k in range(10):
            with b.at(-0.342 + k * 0.076, 1.5, s * 0.85, rx=s * R.uniform(-0.03, 0.06)): b.box(0, -0.35, 0, 0.072, 0.7, 0.008, P('#17191a', 'matte'))
        b.box(0, 1.49, s * 0.86, 0.8, 0.04, 0.03, TRIM)
        for k in range(5): b.rod((-0.37, 0.785, s * (0.95 + k * 0.12)), (0.37, 0.785, s * (0.95 + k * 0.12)), 0.012, STEEL, 6)
        b.rod((-0.38, 0.74, s * d / 2), (0.38, 0.74, s * d / 2), 0.045, BLACK, 10)
        with b.at(s * (w / 2 - 0.03), 0, 0, ry=s * PI / 2):
            b.plate(-0.4, 0.41, 0, 0.7, 0.46, BODY2.k(1.2), gap=BLACK); b.plate(0.4, 0.41, 0, 0.7, 0.46, BODY2.k(1.2), gap=BLACK)
            b.mark('vent', 0.4, 0.41, 0.009, 0.4)
        with b.at(s * w / 2, 0, 0, ry=s * PI / 2):
            b.box(0, 1.1, 0.004, 1.5, 0.012, 0.008, BODY2); b.box(0, 1.3, 0.004, 1.5, 0.05, 0.006, P('#2c4658'))
            b.mark('warning', -0.45, 1.0, 0.004, 0.2)
        b.box(0, 0.66, s * (d / 2 - 0.1), 0.72, 0.04, 0.04, DARK)
# operator's station on the hall end of the scanner, its screen turned toward the guards
with b.at(xr['x'] - 0.95, 0, xr['z'] - 0.55, ry=PI - 0.5):
    b.blk(0, 0, 0, 0.6, 0.04, 0.5, BLACK); b.blk(0, 0.04, -0.05, 0.5, 0.82, 0.4, BODY2, bev=0.01)
    with b.at(0, 0.9, 0.12, rx=0.35):
        b.box(0, 0, 0, 0.62, 0.06, 0.36, BODY, bev=0.01); b.box(0, 0.032, 0, 0.54, 0.006, 0.28, P('#8c9490'))
        for i in range(8):
            for j in range(4): b.box(-0.22 + i * 0.045, 0.04, -0.09 + j * 0.055, 0.032, 0.012, 0.035, P(('#c03020', '#d0a020', '#3080c0', '#30343a')[(i + j * 3) % 4 if (i * 7 + j) % 3 == 0 else 3]))
        b.ball(0.19, 0.035, 0.02, 0.03, BLACK, 10)
    b.blk(0, 0.86, -0.12, 0.5, 0.14, 0.24, BODY2)
    with b.at(0, 1.0, -0.1): crt(0)

dk = L['desk']
with b.at(dk['x'], 0, dk['z']):
    w, d, h = dk['sx'], dk['sz'], dk['h']
    b.blk(0, 0, 0.05, w - 0.1, 0.1, d - 0.2, GAP)
    b.blk(0, 0.1, d / 2 - 0.1, w, h - 0.1, 0.2, GR, bev=0.01)
    for s in (-1, 1): b.blk(s * (w / 2 - 0.08), 0.1, 0, 0.16, h - 0.1, d, GR, bev=0.01)
    b.blk(0, h, d / 2 - 0.12, w + 0.06, 0.05, 0.36, MB, bev=0.01, skip='')
    b.blk(0, 0.72, -0.1, w - 0.3, 0.04, d - 0.3, BODY2, skip='')
    sign(1, 1.4, 0.35, 0, 0.7, d / 2 + 0.003)
    for k, x in enumerate((-0.5, 0.3)):
        with b.at(x, 0.76, -0.05, ry=PI + (0.2 if k else -0.15)): crt(k + 1)
    b.box(-0.1, 0.775, -0.32, 0.44, 0.025, 0.15, BODY, bev=0.005)
    with b.fine():
        for i in range(14):
            for j in range(4): b.box(-0.3 + i * 0.03, 0.79, -0.37 + j * 0.032, 0.024, 0.008, 0.024, BODY2)
    b.box(0.75, 0.79, -0.25, 0.18, 0.06, 0.2, BLACK, bev=0.01)
    b.rbox(0.7, 0.835, -0.25, 0.05, 0.035, 0.2, 0.012, BLACK, 1)
    b.mm(-w / 2, h - 0.03, d / 2 - 0.3, w / 2, h, d / 2 + 0.005, STEEL, skip='Y')
    for x in (-0.75, 0.75): b.box(x, 0.6, d / 2 + 0.002, 0.01, 0.96, 0.006, GAP)
    # visitors' book and a pen on the counter
    with b.at(-0.6, h + 0.05, d / 2 - 0.12, ry=0.15):
        b.box(0, 0.008, 0, 0.44, 0.016, 0.3, P('#1c2a24', 'satin'))
        for s in (-1, 1): b.box(s * 0.105, 0.022, 0, 0.2, 0.012, 0.28, P('#b8bcb4', 'matte'))
        b.rod((0.05, 0.033, -0.05), (0.15, 0.033, 0.06), 0.005, BLACK, 5)
    b.box(0.7, h + 0.09, d / 2 - 0.12, 0.12, 0.08, 0.1, BLACK)   # card reader
    # radio charger and a stack of trays behind
    b.box(-0.8, 0.79, -0.3, 0.2, 0.06, 0.1, BLACK)
    for k in range(2): b.box(-0.85 + k * 0.1, 0.88, -0.3, 0.055, 0.14, 0.035, BLACK); b.rod((-0.86 + k * 0.1, 0.95, -0.3), (-0.86 + k * 0.1, 1.05, -0.3), 0.005, BLACK, 4)
# turnstile pedestals and glass balustrade
for x, w in ((-1.25, 0.8), (1.15, 0.65)):
    b.blk(x, 0, GZ, w, 1.0, 0.5, BODY2, bev=0.03); b.blk(x, 1.0, GZ, w + 0.02, 0.04, 0.52, BLACK, bev=0.01)
    b.blk(x, 0, GZ, w + 0.02, 0.08, 0.52, DARK)
    b.box(x, 1.045, GZ + 0.12, 0.16, 0.012, 0.16, GREY); b.box(x, 1.052, GZ + 0.12, 0.1, 0.004, 0.02, P('#40c080', 'glow'))
    for s in (-1, 1):
        b.box(x, 0.55, GZ + s * 0.252, w - 0.16, 0.01, 0.006, DARK); b.box(x, 0.9, GZ + s * 0.252, w - 0.1, 0.04, 0.006, TRIM)
for xa, xb in ((-X, -3.0), (3.7, X)):
    b.mm(xa, 0, GZ - 0.1, xb, 0.12, GZ + 0.1, DARK, bev=0.01)
    b.quad((xa, 0.12, GZ), (xb, 0.12, GZ), (xb, 1.05, GZ), (xa, 1.05, GZ), GLASS)
    b.rod((xa, 1.08, GZ), (xb, 1.08, GZ), 0.03, STEEL, 10)
    n = round((xb - xa) / 1.4)
    for i in range(n + 1):
        b.blk(xa + (xb - xa) * i / n, 0, GZ, 0.05, 1.08, 0.05, STEEL)
        if i < n:
            for yy in (0.35, 0.85): b.box(xa + (xb - xa) * i / n + 0.04, yy, GZ, 0.05, 0.05, 0.03, STEEL)

# Walk-through detector: slim dark uprights, a deep header with the lamp bar, a red beacon on top.
b.part('detector', solo=1, aod=0.5)
dw, dh = L['detector']['w'], L['detector']['h']
DET = P('#1e2224', 'satin'); DET2 = P('#2c3133', 'satin')
for s in (-1, 1):
    x = s * (dw / 2 + 0.08)
    b.blk(x, 0, 0, 0.13, dh, 0.6, DET, bev=0.015)
    b.box(s * (dw / 2 + 0.012), dh / 2 - 0.05, 0, 0.02, dh - 0.35, 0.48, DET2, bev=0.006)
    b.blk(x, 0, 0, 0.22, 0.04, 0.72, DARK, bev=0.01)
    for yy in (0.5, 1.15, 1.8): b.box(s * (dw / 2 + 0.001), yy, 0, 0.004, 0.01, 0.44, BLACK)
    for sz in (-1, 1): b.box(x, dh / 2 - 0.05, sz * 0.302, 0.05, dh - 0.3, 0.006, DET2)
    with b.fine():
        for yy in (0.2, dh - 0.3):
            for sz in (-0.2, 0.2): b.bolt(s * dw / 2, yy, sz, 0.008, TRIM, '-x' if s > 0 else '+x')
b.blk(0, dh - 0.06, 0, dw + 0.34, 0.34, 0.64, DET, bev=0.02, skip='')
for s in (-1, 1):
    b.box(0, dh + 0.03, s * 0.322, 0.98, 0.13, 0.012, BLACK, bev=0.004)
    b.box(0, dh + 0.03, s * 0.329, 0.92, 0.1, 0.004, P('#08090a', 'gloss'))
    b.box(-0.66, dh + 0.03, s * 0.322, 0.16, 0.03, 0.006, TRIM)
b.cyl(0.15, dh + 0.28, 0, 0.075, 0.04, BLACK, 16, bev=0.008)
b.lathe([(0.062, 0), (0.06, 0.08), (0.05, 0.12), (0.03, 0.14), (0, 0.145)], P('#5a0c0a', 'gloss'), 16, 0.15, dh + 0.32, 0)
b.part('static')

# ------------------------------------------------------------------ lift bank
bx, bz0, bh = BK['x'], BK['z0'], BK['h']
def callplate(x, lit=False):
    b.box(x, 1.25, 0.008, 0.13, 0.62, 0.016, BLACK, bev=0.004)
    for k in range(3):
        with b.at(x, 1.42 - k * 0.17, 0.016, rx=PI / 2):
            b.cyl(0, 0, 0, 0.032, 0.008, TRIM, 12); b.cyl(0, 0.008, 0, 0.022, 0.004, P('#ffb060', 'glow') if lit and k == 1 else P('#8a8e8c', 'metal'), 12)

def liftfront(open_=False):
    """Lift entrance in local space facing +Z, wall plane at z=0: a deep stone reveal, then a steel frame."""
    dp = 0.3 if not open_ else 0.12
    for s in (-1, 1):
        b.mm(s * 1.0, 0, -dp - 0.1, s * 1.15, 2.9, 0.0, GRD.k(1.1), bev=0.008)
        b.mm(s * 0.8, 0, -dp - 0.1, s * 1.0, 2.7, -dp + 0.06, STEEL, bev=0.008)
    b.mm(-1.15, 2.7, -dp - 0.1, 1.15, 2.9, 0.0, GRD.k(1.1), bev=0.008)
    b.mm(-0.8, 2.5, -dp - 0.1, 0.8, 2.7, -dp + 0.06, STEEL, bev=0.008)
    b.box(0, 2.6, -dp + 0.062, 0.5, 0.1, 0.006, BLACK)
    for k in range(5): b.box(-0.16 + k * 0.08, 2.6, -dp + 0.067, 0.05, 0.05, 0.004, P('#ff9a40' if k == 2 else '#3a2a20', 'glow' if k == 2 else 'satin'))
    if not open_:
        for s in (-1, 1): b.mm(s * 0.004, 0, -dp - 0.04, s * 0.8, 2.5, -dp, STEEL, bev=0.004)
        b.mm(-1.0, 0, -dp - 0.1, 1.0, 0.01, 0, STEEL)
        b.fmark('scuff', 0, 0.006, 0.5, 1.4, 1.0, 0.2, SOFT)
for s in (-1, 1):
    a, c = ((-bx, Z0), (-bx, bz0)) if s < 0 else ((bx, bz0), (bx, Z0))
    U = (lambda z: Z0 - z) if s < 0 else (lambda z: z - bz0)
    clad(a, c, 0, bh, GR, w=1.1, h=1.4, holes=[(U(z) - 1.15, U(z) + 1.15, 0, 2.9) for z in BK['lifts']])
    for i, z in enumerate(BK['lifts']):
        with b.at(s * bx, 0, z, ry=-s * PI / 2):
            liftfront()
            callplate(1.6, i == 0 and s > 0)
            sign(8 + i, 0.7, 0.35, -1.65, 1.55, 0.005)
    # projecting fins between lifts
    for z in (bz0 + 1.0, -30.75, Z0 - 1.0): b.blk(s * (bx - 0.06), 0, z, 0.14, bh, 0.6, GRD, bev=0.01)
clad((-bx, bz0), (bx, bz0), 0, bh, GR, w=1.25, h=1.4, holes=[(bx - 1.15, bx + 1.15, 0, 2.9)])
with b.at(0, 0, bz0):
    liftfront(True)
    b.box(1.3, 1.2, 0.01, 0.14, 0.4, 0.02, BLACK, bev=0.005); b.box(1.3, 1.12, 0.022, 0.05, 0.05, 0.006, P('#ffb060', 'glow'))
    b.box(1.3, 1.2, 0.021, 0.1, 0.03, 0.002, LGREY)
    sign(10, 0.7, 0.35, -1.75, 1.55, 0.005)
# bank ceiling: a coffer over each pair of lifts with one lit panel
b.floor(-bx, bz0, bx, Z0, bh, CEIL.k(0.6), down=True)
for s in (-1, 1): b.mm(s * 1.3, bh - 0.35, bz0, s * bx, bh, Z0, GRD.k(0.8), skip='Y')
for z in (bz0 + 1.0, -30.75, Z0 - 1.0): b.mm(-1.3, bh - 0.35, z - 0.3, 1.3, bh, z + 0.3, GRD.k(0.8), skip='Y')
for z in BK['lifts'] + [bz0 + 0.4]:
    ln = 1.0 if z > bz0 + 1 else 0.2
    b.mm(-0.5, bh - 0.03, z - ln - 0.05, 0.5, bh, z + ln + 0.05, DARK, skip='Y'); b.floor(-0.44, z - ln, 0.44, z + ln, bh - 0.035, GLOW, down=True)
# inside the end car
with b.at(0, 0, bz0 - 0.3):
    b.floor(-1.2, -2.5, 1.2, 0.3, 0.003, MBD)
    b.mm(-1.3, 0, -2.6, -1.2, 2.6, 0, STEEL); b.mm(1.2, 0, -2.6, 1.3, 2.6, 0, STEEL); b.mm(-1.3, 0, -2.6, 1.3, 2.6, -2.5, STEEL)
    for k in range(3): b.mm(-1.1 + k * 0.75, 0.3, -2.5, -0.4 + k * 0.75, 2.3, -2.48, P('#3a4042', 'metal'))
    b.rod((-1.0, 0.95, -2.42), (1.0, 0.95, -2.42), 0.02, STEEL)
    b.floor(-1.2, -2.5, 1.2, 0, 2.6, DARK, down=True); b.mm(-0.7, 2.57, -2, 0.7, 2.6, -0.5, GLOW)
    for s in (-1, 1): b.mm(s * 0.8, 0, -0.05, s * 1.2, 2.6, 0, STEEL)

for s, n in ((-1, 'liftL'), (1, 'liftR')):
    b.part(n, solo=1); b.mm(min(0, s * 0.8) + 0.003, 0, -0.025, max(0, s * 0.8) - 0.003, 2.5, 0.025, STEEL, bev=0.005)

# ------------------------------------------------------------------ pillars
# The lower 3.3 m of cladding is swapped at runtime (ruin.py). Above it the shaft runs up into the beam.
for (x, z, a) in ((0.3, 11.2, 0.3), (-0.4, 8.9, 1.9), (0.8, 20.5, 2.4), (-1.5, 15, 0.9)): b.fmark('scuff', x, 0.006, z, 1.6, 1.6, a, SOFT)
b.part('static')
for z in L['pillarZ']:
    for s in (-1, 1):
        x = s * PX
        b.blk(x, 0, z, 0.4, 3.3, 0.4, CORE)
        b.blk(x, 3.3, z, PS, H - 0.75 - 3.3, PS, GR, bev=0.01, skip='Y')
        b.blk(x, H - 0.95, z, PS + 0.06, 0.2, PS + 0.06, GRD, bev=0.01, skip='')

# ------------------------------------------------------------------ duffel
def duffel(open_):
    F = T('fabric', 0.3, '#2a2c2e'); WEB = P('#141516', 'matte')
    rings = []; n = 14
    for i in range(n + 1):
        t = i / n; z = -0.36 + t * 0.72; k = 0.6 + 0.4 * math.sin(PI * t) ** 0.35
        ring = []
        for j in range(20):
            a = 2 * PI * j / 20; wr = 1 + 0.05 * fbm3(j * 0.7, i * 0.6, 2.0, 2)
            x = math.cos(a) * 0.19 * k * wr; y = 0.15 + math.sin(a) * 0.17 * k * wr
            if open_: x *= 1.3; y = min(y, 0.17 + 0.03 * math.sin(j * 2.0 + i)) * 0.9
            ring.append((x, max(0.0, y), z))
        rings.append(ring)
    b.loft(rings, F, cap0=True, cap1=True)
    for z in (-0.14, 0.14):
        if not open_:
            for s in (-1, 1): b.tube(spline([(s * 0.19, 0.08, z), (s * 0.19, 0.2, z), (s * 0.12, 0.34, z * 0.6), (s * 0.02, 0.4, z * 0.3)], 4), 0.011, WEB, 5)
        else: b.tube(spline([(0.24, 0.12, z), (0.32, 0.03, z * 0.8), (0.36, 0.01, 0)], 4), 0.011, WEB, 5)
    if open_:
        for i in range(6):
            with b.at(R.uniform(-0.1, 0.1), 0.17 + R.uniform(0, 0.03), -0.2 + i * 0.08, ry=R.uniform(0, 3), rz=R.uniform(-0.3, 0.3)):
                b.box(0, 0, 0, 0.04, 0.05, 0.3, DARK, bev=0.005); b.box(0, -0.05, -0.05, 0.03, 0.1, 0.04, BLACK); b.rod((0, 0.005, 0.15), (0, 0.005, 0.25), 0.012, DARK, 6)
    else:
        b.box(0, 0.322, 0, 0.025, 0.01, 0.5, WEB); b.box(0, 0.4, 0, 0.05, 0.03, 0.1, WEB)
        for s in (-1, 1): b.rbox(s * 0.185, 0.14, 0, 0.04, 0.14, 0.2, 0.015, F, 1)
b.part('bag', solo=1, aod=0.3); duffel(False)
b.part('bagopen', solo=1, aod=0.3); duffel(True)

b.finish(ao=dict(dist=2.5, rays=16, k=0.6))
