"""blender -b --python models.py -- [names...]
Models the architecture, landmarks, props and vegetation of Anathem and writes kit.bin."""
import sys, os, math, random, pickle
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
import bpy

OUT = os.environ.get('AN_OUT', os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/anathem/assets'))
REG = {}
def piece(ao=1.5, ground=True):
    def w(f): REG[f.__name__] = (f, ao, ground); return f
    return w

R = random.Random(11)
WARM = (1.0, 0.62, 0.3); COOL = (0.5, 0.75, 1.0); STONE = (1, 0.97, 0.92); DARKW = (0.55, 0.45, 0.4)


def column(p, x, z, h, r=0.3, y=0, n=12, mat='ashlar'):
    p.use(mat, STONE)
    p.box(x, y, z, r * 2.8, r * 0.6, r * 2.8, bev=0.02)
    p.lathe([(r * 1.35, 0), (r * 1.35, r * .25), (r * 1.15, r * .4), (r * 1.25, r * .55), (r, r * .8), (r, r * .8), (r * .88, h - r * 1.6), (r * .88, h - r * 1.6),
             (r * 1.05, h - r * 1.5), (r * .95, h - r * 1.35), (r * 1.4, h - r * .9)], x, y + r * .6, z, n)
    p.box(x, y + h - r * 0.4, z, r * 3, r * 0.4, r * 3, bev=0.02)


def pier(p, x, z, h, r=0.6, mat='ashlar'):
    """Clustered gothic pier."""
    p.use(mat, STONE)
    p.cyl(x, 0, z, r * 1.5, 0.5, 8); p.cyl(x, 0.5, z, r * 1.3, 0.3, 8)
    p.cyl(x, 0.8, z, r, h - 1.4, 8)
    for i in range(8):
        a = i * pi / 4; p.cyl(x + sin(a) * r, 0.8, z + cos(a) * r, r * 0.28, h - 1.4, 6)
    p.cyl(x, h - 0.7, z, r * 1.25, 0.4, 8, r2=r * 1.6); p.cyl(x, h - 0.3, z, r * 1.65, 0.3, 8)


def window_shape(w, h, kind='point', n=10):
    return [(-w / 2, 0), (w / 2, 0)] + arch_pts(w / 2, h, kind, n)[::-1]


# ------------------------------------------------------------------ architecture modules (4 m bays)
@piece()
def arcade(p):
    """One cloister bay, 4 m wide, facing +z."""
    p.use('ashlar', STONE)
    p.arch(0, 0, 0, 4, 2.6, 0.35, 0.6, 'point', top=5.2)
    p.use('marble', (1, .95, .88)); p.ring(0, 0, 0.05, 1.65, 2.6, 0.18, 0.75, 'point')
    for s in (-1, 1):
        column(p, s * 1.72, 0.32, 2.6, 0.11, n=8, mat='marble'); column(p, s * 1.72, -0.32, 2.6, 0.11, n=8, mat='marble')
    p.use('ashlar', 0.9); p.box(0, 5.2, 0, 4, 0.25, 0.9, bev=0.04); p.box(0, 5.45, 0, 4, 0.2, 0.7)


@piece()
def arcade_round(p):
    p.use('ashlar', (1.05, .95, .82))
    p.arch(0, 0, 0, 4, 2.8, 0.4, 0.8, 'round', top=5.0)
    p.use('marble', (1, .9, .8)); p.ring(0, 0, 0, 1.6, 2.8, 0.22, 0.95, 'round')
    for s in (-1, 1): p.box(s * 1.8, 2.65, 0, 0.6, 0.2, 1.0, bev=0.03); p.box(s * 1.8, 0, 0, 0.55, 0.4, 0.95, bev=0.03)
    p.use('ashlar', (1, .9, .8)); p.box(0, 5.0, 0, 4, 0.3, 1.1, bev=0.05)


@piece()
def wall(p):
    """Plain 4 x 6 m interior wall with plinth and cornice. Front at z=0."""
    p.use('ashlar', STONE); p.box(0, 0, -0.3, 4, 6, 0.6)
    p.use('block', 1.1); p.box(0, 0, 0.04, 4, 0.9, 0.12, bev=0.02)
    p.use('ashlar', 1.05); p.box(0, 5.6, 0.1, 4, 0.4, 0.25, bev=0.05); p.box(0, 5.4, 0.05, 4, 0.2, 0.12)


@piece()
def wall_win(p):
    p.use('ashlar', STONE)
    hole = [(x, y + 1.6) for x, y in window_shape(1.8, 2.2)]
    p.extrude([(-2, 0), (2, 0), (2, 6), (-2, 6)], 0.6, 0, 0, -0.3, holes=[hole])
    p.use('marble', (1, .95, .9)); p.ring(0, 1.6, 0.02, 0.9, 2.2, 0.16, 0.16, 'point')
    for s in (-1, 1): p.box(s * 0.98, 1.6, 0.02, 0.16, 2.2, 0.16)
    p.box(0, 1.45, 0.05, 2.3, 0.15, 0.3, bev=0.03); p.box(0, 1.6, -0.3, 0.08, 3.4, 0.1); p.box(0, 3.0, -0.3, 1.8, 0.07, 0.1)
    p.use('lit', (1, 1, 1)); p.shape('window', hole, (0, 0, -0.36), lit=True)
    p.use('block', 1.1); p.box(0, 0, 0.04, 4, 0.9, 0.12, bev=0.02)
    p.use('ashlar', 1.05); p.box(0, 5.6, 0.1, 4, 0.4, 0.25, bev=0.05)


@piece()
def wall_glass(p):
    """Tall 6 x 14 m bay with a stained lancet."""
    p.use('ashlar', STONE)
    hole = [(x, y + 4) for x, y in window_shape(2.6, 5.5)]
    p.extrude([(-3, 0), (3, 0), (3, 14), (-3, 14)], 1.0, 0, 0, -0.5, holes=[hole])
    p.use('marble', (1, .95, .9)); p.ring(0, 4, 0, 1.3, 5.5, 0.25, 0.3, 'point')
    for s in (-1, 1): p.box(s * 1.42, 4, 0, 0.25, 5.5, 0.3)
    p.box(0, 3.8, 0.05, 3.4, 0.2, 0.4)
    for s in (-0.43, 0.43): p.box(s, 4, -0.5, 0.1, 7, 0.12)
    p.use('lit'); p.shape('stained', hole, (0, 0, -0.6), lit=True)
    p.use('block', 1.1); p.box(0, 0, 0.05, 6, 1.2, 0.15)
    p.use('ashlar', 1.05); p.box(0, 3.3, 0.1, 6, 0.25, 0.25); p.box(0, 13.5, 0.15, 6, 0.5, 0.4)


@piece()
def wall_door(p):
    p.use('ashlar', STONE)
    p.arch(0, 0, -0.3, 4, 2.4, 1.0, 0.6, 'point', top=6)
    p.use('marble', (1, .95, .9)); p.ring(0, 0, 0, 1.0, 2.4, 0.2, 0.25, 'point')
    for s in (-1, 1): p.box(s * 1.1, 0, 0, 0.2, 2.4, 0.25)
    p.use('planks', (1.3, 1.1, 1.0)); p.extrude(window_shape(2.0, 2.4), 0.1, 0, 0, -0.3)
    p.use('metal', 0.3)
    for y in (0.6, 1.6, 2.5): p.box(0, y, -0.23, 1.9, 0.08, 0.04)
    p.use('ashlar', 1.05); p.box(0, 5.6, 0.1, 4, 0.4, 0.25, bev=0.05)


@piece()
def col(p): column(p, 0, 0, 5, 0.32)


@piece(2)
def gpier(p): pier(p, 0, 0, 10, 0.55)


@piece(0, False)
def rib(p):
    """Vault rib spanning 8 m along x, springing at y=0."""
    p.use('ashlar', 1.05)
    pts = arch_pts(4, 0, 'soft', 16)
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]): p.beam((x0, y0, 0), (x1, y1, 0), 0.35, 0.45)


@piece(0, False)
def vault(p):
    """Groin vault over an 8 x 8 bay, seen from below."""
    n = 8; pts = arch_pts(4, 0, 'soft', 16)
    def hgt(t):  # t in -4..4
        for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
            if x0 <= t <= x1: return y0 + (y1 - y0) * (t - x0) / (x1 - x0 + 1e-9)
        return 0
    p.use('plaster', (0.95, 0.9, 0.82))
    xs = [-4 + 8 * i / 12 for i in range(13)]
    G = [[(x, max(hgt(x), hgt(z)) + 0.15, z) for x in xs] for z in xs]
    p.grid(G)
    p.use('ashlar', 1.0)
    for s in (-1, 1):
        path = [(x, hgt(x) + 0.05, s * x) for x in xs]; p.tube(path, 0.16, 5)
    p.use('brass'); p.ball(0, hgt(0) - 0.05, 0, 0.3, 8)


@piece(0, False)
def truss(p):
    """Timber roof truss spanning 12 m."""
    p.use('wood', DARKW)
    p.box(0, 0, 0, 12.4, 0.35, 0.3)
    for s in (-1, 1):
        p.beam((s * 6.2, 0.2, 0), (0, 3.6, 0), 0.3, 0.3); p.beam((0, 0.3, 0), (s * 3, 1.9, 0), 0.2); p.beam((s * 3, 0.3, 0), (s * 3, 1.9, 0), 0.18)
        p.beam((s * 6, -1.6, 0), (s * 4.6, 0.1, 0), 0.22)
    p.box(0, 0.3, 0, 0.28, 3.3, 0.28)


@piece()
def stairs(p):
    p.use('flag', 1.1)
    for i in range(8): p.box(0, 0, -i * 0.4, 3, 0.2 * (i + 1), 0.4)


@piece()
def balustrade(p):
    p.use('ashlar', STONE); p.box(0, 0, 0, 4, 0.15, 0.4); p.box(0, 0.95, 0, 4, 0.14, 0.42, bev=0.03)
    for i in range(10): p.lathe([(0.09, 0), (0.06, .1), (0.11, .3), (0.05, .6), (0.08, .8)], -1.8 + i * 0.4, 0.15, 0, 6)


@piece(2)
def rampart(p):
    """8 m of concent wall."""
    p.use('block', 1.15); p.box(0, 0, 0, 8, 5, 1.4)
    p.use('ashlar', 0.95); p.box(0, 5, 0, 8, 0.3, 1.7, bev=0.05); p.box(0, 0, 0, 8, 0.8, 1.7)
    p.box(3.6, 0, 0.9, 0.8, 4.2, 0.6, taper=0.7)


@piece(2)
def lowwall(p):
    p.use('wall'); p.box(0, 0, 0, 4, 1.0, 0.6, bev=0.05); p.use('ashlar', .9); p.box(0, 1.0, 0, 4.02, 0.12, 0.7, bev=0.03)


@piece(3)
def house(p):
    """Mathic range building 12 x 7."""
    p.use('ashlar', STONE); p.box(0, 0, 0, 12, 7, 7)
    p.use('block', 1.1); p.box(0, 0, 0, 12.3, 1, 7.3)
    p.use('slate'); p.extrude([(-4, 7), (4, 7), (0, 10.5)], 12.8, ry=90)
    p.use('ashlar', STONE); p.extrude([(-3.5, 7), (3.5, 7), (0, 10)], 12.9, ry=90, s=(0.97, 1, 1))
    for s in (1, -1):
        for i in range(5):
            x = -4.8 + i * 2.4
            for y in (1.4, 4.3):
                sh = window_shape(1.0, 1.3, 'point', 6)
                p.use('dark'); p.extrude(sh, 0.1, x, y, s * 3.5)
                p.use('marble', (.95, .9, .85)); p.ring(x, y, s * 3.52, 0.5, 1.3, 0.12, 0.14, 'point', n=6); p.box(x, y - 0.1, s * 3.55, 1.3, 0.1, 0.2)
        for i in range(6): p.use('block', 1.1); p.box(-6 + i * 2.4, 0, s * 3.7, 0.5, 5.5, 0.5, taper=0.6)
    p.use('block', 1.1); p.box(3, 8, 1, 1, 3.5, 1)


@piece(3)
def tower(p):
    p.use('ashlar', STONE); p.cyl(0, 0, 0, 3, 14, 12, r2=2.7)
    p.use('block', 1.1); p.cyl(0, 0, 0, 3.4, 1.5, 12, r2=3.1); p.cyl(0, 13, 0, 2.8, 1.2, 12, r2=3.4); p.cyl(0, 14.2, 0, 3.4, 1, 12)
    p.use('slate'); p.cyl(0, 15.2, 0, 3.6, 7, 12, r2=0)
    p.use('brass'); p.cyl(0, 22, 0, 0.08, 2, 6); p.ball(0, 22.6, 0, 0.25, 8)
    for i in range(6):
        with p.at(ry=i * 60):
            p.use('dark'); p.extrude(window_shape(0.8, 1.4, 'point', 6), 0.3, 0, 9, 2.75); p.extrude(window_shape(0.5, 1.0, 'point', 6), 0.3, 0, 5, 2.85)


# ------------------------------------------------------------------ the Mynster
def spire(p, x, y, z, r, h, n=8):
    p.use('ashlar', STONE); p.cyl(x, y, z, r, h * 0.3, n); p.cyl(x, y + h * 0.3, z, r * 1.15, h * 0.7, n, r2=0)
    p.use('brass'); p.ball(x, y + h, z, r * 0.25, 6)


def buttress(p, a, b, w):
    a, b = Vector(a), Vector(b); n = 8; pts = []
    for i in range(n + 1):
        t = i / n; q = a.lerp(b, t); q.y = a.y + (b.y - a.y) * (1 - (1 - t) ** 2); pts.append(q)
    for u, v in zip(pts, pts[1:]): p.beam(u, v, w, w * 1.6)
    p.beam(a + Vector((0, w * 3, 0)), b + Vector((0, w, 0)), w * 0.8, w)


