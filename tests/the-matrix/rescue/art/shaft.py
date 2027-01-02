"""gov-shaft: one storey of hoistway (instanced by the view), the lift car, counterweight, charge and rigging."""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *

Lo = layout(); S = Lo['SHAFT']; C = S['car']
b = B('shaft', micro=0.006, least=0.014); R = random.Random(21)
SOFT = T('marks', 1, '#707878', tag='soft', ao=False, noocc=1, opacity=0.7)
X, Z0, Z1, STEP = S['x'], S['z0'], S['z1'], S['lightStep']
CX, CZ = S['cable']; WX, WZ = S['weight']; HX, HZ, HS = S['hatch']; DW = S['door']

CON = T('shaft', 2.0, '#d8e0dc'); RAIL = P('#3a4044', 'rough'); STEEL = P('#8c9496', 'metal'); DARK = P('#24282b', 'rough')
BLACK = P('#121414', 'satin'); CHROME = P('#c8cecc', 'chrome'); TUBE = P('#e8f6ff', 'glow2'); YEL = P('#6e6028', 'satin'); RED = P('#8a1c14', 'satin')
BRUSH = T('brushed', 1.0, '#a8b0b0'); ALU = P('#b4b8b8', 'metal'); PAINT = T('grime', 1.5, '#5a6264')

# ------------------------------------------------------------------ hoistway module (y 0..4)
# Strip lights: (x, z, nx, nz) with the tube running y 1.3..2.5.
LAMPS = []
for s in (-1, 1):
    for z in (-1.25, 0.85): LAMPS.append((s * X, z, -s, 0))
for x in (-1.3, 1.3): LAMPS.append((x, Z0, 0, 1))
for x in (-1.25, 1.25): LAMPS.append((x, Z1, 0, -1))
LY0, LY1 = 1.1, 2.7


def vrun(prof, x, z, m, ry=0, seg=8, y0=0, y1=STEP):
    """Vertical extrusion of a 2D profile [(u, out)] in a wall frame where +out points into the shaft."""
    c, s_ = math.cos(ry), math.sin(ry)
    pts = [(x + u * c + o * s_, z - u * s_ + o * c) for u, o in prof]
    area = sum(pts[i][0] * pts[(i + 1) % len(pts)][1] - pts[(i + 1) % len(pts)][0] * pts[i][1] for i in range(len(pts)))
    if area > 0: pts.reverse()
    b.loft([[(px, y0 + (y1 - y0) * k / seg, pz) for px, pz in pts] for k in range(seg + 1)], m, smooth=0)


def vpipe(x, z, r, m, seg=8, n=6):
    b.loft([[(x + r * math.cos(2 * PI * i / n), STEP * k / seg, z - r * math.sin(2 * PI * i / n)) for i in range(n)] for k in range(seg + 1)], m, smooth=80)


