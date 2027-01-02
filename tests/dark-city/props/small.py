"""Small things for tables, walls and floors."""
from joinery import *
from rooms import bottle as bottle_, tumbler, hat
from hero import moving, guidebook_, syringe_

K = lambda kind, **k: dict(pack='small', kind=kind, **k)


# ------------------------------------------------------------------ machines
@prop(v=PPG + ('cathedral',), sfx='radioOn', on=0, **K('wood'))
def radio(m):
    if m.v == 'cathedral':
        out = [(-.16, 0), (.16, 0), (.16, .12)] + [(x, y) for x, y in spline([(.16, .12), (.12, .22), (0, .28)], 5)[1:]] + [(-x, y) for x, y in spline([(.16, .12), (.12, .22), (0, .28)], 5)[::-1][1:]]
        m('*wood#5a3420'); m.ext(out, -.1, .09, b=.012); m.box(-.17, 0, -.1, .17, .025, .1)
        inner = [(-.1, .11), (.1, .11)] + [tuple(p) for p in spline([(.1, .13), (.07, .2), (0, .245), (-.07, .2), (-.1, .13)], 4)]
        m.shape('cloth', inner, .0905, 'weave')
        for x in (-.05, 0, .05): m.box(x - .006, .11, .09, x + .006, .24 - abs(x) * .6, .096, b=0)
        m.disc('radio', 0, .065, .0905, .032, 'f', 'lit')
        m('bakelite#3a2414')
        for x in (-.1, .1): m.knob(x, .06, .09, .014)
        m.light((0, .07, .2), '#ffb060', 1, 2); return
    body = m.pick('*wood#6a4a30', '*bakelite#c8a868', '*polish#4a2416'); m(body)
    if m.k == 1:  # moulded cream set
        m.ext(rrect(.4, .26, .07, 5, 0, .14), -.1, .09, b=.015)
        m.ext(rrect(.36, .03, .012, 2, 0, .265), -.03, .03, b=.005)
        m('bakelite#3a2a18'); m.cb(0, 0, 0, .34, .012, .16)
        m.pic('cloth', -.06, .15, .09, .22, .17, 'f', 'weave')
        m(body); m.frame(-.18, .055, .06, .245, .088, .1, .014)
        for i in range(6): x = -.15 + i * .036; m.box(x - .005, .065, .09, x + .005, .235, .098, b=0)
        with m.at(.125, .15, .09, rx=H): m.lathe([(.068, 0), (.068, .008), (.06, .012)], 28)
        m.disc('radio', .125, .15, .1, .06, 'f', 'lit', 28)
        m('bakelite#e8dcc0')
        with m.at(.125, .15, .1, rx=H): m.lathe([(.02, 0), (.02, .012), (.015, .016), (0, .017)], 14)
        for x in (-.12, -.06, 0): m.knob(x, .035, .09, .011)
    else:
        m.box(-.2, .01, -.1, .2, .28, .09, b=.02 if m.grand else .006, seg=2 if m.grand else 1)
        m('matte#1a1410'); m.cb(0, 0, 0, .36, .012, .16)
        m.pic('cloth', 0 if m.poor else -.08, .175 if m.poor else .145, .09, .32 if m.poor else .18, .15 if m.poor else .2, 'f', 'weave')
        m(body)
        if m.poor:
            for i in range(5): y = .11 + i * .032; m.box(-.165, y, .09, .165, y + .012, .098, b=0)
            m.disc('radio', 0, .058, .0905, .036, 'f', 'lit')
            m('bakelite#2a1a10')
            for x in (-.11, .11): m.knob(x, .058, .09, .016)
        else:
            m('brass'); m.frame(-.18, .035, .02, .255, .088, .098, .01)
            for i in range(4): x = -.14 + i * .04; m.box(x - .004, .04, .09, x + .004, .25, .096, b=0)
            m.disc('radio', .105, .17, .0905, .065, 'f', 'lit', 28)
            m('brass')
            with m.at(.105, .17, .09, rx=H): m.ring(0, .003, 0, .067, .005, 28, 5)
            m('bakelite#d8ccb0')
            for x in (.07, .14): m.knob(x, .06, .09, .015)
    m.pic('vents', 0, .14, -.1, .25, .12, 'b', 'inlay', c='#6a5a48')
    m.light((.08, .12, .2), '#ffb060', 1, 2)


def hands(m, x, y, z, r, mat='bakelite#121010', sec=False):
    """Clock hands at (x, y, z) facing +Z; `t` is the time in hours."""
    m(mat)
    with m.part('hour', (x, y, z), hand=12): m.ext([(x - r * .05, y - r * .12), (x + r * .05, y - r * .12), (x + r * .07, y + r * .35), (x, y + r * .55), (x - r * .07, y + r * .35)], z, z + r * .02, b=0)
    with m.part('minute', (x, y, z), hand=1): m.ext([(x - r * .035, y - r * .15), (x + r * .035, y - r * .15), (x + r * .04, y + r * .6), (x, y + r * .85), (x - r * .04, y + r * .6)], z + r * .025, z + r * .04, b=0)
    if sec:
        with m.part('second', (x, y, z), hand=1 / 60):
            m('paint#8a1a14'); m.box(x - r * .01, y - r * .2, z + r * .045, x + r * .01, y + r * .88, z + r * .055, b=0)
    m('brass'); m.ball(x, y, z + r * .05, r * .06, 8, sz=.6)


@prop(v=PPG + ('station',), sfx='clockTick', t=11.92, **K('wood'))
def clockWall(m):
    """`t` is the time in hours (11.92 is five to twelve)."""
    c = .2
    if m.grand:
        m('*gilt')
        with m.at(0, c, 0, rx=H): m.lathe([(.15, 0), (.16, .03), (.15, .06), (.135, .06), (.13, .04)], 32)
        for i in range(24 if m.hi else 12):
            a = i / (24 if m.hi else 12) * TAU; L = .2 if i % 2 == 0 else .18
            m.ext([(math.cos(a - .08) * .15, c + math.sin(a - .08) * .15), (math.cos(a) * L, c + math.sin(a) * L), (math.cos(a + .08) * .15, c + math.sin(a + .08) * .15)], .01, .025, b=0)
        r = .132
    else:
        body = {'plain': '*wood#5a3420', 'poor': '*paint#6a6a60', 'station': '*enamel#1c1c1c'}[m.v]; m(body)
        seg = 8 if m.poor else 36
        k = 1.08 if m.poor else 1
        with m.at(0, c, 0, rx=H), m.at(ry=PI / 8 if m.poor else 0): m.lathe([(0, 0), (.2 * k, 0), (.2 * k, .05), (.19 * k, .075), (.17 * k, .078), (.162, .045)], seg, sharp=.5 if not m.poor else 2)
        if m.k == 1 and m.v == 'plain':
            m('brass')
            with m.at(0, c, 0, rx=H): m.ring(0, .07, 0, .166, .006, 36, 5)
        r = .163 if not m.poor else .158
    m.disc('clock2' if m.grand else 'clock', 0, c, .045 if not m.grand else .04, r, 'f', 'gloss', 32, c='#d8ccb0' if m.poor else None)
    hands(m, 0, c, .048, r, sec=m.v == 'station')
    m('glass')
    with m.at(0, c, .066, rx=H): m.lathe([(r, 0), (0, .006)], 28)


@prop(v=PPG, sfx='clockTick', t=11.92, **K('wood'))
def clockGrand(m):
    body = wood(m, 'worn#5a4434', 'wood#5a3420', 'polish#3a1a10'); m(body)
    m.cb(0, 0, 0, .5, .1, .32); m.cb(0, .1, 0, .46, .42, .29); m.cb(0, .52, 0, .42, .04, .27)
    m.panel(-.17, .15, .17, .47, .145, .04)
    carcass(m, .36, .56, 1.42, .24, .025)
    m.cb(0, 1.42, 0, .42, .04, .28); m.cb(0, 1.46, 0, .46, .44, .28)
    if m.poor: m.cb(0, 1.9, 0, .52, .06, .33); m.ext([(-.24, 1.96), (.24, 1.96), (0, 2.1)], -.14, .14)
    else:
        cornice(m, .46, .28, 1.9, .06, .04)
        for s in (-1, 1):
            m.ext([(s * .26, 1.96), (s * .06, 1.96)] + [(s * x, y) for x, y in spline([(.06, 2.04), (.12, 2.05), (.2, 2.0), (.26, 1.98)], 3)], .1, .16)
            m.cyl(s * .21, 1.46, .15, .018, .44, 10)
            m.cyl(s * .17, .56, .13, .015, .86, 8)
        m('brass')
        for s in (-1, 1): finial(m, s * .24, 1.97, .13, .02)
        finial(m, 0, 1.96, .1, .04)
    m.pic('clock2' if not m.poor else 'clock', 0, 1.68, .14, .34, .34, 'f', 'inlay')
    hands(m, 0, 1.68, .143, .16)
    m(body)
    with m.part('door', (-.16, .6, .12), rot=(0, -1.7, 0)):
        m.frame(-.16, .6, .16, 1.39, .11, .13, .04)
        m('glass'); m.quad((-.12, .64, .12), (.12, .64, .12), (.12, 1.35, .12), (-.12, 1.35, .12), sub=0)
    with m.part('pendulum', (0, 1.4, 0), swing=(0, 0, .1, 2.0)):
        m('brass'); m.rod((0, 1.4, 0), (0, .85, 0), .006, 5)
        with m.at(0, .82, 0, rx=H): m.lathe([(0, -.015), (.08, 0), (0, .02)], 20)
    m('brass#a08040')
    for s in (-1, 1): m.cyl(s * .09, 1.05 + s * .05, -.05, .025, .16, 10); m.rod((s * .09, 1.2, -.05), (s * .09, 1.4, -.05), .002, 3)
    m('glass'); m.quad((-.17, 1.51, .16), (.17, 1.51, .16), (.17, 1.85, .16), (-.17, 1.85, .16), sub=0)


