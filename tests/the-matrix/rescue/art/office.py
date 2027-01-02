"""gov-office: the executive office, its corridor and furniture."""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *

Lo = layout(); O = Lo['OFFICE']; bay = O['bay']; C = O['corr']; D = O['door']
b = B('office', micro=0.005, least=0.01); R = random.Random(4)
SOFT = T('marks', 1, '#ffffff', tag='soft', ao=False, noocc=1, opacity=0.5)
x0, x1, z0, z1, H, CV = O['x0'], O['x1'], O['z0'], O['z1'], O['h'], O['cove']

WALL = T('panel', 2.0, '#84968a'); CEIL = T('panel', 2.0, '#98a69c'); GAP = P('#2a302c', 'matte')
CARPET = T('carpet', 1.5, '#c8ccc8'); STONE = T('marble', 2.5, '#9aa49e'); WOOD = T('wood', 1.2)
LEATHER = T('leather', 0.6, '#2c2e2e'); CHROME = P('#c9cfcc', 'chrome'); STEEL = P('#8d9492', 'metal'); DARK = P('#23272a', 'metal')
BRONZE = P('#2a2a26', 'metal'); BLACK = P('#141616', 'satin'); GLOW = P('#d8f0e4', 'glow'); WARM = P('#fff0d0', 'glow')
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
def floorlamp(x, z):
    b.lathe([(0.16, 0), (0.16, 0.015), (0.14, 0.03), (0.02, 0.035)], DARK, 20, x, 0, z)
    b.cyl(x, 0.03, z, 0.012, 1.5, DARK, 8)
    shade(x, 1.42, z, 0.2, 0.3)

def shade(x, y, z, r, h):
    b.lathe([(r, 0), (r, h * 0.2)], BLACK, 24, x, y, z); b.lathe([(r, h * 0.3), (r, h)], BLACK, 24, x, y, z)
    b.lathe([(r - 0.004, h * 0.2), (r - 0.004, h * 0.3)], WARM, 24, x, y, z)
    for i in range(24):
        a = 2 * PI * i / 24
        with b.at(x + math.cos(a) * r, y + h * 0.25, z + math.sin(a) * r, ry=-a): b.box(0, 0, 0, 0.006, h * 0.1, r * 0.13, BLACK)
    b.lathe([(r - 0.01, h), (r - 0.01, 0)], P('#c8b898', 'glow'), 24, x, y, z)
    for yy in (0, h): b.lathe([(r - 0.004, yy - 0.006), (r + 0.005, yy - 0.004), (r + 0.005, yy + 0.004), (r - 0.004, yy + 0.006)], CHROME, 24, x, y, z)

for x, z in O['lamps']: floorlamp(x, z)

# credenza
cr = O['credenza']; cx0, cx1, cz0, cz1 = cr['x'] - cr['sx'] / 2, cr['x'] + cr['sx'] / 2, cr['z'] - cr['sz'] / 2, z1
b.mm(cx0 + 0.05, 0, cz0 + 0.06, cx1 - 0.05, 0.1, cz1, GAP, skip='yZ')
b.mm(cx0, 0.1, cz0 + 0.02, cx1, cr['h'] - 0.05, cz1, WOOD, skip='Z')
for i in range(8):
    w = cr['sx'] / 8; b.jit(); b.mm(cx0 + i * w + 0.004, 0.11, cz0, cx0 + (i + 1) * w - 0.004, cr['h'] - 0.06, cz0 + 0.02, WOOD, bev=0.004, skip='Z')
    b.box(cx0 + i * w + (w - 0.06 if i % 2 == 0 else 0.06), 0.62, cz0 - 0.01, 0.012, 0.16, 0.02, CHROME)
b.uvoff = (0, 0); b.mm(cx0 - 0.02, cr['h'] - 0.05, cz0 - 0.02, cx1 + 0.02, cr['h'], cz1, STONE, bev=0.008, skip='Z')
# bar lamp
top = cr['h']; lx, lz = cr['x'], cr['z'] + 0.05
b.blk(lx, top, lz, 1.1, 0.04, 0.16, DARK, bev=0.008)
for s in (-0.4, 0.4): b.cyl(lx + s, top + 0.04, lz, 0.008, 0.3, CHROME, 8)
with b.at(lx - 0.9, top + 0.36, lz, rz=-PI / 2):
    b.lathe([(0, 0), (0.035, 0), (0.04, 0.01), (0.04, 1.79), (0.035, 1.8), (0, 1.8)], DARK, 16)
    b.lathe([(0.041, 0.88), (0.041, 0.92)], CHROME, 16)