def module(detail):
    seg = 6 if detail else 1
    cell = 0.5 if detail else None
    b.wall((-X, Z1), (-X, Z0), 0, STEP, CON, cell); b.wall((X, Z0), (X, Z1), 0, STEP, CON, cell)
    b.wall((-X, Z0), (X, Z0), 0, STEP, CON, cell); b.wall((X, Z1), (-X, Z1), 0, STEP, CON, cell)
    trail = [(-0.07, 0.08), (0.07, 0.08), (0.07, 0.095), (0.012, 0.11), (0.01, 0.2), (-0.01, 0.2), (-0.012, 0.11), (-0.07, 0.095)]
    for s in (-1, 1):
        ry = -s * PI / 2
        vrun(trail, s * X, CZ, RAIL, ry, seg)
        # conduit bundles
        for k in range(5 if detail else 2):
            vpipe(s * (X - 0.05), -0.62 - k * 0.045 if detail else -0.7 - k * 0.1, 0.016 if detail else 0.04, DARK, seg, 5)
        for k in range(3 if detail else 1): vpipe(s * (X - 0.05), 0.3 + k * 0.05, 0.018 if detail else 0.05, DARK, seg, 5)
        vrun([(-0.08, 0), (0.08, 0), (0.08, 0.08), (-0.08, 0.08)], s * X, -1.85, PAINT, ry, seg)
        if detail:
            for y in (0.6, 2.9):
                with b.at(s * X, y, CZ, ry=ry):
                    b.box(0, 0, 0.04, 0.5, 0.12, 0.08, RAIL, skip='z'); b.box(0, -0.07, 0.1, 0.36, 0.02, 0.2, RAIL)
                    for u in (-0.1, 0.1): b.box(u, 0, 0.1, 0.05, 0.06, 0.04, STEEL)
                    for u in (-0.2, 0.2): b.box(u, 0, 0.09, 0.03, 0.03, 0.02, STEEL)
                b.box(s * (X - 0.04), y + 0.3, -0.71, 0.08, 0.04, 0.3, STEEL); b.box(s * (X - 0.04), y + 0.3, 0.35, 0.08, 0.04, 0.2, STEEL)
            b.box(s * (X - 0.07), 3.4, -1.85, 0.14, 0.3, 0.26, PAINT, bev=0.01)
            b.wmark('warning', s * (X - 0.14), 3.4, -1.85, ry, 0.18, m=SOFT)
            for y in (0.6, 2.9): b.wmark('rust', s * X, y - 0.4, CZ + 0.12, ry, 0.5, 0.7, SOFT)
            b.wmark('leak', s * X, 3.3 if s > 0 else 1.0, 1.2 if s > 0 else -1.55, ry, 0.6, 1.2, SOFT)
            # fishplate joining rail lengths
            b.box(s * (X - 0.085), 1.8, CZ, 0.02, 0.4, 0.16, DARK)
    # counterweight rails on the back wall
    for s in (-1, 1):
        vrun([(-0.05, 0), (0.05, 0), (0.05, 0.2), (0.01, 0.22), (0.01, 0.3), (-0.01, 0.3), (-0.01, 0.22), (-0.05, 0.2)], s * 0.98, Z0, RAIL, 0, seg)
        if detail:
            for y in (0.6, 2.9): b.box(s * 0.98, y, Z0 + 0.05, 0.3, 0.12, 0.1, RAIL, skip='z')
    # ladder behind the counterweight
    if detail:
        for u in (-0.22, 0.22): b.box(u, STEP / 2, Z0 + 0.06, 0.04, STEP, 0.04, RAIL, skip='yY')
        for k in range(12): b.box(0, 0.15 + k / 3, Z0 + 0.06, 0.44, 0.025, 0.025, RAIL, skip='xX')
        b.wmark('vent', 0.62, 3.4, Z0, 0, 0.5, m=SOFT); b.wmark('leak', -0.6, 1.8, Z0, 0, 0.7, 1.6, SOFT)
        for s in (-1, 1): b.wmark('rust', s * 0.98, 2.4, Z0, 0, 0.4, 0.8, SOFT)
    # landing entrance on the front wall
    with b.at(0, 0, Z1, ry=PI):
        b.mm(-0.95, -0.12, 0, 0.95, 0.0, 0.14, STEEL, skip='z')
        for s in (-1, 1):
            b.mm(min(s * 0.005, s * DW), 0, 0.0, max(s * 0.005, s * DW), 2.3, 0.04, PAINT.k(1.3), skip='z')
            b.mm(min(s * DW, s * (DW + 0.1)), 0, 0, max(s * DW, s * (DW + 0.1)), 2.4, 0.08, RAIL, skip='z')
            if detail:
                for y in (0.5, 1.2, 1.9): b.box(s * DW / 2, y, 0.05, DW - 0.06, 0.05, 0.02, PAINT)
                b.box(s * 0.3, 2.42, 0.08, 0.3, 0.16, 0.03, STEEL); b.box(s * 0.08, 2.0, 0.07, 0.06, 0.14, 0.05, YEL)
        b.mm(-1.3, 2.5, 0, 1.3, 2.62, 0.1, RAIL, skip='z')
        if detail:
            b.box(0.95, 3.2, 0.06, 0.3, 0.4, 0.12, PAINT, bev=0.01, skip='z')
            b.box(0, 3.1, 0.005, 0.6, 0.4, 0.01, P('#b8b8a8', 'matte'), skip='z')
            b.mark('warning', 0.95, 3.2, 0.124, 0.2, m=SOFT)
            b.mark('hazard', 0, 2.56, 0.104, 1.2, 0.3, SOFT)
            for s in (-1, 1):
                for u in (-0.08, 0.08):
                    with b.at(s * 0.3 + u, 2.5, 0.1, rx=PI / 2): b.cyl(0, 0, 0, 0.035, 0.02, DARK, 10)   # hanger rollers
    vpipe(-0.95, Z1 - 0.05, 0.03, DARK, seg)
    # continuous vertical members that converge toward the vanishing point
    for sx in (-1, 1):
        for z, d in ((Z0, 1), (Z1, -1)):
            vrun([(-0.1, -0.1), (0.1, -0.1), (0.1, 0.1), (-0.1, 0.1)], sx * (X - 0.06), z + d * 0.06, RAIL, 0, seg)
        for z in (-0.95, 0.55):
            vrun([(-0.03, 0), (0.03, 0), (0.03, 0.07), (-0.03, 0.07)], sx * X, z, STEEL.k(0.6), -sx * PI / 2, seg)
        vrun([(-0.04, 0), (0.04, 0), (0.04, 0.08), (-0.04, 0.08)], sx * 1.05, Z1, RAIL, PI, seg)
    for (x, z, nx, nz) in LAMPS:
        with b.at(x, 0, z, ry=math.atan2(nx, nz)):
            b.mm(-0.1, LY0 - 0.06, 0, 0.1, LY1 + 0.06, 0.04, P('#9aa0a0', 'satin'), skip='z')
            for u in (-0.045, 0.045): b.mm(u - 0.025, LY0, 0.04, u + 0.025, LY1, 0.08, TUBE, skip='z')
            if detail:
                for y in (LY0 - 0.03, LY1 + 0.03): b.box(0, y, 0.06, 0.2, 0.06, 0.06, DARK, skip='z')


