"""Scenery props and landmarks, modelled in Blender. blender -b --factory-startup -P props.py
Props are modelled at a nominal size and scaled to each obstacle in the game."""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
from mathutils import Vector, noise
import bmesh

PI = math.pi
OUT = []
def done(m, **kw):
    kw.setdefault('ground', 0.0); kw.setdefault('dist', 6); OUT.append(m.finish(**kw))

def conc(m, v=1.0, c=(150, 146, 138)): return m.mat('#%02x%02x%02x' % tuple(min(255, int(x * v)) for x in c), STONE)

def rock(name, seed, sc):
    m = Model(name, seed); m.mat('#8a8078', STONE)
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=4, radius=1)
    off = Vector((seed * 7.1, seed * 3.3, seed * 1.7)); r = random.Random(seed)
    cuts = [(Vector((r.uniform(-1, 1), r.uniform(-.2, 1), r.uniform(-1, 1))).normalized(), r.uniform(.6, .85)) for _ in range(9)]
    for v in bm.verts:
        p = v.co.copy(); d = 1 + noise.fractal(p * 1.1 + off, 1, 2, 4) * .35
        q = p * d
        for n, k in cuts:
            e = q.dot(n) - k
            if e > 0: q -= n * e * .9
        q += p * noise.noise(p * 5 + off) * .04
        v.co = Vector((q.x * sc[0], max(q.y, -.3) * sc[1] + sc[1] * .25, q.z * sc[2]))
    m._add(bm, True); done(m, angle=50, dist=3, frames=False)

def house(name, wall, roof, seed, w=10, d=14, h=4.5, wk=PLASTER, rk=TILES):
    m = Model(name, seed)
    m.mat(wall, wk); m.box(0, h / 2 - 1, 0, w, h + 2, d)
    m.mat(roof, rk); rh = w * .32
    for s in (-1, 1):
        m.prism([(0, h + rh), (s * (w / 2 + .6), h - .3), (s * (w / 2 + .6), h - .55), (0, h + rh - .3)], d + 1, 'z')
    m.mat(wall, wk); m.prism([(-w / 2, h), (w / 2, h), (0, h + rh - .1)], d - .05, 'z')
    m.mat('#6a4a3c', BRICK); m.box(w * .25, h + rh * .7, d * .2, 1, rh * 1.2, 1)
    conc(m, .7); m.box(w * .25, h + rh * 1.3, d * .2, 1.25, .2, 1.25); m.box(0, -.6, 0, w + .3, 2.2, d + .3)  # chimney cap and plinth
    m.mat('#3a3028', WOOD); m.box(0, h + rh + .02, 0, .35, .2, d + 1.1)  # ridge
    for s in (-1, 1):
        m.box(s * (w / 2 + .6), h - .45, 0, .18, .25, d + 1.1)
        m.mat('#555555', METAL); m.rod((s * (w / 2 + .15), 0, s * (d / 2 - .4)), (s * (w / 2 + .15), h - .4, s * (d / 2 - .4)), .07, 5); m.mat('#3a3028', WOOD)
    conc(m, .9); m.box(0, -.3, -d / 2 - .6, 2.4, .9, 1.2)
    m.mat(roof, rk); m.push(0, 2.9, -d / 2 - .6, rx=-.3); m.box(0, 0, 0, 2.6, .15, 1.5); m.pop()
    for s in (-1, 1):
        for i in range(3):
            z = (i - 1) * d / 3.4
            m.mat('#d8d0c0', WOOD); m.box(s * w / 2, h * .55, z, .12, 1.7, 1.4); m.mat('#20282c', GLASS); m.box(s * w / 2, h * .55, z, .18, 1.4, 1.1)
            m.mat('#d8d0c0', WOOD); m.box(s * w / 2, h * .55, z, .22, 1.4, .07); m.box(s * w / 2, h * .55, z, .22, .07, 1.1); conc(m, 1.1); m.box(s * w / 2, h * .55 - .9, z, .4, .14, 1.7)
        m.mat('#4a3424', WOOD); m.box(0, 1.1, s * d / 2, 1.4, 2.3, .15)
        m.mat('#20282c', GLASS); m.box(w * .28, h * .55, s * d / 2, 1.2, 1.3, .15); m.box(-w * .28, h * .55, s * d / 2, 1.2, 1.3, .15)
    done(m, tess=3)

