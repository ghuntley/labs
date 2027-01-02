"""gov-lobby: granite hall, checkpoint, lift bank and the destructible pillar skins."""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *

Lo = layout(); L = Lo['LOBBY']; BK = L['bank']
b = B('lobby', micro=0.008, least=0.03, most=20); R = random.Random(11)
SOFT = T('marks', 1, '#ffffff', tag='soft', ao=False, noocc=1, opacity=0.45)
X, Z0, Z1, H, GZ, EH = L['x'], L['z0'], L['z1'], L['h'], L['gate'], L['entryH']
PX, PS = L['pillarX'], L['pillarS']

GR = T('granite', 1.1); GRD = T('granite', 1.1, '#a0a6a2'); MB = T('marble', 3.2, '#ffffff'); MBD = T('marble', 3.2, '#5a625e'); MBW = T('marble', 4.0, '#d0d8d2')
GAP = P('#15181a', 'matte'); CEIL = T('panel', 3, '#9aa49c'); STEEL = T('brushed', 1.2, '#8a908e'); DARK = P('#25292b', 'metal'); BLACK = P('#121414', 'satin')
BRONZE = P('#2c2a24', 'metal'); GLOW = P('#cfe8dc', 'glow'); GLASS = P('#a8c0b8', 'glass'); GREY = P('#2e3232', 'satin'); LGREY = P('#454a48', 'satin')
RUB = T('rubble', 1.0); CORE = T('concrete', 2, '#8a8c86'); SCREEN = T('screens', 1, ao=False); SIGN = T('signs', 1, ao=False)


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
def strip(x0, x1, z0, z1, m):
    n = max(1, round((z1 - z0) / 1.6))
    for k in range(n):
        za, zb = z0 + (z1 - z0) * k / n, z0 + (z1 - z0) * (k + 1) / n
        b.jit(); b.floor(x0, za, x1, zb, 0, m.k(R.uniform(0.92, 1.05)), cell=0.8)
    b.uvoff = (0, 0)
edges = [(-X, -PX - 0.65, MB), (-PX - 0.65, -PX + 0.65, MBD), (-PX + 0.65, -2.2, MB), (-2.2, -1.5, MBD), (-1.5, 0, MB), (0, 1.5, MB), (1.5, 2.2, MBD), (2.2, PX - 0.65, MB), (PX - 0.65, PX + 0.65, MBD), (PX + 0.65, X, MB)]
for e in edges: strip(e[0], e[1], Z0, Z1, e[2])
for e in ((-BK['x'], -1.6, MB), (-1.6, -1.0, MBD), (-1.0, 1.0, MB), (1.0, 1.6, MBD), (1.6, BK['x'], MB)): strip(e[0], e[1], BK['z0'], Z0, e[2])
b.part('static')

doors = L['sideDoors']
def side_wall(s):
    # west wall runs +Z -> -Z to face +X
    a, c = ((-X, Z1), (-X, Z0)) if s < 0 else ((X, Z0), (X, Z1))
    U = (lambda z: Z1 - z) if s < 0 else (lambda z: z - Z0)
    def span(za, zb): return (min(U(za), U(zb)), max(U(za), U(zb)))
    holes = [(*span(z - 1.0, z + 1.0), 0, 2.7) for z in doors]
    # marble feature bays between granite piers
    bays = [(-22.5, -19.5), (-13.5, -7.5), (-1.0, 4.0)]
    holes += [(*span(za, zb), 0.0, 4.2) for za, zb in bays]
    clad(a, c, 0, H, GR, holes=holes)
    ang = math.atan2(-(c[1] - a[1]), c[0] - a[0])
    with b.at(a[0], 0, a[1], ry=ang):
        for za, zb in bays:
            u0, u1 = span(za, zb); n = round((u1 - u0) / 1.5)
            for k in range(n):
                b.jit(); b.mm(u0 + k * (u1 - u0) / n + 0.004, 0, -0.12, u0 + (k + 1) * (u1 - u0) / n - 0.004, 4.2, -0.08, MBW, skip='z')
            b.uvoff = (0, 0)
            b.mm(u0, 4.2, -0.12, u1, 4.24, 0, DARK); b.mm(u0, 0, -0.12, u0 + 0.03, 4.2, 0, DARK); b.mm(u1 - 0.03, 0, -0.12, u1, 4.2, 0, DARK)
            b.mm(u0 + 0.1, 4.12, -0.07, u1 - 0.1, 4.16, -0.03, GLOW)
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
        for z in (-6.3, 6.5, 13, 19): b.mark('vent', U(z), 4.75, 0.004, 0.9, 0.7)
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
    with b.at(s * 5.6, 0, Z0):
        b.box(0, 1.8, 0.03, 1.8, 1.3, 0.06, DARK, bev=0.01)
        for k in range(4): sign(4 + k, 1.6, 0.4 / 1.4, 0, 2.25 - k * 0.3, 0.062)

