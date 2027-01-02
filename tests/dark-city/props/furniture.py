"""Furniture. Origin at base centre, front toward +Z. Seats at 0.45 m; beds run along Z with the head at -Z."""
from joinery import *

F = dict(pack='furn', kind='wood')
S = dict(pack='furn', kind='cloth')


def bedding(m, w, z0, z1, y, pillows=2):
    """Mattress, covers and pillows over the span z0..z1 with the mattress top at y."""
    hw = w / 2
    m('linen#c8c0ac' if m.poor else 'linen#e0dccf')
    m.cush(-hw, y - .18, z0, hw, y, z1, .05, .01, .003)
    cover = m.pick('*tweed#5e5a4c', '*quilt#d8d0c0', '*damask#8a6a3a')
    zc = z0 + .55
    m(cover); m.drape(-hw, hw, zc, z1, y + .022, m.pick(.2, .26, .36), 'lrf', .02 if m.poor else .012, amp=.02 if m.poor else .008, n=22)
    m('linen#c8c0ac' if m.poor else 'linen#e6e2d6')
    m.drape(-hw - .004, hw + .004, zc - .06, zc + .16, y + .036, .16, 'lr', .01, n=16, amp=.006)
    pw = min(.62, w / pillows - .04)
    for i in range(pillows):
        x = (i - (pillows - 1) / 2) * (w / pillows)
        m.pillow(x, y + .07, z0 + .26, pw, .15, .4, rx=.18, ry=m.rng.uniform(-.12, .12) if m.poor else 0)
    if m.grand:
        m('velvet#6a1c24')
        for i in range(pillows): m.pillow((i - (pillows - 1) / 2) * .5, y + .15, z0 + .42, .36, .12, .36, rx=.9)
        m.drape(-hw - .02, hw + .02, z1 - .5, z1 - .12, y + .045, .3, 'lr', .01, n=16)
    m.anchor('lie', (0, y + .03, (z0 + z1) / 2))


def ironbed(m, w, d, h):
    x, z = w / 2 - .03, d / 2 - .03; hf = h * .75
    m('*iron#4a4a44' if m.poor else '*paint#c8c0a8')
    for sx in (-1, 1):
        m.cyl(sx * x, 0, -z, .018, h - .05, 8, caps=''); m.cyl(sx * x, 0, z, .018, hf - .05, 8, caps='')
        m.box(sx * x - .015, .28, -z, sx * x + .015, .33, z, b=0)
    for zz, hh in ((-z, h - .08), (z, hf - .08)):
        m.tube(bend([(-x, hh - .2, zz), (-x, hh, zz), (x, hh, zz), (x, hh - .2, zz)], .1), .016, 8)
        m.rod((-x, .3, zz), (x, .3, zz), .012); m.rod((-x, hh - .14, zz), (x, hh - .14, zz), .01)
        n = int(w / .13)
        for i in range(1, n):
            xx = lerp(-x, x, i / n); m.rod((xx, .3, zz), (xx, hh - .14, zz), .007, 5, caps='')
            if m.hi: m.ball(xx, (hh + .16) / 2, zz, .014, 6, sy=1.5)
    m('brass#a08040')
    for sx in (-1, 1): m.ball(sx * x, h - .03, -z, .03, 8); m.ball(sx * x, hf - .03, z, .03, 8)


def woodbed(m, w, d, h):
    x, z = w / 2 - .04, d / 2 - .04; m(wood(m)); hf = .62 if not m.grand else .7
    for sx in (-1, 1):
        for sz, hh in ((-1, h), (1, hf)):
            if m.grand:
                m.cb(sx * x, 0, sz * z, .07, .5, .07); m.lathe([(.03, .5), (.04, .55), (.025, .62), (.035, hh - .15), (.03, hh - .1)], 10, sx * x, 0, sz * z); finial(m, sx * x, hh - .1, sz * z, .03)
            else: m.cb(sx * x, 0, sz * z, .06, hh, .06)
        m.box(sx * x - .015, .22, -z, sx * x + .015, .4, z)
    # head and foot boards with a shaped crest
    for sz, hh in ((-1, h - .06), (1, hf - .04)):
        crest = [(lerp(x, -x, t), hh - .1 + .1 * math.sin(t * PI) ** 2) for t in np.linspace(0, 1, 13)]
        m.ext([(-x, .25), (x, .25)] + crest, sz * z - .015, sz * z + .015)
        with m.at(0, 0, sz * z, ry=0 if sz < 0 else 0):
            if m.grand and sz < 0:
                with m.use('tuftv#6a1c24'): m.cush(-x + .1, .55, .015, x - .1, hh - .12, .06, .02)
            elif sz < 0: m.panel(-x + .08, .55, x - .08, hh - .12, .015, .05)
            else: m.panel(-x + .08, .3, x - .08, hh - .12, .015, .05)


@prop(v=PPG, **S)
def bed(m):
    (ironbed if m.poor else woodbed)(m, 1.5, 2.1, 1.0)
    bedding(m, 1.4, -.98, .98, .55)