def barn():
    m = Model('barn'); w, d, h = 12, 18, 6
    m.mat('#7a3a2c', WOOD); m.box(0, h / 2 - 1, 0, w, h + 2, d)
    prof = [(-w / 2 - .4, h - .2), (-w * .32, h + 3), (0, h + 4.4), (w * .32, h + 3), (w / 2 + .4, h - .2)]
    m.prism([(x * .96, y - .1) for x, y in prof], d - .1, 'z')
    m.mat('#6a6c6e', SHEET)
    for a, b in zip(prof, prof[1:]): m.prism([a, b, (b[0], b[1] + .25), (a[0], a[1] + .25)], d + 1, 'z')
    m.mat('#d8d0c0', WOOD); m.box(0, 2.4, -d / 2, 5.4, 4.8, .1); m.mat('#5a2a20', WOOD); m.box(0, 2.3, -d / 2 - .05, 5, 4.5, .1)
    m.mat('#5a2a20', WOOD); m.box(0, h + 4.6, 0, 1.6, 1.4, 1.6); m.mat('#6a6c6e', SHEET); m.cyl(0, h + 5.7, 0, 1.3, .9, 4, r2=.05)
    m.mat('#d8d0c0', WOOD)
    for s in (-1, 1): m.box(s * w / 2, h / 2, -d / 2, .3, h, .3); m.box(s * w / 2, h / 2, d / 2, .3, h, .3)
    done(m, tess=3)

def container():
    m = Model('container'); m.mat('#c8c8c8', PAINT); m.box(0, 1.5, 0, 3.1, 2.9, 11.9)
    for i in range(24):
        for s in (-1, 1): m.box(s * 1.58, 1.5, -5.6 + i * .487, .1, 2.6, .22)
    m.mat('#333333', METAL)
    for s in (-1, 1):
        for y in (.08, 2.92): m.box(s * 1.55, y, 0, .16, .16, 12)
        for z in (-5.95, 5.95): m.box(s * 1.55, 1.5, z, .16, 3, .16)
    for x in (-.9, -.4, .4, .9): m.box(x, 1.5, -6.0, .06, 2.7, .06)
    done(m, dist=2)

def tent():
    m = Model('tent'); m.mat('#6a6a4c', CLOTH)
    secs = [(-7 + i * 1.75, 5, 4.5 if 0 < i < 8 else 4.2, 0, 0, 2.4) for i in range(9)]
    bm = [[(math.cos(a) * rx, math.sin(a) * ry - .2, z) for a in [k / 10 * PI for k in range(11)]] for z, rx, ry, *_ in secs]
    m.hull(bm, smooth=True)
    m.mat('#55563c', CLOTH)
    for z, rx, ry, *_ in secs[1:-1]: m.tube([(math.cos(k / 10 * PI) * 5.05, math.sin(k / 10 * PI) * 4.55 - .2, z) for k in range(11)], .08, 4)
    m.mat('#1e1e18'); m.box(0, 1.3, -7.02, 2.4, 2.8, .1)
    done(m, dist=3)

def hut():
    m = Model('hut'); m.mat('#5a4630', WOOD)
    for x in (-3, 3):
        for z in (-3, 3): m.cyl(x, 0, z, .25, 6, 6)
    m.box(0, 2.6, 0, 8, .3, 8); m.mat('#7a6444', WOOD); m.box(0, 4.1, 0, 6.4, 2.8, 6.4)
    m.mat('#1e1810'); m.box(0, 3.9, -3.22, 1.4, 2.2, .1)
    m.mat('#8a7a48', THATCH); m.cyl(0, 7, 0, 5.8, 3.6, 8, r2=.2)
    done(m, dist=3)