@prop(v=('plain', 'poor'), sfx='click', fit='soft', **K('metal'))
def typewriter(m):
    """`t` moves the carriage along."""
    body = '*enamel#161616' if m.k else '*paint#4a5048'; m(body)
    side = [(.17, .01), (.17, .04), (.15, .05), (.03, .09), (-.01, .15), (-.16, .15), (-.17, .01)]
    for s in (-1, 1): m.extx(side, s * .15, s * .165, b=.004)
    m.box(-.15, .01, -.17, .15, .03, .17); m.box(-.15, .03, -.17, .15, .14, -.15); m.box(-.15, .03, .155, .15, .045, .17)
    m.box(-.15, .03, -.15, .15, .1, .0)
    # type basket
    m('steel#6a6a6a')
    if m.hi:
        for i in range(22):
            a = lerp(-1.3, 1.3, i / 21); m.beam((.09 * math.sin(a), .14, -.07 + .07 * math.cos(a)), (.02 * math.sin(a), .105, -.07 + .01 * math.cos(a)), .004, .006, b=0)
    m(body)
    for s in (-1, 1): m.exty([(s * .15, .0), (s * .11, .0), (s * .08, -.06), (s * .15, -.15)], .1, .15, b=.004)
    m('bakelite#1a1a1a')
    for s in (-1, 1): m.cyl(s * .12, .15, -.04, .025, .012, 14); m('chrome'); m.cyl(s * .12, .162, -.04, .006, .006, 6); m('bakelite#1a1a1a')
    # keys
    rows = [9, 10, 9, 7]
    if m.hi:
        for r, n in enumerate(rows):
            z = .045 + r * .027; y = .1 - r * .012
            for i in range(n):
                x = (i - (n - 1) / 2) * .024 + (r % 2) * .004
                m('steel#808080'); m.cyl(x, .03, z, .002, y - .03, 4, caps='')
                m('chrome#b0b0a8'); m.cyl(x, y, z, .0095, .005, 10, caps='t')
                m('bakelite#1a1816' if m.k else 'bakelite#c8c0a0'); m.cyl(x, y + .005, z, .0078, .0008, 10, caps='t')
    else:
        with m.at(0, .082, .085, rx=.42): m.pic('typekeys', 0, 0, 0, .25, .11, 't', 'gloss')
    m('bakelite#1a1a1a'); m.box(-.07, .05, .145, .07, .058, .158, b=.002)
    # carriage
    with m.part('carriage', (0, .16, -.11), by='t', move=(-.06, 0, 0)):
        with m.at(.03, 0, 0):
            m(body); m.box(-.17, .14, -.15, .17, .155, -.08)
            m('rubber#1a1a1a'); m.rod((-.14, .17, -.11), (.14, .17, -.11), .02, 14)
            m('bakelite#1a1a1a')
            for s in (-1, 1): m.rod((s * .14, .17, -.11), (s * .175, .17, -.11), .016, 12)
            m('chrome'); m.tube(bend([(-.15, .18, -.1), (-.16, .19, -.06), (-.15, .19, -.02)], .01), .004, 5); m.rod((-.12, .19, -.095), (.12, .19, -.095), .003, 5)
            u, v = np.meshgrid(np.linspace(0, 1, 3), np.linspace(0, 1, 6))
            G = np.stack([(u - .5) * .21, .17 + v * .045, -.092 - v * .02 - v ** 2 * .06], -1)
            m('print'); m.grid(G, (0, .3, 1), tile=arect('typed', (0, .55, 1, 1)))
            m('paper'); m.grid(G, (0, -.3, -1))
    m('rubber')
    for sx in (-1, 1):
        for sz in (-1, 1): m.cyl(sx * .14, 0, sz * .14, .012, .012, 6)


@prop(v=PPG, fit='soft', **K('metal'))
def fan(m):
    """`on` spins the blades and swings the head."""
    body = m.pick('*paint#5a5e58', '*enamel#2a3a30', '*brass#b08c48'); m(body)
    m.lathe([(0, 0), (.12, 0), (.12, .015), (.09, .035), (.03, .05), (.02, .07)], 24, 0, 0, -.02, sz=1.2)
    m.tube(bend([(0, .06, -.02), (0, .16, -.04), (0, .2, -.05)], .03), .016, 10)
    m('bakelite'); m.knob(0, .035, .06, .012, 't')
    cy = .275
    with m.part('head', (0, .2, -.05), swing=(0, .6, 0, 9)):
        m(body); m.cyl(0, .19, -.05, .018, .06, 8)
        with m.at(0, cy, -.05, rx=H): m.lathe([(0, -.1), (.03, -.095), (.055, -.06), (.06, -.02), (.05, .02), (.02, .03)], 20)
        cage = 'chrome#a8a8a0' if m.k else 'steel#6a6a68'
        with m.part('blades', (0, cy, 0), spin=(0, 0, 14)):
            m('brass#b89858' if m.k != 1 else 'steel#9a9a98')
            with m.at(0, cy, 0, rx=H): m.lathe([(.02, -.02), (.022, .01), (.012, .025), (0, .028)], 12)
            for i in range(4):
                with m.at(0, cy, 0, rz=i * H), m.at(ry=.45):
                    u, v = np.meshgrid(np.linspace(-1, 1, 5), np.linspace(0, 1, 6))
                    w = .012 + .05 * np.sin(np.minimum(v * 1.05, 1) * PI) ** .6
                    m.grid(np.stack([u * w + .01 * v, .015 + v * .135, .008 * u * u], -1), (0, 0, 1), both=True)
        m(cage)
        with m.at(0, cy, 0, rx=H):
            R = .17
            m.ring(0, 0, 0, R, .004, 32, 4)
            for rr, yy in ((.12, .06), (.06, .08), (.12, -.03)): m.ring(0, yy, 0, rr, .002, 24, 3)
            n = 20 if m.hi else 10
            for i in range(n):
                a = i / n * TAU; c, s = math.cos(a), math.sin(a)
                m.tube([(r * c, y, r * s) for r, y in ((.03, .085), (.09, .075), (.15, .04), (R, 0), (.14, -.025), (.06, -.035))], .0018, 3, caps=False)
            m('brass'); m.lathe([(.035, .082), (.03, .09), (0, .094)], 16)


# ------------------------------------------------------------------ paper
def bookstack(m, n=5, w=.2, d=.27, x=0, y=0, z=0, cover=None, jit=.25):
    for i in range(n):
        h = m.rng.uniform(.028, .045); k = 1 - i * .05
        book(m, x + m.rng.uniform(-.01, .01), y, z + m.rng.uniform(-.01, .01), w * k, h, d * k, ry=H + m.rng.uniform(-jit, jit) + (PI if i % 2 else 0), cover=cover if i == n - 1 else None)
        y += h
    return y


UPRIGHT = np.array([[0, 1, 0], [0, 0, -1], [-1, 0, 0.]])  # stands a book with its spine toward +Z


def openbook(m, w=.3, d=.21, tile='bookpage', c='#5a1e1a'):
    m('leather', c); m.box(-w / 2 - .005, 0, -d / 2 - .005, w / 2 + .005, .004, d / 2 + .005, b=0)
    u, v = np.meshgrid(np.linspace(0, 1, 13), np.linspace(0, 1, 2))
    Y = .006 + .018 * np.sin(np.abs(u - .5) * 2 * PI * .8 + .15) ** .7
    G = np.stack([(u - .5) * w, Y, (.5 - v) * d], -1)
    m('print'); m.grid(G, (0, 1, 0), tile=tile)
    m('pages')
    for j in (0, 1):
        E = G[j]; m.grid([E * [1, 0, 1] + [0, .004, 0], E], (0, 0, 1 if j == 0 else -1))
    for i in (0, -1): m.face4(G[0, i] * [1, 0, 1] + [0, .004, 0], G[1, i] * [1, 0, 1] + [0, .004, 0], G[1, i], G[0, i], (1 if i else -1, 0, 0))