@prop(v=PPG, **S)
def bedSingle(m):
    if m.k == 1: ironbed(m, 1.0, 2.0, .9)
    elif m.poor:
        m(wood(m)); x, z = .46, .96
        for sx in (-1, 1):
            m.cb(sx * x, 0, -z, .05, .9, .05); m.cb(sx * x, 0, z, .05, .6, .05); m.box(sx * x - .012, .25, -z, sx * x + .012, .38, z)
        for i in range(6): xx = lerp(-.36, .36, i / 5); m.cb(xx, .4, -z, .08, .42, .02); m.cb(xx, .3, z, .08, .25, .02)
        m.box(-x, .8, -z - .015, x, .88, -z + .015); m.box(-x, .53, z - .015, x, .6, z + .015)
    else: woodbed(m, 1.0, 2.0, .9)
    bedding(m, .9, -.93, .93, .52, 1)


@prop(v=PPG, **F)
def nightstand(m):
    m(wood(m)); w, d, h = .5, .4, .65
    if m.poor:
        legs4(m, .42, .32, .62, .02, 'square'); top(m, w, d, h, .03); m.cb(0, .15, 0, .44, .02, .34)
        m.cb(0, .5, 0, .42, .12, .32); drawer(m, -.18, .51, .18, .61, .175, name='drawer', depth=.25)
        book(m, 0, .17, 0, .16, .04, .22, ry=.3)
        return
    legs4(m, .4, .3, .14 if m.grand else .1, .022, 'cabriole' if m.grand else 'taper')
    y0 = .14 if m.grand else .1
    carcass(m, .46, y0, h - .03, .36, shelves=(.48,), z=-.01)
    top(m, w, d, h, .03)
    drawer(m, -.21, .48, .21, h - .05, .18, name='drawer', depth=.25)
    cupboard(m, -.21, y0 + .02, .21, .46, .18, name='door')
    if m.grand:
        m('marble'); m.box(-.25, h - .005, -.2, .25, h + .004, .2, b=.004)


@prop(v=PPG, **F)
def wardrobe(m):
    m(wood(m, 'peel#7a8478', 'wood#6a4428', 'polish#4a2416')); w, d = 1.12, .54
    plinth(m, w, d, .1); carcass(m, w, .1, 1.9, d, .025, shelves=(1.62,))
    cornice(m, w, d, 1.9, .08, .04)
    if m.grand:  # broken pediment
        m.ext([(-.3, 1.97), (.3, 1.97), (.2, 2.02), (0, 2.06), (-.2, 2.02)], .2, .26)
    z = d / 2 + .02
    for s, hg in ((-1, 'l'), (1, 'r')):
        x0, x1 = (-w / 2, 0) if s < 0 else (0, w / 2)
        with m.part('door' + hg.upper(), (s * w / 2, .1, z), rot=(0, s * 1.8, 0)):
            m.box(x0 + .004, .12, z - .025, x1 - .004, 1.89, z - .012, b=0)
            m.frame(x0 + .004, .12, x1 - .004, 1.89, z - .012, z, .08)
            m.box(x0 + .08, .55, z - .012, x1 - .08, .63, z)
            if m.grand:
                with m.use('mirror'): m.quad((x0 + .09, .64, z - .008), (x1 - .09, .64, z - .008), (x1 - .09, 1.8, z - .008), (x0 + .09, 1.8, z - .008))
                with m.use('gilt'): m.frame(x0 + .08, .63, x1 - .08, 1.81, z - .012, z + .004, .02, b=0)
            elif m.k == 1: m.panel(x0 + .1, .65, x1 - .1, 1.79, z - .012, .03, .008)
            m.panel(x0 + .1, .22, x1 - .1, .53, z - .012, .03, .008)
            pull(m, s * .045, 1.05, z, 'knob')
    m('brass'); m.rod((-w / 2 + .03, 1.56, 0), (w / 2 - .03, 1.56, 0), .01)
    for i, c in enumerate(('#3a3a40', '#5a4a3a', '#6a2a2a', '#2a3040')):
        m('tweed', c); m.blob(-.36 + i * .2, 1.1, 0, .12, .85, .42, .4, .08, 10)


@prop(v=PPG, **F)
def dresser(m):
    m(wood(m, 'paintwood#8a9488', 'wood#6a4428', 'polish#4a2416')); w, d, h = 1.06, .46, .9
    plinth(m, w, d, .1); carcass(m, w, .1, h - .03, d)
    m.box(-w / 2 + .02, .12, d / 2 - .03, w / 2 - .02, .5, d / 2 - .02, b=0)
    top(m, 1.1, .5, h, .035)
    z = d / 2 + .012; rows = [.12, .36, .56, .72, h - .05]
    for i in range(3): drawer(m, -w / 2 + .02, rows[i], w / 2 - .02, rows[i + 1], z, name='drawer' if i == 2 else None)
    for s in (-1, 1): drawer(m, min(0, s * (w / 2 - .02)), rows[3], max(0, s * (w / 2 - .02)), rows[4], z, name='drawer2' if s > 0 else None)
    if m.grand:
        m('gilt')
        for s in (-1, 1): m.box(s * (w / 2) - .012, .12, d / 2 - .01, s * (w / 2) + .012, h - .05, d / 2 + .015, b=0)


