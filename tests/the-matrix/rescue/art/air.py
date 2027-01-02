"""gov-air: the landing roof, its louvred plant room, the facade below the edge and the gutted floors of the glass tower.
Authored around the landing roof centre at deck height; the view moves it into place."""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
from roofkit import *

Lo = layout(); A = Lo['AIR']; L = A['land']; PL = A['plant']; G = A['glass']
b = B('air', micro=0.012, least=0.025, most=40); R = random.Random(44)
CX, CZ = (L['x0'] + L['x1']) / 2, (L['z0'] + L['z1']) / 2
x0, x1, z0, z1 = L['x0'] - CX, L['x1'] - CX, L['z0'] - CZ, L['z1'] - CZ
px1, pz0, pz1, ph = PL['x1'] - CX, PL['z0'] - CZ, PL['z1'] - CZ, PL['h']
DZ = (pz0 + pz1) / 2 - 4

PAV = T('pavers', 3.2, '#e8e8e0'); WHITE = T('concrete', 3, '#f0f0e8'); ALU = T('grime', 2, '#a8b0ac')   # painted cladding
LV = T('louvre', 1.0, '#d0d6d2')

b.part('floor', noshadow=1)
b.floor(x0, z0, px1, z1, 0, PAV, cell=1.0)
b.part('static')
weather(b, x0 + 1, z0 + 1, x1 - 1, z1 - 1, 0, 34, 9)
patches(b, x0 + 1.2, z0 + 1.2, x1 - 0.6, z1 - 1.2, 0, 18, 3.2, 6, T('pavers', 3.2, '#b4b6ae'))
b.shade('floor', mottle(7, 0.22, 0.35))
# clutter kept to the flanks so the drag lane down the middle stays open
skylight(b, x0 + 2.6, 3.5, 2.2, 3.2); skylight(b, x0 + 2.6, 10.5, 2.2, 3.2)
turbine(b, x0 + 1.8, -3.5); turbine(b, x0 + 1.8, -1.8)
hvac(b, x1 - 2.2, 12.5, 2.6, 1.3, 1.8)
duct(b, [(x1 - 0.9, 0.7, 12.5), (x1 + 2, 0.7, 12.5)], 0.7, 0.6)
cabinet(b, x1 - 0.45, 6.5, 0, -PI / 2, 1.4, 1.6); cabinet(b, x1 - 0.45, 1.5, 0, -PI / 2)
tray(b, [(x1 - 0.5, 7.6), (x1 - 0.5, 11.4)], 0.2)
vent(b, x1 - 1.5, -12.5, 0, 0.35, 1.3); gooseneck(b, x1 - 1.6, -15, 0, -PI / 2)
hatch(b, x0 + 2.2, 14.6)
pipes(b, [(x1 - 0.25, 0.35, -8.5), (x1 - 0.25, 0.35, -11.5), (x1 - 1.2, 0.35, -11.5), (x1 - 1.2, 0, -11.5)], 2, 0.06, 0.18, axis=(0, 1, 0))
floodlight(b, x0 + 1.0, z1 - 1.0, 0, 2.4, 3.0)
for z in (-8, 7): drain(b, x0 + 1.5, z)
# low kerbs
def kerb(a, c):
    b.sweep([(0, -0.5), (0, 0.33), (0.04, 0.37), (0.56, 0.37), (0.6, 0.33), (0.6, 0)], [(a[0], 0, a[1]), (c[0], 0, c[1])], WHITE)
    Ln = math.dist(a, c); n = int(Ln / 2.4)
    ang = math.atan2(-(c[1] - a[1]), c[0] - a[0])
    with b.at(a[0], 0, a[1], ry=ang):
        for i in range(1, n): b.box(Ln * i / n, 0.19, 0.3, 0.02, 0.37, 0.61, COND, skip='y')