@piece(14, True)
def mynster(p):
    """The Mynster of Saunt Edhar, about 150 m to the Pinnacle."""
    S1 = (1.0, 0.96, 0.9)
    p.use('rock', 1.0); p.lathe([(62, -30), (58, -8), (52, 0), (0, 0)], n=10, smooth=False)
    p.use('block', 1.2); p.box(0, 0, 0, 84, 4, 84)
    # body
    p.use('ashlar', S1); p.box(0, 4, 0, 64, 34, 64); p.box(0, 4, 0, 76, 26, 30); p.box(0, 4, 0, 30, 26, 76)
    for k in range(4):
        with p.at(ry=k * 90):
            p.use('slate'); p.extrude([(-16, 30), (16, 30), (0, 40)], 14, 0, 0, 32)
            p.use('ashlar', S1); p.extrude([(-15, 30), (15, 30), (0, 39)], 1, 0, 0, 38.2)
            p.use('dark'); p.extrude(window_shape(8, 10), 1, 0, 4, 38)
            p.use('marble', S1); p.ring(0, 4, 38.3, 4, 10, 1.2, 1.5, 'point'); p.ring(0, 4, 38.6, 5.4, 10, 0.8, 1, 'point')
            p.use('dark'); p.cyl(0, 27, 38, 3.2, 0.6, 16, rx=90)
            p.use('marble', S1); p.torus(0, 27, 38.6, 3.3, 0.4, 20, 4, rx=90)
            for s in (-1, 1):
                for i in range(2):
                    x = s * (19 + i * 7)
                    p.use('dark'); p.extrude(window_shape(3.4, 12, 'point', 8), 1, x, 12, 32)
                    p.use('ashlar', 0.92); p.box(x + s * 3.5, 4, 33.5, 1.8, 30, 3, taper=0.6)
                    spire(p, x + s * 3.5, 34, 33, 1.0, 8)
            # fendant's ledge with corbels
            p.use('block', 1.2); p.box(0, 38, 33, 70, 2, 5)
            for i in range(-8, 9): p.box(i * 4, 35, 33, 1.2, 3, 3, taper=1.6)
            p.use('ashlar', S1); p.box(0, 40, 35.2, 70, 1.6, 0.6)
            p.box(0, 40, 24, 44, 8, 8)
    # corner towers
    for sx in (-1, 1):
        for sz in (-1, 1):
            x, z = sx * 32, sz * 32
            p.use('ashlar', S1); p.box(x, 4, z, 14, 56, 14); p.cyl(x, 60, z, 7.5, 10, 8, phase=22.5)
            p.use('block', 1.2)
            for y in (20, 38, 58): p.box(x, y, z, 15.5, 1.5, 15.5)
            for k in range(4):
                with p.at(x, 0, z, ry=k * 90):
                    p.use('dark')
                    for o in (-3, 3): p.extrude(window_shape(2.6, 9, 'point', 6), 1, o, 44, 7)
                    p.extrude(window_shape(3, 8, 'point', 6), 1, 0, 25, 7)
            for cx in (-1, 1):
                for cz in (-1, 1): spire(p, x + cx * 6.5, 60, z + cz * 6.5, 1.4, 14, 6)
            p.use('slate'); p.cyl(x, 70, z, 7.8, 20, 8, r2=0, phase=22.5)
            p.use('brass'); p.ball(x, 90, z, 0.9, 6)
            p.use('ashlar', S1); buttress(p, (x * 0.82, 62, z * 0.82), (sx * 12, 82, sz * 12), 1.6)
    # praesidium
    p.use('ashlar', S1); p.box(0, 38, 0, 28, 72, 28)
    for sx in (-1, 1):
        for sz in (-1, 1):
            p.use('block', 1.2); p.box(sx * 14, 38, sz * 14, 4, 74, 4); spire(p, sx * 14, 112, sz * 14, 2, 16, 6)
    p.use('block', 1.2)
    for y in (60, 80, 108): p.box(0, y, 0, 30, 1.8, 30)
    for k in range(4):
        with p.at(ry=k * 90):
            for o in (-8, 0, 8):
                p.use('dark'); p.extrude(window_shape(5, 9, 'point', 8), 1, o, 63, 14)
                p.use('marble', S1); p.ring(o, 63, 14.3, 2.5, 9, 0.6, 1, 'point', n=8); p.box(o, 63, 14.6, 0.5, 12, 0.5)
            p.use('brass'); p.cyl(0, 95, 13.8, 12, 1.2, 32, rx=90); p.torus(0, 95, 15, 11.6, 0.7, 32, 5, rx=90)
            p.use('decal'); p.disc('dial', (0, 95, 15.1), 11.2)
            p.mark(f'dial{k}', 0, 95, 15.5)
    # starhenge
    p.use('block', 1.2); p.cyl(0, 110, 0, 15, 4, 16, r2=19); p.use('flag', 1.1); p.cyl(0, 114, 0, 19, 1, 16)
    p.use('rock', 1.1)
    for i in range(16):
        a = i / 16 * 2 * pi; p.box(sin(a) * 17.5, 115, cos(a) * 17.5, 2.2, 6 + (i % 4 == 0) * 4, 1.6, ry=math.degrees(a), taper=0.8)
    p.use('ashlar', S1); p.lathe([(5, 115), (3.5, 122), (2.2, 140), (3, 141), (3, 142), (0, 142)], n=10)
    p.tube([(cos(t * .5) * (5.2 - t * .07), 115 + t * .6, sin(t * .5) * (5.2 - t * .07)) for t in range(40)], 0.5, 4)
    p.use('glow', (1, .9, .7)); p.lathe([(0, 142), (1.6, 145), (0, 149)], n=4, smooth=False)
    p.mark('top', 0, 146, 0)
    for i, a in enumerate((0.8, 2.6, 4.4)):
        p.use('metal', (0.5, 0.75, 0.65)); x, z = sin(a) * 10, cos(a) * 10
        p.lathe([(4 * cos(t * pi / 10), 4 * sin(t * pi / 10)) for t in range(6)], x, 117, z, 12); p.use('ashlar', S1); p.cyl(x, 115, z, 4, 2, 12)


@piece(10)
def crag(p):
    """The Thousanders' crag."""
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=48, radius1=60, radius2=22, depth=150)
    bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) > 1], cuts=20)
    for v in bm.verts:
        x, y, z = v.co; t = (z + 75) / 150; a = atan2(y, x); r = math.hypot(x, y)
        if r > 1:
            k = 1 + 0.45 * noise.fractal(Vector((cos(a) * 2.5, sin(a) * 2.5, t * 2)), 0.8, 2.2, 5) + 0.25 * (1 - t) ** 3
            k *= 1 - 0.12 * sin(t * pi)
            v.co = Vector((x * k + 8 * sin(t * 3), y * k * 0.8, z + 75 - 20))
        else: v.co.z += 55
    bmesh.ops.transform(bm, matrix=Matrix.Rotation(-pi / 2, 4, 'X'), verts=bm.verts[:])
    p.use('rock', (0.8, 0.85, 0.95)); p.addbm(bm, smooth=True)
    cx = 8 * sin(3)
    p.use('ashlar', (0.9, 0.88, 0.85)); p.lathe([(21, 125), (21, 140), (19, 140), (19, 130), (0, 130)], cx, 0, 0, 14, s=(1, 1, 0.8), smooth=False)
    for i in range(7):
        a = i / 7 * 2 * pi; x, z = cx + cos(a) * 17, sin(a) * 13; h = 14 + (i * 7) % 13
        p.use('ashlar', (0.9, 0.88, 0.85)); p.cyl(x, 130, z, 4, h, 8); p.use('slate', 0.8); p.cyl(x, 130 + h, z, 4.6, 10, 8, r2=0)
    p.use('ashlar', (0.9, 0.88, 0.85)); p.cyl(cx, 130, 0, 7, 34, 8); p.use('slate', 0.8); p.cyl(cx, 164, 0, 8, 18, 8, r2=0)
    p.mark('top', cx, 150, 0)


# ------------------------------------------------------------------ chancel
@piece(1)
def capstan(p):
    p.use('block', 1.2); p.cyl(0, 0, 0, 3.2, 0.15, 24); p.cyl(0, 0.15, 0, 2.4, 0.15, 24)
    p.use('brass', 0.8); p.lathe([(1.1, .3), (1.1, .5), (.8, .7), (.7, 1.1), (.95, 1.2), (.95, 1.6), (.6, 1.8), (.3, 1.9), (.25, 3), (0, 3.1)], n=20)
    p.use('wood', (0.8, 0.7, 0.6))
    for i in range(4):
        with p.at(ry=i * 90 + 45): p.cyl(0, 1.4, 0.5, 0.07, 3.6, 8, rx=90); p.use('brass'); p.ball(0, 1.4, 4.1, 0.1, 8); p.use('wood', (0.8, 0.7, 0.6))


@piece(0.5, False)
def meteorite(p):
    p.use('metal', (0.45, 0.4, 0.38)); p.rock(0, 0, 0, 1.3, (1, 1.25, 0.9), 4, 0.35, 3)
    p.use('brass'); p.torus(0, 0, 0, 1.35, 0.08, 24, 6); p.torus(0, 0, 0, 1.5, 0.07, 24, 6, rx=90); p.torus(0, 0, 0, 1.5, 0.07, 24, 6, rx=90, ry=90)
    p.torus(0, 1.9, 0, 0.25, 0.07, 12, 6, rx=90)


@piece(0, False)
def chain(p):
    p.use('metal', 0.35)
    for i in range(40): p.torus(0, i * 0.5, 0, 0.16, 0.05, 8, 4, rx=90, ry=90 * (i % 2), s=(1, 1, 1.6))


def platonic(kind, r):
    bm = bmesh.new()
    if kind == 'cube': bmesh.ops.create_cube(bm, size=r * 1.3)
    elif kind == 'octa':
        vs = [bm.verts.new(v) for v in ((r, 0, 0), (-r, 0, 0), (0, r, 0), (0, -r, 0), (0, 0, r), (0, 0, -r))]
        bmesh.ops.convex_hull(bm, input=vs)
    elif kind == 'ico': bmesh.ops.create_icosphere(bm, subdivisions=1, radius=r)
    else:
        f = (1 + 5 ** .5) / 2; pts = []
        for a in (-1, 1):
            for b in (-1, 1):
                for c in (-1, 1): pts.append((a, b, c))
                pts += [(0, a / f, b * f), (a / f, b * f, 0), (b * f, 0, a / f)]
        bmesh.ops.convex_hull(bm, input=[bm.verts.new(Vector(q) * r * 0.6) for q in pts])
        bmesh.ops.dissolve_limit(bm, angle_limit=0.05, verts=bm.verts[:], edges=bm.edges[:])
    bmesh.ops.bevel(bm, geom=bm.edges[:], offset=r * 0.05, segments=1, affect='EDGES')
    return bm


for _k in ('cube', 'octa', 'dodeca', 'ico'):
    def _w(p, k=_k):
        p.use('basalt', 0.8); p.addbm(platonic(k, 1.1)); p.use('brass'); p.cyl(0, 0.9, 0, 0.12, 0.6, 8); p.torus(0, 1.6, 0, 0.18, 0.05, 10, 4, rx=90)
    REG['w_' + _k] = (_w, 0, False)


@piece(0, False)
def gear(p):
    n = 24; pts = []
    for i in range(n):
        for f, r in ((0, 2.0), (0.15, 2.3), (0.45, 2.3), (0.6, 2.0)):
            a = (i + f) / n * 2 * pi; pts.append((r * cos(a), r * sin(a)))
    holes = [[(1.65 * cos(a + t), 1.65 * sin(a + t)) for t in (0.15, 0.5, 0.85, 1.2, 1.42)] + [(0.6 * cos(a + t), 0.6 * sin(a + t)) for t in (1.3, 0.8, 0.3)] for a in [i * pi / 2 for i in range(4)]]
    p.use('brass', 0.85); p.extrude(pts, 0.3, holes=holes)
    p.use('metal', 0.4); p.cyl(0, 0, -0.4, 0.3, 0.8, 12, rx=90)


@piece(1.5)
def screenwall(p):
    """Chancel screen, 8 m wide."""
    p.use('ashlar', STONE); p.arch(0, 0, 0, 8, 7, 0.6, 0.8, 'point', top=13)
    hole = [(-3.4, 0), (3.4, 0)] + arch_pts(3.4, 7, 'point')[::-1]
    p.use('lit', (0.16, 0.13, 0.1)); p.shape('lattice', hole, (0, 0, 0), lit=True)
    p.use('wood', DARKW)
    for x in (-1.7, 0, 1.7): p.box(x, 0, 0.05, 0.14, 10 if x else 12, 0.14)
    for y in (2.5, 5, 7): p.box(0, y, 0.05, 6.8, 0.14, 0.14)
    p.box(0, 0, 0.05, 6.8, 0.8, 0.2)


@piece(0.5)
def orrery(p):
    p.use('wood', DARKW); p.lathe([(.8, 0), (.8, .1), (.3, .3), (.15, .9), (.5, 1.1), (0, 1.1)], n=16)
    p.use('glow', (1, .7, .3)); p.ball(0, 1.9, 0, 0.22, 12)
    for i, r in enumerate((0.45, 0.7, 0.95, 1.25)):
        p.use('brass'); p.torus(0, 1.9, 0, r, 0.012, 40, 4)
        a = i * 2.1; x, z = cos(a) * r, sin(a) * r
        p.tube([(0, 1.15 + i * .08, 0), (x, 1.15 + i * .08, z), (x, 1.9, z)], 0.012, 4)
        p.use('plain', [(0.6, .5, .4), (.3, .5, .8), (.8, .4, .25), (.8, .7, .5)][i]); p.ball(x, 1.9, z, 0.06 + i * 0.02, 10)
    p.use('brass'); p.cyl(0, 1.1, 0, 0.03, 0.7, 6)


@piece(0.5, False)
def chandelier(p):
    p.use('metal', 0.3); p.torus(0, 0, 0, 1.4, 0.05, 24, 5); p.torus(0, 0.5, 0, 0.8, 0.04, 18, 5); p.cyl(0, 0, 0, 0.03, 6, 4)
    for i in range(12):
        a = i / 12 * 2 * pi; x, z = cos(a) * 1.4, sin(a) * 1.4
        p.use('plain', (0.9, .85, .7)); p.cyl(x, 0, z, 0.03, 0.2, 6); p.use('glow', WARM); p.ball(x, 0.26, z, 0.045, 6, s=(1, 1.6, 1))
        if i % 3 == 0: p.use('metal', 0.3); p.tube([(x, 0, z), (0, 1.8, 0)], 0.015, 4)


