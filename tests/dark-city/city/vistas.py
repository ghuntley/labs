"""Machinery under the floating city, and the table that carries the Strangers' model.
The engine is authored for a disc of radius 250 whose underside lies at y = 0; it hangs toward -y."""
import math, random
from bl import *
import bl

IRON = ('iron', 0x3a4248)
DARK = ('iron', 0x22282c)
BRASS = ('brass', 0x8a6a3c)
STEEL = ('steel', 0x6a747c)
PLATE = ('matte', 0x4a5258)
COLD = ('lamp', 0x60b0ff, '')
HOT = ('lamp', 0xff9040, 'a')


def pol(r, a, y): return (math.sin(a) * r, y, math.cos(a) * r)


def gear(m, r, t, teeth=24, at=(0, 0, 0), **rot):
    """Toothed wheel about local y."""
    teeth = teeth if hi() else max(8, teeth // 2)
    pts = []
    for i in range(teeth):
        for f, k in ((0, .9), (.2, 1), (.5, 1), (.7, .9)):
            a = (i + f) / teeth * 2 * PI; pts.append((math.sin(a) * r * k, math.cos(a) * r * k))
    m.push(T(*at, **rot))
    m.prism(pts, -t / 2, t / 2, 'xz', smooth=0)
    m.cyl((0, -t * .8, 0), r * .3, t * 1.6, 12)
    m.pop()


def ring(m, r0, r1, y0, y1, n=48):
    m.lathe([(r0, y0), (r1, y0), (r1, y1), (r0, y1), (r0, y0)], n, smooth=30)


def drum(m, r, y0, y1, n=32, ribs=0):
    """Cylinder hanging between y0 (low) and y1."""
    b = min(r, y1 - y0) * .08
    m.lathe([(0, y0), (r - b, y0), (r, y0 + b), (r, y1 - b), (r - b, y1), (0, y1)], n, smooth=35)
    for i in range(ribs):
        y = mix(y0, y1, (i + .5) / ribs); ring(m, r * .98, r * 1.06, y - (y1 - y0) * .03, y + (y1 - y0) * .03, n)


def engine(name='engine'):
    m = Model(name); rnd = random.Random(1998)
    D = 150.0  # depth of the cone
    R0 = 120.0
    cone = lambda t: R0 * (1 - t) ** 1.15 + 6

    # ---- underside of the disc: radial girders and rings
    m.mat(*DARK)
    m.lathe([(0, -14), (R0, -12), (200, -6), (244, -2), (244, 0)], 64, smooth=20)
    n = 36 if hi() else 16
    for i in range(n):
        a = i / n * 2 * PI
        m.mat(*(IRON if i % 3 else PLATE))
        m.bar(pol(R0 - 5, a, -14), pol(244, a, -4), 4 if i % 3 else 7, 6 if i % 3 else 9)
    for r in (140, 175, 210, 238):
        y = mix(-12, -2, (r - R0) / 126)
        m.mat(*IRON); ring(m, r - 2.5, r + 2.5, y - 6, y + 1, 64)
    # housings and lamps scattered between the girders
    for i in range(90 if hi() else 30):
        a = rnd.uniform(0, 2 * PI); r = rnd.uniform(128, 232); y = mix(-12, -2, (r - R0) / 126)
        w, h, d = rnd.uniform(6, 16), rnd.uniform(3, 10), rnd.uniform(6, 18)
        m.push(T(*pol(r, a, y), ry=a))
        m.mat(*rnd.choice([IRON, PLATE, DARK, STEEL]))
        if rnd.random() < .4: drum(m, w * .45, -h * 1.3, 1, 12); h *= 1.3
        else: m.box((0, -h / 2, 0), (w, h + 1, d))
        if rnd.random() < .35: m.mat(*COLD); m.box((0, -h - .2, 0), (w * .4, 1, w * .4))
        m.pop()
    # conduits running out to the rim
    for i in range(12 if hi() else 6):
        a = i / (12 if hi() else 6) * 2 * PI + .13
        m.mat(*(BRASS if i % 2 else STEEL))
        m.tube(spline([pol(70, a, -40), pol(110, a, -30), pol(150, a + .05, -16), pol(200, a + .08, -11), pol(240, a + .1, -8)], 4 if hi() else 2), 3.2 if i % 2 else 4.5, 8)

    # ---- the core: stacked stages narrowing downward
    stages = [(0, .16), (.16, .34), (.34, .52), (.52, .70), (.70, .86)]
    for k, (t0, t1) in enumerate(stages):
        y1, y0 = -D * t0 - 8, -D * t1 - 8
        r1, r0 = cone(t0) * .72, cone(t1) * .72
        m.mat(*(PLATE if k % 2 else IRON))
        m.lathe([(0, y0), (r0 * .9, y0), (r0, y0 + 3), (r1, y1 - 4), (r1 * 1.08, y1 - 3), (r1 * 1.08, y1), (0, y1)], 40, smooth=30)
        # glowing seam under each stage
        m.mat(*(HOT if k % 2 else COLD)); ring(m, r0 * .8, r0 * 1.01, y0 + 1, y0 + 2.6, 40)
        # ribs
        m.mat(*DARK); nr = 24 if hi() else 10
        for i in range(nr):
            a = (i + k * .5) / nr * 2 * PI
            m.bar(pol(r0 + 1, a, y0 + 3), pol(r1 + 1, a, y1 - 4), 2.2, 3.5)
        # lit slits
        if hi():
            m.mat(*COLD)
            for i in range(nr):
                if rnd.random() < .5: continue
                a = (i + .5 + k * .5) / nr * 2 * PI
                m.bar(pol(mix(r0, r1, .3) + .3, a, mix(y0, y1, .3)), pol(mix(r0, r1, .7) + .3, a, mix(y0, y1, .7)), 1.2, 1.0)

    # ---- outer cage of struts spiralling down
    ns = 12 if hi() else 8
    for i in range(ns):
        a = i / ns * 2 * PI
        pts = [pol(cone(t) * 1.02, a + t * 1.6, -D * t - 10) for t in lin(0, .95, 10 if hi() else 5)]
        m.mat(*STEEL); m.tube(pts, lambda t: 3.4 - 2.2 * t, 6)
        if hi():
            pts = [pol(cone(t) * .98, a - t * 1.2, -D * t - 10) for t in lin(0, .8, 8)]
            m.mat(*DARK); m.tube(pts, lambda t: 2.2 - 1.2 * t, 5)

    # ---- hanging vessels, stacks and clusters of machinery
    for i in range(46 if hi() else 18):
        t = rnd.uniform(0, .7); a = rnd.uniform(0, 2 * PI); r = cone(t) * rnd.uniform(.75, 1.0)
        y = -D * t - 10; s = (1 - t * .7) * rnd.uniform(7, 15); L = s * rnd.uniform(1.5, 3.5)
        m.push(T(*pol(r, a, y), ry=a))
        kind = rnd.random()
        m.mat(*rnd.choice([IRON, PLATE, STEEL, BRASS, DARK]))
        if kind < .35:  # boiler
            m.lathe([(0, -L), (s * .5, -L + s * .15), (s * .8, -L + s * .6), (s * .8, -s * .3), (s * .5, 0), (0, 0)], 14, smooth=50)
            m.mat(*DARK)
            for f in (.35, .65): ring(m, s * .78, s * .88, -L * f - .8, -L * f + .8, 14)
            m.mat(*HOT); m.ball((0, -L, 0), s * .18, 8)
        elif kind < .6:  # stack with a flared mouth
            m.lathe([(s * .55, -L * 1.4), (s * .35, -L * 1.2), (s * .35, 0), (0, 0)], 12)
            m.mat(*COLD); m.lathe([(0, -L * 1.3), (s * .45, -L * 1.36)], 12)
        elif kind < .8:  # block
            m.box((0, -L / 2, 0), (s * 1.4, L, s)); m.mat(*DARK); m.box((0, -L - s * .3, 0), (s * .8, s * .6, s * .6))
            m.mat(*COLD); m.box((0, -L * .5, s / 2 + .2), (s * .9, s * .15, .5))
        else:  # sphere
            m.cyl((0, -L * .5, 0), s * .2, L * .5, 8); m.ball((0, -L * .5 - s * .6, 0), s * .8, 14)
            m.mat(*BRASS); m.hoop((0, -L * .5 - s * .6, 0), s * .82, s * .08, 16, m=4)
        m.pop()

    # ---- great pipes looping from the core
    for i in range(10 if hi() else 5):
        a = rnd.uniform(0, 2 * PI); t0 = rnd.uniform(0, .3); t1 = t0 + rnd.uniform(.25, .45); da = rnd.uniform(.3, .8)
        pts = [pol(cone(t0) * .7, a, -D * t0 - 10), pol(cone(t0) * 1.15, a + da * .3, -D * (t0 + .08) - 14), pol(cone((t0 + t1) / 2) * 1.25, a + da * .7, -D * (t0 + t1) / 2 - 12), pol(cone(t1) * .7, a + da, -D * t1 - 10)]
        m.mat(*rnd.choice([BRASS, STEEL, IRON])); m.tube(spline(pts, 5 if hi() else 2), rnd.uniform(2, 4.5), 8)

    # ---- spire at the tip
    yb = -D * .86 - 8
    m.mat(*IRON); m.lathe([(0, yb - 50), (1.5, yb - 40), (3, yb - 22), (6, yb - 20), (6, yb - 16), (4, yb - 15), (9, yb), (0, yb)], 16, smooth=30)
    m.mat(*COLD); m.ball((0, yb - 18, 0), 6.6, 12, (1, .25, 1)); m.ball((0, yb - 50, 0), 2.2, 8)

    # ---- turning rings
    for k, (t, rr) in enumerate(((.12, 1.12), (.42, 1.2), (.68, 1.35))):
        y = -D * t - 10; r = cone(t) * rr
        m.part(f'ring{k}', (0, y, 0), kind='spin', axis='y', rate=(.05, -.08, .12)[k])
        m.mat(*BRASS); ring(m, r - 3, r + 3, y - 2.5, y + 2.5, 64)
        m.mat(*IRON); nt = 48 if hi() else 20
        for i in range(nt):
            a = i / nt * 2 * PI; m.push(T(*pol(r + 4, a, y), ry=a)); m.box((0, 0, 0), (r * .07, 4, 4)); m.pop()
        for i in range(6):
            a = i / 6 * 2 * PI; m.bar(pol(cone(t) * .7, a, y), pol(r, a, y), 2.5, 2.5)
            m.mat(*COLD); m.ball(pol(r, a, y - 3), 1.8, 8); m.mat(*IRON)
    # ---- upright wheels on the flanks
    for k in range(4):
        a = k / 4 * 2 * PI + .4; t = .25; r = cone(t) * 1.05; c = pol(r, a, -D * t - 10)
        m.part(f'wheel{k}', c, kind='spin', axis='z', rate=.25 * (1 if k % 2 else -1))
        m.mat(*(BRASS if k % 2 else STEEL)); gear(m, 17, 4, 20, c, rx=PI / 2)
        m.mat(*DARK); m.push(T(*c, rx=PI / 2))
        for i in range(6): m.push(T(0, 0, 0, ry=i * PI / 3)); m.box((0, 0, 8), (2.5, 5, 10)); m.pop()
        m.pop()
    m.part('body')
    m.meta.update(depth=D + 60, radius=R0)
    return m


def table(name='table'):
    """Rim and base of the Strangers' model. The lit face lies at y = 0.12, radius 1.9."""
    m = Model(name)
    M1, M2, M3 = ('iron', 0x2a3034), ('brass', 0x6a5a40), ('steel', 0x4a5258)
    m.mat(*M1)
    m.lathe([(0, 0), (1.96, 0), (2.0, .03), (2.0, .12), (1.97, .16), (1.92, .16), (1.9, .14), (1.9, .08), (0, .08)], 96, smooth=30)
    m.mat(*M2); m.hoop((0, .165, 0), 1.945, .012, 96, m=6); ring(m, 1.995, 2.012, .06, .085, 96)
    n = 72 if hi() else 24
    for i in range(n):
        a = i / n * 2 * PI
        m.push(T(*pol(2.0, a, 0), ry=a))
        m.mat(*M3)
        if i % 6 == 0: m.box((0, .09, .01), (.08, .2, .06), bevel=.01); m.mat('lamp', 0x70d0ff, ''); m.box((0, .1, .042), (.02, .08, .01))
        else: m.box((0, .165, -.055), (.008, .012, .04 if i % 3 else .07))
        m.pop()
    # claw-like brackets
    for i in range(6):
        a = i / 6 * 2 * PI + PI / 6
        m.push(T(*pol(2.0, a, 0), ry=a)); m.mat(*M1)
        m.tube(spline([(0, 0, -.05), (0, .05, .08), (0, .2, .1), (0, .32, .02), (0, .36, -.08)], 4 if hi() else 2), lambda t: .035 - .025 * t, 8)
        m.mat('lamp', 0x70d0ff, ''); m.ball((0, .36, -.09), .018, 8)
        m.pop()
    m.meta.update(radius=1.9, top=.12)
    return m


MODELS = {
    'engine': (engine, dict(ao_dist=25, ground=False, lo=True, rays=12)),
    'table': (table, dict(ao_dist=.15, lo=True)),
}