kerb((x0, z1), (x0, z0)); kerb((x0, z0), (px1, z0)); kerb((px1, z1), (x0, z1))
b.mm(px1 - 0.4, 0, z0, px1, 1.0, z1, WHITE, skip='y')

# border course of darker pavers, expansion joints, tie-off anchors
BRD = T('concrete', 2, '#b8bcb4')
b.floor(x0 + 0.6, z0 + 0.6, x0 + 1.1, z1 - 0.6, 0.004, BRD); b.floor(x0 + 1.1, z0 + 0.6, x1, z0 + 1.1, 0.004, BRD); b.floor(x0 + 1.1, z1 - 1.1, x1, z1 - 0.6, 0.004, BRD)
b.floor(x1 - 0.5, pz0, x1, pz1, 0.004, BRD)
for z in (-9, 0, 9): b.floor(x0 + 1.1, z - 0.03, x1 - 0.5, z + 0.03, 0.005, COND.k(0.6))
for z in range(-14, 16, 7):
    b.cyl(x0 + 1.6, 0, z + 0.5, 0.12, 0.03, STEEL, 10); b.tube(arc((x0 + 1.6, 0.03, z + 0.5), 0.06, 0, PI, 8), 0.012, STEEL, 5)
# railing along the south end and a short run at the south-west
railing(b, (x0 + 0.3, z1 - 0.3), (x1, z1 - 0.3), 0.37, 0.75, bars=2); railing(b, (x0 + 0.3, z1 - 8), (x0 + 0.3, z1 - 0.3), 0.37, 0.75, bars=2)
# ------------------------------------------------------------------ plant room
dw, dh = 1.4, 2.4
with b.at(x1, 0, 0, ry=-PI / 2):   # local +x = world +z, local +z = outward (west)
    u0, u1, du = pz0, pz1, DZ
    b.mm(u0, 0, -(px1 - x1), u1, ph, -2.0, ALU, skip='y')
    b.mm(u0, 0, -2.0, du - dw / 2, ph, -0.1, ALU, skip='y'); b.mm(du + dw / 2, 0, -2.0, u1, ph, -0.1, ALU, skip='y')
    b.mm(du - dw / 2, dh, -2.0, du + dw / 2, ph, -0.1, ALU)
    b.mm(du - dw / 2 + 0.01, 0, -1.99, du + dw / 2 - 0.01, dh - 0.01, -0.3, P('#101414', 'matte'), skip='Z')
    b.mm(u0 - 0.15, ph, -(px1 - x1) - 0.1, u1 + 0.15, ph + 0.25, 0.2, WHITE, bev=0.03)
    bays = [u0, u0 + 3.2, du - 1.0, du + 1.0, du + 4.2, du + 7.4, du + 10.2, u1]
    for i, u in enumerate(bays):
        b.blk(u, 0, -0.05, 0.18, ph, 0.3, ALU, bev=0.02)
        if i == len(bays) - 1: continue
        v = bays[i + 1]; mid, w = (u + v) / 2, v - u - 0.18
        lo = dh + 0.5 if abs(mid - du) < 0.1 else 0.4
        b.box(mid, lo - 0.05, -0.05, w, 0.12, 0.24, ALU)
        b.box(mid, ph - 0.1, -0.05, w, 0.2, 0.24, ALU)
        if lo < 1: b.box(mid, 0.2, -0.05, w, 0.4, 0.2, WHITE)
        b.box(mid, (lo + ph) / 2, -0.09, w, ph - lo, 0.02, BLACK, skip='z')
        # real louvre blades
        y = lo + 0.08
        while y < ph - 0.25:
            b.quad((u + 0.09, y - 0.06, 0.06), (v - 0.09, y - 0.06, 0.06), (v - 0.09, y + 0.06, -0.08), (u + 0.09, y + 0.06, -0.08), ALU)
            b.quad((u + 0.09, y - 0.08, 0.06), (v - 0.09, y - 0.08, 0.06), (v - 0.09, y - 0.06, 0.06), (u + 0.09, y - 0.06, 0.06), ALU.k(0.8))
            b.quad((u + 0.09, y + 0.05, -0.08), (v - 0.09, y + 0.05, -0.08), (v - 0.09, y - 0.08, 0.06), (u + 0.09, y - 0.08, 0.06), ALU.k(0.5))
            y += 0.14
        if w > 2.5: b.box(mid, (lo + ph) / 2, 0.0, 0.06, ph - lo - 0.2, 0.16, ALU)
    # door surround, exit sign, lamp
    for s in (-1, 1): b.box(du + s * (dw / 2 + 0.1), dh / 2, -0.04, 0.2, dh, 0.2, ALU)
    b.box(du, dh + 0.22, 0.02, dw + 0.4, 0.44, 0.3, ALU)
    b.box(du, dh + 0.22, 0.2, 0.6, 0.24, 0.08, P('#e0e0d8')); b.box(du, dh + 0.22, 0.245, 0.54, 0.19, 0.01, P('#1c8a48', 'glow'))
    b.text('EXIT', du, dh + 0.22, 0.255, 0.14, P('#f0fff0', 'glow'), 0.004)
    b.box(du, dh + 0.62, 0.5, dw + 1.0, 0.08, 1.0, ALU, bev=0.02)
    for s in (-1, 1): b.rod((du + s * 1.0, dh + 1.3, 0.05), (du + s * 1.0, dh + 0.66, 0.95), 0.015, STEEL, 5)
    b.tube(bend([(u1 - 0.4, ph, 0.15), (u1 - 0.4, 0.3, 0.15), (u1 - 0.4, 0.15, 0.4)], 0.15), 0.07, ALU, 10)
    b.box(du - 1.6, 1.3, 0.2, 0.5, 0.7, 0.25, RED, bev=0.02); b.box(du - 1.6, 1.35, 0.33, 0.36, 0.45, 0.01, P('#c8ccc4'))
    b.box(du + 1.5, 1.4, 0.12, 0.12, 0.18, 0.06, DARK)
    # weathering on the plinth, a threshold strip and fittings
    for i in range(len(bays) - 1):
        mid, w = (bays[i] + bays[i + 1]) / 2, bays[i + 1] - bays[i]
        if abs(mid - du) < 0.1: continue
        b.mark('rust' if i % 2 else 'moss', mid + R.uniform(-0.5, 0.5), 0.2, 0.056, min(w, 2.0), 0.4, SOFT)
    b.fmark('hazard', du, 0.012, 0.75, 1.6, 1.0, 0, SOFT)
    with b.fine():
        b.box(du, 0.01, 0.0, dw, 0.02, 0.3, STEEL)
        for s in (-1, 1): b.box(du + s * 1.0, dh + 1.3, 0.08, 0.1, 0.14, 0.04, DARK)
        for yy in (1.2, 2.6, 4.0): b.box(u1 - 0.4, yy, 0.12, 0.2, 0.05, 0.2, DARK)
        b.tube([(du + 1.5, 1.49, 0.1), (du + 1.5, dh + 0.5, 0.1)], 0.012, STEEL, 5)
        b.box((u0 + u1) / 2, ph - 0.01, 0.2, u1 - u0 + 0.3, 0.04, 0.03, ALU.k(0.7))   # drip flashing
