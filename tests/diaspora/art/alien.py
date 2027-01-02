# Crystals, alien life and the sculpture at the end of the trail.
from reg import *

JEWELS = ['#ff3050', '#30e080', '#4080ff', '#ffb030', '#c050ff', '#30e0e0']


@model(.5)
def gems(m):
    r = random.Random(1)
    m.rock(BASALT, 0, 0, 0, 1.2, (1.3, 1.1, .5), 3, 2)
    for i in range(11):
        d = (rv(r, .8) + V((0, 0, 1.1))).normalized(); L = r.uniform(.8, 2.6)
        shard(m, gem(r.choice(JEWELS)), d * .3, d * L, L * .16)


@model(.5)
def gems2(m):
    r = random.Random(2)
    for i in range(7):
        d = (rv(r, .5) + V((0, 0, 1.2))).normalized(); L = r.uniform(1.5, 4)
        shard(m, gem('#ffffff'), rv(r, .4), d * L, L * .13)


@model(0, False)
def octa(m):
    m.tube(gem('#ffffff'), [(0, 0, -1.4), (0, 0, 0), (0, 0, 1.4)], [.001, 1, .001], 4, smooth=False)


@model(.6, False)
def chandelier(m):
    """An inverted pyramid sprouting luminous outgrowths."""
    r = random.Random(8)
    m.cyl(crystal('#a0e0ff'), 0, 0, -14, .01, 14, 9, 4, rz=45)
    m.cyl(crystal('#60e0a0'), 0, 0, 0, 9, 3, 5, 4, rz=45)
    for i in range(4):
        a = i / 4 * TAU + TAU / 8
        m.rod(pulse('#80ffe0'), (0, 0, -14), pol(9, a), .1, n=4); m.rod(GOLD, pol(9, a), pol(9, a + TAU / 4), .15, n=4)
    def branch(p, d, L, depth):
        pts = curve([p, p + d * L * .5 - V((0, 0, L * .3)), p + d * L + V((0, 0, L * .15))], 4)
        m.tube(GOLD, pts, taper(9, .12 * (depth + 1), .04), 5)
        m.ball(glow(r.choice(['#ffe0a0', '#a0ffe0', '#c0c0ff'])), *pts[-1], .25 + depth * .1, sub=1)
        shard(m, gem('#c0f0ff'), pts[4], pts[4] - V((0, 0, L * .4)), .15 * (depth + 1), 4, .6)
        if depth:
            for s in (-1, 1): branch(pts[5], (Matrix.Rotation(s * .8, 3, 'Z') @ d), L * .55, depth - 1)
    for i in range(8):
        a = i / 8 * TAU; z = -3 - (i % 2) * 4
        branch(pol(9 * (1 + z / 14) * .8, a, z), pol(1, a), 4, 2)
    shard(m, gem('#ffffff'), (0, 0, -13), (0, 0, -19), .8, 6, .7)


@model(.3, False)
def origami(m):
    r = random.Random(3)
    for i in range(9):
        a = i * 2.4; c = rv(r, 1.5)
        with m.at(*c, rz=r.uniform(0, 360), rx=r.uniform(-60, 60)):
            mat = crystal(r.choice(['#e0f0ff', '#40d090', '#80c0ff']))
            for s in (-1, 1): m.sheet(mat, lambda u, v: (s * u * 1.6 * math.sin(v * 3.14 + .01), (v - .5) * 3, u * .8 * math.sin(v * 3.14)), 1, 4, smooth=False)


@model(1)
def cmesa(m):
    """A stratified mesa veined with impossible minerals."""
    r = random.Random(6); z = -2; R = 10
    for i in range(9):
        h = r.uniform(2, 5); R2 = R * r.uniform(.8, 1.15) if i < 7 else R * .8
        c = mixc('#2a8a70', '#3050b0', i / 8)
        m.lathe(crystal(c), [(0, z), (R, z), (R2 * 1.05, z + h * .7), (R2, z + h), (0, z + h)], n=9, smooth=False, jit=.3, seed=i % 3, rz=i * 7)
        m.lathe(gem('#80ffd0' if i % 2 else '#80a0ff'), [(R2 * .98, z + h - .1), (R2 * 1.02, z + h), (R2 * .9, z + h + .25)], n=9, smooth=False, jit=.3, seed=i % 3, rz=i * 7)
        z += h; R = R2