# ------------------------------------------------------------------ ceiling
# central coffer with linear coves, beams over each pillar row
b.part('roof'); b.micro = 0
def ceil_run(z0, z1):
    b.floor(-X, z0, -PX - 0.65, z1, H - 0.4, CEIL.k(0.8), cell=1.5, down=True); b.floor(PX + 0.65, z0, X, z1, H - 0.4, CEIL.k(0.8), cell=1.5, down=True)
    for s in (-1, 1):
        b.mm(s * (PX - 0.65), H - 0.7, z0, s * (PX + 0.65), H, z1, GRD, skip='Y')
        b.mm(s * (PX - 0.65), H - 0.7, z0, s * (PX - 1.3), H - 0.55, z1, CEIL, skip='Y')
        b.mm(s * (PX - 1.3), H - 0.55, z0, s * (PX - 1.26), H - 0.4, z1, CEIL)
        b.mm(s * (PX - 1.2), H - 0.55, z0, s * (PX - 1.1), H - 0.5, z1, GLOW)
        b.mm(s * (PX - 1.31), H - 0.66, z0, s * (PX - 1.29), H - 0.6, z1, GLOW)
        b.mm(s * (PX + 0.75), H - 0.42, z0, s * (PX + 0.85), H - 0.4, z1, GLOW)
        b.wall((s * (PX - 0.65), z1 if s > 0 else z0), (s * (PX - 0.65), z0 if s > 0 else z1), H - 0.55, H, CEIL)
        for z in range(int(z0) + 3, int(z1), 6):
            b.mm(s * 6.8 - 0.15, H - 0.43, z - 1.5, s * 6.8 + 0.15, H - 0.4, z + 1.5, DARK); b.mm(s * 6.8 - 0.1, H - 0.44, z - 1.45, s * 6.8 + 0.1, H - 0.43, z + 1.45, GLOW)
    b.floor(-PX + 0.65, z0, PX - 0.65, z1, H, CEIL, cell=1.2, down=True)
    for z in L['pillarZ']:
        b.mm(-PX + 0.65, H - 0.35, z - 0.4, PX - 0.65, H, z + 0.4, CEIL.k(0.9), bev=0.02, skip='Y')
        for x in (-1.6, 1.6):
            b.lathe([(0.12, 0), (0.12, -0.02), (0.16, -0.02), (0.16, 0)], STEEL, 16, x, H, z + 3 if z < 5 else z - 3 + 0.0)
            b.lathe([(0, -0.01), (0.12, -0.01)], GLOW, 16, x, H, z + 3 if z < 5 else z - 3)
ceil_run(Z0, GZ)
for z in range(int(Z0) + 1, int(GZ), 3):   # joints across the side ceilings
    for s in (-1, 1): b.floor(min(s * (PX + 0.9), s * X), z - 0.008, max(s * (PX + 0.9), s * X), z + 0.008, H - 0.403, GAP, down=True)