@prop(v=PPG + ('open', 'guide', 'ledger', 'row'), sfx='page', **K('paper'))
def books(m):
    if m.v == 'open': return openbook(m)
    if m.v == 'ledger': return openbook(m, tile='ledger', c='#1f3326')
    if m.v == 'guide': return guidebook_(m)
    if m.v == 'row':
        x = -.14
        for i in range(7):
            h = m.rng.uniform(.03, .045); bh = .2 if i == 2 else m.rng.uniform(.16, .2)
            with m.at(x, 0, 0, R=UPRIGHT): book(m, .075, 0, 0, .15, h, bh)
            x += h + .002
        return
    if m.poor:
        y = 0
        for i, h in enumerate((.05, .04, .05, .03, .03)):
            book(m, m.rng.uniform(-.01, .01), y, 0, .2 - i * .008, h, .27 - i * .01, m.rng.choice(['#8a6a40', '#6a7a6a', '#a08a60', '#7a4a3a', '#5a6a7a']), H + m.rng.uniform(-.12, .12), gilt=False); y += h
        return
    y = 0
    for i, h in enumerate((.05, .035, .045, .04, .03)):
        n0 = len(m.pieces); book(m, 0, y, 0, .21 - i * .01, h, .29 - i * .012, ry=H + (i % 2) * PI + m.rng.uniform(-.08, .08), cover='cover' if i == 4 and m.grand else None); y += h
        for p in m.pieces[n0:]:
            if NAMES[p.s] == 'leather': p.tint = True


def ream(m, x, y, z, w, h, d, ry=0, tile='typed', c='#d8d0b8'):
    with m.at(x, y, z, ry=ry):
        n = max(1, int(h / .012)) if m.hi else 1
        for i in range(n):
            with m.at(m.rng.uniform(-.004, .004), i * h / n, m.rng.uniform(-.004, .004), ry=m.rng.uniform(-.03, .03)):
                m('pages', c, m.rng.uniform(.9, 1.05)); m.cb(0, 0, 0, w, h / n, d, b=0, skip='d')
        if tile: m.sheet(tile, 0, h, 0, w, d, m.rng.uniform(-.1, .1), .003)


def folder(m, x, y, z, h=.02, ry=0, c='#b89a64'):
    with m.at(x, y, z, ry=ry):
        m('card', c); m.cb(0, 0, 0, .31, .002, .24, b=0); m.cb(0, h - .002, 0, .31, .002, .24, b=0); m.cb(-.155, 0, 0, .004, h, .24, b=0)
        m.cb(m.rng.uniform(-.08, .08), h - .002, -.128, .08, .002, .016, b=0)
        m('pages#d8d0b8'); m.cb(.004, .002, 0, .29, h - .004, .225, b=0, skip='td')


@prop(v=('plain', 'news', 'letters', 'evidence', 'map', 'drawing', 'postcard', 'music'), sfx='paper', **K('paper'))
def papers(m):
    v = m.v
    if v == 'news':
        ream(m, 0, 0, 0, .3, .04, .24, 0, None, '#c8c0a8')
        with m.at(0, .04, 0, ry=H): m.sheet('news', 0, 0, 0, .26, .33, .05, .012)
        return
    if v == 'map': return m.sheet('citymap', 0, 0, 0, .35, .28, 0, .01)
    if v == 'drawing': return m.sheet('drawing', 0, 0, 0, .21, .27, 0, .006)
    if v == 'postcard': return m.sheet('postcard', 0, 0, 0, .14, .093, 0, .001, 'gloss')
    if v == 'music':
        for i in range(3): m.sheet('music', (i - 1) * .06, i * .003, 0, .21, .27, (i - 1) * .2, .004)
        return
    if v == 'letters':
        for i in range(6):
            with m.at(m.rng.uniform(-.07, .07), i * .006, m.rng.uniform(-.05, .05), ry=m.rng.uniform(-.6, .6)):
                m('paper', m.rng.choice(['#d8c8a0', '#c8b890', '#e0d8c0'])); m.cb(0, 0, 0, .2, .005, .12, b=0); m.pic('envelope', 0, .005, 0, .2, .12, 't')
        m.sheet('letter', .03, .037, 0, .2, .26, .3, .006); return
    ream(m, -.03, 0, 0, .27, .035, .21, .05, None)
    tiles = ['form', 'typed', 'fingerprint'] if v == 'evidence' else ['form', 'letter', 'typed']
    for i, t in enumerate(tiles):
        with m.at(.0 + i * .02, .036 + i * .004, 0, ry=H + (i - 1) * .18): m.sheet(t, 0, 0, 0, .21, .27, 0, .005)
    if v == 'evidence': m.sheet('ph_man', .1, .052, .05, .1, .125, -.3, .002, 'gloss')


@prop(v=('plain', 'poor', 'box', 'tray'), sfx='paper', fit='soft', **K('paper'))
def files(m):
    if m.v == 'box':
        m('*card#8a7458'); m.cb(0, 0, 0, .34, .22, .29); m('card#7a6448'); m.cb(0, .2, 0, .35, .05, .3, b=.004)
        m.pic('tag', 0, .12, .145, .14, .07); m('matte#151210'); m.cc(0, .05, .145, .08, .025, .002, b=0); return
    if m.v == 'tray':
        for i in range(3):
            y = i * .085; m('*oak#7a5a3a'); m.cb(0, y, 0, .34, .01, .28); m.cb(0, y, -.135, .34, .06, .01)
            for s in (-1, 1): m.cb(s * .165, y, 0, .01, .06 if i < 2 else .04, .28); m.cb(s * .165, y, -.13, .012, .085 if i < 2 else .06, .012)
            ream(m, 0, y + .01, .005, .28, .03 + i * .005, .22, 0, ['form', 'typed', 'letter'][i])
        return
    y = 0
    for i in range(9):
        h = .027 if i < 8 else .03; j = .25 if m.poor else .1
        folder(m, m.rng.uniform(-.01, .01), y, .005, h, m.rng.uniform(-j, j) * .6, m.rng.choice(['#b89a64', '#a88a58', '#c0a470', '#8a7a5a' if m.poor else '#b09060'])); y += h
    with m.at(0, y, 0, ry=H): m.pic('folder', 0, 0, 0, .23, .3, 't')
    if not m.poor:
        m('cloth#7a2a24'); m.box(-.01, 0, -.13, .01, y + .002, .135, b=0, skip='d')


PAINTINGS = {'plain': 'p_moon', 'poor': 'p_fish', 'grand': 'p_lady', 'gent': 'p_gent', 'sea': 'p_sea', 'flowers': 'p_flowers', 'city': 'p_expr', 'map': 'citymap'}


@prop(v=tuple(PAINTINGS), **K('wood'))
def frame(m):
    t = PAINTINGS[m.v]; w, h = .6, .75
    if m.v == 'map': w, h = .75, .6
    R4 = [(-w / 2, 0), (w / 2, 0), (w / 2, h), (-w / 2, h)]
    if m.poor or m.v in ('city', 'map'):
        b = .03; m('*worn#4a3a2c' if m.poor else '*polish#1a1410'); m.mould(R4, [(0, 0), (0, .03), (.006, .036), (b, .03), (b, .015)])
    elif m.grand or m.v == 'gent':
        b = .08; m('*gilt'); m.mould(R4, [(0, 0), (0, .02), (.012, .04), (.03, .036), (.045, .026), (.06, .03), (.07, .022), (b, .012)])
        if m.hi:
            for sx in (-1, 1):
                for y in (.035, h - .035): m.ball(sx * (w / 2 - .035), y, .034, .022, 8, sz=.3)
    else:
        b = .055; m('*wood#4a2c1a'); m.mould(R4, [(0, 0), (0, .025), (.01, .038), (.025, .034), (b - .01, .022), (b, .024), (b, .014)])
        m('brass#a88848'); m.frame(-w / 2 + b, b, w / 2 - b, h - b, .014, .02, .008, b=0)
    m('card#5a4a38'); m.box(-w / 2 + .01, .01, 0, w / 2 - .01, h - .01, .012, b=0, skip='f')
    if m.poor:
        m('paper#c8bca0'); m.quad((-w / 2 + b, b, .014), (w / 2 - b, b, .014), (w / 2 - b, h - b, .014), (-w / 2 + b, h - b, .014), sub=0); b += .05
    m.pic(t, 0, h / 2, .0145, w - 2 * b, h - 2 * b, 'f', 'print' if m.v in ('map', 'poor') else 'inlay')


PHOTOS = {'plain': 'ph_woman', 'poor': 'ph_couple', 'grand': 'ph_wed', 'man': 'ph_man', 'family': 'ph_fam'}


