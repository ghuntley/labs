"""The things the story turns on. Each builder takes the model and draws at the origin, so that held versions can reuse it."""
from joinery import *
import contextlib

K = lambda kind, **k: dict(pack='hero', kind=kind, **k)
nul = contextlib.nullcontext


def moving(m, live, name, p, **mo): return m.part(name, p, **mo) if live else nul()


# ------------------------------------------------------------------ telephone
def handset(m, body='*bakelite#141212'):
    """A receiver lying along X, centred on its grip, cups opening toward -Y."""
    with m.use(body):
        m.tube(spline([(-.075, .0, 0), (-.04, .012, 0), (0, .015, 0), (.04, .012, 0), (.075, .0, 0)], 4), [.013, .012, .0125, .012, .013], 10, flat=1.15)
        for s in (-1, 1):
            with m.at(s * .078, .004, 0, rz=s * .28):
                r = .03 if s < 0 else .032
                m.lathe([(0, -.034), (r * .8, -.034), (r, -.03), (r, -.024), (r * .85, -.012), (.016, .004), (.01, .012), (0, .014)], 16, sharp=.3)
                with m.use('matte#050505'): m.cyl(0, -.0345, 0, r * .55, .001, 12, caps='b')
                if m.hi:
                    with m.use('chrome#8a8a88'): m.ring(0, -.031, 0, r * .82, .0015, 16, 4)


def dialface(m, r=.04, live=True):
    """Rotary dial facing +Z."""
    m.disc('dial', 0, 0, 0, r, 'f', 'gloss', 28)
    with m.use('chrome#c8c8c0'):
        with m.at(rx=H): m.lathe([(r * 1.08, -.004), (r * 1.08, .003), (r * 1.0, .005), (r * .97, .002)], 28)
    with moving(m, live, 'dial', (0, 0, 0), rot=(0, 0, -4.5), by='t'):
        if m.hi:
            with m.use('chrome#b8b8b0'):
                for i in range(10):
                    a = math.radians(60 - i * 27); q = r * 70 / 96
                    with m.at(q * math.sin(a), q * math.cos(a), .002, rx=H): m.lathe([(r * .165, 0), (r * .165, .003), (r * .14, .003)], 10)
                with m.at(0, 0, .002, rx=H): m.lathe([(r * .43, 0), (r * .43, .004), (r * .38, .004)], 20)
    with m.use('chrome#c8c8c0'):
        a = math.radians(125); m.beam((r * .55 * math.sin(a), r * .55 * math.cos(a), .008), (r * 1.05 * math.sin(a), r * 1.05 * math.cos(a), .008), .005, .003, up=(0, 0, 1), b=0)


@prop(v=('plain', 'grand', 'candlestick'), sfx='phonePick', **K('metal'))
def phone(m):
    """`open` lifts the receiver off its cradle; `t` turns the dial."""
    if m.v == 'candlestick':  # candlestick
        body = '*bakelite#161412'; m(body)
        m.lathe([(0, 0), (.06, 0), (.062, .012), (.05, .03), (.02, .045), (.012, .06)], 20)
        m.cyl(0, .06, 0, .011, .2, 10)
        m.lathe([(.012, .25), (.02, .265), (.018, .29), (0, .3)], 12)
        with m.at(0, .275, .01, rx=H - .2): m.lathe([(.012, 0), (.014, .02), (.03, .05), (.032, .055), (.026, .052), (0, .03)], 14)
        with m.at(0, .045, .045, rx=-.7): dialface(m, .032)
        m('chrome'); m.rod((.01, .2, 0), (.05, .2, 0), .004, 5)
        with m.part('receiver', (.055, .16, 0), move=(.08, .12, .1), rot=(0, 0, -.6)):
            m(body); m.lathe([(0, 0), (.02, 0), (.03, .01), (.03, .02), (.016, .04), (.014, .1), (.018, .13), (0, .135)], 12, .055, .08, 0)
            m('rubber#2a2018'); m.wire([(.055, .08, 0), (.07, .01, .03), (.03, .004, .07), (-.02, .01, .04)], .003, 4)
        m.anchor('receiver', (.055, .16, 0)); return
    body = '*bakelite#141212' if not m.grand else '*bakelite#d8ccb0'; m(body)
    # plinth and a body whose front slopes back to carry the dial
    o = np.array(rrect(.19, .22, .03, m.n(4, 2)))
    m.stack(o, [(0, .97), (.004, 1), (.016, 1), (.02, .96)], caps='a')
    def ring(y, hw, zb, zf):
        q = np.array(rrect(hw * 2, zf - zb, min(.028, hw * .5), m.n(4, 2), 0, (zf + zb) / 2)); return np.c_[q[:, 0], np.full(len(q), y), q[:, 1]]
    m.loft([ring(.02, .09, -.104, .104), ring(.03, .088, -.102, .1), ring(.098, .07, -.095, .012), ring(.106, .064, -.09, .0), ring(.11, .05, -.08, -.012)], caps='b', crease=.5)
    for s in (-1, 1):
        for dz in (-.021, .021): m.beam((s * .032, .105, -.046 + dz), (s * .036, .132, -.046 + dz * 1.15), .012, .01, b=.003)
    tilt = math.atan2(.088, .068)
    with m.at(0, .064, .056, rx=-tilt), m.at(0, 0, .004):
        m(body)
        with m.at(rx=H): m.cyl(0, -.02, 0, .045, .02, 28, caps='t')
        dialface(m, .04)
    with m.part('receiver', (0, .13, -.046), move=(.02, .16, .12), rot=(.3, .5, .4)):
        with m.at(0, .13, -.046, sc=.9): handset(m, body)
    m('cloth#2a2420' if not m.grand else 'cloth#b8ac90')
    m.coil((-.075, .11, -.046), (-.092, .02, .0), .006, .0025, 14, 4, 6)
    m.wire([(-.092, .02, .0), (-.098, .004, .06), (-.07, .004, .12), (-.02, .004, .122)], .003, 4, 4)
    m.anchor('receiver', (0, .13, -.046))