b.part('static'); b.micro = 0.008
# entrance hall
b.floor(-X, GZ, X, Z1, EH, CEIL, cell=1.5, down=True)
clad((-X, GZ), (X, GZ), H - 0.7, EH, GRD)
b.mm(-X, H - 0.75, GZ - 0.3, X, H - 0.65, GZ + 0.1, DARK)
sign(0, 6.4, 1.6 * 0.75, 0, 6.5, GZ + 0.02)
for z in (14, 18, 22): b.mm(-X, EH - 0.5, z - 0.3, X, EH, z + 0.3, GRD, skip='Y')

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
with b.at(xr['x'], 0, xr['z']):
    w, d = xr['sx'], xr['sz']
    b.blk(0, 0, 0, w - 0.1, 0.7, 1.7, GREY, bev=0.02)
    for s in (-1, 1): b.blk(s * (w / 2 - 0.14), 0.7, 0, 0.28, 0.85, 1.7, LGREY, bev=0.03)
    b.blk(0, 1.5, 0, w, 0.3, 1.7, LGREY, bev=0.03, skip='')
    b.box(0, 1.65, 0.86, 0.8, 0.08, 0.02, P('#2a4a6a'))
    b.box(w / 2 - 0.3, 1.83, 0.5, 0.08, 0.06, 0.08, P('#ff3020', 'glow'))
    b.mm(-0.38, 0.7, -d / 2, 0.38, 0.78, d / 2, BLACK, bev=0.01)
    for s in (-1, 1):
        b.mm(s * 0.38, 0.68, -d / 2, s * 0.44, 0.84, d / 2, STEEL, bev=0.01)
        for q in (-1, 1): b.blk(q * 0.36, 0, s * (d / 2 - 0.1), 0.05, 0.7, 0.05, DARK)
        for k in range(8): b.box(-0.33 + k * 0.094, 1.15, s * 0.84, 0.088, 0.7, 0.01, P('#1a1c1c', 'matte'))
        for k in range(5): b.rod((-0.37, 0.785, s * (0.95 + k * 0.12)), (0.37, 0.785, s * (0.95 + k * 0.12)), 0.012, STEEL, 6)
        with b.at(s * (w / 2 - 0.05), 0, 0, ry=s * PI / 2):
            b.plate(-0.4, 0.36, 0, 0.7, 0.5, GREY.k(1.2), gap=BLACK); b.plate(0.4, 0.36, 0, 0.7, 0.5, GREY.k(1.2), gap=BLACK)
            b.mark('vent', 0.4, 0.36, 0.009, 0.4)
        with b.at(s * w / 2, 0, 0, ry=s * PI / 2):
            b.box(0, 1.1, 0.004, 1.4, 0.012, 0.008, GREY); b.mark('warning', -0.45, 1.3, 0.004, 0.22)
        b.box(0, 0.66, s * (d / 2 - 0.1), 0.72, 0.04, 0.04, DARK)
dk = L['desk']
with b.at(dk['x'], 0, dk['z']):
    w, d, h = dk['sx'], dk['sz'], dk['h']
    b.blk(0, 0, 0.05, w - 0.1, 0.1, d - 0.2, GAP)
    b.blk(0, 0.1, d / 2 - 0.1, w, h - 0.1, 0.2, GR, bev=0.01)
    for s in (-1, 1): b.blk(s * (w / 2 - 0.08), 0.1, 0, 0.16, h - 0.1, d, GR, bev=0.01)
    b.blk(0, h, d / 2 - 0.12, w + 0.06, 0.05, 0.36, MB, bev=0.01, skip='')
    b.blk(0, 0.72, -0.1, w - 0.3, 0.04, d - 0.3, GREY, skip='')
    sign(1, 1.4, 0.35, 0, 0.7, d / 2 + 0.003)
    for k, x in enumerate((-0.5, 0.3)):
        with b.at(x, 0.76, -0.05, ry=PI + (0.2 if k else -0.15)):
            b.box(0, 0.02, 0, 0.24, 0.04, 0.22, GREY, bev=0.01); b.box(0, 0.22, 0.05, 0.42, 0.36, 0.14, LGREY, bev=0.02); b.box(0, 0.22, -0.1, 0.3, 0.26, 0.2, LGREY, bev=0.04)
            scr(k, 0.34, 0.27, 0, 0.23, 0.122)
    b.box(-0.1, 0.775, -0.32, 0.44, 0.025, 0.15, GREY, bev=0.005)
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
# turnstile pedestals and glass balustrade
for x, w in ((-1.25, 0.8), (1.15, 0.65)):
    b.blk(x, 0, GZ, w, 1.0, 0.5, STEEL, bev=0.03); b.blk(x, 1.0, GZ, w + 0.02, 0.04, 0.52, BLACK, bev=0.01)
    b.blk(x, 0, GZ, w + 0.02, 0.08, 0.52, DARK)
    b.box(x, 1.045, GZ + 0.12, 0.16, 0.012, 0.16, GREY); b.box(x, 1.052, GZ + 0.12, 0.1, 0.004, 0.02, P('#40c080', 'glow'))
    for s in (-1, 1): b.box(x, 0.55, GZ + s * 0.252, w - 0.16, 0.01, 0.006, DARK)