for zz, s in ((pz0, -1), (pz1, 1)):
    for i in range(3): b.box(x1 + 1.7 + i * 3.3, ph / 2 + 0.1, zz + s * 0.02, 2.9, ph - 0.8, 0.05, LV)
    for i in range(4): b.blk(x1 + 0.05 + i * 3.3, 0, zz + s * 0.05, 0.2, ph, 0.14, ALU)
# plant on and around the room
hvac(b, x1 + 5, 3, 5, 1.8, 2.5, ph + 0.25, fans=3); vent(b, x1 + 3, -6, ph + 0.25, 0.5, 1.4); vent(b, x1 + 7, -5, ph + 0.25, 0.4, 1.0)
mast(b, x1 + 8, 7, 9, ph + 0.25, 0.6)
hvac(b, x1 + 5, 13, 6, 2.0, 3, 0, fans=3)
duct(b, [(x1 + 3, 1.0, pz1), (x1 + 3, 1.0, 11.5)], 1.0, 0.8)
duct(b, [(x1 + 6, 1.2, pz0), (x1 + 6, 1.2, -13), (x1 + 2, 1.2, -13), (x1 + 2, -0.3, -13)], 1.0, 0.8)
pipes(b, [(x1 + 8, 0.6, pz0), (x1 + 8, 0.6, -15), (x1 + 8, -0.2, -15)], 3, 0.08, 0.22)
hvac(b, x1 + 2.5, -11, 2.5, 1.4, 1.6, 0, fans=1)
gooseneck(b, x1 + 8.5, 15.5, 0, PI)
cooler(b, x1 + 6.5, -1.5, ph + 0.25, 3.2); dish(b, x1 + 2, 7, ph + 0.25, -1.2, 1.0)
for i in range(3): turbine(b, x1 + 8.5, -15 + i * 1.6)
# warning plate on the door
b.box(x1 - 0.12, 1.6, DZ + 2.6, 0.02, 0.4, 0.6, P('#20262a', 'satin'))
b.wmark('warning', x1 - 0.13, 1.6, DZ + 2.6, -PI / 2, 0.5)
# guard rail on the plant room roof
railing(b, (x1 + 0.1, pz1 - 0.1), (x1 + 0.1, pz0 + 0.1), ph + 0.25, 1.0, STEEL, 3.0, 2)
for (x, z) in ((x0 + 1.5, -8), (x0 + 1.5, 7)): b.fmark('damp', x, 0.01, z, 2.2, 2.2, z, SOFT)
b.fmark('hatch', x1 - 3.5, 0.01, 9.8, 0.9); b.fmark('drain', 1.5, 0.01, 4.5, 0.4)