@prop(v=tuple(PHOTOS), **K('glass'))
def photo(m):
    fr = {'poor': '*wood#5a3a24', 'grand': '*brass#c8a050', 'man': '*wood#2a1a12'}.get(m.v, '*chrome#b0aca0')
    with m.at(0, .004, .035, rx=-.2):
        w, h, b = .18, .222, .022
        m(fr); m.mould([(-w / 2, 0), (w / 2, 0), (w / 2, h), (-w / 2, h)], [(0, -.012), (0, 0), (.006, .005), (.014, .002), (b, .003), (b, -.004)])
        m.pic(PHOTOS[m.v], 0, h / 2, -.004, w - 2 * b, h - 2 * b, 'f', 'gloss')
        m('velvet#2a2024'); m.box(-w / 2 + .004, .004, -.014, w / 2 - .004, h - .004, -.006, b=0)
    m('velvet#2a2024'); m.beam((0, .15, -.005), (0, .003, -.05), .04, .006)


# ------------------------------------------------------------------ tableware
BOTTLES = {'plain': (1, '#4a2408', 'lab_whisky'), 'wine': (0, '#14200f', 'lab_wine'), 'green': (1, '#1e3a24', 'lab_wine'), 'poor': (0, '#3a2a14', None), 'grand': (3, '#6a3a10', None), 'chem': (2, '#3a1c08', 'lab_chem'), 'milk': (2, '#e8e4d8', None), 'beer': (0, '#2e1808', 'lab_whisky')}


def bottle2(m, kind=1, c='#4a2408', label='lab_whisky', h=.3, r=.04, seg=16):
    """A finer bottle than the one on bar shelves."""
    if kind == 3:  # cut-glass decanter
        m('glass#e8f0f0'); m.lathe([(0, 0), (r, 0), (r * 1.1, .01), (r * 1.1, h * .5), (r * .4, h * .65), (r * .35, h * .8), (r * .5, h * .82)], 12, sharp=.9)
        m('dark', c); m.lathe([(0, .012), (r * 1.0, .012), (r * 1.0, h * .38), (0, h * .38)], 12)
        m('glass#e8f0f0'); m.lathe([(r * .3, h * .78), (r * .3, h * .85), (r * .7, h * .92), (0, h)], 8, sharp=2); return
    if kind == 4:
        m('porcelain', c); m.lathe([(0, 0), (r, 0), (r, h * .55), (r * .6, h * .8), (r * .55, h * .95), (r * .6, h), (0, h)], seg); return
    P = {0: [(0, 0), (r * .9, 0), (r, .03), (r, .6), (r * .92, .67), (r * .6, .75), (r * .36, .82), (r * .34, .96), (r * .4, .97), (r * .4, 1), (0, 1)],
         1: [(0, 0), (r * .95, 0), (r, .02), (r, .62), (r * .95, .68), (r * .7, .73), (r * .38, .77), (r * .36, .93), (0, .93)],
         2: [(0, 0), (r * .95, 0), (r, .03), (r, .6), (r * .85, .72), (r * .5, .8), (r * .48, .92), (r * .55, .93), (r * .55, 1), (0, 1)]}[kind]
    with m.use('*dark', c): m.lathe([(a, b * h) for a, b in P], seg)
    if label: m.wrap(label, 0, h * .18, 0, r + .0008, h * .32, -1.3, 1.3, seg=10)
    if kind == 0:
        with m.use('paint#5a1414'): m.lathe([(r * .37, h * .86), (r * .37, h * .955), (r * .42, h * .965), (r * .42, h * 1.003), (0, h * 1.003)], seg)
    elif kind == 1:
        with m.use('brass#a08040'): m.cyl(0, h * .9, 0, r * .42, h * .1, seg, b=.002)
    else:
        with m.use('oak#a08058'): m.cyl(0, h * .97, 0, r * .4, h * .08, 8, r * .45)


@prop(v=tuple(BOTTLES), sfx='glassBreak', **K('glass'))
def bottle(m):
    k, c, l = BOTTLES[m.v]
    if m.v == 'milk': return bottle2(m, 4, c, None, .28, .044)
    if m.v == 'chem': return bottle2(m, 2, c, l, .26, .044)
    bottle2(m, k, c, l, .3, .04 if k == 3 else .044 if k else .042)


def cup_(m, kind='plain', saucer=True, fill=True):
    por = {'poor': '*enamel#c8c4b4', 'mug': '*porcelain#d8d4c8'}.get(kind, '*porcelain#ece8dc')
    y = 0
    if saucer and kind != 'mug':
        m(por); m.lathe([(0, .002), (.028, 0), (.032, .004), (.053, .013), (.055, .016), (.052, .016), (.028, .007), (0, .007)], 24)
        if kind == 'grand': m('brass#d0a850'); m.ring(0, .016, 0, .0535, .0012, 24, 3)
        y = .007
    if kind in ('poor', 'mug'):
        P = [(0, 0), (.036, 0), (.038, .004), (.04, .09), (.037, .09), (.035, .008), (0, .008)]; top, fr, hr = .09, .0375, .04
    else:
        P = [(0, 0), (.022, 0), (.024, .006), (.036, .03), (.043, .07), (.044, .085), (.041, .085), (.034, .032), (.02, .01), (0, .01)]; top, fr, hr = .085, .04, .042
    m(por); m.lathe(P, 20, 0, y)
    m.tube(spline([(.0 + hr - .003, y + top * .8, 0), (hr + .016, y + top * .82, 0), (hr + .02, y + top * .55, 0), (hr - .008, y + top * .3, 0)], 4), .0045, 6)
    if kind == 'poor': m('enamel#1e2a4a'); m.ring(0, y + top, 0, .0385, .0022, 20, 4)
    if kind == 'grand': m('brass#d0a850'); m.ring(0, y + top, 0, .0425, .0018, 20, 3)
    if fill: m.disc('coffee', 0, y + top - .014, 0, fr, 't', 'gloss', 20)


@prop(v=('plain', 'poor', 'grand', 'mug', 'glass', 'wine'), **K('ceramic'))
def cup(m):
    if m.v == 'glass': return tumbler(m, 0, 0, 0, .04, .1)
    if m.v == 'wine':
        m('glass#e8f0f0'); m.lathe([(0, 0), (.035, 0), (.035, .003), (.005, .01), (.004, .08), (.03, .11), (.04, .14), (.034, .18)], 16)
        m('porcelain#3a0610'); m.lathe([(0, .085), (.027, .11), (.036, .135), (0, .135)], 14); return
    with m.at(-.006 if m.v != 'mug' else -.01, 0, 0): cup_(m, m.v, saucer=m.v != 'mug')


@prop(v=PPG + ('meal', 'stack'), **K('ceramic'))
def plate(m):
    def one(y, t):
        m('*porcelain#e8e4d8'); m.lathe([(0, .003), (.07, 0), (.075, .004), (.1, .012), (.13, .026), (.128, .029)], 28, 0, y)
        u0, v0, u1, v1 = arect(t); a = np.linspace(0, TAU, m.n(28, 12) + 1)
        G = np.array([[(r * math.cos(q), y + h, r * math.sin(q)) for q in a] for r, h in ((0, .008), (.075, .008), (.1, .016), (.128, .029))])
        uv = np.stack([(u0 + u1) / 2 + G[..., 0] / .13 * (u1 - u0) / 2, (v0 + v1) / 2 - G[..., 2] / .13 * (v1 - v0) / 2], -1)
        m('gloss'); m.grid(G, (0, 1, 0), uv=uv)
    t = 'china' if m.v in ('grand', 'meal') else 'china2'
    if m.v == 'stack':
        for i in range(6): one(i * .012, t)
        return
    one(0, t)
    if m.v == 'meal':
        m('matte#6a3a20'); m.blob(-.02, .02, .01, .09, .025, .07, .7, .1, 12)
        m('wax#d8c890'); m.blob(.04, .022, -.03, .06, .03, .055, .9, .15, 10)
        m('leaf#4a7a2a')
        for i in range(10): m.ball(.03 + m.rng.uniform(-.02, .02), .013, .04 + m.rng.uniform(-.02, .02), .006, 5)


def butt(m, x, y, z, ry=0, L=.03):
    with m.at(x, y + .004, z, ry=ry):
        with m.use('paper#d8d0c0'): m.rod((-L / 2, 0, 0), (L / 2, 0, 0), .004, 5)
        with m.use('paper#b08050'): m.rod((-L / 2 - .0005, 0, 0), (-L / 2 + .012, 0, 0), .0042, 5)
        with m.use('matte#4a4844'): m.rod((L / 2, 0, 0), (L / 2 + .004, 0, 0), .0038, 5)


@prop(v=PPG, **K('glass'))
def ashtray(m):
    body = m.pick('*steel#7a7a78', '*dark#6a3a10', '*porcelain#e8e4d8'); m(body)
    seg = 8 if m.k == 1 else 24
    m.lathe([(0, 0), (.065, 0), (.075, .01), (.075, .032), (.07, .036), (.055, .036), (.048, .012), (0, .01)], seg, sharp=2 if seg == 8 else .5)
    if m.grand: m('brass#d0a850'); m.ring(0, .036, 0, .062, .003, 24, 4)
    m('matte#6a6864'); m.lathe([(.046, .012), (.02, .018), (0, .02)], 12)
    for i in range(5 if m.k < 2 else 2): butt(m, m.rng.uniform(-.025, .025), .014 + i * .003, m.rng.uniform(-.025, .025), m.rng.uniform(0, 6))
    butt(m, .055, .03, 0, .2, .04)