def silo():  # unit-ish: r 10, h 20
    m = Model('silo'); m.mat('#a8a8a0', SHEET); m.lathe([(10, -2), (10, 17), (9, 18.5), (5, 19.8), (0, 20)], 28)
    m.mat('#6a6c6c', METAL)
    for y in (3, 8, 13, 17): m.cyl(0, y, 0, 10.15, .4, 28)
    m.box(10.3, 9, 0, .3, 18, 1.2)
    for i in range(20): a = i / 20 * 2.5; m.box(math.cos(a) * 10.6, i * .85, math.sin(a) * 10.6, 1.4, .2, 1.4)
    m.mat('#b04020'); m.cyl(0, 15, 0, 10.1, 1.6, 28)
    m.mat('#6a6c6c', METAL); m.torus(0, 19.6, 0, 8, .12, 24, 4)
    for i in range(12): a = i / 12 * 2 * PI; m.rod((math.cos(a) * 8, 18.6, math.sin(a) * 8), (math.cos(a) * 8, 19.6, math.sin(a) * 8), .08, 4)
    m.tube([(-10, 4, 0), (-12, 4, 0), (-12, -1, 0)], .6, 8)
    done(m, dist=5, angle=40)

def stack():
    m = Model('stack'); m.mat('#7e5a4a', BRICK); m.lathe([(5.5, -2), (4.6, 20), (3.4, 70), (3.8, 71), (3.8, 73), (3, 73), (3, 68)], 18)
    for y in (50, 60): m.mat('#a03020'); r = 4.6 - (y - 20) / 50 * 1.2; m.cyl(0, y, 0, r + .08, 5, 18, r2=r - .04)
    m.mat('#ff3020', GLOW); m.ball(3.9, 72, 0, .5, 6); m.ball(-3.9, 72, 0, .5, 6)
    done(m, dist=8)

def barrier():
    m = Model('barrier'); conc(m)
    for i in range(3): m.prism([(-1.2, -.5), (1.2, -.5), (1.2, .5), (.5, 1.3), (.4, 3.2), (-.4, 3.2), (-.5, 1.3), (-1.2, .5)], 3.2, 'x', ((i - 1) * 3.35, 0, 0), bev=.05)
    m.mat('#c8a020')
    for i in range(5): m.box(-4 + i * 2, 2.4, 0, .9, .5, .95)
    done(m, dist=2)

def tower():
    m = Model('tower'); conc(m, 1.1); m.cyl(0, 16, 0, 4, 36, 12, r2=3); m.cyl(0, 3, 0, 8, 8, 8)
    m.lathe([(3, 32), (8, 35), (8, 36)], 12); m.mat('#20303a', GLASS); m.cyl(0, 38, 0, 8, 4, 12, r2=9)
    conc(m, 1.2); m.cyl(0, 40.6, 0, 9.6, 1.2, 12); m.mat('#777777', METAL); m.rod((0, 41, 0), (0, 52, 0), .3); m.box(0, 47, 0, 8, .8, .8)
    m.mat('#ff3020', GLOW); m.ball(0, 52.3, 0, .6, 6)
    done(m, dist=8)

def hangar():
    m = Model('hangar'); m.mat('#8c9094', SHEET)
    arc = lambda k, z: [(math.cos(i / 14 * PI) * 22 * k, math.sin(i / 14 * PI) * 16 * k - .5, z) for i in range(15)]
    m.hull([arc(1, -16), arc(1, 16)], smooth=True)
    m.mat('#6c7074', METAL)
    for z in range(-16, 17, 4): m.tube(arc(1.01, z), .35, 5)
    m.mat('#3a3c3e', SHEET); m.box(0, 5.5, -16.1, 24, 11, .3); m.mat('#c8a020'); m.box(0, 11.5, -16.2, 25, .8, .3)
    m.mat('#5c6064', METAL)
    for z in (-8, 0, 8): m.cyl(0, 15.8, z, 1.2, 1.6, 10); m.cyl(0, 16.8, z, 1.6, .5, 10, r2=.3)
    for s in (-1, 1): conc(m); m.box(s * 21.5, .5, 0, 2, 3, 33)
    done(m, dist=8, tess=6)