# ------------------------------------------------------------------ goldfish
def goldfish(m, L=.07, live=True):
    """Swims toward +Z."""
    with m.at(sc=L / .07):
        sec = [(-.022, .003, .005), (-.014, .007, .009), (-.004, .012, .014), (.008, .014, .016), (.02, .012, .013), (.028, .007, .008), (.033, .002, .003)]
        a = np.linspace(0, TAU, m.n(10, 6), endpoint=False)
        G = np.array([np.c_[w * np.cos(a), h * np.sin(a), np.full(len(a), z)] for z, w, h in sec])
        with m.use('porcelain#ff5a08'):
            c = np.tile(1.0 - .15 * np.sin(np.r_[a, a[0]]), (len(sec), 1))
            m.loft(G, caps='ab', crease=-1, c=c)
        with m.use('dark#050505'):
            for s in (-1, 1): m.ball(s * .0105, .004, .021, .0028, 6)
        with m.use('leaf#f89040'):
            for s in (-1, 1): m.grid([[(s * .012, -.006, .012), (s * .013, -.002, .012)], [(s * .022, -.012, .0), (s * .02, -.006, .004)]], (0, 1, 0), both=True)
            m.grid([[(0, .014, .012), (0, .01, -.012)], [(0, .026, .0), (0, .018, -.016)]], (1, 0, 0), both=True)
        with moving(m, live, 'tail', (0, 0, -.02), swing=(0, .5, 0, .7), always=1):
            with m.use('leaf#f88a30'):
                for s in (-1, 1):
                    u, v = np.meshgrid(np.linspace(-1, 1, 5), np.linspace(0, 1, 4))
                    m.grid(np.stack([s * (.002 + v * .012) + .003 * np.sin(u * 5) * v, u * (.004 + v * .016), -.02 - v * .03 + .006 * (1 - np.abs(u)) * v], -1), (s, 0, 0), both=True)


@prop(v=('plain', 'empty', 'grand'), sfx='glassBreak', **K('glass'))
def fishbowl(m):
    """`open` takes the fish out."""
    R, cy, y0 = .14, .118, 0.
    if m.grand:
        m('brass#c8a050'); m.lathe([(0, 0), (.07, 0), (.07, .01), (.04, .02), (.06, .035)], 20); y0 = .02; R = .135; cy = .125
    prof = lambda a0, a1, n, k=1: [(R * k * math.cos(a), cy + R * k * .98 * math.sin(a)) for a in np.linspace(a0, a1, n)]
    lo = -math.asin(min(.99, (cy - y0) / (R * .98))); hi = math.asin(min(.99, (.252 - cy) / (R * .98)))
    P = prof(lo, hi, 12)
    m('glass#f4fafa'); m.lathe([(0, y0)] + P + [(P[-1][0] + .008, P[-1][1] + .006), (P[-1][0] + .006, P[-1][1] + .01)], 28, sharp=.2)
    m('glass#e8f4f4'); m.ring(0, P[-1][1] + .008, 0, P[-1][0] + .007, .004, 28, 5)
    wl = cy + R * .5; wr = R * math.sqrt(1 - .25 / .96) * .97
    with m.part('water', (0, y0, 0), by='t', show=(.01, 1)):
        m('water#c0d8d4'); m.lathe([(wr, wl), (0, wl)], 24)
    m.meta['t'] = 1
    gy = y0 + .035; gr = R * math.sqrt(1 - ((cy - gy) / (R * .98)) ** 2) * .95
    m.disc('gravel', 0, gy, 0, gr, 't', 'relief', 20)
    m('stone#6a5a48'); m.lathe([(P[0][0] * .95, y0 + .003), (gr, gy)], 20)
    if m.hi:
        for i in range(9):
            a = i * 2.4; r = gr * (.3 + .6 * ((i * .37) % 1)); m('stone', m.rng.choice(['#8a7a60', '#a89878', '#5a5048', '#7a6a58'])); m.ball(r * math.cos(a), gy + .008, r * math.sin(a), .008 + (i % 3) * .003, 6, sy=.6)
    m('leaf#3a6a2a')
    for i in range(5 if m.hi else 3):
        a = 3.6 + i * .35; x, z = .06 * math.cos(a), .06 * math.sin(a); h = .08 + (i % 3) * .025
        m.strap([(x + .01 * math.sin(t * 6 + i), gy + t * h, z + .008 * math.cos(t * 5 + i)) for t in np.linspace(0, 1, 6)], .012, .001, (math.cos(a), 0, math.sin(a)))
    if m.v != 'empty':
        with m.part('fish', (0, cy, 0), orbit=(.045, 9), always=1, show=(0, .5)):
            with m.at(0, cy, 0): goldfish(m, .085)
        m.meta['fx'] = [dict(name='bubbles', pos=[0, gy, 0], size=.1)]
    m.anchor('water', (0, wl, 0))