# ------------------------------------------------------------------ furniture
@piece(0.6)
def shelf(p):
    """Bookcase 3 m wide, 4 m tall, front +z."""
    p.use('wood', DARKW)
    p.box(0, 0, -0.22, 3, 4, 0.06); p.box(0, 0, 0, 3.1, 0.3, 0.56, bev=0.02); p.box(0, 4, 0, 3.2, 0.2, 0.64, bev=0.03); p.box(0, 4.2, 0, 3.3, 0.08, 0.7)
    for s in (-1.5, 0, 1.5): p.box(s, 0, 0, 0.1, 4, 0.52)
    for i in range(8):
        y = 0.3 + i * 0.46; p.use('wood', DARKW); p.box(0, y, 0, 3, 0.04, 0.5)
        p.use('books'); r = (i * 3 + 1) % 4; u = R.random() * 0.4
        p.quad((0, y + 0.25, 0.12), 2.9, 0.42, uv=(u, r / 4, u + 0.6, r / 4 + 0.25))


@piece(0.6)
def table(p):
    p.use('wood', (0.8, 0.7, 0.62)); p.box(0, 0.74, 0, 3.2, 0.07, 1.1, bev=0.015)
    for x in (-1.3, 1.3):
        for z in (-0.4, 0.4): p.lathe([(.06, 0), (.07, .1), (.04, .2), (.07, .4), (.04, .6), (.06, .74)], x, 0, z, 8)
        p.box(x, 0.15, 0, 0.06, 0.08, 0.8)
    p.box(0, 0.15, 0, 2.6, 0.08, 0.06); p.box(0, 0.64, 0, 2.8, 0.1, 0.9)


@piece(0.5)
def bench(p):
    p.use('wood', (0.75, 0.65, 0.58)); p.box(0, 0.42, 0, 2.6, 0.06, 0.38, bev=0.01)
    for x in (-1.1, 0, 1.1): p.box(x, 0, 0, 0.06, 0.42, 0.32)


@piece(0.5)
def lectern(p):
    p.use('wood', DARKW); p.cyl(0, 0, 0, 0.35, 0.08, 8); p.lathe([(.12, .08), (.07, .3), (.1, .6), (.06, .8), (.1, 1.05)], n=8)
    with p.at(0, 1.1, 0, rx=25):
        p.box(0, -0.03, 0, 0.7, 0.05, 0.5, bev=0.01); p.box(0, 0, 0.25, 0.7, 0.06, 0.03)
        openbook(p, 0, 0.02, 0)


def openbook(p, x, y, z, ry=0):
    with p.at(x, y, z, ry=ry):
        p.use('plain', (0.3, 0.1, 0.06)); p.box(0, 0, 0, 0.56, 0.015, 0.4)
        for s in (-1, 1):
            p.use('plain', (0.85, 0.8, 0.68)); p.box(s * 0.135, 0.015, 0, 0.26, 0.03, 0.37)
        p.use('decal'); p.dec('page', (0, 0.047, 0), 0.53, 0.37, rx=-90)


@piece(0.3)
def book(p): openbook(p, 0, 0, 0)


@piece(0.3)
def bookstack(p):
    for i in range(5):
        c = R.choice([(0.35, .1, .07), (.15, .2, .12), (.12, .14, .25), (.4, .28, .15)])
        with p.at(R.uniform(-.02, .02), i * 0.07, 0, ry=R.uniform(-15, 15)):
            p.use('plain', c); p.box(0, 0, 0, 0.26, 0.07, 0.34); p.use('plain', (.8, .75, .6)); p.box(0.01, 0.01, 0, 0.25, 0.05, 0.32)


@piece(0.2)
def candle(p):
    p.use('brass'); p.lathe([(.08, 0), (.08, .02), (.02, .05), (.02, .2), (.05, .22), (0, .23)], n=10)
    p.use('plain', (.9, .85, .7)); p.cyl(0, .23, 0, .025, .16, 8); p.use('glow', WARM); p.ball(0, .43, 0, .022, 6, s=(1, 1.8, 1)); p.mark('light', 0, .5, 0)


@piece(0.3)
def candelabra(p):
    p.use('metal', 0.3); p.lathe([(.25, 0), (.25, .04), (.05, .15), (.03, 1.4), (.1, 1.5), (0, 1.52)], n=10); p.torus(0, 1.5, 0, .3, .02, 16, 4)
    for i in range(5):
        a = i / 5 * 2 * pi; x, z = cos(a) * .3, sin(a) * .3
        p.use('metal', 0.3); p.tube([(0, 1.4, 0), (x, 1.5, z)], .015, 4)
        p.use('plain', (.9, .85, .7)); p.cyl(x, 1.5, z, .03, .22, 6); p.use('glow', WARM); p.ball(x, 1.77, z, .03, 6, s=(1, 1.7, 1))
    p.mark('light', 0, 1.9, 0)


@piece(0.5)
def globe(p):
    p.use('wood', DARKW)
    for i in range(3):
        a = i * 2.09; p.tube([(cos(a) * .4, 0, sin(a) * .4), (cos(a) * .3, .5, sin(a) * .3), (cos(a) * .45, 1.0, sin(a) * .45)], .03, 6)
    p.torus(0, 1.0, 0, .47, .04, 24, 5)
    p.use('plain', (.55, .5, .38)); p.ball(0, 1.0, 0, .38, 20)
    p.use('plain', (.3, .36, .3))
    for i in range(7): p.rock(cos(i * 2.4) * .2 * cos(i), 1.0 + sin(i * 1.7) * .18, sin(i * 2.4) * .2, .22, (1, .8, 1), 2, .3, i)
    p.use('brass'); p.torus(0, 1.0, 0, .42, .012, 28, 4, rx=90, rz=0)


@piece(0.5)
def desk(p):
    """Scriptorium desk."""
    p.use('wood', DARKW)
    for x in (-0.6, 0.6): p.box(x, 0, 0, 0.08, 1.0, 0.6)
    p.box(0, 0.3, -0.2, 1.2, 0.6, 0.05)
    with p.at(0, 1.0, 0, rx=18):
        p.box(0, 0, 0, 1.4, 0.05, 0.8, bev=0.01); p.use('decal'); p.dec('page', (0, 0.055, 0.05), 0.5, 0.6, rx=-90, sub=(0, 0, .5, 1))
    p.use('dark'); p.cyl(0.55, 1.12, -0.3, 0.04, 0.06, 8)


@piece(0.5)
def chalkboard(p):
    p.use('wood', DARKW)
    for x in (-1.5, 1.5): p.box(x, 0, 0, 0.1, 2.8, 0.1); p.box(x, 0, 0, 0.12, 0.08, 0.9)
    p.box(0, 0.8, 0, 3.0, 1.9, 0.06); p.box(0, 0.78, 0.08, 3.0, 0.04, 0.14)
    p.use('decal'); p.dec('chalk', (0, 1.75, 0.035), 2.8, 1.7)


@piece(0.4)
def chair(p):
    p.use('wood', DARKW); p.box(0, 0.45, 0, 0.5, 0.06, 0.5, bev=0.01); p.box(0, 0.5, -0.23, 0.5, 0.75, 0.05, bev=0.01)
    for x in (-.21, .21):
        for z in (-.21, .21): p.box(x, 0, z, 0.05, 0.45, 0.05)
    p.use('cloth', (.5, .12, .1)); p.box(0, 0.51, 0, 0.44, 0.05, 0.44, bev=0.02)


@piece(0.8)
def roundtable(p):
    """Messal table for seven."""
    p.use('wood', (0.7, .55, .5)); p.lathe([(.7, 0), (.7, .08), (.2, .2), (.15, .6), (.4, .72), (1.7, .72), (1.7, .72), (1.7, .8), (1.7, .8), (0, .8)], n=32)
    p.use('cloth', (.8, .75, .68)); p.lathe([(1.76, .5), (1.73, .81), (1.73, .81), (0, .81)], n=32)
    for i in range(7):
        with p.at(ry=i * 360 / 7):
            p.use('plain', (.9, .9, .88)); p.lathe([(0, .81), (.12, .81), (.17, .83), (.16, .835), (0, .82)], 0, 0, 1.4, 14)
            p.use('brass'); p.lathe([(.04, .81), (.01, .84), (.01, .9), (.045, .95), (.045, 1.02), (0, 1.0)], .22, 0, 1.25, 8)
    for i in range(3):
        a = i * 2.09; p.use('brass'); p.cyl(cos(a) * .4, .81, sin(a) * .4, .03, .25, 6); p.use('glow', WARM); p.ball(cos(a) * .4, 1.1, sin(a) * .4, .03, 6, s=(1, 1.6, 1))
    p.mark('light', 0, 1.4, 0)


@piece(0, False)
def rug(p): p.use('decal'); p.dec('rug', (0, 0.012, 0), 5, 5, rx=-90)


@piece(1)
def hearth(p):
    p.use('block', 1.1); p.arch(0, 0, 0, 3.6, 1.3, 0.7, 1.0, 'seg', top=2.4)
    p.box(0, 0, -0.6, 3.6, 2.4, 0.3); p.box(0, 2.6, -0.3, 2.6, 6, 0.8)
    p.use('wood', DARKW); p.box(0, 2.4, 0.05, 4, 0.22, 1.3, bev=0.03)
    p.use('dark'); p.box(0, 0, -0.42, 2.3, 2, 0.05)
    p.use('bark', .5)
    for i in range(3): p.cyl(-0.5, 0.12 + (i == 2) * .15, -0.2 + i * .15 - (i == 2) * .22, 0.09, 1.0, 7, rz=-90)
    p.use('glow', (1, .35, .08)); p.box(0, 0, -0.05, 1.1, 0.06, 0.5); p.mark('fire', 0, 0.3, 0)


@piece(0.6)
def stove(p):
    p.use('brick'); p.box(0, 0, 0, 2.4, 0.9, 1.0, bev=0.03); p.use('metal', .25); p.box(0, 0.9, 0, 2.5, 0.06, 1.1)
    p.use('glow', (1, .4, .1)); p.box(-0.5, 0.25, 0.5, 0.5, 0.3, 0.02); p.box(0.5, 0.25, 0.5, 0.5, 0.3, 0.02)
    place_scan(p, 'brass_pot_01', 0.35, 500, x=-0.5, y=0.96); place_scan(p, 'brass_pot_01', 0.28, 500, x=0.5, y=0.96, ry=70)
    p.use('brick'); p.box(0, 2.0, -0.1, 2.6, 0.5, 1.2); p.box(0, 2.5, -0.2, 2.4, 1.2, 1.0, taper=0.4); p.box(0, 3.7, -0.2, 0.96, 3, 0.4)


@piece(0.2)
def cake(p):
    p.use('metal', .7); p.box(0, 0, 0, 0.62, 0.04, 0.62); p.use('plain', (.75, .55, .3)); p.box(0, 0.02, 0, 0.58, 0.08, 0.58)
    p.use('plain', (.95, .9, .85)); p.box(0, 0.1, 0, 0.58, 0.015, 0.58)


@piece(0.2)
def bowl(p):
    p.use('brass', (1.1, .7, .5)); p.lathe([(0, 0), (.08, 0), (.16, .05), (.2, .13), (.19, .13), (.15, .06), (0, .015)], n=20)


@piece(0.2)
def tablet(p):
    p.use('metal', .3); p.box(0, 0, 0, 0.5, 0.03, 0.5, bev=0.01); p.use('lit', .8); p.dec('stars', (0, 0.032, 0), 0.44, 0.44, rx=-90, lit=True)


@piece(0.2)
def scroll(p):
    p.use('decal'); p.dec('page', (0, 0.01, 0), 0.3, 0.4, rx=-90, sub=(.5, 0, 1, .7))
    p.use('plain', (.85, .78, .6)); p.cyl(-0.18, 0.03, -0.22, 0.03, 0.36, 8, rz=-90)


@piece(0.2)
def vials(p):
    p.use('metal', .6); p.box(0, 0, 0, 0.4, 0.06, 0.14)
    for i, c in enumerate(((.8, .1, .1), (.9, .3, .1), (.6, .05, .2), (1, .2, .15))):
        p.use('glow', tuple(v * .5 for v in c)); p.cyl(-0.14 + i * .093, 0.05, 0, 0.025, 0.16, 8); p.use('metal'); p.cyl(-0.14 + i * .093, 0.21, 0, 0.028, 0.03, 8)


@piece(0.4)
def cot(p):
    p.use('wood', DARKW); p.box(0, 0.25, 0, 0.9, 0.1, 2.0)
    for x in (-.4, .4):
        for z in (-.95, .95): p.box(x, 0, z, .08, .25, .08)
    p.use('cloth', (.7, .65, .55)); p.box(0, 0.35, 0, 0.85, 0.14, 1.95, bev=0.05, seg=2); p.use('cloth', (.45, .3, .25)); p.box(0, 0.4, 0.3, 0.9, 0.13, 1.3, bev=0.05, seg=2)


@piece(0.5)
def plinth(p):
    p.use('marble', (.95, .93, .9)); p.box(0, 0, 0, 1.2, 0.2, 1.2, bev=0.03); p.box(0, 0.2, 0, 0.95, 0.8, 0.95); p.box(0, 1.0, 0, 1.15, 0.15, 1.15, bev=0.03)


@piece(0.5)
def stele(p):
    """Generic inscribed marker for object sources."""
    p.use('ashlar', STONE); p.box(0, 0, 0, 0.9, 0.2, 0.6, bev=0.03)
    p.extrude([(-.35, .2), (.35, .2), (.35, 1.2), (0, 1.5), (-.35, 1.2)], 0.25, bev=0.02)
    p.use('decal'); p.dec('glyph', (0, 0.75, 0.128), 0.55, 0.8)


@piece(0.5)
def stand(p):
    """Small side table that carries hand-sized sources."""
    p.use('wood', DARKW); p.lathe([(.3, 0), (.3, .05), (.08, .15), (.06, .8), (.15, .88), (.45, .9), (.45, .9), (.45, .95), (.45, .95), (0, .95)], n=16)


@piece(0.6)
def frame(p):
    p.use('wood', DARKW)
    for x in (-1, 1): p.box(x, 0, 0, 0.1, 2.6, 0.1); p.box(x, 0, 0, .12, .1, .8)
    p.box(0, 0.9, 0, 2.1, 1.6, 0.08); p.use('decal'); p.dec('fresco', (0, 1.7, 0.045), 1.9, 1.4)


@piece(0.6)
def starframe(p):
    p.use('wood', DARKW)
    for x in (-0.8, 0.8): p.box(x, 0, 0, 0.08, 2.3, 0.08); p.box(x, 0, 0, .1, .08, .7)
    p.box(0, 0.8, 0, 1.7, 1.5, 0.06); p.use('lit', .9); p.dec('stars', (0, 1.55, 0.035), 1.5, 1.3, lit=True)