for xa, xb in ((-X, -3.0), (3.7, X)):
    b.mm(xa, 0, GZ - 0.1, xb, 0.12, GZ + 0.1, STEEL, bev=0.01)
    b.quad((xa, 0.12, GZ), (xb, 0.12, GZ), (xb, 1.05, GZ), (xa, 1.05, GZ), GLASS)
    b.rod((xa, 1.08, GZ), (xb, 1.08, GZ), 0.03, STEEL, 10)
    n = round((xb - xa) / 1.4)
    for i in range(n + 1):
        b.blk(xa + (xb - xa) * i / n, 0, GZ, 0.05, 1.08, 0.05, STEEL)
        if i < n:
            for yy in (0.35, 0.85): b.box(xa + (xb - xa) * i / n + 0.04, yy, GZ, 0.05, 0.05, 0.03, STEEL)

b.part('detector', solo=1)
dw, dh = L['detector']['w'], L['detector']['h']
for s in (-1, 1):
    b.blk(s * (dw / 2 + 0.08), 0, 0, 0.14, dh, 0.62, GREY, bev=0.02)
    b.box(s * (dw / 2 + 0.005), 1.2, 0, 0.02, 2.0, 0.46, P('#4a504e'), bev=0.005)
    b.blk(s * (dw / 2 + 0.08), 0, 0, 0.2, 0.05, 0.7, DARK, bev=0.01)
    for yy in (0.6, 1.8): b.box(s * (dw / 2 + 0.152), yy, 0, 0.006, 0.012, 0.56, DARK)
b.blk(0, dh - 0.05, 0, dw + 0.32, 0.3, 0.66, P('#2a2e30'), bev=0.02, skip='')
for s in (-1, 1): b.box(0, dh + 0.1, s * 0.331, 0.9, 0.12, 0.01, BLACK)
b.part('static')

# ------------------------------------------------------------------ lift bank
bx, bz0, bh = BK['x'], BK['z0'], BK['h']
def liftfront(open_=False):
    """Lift entrance in local space facing +Z, wall plane at z=0, recess behind."""
    for s in (-1, 1):
        b.mm(s * 0.8, 0, -0.35, s * 1.0, 2.7, 0.0, STEEL, bev=0.01)
        b.mm(s * 1.0, 0, -0.35, s * 1.05, 2.75, 0.02, GRD)
    b.mm(-1.0, 2.5, -0.35, 1.0, 2.7, 0.0, STEEL, bev=0.01); b.mm(-1.05, 2.7, -0.35, 1.05, 2.75, 0.02, GRD)
    b.box(0, 3.05, 0.02, 0.7, 0.22, 0.04, BLACK, bev=0.01)
    for k in range(5): b.box(-0.24 + k * 0.12, 3.05, 0.042, 0.07, 0.1, 0.005, P('#ff9a40' if k == 2 else '#3a2a20', 'glow' if k == 2 else 'satin'))
    if not open_:
        for s in (-1, 1): b.mm(s * 0.004, 0, -0.3, s * 0.8, 2.5, -0.26, STEEL, bev=0.004)
        b.mm(-0.8, 0, -0.36, 0.8, 0.01, 0, STEEL)
        b.fmark('scuff', 0, 0.006, 0.5, 1.4, 1.0, 0.2, SOFT)