# ------------------------------------------------------------------ luggage
def suitcase_(m, live=True, style='kh'):
    """Upright case, handle on top. 0.65 x 0.45 x 0.22."""
    w, h, d = .64, .39, .21; y0 = .008
    body, trimc, met = {'kh': ('*tweed#a89878', 'leather#5a2e1c', 'brass#b89858'), 'poor': ('*card#6a5a48', 'leather#3a2a20', 'steel#7a7a78'),
                        'grand': ('*leather#5a2414', 'leather#2e140c', 'brass#d0a850'), 'plain': ('*leather#6a4428', 'leather#3e2616', 'brass#a88848')}[style]
    zs = .035  # the seam between body and lid
    def shell(z0, z1, f):
        m(body); m.box(-w / 2, y0, z0, w / 2, y0 + h, z1, b=.014, seg=2)
        zz = z1 if f > 0 else z0
        m(trimc)
        for sx in (-1, 1):
            for sy in (0, 1):  # leather corner caps
                cx, cy = sx * (w / 2 - .03), y0 + (.03 if not sy else h - .03)
                m.cc(cx + sx * .002, cy + (.002 if sy else -.002), (z0 + z1) / 2 + f * .002, .064, .064, z1 - z0 + .002, b=.014)
        with m.face('f' if f > 0 else 'b', 0, 0, zz):
            for sx in (-1, 1):
                if style in ('kh', 'grand'):
                    m(trimc); m.ext([(sx * .17 - .07, y0 + .2), (sx * .17 - .03, y0 + .215), (sx * .17, y0 + .225), (sx * .17 + .03, y0 + .215), (sx * .17 + .07, y0 + .2), (sx * .17 + .03, y0 + .185), (sx * .17, y0 + .175), (sx * .17 - .03, y0 + .185)], 0, .004, b=.0015)
                    if m.hi:
                        m(met)
                        for q in (-.055, .055): m.ball(sx * .17 + q, y0 + .2, .004, .006, 6, sz=.5)
            if style in ('plain', 'poor', 'grand'):
                m(trimc)
                for sx in (-1, 1): m.box(sx * .18 - .018, y0, 0, sx * .18 + .018, y0 + h, .004, b=0, skip='b')
            if style == 'poor' and f > 0:
                m.pic('postcard', .05, y0 + .12, .001, .1, .066, 'f', 'print', rot=0); m.pic('tag', -.07, y0 + .27, .001, .09, .045)
        m(met if style == 'kh' else trimc); zf = zs - f * .006
        m.box(-w / 2 - .002, y0 - .001, zf - .005, w / 2 + .002, y0 + h + .001, zf + .005, b=0, skip='fb')
    shell(-d / 2, zs, -1)
    # inside
    m('satin#3a4a5a' if style != 'poor' else 'cloth#6a6050'); m.quad((-w / 2 + .015, y0 + .015, zs + .001), (w / 2 - .015, y0 + .015, zs + .001), (w / 2 - .015, y0 + h - .015, zs + .001), (-w / 2 + .015, y0 + h - .015, zs + .001), sub=0)
    if live:
        with m.face('f', 0, y0 + h / 2, zs), m.at(rx=H):
            m('cloth#c8bca0'); m.cush(-.28, 0, -.16, -.02, .03, .16, .012, .008, .006)
            m('tweed#4a4a50'); m.cush(.0, 0, -.16, .28, .035, .0, .012, .008, .005)
            m('cloth#8a3030'); m.cush(.02, 0, .02, .27, .028, .16, .01, .006, .004)
            m('satin#3a2a20'); m.box(-.2, .03, -.1, -.16, .042, .12, b=0)
    top = y0 + h
    m(trimc); m.tube(spline([(-.07, top + .004, -.03), (-.06, top + .04, -.03), (0, top + .046, -.03), (.06, top + .04, -.03), (.07, top + .004, -.03)], 4), [.008, .011, .012, .011, .008], 8)
    m(met)
    for s in (-1, 1):
        m.cb(s * .075, top, -.03, .04, .006, .03); m.cb(s * .22, top - .03, zs - .004, .05, .034, .008)
        for z in (-.07, .07): m.ball(s * .26, .006, z, .008, 6)
    with moving(m, live, 'lid', (0, y0, zs), rot=(1.75, 0, 0), solo=1):
        shell(zs, d / 2, 1)
        m('satin#3a4a5a' if style != 'poor' else 'cloth#6a6050'); m.quad((w / 2 - .015, y0 + .015, zs - .001), (-w / 2 + .015, y0 + .015, zs - .001), (-w / 2 + .015, y0 + h - .015, zs - .001), (w / 2 - .015, y0 + h - .015, zs - .001), sub=0)
        m(met)
        for s in (-1, 1): m.cb(s * .22, top, zs + .02, .045, .008, .035); m.cb(s * .22, top + .006, zs + .005, .02, .006, .03)
        if style == 'kh':
            m.pic('kh', 0, top, zs + .04, .07, .035, 't', 'cutout', lift=.001)
            m.pic('kh', 0, top - .07, d / 2, .09, .045, 'f', 'cutout', lift=.001)
    m.anchor('handle', (0, top + .046, -.03))