@model(.8)
def snowdrift(m):
    m.ball(M('crystal', '#2848c0'), 0, 0, -.3, 4, (1.4, 1, .25), 3, jit=.2, seed=2)
    r = random.Random(2)
    for i in range(30):
        p = pol(r.uniform(0, 3.5), r.uniform(0, 6.3), .4); shard(m, gem('#4060ff'), p - V((0, 0, .5)), p + rv(r, .3) + V((0, 0, .5)), .08, 4)


# ------------------------------------------------------------------ inside the carpet
def coral_branch(m, r, p, d, L, R, depth, c0, c1, t=0):
    pts = [V(p)]; d = V(d).normalized()
    for i in range(4): d = (d + rv(r, .3)).normalized(); pts.append(pts[-1] + d * L / 4)
    m.tube(M('flesh', mixc(c0, c1, t)), pts, taper(5, R, R * .7), 7, cap=False)
    if depth == 0: m.ball(glow(c1), *pts[-1], R * .9, sub=1); return
    for k in range(3 if depth > 1 else 2):
        coral_branch(m, r, pts[-1], d + rv(r, .9), L * .75, R * .7, depth - 1, c0, c1, t + .3)


@model(.4, False)
def coral(m):
    r = random.Random(11)
    m.ball(M('flesh', '#c03080'), 0, 0, 0, .6, sub=2, jit=.2)
    for i in range(5): coral_branch(m, r, (0, 0, 0), rv(r), 1.8, .22, 2, '#e04080', '#ffc040')


@model(.4, False)
def coral2(m):
    r = random.Random(12)
    for i in range(5): coral_branch(m, r, (0, 0, 0), rv(r), 1.8, .2, 2, '#2060e0', '#40ffc0')


@model(0, False)
def jelly(m):
    def f(u, v):
        a = u * TAU; th = v * 1.9; k = 1 + .08 * math.sin(a * 12) * v
        return (math.sin(th) * math.cos(a) * 1.5 * k, math.sin(th) * math.sin(a) * 1.5 * k, math.cos(th) * 1.1)
    m.sheet(holo('#ff80e0'), f, 36, 10, two=False)
    m.sheet(M('flesh', '#a040c0'), lambda u, v: tuple(c * .6 for c in f(u, v)), 24, 6)
    for i in range(12):
        a = i / 12 * TAU; m.tube(pulse('#ff90f0'), [V(f(i / 12, k / 8)) * 1.01 for k in range(9)], .025, 4)
    r = random.Random(1)
    for i in range(14):
        a = i / 14 * TAU; R = 1.3 if i % 2 else .5; L = r.uniform(3, 6); ph = r.uniform(0, 6)
        m.tube(M('flesh', '#e080ff') if i % 2 else pulse('#80c0ff'), [pol(R * (1 - k / 20), a + .3 * math.sin(k * .6 + ph), -.3 - L * k / 12) for k in range(13)], taper(13, .06 if i % 2 else .1, .01), 5)


@model(.4, False)
def squid(m):
    """A thinking squid of the carpet. Mantle up, arms down."""
    B = M('flesh', '#d06040'); S = M('flesh', '#f0a060')
    m.lathe(B, [(0, 4.2), (.3, 3.8), (.7, 3), (.95, 2), (1, 1.2), (.85, .7), (.6, .5), (.7, .2), (.6, -.2), (0, -.4)], n=24)
    for s in (-1, 1):
        m.sheet(S, lambda u, v: (s * (.2 + u * 1.3 * math.sin(v * 3.14)), .15 * math.sin(v * 9) * u, 2.4 + v * 1.8), 4, 10)
        m.ball(gloss('#f0e0a0'), s * .62, -.2, .15, .24, sub=2); m.ball(EBONY, s * .8, -.28, .15, .13, (1, 1.3, .6), 2)
    r = random.Random(4)
    for i in range(60):
        z = r.uniform(.8, 3.6); R = 1 - max(0, z - 1.5) * .36; a = r.uniform(0, TAU)
        m.ball(pulse(r.choice(['#40e0ff', '#ffe060', '#ff60c0'])), *pol(R * .97, a, z), .06, sub=1)
    for i in range(10):
        a = i / 10 * TAU; L = 5 if i in (2, 7) else 3.2; ph = r.uniform(0, 6)
        pts = [pol(.4 + k * .09 + .3 * math.sin(k * .5 + ph) * k / 12, a + .25 * math.sin(k * .4 + ph), -.2 - L * k / 14) for k in range(15)]
        m.tube(B if i % 2 else S, pts, taper(15, .17 if L < 4 else .09, .02), 7)
        if L > 4: m.ball(S, *pts[-1], .15, (1, 1, 2.5), 2)