def flower(m, x, y, z, r=.03, c='#a01820', d=(0, 1, 0)):
    with m.along(d, x, y, z), m.use('leaf', c):
        n = 8 if m.hi else 5; a = np.linspace(0, TAU, n * 2 + 1)
        for k, (rr, hh) in enumerate(((1, .5), (.7, .8), (.4, 1.0)) if m.hi else ((1, .6),)):
            pet = 1 + .18 * np.cos(a * 5 + k)
            G = [[(r * rr * q * math.cos(t) * (p if q > .5 else 1), r * hh * q * q + r * .1 * k, r * rr * q * math.sin(t) * (p if q > .5 else 1)) for t, p in zip(a, pet)] for q in (0.05, .6, 1)]
            with m.tone(1 - k * .15): m.grid(G, (0, 1, 0), both=True)


def bladeleaf(m, L, W, tile='leaf', droop=.4, c=None, n=5):
    """A leaf growing from the origin along +Z and arching down."""
    u, v = np.meshgrid(np.linspace(-1, 1, 3), np.linspace(0, 1, m.n(n, 3) + 1))
    G = np.stack([u * W / 2, L * (.5 * v - droop * v * v) + np.abs(u) * W * .12, v * L * .9], -1)
    m('cutout', c); m.grid(G, (0, 1, 0), tile=tile)


@prop(v=PPG + ('empty',), sfx='glassBreak', **K('ceramic'))
def vase(m):
    if m.poor:  # jam jar
        m('glass#d0e0d8'); m.lathe([(0, 0), (.045, 0), (.048, .01), (.048, .12), (.04, .14), (.042, .15)], 16); top = .15
        m('water#c0d0c8'); m.cyl(0, .1, 0, .045, .001, 14, caps='t')
    else:
        m('*porcelain#2a4a7a' if m.grand else '*porcelain#6a7a5a'); top = .22
        m.lathe([(0, 0), (.045, 0), (.05, .01), (.075, .07), (.08, .11), (.06, .16), (.03, .19), (.035, .215), (.042, .22), (.036, .22), (.025, .19)], 24)
        if m.grand:
            m('brass#d0a850'); m.ring(0, .012, 0, .051, .004, 24, 4); m.ring(0, .218, 0, .041, .003, 24, 4); m.ring(0, .11, 0, .0805, .003, 24, 3)
    if m.v == 'empty': return
    cols = m.pick(['#d8c040', '#e8e0d0', '#c8a030'], ['#b02a20', '#d8a0a0', '#e0d8c8'], ['#8a0c18', '#a01828', '#e8d8d0'])
    n = 7 if m.hi else 5
    for i in range(n):
        a = i * 2.4; r = 0 if i == 0 else .065; y = .37 if i == 0 else .3 + (i % 3) * .025
        x, z = r * math.cos(a), r * math.sin(a)
        m('leaf#3a5a2a'); m.wire([(x * .1, top - .05, z * .1), (x * .4, top + .04, z * .4), (x, y, z)], .003, 4, 3)
        flower(m, x, y, z, .032 if not m.poor else .025, cols[i % 3], (x * 8, 1, z * 8))
        if i:
            with m.at(x * .3, top + .01, z * .3, ry=H - a + .4, rx=-.3): bladeleaf(m, .1, .045, droop=.5, n=3)


@prop(v=PPG, fit='y', **K('ceramic'))
def plant(m):
    pot = m.pick('*matte#8a4a30', '*porcelain#3a5a50', '*brass#b08c48'); m(pot)
    y0 = .12 if m.grand else 0
    if m.grand:
        for i in range(3):
            a = i * TAU / 3; m.wire([(0, .14, 0), (.12 * math.cos(a), .1, .12 * math.sin(a)), (.16 * math.cos(a), .01, .16 * math.sin(a))], .012, 6)
    m.lathe([(0, 0), (.12, 0), (.17, .28), (.19, .28), (.19, .33), (.165, .33), (.16, .3)], 20, 0, y0)
    m('soot#2a1e14'); m.cyl(0, y0 + .29, 0, .162, .01, 16, caps='t')
    base = y0 + .3
    if m.v == 'plain':  # rubber plant
        m('worn#4a3a28'); m.wire([(0, base, 0), (.02, base + .4, 0), (-.01, base + .78, .02)], [.018, .014, .008], 6)
        N = 26 if m.hi else 14
        for i in range(N):
            t = i / N; a = i * 2.4
            with m.at(0, base + .12 + t * .66, 0, ry=a, rx=-.1 - t * .7): bladeleaf(m, .33 - t * .1, .17, droop=.45, n=4)
    elif m.poor:
        for i in range(20 if m.hi else 10):
            a = i * 2.4; t = (i % 4) / 3
            with m.at(0, base, 0, ry=a): frond(m, lerp(.14, .3, t), lerp(.9, .55, t), .14, 'leaf', .05 + t * .25, '#d0c8a0', .05)
    else:  # palm
        m('worn#5a4a30')
        for i in range(4): a = i * 1.7; m.wire([(0, base, 0), (.03 * math.sin(a), base + .2, .03 * math.cos(a)), (.05 * math.sin(a), base + .35, .05 * math.cos(a))], .012, 5, 3)
        N = 16 if m.hi else 9
        for i in range(N):
            a = i * 2.4; t = i / (N - 1)
            with m.at(0, base + .15 + (1 - t) * .2, 0, ry=a): frond(m, lerp(.2, .3, min(1, t * 1.5)), lerp(.45, .15, t), .26, 'frond', .3 + t * .5, n=7)


def frond(m, reach, rise, W, tile='frond', droop=.4, c=None, r0=.02, n=6):
    """A leaf that climbs `rise` and reaches out `reach` along +Z, its tip falling back by `droop`."""
    u, v = np.meshgrid(np.linspace(-1, 1, 3), np.linspace(0, 1, m.n(n, 3) + 1))
    Y = (1 + droop) * np.sin(v * H) - droop * 1.6 * v ** 3; Y = Y / Y.max() * rise; Z = r0 + (reach - r0) * v ** 1.2
    m('cutout', c); m.grid(np.stack([u * W / 2, Y + np.abs(u) * W * .1, Z - np.abs(u) * W * .1], -1), (0, 1, .3), tile=tile)


# ------------------------------------------------------------------ stores
def crate_(m, w=.8, h=.7, d=.6, mat='*oak#8a6a48', mark=True, live=False):
    t = .02; f = min(.08, h * .14)
    with m.opts(jit=.1):
        m(mat, k=.8); m.box(-w / 2 + t, t * .5, -d / 2 + t, w / 2 - t, h - t, d / 2 - t, b=0)
        m(mat)
        n = max(3, int(h / .14))
        for fc, W, D in (('f', w, d), ('b', w, d), ('r', d, w), ('l', d, w)):
            with m.face(fc, 0, 0, 0), m.at(0, 0, D / 2 - t):
                if m.hi:
                    for i in range(n): m.box(-W / 2 + .01, i * h / n + .004, -.012, W / 2 - .01, (i + 1) * h / n - .004, 0, b=.003, skip='b')
                else: m.quad((-W / 2, 0, 0), (W / 2, 0, 0), (W / 2, h, 0), (-W / 2, h, 0))
                m.frame(-W / 2, 0, W / 2, h, -.005, t, f, skip='b')
                if fc in 'fb': m.beam((-W / 2 + f, f, t / 2), (W / 2 - f, h - f, t / 2), f * .8, t * .8, up=(0, 0, 1))
        with moving(m, live, 'lid', (0, h, -d / 2), rot=(-1.9, 0, 0)):
            m(mat); k = max(3, int(d / .15))
            for i in range(k): m.box(-w / 2 + t, h - t, -d / 2 + t + i * (d - 2 * t) / k + .003, w / 2 - t, h, -d / 2 + t + (i + 1) * (d - 2 * t) / k - .003, b=.003)
    if mark:
        m.pic('stencil', w * .18, h * .3, d / 2 - t, w * .4, w * .4 / 1.5, 'f', 'cutout', lift=.002)
        m.pic('stencil', w / 2 - t, h / 2, 0, d * .6, d * .4, 'r', 'cutout', lift=.002)