@prop(v=PPG, **F)
def vanity(m):
    m(wood(m, 'paintwood#a8a090', 'wood#7a4a2c', 'polish#5a2c1a')); h = .76
    top(m, 1.1, .5, h, .03)
    legs4(m, 1.0, .4, .3 if not m.grand else .3, .022)
    for s in (-1, 1):
        m.cb(s * .4, .3, 0, .26, h - .33, .44)
        for i in range(3): drawer(m, s * .4 - .12, .31 + i * .14, s * .4 + .12, .45 + i * .14, .235)
    m.box(-.27, .64, -.2, .27, h - .03, .2); drawer(m, -.26, .65, .26, .73, .235, name='drawer', depth=.3)
    # mirror
    z = -.2; cy = 1.2
    for s in (-1, 1):
        m.cb(s * .3, h, z, .03, .5, .03)
        if m.grand: finial(m, s * .3, h + .5, z, .018)
    if m.grand or m.poor:
        with m.at(0, cy, z, rx=H):
            with m.at(sc=(1, 1, 1.3)):
                m.lathe([(.25, -.015), (.29, -.015), (.3, 0), (.28, .02), (.25, .012), (.25, -.015)], 32)
                with m.use('mirror'): m.lathe([(.255, .005), (0, .005)], 32)
                m.lathe([(0, -.012), (.26, -.012)], 32)
    else:
        m.frame(-.26, .82, .26, 1.58, z - .015, z + .015, .04)
        m.box(-.26, .82, z - .02, .26, 1.58, z - .012, b=0)
        with m.use('mirror'): m.quad((-.22, .86, z), (.22, .86, z), (.22, 1.54, z), (-.22, 1.54, z))
        for s in (-1, 1):
            with m.at(s * .33, 0, z, ry=-s * .5):
                a, b = (0, .2) if s > 0 else (-.2, 0)
                m.frame(a, .86, b, 1.4, -.01, .012, .025)
                with m.use('mirror'): m.quad((a + .02, .88, 0), (b - .02, .88, 0), (b - .02, 1.38, 0), (a + .02, 1.38, 0))
    # scent bottles and a trinket box
    for i, (x, c) in enumerate(((-.42, '#c8a0b0'), (-.34, '#a0c0c8'), (.4, '#d8c080'))):
        m('dark', c); m.lathe([(0, 0), (.03, 0), (.035, .04), (.012, .07), (.01, .09), (0, .09)], 8, x, h, -.08 + i * .03)
        m('brass'); m.ball(x, h + .1, -.08 + i * .03, .014, 6)
    m('polish#2a1a14'); m.cb(.25, h, .05, .14, .06, .1)


def chairframe(m, style, back='splat'):
    x, z, y = .19, .2, .45
    for sx in (-1, 1):
        leg(m, sx * x, z, y - .03, .02, style)
        m.beam((sx * x, 0, -z - .03), (sx * x, y, -z), .035); m.beam((sx * x, y, -z), (sx * x, .9, -z - .04), .035)
        m.beam((sx * x, .16, -z - .02), (sx * x, .16, z), .02)
    m.box(-x, y - .1, z - .012, x, y - .03, z + .012); m.box(-x, y - .1, -z - .012, x, y - .03, -z + .012)
    for sx in (-1, 1): m.box(sx * x - .012, y - .1, -z, sx * x + .012, y - .03, z)
    with m.at(0, y, -z, rx=-.09):
        if back == 'slat':
            for yy in (.18, .32): m.box(-x, yy, -.012, x, yy + .08, .012)
        elif back == 'splat':
            m.ext(mirror([(0, .36), (.2, .35), (.21, .42), (.1, .44), (0, .45)]), -.015, .015)
            m.box(-x, .08, -.01, x, .12, .01)
            m.ext(mirror([(0, .12), (.03, .12), (.05, .2), (.03, .28), (.06, .36), (0, .36)]), -.008, .008)
            for s in (-1, 1): m.cb(s * .11, .12, 0, .018, .24, .015)
        elif back == 'pad':
            m.frame(-x, .1, x, .44, -.018, .018, .035)
            m.ext(mirror([(0, .43), (.12, .43), (.06, .46), (0, .465)]), -.015, .015)
            with m.use('tuftv#7a1c24'): m.cush(-x + .03, .13, -.025, x - .03, .41, .025, .015, .012)


@prop(v=PPG + ('bentwood', 'metal', 'cane'), **F)
def chair(m):
    m.seat(0, .45, .02)
    if m.v == 'bentwood':
        m('*wood#3a2418'); m.cyl(0, .42, 0, .2, .03, 20, b=.008); m.ring(0, .41, 0, .19, .015)
        m.ring(0, .22, 0, .19, .01, 16, 5)
        for a in (.8, 2.34):
            m.wire([(math.cos(a) * .24, 0, math.sin(a) * .24), (math.cos(a) * .2, .25, math.sin(a) * .2), (math.cos(a) * .17, .42, math.sin(a) * .17)], .016)
        m.wire([(-.2, 0, -.24), (-.16, .42, -.15), (-.17, .7, -.2), (-.1, .87, -.23), (0, .89, -.235), (.1, .87, -.23), (.17, .7, -.2), (.16, .42, -.15), (.2, 0, -.24)], .016, 8, 4)
        m.wire([(-.1, .44, -.17), (-.11, .65, -.2), (0, .76, -.22), (.11, .65, -.2), (.1, .44, -.17)], .01, 6, 4)
        return
    if m.v == 'metal':
        m('*chrome#b8bcc0')
        for s in (-1, 1):
            m.tube(bend([(s * .19, .01, -.22), (s * .19, .012, .22), (s * .19, .4, .2), (s * .19, .4, -.2), (s * .19, .85, -.24)], .08), .012)
        m('*leather#7a2a24'); m.cush(-.22, .4, -.2, .22, .46, .23, .025)
        with m.at(0, .72, -.225, rx=-.1): m.cush(-.21, -.14, -.03, .21, .16, .03, .025)
        return
    if m.v == 'cane':
        m('*wood#4a2c1c'); chairframe(m, 'turned', 'none')
        with m.at(0, .45, -.2, rx=-.09):
            m.frame(-.19, .06, .19, .44, -.015, .015, .04); m.pic('cane', 0, .25, 0, .31, .31, 'f', 'weave', both=True)
        m.cb(0, .42, 0, .43, .03, .44); m.pic('cane', 0, .45, 0, .34, .34, 't', 'weave')
        return
    m(wood(m))
    chairframe(m, m.pick('square', 'taper', 'flute'), m.pick('slat', 'splat', 'pad'))
    if m.poor: m.cb(0, .42, .01, .44, .03, .45)
    else:
        m.cb(0, .4, .01, .44, .02, .45)
        m('*leather#5a2a20' if not m.grand else '*velvet#7a1c24'); m.cush(-.22, .41, -.21, .22, .465, .24, .02, .01)


