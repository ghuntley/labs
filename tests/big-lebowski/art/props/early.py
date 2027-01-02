"""Props of the early sets and chapters. blender -b --python build_props.py -- early"""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../own/early'))
from propkit import *
from furn import *
import importlib.util

_spec = importlib.util.spec_from_file_location('early_models', os.path.join(os.path.dirname(os.path.abspath(__file__)), '../own/early/models.py'))
_src = open(_spec.origin).read(); _ns = {}
exec(_src[_src.index('MODELS = {'):_src.index('}\n', _src.index('MODELS = {')) + 1], _ns)
for _n in _ns['MODELS']:
    prop(lambda m, n=_n: (scan(m, n), None)[1], name=_n)


def P(name, held=False, ao=True): return prop(name='early_' + name, held=held, ao=ao)


@P('weed', True)
def _(m):
    """The hero tumbleweed, centred on the origin, radius 0.45."""
    r = random.Random(7); R0 = .45
    rv = lambda: np.array([r.uniform(-1, 1) for _ in range(3)])
    cols = ['#a88c60', '#94784e', '#b8a078', '#7e6644', '#a08058']
    def keep(q, lim=R0):
        n = np.linalg.norm(q); return q / n * min(n, lim)
    def branch(p, d, L, rad, depth):
        pts = [p]
        for i in range(4):
            d = nrm(d + rv() * .55); n = np.linalg.norm(pts[-1])
            if n > R0 * .7: d = nrm(d - pts[-1] / n * .9)
            pts.append(keep(pts[-1] + d * L / 4))
        m.tube(pts, np.linspace(rad, rad * .5, 5), 4 if depth > 1 else 3)
        if depth:
            for i in (2, 3, 4): branch(pts[i], nrm(d + rv() * .9), L * .62, rad * .62, depth - 1)
        else:
            for i in (2, 4): m.rod(pts[i], keep(pts[i] + nrm(rv()) * .07, R0 * 1.05), .003, 3, .001, False)
    root = np.array([0, -.38, 0.])
    m.m('bark', '#6a5238'); m.rod(root + [0, -.06, 0], root + [0, .08, 0], .02, 6, .014)
    for i in range(13):
        m.m('matte', r.choice(cols))
        branch(root, nrm(rv() * [1, .2, 1] + [0, .9, 0]), .62, .012, 2)
    for i in range(70):  # the woven outer shell
        a = nrm(rv()); t = nrm(np.cross(a, rv())); rr = r.uniform(.28, .44); span = r.uniform(1.0, 2.4)
        m.m('matte', r.choice(cols))
        m.tube([keep(nrm(a * math.cos(u) + t * math.sin(u)) * rr + rv() * .025) for u in np.linspace(0, span, 7)], np.linspace(.006, .0025, 7), 3)
    for i in range(90):  # dry seed husks
        q = nrm(rv()) * r.uniform(.25, .43); m.m('matte', r.choice(['#c0a878', '#8a6a48', '#9a6a50'])); m.ball(*q, .012, 4)


@P('clubchair')
def _(m): clubchair(m, '#5a2a1c', 'hide', .9)


@P('float', True)
def _(m):
    """An inflatable pool lounger for the `float` pose; origin at the waterline under the hips."""
    cols = ['#e8e4dc', '#3a8ac8']
    for i in range(6):
        x = -.375 + i * .15; m.m('gloss', cols[i % 2])
        m.tube([(x, .03, -.25), (x, .03, .5), (x, .03, .95)], [.085, .085, .085], 10, caps=True)
        m.ball(x, .03, .95, .085, 10)
    with m.at(0, .03, -.28, rx=-.75):
        for i in range(6):
            x = -.375 + i * .15; m.m('gloss', cols[i % 2]); m.rod((x, -.05, 0), (x, .62, 0), .085, 10); m.ball(x, .62, 0, .085, 10)
        m.m('gloss', '#e8e4dc'); m.rod((-.4, .66, .08), (.4, .66, .08), .1, 10)
    m.m('gloss', '#3a8ac8')
    for s in (-1, 1): m.rod((s * .47, .08, -.25), (s * .47, .08, .3), .07, 8)