for s in (-1, 1):
    a, c = ((-bx, Z0), (-bx, bz0)) if s < 0 else ((bx, bz0), (bx, Z0))
    U = (lambda z: Z0 - z) if s < 0 else (lambda z: z - bz0)
    clad(a, c, 0, bh, GR, w=1.1, h=1.4, holes=[(U(z) - 1.05, U(z) + 1.05, 0, 2.75) for z in BK['lifts']])
    for i, z in enumerate(BK['lifts']):
        with b.at(s * bx, 0, z, ry=-s * PI / 2):
            liftfront()
            b.box(1.5, 1.2, 0.01, 0.14, 0.4, 0.02, BLACK, bev=0.005)
            for k, y in enumerate((1.3, 1.1)): b.box(1.5, y, 0.022, 0.05, 0.05, 0.006, P('#60d0ff' if k else '#ff7040', 'glow'))
            sign(8 + i, 0.6, 0.15, -1.6, 1.7, 0.005)
    # projecting fins between lifts
    for z in (bz0 + 1.2, -30.75, Z0 - 1.0): b.blk(s * (bx - 0.06), 0, z, 0.14, bh, 0.5, GRD, bev=0.01)
clad((-bx, bz0), (bx, bz0), 0, bh, GR, w=1.25, h=1.4, holes=[(bx - 1.05, bx + 1.05, 0, 2.75)])
with b.at(0, 0, bz0):
    liftfront(True)
    b.box(1.3, 1.2, 0.01, 0.14, 0.4, 0.02, BLACK, bev=0.005); b.box(1.3, 1.12, 0.022, 0.05, 0.05, 0.006, P('#60d0ff', 'glow'))
    b.box(1.3, 1.2, 0.021, 0.1, 0.03, 0.002, LGREY)
# bank ceiling: dark with a lit central slot
b.floor(-bx, bz0, bx, Z0, bh, P('#1e2424', 'matte'), down=True)
for s in (-1, 1): b.mm(s * 1.2, bh - 0.3, bz0, s * bx, bh, Z0, GRD.k(0.7), skip='Y')
for z in range(int(bz0) + 1, int(Z0), 2): b.mm(-0.9, bh - 0.03, z, 0.9, bh, z + 0.25, GLOW)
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
for (x, z, a) in ((0.3, 11.2, 0.3), (-0.4, 8.9, 1.9), (0.8, 20.5, 2.4), (-1.5, 15, 0.9)): b.fmark('scuff', x, 0.006, z, 1.6, 1.6, a, SOFT)
b.part('static')
for z in L['pillarZ']:
    for s in (-1, 1):
        x = s * PX
        b.blk(x, 0, z, PS - 0.36, H - 0.7, PS - 0.36, CORE, bev=0.03)
        # exposed rebar
        b.part('rebar', detail=2, noshadow=1)
        for i in range(4):
            with b.at(x, 0, z, ry=i * PI / 2):
                for k in (-0.3, 0, 0.3): b.rod((k, 0.3, PS / 2 - 0.16), (k, 3.2, PS / 2 - 0.16), 0.012, P('#4a3020', 'rough'), 5, False)
                for y in (0.8, 1.4, 2.0, 2.6): b.rod((-0.45, y, PS / 2 - 0.15), (0.45, y, PS / 2 - 0.15), 0.01, P('#4a3020', 'rough'), 5, False)
        b.part('static')
        b.blk(x, 3.3, z, PS, H - 0.7 - 3.3, PS, GR, bev=0.01, skip='Y')


LOD = 1.0
b.micro = 0


