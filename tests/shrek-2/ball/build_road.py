"""The back road from the crooked woods to the city. Layout mirrors stages/road.js."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mathutils import Vector
import kit as K
import parts as P
from kit import at, box, slab, cyl, ball, lathe, tube, rod, beam, prism, torus, PI, TAU, R, rnd, M

K.begin(3811)
L = P.layout('road'); H = L['h']
roadX = lambda z: 16 * math.sin(z / 70) + 6 * math.sin(z / 31 + 1)
roadY = lambda z: 3 * math.sin(z / 90) + 1.2 * math.sin(z / 37)
beside = lambda o, z: (roadX(z) + o, roadY(z), z)
yawAt = lambda z: math.atan2(roadX(z - 1) - roadX(z + 1), -2)

bark = M('bark', '#4a4036', scale=1.5, moss=0.5)
rough = M('wood_rough', '#6e5c48')
timber = M('wood_dark', '#4a3222')
plank = M('wood_worn', '#8a6a4a')
stone = M('stone_wall', '#9a9080', moss=0.3)
plaster = M('plaster_rough', '#d8c8a8')
thatch = M('thatch', '#a88a50', scale=1.5)
tile = M('roof_tile', '#a05a40')
slate = M('roof_slate', '#5a6480')
win = P.painted('window', 0.3, emit=1.0, kind='glass')
iron = P.iron()


# ------------------------------------------------------------------ gnarled trees
def gnarl(h, r, lean=0.0, depth=3, limbs=4):
    """Twisted trunk with clawing boughs; leans toward +X."""
    def bough(p, d, Ln, rad, k, n=5):
        pts, rs = [tuple(p)], [rad]; cur = Vector(p); dd = Vector(d).normalized(); ph = rnd(0, 6)
        for i in range(1, n + 1):
            dd = (dd + Vector((math.sin(ph + i * 1.7) * 0.45 + lean * 0.15, rnd(-0.25, 0.3), math.cos(ph * 1.3 + i * 1.5) * 0.45))).normalized()
            cur = cur + dd * Ln / n; pts.append(tuple(cur)); rs.append(rad * (1 - 0.7 * i / n))
        tube(bark, pts, rs, 6 if k > 1 else 4 if k == 1 else 3)
        if k > 0:
            for j in range(2):
                q = n if j else max(1, n - 2)
                nd = dd + Vector((rnd(-1, 1), rnd(-0.1, 0.7), rnd(-1, 1)))
                bough(pts[q], nd, Ln * 0.62, rs[q] * 0.8, k - 1, 3)
        return pts
    trunk = [(lean * h * 0.12 * (i / 6) ** 1.5 + 0.3 * math.sin(i * 1.3), -0.8 + h * 0.5 * i / 6, 0.3 * math.cos(i * 1.1)) for i in range(7)]
    tube(bark, trunk, [r * (1.7 if i == 0 else 1.25 - 0.5 * i / 6) for i in range(7)], 10)
    for i in range(6):
        a = i * TAU / 6 + rnd(0, .6); c, s = math.sin(a), math.cos(a)
        tube(bark, [(c * r * 0.5, r * 1.6, s * r * 0.5), (c * r * 1.5, r * 0.4, s * r * 1.5), (c * r * 2.6 + rnd(-.4, .4), 0.05, s * r * 2.6), (c * r * 3.6, -0.5, s * r * 3.6)], [r * 0.55, r * 0.45, r * 0.25, r * 0.08], 5)
    for i in range(limbs):
        a = i * TAU / limbs + rnd(0, 1)
        bough(trunk[-1 - i % 3], (math.sin(a) + lean, 0.9, math.cos(a)), h * 0.42, r * 0.6, depth)
    for i in range(3):
        q = trunk[2 + i]; K.blob(bark, q[0] + r * 0.8 * math.sin(i * 2), q[1], q[2] + r * 0.8 * math.cos(i * 2), r * 0.5, sub=1)


with K.group('gnarl'): gnarl(13, 0.7, 0, 3, 4)
with K.group('gnarl2'): gnarl(11, 0.6, 0.3, 2, 5)
with K.group('gnarl3'): gnarl(12, 0.6, 0.2, 1, 5)
with K.group('arch'): gnarl(15, 0.8, 1.3, 2, 5)
with K.group('oak'): P.tree(0, 0, 0, 11, 5, '#8aa048', 70, 0)
with K.group('oak2'): P.tree(0, 0, 0, 9, 4.5, '#b0a040', 60, 0)
with K.group('poplar'):
    rod(M('bark'), (0, -0.5, 0), (0, 6, 0), 0.3, 6, r2=0.15)
    for i in range(5): P.leaves((0, 3.5 + i * 1.9, 0), 1.9 - abs(i - 1.3) * 0.3, 16, 2.2, '#7a9a48', 0, (1, 1.3, 1), centre=(0, 7, 0), span=4)
with K.group('shrub'): P.bush(0, 0, 0, 1.4, '#7a9048', 12)
with K.group('thorn'):
    for i in range(9):
        a = i * 0.7; tube(bark, K.spline([(0, -0.2, 0), (math.sin(a) * 0.6, 1, math.cos(a) * 0.6), (math.sin(a + 0.5) * 1.4, rnd(0.8, 1.8), math.cos(a + 0.5) * 1.4), (math.sin(a + 0.8) * 2, 0.2, math.cos(a + 0.8) * 2)], 2), [0.07] + [0.06 - 0.008 * k for k in range(6)], 3)
with K.group('boulder'): P.rock(0, 0, 0, 1.6, m=M('rock_mossy', '#6e6a60'), sub=1)
with K.group('log'):
    tube(bark, [(-3, 0.3, 0), (0, 0.4, 0.2), (3, 0.3, 0)], [0.5, 0.45, 0.35], 8, cap=True); rod(bark, (0.5, 0.6, 0.2), (1.2, 1.8, 0.5), 0.15, 5, r2=0.05)
with K.group('shrooms'):
    for i in range(5):
        x, z, s = rnd(-.5, .5), rnd(-.5, .5), rnd(0.6, 1.4)
        cyl(P.stuff('matte'), x, 0, z, 0.05 * s, 0.3 * s, n=6, col='#e0d8c0'); lathe(P.stuff('gloss'), [(0.2 * s, 0), (0.16 * s, 0.1 * s), (0, 0.16 * s)], x, 0.28 * s, z, 8, '#b83a28')
with K.group('hay'):
    lathe(M('hay', '#c8a860'), [(1.5, -0.2), (1.7, 0.8), (1.5, 1.8), (0.8, 2.8), (0, 3.3)], n=12, wob=0.08, sharp=80); rod(rough, (0, 3, 0), (0, 3.9, 0), 0.05, 4)
with K.group('bale'):
    with at(0, 0.7, 0, rx=PI / 2): cyl(M('hay', '#c8a860'), 0, -0.6, 0, 0.75, 1.2, n=12, bot=True)
with K.group('lamp'):
    lathe(iron, [(0.2, 0), (0.12, 0.4), (0.07, 0.6), (0.05, 3.4), (0.1, 3.5)], n=8); P.lantern(0, 3.5, 0, 1.5)
with K.group('far'):
    # cheap distant tree
    rod(bark, (0, -1, 0), (0, 5, 0), 0.5, 5, cap=False)
    K.blob(M('foliage', '#5a7030', tag='fartree'), 0, 8, 0, 4.5, (1, 0.9, 1), 0.3, sub=1)
    P.leaves((0, 8, 0), 5, 14, 5.5, '#8aa048', 0, core=False)


# ------------------------------------------------------------------ buildings (front faces +Z)
def frame_face(w, h, n, y=0, z=0):
    with at(0, y, z):
        for i in range(n + 1): box(timber, -w / 2 + i * w / n, h / 2, 0.04, 0.24, h, 0.14, 0)
        for yy in (0.12, h - 0.12): box(timber, 0, yy, 0.05, w + 0.2, 0.24, 0.16, 0)


def doorway(w=1.3, h=2.3, x=0, z=0, m=plank):
    prism(m, K.arch(w, h, 8, 0, x), z, z + 0.08); K.archband(timber, w, h, 0.15, z, z + 0.15, x, 0, 8)
    slab(stone, x - w / 2 - 0.3, -0.3, z, x + w / 2 + 0.3, 0.12, z + 0.7, 0.03)


def cottage(w, d, h, rh, roof, wall=plaster):
    slab(stone, -w / 2 - 0.1, -2, -d / 2 - 0.1, w / 2 + 0.1, 0.7, d / 2 + 0.1, 0.05)
    slab(wall, -w / 2, 0.6, -d / 2, w / 2, h, d / 2, 0.04)
    with at(yaw=PI / 2): P.roof_uv_gable(roof, d, w, rh, h, 0.6, 0, 0, wall, 0.35, 0.25)
    for k, (fx, fz, fw) in enumerate(((0, d / 2, w), (w / 2, 0, d), (0, -d / 2, w), (-w / 2, 0, d))):
        with at(fx, 0, fz, k * PI / 2):
            n = max(2, round(fw / 2.4)); frame_face(fw, h - 0.7, n, 0.7)
            for i in range(n):
                x = -fw / 2 + (i + 0.5) * fw / n
                if k == 0 and i == n // 2: doorway(1.3, 2.4, x, 0.02)
                elif k < 2 or i % 2 == 0:
                    P.window(timber, x, 1.5, 1.0, 1.2, 0.02, win, 0.15, 0.12, True, True, 'rect')
                    if k == 0:
                        box(plank, x, 1.2, 0.3, 1.3, 0.25, 0.35, 0.02); P.bouquet(x, 1.4, 0.3, 0.3, n=8)


def stack(x, z, top):
    slab(stone, x - 0.6, 0, z - 0.6, x + 0.6, top, z + 0.6, 0.05); slab(stone, x - 0.75, top - 0.4, z - 0.75, x + 0.75, top, z + 0.75, 0.04)


with K.group('cottage', shade=True):
    cottage(8, 6, 3.6, 4, thatch); stack(2, 0, 9.2)
    P.barrel(-3, 0, 3.8, 0.45, 1.1); P.barrel(-2.1, 0, 3.9, 0.4, 0.9)
with K.group('cottage2', shade=True):
    cottage(7, 6, 4.4, 4, tile, M('plaster_rough', '#d8b890')); stack(-3.6, 0.5, 9.5)
    P.crate(2.6, 0, 3.8, 0.9, 0.3); P.sack(1.6, 0, 3.7, 1, 0.4)
with K.group('barn', shade=True):
    red = M('wood_painted', '#8a3a2a', wear=0.6)
    slab(stone, -5.1, -2, -4.1, 5.1, 0.6, 4.1, 0.05); slab(red, -5, 0.5, -4, 5, 5, 4, 0.04)
    P.roof_uv_gable(M('roof_shingle', '#6a5a50', scale=1.3), 10, 8, 4.5, 5, 0.6, 0, 0, red, 0.25)
    white = M('wood_painted', '#d8d0c0')
    for s in (-1, 1):
        box(red, s * 1.1, 1.9, 4.05, 2.1, 3.8, 0.1, 0.02)
        for a in (-1, 1): beam(white, (s * 1.1 - 1, 1.9 - a * 1.8, 4.13), (s * 1.1 + 1, 1.9 + a * 1.8, 4.13), 0.18, 0.06, bev=0)
        box(white, s * 2.25, 2, 4.1, 0.25, 4, 0.2, 0); box(white, s * 4.95, 2.7, 4, 0.3, 4.6, 0.3, 0)
    box(white, 0, 4, 4.1, 4.8, 0.3, 0.2, 0); box(timber, 0, 6.3, 4.05, 1.6, 1.6, 0.1, 0.02); box(M('hay'), 0, 5.8, 4.2, 1.4, 0.5, 0.6, 0.1)


def townhouse(w, d, floors, wall, roof):
    slab(stone, -w / 2, -2, -d / 2, w / 2, 3.6, d / 2, 0.05)
    with at(0, 0, d / 2):
        doorway(1.6, 2.8, -w / 4); P.window(stone, w / 4, 1.1, 1.8, 1.6, 0, win, 0.2, 0.2, True, True, 'rect')
    y = 3.6
    for f in range(floors):
        e = 0.35 * (f + 1)
        slab(wall, -w / 2 - e, y, -d / 2 - e, w / 2 + e, y + 3.2, d / 2 + e, 0.04)
        for k, (fx, fz, fw) in enumerate(((0, d / 2 + e, w + 2 * e), (w / 2 + e, 0, d + 2 * e), (-w / 2 - e, 0, d + 2 * e))):
            with at(fx, y, fz, (0, PI / 2, -PI / 2)[k]):
                frame_face(fw, 3.2, 3)
                for i in range(3):
                    x = (i - 1) * fw / 3
                    if i == 1 and k: beam(timber, (x - 1, 0.2, 0.04), (x + 1, 3, 0.04), 0.18, 0.1, bev=0)
                    else: P.window(timber, x, 0.9, 1.0, 1.5, 0.02, win, 0.15, 0.12, True, True, 'rect')
        y += 3.2
    e = 0.35 * floors
    P.roof_uv_gable(roof, w + 2 * e, d + 2 * e, w * 0.8, y, 0.5, 0, 0, wall, 0.25)
    with at(0, y, d / 2 + e):
        P.window(timber, 0, 0.8, 1.0, 1.6, 0.02, win, 0.15, 0.12, True, True)
        for s in (-1, 1): beam(timber, (s * (w / 2 + e), 0, 0.05), (0, w * 0.8, 0.05), 0.25, 0.15, bev=0)
    stack(w / 2 - 1, -d / 4, y + w * 0.7)


with K.group('house', shade=True):
    townhouse(8, 8, 1, M('plaster', '#e0c8a0'), tile)
    with at(2, 3.4, 4.1, rx=0.4): K.grid(P.painted('stripe_r', 0.9, double=True), lambda u, v: ((u - 0.5) * 3, 0, v * 1.6), 2, 1, flip=True)
with K.group('house2', shade=True):
    townhouse(7, 8, 2, M('plaster', '#b8c4c8'), slate)
    P.banner(P.painted('crest', 0.9), -2.2, 6.6, 4.9, 1.0, 2.6)

# windmill
MILL = 13
with K.group('mill', shade=True):
    lathe(plaster, [(4.2, -2), (3.8, 3), (2.6, MILL)], n=16)
    lathe(thatch, [(3.1, MILL - 0.3), (2.8, MILL + 1.5), (1.6, MILL + 3.2), (0, MILL + 4.2)], n=16)
    lathe(plank, [(3.4, 4), (5, 4), (5, 4.25), (3.4, 4.25)], n=16)
    for i in range(16):
        a = TAU * i / 16; rod(timber, (math.sin(a) * 4.9, 4.2, math.cos(a) * 4.9), (math.sin(a) * 4.9, 5.2, math.cos(a) * 4.9), 0.06, 4)
    torus(timber, 0, 5.2, 0, 4.9, 0.06, 24, 4)
    with at(0, 0, 4.0): doorway(1.5, 2.6)
    for y, r in ((6.5, 3.4), (9.5, 3.0)):
        with at(0, y, r): P.window(timber, 0, 0, 0.9, 1.4, -0.1, win, 0.2, 0.14, True, True, 'rect')
    rod(timber, (0, MILL + 0.5, 2), (0, MILL + 0.5, 3.8), 0.35, 8)
with K.group('sails'):
    ball(iron, 0, 0, 0, 0.6, n=8)
    for i in range(4):
        with at(rz=i * PI / 2):
            box(timber, 0, 5, 0, 0.35, 10, 0.3, 0.02)
            for k in range(8): box(plank, 1.1, 3 + k * 0.95, 0.05, 2.2, 0.1, 0.1, 0)
            for q in (1.1, 2.2): box(plank, q, 6.3, 0.05, 0.1, 6.8, 0.1, 0)
            K.grid(M('linen', '#e0d4b8'), lambda u, v: (0.2 + u * 1.9, 3 + v * 6.6, 0.12 + 0.08 * math.sin(v * 20)), 1, 8, uv=(2, 6), two=True)

# ------------------------------------------------------------------ static dressing along the road
# fences through the farmland
for s in (-1, 1):
    prev = None
    for i in range(70):
        z = 60 - i * 3
        gap = any(abs(z - q['z']) < 5 and (q['x'] - roadX(q['z'])) * s > 0 for q in L['SITES'])
        x, y, _ = beside(s * 9, z); top = (x + rnd(-.06, .06), y + rnd(1.1, 1.3), z)
        if gap: prev = None; continue
        beam(rough, (x, y - 0.3, z), top, 0.18, bev=0)
        if prev:
            for f in (0.5, 0.95): beam(rough, (prev[0], prev[1] - 1.2 + f, prev[2]), (top[0], top[1] - 1.2 + f, z), 0.1, 0.14, bev=0)
        prev = top

# low stone walls and a signpost where the wood ends
for s in (-1, 1):
    for i in range(12):
        z = 250 - i * 2.2; x, y, _ = beside(s * 8.5, z)
        box(stone, x, y + 0.3, z, 0.8, rnd(0.9, 1.3), 2.3, 0.12, K.jit(0.25), yaw=yawAt(z))
x, y, z = beside(7.5, 70)
with at(x, y, z, 0.3):
    box(rough, 0, 1.6, 0, 0.2, 3.4, 0.2, 0.02)
    for k, a in enumerate((0.2, 2.0, -1.2)):
        with at(0, 2.9 - k * 0.45, 0, a): prism(plank, [(0, -0.16), (1.3, -0.16), (1.6, 0), (1.3, 0.16), (0, 0.16)], -0.03, 0.03)
    with at(0, 1.5, 0.11): K.panel(P.painted('sign_wanted', 0.9), -0.3, -0.37, 0.3, 0.37, 0.01)
    box(plank, 0, 1.5, 0.08, 0.7, 0.85, 0.05, 0.01)
# kerbs and planters on the outskirts
for s in (-1, 1):
    path = [beside(s * 7, -150 - i * 5) for i in range(30)]
    K.sweep(stone, [(-0.25, -0.3), (0.25, -0.3), (0.25, 0.15), (-0.25, 0.15)], path)

# the city gate and skyline beyond the end of the road
gz = -290; gx, gy = roadX(gz), roadY(gz)
wall = M('stone_castle', '#c0b0a0', scale=2)
with at(gx, gy, gz):
    gate = K.arch(14, 14, 14, 0.01)
    prism(wall, K.rect(-16, -6, 16, 20), -4, 4, holes=[gate])
    K.archband(stone, 14, 14, 1.2, 3.8, 4.6, 0, 0, 14)
    P.merlons(wall, (-16, 20, 3.6), (16, 20, 3.6), 1.4, 1.6, 1, 0.8)
    for s in (-1, 1):
        P.tower(wall, slate, s * 17, -4, 1, 5.5, 30, stone, 16, 16, win, 5, 0.8)
        P.banner(P.painted('crest', 0.9), s * 10.5, 18, 4.3, 3, 9)
        slab(wall, s * 20, -8, -2, s * 160, 12, 2, 0.1); P.merlons(wall, (s * 22, 12, 1.6), (s * 120, 12, 1.6), 1.2, 2, 1.5, 0.8)
        for k in range(1, 4): P.tower(wall, slate, s * (20 + k * 40), -8, 0, 4.5, 26, stone, 12, 12, None, crown=False)
    K.panel(M('stone_dark', '#3a3430'), -8, 0, 8, 15, -3.9)
with K.group('skyline', noshadow=True):
    P.far_castle(gx + 10, gy + 22, -560, 3.0, 0.2, lit=0.5)
    lathe(M('grass', '#5a6a3a', tag='hill', noEdges=True, scale=8), [(260, -30), (200, 0), (140, 18), (100, 26), (0, 28)], gx + 10, gy, -580, 24, wob=0.05)
    for i in range(70):
        x = gx + rnd(-170, 170); z = rnd(-440, -310); y = gy + (-z - 300) * 0.1
        P.far_house(x, y - 4, z, rnd(8, 14), rnd(8, 12), rnd(12, 22), rnd(-.4, .4), R.choice(['#c8b8a0', '#d8c0a0', '#b0a898', '#c8a890']), R.choice(['#8a4a3a', '#4a5478', '#6a4a3a']), 0.5)

K.ground_shade(0, 1.2, 0.75, 0.05)
K.S['groups']['verge'] = K.S['groups'].pop('static'); K.S['meta']['verge'] = ((0, 0, 0), {})
K.finish('road')