@model(.3, False)
def helixworm(m):
    pts = [V((math.cos(k * .35) * .8, math.sin(k * .35) * .8, k * .08 - 3)) for k in range(75)]
    m.tube(M('flesh', '#40c080'), pts, [.05 + .25 * math.sin(k / 74 * 3.14) * (1 + .2 * math.sin(k * 1.5)) for k in range(75)], 8)
    for k in range(5, 70, 5): m.ball(glow('#c0ff60'), *pts[k], .3 * math.sin(k / 74 * 3.14) + .03, (1, 1, .4), 1)


@model(.3, False)
def bloom(m):
    for ring_i, (n, L, c) in enumerate(((10, 2.2, '#ff6090'), (8, 1.6, '#ffa060'), (6, 1, '#ffe080'))):
        for i in range(n):
            a = i / n * TAU + ring_i * .3; d = pol(1, a); s = pol(1, a + 1.5708)
            m.sheet(M('flesh', c), lambda u, v: d * (.2 + v * L) + s * (u - .5) * L * .6 * math.sin(v * 3.14 + .02) + V((0, 0, v * v * L * (.3 + ring_i * .4) - abs(u - .5) * .3)), 4, 6)
    m.ball(glow('#fff0a0'), 0, 0, .3, .35)


@model(.3, False)
def knot(m):
    pts = []
    for k in range(121):
        t = k / 120 * TAU; R = 1.2 + .5 * math.cos(3 * t)
        pts.append(V((R * math.cos(2 * t), R * math.sin(2 * t), .6 * math.sin(3 * t))))
    m.tube(CHROME, pts, .18, 8, cap=False)
    for k in range(0, 120, 6): m.spike(gem('#ff4060'), pts[k], pts[k] * 1.45, .1, 5, bend=(0, 0, .2))


# ------------------------------------------------------------------ Swift
@model(.4)
def weed(m):
    for j, (c, ph) in enumerate((('#e0b030', 0), ('#30c0b0', 3.14))):
        f = lambda t: V((math.cos(t * 14 + ph) * (.5 + .3 * math.sin(t * 3)), math.sin(t * 14 + ph) * (.5 + .3 * math.sin(t * 3)), t * 7))
        m.sheet(M('flesh', c), lambda u, v: f(v) + V((0, 0, (u - .5) * .9 * math.sin(min(1, v * 1.05) * 3.1 + .03))) * + (f(v) - V((0, 0, v * 7))) * (u - .5) * .8, 3, 80)
        m.tube(M('flesh', c), [f(k / 60) for k in range(61)], .06, 5)


@model(.5, False)
def spider(m):
    """Twelve legs, red and yellow."""
    R, Y = M('flesh', '#d02020'), M('flesh', '#f0c020')
    m.ball(R, 0, 0, .6, .4, (1, 1.2, .7), 3); m.ball(Y, 0, .75, .7, .5, (1, 1.2, .8), 3)
    for i in range(3): m.torus(R, 0, .5 + i * .25, .7, .42 - abs(i - 1) * .05, .05, 20, 5, rx=90)
    for i in range(12):
        s = 1 if i < 6 else -1; a = (-1.1 + (i % 6) * .44); d = V((s * math.cos(a), math.sin(a), 0))
        p0 = d * .3 + V((0, 0, .6)); p1 = d * 1.0 + V((0, 0, 1.2)); p2 = d * 1.5 + V((0, 0, .6)); p3 = d * 1.7
        m.tube(R, [p0, p1], [.06, .05], 6); m.tube(Y, [p1, p2], [.05, .04], 6); m.tube(R, [p2, p3], [.04, .01], 6); m.ball(Y, *p1, .07, sub=1)
    for s in (-1, 1): m.ball(glow('#ffff80'), s * .12, -.45, .7, .06, sub=1)


