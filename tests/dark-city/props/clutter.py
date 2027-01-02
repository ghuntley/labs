"""Cheap odds and ends for `clutter()` to scatter. Each is also available on its own through get('c:name')."""
from joinery import *
from kit import gear as teeth_
from rooms import bottle as bottle_, hat
from small import shoes_, clothespile, garment, vial, flask, LUME, folder, carton, barrel_, bucket_, crate_, openbook
from held import briefcase_

MET, PLAIN, EDGE = 'alien#6a7880', 'alienplain#5e6a72', 'steel#98a4a8'


def C(name, kind='paper', v=('a', 'b'), size=.4, **k):
    def deco(fn):
        def build(m):
            m.sub = 0; m.bev = .003; fn(m, random.Random(zlib.crc32(f'{name}{m.v}'.encode())))
            allv = np.concatenate([p.v for p in m.pieces]); c = (allv.min(0) + allv.max(0)) / 2
            for p in m.pieces:
                p.v = p.v - [c[0], 0, c[2]]; p.v[:, 1] = np.maximum(p.v[:, 1], 0)
                if p.s == INDEX['fluid']: p.s = INDEX['lume']  # nothing here is switched, so it shares one draw
        prop('c:' + name, v=v, kind=kind, size=(size, size, size), age=1.3, **k)(build); return fn
    return deco


def cheap(m):
    """Borrows a detailed builder at its lighter setting."""
    return m.opts(lod=min(.6, m.lod * .8), hi=False, lo=True)


def aspect(t): u0, v0, u1, v1 = ATLAS[t]; return (u1 - u0) / (v1 - v0)


def paper(m, t, w, d, f, x=0, z=0, ry=0, nu=8, nv=8, c='#d8d0c0', surf='print'):
    """A printed sheet bent by f(u, v) -> height, u and v in -1..1."""
    nu, nv = m.n(nu, 3), m.n(nv, 3); u, v = np.meshgrid(np.linspace(-1, 1, nu + 1), np.linspace(-1, 1, nv + 1))
    with m.use(surf, c), m.at(x, 0, z, ry=ry): m.grid(np.stack([u * w / 2, np.maximum(f(u, v) + 0 * u, .002), -v * d / 2], -1), (0, 1, 0), tile=t)


def spot(R, r): a, d = R.uniform(0, TAU), r * math.sqrt(R.random()); return d * math.cos(a), d * math.sin(a)
ground = lambda X, Z: 0 * X


def crumple(m, x, z, r, c='#c0b8a4', y=0):
    """A ball of crushed paper."""
    g = np.random.default_rng(m.rng.randrange(9999)); n = 10 if m.hi else 6
    a, b = np.meshgrid(np.linspace(0, TAU, n + 1), np.linspace(-H, H, n - 1))
    k = g.uniform(.78, 1.15, a.shape); k[:, -1] = k[:, 0]; k[0] = k[-1] = .9
    G = np.stack([np.cos(b) * np.cos(a) * k, np.sin(b) * k * .85, np.cos(b) * np.sin(a) * k], -1) * r
    with m.use('paper', c), m.at(x, y + r * .75, z, ry=m.rng.uniform(0, 6)):
        v = G.reshape(-1, 3); t = gridtri(*a.shape); P = v[t].reshape(-1, 3)
        f = np.cross(P[1::3] - P[0::3], P[2::3] - P[0::3]); flip = (f * P[0::3]).sum() < 0
        T = np.arange(len(P)).reshape(-1, 3); m.add(P, T[:, ::-1] if flip else T)


def chunk(m, x, z, r, y=0, flat=.6):
    g = np.random.default_rng(m.rng.randrange(9999)); n = 5
    a = np.linspace(0, TAU, n, endpoint=False) + g.uniform(-.3, .3, n)
    ring = lambda k, h: np.c_[x + np.cos(a) * r * k * g.uniform(.7, 1.2, n), np.full(n, y + h) + g.uniform(0, r * .2, n) * (h > 0), z + np.sin(a) * r * k * g.uniform(.7, 1.2, n)]
    m.skin([ring(1, 0), ring(.8, r * flat), ring(.35, r * flat * 1.4)], 'b')


def lying(m, x, z, r, ry=0): return m.at(x, r, z, ry=ry, rz=H)


