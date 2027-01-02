"""gov-roof: paved deck, raised helipad, access hut and plant."""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
from roofkit import *

Lo = layout(); F = Lo['ROOF']; PD = F['pad']; HUT = F['hut']
b = B('roof', micro=0.012, least=0.025, most=40); R = random.Random(8)
X, Z0, Z1, PX, PZ0, PY = F['x'], F['z0'], F['z1'], F['pad']['x'], F['pad']['z0'], F['pad']['y']
PAV = T('pavers', 3.6, '#c8ccc4'); PADC = T('concrete', 4, '#b4b8b0')

# ------------------------------------------------------------------ deck
b.part('floor', noshadow=1)
b.floor(-X, Z0, X, Z1, 0, PAV, cell=1.0)
b.floor(-PX, PZ0, PX, Z0, PY, PADC, cell=1.3)
b.part('static')
# expansion strips and drains
for x in (-8, 8): b.box(x, 0.004, (Z0 + Z1) / 2, 0.12, 0.008, Z1 - Z0, COND.k(0.7), skip='y')
for (x, z) in ((-10, 0), (10, -4), (4, 12), (-3, -6)): drain(b, x, z)
weather(b, -14, -10, 14, 14, 0, 40, 3)
patches(b, -15, -9, 15, 15, 0, 26, 3.6, 4)
b.shade('floor', mottle(3, 0.25, 0.3))
# border course and a painted walkway from the hut to the stairs
BRD = T('concrete', 2, '#9a9e96')
b.floor(-X, Z0, -X + 0.5, Z1, 0.004, BRD); b.floor(X - 0.5, Z0, X, Z1, 0.004, BRD); b.floor(-X + 0.5, Z1 - 0.5, X - 0.5, Z1, 0.004, BRD); b.floor(-X + 0.5, Z0, X - 0.5, Z0 + 0.4, 0.004, BRD)
LINE = T('grime', 2, '#a89048')
for s in (-1, 1):
    b.floor(-7 + s * 1.2 - 0.05, Z0 + 2.6, -7 + s * 1.2 + 0.05, 9.5, 0.006, LINE)
    b.floor(5 + s * 1.7 - 0.05, Z0 + 2.6, 5 + s * 1.7 + 0.05, Z0 + 6, 0.006, LINE)
with b.at(-7, 0.006, 0, rx=-PI / 2): b.text('HELIPAD', 0, 0, 0, 0.5, LINE, 0.004)

# parapets: west, south and the short north returns; railing on the east
parapet(b, (-X, Z1), (-X, Z0)); parapet(b, (X, Z1), (-X, Z1)); parapet(b, (-X, Z0), (-PX, Z0)); parapet(b, (PX, Z0), (X, Z0))
for (x, z) in ((-X - 0.2, Z1 + 0.2), (X + 0.2, Z1 + 0.2), (-X - 0.2, Z0 - 0.2), (X + 0.2, Z0 - 0.2)): b.blk(x, -3, z, 0.5, 3.95, 0.5, CON, bev=0.03)
b.mm(X, -3, Z0, X + 0.4, 0.3, Z1, CON, bev=0.03)
railing(b, (X + 0.2, Z0), (X + 0.2, Z1), 0.3, 0.8)
# grime under the copings
for z in range(-10, 16, 5):
    with b.at(-X + 0.005, 0, z, ry=PI / 2): b.decal(8, 0, 0.45, 0, 3, 0.8, WEAR)
for x in range(-12, 16, 6):
    with b.at(x, 0, Z1 - 0.005, ry=PI): b.decal(8, 0, 0.45, 0, 3, 0.8, WEAR)

# ------------------------------------------------------------------ helipad
b.mm(-PX, -3, PZ0, PX, PY - 0.12, Z0, COND, skip='yY')
b.mm(-PX - 0.08, PY - 0.14, PZ0 - 0.08, PX + 0.08, PY - 0.002, Z0 + 0.06, CON, bev=0.02, skip='Y')
for i in range(13): b.box(-12 + i * 2, 0.43, Z0 + 0.004, 0.03, 0.86, 0.01, COND.k(0.6), skip='z')
for x, k in ((-10, 'vent'), (-1, 'vent'), (11, 'vent'), (1.2, 'hatch'), (-10.9, 'warning')):
    b.mark(k, x, 0.45, Z0 + 0.006, 0.7 if k != 'warning' else 0.4)