@piece(0.6)
def console(p):
    p.use('metal', (.45, .48, .5)); p.box(0, 0, 0, 1.4, 0.9, 0.7, bev=0.04)
    with p.at(0, 1.25, -0.15, rx=-15):
        p.box(0, -0.4, 0, 1.3, 0.85, 0.1, bev=0.02); p.use('lit'); p.dec('screen', (0, 0.02, 0.055), 1.15, 0.72, lit=True)
    p.use('glow', (1, .2, .1))
    for i in range(6): p.box(-0.5 + i * .2, 0.9, 0.2, 0.1, 0.03, 0.06)


# ------------------------------------------------------------------ outdoors: concent
@piece(3)
def gate(p):
    """The Decade Gate."""
    p.use('block', 1.15); p.arch(0, 0, 0, 14, 7, 3, 5, 'point', top=17, n=14)
    for s in (-1, 1):
        p.use('ashlar', STONE); p.cyl(s * 8, 0, 0, 3.6, 20, 12); p.use('block', 1.2); p.cyl(s * 8, 19, 0, 3.6, 1.5, 12, r2=4.2); p.cyl(s * 8, 20.5, 0, 4.2, 1.2, 12)
        p.use('slate'); p.cyl(s * 8, 21.7, 0, 4.4, 9, 12, r2=0); p.use('brass'); p.ball(s * 8, 30.8, 0, .4, 8)
        p.use('dark'); p.extrude(window_shape(1, 2, 'point', 6), .4, s * 8, 12, 3.5)
    p.use('marble', STONE)
    for z in (2.5, -2.5):
        p.ring(0, 0, z, 4, 7, 0.6, 0.6, 'point', n=14); p.ring(0, 0, z, 4.8, 7, 0.3, 0.4, 'point', n=14)
    p.use('ashlar', STONE); p.box(0, 17, 0, 14, 0.6, 5.6)
    for i in range(7): p.box(-6 + i * 2, 17.6, 2.5, 1.1, 1.2, 0.5); p.box(-6 + i * 2, 17.6, -2.5, 1.1, 1.2, 0.5)
    p.use('brass'); p.cyl(0, 15, 2.4, 1.5, .3, 20, rx=90); p.use('decal'); p.disc('dial', (0, 15, 2.72), 1.35)


@piece(1)
def gatedoor(p):
    """One leaf, hinged at x=0, extending to x=4."""
    p.use('planks', (.8, .7, .6)); p.extrude([(0, 0), (4, 0), (4, 12.5), (2.5, 11.6), (1.2, 10), (0, 7.2)], 0.4)
    p.use('metal', .3)
    for y in (1, 3.5, 6, 8.5): p.box(2 if y < 8 else 2.4, y, 0, 4 if y < 8 else 3.2, 0.25, 0.5)


@piece(1.5)
def waterwheel(p):
    p.use('wood', (.7, .6, .5))
    for z in (-0.6, 0.6):
        p.torus(0, 0, z, 3, 0.12, 28, 5, rx=90); p.torus(0, 0, z, 2.3, 0.08, 24, 4, rx=90)
        for i in range(8):
            a = i * pi / 4; p.beam((0, 0, z), (cos(a) * 3, sin(a) * 3, z), 0.14)
    for i in range(20):
        with p.at(rz=i * 18): p.box(2.7, -0.04, 0, 0.8, 0.08, 1.4)
    p.use('metal', .4); p.cyl(0, 0, -1.5, 0.25, 3, 10, rx=90)


@piece(2)
def bridge(p):
    p.use('block', 1.15)
    for i in range(3): p.arch(-8 + i * 8, -5, 0, 8, 1, 0.8, 5, 'round', top=5)
    p.use('flag', 1.1); p.box(0, 0, 0, 24, 0.1, 5)
    p.use('ashlar', STONE)
    for z in (-2.4, 2.4): p.box(0, 0, z, 24, 1, 0.35, bev=0.04)


@piece(2)
def aqueduct(p):
    p.use('ashlar', STONE)
    for i in range(4): p.arch(-9 + i * 6, 0, 0, 6, 4, 0.6, 1.6, 'round', top=7.5)
    p.use('block', 1.1); p.box(0, 7.5, 0, 24, 0.8, 2)


@piece(0.8)
def well(p):
    p.use('wall'); p.lathe([(1.2, 0), (1.2, .9), (1.2, .9), (.95, .9), (.95, .9), (.95, 0)], n=16)
    p.use('water'); p.cyl(0, 0.5, 0, .95, .02, 16)
    p.use('wood', DARKW)
    for x in (-1.1, 1.1): p.box(x, 0.9, 0, .14, 1.8, .14)
    p.cyl(-1.2, 2.0, 0, .08, 2.4, 8, rz=-90); p.use('tiles'); p.extrude([(-1.2, 2.6), (1.2, 2.6), (0, 3.4)], 3, ry=90)


@piece(0.8)
def fountain(p):
    p.use('marble', (.95, .93, .9)); p.lathe([(3, 0), (3, .6), (3, .6), (2.7, .6), (2.7, .6), (2.7, .2), (0, .2)], n=8, smooth=False)
    p.lathe([(.5, .2), (.3, 1), (.25, 1.4), (1.3, 1.7), (1.3, 1.85), (1.3, 1.85), (1.1, 1.75), (.2, 1.75), (.15, 2.6), (.3, 2.8), (0, 3.2)], n=16)
    p.use('water'); p.cyl(0, .45, 0, 2.72, .02, 8, smooth=False); p.cyl(0, 1.8, 0, 1.2, .02, 16)


@piece(0.4)
def hive(p):
    p.use('wood', DARKW); p.box(0, 0.4, 0, 0.8, 0.06, 0.8)
    for x in (-.3, .3):
        for z in (-.3, .3): p.box(x, 0, z, .07, .4, .07)
    p.use('cloth', (1.1, .85, .45)); p.lathe([(.36 * cos(t / 12 * pi / 2) + .02 * (t % 2), .46 + .6 * sin(t / 12 * pi / 2)) for t in range(13)], n=14)


@piece(0.6)
def trellis(p):
    p.use('wood', (.7, .6, .5))
    for x in (-1.5, 0, 1.5): p.box(x, 0, 0, .1, 2, .1)
    for y in (0.8, 1.4, 1.95): p.box(0, y, 0, 3.4, .05, .05)
    for i in range(14): p.card('ivy', (R.uniform(-1.6, 1.6), R.uniform(.9, 2.1), R.uniform(-.1, .1)), 1.1, 1.1, ry=R.uniform(-40, 40), rz=R.uniform(0, 360))
    p.use('plain', (.2, .08, .25))
    for i in range(8): p.ball(R.uniform(-1.4, 1.4), R.uniform(1, 1.7), .15, .07, 6, s=(1, 1.5, 1))


@piece(0, False)
def canopy(p):
    """Glowing newmatter canopy for Tenth Night."""
    n = 16; G = []; C = []
    for i in range(n + 1):
        row = []; cr = []
        for j in range(n + 1):
            u, v = i / n * 2 - 1, j / n * 2 - 1; r = min(1, math.hypot(u, v) / 1.2)
            row.append((u * 14 * (1 - .15 * v * v), 5 + 6 * (1 - r * r) - 1.5 * (abs(u * v)), v * 10 * (1 - .15 * u * u))); k = .5 + .5 * (1 - r); cr.append((1 * k, .8 * k, .5 * k))
        G.append(row); C.append(cr)
    p.use('glow'); p.grid(G, cols=C)
    p.use('wood', DARKW)
    for sx in (-1, 1):
        for sz in (-1, 1): p.cyl(sx * 11.9, 0, sz * 8.5, .12, 4.5, 6)


@piece(1)
def wedge(p):
    p.use('rock', (1.3, .6, .5)); p.extrude([(-3, 0), (3, 0), (3, 3.5)], 2.4, bev=0.05); p.use('block'); p.box(0, 0, 0, 7, .3, 3.4)


@piece(0.6)
def brazier(p):
    p.use('metal', .3)
    for i in range(3):
        a = i * 2.09; p.tube([(cos(a) * .4, 0, sin(a) * .4), (cos(a) * .15, .6, sin(a) * .15), (cos(a) * .35, 1, sin(a) * .35)], .03, 5)
    p.lathe([(0, .85), (.3, .9), (.45, 1.15), (.42, 1.15), (0, .95)], n=14); p.use('glow', (1, .35, .08)); p.cyl(0, 1.02, 0, .36, .05, 12); p.mark('fire', 0, 1.15, 0)


@piece(0.4)
def lamp(p):
    p.use('metal', .25); p.lathe([(.18, 0), (.15, .3), (.06, .5), (.05, 3.4), (.1, 3.5)], n=8)
    p.use('glow', WARM); p.cyl(0, 3.5, 0, .14, .4, 6, r2=.2); p.use('metal', .25); p.cyl(0, 3.9, 0, .28, .25, 6, r2=0); p.mark('light', 0, 3.7, 0)


@piece(0)
def banner(p):
    p.use('wood', DARKW); p.cyl(0, 0, 0, .05, 5, 6); p.box(0.6, 4.7, 0, 1.3, .06, .06)
    G = [[(0.1 + j / 6 * 1.1, 4.7 - i / 10 * 2.6 - (0.3 * (1 - abs(j / 3 - 1)) if i == 10 else 0), .08 * sin(j * 1.3 + i * .5) * i / 10) for j in range(7)] for i in range(11)]
    p.use('cloth', 1.6); p.grid(G, flip=True); p.grid([[(x, y, z - .02) for x, y, z in r] for r in G])


# ------------------------------------------------------------------ starhenge
@piece(1.5)
def telescope(p):
    """The great Telescope of Saunts Mithra and Mylax."""
    p.use('ashlar', STONE); p.cyl(0, 0, 0, 2.2, 0.4, 16); p.cyl(0, .4, 0, 1.4, 2.2, 12, r2=1.0)
    p.use('metal', (.3, .38, .36)); p.cyl(0, 2.6, 0, 1.1, .4, 16)
    for s in (-1, 1): p.box(s * 1.1, 3, 0, .3, 2.2, 1.0, taper=.6)
    p.box(0, 3, 0, 2.5, .3, 1.2)
    with p.at(0, 4.8, 0, rx=-50):
        p.use('metal', .4); p.cyl(-1.3, 0, 0, .2, 2.6, 10, rz=-90)
        # open truss tube along +y
        p.use('brass', .9)
        for y in (-2.5, -1, 1, 3.5, 6, 7): p.torus(0, y, 0, .85, .07, 20, 5)
        p.use('metal', (.75, .72, .65)); p.lathe([(.8, -2.8), (.85, -2.8), (.85, -1), (.8, -1)], n=20); p.cyl(0, -2.9, 0, .85, .3, 20)
        p.lathe([(.85, 6), (.85, 7.2), (.8, 7.2), (.8, 6)], n=20)
        p.use('metal', .35)
        for i in range(8):
            a, b = i * pi / 4, (i + 1) * pi / 4
            for y0, y1 in ((-1, 1), (1, 3.5), (3.5, 6)):
                p.tube([(.85 * cos(a), y0, .85 * sin(a)), (.85 * cos(b), y1, .85 * sin(b))], .03, 4); p.tube([(.85 * cos(b), y0, .85 * sin(b)), (.85 * cos(a), y1, .85 * sin(a))], .03, 4)
        p.use('glass'); p.cyl(0, -1.2, 0, .78, .05, 20)
        p.use('brass'); p.cyl(1.0, -1, .3, .1, 2.5, 8)


@piece(1.5)
def dome(p):
    p.use('ashlar', STONE); p.cyl(0, 0, 0, 3.5, 3, 20); p.use('block', 1.1); p.cyl(0, 3, 0, 3.7, .3, 20)
    p.use('metal', (.45, .7, .6)); p.lathe([(3.5 * cos(t * pi / 16), 3.5 * sin(t * pi / 16)) for t in range(9)], 0, 3.3, 0, 20, a0=12, a1=348)
    p.use('dark'); p.ball(0, 3.3, 0, 3.3, 12)
    p.use('wood', DARKW); p.extrude(window_shape(1.2, 1.6, 'round', 8), .3, 0, 0, 3.45)


@piece(1)
def megalith(p):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=4, use_grid_fill=True)
    for v in bm.verts:
        c = v.co.copy(); t = c.y + .5; k = 1 - .3 * t
        v.co = Vector((c.x * 1.8 * k, t * 5 - .3, c.z * 1.1 * k)) + noise.noise_vector(c * 3 + Vector((3, 1, 2))) * .18
    p.use('rock', 1.05); p.addbm(bm, smooth=True); p.sharp = 70


@piece(2)
def pinnacle(p):
    p.use('ashlar', STONE); p.lathe([(3.2, 0), (3.2, .6), (2.4, 1), (1.8, 8), (1.3, 16), (2.2, 17), (2.2, 17.4), (2.2, 17.4), (0, 17.4)], n=16)
    p.use('block', 1.15)
    for ph in (0, pi):
        for i in range(70):
            t = i / 70; a = ph + t * 4 * pi; r = 2.6 - 1.2 * t
            p.box(cos(a) * (r + .3), t * 16.5, sin(a) * (r + .3), 1.3, .22, .6, ry=-math.degrees(a))
    p.use('marble'); p.lathe([(.5, 17.4), (.35, 18.5), (.4, 19.5), (.2, 20), (0, 20.4)], n=10)
    p.use('glow', (1, .95, .8)); p.lathe([(0, 20.5), (.6, 21.4), (0, 22.6)], n=3, smooth=False); p.mark('top', 0, 21.4, 0)


@piece(0.5)
def eye(p):
    """Clesthyra's Eye."""
    p.use('ashlar', STONE); p.cyl(0, 0, 0, .5, 1.0, 8, r2=.4)
    p.use('brass'); p.lathe([(.45, 1), (.5, 1.15), (.42, 1.25)], n=20); p.use('glass'); p.lathe([(.4 * cos(t * pi / 12), 1.22 + .3 * sin(t * pi / 12)) for t in range(7)], n=20)


@piece(0.5)
def portcullis(p):
    p.use('block', 1.1); p.arch(0, 0, 0, 4, 2.6, .7, 1, 'round', top=4.6)
    p.use('metal', .3)
    for i in range(9): p.box(-1.2 + i * .3, 0, 0, .06, 3.8, .06)
    for j in range(10): p.box(0, .3 + j * .38, 0, 2.6, .06, .08)