def wreckcar():
    m = Model('wreckcar'); m.mat('#5a4034', RUST); m.box(0, .75, 0, 1.9, .7, 4.4, bev=.15); m.box(0, 1.35, .2, 1.6, .6, 2.2, bev=.1, taper=(.85, .7))
    m.mat('#151515')
    for x in (-.9, .9):
        for z in (-1.4, 1.4): m.cyl(x, .35, z, .35, .25, 8, 'x')
    done(m, dist=1.5)

def debris():
    m = Model('debris', 5); r = m.rng
    for i in range(14):
        conc(m, r.uniform(.6, 1.1)); s = r.uniform(.4, 1.6); m.push(r.gauss(0, 1.6), s * .2, r.gauss(0, 1.6), ry=r.random() * 3, rx=r.uniform(-.5, .5), rz=r.uniform(-.5, .5)); m.box(0, 0, 0, s * 1.4, s * .6, s); m.pop()
    m.mat('#4a3020', RUST)
    for i in range(5): m.rod((r.gauss(0, 1), 0, r.gauss(0, 1)), (r.gauss(0, 1.5), r.uniform(1, 2.5), r.gauss(0, 1.5)), .04, 4)
    done(m, dist=2)

def ruin():  # 20 x 20 x 10 shell
    m = Model('ruin', 8); r = m.rng; W = 10; kind = 1
    def wall(x0, z0, x1, z1):
        L = math.hypot(x1 - x0, z1 - z0); n = 8; a = math.atan2(x1 - x0, z1 - z0); hgt = r.uniform(4, 10)
        for i in range(n):
            t = (i + .5) / n; hgt = max(1.5, min(11, hgt + r.uniform(-3, 3)))
            m.push(x0 + (x1 - x0) * t, 0, z0 + (z1 - z0) * t, ry=a); v = r.uniform(.75, 1.0); m.mat('#%02x%02x%02x' % (int(140 * v), int(112 * v), int(100 * v)), BRICK if kind else STONE)
            seg = L / n + .02
            if hgt > 6 and i % 2:
                m.box(0, .5, 0, .7, 3, seg); m.box(0, (4.5 + hgt) / 2, 0, .7, hgt - 4.5, seg)
            else: m.box(0, hgt / 2 - 1, 0, .7, hgt + 2, seg)
            m.pop()
    for a, b in (((-W, -W), (W, -W)), ((W, -W), (W, W)), ((W, W), (-W, W)), ((-W, W), (-W, -W))): wall(*a, *b)
    conc(m, .6); m.box(0, 0, 0, 19, 1.5, 19)
    m.push(2, 3, 1, rx=.3, rz=.2); conc(m, .8); m.box(0, 0, 0, 12, .5, 10); m.pop()
    for i in range(16):
        s = r.uniform(1, 3.5); conc(m, r.uniform(.5, .9)); m.push(r.uniform(-8, 8), 1, r.uniform(-8, 8), ry=r.random() * 3, rx=r.uniform(-.6, .6)); m.box(0, 0, 0, s * 1.5, s, s); m.pop()
    done(m, dist=6)

def spire():
    m = Model('spire'); m.mat('#b8c8d8', GLASS)
    rings = []
    for i in range(13):
        t = i / 12; y = t * 40 - 2; R = 4.5 * (1 - t) ** .8 + .1; tw = t * 2.2
        rings.append([(math.cos(k * PI / 3 + tw) * R * (1 if k % 2 else .7), y, math.sin(k * PI / 3 + tw) * R * (1 if k % 2 else .7)) for k in range(6)])
    m.hull(rings)
    m.mat('#80e0ff', GLOW)
    for k in range(0, 6, 2): m.tube([r[k] for r in rings[1:11]], .12, 4)
    m.mat('#8090a0', STONE); m.cyl(0, 0, 0, 6.5, 3, 6, r2=5.5)
    done(m, dist=6, angle=20)