def lampshade(v, n):
    acc = 0.0
    for (x, z, nx, nz) in LAMPS:
        lx, lz = x + nx * 0.12, z + nz * 0.12
        for off in (-STEP, 0, STEP):
            ly = min(max(v[1], LY0 + off), LY1 + off)
            dx, dy, dz = lx - v[0], ly - v[1], lz - v[2]; d2 = dx * dx + dy * dy + dz * dz
            if d2 > 16: continue
            d = math.sqrt(d2) + 1e-4; lam = max(0.0, (dx * n[0] + dy * n[1] + dz * n[2]) / d)
            acc += (0.35 + 0.65 * lam) / (1 + d2 * 3.5)
    k = min(1.0, 0.08 + acc * 1.15)
    return (k * 0.92, k, k * 0.98)


b.part('storey', solo=1, noshadow=1); module(True); b.shade('storey', lampshade)
b.part('storeyfar', solo=1, noao=1, noshadow=1, nopom=1)
with b.sharp(): module(False)
b.shade('storeyfar', lambda v, n: 0.4)

# machine deck at the top and buffers in the pit
b.part('head', solo=1, noshadow=1)
b.floor(-X, Z0, X, Z1, 0, CON.k(0.7), cell=0.8, down=True)
for s in (-1, 1): b.ibeam((s * 0.25, -0.2, Z0), (s * 0.25, -0.2, Z1), 0.2, 0.4, RAIL)
mid = (CZ + WZ) / 2; rr = (CZ - WZ) / 2
with b.at(0, -0.5, mid, rz=PI / 2):
    b.cyl(0, -0.12, 0, rr, 0.24, RAIL, 32); b.cyl(0, -0.2, 0, 0.12, 0.4, STEEL, 12)
    for k in range(5): b.cyl(0, -0.1 + k * 0.05, 0, rr + 0.01, 0.02, BLACK, 32, caps=False)
b.box(0, -0.03, 0.9, 1.2, 0.06, 0.12, TUBE)
b.part('pit', solo=1, noshadow=1)
b.floor(-X, Z0, X, Z1, 0, CON.k(0.6), cell=0.8)
for s in (-1, 1):
    b.cyl(s * 0.7, 0, CZ, 0.12, 0.8, YEL, 12); b.cyl(s * 0.7, 0.8, CZ, 0.16, 0.05, BLACK, 12)
b.blk(0, 0, WZ, 1.2, 0.6, 0.3, CON)

# ------------------------------------------------------------------ lift car
b.part('car', solo=1)
cx, cz0, cz1, ch, cr = C['x'], C['z0'], C['z1'], C['h'], C['roof']
WALLC = T('panel', 1.5, '#6a807c', tag='car', rough=0.4, ao=False); TRIM = P('#161a1a', 'satin'); LIGHT = P('#cfe6e0', 'glow')


def carwall(a, c):
    Ln = math.dist(a, c); ang = math.atan2(-(c[1] - a[1]), c[0] - a[0])
    with b.at(a[0], 0, a[1], ry=ang):
        b.quad((0, 0, -0.03), (Ln, 0, -0.03), (Ln, ch, -0.03), (0, ch, -0.03), TRIM)
        n = 3; w = Ln / n
        for i in range(n):
            b.jit(); b.mm(i * w + 0.04, 0.14, -0.03, (i + 1) * w - 0.04, ch - 0.1, 0, WALLC, bev=0.008, skip='z')
        b.uvoff = (0, 0)
        b.mm(0, 0, -0.03, Ln, 0.12, 0.005, BRUSH, bev=0.004, skip='zy')
        b.mm(0, ch - 0.08, -0.03, Ln, ch, 0.01, BRUSH, skip='zY')
        b.rod((0.15, 0.92, 0.06), (Ln - 0.15, 0.92, 0.06), 0.018, BRUSH, 10)
        for u in (0.25, Ln / 2, Ln - 0.25):
            b.rod((u, 0.92, 0), (u, 0.92, 0.06), 0.01, STEEL, 6)
            with b.at(u, 0.92, 0, rx=PI / 2): b.cyl(0, 0, 0, 0.03, 0.008, STEEL, 12)
        for i in range(n):
            if (i + int(Ln * 10)) % 2: b.mark('scuff', (i + 0.5) * w, 0.4, 0.003, w * 0.8, 0.45, SOFT)