def upholstered(m, w, d, h, n):
    """Shared body of armchairs and sofas."""
    x, z = w / 2, d / 2; arm = m.pick(.13, .17, .2); fab = cloth(m, 'tweed#5a6068', 'leather#6a2a20', 'tuft#4a1c14')
    seatf = cloth(m, 'tweed#5a6068', 'leather#6a2a20', 'leather#4a1c14')
    m(wood(m)); legs4(m, w - .14, d - .14, .14 if m.poor else .1, .03, m.pick('spire', 'block', 'bun'))
    y0 = .14 if m.poor else .09; ah = m.pick(.6, .62, .68)
    m(seatf); m.cush(-x + .02, y0, -z + .02, x - .02, .32, z - .03, .03, .005)
    # back
    m(fab)
    if m.poor: m.cush(-x + .04, .25, -z, x - .04, h, -z + .16, .05, .02)
    elif m.grand: m.cush(-x + .02, .25, -z, x - .02, ah + .02, -z + .2, .07, .03)
    else: m.cush(-x + .06, .25, -z, x - .06, h - .02, -z + .18, .07, .02)
    # arms
    for _ in m.both():
        m(seatf)
        if m.poor: m.cush(x - arm, y0, -z + .02, x, ah, z - .02, .04, .01)
        else:
            m.cush(x - arm, y0, -z + .04, x - .03, ah - .06, z - .01, .03, .01)
            m(fab); m.rod((x - arm / 2 - .005, ah - .07, -z + .1), (x - arm / 2 - .005, ah - .07, z - .005), arm / 2 + .005, 14)
            m(seatf)
            with m.at(x - arm / 2 - .005, ah - .07, z - .005, rx=H): m.lathe([(arm / 2, 0), (arm * .35, .012), (0, .015)], 14)
            if m.grand and m.hi:
                m('brass')
                for i in range(9): m.ball(x - .045, y0 + .05 + i * .05, z - .008, .006, 4)
    # cushions
    iw = (w - 2 * arm - .02) / n; m(seatf)
    for i in range(n):
        a = -x + arm + .01 + i * iw
        sag = .0 if not m.poor else -.01
        m.cush(a + .005, .31, -z + .18, a + iw - .005, .45 + sag, z, .045, .015, .008 if m.poor else .003)
        if m.k == 1:
            with m.at(a + iw / 2, .45, -z + .24, rx=-.2): m.cush(-iw / 2 + .01, -.02, -.07, iw / 2 - .01, h - .5, .07, .05, .02)
        m.seat(a + iw / 2, .45, .08)
    if m.grand:  # bring the back up to full height with a rolled crest
        m(fab); m.cush(-x + .03, ah - .1, -z, x - .03, h - .05, -z + .2, .06, .03); m.rod((-x + .06, h - .09, -z + .1), (x - .06, h - .09, -z + .1), .09, 14)
    if m.k == 1 and n > 1:
        m('damask#8a7040'); m.pillow(-x + .42, .62, -z + .38, .38, .13, .38, rx=1.1, ry=.4)
    if m.poor:
        m('tweed#6e5a48'); m.pillow(x - .38 if n > 1 else .05, .6, -z + .25, .36, .12, .34, rx=1.15, ry=-.3, rz=.2)


@prop(v=PPG + ('wing',), **S)
def armchair(m):
    if m.v == 'wing':
        m('polish#4a2416'); legs4(m, .7, .66, .16, .03, 'cabriole')
        m('*velvet#2e4a3a'); m.cush(-.4, .16, -.4, .4, .34, .4, .03)
        m.cush(-.26, .33, -.22, .26, .46, .42, .05, .015)
        with m.at(0, .3, -.32, rx=-.15): m.cush(-.36, 0, -.08, .36, .68, .08, .06, .03)
        for _ in m.both():
            m.cush(.25, .16, -.36, .41, .6, .38, .05, .01); m.rod((.34, .6, -.2), (.34, .6, .39), .075, 12)
            m.cush(.28, .55, -.4, .38, .95, -.08, .045, .015)
        m.seat(0, .45, .1); return
    upholstered(m, .85, .85, .95, 1)


@prop(v=PPG, **S)
def sofa(m): upholstered(m, 1.9, .85, .85, 3 if not m.grand else 2)