# ------------------------------------------------------------------ paper
@C('newspaper', v=('a', 'b', 'c'))
def newspaper(m, R):
    if m.v == 'a':
        # an open spread, its pages lifting from the fold
        for s in (-1, 1): paper(m, 'news', .3, .38, lambda u, v, s=s: .004 + .03 * np.exp(-(u * s + 1) * 3) + .012 * np.maximum(u * s, 0) ** 3 * (1 + v), s * .15, 0, nu=6, nv=4)
    elif m.v == 'b':
        m('pages#c0b8a0'); m.cb(0, 0, 0, .3, .03, .38, b=0, skip='d'); m.pic('news', 0, .03, 0, .3, .38, 't', c='#d8d0c0')
        m('cloth#a89878'); m.box(-.004, 0, -.192, .004, .033, .192, b=0, skip='d'); m.box(-.152, 0, -.004, .152, .034, .004, b=0, skip='d')
    else:
        paper(m, 'news', .34, .42, lambda u, v: .01 + .06 * np.exp(-((u - .3 + v * .4) ** 2) / .12) + .025 * (rumple(u * .3, v * .3, 4, 1.5) + .6), c='#b8b0a0')
        crumple(m, .2, .15, .06, '#b8b0a0')


@C('scraps')
def scraps(m, R):
    for i in range(6):
        x, z = spot(R, .18); t = R.choice(['envelope', 'cigs', 'tag', 'card', 'money', 'typed', 'postback'])
        w = R.uniform(.06, .12) * (1.4 if t in ('envelope', 'typed') else 1); m.sheet(t, x, .001 + i * .001, z, w, w / aspect(t), R.uniform(0, 6), 0, back=None, c='#d0c8b8')


@C('sheets', v=('a', 'b', 'c'))
def sheets(m, R):
    for i in range(R.randint(2, 4)):
        x, z = spot(R, .15); m.sheet(R.choice(['typed', 'form', 'letter', 'typed']), x, i * .003, z, .21, .27, R.uniform(0, 6), .006, back=None, c='#e0d8c8')


@C('paperball', v=('a', 'b', 'c'), size=.2)
def paperball(m, R):
    for i in range({'a': 1, 'b': 3, 'c': 2}[m.v]): x, z = spot(R, .1 if i else 0); crumple(m, x, z, R.uniform(.03, .045))


@C('folders')
def folders(m, R):
    m.sheet('typed', .1, 0, .06, .21, .27, .5, .003, back=None); m.sheet('form', -.1, .002, -.05, .21, .27, 1.2, .003, back=None)
    n = 2 if m.v == 'a' else 4
    for i in range(n):
        a = R.uniform(-.4, .4) if i < n - 1 else .2
        folder(m, R.uniform(-.03, .03) if i < n - 1 else 0, .01 + i * .02, 0, .02, a, R.choice(['#b89a64', '#a88a58']))
    with m.at(0, .01 + n * .02, 0, ry=H + .2): m.pic('folder', 0, 0, 0, .23, .3, 't')


@C('filebox', 'paper')
def filebox(m, R):
    m('card#8a7458' if m.v == 'a' else 'card#7a6a58'); m.cb(0, 0, 0, .4, .26, .32, b=.004, skip='d' if m.v == 'a' else 'dt')
    m.pic('tag', 0, .15, .16, .14, .07); m('matte#151210'); m.cc(0, .07, .16, .09, .025, .002, b=0)
    if m.v == 'a': m('card#7a6448'); m.cb(0, .24, 0, .41, .05, .33, b=.004)
    else:
        m.cb(0, 0, 0, .4, .2, .32, b=0, skip='dlrfb')
        for i in range(8): m('card', R.choice(['#b89a64', '#a88a58', '#c8c0a8'])); m.cb(-.16 + i * .045, .2, 0, .03, R.uniform(.07, .12), .28, b=0, skip='d')


@C('cards')
def cards(m, R):
    for i in range(9):
        x, z = spot(R, .18)
        with m.at(x, .001 + i * .0006, z, ry=R.uniform(0, 6)):
            m('paper#e0d8c8' if i % 3 else 'paper#8a2020'); m.quad((-.03, 0, .045), (.03, 0, .045), (.03, 0, -.045), (-.03, 0, -.045), sub=0, edges=False)
            if i % 3: m('paper#a01818' if i % 2 else 'paper#151515'); m.poly([(0, .0004, .015), (.012, .0004, 0), (0, .0004, -.015), (-.012, .0004, 0)], (0, 1, 0))


@C('bookpile')
def bookpile(m, R):
    y = 0
    for i in range(4 if m.v == 'a' else 6):
        h = R.uniform(.03, .05); w, d = R.uniform(.15, .2), R.uniform(.2, .26)
        with m.at(R.uniform(-.015, .015), y, R.uniform(-.015, .015), ry=R.uniform(-.4, .4)):
            m('leather', R.choice(BOOKC)); m.cb(0, 0, 0, w, h, d, b=0, skip='d'); m('pages'); m.box(-w / 2 + .004, .004, -d / 2 + .005, w / 2 + .001, h - .004, d / 2 + .001, b=0, skip='tdl')
        y += h
    if m.v == 'b':
        with m.at(.26, 0, .05, ry=.6): openbook(m, .26, .18)


