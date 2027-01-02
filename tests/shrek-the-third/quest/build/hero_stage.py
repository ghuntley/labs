"""Hero props of the finale theatre with baked textures.
blender -b --python tests/shrek-the-third/quest/build/hero_stage.py -- [clam] [props]"""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hero import reset, S, bake, texel, scan
from qb import *
PI = math.pi; rnd = random.uniform


def door_half(y, W=1.0, H=2.75):
    if y > H: return 0
    sp = 1.5
    if y < sp: return W
    t = (y - sp) / (H - sp); return W * (1 - t ** 1.7) ** .8


# ---------------------------------------------------------------- the clamshell
def clam():
    reset(5)
    N = 7
    OUT, INN, GILT, SEA = S('shell', tag='outer'), S('shell', tag='inner', grime=0, wear=0), S('gold', col='#e8b84a', b=.004, r=[.25, .42]), S('paint', tag='sea', col='#2a5aa0', wear=.3, b=.004)

    def pt(R, depth, sign, u, v, off=0., ribk=1.):
        a = lerp(-1.5, 1.5, u)
        ph = (u * N) % 1; rib = math.sin(ph * PI) ** .8
        env = math.sin(min(1, v) * PI * .5)
        r = R * v * (.8 + .2 * math.cos(a * .9)) * (1 + .07 * rib * v ** 3)
        dome = depth * math.sin(v * PI) ** .7 * (.5 + .5 * math.cos(a * .75))
        y = sign * (dome + (rib - .4) * .42 * env * ribk + .12 * v ** 4) + off
        return (math.sin(a) * r * 1.12, y, math.cos(a) * r * .95 + .05)

    def shell(m, R, depth, sign):
        texel(m.grid(N * 10, 16, lambda u, v: pt(R, depth, sign, u, v), OUT, out=(0, -sign * 6, 1.2)), .7)
        texel(m.grid(N * 8, 16, lambda u, v: pt(R, depth, sign, u, v * .99, -sign * .08, .6), INN, out=(0, -sign * 6, 1.2, -1)), 1.4)
        m.tube([pt(R, depth, sign, i / 140, 1, -sign * .04, .8) for i in range(141)], .15, GILT, seg=10, n=180)
        for s in (-1, 1): m.extrude([(0, 0), (s * 1.0, .1), (s * .8, .7), (0, .8)], .14, 0, 0, 0, S('shell'), rx=PI / 2, bev=.03)

    m = Model('clambase', sharp=70)
    with m.at(0, 1.3, -1.6): shell(m, 3.4, .95, -1)
    m.lathe([(0, 1.0), (1.75, 1.0), (1.88, 1.06), (1.75, 1.12), (0, 1.13)], 0, 0, .25, S('velvet', col='#6a68b8', tile=1.5), seg=32, s=(1.15, 1, .8))
    def sea(u, v):
        a = u * TAU; w = math.sin(a * 12 + v * 9); r = lerp(2.6, 1.5, smooth(v)) + .16 * w * (1 - v * .5) + .25 * math.sin(v * PI)
        return (math.sin(a) * r * 1.1, v * .95, math.cos(a) * r * .85 + .1)
    m.grid(120, 10, sea, SEA, out=(0, .4, .1))
    for i in range(12):
        a = (i + .25) / 12 * TAU
        with m.at(math.sin(a) * 2.6, 0, math.cos(a) * 2.05 + .1, ry=a):
            top = [(-.75, .05), (-.55, .45), (-.25, .8), (.1, .98), (.42, .92), (.55, .72), (.42, .58), (.28, .68)]
            crest = [(-.75, 0), (.75, 0), (.5, .2), (.25, .4), (.28, .62)] + [tuple(p)[:2] for p in spline([(x, y, 0) for x, y in top[::-1][1:]], 14)]
            m.extrude(crest, .1, mat=S('paint', col='#2e62a8', wear=.4), bev=.02)
            m.tube([(x, y, .06) for x, y in top], .045, GILT, seg=6)
    m = Model('clamlid', ground=False, sharp=70)  # hinge at origin
    shell(m, 3.4, 1.5, 1)
    PEARL = S('plain', col='#fbf4ff', r=[.12, .2], glow=.5, grime=0)
    for i in range(46):
        u, v = rnd(.1, .9), rnd(.3, .92); p = pt(3.4, 1.5, 1, u, v, -.1, .6)
        m.ball(rnd(.035, .09), *p, PEARL, seg=8, rings=6)
    bake('clam', size=2048, out=1536, ao=1.2, bevel=.03, scale=3., deco='deco_stage.clam', lod=.4)