def shrine():
    m = Model('shrine', 2)
    m.mat('#8090a0', STONE)
    for i in range(4): m.cyl(0, i * 5 - 6, 0, 110 - i * 22, 12 if i == 0 else 6, 6, r2=104 - i * 22)
    for k in range(7):
        a = k / 6 * 2 * PI; R = 0 if k == 6 else 55; H = 190 if k == 6 else 90 + (k % 2) * 40
        m.push(math.cos(a) * R, 8, math.sin(a) * R, ry=a)
        rings = []
        for i in range(17):
            t = i / 16; rr = (16 if k == 6 else 9) * (1 - t) ** .7 * (1 + .25 * math.sin(t * 9)) + .2; lean = 0 if k == 6 else -t * t * 25
            rings.append([(lean + math.cos(j * PI / 3 + t * 3) * rr, t * H, math.sin(j * PI / 3 + t * 3) * rr) for j in range(6)])
        m.mat('#a8c0d8', GLASS); m.hull(rings); m.mat('#80e0ff', GLOW)
        for j in (0, 2, 4): m.tube([r[j] for r in rings[:15]], .5, 4)
        m.pop()
    m.mat('#c0d0e0', METAL)
    for i, (R, y) in enumerate(((40, 70), (28, 120), (70, 40))): m.push(0, y, 0, rx=.2 * i - .2, rz=.15); m.torus(0, 0, 0, R, 1.3, 48, 6); m.pop()
    done(m, dist=30, angle=25, rays=8, frames=False)

def castle():
    m = Model('castle', 3); st = lambda v=1: m.mat('#%02x%02x%02x' % (int(128 * v), int(122 * v), int(112 * v)), MASONRY); W = 28
    for i in range(4):
        m.push(ry=i * PI / 2); st(); m.box(0, 5, W, W * 2, 22, 5)
        for k in range(14): m.box(-W + 2 + k * 4, 17, W + 2, 2.2, 2.4, 1.2)
        m.pop()
    def tur(x, z, r, h):
        st(.95); m.cyl(x, h / 2 - 6, z, r, h + 12, 14); st(1.05); m.cyl(x, h, z, r * 1.18, 3, 14)
        m.mat('#4a3a44', SLATE); m.cyl(x, h + 1.5 + r * .9, z, r * 1.3, r * 1.8, 14, r2=.1)
        m.mat('#151515')
        for k in range(6): m.push(x, h * .7, z, ry=k * 1.05); m.box(0, 0, r, .8, 3, .3); m.pop()
    for x in (-W, W):
        for z in (-W, W): tur(x, z, 6.5, 24)
    tur(-8, -W, 4.5, 20); tur(8, -W, 4.5, 20)
    m.mat('#3a2a1c', WOOD); m.box(0, 5, -W - 2.6, 8, 11, .4)
    st(.9); m.box(4, 14, 6, 22, 40, 20)
    for k in range(6): m.box(-6 + k * 4, 35, -3.6, 2.2, 2.4, 1); m.box(-6 + k * 4, 35, 15.6, 2.2, 2.4, 1)
    tur(12, 12, 5, 44)
    m.mat('#201810')
    for k in range(4): m.box(-3 + k * 5, 24, -4.1, 1.6, 4, .3)
    m.mat('#902020', CLOTH); m.box(15, 58, 12, 6, 3.5, .2); m.mat('#333333', METAL); m.rod((12, 50, 12), (12, 60, 12), .2)
    done(m, dist=14, tess=8)

def fortress():
    m = Model('fortress', 4); r = m.rng
    conc(m, .55, (110, 105, 100)); m.lathe([(260, -40), (200, 30), (150, 60), (120, 110), (70, 130), (50, 190), (0, 200)], 9)
    for i in range(9):
        a = i / 9 * 2 * PI; conc(m, r.uniform(.45, .7), (110, 105, 100)); m.push(ry=a); m.box(0, 60, 150, 50, 120 + r.uniform(0, 60), 60, taper=(.7, .7)); m.box(0, 20, 210, 70, 60, 60, taper=(.8, .8))
        m.mat('#ff9040', GLOW); m.box(0, 90, 176, 26, 3, 6); m.box(0, 35, 238, 30, 3, 6); m.pop()
    m.mat('#3a3a3c', METAL)
    for i in range(5): a = i * 1.3; m.rod((math.cos(a) * 30, 180, math.sin(a) * 30), (math.cos(a) * 30, 260 + i * 15, math.sin(a) * 30), 3, 6, 1)
    m.cyl(0, 150, 0, 100, 10, 9)
    done(m, dist=60, rays=6, angle=30, frames=False)

