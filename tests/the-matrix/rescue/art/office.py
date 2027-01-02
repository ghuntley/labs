"""gov-office: the executive office, its corridor and furniture."""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
import interrogation as I

Lo = layout(); O = Lo['OFFICE']; bay = O['bay']; C = O['corr']; D = O['door']
b = B('office', micro=0.005, least=0.01); R = random.Random(4)
SOFT = T('marks', 1, '#ffffff', tag='soft', ao=False, noocc=1, opacity=0.5)
x0, x1, z0, z1, H, CV = O['x0'], O['x1'], O['z0'], O['z1'], O['h'], O['cove']

WALL = T('panel', 2.0, '#84968a'); CEIL = T('panel', 2.0, '#98a69c'); GAP = P('#2a302c', 'matte')
CARPET = T('carpet', 1.5, '#c8ccc8'); STONE = T('marble', 2.5, '#9aa49e'); WOOD = T('wood', 1.2)
LEATHER = T('leather', 0.6, '#2c2e2e'); CHROME = P('#c9cfcc', 'chrome'); STEEL = P('#8d9492', 'metal'); DARK = P('#23272a', 'metal')
BRONZE = P('#2a2a26', 'metal'); BLACK = P('#141616', 'satin'); GLOW = P('#d8f0e4', 'glow'); WARM = P('#c8bca4', 'glow')
SCREEN = T('screens', 1, ao=False)

# ------------------------------------------------------------------ shell
def panels(a, c, y0, y1, m=WALL, w=1.2, h=0.8, depth=0.03, holes=()):
    """Panelled wall from a to c (x,z), facing like B.wall. holes: [(u0,u1,v0,v1)] in wall coords."""
    L = math.dist(a, c); ang = math.atan2(-(c[1] - a[1]), c[0] - a[0])
    nu = max(1, round(L / w)); nv = max(1, round((y1 - y0) / h)); pw, ph = L / nu, (y1 - y0) / nv
    with b.at(a[0], 0, a[1], ry=ang):
        def piece(u0, u1, v0, v1, g=0.004):
            if u1 - u0 < 0.02 or v1 - v0 < 0.02: return
            b.quad((u0, v0, -depth), (u1, v0, -depth), (u1, v1, -depth), (u0, v1, -depth), GAP)
            b.jit(); b.mm(u0 + g, v0 + g, -depth, u1 - g, v1 - g, 0, m.k(R.uniform(0.95, 1.03)), bev=0.006, skip='z'); b.uvoff = (0, 0)
        for i in range(nu):
            for j in range(nv):
                u0, u1, v0, v1 = i * pw, (i + 1) * pw, y0 + j * ph, y0 + (j + 1) * ph
                rects = [(u0, u1, v0, v1)]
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
                for r in rects: piece(*r)
        # skirting shadow gap
        segs = [(0, L)]
        for hu0, hu1, hv0, hv1 in holes:
            if hv0 <= y0 + 0.01: segs = [s for (p, q) in segs for s in ((p, min(q, hu0)), (max(p, hu1), q)) if s[1] - s[0] > 0.01]
        for p, q in segs:
            b.mm(p, 0, -0.05, q, y0, -0.01, GAP, skip='zy')
            b.mm(p, y0 - 0.012, -0.02, q, y0, 0.006, DARK, skip='zy')   # shadow-line trim over the skirting

SK = 0.08
dz0, dz1 = D['z'] - D['w'] / 2, D['z'] + D['w'] / 2
panels((x0, z1), (x0, z0), SK, H)                                   # west faces +X
panels((x1, z1), (x0, z1), SK, H)                                   # south faces -Z
panels((x1, z0), (x1, z1), SK, H, holes=[(dz0 - z0, dz1 - z0, 0, D['h'])])   # east faces -X
panels((x0, z0), (-bay['x'], z0), SK, H); panels((bay['x'], z0), (x1, z0), SK, H)
# door reveal
b.mm(x1 - 0.03, 0, dz0 - 0.02, C['x0'] + 0.03, D['h'], dz0, DARK); b.mm(x1 - 0.03, 0, dz1, C['x0'] + 0.03, D['h'], dz1 + 0.02, DARK)
b.mm(x1 - 0.03, D['h'], dz0 - 0.02, C['x0'] + 0.03, D['h'] + 0.02, dz1 + 0.02, DARK)
for xx in (x1 - 0.012, C['x0'] + 0.012):   # architraves
    for zz in (dz0 - 0.04, dz1 + 0.04): b.blk(xx, 0, zz, 0.024, D['h'] + 0.07, 0.07, DARK)
    b.box(xx, D['h'] + 0.04, D['z'], 0.026, 0.07, D['w'] + 0.15, DARK)
b.box(x1 - 0.008, 1.2, dz1 + 0.25, 0.016, 0.12, 0.08, STEEL)   # switch plate
for k in (-0.018, 0.018): b.box(x1 - 0.018, 1.2, dz1 + 0.25 + k, 0.008, 0.05, 0.02, BLACK)

# floor
b.part('floor')
b.floor(x0 - 0.1, z0, C['x0'], z1 + 0.1, 0, CARPET, cell=0.6)
b.prism([(-bay['x'], z0), (-bay['fx'], bay['z']), (bay['fx'], bay['z']), (bay['x'], z0)], -0.3, 0, CARPET)
b.part('static')

# ceiling: soffit ring, recessed cove, inner floating slab
def ring(o, i, y, m, down=True):
    (ax, az, bx, bz), (cx, cz, dx, dz) = o, i
    for r in ((ax, az, bx, cz), (ax, dz, bx, bz), (ax, cz, cx, dz), (dx, cz, bx, dz)): b.floor(*r, y, m, cell=0.8, down=down)
def band(r, ya, yb, m, inward=True):
    ax, az, bx, bz = r; pts = [(ax, az), (bx, az), (bx, bz), (ax, bz)]
    for k in range(4):
        p, q = pts[k], pts[(k + 1) % 4]
        b.wall(p, q, ya, yb, m) if inward else b.wall(q, p, ya, yb, m)
outer = (x0 - 0.1, z0, x1 + 0.1, z1 + 0.1); rec = (-3.3, -4.7, 3.3, 1.9); isl = (-2.7, -4.1, 2.7, 1.3)
ring(outer, rec, H, CEIL); band(rec, H, CV, CEIL); b.floor(*rec, CV, CEIL, cell=0.8, down=True)
b.mm(isl[0], H + 0.12, isl[1], isl[2], CV - 0.12, isl[3], CEIL, bev=0.01, skip='Y')
# joints in the ceiling boards and a stepped lip around the cove
with b.sharp():
    for k in (-1, 0, 1):
        b.floor(k * 1.35 - 0.005, isl[1] + 0.02, k * 1.35 + 0.005, isl[3] - 0.02, H + 0.118, GAP, down=True)
        b.floor(isl[0] + 0.02, -1.4 + k * 1.35 - 0.005, isl[2] - 0.02, -1.4 + k * 1.35 + 0.005, H + 0.118, GAP, down=True)
    for k in range(-3, 4):
        b.floor(k * 1.2 - 0.005, z0, k * 1.2 + 0.005, rec[1], H - 0.002, GAP, down=True); b.floor(k * 1.2 - 0.005, rec[3], k * 1.2 + 0.005, z1, H - 0.002, GAP, down=True)
    for k in range(6):
        zz = -4.4 + k * 1.2; b.floor(x0, zz - 0.005, rec[0], zz + 0.005, H - 0.002, GAP, down=True); b.floor(rec[2], zz - 0.005, x1, zz + 0.005, H - 0.002, GAP, down=True)