carwall((-cx, cz1), (-cx, cz0)); carwall((-cx, cz0), (cx, cz0)); carwall((cx, cz0), (cx, cz1))
b.floor(-cx, cz0, cx, cz1, 0, T('granite', 1.2, '#909894', tag='car', roughK=1.6), cell=0.4)
# front: returns, doors, transom
with b.at(0, 0, cz1, ry=PI):   # local +x is world -x
    for s in (-1, 1):
        b.mm(min(s * DW, s * cx), 0, -0.05, max(s * DW, s * cx), ch, 0, BRUSH.k(0.8), skip='z')
        b.mm(min(s * 0.003, s * DW), 0, -0.08, max(s * 0.003, s * DW), 2.25, -0.05, BRUSH, bev=0.004, skip='z')
    b.mm(-DW, 2.25, -0.08, DW, ch, 0, BRUSH.k(0.8), skip='z')
    b.mm(-DW, 0, -0.1, DW, 0.008, 0.03, STEEL)
    b.box(0, 2.37, 0.005, 0.5, 0.12, 0.01, BLACK)
    # operating panel at world x = 0.95
    px = -0.95
    b.box(px, 1.25, 0.008, 0.3, 0.8, 0.016, BRUSH.k(1.2), bev=0.005)
    b.box(px, 1.3, 0.017, 0.2, 0.24, 0.006, BLACK)
    for i in range(3):
        for j in range(4):
            b.box(px - 0.07 + i * 0.07, 0.93 + j * 0.055, 0.02, 0.045, 0.035, 0.01, P('#1c6a74', 'glow') if (i + j) % 4 else P('#40d0e0', 'glow'))
    b.box(px, 1.52, 0.02, 0.2, 0.1, 0.006, BLACK)
    for k in range(6): b.box(px, 1.485 + k * 0.014, 0.024, 0.18, 0.006, 0.004, STEEL)
    b.box(0.95, 1.4, 0.004, 0.16, 0.22, 0.008, P('#6a6e68', 'matte'))
    b.mark('paper', 0.95, 1.4, 0.011, 0.27, 0.27, SOFT)
    for i in (-1, 1):
        for j in (-1, 1): b.bolt(px + i * 0.13, 1.25 + j * 0.38, 0.016, 0.007, STEEL)
    b.mark('vent', 0.95, 0.35, 0.003, 0.4, m=SOFT)
    for k in (-0.04, -0.07): b.box(0, 0.009, k, DW * 2, 0.002, 0.008, BLACK)   # sill grooves

# ceiling with the hatch opening
hx0, hx1, hz0, hz1 = HX - HS / 2, HX + HS / 2, HZ - HS / 2, HZ + HS / 2
def around(x0, z0, x1, z1, y, m, down):
    for r in ((x0, z0, x1, hz0), (x0, hz1, x1, z1), (x0, hz0, hx0, hz1), (hx1, hz0, x1, hz1)): b.floor(*r, y, m, cell=0.5, down=down)
around(-cx, cz0, cx, cz1, ch, T('brushed', 1, '#70787a'), True)
for (a, c) in (((hx0, hz0), (hx1, hz0)), ((hx1, hz0), (hx1, hz1)), ((hx1, hz1), (hx0, hz1)), ((hx0, hz1), (hx0, hz0))): b.wall(a, c, ch - 0.04, cr, DARK)
# ceiling frame bars and light panels
for x in (-1.15, -0.45, 0.25, 1.0):
    if hx0 - 0.03 < x < hx1 + 0.03: continue
    b.mm(x - 0.025, ch - 0.05, cz0, x + 0.025, ch, cz1, STEEL, skip='Y')
for z in (hz0 - 0.03, hz1 + 0.03, 0.4, 1.15): b.mm(-cx, ch - 0.045, z - 0.025, cx, ch, z + 0.025, STEEL, skip='Y')
for (x0, x1, z0, z1) in ((-1.1, -0.5, 0.45, 1.1), (-0.4, 0.2, 0.45, 1.1), (0.3, 0.95, 0.45, 1.1), (-1.1, -0.5, hz0, hz1), (-0.4, 0.2, hz0, hz1), (-1.1, -0.5, -0.28, 0.35), (-0.4, 0.2, -0.28, 0.35), (0.3, 0.95, -0.28, 0.35)):
    b.mm(x0, ch - 0.02, z0, x1, ch, z1, T('brushed', 1, '#909a9a'), bev=0.006, skip='Y')