@P('cocktail', True)
def _(m):
    """A tall blue poolside drink with a paper umbrella."""
    m.m('clear'); m.lathe([(0, 0), (.035, 0), (.035, .008), (.008, .015), (.008, .05), (.03, .07), (.028, .12), (.04, .19)], 14)
    m.m('gloss', '#30b8e0'); m.lathe([(0, .06), (.026, .075), (.025, .12), (.035, .17), (0, .17)], 14)
    m.m('plastic', '#f04080'); m.rod((.01, .12, 0), (.03, .25, .01), .004, 5)
    m.m('matte', '#f8d040'); m.rod((-.01, .15, 0), (-.035, .25, 0), .002, 4)
    with m.at(-.035, .24, 0, rz=.25): m.lathe([(.045, 0), (0, .025)], 8, smooth=False); m.lathe([(0, .024), (.045, -.001)], 8, smooth=False)
    m.m('wax', '#f0a020'); m.ball(.035, .19, 0, .022, 8, sz=.3)


@P('bike', False)
def _(m):
    """A dark motorbike, nose to +Z."""
    for z in (-.72, .75):
        m.m('rubber', '#141414'); ring(m, 0, .32, z, .26, .065, 20, 8, 'x')
        m.m('chrome', '#999999'); ring(m, 0, .32, z, .2, .015, 16, 4, 'x'); m.rod((-.06, .32, z), (.06, .32, z), .05, 8)
        for i in range(5): a = i * 1.2566; m.rod((0, .32, z), (0, .32 + .2 * math.cos(a), z + .2 * math.sin(a)), .012, 4)
    m.m('metal', '#3a3a3c'); soft(m, -.14, .3, -.2, .14, .62, .25, .05); m.rod((-.12, .5, .05), (-.12, .72, .2), .07, 8); m.rod((.12, .5, .05), (.12, .72, .2), .07, 8)
    m.m('metal', '#1c1c1e')
    for s in (-1, 1): m.tube([(s * .1, .32, -.72), (s * .12, .4, -.25), (s * .1, .8, -.1), (s * .06, .9, .45)], .02, 5)
    m.m('chrome', '#aaaaaa')
    for s in (-1, 1):
        m.rod((s * .1, .32, .75), (s * .1, 1.0, .45), .022, 6); m.tube([(s * .1, .45, .25), (s * .18, .28, .1), (s * .2, .32, -.4), (s * .22, .45, -.9)], [.03, .03, .04, .055], 8, caps=True)
    m.tube([(-.36, 1.08, .36), (-.15, 1.02, .45), (.15, 1.02, .45), (.36, 1.08, .36)], .014, 6)
    m.m('carpaint', '#1a1c24'); m.ball(0, .88, .18, .17, 14, sy=.75, sz=1.7); soft(m, -.12, .72, -.95, .12, .86, -.5, .05)
    m.m('hide', '#151515'); soft(m, -.14, .74, -.55, .14, .84, -.05, .04)
    m.m('metal', '#222222'); m.ball(0, .92, .62, .1, 10)
    m.m('headlamp', '#fff0d0'); disc(m, 0, .92, .715, .08, 12)
    m.m('glow', '#ff1008'); qb(m, -.06, .76, -.97, .06, .82, -.95)


@P('gauze', True)
def _(m):
    """A small parcel of gauze in an opened envelope, with the least glimpse of green."""
    m.m('matte', '#c8a468'); soft(m, -.12, 0, -.08, .12, .012, .08, .004, 1)
    m.m('linen', '#ece8e0'); PR.heapof(m, 0, .03, 0, .13, .05, .09, seed=4, sq=.6)
    for i in range(4): m.ball(-.03 + i * .02, .045, .005 * (i % 2), .022, 8, sy=.8, sz=1.3)
    m.m('gloss', '#20c050'); m.ball(.045, .058, .012, .009, 8, sy=.5)