@model(0, False)
def eel(m):
    pts = [V((math.sin(k * .3) * .5 * (k / 30 + .2), -3 + k * .2, 0)) for k in range(31)]
    m.tube(M('flesh', '#30e040'), pts, [.12 + .13 * math.sin(min(1, k / 8) * 1.57) - .24 * (k / 30) ** 2 for k in range(31)], 8, flat=1.3)
    m.tube(glow('#a0ff60'), [p + V((0, 0, .25 - .2 * (k / 30) ** 2)) for k, p in enumerate(pts)], .03, 4)


# ------------------------------------------------------------------ Poincaré
def janus_tree(m, front, back, seed, H=12, n=22, up=.3):
    r = random.Random(seed); T = M('basalt', '#c0a090')
    trunk = curve([(0, 0, -.5), (.3, .2, H * .3), (-.2, .8, H * .65), (0, 1.6, H)], 5)
    m.tube(T, trunk, taper(len(trunk), .9, .15), 9, jit=.15)
    for i in range(5): m.tube(T, [pol(2.2, i * 1.26, -.3), pol(1, i * 1.26, .6), V((0, 0, 2))], [.15, .3, .4], 5)
    for i in range(n):
        t = .3 + .7 * i / n; p = trunk[int(t * (len(trunk) - 1))]
        a = (i * 2.4) % TAU; d = pol(1, a)
        inland = d.y * .5 + .5  # +Y is inland; the sea lies toward -Y
        if inland > .6 and r.random() < .4: continue
        L = (2.2 + 2.5 * inland) * (1.1 - t * .5) * r.uniform(.8, 1.2); lift = up + inland * 1.2
        s = V((-d.y, d.x, 0)); e = (d + V((0, 0, lift))).normalized(); nrm = s.cross(e).normalized()
        if nrm.y > 0: nrm = -nrm
        base = p + d * .6 + V((0, 0, .3)); m.rod(T, p, base, .1, .06, 5)
        f = lambda u, v: base + e * v * L + s * (u - .5) * L * .55 * max(.01, math.sin(v * 3.1 + .02)) ** .7 - nrm * (abs(u - .5) ** 2) * L * .4
        w = (f(1, .5) - f(0, .5)).cross(f(.5, 1) - f(.5, 0)).dot(nrm) > 0
        m.sheet(M('frond', front), (lambda u, v: f(u, v) + nrm * .02) if w else (lambda u, v: f(1 - u, v) + nrm * .02), 2, 6, two=False)
        m.sheet(M('frond', back), (lambda u, v: f(1 - u, v) - nrm * .02) if w else (lambda u, v: f(u, v) - nrm * .02), 2, 6, two=False)


@model(.5)
def janus1(m): janus_tree(m, '#ffd820', '#a030e0', 1, 11, 30, .2)
@model(.5)
def janus2(m): janus_tree(m, '#a040e0', '#20b0a0', 2, 13, 24, .5)
@model(.5)
def janus3(m): janus_tree(m, '#20a090', '#808890', 3, 15, 18, .8)
@model(.5)
def janus4(m): janus_tree(m, '#909498', '#b0b0b0', 4, 16, 14, 1.2)