for x in (-0.8, -0.1, 0.62): b.floor(x - 0.05, 0.5, x + 0.05, 1.05, ch - 0.022, P('#7a8c88', 'glow'), down=True)
for x in (-0.8, -0.1): b.floor(x - 0.05, hz0 + 0.05, x + 0.05, hz1 - 0.05, ch - 0.022, P('#7a8c88', 'glow'), down=True)

# exterior shell
o = 0.08
for (a, c) in (((-cx - o, cz1 + o), (cx + o, cz1 + o)), ((cx + o, cz1 + o), (cx + o, cz0 - o)), ((cx + o, cz0 - o), (-cx - o, cz0 - o)), ((-cx - o, cz0 - o), (-cx - o, cz1 + o))):
    b.wall(a, c, -0.3, cr, PAINT, 0.6)
    ang = math.atan2(-(c[1] - a[1]), c[0] - a[0]); Ln = math.dist(a, c)
    with b.at(a[0], 0, a[1], ry=ang):
        for k in range(6): b.box(Ln * (k + 0.5) / 6, 1.3, 0.02, 0.06, 2.9, 0.04, PAINT.k(0.8), skip='z')
        for y in (0.6, 1.8): b.box(Ln / 2, y, 0.015, Ln, 0.08, 0.03, PAINT.k(0.8), skip='z')
around(-cx - o, cz0 - o, cx + o, cz1 + o, cr, T('tread', 1.0, '#b0b4b4'), False)
b.floor(-cx - o, cz0 - o, cx + o, cz1 + o, -0.3, DARK, down=True)
with b.sharp():   # joints between the tread plates
    for x in (-0.45, 0.45): b.floor(x - 0.006, cz0 - o, x + 0.006, hz0 - 0.05 if x > 0 else cz1 + o, cr + 0.002, DARK)
    b.floor(-cx - o, 0.5, cx + o, 0.512, cr + 0.002, DARK)
b.fmark('damp', -0.7, cr + 0.004, 0.2, 0.9, 0.9, 1.0, SOFT); b.fmark('scuff', 0.5, cr + 0.004, 0.7, 0.8, 0.8, 0.3, SOFT)
# sling: stiles and crosshead
for s in (-1, 1):
    b.box(s * (cx + 0.11), 1.4, CZ, 0.08, 3.9, 0.24, RAIL, bev=0.01)
    for y in (-0.45, cr + 0.45):
        b.box(s * (cx + 0.17), y, CZ, 0.12, 0.22, 0.2, YEL, bev=0.01)
        for d in (-1, 1):
            with b.at(s * (cx + 0.2), y, CZ + d * 0.07, rz=PI / 2): b.cyl(0, -0.02, 0, 0.07, 0.04, BLACK, 12)
    b.ibeam((s * 0.6, -0.42, cz0), (s * 0.6, -0.42, cz1), 0.14, 0.22, RAIL)
b.ibeam((-cx - 0.1, -0.45, CZ), (cx + 0.1, -0.45, CZ), 0.24, 0.26, RAIL)
# crosshead kept low so walkers step over it; hitch plate at the centre
for d in (-0.09, 0.09): b.box(0, cr + 0.07, CZ + d, 2 * cx + 0.3, 0.14, 0.06, RAIL, bev=0.008)
b.box(CX, cr + 0.16, CZ, 0.4, 0.04, 0.3, STEEL, bev=0.008)
for i in range(5):
    x = CX - 0.12 + i * 0.06
    b.cyl(x, cr + 0.18, CZ, 0.012, 0.16, STEEL, 6); b.cyl(x, cr + 0.2, CZ, 0.024, 0.08, YEL, 8); b.cyl(x, cr + 0.32, CZ, 0.02, 0.1, DARK, 6, r2=0.012)
# roof furniture: guard rail at the back, inspection box, fan, door operator
for x in (-1.25, -0.4, 0.4, 1.25): b.rod((x, cr, cz0 - 0.04), (x, cr + 0.95, cz0 - 0.04), 0.018, STEEL.k(0.6), 6)
for y in (0.5, 0.95): b.rod((-1.25, cr + y, cz0 - 0.04), (1.25, cr + y, cz0 - 0.04), 0.018, STEEL.k(0.6), 6)
b.box(0, cr + 0.06, cz0 - 0.06, 2.6, 0.12, 0.02, YEL)
b.blk(-1.0, cr, -0.95, 0.4, 0.3, 0.25, PAINT.k(1.4), bev=0.015)
for k in range(4): b.cyl(-1.12 + k * 0.08, cr + 0.3, -0.95, 0.02, 0.03, [RED, P('#208040'), BLACK, YEL][k], 8)
b.mark('warning', -1.0, cr + 0.15, -0.822, 0.18, m=SOFT)
for i in (-1, 1):
    for j in (-1, 1): b.bolt(CX + i * 0.17, cr + 0.18, CZ + j * 0.12, 0.014, DARK, '+y')