@prop(v=('plain', 'poor', 'slatted'), **K('wood'))
def crate(m):
    if m.v == 'slatted':
        m('*oak#9a7a54'); w, h, d = .8, .7, .6
        with m.opts(jit=.12):
            for sx in (-1, 1):
                for sz in (-1, 1): m.cb(sx * (w / 2 - .04), 0, sz * (d / 2 - .04), .05, h, .05)
            for i in range(5):
                y = .02 + i * .14
                for s in (-1, 1): m.box(-w / 2, y, s * d / 2, w / 2, y + .1, s * (d / 2 - .018), b=.003); m.box(s * w / 2, y, -d / 2 + .018, s * (w / 2 - .018), y + .1, d / 2 - .018, b=.003)
            m.box(-w / 2, 0, -d / 2, w / 2, .02, d / 2)
        m('cloth#a08a50'); m.cb(0, .02, 0, .72, .5, .52, b=0); m.heap(0, 0, .74, .54, .16, 10, y=.52)
        return
    crate_(m, mat='*oak#8a6a48' if m.k else '*worn#6a5a48')


def barrel_(m, h=.9, R=.3, mat='*oak#6a4a30', hoop='iron#3a3634'):
    prof = lambda t: R * (.84 + .16 * math.sin(t * PI))
    n = 18 if m.hi else 10
    with m.use(mat):
        if m.hi:
            for i in range(n):
                a0, a1 = i / n * TAU + .006, (i + 1) / n * TAU - .006
                with m.tone(m.rng.uniform(.85, 1.1)): m.lathe([(prof(t), t * h) for t in np.linspace(0, 1, 7)], 2, a0=a0, a1=a1)
            with m.use('matte#1a120c'): m.lathe([(prof(t) - .006, t * h) for t in np.linspace(0, 1, 5)], 12)
        else: m.lathe([(prof(t), t * h) for t in np.linspace(0, 1, 5)], 12)
        m.lathe([(prof(1), h), (prof(1) - .02, h), (prof(1) - .02, h - .03), (0, h - .03)], n); m.lathe([(0, .01), (prof(0), .01)], n)
    with m.use(hoop):
        for t in (.06, .25, .75, .94):
            a, b = t - .025, t + .025; m.lathe([(prof(a), a * h), (prof(a) + .006, a * h), (prof(b) + .006, b * h), (prof(b), b * h)], n + 4)


@prop(v=('plain', 'poor', 'drum'), **K('wood'))
def barrel(m):
    if m.v == 'drum':
        m('*paint#5a2a20'); P = [(0, 0), (.28, 0), (.29, .01), (.285, .03)]
        for y in (.3, .6): P += [(.285, y - .02), (.3, y), (.285, y + .02)]
        m.lathe(P + [(.285, .87), (.29, .89), (.28, .9), (.27, .885), (0, .885)], 24)
        m('steel#6a6a68'); m.cyl(.18, .885, 0, .03, .015, 8); m.meta['kind'] = 'metal'; return
    barrel_(m, mat='*oak#6a4a30' if m.k else '*worn#5a4a3a', hoop='iron#3a3634' if m.k else 'rust#7a6050')


def carton(m, x, y, z, w, h, d, ry=0, c='#9a7a54', flaps=False, label=True):
    with m.at(x, y, z, ry=ry):
        m('*card', c)
        if flaps:
            t = .006; m.cb(0, 0, 0, w, t, d, b=0)
            for s in (-1, 1):
                m.cb(0, 0, s * d / 2, w, h, t, b=0); m.cb(s * w / 2, 0, 0, t, h, d, b=0)
                with m.at(0, h, s * d / 2, rx=s * m.rng.uniform(.5, 1.2)): m.cb(0, 0, 0, w, d * .45, t, b=0)
                with m.at(s * w / 2, h, 0, rz=-s * m.rng.uniform(.4, 1.0)): m.cb(0, 0, 0, t, d * .45, d, b=0)
        else:
            m.cb(0, 0, 0, w, h, d, b=.006)
            m('paper#b8a078'); m.cb(0, h, 0, w + .002, .001, .05, b=0, skip='d')
            for s in (-1, 1): m.cb(s * w / 2, h - .08, 0, .002, .08, .05, b=0)
        if label: m.pic('stencil', w * .1, h * .5, d / 2 + .004, w * .5, w / 3, 'f', 'cutout')


@prop(v=('plain', 'poor', 'open'), **K('paper'))
def boxes(m):
    if m.v == 'open':
        carton(m, 0, 0, 0, .6, .5, .45, flaps=True, label=False); m('paper#c8c0a8'); m.cb(0, .01, 0, .58, .38, .43, b=0); m.heap(0, 0, .6, .45, .15, 10, y=.39); return
    carton(m, -.02, 0, 0, .74, .42, .56, .02)
    carton(m, -.15, .42, -.02, .42, .3, .44, -.08, '#8a6c48')
    carton(m, .22, .42, .04, .28, .24, .36, .1, '#a8885c', label=False)
    m.pic('envelope', .22, .54, .225, .14, .08)
    carton(m, -.12, .72, 0, .34, .18, .3, .2 if m.poor else .06, '#7a6448', label=False)
    if m.poor: m('cloth#a89878'); m.box(-.03, 0, -.285, -.01, .425, .285, b=0, skip='d')


@prop(v=('plain', 'poor', 'open'), **K('metal'))
def trash(m):
    """Galvanised dustbin. `open` lifts the lid aside."""
    body = '*zinc#8a8e90' if not m.poor else '*zinc#6a6660'; m(body)
    dent = (lambda a, y: -.05 * np.exp(-((a - 1.2) ** 2) * 6 - ((y - .4) ** 2) * 40)) if m.poor else 0
    m.lathe([(0, .01), (.21, .01), (.215, 0), (.22, .03), (.225, .1), (.24, .4), (.255, .74), (.262, .75), (.262, .77), (.25, .77)], 28, flute=dent)
    if m.hi and not m.poor: m.lathe([(.228, .12), (.252, .66)], 72, flute=24, fd=.012)
    for y, r in ((.1, .227), (.68, .254), (.4, .243)): m.ring(0, y, 0, r, .008, 28, 4)
    m('zinc#5a5c5e'); m.lathe([(.25, .77), (.21, .05), (0, .05)], 20)
    m(body)
    for s in (-1, 1): m.tube(bend([(s * .25, .62, -.06), (s * .275, .6, -.05), (s * .275, .6, .05), (s * .25, .62, .06)], .02), .007, 5)
    m('paper#a8a090'); m.cyl(0, .6, 0, .245, .06, 16, caps='t'); m.heap(0, 0, .46, .46, .1, 8, y=.66)
    if m.v == 'open': return
    with m.part('lid', (0, .77, 0), move=(.3, .25, 0), rot=(0, 0, -1.0)):
        m(body); m.lathe([(.255, .75), (.272, .75), (.272, .785), (.25, .8), (.15, .825), (0, .835)], 28); m.lathe([(0, .8), (.255, .75)], 20)
        m.ring(0, .815, 0, .18, .006, 24, 4)
        m.tube(bend([(-.06, .83, 0), (-.05, .85, 0), (.05, .85, 0), (.06, .83, 0)], .01), .007, 5)


def bucket_(m, body='*zinc#8e9294', fill=None):
    m(body); m.lathe([(0, .005), (.11, .005), (.112, 0), (.118, .01), (.155, .27), (.16, .275), (.158, .282)], 24)
    m.lathe([(.155, .28), (.112, .015), (0, .015)], 24)
    for y in (.08, .2): m.ring(0, y, 0, lerp(.118, .155, y / .27) + .002, .004, 24, 4)
    for s in (-1, 1): m.cc(s * .158, .25, 0, .01, .03, .03, b=.003)
    m('steel#707070'); m.tube([(.16 * math.cos(a), .25 + .07 * math.sin(a), .12 * math.sin(a)) for a in np.linspace(0, PI, 13)], .003, 4)
    m('wood#6a4a30'); m.rod((-.04, .318, .118), (.04, .318, .118), .011, 8)
    if fill: m(fill); m.cyl(0, .2, 0, .143, .002, 20, caps='t')


@prop(v=('plain', 'poor', 'water', 'mop'), **K('metal'))
def bucket(m):
    bucket_(m, '*rust#8a7060' if m.poor else '*zinc#8e9294', 'water#607068' if m.v in ('water', 'mop') else None)
    if m.v == 'mop':
        m('oak#9a7a54'); m.rod((0, .1, 0), (.25, 1.4, -.1), .014, 8)
        m('cloth#a8a090'); m.blob(0, .22, 0, .22, .12, .22, .8, .2, 12)