b.sweep([(0, 0), (0.05, 0), (0.05, -0.02), (0.03, -0.04), (0, -0.04)], [(rec[0], H, rec[1]), (rec[0], H, rec[3]), (rec[2], H, rec[3]), (rec[2], H, rec[1])], CEIL, closed=True)
# cove light strips hidden on the lip
b.part('cove', noshadow=1)
GLOW0 = GLOW; GLOW = P('#56625c', 'glow')
for (ax, az, bx, bz) in ((rec[0] + 0.05, rec[1] + 0.05, rec[2] - 0.05, rec[1] + 0.12), (rec[0] + 0.05, rec[3] - 0.12, rec[2] - 0.05, rec[3] - 0.05), (rec[0] + 0.05, rec[1] + 0.05, rec[0] + 0.12, rec[3] - 0.05), (rec[2] - 0.12, rec[1] + 0.05, rec[2] - 0.05, rec[3] - 0.05)):
    b.mm(ax, H + 0.02, az, bx, H + 0.06, bz, GLOW)
for (ax, az, bx, bz) in ((isl[0] + 0.1, isl[1] + 0.1, isl[2] - 0.1, isl[1] + 0.16), (isl[0] + 0.1, isl[3] - 0.16, isl[2] - 0.1, isl[3] - 0.1), (isl[0] + 0.1, isl[1] + 0.1, isl[0] + 0.16, isl[3] - 0.1), (isl[2] - 0.16, isl[1] + 0.1, isl[2] - 0.1, isl[3] - 0.1)):
    b.mm(ax, CV - 0.12, az, bx, CV - 0.09, bz, GLOW)
GLOW = GLOW0; b.part('static')
def downlight(x, y, z):
    b.lathe([(0.05, 0.0), (0.05, -0.012), (0.07, -0.012), (0.07, 0)], CHROME, 14, x, y, z)
    b.lathe([(0, -0.004), (0.05, -0.004)], WARM, 14, x, y, z)
for x in (-3.95, 3.95):
    for z in (-4.2, -1.4, 1.4 if x < 0 else 2.4): downlight(x, H, z)
for x in (-2.2, 0, 2.2): downlight(x, H, -5.35); downlight(x, H, 2.55)
# linear air slot
b.mm(-3, H - 0.005, -5.75, 3, H, -5.68, GAP)
with b.fine(0):
    b.box(0, H - 0.008, -5.715, 6, 0.01, 0.012, STEEL)
    for zz in (-5.76, -5.67): b.box(0, H - 0.006, zz, 6.04, 0.012, 0.02, STEEL)
    for s in (-1, 1):   # return grilles
        with b.at(s * 3.95, H - 0.002, -2.8, rx=PI / 2): b.mark('vent', 0, 0, 0, 0.6)
for x, z in O['sprinklers']:
    y = C['h'] if x > x1 else (H + 0.12 if isl[0] < x < isl[2] and isl[1] < z < isl[3] else H)
    b.lathe([(0, -0.06), (0.025, -0.06), (0.025, -0.055), (0.01, -0.05), (0.012, -0.012), (0.03, -0.01), (0.04, 0)], CHROME, 10, x, y, z)

# ------------------------------------------------------------------ bay window
bp = [(-bay['x'], z0), (-bay['fx'], bay['z']), (bay['fx'], bay['z']), (bay['x'], z0)]
b.prism([(p[0] * 1.02, p[1] - (0.08 if p[1] < z0 else 0)) for p in bp], bay['top'], H + 0.3, CEIL, top=False, bot=True)
path = [(p[0], 0, p[1]) for p in bp]
# path runs west->east along the front; right of travel is +Z (inside)
b.sweep([(-0.12, 0), (0.1, 0), (0.1, bay['sill'] - 0.02), (0.08, bay['sill']), (-0.12, bay['sill'])], path, BRONZE)
b.sweep([(-0.12, bay['top']), (0.08, bay['top']), (0.08, bay['top'] + 0.08), (-0.12, bay['top'] + 0.08)], path, BRONZE)
posts = list(bp) + [(-bay['fx'] + i * (2 * bay['fx'] / bay['panes']), bay['z']) for i in range(1, bay['panes'])]
for i, (px, pz) in enumerate(posts):
    w = 0.09 if i < 4 else 0.055
    b.blk(px, 0, pz, w, bay['top'] + 0.05, 0.14 if i >= 4 or i in (1, 2) else 0.12, BRONZE, bev=0.008)
    b.blk(px, bay['sill'], pz + 0.075, w * 0.5, bay['top'] - bay['sill'], 0.012, DARK)
    with b.fine(0):
        for yy in (0.5, 1.5, 2.5): b.bolt(px, yy, pz + 0.081, 0.008, STEEL)
# glazing beads along sill and head
b.sweep([(-0.03, bay['sill']), (0.03, bay['sill']), (0.03, bay['sill'] + 0.02), (0.02, bay['sill'] + 0.03), (-0.03, bay['sill'] + 0.03)], path, DARK)
b.sweep([(-0.03, bay['top'] - 0.03), (0.02, bay['top'] - 0.03), (0.03, bay['top'] - 0.02), (0.03, bay['top']), (-0.03, bay['top'])], path, DARK)

# ------------------------------------------------------------------ corridor
CW = T('panel', 2.0, '#7f8c84')
panels((C['x0'], C['z1']), (C['x0'], C['z0']), SK, C['h'], CW, holes=[(C['z1'] - dz1, C['z1'] - dz0, 0, D['h'])])
panels((C['x1'], C['z0']), (C['x1'], C['z1']), SK, C['h'], CW)
panels((C['x1'], C['z1']), (C['x0'], C['z1']), SK, C['h'], CW)
b.part('floor'); b.floor(C['x0'], C['z0'], C['x1'], C['z1'], 0, CARPET, cell=0.8); b.part('static')
b.floor(C['x0'], C['z0'], C['x1'], C['z1'], C['h'], CEIL, cell=1.2, down=True)
with b.sharp():   # ceiling grid
    for k in range(1, 4): b.floor(C['x0'] + k * 0.6 - 0.01, C['z0'], C['x0'] + k * 0.6 + 0.01, C['z1'], C['h'] - 0.003, STEEL.k(0.6), down=True)
    for k in range(1, 15): b.floor(C['x0'], C['z0'] + k * 1.2 - 0.01, C['x1'], C['z0'] + k * 1.2 + 0.01, C['h'] - 0.003, STEEL.k(0.6), down=True)
for z in range(-4, 12, 3):
    b.mm(5.75, C['h'] - 0.02, z - 0.7, 6.25, C['h'], z + 0.7, DARK); b.mm(5.8, C['h'] - 0.025, z - 0.65, 6.2, C['h'] - 0.02, z + 0.65, GLOW)
# end window
for x in (C['x0'] + 0.04, 6.0, C['x1'] - 0.04): b.blk(x, 0, C['z0'] - 0.05, 0.07, C['h'], 0.12, BRONZE)
b.mm(C['x0'], 0, C['z0'] - 0.12, C['x1'], 0.15, C['z0'] + 0.02, BRONZE); b.mm(C['x0'], C['h'] - 0.1, C['z0'] - 0.12, C['x1'], C['h'], C['z0'], BRONZE)
b.wall((C['x0'], C['z0'] - 0.05), (C['x1'], C['z0'] - 0.05), 0.15, C['h'] - 0.1, P('#9fb8b0', 'glass'))
# closed doors along the corridor and a lift at the end
def fakedoor(x, z, ry):
    with b.at(x, 0, z, ry=ry):
        b.mm(-0.56, 0, 0, 0.56, 2.3, 0.03, DARK, skip='z'); b.mm(-0.52, 0.01, 0.0, 0.52, 2.26, 0.045, CW.k(0.92), bev=0.005, skip='z')
        b.box(0.42, 1.02, 0.06, 0.04, 0.04, 0.04, CHROME); b.box(0.37, 1.02, 0.085, 0.14, 0.022, 0.022, CHROME, bev=0.005)
        b.box(0, 0.13, 0.047, 0.98, 0.2, 0.004, STEEL)   # kick plate
        b.box(0.72, 1.5, 0.008, 0.2, 0.08, 0.016, DARK); b.box(0.72, 1.15, 0.01, 0.07, 0.11, 0.02, BLACK); b.box(0.72, 1.18, 0.021, 0.012, 0.012, 0.004, P('#ff3020', 'glow'))
        b.mark('scuff', 0.1, 0.45, 0.048, 0.7, 0.5, SOFT)