@model(1)
def burrow(m):
    """A Hermit's home, half shell and half dug, with its feeding trench."""
    S = M('shell', '#c8a888')
    pts, rad = [], []
    for k in range(60):
        t = k / 59; a = t * 11; R = .2 + 1.6 * t ** 1.5
        pts.append(V((math.cos(a) * R, 2.5 - t * 3.5, 1.2 + math.sin(a) * R * .8 + (1 - t)))); rad.append(.1 + 1.5 * t ** 1.6)
    m.tube(S, pts, [x * (1 + .06 * math.sin(k * 1.3)) for k, x in enumerate(rad)], 16, cap=False)
    m.ball(M('crag', '#806860'), 0, 2, 0, 3.6, (1.1, 1, .7), 3, jit=.25, seed=4)
    end = pts[-1]; d = (pts[-1] - pts[-4]).normalized()
    m.ball(BLACK, *(end - d * .3), 1.35, sub=2)
    m.ball(M('flesh', '#d8b0a0'), *(end + d * .2), 1.0, (1, 1, .9), 3, jit=.1)
    for i in range(9):
        a = (i - 4) * .28; e = (d + V((math.sin(a), 0, .6 + .3 * math.cos(i)))).normalized()
        m.tube(M('flesh', '#f0d0b0'), [end + d * .8, end + d * .8 + e * .9, end + d * .8 + e * 1.6 + V((0, 0, .3))], [.07, .05, .04], 5)
        m.ball(glow('#ffc080'), *(end + d * .8 + e * 1.6 + V((0, 0, .3))), .09, sub=1)
    for s in (-1, 1): m.tube(gloss('#504040'), [end + V((s * .8, 0, -end.z + .1)), end + V((s * 1.4, -4, -end.z + .1)), end + V((s * 2.6, -9, -end.z))], [.3, .25, .1], 6, flat=.5)


@model(.3, False)
def glider(m):
    B = M('flesh', '#a04030')
    m.tube(B, [(0, -1.5, 0), (0, -1, .05), (0, 0, 0), (0, 1.2, 0), (0, 2.6, .1)], [.08, .3, .35, .18, .02], 10)
    for s in (-1, 1):
        for j, (y, L) in enumerate(((-.6, 3.4), (.3, 2.6))):
            m.sheet(M('frond', '#e08040' if j == 0 else '#c05030'), lambda u, v: (s * (.2 + u * L), y + (v - .3) * 1.1 * (1 - u * .8) + u * .8, math.sin(u * 2.5) * .4), 6, 3)
        for y in (-.2, .7): m.tube(B, [(s * .2, y, -.2), (s * .5, y + .3, -.7), (s * .4, y + .8, -.9)], [.07, .05, .02], 5)
        m.ball(glow('#ffe080'), s * .15, -1.3, .1, .06, sub=1)


@model(1)
def crust(m):
    r = random.Random(21)
    for i in range(9):
        d = (rv(r, .7) + V((0, 0, 1))).normalized(); L = r.uniform(2, 7)
        shard(m, crystal(r.choice(['#402830', '#603040', '#303040'])), rv(r, 1.5) - V((0, 0, 1)), d * L, L * .18, 5)


# ------------------------------------------------------------------ the Transmuters
@model(.5, False)
def artifact(m):
    """The quartz artifact, a quarter of a thousand kilometres of silent memory."""
    r = random.Random(240)
    Q = crystal('#d8e4f0')
    m.tube(Q, [(0, 0, -30), (0, 0, -18), (0, 0, 18), (0, 0, 30)], [.01, 11, 11, .01], 6, smooth=False)
    for i in range(9):
        a = i * 2.4; z = r.uniform(-14, 14); d = (pol(1, a) + V((0, 0, r.uniform(-.8, .8)))).normalized(); p = pol(7, a, z)
        m.tube(Q, [p, p + d * 8, p + d * 13], [3.5, 3.2, .01], 6, smooth=False)
    m.tube(gem('#6080c0'), [(0, 0, -20), (0, 0, -12), (0, 0, 12), (0, 0, 20)], [.01, 5, 5, .01], 6, smooth=False)


@model(.3, False)
def artifact2(m):
    m.tube(crystal('#e0e8ff'), [(0, 0, -3), (0, 0, -1.8), (0, 0, 1.8), (0, 0, 3)], [.01, 1, 1, .01], 6, smooth=False)