# ------------------------------------------------------------------ soft things
def teddy_(m, c='#9a7048'):
    """Seated bear, 0.25 x 0.3 x 0.2."""
    fur = ('*fur', c); pale = ('fur', mixc(c, '#e0c8a0', .5))
    m(*fur)
    with m.opts(uvk=2.5):
        m.blob(0, .1, -.01, .15, .18, .125, .95, .03, 18)
        m.blob(0, .222, 0, .135, .118, .115, .95, .02, 18)
        for s in (-1, 1):
            m.blob(s * .052, .272, -.005, .05, .05, .028, .95, 0, 12)
            m.tube(spline([(s * .04, .15, -.005), (s * .075, .13, .01), (s * .095, .095, .035), (s * .1, .08, .045)], 3), [.026, .028, .027, .02], 10)
            m.ball(s * .1, .08, .045, .021, 10)
            m.blob(s * .055, .036, .04, .068, .068, .12, .95, .02, 12, ry=s * .25)
        m(*pale); m.blob(0, .208, .052, .062, .046, .046, .95, 0, 12)
        for s in (-1, 1):
            m.blob(s * .052, .272, .006, .03, .03, .01, .9, 0, 8)
            with m.at(s * .055, .035, .04, ry=s * .25): m.blob(0, 0, .058, .045, .048, .012, .9, 0, 8)
    m('bakelite#0c0a08')
    for s in (-1, 1): m.ball(s * .026, .238, .052, .0075, 8)
    m.ball(0, .218, .075, .011, 8, sy=.7)
    m('satin#8a1a20')
    for s in (-1, 1):
        with m.at(s * .005, .168, .05, rz=-s * H): m.cyl(0, 0, 0, .006, .035, 6, .018)
    m.ball(0, .168, .052, .009, 6)


@prop(v=('plain', 'poor', 'grand'), fit='soft', **K('cloth'))
def teddy(m): teddy_(m, m.pick('#6a5440', '#9a7048', '#c8a878'))


@prop(v=('plain', 'poor', 'dust'), **K('cloth'))
def sheet(m):
    """A sheet drawn over someone lying along Z, head at -Z. `dust` is a dust sheet over a heap."""
    nu, nv = m.n(26, 10), m.n(44, 16)
    u, v = np.meshgrid(np.linspace(-1, 1, nu + 1), np.linspace(-1, 1, nv + 1))
    X, Z = u * .5, v * .95
    g = lambda x, z, sx, sz, h: h * np.exp(-(((X - x) / sx) ** 2 + ((Z - z) / sz) ** 2))
    if m.v != 'dust':
        B = np.maximum.reduce([g(0, -.68, .15, .17, .21), g(0, -.52, .14, .15, .15), g(0, -.3, .3, .32, .25), g(0, .05, .27, .28, .22), g(-.1, .42, .15, .35, .15), g(.1, .42, .15, .35, .15), g(-.11, .74, .12, .13, .2), g(.11, .74, .12, .13, .2)])
        B = np.maximum(B, g(0, 0, .42, 1.0, .1))
    else:
        B = np.maximum.reduce([g(-.08, -.4, .34, .45, .3), g(.1, .3, .32, .5, .24), g(0, 0, .45, .9, .16)])
    edge = sstep(0, 1, np.clip((1 - np.abs(u)) * 3.5, 0, 1)) * sstep(0, 1, np.clip((1 - np.abs(v)) * 6, 0, 1))
    f = rumple(X, Z, 7 if m.v != 'dust' else 3, .9)
    Y = (B * 1.05 + .03 * (f + .5) * (.5 + B * 2.5)) * edge + .004
    Y = Y * (.3 / Y.max())
    m({'plain': '*linen#d8d4c8', 'poor': '*linen#b8b0a0', 'dust': '*linen#c0b8a4'}[m.v])
    m.grid(np.stack([X * (1 - .04 * np.sin(Z * 7)), Y, Z], -1), (0, 1, 0), c=.85 + .15 * np.clip(f + .5, 0, 1))


def shoe_(m, c='#2a1a12', kind='oxford'):
    """One shoe, toe toward +Z, 0.29 long."""
    def sec(z, w, y0, y1, n=10):
        # a last: flat beneath, domed above
        a = np.linspace(0, TAU, n, endpoint=False); ca, sa = np.cos(a), np.sin(a)
        return np.c_[w * np.sign(ca) * np.abs(ca) ** .8, y0 + (y1 - y0) * np.where(sa > 0, .25 + .75 * np.abs(sa) ** .8, .25 * (1 - np.abs(sa) ** .5)), np.full(n, z)]
    n = m.n(12, 6)
    if kind == 'heel':
        S = [(-.115, .012, .07, .115), (-.1, .028, .068, .118), (-.07, .03, .064, .1), (-.03, .026, .045, .07), (.01, .032, .015, .04), (.05, .038, .004, .048), (.09, .032, .004, .04), (.125, .014, .006, .026), (.135, .004, .01, .018)]
        m('*leather', c); m.loft([sec(*s, n) for s in S], caps='ab', crease=-.5); m.cyl(0, 0, -.095, .006, .075, 8, .018)
        m('matte#2a1c14'); m.loft([sec(z, w * .8, y1 - .012, y1 + .002, 8) for z, w, y0, y1 in S[1:5]], caps='ab', crease=-.5); return
    if kind == 'slipper':
        S = [(-.13, .02, 0, .03), (-.11, .04, 0, .04), (-.03, .042, 0, .04), (.02, .048, 0, .065), (.08, .048, 0, .06), (.12, .035, 0, .045), (.135, .01, .005, .025)]
        m('*cloth', c); m.loft([sec(*s, n) for s in S], caps='ab', crease=-.5)
        m('cloth#c8bca8'); m.blob(0, .04, -.06, .065, .012, .1, .8, 0, 8); return
    S = [(-.142, .012, .022, .075), (-.132, .03, .022, .085), (-.1, .036, .022, .082), (-.06, .035, .02, .088), (-.035, .036, .018, .112), (0, .042, .012, .092), (.04, .048, .01, .07), (.08, .048, .01, .058), (.115, .04, .012, .05), (.138, .026, .016, .042), (.148, .008, .02, .032)]
    m('*leather', c); m.loft([sec(*s, n) for s in S], caps='ab', crease=-.5)
    m('leather#1a1410'); m.loft([sec(z, w + .004, max(0, y0 - .011), y0 + .006, 8) for z, w, y0, y1 in S], caps='ab')
    m.exty([(-.03, -.065), (.03, -.065), (.033, -.11), (.02, -.138), (-.02, -.138), (-.033, -.11)], 0, .02, b=.002)
    m('matte#0e0a08'); m.loft([sec(z, w * .72, y1 - .01, y1 + .002, 8) for z, w, y0, y1 in S[1:4]] + [sec(-.045, .015, .09, .1, 8)], caps='ab', crease=-.5)
    if m.hi:
        m('cloth#1a1410')
        for i in range(4):
            z = -.028 + i * .016; y = float(np.interp(z, [s[0] for s in S], [s[3] for s in S])); m.tube([(-.016, y - .006, z), (0, y + .002, z + .004), (.016, y - .008, z + .008)], .002, 3)
        m('leather', rgb(c) * .6); m.tube(sec(.085, .0485, .01, .058, 16)[:9], .0016, 3)


def shoes_(m, c='#2a1a12', kind='oxford', mess=.1):
    with m.at(-.062, 0, .0, ry=-mess): shoe_(m, c, kind)
    with m.at(.062, 0, -.005, ry=mess * 1.5): shoe_(m, c, kind)


@prop(v=('plain', 'poor', 'grand', 'heels', 'slippers'), **K('cloth'))
def shoes(m):
    c, k = {'plain': ('#3a2216', 'oxford'), 'poor': ('#4a3a2c', 'oxford'), 'grand': ('#121010', 'oxford'), 'heels': ('#5a1418', 'heel'), 'slippers': ('#6a3a3a', 'slipper')}[m.v]
    shoes_(m, c, k, .06)


def garment(m, x, y, z, w, d, h, mat, ry=0):
    with m.at(x, y, z, ry=ry):
        m(mat); m.cush(-w / 2, 0, -d / 2, w / 2, h, d / 2, min(.02, h * .45), .006, .004)


def clothespile(m, mats, w=.5, d=.4, h=.15):
    mound = lambda k: (lambda X, Z: h * k * np.exp(-((X / (w * .3)) ** 2 + (Z / (d * .3)) ** 2)))
    m(mats[0]); m.heap(0, 0, w * .75, d * .75, h * .5, 14, k=.8, rough=.3)
    L = [(0, 0, 0, .95, .8, .2, .55), (1, .06, -.05, .7, .7, 1.1, .7), (0, -.1, .1, .8, .3, -.5, .75), (2, .05, .08, .75, .22, .6, .85), (1, -.12, -.1, .5, .45, 2.2, .8)]
    for i, x, z, a, b, r, k in (L if m.hi else L[:3]):
        m(mats[i % len(mats)]); m.rag(x * w, z * d, a * w, b * d, mound(k), .004, 14, r + m.rng.uniform(-.2, .2), fold=h * .16)