@P('laundry', True)
def _(m):
    """Walter's ringer lying open, full of last week's whites."""
    W, D = .46, .34
    m.m('leather', '#6e4a2c')
    qb(m, -W / 2, 0, -D / 2, W / 2, .015, D / 2)
    for a in ((-W / 2, -D / 2, W / 2, -D / 2 + .012), (-W / 2, D / 2 - .012, W / 2, D / 2), (-W / 2, -D / 2, -W / 2 + .012, D / 2), (W / 2 - .012, -D / 2, W / 2, D / 2)): qb(m, a[0], 0, a[1], a[2], .07, a[3])
    with m.at(0, .07, -D / 2, rx=-1.75):
        qb(m, -W / 2, .05, 0, W / 2, .065, D)
        for a in ((-W / 2, 0, W / 2, .012), (-W / 2, D - .012, W / 2, D), (-W / 2, 0, -W / 2 + .012, D), (W / 2 - .012, 0, W / 2, D)): qb(m, a[0], 0, a[1], a[2], .06, a[3])
        m.m('linen', '#5a4a3a'); qb(m, -W / 2 + .012, .045, .012, W / 2 - .012, .05, D - .012)
    m.m('gold', '#a88a48')
    for x in (-.13, .13): qb(m, x - .02, .04, D / 2, x + .02, .07, D / 2 + .008)
    r = random.Random(5)
    for i in range(12):
        m.m('linen', r.choice(['#d8d2c0', '#cfc8b4', '#c4bca4', '#dcd6c6']))
        PR.heapof(m, (i % 4 - 1.5) * .1 + r.uniform(-.02, .02), .06, (i // 4 - 1) * .09, .15, .07, .13, ry=r.uniform(0, 3), seed=i, sq=.8)
    briefs(m, .08, .1, -.02, .5, 2, '#c8c0aa')
    briefs(m, -.04, .125, .01, -.15, 7, '#ece8dc')
    m.m('linen', '#8a8a84'); m.tube([(.12, .11, .06), (.17, .12, .13), (.2, .09, .18), (.22, .02, .22)], .022, 6, caps=True)
    m.m('linen', '#a03a30'); m.tube([(.125, .11, .07), (.135, .113, .085)], .024, 6)


def briefs(m, x, y, z, ry, seed, c):
    """A pair of briefs lying flat, waistband toward -Z."""
    u, v = np.meshgrid(np.linspace(-1, 1, 21), np.linspace(0, 1, 15))
    hw = .17 - .125 * np.clip((v - .25) / .75, 0, 1) ** .8
    X, Z = u * hw, (v - .5) * .25
    f = PR.rumple(X * 2.5, Z * 2.5, seed)
    Y = .012 * f + .015 * (1 - u ** 2) * np.sin(v * PI) - .02 * u ** 2
    with m.at(x, y, z, ry=ry):
        m.m('linen', c); base = m.tint.copy()
        m.sheet(np.stack([X, Y, Z], -1), (0, 1, 0), c=base * np.clip(.9 + .25 * f, .6, 1.1)[..., None], both=True)
        for k, col_ in ((0, '#3a5a9a'), (1, '#b03a30')):
            m.m('linen', col_); m.sheet(np.stack([X[k:k + 2], Y[k:k + 2] + .004, Z[k:k + 2]], -1), (0, 1, 0))
        m.m('linen', '#a8a090')
        for j in (0, -1): m.tube(np.stack([X[3:, j], Y[3:, j], Z[3:, j]], -1), .006, 4)


def carton(m, i, c):
    w, h = .037, .17; rc = rect('shop', i)
    m.m('early_shop')
    for k in range(4):
        with m.at(ry=k * PI / 2): m.card(0, 0, w, 2 * w, h, rc)
    m.m('plastic', '#f0eee6')
    for s in (1, -1):
        m.face([(-w, h, s * w), (w, h, s * w), (w, h + .035, 0), (-w, h + .035, 0)], (0, 1, s))
        m.face([(s * w, h, w), (s * w, h, -w), (s * w * .6, h + .03, 0)], (s, 0, 0))
    m.m('plastic', c); qb(m, -w, h + .033, -.002, w, h + .048, .002)


for _i, (_n, _c) in enumerate((('half', '#c8282a'), ('skim', '#3a8ad8'), ('cream', '#d8a020'), ('choc', '#6a3a20'))):
    prop(lambda m, i=_i, c=_c: carton(m, i, c), held=True, name='early_' + _n)


@P('trolley')
def _(m):
    """A wire shopping trolley, handle at -Z."""
    m.m('chrome', '#b8b8b8')
    b0, b1, t0, t1 = (-.2, .2), (-.35, .4), (-.28, .28), (-.45, .5); y0, y1 = .5, .95
    L = lambda u, v, k: ((b0[0] + (b0[1] - b0[0]) * u) * (1 - k) + (t0[0] + (t0[1] - t0[0]) * u) * k, y0 + (y1 - y0) * k, (b1[0] + (b1[1] - b1[0]) * v) * (1 - k) + (t1[0] + (t1[1] - t1[0]) * v) * k)
    for k in (0, .25, .5, .75, 1): m.tube([L(0, 0, k), L(1, 0, k), L(1, 1, k), L(0, 1, k), L(0, 0, k)], .008 if k in (0, 1) else .004, 4)
    for i in range(13):
        v = i / 12
        for u in (0, 1): m.rod(L(u, v, 0), L(u, v, 1), .004, 3, caps=False)
        m.rod(L(0, v, 0), L(1, v, 0), .004, 3, caps=False)
    for i in range(9):
        u = i / 8
        for v in (0, 1): m.rod(L(u, v, 0), L(u, v, 1), .004, 3, caps=False)
        m.rod(L(u, 0, .0), L(u, 1, 0), .004, 3, caps=False); m.rod(((u - .5) * .4, .18, -.4), ((u - .5) * .36, .18, .35), .005, 3, caps=False)
    for s in (-1, 1):
        m.tube([(s * .26, 1.02, -.55), (s * .26, .95, -.45), (s * .22, .5, -.36), (s * .24, .12, -.42), (s * .2, .12, .4)], .012, 6)
        m.rod((s * .2, .12, .3), (s * .2, .5, .3), .01, 5)
    m.m('plastic', '#c02828'); m.rod((-.27, 1.02, -.55), (.27, 1.02, -.55), .018, 8)
    m.m('rubber', '#222222')
    for s in (-1, 1):
        for x, z in ((.24, -.42), (.2, .4)): m.rod((s * x - .015, .06, z), (s * x + .015, .06, z), .06, 10)


@P('news', True)
def _(m):
    """An open newspaper held up to hide behind."""
    rc = rect('misc', 'news')
    for s in (-1, 1):
        with m.at(0, 0, 0, ry=s * .35):
            x0, x1 = (0, .3) if s > 0 else (-.3, 0)
            with m.use('early_misc'):
                m.quad((x0, 0, 0), (x1, 0, 0), (x1, .45, 0), (x0, .45, 0), uvs(rc)); m.quad((x1, 0, -.002), (x0, 0, -.002), (x0, .45, -.002), (x1, .45, -.002), uvs(rc))


@P('cheque', True)
def _(m):
    m.m('hide', '#2a3a5a'); soft(m, -.08, 0, -.04, .08, .012, .04, .003, 1)
    m.m('matte', '#c8dcd0'); qb(m, -.075, .012, -.035, .075, .016, .035)


@P('cups', True)
def _(m):
    """Stakeout debris: a heap of paper coffee cups."""
    r = random.Random(2)
    for i in range(9):
        with m.at(r.uniform(-.2, .2), .05 + (i // 5) * .07, r.uniform(-.15, .15), ry=r.uniform(0, 6), rz=r.uniform(1.2, 1.9)):
            m.m('matte', '#e8e4dc'); m.lathe([(0, -.06), (.03, -.06), (.042, .06)], 10); m.m('matte', '#8a5a3a'); m.cyl(0, -.01, 0, .0365, .04, 10, .04, False)


@P('potdown')
def _(m):
    """A houseplant knocked on its side."""
    with m.at(0, .17, 0, rz=-1.45): plant(m, 'fern', 1.0)
    m.m('soil', '#3a2a20'); m.ball(.45, 0, 0, .2, 8, sy=.15)


@P('log')
def _(m):
    """A fallen desert branch to hop over, lying along X."""
    m.m('bark', '#7a6a58'); m.tube([(-1.3, .12, 0), (-.4, .16, .08), (.5, .14, -.05), (1.3, .1, .05)], [.13, .15, .13, .09], 8, caps=True)
    m.tube([(.2, .15, 0), (.5, .35, .3), (.7, .42, .5)], [.06, .04, .015], 5); m.tube([(-.6, .15, .05), (-.9, .3, -.3)], [.05, .02], 5)


@P('card', True)
def _(m):
    m.m('matte', '#f4f0e6'); qb(m, -.045, 0, -.001, .045, .055, .001)
    m.m('matte', '#1a2a4a'); qb(m, -.03, .035, .001, .03, .04, .0015); qb(m, -.02, .02, .001, .02, .023, .0015)



# ------------------------------------------------------------------ things in the tumbleweed's way
@P('cone')
def _(m):
    m.m('rubber', '#1a1a1a'); soft(m, -.2, 0, -.2, .2, .04, .2, .015, 1)
    m.m('plastic', '#f05a14'); m.lathe([(.15, .04), (.035, .72), (0, .72)], 16)
    m.m('gloss', '#f0f0f0')
    for a, b in ((.36, .46), (.52, .58)):
        f = lambda y: .15 + (.035 - .15) * (y - .04) / .68 + .004
        m.lathe([(f(a), a), (f(b), b)], 16)


@P('sawhorse')
def _(m):
    """A striped road barrier lying across X."""
    m.m('wood', '#c8b898')
    for x in (-1.3, 1.3):
        for s in (-1, 1): m.beam((x, 0, s * .3), (x, .62, 0), .06, .04)
    for i in range(10):
        m.m('paint', '#f06a14' if i % 2 else '#f0ece0'); x = -1.6 + i * .32; qb(m, x, .38, -.02, x + .32, .6, .02)
    m.m('glow', '#ffa020')
    for x in (-1.3, 1.3): m.ball(x, .68, 0, .06, 8)


@P('boxes')
def _(m):
    """A stack of cardboard boxes."""
    for x, y, z, w, h, a in ((0, 0, 0, .7, .45, .1), (.05, .45, 0, .5, .35, -.3), (.45, 0, .2, .4, .35, .5)):
        with m.at(x, y, z, ry=a):
            m.m('matte', '#a88458'); bx(m, -w / 2, 0, -w * .4, w / 2, h, w * .4)
            m.m('gloss', '#c8b088'); qb(m, -.04, h, -w * .4, .04, h + .003, w * .4)


@P('bin')
def _(m):
    m.m('metal', '#8a8e90'); m.lathe([(0, 0), (.26, 0), (.32, .85), (.33, .86)], 16)
    for y in (.2, .45, .7): ring(m, 0, y, 0, .275 + y * .07, .012, 16, 4)
    m.m('metal', '#7a7e80'); m.lathe([(.35, .85), (.34, .9), (.2, .96), (0, .98)], 16); m.rod((-.08, 1.0, 0), (.08, 1.0, 0), .015, 5)


def rock(m, r, seed, c='#8a7a68', sy=.7):
    rr = random.Random(seed); ph = [rr.uniform(0, 6) for _ in range(6)]
    G = []
    for j in range(9):
        el = -PI / 2 + PI * j / 8; row = []
        for i in range(15):
            a = 2 * PI * (i % 14) / 14
            k = 1 + .18 * math.sin(a * 2 + ph[0] + el) + .12 * math.sin(a * 3 + ph[1] - el * 2) + .08 * math.sin(el * 4 + ph[2] + a)
            row.append((r * k * math.cos(el) * math.cos(a), r * sy * (k * math.sin(el) * .9 + .55), r * .85 * k * math.cos(el) * math.sin(a)))
        G.append(row)
    m.m('rubble', c); m.sheet(G, lambda p: p - [0, r * sy * .5, 0])


@P('rock')
def _(m):
    rock(m, .9, 3); 
    with m.at(.8, 0, .3): rock(m, .4, 5, '#7a6a5a')


@P('shrub')
def _(m):
    """A dry desert shrub."""
    r = random.Random(11)
    m.m('bark', '#5a4a3a')
    for i in range(9):
        a = i * 2.4; e = (math.cos(a) * .6, r.uniform(.6, 1.0), math.sin(a) * .6)
        m.tube([(0, 0, 0), (e[0] * .4, e[1] * .5, e[2] * .4), e], [.03, .02, .008], 4)
    for i in range(46):
        a = r.uniform(0, 6.3); el = r.uniform(.1, 1.4); d = V(math.cos(a) * math.cos(el), math.sin(el), math.sin(a) * math.cos(el))
        leafcard(m, 'shrub' if i % 3 else 'tuft', d * .35 + [0, .15, 0], d + [0, .3, 0], r.uniform(.5, .75), tint=(.75, .7, .5) if i % 2 else (.6, .62, .45), ctr=(0, .3, 0))


@P('yucca')
def _(m):
    r = random.Random(4)
    m.m('bark', '#6a5a48'); m.cyl(0, 0, 0, .14, .5, 8, .1)
    for i in range(40):
        a = i * 2.4; el = .1 + 1.3 * i / 40; d = V(math.cos(a) * math.cos(el), math.sin(el), math.sin(a) * math.cos(el))
        m.m('matte', r.choice(['#6a7a50', '#7a8458', '#8a8a60'])); b = V(0, .5, 0); m.rod(b, b + d * r.uniform(.55, .75), .025, 3, .002, False)
    m.m('bark', '#7a6a50'); m.rod((0, .5, 0), (.05, 2.2, 0), .03, 5, .015)
    m.m('matte', '#d8ccb0')
    for i in range(16): m.ball(.04 + r.uniform(-.12, .12), 1.6 + i * .04, r.uniform(-.12, .12), .05, 5)