for z in (-2.5, 4.5, 9): fakedoor(C['x1'], z, -PI / 2)
fakedoor(C['x0'], 7.5, PI / 2)
with b.at(6, 0, C['z1'], ry=PI):
    b.mm(-0.8, 0, 0, 0.8, 2.45, 0.05, STONE, skip='z')
    for s in (-1, 1): b.mm(s * 0.004, 0, 0.04, s * 0.6, 2.25, 0.06, T('brushed', 1, '#b0b4b2'), skip='z')
    b.box(0, 2.6, 0.03, 0.36, 0.14, 0.04, P('#30d070', 'glow'))
    b.box(1.0, 1.2, 0.01, 0.1, 0.2, 0.02, STEEL)
    for yy in (1.16, 1.24): b.box(1.0, yy, 0.022, 0.03, 0.03, 0.006, P('#ffb060', 'glow'))
# corridor fittings
b.wmark('vent', C['x0'], 0.4, -3.5, PI / 2, 0.7); b.wmark('vent', C['x1'], 2.55, 1.0, -PI / 2, 0.7); b.wmark('vent', C['x0'], 2.55, 5, PI / 2, 0.7)
with b.at(C['x1'], 0, 6.8, ry=-PI / 2):   # hose cabinet
    b.box(0, 1.2, 0.05, 0.7, 0.8, 0.1, P('#6a1c16'), bev=0.01); b.box(0, 1.2, 0.102, 0.56, 0.64, 0.006, P('#8a908c', 'gloss')); b.box(0.24, 1.2, 0.11, 0.02, 0.1, 0.02, CHROME)
for z in (-2.5, 4.5, 9): b.fmark('scuff', C['x1'] - 0.4, 0.004, z, 1.0, 1.0, z, SOFT)


# ------------------------------------------------------------------ furniture
# Each group is built twice: whole, and torn apart by the door gun (`<name>_x`, swapped in by view/office.js).
FOAM = P('#a8a48c', 'cloth'); RAW = P('#8a7458', 'matte'); CORE = P('#6e6a60', 'matte'); DEAD = P('#0c0e0e', 'gloss')
PAPER = P('#b4b8b0', 'matte')


def jag(w, h, R, bite=0.25, n=14, cx=0, cy=0):
    """Outline of a rectangle with bites torn out of its edges."""
    pts = []
    corners = [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)]
    for k in range(4):
        (ax, ay), (bx, by) = corners[k], corners[(k + 1) % 4]
        m = max(2, int(n * math.hypot(bx - ax, by - ay) / (w + h)))
        nx, ny = -(by - ay), bx - ax; l = math.hypot(nx, ny); nx, ny = nx / l, ny / l
        depth = 0
        for i in range(m):
            t = i / m; depth = max(0, min(bite, depth + R.uniform(-0.6, 0.7) * bite)) if R.random() < 0.8 else 0
            d = depth * min(w, h) * R.uniform(0.6, 1.2)
            pts.append((cx + ax + (bx - ax) * t + nx * d, cy + ay + (by - ay) * t + ny * d))
    return pts


def holes_in(w, h, R, k, r=(0.015, 0.05), cx=0, cy=0):
    out, placed = [], []
    for _ in range(k * 6):
        if len(out) >= k: break
        rr = R.uniform(*r); x = R.uniform(-w / 2 + rr, w / 2 - rr); y = R.uniform(-h / 2 + rr, h / 2 - rr)
        if any(math.hypot(x - a, y - c) < rr + q + 0.01 for a, c, q in placed): continue
        placed.append((x, y, rr)); m = 7
        out.append([(cx + x + math.cos(i * 2 * PI / m) * rr * R.uniform(0.6, 1), cy + y + math.sin(i * 2 * PI / m) * rr * R.uniform(0.6, 1)) for i in range(m)])
    return out


def riddled(w, h, d, m, R, k=10, bite=0.12, r=(0.015, 0.05)):
    """A shot-through board in the XY plane."""
    if b.lo: k //= 2
    b.slab(jag(w, h, R, bite), d, m, holes=holes_in(w - 2.5 * bite * min(w, h) - 0.02, h - 2.5 * bite * min(w, h) - 0.02, R, k, r) if k and min(w, h) * (1 - 2.5 * bite) > 0.2 else None)


def splinters(R, x, y, z, sx, sz, k, m=RAW, L=0.2):
    for _ in range(k // 3 if b.lo else k):
        l = L * R.uniform(0.3, 1.3); w = l * R.uniform(0.08, 0.25)
        with b.at(x + R.uniform(-sx, sx), y + 0.006, z + R.uniform(-sz, sz), ry=R.uniform(0, 6.3), rx=-PI / 2 + R.uniform(-0.15, 0.15)):
            b.slab([(-l / 2, 0), (-l * 0.2, -w / 2), (l / 2, -w * 0.1), (l * 0.1, w / 2)], 0.01, m)


def tuft(R, x, y, z, r, m=FOAM):
    """A lump of torn stuffing."""
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=1 if b.lo or r < 0.05 else 2, radius=1)
    o = R.uniform(0, 50); s = (R.uniform(0.8, 1.4), R.uniform(0.5, 0.9), R.uniform(0.8, 1.3))
    for v in bm.verts:
        c = v.co; f = 1 + 0.45 * fbm3(c.x * 1.8 + o, c.y * 1.8, c.z * 1.8, 2)
        v.co = Vector((x + c.x * r * s[0] * f, y + c.y * r * s[1] * f, z + c.z * r * s[2] * f))
    b.bm(bm, m, 80)


def cushion(x, y, z, sx, sy, sz, m=LEATHER, R=None, torn=0.0, n=8):
    """Upholstered cushion with softened edges and creases. `torn` rips it open and spills stuffing."""
    if b.lo and not torn: return b.rbox(x, y, z, sx, sy, sz, min(sx, sy, sz) * 0.3, m, 1, bulge=0.012)
    if b.lo: n = max(3, n // 2)
    h = (sx / 2, sy / 2, sz / 2); seed = (R.random() * 40) if R else x * 3.1 + y
    rips = [(R.uniform(-0.6, 0.6), R.uniform(-0.3, 0.9), R.uniform(0.3, 1.0), R.uniform(0.3, 0.5)) for _ in range(3)] if torn else []
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=2)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=n, use_grid_fill=True)
    rr = min(h) * 0.7
    def rip(c): return max([1 - math.dist(c, r[:3]) / r[3] for r in rips] + [0])
    ax = min(range(3), key=lambda i: h[i])
    bm.verts.index_update(); V, C = [], []
    for v in bm.verts:
        c = v.co.copy()
        p = Vector([c[i] * h[i] for i in range(3)]); q = Vector([max(-(h[i] - rr), min(h[i] - rr, p[i])) for i in range(3)])
        d = (p - q).normalized(); o = q + d * rr
        bulge = 1.0
        for i in range(3):
            if i != ax: bulge *= max(0, 1 - c[i] ** 2)
        o[ax] += math.copysign(1, c[ax]) * h[ax] * 0.25 * bulge
        o += d * (0.006 * fbm3(c.x * 2.5 + seed, c.y * 2.5, c.z * 2.5, 2))
        k = 0
        if torn:
            k = rip(c)
            if k > 0: o -= d * min(h) * 0.9 * min(1, k * 2)
            o += d * 0.02 * fbm3(c.x * 5 + seed, c.y * 5, c.z * 5, 2)
        V.append((o.x + x, o.y + y, o.z + z)); C.append(1 - 0.5 * min(1, k * 2))
    F = [tuple(v.index for v in f.verts) for f in bm.faces]
    bm.free()
    b.emit(V, F, m, 70, cols=C if torn else None)
    for r in rips:
        c = Vector(r[:3]); a = max(range(3), key=lambda i: abs(c[i])); c[a] = math.copysign(1, c[a])
        for _ in range(2 if b.lo else 4):
            tuft(R, x + c.x * h[0] * 0.9 + R.uniform(-0.08, 0.08), y + c.y * h[1] * 0.9 + R.uniform(-0.03, 0.05), z + c.z * h[2] * 0.9 + R.uniform(-0.05, 0.05), R.uniform(0.05, 0.11))
        # flaps of torn hide curling out of the rip
        for _ in range(0 if b.lo else 3):
            cx, cy, cz = x + c.x * h[0], y + c.y * h[1], z + c.z * h[2]
            a1 = R.uniform(0, 6.3); l = R.uniform(0.08, 0.16)
            with b.at(cx, cy, cz, ry=a1, rx=R.uniform(-1.2, 1.2)):
                b.emit([(-0.04, 0, 0), (0.04, 0, 0), (0.02, l * 0.6, 0.03), (0, l, 0.07), (-0.02, l * 0.6, 0.03)], [(0, 1, 2, 4), (4, 2, 3), (4, 2, 1, 0), (3, 2, 4)], m)