for x in (-1.25, -0.4, 0.4, 1.25): b.cyl(x, cr, cz0 - 0.04, 0.04, 0.015, DARK, 8)
b.lathe([(0.18, 0), (0.18, 0.08), (0.12, 0.14), (0, 0.15)], STEEL, 16, -1.05, cr, 0.95)
b.blk(0, cr, cz1 - 0.12, 1.6, 0.16, 0.22, DARK, bev=0.01)
with b.at(0.4, cr + 0.26, cz1 - 0.12, rz=PI / 2):
    b.cyl(0, -0.15, 0, 0.09, 0.3, P('#3a4a5a', 'satin'), 12)
    for k in range(5): b.cyl(0, -0.1 + k * 0.05, 0, 0.1, 0.012, P('#3a4a5a', 'satin'), 12)
    b.cyl(0, 0.15, 0, 0.02, 0.08, STEEL, 8); b.cyl(0, 0.2, 0, 0.07, 0.03, DARK, 12)
b.wmark('hazard', -0.3, cr + 0.08, cz1 - 0.23, PI, 0.5, 0.4, SOFT)
b.box(-0.3, cr + 0.2, cz1 - 0.12, 0.8, 0.03, 0.03, BLACK)
# work lamp on a post
b.rod((-1.2, cr, 1.2), (-1.2, cr + 0.5, 1.2), 0.012, DARK, 6); b.ball(-1.2, cr + 0.55, 1.2, 0.05, P('#ffe8b0', 'glow'), 8)
for k in range(3): b.tube([( -1.2 + 0.065 * math.sin(t / 8 * 2 * PI) * math.cos(k * PI / 3), cr + 0.56 + 0.075 * math.cos(t / 8 * 2 * PI), 1.2 + 0.065 * math.sin(t / 8 * 2 * PI) * math.sin(k * PI / 3)) for t in range(8)], 0.004, DARK, 3, closed=True)
for k in range(3): b.tube(spline([(-0.6, cr + 0.1, -0.6 + k * 0.05), (-0.3, cr + 0.02, -0.4 + k * 0.04), (0.1, cr + 0.02, -0.28), (0.9, cr + 0.02, -0.27), (1.2, cr + 0.02, 0.5), (0.8, cr + 0.08, 1.1)], 4), 0.012, BLACK, 5)
# hatch rim
for (x, z, w, d) in ((HX, hz0 - 0.02, HS + 0.08, 0.04), (HX, hz1 + 0.02, HS + 0.08, 0.04), (hx0 - 0.02, HZ, 0.04, HS), (hx1 + 0.02, HZ, 0.04, HS)): b.blk(x, cr, z, w, 0.05, d, YEL)

b.part('hatchlid', solo=1)   # hinge along X at origin, lid extends toward -Z
b.mm(-HS / 2, -0.03, -HS, HS / 2, 0.01, 0, BRUSH, bev=0.006)
b.mm(-HS / 2 + 0.06, -0.045, -HS + 0.06, HS / 2 - 0.06, -0.03, -0.06, BRUSH.k(0.8), bev=0.005)
b.tube(bend([(-0.08, -0.045, -HS + 0.12), (-0.08, -0.09, -HS + 0.12), (0.08, -0.09, -HS + 0.12), (0.08, -0.045, -HS + 0.12)], 0.02), 0.01, CHROME, 6)

# ------------------------------------------------------------------ counterweight
b.part('cweight', solo=1)
for s in (-1, 1):
    b.box(s * 0.78, 1.75, 0, 0.08, 3.5, 0.3, RAIL, bev=0.01)
    for y in (0.1, 3.4): b.box(s * 0.85, y, 0, 0.08, 0.2, 0.2, YEL)
for y in (0.1, 3.4): b.box(0, y, 0, 1.6, 0.2, 0.3, RAIL, bev=0.01)
for k in range(26):
    b.box(R.uniform(-0.005, 0.005), 0.26 + k * 0.1, 0, 1.46, 0.094, 0.26, P('#3c3a36' if k % 5 else '#5a4a30', 'rough'), bev=0.008)
for s in (-0.4, 0.4): b.cyl(s, 0.2, 0.14, 0.012, 3.1, STEEL, 6)
for k in range(6): b.box(-0.6 + k * 0.24, 0.1, 0.152, 0.12, 0.16, 0.005, YEL)
b.box(0, 3.55, 0, 0.4, 0.1, 0.2, STEEL)