# ---------------------------------------------------------------- machinery, door and crown
def capstan():
    m = Model('capstan'); OAK, IRON = S('oak', col='#7a5636'), S('iron')
    m.lathe([(0, 0), (.78, 0), (.78, .1), (.7, .16), (.5, .2), (.4, .4), (.36, .65), (.42, .95), (.56, 1.02), (.58, 1.06), (.58, 1.26), (.5, 1.32), (0, 1.34)], mat=OAK, seg=24, wob=lambda a, h, i: .05 * math.cos(a * 8) if 3 <= i <= 6 else 0)
    for y, r in ((.1, .79), (1.08, .59), (1.22, .59)): m.torus(r, .025, 0, y, 0, IRON, seg=28, tube=5, s=(1, 1.6, 1))
    m.cyl(.12, .06, 0, 1.33, 0, S('brass'), seg=12)
    pts = [(math.sin(i * .5) * .43, .36 + i * .0085, math.cos(i * .5) * .43) for i in range(64)]
    m.tube(pts, .05, S('rope', b=.01), seg=6, n=130)
    m.tube([pts[-1], (pts[-1][0] * 1.6, .95, pts[-1][2] * 1.6 - .3), (.2, .3, -1.2), (.5, .05, -1.5), (1.1, .05, -1.3)], .05, S('rope', b=.01), seg=6, n=30)
    for i in range(6):
        a = i / 6 * TAU
        with m.at(0, 1.15, 0, ry=a):
            m.box(.16, .16, .1, 0, -.08, .58, IRON, bev=.015)
            m.lathe([(0, .5), (.055, .5), (.06, .9), (.045, 1.5), (.055, 1.58), (0, 1.62)], mat=S('fine', col='#8a6440'), seg=10, rx=PI / 2)
    for i in range(8):
        a = (i + .5) / 8 * TAU; m.box(.12, .1, .3, math.sin(a) * .85, 0, math.cos(a) * .85, OAK, ry=a, bev=.02)


def bellows():
    m = Model('bellows'); OAK, LEA, IRON = S('oak', col='#6e4c30'), S('leather', col='#6a3a26', b=.004), S('iron')
    for s in (-1, 1):
        for z in (-.55, .55): m.box(.12, .8, .12, s * .45, 0, z, OAK, bev=.02)
        m.box(.1, .1, 1.5, s * .45, .7, 0, OAK, bev=.02); m.beam((s * .45, .15, -.55), (s * .45, .7, .55), .06, .08, OAK)
    for z in (-.55, .55): m.box(1.0, .1, .1, 0, .2, z, OAK)
    # teardrop outline, nozzle toward +Z
    def out(k=1., n=28):
        o = []
        for i in range(n):
            a = i / n * TAU; x, z = math.sin(a), math.cos(a)
            w = .62 * (1 - .78 * smooth(max(0, z) * 1.05)); o.append((x * w * k, (z * .95 - .1) * (1 if k == 1 else .5 + k * .5)))
        return o
    def slab(y, th, k, mat):
        o = out(k); return m.loft([[(x, y, z) for x, z in o], [(x, y + th, z) for x, z in o]], mat)
    slab(.8, .07, 1., OAK)
    rings = []
    for i in range(13):
        t = i / 12; k = .9 if i % 2 else .97
        rings.append([(x, .87 + t * (.55 - .4 * smooth((z + .3) / 1.1)), z) for x, z in out(k)])
    m.loft(rings, LEA, cap=False, out=(0, 1.1, -.2))
    top = m.loft([[(x, .87 + (.55 - .4 * smooth((z + .3) / 1.1)) + d, z) for x, z in out()] for d in (0, .07)], OAK)
    for x, z in out(.99)[::2]: m.ball(.022, x, .9, z, S('brass'), seg=6, rings=4)
    m.lathe([(.14, 0), (.15, .08), (.11, .12), (.06, .7), (.07, .74), (.05, .76), (0, .76)], 0, .98, .78, S('brass'), seg=14, rx=PI / 2)
    m.rod((0, 1.46, -.8), (0, 1.62, -1.6), .045, .035, OAK); m.rod((-.3, 1.62, -1.6), (.3, 1.62, -1.6), .035, mat=OAK)
    m.cyl(.16, .03, 0, 1.47, -.45, IRON, seg=14)


def winch():
    m = Model('winch'); OAK, IRON = S('oak'), S('iron')
    for s in (-1, 1):
        m.box(.16, .12, .95, s * .6, 0, 0, OAK, bev=.02); m.box(.14, 1.05, .18, s * .6, 0, 0, OAK, bev=.02)
        for z in (-1, 1): m.beam((s * .6, .1, z * .4), (s * .6, .7, z * .06), .08, .1, OAK)
        m.box(.17, .2, .22, s * .6, .8, 0, IRON, bev=.01)
    m.box(1.3, .1, .14, 0, .15, 0, OAK)
    with m.at(0, .9, 0, rz=PI / 2):
        m.cyl(.17, 1.0, 0, -.5, 0, S('fine'), seg=16)
        for y in (-.48, .44): m.cyl(.3, .04, 0, y, 0, IRON, seg=20)
        m.tube([(math.sin(i * .6) * .2, -.4 + i * .006, math.cos(i * .6) * .2) for i in range(130)], .03, S('rope'), seg=5, n=200)
        m.cyl(.035, 1.7, 0, -.85, 0, IRON, seg=8)
        for i in range(12):
            a = i / 12 * TAU; m.box(.05, .04, .08, math.sin(a) * .22, .7, math.cos(a) * .22, IRON, ry=a, bev=.005)
        m.cyl(.2, .04, 0, .7, 0, IRON, seg=16)
    m.beam((.82, .9, 0), (.82, .6, .25), .04, .06, IRON); m.rod((.82, .6, .25), (1.1, .6, .25), .03, mat=S('fine'))