def shade(x, y, z, r, h, dead=False):
    b.lathe([(r, 0), (r, h * 0.2)], BLACK, 24, x, y, z); b.lathe([(r, h * 0.3), (r, h)], BLACK, 24, x, y, z)
    b.lathe([(r - 0.004, h * 0.2), (r - 0.004, h * 0.3)], DEAD if dead else WARM, 24, x, y, z)
    for i in range(24):
        a = 2 * PI * i / 24
        with b.at(x + math.cos(a) * r, y + h * 0.25, z + math.sin(a) * r, ry=-a): b.box(0, 0, 0, 0.006, h * 0.1, r * 0.13, BLACK, skip='x')
    b.lathe([(r - 0.01, h), (r - 0.01, 0)], CORE if dead else P('#8a8070', 'glow'), 24, x, y, z)
    for yy in (0, h): b.lathe([(r - 0.004, yy - 0.006), (r + 0.005, yy - 0.004), (r + 0.005, yy + 0.004), (r - 0.004, yy + 0.006)], CHROME, 24, x, y, z)


def lamps(X):
    R = random.Random(21)
    for i, (x, z) in enumerate(O['lamps']):
        with b.at(x, 0, z):
            b.lathe([(0.16, 0), (0.16, 0.015), (0.14, 0.03), (0.02, 0.035)], DARK, 20)
            if not X:
                b.cyl(0, 0.03, 0, 0.012, 1.5, DARK, 8); shade(0, 1.42, 0, 0.2, 0.3)
            else:
                s = 1 if x < 0 else -1
                b.tube(spline([(0, 0.03, 0), (0, 0.6, 0), (s * 0.1, 0.95, 0.1), (s * 0.45, 1.0, 0.4)], 5), 0.012, DARK, 8, True)
                with b.at(s * 0.5, 0.2, 0.75, ry=i, rz=PI / 2):
                    mk = b.since(); shade(0, -0.15, 0, 0.2, 0.3, True)
                    b.warp(mk, lambda p: (p.x * 0.7, p.y, p.z * 1.1 + 0.03 * math.sin(p.y * 20)))