@piece(0, False)
def bell(p):
    p.use('brass', .8); p.lathe([(.9, 0), (.95, .05), (.75, .3), (.55, .8), (.5, 1.2), (.3, 1.4), (0, 1.45)], n=20); p.lathe([(0, 1.3), (.45, 1.1), (.5, .7), (.85, 0)], n=16)
    p.use('wood', DARKW); p.box(0, 1.4, 0, 2.2, .3, .3); p.use('metal', .3); p.ball(0, .1, 0, .12, 8)


# ------------------------------------------------------------------ saecular world
@piece(2)
def shack(p):
    """Fauxburg shelter module."""
    p.use('plaster', (.85, .82, .75)); p.box(0, .3, 0, 7, 2.8, 4, bev=.15, seg=2)
    p.use('concrete'); p.box(0, 0, 0, 6.6, .3, 3.6)
    p.use('rust', (.8, .9, 1)); p.box(0, 3.1, 0, 7.4, .15, 4.4, bev=.05)
    p.use('plain', (.25, .35, .4)); p.box(-1.8, .3, 2.0, 1, 2.1, .06)
    for x in (.2, 2.2): p.use('plain', (.9, .9, .9)); p.box(x, 1.3, 2.0, 1.4, 1.1, .05); p.use('glass'); p.box(x, 1.4, 2.02, 1.2, .9, .05)
    p.use('concrete'); p.box(-1.8, 0, 2.4, 1.6, .3, .8)
    p.use('metal', .6); p.box(2.5, 3.25, -1, 1, .6, .8, bev=.05); p.cyl(-2.5, 3.2, -1, .03, 2, 4)


@piece(3)
def blockhouse(p):
    p.use('concrete', (1, .95, .9)); p.box(0, 0, 0, 12, 15, 10)
    for k, (w, d) in enumerate(((12, 5), (10, 6), (12, 5), (10, 6))):
        with p.at(ry=k * 90):
            p.use('decal')
            for i in range(2):
                for j in range(2): p.dec('facade', ((i - .5) * w / 2, 3 + 3 + j * 6, d + .03), w / 2 - .2, 5.9)
            p.use('glass'); p.box(0, .2, d, w - 2, 2.4, .1); p.use('metal', .4); p.box(0, 2.7, d + .6, w - 1, .2, 1.4)
    p.use('concrete', .8); p.box(0, 15, 0, 12.4, .6, 10.4); p.box(2, 15.6, 1, 3, 2, 3)


@piece(3)
def casino(p):
    p.use('panel', (.5, .45, .55)); p.box(0, 0, 0, 16, 10, 12, bev=.3)
    p.use('lit'); p.dec('sign', (0, 6.5, 6.05), 10, 5, lit=True); p.dec('sign', (8.05, 6, 0), 8, 5, ry=90, lit=True)
    for i, c in enumerate(((1, .2, .5), (.2, .8, 1), (1, .7, .2))):
        p.use('glow', c); p.box(0, 3.2 + i * .25 if i == 0 else 9.6 + (i - 1) * .3 - (0 if i else 0), 6.05, 16, .12, .1)
    p.use('glow', (1, .8, .5)); p.box(0, 0, 6.02, 4, 2.8, .05); p.use('metal', .3); p.box(0, 2.9, 7.5, 7, .3, 3)


def vehicle(p, L, W, H, col, cab=0.35, wheels=2):
    p.use('plain', col); p.box(0, .45, 0, W, H * .5, L, bev=.15, seg=2)
    p.box(0, .45 + H * .45, L * (.5 - cab / 2) - .3 if cab < .5 else -.2, W * .92, H * .5, L * cab, bev=.15, seg=2, taper=.85)
    zc = L * (.5 - cab / 2) - .3 if cab < .5 else -.2
    p.use('glass'); p.box(0, .45 + H * .55, zc, W * .9, H * .28, L * cab * .97, bev=.05, taper=.9)
    p.use('plain', (.04, .04, .04))
    for i in range(wheels):
        z = -L / 2 + .9 + i * (L - 1.8) / (wheels - 1)
        for s in (-1, 1): p.cyl(s * W / 2 - .15, .42, z, .42, .3, 14, rz=-90)
    p.use('metal', .8)
    for i in range(wheels):
        z = -L / 2 + .9 + i * (L - 1.8) / (wheels - 1)
        for s in (-1, 1): p.cyl(s * W / 2 - .16, .42, z, .22, .32, 10, rz=-90)
    p.use('glow', (1, .95, .8))
    for s in (-1, 1): p.box(s * W * .33, .75, L / 2, .35, .15, .04)
    p.use('glow', (.8, .05, .03))
    for s in (-1, 1): p.box(s * W * .33, .8, -L / 2, .3, .12, .04)


@piece(1)
def mobe(p): vehicle(p, 4.4, 1.9, 1.3, (.5, .12, .1), .55)


@piece(1)
def fetch(p):
    """Yul's fetch with its wooden cabin."""
    vehicle(p, 6, 2.3, 1.9, (.3, .35, .25), .3)
    p.use('planks', (1.1, .9, .7)); p.box(0, 1.4, -1.2, 2.3, 1.6, 3.4, bev=.05); p.use('rust'); p.extrude([(-1.3, 3), (1.3, 3), (0, 3.5)], 3.7, 0, 0, -1.2)
    p.use('metal', .3); p.cyl(.7, 3, -2, .07, 1, 6); p.use('glow', (.6, .4, .2)); p.box(1.16, 2.1, -1.2, .03, .5, .8)


@piece(1.5)
def drummon(p):
    vehicle(p, 11, 2.6, 2.6, (.15, .3, .5), .2, 4)
    p.use('rust', (1.2, 1.1, 1)); p.box(0, 1.5, -1.4, 2.6, 2.6, 8, bev=.05)
    p.use('metal', .6)
    for i in range(12): p.box(0, 1.6, -5.2 + i * .68, 2.66, 2.4, .08)