@prop(v=('plain', 'poor', 'grand', 'brown'), sfx='latch', **K('wood'))
def suitcase(m):
    """The default carries the initials K.H. `open` drops the lid forward."""
    suitcase_(m, True, {'plain': 'kh', 'brown': 'plain'}.get(m.v, m.v))


def doctorbag_(m, live=True, body='*leather#1c1614'):
    """Gladstone bag, 0.45 x 0.3 x 0.22."""
    w, d = .44, .21; n = m.n(3, 1)
    def sec(y, sx, sz, s):
        # one half of the bag on side s of the mouth
        o = np.array(rrect(w * sx, d * sz, .04 * min(sx, sz) + .004, n)); o = o[o[:, 1] * s > 0]
        o = o[np.argsort(o[:, 0])]
        return np.c_[o[:, 0], np.full(len(o), y), o[:, 1]]
    L = [(.006, .96, .9), (.02, 1, 1), (.1, 1, 1), (.15, .99, .86), (.19, .98, .55), (.225, .97, .2), (.235, .96, .12)]
    m(body); m.stack(rrect(w, d, .04, n), [(0, .94, .86), (.012, .99, .98)], caps='a')
    m('velvet#4a1418'); m.box(-w / 2 + .03, .01, -d / 2 + .03, w / 2 - .03, .014, d / 2 - .03, b=0)
    if live:
        m('dark#3a200c')
        for i in range(4): m.cyl(-.14 + i * .05, .014, .03, .018, .09, 8); m.cyl(-.14 + i * .05, .104, .03, .01, .02, 6)
        m('steel'); m.box(.06, .014, -.05, .18, .03, .05)
        m('linen#d8d0c0'); m.rod((-.15, .04, -.04), (-.02, .04, -.04), .025, 10)
    for s in (-1, 1):
        with moving(m, live, 'jawF' if s > 0 else 'jawB', (0, .01, s * d / 2 * .9), rot=(s * .42, 0, 0), solo=1):
            G = [sec(y, a, b, s) for y, a, b in L]
            m(body); m.grid(G, lambda c: c - [0, .05, 0])
            m('velvet#4a1418'); m.grid([g * [.97, 1, .93] for g in G], lambda c: [0, .05, 0] - c)
            # end walls
            for e in (0, -1):
                E = np.array([g[e] for g in G]); C = E * [1, 1, 0]
                m(body); m.grid(np.stack([E, C], 1), (1 if e else -1, 0, 0)); m('velvet#4a1418'); m.grid(np.stack([E, C], 1) * [.98, 1, 1], (-1 if e else 1, 0, 0))
            m(body); m.tube([(-w * .48, .236, s * .008), (w * .48, .236, s * .008)], .009, 6)
            m.tube(spline([(-.07, .24, s * .012), (-.055, .285, s * .014), (0, .292, s * .014), (.055, .285, s * .014), (.07, .24, s * .012)], 4), .008, 6)
            m('brass#a88848')
            for q in (-1, 1): m.cb(q * .07, .238, s * .012, .02, .012, .014); m.cb(q * w * .47, .225, s * .008, .02, .022, .016)
            if s > 0:
                m.cb(0, .215, .02, .05, .035, .012, b=.003)
                with m.use('matte#0a0a0a'): m.cc(0, .228, .0265, .006, .012, .002, b=0)
            if m.hi:
                m('leather#3a2c24'); m.tube(G[2] * [1.005, 1, 1.01], .003, 4)
    m.anchor('handle', (0, .292, 0))


@prop(v=('plain', 'brown'), sfx='latch', **K('cloth'))
def doctorBag(m): doctorbag_(m, True, '*leather#1c1614' if m.v == 'plain' else '*leather#5a3020')