def credenza(X):
    R = random.Random(22)
    cr = O['credenza']; cx0, cx1, cz0, cz1 = cr['x'] - cr['sx'] / 2, cr['x'] + cr['sx'] / 2, cr['z'] - cr['sz'] / 2, z1
    b.mm(cx0 + 0.05, 0, cz0 + 0.06, cx1 - 0.05, 0.1, cz1, GAP, skip='yZ')
    w = cr['sx'] / 8
    if not X:
        b.mm(cx0, 0.1, cz0 + 0.02, cx1, cr['h'] - 0.05, cz1, WOOD, skip='Z')
        for i in range(8):
            b.jit(); b.mm(cx0 + i * w + 0.004, 0.11, cz0, cx0 + (i + 1) * w - 0.004, cr['h'] - 0.06, cz0 + 0.02, WOOD, bev=0.004, skip='Z')
            b.box(cx0 + i * w + (w - 0.06 if i % 2 == 0 else 0.06), 0.62, cz0 - 0.01, 0.012, 0.16, 0.02, CHROME)
        b.uvoff = (0, 0); b.mm(cx0 - 0.02, cr['h'] - 0.05, cz0 - 0.02, cx1 + 0.02, cr['h'], cz1, STONE, bev=0.008, skip='Z')
    else:
        b.mm(cx0, 0.1, cz1 - 0.05, cx1, cr['h'] - 0.05, cz1, GAP, skip='Z'); b.mm(cx0, 0.1, cz0 + 0.02, cx1, 0.13, cz1, WOOD)
        b.mm(cx0, 0.45, cz0 + 0.05, cx1, 0.47, cz1, WOOD.k(0.7))
        for i in range(9): b.mm(cx0 + i * w - 0.012, 0.1, cz0 + 0.03, cx0 + i * w + 0.012, cr['h'] - 0.05, cz1, WOOD.k(0.8))
        for i in range(8):
            cx = cx0 + (i + 0.5) * w; roll = R.random()
            for k in range(R.randint(2, 6)):   # files inside
                b.blk(cx - 0.25 + k * 0.07, 0.13 if k % 2 else 0.47, cz0 + 0.25, 0.06, 0.28, 0.26, P(R.choice(['#3a4038', '#5a5040', '#2a3034']), 'matte'))
            if roll < 0.3:   # blown onto the floor
                with b.at(cx + R.uniform(-0.2, 0.2), 0.02, cz0 - R.uniform(0.3, 0.7), ry=R.uniform(-1, 1), rx=-PI / 2): riddled(w - 0.02, 0.66, 0.02, WOOD, R, 8)
            elif roll < 0.6:   # hanging off one hinge
                with b.at(cx0 + i * w, 0.44, cz0, ry=R.uniform(0.6, 1.6), rz=-0.12):
                    with b.at(w / 2, 0, 0): riddled(w - 0.02, 0.66, 0.02, WOOD, R, 10)
            else:
                with b.at(cx, 0.45, cz0 + 0.01, ry=PI): riddled(w - 0.02, 0.66, 0.02, WOOD, R, 14, 0.2)
        # the stone top cracked into slabs
        xs = [cx0 - 0.02, cx0 + 1.3, cx0 + 2.2, cx0 + 3.6, cx1 + 0.02]
        for i in range(4):
            with b.at((xs[i] + xs[i + 1]) / 2, cr['h'] - 0.025 - (0.03 if i == 1 else 0), (cz0 + cz1) / 2, rz=0.05 if i == 1 else 0, rx=-PI / 2):
                b.slab(jag(xs[i + 1] - xs[i] - 0.02, cz1 - cz0, R, 0.25 if i in (1, 2) else 0.08), 0.05, STONE)
        splinters(R, cr['x'], 0, cz0 - 0.5, 2.6, 0.45, 60)
        for _ in range(14): b.rock(R.uniform(cx0, cx1), 0.02, cz0 - R.uniform(0.05, 0.8), R.uniform(0.02, 0.07), STONE, 0.5)
    top = cr['h']; lx, lz = cr['x'], cr['z'] + 0.05
    b.blk(lx, top, lz, 1.1, 0.04, 0.16, DARK, bev=0.008)
    if not X:
        for s in (-0.4, 0.4): b.cyl(lx + s, top + 0.04, lz, 0.008, 0.3, CHROME, 8)
        with b.at(lx - 0.9, top + 0.36, lz, rz=-PI / 2):
            b.lathe([(0, 0), (0.035, 0), (0.04, 0.01), (0.04, 1.79), (0.035, 1.8), (0, 1.8)], DARK, 16)
            b.lathe([(0.041, 0.88), (0.041, 0.92)], CHROME, 16)
        b.box(lx, top + 0.325, lz - 0.01, 1.7, 0.012, 0.03, WARM)
    else:
        b.cyl(lx + 0.4, top + 0.04, lz, 0.008, 0.3, CHROME, 8); b.rod((lx - 0.4, top + 0.04, lz), (lx - 0.5, top + 0.2, lz - 0.05), 0.008, CHROME, 8)
        with b.at(lx - 0.9, top + 0.08, lz - 0.12, rz=-PI / 2 + 0.16): b.lathe([(0, 0), (0.035, 0), (0.04, 0.01), (0.04, 1.79), (0.035, 1.8), (0, 1.8)], DARK, 12)
    for s in (-1, 1):
        x = cr['x'] + s * 2.15
        b.lathe([(0.09, 0), (0.09, 0.02), (0.01, 0.03)], DARK, 16, x, top, lz)
        if not X: b.cyl(x, top, lz, 0.01, 0.4, DARK, 8); shade(x, top + 0.33, lz, 0.14, 0.22)
        else:
            b.rod((x, top, lz), (x + 0.1, top + 0.25, lz), 0.01, DARK, 8)
            with b.at(x - 0.2, 0.14, cz0 - 0.5, ry=s, rz=PI / 2): shade(0, -0.1, 0, 0.14, 0.22, True)
    for i in range(5):
        m = P(['#3a2a24', '#26302c', '#4a4438', '#1e2228', '#5a5040'][i], 'matte')
        if not X:
            b.blk(lx + 1.2 + i * 0.045, top, lz, 0.04, 0.26 + (i % 3) * 0.02, 0.2, m, bev=0.003)
            b.box(lx + 1.2 + i * 0.045, top + 0.2, lz - 0.101, 0.03, 0.012, 0.004, P('#a08a50', 'metal'))
        else:
            on = i < 2
            with b.at(lx + 1.0 + i * 0.2, (top if on else 0) + 0.02, lz if on else cz0 - R.uniform(0.2, 0.9), ry=R.uniform(0, 3)): b.box(0, 0, 0, 0.26, 0.04, 0.2, m); b.box(0.005, 0, 0, 0.255, 0.03, 0.205, PAPER)
    if not X:
        b.lathe([(0.05, 0), (0.09, 0.08), (0.08, 0.2), (0.04, 0.28), (0.045, 0.32), (0.035, 0.32), (0.03, 0.25)], P('#20282a', 'gloss'), 20, lx - 1.35, top, lz)
        with b.at(lx - 1.75, top, lz - 0.05):
            b.box(0, 0.008, 0, 0.4, 0.016, 0.26, CHROME)
            b.lathe([(0, 0.016), (0.06, 0.016), (0.065, 0.1), (0.02, 0.17), (0.018, 0.24), (0.03, 0.26), (0, 0.29)], P('#5a3a18', 'gloss'), 14, -0.09, 0, 0)
            for k in range(3): b.lathe([(0, 0.016), (0.03, 0.016), (0.036, 0.1), (0.032, 0.1), (0.027, 0.03), (0, 0.03)], P('#7a8a86', 'gloss'), 12, 0.04 + (k % 2) * 0.09, 0, -0.05 + (k // 2) * 0.1)
        for i in range(3): b.blk(lx + 1.7, top + i * 0.035, lz, 0.28 - i * 0.02, 0.033, 0.2, P(['#2a3034', '#4a3a30', '#3a4038'][i], 'matte'))
    else:
        b.lathe([(0.05, 0), (0.09, 0.08), (0.085, 0.11), (0.075, 0.1), (0.04, 0.01)], P('#20282a', 'gloss'), 14, lx - 1.35, top, lz)
        splinters(R, lx - 1.5, top, lz, 0.4, 0.15, 12, P('#20282a', 'gloss'), 0.06); splinters(R, lx - 1.5, 0, cz0 - 0.4, 0.6, 0.3, 16, P('#5a3a18', 'gloss'), 0.05)


def execchair(X=False, R=None):
    for k in range(5):
        with b.at(ry=k * 2 * PI / 5):
            b.box(0, 0.08, 0.16, 0.04, 0.03, 0.32, CHROME, bev=0.008); b.ball(0, 0.03, 0.3, 0.03, BLACK, 8)
    b.cyl(0, 0.08, 0, 0.025, 0.3, CHROME, 10)
    if X: cushion(0, 0.41, 0, 0.52, 0.1, 0.5, LEATHER, R, 1, 6)
    else: b.rbox(0, 0.41, 0, 0.52, 0.1, 0.5, 0.04, LEATHER, bulge=0.01)
    with b.at(0, 0.45, -0.25, rx=-0.15 - (0.3 if X else 0)):
        for k in range(4):
            if X and k == 2: continue
            b.rbox(0, 0.1 + k * 0.16, 0, 0.5, 0.165, 0.1, 0.04, LEATHER, 2, bulge=0.01)
        if X: tuft(R, 0.05, 0.42, 0, 0.1); tuft(R, -0.1, 0.4, 0.02, 0.08)
        b.box(0, 0.3, -0.055, 0.46, 0.62, 0.02, LEATHER)
    for s in (-1, 1):
        b.tube(bend([(s * 0.27, 0.4, -0.15), (s * 0.29, 0.62, -0.15), (s * 0.29, 0.62, 0.15), (s * 0.27, 0.4, 0.15)], 0.05), 0.012, CHROME)
        b.rbox(s * 0.29, 0.64, 0, 0.06, 0.03, 0.26, 0.012, LEATHER, 2)


def deadtop(R):
    """A laptop shot through, lid snapped back."""
    C = P('#1e2022', 'satin')
    with b.at(0, 0.015, 0, rx=-PI / 2): b.slab(jag(0.32, 0.26, R, 0.15), 0.03, C)
    with b.at(0, 0.03, -0.13, rx=-1.1, rz=0.2):
        with b.at(0, 0.12, 0): riddled(0.32, 0.25, 0.012, C, R, 3, 0.3, (0.02, 0.04))
    splinters(R, 0, 0, 0, 0.3, 0.3, 8, C, 0.05)


def desk(X):
    R = random.Random(23); dk = O['desk']
    with b.at(dk['x'], 0, dk['z'], ry=PI / 2):   # local +Z faces into the room; local +X is toward the window
        w, d, h = dk['sz'], dk['sx'], dk['h']
        if not X:
            b.mm(-w / 2, h - 0.05, -d / 2, w / 2, h, d / 2, STONE, bev=0.01)
            for s in (-1, 1):
                px = s * (w / 2 - 0.28)
                b.blk(px, 0, 0, 0.46, h - 0.05, d - 0.1, WOOD, bev=0.005)
                for k in range(3):
                    b.box(px, 0.17 + k * 0.21, -d / 2 + 0.04, 0.42, 0.19, 0.02, WOOD, bev=0.004); b.box(px, 0.2 + k * 0.21, -d / 2 + 0.025, 0.14, 0.012, 0.015, CHROME)
            b.mm(-w / 2 + 0.5, 0.15, d / 2 - 0.1, w / 2 - 0.5, h - 0.05, d / 2 - 0.06, WOOD)
            b.mm(-w / 2 + 0.55, 0.2, d / 2 - 0.06, w / 2 - 0.55, h - 0.1, d / 2 - 0.05, STONE)
            b.mm(-w / 2 + 0.02, h - 0.065, -d / 2 + 0.02, w / 2 - 0.02, h - 0.05, d / 2 - 0.02, CHROME)   # reveal under the top
            for s in (-1, 1): b.mm(s * (w / 2 - 0.28) - 0.2, 0.2, d / 2 - 0.05, s * (w / 2 - 0.28) + 0.2, h - 0.1, d / 2 - 0.04, WOOD.k(1.2))
            b.mm(-0.45, h, -0.45, 0.45, h + 0.005, 0.05, LEATHER)
            # twin notebooks facing the seat, as the Agents work
            with b.at(-0.17, h + 0.005, -0.2, ry=PI - 0.12): I.laptop(b, 0)
            with b.at(0.19, h + 0.005, -0.18, ry=PI + 0.18): I.laptop(b, 1)
            b.tube(spline([(-0.17, h + 0.01, -0.05), (-0.1, h + 0.01, 0.15), (0.1, h + 0.01, 0.2), (0.2, h + 0.01, -0.03)], 5), 0.005, BLACK, 5)
            b.tube(spline([(0.0, h + 0.01, 0.18), (0.3, h + 0.01, 0.4), (0.45, h - 0.02, 0.52), (0.5, 0.3, 0.53), (0.6, 0.01, 0.6)], 5), 0.006, BLACK, 5)
            with b.at(0.72, h, 0.15, ry=PI + 0.5): I.unit(b, 0.36, 0.16, 0.3, 1)
            # desk lamp
            b.cyl(-0.8, h, 0.2, 0.08, 0.02, DARK); b.tube([(-0.8, h, 0.2), (-0.85, h + 0.3, 0.25), (-0.7, h + 0.45, 0.1)], 0.008, CHROME)
            b.lathe([(0.07, 0), (0.03, 0.1), (0, 0.11)], DARK, 14, -0.7, h + 0.38, 0.1)
            b.lathe([(0, 0.01), (0.06, 0.01)], WARM, 14, -0.7, h + 0.38, 0.1)
            b.box(-0.62, h + 0.03, -0.2, 0.2, 0.06, 0.22, BLACK, bev=0.01); b.rbox(-0.67, h + 0.075, -0.2, 0.05, 0.04, 0.22, 0.015, BLACK, 2)
            for k in range(6):
                with b.at(0.75 + R.uniform(-0.02, 0.02), h + 0.004 * k, -0.28, ry=R.uniform(-0.1, 0.1)): b.box(0, 0.002, 0, 0.21, 0.004, 0.29, PAPER)
            b.cyl(-0.45, h, 0.25, 0.035, 0.1, DARK, 12)
            b.fmark('paper', 0.75, h + 0.025, -0.28, 0.36, 0.36, 0.05)
            for k in range(4): b.rod((-0.45 + 0.012 * math.cos(k * 1.7), h + 0.05, 0.25 + 0.012 * math.sin(k * 1.7)), (-0.45 + 0.03 * math.cos(k * 1.7), h + 0.16, 0.25 + 0.03 * math.sin(k * 1.7)), 0.004, [CHROME, BLACK, P('#6a1c16'), CHROME][k], 5)
            for i in range(3):
                for j in range(4): b.box(-0.6 + i * 0.025, h + 0.062, -0.25 + j * 0.028, 0.018, 0.006, 0.018, P('#8a8e8a'))
            b.lathe([(0, 0), (0.03, 0), (0.04, 0.12), (0.042, 0.12), (0.042, 0.125), (0, 0.13)], P('#b8b4a8', 'matte'), 12, -0.95, h, -0.25)
            b.box(0.0, h + 0.03, 0.38, 0.3, 0.06, 0.04, WOOD)
        else:
            # the window end has collapsed
            px = -(w / 2 - 0.28)
            b.blk(px, 0, 0, 0.46, h - 0.05, d - 0.1, WOOD, bev=0.005)
            with b.at(px, 0.4, d / 2 - 0.045): riddled(0.44, 0.6, 0.015, WOOD, R, 10, 0.2)
            for k in range(3):
                with b.at(px + R.uniform(-0.05, 0.05), 0.17 + k * 0.21, -d / 2 - R.uniform(0, 0.08), rz=R.uniform(-0.1, 0.1)): b.box(0, 0, 0, 0.42, 0.19, 0.02, WOOD); b.box(0, -0.02, 0.15, 0.38, 0.12, 0.3, RAW)
            px = w / 2 - 0.28
            with b.at(px, 0, 0.05, ry=0.2, rz=-0.12):
                b.blk(0, 0, 0, 0.44, 0.4, d - 0.14, WOOD.k(0.8))
                for s in (-1, 1):
                    with b.at(s * 0.22, 0.3, 0, ry=PI / 2): riddled(d - 0.1, 0.6, 0.02, WOOD, R, 8, 0.35)
            with b.at(-0.1, 0.42, d / 2 - 0.08, rz=-0.06): riddled(1.1, 0.52, 0.03, WOOD, R, 16, 0.3, (0.02, 0.07))
            with b.at(-0.45, h - 0.025, 0, rx=-PI / 2): b.slab(jag(1.3, d, R, 0.12), 0.05, STONE)
            with b.at(0.62, 0.5, 0.05, rz=-0.5):
                with b.at(rx=-PI / 2): b.slab(jag(0.95, d * 0.95, R, 0.2), 0.05, STONE)
            with b.at(-0.3, h, -0.15, ry=2.6): deadtop(R)
            with b.at(-0.75, h, 0.1, ry=0.8): deadtop(R)
            with b.at(0.3, 0.0, 0.85, ry=0.7, rz=0.1): I.unit(b, 0.36, 0.16, 0.3, 2, P('#22262a', 'satin'), True)
            splinters(R, 0.2, 0, 0.8, 1.2, 0.5, 50); splinters(R, 0.6, 0, -0.6, 0.6, 0.2, 12)
            for _ in range(16): b.rock(R.uniform(-0.6, 1.4), 0.02, R.uniform(0.5, 1.3), R.uniform(0.02, 0.08), STONE, 0.5)
            b.tube(spline([(-0.2, h, 0.3), (0.0, h - 0.1, 0.55), (0.2, 0.2, 0.7), (0.3, 0.02, 0.8)], 5), 0.006, BLACK, 5)
    if not X:
        with b.at(-4.15, 0, dk['z'], ry=PI / 2): execchair()
    else:
        with b.at(-4.1, 0.3, dk['z'] + 0.2, ry=1.2, rx=-1.45):
            with b.at(0, -0.4, 0): execchair(True, R)


def sofa(X):
    R = random.Random(24); sf = O['sofa']
    with b.at(sf['x'], 0, sf['z'], ry=-PI / 2):   # local +Z into the room; local -X toward the window
        w, d = sf['sz'], sf['sx']
        for sx in (-1, 1):
            for sz in (-1, 1): b.cyl(sx * (w / 2 - 0.08), 0, sz * (d / 2 - 0.08), 0.02, 0.12, CHROME, 8)
        cw, cd = w / 2 - 0.19, d - 0.2
        if not X:
            b.box(0, 0.2, 0, w, 0.16, d, LEATHER, bev=0.02, seg=2)
            b.box(0, 0.125, 0, w + 0.01, 0.02, d + 0.01, CHROME)
            for s in (-1, 1):
                cushion(s * (w / 2 - 0.09), 0.45, 0, 0.18, 0.36, d, n=6)
                cushion(s * (w / 4 - 0.045), 0.36, 0.08, cw, 0.16, cd)
                with b.at(s * (w / 4 - 0.045), 0.62, -d / 2 + 0.2, rx=-0.18): cushion(0, 0, 0, cw, 0.42, 0.16)
            b.rbox(0, 0.5, -d / 2 + 0.07, w, 0.5, 0.14, 0.04, LEATHER)
            for s in (-1, 1):
                cx_ = s * (w / 4 - 0.045)
                for yy in (0.31, 0.415): b.tube([(px_, yy, pz_) for px_, pz_ in rrect(cw - 0.01, cd - 0.01, 0.05, 3, cx_, 0.08)], 0.005, LEATHER.k(1.6), 4, closed=True)
        else:
            with b.at(0, 0, 0, rz=0.04):
                b.box(0, 0.2, 0, w, 0.14, d - 0.04, LEATHER.k(0.8), bev=0.02)
                with b.at(0, 0.2, d / 2 - 0.015): riddled(w, 0.16, 0.02, LEATHER, R, 0, 0.4)
                cushion(w / 2 - 0.09, 0.45, 0, 0.18, 0.36, d, LEATHER, R, 1, 8)
                cushion(-w / 2 + 0.09, 0.4, 0.05, 0.18, 0.26, d * 0.9, LEATHER, R, 1, 8)
                cushion(w / 4 - 0.045, 0.35, 0.08, cw, 0.15, cd, LEATHER, R, 1, 10)
                with b.at(w / 4 - 0.045, 0.6, -d / 2 + 0.22, rx=-0.1, rz=0.08): cushion(0, 0, 0, cw, 0.4, 0.16, LEATHER, R, 1, 10)
                with b.at(0, 0.5, -d / 2 + 0.07): riddled(w, 0.5, 0.1, LEATHER, R, 14, 0.3, (0.03, 0.08))
                # bare springs where the near cushion was
                for i in range(0 if b.lo else 5):
                    for j in range(3):
                        sx_, sz_ = -w / 2 + 0.3 + i * 0.18, -0.15 + j * 0.2
                        b.tube([(sx_ + 0.04 * math.cos(t * 0.9), 0.27 + t * 0.006, sz_ + 0.04 * math.sin(t * 0.9)) for t in range(18)], 0.004, STEEL, 3)
                for _ in range(8): tuft(R, R.uniform(-1, 1), R.uniform(0.3, 0.7), -d / 2 + 0.14, R.uniform(0.05, 0.11))
            with b.at(-0.5, 0.1, d / 2 + 0.45, ry=0.5, rz=0.08): cushion(0, 0, 0, cw, 0.15, cd, LEATHER, R, 1, 10)
            with b.at(0.5, 0.09, d / 2 + 0.3, ry=-0.3, rx=-PI / 2 + 0.1): cushion(0, 0, 0, cw * 0.9, 0.4, 0.15, LEATHER, R, 1, 8)
            for _ in range(10 if b.lo else 26): tuft(R, R.uniform(-1.5, 1.5), 0.02, d / 2 + R.uniform(0, 1.3), R.uniform(0.02, 0.06))
    # side table
    if not X:
        with b.at(4.1, 0, -0.9):
            b.cyl(0, 0, 0, 0.2, 0.02, CHROME, 20); b.cyl(0, 0, 0, 0.02, 0.5, CHROME, 8); b.cyl(0, 0.5, 0, 0.3, 0.03, STONE, 28, bev=0.008)
            for i in range(3):
                with b.at(-0.05, 0.53 + i * 0.008, 0.05, ry=0.3 + i * 0.25): b.box(0, 0.004, 0, 0.21, 0.008, 0.28, P(['#5a5e5c', '#7a7468', '#3a4448'][i], 'satin'))
            b.lathe([(0, 0), (0.05, 0), (0.07, 0.025), (0.06, 0.025), (0.045, 0.01), (0, 0.01)], P('#1a2022', 'gloss'), 16, 0.12, 0.53, -0.12)
    else:
        with b.at(4.2, 0.25, -1.0, ry=2.2, rz=1.38):
            b.cyl(0, 0, 0, 0.2, 0.02, CHROME, 16); b.cyl(0, 0, 0, 0.02, 0.5, CHROME, 8)
            with b.at(0, 0.51, 0, rx=-PI / 2): b.slab(jag(0.5, 0.5, R, 0.3), 0.03, STONE)


def cart(X):
    R = random.Random(25); ct = O['cart']
    if not X:
        with b.at(ct['x'], 0, ct['z']):
            I.trolley(b, ct['sx'], ct['sz'], ct['h'])
            b.tube(spline([(-0.2, 0.4, -0.35), (-0.36, 0.25, -0.4), (-0.5, 0.01, -0.5), (-1.4, 0.01, -0.9), (-2.8, 0.01, -0.6)], 6), 0.007, BLACK, 5)   # mains lead to the wall
        return
    # knocked onto its side, gear spilled
    with b.at(ct['x'] - 0.3, 0.36, ct['z'] + 0.3, ry=0.5, rz=PI / 2 - 0.05):
        w, d, h = ct['sx'], ct['sz'], ct['h']
        mk = b.since()
        for sx in (-1, 1):
            for sz in (-1, 1): b.cyl(sx * (w / 2 - 0.025), 0.1, sz * (d / 2 - 0.025), 0.014, h - 0.1, CHROME, 8); b.ball(sx * (w / 2 - 0.025), 0.05, sz * (d / 2 - 0.025), 0.04, BLACK, 8)
        for y in (0.26, 0.59, h - 0.012): b.box(0, y, 0, w, 0.022, d, STEEL.k(0.8))
        with b.at(0, 0.272, -0.2, ry=PI / 2): I.unit(b, 0.42, 0.2, 0.4, 3, dead=True)
        b.warp(mk, lambda p: (p.x, p.y, p.z + 0.06 * math.sin(p.y * 4) * p.y))
    with b.at(ct['x'] + 0.3, 0, ct['z'] - 0.5, ry=0.8): I.unit(b, 0.46, 0.22, 0.42, 2, dead=True)
    with b.at(ct['x'] - 0.2, 0.2, ct['z'] - 0.7, ry=2.0, rz=PI / 2): I.unit(b, 0.4, 0.14, 0.4, 1, dead=True)
    with b.at(ct['x'] + 0.5, 0.06, ct['z'] + 0.9, ry=1.0, rx=-PI / 2 + 0.1): riddled(0.44, 0.33, 0.035, P('#2a2d2e', 'satin'), R, 5, 0.2)
    for i in range(6):
        a = R.uniform(0, 6.3)
        b.tube(spline([(ct['x'] - 0.5, 0.3, ct['z'] + 0.2), (ct['x'] - 0.2, 0.02, ct['z'] + R.uniform(-0.3, 0.5)), (ct['x'] + 0.6 * math.cos(a), 0.012, ct['z'] + 0.8 * math.sin(a)), (ct['x'] + 0.9 * math.cos(a + 0.5), 0.012, ct['z'] + math.sin(a + 0.5))], 5), 0.005, [BLACK, P('#6a6c66')][i % 2], 4)
    splinters(R, ct['x'], 0, ct['z'], 0.9, 1.0, 30, STEEL, 0.1)


def breach(R, w, h, m=WALL):
    """A wall panel blown open in the XY plane. The wall behind stays whole, so the cavity is painted dark
    and framed by a ragged lip of broken board that stands proud of it."""
    k = 14 if b.lo else 26; inner, outer = [], []
    ph = R.uniform(0, 6)
    for i in range(k):
        a = i * 2 * PI / k; f = 0.62 + 0.16 * math.sin(a * 2 + ph) + 0.1 * math.sin(a * 5 + ph * 2) + R.uniform(-0.12, 0.12)
        c, s_ = math.cos(a) * w / 2, math.sin(a) * h / 2
        inner.append((c * f, s_ * f)); g = f + R.uniform(0.12, 0.3); outer.append((c * g, s_ * g))
    # cavity: black in the middle, a little lighter toward the rim
    V = [(0, 0, 0.006)] + [(x, y, 0.006) for x, y in inner]
    b.emit(V, [(0, 1 + i, 1 + (i + 1) % k) for i in range(k)], P('#1c1e1c', 'matte'), cols=[0.25] + [1.0] * k)
    # studs and cable seen through the hole, kept flat against it
    for s_ in (-0.14, 0.12):
        x = s_ * w + R.uniform(-0.03, 0.03)
        b.quad((x - 0.02, -h * 0.24, 0.009), (x + 0.02, -h * 0.24, 0.009), (x + 0.02, h * 0.24, 0.009), (x - 0.02, h * 0.24, 0.009), STEEL.k(0.35))
    b.tube(spline([(-w * 0.28, h * 0.12, 0.012), (-w * 0.1, -h * 0.16, 0.05), (w * 0.12, -h * 0.08, 0.03), (w * 0.28, h * 0.14, 0.012)], 5), 0.008, BLACK, 4)
    b.tube(spline([(w * 0.05, h * 0.25, 0.012), (w * 0.08, 0, 0.08), (0, -h * 0.5, 0.1)], 5), 0.006, P('#5a5040'), 4)
    # lip: crumbled gypsum sloping from the wall up to the broken edge, then down into the dark
    V, C, F = [], [], []
    for i in range(k):
        (ox, oy), (ix, iy) = outer[i], inner[i]; t = R.uniform(0.012, 0.035)
        V += [(ox, oy, 0.002), (ix, iy, t), (ix * 0.97, iy * 0.97, 0.006)]; C += [1.0, 1.25, 0.5]
    for i in range(k):
        a, c = i * 3, ((i + 1) % k) * 3
        F += [(a, c, c + 1, a + 1), (a + 1, c + 1, c + 2, a + 2)]
    b.emit(V, F, CORE, cols=C)
    # flaps hanging out
    for i in range(0, k, 3):
        (ax, ay), (bx, by) = inner[i], inner[(i + 1) % k]
        f = R.uniform(0.55, 0.85); o = R.uniform(0.02, 0.14)
        tip = ((ax + bx) / 2 * f, (ay + by) / 2 * f - R.uniform(0, 0.05), 0.02 + o)
        b.emit([(ax, ay, 0.025), (bx, by, 0.025), tip], [(0, 1, 2), (1, 0, 2)], CORE if i % 2 else m)


def scars():
    """What the gun leaves in the shell of the room."""
    R = random.Random(26)
    for (x, y, z, ry, w, h) in ((-2.6, 1.7, z1, PI, 1.1, 0.75), (-0.9, 2.1, z1, PI, 0.9, 0.7), (0.9, 1.6, z1, PI, 1.15, 0.75), (2.9, 1.9, z1, PI, 1.0, 0.75), (3.6, 1.1, z1, PI, 0.8, 0.6),
                                (x0, 1.7, -0.6, PI / 2, 1.1, 0.75), (x0, 1.9, 1.4, PI / 2, 0.9, 0.7), (x1, 1.8, -1.0, -PI / 2, 1.1, 0.75), (x1, 1.6, -4.4, -PI / 2, 0.9, 0.7)):
        with b.at(x, y, z, ry=ry): breach(R, w, h)
        nx, nz = math.sin(ry), math.cos(ry)
        for _ in range(5 if b.lo else 14):
            o = R.uniform(0.1, 1.0); t = R.uniform(-0.7, 0.7)
            px, pz = x + nx * o + nz * t, z + nz * o + nx * t
            if pz > cz_limit(px): continue
            with b.at(px, 0.012, pz, ry=R.uniform(0, 6), rx=-PI / 2 + R.uniform(-0.2, 0.2)): b.slab(jag(R.uniform(0.05, 0.2), R.uniform(0.04, 0.14), R, 0.3, 8), 0.015, WALL if R.random() < 0.6 else CORE)
    # ceiling boards hanging loose and dangling cable
    for (x, z, a) in ((-1.6, -0.2, 0.9), (1.5, 0.6, 1.2), (0.4, -2.6, 0.7), (-2.0, -3.0, 1.3)):
        with b.at(x, H + 0.11, z, ry=R.uniform(0, 6)):
            b.floor(-0.6, 0, 0.6, 0.9, 0, P('#0b0c0c', 'matte'), down=True)
            with b.at(0, 0, 0, rx=a):
                with b.at(0, 0, 0.45, rx=-PI / 2): b.slab(jag(1.2, 0.9, R, 0.25), 0.015, CEIL)
            for k in range(2): b.tube(spline([(R.uniform(-0.4, 0.4), 0, 0.4), (R.uniform(-0.3, 0.3), -0.4, 0.5), (R.uniform(-0.3, 0.3), -0.7 - k * 0.2, 0.45)], 5), 0.007, BLACK, 4)
    # strips of glazing bead peeled off the mullions
    for i, px in enumerate((-1.5, 0.5, 1.5)):
        with b.at(px, 0, bay['z'] + 0.08):
            b.tube(spline([(0, 2.6, 0), (0.04, 2.0, 0.1), (0.15 * (i - 1 or 1), 1.5, 0.35), (0.2 * (i - 1 or 1), 1.2, 0.4)], 4), 0.012, DARK, 5, True)


def cz_limit(x):
    cr = O['credenza']
    return cr['z'] - cr['sz'] / 2 if abs(x - cr['x']) < cr['sx'] / 2 else z1


GROUPS = [('lamps', lamps), ('desk', desk), ('sofa', sofa), ('cart', cart), ('credenza', credenza)]
for name, fn in GROUPS:
    b.tiers(name, lambda lo: fn(False))
# The wrecked twins go to a file of their own that only gov-air loads.
shell_b = b
b = B('wreck', micro=0.004, least=0.02)
for name, fn in GROUPS:
    b.tiers(name + '_x', lambda lo: fn(True))
b.tiers('scars', lambda lo: scars())
# Occluders for the wreck's own bake: floor and walls of the room.
room = [((x0, 0, z0 - 2), (x1, 0, z0 - 2), (x1, 0, z1), (x0, 0, z1)), ((x0, 0, z1), (x1, 0, z1), (x1, H, z1), (x0, H, z1)),
        ((x0, 0, z0), (x0, 0, z1), (x0, H, z1), (x0, H, z0)), ((x1, 0, z0), (x1, 0, z1), (x1, H, z1), (x1, H, z0))]
names = [n + '_x' for n, _ in GROUPS] + ['scars']
b.finish(ao=dict(dist=0.8, rays=14, k=0.7, groups=[names, [n + '_hi' for n in names]]), occluders=room)
b = shell_b
b.part('static')


# wall fittings and wear, kept sparse in this clean room
b.wmark('vent', x0, 2.75, 1.6, PI / 2, 0.7); b.wmark('vent', x1, 2.75, -4.6, -PI / 2, 0.7)
for (x, z, ry) in ((x0, -0.05, PI / 2), (x0, -4.9, PI / 2), (3.2, z1, PI)):
    with b.at(x, 0.3, z, ry=ry):
        b.box(0, 0, 0.005, 0.08, 0.12, 0.01, P('#8a948c'))
        for yy in (-0.025, 0.025): b.box(0, yy, 0.011, 0.035, 0.03, 0.004, BLACK)
b.fmark('scuff', 3.9, 0.004, D['z'], 1.2, 1.2, 0.4, SOFT); b.fmark('scuff', -2.4, 0.004, -3.2, 1.2, 1.4, 1.2, SOFT)
b.wmark('scuff', x1, 0.35, dz0 - 0.5, -PI / 2, 0.8, 0.4, SOFT)

b.part('door', solo=1)   # hinge at origin, leaf extends toward +Z... built along X then turned
with b.at(ry=-PI / 2):
    w = D['w'] - 0.01
    b.mm(0.005, 0.01, -0.025, w, D['h'] - 0.005, 0.025, WALL.k(0.97), bev=0.004)
    for s in (-1, 1):
        b.box(w - 0.08, 1.02, s * 0.04, 0.045, 0.045, 0.03, CHROME, bev=0.01); b.box(w - 0.14, 1.02, s * 0.065, 0.15, 0.022, 0.022, CHROME, bev=0.008)
        b.box(w / 2, 0.13, s * 0.027, w - 0.06, 0.2, 0.004, CHROME)
        for yy in (0.86, 1.64): b.box(w / 2, yy, s * 0.0255, w - 0.02, 0.008, 0.002, CHROME.k(0.3))

# ------------------------------------------------------------------ movable props (origin at base centre, facing +Z)
b.tiers('chair', lambda lo: I.chair(b, lo=lo), solo=1, aod=0.25)
b.tiers('tray', lambda lo: I.tray(b), solo=1, aod=0.12)
b.tiers('cuff', lambda lo: I.cuff(b), solo=1, aod=0.03)
b.part('link', solo=1, noao=1); I.link(b)
b.part('pad', solo=1, noao=1); I.pad(b)
b.part('syringe', solo=1, noao=1); I.injector(b)

whole = [n for n, _ in GROUPS]; hi = [n + '_hi' for n in whole]; shell = ['static', 'floor', 'cove']
solo = [[n] for n in b.order if b.meta[n].get('solo')]
b.finish(ao=dict(dist=1.2, rays=20, k=0.7, groups=[shell + hi, *solo], also=[dict(groups=[shell + whole], only=whole)]))