@piece(2)
def sledge(p):
    p.use('metal', .3)
    for s in (-1, 1): p.box(s * 1.6, 0, 0, .3, .3, 9, bev=.1); p.beam((s * 1.6, .15, 4.4), (s * 1.6, .9, 5.4), .3)
    p.use('planks'); p.box(0, .8, 0, 4, .3, 9)
    for z in (-3.5, 0, 3.5): p.use('metal', .3); p.box(0, .3, z, 3.4, .5, .3)
    for i in range(9):
        p.use('rust', R.uniform(.7, 1.2)); p.box(R.uniform(-1, 1), 1.1 + (i // 4) * .5, R.uniform(-3, 3), R.uniform(.6, 1.5), .5, R.uniform(2, 5), ry=R.uniform(-8, 8))
    p.use('cloth', (.5, .55, .4)); p.box(0, 1.1, 2.5, 3.6, 1.6, 3, bev=.3, seg=2)


@piece(4)
def crawler(p):
    """The sledge-train locomotive."""
    for s in (-1, 1):
        p.use('plain', (.06, .06, .06)); p.extrude([(-14, 0), (14, 0), (17, 3), (14, 6), (-14, 6), (-17, 3)], 5, s * 8, 0, 0, ry=90)
        p.use('metal', .5)
        for i in range(7): p.cyl(s * 8 - 2.7, 3, -12 + i * 4, 2, 5.4, 14, rz=-90)
    p.use('rust', (1.3, .9, .5)); p.box(0, 6, 0, 22, 10, 30, bev=.5); p.box(0, 16, 6, 14, 7, 12, bev=.4)
    p.use('glow', (1, .8, .5)); p.box(0, 19, 12, 12, 2, .2)
    for i in range(8): p.box(11, 10, -12 + i * 3.4, .2, 1.5, 2); p.box(-11, 10, -12 + i * 3.4, .2, 1.5, 2)
    p.use('metal', .35)
    for x in (-5, 0, 5): p.cyl(x, 16, -8, 1.3, 12, 12)
    p.use('glow', (1, 1, .9))
    for x in (-8, 8): p.cyl(x, 12, 15, 1.2, .4, 12, rx=90)


@piece(2)
def machine(p):
    """Five-axis mill."""
    p.use('metal', (.25, .32, .3)); p.box(0, 0, 0, 5, 1, 3.5, bev=.1)
    for s in (-1, 1): p.box(s * 2.1, 1, -.8, .7, 3.2, 1, bev=.08)
    p.box(0, 4.2, -.8, 5, .8, 1.1, bev=.08)
    p.use('metal', .8); p.cyl(0, 1, .3, 1.1, .3, 20); p.box(.4, 3.2, -.2, .9, 1.2, .8, bev=.05); p.cyl(.4, 2.2, -.1, .2, 1, 10, r2=.3)
    p.use('brass', (1.2, .7, .5))
    for i in range(6): p.torus(-2.1, 1.5 + i * .3, .2, .35, .1, 12, 5)
    p.use('glow', (.4, .7, 1.6)); p.ball(.4, 2.1, -.1, .08, 6); p.mark('spark', .4, 2.1, -.1)


@piece(0, False)
def curtain(p):
    p.use('metal', .3)
    for sx in (-1, 1):
        for sz in (-1, 1): p.box(sx * 3.5, 0, sz * 3, .12, 5.5, .12)
    G = lambda L: [[(-L + 2 * L * j / 40, 5.4 - i * 5.2, .08 * sin(j * 1.6)) for j in range(41)] for i in range(2)]
    p.use('glow', (.16, .025, .01))
    for k, L in ((0, 3.5), (90, 3), (180, 3.5), (270, 3)):
        with p.at(ry=k):
            with p.at(0, 0, 3 if k % 180 == 0 else 3.5): p.grid(G(L))


@piece(0, False)
def ibeam(p):
    p.use('rust', (.7, .7, .75)); p.box(0, 0, 0, .4, 10, .06); p.box(0, 0, .2, .5, 10, .06); p.box(0, 0, -.2, .5, 10, .06); p.box(0, 0, 0, .06, 10, .4)


@piece(0, False)
def girder(p):
    p.use('rust', (.7, .7, .75)); L = 16
    p.box(0, 0, 0, L, .25, .3); p.box(0, 1.6, 0, L, .25, .3)
    for i in range(8):
        x = -8 + i * 2; p.beam((x, .1, 0), (x + 1, 1.7, 0), .12); p.beam((x + 1, 1.7, 0), (x + 2, .1, 0), .12)


@piece(1)
def pipes(p):
    for i, c in enumerate(((.8, .5, .3), (.5, .6, .6), (.7, .3, .25))):
        p.use('rust', c); y = 1 + i * .7; p.tube([(-4, y, 0), (2 - i * .6, y, 0), (2.6 - i * .6, y + .3, 0), (2.8 - i * .6, y + 1, 0), (2.8 - i * .6, 6, 0)], .22 - i * .04, 10)
        for x in (-3, -1): p.cyl(x, y, 0, .3 - i * .04, .1, 10, rz=-90)
    p.use('metal', .3)
    for x in (-3.5, 0): p.box(x, 0, -.3, .15, 3, .15)


@piece(0.3)
def part(p):
    """The silver antler-like clock part."""
    p.use('metal', 1.1)
    def br(o, d, L, r, k):
        o, d = Vector(o), Vector(d).normalized(); e = o + d * L; m = o.lerp(e, .5) + Vector((.03, 0, .04))
        p.tube([o, m, e], [r, r * .85, r * .7], 8)
        if k:
            for s in (-1, 1): br(e, d + Vector((s * .7, .2, R.uniform(-.5, .5))), L * .7, r * .7, k - 1)
    br((0, 0, 0), (0, 1, 0), .25, .05, 3)


@piece(1)
def ruin(p):
    p.use('concrete', (.8, .8, .8))
    for x in (-5, 0, 5):
        for z in (-4, 4): p.box(x, 0, z, .6, R.uniform(4, 13), .6)
    p.box(-1, 4, 0, 9, .4, 9, rz=4); p.box(1, 8, 1, 8, .4, 7, rx=-8, rz=-6); p.box(-2.5, 0, -4, 5, 3, .3)
    p.extrude([(-5, 4.4), (0, 4.4), (-1, 6), (-3, 7.5), (-5, 7)], .3, 0, 0, 4)
    p.use('rubble'); p.rock(2, 0, 0, 3.5, (1.3, .5, 1), 2, .3, 4, flat=-.5)
    p.use('rust')
    for i in range(8): x, z = R.uniform(-5, 5), R.uniform(-4, 4); p.tube([(x, 4, z), (x + .3, 5.5, z), (x + .8, 6, z + .3)], .03, 4)


@piece(1)
def tent(p):
    G = [[(x, (1 - abs(x) / 1.8) * 2.4 + .05 * sin(z * 3), z) for x in [-1.8 + i * .3 for i in range(13)]] for z in [-2 + k * .5 for k in range(9)]]
    p.use('cloth', (.75, .7, .55)); p.grid(G, flip=True); p.grid(G)
    p.extrude([(-1.8, 0), (1.8, 0), (0, 2.4)], .03, 0, 0, -2)
    p.use('wood', DARKW)
    for z in (-2, 2): p.cyl(0, 0, z, .04, 2.6, 5)


@piece(1)
def crates(p):
    place_scan(p, 'wooden_crate_01', 1.0, 300, axis=0); place_scan(p, 'wooden_crate_01', 1.0, 300, x=1.1, z=.2, ry=20, axis=0); place_scan(p, 'wooden_crate_01', .9, 300, x=.4, y=.42, ry=-10, axis=0)


for _n, _src, _sz, _t in (('barrel', 'wine_barrel_01', 1.0, 500), ('car', 'covered_car', 1.5, 1200), ('press', 'old_drill_press', 1.9, 1200), ('pot', 'ceramic_pot', .5, 400),
                          ('bucket', 'wooden_bucket_01', .45, 300), ('firepit', 'stone_fire_pit', .5, 700), ('tyre', 'old_tyre', .7, 300), ('drum', 'barrel_03', 1.0, 300),
                          ('bigdoor', 'large_castle_door', 4.0, 800), ('crate', 'wooden_crate_01', .6, 300)):
    REG[_n] = ((lambda p, s=_src, z=_sz, t=_t: (place_scan(p, s, z, t), p.mark('fire', 0, .3, 0) if s == 'stone_fire_pit' else None)), 0.6, True)


@piece(0.5)
def bust(p):
    p.use('marble', (.95, .93, .9)); p.box(0, 0, 0, .6, 1.2, .6, bev=.03); place_scan(p, 'marble_bust_01', .7, 1500, y=1.2)


# ------------------------------------------------------------------ nature
def _rock(src, size, t, mat='rock', sink=.15, axis=1):
    def f(p):
        p.use(mat); place_scan(p, src, size, t, False, sink=sink, axis=axis); p.sharp = 80
    return f
REG['rock1'] = (_rock('boulder_01', 2.2, 900), 1.5, True)
REG['rock2'] = (_rock('namaqualand_boulder_02', 1.6, 800), 1.5, True)
REG['rock3'] = (_rock('namaqualand_boulder_05', 1.0, 500), 1, True)
REG['cliff1'] = (_rock('rock_face_01', 14, 2500, sink=.1), 5, True)
REG['cliff2'] = (_rock('namaqualand_cliff_01', 16, 3000, sink=.1), 5, True)
REG['cliff3'] = (_rock('mountainside', 30, 3500, sink=.1), 8, True)
REG['moonrock'] = (_rock('moon_rock_02', 1.5, 500, 'basalt'), 1, True)


def leafy(p, seed, H=7, spread=3, card='leaf', n=70, tint=(1, 1, 1)):
    r = random.Random(seed); p.use('bark')
    trunk = [Vector((sin(i * .8 + seed) * .12, i * H * .12, cos(i + seed) * .1)) for i in range(6)]
    p.tube(trunk, [.32 * H / 7 * (1 - i * .14) + (.12 if i == 0 else 0) for i in range(6)], 8)
    tips = []
    def br(o, d, L, rad, k):
        pts = [o]; d = d.normalized()
        for i in range(3):
            d = (d + Vector((r.uniform(-.3, .3), r.uniform(-.05, .3), r.uniform(-.3, .3)))).normalized(); pts.append(pts[-1] + d * L / 3)
        p.tube(pts, [rad, rad * .75, rad * .5, rad * .25], 5 if k else 3, cap=False)
        if k:
            for i in (1, 2, 3): br(pts[i], d + Vector((r.uniform(-1, 1), r.uniform(0, .6), r.uniform(-1, 1))), L * .6, rad * .5, k - 1)
        else: tips.extend(pts[1:])
    for i in range(6):
        a = i * 2.4 + seed; br(trunk[3 + i % 3], Vector((cos(a), .7 + i * .1, sin(a))), spread * .8, .13 * H / 7, 1)
    c = sum(tips, Vector()) / len(tips)
    for i in range(n):
        t = tips[i % len(tips)] + Vector((r.uniform(-.6, .6), r.uniform(-.3, .7), r.uniform(-.6, .6)))
        k = r.uniform(.75, 1.15) * (.7 + .4 * min(1, (t - c).length / spread))
        s = spread * r.uniform(.55, .8)
        p.card(card, t, s, s, ry=r.uniform(0, 360), rx=r.uniform(-60, 60), rz=r.uniform(0, 360), tint=tuple(v * k for v in tint))
    cen = np.array(c[:])
    def nrm(P, N, mat):
        m = mat == MI['leaf']; d = P[m] - cen; d[..., 1] += spread * .4; N = N.copy(); N[m] = d / np.linalg.norm(d, axis=-1, keepdims=True); return N
    p.nrm = nrm


REG['tree1'] = (lambda p: leafy(p, 1), 0, True)
REG['tree2'] = (lambda p: leafy(p, 2, 9, 3.6, 'leaf', 90), 0, True)
REG['tree3'] = (lambda p: leafy(p, 3, 5, 2.4, 'leaf2', 50), 0, True)
REG['tree4'] = (lambda p: leafy(p, 4, 8, 3.2, 'leaf2', 70, (1.5, .9, .5)), 0, True)


def conifer(p, seed, H=12, snow=False):
    r = random.Random(seed); p.use('bark', .8); p.cyl(0, -.3, 0, .3 * H / 12, H, 7, r2=.03)
    L = 14
    for i in range(L):
        t = i / L; y = H * (.18 + .8 * t); s = (1 - t * .85) * H * .3
        k = 8 if t < .6 else 5
        for j in range(k):
            a = j / k * 360 + i * 37 + r.uniform(-15, 15); v = r.uniform(.7, 1.1) * (.65 + .4 * t)
            tint = (v * 1.3, v * 1.35, v * 1.5) if snow else (v, v, v)
            with p.at(0, y, 0, ry=a):
                p.card('pine', (0, 0, 0), s * .75, s * 1.15, rx=112 - t * 35, base=True, tint=tint)
                p.card('pine', (0, 0, 0), s * .6, s * 1.1, rx=100 - t * 30, rz=0, ry=0, base=True, tint=tint) if False else None
                with p.at(rx=100 - t * 30): p.card('pine', (0, 0, 0), s * .6, s * 1.1, ry=70, base=True, tint=tint)
    def nrm(P, N, mat):
        m = mat == MI['leaf']; d = P[m].copy(); d[..., 1] = 1.2; N = N.copy(); N[m] = d / np.linalg.norm(d, axis=-1, keepdims=True); return N
    p.nrm = nrm
REG['pine1'] = (lambda p: conifer(p, 1), 0, True)
REG['pine2'] = (lambda p: conifer(p, 2, 8), 0, True)


@piece(0)
def deadtree(p):
    r = random.Random(5); p.use('bark', .8)
    def br(o, d, L, rad, k):
        pts = [Vector(o)]; d = Vector(d).normalized()
        for i in range(3): d = (d + Vector((r.uniform(-.4, .4), .1, r.uniform(-.4, .4)))).normalized(); pts.append(pts[-1] + d * L / 3)
        p.tube(pts, [rad, rad * .8, rad * .6, rad * .4], 6 if k > 1 else 4, cap=False)
        if k:
            for i in (2, 3, 3): br(pts[i], d + Vector((r.uniform(-1, 1), .3, r.uniform(-1, 1))), L * .65, rad * .55, k - 1)
    br((0, -.2, 0), (0, 1, 0), 3.5, .25, 3)


@piece(0)
def palm(p):
    r = random.Random(3); p.use('bark', (1.2, 1.1, 1)); pts = [Vector((.02 * i * i, i * .8, 0)) for i in range(10)]
    p.tube(pts, [.28 - i * .012 for i in range(10)], 8); top = pts[-1]
    u0, v0, u1, v1 = _fol('frond')
    for i in range(11):
        a = i / 11 * 2 * pi + r.uniform(-.2, .2); up = r.uniform(.2, 1.0); L = r.uniform(3, 4)
        d = Vector((cos(a), 0, sin(a))); sd = Vector((-sin(a), 0, cos(a))); G = []; U = []
        for k in range(7):
            t = k / 6; c = top + d * L * t + Vector((0, L * (up * t - 1.1 * t * t), 0)); w = .9
            G.append([c - sd * w - Vector((0, .25, 0)), c, c + sd * w - Vector((0, .25, 0))]); v = v0 + (v1 - v0) * t; U.append([(u0, v), ((u0 + u1) / 2, v), (u1, v)])
        p.use('leaf'); p.grid(G, uvs=U)
from atlas import fol as _fol


def bushf(card, seed, s=1.3, tint=(1, 1, 1)):
    def f(p):
        r = random.Random(seed)
        for i in range(12):
            a = r.uniform(0, 6.3); d = r.uniform(0, .5) * s; k = r.uniform(.7, 1.1)
            p.card(card, (cos(a) * d, s * r.uniform(.35, .7), sin(a) * d), s, s, ry=r.uniform(0, 360), rx=r.uniform(-50, 50), rz=r.uniform(0, 360), tint=tuple(v * k for v in tint))
        def nrm(P, N, mat):
            d = P - np.array([0, .1, 0]); return d / np.linalg.norm(d, axis=-1, keepdims=True)
        p.nrm = nrm
    return f
REG['bush'] = (bushf('leaf', 1), 0, True); REG['bush2'] = (bushf('ivy', 2, 1.1), 0, True); REG['bush3'] = (bushf('leaf2', 3, 1.0, (1.1, 1, .8)), 0, True)


def tuftf(card, s=.8):
    def f(p):
        for i in range(3): p.card(card, (0, -.03, 0), s * 1.2, s, ry=i * 60, base=True)
        p.nrm = lambda P, N, mat: np.broadcast_to(np.array([0, 1., 0]), P.shape).copy()
    return f
REG['tuft'] = (tuftf('tuft', .6), 0, True); REG['bloom'] = (tuftf('bloom', .6), 0, True); REG['drytuft'] = (tuftf('dry', .7), 0, True)


@piece(0)
def crop(p):
    """A hex of the tangle."""
    p.use('dirt'); p.cyl(0, -.05, 0, 1.6, .2, 6)
    r = random.Random(2)
    for i in range(9):
        a = i * 2.4; d = .3 + i * .13; x, z = cos(a) * d, sin(a) * d
        for k in range(2): p.card('bloom' if i % 3 == 0 else 'tuft', (x, .1, z), .9, .9 + (i % 3) * .3, ry=k * 90 + i * 20, base=True)
        if i % 3 == 1: p.use('plain', (.6, .5, .15)); p.ball(x, .3, z, .16, 8, s=(1, .8, 1))
        if i % 4 == 2: p.use('plain', (.6, .1, .05)); p.ball(x + .1, .7, z, .06, 6)


# ------------------------------------------------------------------ journey
@piece(12)
def butte(p):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=40, radius1=70, radius2=48, depth=70)
    bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) > 1], cuts=10)
    for v in bm.verts:
        x, y, z = v.co; t = (z + 35) / 70; a = atan2(y, x)
        if math.hypot(x, y) > 1:
            k = 1 + .25 * noise.fractal(Vector((cos(a) * 2, sin(a) * 2, .5)), .6, 2, 4) + .5 * max(0, .4 - t) ** 1.5 * 2 + .04 * sin(t * 30)
            v.co = Vector((x * k * 1.3, y * k, z))
        v.co.z += 30
    bmesh.ops.transform(bm, matrix=Matrix.Rotation(-pi / 2, 4, 'X'), verts=bm.verts[:])
    p.use('rock', (1.25, .85, .65)); p.addbm(bm, smooth=True)


@piece(2)
def monastery(p):
    p.use('plaster', (1.1, .95, .75))
    p.box(0, 0, 0, 14, 6, 8); p.box(-9, 0, 3, 5, 4, 10)
    p.lathe([(4 * cos(t * pi / 12), 4 * sin(t * pi / 12)) for t in range(7)], 2, 7, 0, 16); p.cyl(2, 6, 0, 4, 1, 16)
    p.box(6, 0, 3, 3, 12, 3); p.use('tiles'); p.cyl(6, 12, 3, 2.4, 3, 4, r2=0, phase=45)
    p.use('dark')
    for i in range(4): p.extrude(window_shape(1.2, 1.6, 'round', 8), .2, -5 + i * 2.6, 2.5 if i else 0, 4)
    p.extrude(window_shape(1.2, 1.5, 'round', 8), .2, 6, 9, 4.5)
    p.use('brass'); p.cyl(2, 10.8, 0, .08, 1.5, 5); p.torus(2, 12.5, 0, .4, .06, 12, 4, rx=90)


@piece(1)
def kiln(p):
    p.use('brick', (1.1, .9, .8)); p.lathe([(1.6, 0), (1.6, 1), (1.3, 1.8), (.6, 2.5), (.4, 3.6), (.3, 3.6)], n=16)
    p.use('glow', (1, .4, .1)); p.extrude(window_shape(.8, .5, 'round', 8), .2, 0, .2, 1.55)
    for i in range(30):
        p.use('plain', R.choice([(.7, .4, .25), (.8, .7, .55), (.5, .3, .2)])); p.cyl(2.2 + (i % 5) * .3, (i // 5) * .05, R.uniform(-.5, .5) * 0 + (i % 5) * .05, .16, .04, 5 + i % 3)


@piece(1)
def scrapscope(p):
    p.use('wood', (.8, .7, .6)); p.box(0, 0, 0, 1.6, .8, 1.6); p.box(-.7, .8, 0, .15, 1, 1); p.box(.7, .8, 0, .15, 1, 1)
    with p.at(0, 1.6, 0, rx=-55):
        p.use('planks'); p.box(0, -.8, 0, 1.1, 1, 1.1)
        for sx in (-1, 1):
            for sz in (-1, 1): p.use('metal', .7); p.tube([(sx * .5, .2, sz * .5), (sx * .5, 3, sz * .5)], .03, 4)
        p.torus(0, 3, 0, .6, .05, 16, 4); p.use('glass'); p.cyl(0, .2, 0, .48, .03, 16)


@piece(1.5)
def icespire(p):
    for i in range(5):
        bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=6, radius1=1.2 - i * .15, radius2=.1, depth=6 - i * .8)
        bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=2, use_grid_fill=True)
        for v in bm.verts: v.co += noise.noise_vector(v.co * .8 + Vector((i, 0, 0))) * .3
        bmesh.ops.transform(bm, matrix=Matrix.Rotation(-pi / 2, 4, 'X'), verts=bm.verts[:])
        p.use('ice'); p.addbm(bm, xf=M(cos(i * 2) * i * .5, 2.2 - i * .4, sin(i * 2) * i * .5, i * 50, rx=(i * 13) % 30 - 10))


@piece(2)
def boat(p):
    G = []
    for i in range(13):
        t = i / 12; z = -6 + 12 * t; w = 2.2 * sin(pi * min(1, .25 + t * .75)) if t > 0 else 1.6; w = max(w, .05)
        G.append([(-w, 1.6 + t ** 3, z), (-w * .9, .6, z), (-w * .5, -.2, z), (0, -.5, z), (w * .5, -.2, z), (w * .9, .6, z), (w, 1.6 + t ** 3, z)])
    p.use('planks', (.6, .5, .5)); p.grid(G); p.grid(G, flip=True)
    p.use('planks'); p.slab([(-1.5, -6), (1.5, -6), (2.1, -2), (1.9, 2), (0, 5.8), (-1.9, 2), (-2.1, -2)], .1, y=1.2)
    p.use('plain', (.8, .8, .75)); p.box(0, 1.3, -2, 2.4, 2, 3, bev=.05); p.use('plain', (.6, .15, .1)); p.box(0, 3.3, -2, 2.7, .15, 3.3)
    p.use('glass'); p.box(0, 2.3, -.5, 2, .7, .05)
    p.use('wood'); p.cyl(0, 1.3, 2, .12, 8, 8); p.use('cloth', (.8, .75, .65)); p.tube([(0, 3, 2), (0, 3.2, -1)], .25, 6)


@piece(1)
def pier_w(p):
    p.use('planks', (.8, .75, .7)); p.box(0, -.2, 0, 4, .2, 12)
    for z in range(-6, 7, 3):
        for x in (-1.9, 1.9): p.use('wood', DARKW); p.cyl(x, -4, z, .18, 4.8 if z % 2 == 0 else 4, 7)