# ------------------------------------------------------------------ clamp and harness
b.part('grip', solo=1)   # centred on the cable
b.rbox(0, 0.12, 0, 0.12, 0.26, 0.1, 0.015, P('#30363a', 'metal'), 2)
for s in (-1, 1):
    with b.at(s * 0.05, 0.2, 0.06, rx=PI / 2): b.cyl(0, -0.01, 0, 0.045, 0.02, STEEL, 14)
    b.tube(bend([(s * 0.05, 0.1, 0), (s * 0.16, 0.08, 0), (s * 0.17, -0.08, 0), (s * 0.05, -0.02, 0)], 0.04), 0.014, BLACK, 8)
    b.tube(arc((s * 0.04, -0.08, 0), 0.04, 0, 2 * PI, 14)[:-1], 0.007, P('#c0a040', 'metal'), 6, closed=True)
    # webbing down toward each rider
    b.beam((s * 0.05, -0.12, 0), (s * 0.3, -0.75, 0.02), 0.04, 0.008, P('#1c1c1c', 'matte'))
    b.beam((s * 0.05, -0.12, 0), (s * 0.28, -0.75, -0.1), 0.04, 0.008, P('#1c1c1c', 'matte'))
    b.box(s * 0.17, -0.43, 0.01, 0.06, 0.05, 0.03, STEEL)
b.box(0, 0.28, 0, 0.08, 0.08, 0.08, RED, bev=0.01)

# ------------------------------------------------------------------ charge case (front faces +Z)
W_, D_, H_ = 0.6, 0.42, 0.13
b.part('case', solo=1)
b.box(0, 0.01, 0, W_, 0.02, D_, ALU)
for s in (-1, 1):
    b.box(s * (W_ / 2 - 0.008), H_ / 2, 0, 0.016, H_, D_, ALU, bev=0.004); b.box(0, H_ / 2, s * (D_ / 2 - 0.008), W_, H_, 0.016, ALU, bev=0.004)
    b.box(0, H_ - 0.01, s * (D_ / 2 + 0.002), W_ + 0.01, 0.02, 0.012, STEEL); b.box(s * (W_ / 2 + 0.002), H_ - 0.01, 0, 0.012, 0.02, D_, STEEL)
    for t in (-1, 1): b.box(s * (W_ / 2 - 0.015), 0.02, t * (D_ / 2 - 0.015), 0.05, 0.045, 0.05, CHROME, bev=0.012)
    b.box(s * 0.18, H_ - 0.03, D_ / 2 + 0.012, 0.04, 0.05, 0.015, CHROME, bev=0.004)
b.tube(bend([(-0.07, 0.07, D_ / 2), (-0.07, 0.07, D_ / 2 + 0.04), (0.07, 0.07, D_ / 2 + 0.04), (0.07, 0.07, D_ / 2)], 0.015), 0.01, BLACK, 6)
b.box(0, 0.06, 0, W_ - 0.03, 0.08, D_ - 0.03, P('#1a1a1a', 'matte'))
y = 0.1
# wrapped blocks at the back
for i in range(4):
    for j in range(2):
        with b.at(-0.21 + i * 0.14, y, -0.15 + j * 0.075, ry=R.uniform(-0.03, 0.03)):
            b.rbox(0, 0.008, 0, 0.135, 0.04, 0.07, 0.01, P('#b8b4a4', 'matte'), 2, 0.004)
            b.box(0.02, 0.01, 0, 0.02, 0.046, 0.073, P('#8a8470', 'matte'))
# mercury switch tube
with b.at(0, y + 0.045, -0.11, rz=PI / 2):
    b.cyl(0, -0.2, 0, 0.016, 0.4, CHROME, 14)
    for k in (-0.2, -0.08, 0.06, 0.17): b.cyl(0, k, 0, 0.022, 0.03, STEEL, 14)
    for k in range(6): b.cyl(0, -0.15 + k * 0.008, 0, 0.02, 0.004, CHROME, 12); b.cyl(0, 0.11 + k * 0.008, 0, 0.02, 0.004, CHROME, 12)
    b.cyl(0, -0.04, 0, 0.0175, 0.08, P('#101414', 'gloss'), 14)
for s in (-1, 1):
    b.box(s * 0.19, y + 0.03, -0.11, 0.03, 0.05, 0.05, ALU)
    b.ball(s * 0.12, y + 0.05, -0.17, 0.016, BLACK, 10)
    b.tube(spline([(s * 0.12, y + 0.05, -0.17), (s * 0.05, y + 0.04, -0.16), (s * 0.1, y + 0.035, -0.05), (s * 0.15, y + 0.02, -0.02)], 5), 0.003, BLACK, 4)
    b.tube(spline([(s * 0.25, y + 0.03, -0.16), (s * 0.22, y + 0.04, -0.06), (s * 0.05, y + 0.035, -0.05), (0.0, y + 0.02, -0.02)], 5), 0.003, P('#a06030'), 4)
