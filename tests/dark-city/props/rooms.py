"""Larger furnishings, kitchens, bars and bathrooms."""
from joinery import *
from furniture import roundtop, F, S

MT = dict(pack='rooms', kind='metal')
WD = dict(pack='rooms', kind='wood')


def bottle(m, x, y, z, h=.3, r=.038, c='#1c2a18', kind=0, seg=10, label=None):
    """kind 0 wine, 1 whisky, 2 squat, 3 decanter."""
    P = [[(0, 0), (r, 0), (r, .62), (r * .8, .72), (r * .36, .8), (r * .36, 1), (0, 1)],
         [(0, 0), (r * 1.1, 0), (r * 1.1, .6), (r * .9, .7), (r * .38, .76), (r * .38, .95), (0, .95)],
         [(0, 0), (r * 1.2, 0), (r * 1.3, .3), (r * 1.1, .5), (r * .4, .62), (r * .4, .8), (0, .8)],
         [(0, 0), (r * 1.4, 0), (r * 1.5, .25), (r * .5, .55), (r * .4, .7), (r * .7, .8), (0, .95)]][kind]
    with m.use('dark', c): m.lathe([(a, b * h) for a, b in P], seg, x, y, z)
    if label: m.wrap(label, x, y + h * .15, z, r * (1.1 if kind == 1 else 1) + .001, h * .35, seg=seg // 2 + 2)
    if m.hi and kind < 3:
        top = P[-1][1] * h
        with m.use('brass#a08040' if kind else 'paint#5a1a1a'): m.cyl(x, y + top - h * .1, z, r * .41, h * .11, seg, caps='t')


def tumbler(m, x, y, z, r=.035, h=.09, fill='#8a4a10'):
    with m.use('glass'): m.lathe([(0, 0), (r * .85, 0), (r, h)], 10, x, y, z)
    if fill:
        with m.use('dark', fill): m.cyl(x, y + .008, z, r * .8, h * .4, 8, r * .88, caps='t')


def tap(m, x, y, z, s=1., reach=.12):
    """A pillar tap with a cross head, spout toward +Z."""
    m.lathe([(.022 * s, 0), (.016 * s, .02 * s), (.014 * s, .07 * s), (.008 * s, .08 * s), (.008 * s, .1 * s)], 8, x, y, z)
    m.tube(bend([(x, y + .05 * s, z), (x, y + .07 * s, z + reach * s), (x, y + .03 * s, z + reach * s)], .03 * s, 3), .01 * s, 6)
    if m.hi:
        for a in (0, H):
            with m.at(x, y + .1 * s, z, ry=a + .4): m.rod((-.03 * s, 0, 0), (.03 * s, 0, 0), .005 * s, 5); m.ball(.03 * s, 0, 0, .008 * s, 5); m.ball(-.03 * s, 0, 0, .008 * s, 5)


@prop(v=PPG, **WD)
def screen(m):
    n = 3; w = .54; pts = [(-.75, -.13), (-.25, .13), (.25, -.13), (.75, .13)]
    for i in range(n):
        (ax, az), (bx, bz) = pts[i], pts[i + 1]; L = math.hypot(bx - ax, bz - az)
        with m.at((ax + bx) / 2, 0, (az + bz) / 2, ry=-math.atan2(bz - az, bx - ax)):
            m(wood(m, 'worn#6e5440', 'wood#3a2418', 'polish#1e1410')); a = L / 2 - .005
            for s in (-1, 1): m.cb(s * (a - .02), 0, 0, .04, 1.7, .03)
            for y in (.12, 1.66) + ((.5,) if not m.poor else ()): m.box(-a + .04, y, -.015, a - .04, y + .04, .015)
            if m.poor:
                m('*cloth#8a8070'); m.box(-a + .04, .16, -.004, a - .04, 1.66, .004, b=0)
            elif m.grand:
                m.pic('screenpanel', 0, 1.1, .004, L - .09, 1.12, 'f', 'print', both=True); m.pic('lattice', 0, .33, 0, L - .09, .34, 'f', 'cutout', (0, 0, 1, .75))
            else:
                m('*damask#6a3a30'); m.box(-a + .04, .54, -.006, a - .04, 1.66, .006, b=0); m.box(-a + .04, .16, -.008, a - .04, .5, .008, b=0)


@prop(v=PPG, fit='y', **WD)
def coatRack(m):
    m(wood(m, 'worn#6e5440', 'wood#3a2418', 'polish#4a2416'))
    m.lathe([(.03, .15), (.025, .4), (.02, 1.6), (.03, 1.7), (.02, 1.74)], 10); finial(m, 0, 1.73, 0, .022)
    for i in range(4):
        with m.at(ry=i * H + PI / 4):
            m.wire([(0, .4, .01), (0, .25, .08), (0, .08, .18), (0, .012, .25)], .016, 6, 4)
            m.wire([(0, 1.5, .01), (0, 1.52, .1), (0, 1.62, .17), (0, 1.7, .17)], .011, 6, 3); m.ball(0, 1.71, .17, .018, 6)
    if not m.poor: m.ring(0, .6, 0, .16, .01, 16, 5)
    # a hat and a coat
    hat(m, .08, 1.66, .08, m.pick('#4a4038', '#3a3a3c', '#1a1a1c'), .3)
    m('*tweed#4a4034' if m.k < 2 else '*cloth#22242a')
    with m.at(ry=-2.3): hangingcoat(m, 0, 1.62, .11)


def hangingcoat(m, x, y, z, L=1.05):
    """An overcoat hung by its collar loop, falling in folds."""
    n = m.n(28, 10); a = np.linspace(0, TAU, n, endpoint=False); rows = []
    for t in np.linspace(0, 1, m.n(10, 4)):
        w = .03 + .14 * (1 - math.exp(-t * 7)) + .03 * t; d = .02 + .05 * (1 - math.exp(-t * 6))
        f = 1 + (.06 + .16 * t) * np.sin(a * 7 + t * 2) * (.7 + .3 * np.sin(a * 3))
        rows.append(np.c_[x + w * np.cos(a) * f, y - L * t + .02 * np.sin(a * 5) * t, z + .03 * t + d * np.sin(a) * f])
    m.loft(rows, caps='ab', crease=-.5)
    for s in (-1, 1): m.wire([(x + s * .1, y - .12, z), (x + s * .17, y - .3, z + .03), (x + s * .17, y - .62, z + .05)], [.04, .045, .04], 8, 3, flat=.7)
    m.wire([(x - .05, y - .06, z + .02), (x, y - .03, z + .06), (x + .05, y - .06, z + .02)], .02, 6, 3)


def hat(m, x, y, z, c='#3a3a3c', tilt=0, s=1.):
    with m.at(x, y, z, rx=tilt, sc=s):
        with m.use('cloth', c):
            m.lathe([(.08, .0), (.15, -.005), (.155, .005), (.085, .012)], 16, sz=1.15, both=True)
            m.lathe([(.085, .0), (.08, .07), (.065, .11), (.03, .1), (0, .09)], 16, sz=1.15)
        with m.use('satin#1a1a1a'): m.lathe([(.087, .012), (.085, .04)], 16, sz=1.15)


@prop(v=PPG, pack='rooms', kind='cloth', contact=0)
def rug(m):
    t = m.pick('rug_poor', 'rug_plain', 'rug_grand'); w, d = 2.28, 1.7
    u, v = np.meshgrid(np.linspace(0, 1, m.n(16, 2) + 1), np.linspace(0, 1, m.n(12, 2) + 1))
    amp = m.pick(.012, .004, .001)
    Y = .008 + amp * (np.sin(u * 9 + v * 4) * .5 + .5) * (np.sin(v * 5) * .5 + .5)
    if m.poor: Y = Y + .012 * np.exp(-((u - .7) * 8 + (v - .5) * 3) ** 2)
    m('weave'); m.grid(np.stack([(u - .5) * w, np.minimum(Y, .022), (.5 - v) * d], -1), (0, 1, 0), tile=t)
    m('carpet#4a2a24'); m.box(-w / 2, 0, -d / 2, w / 2, .008, d / 2, b=0, skip='td')
    if not m.poor:
        for s in (-1, 1):
            with m.at(s * w / 2, .004, 0, ry=s * H):
                for i in range(4): m.pic('fringe', -d / 2 + (i + .5) * d / 4, 0, .03, d / 4, .06, 't', 'cutout')


@prop(v=PPG, pack='rooms', kind='stone')
def fireplace(m):
    body = m.pick('*brick#a89890', '*wood#5a3a24', '*marble#d8d2c4'); m(body)
    ow, oh = .8, .75
    for s in (-1, 1): m.box(s * ow / 2, 0, -.25, s * .72, 1.2, .15)
    m.box(-ow / 2, oh, -.25, ow / 2, 1.2, .15, skip='lr')
    m('soot'); m.box(-ow / 2, 0, -.25, ow / 2, oh, -.15, b=0)
    m.quad((-ow / 2 + .002, 0, .15), (-ow / 2 + .002, 0, -.15), (-ow / 2 + .002, oh, -.15), (-ow / 2 + .002, oh, .15)); m.quad((ow / 2 - .002, 0, -.15), (ow / 2 - .002, 0, .15), (ow / 2 - .002, oh, .15), (ow / 2 - .002, oh, -.15))
    m.quad((-ow / 2, oh - .002, -.15), (ow / 2, oh - .002, -.15), (ow / 2, oh - .002, .15), (-ow / 2, oh - .002, .15))
    m('stone#5a5650' if not m.grand else 'marble#3a3a3a'); m.box(-.6, 0, -.15, .6, .03, .25)
    m(body if not m.poor else 'worn#5a4434'); m.box(-.8, 1.2, -.25, .8, 1.26 if m.grand else 1.3, .22, b=.012, seg=2)
    if m.grand: m.box(-.78, 1.26, -.25, .78, 1.3, .2)
    if not m.poor:
        m(body)
        for s in (-1, 1):
            m.box(s * .5, 0, .15, s * .68, .14, .2); m.box(s * .52, .14, .15, s * .66, 1.08, .18)
            if m.grand:
                for i in range(3): m.cyl(s * (.55 + i * .04), .14, .18, .014, .94, 6, caps='')
            m.box(s * .5, 1.08, .15, s * .68, 1.2, .21)
        with m.use('carved' if not m.grand else 'carved#cfc8b8', m.c if not m.grand else None): m.box(-.45, .95, .15, .45, 1.12, .17, b=0)
        m('iron#2a2a2a' if not m.grand else 'brass'); m.frame(-ow / 2 - .04, 0, ow / 2 + .04, oh + .04, .15, .165, .04, skip='b')
    # grate, logs and embers
    m('iron#222222')
    for i in range(7): x = -.27 + i * .09; m.rod((x, .05, .1), (x, .22, .12), .008, 5)
    m.rod((-.3, .2, .12), (.3, .2, .12), .01, 5); m.box(-.3, .08, -.1, .3, .1, .1, b=0)
    m('ember#ff5a18')
    for i in range(9): m.blob(m.rng.uniform(-.22, .22), .12, m.rng.uniform(-.06, .06), .1, .06, .08, .9, .2, 6)
    m('worn#2a1c14'); m.rod((-.25, .17, 0), (.22, .2, -.04), .045, 7); m.rod((-.2, .2, -.06), (.24, .17, .05), .04, 7); m.rod((-.1, .25, .02), (.15, .24, -.03), .035, 7)
    m.light((0, .35, .3), '#ff8a40', 8, 6, flicker=.6); m.meta['flicker'] = 1.5; m.meta['fx'] = [dict(name='fire', pos=[0, .2, 0], size=.4)]
    m.anchor('top', (0, 1.3, 0))


@prop(v=PPG, **MT)
def stove(m):
    if m.poor:  # cast-iron range
        m('*iron#2c2c2c'); legs4(m, .56, .5, .2, .03, 'cabriole'); m.cb(0, .2, 0, .66, .62, .58); m.cb(0, .82, 0, .7, .04, .64)
        for x in (-.16, .16):
            for z in (-.13, .13): m.cyl(x, .86, z, .1, .012, 14, caps='t')
        m.box(-.28, .3, .29, .1, .7, .31); m.box(.14, .45, .29, .28, .7, .31)
        m('steel#8a8a88'); m.rod((-.3, .76, .32), (.3, .76, .32), .01); m.box(.02, .5, .31, .08, .52, .33)
        return
    body = m.pick('', '*enamel#d8d2bc', '*enamel#2a3a4a'); m(body)
    m('iron#222222')
    for sx in (-1, 1):
        for sz in (-1, 1): m.cyl(sx * .3, 0, sz * .26, .025, .15, 8, .035)
    m(body); m.box(-.35, .15, -.32, .35, .86, .3, b=.03, seg=2)
    m('enamel#e8e4d8' if m.grand else 'iron#2a2a2a'); m.box(-.33, .86, -.3, .33, .875, .28, b=.005)
    m('iron#1e1e1e')
    for x in (-.16, .16):
        for z in (-.14, .13):
            m.ring(x, .885, z, .08, .01, 14, 4); m.cyl(x, .875, z, .03, .015, 8, caps='t')
            if m.hi: m.box(x - .1, .885, z - .005, x + .1, .895, z + .005, b=0); m.box(x - .005, .885, z - .1, x + .005, .895, z + .1, b=0)
    with m.part('door', (0, .25, .3), rot=(1.4, 0, 0)):
        m(body); m.box(-.28, .25, .3, .28, .68, .325, b=.01)
        m('chrome'); m.rod((-.18, .63, .35), (.18, .63, .35), .012)
        for s in (-1, 1): m.rod((s * .16, .63, .32), (s * .16, .63, .35), .008, 5)
    m('bakelite#1a1a1a')
    for i in range(5): m.knob(-.24 + i * .12, .77, .3, .022)
    if m.grand:
        m('brass'); m.box(-.35, .7, .3, .35, .715, .31, b=0)


@prop(v=PPG, **MT)
def fridge(m):
    if m.poor:  # oak icebox
        m('*oak#7a5a3a'); legs4(m, .6, .56, .12, .035, 'square'); carcass(m, .7, .12, 1.5, .64, .04, shelves=(.6, 1.05)); m.cb(0, 1.5, 0, .72, .06, .68)
        cupboard(m, -.33, 1.05, .33, 1.48, .34, 'l', 'door', .04, style='bar'); cupboard(m, -.33, .15, .33, 1.04, .34, 'l', 'door2', .04, style='bar')
        return
    body = '*enamel#dcd8c8' if not m.grand else '*enamel#c8d4c8'
    m('iron#222222'); m.cb(0, 0, -.02, .6, .1, .56)
    m(body); m.box(-.35, .08, -.35, .35, 1.6, .2, b=.08, seg=3)
    m('porcelain#c8ccc8'); m.box(-.28, .3, .2, .28, 1.45, .205, b=0)
    with m.part('door', (.33, .2, .3), rot=(0, 1.9, 0)):
        m(body); m.box(-.34, .22, .2, .34, 1.52, .32, b=.06, seg=3)
        m('chrome'); m.box(-.3, .95, .32, -.27, 1.15, .35, b=.008); m.box(-.31, 1.0, .31, -.26, 1.1, .33)
        m.box(-.12, 1.36, .318, .12, 1.39, .326, b=.003)
        if m.grand:
            for i in range(3): m.box(-.25, .4 + i * .04, .318, .25, .415 + i * .04, .326, b=0)
    m('chrome'); m.pic('vents', 0, .15, .2, .4, .08, 'f', 'inlay')


@prop(v=PPG, **WD)
def counter(m):
    body = wood(m, 'worn#6e5440', 'paintwood#a8b0a0', 'paintwood#d8d0bc'); m(body)
    m.box(-.98, 0, -.3, .98, .1, .22, skip='d'); m.box(-1, .1, -.3, 1, .86, .26)
    n = 4
    for i in range(n):
        x0 = -1 + i * .5
        drawer(m, x0 + .01, .7, x0 + .49, .85, .28, name='drawer' if i == 1 else None, style='cup' if m.k == 1 else None)
        cupboard(m, x0 + .01, .12, x0 + .49, .69, .28, 'l' if i % 2 == 0 else 'r', 'door' if i == 2 else None)
    if m.k == 1:
        m('enamel#7a2a24'); m.box(-1, .86, -.3, 1, .9, .3, b=.01); m('chrome'); m.box(-1.003, .87, .295, 1.003, .89, .303, b=0)
    else:
        m('oak#8a6a48' if m.poor else 'marble'); m.box(-1, .86, -.3, 1, .9, .3, b=.008)
    m.anchor('top', (0, .9, 0))


@prop(v=PPG, **WD)
def bar(m):
    """Customers stand on the +Z side."""
    body = wood(m, 'worn#5a4434', 'wood#4a2a1a', 'polish#3a1a10'); m(body)
    m.box(-1.95, 0, -.12, 1.95, 1.04, .22); m.box(-1.95, 0, -.33, 1.95, .3, -.12)
    for s in (-1, 1): m.box(s * 1.95, .3, -.33, s * 1.9, 1.04, -.12)
    m.box(-1.9, .64, -.33, 1.9, .67, -.12)
    m.box(-2, 1.04, -.35, 2, 1.1, .35, b=.02, seg=2)
    if m.grand:
        m('marble#2a2e2c'); m.box(-1.98, 1.095, -.33, 1.98, 1.104, .33, b=0, skip='d')
    m(body)
    if m.poor:
        with m.opts(jit=.12, grain='y'):
            for i in range(26): x = -1.95 + i * .15; m.box(x + .003, .05, .22, x + .147, 1.03, .24, skip='b', b=.004)
    else:
        for i in range(6):
            x0 = -1.92 + i * .64; m.panel(x0 + .04, .18, x0 + .6, .94, .22, .07, .02, .012)
            if m.grand: m.pic('deco', x0 + .32, .56, .233, .36, .09, 'f', 'inlay')
        for i in range(7): m.cb(-1.92 + i * .64, .1, .24, .07, .94, .05)
    m('matte#151210'); m.box(-1.95, 0, .22, 1.95, .12, .25, b=0)
    m('brass' if not m.poor else 'iron'); m.rod((-1.95, .22, .32), (1.95, .22, .32), .022, 10)
    for i in range(5): x = -1.8 + i * .9; m.tube(bend([(x, .22, .32), (x, .22, .27), (x, .3, .23)], .03), .012, 6)
    # back shelves
    for y in (.3, .67):
        for i, x in enumerate(np.linspace(-1.7, 1.7, 12 if m.hi else 6)):
            if m.rng.random() < .8: bottle(m, x, y, -.24, .28, .035, m.rng.choice(['#1c2a18', '#3a200c', '#2a2a30', '#4a3010']), i % 3, 6)
    m.anchor('top', (0, 1.1, .1)); m.anchor('keeper', (0, 0, -.8))


@prop(v=PPG, **WD)
def reception(m):
    body = wood(m, 'worn#5a4434', 'wood#5a3420', 'polish#3a1a10'); m(body)
    m.box(-1.45, 0, -.1, 1.45, 1.05, .32); m.box(-1.45, .72, -.4, 1.45, .76, -.1)
    for s in (-1, 1): m.box(s * 1.45, 0, -.4, s * 1.4, 1.05, -.1)
    m.box(-1.47, 0, -.1, 1.47, .12, .35)
    for i in range(4):
        x0 = -1.4 + i * .7; m.panel(x0 + .03, .2, x0 + .67, .98, .32, .07, .02, .012)
        if m.grand:
            with m.use('gilt'): m.frame(x0 + .14, .31, x0 + .56, .87, .332, .336, .015, b=0, skip='b')
    if m.grand: m('marble#cfc8b8')
    m.box(-1.5, 1.05, -.15, 1.5, 1.1, .4, b=.015, seg=2)
    m.anchor('top', (0, 1.1, .12)); m.anchor('keeper', (0, 0, -.8)); m.anchor('desk', (0, .76, -.25))


@prop(v=PPG, pack='rooms', kind='cloth')
def booth(m):
    """Two facing benches with a table between, backs along Z; entered from +Z, closed at -Z."""
    fab = cloth(m, 'leather#5a4a3a', 'leather#7a1e1a', 'tuftv#1e3a4a'); fr = wood(m)
    m(fr); m.box(-.7, 0, -.8, .7, 1.1, -.76)
    for s in (-1, 1):
        with m.at(s * .52, 0, .02, ry=-s * H), m.at(sc=(1.1, 1, .72)):
            m(fr); m.box(-.7, 0, -.25, .7, .34, .2); m.box(-.7, 0, -.25, .7, 1.1, -.19)
            m(fab); m.cush(-.69, .33, -.18, .69, .46, .24, .04, .01)
            with m.at(0, .45, -.15, rx=-.12):
                if m.k == 1 and m.hi:
                    for i in range(7): m.cush(-.7 + i * .2, 0, -.05, -.5 + i * .2, .6, .05, .04, .01, 0, 1)
                else: m.cush(-.69, 0, -.05, .69, .6, .05, .04, .02)
            for x in (-.35, .35): m.seat(x, .46, .05)
    m('oak#7a5a3a' if m.poor else 'enamel#c8c0a8' if m.k == 1 else 'polish#2a1610'); m.box(-.27, .72, -.74, .27, .76, .7, b=.012, seg=2)
    if m.k == 1: m('chrome'); m.box(-.275, .73, -.745, .275, .75, .705, b=0, skip='td')
    m('iron#2a2a2a'); m.cyl(0, 0, 0, .04, .72, 10); m.cyl(0, 0, 0, .22, .03, 16, .18)
    m.anchor('top', (0, .76, 0))


@prop(v=PPG, **WD)
def piano(m):
    """A baby grand; the keyboard faces +Z."""
    body = m.pick('*wood#4a3020', '*polish#141212', '*polish#3a1c10'); m(body)
    half = [(-.72, .62), (.72, .62), (.72, .2)] + [tuple(p) for p in spline([(.72, .2), (.6, -.15), (.25, -.4), (.05, -.75), (-.3, -.9), (-.62, -.8), (-.72, -.5)], 4)[1:]]
    out = np.array(half)
    inner = inset(out if area(out) > 0 else out[::-1], .05); o2 = out if area(out) > 0 else out[::-1]
    R3 = lambda p, y: np.c_[p[:, 0], np.full(len(p), y), p[:, 1]]
    m.loft([R3(o2, .62), R3(o2, .92), R3(inner, .92)], crease=.3); m.loft([R3(inner, .92), R3(inner, .8)], inside=True)
    m.poly(R3(o2, .62), (0, -1, 0))
    m('brass#a88848'); m.poly(R3(inner, .8), (0, 1, 0))
    if m.hi:
        m('steel#b0a890')
        for i in range(22):
            x = -.62 + i * .058; L = np.interp(x, [-.7, -.3, .05, .25, .6, .7], [.7, .8, .65, .35, .1, -.1])
            m.quad((x, .83, .5), (x + .012, .83, .5), (x * .8 - .1 + .012, .83, -L + .05), (x * .8 - .1, .83, -L + .05), sub=0, edges=False)
    m(body)
    with m.part('lid', (-.72, .92, 0), rot=(0, 0, .5)):
        m.exty(out, .92, .945, b=.008)
    for x, z in ((-.6, .5), (.6, .5), (-.35, -.7)):
        m.taper(x, .06, z, .07, .12, .56); m.cb(x, .56, z, .14, .06, .14)
        with m.use('brass'): m.cyl(x, 0, z, .03, .06, 8)
    m.cb(0, .1, .45, .2, .06, .08)
    for s in (-1, 1): m.cb(s * .07, .16, .45, .03, .46, .04)
    with m.use('brass'):
        for i in (-1, 0, 1): m.cb(i * .05, .08, .53, .025, .012, .1, b=0)
    # keyboard
    m.box(-.75, .62, .6, .75, .7, .9)
    for s in (-1, 1): m.box(s * .64, .7, .6, s * .75, .8, .9, b=.01)
    m('bakelite#e4dcc4'); m.box(-.64, .7, .72, .64, .725, .89, b=0)
    for i in range(4): m.pic('keys', -.48 + i * .32, .725, .805, .32, .17, 't', 'gloss')
    if m.hi:
        m('bakelite#111111')
        for i in range(28):
            if i % 7 in (0, 1, 3, 4, 5): x = -.64 + (i + 1) * (1.28 / 28); m.box(x - .008, .725, .72, x + .008, .737, .825, b=0, skip='d')
    m(body); m.box(-.64, .72, .6, .64, .92, .72)
    m.anchor('keys', (0, .73, .8)); m.seat(0, .5, 1.25, PI)


@prop(v=('plain',), pack='rooms', kind='wood', on=0)
def wheelchair(m):
    m.seat(0, .48, .02)
    fr = '*wood#5a3a22'
    for s in (-1, 1):
        x = s * .29
        with m.part('wheel' + ('L' if s > 0 else 'R'), (x, .3, -.1), spin=(3, 0, 0)):
            with m.at(x, .3, -.1, rz=H):
                m('rubber'); m.ring(0, 0, 0, .285, .015, 28, 6); m('steel'); m.ring(0, 0, 0, .265, .01, 28, 4); m.ring(0, -s * .03, 0, .23, .008, 24, 4)
                m.cyl(0, -.03, 0, .03, .06, 8)
                for i in range(16 if m.hi else 8):
                    a = i / (16 if m.hi else 8) * TAU; m.rod((0, 0, 0), (.265 * math.cos(a), 0, .265 * math.sin(a)), .003, 3, caps='')
        m('rubber')
        with m.at(s * .2, .08, .3, rz=H): m.ring(0, 0, 0, .065, .015, 12, 5)
        m(fr); m.beam((s * .23, .42, -.25), (s * .23, .42, .25), .035); m.beam((s * .23, .42, -.22), (s * .23, .93, -.32), .035)
        m.beam((s * .23, .42, .2), (s * .23, .15, .3), .03); m.beam((s * .23, .42, .2), (s * .23, .66, .2), .03); m.beam((s * .23, .67, -.27), (s * .23, .67, .24), .05, .025)
        m.beam((s * .23, .92, -.32), (s * .23, .93, -.44), .03)
        m.beam((s * .2, .42, .22), (s * .2, .14, .4), .025)
    m(fr); m.box(-.23, .4, -.24, .23, .43, .24); m.box(-.22, .12, .34, .22, .14, .45)
    m.box(-.23, .88, -.33, .23, .92, -.3)
    with m.at(0, .45, -.23, rx=-.19): m.pic('cane', 0, .23, 0, .44, .42, 'f', 'weave', both=True)
    m('leather#4a2a1c'); m.cush(-.22, .43, -.22, .22, .49, .23, .025, .01)


# ------------------------------------------------------------------ bathroom
def tubring(w, l, n=10):
    """Plan of a tub with round ends, long axis Z."""
    r = w / 2; c = l / 2 - r
    side = [(r, lerp(c, -c, t)) for t in np.linspace(0, 1, max(3, n // 2))[1:-1]]
    return np.array(arc(0, c, r, 0, PI, n) + [(-x, z) for x, z in side] + arc(0, -c, r, PI, TAU, n) + side[::-1])


@prop(v=PPG, pack='rooms', kind='ceramic')
def bathtub(m):
    """Clawfoot bath along Z, taps at -Z."""
    n = m.n(12, 6); o = tubring(.8, 1.7, n)
    def R(y, k, lift=0):
        p = o * [k, 1 - (1 - k) * .55]; yy = y + lift * sstep(.2, .85, p[:, 1])
        return np.c_[p[:, 0], yy, p[:, 1]]
    lift = .0 if m.k < 2 else .08; top = .6 - lift
    outer = m.pick('*enamel#b8b0a0', '*enamel#d8d4c4', '*enamel#1e2a26')
    m(outer); m.loft([R(.13, .62), R(.15, .74), R(.22, .84), R(.35, .9, lift * .4), R(top - .06, .93, lift), R(top - .03, .95, lift)], caps='a', crease=.2)
    m('porcelain#cfc8b4' if m.poor else 'porcelain#e8e6de')
    m.loft([R(top - .035, .95, lift), R(top - .036, .985, lift), R(top - .025, 1.005, lift), R(top - .008, 1.0, lift), R(top + .003, .975, lift), R(top + .003, .935, lift), R(top - .01, .9, lift)], crease=-.5)
    m.loft([R(top - .01, .9, lift), R(top - .08, .87, lift), R(.3, .82, lift * .3), R(.2, .72), R(.17, .6)], inside=True, crease=.2)
    m.poly(R(.17, .6), (0, 1, 0))
    foot = m.pick('iron#3a3836', 'enamel#d8d4c4', 'brass#c8a050'); m(foot)
    for sx in (-1, 1):
        for sz in (-1, 1):
            x, z = sx * .22, sz * .55
            m.wire([(x * .8, .2, z), (x * 1.05, .15, z * 1.03), (x * 1.1, .08, z * 1.05), (x * 1.2, .04, z * 1.08)], [.05, .045, .03, .035], 8, 3)
            m.ball(x * 1.22, .035, z * 1.09, .036, 8)
            if m.hi:
                for a in (-.6, 0, .6): m.rod((x * 1.2, .07, z * 1.08), (x * 1.22 + math.sin(a + sx) * .04, .02, z * 1.09 + sz * .03 * math.cos(a)), .012, 5, .006)
    m('chrome#b8b8b0' if m.k else 'brass#8a7040')
    for s in (-1, 1):
        m.cyl(s * .09, 0, -.8, .014, .5, 8, caps=''); m.tube(bend([(s * .09, .5, -.8), (s * .09, top + .0, -.8), (s * .09, top + .02, -.72)], .04), .014, 8)
        with m.at(s * .09, top + .03, -.74):
            m.rod((-.03, 0, 0), (.03, 0, 0), .006, 5); m.rod((0, 0, -.03), (0, 0, .03), .006, 5)
    m.rod((-.09, top + .01, -.74), (.09, top + .01, -.74), .014); m.tube(bend([(0, top + .01, -.74), (0, top + .02, -.64), (0, top - .05, -.62)], .03), .015, 8)
    m.cyl(0, .17, -.6, .03, .004, 10, caps='t')
    with m.part('water', (0, .2, 0), by='t', move=(0, .25, 0), scale=(1.2, 1, 1.1), show=(.02, 1)):
        m('water#7a9a90'); q = o * [.72, .85]; m.poly(np.c_[q[:, 0], np.full(len(q), .2), q[:, 1]], (0, 1, 0))
    m.anchor('water', (0, .42, 0)); m.meta['water'] = [.62, 1.45]; m.anchor('lie', (0, .2, .1))


@prop(v=PPG, pack='rooms', kind='ceramic')
def sink(m):
    por = 'porcelain#cfc8b4' if m.poor else '*porcelain#e6e4dc'; met = m.pick('brass#8a7040', 'chrome', 'brass#d0a850')
    o = np.array(rrect(.6, .46, .12, m.n(4, 2), 0, .02))
    ang = np.arctan2(o[:, 1] - .02, o[:, 0]); inner = np.c_[np.cos(ang) * .22, .05 + np.sin(ang) * .16]
    R = lambda p, y, k=1: np.c_[p[:, 0] * k, np.full(len(p), y), .05 + (p[:, 1] - .05) * k]
    m(por)
    m.loft([R(o, .68, .5), R(o, .72, .8), R(o, .8, .98), R(o, .84, 1), R(o, .85, .97)], caps='a', crease=.3)
    m.loft([R(o, .85, .97), R(inner, .85)], out=(0, 1, 0))
    m.loft([R(inner, .85), R(inner, .8, .95), R(inner, .74, .7), R(inner, .72, .3)], inside=True, crease=.2)
    m.poly(R(inner, .72, .3), (0, 1, 0))
    m.box(-.28, .84, -.25, .28, .9, -.2, b=.01)
    if m.poor:
        m('iron'); m.tube(bend([(0, .7, .05), (0, .5, .05), (0, .45, 0), (0, .5, -.08), (0, .5, -.25)], .05), .018)
        for s in (-1, 1): m.cyl(s * .22, 0, .15, .014, .76, 8, caps=''); m.rod((s * .22, .3, .15), (s * .22, .3, -.25), .01, 6)
    elif m.grand:
        m(met)
        for s in (-1, 1): m.cyl(s * .25, 0, .18, .015, .78, 8); m.rod((s * .25, .6, .18), (s * .25, .6, -.25), .01)
        m.rod((-.25, .6, .18), (.25, .6, .18), .01); m.cyl(0, 0, .05, .02, .7, 8)
    else: m.lathe([(.13, 0), (.13, .03), (.09, .1), (.07, .4), (.08, .6), (.13, .7)], 16, 0, 0, .02)
    m(met)
    for s in (-1, 1): tap(m, s * .1, .85, -.15, .55, .14)
    m.cyl(0, .72, .05, .025, .003, 8, caps='t')


@prop(v=PPG, pack='rooms', kind='ceramic')
def toilet(m):
    m('porcelain#cfc8b4' if m.poor else '*porcelain#e6e4dc')
    o = circle(1, m.n(20, 10))
    m.stack(o, [(0, .13, .2, 0, .05), (.03, .12, .19, 0, .05), (.15, .09, .13, 0, .03), (.28, .16, .21, 0, .1), (.38, .19, .25, 0, .1), (.4, .18, .24, 0, .1)], crease=.3)
    m.stack(o, [(.4, .18, .24, 0, .1), (.4, .14, .19, 0, .12), (.3, .1, .13, 0, .1), (.26, .05, .06, 0, .08)], inside=True, crease=.3)
    m('water#607870'); m.cyl(0, .27, .08, .07, .002, 10, caps='t')
    m('porcelain#cfc8b4' if m.poor else '*porcelain#e6e4dc')
    m.box(-.1, .25, -.25, .1, .42, -.05, b=.02)
    m.box(-.22, .42, -.35, .22, .77, -.17, b=.03, seg=2); m.box(-.225, .77, -.35, .225, .8, -.16, b=.012)
    m('wood#4a2c1a' if m.k != 1 else 'bakelite#1a1816')
    with m.part('lid', (0, .41, -.1), rot=(-1.45, 0, 0)):
        m.stack(o, [(.405, .185, .235, 0, .12), (.425, .185, .235, 0, .12), (.435, .16, .21, 0, .12)], caps='ab')
    m('chrome'); m.box(-.2, .7, -.17, -.13, .715, -.15, b=.004)


@prop(v=PPG + ('round',), pack='rooms', kind='glass')
def wallMirror(m):
    if m.v == 'round' or m.k == 1:
        k = 1 if m.v == 'round' else 1.33; r = .3
        with m.at(0, r * k, 0, rx=H), m.at(sc=(1, 1, k)):
            m('*chrome#b0b0b0' if m.v == 'round' else '*wood#4a2c1a'); m.lathe([(r - .03, 0), (r, 0), (r, .025), (r - .015, .04), (r - .03, .03)], 36)
            m.lathe([(0, .005), (r - .02, .005)], 36)
            m('mirror'); m.lathe([(r - .028, .025), (0, .025)], 36)
        return
    m('*worn#5a4434' if m.poor else '*gilt'); w = .03 if m.poor else .07
    if m.grand: m.mould([(-.3, 0), (.3, 0), (.3, .8), (-.3, .8)], [(0, 0), (0, .02), (.015, .04), (.035, .03), (.05, .035), (.07, .015)])
    else: m.frame(-.3, 0, .3, .8, 0, .035, w)
    m('mirror'); m.quad((-.3 + w, w, .015), (.3 - w, w, .015), (.3 - w, .8 - w, .015), (-.3 + w, .8 - w, .015))
    m('wood#3a2a20'); m.box(-.29, .01, 0, .29, .79, .01, b=0)


@prop(v=PPG, **MT)
def locker(m):
    body = m.pick('*paint#5a6060', '*paint#4a5a50', '*oak#7a5434'); m(body)
    m.cb(0, 0, 0, 1.16, .1, .44); carcass(m, 1.2, .1, 1.9, .48, .02, shelves=(1.55,))
    for i in (1, 2): m.box(-.6 + i * .4 - .01, .1, -.23, -.6 + i * .4 + .01, 1.88, .24, b=0)
    for i in range(3):
        x0 = -.6 + i * .4
        with m.part(f'door{i}', (x0, .1, .25), rot=(0, -1.8, 0), lag=i * .15):
            m(body); m.box(x0 + .005, .11, .235, x0 + .395, 1.89, .255, b=.005)
            if m.grand: m.panel(x0 + .03, .2, x0 + .37, 1.8, .255, .06, .01)
            else:
                for y in (.35, 1.65): m.pic('vents', x0 + .2, y, .255, .22, .12, 'f', 'inlay', c='#8a948c')
            m('chrome' if not m.grand else 'brass'); m.box(x0 + .33, .95, .255, x0 + .35, 1.08, .275, b=.004)
            m.pic('tag', x0 + .2, 1.45, .256 + (.01 if m.grand else 0), .08, .04, 'f', 'inlay')