# ------------------------------------------------------------------ music
def accordion_(m, live=True):
    """Piano accordion standing on end, grille toward +Z, keyboard on the -X side. 0.45 x 0.42 x 0.25."""
    h, d = .41, .19; y0 = .006; x0, x1, x2, x3 = -.15, -.01, .12, .215; pull_ = .22
    pearl, dark = '*pearl#c8b8a0', 'polish#3a2014'
    # treble side
    m(dark); m.box(x0, y0, -d / 2, x1, y0 + h, d / 2, b=.008, seg=2)
    m(pearl); m.frame(x0 + .004, y0 + .004, x1 - .004, y0 + h - .004, d / 2 - .002, d / 2 + .006, .012, b=.003)
    m.box(x0 + .012, y0 + .012, d / 2 - .004, x1 - .012, y0 + h - .012, d / 2 + .012, b=.006)
    m.pic('acc_grille', (x0 + x1) / 2, y0 + h / 2, d / 2 + .012, .116, h - .024, 'f', 'inlay', rot=1)
    # keyboard sloping forward
    with m.at(x0 + .005, y0, .0, ry=-.75):
        m(pearl); m.box(-.11, .01, -.03, .01, h - .01, .0, b=.006)
        with m.use(dark): m.box(-.03, .012, -.08, .03, h - .012, -.03)
        m('bakelite#e8e0c8'); m.box(-.105, .02, 0, -.005, h - .02, .012, b=0)
        for i in range(2): m.pic('keys', -.055, .02 + (i + .5) * (h - .04) / 2, .012, .1, (h - .04) / 2, 'f', 'gloss', rot=1)
        if m.hi:
            m('bakelite#121010'); kw = (h - .04) / 28
            for i in range(28):
                if i % 7 in (0, 1, 3, 4, 5): yy = .02 + (i + 1) * kw; m.box(-.068, yy - .004, .012, -.005, yy + .004, .022, b=0, skip='b')
    m.pic('acc_inlay', (x0 + x1) / 2, y0 + h / 2, -d / 2, .12, h - .03, 'b', 'inlay', rot=1)
    m.pic('acc_inlay', (x0 + x1) / 2, y0 + h, 0, .12, d - .02, 't', 'inlay')
    # straps on the back
    m('leather#3a2418')
    for yy in (.1, .3): m.strap(spline([(x0 + .03, y0 + yy, -d / 2), (x0 + .02, y0 + yy + .02, -d / 2 - .05), (x0 + .06, y0 + yy, -d / 2)], 4), .04, .005, (0, 1, 0))
    # bellows
    n = 12 if m.hi else 6
    with moving(m, live, 'bellows', (x1, 0, 0), scale=(1 + pull_ / (x2 - x1), 1, 1)):
        R = []
        for i in range(n * 2 + 1):
            x = lerp(x1, x2, i / (n * 2)); k = 0 if i % 2 == 0 else .016
            a, b, c = y0 + .006 + k, y0 + h - .006 - k, d / 2 - .006 - k
            R.append([(x, a, c), (x, b, c), (x, b, -c), (x, a, -c)])
        G = np.array(R); u0, v0, u1, v1 = arect('bellows')
        for j in range(4):
            q = G[:, [j, (j + 1) % 4]]
            for i in range(n * 2):
                s = q[i:i + 2]; o = s.mean((0, 1)) - [s[0, 0, 0], y0 + h / 2, 0]; r0 = v0 + (v1 - v0) * (i % 8) / 8; r1 = r0 + (v1 - v0) / 8
                k = (4 if j % 2 == 0 else 2) if m.hi else 1
                with m.use('inlay', '#d8c8c0'):
                    for c in range(k):
                        A, B = lerp(s[:, 0], s[:, 1], c / k), lerp(s[:, 0], s[:, 1], (c + 1) / k)
                        m.face4(A[0], B[0], B[1], A[1], o, [(u0, r0), (u1, r0), (u1, r1), (u0, r1)])
        if m.hi:
            m('chrome#a09880')
            for i in range(0, n * 2 + 1, 2):
                for p in G[i]: m.cc(p[0], p[1] + (.004 if p[1] < .2 else -.004), p[2] * .95, .005, .012, .012, b=0)
    # bass side
    with moving(m, live, 'bass', (x2, 0, 0), move=(pull_, 0, 0)):
        m(dark); m.box(x2, y0, -d / 2, x3 - .03, y0 + h, d / 2, b=.008, seg=2)
        m(pearl); m.frame(x2 + .004, y0 + .004, x3 - .034, y0 + h - .004, d / 2 - .002, d / 2 + .005, .01, b=.002)
        m.pic('acc_inlay', (x2 + x3 - .03) / 2, y0 + h / 2, d / 2 + .001, .04, h - .03, 'f', 'inlay', rot=1, sub=(0, .3, 1, .7))
        m(dark); m.extx([(-.07, y0 + .04), (.06, y0 + .04), (.06, y0 + h - .04), (-.07, y0 + h - .04)], x3 - .03, x3 - .005, b=.006)
        m.pic('buttons', x3 - .005, y0 + h / 2, .0, .1, h - .12, 'r', 'inlay', sub=(0, 0, .35, 1))
        m('leather#3a2418'); m.strap(spline([(x3 - .03, y0 + .03, -.04), (x3 + .015, y0 + .1, -.04), (x3 + .015, y0 + h - .1, -.04), (x3 - .03, y0 + h - .03, -.04)], 4), .045, .006, (0, 0, 1))
        m('chrome')
        for z in (-.07, .07): m.ball(x3 - .06, .006, z, .007, 6)
    m('chrome')
    for z in (-.07, .07): m.ball(x0 + .04, .006, z, .007, 6)


@prop(v=('plain',), **K('wood'))
def accordion(m):
    """`open` draws the bellows out."""
    accordion_(m)