def door():
    m = Model('swampdoor', ground=False); IRON = S('iron', rust=.5)
    n = 8
    def top(x):
        y = 2.75
        while y > 0 and door_half(y) < abs(x): y -= .01
        return y
    for i in range(n):
        x0, x1 = -1 + 2 * i / n + .008, -1 + 2 * (i + 1) / n - .008
        xs = [lerp(x0, x1, j / 4) for j in range(5)]
        m.extrude([(x0, 0), (x1, 0)] + [(x, top(x)) for x in xs[::-1]], .1, 0, 0, rnd(-.012, .012), S('oak', col='#8a6446', tile=1.4, b=.01, dirt=.5), bev=.018)
    for y in (.55, 1.6):
        m.box(1.9, .18, .05, 0, y, .07, S('oak', col='#6a4a32'), bev=.015)
        m.extrude([(-.98, -.05), (.1, -.03), (.25, -.08), (.4, 0), (.25, .08), (.1, .03), (-.98, .05)], .025, 0, y + .09, .105, IRON, bev=.006)
        for j in range(6): m.ball(.024, -.9 + j * .2, y + .09, .12, IRON, seg=6, rings=4, s=(1, 1, .6))
    m.beam((-.8, .75, .07), (.8, 1.6, .07), .14, .04, S('oak', col='#6a4a32'))
    m.torus(.12, .022, .62, 1.15, .12, IRON, seg=16, tube=6, rx=PI / 2)
    m.cyl(.08, .03, .62, 1.27, .05, IRON, seg=12, rx=PI / 2)


def crown():
    m = Model('bigcrown', ground=False, texel=6.); G = S('gold', b=.0004, tile=.15, r=[.2, .36])
    m.lathe([(.125, 0), (.135, .005), (.138, .02), (.134, .03), (.14, .06), (.148, .07), (.142, .078), (.128, .075), (.12, .005), (.125, 0)], mat=G, seg=40)
    m.torus(.137, .006, 0, .012, 0, G, seg=40, tube=6); m.torus(.146, .006, 0, .07, 0, G, seg=40, tube=6)
    n = 10
    for i in range(n):
        a = i / n * TAU; tall = .17 if i % 2 == 0 else .11
        with m.at(math.sin(a) * .142, .07, math.cos(a) * .142, ry=a):
            with m.at(rx=.18):
                m.extrude([(-.04, 0), (.04, 0), (.018, .04), (.008, tall * .7), (0, tall), (-.008, tall * .7), (-.018, .04)], .012, mat=G, bev=.004)
                m.ball(.011, 0, tall * .55, 0, G, seg=10, rings=6)
                for s in (-1, 1): m.tube([(s * .03, .005, 0), (s * .045, .03, 0), (s * .035, .05, 0)], .005, G, seg=6, n=8)
            m.ball(.016, 0, -.03, .002, S('plain', col=['#a01028', '#1840b0', '#10804a'][i % 3], r=[.08, .12], grime=0, wear=0, glow=.15), s=(1, 1.2, .6), seg=12, rings=8)
            m.torus(.018, .004, 0, -.03, 0, G, seg=14, tube=5, rx=PI / 2, s=(1, 1, 1.2))
        b = a + TAU / n / 2; m.ball(.007, math.sin(b) * .14, .04, math.cos(b) * .14, G, seg=8, rings=6)


def anchor():
    m = Model('anchor', texel=3.); I = S('iron', col='#5a5a60', rust=.15, tile=.4)
    m.lathe([(0, 0), (.2, 0), (.2, .02), (.18, .04), (0, .045)], mat=I, seg=20)
    for i in range(6): m.ball(.022, math.sin(i * 1.047) * .14, .04, math.cos(i * 1.047) * .14, I, seg=8, rings=5)
    m.torus(.08, .02, 0, .1, 0, I, seg=16, tube=8, rx=PI / 2)


def props():
    reset(8); capstan(); bellows(); winch(); door(); crown(); anchor()
    bake('stageprops', size=2048, out=1536, ao=.5, bevel=.012, scale=.8, lod=.4)


if __name__ == '__main__':
    want = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else ['clam', 'props']
    for w in want: globals()[w]()