def tablebase(m, w, d, h, style=None, r=.035, apron=.1):
    ix, iz = w / 2 - .08, d / 2 - .08
    legs4(m, ix * 2, iz * 2, h - .035, r, style)
    for s in (-1, 1):
        m.box(-ix, h - .035 - apron, s * iz - .012, ix, h - .035, s * iz + .012); m.box(s * ix - .012, h - .035 - apron, -iz, s * ix + .012, h - .035, iz)


@prop(v=PPG, **F)
def table(m):
    m(wood(m)); top(m, 1.4 if not m.poor else 1.36, .9 if not m.poor else .86, .76 if not m.poor else .75, .035)
    tablebase(m, 1.4, .9, .76, m.pick('square', 'turned', 'flute'))
    if m.poor:
        with m.use('weave#e0d8d0'): m.drape(-.68, .68, -.43, .43, .752, .14, 'lrfb', .01, n=20, amp=.002, tile='gingham')
    if m.grand:
        for s in (-1, 1): m.beam((s * .62, .15, -.37), (s * .62, .15, .37), .04)
        m.beam((-.62, .15, 0), (.62, .15, 0), .04)
    m.anchor('top', (0, .76, 0))


def roundtop(m, r, y, t=.035, seg=32):
    m.lathe([(0, y - t), (r - .01, y - t), (r, y - t * .6), (r, y - t * .3), (r - .01, y), (0, y)], seg, sharp=.5)


@prop(v=PPG + ('cafe',), **F)
def tableRound(m):
    m.anchor('top', (0, .76, 0))
    if m.v == 'cafe':
        m('iron#2a2a2a'); m.lathe([(.22, 0), (.22, .02), (.05, .06), (.03, .1), (.025, .72)], 12)
        m('chrome'); m.cyl(0, .725, 0, .4, .03, 32, caps='b'); m('marble#d8d4c8'); m.cyl(0, .75, 0, .395, .01, 32, caps='t')
        return
    m(wood(m))
    if m.poor:
        legs4(m, .46, .46, .72, .025, 'square'); roundtop(m, .37, .745)
        m('*linen#c8bca0'); a = np.linspace(0, TAU, m.n(48, 16) + 1)
        G = [[((r + f * math.sin(q * 11)) * math.cos(q), y, (r + f * math.sin(q * 11)) * math.sin(q)) for q in a] for r, y, f in ((.385, .55, .02), (.385, .66, .012), (.378, .745, 0), (.36, .758, 0), (0, .758, 0))]
        m.grid(G, lambda c: c - [0, .5, 0], closed=True); return
    if m.grand:  # dressed for dinner
        m(wood(m)[1:]); m.cyl(0, .64, 0, .33, .09, 24, caps='b')
        m('*linen#e8e4da'); a = np.linspace(0, TAU, m.n(64, 16) + 1)
        G = [[((r + f * math.sin(q * 14)) * math.cos(q), y, (r + f * math.sin(q * 14)) * math.sin(q)) for q in a] for r, y, f in ((.39, .3, .025), (.388, .5, .018), (.385, .7, .006), (.38, .748, 0), (.36, .76, 0), (0, .76, 0))]
        m.grid(G, lambda c: c - [0, .5, 0], closed=True, both=True); m(wood(m)[1:])
    else: roundtop(m, .4, .76); m.cyl(0, .64, 0, .33, .09, 24, caps='b')
    m.lathe([(.07, .12), (.05, .2), (.08, .3), (.09, .36), (.05, .46), (.035, .55), (.06, .6), (.08, .65)], 14)
    for i in range(4 if m.grand else 3):
        with m.at(ry=i * TAU / (4 if m.grand else 3) + .4):
            m.wire([(0, .2, .03), (0, .16, .14), (0, .07, .24), (0, .03, .32)], [.04, .035, .025, .025], 8, 4)
            if m.grand:
                with m.use('brass'): m.ball(0, .02, .33, .025, 8)


@prop(v=PPG, **F)
def tableLong(m):
    m.anchor('top', (0, .76, 0))
    if m.grand:
        m(wood(m))
        for x in (-1.1, 1.1):
            m.lathe([(.1, .1), (.07, .25), (.12, .4), (.06, .6), (.1, .72)], 12, x)
            for i in range(4):
                with m.at(x, ry=i * H + .78): m.wire([(0, .16, .05), (0, .1, .25), (0, .02, .4)], [.05, .04, .03], 8, 3)
        m('*linen#e8e4da'); m.drape(-1.56, 1.56, -.51, .51, .758, .34, 'lrfb', .015, n=40, amp=.002)
        return
    m(wood(m)); top(m, 3.2, 1.1, .76, .045)
    if m.poor:  # trestles
        for x in (-1.2, 1.2):
            m.cb(x, 0, 0, .1, .08, .9); m.cb(x, .64, 0, .1, .08, .9); m.cb(x, .08, 0, .08, .56, .16)
            for s in (-1, 1): m.beam((x, .1, s * .35), (x, .4, s * .05), .05)
        m.box(-1.3, .3, -.03, 1.3, .4, .03)
    else:
        tablebase(m, 3.2, 1.1, .75, 'turned', .05, .12)
        for s in (-1, 1): leg(m, 0, s * .47, .72, .05, 'turned')