@prop(v=('plain', 'ribbon'), **K('metal'))
def microphone(m):
    """The singer stands at -Z facing +Z, toward the audience."""
    m('chrome#b8bcc0' if m.v == 'plain' else 'iron#3a3a3a')
    m.lathe([(0, 0), (.15, 0), (.15, .012), (.13, .02), (.12, .03), (.06, .045), (.025, .06), (.016, .09)], 28)
    m('chrome'); m.cyl(0, .09, 0, .012, .9, 10, caps=''); m.cyl(0, .99, 0, .009, .4, 10, caps='')
    m.lathe([(.012, .96), (.02, .97), (.02, 1.0), (.01, 1.01)], 12); m.knob(.02, .985, 0, .01, 'r')
    m.cyl(0, 1.38, 0, .014, .03, 10)
    # yoke
    m.tube(spline([(-.062, 1.5, 0), (-.058, 1.44, 0), (0, 1.405, 0), (.058, 1.44, 0), (.062, 1.5, 0)], 4), .006, 6)
    for s in (-1, 1): m.knob(s * .064, 1.5, 0, .011, 'r' if s > 0 else 'l')
    with m.part('head', (0, 1.5, 0), rot=(-.5, 0, 0)):
        with m.at(0, 1.505, 0):
            if m.v == 'ribbon':
                m('*chrome#c0c4c8'); m.box(-.05, -.09, -.035, .05, .09, .035, b=.03, seg=3)
                for f, z in (('f', .035), ('b', -.035)): m.pic('mesh', 0, 0, z, .06, .12, f, 'inlay', c='#a0a0a0')
                m('bakelite#151515'); m.box(-.052, -.008, -.037, .052, .008, .037, b=.004)
                for y in (-.05, .05): m.box(-.052, y - .003, -.037, .052, y + .003, .037, b=0)
            else:  # ribbed egg
                prof = lambda t: .052 * math.sin(PI * (.08 + .84 * t)) ** .7
                with m.at(sc=(1, 1, .8)):
                    m('inlay', '#707070'); m.lathe([(prof(t) * .93, (t - .5) * .18) for t in np.linspace(0, 1, 10)], 20, tile='mesh')
                    m('*chrome#c8ccd0')
                    for i in range(9 if m.hi else 5):
                        t = (i + .5) / (9 if m.hi else 5); r = prof(t); y = (t - .5) * .18
                        m.lathe([(r * .92, y - .006), (r * 1.04, y - .003), (r * 1.04, y + .003), (r * .92, y + .006)], 20)
                    m.lathe([(prof(1) * 1.05, .09), (prof(1) * .7, .098), (0, .1)], 16); m.lathe([(0, -.1), (prof(0) * .7, -.098), (prof(0) * 1.05, -.09)], 16)
                    for a in (0, PI):
                        m.tube([(prof(t) * 1.05 * math.cos(a), (t - .5) * .18, 0) for t in np.linspace(0, 1, 8)], .006, 5)
    m('rubber#151515'); m.wire([(0, 1.41, -.01), (.02, 1.2, -.02), (.015, .6, -.02), (.03, .1, -.05), (.1, .005, -.1), (.14, .005, .05)], .004, 4, 4)
    m.anchor('mouth', (0, 1.5, -.15))


# ------------------------------------------------------------------ projector
@prop(v=('plain',), sfx='projector', on=0, **K('metal'))
def projector(m):
    """Slide projector throwing its beam along +Z. `on` lights the lens; `t` pushes the slide carrier across."""
    body = '*paint#2e3230'
    m('rubber')
    for x, z in ((-.08, -.15), (.08, -.15), (0, .08)): m.cyl(x, 0, z, .012, .02, 8)
    m(body); m.box(-.1, .02, -.19, .1, .05, .1, b=.008)
    m('brass'); m.cyl(0, .015, .08, .016, .012, 10)
    # lamp house with a rounded crown
    m(body); m.ext([(-.085, .05), (.085, .05)] + arc(0, .13, .085, 0, PI, 10, .08), -.2, .0, b=.008)
    m.ext([(-.06, .06), (.06, .06)] + arc(0, .13, .06, 0, PI, 8, .06), 0, .04, b=.005)
    for f, x in (('r', .085), ('l', -.085)): m.pic('vents', x, .1, -.1, .15, .07, f, 'inlay', c='#5a605c')
    m('chrome'); m.lathe([(.05, .2), (.05, .215), (.04, .22), (.045, .235), (.03, .245), (0, .25)], 16, 0, 0, -.1)
    m('matte#0a0a0a'); m.cyl(0, .218, -.1, .042, .012, 16, caps='')
    m('leather#1a1410'); m.tube(spline([(0, .2, -.19), (0, .235, -.18), (0, .24, -.16)], 3), .006, 5)
    # slide gate and carrier
    m('steel#6a6a68'); m.box(-.07, .08, .04, .07, .17, .06, b=.003)
    with m.part('carrier', (0, .125, .05), by='t', move=(.1, 0, 0)):
        m('wood#5a3a22'); m.frame(-.125, .09, -.015, .16, .046, .054, .012); m.frame(-.027, .09, .083, .16, .046, .054, .012)
        m.pic('postcard', -.07, .125, .05, .086, .046, 'f', 'gloss', both=True)
    # lens barrel
    with m.at(0, .125, .06, rx=H):
        m(body); m.lathe([(.045, 0), (.045, .02), (.036, .03), (.036, .1)], 20)
        m('brass#c0a060'); m.lathe([(.036, .1), (.042, .105), (.042, .135), (.04, .14), (.028, .14), (.027, .13)], 24)
        if m.hi: m.lathe([(.038, .05), (.038, .075)], 48, flute=24, fd=.04)
        else: m.cyl(0, .05, 0, .038, .025, 16, caps='')
    m.disc('lens', 0, .125, .2, .04, 'f', 'inlay', 24)
    with m.part('beam', (0, .125, .2), by='on', show=(.05, 2)):
        m('glow#e8eeff')
        with m.at(0, .125, .2, rx=H): m.lathe([(.027, .002), (.02, .006), (0, .008)], 20)
    m('bakelite'); m.knob(.085, .07, -.16, .01, 'r')
    m('rubber'); m.wire([(0, .06, -.2), (.03, .01, -.2), (.1, .004, -.19), (.12, .004, -.1)], .004, 4)
    m.light((0, .125, .22), '#e8ecff', 30, 12, type='spot', dir=[0, 0, 1], angle=.3)
    m.anchor('lens', (0, .125, .2)); m.meta['beam'] = [0, 0, 1]