def arcology():
    m = Model('arcology', 6)
    y = 0
    for i, (r, h) in enumerate(((120, 80), (95, 90), (70, 90), (48, 80), (28, 60))):
        conc(m, .8 + i * .05, (150, 150, 155)); m.cyl(0, y + h / 2 - (20 if i == 0 else 0), 0, r, h + (40 if i == 0 else 0), 8, r2=r * .86)
        m.mat('#ffd8a0' if i % 2 else '#a0d0ff', GLOW)
        for k in range(4): m.cyl(0, y + 12 + k * h / 4.5, 0, r * (1 - .14 * (12 + k * h / 4.5) / h) + .6, 2.2, 8)
        y += h
    m.mat('#888888', METAL); m.rod((0, y, 0), (0, y + 90, 0), 4, 6, 1)
    done(m, dist=40, rays=6)

def ship():
    m = Model('ship', 1)
    m.mat('#8a8c88', METAL); m.loft([(-130, 8, 6, 30), (-100, 26, 18, 32), (-40, 36, 26, 36), (60, 38, 28, 38), (110, 32, 24, 38), (125, 26, 20, 38)], 16, power=3)
    m.mat('#5c6066', METAL)
    for i in range(7): m.box(0, 64, -60 + i * 24, 30, 8, 18, bev=1.5)
    m.box(0, 72, 70, 26, 18, 30, bev=2); m.mat('#80c0ff', GLOW); m.box(0, 76, 54.8, 20, 2.5, .5)
    for s in (-1, 1):
        m.mat('#6c6e70', METAL); m.box(s * 44, 34, 50, 22, 26, 110, bev=4)
        m.mat('#2a2a2c', METAL); m.cyl(s * 44, 34, 112, 11, 16, 14, 'z', 13); m.cyl(s * 14, 38, 130, 10, 14, 14, 'z', 12)
        m.mat('#ff8040', GLOW); m.cyl(s * 44, 34, 120.5, 10, .5, 14, 'z'); m.cyl(s * 14, 38, 137.5, 9, .5, 14, 'z')
        m.mat('#3a3a3c', METAL)
        for z in (-70, 0, 80): m.rod((s * 20, 20, z), (s * 40, 0, z), 2.5); m.cyl(s * 40, 0, z, 7, 2, 10)
        m.mat('#b03020'); m.box(s * 37.5, 44, -20, 1, 6, 60)
    m.mat('#3a3a3c', METAL); m.push(0, 8, -95, rx=-.35); m.box(0, 0, 0, 22, 1.5, 44); m.pop()
    done(m, dist=30, rays=8)

def pylon():  # bridge span, 16 wide, 130 long, deck at y=0
    m = Model('bridge'); conc(m, .9); m.box(0, -.8, 0, 17, 1.6, 146)
    m.mat('#4a4a4a', ASPHALT); m.box(0, .02, 0, 14, .06, 146)
    m.mat('#b8a878')
    for i in range(24): m.box(0, .06, -69 + i * 6, .25, .03, 3)
    for s in (-1, 1):  # low side trusses keep the chase camera clear
        conc(m, 1.05); m.box(s * 8.2, .5, 0, .7, 1.0, 146)
        m.mat('#6a4a3a', RUST)
        for i in range(20):
            z = -60 + i * 6; m.rod((s * 8.8, 0, z), (s * 8.8, 3.2, z + 3), .25, 4); m.rod((s * 8.8, 3.2, z + 3), (s * 8.8, 0, z + 6), .25, 4)
            m.rod((s * 8.8, -1.6, z), (s * 8.8, -5, z + 3), .3, 4); m.rod((s * 8.8, -5, z + 3), (s * 8.8, -1.6, z + 6), .3, 4)
        m.rod((s * 8.8, 3.2, -57), (s * 8.8, 3.2, 57), .35, 4); m.rod((s * 8.8, -5, -57), (s * 8.8, -5, 57), .4, 4)
        for z in (-64, 64):
            conc(m, 1.1); m.box(s * 9.6, 2, z, 2, 8, 2.4, bev=.1); m.mat('#ffb060', GLOW); m.box(s * 9.6, 6.3, z, 1, .6, 1); m.mat('#6a4a3a', RUST)
    conc(m, .8)
    for z in (-40, 0, 40): m.box(0, -10, z, 13, 18, 4)
    for z in (-66, 66): m.box(0, -6, z, 18, 11, 14)
    done(m, ground=None, dist=8)