b.box(lx, top + 0.325, lz - 0.01, 1.7, 0.012, 0.03, WARM)
for s in (-1, 1):
    x = cr['x'] + s * 2.15
    b.lathe([(0.09, 0), (0.09, 0.02), (0.01, 0.03)], DARK, 16, x, top, lz); b.cyl(x, top, lz, 0.01, 0.4, DARK, 8); shade(x, top + 0.33, lz, 0.14, 0.22)
# a few books and an object
for i in range(5): b.blk(lx + 1.2 + i * 0.045, top, lz, 0.04, 0.26 + (i % 3) * 0.02, 0.2, P(['#3a2a24', '#26302c', '#4a4438', '#1e2228', '#5a5040'][i], 'matte'), bev=0.003)
b.lathe([(0.05, 0), (0.09, 0.08), (0.08, 0.2), (0.04, 0.28), (0.045, 0.32), (0.035, 0.32), (0.03, 0.25)], P('#20282a', 'gloss'), 20, lx - 1.35, top, lz)
with b.fine(0):
    for i in range(5): b.box(lx + 1.2 + i * 0.045, top + 0.2, lz - 0.101, 0.03, 0.012, 0.004, P('#a08a50', 'metal'))
    # decanter and tumblers on a tray
    with b.at(lx - 1.75, top, lz - 0.05):
        b.box(0, 0.008, 0, 0.4, 0.016, 0.26, CHROME)
        b.lathe([(0, 0.016), (0.06, 0.016), (0.065, 0.1), (0.02, 0.17), (0.018, 0.24), (0.03, 0.26), (0, 0.29)], P('#5a3a18', 'gloss'), 14, -0.09, 0, 0)
        for k in range(3): b.lathe([(0, 0.016), (0.03, 0.016), (0.036, 0.1), (0.032, 0.1), (0.027, 0.03), (0, 0.03)], P('#7a8a86', 'gloss'), 12, 0.04 + (k % 2) * 0.09, 0, -0.05 + (k // 2) * 0.1)
    for i in range(3): b.blk(lx + 1.7, top + i * 0.035, lz, 0.28 - i * 0.02, 0.033, 0.2, P(['#2a3034', '#4a3a30', '#3a4038'][i], 'matte'))

def scr(i, w, h, x=0, y=0, z=0):
    """Screen quad facing +Z showing cell i of the 2x2 screen atlas."""
    u, v = (i % 2) * 0.5, 0.5 - (i // 2) * 0.5
    b.quad((x - w / 2, y - h / 2, z), (x + w / 2, y - h / 2, z), (x + w / 2, y + h / 2, z), (x - w / 2, y + h / 2, z), SCREEN, uv=(u + 0.01, v + 0.01, u + 0.49, v + 0.49))

def laptop(i):
    b.box(0, 0.015, 0, 0.36, 0.03, 0.27, BLACK, bev=0.006)
    b.box(0, 0.031, -0.02, 0.3, 0.004, 0.12, P('#30343a'))
    for k in range(5): b.box(0, 0.034, -0.07 + k * 0.024, 0.29, 0.003, 0.016, P('#1c1e20'))
    b.box(0, 0.031, 0.09, 0.07, 0.003, 0.05, P('#30343a'))
    with b.at(0, 0.03, -0.13, rx=-0.22):
        b.box(0, 0.13, 0, 0.36, 0.26, 0.014, BLACK, bev=0.005); scr(i, 0.31, 0.22, 0, 0.135, 0.0075)

def crt(i):
    b.box(0, 0.02, 0, 0.26, 0.04, 0.24, P('#2a2c2c'), bev=0.01)
    b.box(0, 0.22, 0.08, 0.42, 0.36, 0.12, P('#2a2c2c'), bev=0.015)
    b.loft([[(x, y + 0.22, 0.03) for x, y in rrect(0.4, 0.34, 0.03, 2)][::-1], [(x, y + 0.22, -0.25) for x, y in rrect(0.24, 0.2, 0.04, 2)][::-1]], P('#2a2c2c'), cap1=True, smooth=40)
    scr(i, 0.34, 0.27, 0, 0.23, 0.142)

def execchair():
    for k in range(5):
        with b.at(ry=k * 2 * PI / 5):
            b.box(0, 0.08, 0.16, 0.04, 0.03, 0.32, CHROME, bev=0.008); b.ball(0, 0.03, 0.3, 0.03, BLACK, 8)
    b.cyl(0, 0.08, 0, 0.025, 0.3, CHROME, 10)
    b.rbox(0, 0.41, 0, 0.52, 0.1, 0.5, 0.04, LEATHER, bulge=0.01)
    with b.at(0, 0.45, -0.25, rx=-0.15):
        for k in range(4): b.rbox(0, 0.1 + k * 0.16, 0, 0.5, 0.165, 0.1, 0.04, LEATHER, bulge=0.01)
        b.box(0, 0.3, -0.055, 0.46, 0.62, 0.02, LEATHER)
    for s in (-1, 1):
        b.tube(bend([(s * 0.27, 0.4, -0.15), (s * 0.29, 0.62, -0.15), (s * 0.29, 0.62, 0.15), (s * 0.27, 0.4, 0.15)], 0.05), 0.012, CHROME)
        b.rbox(s * 0.29, 0.64, 0, 0.06, 0.03, 0.26, 0.012, LEATHER, 2)

# desk
dk = O['desk']
with b.at(dk['x'], 0, dk['z'], ry=PI / 2):   # local +Z faces into the room
    w, d, h = dk['sz'], dk['sx'], dk['h']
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
    b.mm(-0.4, h, -0.4, 0.4, h + 0.005, 0.05, LEATHER)
    with b.at(0, h + 0.005, -0.2, ry=PI): laptop(0)
    with b.at(0.6, h, 0.05, ry=PI + 0.4): crt(1)
    # desk lamp
    b.cyl(-0.8, h, 0.2, 0.08, 0.02, DARK); b.tube([(-0.8, h, 0.2), (-0.85, h + 0.3, 0.25), (-0.7, h + 0.45, 0.1)], 0.008, CHROME)
    b.lathe([(0.07, 0), (0.03, 0.1), (0, 0.11)], DARK, 14, -0.7, h + 0.38, 0.1)
    # phone, papers, pen cup
    b.box(-0.55, h + 0.03, -0.2, 0.2, 0.06, 0.22, BLACK, bev=0.01); b.rbox(-0.6, h + 0.075, -0.2, 0.05, 0.04, 0.22, 0.015, BLACK, 2)
    for k in range(6):
        with b.at(0.75 + R.uniform(-0.02, 0.02), h + 0.004 * k, -0.3, ry=R.uniform(-0.1, 0.1)): b.box(0, 0.002, 0, 0.21, 0.004, 0.29, P('#c8ccc4', 'matte'))
    b.cyl(-0.35, h, 0.25, 0.035, 0.1, DARK, 12)
    b.fmark('paper', 0.75, h + 0.025, -0.3, 0.36, 0.36, 0.05)
    with b.fine(0):
        for k in range(4): b.rod((-0.35 + 0.012 * math.cos(k * 1.7), h + 0.05, 0.25 + 0.012 * math.sin(k * 1.7)), (-0.35 + 0.03 * math.cos(k * 1.7), h + 0.16, 0.25 + 0.03 * math.sin(k * 1.7)), 0.004, [CHROME, BLACK, P('#6a1c16'), CHROME][k], 5)
        for i in range(3):
            for j in range(4): b.box(-0.53 + i * 0.025, h + 0.062, -0.25 + j * 0.028, 0.018, 0.006, 0.018, P('#8a8e8a'))
        with b.at(0.3, h + 0.005, -0.05, ry=0.3): b.box(0, 0.006, 0, 0.23, 0.012, 0.31, P('#6a5c40', 'matte')); b.box(0.01, 0.013, 0, 0.2, 0.003, 0.28, P('#c8ccc4', 'matte'))
        b.lathe([(0, 0), (0.03, 0), (0.04, 0.12), (0.042, 0.12), (0.042, 0.125), (0, 0.13)], P('#b8b4a8', 'matte'), 12, -0.95, h, -0.25)   # coffee cup
        b.box(0.95, h + 0.02, 0.3, 0.05, 0.04, 0.14, BLACK)   # stapler
        b.box(0.0, h + 0.03, 0.38, 0.3, 0.06, 0.04, WOOD)     # name block
with b.at(-4.15, 0, dk['z'], ry=PI / 2): execchair()

# sofa
sf = O['sofa']
with b.at(sf['x'], 0, sf['z'], ry=-PI / 2):
    w, d = sf['sz'], sf['sx']
    for sx in (-1, 1):
        for sz in (-1, 1): b.cyl(sx * (w / 2 - 0.08), 0, sz * (d / 2 - 0.08), 0.02, 0.12, CHROME, 8)
    b.box(0, 0.2, 0, w, 0.16, d, LEATHER, bev=0.02, seg=2)
    for s in (-1, 1):
        b.rbox(s * (w / 2 - 0.09), 0.45, 0, 0.18, 0.36, d, 0.04, LEATHER)
        b.rbox(s * (w / 4 - 0.045), 0.36, 0.08, w / 2 - 0.19, 0.16, d - 0.2, 0.05, LEATHER, bulge=0.015)
        with b.at(s * (w / 4 - 0.045), 0.62, -d / 2 + 0.2, rx=-0.18): b.rbox(0, 0, 0, w / 2 - 0.19, 0.42, 0.16, 0.06, LEATHER, bulge=0.02)
    b.rbox(0, 0.5, -d / 2 + 0.07, w, 0.5, 0.14, 0.04, LEATHER)
    with b.fine(0):   # piping along the cushions
        cw, cd = w / 2 - 0.19, d - 0.2
        for s in (-1, 1):
            cx_ = s * (w / 4 - 0.045)
            for yy in (0.31, 0.415): b.tube([(px_, yy, pz_) for px_, pz_ in rrect(cw - 0.01, cd - 0.01, 0.05, 3, cx_, 0.08)], 0.005, LEATHER.k(1.6), 4, closed=True)
            with b.at(cx_, 0.62, -d / 2 + 0.2, rx=-0.18): b.tube([(px_, py_, 0.06) for px_, py_ in rrect(cw - 0.02, 0.4, 0.06, 3)], 0.005, LEATHER.k(1.6), 4, closed=True)
# side table
with b.at(4.1, 0, -0.9):
    b.cyl(0, 0, 0, 0.2, 0.02, CHROME, 20); b.cyl(0, 0, 0, 0.02, 0.5, CHROME, 8); b.cyl(0, 0.5, 0, 0.3, 0.03, STONE, 28, bev=0.008)
    with b.fine(0):
        for i in range(3):
            with b.at(-0.05, 0.53 + i * 0.008, 0.05, ry=0.3 + i * 0.25): b.box(0, 0.004, 0, 0.21, 0.008, 0.28, P(['#5a5e5c', '#7a7468', '#3a4448'][i], 'satin'))
        b.lathe([(0, 0), (0.05, 0), (0.07, 0.025), (0.06, 0.025), (0.045, 0.01), (0, 0.01)], P('#1a2022', 'gloss'), 16, 0.12, 0.53, -0.12)

# instrument trolley
ct = O['cart']
with b.at(ct['x'], 0, ct['z']):
    w, d, h = ct['sx'], ct['sz'], ct['h']
    for sx in (-1, 1):
        for sz in (-1, 1):
            b.cyl(sx * (w / 2 - 0.02), 0.08, sz * (d / 2 - 0.02), 0.014, h - 0.08, CHROME, 8)
            b.ball(sx * (w / 2 - 0.02), 0.04, sz * (d / 2 - 0.02), 0.04, BLACK, 8)
    b.box(0, h - 0.015, 0, w, 0.03, d, P('#1a1c1c', 'matte'), bev=0.005)
    b.box(0, 0.3, 0, w - 0.04, 0.02, d - 0.04, STEEL, bev=0.004)
    b.tube(bend([(-w / 2 + 0.02, h, d / 2 - 0.02), (-w / 2 + 0.02, h + 0.08, d / 2 + 0.06), (w / 2 - 0.02, h + 0.08, d / 2 + 0.06), (w / 2 - 0.02, h, d / 2 - 0.02)], 0.04), 0.012, CHROME)
    # monitor unit on the lower shelf and an amplifier
    b.blk(0, 0.31, 0.1, 0.45, 0.2, 0.5, P('#3a3e40'), bev=0.01)
    for k in range(6): b.box(0.228, 0.36 + (k % 2) * 0.08, -0.08 + (k // 2) * 0.12, 0.01, 0.02, 0.06, P('#40ff90' if k % 3 else '#ffb040', 'glow'))
    b.blk(0, 0.31, -0.35, 0.4, 0.28, 0.25, P('#8a8e8a'), bev=0.01)
    with b.fine(0):
        with b.at(0.2, 0.45, -0.35, ry=PI / 2):
            for k in range(3):
                with b.at(-0.07 + k * 0.07, -0.06, 0, rx=PI / 2): b.cyl(0, 0, 0, 0.018, 0.02, BLACK, 10)
            b.box(0, 0.05, 0.003, 0.18, 0.07, 0.006, BLACK); b.box(-0.04, 0.05, 0.007, 0.06, 0.04, 0.004, P('#40ff90', 'glow'))
        with b.at(0.225, 0.41, 0.1, ry=PI / 2): b.mark('vent', 0.17, 0, 0.003, 0.14)
        b.tube(spline([(0.2, 0.4, -0.3), (0.3, 0.36, -0.25), (0.3, 0.34, -0.1), (0.2, 0.45, -0.12)], 5), 0.006, BLACK, 5)
        b.tube(spline([(-0.2, 0.5, -0.35), (-0.36, 0.3, -0.4), (-0.5, 0.01, -0.5), (-1.4, 0.01, -0.9), (-2.8, 0.01, -0.6)], 6), 0.007, BLACK, 5)   # mains lead to the wall
    # pole-mounted screen
    b.cyl(-w / 2 + 0.05, h, -d / 2 + 0.05, 0.012, 0.45, CHROME, 8)
    with b.at(-w / 2 + 0.08, h + 0.5, -d / 2 + 0.08, ry=PI / 2 + 0.5):
        b.box(0, 0, 0, 0.4, 0.3, 0.05, BLACK, bev=0.01); scr(2, 0.36, 0.26, 0, 0, 0.026)

# wall fittings and wear, kept sparse in this clean room
b.wmark('vent', x0, 2.75, 1.6, PI / 2, 0.7); b.wmark('vent', x1, 2.75, -4.6, -PI / 2, 0.7)
for (x, z, ry) in ((x0, -0.05, PI / 2), (x0, -4.9, PI / 2), (3.2, z1, PI)):
    with b.at(x, 0.3, z, ry=ry):
        b.box(0, 0, 0.005, 0.08, 0.12, 0.01, P('#8a948c'))
        for yy in (-0.025, 0.025): b.box(0, yy, 0.011, 0.035, 0.03, 0.004, BLACK)
b.fmark('scuff', 3.9, 0.004, D['z'], 1.2, 1.2, 0.4, SOFT); b.fmark('scuff', -2.4, 0.004, -3.2, 1.2, 1.4, 1.2, SOFT)
b.wmark('scuff', x1, 0.35, dz0 - 0.5, -PI / 2, 0.8, 0.4, SOFT)

# ------------------------------------------------------------------ movable props (origin at base centre, facing +Z)
b.part('chair', solo=1)
def tubechair():
    for s in (-1, 1):
        x = s * 0.24
        b.tube(bend([(x, 0, 0.24), (x, 0.42, 0.2), (x, 0.42, -0.2), (x, 0, -0.26)], 0.06), 0.013, CHROME, 10, True)
        b.tube(spline([(x, 0.42, -0.2), (x * 1.08, 0.6, -0.2), (x * 1.12, 0.66, 0.0), (x * 1.1, 0.62, 0.18), (x, 0.44, 0.2)], 5), 0.012, CHROME, 8)
        b.rbox(x * 1.12, 0.672, 0.0, 0.045, 0.018, 0.2, 0.008, LEATHER, 2)
        b.tube([(x, 0.42, -0.2), (x * 0.9, 0.6, -0.25), (x * 0.85, 0.86, -0.3)], 0.012, CHROME, 8)
    b.rod((-0.24, 0.41, 0.18), (0.24, 0.41, 0.18), 0.012, CHROME); b.rod((-0.24, 0.41, -0.18), (0.24, 0.41, -0.18), 0.012, CHROME)
    b.rbox(0, 0.425, 0.0, 0.46, 0.05, 0.44, 0.02, LEATHER, bulge=0.005)
    with b.at(0, 0.72, -0.265, rx=-0.2):
        holes = [circle(0.017, 10, (i - 2) * 0.065, (j - 1.5) * 0.06) for i in range(5) for j in range(4)]
        holes.append(rrect(0.2, 0.03, 0.014, 3, 0, 0.15))
        b.slab(rrect(0.42, 0.36, 0.06, 4, 0, 0.02), 0.008, STEEL, holes=holes)
tubechair()

b.part('door', solo=1)   # hinge at origin, leaf extends toward +Z... built along X then turned
with b.at(ry=-PI / 2):
    w = D['w'] - 0.01
    b.mm(0.005, 0.01, -0.025, w, D['h'] - 0.005, 0.025, WALL.k(0.97), bev=0.004)
    for s in (-1, 1):
        b.box(w - 0.08, 1.02, s * 0.04, 0.045, 0.045, 0.03, CHROME, bev=0.01); b.box(w - 0.14, 1.02, s * 0.065, 0.15, 0.022, 0.022, CHROME, bev=0.008)
        b.box(w / 2, 0.13, s * 0.027, w - 0.06, 0.2, 0.004, CHROME)
        for yy in (0.86, 1.64): b.box(w / 2, yy, s * 0.0255, w - 0.02, 0.008, 0.002, CHROME.k(0.3))

b.part('tray', solo=1)
with b.at(ry=PI / 2):
    b.box(0, 0.004, 0, 0.9, 0.008, 0.5, P('#101212', 'matte'))
    # vial rack
    with b.at(-0.3, 0.008, 0):
        hs = [circle(0.022, 12, (i - 1) * 0.06, (j - 1.5) * 0.07) for i in range(3) for j in range(4)]
        with b.at(0, 0.06, 0, rx=-PI / 2): b.slab(rrect(0.2, 0.32, 0.02, 3), 0.006, STEEL, holes=hs)
        b.box(0, 0.004, 0, 0.2, 0.008, 0.32, STEEL)
        for sx in (-1, 1):
            for sz in (-1, 1): b.cyl(sx * 0.09, 0, sz * 0.15, 0.006, 0.07, CHROME, 8)
        for i in range(3):
            for j in range(4):
                if (i + j) % 3 == 2: continue
                vx, vz = (i - 1) * 0.06, -(j - 1.5) * 0.07
                b.lathe([(0, 0.008), (0.018, 0.008), (0.018, 0.05)], P('#6a3a10', 'gloss'), 12, vx, 0, vz)
                b.lathe([(0.018, 0.05), (0.018, 0.07), (0.012, 0.08)], P('#9aa8a0', 'gloss'), 12, vx, 0, vz)
                b.cyl(vx, 0.08, vz, 0.015, 0.018, CHROME, 12, bev=0.003)
    # kidney dishes with syringes
    for k, zz in enumerate((-0.12, 0.12)):
        with b.at(0.0, 0.008, zz):
            b.box(0, 0.003, 0, 0.26, 0.006, 0.16, CHROME)
            for s in (-1, 1): b.box(0, 0.015, s * 0.08, 0.26, 0.03, 0.005, CHROME); b.box(s * 0.13, 0.015, 0, 0.005, 0.03, 0.16, CHROME)
            for q in range(3):
                with b.at(-0.1, 0.02, -0.045 + q * 0.045, rz=-PI / 2):
                    b.lathe([(0, 0), (0.012, 0), (0.012, 0.004), (0.004, 0.005), (0.004, 0.04), (0.016, 0.042), (0.016, 0.046), (0.011, 0.047)], CHROME, 10)
                    b.cyl(0, 0.047, 0, 0.0105, 0.08, P('#b8c8c0' if q else '#a06020', 'gloss'), 10)
                    for t in range(6): b.cyl(0, 0.055 + t * 0.012, 0, 0.0108, 0.002, BLACK, 10, caps=False)
                    b.lathe([(0.011, 0.127), (0.006, 0.135), (0.003, 0.145), (0.0008, 0.15), (0.0005, 0.2), (0, 0.2)], CHROME, 8)
    # sculpted tools
    with b.at(0.3, 0.012, -0.1, rx=-PI / 2, rz=0.2):
        out = [(-0.13, -0.01), (-0.05, -0.012), (-0.02, -0.03), (0.06, -0.03), (0.09, -0.01), (0.14, -0.004), (0.14, 0.004), (0.09, 0.01), (0.06, 0.03), (-0.02, 0.03), (-0.05, 0.012), (-0.13, 0.01)]
        b.slab(out, 0.008, CHROME, holes=[circle(0.016, 12, 0.0, 0), circle(0.016, 12, 0.045, 0)])
    b.tube(spline([(0.18, 0.02, 0.05), (0.26, 0.025, 0.08), (0.36, 0.02, 0.06), (0.42, 0.02, 0.1)], 6), 0.012, CHROME, 10, True, 0.004)
    b.tube(spline([(0.18, 0.015, 0.16), (0.3, 0.015, 0.18), (0.42, 0.015, 0.15)], 6), 0.006, STEEL, 8, True, 0.002)
    for k in range(8): b.ball(0.24 + k * 0.02, 0.022, 0.172 - abs(k - 3) * 0.002, 0.006, STEEL, 6)


b.finish(ao=dict(dist=1.2, rays=20, k=0.7))