@prop(v=('plain', 'poor', 'grand', 'folded'), fit='soft', **K('cloth'))
def clothes(m):
    mats = {'folded': ['*cloth#b8b0a0', '*tweed#4a4640', 'cloth#5a6a7a', 'cloth#c8c0b0'], 'poor': ['*cloth#8a8070', 'tweed#5a5040', 'cloth#6a5a48', 'linen#b0a890'],
            'grand': ['*satin#e0dcd0', 'cloth#22242a', 'satin#6a1a24', 'cloth#c8c0b0'], 'plain': ['*tweed#4a4640', 'cloth#b8b0a0', 'cloth#6a2a24']}[m.v]
    if m.v in ('plain', 'poor'): return clothespile(m, mats)
    y = 0
    for i, (w, d, h) in enumerate(((.46, .36, .045), (.42, .34, .04), (.38, .3, .035), (.32, .26, .025))):
        garment(m, m.rng.uniform(-.01, .01), y, 0, w, d, h, mats[i], m.rng.uniform(-.06, .06)); y += h * .95
    m('satin#2a3a5a' if m.k == 1 else 'satin#1a1a1a'); m.exty([(-.02, -.12), (.02, -.12), (.035, .08), (0, .12), (-.035, .08)], y, y + .005, b=0)
    m('bakelite#e8e0d0')
    for z in (-.06, 0, .06): m.cyl(.1, y - .004, z, .006, .006, 6, caps='t')


# ------------------------------------------------------------------ laboratory
LUME = ['#18a8c8', '#20b8a0', '#3088d8', '#40c088']


def vial(m, x, y, z, r=.014, h=.14, fill=.6, c='#40d0e0', seg=10, glass=True, cap='brass#a08040', lit=True):
    with m.use('fluid' if lit else 'dark', c): m.lathe([(0, .002), (r * .7, r * .3), (r * .85, r), (r * .85, h * fill), (0, h * fill)], seg, x, y, z)
    if glass:
        with m.use('glass#e0f0f0'): m.lathe([(0, 0), (r * .75, r * .25), (r, r), (r, h), (r * 1.12, h + .003)], seg, x, y, z)
    if cap:
        with m.use(cap): m.cyl(x, y + h - .008, z, r * 1.15, .018, seg, caps='t')


@prop(v=('plain', 'poor', 'grand', 'case'), **K('glass'))
def vials(m):
    if m.v == 'case':  # a fitted case of syringes
        m('*leather#1c1a1a'); m.cb(0, 0, 0, .4, .05, .15, b=.008)
        m('rubber#2a2c2e'); m.cb(0, .05, 0, .37, .004, .125, b=0)
        for z in (-.035, .035):
            with m.at(-.02, .066, z, ry=H, sc=.8): syringe_(m, False, guard=False)
        m('*leather#1c1a1a')
        for s in (-1, 1): m.cb(0, .05, s * .07, .4, .04, .01); m.cb(s * .195, .05, 0, .01, .04, .13)
        with m.part('lid', (0, .09, -.075), rot=(-1.8, 0, 0), solo=1):
            m('*leather#1c1a1a'); m.cb(0, .09, 0, .4, .015, .15, b=.005); m('velvet#3a1418'); m.cb(0, .088, 0, .37, .002, .125, b=0)
        return
    rack = m.pick('*worn#6a5440', '*steel#8a8c8e', '*alienplain#5a6468'); m(rack)
    m.cb(0, 0, 0, .4, .015, .14, b=.003); m.cb(0, .1, 0, .4, .01, .12, b=.002)
    for sx in (-1, 1): m.cb(sx * .19, 0, 0, .015, .11, .12)
    n = 7
    for j, z in enumerate((-.03, .03)):
        for i in range(n):
            if m.poor and (i + j) % 4 == 1: continue
            x = -.15 + i * .05; c = LUME[(i + j * 2) % 4] if not m.poor else ['#8a6a20', '#4a6a3a', '#6a2a20', '#a8a890'][(i + j) % 4]
            vial(m, x, .015, z, .014, .17 - (i % 2) * .01, m.rng.uniform(.35, .8), c, 8, True, 'oak#a08058' if m.poor else 'brass#a08040' if m.k == 1 else 'steel#70787c', not m.poor)
    m(rack); m.box(-.14, .015, .066, -.06, .05, .07, b=0); m.pic('lab_vial', -.1, .033, .07, .07, .032)
    if not m.poor: m.light((0, .15, .05), '#50d0e0', 1.5, 2.5)


def flask(m, x, y, z, r=.07, h=.2, c='#40c0d0', fill=.4, lit=False, kind=0, seg=16):
    """kind 0 conical, 1 round-bottomed, 2 beaker, 3 measuring cylinder."""
    P = {0: [(r * .9, 0), (r, .01), (r * .28, h * .65), (r * .28, h), (r * .33, h)],
         1: [(r * math.sin(a), r - r * math.cos(a)) for a in np.linspace(.3, 2.75, 8)] + [(r * .25, h), (r * .3, h)],
         2: [(r, 0), (r, h), (r * 1.06, h + .004)],
         3: [(r * 2, 0), (r * 2, .008), (r, .012), (r, h), (r * 1.1, h)]}[kind]
    with m.use('glass#e4f0f0'): m.lathe([(0, 0)] + P, seg, x, y, z)
    if fill:
        top = h * fill; Q = [(a * .93, max(b, .004)) for a, b in P if b < top and (kind != 3 or b > .01)]
        ys = [b for a, b in P]; rs_ = [a for a, b in P]; rt = float(np.interp(top, ys, rs_)) * .93
        with m.use('fluid' if lit else 'dark', c): m.lathe([(0, Q[0][1] if Q else .004)] + Q + [(rt, top), (0, top)], seg, x, y, z)


@prop(v=('plain', 'poor', 'grand'), fit='soft', **K('glass'))
def glassware(m):
    lit = m.v != 'poor'; C = LUME if lit else ['#8a5a18', '#3a5a2a', '#6a1a14', '#a89a60']
    met = '*iron#2a2c2e' if m.v != 'grand' else '*brass#b08c48'
    # retort stand with a boiling flask over a burner
    m(met); m.cb(-.22, 0, -.06, .2, .015, .14); m.cyl(-.28, .015, -.1, .007, .485, 8)
    m.rod((-.28, .36, -.1), (-.2, .36, -.06), .006, 6); m.ring(-.18, .36, -.05, .025, .005, 12, 4)
    m.rod((-.28, .2, -.1), (-.2, .2, -.06), .006, 6); m.ring(-.18, .2, -.05, .06, .005, 16, 4)
    m('brass#a08040'); m.lathe([(0, .015), (.04, .015), (.04, .025), (.012, .035), (.01, .13), (.013, .14)], 12, -.18, 0, -.05)
    m('glow#6090ff'); m.lathe([(0, .14), (.01, .155), (0, .19)], 8, -.18, 0, -.05)
    flask(m, -.18, .18, -.05, .075, .24, C[0], .35, lit, 1)
    # condenser running down to a receiver
    m('glass#e4f0f0'); m.tube(bend([(-.18, .42, -.05), (-.18, .46, -.05), (-.1, .44, -.05), (.15, .26, -.08), (.2, .2, -.08)], .03), .008, 8)
    m.rod((-.06, .41, -.055), (.12, .28, -.077), .022, 12)
    m(met); m.cb(.04, 0, -.12, .14, .012, .1); m.cyl(.04, .01, -.14, .006, .4, 6); m.rod((.04, .34, -.14), (.03, .345, -.066), .005, 5)
    flask(m, .2, 0, -.08, .07, .2, C[1], .3, lit, 0)
    flask(m, -.02, 0, .1, .05, .13, C[2], .6, lit, 2); flask(m, .33, 0, .08, .018, .28, C[3], .5, lit, 3, 10)
    flask(m, .14, 0, .11, .045, .14, C[0], .5, lit, 0, 12); flask(m, -.33, 0, .11, .04, .1, C[1], .4, lit, 2, 12)
    with m.at(.33, 0, -.12): bottle2(m, 2, '#3a1c08', 'lab_chem', .2, .045, 12)
    m('rubber#6a2a1a'); m.wire([(-.04, .39, -.06), (-.08, .25, -.15), (-.05, .01, -.18), (.1, .008, -.19)], .006, 5)
    m.wire([(-.2, .03, -.05), (-.3, .01, .0), (-.39, .008, .02)], .006, 5)
    if lit: m.light((0, .25, .1), '#50d0e0', 2, 3)


@prop(**K('wood'))
def mousetrap(m):
    """`open` springs it."""
    m('*oak#b89868'); m.cb(0, 0, 0, .1, .01, .055, b=.001)
    m('steel#a0a0a0')
    m.coil((0, .015, -.022), (0, .015, .022), .005, .001, 10, 3, 6)
    with m.part('bar', (0, .015, 0), rot=(0, 0, -3.0)):
        m.tube(bend([(0, .015, -.024), (-.045, .013, -.024), (-.045, .013, .024), (0, .015, .024)], .006, 2), .0013, 4)
    m.rod((-.048, .012, 0), (.02, .02, 0), .001, 3)
    m('brass#b08c48'); m.box(.015, .012, -.01, .035, .014, .01, b=0)
    m('wax#e0b040'); m.extx([(-.008, .014), (.008, .014), (.008, .028)], .022, .036, b=0)