b.part('plantleaf', solo=1)
with b.sharp(): steeldoor(b, dw - 0.02, dh - 0.02, ALU.k(0.8), mesh=True)

# ------------------------------------------------------------------ facade below the north edge
b.part('face', solo=1, noao=1, noshadow=1)
FR = P('#8c9492', 'metal'); SP = T('concrete', 3, '#d8dcd4')
FH = 3.6; W_ = px1 - x0; nb = 12; bw = W_ / nb
with b.at(px1, 0, z0, ry=PI):  # local +x = world -x, local +z = north
    # The glazing behind these is drawn by the view (glazing() in view/city.js).
    for f in range(8):
        y = -0.5 - (f + 1) * FH
        for i in range(nb // 2):
            b.jit(); b.mm(i * 2 * bw + 0.008, y, -0.3, (i + 1) * 2 * bw - 0.008, y + 0.9, 0.12, SP.k(R.uniform(0.93, 1.04)), bev=0.02, skip='z')
            if f < 5 and R.random() < 0.5: b.mark('rust' if R.random() < 0.3 else 'leak', (i * 2 + 1) * bw + R.uniform(-1, 1), y + 0.45, 0.125, 2.2, 0.85, SOFT)
        b.uvoff = (0, 0)
        b.mm(0, y, -0.3, W_, y + 0.9, 0.08, COND.k(0.5), skip='z')
        b.mm(0, y + 0.9, -0.3, W_, y + 0.98, 0.2, FR, bev=0.015, skip='z')
        b.mm(0, y + FH - 0.07, -0.1, W_, y + FH, 0.06, FR, bev=0.01, skip='zY')
    for i in range(nb + 1): b.box(i * bw, -0.5 - 4 * FH, 0.02, 0.1, 8 * FH, 0.2, FR, bev=0.02, skip='z')
    b.mm(-0.05, -0.5, -0.3, W_ + 0.05, 0, 0.15, WHITE)

# ------------------------------------------------------------------ gutted floors behind the glass tower's face (origin at the impact point)
b.part('guts', solo=1, noao=1, noshadow=1); b.micro = 0
CH = T('concrete', 4, '#3a3634'); CH2 = P('#1a1816', 'matte')
GW, GH, GD = G['w'] - 0.4, 44, 14
b.quad((-GW / 2, -GH / 2, -GD), (GW / 2, -GH / 2, -GD), (GW / 2, GH / 2, -GD), (-GW / 2, GH / 2, -GD), CH2)
for s in (-1, 1): b.wall((s * GW / 2, -GD if s < 0 else 0), (s * GW / 2, 0 if s < 0 else -GD), -GH / 2, GH / 2, CH2)
for f in range(-6, 7):
    y = f * 3.6 - 1.0
    # slab with a ragged bite near the impact
    n = 22
    for i in range(n):
        xa, xb = -GW / 2 + GW * i / n, -GW / 2 + GW * (i + 1) / n; xm = (xa + xb) / 2
        bite = max(0, 9 - math.hypot(xm, y * 1.1)) * R.uniform(0.6, 1.2)
        b.mm(xa, y - 0.35, -GD, xb, y, -0.4 - bite, CH, skip='z')
        if bite > 1 and R.random() < 0.5:
            b.rod((xm, y - 0.2, -0.4 - bite), (xm + R.uniform(-0.5, 0.5), y - R.uniform(0.3, 1.5), -bite + 1), 0.04, DARK, 4, False)
    for i in range(7):
        cx = -18 + i * 6
        if math.hypot(cx, y) > 6: b.box(cx, y + 1.6, -5, 0.7, 3.3, 0.7, CH, skip='yY')
    for i in range(6):
        b.box(R.uniform(-18, 18), y + 0.4, R.uniform(-12, -8), R.uniform(1, 2), 0.8, 0.8, CH2, skip='y')

# ------------------------------------------------------------------ harness
def harness(flat):
    S_ = P('#1e2020', 'matte'); S2 = P('#3a3c30', 'matte')
    rr = random.Random(3)
    for k in range(7):
        a = k * 0.9; pts = []
        for i in range(7):
            t = i / 6
            if flat: pts.append((math.cos(a + t * 3) * (0.12 + 0.2 * t) + rr.uniform(-0.03, 0.03), 0.01 + 0.03 * math.sin(t * 9 + k) ** 2 + k * 0.006, math.sin(a + t * 3) * (0.1 + 0.18 * t)))
            else: pts.append((math.cos(a) * 0.12 * math.sin(t * 3), -0.55 * t * (0.7 + 0.05 * k), math.sin(a) * 0.08 * math.sin(t * 3)))
        sp = spline(pts, 4)
        for i in range(len(sp) - 1): b.beam(sp[i], sp[i + 1], 0.045, 0.008, S_ if k % 3 else S2)
        p = sp[len(sp) // 2]; b.box(p[0], p[1] + 0.01, p[2], 0.06, 0.02, 0.05, STEEL, bev=0.005)
    c = (0.05, 0.07, 0) if flat else (0, -0.05, 0)
    b.tube([(c[0] + 0.04 * math.cos(t / 12 * 6.283), c[1] + (0 if flat else 0.06 * math.sin(t / 12 * 6.283)), c[2] + (0.06 * math.sin(t / 12 * 6.283) if flat else 0)) for t in range(12)], 0.008, P('#c0a040', 'metal'), 6, closed=True)
b.part('straps', solo=1, noao=1); harness(True)
b.part('strapsheld', solo=1, noao=1)
harness(False)

b.finish(ao=dict(dist=2.5, rays=12, k=0.55), bits=16)