@model(.6, False)
def transmuter(m):
    """Four legs, four arms, one raised high. No fingers."""
    Q = crystal('#d0e0ff'); G = gem('#90b0ff')
    m.loft(Q, [(4.2, .5, .4, 0), (4.8, 1.1, .8, 0), (5.8, .8, .6, 0), (7, 1.2, .8, 0), (8.2, 1.5, .9, 0), (8.9, 1.0, .7, 0), (9.3, .4, .4, 0)], 8, smooth=False, axis='z')
    m.tube(Q, [(0, 0, 9.2), (0, -.05, 9.8), (0, -.1, 10.6), (0, 0, 11.4), (0, .1, 11.9)], [.35, .7, .75, .5, .01], 8, smooth=False)
    m.tube(G, [(0, -.75, 10.3), (0, -.82, 10.7), (0, -.7, 11.1)], [.01, .18, .01], 4, smooth=False)
    m.tube(G, [(0, -.7, 6.5), (0, -.95, 7.5), (0, -.8, 8.4)], [.01, .3, .01], 4, smooth=False)
    def limb(pts, r0):
        c = curve(pts, 4); m.tube(Q, c, taper(len(c), r0, .04, 1.3), 6, smooth=False)
        m.ball(G, *pts[1], r0 * .7, sub=1, smooth=False)
    for i in range(4):
        a = i / 4 * TAU + TAU / 8
        limb([pol(.7, a, 4.8), pol(2.2, a, 2.8), pol(2.6, a, 0)], .5)
    limb([V((1.2, 0, 8.4)), V((2.2, -.2, 10.6)), V((2.0, -.3, 13.8))], .42)
    limb([V((-1.2, 0, 8.4)), V((-3, -.3, 8.2)), V((-4.4, -.8, 9.4))], .42)
    limb([V((1.0, .1, 7.2)), V((2.6, .4, 6.2)), V((3.6, -.4, 5.2))], .38)
    limb([V((-1.0, .1, 7.2)), V((-2.4, .5, 6.0)), V((-2.6, -.6, 4.6))], .38)


# ------------------------------------------------------------------ small wonders
@model(0, False)
def lotus(m):
    for j, (n, L, lift) in enumerate(((9, .16, .3), (7, .13, .8), (5, .1, 1.4))):
        for i in range(n):
            a = i / n * TAU + j * .4; d = pol(1, a); s = pol(1, a + 1.5708); e = (d + V((0, 0, lift))).normalized()
            m.sheet(glow('#b8b8c8') if j < 2 else glow('#ffffff'), lambda u, v: e * v * L + s * (u - .5) * L * .5 * math.sin(v * 3.14 + .02) + V((0, 0, (u - .5) ** 2 * .04)), 2, 4)
    m.ball(glow('#ffe080'), 0, 0, .03, .03, sub=1)


@model(0, False)
def wormseg(m):
    """One segment of Hermann's Escher worm, with a pair of legs."""
    m.ball(M('flesh', '#e0c8b0'), 0, 0, .55, .28, (1, .8, .85), 3)
    m.torus(M('flesh', '#b89880'), 0, .18, .55, .2, .04, 16, 5, rx=90)


@model(0, False)
def wormleg(m):
    F = M('flesh', '#d8b098')
    m.tube(F, [(0, 0, 0), (.25, 0, .05), (.32, -.03, -.25), (.32, 0, -.5)], [.07, .06, .05, .04], 7)
    m.ball(F, .32, -.06, -.52, .06, (1, 1.8, .6), 2)


@model(0, False)
def wormhead(m):
    F = M('flesh', '#e0c8b0')
    m.ball(F, 0, 0, 0, .32, (1, 1.05, 1), 3)
    for s in (-1, 1):
        m.ball(gloss('#ffffff'), s * .13, -.25, .08, .09, sub=2); m.ball(EBONY, s * .14, -.33, .08, .045, sub=2)
        m.tube(F, [(s * .1, -.1, .28), (s * .2, -.2, .5), (s * .3, -.3, .55)], [.03, .02, .015], 5); m.ball(glow('#ffc080'), s * .3, -.3, .55, .04, sub=1)
    m.ball(M('flesh', '#d0a890'), 0, -.33, -.03, .06, sub=2)
    m.tube(plain('#602020'), [(-.12, -.28, -.13), (0, -.31, -.17), (.12, -.28, -.13)], .02, 5)


@model(0, False)
def marker(m):
    """A waymark left on the Transmuters' trail."""
    m.tube(gem('#ffd890'), [(0, 0, -1.6), (0, 0, 0), (0, 0, 1.6)], [.01, .6, .01], 4, smooth=False)
    m.torus(glow('#ffe0a0'), 0, 0, 0, 1.1, .04, 32, 4, rx=70); m.torus(glow('#ffe0a0'), 0, 0, 0, 1.3, .03, 32, 4, rx=70, rz=90)