for x in (-3.5, 9.5, -11.5): b.mark('rust', x, 0.5, Z0 + 0.008, 1.2, 0.7, SOFT)
for x in range(-11, 12, 4): b.decal(8, x, 0.45, Z0 + 0.012, 3, 0.8, WEAR)
# kerb and edge lights
for (a, c) in (((-PX, Z0), (-PX, PZ0)), ((-PX, PZ0), (PX, PZ0)), ((PX, PZ0), (PX, Z0))):
    b.sweep([(-0.25, 0), (0, 0), (0, 0.1), (-0.2, 0.12), (-0.25, 0.08)], [(a[0], PY, a[1]), (c[0], PY, c[1])], CON)
    L = math.dist(a, c)
    for i in range(int(L // 4) + 1):
        t = i / int(L // 4); x, z = a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t
        b.cyl(x * 0.99, PY + 0.1, z, 0.05, 0.12, DARK, 8); b.ball(x * 0.99, PY + 0.26, z, 0.06, P('#60ff90', 'glow'), 8)
    # safety net frame
    ox, oz = (c[1] - a[1]) / L, -(c[0] - a[0]) / L   # left of travel = outside
    for i in range(int(L // 3) + 1):
        t = i / int(L // 3); x, z = a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t
        b.rod((x, PY - 0.3, z), (x + ox * 1.5, PY - 0.1, z + oz * 1.5), 0.03, DARK, 5)
    for k in (0.5, 1.0, 1.5): b.rod((a[0] + ox * k, PY - 0.3 + k * 0.13, a[1] + oz * k), (c[0] + ox * k, PY - 0.3 + k * 0.13, c[1] + oz * k), 0.02, DARK, 4)
# markings
hx, _, hz, _ = F['heli']; WHT = T('grime', 2, '#c8c8bc'); YL = T('grime', 2, '#b09848')
def ringmark(r0, r1, m, n=64):
    for i in range(n):
        a0, a1 = 2 * PI * i / n, 2 * PI * (i + 1) / n
        P_ = lambda r, a: (hx + r * math.cos(a), PY + 0.006, hz - r * math.sin(a))
        b.quad(P_(r0, a0), P_(r1, a0), P_(r1, a1), P_(r0, a1), m)
ringmark(6.2, 6.8, YL); ringmark(8.6, 8.8, WHT)
for (x, z, w, d) in ((-1.2, 0, 0.6, 4), (1.2, 0, 0.6, 4), (0, 0, 1.8, 0.6)): b.floor(hx + x - w / 2, hz + z - d / 2, hx + x + w / 2, hz + z + d / 2, PY + 0.006, WHT)
for s in (-1, 1):
    b.floor(s * 12.2 - 0.15, PZ0 + 0.8, s * 12.2 + 0.15, Z0 - 0.6, PY + 0.006, WHT)
b.floor(-12.35, PZ0 + 0.8, 12.35, PZ0 + 1.1, PY + 0.006, WHT)
for i in range(12):
    x = -11.5 + i * 2
    if any(abs(x - s['x']) < s['w'] / 2 + 0.5 for s in (F['steps'], F['steps2'])): continue
    b.floor(x - 0.5, Z0 - 0.4, x + 0.5, Z0 - 0.15, PY + 0.006, YL)
weather(b, -10, -30, 10, -14, PY + 0.004, 12, 5)
for dz in (-1.35, 1.35): b.fmark('skid', hx + 0.4, PY + 0.014, hz + dz, 5, 1.2, 0, SOFT)
for (x, z) in ((-4.5, -4.5), (4.5, -4.5), (-4.5, 4.5), (4.5, 4.5)):
    b.fmark('drain', hx + x, PY + 0.012, hz + z, 0.35)
for (x, z, a) in ((-8, -26, 0.4), (7, -17, 2.0), (9, -27, 1.1), (-6, -16, 2.6)): b.fmark('crack', x, PY + 0.012, z, 3.5, 3.5, a, SOFT)
b.fmark('tar', 8.5, PY + 0.011, -22, 2.4, 2.0, 0.2, SOFT); b.fmark('hatch', -10.5, PY + 0.012, -21, 1.0)
b.fdecal(9, hx - 1, PY + 0.012, hz, 5, 3, 0.3, WEAR)
# stairs
for s in (F['steps'], F['steps2']):
    n = 6; w, L = s['w'], s['len']
    for i in range(n):
        za = Z0 + L - L * i / n; top = PY * (i + 1) / n
        b.mm(s['x'] - w / 2, 0, Z0, s['x'] + w / 2, top - 0.0, za, CON, bev=0.015, skip='yz')
        b.box(s['x'], top + 0.002, za - 0.05, w - 0.1, 0.006, 0.06, YL, skip='y')
        with b.fine(): b.box(s['x'], top - 0.012, za + 0.002, w - 0.1, 0.03, 0.008, DARK)   # nosing
    for sd in (-1, 1):
        x = s['x'] + sd * (w / 2 + 0.15)
        with b.at(x, 0, Z0, ry=-PI / 2): b.slab([(0, 0), (L + 0.1, 0), (L + 0.1, 0.35), (0.3, PY + 0.25), (0, PY + 0.25)], 0.3, CON, bev=0.02)
        b.tube(bend([(x, PY + 0.25, Z0 + 0.15), (x, PY + 1.0, Z0 + 0.15), (x, 1.1, Z0 + L), (x, 0.35, Z0 + L)], 0.1), 0.025, STEEL, 6)
# windsock and extinguisher trolley at the pad corners
b.cyl(-12.3, PY, -31.3, 0.04, 3.5, STEEL, 8)
for i in range(5):
    with b.at(-12.3, PY + 3.4 - i * 0.05, -31.3, ry=0.5):
        with b.at(0.1 + i * 0.4, 0, 0, rz=-PI / 2): b.cyl(0, 0, 0, 0.25 - i * 0.03, 0.4, P('#d05020' if i % 2 == 0 else '#e0e0d8', 'cloth'), 10, r2=0.22 - i * 0.03, caps=False)
with b.at(12, PY, -13.2):
    b.cyl(0, 0.15, 0, 0.2, 0.9, RED, 14, bev=0.05); b.box(0, 1.1, 0, 0.1, 0.1, 0.1, DARK)
    for s in (-1, 1):
        with b.at(s * 0.25, 0.18, 0, rz=PI / 2): b.cyl(0, -0.03, 0, 0.18, 0.06, BLACK, 12)
    with b.fine():
        b.tube(bend([(-0.22, 0.18, -0.1), (-0.22, 1.2, -0.25), (0.22, 1.2, -0.25), (0.22, 0.18, -0.1)], 0.08), 0.015, DARK, 6)
        b.tube(arc((0, 0.65, -0.24), 0.18, 0, 4 * PI, 24)[:-1], 0.018, BLACK, 5)
        b.cyl(0, 0.6, 0, 0.203, 0.2, P('#c8c8bc', 'matte'), 14, caps=False)

# ------------------------------------------------------------------ access hut
hx0, hx1, hz0, hz1, hh = HUT['x'] - HUT['sx'] / 2, HUT['x'] + HUT['sx'] / 2, HUT['z'] - HUT['sz'] / 2, HUT['z'] + HUT['sz'] / 2, HUT['h']
HM = T('grime', 2.5, '#7a807a'); dw, dh = 1.2, 2.3
b.mm(hx0, 0, hz0 + 1.5, hx1, hh, hz1, HM, skip='y')
b.mm(hx0, 0, hz0, HUT['x'] - dw / 2, hh, hz0 + 1.5, HM, skip='yZ'); b.mm(HUT['x'] + dw / 2, 0, hz0, hx1, hh, hz0 + 1.5, HM, skip='yZ')
b.mm(HUT['x'] - dw / 2, dh, hz0, HUT['x'] + dw / 2, hh, hz0 + 1.5, HM, skip='xX')
b.mm(HUT['x'] - dw / 2 + 0.01, 0, hz0 + 0.25, HUT['x'] + dw / 2 - 0.01, dh - 0.01, hz0 + 1.49, P('#0a0a0a', 'matte'), skip='z')
b.mm(hx0 - 0.2, hh, hz0 - 0.3, hx1 + 0.2, hh + 0.2, hz1 + 0.2, COND, bev=0.03)
b.mm(hx0 - 0.05, 0, hz0 - 0.05, HUT['x'] - dw / 2, 0.25, hz1 + 0.05, COND, skip='y'); b.mm(HUT['x'] + dw / 2, 0, hz0 - 0.05, hx1 + 0.05, 0.25, hz1 + 0.05, COND, skip='y')
# corrugation ribs
with b.sharp():
    RB = HM.k(0.85)
    ribs(b, (hx1, hz0), (hx0, hz0), 0.25, hh, 0.2, RB, skip=lambda u: abs(u - HUT['sx'] / 2) < dw / 2 + 0.1)
    ribs(b, (hx0, hz1), (hx1, hz1), 0.25, hh, 0.2, RB); ribs(b, (hx0, hz0), (hx0, hz1), 0.25, hh, 0.2, RB); ribs(b, (hx1, hz1), (hx1, hz0), 0.25, hh, 0.2, RB)
for (x, z) in ((hx0, hz0), (hx1, hz0), (hx0, hz1), (hx1, hz1)): b.blk(x, 0.25, z, 0.1, hh - 0.25, 0.1, DARKP)
with b.fine():
    b.box(HUT['x'], hh - 0.04, hz0 - 0.03, HUT['sx'], 0.08, 0.06, DARKP)
    for x in (hx0, hx1): b.box(x, hh - 0.04, HUT['z'], 0.1, 0.08, HUT['sz'], DARKP)
    b.tube(bend([(hx0 - 0.08, hh, hz1 - 0.3), (hx0 - 0.08, 0.2, hz1 - 0.3), (hx0 - 0.3, 0.08, hz1 - 0.3)], 0.1), 0.045, GALV, 8)   # downpipe
    for yy in (1.68, 2.72): b.box(hx1 + 0.05, yy, HUT['z'], 0.06, 0.05, 2.1, DARKP)
    for zz in (-1.02, 1.02): b.box(hx1 + 0.05, 2.2, HUT['z'] + zz, 0.06, 1.1, 0.05, DARKP)
b.wmark('warning', hx1 + 0.278, 1.25, hz0 + 0.6, PI / 2, 0.3)
b.wmark('rust', hx1 + 0.035, 1.1, HUT['z'] + 0.3, PI / 2, 1.6, 1.1, SOFT); b.wmark('rust', hx0 - 0.035, 2.2, HUT['z'], -PI / 2, 2.4, 1.6, SOFT)
for s in (-1, 1): b.blk(HUT['x'] + s * (dw / 2 + 0.05), 0, hz0, 0.1, dh + 0.1, 0.14, DARK)
b.box(HUT['x'], dh + 0.05, hz0, dw + 0.2, 0.1, 0.14, DARK)
b.box(HUT['x'], dh + 0.4, hz0 - 0.1, 0.3, 0.15, 0.2, DARK, bev=0.02); b.box(HUT['x'], dh + 0.32, hz0 - 0.12, 0.24, 0.02, 0.14, P('#ffe8c0', 'glow'))
b.box(hx1 + 0.03, 2.2, HUT['z'], 0.04, 1.0, 2.0, LOUV); b.box(hx1 + 0.15, 1.2, hz0 + 0.6, 0.25, 0.7, 0.5, GALV, bev=0.02)
b.tube(bend([(hx1 + 0.15, 0.85, hz0 + 0.6), (hx1 + 0.15, 0.4, hz0 + 0.6), (hx1 + 0.1, 0.4, hz1)], 0.1), 0.03, DARK, 6)
vent(b, HUT['x'] + 1, HUT['z'] + 0.8, hh + 0.2, 0.25, 0.5)
with b.at(HUT['x'], 0, hz0 - 0.04, ry=PI):
    b.decal(6, 0, 2.6, 0, 3.2, 1.6); b.decal(6, 0.9, 1.6, 0.002, 1.4, 2.6); b.decal(6, -0.9, 1.8, 0.002, 1.2, 2.4)
b.fdecal(6, HUT['x'], 0.015, hz0 - 1.2, 4, 3)
b.part('hutleaf', solo=1); steeldoor(b, dw - 0.02, dh - 0.02); b.decal(6, dw / 2, 1.5, 0.04, 1.1, 1.6)
b.part('static')

# ------------------------------------------------------------------ plant (matches colliders)
hvac(b, 12.5, 11, 3, 1.6, 2.2)
duct(b, [(12.5, 0.8, 12.1), (12.5, 0.8, 14.5), (6, 0.8, 14.5), (6, -0.2, 14.5)], 0.8, 0.6)
with b.at(13, 0, 4, ry=PI / 2): hvac(b, 0, 0, 3, 1.1, 1.6)
pipes(b, [(13.8, 0.5, 3.5), (15.3, 0.5, 3.5), (15.3, 0.5, 10), (14, 0.5, 10)], 3, 0.05, 0.14, axis=(0, 1, 0))
with b.at(-13, 0, -3, ry=PI / 2): hvac(b, 0, 0, 2.6, 1.2, 1.8, fans=1)
duct(b, [(-13.9, 0.6, -3), (-15.2, 0.6, -3), (-15.2, 0.6, 3), (-15.2, -0.2, 3)], 0.6, 0.5)
# concrete plinth with crates
b.blk(-12.5, 0, 6, 2.4, 0.5, 1.4, COND, bev=0.03)
crate(b, -13.05, 6, 0.5, 0.05); crate(b, -11.95, 6.05, 0.5, -0.08, (1.0, 0.45, 0.7))
# more cover and clutter around the edges (colliders in sets/gov-roof.js)
sandbags(b, -3.5, -7.5, 5, 4, 0.15); sandbags(b, 10.5, 1.5, 5, 4, PI / 2 + 0.2); sandbags(b, -10, -8, 4, 3, -0.5)
skylight(b, -11.5, 10.5, 3.0, 2.0); skylight(b, 6.5, 11, 3.0, 2.0)
cabinet(b, -3.2, 13.5, 0, PI / 2); cabinet(b, 14.8, -4, 0, -PI / 2, 1.4, 1.6)
tray(b, [(-3.0, 14.2), (-3.0, 15.4), (0.6, 15.4)], 0.2); tray(b, [(14.8, -3), (14.8, 2.5)], 0.2)
turbine(b, 14.8, -6.5); turbine(b, -14.8, -6.5); turbine(b, 4, 13.6)
floodlight(b, -15.5, 15.5, 0, 2.4); floodlight(b, 15.5, 15.5, 0, -2.4); floodlight(b, -15.5, -11.5, 0, 0.8); floodlight(b, 15.5, -11.5, 0, -0.8)
hatch(b, 10.5, 6.5)
crate(b, -14.3, 13.6, 0, 0.3); crate(b, -13.2, 14.3, 0, -0.2, (0.8, 0.5, 0.5)); crate(b, -14.3, 13.6, 0.5, 0.5, (0.8, 0.4, 0.5))
for i, (x, z) in enumerate(((14.8, 13.8), (15.3, 13.0), (-1.5, 14.3))):
    b.cyl(x, 0, z, 0.29, 0.88, P('#3c4a50' if i % 2 else '#5a3a2c', 'satin'), 14, bev=0.02)
    for k in (0.3, 0.6): b.cyl(x, k, z, 0.3, 0.03, DARK, 14, caps=False)
# dressing outside the play area
vent(b, 15.2, -9, 0, 0.3, 1.2); gooseneck(b, -15.2, -9.5, 0, PI / 2); gooseneck(b, 2.2, 15.3, 0, PI); vent(b, -11, 15.2, 0, 0.35, 1.0)
crate(b, 9.5, 15.3, 0, 0.1); crate(b, 9.6, 15.3, 0.5, -0.1, (0.9, 0.4, 0.5))
pipes(b, [(-15.6, 0.3, 8), (-15.6, 0.3, 15.6), (-9, 0.3, 15.6)], 2, 0.06, 0.18, axis=(0, 1, 0))

# ------------------------------------------------------------------ lower roof and crown of the tower
b.part('crown', solo=1, noao=1, nopom=1); b.micro = 0
LOW = -3.2; cx0, cx1, cz0, cz1 = -22, 22, -36, 22
TAR = T('concrete', 6, '#70746e'); SKIN = P('#23282a', 'satin'); RIB = P('#30363a', 'satin')
b.floor(cx0, cz0, cx1, cz1, LOW, TAR)
for (a, c) in (((cx0, cz1), (cx0, cz0)), ((cx0, cz0), (cx1, cz0)), ((cx1, cz0), (cx1, cz1)), ((cx1, cz1), (cx0, cz1))):
    b.wall(c, a, -40, LOW, SKIN)
    b.sweep([(-0.5, 0), (0, 0), (0, 1.2), (-0.5, 1.2)], [(a[0], LOW, a[1]), (c[0], LOW, c[1])], RIB)
    L = math.dist(a, c); n = int(L / 1.6)
    for i in range(n + 1):
        x, z = a[0] + (c[0] - a[0]) * i / n, a[1] + (c[1] - a[1]) * i / n
        b.box(x, LOW - 19, z, 0.5, 41, 0.5, RIB, skip='y')
for (a, c) in (((-X, Z1), (-X, Z0)), ((X, Z0), (X, Z1)), ((X, Z1), (-X, Z1)), ((-X, Z0), (-PX, Z0)), ((PX, Z0), (X, Z0)), ((-PX, Z0), (-PX, PZ0)), ((-PX, PZ0), (PX, PZ0)), ((PX, PZ0), (PX, Z0))):
    b.wall(c, a, LOW, -2.9, COND)
hvac(b, 19, -20, 3, 2.2, 6, LOW, fans=1); hvac(b, -19, -18, 3, 2.2, 5, LOW, fans=1); hvac(b, 4, 19, 8, 2.4, 3, LOW, fans=3)
b.blk(-10, LOW, 19, 8, 5, 4, PAINTG); b.box(-10, LOW + 2.5, 16.98, 7, 3.5, 0.05, LOUV)
mast(b, 19, 19, 16, LOW); dish(b, -19, 4, LOW, 2.5, 1.4); dish(b, 19, -6, LOW, -2.2, 1.2)
duct(b, [(19, LOW + 0.8, -17), (19, LOW + 0.8, -10), (16.5, LOW + 0.8, -10)], 1, 0.8, y=LOW)
# taller plant on the lower roof breaks the skyline
cooler(b, -18.5, -28, LOW, 4.5); cooler(b, 18, -30, LOW, 4.5); tank(b, -19, 12, LOW, 1.8, 4)
mast(b, -19.5, -6, 12, LOW); gantry(b, 18.5, 6, LOW, -PI / 2)
b.blk(11, LOW, 19, 5, 6.5, 4, PAINTG); b.box(11, LOW + 4.5, 16.98, 4, 2.5, 0.05, LOUV); b.blk(11, LOW + 6.5, 19, 5.3, 0.3, 4.3, COND)
for i in range(3): vent(b, -19 + (i % 2), -1 + i * 1.5 - 14, LOW, 0.4, 3 + i)
# railings and roof plant along the crown break up its outline
for (a, c) in (((cx0 + 0.25, cz1 - 0.25), (cx0 + 0.25, cz0 + 0.25)), ((cx1 - 0.25, cz0 + 0.25), (cx1 - 0.25, cz1 - 0.25)), ((cx1 - 0.25, cz1 - 0.25), (cx0 + 0.25, cz1 - 0.25))):
    railing(b, a, c, LOW + 1.2, 1.0, DARK, 4.0, 2)
b.blk(-10, LOW + 5, 19, 8.3, 0.25, 4.3, COND); vent(b, -12, 19, LOW + 5.25, 0.4, 1.2); vent(b, 11, 19, LOW + 6.8, 0.5, 1.5)
for i in range(5): b.box(-13.2 + i * 1.6, LOW + 2.5, 16.94, 0.12, 3.6, 0.1, DARKP)
for i in range(3): b.box(9.7 + i * 1.3, LOW + 4.5, 16.94, 0.12, 2.6, 0.1, DARKP)
hvac(b, 18.5, -1, 3, 2.5, 4, LOW, fans=1)
pipes(b, [(-21, LOW + 0.5, -24), (-21, LOW + 0.5, 8)], 3, 0.12, 0.35, GALV, axis=(0, 1, 0))

# fallen rifles and brass for later beats
b.part('litter', solo=1, noao=1)
for i, (x, _, z, _) in enumerate(F['bodies']):
    x += 0.8; z += 0.6
    with b.at(x, 0.03, z, ry=i * 1.7, rz=PI / 2):
        b.box(0, 0, 0, 0.05, 0.08, 0.45, BLACK); b.box(0, 0.01, 0.4, 0.025, 0.025, 0.4, DARK); b.box(0, -0.02, -0.35, 0.04, 0.1, 0.28, BLACK)
        with b.at(0, -0.12, 0.08, rx=0.25): b.box(0, 0, 0, 0.03, 0.18, 0.06, DARK)
        b.box(0, -0.09, -0.1, 0.03, 0.1, 0.04, BLACK)
    for k in range(14):
        with b.at(x + R.gauss(0, 0.8), 0.008, z + R.gauss(0, 0.8), ry=R.random() * 6, rz=PI / 2): b.cyl(0, 0, 0, 0.007, 0.04, P('#c09a40', 'metal'), 5)
for k in range(40):
    with b.at(F['duel'][0] + 0.2 + R.gauss(0, 0.5), 0.008, F['duel'][2] + 0.8 + R.gauss(0, 0.5), ry=R.random() * 6, rz=PI / 2): b.cyl(0, 0, 0, 0.007, 0.03, P('#c09a40', 'metal'), 5)

b.finish(ao=dict(dist=2.5, rays=14, k=0.6))