@prop(v=PPG + ('metal',), **F)
def desk(m):
    """Drawers face +Z; the kneehole runs through."""
    m.anchor('top', (0, .76, 0)); m.anchor('user', (0, 0, .75))
    if m.v == 'metal':
        m('*paint#56604e'); m.box(-.75, .72, -.4, .75, .755, .4, b=.01, seg=2)
        m('matte#2e3a30'); m.box(-.72, .755, -.37, .72, .76, .37, b=0, skip='d')
        m('*paint#56604e')
        for s in (-1, 1):
            m.cb(s * .53, .06, 0, .4, .66, .74); m.cb(s * .53, 0, 0, .36, .06, .7)
            for i in range(3):
                y = .08 + i * .21
                with (m.part('drawer', (0, 0, .37), move=(0, 0, .35)) if (s > 0 and i == 2) else contextlib.nullcontext()):
                    m.box(s * .53 - .18, y, .37, s * .53 + .18, y + .19, .385)
                    with m.use('chrome'): m.box(s * .53 - .06, y + .1, .385, s * .53 + .06, y + .115, .41)
                    if s > 0 and i == 2: m.box(s * .53 - .17, y + .01, -.1, s * .53 + .17, y + .02, .37, b=0); m.box(s * .53 - .17, y, -.1, s * .53 - .16, y + .15, .37, b=0); m.box(s * .53 + .16, y, -.1, s * .53 + .17, y + .15, .37, b=0)
        m.box(-.33, .62, -.37, .33, .72, .3); m.box(-.32, .63, .3, .32, .71, .385)
        return
    m(wood(m, 'worn#6e5440', 'oak#7a5434', 'polish#4a2416')); top(m, 1.5, .8, .76, .04)
    if m.poor:
        tablebase(m, 1.5, .8, .755, 'square', .035, .14)
        m.box(-.4, .6, -.3, .4, .72, .38, skip='f'); drawer(m, -.4, .6, .4, .72, .395, name='drawer', depth=.4)
        return
    if m.grand:
        m('leather#2a4a34'); m.box(-.62, .76, -.28, .62, .763, .28, b=0, skip='d')
        m('gilt')
        with m.face('t', 0, .763, 0): m.frame(-.6, -.26, .6, .26, 0, .001, .012, b=0, skip='b')
        m(wood(m))
    for s in (-1, 1):
        x = s * .52
        with m.at(x):
            plinth(m, .4, .72, .07); carcass(m, .4, .07, .72, .72)
            m.box(-.18, .09, .33, .18, .5, .34, b=0)
            for i in range(3): drawer(m, -.18, .09 + i * .205, .18, .295 + i * .205, .37, name='drawer' if s > 0 and i == 2 else None, depth=.5)
            with m.face('r' if s > 0 else 'l', s * .2, 0, 0): m.panel(-.3, .14, .3, .66, 0, .05)
    # open on both sides, since sets seat people at either
    m.box(-.32, .62, -.36, .32, .72, .33)
    with m.face('b', 0, 0, 0):
        drawer(m, -.31, .62, .31, .715, .37, n=1)
        for s in (-1, 1):
            m.box(s * .52 - .18, .09, .355, s * .52 + .18, .7, .362, b=0); m.panel(s * .52 - .17, .12, s * .52 + .17, .68, .362, .05, .01)
    drawer(m, -.31, .62, .31, .715, .37, name='drawer2', depth=.4, n=1)


@prop(v=PPG, **F)
def deskChair(m):
    m.seat(0, .46, .02)
    base = m.pick('iron#3a3a38', 'oak#7a5434', 'polish#4a2416')
    m(base)
    for i in range(4):
        with m.at(ry=i * H + PI / 4):
            m.beam((0, .2, 0), (0, .07, .34), .045, .05)
            with m.use('iron'): m.ball(0, .03, .34, .03, 6)
    m.cyl(0, .14, 0, .05, .12, 10); m('iron'); m.cyl(0, .26, 0, .02, .12, 8)
    with m.part('swivel', (0, .38, 0), rot=(0, 1.2, 0)):
        m('*oak#7a5434' if not m.grand else '*polish#4a2416')
        if m.poor: m('*worn#6e5440')
        m.cb(0, .38, 0, .5, .04, .48)
        if not m.poor:
            with m.use('*leather#2e4a34' if not m.grand else '*tuft#5a1c18'): m.cush(-.24, .41, -.22, .24, .47, .24, .025, .01)
        else:
            with m.use('tweed#5a5040'): m.cush(-.2, .42, -.18, .2, .455, .2, .015, .01)
        if m.grand:
            with m.use('*tuft#5a1c18'):
                with m.at(0, .45, -.2, rx=-.1): m.cush(-.25, 0, -.05, .25, .55, .06, .05, .02)
                for s in (-1, 1): m.cush(s * .23, .45, -.24, s * .3, .68, .18, .03, .01)
            return
        # horseshoe rail on spindles
        rail = [(math.sin(a) * .27, .66 + .26 * float(sstep(1.5, .6, abs(a))), -math.cos(a) * .26) for a in np.linspace(-2.0, 2.0, 21)]
        m.tube(rail, .025, 8, flat=.7, up=(0, 1, 0))
        for a in np.linspace(-1.9, 1.9, 13 if m.hi else 7):
            y = .66 + .26 * float(sstep(1.5, .6, abs(a)))
            m.rod((math.sin(a) * .22, .41, -math.cos(a) * .21), (math.sin(a) * .27, y, -math.cos(a) * .26), .011, 6, caps='')
        if m.k == 1:
            with m.at(0, .8, -.25, rx=-.1): m.ext(mirror([(0, -.1), (.16, -.08), (.18, .08), (0, .12)]), -.012, .012)