def deadtree():
    m = Model('deadtree', 3); r = m.rng; m.mat('#5a4e44', BARK)
    def br(p, d, L, w, lvl):
        pts = [Vector(p)]; d = Vector(d)
        for i in range(4): d = (d + Vector((r.uniform(-.3, .3), r.uniform(-.1, .3), r.uniform(-.3, .3)))).normalized(); pts.append(pts[-1] + d * L / 4)
        m.tube(pts, w, 6 if lvl < 2 else 3, w * .5)
        if lvl < 3:
            for i in range(3 if lvl < 2 else 2): br(pts[2 + i % 3 if lvl else 3 + i % 2], (d + Vector((r.uniform(-1, 1), r.uniform(0, .6), r.uniform(-1, 1)))).normalized(), L * .62, w * .55, lvl + 1)
    br((0, -.5, 0), (0, 1, 0), 6, .4, 0)
    done(m, dist=2, rays=6, frames=False)

def crystal():
    m = Model('crystal', 3); r = m.rng
    for i in range(7):
        m.push(r.gauss(0, 1.5), -.5, r.gauss(0, 1.5), rx=r.uniform(-.5, .5), rz=r.uniform(-.5, .5)); h = r.uniform(3, 10); w = h * .16
        m.mat('#b8a8e0', GLASS); m.lathe([(w, 0), (w, h * .75), (0, h)], 6, smooth=False); m.pop()
    done(m, dist=3, angle=10)