def chunk(u0, u1, v0, v1, bites, depth=0.16, seed=0):
    """A cladding slab in local XY (front at z=0) with ragged bites. bites: [(cx, cy, r)]."""
    from mathutils.geometry import delaunay_2d_cdt
    rr = random.Random(seed)
    ph = [(rr.uniform(0, 6), rr.uniform(0, 6), rr.randint(3, 6)) for _ in bites]
    def field(x, y):
        f = 9
        for (cx, cy, rad), (p1, p2, k) in zip(bites, ph):
            a = math.atan2(y - cy, x - cx)
            f = min(f, math.hypot(x - cx, y - cy) - rad * (1 + 0.22 * math.sin(a * k + p1) + 0.12 * math.sin(a * 11 + p2)))
        return f
    pts = []
    def edge(ax, ay, bx, by):
        n = max(1, int(math.hypot(bx - ax, by - ay) / (0.05 * LOD)))
        for i in range(n): pts.append(Vector((ax + (bx - ax) * i / n, ay + (by - ay) * i / n)))
    edge(u0, v0, u1, v0); edge(u1, v0, u1, v1); edge(u1, v1, u0, v1); edge(u0, v1, u0, v0)
    nb = len(pts)
    for (cx, cy, rad), (p1, p2, k) in zip(bites, ph):
        n = max(6, int((10 + rad * 50) / LOD))
        for i in range(n):
            a = 2 * PI * i / n; q = rad * (1 + 0.22 * math.sin(a * k + p1) + 0.12 * math.sin(a * 11 + p2)) * rr.uniform(0.93, 1.07)
            x, y = cx + math.cos(a) * q, cy + math.sin(a) * q
            if u0 + 0.01 < x < u1 - 0.01 and v0 + 0.01 < y < v1 - 0.01: pts.append(Vector((x, y)))
    vs, _, fs, *_ = delaunay_2d_cdt(pts, [], [list(range(nb))], 1, 1e-4)
    keep = []
    for f in fs:
        cx = sum(vs[i].x for i in f) / 3; cy = sum(vs[i].y for i in f) / 3
        if field(cx, cy) > 0: keep.append(tuple(f))
    if not keep: return
    E = {}
    for f in keep:
        for i in range(3): E[(f[i], f[(i + 1) % 3])] = 1
    b.emit([(v.x, v.y, 0) for v in vs], keep, GR.k(rr.uniform(0.92, 1.04)))
    sv, sf = [], []; back = {}
    def bk(i):
        if i not in back: back[i] = (vs[i].x + rr.uniform(-0.02, 0.02), vs[i].y + rr.uniform(-0.02, 0.02), -depth)
        return back[i]
    for (i, j) in E:
        if (j, i) in E: continue
        o = len(sv); p, q = vs[i], vs[j]
        sv += [(p.x, p.y, 0), bk(i), bk(j), (q.x, q.y, 0)]; sf.append((o, o + 1, o + 2, o + 3))
    b.emit(sv, sf, RUB)


def pillar_skin(stage, seed):
    rr = random.Random(seed); h = PS / 2; rows = [(0, 0.6), (0.6, 1.95), (1.95, 3.3)]
    for f in range(4):
        allb = []
        br = random.Random(seed * 10 + f)
        for i in range(9):
            # bites favour the corners, where fire chips the arrises
            cx = br.choice([-h, h, -h, h, br.uniform(-h, h)]); cy = br.uniform(0.7, 2.8); rad = br.uniform(0.16, 0.34)
            if stage == 1 and i < 4: allb.append((cx, cy, rad * 0.8))
            if stage == 2: allb.append((cx, cy, rad * 1.6))
        with b.at(ry=f * PI / 2):
            with b.at(0, 0, h):
                for ri, (v0, v1) in enumerate(rows):
                    for ci in range(2):
                        u0, u1 = -h + ci * h, -h + (ci + 1) * h
                        bites = [bt for bt in allb if u0 - bt[2] * 1.3 < bt[0] < u1 + bt[2] * 1.3 and v0 - bt[2] * 1.3 < bt[1] < v1 + bt[2] * 1.3]
                        b.jit()
                        if bites: chunk(u0 + 0.004, u1 - 0.004, v0 + 0.004, v1 - 0.004, bites, seed=rr.random())
                        else: b.mm(u0 + 0.004, v0 + 0.004, -0.16, u1 - 0.004, v1 - 0.004, 0, GR.k(rr.uniform(0.92, 1.04)), bev=0.008 if LOD == 1 else 0, skip='z')
    b.uvoff = (0, 0)