# ------------------------------------------------------------------ household
@C('butts', v=('a', 'b', 'c'), size=.2)
def butts(m, R):
    for i in range(6 if m.hi else 4):
        x, z = spot(R, .12); L = R.uniform(.02, .035)
        with m.at(x, .004, z, ry=R.uniform(0, 6)):
            m('paper#c8c0b0'); m.rod((-.004, 0, 0), (L - .015, 0, 0), .004, 4, caps='t')
            m('paper#a87848'); m.rod((-.016, 0, 0), (-.004, 0, 0), .004, 4, caps='b')
    if m.v == 'c':
        with m.at(.05, 0, -.05, ry=1): m('paper#c8a040'); m.cb(0, 0, 0, .055, .02, .085, b=0); m.pic('cigs', 0, .02, 0, .055, .085, 't')


GLASS = ['#1c2a18', '#3a200c', '#2a2a30', '#4a3010', '#1e3a24']


@C('bottleDown', 'glass', ('a', 'b', 'c'))
def bottleDown(m, R):
    for i in range(2 if m.v == 'c' else 1):
        k = (i + (m.v == 'b')) % 2
        with lying(m, .14, i * .13, .042, i * .5): bottle_(m, 0, 0, 0, .28, .038, R.choice(GLASS), k, 8, 'lab_whisky' if k else 'lab_wine')