# ---- clutter scattered procedurally around the battlefield
def clutter():
    m = Model('crates', 4); r = m.rng
    for x, y, z, s in ((0, 0, 0, 1.2), (1.3, 0, .2, 1.0), (.5, 1.2, .1, .9), (-.3, 0, 1.3, .8)):
        m.mat(r.choice(['#7a6444', '#6a5a40', '#5a6040']), WOOD); m.push(x, y + s / 2, z, ry=r.uniform(-.3, .3)); m.box(0, 0, 0, s, s, s)
        m.mat('#4a3c2a', WOOD)
        for e in (-1, 1): m.box(0, e * s * .4, 0, s * 1.04, s * .12, s * 1.04)
        m.pop()
    done(m, dist=1.5)
    m = Model('drums', 5); r = m.rng
    for i, (x, z) in enumerate(((0, 0), (.95, .2), (.4, .95), (-.5, .9))):
        m.mat(r.choice(['#6a3a2a', '#3e4a52', '#55603e']), RUST if i % 2 else PLAIN); m.cyl(x, .65, z, .42, 1.3, 12)
        for y in (.4, .9): m.cyl(x, y, z, .44, .05, 12)
    m.mat('#6a3a2a', RUST); m.push(-1.3, .42, -.3, ry=.6); m.cyl(0, 0, 0, .42, 1.3, 12, 'x'); m.pop()
    done(m, dist=1.2)
    m = Model('sandbags', 6)
    for j in range(4):
        for i in range(7 - j // 2):
            a = (i - 3 + (j % 2) * .5) * .26; m.mat('#8a7a5c' if (i + j) % 3 else '#7a6c50', CLOTH)
            m.push(math.sin(a) * 3.4, .17 + j * .3, -math.cos(a) * 3.4 + 3, ry=-a); m.box(0, 0, 0, .95, .34, .55, bev=.1); m.pop()
    done(m, dist=1)
    m = Model('hedgehog'); m.mat('#5a4034', RUST)
    for rx, rz in ((.6, 0), (-.6, 1.0), (-.6, -1.0)):
        m.push(0, .9, 0, rx=rx, rz=rz); m.box(0, 0, 0, .22, 2.8, .06); m.box(0, 0, 0, .06, 2.8, .22); m.pop()
    done(m, dist=1)
    m = Model('fence'); m.mat('#5e4c38', WOOD)
    for x in (-4, 0, 4): m.box(x, .6, 0, .18, 1.8, .18)
    for y in (.7, 1.25): m.box(0, y, .1, 8.2, .14, .06)
    done(m, dist=1)
    m = Model('log', 2); m.mat('#5a4a3c', BARK); m.tube([(-4, .35, 0), (0, .45, .3), (4, .3, 0)], .5, 8, .3)
    m.tube([(1, .5, .2), (2, 1.4, 1.2)], .14, 5, .05); m.tube([(-1.5, .5, .2), (-1, .9, -1.3)], .12, 5, .04)
    m.mat('#9a8060', WOOD); m.cyl(-4.01, .35, 0, .46, .04, 8, 'x')
    done(m, dist=1.5, frames=False)
    m = Model('lamp'); m.mat('#4a4e52', METAL); m.cyl(0, 4, 0, .14, 8, 8, r2=.09); m.tube([(0, 7.8, 0), (0, 8.6, -.6), (0, 8.7, -2.2)], .08, 6)
    m.box(0, 8.65, -2.4, .4, .15, .9); m.mat('#ffd8a0', GLOW); m.box(0, 8.56, -2.4, .3, .05, .7); conc(m); m.cyl(0, .3, 0, .35, .8, 8)
    done(m, dist=1, frames=False)
    m = Model('pole'); m.mat('#4e4034', WOOD); m.cyl(0, 5, 0, .2, 11, 7, r2=.14); m.box(0, 9.6, 0, 3, .18, .18); m.box(0, 8.8, 0, 2, .16, .16)
    m.mat('#c8c8c0')
    for x in (-1.3, -.5, .5, 1.3): m.cyl(x, 9.85, 0, .07, .3, 6)
    m.mat('#6a6e70', METAL); m.cyl(.45, 7.6, 0, .35, 1, 10)
    done(m, dist=1, frames=False)
    m = Model('bale'); m.mat('#b09a58', THATCH); m.cyl(0, .9, 0, .95, 1.6, 14, 'x'); done(m, dist=1, frames=False)
    m = Model('scrap', 9); r = m.rng
    for i in range(7):
        m.mat(r.choice(['#5a4034', '#4a4a48', '#6a5040']), RUST); m.push(r.gauss(0, 1), .15 + i * .05, r.gauss(0, 1), ry=r.random() * 3, rx=r.uniform(-.4, .4), rz=r.uniform(-.4, .4))
        if i % 3: m.box(0, 0, 0, r.uniform(.8, 2.2), .06, r.uniform(.5, 1.4))
        else: m.cyl(0, 0, 0, .15, 2.4, 6, 'x')
        m.pop()
    m.mat('#1b1b1c'); m.torus(1.2, .15, .8, .45, .16, 12, 6)
    done(m, dist=1, frames=False)
    m = Model('stones', 3); r = m.rng
    for i in range(6):
        conc(m, r.uniform(.6, 1), (130, 124, 116)); s = r.uniform(.2, .7)
        m.push(r.gauss(0, 1.2), s * .15, r.gauss(0, 1.2), ry=r.random() * 3); m.ball(0, 0, 0, s, 6, (1.3, .7, 1)); m.pop()
    done(m, dist=1, frames=False, angle=30)

for i, sc in enumerate(((1, .8, .85), (1.1, .65, .8), (.9, 1.1, .8))): rock(f'rock{i}', i + 1, sc)
house('house0', '#b8ab90', '#7a4430', 1); house('house1', '#8a5a48', '#4a4e54', 2, 9, 12, 6.5, BRICK, SLATE); house('house2', '#a89878', '#5a5040', 3, 11, 11, 4, MASONRY, SLATE)
for f in (barn, container, tent, hut, silo, stack, barrier, tower, hangar, wreckcar, debris, ruin, spire, shrine, castle, fortress, arcology, ship, pylon, deadtree, crystal, clutter): f()
save_pack(os.path.join(ROOT, 'models/props.bin'), OUT)