# control panel
b.box(0, y + 0.012, 0.09, W_ - 0.05, 0.024, 0.2, P('#26292c', 'satin'), bev=0.004)
y2 = y + 0.024
for kx in (-0.21, 0.13):
    b.box(kx, y2 + 0.004, 0.12, 0.1, 0.01, 0.12, BLACK, bev=0.003)
    for i in range(3):
        for j in range(4): b.box(kx - 0.028 + i * 0.028, y2 + 0.011, 0.081 + j * 0.026, 0.02, 0.006, 0.018, P('#c8c8c0', 'satin'))
    b.box(kx, y2 + 0.006, 0.025, 0.11, 0.014, 0.045, BLACK, bev=0.003)
for kx in (-0.09, 0.01):
    b.box(kx, y2 + 0.004, 0.11, 0.06, 0.01, 0.05, BLACK, bev=0.003); b.box(kx, y2 + 0.012, 0.11, 0.045, 0.012, 0.035, RED, bev=0.003)
    b.box(kx, y2 + 0.001, 0.155, 0.06, 0.002, 0.012, P('#a0a0a0', 'matte'))
    b.box(kx, y2 + 0.01, 0.03, 0.07, 0.02, 0.04, P('#2a4a30', 'satin'))
    for k in range(5): b.box(kx - 0.025 + k * 0.012, y2 + 0.024, 0.03 + (k % 2) * 0.01, 0.008, 0.01, 0.012, [BLACK, P('#b08030'), STEEL][k % 3])
with b.at(0.235, y2, 0.1):
    b.box(0, 0.004, 0, 0.05, 0.01, 0.08, BLACK); b.box(0, 0.018, 0, 0.03, 0.02, 0.07, RED, bev=0.004)
    for s in (-1, 1): b.box(s * 0.022, 0.015, 0, 0.004, 0.025, 0.08, CHROME)
for (sx, sz) in ((-0.265, 0.0), (0.265, 0.0), (-0.265, 0.18), (0.265, 0.18), (-0.04, 0.18)): b.cyl(sx, y2, sz, 0.005, 0.003, CHROME, 6)

b.part('lid', solo=1)   # hinge at origin, lid extends toward +Z
b.box(0, 0.05, D_ / 2, W_, 0.012, D_, ALU, bev=0.003)
for s in (-1, 1):
    b.box(s * (W_ / 2 - 0.008), 0.025, D_ / 2, 0.016, 0.05, D_, ALU); b.box(0, 0.025, D_ / 2 + s * (D_ / 2 - 0.008), W_, 0.05, 0.016, ALU)
    for t in (0.015, D_ - 0.015): b.box(s * (W_ / 2 - 0.015), 0.04, t, 0.05, 0.04, 0.05, CHROME, bev=0.01)
for k in range(5): b.box(0, 0.058, 0.07 + k * 0.07, W_ - 0.12, 0.006, 0.02, ALU)
for i in range(9):
    for j in range(6):
        with b.at(-0.24 + i * 0.06, 0.044, 0.06 + j * 0.06, ry=PI / 4): b.cyl(0, -0.025, 0, 0.0, 0.025, P('#202020', 'matte'), 4, r2=0.04, caps=False)
b.box(0, 0.042, D_ / 2, W_ - 0.03, 0.004, D_ - 0.03, P('#202020', 'matte'))

# ------------------------------------------------------------------ falling debris
for k in range(3):
    b.part(f'junk{k}', solo=1)
    if k == 0:
        b.ibeam((-0.4, 0, 0), (0.4, 0, 0), 0.16, 0.2, RAIL); b.box(0.3, 0, 0, 0.04, 0.4, 0.4, YEL)
    elif k == 1:
        with b.at(rz=0.3): b.box(0, 0, 0, 0.6, 0.04, 0.45, PAINT.k(1.5))
        with b.at(0.35, 0.15, 0, rz=1.0): b.box(0, 0, 0, 0.25, 0.04, 0.45, PAINT.k(1.5))
        b.box(-0.1, 0.1, 0, 0.2, 0.15, 0.2, RED, bev=0.01)
    else:
        b.tube(bend([(-0.4, -0.2, 0), (0, 0, 0.1), (0.3, 0.3, -0.1)], 0.1), 0.05, STEEL, 8, True)
        b.box(0, 0, 0.1, 0.2, 0.2, 0.2, YEL, bev=0.02); b.cyl(0, 0.1, 0.1, 0.08, 0.04, RED, 10)

b.finish(ao=dict(dist=0.6, rays=14, k=0.6))