@piece(2)
def warehouse(p):
    p.use('brick', (.9, .85, .8)); p.box(0, 0, 0, 10, 7, 14); p.extrude([(-5, 7), (5, 7), (0, 10)], 14)
    p.use('slate', .8)
    for s in (-1, 1): p.box(s * 2.7, 8.45, 0, 6.4, .2, 14.8, rz=-s * 31)
    p.use('wood', (.4, .5, .45)); p.box(0, 0, 7, 3.5, 4, .15)
    for x in (-3.5, 3.5):
        for y in (1.5, 4.5): p.use('dark'); p.box(x, y, 7, 1.2, 1.5, .1); p.use('ashlar'); p.box(x, y - .15, 7.05, 1.5, .15, .2)


@piece(1)
def kelx(p):
    """Triangular ark front."""
    p.use('concrete', (.9, .85, .8)); p.extrude([(-6, 0), (6, 0), (0, 11)], 10, bev=.1)
    p.use('glow', (.9, .6, .25)); p.extrude([(-2.5, 3.5), (2.5, 3.5), (0, 8)], .2, 0, 0, 5)
    p.use('dark'); p.box(0, 0, 5, 2, 2.8, .2)


# ------------------------------------------------------------------ Orithena, Tredegarh, Elkhazg
@piece(1)
def gcolumn(p):
    p.use('marble', (1, .96, .9)); n = 40
    def fl(y, r): return [(r * (1 - .06 * (i % 2)) * sin(2 * pi * i / n), y, r * (1 - .06 * (i % 2)) * cos(2 * pi * i / n)) for i in range(n + 1)]
    p.grid([fl(0, .6), fl(3, .58), fl(7, .48)]); p.sharp = 20
    p.lathe([(.48, 7), (.75, 7.3), (.75, 7.4)], n=16); p.box(0, 7.4, 0, 1.6, .3, 1.6)


@piece(1)
def gbroken(p):
    p.use('marble', (.95, .9, .85)); p.cyl(0, 0, 0, .6, 2.2, 14, r2=.58); p.rock(0, 2.2, 0, .55, (1, .4, 1), 2, .3, 1)
    p.cyl(1.2, .5, .5, .55, 1.4, 14, rz=-90, ry=30); p.cyl(-.5, .45, 1.8, .5, 1, 14, rx=90, ry=-40)


@piece(0, False)
def decagon(p):
    """The Teglon floor."""
    r = random.Random(4); RAD = 9
    p.use('marble', (.7, .66, .6)); p.cyl(0, -.3, 0, RAD + 1.2, .32, 10, smooth=False)
    p.use('basalt'); p.cyl(0, 0, 0, RAD, .03, 10, smooth=False)
    # concentric bands of varied tiles
    cols = [(.62, .56, .46), (.45, .28, .18), (.3, .33, .36), (.55, .42, .25), (.4, .2, .16), (.7, .66, .6), (.24, .27, .25)]
    rings = 9
    for k in range(rings):
        r0, r1 = k * RAD / rings, (k + 1) * RAD / rings; n = 10 * max(1, (k + 1) // 2 + (k > 0))
        for i in range(n):
            a0, a1 = i / n * 2 * pi, (i + 1) / n * 2 * pi; am = (a0 + a1) / 2; g = .03
            P = lambda rr, a: (sin(a) * rr, cos(a) * rr)
            kind = (i + k) % 3
            if k == 0: polys = [[(0, 0), P(r1, a0), P(r1, a1)]]
            elif kind == 0: polys = [[P(r0, a0), P(r1, a0), P(r1, a1), P(r0, a1)]]
            elif kind == 1: polys = [[P(r0, a0), P(r1, a0), P(r1, a1)], [P(r0, a0), P(r1, a1), P(r0, a1)]]
            else: polys = [[P(r0, a0), P((r0 + r1) / 2, a0 - .02), P(r1, am), P((r0 + r1) / 2, a1 + .02), P(r0, a1)]]
            for q in polys:
                cx = sum(a for a, _ in q) / len(q); cz = sum(b for _, b in q) / len(q)
                q = [(cx + (a - cx) * .93, cz + (b - cz) * .93) for a, b in q]
                p.use('plain', cols[(k * 3 + i + r.randint(0, 2)) % 7]); p.add([(a, .05, b) for a, b in q], [tuple(range(len(q)))])
    # the single curve
    pts = []
    for i in range(400):
        t = i / 399; a = t * 2 * pi * 3; rr = 7.8 * (1 - abs(2 * ((t * 5) % 1) - 1) * .8) * sin(pi * t) ** .5
        pts.append((sin(a) * rr * .9 + 0, .06, cos(a) * rr * .5 + (t - .5) * 9))
    p.use('brass', 1.2); p.tube(pts, .04, 3)


@piece(0, False)
def analemma(p):
    pts = [(2.2 * sin(2 * t) * (1 + .3 * cos(t)), .03, 6 * cos(t)) for t in [i / 80 * 2 * pi for i in range(81)]]
    p.use('brass', 1.1)
    G = [[(x - .12, y, z), (x + .12, y, z)] for x, y, z in pts]
    for (a, b) in zip(pts, pts[1:]):
        d = Vector(b) - Vector(a); s = Vector((-d.z, 0, d.x)).normalized() * .12
        p.add([Vector(a) - s, Vector(a) + s, Vector(b) + s, Vector(b) - s], [(0, 1, 2, 3), (3, 2, 1, 0)])


@piece(1.5)
def capsule(p):
    p.use('metal', (.75, .72, .68)); p.lathe([(0, 1), (1.8, 1.1), (2.1, 1.5), (2.1, 1.5), (1.2, 4), (.7, 4.6), (0, 4.7)], n=20)
    p.use('basalt'); p.lathe([(0, .9), (1.9, 1.05), (2.15, 1.45)], n=20)
    p.use('dark'); p.box(0, 2, 1.72, 1, 1.3, .3, rx=-20)
    for i in range(4):
        with p.at(ry=45 + i * 90):
            p.use('metal', .5); p.tube([(1.6, 2.2, 0), (2.8, 0.1, 0)], .08, 6); p.tube([(1.5, 1.2, 0), (2.6, .4, 0)], .06, 6); p.cyl(2.8, 0, 0, .35, .1, 10)
    p.use('glow', (.3, .6, 1.4)); p.torus(0, 1.55, 0, 2.1, .04, 24, 4)


@piece(1)
def scaffold(p):
    p.use('wood', (.9, .8, .7))
    for x in (-2, 0, 2):
        for z in (-.7, .7): p.cyl(x, 0, z, .06, 5, 6)
    for y in (1.6, 3.2, 4.6):
        p.box(0, y, 0, 4.4, .06, 1.5)
        for z in (-.7, .7): p.beam((-2, y - 1.5, z), (0, y, z), .06); p.beam((2, y - 1.5, z), (0, y, z), .06)


@piece(20)
def precipice(p):
    """Tredegarh's cliff carved with dials."""
    nx, ny = 60, 40; G = []
    for j in range(ny + 1):
        row = []
        for i in range(nx + 1):
            u = i / nx * 2 - 1; v = j / ny; x = u * 260; top = 230 * max(0, 1 - abs(u) ** 2.5) ** .6
            y = v * top - 10; face = max(0, 1 - max(0, abs(x) - 70) / 60)
            nz = noise.fractal(Vector((x * .02, y * .02, 1.3)), .6, 2, 5) * 30
            z = -60 * (abs(u) ** 2) - (1 - face) * 20 + nz * (1 - face * .93) - v * 25 * (1 - face) + (v > .9) * -(v - .9) * 300
            row.append((x, y, z))
        G.append(row)
    p.use('rock', (1.15, 1.12, 1.1)); p.grid(G); p.sharp = 80
    for (x, y, r) in ((0, 150, 42), (0, 78, 24), (-38, 40, 13), (38, 40, 13), (0, 36, 10), (-52, 95, 9), (52, 95, 9)):
        p.use('ashlar', 1.1); p.cyl(x, y, -6, r * 1.08, 9, 40, rx=90); p.use('brass'); p.torus(x, y, 3, r, r * .04, 40, 5, rx=90)
        p.use('decal'); p.disc('dial', (x, y, 3.1), r, n=40)
    p.use('dark')
    for i in range(-6, 7): p.extrude(window_shape(5, 8, 'round', 8), 8, i * 10, 0, 0)


@piece(2)
def iwan(p):
    """Elkhazg portal bay, 8 m wide."""
    p.use('ashlar', (1.15, 1.0, .8)); p.arch(0, 0, 0, 8, 4, 1.5, 3, 'soft', top=10)
    p.box(0, 0, -1.6, 8, 10, .4)
    p.use('decal')
    for s in (-1, 1):
        for j in range(4): p.dec('tile', (s * 3.25, 1.5 + j * 1.5 + .5, 1.52), 1.2, 1.5)
        p.dec('tile', (s * 2.6, 8.6, 1.52), 2.4, 1.6)
    p.dec('tile', (0, 9.2, 1.52), 2.6, 1.0)
    p.shape('tile', [(-2.5, 0), (2.5, 0)] + arch_pts(2.5, 4, 'soft')[::-1], (0, 0, -1.38))
    p.use('wood', DARKW); p.extrude(window_shape(1.6, 2.2, 'soft', 8), .1, 0, 0, -1.33)
    p.use('ashlar', (1.1, .95, .75)); p.box(0, 10, 0, 8.2, .4, 3.4)
    for i in range(8): p.cyl(-3.5 + i, 10.4, 1.4, .4, .7, 4, r2=0, phase=45)


@piece(3)
def onion(p):
    p.use('ashlar', (1.15, 1.0, .8)); p.cyl(0, 0, 0, 7, 12, 16)
    p.use('plain', (.1, .35, .45)); p.lathe([(7, 12), (7.8, 14), (7.6, 16.5), (6, 19.5), (3, 22.5), (.6, 25), (0, 27)], n=24)
    p.use('brass'); p.cyl(0, 26, 0, .15, 4, 6); p.ball(0, 28, 0, .5, 8)
    for i in range(8):
        with p.at(ry=i * 45): p.use('decal'); p.shape('tile', window_shape(2.4, 4, 'soft', 8), (0, 5, 7.05))


@piece(1)
def monyafeek(p):
    """Open one-seat rocket stage."""
    p.use('metal', .8)
    for i in range(4):
        a = i * pi / 2 + .78; b = a + pi / 2
        P = lambda a, y, r=.9: (cos(a) * r, y, sin(a) * r)
        p.tube([P(a, .8), P(a, 4, .6)], .04, 5)
        for y in (1, 2, 3): p.tube([P(a, y, .9 - (y - .8) * .09), P(b, y + 1, .9 - (y - .8 + 1) * .09)], .025, 4)
    p.use('plain', (.85, .85, .8)); p.ball(0, 1.6, 0, .6, 14); p.ball(0, 2.6, 0, .5, 14)
    p.use('metal', .3); p.lathe([(.6, 0), (.25, .7), (.3, 1)], n=14)
    p.use('plain', (.08, .08, .09)); p.box(0, 3.3, 0, .6, .15, .6); p.box(0, 3.3, -.3, .6, 1, .12)


# ------------------------------------------------------------------ space
def ico():
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1)
    V = [v.co.copy() for v in bm.verts]; bm.verts.index_update(); bm.edges.index_update()
    F = [[v.index for v in f.verts] for f in bm.faces]; E = [(e.verts[0].index, e.verts[1].index) for e in bm.edges]; bm.free(); return V, F, E


@piece(0, False)
def hedron(p):
    """The Daban Urnud, radius 100."""
    V, F, E = ico(); S = 100
    # orient so one face points down (-y): the pusher plate
    n0 = (V[F[0][0]] + V[F[0][1]] + V[F[0][2]]).normalized(); q = n0.rotation_difference(Vector((0, -1, 0)))
    V = [(q @ v) * S for v in V]
    r = random.Random(1)
    for i, f in enumerate(F):
        a, b, c = (V[k] for k in f); cen = (a + b + c) / 3; n = cen.normalized()
        if i == 0:
            p.use('metal', .35); p.add([a, b, c], [(0, 1, 2)]); continue
        N = 8; G = {}
        for u in range(N + 1):
            for v in range(N + 1 - u):
                w = (a * (N - u - v) + b * u + c * v) / N; edge = min(u, v, N - u - v)
                G[u, v] = w + n * (min(edge, 2) * 2.5 + r.uniform(-1.5, 1.5) * (edge > 0))
        vs = list(G.values()); idx = {k: j for j, k in enumerate(G)}; fs = []
        for u in range(N):
            for v in range(N - u):
                fs.append((idx[u, v], idx[u + 1, v], idx[u, v + 1]))
                if u + v < N - 1: fs.append((idx[u + 1, v], idx[u + 1, v + 1], idx[u, v + 1]))
        p.use('gravel', 1.6)
        p.add(vs, fs, cols=[(k, k * .97, k * .93) for k in [r.uniform(.7, 1.5) for _ in vs]])
        if i in (3, 7, 12):
            up = (a - cen).normalized(); rt = up.cross(n)
            T = Matrix((rt, up, n)).transposed().to_4x4(); T.translation = cen + n * 7
            p.stack.append(T); p.use('lit', .7); p.dec('proof', (0, -6, 0), 44, 44, lit=True); p.stack.pop()
    p.use('metal', (.6, .58, .55))
    for i, j in E:
        a, b = V[i], V[j]; p.tube([a, b], 3.2, 8, cap=False)
        for t in (.3, .5, .7): p.tube([a.lerp(b, t - .04), a.lerp(b, t + .04)], 4.6, 8)
    p.use('brass', .8)
    for v in V: p.ball(*v, 8, 12)
    # pusher plate
    c0 = (V[F[0][0]] + V[F[0][1]] + V[F[0][2]]) / 3
    p.use('metal', .3)
    for k in F[0]:
        for t in (.3, .6): m = c0.lerp(V[k], t); p.tube([m, m + Vector((0, -30, 0))], 3, 8)
    p.use('metal', (.45, .42, .4)); p.lathe([(0, -8), (40, -6), (62, 0), (62, 5), (40, 8), (0, 9)], 0, c0.y - 36, 0, 32)
    p.mark('plate', 0, c0.y - 46, 0)