# ------------------------------------------------------------------ the child's guidebook
def guidebook_(m, live=True):
    """Lies flat, 0.28 x 0.21, bound with string along -X. `open` turns the cover; `t` turns a page."""
    w, d = .28, .21; x0 = -w / 2
    m('card#6a7a80'); m.box(x0, 0, -d / 2, w / 2, .003, d / 2, b=0)
    m('pages#d8ccb0')
    for i in range(4 if m.hi else 1):
        k = 4 if m.hi else 1
        with m.at(0, .003 + i * .012 / k, 0, ry=(i % 2 - .5) * .012): m.box(x0 + .004, 0, -d / 2 + .004, w / 2 - .004 - (i % 2) * .002, .012 / k, d / 2 - .004, b=0)
    m.pic('guidepage2', .002, .015, 0, w - .01, d - .01, 't')
    # odds and ends poking out
    m('paper#d8a040'); m.box(w / 2 - .03, .008, -.06, w / 2 + .012, .0085, -.02, b=0)
    m('paper#c86050'); m.box(.02, .006, d / 2 - .02, .07, .0065, d / 2 + .01, b=0)
    with moving(m, live, 'page', (x0 + .012, .016, 0), by='t', rot=(0, 0, 3.0), solo=1):
        m.pic('guidepage', .006, .0165, 0, w - .02, d - .012, 't', lift=.0003)
        m('paper#e8e0c8'); m.quad((x0 + .014, .0162, -d / 2 + .006), (w / 2 - .006, .0162, -d / 2 + .006), (w / 2 - .006, .0162, d / 2 - .006), (x0 + .014, .0162, d / 2 - .006), sub=0)
    with moving(m, live, 'cover', (x0 + .012, .017, 0), rot=(0, 0, 3.08), solo=1):
        m('*card#7a8a90'); m.box(x0, .017, -d / 2, w / 2, .02, d / 2, b=0)
        m.pic('guide', 0, .02, 0, w, d, 't', 'inlay', lift=.0004)
        m('paper#d8d0b8'); m.quad((x0 + .004, .0168, -d / 2 + .004), (w / 2 - .004, .0168, -d / 2 + .004), (w / 2 - .004, .0168, d / 2 - .004), (x0 + .004, .0168, d / 2 - .006), sub=0)
    m('cloth#c8b890')
    for z in (-.07, 0, .07):
        m.tube([(x0 + .012, .021, z), (x0 - .002, .022, z), (x0 - .004, .01, z), (x0 - .002, -.0005, z), (x0 + .012, 0, z)], .0016, 4)
    m.wire([(x0 - .003, .012, 0), (x0 - .02, .004, .02), (x0 - .03, .002, .05)], .0014, 4, 3); m.wire([(x0 - .003, .012, 0), (x0 - .025, .003, -.01), (x0 - .035, .002, .01)], .0014, 4, 3)


@prop('guidebook', v=('plain',), size=(.28, .02, .21), sfx='page', ao=.15, **K('paper'))
def guidebook(m): guidebook_(m)