@prop(v=PPG, **F)
def stool(m):
    m.seat(0, .75, 0)
    if m.poor:
        m(wood(m)); m.cyl(0, .71, 0, .17, .04, 16)
        for i in range(4):
            a = i * H + .78; c, s = math.cos(a), math.sin(a); m.rod((c * .24, 0, s * .24), (c * .12, .72, s * .12), .018, 6)
            b = a + H; m.rod((c * .19, .28, s * .19), (math.cos(b) * .19, .28, math.sin(b) * .19), .01, 5)
        return
    if m.grand:
        m('chrome'); m.lathe([(0, 0), (.2, 0), (.2, .015), (.05, .05), (.03, .1), (.03, .66)], 20); m.ring(0, .3, 0, .16, .01)
        for i in range(3):
            a = i * 2.09; m.rod((0, .3, 0), (.16 * math.cos(a), .3, .16 * math.sin(a)), .008, 5)
        m.cyl(0, .65, 0, .19, .04, 24)
        m('*leather#8a1c1c'); m.lathe([(.19, .69), (.2, .72), (.18, .75), (0, .755)], 24); return
    m(wood(m)); m.cyl(0, .68, 0, .18, .03, 20)
    for i in range(4):
        a = i * H + .78; c, s = math.cos(a), math.sin(a); m.rod((c * .24, 0, s * .24), (c * .13, .69, s * .13), .016, 8, .022)
    m('brass'); m.ring(0, .26, 0, .2, .01, 20, 5)
    m('*leather#5a2a20'); m.lathe([(.18, .71), (.19, .73), (.16, .75), (0, .755)], 20)


@prop(v=PPG, **F)
def bench(m):
    for x in (-.4, .4): m.seat(x, .45, .03)
    if m.grand:  # settle with a panelled back
        m(wood(m)); m.box(-.8, .38, -.25, .8, .42, .28)
        m.box(-.78, .1, .22, .78, .38, .25); m.box(-.78, .1, -.27, .78, .85, -.23)
        for i in range(4): m.panel(-.76 + i * .38, .48, -.38 + i * .38, .82, -.23, .04)
        for s in (-1, 1): m.extx([(-.3, 0), (.3, 0), (.3, .62), (.2, .66), (-.15, .66), (-.25, .85), (-.3, .85)], s * .78 - .02, s * .78 + .02)
        m('*velvet#6a1c24'); m.cush(-.75, .42, -.22, .75, .47, .27, .02, .01); return
    end = m.pick('iron#2e2e2c', 'wood#5a3a24', '')
    m(end)
    for s in (-1, 1):
        x = s * .72
        if m.poor:
            m.tube(bend([(x, 0, .25), (x, .42, .2), (x, .42, -.18), (x, .85, -.28)], .06), .018, 6)
            m.tube([(x, 0, -.25), (x, .42, -.15)], .018, 6); m.tube(bend([(x, .42, .2), (x, .62, .22), (x, .62, -.22)], .05), .015, 6)
            if m.hi:
                with m.at(x, 0, 0, ry=H): scrollwork(m, 0, .25, 0, .1, .008)
        else:
            m.cb(x, 0, .22, .05, .64, .05); m.beam((x, 0, -.26), (x, .85, -.24), .05); m.cb(x, .62, 0, .06, .03, .54); m.cb(x, .36, 0, .04, .06, .48)
    m(wood(m, 'worn#6a5a48', 'wood#6a4428', ''))
    with m.opts(jit=.08):
        for i in range(5): m.box(-.8, .42, -.2 + i * .095, .8, .45, -.12 + i * .095)
        with m.at(0, .45, -.2, rx=-.2):
            for i in range(3): m.box(-.8, .1 + i * .1, -.01, .8, .18 + i * .1, .015)


@prop(v=PPG, **F)
def benchPlain(m):
    for x in (-.4, .4): m.seat(x, .45, 0)
    m(wood(m))
    if m.grand:
        legs4(m, 1.45, .3, .36, .03, 'turned'); m.cb(0, .3, 0, 1.56, .07, .38)
        m('*tuftv#6a1c24'); m.cush(-.8, .36, -.2, .8, .45, .2, .035, .01); return
    if m.poor:
        for i in range(3): m.box(-.8, .41, -.2 + i * .14, .8, .45, -.08 + i * .14)
    else: top(m, 1.6, .4, .45, .045)
    for s in (-1, 1):
        m.extx([(-.18, 0), (-.08, 0), (0, .1), (.08, 0), (.18, 0), (.16, .41), (-.16, .41)], s * .62 - .02, s * .62 + .02)
    m.box(-.62, .25, -.015, .62, .35, .015)


@prop(v=PPG, **F)
def bookshelf(m):
    m(wood(m, 'worn#6e5440', 'oak#7a5434', 'polish#4a2416')); w, d = .94, .32
    m.cb(0, 0, 0, w, .1, d, skip='d'); sh = [.46, .82, 1.18, 1.54]
    carcass(m, w, .1, 1.92, d, .025, shelves=sh); cornice(m, w, d, 1.92, .08, .03)
    for i, y in enumerate([.125] + sh):
        bookrow(m, -w / 2 + .03, w / 2 - .03, y, .12, .28, .2, .6 if m.poor else .95)
    if m.grand:
        m('gilt')
        for s in (-1, 1): m.box(s * (w / 2 - .012) - .008, .15, d / 2, s * (w / 2 - .012) + .008, 1.88, d / 2 + .008, b=0)