@piece(0, False)
def orbstack(p):
    p.use('metal', .6); p.cyl(0, -60, 0, 4, 120, 10)
    for l in range(4):
        y = -36 + l * 24
        for i in range(4):
            a = i * pi / 2 + l * .5; x, z = cos(a) * 24, sin(a) * 24
            p.use('metal', (.8, .82, .85)); p.ball(x, y, z, 13, 20)
            p.use('glow', (.9, .7, .4)); p.torus(x, y, z, 13.05, .35, 28, 4)
            p.use('metal', .5); p.tube([(0, y, 0), (x, y, z)], 1.5, 6)
            p.tube([(x, y + 12, z), (cos(a + .5) * 24, y + 12 + 12, sin(a + .5) * 24)], .8, 5) if l < 3 else None


@piece(0, False)
def pod(p):
    p.use('plain', (.85, .85, .82)); p.lathe([(0, -1), (.6, -1), (.7, -.8), (.7, .8), (.6, 1), (0, 1)], n=14, rx=90)
    p.use('brass', 1.1); p.cyl(0, 0, -.3, .72, .6, 14, rx=90)
    p.use('metal', .4)
    for i in range(4):
        with p.at(rz=i * 90): p.box(0, .65, 0, .1, .2, 1.2)
    p.use('glow', (.3, 1, .5)); p.ball(0, .75, .7, .06, 6)


@piece(0, False)
def balloon(p):
    p.use('metal', (1.1, 1.1, 1.15)); p.rock(0, 0, 0, 10, (1, 1, 1), 4, .04, 2); p.sharp = 89


@piece(1, False)
def trussdeck(p):
    """A working platform in orbit, 1 unit = deck tile 8x8 with its top at y=0."""
    p.use('metal', (.55, .57, .6)); p.box(0, -.3, 0, 8, .3, 8, bev=.05)
    p.use('decal', .8)
    for i in (-2, 2):
        for j in (-2, 2): p.dec('hull', (i, .005, j), 3.9, 3.9, rx=-90)
    p.use('metal', .4)
    for s in (-3.8, 3.8):
        p.beam((-4, -1.5, s), (4, -1.5, s), .15); p.beam((s, -1.5, -4), (s, -1.5, 4), .15)
        for i in range(4): p.beam((-4 + i * 2, -.3, s), (-3 + i * 2, -1.5, s), .1); p.beam((-3 + i * 2, -1.5, s), (-2 + i * 2, -.3, s), .1)


@piece(0, False)
def solar(p):
    p.use('metal', .6); p.cyl(0, 0, 0, .1, 3, 6)
    with p.at(0, 3, 0, rx=-60):
        for s in (-1, 1):
            p.use('plain', (.05, .08, .2)); p.box(s * 3.2, -.03, 0, 6, .06, 2.4); p.use('metal', .8)
            for i in range(7): p.box(s * (0.2 + i), -.04, 0, .04, .08, 2.4)
            p.box(s * 3.2, -.04, 0, 6, .08, .04)


@piece(0, False)
def mirror(p):
    """The Cold Black Mirror."""
    p.use('glass', .3); p.box(0, 0, 0, 30, .3, 30)
    p.use('metal', .4)
    for i in range(-15, 16, 5): p.box(i, -.5, 0, .2, .5, 30); p.box(0, -.5, i, 30, .5, .2)


@piece(1)
def reactor(p):
    p.use('metal', .7); p.cyl(0, 0, 0, .8, 2.4, 14); p.use('brass'); p.ball(0, 2.4, 0, .8, 14)
    p.use('metal', .4)
    for i in range(8):
        with p.at(ry=i * 45): p.box(1.2, .3, 0, .9, 1.8, .05)
    p.use('glow', (.3, .7, 1.5)); p.torus(0, 1.2, 0, .82, .05, 20, 4)


@piece(2)
def bulkhead(p):
    """Alien corridor module, 6 m."""
    p.use('metal', (.5, .52, .55))
    prof = [(-3, 0), (3, 0), (3, 8), (-3, 8)]
    p.box(0, 0, -.5, 6, 8, 1)
    for s in (-1, 1): p.box(s * 2.8, 0, .3, .5, 8, 1.2, bev=.1); p.beam((s * 2.8, 6, .5), (s * 2.8, 9, 3), .5, .8)
    p.use('decal', .7); p.dec('hull', (0, 2, .02), 5, 4); p.dec('hull', (0, 6, .02), 5, 4)
    p.use('glow', (.4, .8, 1.2)); p.box(0, 4, .05, 4.6, .08, .08); p.box(-2.5, .5, .92, .06, 5, .06)


@piece(1)
def valve(p):
    p.use('metal', (.55, .55, .6)); p.torus(0, 3, 0, 3, .5, 28, 8, rx=90); p.use('brass', .8); p.torus(0, 3, .3, 2.5, .15, 28, 5, rx=90)
    p.use('dark'); p.cyl(0, 3, -.3, 2.6, .2, 24, rx=90)
    p.use('metal', .35)
    for i in range(6):
        with p.at(0, 3, 0, rz=i * 60): p.extrude([(0, 0), (2.5, 0), (1.8, 1.8)], .1)
    p.use('glow', (1, .5, .2)); p.box(3.6, 1.2, .3, .4, .5, .1)


@piece(1)
def pavilion(p):
    for i in range(6):
        a = i * pi / 3; p.use('metal', .9); p.cyl(cos(a) * 4, 0, sin(a) * 4, .1, 4, 8)
    p.use('marble'); p.cyl(0, 0, 0, 4.6, .2, 6, smooth=False, phase=30)
    p.use('glass'); p.lathe([(4.8, 4), (2, 5.5), (0, 6)], n=6, smooth=False, phase=30)
    p.use('glow', (1, .9, .7)); p.torus(0, 3.95, 0, 3.5, .05, 24, 4)


@piece(1)
def houseboat(p):
    p.use('wood', (.8, .7, .6)); p.box(0, -.3, 0, 5, .8, 9, bev=.3, seg=2)
    p.use('plaster', (1.1, 1.05, .95)); p.box(0, .5, 0, 3.8, 2.6, 6, bev=.2, seg=2)
    p.use('plain', (.3, .45, .5)); p.lathe([(2.6 * cos(t * pi / 8), 1.4 * sin(t * pi / 8)) for t in range(5)], 0, 3.1, 0, 16, s=(1, 1, 1.5))
    p.use('glow', (.8, .6, .35))
    for z in (-1.8, 0, 1.8): p.box(0, 1.5, z, 3.85, 1, 1.1)


@piece(1)
def barge(p):
    p.use('wood', (.6, .5, .45)); p.box(0, -.3, 0, 6, .7, 10, bev=.2)
    p.use('cloth', (1.1, 1.1, 1.1)); p.box(0, .4, 0, 5, .05, 8)
    for sx in (-1, 1):
        for sz in (-1, 1): p.use('brass'); p.cyl(sx * 2.6, .4, sz * 4.5, .06, 3, 6); p.use('glow', WARM); p.ball(sx * 2.6, 3.5, sz * 4.5, .15, 8)


@piece(.5)
def coffin(p):
    p.use('wood', (.6, .5, .45)); p.slab([(-.25, -1), (.25, -1), (.35, .4), (.22, 1), (-.22, 1), (-.35, .4)], .45, y=.5, bev=.03)
    p.use('cloth', (.9, .9, .9)); p.box(0, .95, 0, .72, .03, .5); p.use('wood', DARKW); p.box(0, 0, -.6, .6, .5, .1); p.box(0, 0, .6, .6, .5, .1)


@piece(1)
def cornerstone(p):
    p.use('rust', (.8, .8, .8))
    for i in range(3):
        a = i * 2.09; p.beam((cos(a) * 2.2, 0, sin(a) * 2.2), (0, 5, 0), .15)
    p.use('metal', .3); p.cyl(0, 2.6, 0, .02, 2.4, 4)
    p.use('metal', (.5, .48, .5)); p.box(0, 1.4, 0, 1.2, 1.2, 1.2, bev=.04); p.use('decal'); p.dec('glyph', (0, 2, .605), .9, .5, sub=(0, 0, 1, .5))
    p.use('dirt'); p.box(0, -.1, 0, 2, .15, 2)


@piece(1)
def oven(p):
    p.use('wall'); p.cyl(0, 0, 0, 1.6, .8, 14); p.use('brick', (1.2, 1, .9)); p.lathe([(1.5 * cos(t * pi / 12), .8 + 1.3 * sin(t * pi / 12)) for t in range(7)], n=16)
    p.use('glow', (1, .4, .1)); p.extrude(window_shape(.7, .3, 'round', 8), .4, 0, .85, 1.3); p.use('brick'); p.cyl(0, 1.6, -.6, .25, 1.2, 8)


@piece(1)
def protoClock(p):
    p.use('rust'); 
    for sx in (-1, 1):
        for sz in (-1, 1): p.beam((sx, 0, sz), (sx * .6, 4, sz * .6), .1)
    p.use('metal', 1.2); p.lathe([(1.5 * t / 6, .5 * (t / 6) ** 2) for t in range(7)][::-1], 0, 4.2, 0, 20, rx=30)
    p.lathe([(1.5 * t / 6, .5 * (t / 6) ** 2 - .03) for t in range(7)], 0, 4.2, 0, 20, rx=30)
    p.use('ashlar'); p.box(0, 0, 1.8, 1.5, .8, 1)
    with p.at(0, 2, .9, s=.4): gear(p)
    p.use('glow', (1, .9, .7)); p.ball(.2, .82, 1.8, .05, 6)


@piece(3)
def gantry(p):
    p.use('rust', (.9, .7, .6))
    for i in range(10):
        z = i * 4; sag = -i * i * .03
        for sx in (-2, 2):
            for y in (0, 4): p.beam((sx, y + sag, z), (sx, y - (i + 1) ** 2 * .03, z + 4), .3)
            p.beam((sx, sag, z), (sx, 4 - (i + 1) ** 2 * .03, z + 4), .15)
        p.beam((-2, 4 + sag, z), (2, 4 + sag, z), .2); p.beam((-2, sag, z), (2, sag, z), .2)


@piece(1, False)
def aerocraft(p):
    p.use('plain', (.3, .33, .35)); p.ball(0, 2, 0, 1.6, 14, s=(1, 1, 3.5)); p.box(0, 3.2, 0, 12, .3, 2, bev=.1)
    p.tube([(0, 2.4, -4), (0, 3, -8)], [.6, .25], 8); p.box(0, 3, -8, .2, 2, 1.2)
    for s in (-1, 1):
        p.use('plain', (.3, .33, .35)); p.cyl(s * 6, 2.6, 0, .6, 1.8, 10); p.use('dark'); p.cyl(s * 6, 4.45, 0, 3.2, .03, 20)
    p.use('glass'); p.ball(0, 2.5, 4, 1.1, 10, s=(1, .8, 1.4))


@piece(.5)
def dish(p):
    p.use('metal', .6); p.cyl(0, 0, 0, .15, 1.5, 8)
    with p.at(0, 1.6, 0, rx=40):
        pr = [(1.4 * t / 6, .5 * (t / 6) ** 2) for t in range(7)]
        p.use('plain', (.8, .8, .8)); p.lathe(pr[::-1], n=18); p.lathe([(r, y - .04) for r, y in pr], n=18); p.use('metal', .4); p.cyl(0, 0, 0, .03, 1.2, 4)


# ------------------------------------------------------------------ gameplay pieces
@piece(0, False)
def stone3(p):
    """Answer / waystone disc."""
    p.use('marble', (.9, .9, .9)); p.cyl(0, 0, 0, 1.3, .08, 32)


@piece(.5)
def obelisk(p):
    p.use('basalt', 1.2); p.box(0, 0, 0, 1.4, .4, 1.4, bev=.05); p.cyl(0, .4, 0, .55, 3.2, 4, r2=.35, phase=45, smooth=False); p.cyl(0, 3.6, 0, .35, .6, 4, r2=0, phase=45, smooth=False)
    p.use('brass'); p.cyl(0, 1.2, 0, .53, .1, 4, phase=45, smooth=False); p.cyl(0, 2.8, 0, .43, .1, 4, phase=45, smooth=False)


@piece(.5)
def bones(p):
    """The parking-ramp skeleton."""
    p.use('plain', (.75, .68, .55)); sp = [Vector((-6 + i * .5, 1.2 + 1.6 * sin(i / 24 * pi) ** 2 + (1.5 * max(0, i - 18) / 6), .4 * sin(i * .3))) for i in range(25)]
    for i, q in enumerate(sp):
        k = .12 + .2 * sin(i / 24 * pi); p.ball(*q, k, 6, s=(1.2, 1, 1))
        if 8 < i < 18:
            for s in (-1, 1): p.tube([q, q + Vector((0, -.3, s * .9)), q + Vector((.1, -1.2, s * 1.1)), q + Vector((.2, -1.8, s * .5))], [.07, .07, .06, .03], 5)
    for i in (10, 16):
        for s in (-1, 1): q = sp[i]; p.tube([q + Vector((0, -.6, s * .8)), Vector((q.x + .3, 1, q.z + s)), Vector((q.x, 0, q.z + s))], [.16, .13, .12], 6)
    p.ball(*(sp[-1] + Vector((.5, 0, 0))), .35, 8, s=(1.8, .8, .8))


@piece(1)
def ramp(p):
    p.use('concrete'); p.box(0, 4, -4, 16, .5, 8); p.box(0, 8.5, -4, 16, .5, 8)
    for x in (-7, 0, 7):
        for z in (-7.5, -.5): p.box(x, 0, z, .7, 8.5, .7)
    p.box(0, 4.5, -.1, 16, .8, .2); p.box(0, 9, -.1, 16, .8, .2)


@piece(.5)
def lumber(p):
    p.use('wood', (1.3, 1.1, .8))
    for i in range(12): p.box(R.uniform(-.1, .1), (i // 4) * .12, (i % 4) * .28 - .4, 3.5, .11, .25, ry=R.uniform(-3, 3))


import detail
detail.register(REG)


def main():
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    cache = f'{SRC}/kitcache'; os.makedirs(cache, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    names = [n for n in REG if not args or n in args or (args == ['missing'] and not os.path.exists(f'{cache}/{n}.pkl'))]
    for n in names:
        f, ao, g = REG[n]; p = Piece(n, ao, g); R.seed(n)
        try:
            f(p); d = finish(p)
        except Exception:
            import traceback; traceback.print_exc(); print('FAILED', n); continue
        pickle.dump(d, open(f'{cache}/{n}.pkl', 'wb'))
    k = Kit()
    for n in REG:
        if os.path.exists(f'{cache}/{n}.pkl'): k.add(pickle.load(open(f'{cache}/{n}.pkl', 'rb')))
    k.save(f'{OUT}/kit.bin')

main()
