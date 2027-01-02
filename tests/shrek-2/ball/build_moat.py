"""The outer wall, moat and drawbridge. Layout mirrors stages/moat.js."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from mathutils import Vector
import kit as K
import parts as P
import masonry as Q
import craft as C
import scans as X
import fort as F
from kit import at, box, slab, cyl, ball, lathe, tube, rod, beam, prism, torus, PI, TAU, R, rnd, M, jit

K.begin(31)
F.tiers()
L = P.layout('moat'); H = L['h']
WH, WD, GW, GH, SPAN = 20, 10, 10, 15, 16
NEAR = 58  # detailed work reaches this far either side of the gate

wall = X.surf('ashlar', '#a39a8c', 1.5)
drum = X.surf('ashlar', '#a39a8c', 1.5)
wall2 = X.surf('blocks', '#8a847c', 1.5)
trim = X.surf('dressed', '#9a9286', 1.2)
trim2 = X.surf('dressed', '#7e786e', 1.2)
block = X.surf('ashlar', '#a0988c', 1.0)
wet = X.surf('blocks', '#5e625c', 1.6, 'wet', wet=0.5, moss=0.35, grime=0.5)
pave = X.surf('setts', '#7c7872', 1.2)
flag = X.surf('slabs', '#7c766e', 0.8)
roof = X.surf('slates', '#46547a', 1.2)
roof2 = X.surf('slates', '#6a4a44', 1.0)
wood = X.surf('timber', '#6e5440', 1.2)
beamw = X.surf('timber', '#54402e', 1.3)
boards = X.surf('boards', '#6a5442', 1.3)
iron, dark, gold = F.iron(), F.dark(), P.gold()


def spill(p, col, k, r):
    q = K.W(p); X.note('spill', [float(q[0]), float(q[1]), float(q[2]), col, float(k), float(r)])


def prop(*a, **k):
    with F.only('fine'): X.model(*a, **k)


def stores(x, y, z, n=5, spread=1.6, kinds=('clutter/barrel', 'clutter/keg', 'clutter/longbox', 'clutter/chest', 'clutter/sacks', 'clutter/keg_lie', 'clutter/pail')):
    """A purposeful cluster of stores."""
    for i in range(n):
        a = i * 2.4 + rnd(0, 0.5); d = spread * (0.35 + 0.65 * i / n)
        X.put(R.choice(kinds), x + math.sin(a) * d, y, z + math.cos(a) * d, rnd(0, 6.28), rnd(1.0, 1.25))


# ------------------------------------------------------------------ curtain wall
def curtain(x0, x1, lo=False):
    F.face(wall, x0, -2, x1, WH, 0, 8 if lo else 2.5)
    F.ground(flag, x0, -WD, x1, 0.9, WH, 8 if lo else 2.5)
    with at(0, 0, -WD, PI): F.face(wall, -x1, 0, -x0, WH, 0, 8 if lo else 3)
    # battered plinth rising out of the moat
    with at(0, 0, 0, -PI / 2): prism(wet, [(-1, -10), (1.8, -10), (1.8, -5.5), (0, -1.5), (-1, -1.5)], -x1, -x0)
    if lo:
        K.moulding(trim, [(x0, -1.9, 0), (x1, -1.9, 0)], 0.7, 0.4); K.moulding(trim, [(x0, 9, 0), (x1, 9, 0)], 0.5, 0.25, kind='flat')
        K.moulding(trim, [(x0, WH - 1.2, 0), (x1, WH - 1.2, 0)], 1.2, 0.9)
    else:
        F.course(trim, (x0, -2.0, 0), (x1, -2.0, 0), 0.8, 0.45, 'round')
        F.course(trim, (x0, 9, 0), (x1, 9, 0), 0.5, 0.28, 'flat')
        F.course(trim, (x0, WH - 1.0, 0), (x1, WH - 1.0, 0), 1.0, 0.95, 'cornice')
    F.machicolation(trim, x0, x1, WH - 1.0, 0.9, 2.0, 1.8, 0.55, lo)
    F.battlement(block, trim, x0, x1, WH, 0.45, 0.95, 1.25, 1.5, 1.0, 0.9, lo=lo)
    # inner parapet
    if lo: slab(wall, x0, WH, -WD, x1, WH + 1.0, -WD + 0.6, 0)
    else:
        k = round((x1 - x0) / 2); s = (x1 - x0) / k
        for i in range(k):
            F.stone2(trim2, x0 + i * s, WH, -WD, x0 + (i + 1) * s, WH + 0.85, -WD + 0.55, 0.04, jit(0.2), 'b'); F.stone2(trim, x0 + i * s, WH + 0.85, -WD - 0.08, x0 + (i + 1) * s, WH + 1.0, -WD + 0.63, 0.03, jit(0.15))


for s in (-1, 1):
    curtain(*sorted((s * 14, s * NEAR)))
    with K.group('far', noshadow=True, shade=True): curtain(*sorted((s * NEAR, s * 125)), lo=True)
    for i in range(8):
        bx = s * (30.5 + i * 12.5)
        if abs(abs(bx) - 52) < 8: continue
        lo = abs(bx) > NEAR
        with at(bx, 0, 0, -PI / 2):
            prism(wall2, [(-0.2, -6), (2.6, -6), (2.6, 1.5), (2.0, 2.5), (2.0, 7), (1.2, 8.2), (1.2, 13), (-0.2, 16)], -1.3, 1.3)
            prism(trim, [(1.9, 1.5), (2.75, 1.5), (2.75, 1.8), (1.9, 2.9)], -1.4, 1.4); prism(trim, [(1.1, 7), (2.15, 7), (2.15, 7.3), (1.1, 8.6)], -1.4, 1.4)
        if not lo:
            B = Q.Lay(trim2, lambda u, v, w, bx=bx: (bx + u, v, 2.6 + w)); B.courses(-1.3, 1.3, -4, 1.5, (0.8, 1.1), (1.0, 1.8), (0.02, 0.08), bev=0.07, split=0); B.done()
            B = Q.Lay(trim2, lambda u, v, w, bx=bx: (bx + u, v, 2.0 + w)); B.courses(-1.3, 1.3, 2.9, 7, (0.8, 1.0), (1.0, 1.8), (0.02, 0.08), bev=0.07, split=0); B.done()
    # bays between buttresses
    for i, cx in enumerate((23.5, 38.5)):
        cx *= s
        for q in (-1, 1): F.loop(trim, cx + q * 3.6, 2.5, 2.6, 0, glow=(i + q) % 2 == 0)
        F.window(trim, cx, 11, 1.5, 3.4, 0, True, R.choice(X.ROYAL), 0.4, 0.45)
        for q in (-1, 1): X.banner(cx + q * 3.8, 16.6, 0.25, 2.2, 8.5, 'royal' if i == 0 else 'chevron')
        spill((cx, 12.5, 1.5), '#ffb060', 0.5, 6)
    for cx in (70, 95, 118):
        with K.group('far', noshadow=True, shade=True):
            X.pane(K.arch(1.6, 3.6, 5, 11, s * cx), 0.1, 14, True); X.banner(s * cx + 5, 16.6, 0.3, 2.4, 9, 'royal', rod=False)
F.ground(flag, -14, -WD, 14, 0.2, WH, 2)

# ------------------------------------------------------------------ gatehouse
RISE = 4.5; SPR = GH - RISE
outer = [(-14, -10), (14, -10), (14, WH - 0.02), (-14, WH - 0.02)]
prism(drum, outer, -WD, -0.7, holes=[K.arch(GW, GH, 16, 0.001, 0, RISE)])
for s in (-1, 1):
    slab(drum, s * 5.2, -10, -0.7, s * 8, WH - 0.02, 0.2, 0.05)
    # jamb stones framing the recess
    B = Q.Lay(trim, lambda u, v, w: (u, v, 0.2 + w))
    for i in range(17):
        a, b = sorted((s * 5.2, s * (5.2 + (0.9 if i % 2 else 0.6)))); B.block(a, i * 0.98, b, (i + 1) * 0.98, 0.12, bev=0.05, back=-0.9, gap=0.012)
    B.done()
slab(wall, -5.2, 16.6, -0.7, 5.2, WH - 0.02, 0.2, 0.05)
slab(wet, -5.2, -10, -0.7, 5.2, -0.9, 0.2, 0.05)
F.course(trim, (-5.6, 16.5, 0.2), (5.6, 16.5, 0.2), 0.45, 0.3, 'flat')
# carved relief over the gate
F.archway(trim, 0, 0, GW, GH, 0.75, -0.7, 0.35, RISE, n=17, bev=0.06)
K.archband(trim2, GW - 0.5, GH - 0.25, 0.3, -1.3, -0.6, 0, 0, 16, rise=RISE - 0.25)
for z in (-4, -7.2):
    K.archband(trim2, GW - 0.6, GH - 0.3, 0.45, z - 0.45, z + 0.45, 0, 0, 16, rise=RISE - 0.3)
    for s in (-1, 1): box(trim, s * 4.8, SPR, z, 0.6, 0.4, 1.2, 0.04)
# raised portcullis
top = lambda x: SPR + RISE * math.sqrt(max(0, 1 - (x / 5) ** 2))
for i in range(13):
    x = -4.5 + i * 0.75; t = top(x)
    box(beamw, x, t - 0.6, -2.4, 0.24, 3.6, 0.24, 0.03, jit(0.3)); lathe(iron, [(0, -0.6), (0.17, -0.1), (0.17, 0.1)], x, t - 2.4, -2.4, 4)
for y in (11.2, 12.4, 13.6):
    w = 5 * math.sqrt(max(0, 1 - ((y - SPR) / RISE) ** 2))
    box(beamw, 0, y, -2.3, w * 2, 0.22, 0.22, 0.03)
    for i in range(13):
        x = -4.5 + i * 0.75
        if abs(x) < w: F.bolt(x, y, -2.19, 0.07)
# passage
F.ground(pave, -5.2, -WD - 0.5, 5.2, 0, 0.0, 2)
for s in (-1, 1):
    with at(s * 5, 0, -5, -s * PI / 2):
        F.course(trim2, (-4.3, 0, 0), (4.3, 0, 0), 0.9, 0.18, 'base'); F.course(trim, (-4.3, SPR - 0.4, 0), (4.3, SPR - 0.4, 0), 0.4, 0.2, 'flat')
        F.cresset(-0.6, 3.6, 0, 0, 1.8, 1.3, 11, 70); F.cresset(3.4, 3.6, 0, 0, 1.8, 1.0, 10)
        X.banner(1.4, 9.4, 0.15, 1.5, 4.5, 'chevron')
# parapet over the gate, open in the middle for the vat
for s in (-1, 1):
    x0, x1 = sorted((s * 3.1, s * 7.5))
    F.course(trim, (x0, WH - 0.9, 0.2), (x1, WH - 0.9, 0.2), 0.9, 0.7)
    F.ground(flag, x0, 0.2, x1, 0.9, WH)
    F.battlement(block, trim, x0, x1, WH, 0.45, 0.95, 1.2, 1.3, 0.9, 0.9)
    # chain ports
    box(dark, s * 4.3, 18.0, 0.21, 0.8, 1.3, 0.05, 0)
    F.archway(trim, s * 4.3, 17.3, 0.8, 1.4, 0.3, 0.2, 0.3, back=-0.1, n=5)
slab(trim, -3.1, WH - 0.6, -0.8, 3.1, WH + 0.1, 1.0, 0.06)
for x in (-2.4, -0.8, 0.8, 2.4):
    with at(0, 0, 0.2): F.corbel(trim, x, WH - 0.6, 0.75, 1.0, 0.5, 2)
# royal arms between the ports
with at(0, 18.1, 0.2):
    sh = [(-1.0, 1.0), (1.0, 1.0), (1.0, 0.0)] + [(math.cos(-PI * i / 8) * 1.0, math.sin(-PI * i / 8) * 1.15) for i in range(1, 8)] + [(-1.0, 0.0)]
    prism(gold, sh, 0, 0.25, back=False); prism(M('paint', '#27408a', tag='arms'), [(a * 0.82, b * 0.82) for a, b in sh], 0.25, 0.3, back=False)
    prism(gold, [(-0.5, -0.3), (0.5, -0.3), (0.6, 0.4), (0.28, 0.1), (0, 0.55), (-0.28, 0.1), (-0.6, 0.4)], 0.3, 0.38, back=False)
    for s in (-1, 1):
        with at(s * 1.7, 0, 0, s=1): C.scroll(gold, 0, 0, 0.15, 0.55, 1.6, PI if s > 0 else 0, -s, 0.07)

# towers
for (x, z, r) in L['TOWERS']:
    s = 1 if x > 0 else -1; big = r > 5.8
    lathe(wet, [(r * 1.3, -10), (r * 1.3, -5.5), (r * 1.04, -1.2)], x, 0, z, 36)
    F.band(trim, x, -1.6, z, r * 1.02, 0.9, 0.45, 36)
    if not big:
        wins = [(s * 0.75, 4.5, True), (s * 0.6, 11, True), (s * 0.6, 23.6, True), (-s * 0.6, 23.6, True), (s * 1.5, 24, True), (s * 2.3, 23.6, False), (PI, 12, True), (PI - s * 0.9, 23.6, True)]
        tip = F.tower(drum, trim, roof, x, -1, z, r, 31, 17, 36, [(a, y + 1, l) for a, y, l in wins], dormers=(-s * 0.3, s * 1.6, PI))
        F.pennant(x, tip - 0.5, z, 4, 7, '#8a1c2a')
        a = s * 1.05; F.turret(wall, trim, roof, x + math.sin(a) * (r + 0.6), 15.5, z + math.cos(a) * (r + 0.6), 1.6, 4.5, 6, 16, True, a)
        a = -s * 0.05; X.banner(x + math.sin(a) * (r + 0.15), 22.5, z + math.cos(a) * (r + 0.15), 3.0, 11.0, 'royal', a)
        a = math.atan2(s * 6.5 - x, 1.8 - z)
        F.cresset(x + math.sin(a) * r, 5.0, z + math.cos(a) * r, a, 2.6, 1.5, 14, 130)
        F.cresset(x + math.sin(a) * r, 12.5, z + math.cos(a) * r, a, 2.2, 1.0, 11)
        # door onto the wall walk
        a = s * PI / 2 + s * 0.25
        with at(x + math.sin(a) * (r - 0.25), WH, z + math.cos(a) * (r - 0.25), a):
            F.doorway(trim, 0, 0, 1.8, 2.8, 0); F.cresset(1.9, 2.4, -0.2, 0, 1.5, 1.1, 9, 45)
        F.basket(s * 4.4, WH, -8.6, 1.1, 1.1, 10, 50)
    else:
        tip = F.tower(drum, trim, roof, x, -1, z, r, 28, 16, 28, [(0, 8, True), (-s * 0.8, 14, True), (s * 0.6, 18, False), (-s * 0.3, 23, True)], dormers=(-s * 0.4,))
        F.pennant(x, tip - 0.5, z, 4, 6, '#27408a')
        X.banner(x, 20, z + r + 0.15, 2.8, 9, 'diamond')

# ------------------------------------------------------------------ drawbridge (built lowered; the view raises it)
with K.group('bridge', (0, 0, 0)):
    n = 36; pw = SPAN / n
    for i in range(n):
        z = (i + 0.5) * pw; cut = rnd(-2.5, 2.5)
        for a, b in ((-GW / 2 + 0.05, cut), (cut, GW / 2 - 0.05)):
            slab(wood, a + 0.01, -0.3, z - pw / 2 + 0.012, b - 0.01, rnd(-0.015, 0.01), z + pw / 2 - 0.012, 0.025, jit(0.3))
    for q in (-1, 1):
        box(beamw, q * 4.85, 0.08, SPAN / 2, 0.3, 0.22, SPAN, 0.04)
        for z in range(1, 16, 2): F.bolt(q * 4.85, 0.19, z, 0.06, (0, 1, 0))
    for x in (-4.6, -1.55, 1.55, 4.6): box(beamw, x, -0.6, SPAN / 2, 0.7, 0.6, SPAN, 0.06, jit(0.2))
    for z in (0.45, 4.2, 8, 11.8, 15.55): box(beamw, 0, -0.6, z, GW, 0.58, 0.7, 0.06, jit(0.2))
    for k in range(4):
        z0 = 0.45 + k * 3.78
        for j, (a, b) in enumerate(((-4.6, -1.55), (-1.55, 1.55), (1.55, 4.6))):
            if (j + k) % 2: a, b = b, a
            beam(beamw, (a, -0.58, z0 + 0.2), (b, -0.58, z0 + 3.6), 0.45, 0.45, jit(0.25), 0.05)
    for x in (-4.6, -1.55, 1.55, 4.6):
        for z in (0.45, 4.2, 8, 11.8, 15.55):
            box(iron, x, -0.91, z, 0.8, 0.05, 0.8, 0.01)
            for dx in (-0.25, 0.25):
                for dz in (-0.25, 0.25): F.bolt(x + dx, -0.93, z + dz, 0.07, (0, -1, 0))
    for z in (2.3, 6.1, 9.9, 13.7):
        box(iron, 0, 0.02, z, GW - 0.6, 0.04, 0.26, 0.01)
        for i in range(16): F.bolt(-4.4 + i * 0.587, 0.04, z, 0.05, (0, 1, 0))
    for q in (-1, 1):
        box(iron, q * 4.3, 0.06, 14.6, 0.8, 0.12, 1.8, 0.03)
        for dz in (-0.6, 0, 0.6):
            for dx in (-0.25, 0.25): F.bolt(q * 4.3 + dx, 0.12, 14.6 + dz, 0.07, (0, 1, 0))
        F.link((q * 4.3, 0.4, 15), (0, 1, 0), (0, 0, 1), 0.7)
    with at(0, -0.4, 0.2, rz=PI / 2): cyl(iron, 0, -5.2, 0, 0.3, 10.4, n=10, bot=True)
# one pair of links for the hauling chains, repeated by the view
with K.group('links'):
    F.link((0, 0, 0), (0, 1, 0), (1, 0, 0), 0.6, k=8, n=5); F.link((0, 0.46, 0), (0, 1, 0), (0, 0, 1), 0.6, k=8, n=5)

# ------------------------------------------------------------------ far bank
for s in (-1, 1):
    x0, x1 = sorted((s * 6.5, s * 130))
    with at(0, 0, 0, -PI / 2): prism(wet, [(SPAN - 1.2, -10), (SPAN + 3, -10), (SPAN + 3, -0.4), (SPAN + 0.2, -0.4), (SPAN, -1.2)], -x1, -x0)
    for i in range(30):
        a = s * (7.8 + i * 1.7); F.stone2(trim2, a, -0.5, SPAN - 0.15, a + s * 1.7, 0.14 + rnd(0, 0.03), SPAN + 1.1, 0.05, jit(0.25), 'b')
    a, b = sorted((s * 58.8, s * 130)); slab(trim2, a, -0.5, SPAN - 0.1, b, 0.12, SPAN + 1.0, 0)
    # abutment piers
    px, pz = s * 6.5, SPAN + 1
    box(wall2, px, -5, pz, 2.5, 10, 3, 0.08)
    box(trim, px, 0.3, pz, 2.9, 0.6, 3.3, 0.08); box(trim, px, 0.75, pz, 2.5, 0.3, 2.9, 0.06)
    F.pier(block, px, 0.9, pz, 1.8, 3.0, 1.8, 0.75)
    box(trim2, px, 4.0, pz, 2.2, 0.25, 2.2, 0.05); box(trim, px, 4.25, pz, 2.5, 0.25, 2.5, 0.06)
    F.basket(px, 4.38, pz, 1.9, 1.5, 16, 120, legs=False)
    prop('lion_head', px, 1.9, pz + 0.95, 0, h=1.1, tris=700)
    for i in range(10):
        X.put('nature/rock%d' % (i % 4), s * rnd(10, 80), -6.2, SPAN - rnd(0.8, 1.8), rnd(0, 6), rnd(1.0, 2.0))
slab(wall2, -5.4, -10, SPAN, 5.4, -1.0, SPAN + 3, 0.05); slab(pave, -5.4, -1.0, SPAN + 0.02, 5.4, 0.02, SPAN + 2.5, 0.03)
slab(wet, -130, -10, -2, 130, -9, SPAN + 1, 0)

# ------------------------------------------------------------------ inner yard
F.ground(pave, -30, -44, 30, -WD, 0, 2.5)
F.ground(flag, -4, -44, 4, -WD, 0.015, 2.5)
for s in (-1, 1):
    for i in range(16): slab(trim2, s * 4, 0, -WD - (i + 1) * 2, s * 4.5, 0.03, -WD - i * 2, 0.01, jit(0.2), 'b')


def arcade(x0, x1, bays, h=12, kind=0):
    """A range of guard rooms behind a deep arcade, in the local XY plane."""
    g = (x1 - x0) / bays; d = 1.6
    holes = [K.arch(g - 2.2, 6.6, 10, 0.001, x0 + (i + 0.5) * g) for i in range(bays)]
    prism(wall, K.rect(x0, 0, x1, h), 0, d, holes=holes, back=False)
    F.face(wall2, x0, 0, x1, 7, 0.02)
    F.course(trim, (x0, 7.6, d), (x1, 7.6, d), 0.5, 0.3, 'flat'); F.course(trim, (x0, h - 0.6, d), (x1, h - 0.6, d), 0.6, 0.45)
    F.battlement(block, trim, x0, x1, h, d - 0.3, 0.6, 0.9, 1.2, 0.9, 0.6, lo=True)
    for i in range(bays):
        cx = x0 + (i + 0.5) * g; w = g - 2.2
        F.archway(trim, cx, 0, w, 6.6, 0.5, d, 0.15, n=11)
        F.course(trim2, (cx - g / 2, 0, d), (cx - w / 2 - 0.5, 0, d), 0.8, 0.15, 'base')
        k = (i + kind) % 3
        if k == 0: F.doorway(trim, cx, 0, 2.2, 3.4, 0.02)
        elif k == 1: F.rack(cx, 0, 0.1, 0, 3.0); F.shields(cx, 3.0, 0.05, 3, 1.1, 0, 1.2)
        else: stores(cx, 0, 0.9, 5, 1.3)
        F.window(trim, cx, 8.8, 1.2, 2.2, d, (i + kind) % 2 == 0, X.ARMOURY if i % 2 else 12, 0.28, 0.3)
        if i:
            F.cresset(x0 + i * g, 3.6, d, 0, 1.7, 1.2, 11, 60 if i == 2 else 0)
            if i % 2: X.banner(x0 + i * g, 12.6, d + 0.1, 1.3, 4.2, 'chevron')


for s in (-1, 1):
    slab(wall, s * 28, 0, -46, s * 32, 12, -WD, 0, skip='ew')
    with at(s * 28, 0, -26, -s * PI / 2): arcade(-16, 16, 4, 12, 0 if s > 0 else 1)
    # roofs of the ranges behind
    with at(s * 36, 0, -28, 0):
        box(wall2, 0, 7, 0, 9, 14, 34, 0, skip='b'); P.roof_uv_gable(roof2, 9, 34, 5, 14, 0.5, wall=wall2)
        for z in (-10, 8): box(wall2, 2, 18, z, 1.4, 5, 1.4, 0.05); box(trim, 2, 20.6, z, 1.8, 0.4, 1.8, 0.05)
# inner gate toward the palace
with at(0, 0, -42):
    prism(wall, K.rect(-32, 0, 32, 14), -4, 0, holes=[K.arch(9, 10, 12, 0.001, 0, 4)])
    F.archway(trim, 0, 0, 9, 10, 0.9, 0, 0.4, 4, n=15, bev=0.06); K.archband(trim2, 11.2, 11.1, 0.4, 0, 0.25, 0, 0, 14, rise=5.1)
    F.course(trim, (-32, 13.2, 0), (32, 13.2, 0), 0.8, 0.6)
    F.battlement(block, trim, -32, 32, 14, -0.1, 0.8, 1.1, 1.4, 1.0, 0.8, loop=0)
    F.ground(flag, -8, -60, 8, 0, 0, 6)
    # red carpet and festive way beyond
    K.slab(M('carpet', '#8a1a24', noEdges=True), -2, 0, -60, 2, 0.04, -4.5, 0, skip='b')
    for s in (-1, 1):
        tip = F.tower(drum, trim, roof, s * 9.5, 0, -2, 3.6, 21, 11, 24, [(0.2 * s, 9, True), (-0.4 * s, 14.5, True), (0.5 * s, 4, False)])
        F.pennant(s * 9.5, tip - 0.5, -2, 3, 5, '#8a1c2a')
        for cx in (17, 23):
            F.window(trim, s * cx, 3, 1.8, 4.2, 0, True, R.choice(X.ROYAL), 0.4, 0.4); X.banner(s * cx, 12.8, 0.2, 1.8, 4.2, 'gold')
            spill((s * cx, 4.5, 1.5), '#ffb060', 0.7, 7)
        F.basket(s * 6, 0, 3, 1.4, 1.3, 12, 70)
        for k in range(6):
            z = -8 - k * 8; rod(gold, (s * 2.6, 0, z), (s * 2.6, 1.1, z), 0.05, 6); ball(gold, s * 2.6, 1.15, z, 0.1, n=6)
            if k < 5: tube(M('velvet', '#7a1420', noEdges=True), K.sag((s * 2.6, 1.05, z), (s * 2.6, 1.05, z - 8), 0.4, 6), 0.04, 4)
            X.put('nature/cypress', s * 6, 0, z - 3, rnd(0, 6), 0.7)
            P.festoon((s * 6, 8, z), (-s * 6, 8, z - 4), 1.5, r=0.14)
        spill((s * 3, 5, -10), '#ffb868', 1.2, 14)
# winch frame
with at(9, 0, -16):
    slab(trim2, -2.1, 0, -1.5, 2.1, 0.12, 1.5, 0.04)
    for s in (-1, 1):
        x = s * 1.55
        F.timber(beamw, (x, 0.27, -1.35), (x, 0.27, 1.35), 0.36, 0.3, (0.1, 0.9))
        F.timber(beamw, (x, 0.3, -1.05), (x, 1.6, -0.05), 0.3, 0.3, (0.3,)); F.timber(beamw, (x, 0.3, 1.05), (x, 1.6, 0.05), 0.3, 0.3, (0.3,))
        F.timber(beamw, (x, 0.4, 0), (x, 1.5, 0), 0.26, 0.26)
        box(iron, x, 1.4, 0, 0.42, 0.55, 0.6, 0.04)
        for dz in (-0.2, 0.2):
            for dy in (-0.18, 0.18): F.bolt(x + s * 0.21, 1.4 + dy, dz, 0.04, (s, 0, 0))
    F.timber(beamw, (-1.6, 0.27, 1.1), (1.6, 0.27, 1.1), 0.25, 0.25)
    beam(iron, (1.3, 0.4, -1.2), (1.3, 2.3, -0.75), 0.08, 0.1)  # pawl
with K.group('winch', (9, 1.4, -16)):
    with at(9, 1.4, -16, rz=PI / 2):
        cyl(beamw, 0, -1.3, 0, 0.5, 2.6, n=14, bot=True); cyl(iron, 0, -2.2, 0, 0.12, 4.4, n=8, bot=True)
        # wound chain
        turns = 7
        for i in range(turns * 11):
            a = TAU * i / 11; y = -1.0 + 2.0 * i / (turns * 11); c = (math.sin(a) * 0.58, y, math.cos(a) * 0.58); t = (math.cos(a), 0.06, -math.sin(a))
            F.link(c, t, (math.sin(a), 0, math.cos(a)) if i % 2 else (0, 1, 0), 0.42, k=6, n=3)
        for s in (-1, 1):
            lathe(beamw, [(0, -0.08), (0.95, -0.08), (0.95, 0.08), (0, 0.08)], 0, s * 1.22, 0, 16); lathe(iron, [(0.97, -0.06), (0.97, 0.06)], 0, s * 1.22, 0, 16)
            for i in range(8):
                a = TAU * i / 8; rod(wood, (0, s * 2.05, 0), (math.sin(a) * 1.3, s * 2.05, math.cos(a) * 1.3), 0.06, 6, r2=0.045)
            lathe(iron, [(0, -0.1), (0.25, -0.1), (0.25, 0.1), (0, 0.1)], 0, s * 2.05, 0, 10)
    P.gear(iron, 9 - 1.05, 1.4, -16, 1.08, 18, 0.1, PI / 2)
# chain from the winch up to the head of the wall
with at(2.4, 15.5, -WD, PI):
    box(dark, 0, 0.2, 0.02, 0.9, 1.2, 0.05, 0); F.archway(trim, 0, -0.4, 0.9, 1.3, 0.3, 0, 0.3, n=5)
    for s in (-1, 1): box(iron, s * 0.3, 0.5, 0.4, 0.08, 0.2, 0.8, 0.01)
    with at(0, 0.4, 0.6, rz=PI / 2): lathe(iron, [(0, -0.1), (0.45, -0.1), (0.38, 0), (0.45, 0.1), (0, 0.1)], n=14)
F.chain((2.4, 15.6, -11.0), (9, 2.0, -15.6), 0.45, 0.5, k=6, n=3)
F.chain((9.4, 1.0, -14.8), (11.5, 0.08, -13.2), 0.3, 0.1, k=6, n=3)
with F.only('fine'):
    for i in range(26):
        a = i * 0.5; r = 0.3 + i * 0.025; F.link((11.8 + math.sin(a) * r, 0.08 + (i % 2) * 0.03, -12.8 + math.cos(a) * r), (math.cos(a), 0, -math.sin(a)), (0, 1, 0) if i % 2 else (math.sin(a), 0, math.cos(a)), 0.3, k=6, n=3)
# inner face of the curtain wall
with at(0, 0, -WD, PI):
    F.archway(trim, 0, 0, GW, GH, 0.9, 0, 0.4, RISE, n=17, bev=0.06)
    F.course(trim, (-28, 18.6, 0), (28, 18.6, 0), 1.0, 0.5)
    F.course(trim2, (-28, 9.6, 0), (-16.5, 9.6, 0), 0.5, 0.25, 'flat'); F.course(trim2, (16.5, 9.6, 0), (28, 9.6, 0), 0.5, 0.25, 'flat')
    for s in (-1, 1):
        cx = s * 21.5
        prism(wall, K.rect(cx - 5, 0, cx + 5, 9.6), 0, 1.2, holes=[K.arch(6, 7.4, 10, 0.001, cx)], back=False)
        F.face(wall2, cx - 3, 0, cx + 3, 7.5, 0.02); F.archway(trim, cx, 0, 6, 7.4, 0.55, 1.2, 0.15, n=11)
        F.doorway(trim, cx, 0, 2.6, 4.0, 0.02); F.shields(cx, 4.9, 0.05, 1, h=1.3)
        F.window(trim, cx, 11.5, 1.6, 3.6, 0, True, X.ARMOURY, 0.4, 0.4)
        X.banner(s * 18.4, 18, 0.2, 2.0, 6.5, 'royal'); X.banner(s * 25, 18, 0.2, 2.0, 6.5, 'royal')
        F.cresset(s * 6.9, 4.2, 0.0, 0, 2.0, 1.3, 12, 70)
        F.cresset(s * 17.3, 4.0, 1.2, 0, 1.7, 1.1, 10)
# yard clutter kept to the edges
for s in (-1, 1):
    F.basket(s * 14, 0, -26, 1.4, 1.3, 12, 70)
    stores(s * 24.5, 0, -13.5, 6, 1.8); stores(s * 24.5, 0, -39.5, 6, 1.8); stores(s * 25, 0, -30 + s * 4, 4, 1.2)
    X.put('clutter/handcart', s * 22.5, 0, -22 - s * 3, s * 0.4, 1.3)
    X.put('clutter/coil', s * 12.5, 0, -18.5, 0, 1.6)
    prop('wooden_military_crate', s * 19, 0, -12.2, 0.1 * s, s=1.3); prop('wooden_military_crate', s * 19.1, 0.6, -12.2, -0.15, s=1.2)
    prop('wooden_ladder_02', s * 25.6, 0, -17, s * PI / 2, s=1.4)
prop('wooden_table_02', -12, 0, -13, 0.2, s=1.4); prop('wooden_stool_02', -10.6, 0, -13.8, 0.5, h=0.5); prop('wooden_bucket_01', -13.4, 0, -13.6, 0, s=1.2)
prop('ornate_medieval_mace', -12.2, 1.17, -13, 0.6, s=1.2, rz=PI / 2); prop('ceramic_pot', -11.6, 1.12, -13.1, 0, s=0.6)

# ------------------------------------------------------------------ wall walk
for s in (-1, 1):
    for (cx, cy, cz) in L['CATAPULTS']:
        if cx * s < 0: continue
        F.shot(cx + s * 3.4, WH, cz - 3.2, 0.32, 3)
        F.basket(cx + s * 5.6, WH, -8.2, 1.2, 1.3, 11, 60)
        X.put('clutter/coil', cx - s * 2.9, WH, cz - 1.5, rnd(0, 3), 1.4)
        X.put('clutter/washtub', cx - s * 3.4, WH, cz - 3.4, 0, 1.5)
    for cx in (31, 34.5, 45.5):
        stores(s * cx, WH, -8.3, 4, 1.0, ('clutter/barrel', 'clutter/keg', 'clutter/longbox', 'clutter/keg_lie', 'clutter/pail', 'clutter/sack'))
    prop('wooden_military_crate', s * 31, WH, -1.2, 0.05, s=1.3)
    F.rack(s * 33, WH, -9.4, 0, 2.6)
    # great casks of milk waiting behind the vat
    X.put('clutter/barrel', s * 4.6, WH, -6.6, rnd(0, 3), 1.3)
    X.put('clutter/pail', s * 4.9, WH, -1.2, 1, 1.4)
X.put('clutter/barrel', 0.2, WH, -9.0, 1, 1.2); X.put('clutter/keg', 1.1, WH, -9.1, 2, 1.2)

# ------------------------------------------------------------------ catapult
with K.group('catapult'):
    for s in (-1, 1):
        x = s * 1.4
        F.timber(beamw, (x, 0.95, -2.9), (x, 0.95, 2.9), 0.42, 0.48, (0.08, 0.4, 0.92))
        F.timber(beamw, (x, 1.0, 1.3), (x, 4.3, 0.6), 0.4, 0.4, (0.5,)); F.timber(beamw, (x, 1.0, -1.6), (x, 3.7, 0.7), 0.32, 0.32, (0.5,)); F.timber(beamw, (x, 1.0, 2.7), (x, 3.3, 0.85), 0.32)
        F.timber(beamw, (x, 2.2, -0.6), (x, 2.2, 1.9), 0.26)
        for z in (-2, 2): F.cartwheel(wood, s * 1.9, 0.8, z, 0.8, 0.26, 8)
        box(iron, x, 4.2, 0.6, 0.5, 0.6, 0.6, 0.04)
        for dy in (-0.18, 0.18):
            for dz in (-0.18, 0.18): F.bolt(x + s * 0.25, 4.2 + dy, 0.6 + dz, 0.05, (s, 0, 0))
        # ratchet at the skein
        P.gear(iron, s * 1.7, 1.3, -0.6, 0.55, 12, 0.1, PI / 2)
    for z in (-2.7, -1.4, 0.2, 1.3, 2.7): F.timber(beamw, (-1.6, 0.95, z), (1.6, 0.95, z), 0.4, 0.4)
    for z in (-2, 2): rod(iron, (-2.2, 0.8, z), (2.2, 0.8, z), 0.1, 8)
    F.timber(beamw, (-1.75, 4.2, 0.6), (1.75, 4.2, 0.6), 0.48, 0.48, (0.25, 0.75))
    K.blob(M('leather', '#5a3a28', noEdges=True), 0, 4.15, 0.25, 0.5, (1.1, 0.8, 0.6), 0.15, sub=2, under=0.8)
    F.lashing((-0.75, 4.2, 0.6), (0, 4.2, 0.6), 0.33, 3, 0.25); F.lashing((0.5, 4.2, 0.6), (1, 4.2, 0.6), 0.33, 3, 0.25)
    # twisted skein
    for i in range(10):
        a = TAU * i / 10
        tube(F.rope(), [(-1.3 + 2.6 * t / 6, 1.3 + math.sin(a + t * 0.5) * 0.3, -0.6 + math.cos(a + t * 0.5) * 0.3) for t in range(7)], 0.09, 5)
    # windlass
    with at(0, 1.45, -2.7, rz=PI / 2):
        cyl(wood, 0, -1.7, 0, 0.2, 3.4, n=10, bot=True); F.lashing((0, -0.5, 0), (0, 0.5, 0), 0.2, 8, 1.0)
        for s in (-1, 1):
            for i in range(4): a = TAU * i / 4 + 0.4; rod(wood, (0, s * 1.8, 0), (math.sin(a) * 0.8, s * 1.8, math.cos(a) * 0.8), 0.05, 5)
    for s in (-1, 1): box(beamw, s * 1.4, 1.4, -2.7, 0.36, 0.6, 0.5, 0.04)
with K.group('catarm', (0, 1.3, -0.6)):
    with at(0, 1.3, -0.6, rx=-1.35):
        rings = [K.rrect(w, w, 0.06, 1, y) for y, w in ((-0.4, 0.5), (1.0, 0.5), (3.0, 0.4), (4.5, 0.32))]
        K.loft(beamw, rings, cap0=True, cap1=True, flat=True)
        for y, w in ((0.7, 0.54), (1.6, 0.51), (2.6, 0.46), (3.6, 0.41)): box(iron, 0, y, 0, w, 0.16, w, 0.02)
        F.lashing((0, 3.9, 0), (0, 4.4, 0), 0.24, 4, 0.35)
        with at(0, 4.6, 0.25, rx=PI / 2):
            lathe(iron, [(0, -0.35), (0.4, -0.3), (0.65, -0.1), (0.7, 0.0), (0, -0.2)], n=14)
            for i in range(10):
                a = TAU * i / 10; c, d = math.sin(a), math.cos(a)
                tube(iron, [(c * 0.6, -0.12, d * 0.6), (c * 0.85, 0.15, d * 0.85), (c * 0.9, 0.45, d * 0.9)], 0.04, 4)
            torus(iron, 0, 0.4, 0, 0.9, 0.05, 16, 4); torus(iron, 0, 0.12, 0, 0.84, 0.04, 16, 4)
            K.blob(K.lamp('ammo', 4), 0, 0.3, 0, 0.62, amp=0.25, sub=2, col='#9060ff', under=1)
# wreck left where a catapult stood
with K.group('wreck'):
    burnt = X.surf('timber', '#2a2420', 1.2)
    for i in range(12):
        a = rnd(0, TAU); r = rnd(0.3, 2.6); c = Vector((math.sin(a) * r, 0.15, math.cos(a) * r)); d = Vector((rnd(-1, 1), rnd(0, 0.5), rnd(-1, 1))).normalized() * rnd(0.6, 1.5)
        beam(burnt, c - d * Vector((1, 0, 1)), c + d, 0.3, 0.3, jit(0.4), 0.03)
    with at(1.5, 0.15, 1.0, 0.5, rz=1.3): F.cartwheel(burnt, 0, 0, 0, 0.8, 0.26, 8)
    K.blob(K.lamp('coals', 2.2), 0, 0.05, 0, 1.3, (1.2, 0.15, 1), 0.4, sub=2, col='#ff5010', under=1)

# ------------------------------------------------------------------ milk vat: a great iron-bound tun in a timber cradle
VP = (0, WH + 2.6, -2)
with K.group('vatframe', (0, WH, -2)):
    for s in (-1, 1):
        x = s * 3.0
        F.timber(beamw, (x, WH + 0.2, -4.2), (x, WH + 0.2, 0.2), 0.4, 0.4, (0.1, 0.9))
        F.timber(beamw, (x, WH + 0.3, -3.9), (x, WH + 2.9, -2.05), 0.38, 0.38, (0.4,)); F.timber(beamw, (x, WH + 0.3, -0.1), (x, WH + 2.9, -1.95), 0.38, 0.38, (0.4,))
        F.timber(beamw, (x, WH + 1.2, -3.3), (x, WH + 1.2, -0.7), 0.3)
        box(iron, x, VP[1], -2, 0.5, 0.7, 0.7, 0.05)
    F.timber(beamw, (-3.2, WH + 0.2, -4.0), (3.2, WH + 0.2, -4.0), 0.36)
    # fire pit beneath
    for i in range(14):
        a = TAU * i / 14; box(trim2, math.sin(a) * 1.9, WH + 0.15, -2 + math.cos(a) * 1.3, 0.7, 0.3, 0.4, 0.05, jit(0.3), yaw=a)
    K.blob(F.coals(), 0, WH + 0.1, -2, 1.5, (1.2, 0.15, 0.8), 0.3, sub=2, col='#a03008', under=1)
    for i in range(5): C.log((-1 + i * 0.5, WH + 0.2, -2.7), (-0.8 + i * 0.4, WH + 0.35, -1.3), 0.13, False)
spill((0, WH + 0.8, -2), '#ff7020', 1.6, 9)
with K.group('vat', VP):
    with at(*VP, s=(1.25, 1, 0.85)):
        prof = [(1.0, -2.0), (1.6, -1.75), (1.95, -1.0), (2.05, 0.0), (2.0, 1.0), (1.95, 1.4)]
        n = 28; V, N, UV, Cc, Fc = [], [], [], [], []
        for i in range(n):
            a0, a1 = TAU * i / n + 0.006, TAU * (i + 1) / n - 0.006; g = rnd(0.7, 1.0); b = len(V); ou = rnd(0, 5)
            for rr, hh in prof:
                for a, e in ((a0, 0), ((a0 + a1) / 2, 1), (a1, 0)):
                    q = rr * (1 + 0.01 * e); V.append((math.sin(a) * q, hh, math.cos(a) * q)); N.append((math.sin(a), 0, math.cos(a)))
                    UV.append((a * 2 + ou, hh)); k = g * (0.7 + 0.3 * e) * (0.55 + 0.45 * min(1, (hh + 2) / 1.5)); Cc.append((k, k, k))
            for j in range(len(prof) - 1):
                for e in range(2): k = b + j * 3 + e; Fc.append((k, k + 1, k + 4, k + 3))
        K.emit(wood, V, Fc, N, UV, None, Cc)
        lathe(beamw, [(0, -2.0), (1.0, -2.0)], n=n); lathe(wood, [(1.95, 1.4), (1.78, 1.4), (1.85, 0.0), (1.5, -1.6), (0, -1.8)], n=n, col=0.7)
        for y, rr in ((-1.3, 1.84), (-0.5, 2.03), (0.4, 2.06), (1.15, 2.01)):
            lathe(iron, [(rr - 0.02, y - 0.11), (rr + 0.05, y - 0.09), (rr + 0.05, y + 0.09), (rr - 0.02, y + 0.11)], n=n)
            for i in range(14): a = TAU * (i + 0.5) / 14; F.bolt(math.sin(a) * (rr + 0.05), y, math.cos(a) * (rr + 0.05), 0.05, (math.sin(a), 0, math.cos(a)))
        lathe(iron, [(1.97, 1.36), (2.02, 1.42), (1.98, 1.5), (1.76, 1.5), (1.76, 1.38)], n=n)
        milk = M('icing', '#f4f2ec', tag='milk', rough=0.25, noEdges=True, sss=0.6)
        K.disc(milk, 0, 1.1, 0, 1.82, 24)
        for i in range(30):
            a = rnd(0, TAU); r = 1.65 * math.sqrt(R.random()); q = rnd(0.12, 0.4)
            lathe(milk, [(q, 0), (q * 0.8, q * 0.45), (q * 0.4, q * 0.65), (0, q * 0.7)], math.sin(a) * r, 1.08, math.cos(a) * r, 8, sharp=80)
    with at(*VP, rz=PI / 2):
        for s in (-1, 1): cyl(iron, 0, s * 2.4 if s > 0 else -3.4, 0, 0.2, 1.0, n=10, bot=True)
    P.gear(iron, 3.4, VP[1], -2, 0.8, 14, 0.14, PI / 2)

# ------------------------------------------------------------------ the country beyond
with K.group('far', noshadow=True, shade=True):
    for s in (-1, 1):
        for i in range(3):
            x = s * (150 + i * 50); z = -18 - i * 28
            with at(x, 0, z, s * 0.5):
                box(wall, 0, 5, 0, 60, 30, 8, 0); F.battlement(block, trim, -30, 30, 20, 3.6, 1, 1.3, 1.5, 1.1, 0.8, lo=True)
            F.tower(wall, trim, roof, x + s * 26, -10, z - 14, 6, 40, 16, 14, [(0, 22, True), (-s, 28, True)], lo=True)
# the causeway: kerbs, lamp standards and chevaux-de-frise along its edges
CW = L['CAUSEWAY']
for s in (-1, 1):
    z = 24
    while z < 200:
        F.stone2(trim2, s * CW, -0.3, z, s * (CW + 0.8), 0.22 + rnd(0, 0.04), z + 3, 0.05, jit(0.25)); z += 3
    for i, z in enumerate(range(34, 200, 24)):
        x = s * (CW + 2.2)
        box(trim2, x, 0.3, z, 2.0, 0.8, 2.0, 0.06); box(block, x, 2.5, z, 1.3, 3.6, 1.3, 0.06, skip='b'); box(trim, x, 4.45, z, 1.8, 0.3, 1.8, 0.05)
        F.basket(x, 4.6, z, 1.6, 0, 0, 90 if i < 3 else 0, legs=False)
        if i % 2 == 0:
            rod(iron, (x, 0, z + 3), (x, 9, z + 3), 0.1, 6); ball(gold, x, 9.1, z + 3, 0.2, n=6)
            X.banner(x, 8.6, z + 3.15, 1.6, 5, 'royal' if i % 4 == 0 else 'chevron')
    for i in range(7):
        # spiked barricades
        x = s * (CW + rnd(5, 9)); z = 46 + i * 22 + rnd(-4, 4)
        with at(x, H(x, z), z, rnd(-0.5, 0.5) + PI / 2):
            rod(beamw, (-2.5, 1.0, 0), (2.5, 1.0, 0), 0.22, 7)
            for k in range(6):
                px = -2.1 + k * 0.84; q = 1 if k % 2 else -1
                a, b = Vector((px, -0.1, -q * 1.0)), Vector((px, 2.3, q * 1.1)); rod(wood, a, b, 0.12, 5)
                with K.along(b, b + (b - a)): lathe(wood, [(0.12, 0), (0, 0.45)], n=5)


def shade(Pp, N):
    x, y, z = Pp[:, 0], Pp[:, 1], Pp[:, 2]
    g = np.where(y < 0, 0.5 + 0.5 * np.clip((y + 6) / 6, 0, 1), 1.0)
    # rain streaks down the walls and broad mottling
    st = 0.5 + 0.5 * np.sin(x * 0.9 + np.sin(x * 0.23) * 4 + z * 0.7)
    g = g * (1 - 0.16 * st * np.clip((y - 4) / 14, 0, 1) * (np.abs(N[:, 1]) < 0.5))
    g = g * (1 - 0.12 * (0.5 + 0.5 * np.sin(x * 0.21 + y * 0.3 + z * 0.17)))
    damp = np.clip(1 - (y + 3) / 6, 0, 1) * (z > -1)
    return np.stack([g * (1 - 0.2 * damp), g * (1 - 0.1 * damp), g * (1 - 0.22 * damp)], 1)


K.S['shade'] = shade
K.bake_ao(('static', 'fine'), dist=3.0, rays=10, strength=0.6, cell=0.25)
for gname in ('catapult', 'bridge', 'vat', 'vatframe'): K.bake_ao((gname,), dist=1.2, rays=8, strength=0.5, cell=0.1)
K.finish('moat')