@prop(v=PPG, **F)
def cabinet(m):
    m(wood(m, 'paintwood#9aa494', 'wood#6a4428', 'polish#4a2416')); w, d = 1.14, .42
    plinth(m, w, d, .1); carcass(m, w, .1, .85, d, shelves=(.45,)); top(m, 1.18, .45, .88, .03)
    z = d / 2 + .015
    cupboard(m, -w / 2 + .02, .12, 0, .83, z, 'l', 'doorL'); cupboard(m, 0, .12, w / 2 - .02, .83, z, 'r', 'doorR')
    ud = .32; uz = -d / 2 + ud / 2
    carcass(m, w - .04, .88, 1.72, ud, shelves=(1.16, 1.44), z=uz); cornice(m, w - .04, ud, 1.72, .08, .03, uz)
    for s, hg in ((-1, 'l'), (1, 'r')):
        cupboard(m, min(0, s * (w / 2 - .03)), .9, max(0, s * (w / 2 - .03)), 1.7, uz + ud / 2 + .02, hg, 'glass' + hg.upper(), glass=True)
    for y in (.88, 1.16, 1.44):
        for i in range(5):
            x = -.4 + i * .2
            if m.poor:
                m('porcelain', m.rng.choice(['#d8d0c0', '#a8b8c0', '#c8b8a0'])); m.lathe([(0, 0), (.05, 0), (.06, .12), (.05, .14), (.05, .16), (0, .16)], 10, x, y, uz)
            else:
                with m.at(x, y + .11, uz - .06, rx=1.35):
                    m('porcelain'); m.lathe([(0, 0), (.07, 0), (.11, .02)], 16); m.disc('china', 0, .012, 0, .1, 't', seg=16)


@prop(v=PPG, pack='furn', kind='metal')
def filing(m):
    body = m.pick('*paint#5a5e58', '*paint#4e5a4a', '*oak#7a5434'); m(body); hd = 'chrome#b0b0b0' if not m.grand else 'brass'
    w, d, h = .45, .62, 1.35
    carcass(m, w, 0, h, d, .015, z=-.015)
    for i in range(4):
        y0 = .06 + i * .32; y1 = y0 + .31; z = d / 2 - .015
        with (m.part('drawer', (0, y0, z), move=(0, 0, .42)) if i == 2 else contextlib.nullcontext()):
            m(body); m.box(-w / 2 + .015, y0, z - .02, w / 2 - .015, y1, z + .005)
            m(hd); m.box(-.06, y0 + .12, z + .005, .06, y0 + .135, z + .03)
            m.pic('tag', 0, y0 + .21, z + .005, .1, .05, 'f', 'inlay')
            if i == 2:
                m(body); m.box(-.19, y0 + .02, z - .55, .19, y0 + .03, z - .02, b=0)
                for s in (-1, 1): m.box(s * .19 - .005, y0 + .02, z - .55, s * .19 + .005, y0 + .2, z - .02, b=0)
                m('card#b89a64')
                with m.opts(jit=.1):
                    for j in range(10 if m.hi else 4): zz = z - .06 - j * (.045 if m.hi else .11); m.box(-.17, y0 + .03, zz, .17, y0 + .27, zz + .02, b=0)
    m(body); m.box(-w / 2, 0, d / 2 - .035, w / 2, .06, d / 2 - .015, b=0)


@prop(v=PPG, **F)
def sideboard(m):
    m(wood(m)); w, d = 1.54, .46; y0 = m.pick(.12, .16, .2)
    legs4(m, w - .1, d - .1, y0, .03, m.pick('square', 'taper', 'flute'))
    carcass(m, w, y0, .91, d, shelves=(.45,)); top(m, 1.6, .5, .95, .04)
    m.box(-w / 2 + .02, .74, -d / 2, w / 2 - .02, .76, d / 2, b=0)
    z = d / 2 + .012; cw = (w - .04) / 4
    for i in range(4):
        x0 = -w / 2 + .02 + i * cw
        drawer(m, x0, .76, x0 + cw, .89, z, name='drawer' if i == 1 else None)
        cupboard(m, x0, y0 + .02, x0 + cw, .74, z, 'l' if i % 2 == 0 else 'r', 'door' if i == 2 else None)


@prop(v=PPG, **F)
def coffeeTable(m):
    m(wood(m)); m.anchor('top', (0, .45, 0))
    if m.grand:
        legs4(m, .86, .42, .41, .028, 'cabriole'); m.cb(0, .36, 0, .94, .06, .5)
        m('gilt'); m.cb(0, .415, 0, 1.0, .015, .55, b=0); m('marble#c8c0b0'); m.box(-.5, .425, -.275, .5, .45, .275, b=.008); return
    top(m, 1.0, .55, .45, .03); tablebase(m, 1.04, .6, .455, None, .025, .06); m.cb(0, .12, 0, .9, .02, .46)
    if m.k == 1: book(m, -.2, .14, 0, .2, .03, .26, ry=.2); book(m, -.19, .17, 0, .17, .03, .23, ry=.5)