for k in range(3):
    b.part(f'skin{k}', solo=1, noao=1); pillar_skin(k, 5)
LOD = 2.6
for k in range(3):
    b.part(f'skin{k}lo', solo=1, noao=1); pillar_skin(k, 5)
LOD = 1.0

# rubble skirts
for k, lo in ((0, 0), (1, 0), (0, 1), (1, 1)):
    b.part(f'rubble{k}' + ('lo' if lo else ''), solo=1, noao=1, noshadow=1)
    for i in range((70 if k else 30) // (3 if lo else 1)):
        a = R.uniform(0, 2 * PI); d = PS / 2 + 0.05 + abs(R.gauss(0, 0.5 if k else 0.3))
        ca, sa = math.cos(a), math.sin(a); m = max(abs(ca), abs(sa))
        s = R.uniform(0.02, 0.09) * (1.3 if d < 1 else 0.8)
        b.rock(ca / m * d * 0.95 + ca * 0.1, s * 0.3, sa / m * d * 0.95 + sa * 0.1, s * (1.3 if lo else 1), RUB if lo or R.random() < 0.6 else GR)

# wall panel skins (3 x 2.4, facing +Z)
for k, lo in ((0, 0), (1, 0), (2, 0), (0, 1), (1, 1), (2, 1)):
    LOD = 2.6 if lo else 1.0
    b.part(f'panel{k}' + ('lo' if lo else ''), solo=1, noao=1, noshadow=1); rr = random.Random(9)
    for i in range(3):
        for j in range(2):
            u0, v0 = -1.5 + i, j * 1.2
            bites = [(rr.uniform(u0, u0 + 1), rr.uniform(v0, v0 + 1.2), rr.uniform(0.12, 0.25) * k) for _ in range(k * 2)] if k else []
            b.jit()
            if bites: chunk(u0 + 0.005, u0 + 0.995, v0 + 0.005, v0 + 1.195, bites, 0.06, rr.random())
            else: b.mm(u0 + 0.005, v0 + 0.005, -0.06, u0 + 0.995, v0 + 1.195, 0, GR, bev=0 if lo else 0.008, skip='z')
    b.uvoff = (0, 0)
    if k: b.quad((-1.5, 0, -0.055), (1.5, 0, -0.055), (1.5, 2.4, -0.055), (-1.5, 2.4, -0.055), RUB.k(0.7))

# ------------------------------------------------------------------ duffel
def duffel(open_):
    F = T('fabric', 0.4, '#26282a')
    rings = []
    for i in range(9):
        t = i / 8; z = -0.36 + t * 0.72; k = 0.55 + 0.45 * math.sin(PI * min(1, max(0, t))) ** 0.4
        ring = []
        for j in range(14):
            a = 2 * PI * j / 14; x = math.cos(a) * 0.19 * k; y = 0.16 + math.sin(a) * 0.17 * k
            if open_: x *= 1.25; y = min(y, 0.2 + 0.03 * math.sin(j * 2.0)) * 0.9
            ring.append((x, max(0.0, y), z))
        rings.append(ring)
    b.loft(rings, F, cap0=True, cap1=True)
    for z in (-0.15, 0.15):
        if not open_: b.tube([(-0.19, 0.15, z), (-0.12, 0.36, z * 0.6), (0, 0.42, z * 0.3)], 0.012, BLACK, 5); b.tube([(0.19, 0.15, z), (0.12, 0.36, z * 0.6), (0, 0.42, z * 0.3)], 0.012, BLACK, 5)
    if open_:
        for i in range(5):
            with b.at(R.uniform(-0.1, 0.1), 0.2, -0.2 + i * 0.1, ry=R.uniform(0, 3)): b.box(0, 0, 0, 0.04, 0.05, 0.3, DARK, bev=0.005); b.box(0, 0, -0.05, 0.03, 0.1, 0.04, BLACK)
    else: b.box(0, 0.33, 0, 0.02, 0.01, 0.5, STEEL)
b.part('bag', solo=1); duffel(False)
b.part('bagopen', solo=1); duffel(True)

b.finish(ao=dict(dist=2.5, rays=16, k=0.6))