@C('bottleUp', 'glass', ('a', 'b', 'c'))
def bottleUp(m, R):
    for i in range({'a': 1, 'b': 2, 'c': 3}[m.v]): bottle_(m, (i % 2) * .1 - .03, 0, (i // 2) * .1 + (i % 2) * .03, R.uniform(.24, .3), .036, R.choice(GLASS), 1 if i == 0 else R.randint(0, 2), 8, 'lab_whisky' if i == 0 else None)


@C('glass', 'glass', size=.15)
def glass(m, R):
    with (lying(m, .04, 0, .036) if m.v == 'b' else m.at()):
        m('glass#d8e4e4'); m.lathe([(0, 0), (.03, 0), (.036, .09)], 10)
        if m.v == 'a': m('dark#5a2a08'); m.cyl(0, .008, 0, .028, .03, 8, caps='t')


@C('shards', 'glass')
def shards(m, R):
    m('dark#1e3a24' if m.v == 'a' else 'porcelain#a8b4b4')
    for i in range(14 if m.hi else 7):
        x, z = spot(R, .18); r = R.uniform(.01, .035); a = R.uniform(0, 6)
        q = [(x + r * math.cos(a + k * 2.1 + R.uniform(-.4, .4)), z + r * .7 * math.sin(a + k * 2.1)) for k in range(3)]
        m.skin([[(a_, 0, b_) for a_, b_ in q], [(a_, .004 + j * .004, b_) for j, (a_, b_) in enumerate(q)]], 'b')
    if m.v == 'a':
        with lying(m, 0, 0, .02, 1): m('dark#1c2a18'); m.lathe([(.03, 0), (.014, .04), (.014, .1), (0, .1)], 8)


@C('cupDown', 'ceramic', size=.2)
def cupDown(m, R):
    with lying(m, .04, 0, .04):
        m('porcelain#d8d4c8' if m.v == 'a' else 'enamel#8a9aa8'); m.lathe([(0, 0), (.036, 0), (.04, .09), (.036, .09), (.033, .01), (0, .01)], 10)
        m.tube([(0, .075, .038), (0, .075, .058), (0, .05, .062), (0, .025, .036)], .005, 4)
    m('dark#2a160c'); m.poly([(-.06 + (.08 + .03 * math.sin(a * 3)) * math.cos(a) - .08, .002, .07 * math.sin(a) * (1 + .3 * math.sin(a * 2))) for a in np.linspace(0, TAU, 12, endpoint=False)], (0, 1, 0))


@C('shoes', 'cloth')
def shoes(m, R):
    with cheap(m): shoes_(m, '#3a2216' if m.v == 'a' else '#151313', 'oxford', .25)


@C('slippers', 'cloth')
def slippers(m, R):
    with cheap(m): shoes_(m, '#6a3a3a' if m.v == 'a' else '#4a5a6a', 'slipper', .3)


def towel_(m, R, c):
    m('*cloth', c); mound = lambda k: (lambda X, Z: k * np.exp(-((X / .16) ** 2 + (Z / .12) ** 2)))
    m.heap(0, 0, .36, .28, .06, 10, k=.8, rough=.3)
    m.rag(0, 0, .55, .32, mound(.07), .004, 12, R.uniform(0, 3), fold=.025); m.rag(.05, .03, .4, .25, mound(.09), .004, 10, R.uniform(0, 3), fold=.02)


@C('towel', 'cloth', ('a', 'b', 'c'))
def towel(m, R): towel_(m, R, {'a': '#d8d4c8', 'b': '#c8c0a8', 'c': '#8a9a90'}[m.v])


@C('towelstack', 'cloth')
def towelstack(m, R):
    for i in range(4 if m.v == 'a' else 3):
        with cheap(m): garment(m, R.uniform(-.01, .01), i * .05, 0, .36, .28, .05, '*cloth#d8d4c8' if i % 2 or m.v == 'a' else 'cloth#9aa8a0', R.uniform(-.1, .1))


@C('clothes', 'cloth')
def clothes(m, R):
    with m.opts(lod=.9 if m.hi else .6, hi=False, lo=True): clothespile(m, ['tweed#4a4640', 'cloth#b8b0a0', 'cloth#6a2a24'] if m.v == 'a' else ['cloth#5a6a7a', 'satin#8a6a70', 'cloth#c8c0b0'])


@C('case', 'wood', size=.6)
def case(m, R):
    c = '#6a4428' if m.v == 'a' else '#4a4a40'
    m('*leather', c); m.cb(0, 0, 0, .6, .4, .2, b=.015)
    m('leather#2e1c12'); m.box(-.302, .01, .028, .302, .402, .036, b=0, skip='d')
    m('leather#2e1c12')
    for s in (-1, 1): m.cb(s * .17, 0, 0, .035, .404, .206, b=0, skip='d')
    m.tube(bend([(-.06, .4, 0), (-.05, .44, 0), (.05, .44, 0), (.06, .4, 0)], .015, 2), .01, 5)
    m('brass#a88848')
    for s in (-1, 1): m.cb(s * .24, .4, .03, .04, .008, .03, b=0)


@C('briefcase', 'cloth')
def briefcase(m, R):
    with cheap(m): briefcase_(m, False, '#4a2a18' if m.v == 'a' else '#1e1816')


@C('tray', 'metal')
def tray(m, R):
    m('steel#a0a0a0' if m.v == 'a' else 'wood#5a3a24'); m.lathe([(.25, 0), (.27, .03), (.26, .03), (.245, .015), (0, .015)], 18)
    m('porcelain'); m.cyl(-.08, .015, .03, .11, .012, 12, caps='t')
    if m.v == 'a': m('chrome'); m.lathe([(.1, .027), (.09, .08), (.05, .12), (0, .13)], 12, -.08, 0, .03); m.ball(-.08, .165, .03, .012, 6)
    else: m('matte#8a6a40'); m.blob(-.08, .04, .03, .1, .03, .08, .8, .1, 8)
    m('porcelain'); m.cyl(.13, .015, -.06, .035, .07, 10, .04); m.lathe([(0, .015), (.05, .015), (.06, .08), (.04, .14), (.015, .17), (0, .18)], 10, .1, 0, .1)
    m('linen'); m.cb(-.05, .015, -.16, .16, .015, .1, b=0)


@C('hatbox')
def hatbox(m, R):
    c = '#7a3a4a' if m.v == 'a' else '#3a4a6a'
    m('*card', c); m.cyl(0, 0, 0, .2, .22, 16, caps=''); m('*card', rgb(c) * 1.2); m.cyl(0, .19, 0, .208, .05, 16, caps='t')
    m('satin#c8b890'); m.cyl(0, .1, 0, .202, .03, 16, caps='')
    if m.v == 'b':
        with cheap(m): hat(m, 0, .245, 0, '#2a2a2c')


@C('basket', 'wood')
def basket(m, R):
    with m.use('weave', '#c8b090'):
        for i in range(5): m.lathe([(.2, 0), (.26, .3)], 3, a0=i * TAU / 5, a1=(i + 1) * TAU / 5, tile='cane')
    m('oak#8a6a40'); m.ring(0, .3, 0, .26, .015, 14, 4); m.lathe([(.25, .3), (.19, .02), (0, .02)], 12)
    m('cloth#b8b0a0' if m.v == 'a' else 'cloth#7a8a9a'); m.cyl(0, .2, 0, .23, .04, 10, caps='t')
    for i in range(4): a = i * 1.7; m.blob(.09 * math.cos(a), .27, .09 * math.sin(a), .24, .12, .18, .8, .15, 8, ry=a)


@C('toys', 'wood')
def toys(m, R):
    for (x, y, z), c in zip(((0, 0, 0), (.06, 0, .01), (.03, .05, 0), (-.1, 0, .1), (.02, 0, .14)), ['#a83a2a', '#2a5a8a', '#c8a030', '#3a7a4a', '#2a5a8a']):
        with m.at(x, y, z, ry=R.uniform(-.5, .5)): m('paintwood', c); m.cb(0, 0, 0, .05, .05, .05, b=.004, skip='d')
    m('rubber#a83a2a'); m.ball(-.14, .06, -.06, .06, 10); m('rubber#d8d0b8'); m.ring(-.14, .06, -.06, .06, .006, 10, 3)
    if m.v == 'b':
        m('wood#8a5a30'); m.cb(.1, .03, -.15, .16, .06, .07); m('paintwood#a83a2a'); m.cb(.14, .09, -.15, .06, .05, .07)
        m('rubber')
        for dx in (-.05, .05): m.rod((.1 + dx, .025, -.19), (.1 + dx, .025, -.11), .025, 8)


@C('rugscrap', 'cloth', size=.8, contact=0)
def rugscrap(m, R):
    t = 'rug_poor' if m.v == 'a' else 'rug_plain'
    paper(m, t, .8, .8 / aspect(t), lambda u, v: .008 + .015 * np.exp(-((u - .4 + v * .3) ** 2) / .05), nu=10, nv=6, c='#c8c0b8', surf='weave')


@C('mat', 'cloth', size=.7, contact=0)
def mat(m, R):
    if m.v == 'a': paper(m, 'ticking', .7, .45, lambda u, v: .01 + .006 * np.sin(u * 5 + v * 2), nu=8, nv=4, c='#c0c0b8', surf='weave')
    else:
        m('oak#8a6a48')
        for i in range(7): m.cb(0, .015, -.21 + i * .07, .7, .015, .055, b=0)
        for s in (-1, 1): m.cb(s * .25, 0, 0, .04, .015, .48, b=0)


@C('firewood', 'wood')
def firewood(m, R):
    for i, (z, y) in enumerate(((-.12, .06), (0, .06), (.12, .06), (-.06, .16), (.06, .16), (0, .26))[:6 if m.v == 'a' else 4]):
        L = R.uniform(.2, .26); o = R.uniform(-.03, .03); m('worn', rgb('#4a3a2c') * R.uniform(.8, 1.2)); m.rod((o - L, y, z), (o + L, y, z), .058, 7, caps='')
        m('oak#b89868')
        for s in (-1, 1): m.rod((o + s * L, y, z), (o + s * (L + .002), y, z), .058, 7, caps='t')


@C('wastebin', 'metal')
def wastebin(m, R):
    m('paint#3a4a3a' if m.v == 'a' else 'paint#5a4a3a'); m.lathe([(0, 0), (.11, 0), (.14, .3)], 12); m.lathe([(.135, .3), (.105, .02)], 12)
    m('paint#2a2a2a'); m.ring(0, .3, 0, .14, .006, 12, 3)
    m('paper'); m.cyl(0, .22, 0, .125, .01, 8, caps='t')
    for i in range(4): x, z = spot(R, .07); crumple(m, x, z, .045, y=.22)


@C('soap', 'ceramic', size=.1)
def soap(m, R):
    m('porcelain#c8d0c8'); m.lathe([(0, 0), (.04, 0), (.06, .015), (.055, .015), (0, .006)], 10, sz=.75)
    m('wax#d8c8a0' if m.v == 'a' else 'wax#a8c0a8'); m.blob(0, .022, 0, .08, .028, .05, .5, 0, 8)


@C('puddle', 'glass', ('a', 'b', 'c'), .6, contact=0)
def puddle(m, R):
    m('water#2a3236'); ph = R.uniform(0, 6)
    m.poly([((.3 + .08 * math.sin(a * 2 + ph) + .04 * math.sin(a * 5 + ph * 2)) * math.cos(a), .003, (.22 + .06 * math.sin(a * 3 + ph)) * math.sin(a)) for a in np.linspace(0, TAU, 20, endpoint=False)], (0, 1, 0))


@C('bucket', 'metal')
def bucket(m, R):
    with cheap(m): bucket_(m, '*zinc#8e9294' if m.v == 'a' else '*enamel#c8c4b4', 'water#607068')


# ------------------------------------------------------------------ bar and back of house
@C('keg', 'metal', size=.5)
def keg(m, R):
    if m.v == 'a':
        m('*zinc#8a8c8e'); m.lathe([(.18, 0), (.2, .03), (.2, .12), (.215, .14), (.215, .17), (.2, .19), (.2, .36), (.215, .38), (.215, .41), (.2, .43), (.2, .5), (.18, .55), (.15, .55), (.15, .5), (0, .5)], 14)
        m('brass'); m.cyl(0, .5, 0, .04, .04, 8, caps='t')
    else:
        m.meta['kind'] = 'wood'
        with cheap(m): barrel_(m, .55, .22)


@C('bottlecrate', 'wood', size=.5)
def bottlecrate(m, R):
    m('oak#7a6040' if m.v == 'a' else 'paintwood#6a2a20')
    for s in (-1, 1): m.box(-.24, 0, s * .16 - .01, .24, .2, s * .16 + .01, b=0); m.box(s * .24 - .01, 0, -.16, s * .24 + .01, .2, .16, b=0)
    m('matte#1a140e'); m.cb(0, 0, 0, .46, .12, .3, b=0, skip='d')
    for i in range(4):
        for j in range(3):
            if R.random() < .2: continue
            m('dark', R.choice(GLASS)); m.lathe([(.035, .12), (.035, .2), (.014, .25), (.014, .3), (0, .3)], 6, -.165 + i * .11, 0, -.1 + j * .1)


@C('trashbag', 'cloth', size=.5)
def trashbag(m, R):
    # burlap sacks and paper bags; plastic bags came later
    if m.v == 'a':
        m('*carpet#7a6a50'); m.blob(0, .23, 0, .45, .52, .36, .75, .12, 14); m.lathe([(.1, .42), (.06, .49), (.09, .56), (.04, .55), (0, .54)], 8)
        m('cloth#a89878'); m.ring(0, .49, 0, .065, .01, 8, 3)
    else:
        m('*card#8a6a48'); m.blob(0, .21, 0, .36, .46, .26, .5, .1, 12)
        for i in range(3): crumple(m, -.08 + i * .08, R.uniform(-.04, .04), .06, y=.38)
        with m.at(.05, .3, 0, rz=.3): m('dark#1c2a18'); m.lathe([(.035, 0), (.035, .15), (.014, .2), (.014, .26), (0, .26)], 6)


@C('tin', 'metal', ('a', 'b', 'c'), .15)
def tin(m, R):
    with (lying(m, .05, 0, .04) if m.v != 'c' else m.at()):
        m('zinc#8a8880'); m.lathe([(0, 0), (.04, 0), (.04, .11), (.037, .11), (.037, .01), (0, .01)], 10)
        if m.v == 'b': m('paper#2a4a6a'); m.cyl(0, .015, 0, .041, .08, 10, caps='')
        else:
            for s in (0, PI): m.wrap('lab_tin', 0, .015, 0, .041, .08, s - H, s + H, seg=6)


@C('planks', 'wood', size=1)
def planks(m, R):
    for i in range(5 if m.v == 'a' else 3):
        L = R.uniform(.6, 1.1)
        with m.at(R.uniform(-.1, .1), i * .025, R.uniform(-.12, .12), ry=R.uniform(-.3, .3)):
            m('worn', rgb('#6a5a48') * R.uniform(.7, 1.1)); m.exty([(-L / 2, -.06), (L / 2, -.06), (L / 2 - .06, -.01), (L / 2 + .03, .03), (L / 2 - .04, .06), (-L / 2, .06)], 0, .025, b=0, caps='f')


@C('smallcrate', 'wood')
def smallcrate(m, R):
    with cheap(m): crate_(m, .45, .35, .35, '*oak#8a7050' if m.v == 'a' else '*worn#6a5a48', m.v == 'a')


@C('cardboard', 'paper', ('a', 'b', 'c'), .5)
def cardboard(m, R):
    if m.v == 'c':
        for i in range(3):
            with m.at(R.uniform(-.05, .05), i * .012, 0, ry=R.uniform(-.3, .3)): m('card', rgb('#8a7050') * R.uniform(.8, 1.1)); m.cb(0, 0, 0, .6, .01, .45, b=0, skip='d')
    else:
        carton(m, 0, 0, 0, .42, .32, .34, 0, '#8a7050', m.v == 'b', m.v == 'a')


@C('pallet', 'wood', size=1)
def pallet(m, R):
    m('worn#6a5a48')
    for z in (-.4, 0, .4): m.cb(0, 0, z, 1, .1, .06, b=0, skip='d')
    for i in range(7):
        if m.v == 'b' and i == 3: continue
        m('worn', rgb('#7a6a55') * R.uniform(.75, 1.1)); m.cb(-.45 + i * .15, .1, 0, .11, .022, .95, b=0, skip='d')


# ------------------------------------------------------------------ ruin
@C('rubble', 'stone', ('a', 'b', 'c'), .7)
def rubble(m, R):
    m('soot#5a544c'); m.heap(0, 0, .6, .5, .04, 8, rough=.6)
    for i in range(18 if m.hi else 8):
        x, z = spot(R, .3 if i % 3 else .14); m('stone', rgb(R.choice(['#6a665e', '#4e4a46', '#6a4a3a', '#7a746a'])) * R.uniform(.8, 1.1))
        chunk(m, x, z, R.uniform(.035, .09) if i % 3 else R.uniform(.08, .12), max(0, .05 - math.hypot(x, z) * .3), R.uniform(.4, .8))


@C('plaster', 'stone', size=.6)
def plaster(m, R):
    for i in range(10 if m.hi else 6):
        x, z = spot(R, .25); m('plaster', rgb('#b0a898' if m.v == 'a' else '#8a9488') * R.uniform(.8, 1.05)); chunk(m, x, z, R.uniform(.04, .12), (i % 3) * .008, .2)
    m('worn#8a7458')
    for i in range(3):
        with m.at(0, .02 + i * .01, R.uniform(-.1, .1), ry=R.uniform(0, 3)): m.cb(0, 0, 0, .4, .008, .035, b=0)


@C('bricks', 'stone', size=.6)
def bricks(m, R):
    for i in range(9 if m.v == 'a' else 6):
        k = i // 4; x, z = ((i % 2) - .5) * .24, ((i % 4) // 2 - .5) * .14
        if k == 1: x, z = z * 1.4, x * .8
        if k == 2: x, z = 0, 0
        with m.at(x + R.uniform(-.02, .02), k * .065, z, ry=R.uniform(-.3, .3) + (H if k == 1 else 0)): m('plaster', rgb('#6a3a2c') * R.uniform(.7, 1.15)); m.cb(0, 0, 0, .21 if i % 4 else .11, .065, .1, b=.005, skip='d')


@C('chairDown', 'wood', size=.8)
def chairDown(m, R):
    with m.at(0, .2, 0, rx=-H):
        m('worn#5a4430' if m.v == 'a' else 'wood#4a2e1e'); m.cb(0, .42, 0, .42, .03, .4, b=0)
        for sx in (-1, 1):
            m.cb(sx * .18, 0, .17, .035, .42 if sx > 0 or m.v == 'a' else .2, .035, b=0); m.cb(sx * .18, 0, -.18, .035, .9, .035, b=0)
        for y in (.65, .82): m.cb(0, y, -.18, .36, .08, .02, b=0)


@C('mattress', 'cloth', size=1.2)
def mattress(m, R):
    m('linen#8a8474'); m.box(-.65, 0, -.4, .65, .15, .4, b=.03, seg=2, skip='d')
    for s in (-1, 1): paper(m, 'ticking', .62, .76, lambda u, v: .153 + .012 * (rumple(u * .4, v * .4, 3 + s) + .5) * (1 - np.abs(u) ** 6) * (1 - np.abs(v) ** 6), s * .31, 0, nu=6, nv=7, c='#a8a090', surf='weave')
    if m.v == 'a': m('cloth#a8a090'); m.pillow(-.42, .21, 0, .34, .1, .5, ry=.2, n=8)
    else: m('tweed#5a5048'); m.rag(.25, .05, .7, .9, lambda X, Z: .16 * sstep(.75, .6, np.abs(X)) * sstep(.5, .38, np.abs(Z)), .008, 12, .2, fold=.03)


# ------------------------------------------------------------------ laboratory
@C('vialspill', 'glass')
def vialspill(m, R):
    for i in range(6):
        x, z = spot(R, .15)
        with lying(m, x, z, .014, R.uniform(0, 6)): vial(m, 0, 0, 0, .013, .1, R.uniform(.4, .9), rgb(R.choice(LUME)) * .7, 6, m.hi)


@C('flask', 'glass', size=.2)
def flask_(m, R):
    if m.v == 'a': flask(m, 0, 0, 0, .07, .2, '#107088', .35, True, 0, 10); flask(m, .12, 0, .05, .045, .12, '#187868', .5, True, 2, 10)
    else:
        with m.at(.1, .068, 0, rz=H + .4): flask(m, 0, 0, 0, .07, .2, fill=0, kind=0, seg=10)
        m('lume#1a7080'); m.poly([(-.1 + (.09 + .03 * math.sin(a * 3)) * math.cos(a), .003, .07 * math.sin(a)) for a in np.linspace(0, TAU, 12, endpoint=False)], (0, 1, 0))


@C('jars', 'glass')
def jars(m, R):
    for i, (x, z) in enumerate(((0, 0), (.16, .04), (.06, .15))[:3 if m.v == 'a' else 2]):
        h = R.uniform(.16, .26); m('glass'); m.cyl(x, 0, z, .07, h, 10, caps='')
        if m.v == 'a': m('lume#3a5a20' if i % 2 else 'lume#1a4a50'); m.cyl(x, .005, z, .062, h * .75, 8, caps='t')
        else: m('matte#c8c0c8' if i else 'matte#a8b8c0'); m.cyl(x, .005, z, .064, h * .6, 8, caps='t')
        m('brass'); m.cyl(x, h, z, .074, .025, 10)


def coil_(m, R, r, n, t, spec):
    m(spec); k = np.linspace(0, n * TAU, int(n * 14) + 1); ph = R.uniform(0, 6)
    rr = r * (1 + .08 * np.sin(k * .7 + ph)) - t * 1.5 * np.sin(k * .5)
    P = np.c_[rr * np.cos(k), t + k / TAU * t * 1.7, rr * np.sin(k)]
    m.tube(np.vstack([P, [[r + .04, t, .12], [r + .18, t, .2], [r + .3, t, .14]]]), t, 5)


@C('cable', 'metal', size=.5)
def cable(m, R):
    coil_(m, R, .18, 3 if m.v == 'a' else 2, .012, 'rubber#1a1a1a' if m.v == 'a' else 'rubber#5a2a1a')
    with m.at(.48, .02, .14, ry=.4): m('bakelite#2a2018'); m.rod((0, 0, 0), (.06, 0, 0), .02, 8); m('brass'); [m.rod((.06, 0, s * .008), (.08, 0, s * .008), .003, 4) for s in (-1, 1)]


@C('coil', 'cloth', size=.5)
def coil(m, R): coil_(m, R, .2, 4 if m.v == 'a' else 3, .016, 'carpet#8a7a58' if m.v == 'a' else 'carpet#6a5a48')


# ------------------------------------------------------------------ underworld
@C('cogs', 'metal', size=.6)
def cogs(m, R):
    for i, (x, z, r) in enumerate(((-.08, -.05, .18), (.2, .14, .11), (-.1, -.04, .09))[:3 if m.v == 'a' else 2]):
        m(MET if i % 2 == 0 else 'brass#8a7448')
        with m.at(x, .04 if i == 2 else 0, z):
            m.exty(teeth_(r, int(6 + r * 30) if m.hi else 8, r * .2), 0, .04, b=0, caps='f', smooth=.95)
            m(PLAIN); m.cyl(0, .04, 0, r * .55, .015, 12, caps='t'); m.disc('medallion', 0, .055, 0, r * .53, 't', 'relief', 12)


@C('scrapmetal', 'metal', size=.7)
def scrapmetal(m, R):
    for i in range(7 if m.hi else 4):
        x, z = spot(R, .22); m(R.choice(['iron#4a4440', MET, PLAIN]))
        with m.at(x, .02 + i * .012, z, ry=R.uniform(0, 3), rz=R.uniform(-.2, .2)):
            L = R.uniform(.15, .3)
            if i % 3 == 0: p = spiral(L, 1.3, 14, 0, 1, L * .3); m.tube(np.c_[p[:, 0], p[:, 0] * 0, p[:, 1]], .015, 5)
            elif i % 3 == 1: m.exty([(-L, -.08), (L, -.05), (L * .6, .08), (-L * .8, .1)], 0, .012, b=0)
            else: m.cb(0, 0, 0, L * 2, .03, .04, b=0)


@C('conduit', 'metal', size=.8)
def conduit(m, R):
    for i in range(3 if m.v == 'a' else 2):
        with m.at(0, .05 + (i == 2) * .08, (i - .5) * .11 if i < 2 else 0, ry=R.uniform(-.15, .15)):
            m(PLAIN); m.rod((-.4, 0, 0), (.4, 0, 0), .05, 8, caps=''); m('matte#050505'); m.rod((-.36, 0, 0), (.36, 0, 0), .049, 8)
            m(EDGE); [m.rod((x, 0, 0), (x + .04, 0, 0), .06, 8) for x in (-.3, .26)]


@C('canister', 'metal', size=.4)
def canister(m, R):
    with (lying(m, .25, 0, .13) if m.v == 'b' else m.at()):
        m(PLAIN); m.lathe([(0, 0), (.12, 0), (.13, .05), (.13, .12), (0, .12)], 10); m.lathe([(0, .38), (.13, .38), (.12, .45), (.04, .5), (0, .52)], 10)
        m('lume#2090b0' if m.v == 'a' else 'lume#a06020'); m.cyl(0, .12, 0, .09, .26, 8, caps='')
        m(EDGE); [m.rod((.12 * math.cos(a), .12, .12 * math.sin(a)), (.12 * math.cos(a), .38, .12 * math.sin(a)), .01, 4, caps='') for a in np.linspace(0, TAU, 4, endpoint=False)]


@C('bolts', 'metal', size=.3)
def bolts(m, R):
    for i in range(9 if m.hi else 5):
        x, z = spot(R, .14); m('steel#6a6c70' if i % 2 else 'brass#8a7448')
        with m.at(x, .012, z, ry=R.uniform(0, 6)):
            if i % 3: m.rod((0, 0, 0), (.05, 0, 0), .006, 5); m.rod((-.012, 0, 0), (0, 0, 0), .012, 6)
            else: m.cyl(0, -.012, 0, .014, .012, 6)