# ------------------------------------------------------------------ instruments of the Strangers
def syringe_(m, live=True, fluid='#60d8e8', guard=True):
    """Glass barrel in a turned brass cage, needle toward +Z, finger rings at the origin. `open` drives the plunger home."""
    br = '*brass#8a7440'; seg = 16
    with m.at(rx=H):  # lathe axis along +Z
        m(br)
        # stepped nose
        m.lathe([(.013, .07), (.016, .072), (.016, .08), (.012, .084), (.012, .092), (.009, .096), (.009, .106), (.006, .11), (.006, .12), (.0035, .124), (.003, .134), (0, .136)], seg, sharp=.5)
        # breech
        m.lathe([(0, -.012), (.012, -.012), (.017, -.006), (.017, .004), (.014, .008), (.016, .012), (.016, .018), (.013, .02)], seg, sharp=.5)
        if m.hi: m.lathe([(.0175, -.004), (.0175, .003)], 40, flute=20, fd=.04)
        m('glass#eef6f6'); m.lathe([(.0125, .018), (.0125, .072)], seg)
        with moving(m, live, 'fluid', (0, .07, 0), scale=(1, .08, 1)):
            m('fluid', fluid); m.lathe([(0, .03), (.0105, .03), (.0105, .07), (0, .07)], 12)
        m('steel#d0d4d8'); m.lathe([(.0012, .134), (.001, .17), (0, .185)], 6)
        with moving(m, live, 'plunger', (0, 0, 0), move=(0, .037, 0)):
            m('rubber#1a1a1a'); m.cyl(0, .024, 0, .011, .007, 12)
            m(br); m.cyl(0, -.06, 0, .0035, .085, 8, caps='')
            m.lathe([(0, -.064), (.008, -.062), (.006, -.056), (.004, -.054)], 10)
    m(br)
    for i in range(3):  # cage bars
        a = i * TAU / 3 + H; m.rod((.0145 * math.cos(a), .0145 * math.sin(a), .018), (.0145 * math.cos(a), .0145 * math.sin(a), .072), .0018, 4, caps='')
    if m.hi:
        m('paint#e0d8c0')
        for i in range(8): z = .024 + i * .006; m.box(-.0006, .0124, z, .0006 + (.003 if i % 2 else .0015), .0128, z + .0008, b=0)
    m(br)
    for s in (-1, 1):
        m.rod((s * .015, 0, 0), (s * .024, 0, 0), .004, 6)
        m.ring(s * .036, 0, 0, .013, .0028, 18, 6)
    with moving(m, live, 'thumb', (0, 0, 0), move=(0, 0, .037)):
        m(br); m.ring(0, 0, -.076, .013, .0028, 18, 6)
    if guard:  # the folding filigree rest that braces against the brow
        m(br)
        for a in (.35, PI - .35):
            with m.at(0, 0, .1, rz=a):
                P = [(.008, 0, 0), (.03, 0, .012), (.05, 0, .03), (.062, 0, .055)]
                m.wire(P, .0022, 4, 3)
                if m.hi:
                    m.wire([(.008, 0, .012), (.025, 0, .03), (.045, 0, .045), (.062, 0, .055)], .0015, 3, 3)
                    for k in range(3):
                        t = .3 + k * .22; m.tube([(.008 + .054 * t + .006 * math.cos(q), 0, .055 * t + .008 + .006 * math.sin(q)) for q in np.linspace(0, TAU, 8)], .001, 3, caps=False)
                m.ball(.062, 0, .056, .0035, 6)
    m.anchor('tip', (0, 0, .185))


def knife_(m, curved=True):
    """The Strangers' dagger: two finger rings and a stepped blade along +Z, lying flat in XZ."""
    met = '*steel#7a8084'
    m(met)
    with m.at(rx=H, sc=(1, 1, .8)):
        m.lathe([(0, -.075), (.01, -.072), (.014, -.064), (.01, -.056), (.012, -.05)], 12)
        m.lathe([(.015, .03), (.02, .034), (.02, .04), (.016, .043)], 16)
    m('*leather#1e1a18')
    with m.at(rx=H, sc=(1, 1, .8)): m.lathe([(.012, -.052), (.014, -.03), (.013, 0), (.014, .03)], 12)
    if m.hi:
        m('brass#8a7a58')
        with m.at(rx=H, sc=(1, 1, .8)):
            for i in range(6): m.ring(0, -.046 + i * .009, 0, .0138, .0016, 12, 3)
    m(met)
    for s in (-1, 1):
        with m.at(s * .012, 0, .018, rz=-s * H): m.lathe([(.007, 0), (.004, .006), (.005, .012)], 8)
        m.ring(s * .039, 0, .018, .016, .0032, 20, 6)
    L = .22 if curved else .16; bend_ = .1 if curved else 0.
    C = lambda t: bend_ * t ** 2
    W = lambda t: (.019 * (1 - t) ** .8 + .0015) * (1 + (.35 * math.sin(t * PI) if curved else 0))
    secs = []; n = 10
    for i in range(n):
        t0, t1 = i / n, (i + 1) / n; w0 = W(t0); tm = t1 - .004
        # each step juts on the outer edge; the inner edge runs smooth when curved
        for t, k in ((t0, 1.12), (tm, .86)):
            w = W(t) if curved else w0; c = C(t)
            secs.append((.042 + t * L, c - w * k, c + (w * .7 if curved else w * k), w * .35 + .0006, .6 if curved else .5))
    secs.append((.042 + L + .012, C(1.05) - .0004, C(1.05) + .0004, .0004))
    m('steel#b8c0c8')
    with m.at(rz=H): m.blade(secs)
    m('steel#4a5054')
    with m.at(rz=H): m.blade([(z, lerp(a, b, .5), lerp(a, b, .72), t * 1.25 + .0003) for z, a, b, t, *_ in secs[:14:2]])
    m.anchor('tip', (-C(1.05), 0, .054 + L))
