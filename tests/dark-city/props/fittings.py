"""Lamps, doors, windows and other fixed joinery."""
from joinery import *

L = dict(pack='fit', kind='metal')
D = dict(pack='fit', kind='wood', sfx='door')
WARM = '#ffc890'


def bulbglass(m, x, y, z, s=1., down=False):
    """A pear bulb on its holder; y is where the holder starts."""
    with m.at(x, y, z, rx=PI if down else 0, sc=s):
        with m.use('brass#a08040'): m.lathe([(.012, 0), (.016, .01), (.016, .045), (.013, .05)], 10)
        with m.use('glow#ffd8a0'): m.lathe([(.012, .05), (.016, .065), (.028, .085), (.031, .1), (.024, .12), (0, .13)], 12, sharp=-1)


def shade(m, y, r0, r1, h, mat='*shade#e0c090', pleats=0, seg=24, scallop=0, x=0, z=0):
    n = pleats * 2 if pleats and m.hi else seg
    with m.use(mat):
        if scallop and m.hi:
            a = np.linspace(0, TAU, scallop * 6 + 1); G = []
            for t in np.linspace(0, 1, 6):
                sc = np.abs(np.sin(a * scallop / 2)); r = lerp(r0, r1, t ** .8) * (1 + .04 * sc * (1 - t))
                G.append(np.c_[x + r * np.cos(a), y + h * t - .03 * sc * (1 - t) ** 3, z + r * np.sin(a)])
            m.grid(G, lambda c: c - [x, y + h / 2, z], both=True, closed=True)
        else:
            m.lathe([(r0, y), (lerp(r0, r1, .5) * .98, y + h / 2), (r1, y + h)], n if m.hi else 12, x, 0, z, flute=pleats if m.hi else 0, fd=.025, both=True)


def candle(m, x, y, z, h=.15, r=.012):
    with m.use('wax'): m.cyl(x, y, z, r, h, 8, caps='t')
    with m.use('glow#ffa040'): m.lathe([(0, 0), (r * .6, r * .8), (r * .4, r * 1.8), (0, r * 3)], 6, x, y + h + .004, z)


@prop(v=('plain', 'poor', 'cage'), fit='y', **L)
def bulb(m):
    """Hangs from y = .6."""
    with m.part('swing', (0, .6, 0), swing=(.03, 0, .02, 4.5), always=1):
        m('rubber#1a1614'); m.cyl(0, .2, 0, .004, .4, 5, caps='')
        bulbglass(m, 0, .21, 0, 1.1, True)
        if m.v == 'plain':
            m('*enamel#2e4a3a'); m.lathe([(.15, .1), (.15, .11), (.06, .17), (.03, .2), (.02, .23)], 24)
            m('enamel#e0dcd0'); m.lathe([(.02, .225), (.03, .195), (.058, .165), (.147, .105)], 24)
        elif m.v == 'cage':
            m('iron')
            for i in range(6):
                with m.at(ry=i * TAU / 6): m.wire([(0, .2, .02), (0, .14, .07), (0, .06, .07), (0, .01, .02)], .003, 4, 3)
            m.ring(0, .1, 0, .072, .003, 16, 4); m.ring(0, .2, 0, .022, .005, 10, 4)
        else:
            m('porcelain#c8c0b0'); m.cyl(0, .57, 0, .04, .03, 10)
    m.light((0, .08, 0), WARM, 10, 9)


@prop(v=PPG, **L)
def lampTable(m):
    base = m.pick('*brass#8a7040', '*porcelain#3a5a50', '*brass#c8a050'); m(base)
    if m.poor: m.lathe([(0, 0), (.07, 0), (.07, .015), (.02, .04), (.012, .1), (.012, .36)], 12)
    elif m.grand: m.lathe([(0, 0), (.08, 0), (.08, .02), (.04, .04), (.03, .08), (.07, .16), (.075, .22), (.04, .28), (.015, .31), (.012, .38)], 20, flute=0)
    else: m.lathe([(0, 0), (.06, 0), (.09, .08), (.1, .15), (.07, .24), (.025, .3), (.02, .32)], 20); m('brass'); m.cyl(0, .32, 0, .01, .06, 6)
    bulbglass(m, 0, .34, 0, .8)
    if m.grand: shade(m, .33, .17, .09, .21, '*shade#e8c8a0', scallop=8); m('brass'); m.ring(0, .54, 0, .09, .006, 20, 4)
    else:
        shade(m, .32, .17, .1 if m.k else .08, .22, m.pick('*shade#c8a878', '*shade#e0c090', ''), pleats=0 if m.poor else 24)
        m('cloth#5a3a24'); m.ring(0, .322, 0, .17, .005, 24, 4); m.ring(0, .54, 0, .1 if m.k else .08, .005, 20, 4)
    m.light((0, .42, 0), WARM, 6, 6)


@prop(v=PPG, **L)
def lampFloor(m):
    m(m.pick('*iron#3a3430', '*wood#4a2c1a', '*brass#c8a050'))
    m.lathe([(0, 0), (.16, 0), (.16, .02), (.1, .05), (.03, .08), (.02, .12)], 20)
    if m.k == 1: m.lathe([(.02, .1), (.025, .5), (.035, .55), (.02, .6), (.016, 1.3)], 10)
    else: m.cyl(0, .1, 0, .013, 1.25, 8, caps='')
    if m.grand:
        for y in (.5, .9): m.ball(0, y, 0, .03, 10, sy=1.4)
    bulbglass(m, 0, 1.33, 0)
    if m.grand:
        shade(m, 1.3, .215, .12, .29, '*shade#ecd0b0', scallop=10); m('cloth#8a6a30'); m.ring(0, 1.59, 0, .12, .008, 20, 4)
    else:
        shade(m, 1.28, .225, .14, .31, m.pick('*shade#c0a070', '*shade#d8b080', ''), pleats=0 if m.poor else 28)
        m('cloth#4a2c1a'); m.ring(0, 1.282, 0, .224, .006, 24, 4); m.ring(0, 1.59, 0, .14, .006, 20, 4)
    m.light((0, 1.42, 0), WARM, 9, 8)


@prop(v=PPG, fit='y', **L)
def lampDesk(m):
    if m.grand:  # banker's lamp
        m('brass#c8a050'); m.lathe([(0, 0), (.08, 0), (.08, .015), (.03, .03), (.012, .05)], 16)
        m.tube(bend([(0, .04, -.03), (0, .36, -.06), (0, .38, 0)], .05), .009)
        with m.at(0, .31, .02, rz=H):
            m('*opal#2a8a50'); m.lathe([(.07, -.14), (.075, -.12), (.075, .12), (.07, .14)], 16, a0=-H - .3, a1=H + .3, both=True)
            for s in (-1, 1): m.lathe([(.07, s * .14), (0, s * .14)] if s > 0 else [(0, s * .14), (.07, s * .14)], 16, a0=-H - .3, a1=H + .3, both=True)
            m('glow'); m.cyl(0, -.08, 0, .015, .16, 8)
        m('brass'); m.rod((.06, .31, .03), (.06, .22, .03), .002, 4); m.ball(.06, .22, .03, .006, 6)
        m.light((0, .28, .03), '#ffd8a0', 5, 5); return
    body = '*enamel#1c1c1c' if m.k else '*enamel#4a5a48'; m(body)
    m.lathe([(0, 0), (.08, 0), (.08, .015), (.05, .035), (.015, .04)], 18, 0, 0, -.04)
    with m.use('chrome' if m.k else 'brass#8a7040'): m.wire([(0, .03, -.04), (0, .2, -.08), (0, .34, -.06), (0, .37, 0)], .008, 6, 5)
    with m.at(0, .37, .01, rx=-.6 + PI):
        m.lathe([(.02, -.02), (.035, 0), (.04, .04), (.09, .09), (.1, .12)], 20)
        with m.use('enamel#e0dcd0'): m.lathe([(.098, .12), (.088, .092), (.038, .042), (0, .03)], 20)
        bulbglass(m, 0, .02, 0, .7)
    m.light((0, .27, .08), WARM, 5, 5)


@prop(v=PPG, fit='each', **L)
def chandelier(m):
    met = m.pick('*iron#2a2826', '*brass#b08c48', '*brass#d0a850'); m(met)
    n = m.pick(5, 6, 8)
    m.cyl(0, .75, 0, .008, .25, 6, caps=''); m.lathe([(.02, .95), (.07, 1.0)], 12)
    if m.poor:
        m.ring(0, .3, 0, .45, .02, 32, 6)
        for i in range(3):
            a = i * TAU / 3; m.rod((0, .78, 0), (.45 * math.cos(a), .3, .45 * math.sin(a)), .006, 4)
    else:
        m.lathe([(0, .05), (.03, .1), (.02, .15), (.08, .25), (.1, .32), (.05, .4), (.03, .5), (.05, .58), (.02, .65), (.015, .78)], 16)
    for i in range(n):
        a = i / n * TAU
        with m.at(ry=a):
            m(met)
            if m.poor: y, r = .32, .45
            else:
                y, r = .36, .48
                m.wire([(0, .3, .08), (0, .2, .22), (0, .22, .38), (0, y, r)], .012, 6, 4)
                if m.hi: m.wire([(0, .55, .03), (0, .6, .15), (0, .52, .22), (0, .47, .17)], .007, 5, 3)
            m.lathe([(0, 0), (.02, 0), (.06, .03), (.055, .035), (0, .02)], 10, 0, y, r)
            candle(m, 0, y + .02, r, .12, .014)
            if m.grand:
                with m.use('glass#e0f0ff'):
                    m.lathe([(0, -.1), (.015, -.05), (0, 0)], 6, 0, .2, .3); m.lathe([(0, -.08), (.012, -.04), (0, 0)], 6, 0, y, r)
    if m.grand:
        m('glass#e0f0ff'); m.lathe([(0, 0), (.03, .04), (0, .08)], 8, 0, -.0, 0)
        for i in range(16):
            a = i / 16 * TAU; m.lathe([(0, -.07), (.012, -.03), (0, 0)], 5, .2 * math.cos(a), .52, .2 * math.sin(a))
        m(met); m.ring(0, .52, 0, .2, .008, 20, 4)
    m.light((0, .4, 0), '#ffc080', 16, 12)


@prop(v=PPG + ('basket',), fit='each', **L)
def sconce(m):
    if m.v == 'basket':  # leaded glass basket of fruit
        with m.at(0, 0, 0):
            m('lit'); m.lathe([(.03, .02), (.06, .1), (.1, .2)], 16, a0=0, a1=PI, tile='stained', sz=1.6)
            m('brass'); m.lathe([(.1, .2), (.1, .215)], 16, a0=0, a1=PI, sz=1.6); m.ball(0, .02, .01, .02, 8)
            for i in range(9):
                a = (i + .5) / 9 * PI; r = .06 if i % 2 else .03
                m('opal', ['#e04030', '#e0a020', '#60a040', '#a04080'][i % 4]); m.ball(r * math.cos(a) * 1.2, .24 + (.05 if i % 2 == 0 else 0) + (i % 3) * .01, r * math.sin(a) * 1.8 + .01, .035, 8)
        m.light((0, .2, .2), '#ffc890', 5, 5); return
    met = m.pick('*iron#3a3430', '*brass#b08c48', '*brass#d0a850'); m(met)
    with m.at(0, .12, 0, rx=H), m.at(sc=(1, 1, 1.6)): m.lathe([(.05, 0), (.05, .01), (.03, .025), (0, .03)], 14)
    m.wire([(0, .12, .02), (0, .08, .08), (0, .1, .13), (0, .15, .13)], .009, 6, 4)
    m.lathe([(0, .14), (.015, .14), (.035, .17), (.03, .18)], 12, 0, 0, .13)
    if m.grand:
        candle(m, 0, .17, .13, .1, .013); shade(m, .24, .07, .04, .1, '*shade#ecd0b0', seg=16, z=.13)
    elif m.poor:
        bulbglass(m, 0, .17, .13, 1.)
    else:
        m('*opal#ffe0b0'); m.lathe([(.03, .17), (.05, .22), (.065, .3), (.07, .33)], 32 if m.hi else 12, 0, 0, .13, flute=8 if m.hi else 0, fd=.05, both=True)
    m.light((0, .26, .16), WARM, 5, 6)


@prop(v=PPG, fit='each', **L)
def ceilingLamp(m):
    met = m.pick('*iron#3a3430', '*brass#b08c48', '*chrome'); m(met)
    m.lathe([(0, .46), (.03, .46), (.07, .48), (.07, .5)], 16); m.cyl(0, .25, 0, .01, .22, 6, caps='')
    if m.poor:
        m('*enamel#3a4a40'); m.lathe([(.25, .1), (.25, .115), (.12, .2), (.05, .26), (.03, .3)], 24)
        m('enamel#d8d4c8'); m.lathe([(.03, .29), (.05, .255), (.118, .195), (.247, .105)], 24); bulbglass(m, 0, .26, 0, 1.2, True)
    elif m.grand:  # stepped deco dish
        m('*opal#fff0d8'); m.lathe([(0, .05), (.1, .05), (.12, .1), (.18, .12), (.2, .17), (.25, .2), (.25, .24)], 28, sharp=.5)
        m(met); m.ring(0, .24, 0, .25, .012, 28, 5); m.lathe([(0, .0), (.02, .03), (.03, .05)], 10)
        for i in range(3): a = i * TAU / 3; m.rod((0, .4, 0), (.25 * math.cos(a), .24, .25 * math.sin(a)), .005, 4)
    else:
        m.lathe([(.06, .24), (.03, .27), (.015, .3)], 16)
        m('*opal#ffe8c8'); m.lathe([(0, .02), (.08, .04), (.15, .1), (.17, .16), (.13, .22), (.06, .25)], 24, sharp=-1)
    m.light((0, .1, 0), WARM, 12, 10)


# ------------------------------------------------------------------ doors
def casing(m, w, h, d, c=.07):
    """Architrave round an opening w wide and h high."""
    for s in (-1, 1):
        m.box(s * w / 2, 0, -d / 2 + .02, s * (w / 2 + c), h + c, d / 2 - .02)
        for f in (-1, 1):
            m.box(s * (w / 2 + .01), 0, f * (d / 2 - .02), s * (w / 2 + c), h + .01, f * d / 2, b=.006)
            if not m.poor: m.box(s * (w / 2 + .005), 0, f * (d / 2 - .02), s * (w / 2 + c + .005), .2, f * (d / 2 + .008))
    m.box(-w / 2, h, -d / 2 + .02, w / 2, h + c, d / 2 - .02, skip='lr')
    for f in (-1, 1): m.box(-w / 2 - c, h + .01, f * (d / 2 - .02), w / 2 + c, h + c, f * d / 2, b=.006)


def doorknob(m, x, y, t):
    with m.use(m.pick('iron#4a4644', 'brass#b08c48', 'brass#d0a850')):
        for f, s in (('f', 1), ('b', -1)):
            m.box(x - .025, y - .1, s * t, x + .025, y + .08, s * (t + .006), b=.002)
            with m.face(f, x, y, s * (t + .006)), m.at(rx=H): m.lathe([(.012, 0), (.01, .02), (.028, .03), (.03, .042), (.02, .052), (0, .055)], 12)


def leaf(m, w, h, t=.022, glass=None, text=None):
    """A door leaf from x=0 to x=w."""
    st = .11
    for x in (0, w - st): m.box(x, 0, -t, x + st, h, t)
    rails = [(0, .22), (.95, 1.12), (h - .12, h)] if not glass else [(0, .25), (.85, 1.0), (h - .12, h)]
    if m.k == 1 and not glass: rails = [(0, .2)] + [(.2 + i * (h - .3) / 5 + (h - .3) / 5 - .09, .2 + (i + 1) * (h - .3) / 5) for i in range(5)]
    for a, b in rails: m.box(st, a, -t, w - st, b, t, skip='lr')
    for (a0, a1), (b0, b1) in zip(rails, rails[1:]):
        y0, y1 = a1, b0
        if glass and y0 > .8:
            with m.use(glass): m.quad((st, y0, 0), (w - st, y0, 0), (w - st, y1, 0), (st, y1, 0), sub=0)
            for f in (-1, 1): m.frame(st, y0, w - st, y1, f * .004, f * .016, .018, b=.004)
            if text: m.pic(text, w / 2, 1.55, .004, w - 2 * st - .08, (w - 2 * st - .08) / 4, 'f', 'cutout')
            elif glass == 'glass':
                m.box(w / 2 - .012, y0, -.012, w / 2 + .012, y1, .012, b=0)
                for i in (1, 2): yy = lerp(y0, y1, i / 3); m.box(st, yy - .012, -.012, w - st, yy + .012, .012, b=0)
            continue
        m.box(st, y0, -.008, w - st, y1, .008, b=0, skip='lrtd')
        cols = 2 if (m.grand and not glass) else 1
        if cols == 2: m.box(w / 2 - .05, y0, -t, w / 2 + .05, y1, t, skip='td')
        for c in range(cols):
            x0 = st if c == 0 else w / 2 + .05; x1 = (w - st) if cols == 1 or c == 1 else w / 2 - .05
            if m.hi and not m.poor:
                for f in ('f', 'b'):
                    with m.face(f, w / 2 if f == 'b' else 0, 0, 0):
                        a, b = (x0, x1) if f == 'f' else (w / 2 - x1, w / 2 - x0)
                        g = .025; m.mould([(a + g, y0 + g), (b - g, y0 + g), (b - g, y1 - g), (a + g, y1 - g)], [(0, .008), (.04, .018)])
                        m.quad((a + g + .04, y0 + g + .04, .018), (b - g - .04, y0 + g + .04, .018), (b - g - .04, y1 - g - .04, .018), (a + g + .04, y1 - g - .04, .018))
    doorknob(m, w - .065, 1.0, t)
    with m.use('brass#8a7040'):
        for y in (.25, h - .35): m.cyl(0, y, t, .008, .1, 6)


DOORW = ('peel#7a8070', 'wood#5a3020', 'polish#3a1c10')


def onedoor(m, glass=None, text=None, number=False):
    m(wood(m, *DOORW)); w, h = .86, 2.08; casing(m, w, h, .12)
    with m.part('leaf', (-w / 2, 0, 0), rot=(0, -1.65, 0)):
        with m.at(-w / 2 + .003, .005, 0):
            leaf(m, w - .006, h - .01, glass=glass, text=text)
            if number:
                with m.at(w / 2, 1.62, .022), m.at(rx=H, sc=(1, 1, .64)): m('porcelain'); m.cyl(0, -.01, 0, .07, .012, 20)
                m.disc('n614', w / 2, 1.62, .024, .068, ry=.0435)
    m.anchor('handle', (w / 2 - .07, 1.0, .08))


@prop(v=PPG + ('hotel',), **D)
def door(m): onedoor(m, number=m.v == 'hotel')


@prop(v=PPG + ('doctor',), **D)
def doorGlass(m): onedoor(m, 'frost' if m.v in ('plain', 'doctor') else 'glass', 'doortext' if m.v == 'doctor' else None)


@prop(v=PPG, **D)
def doorDouble(m):
    m(wood(m, *DOORW)); w, h = 1.64, 2.32; casing(m, w, h, .14, .08)
    for s, n in ((-1, 'leafL'), (1, 'leafR')):
        with m.part(n, (s * w / 2, 0, 0), rot=(0, s * 1.6, 0)):
            with m.at(s * w / 2, .005, 0, sc=(-s, 1, 1)): leaf(m, w / 2 - .004, h - .01, .025, glass='glass' if m.grand else None)


@prop(v=('plain',), pack='fit', kind='metal', sfx='door')
def doorCell(m):
    m('*iron#3a3c3c')
    for s in (-1, 1): m.box(s * .45, 0, -.05, s * .5, 2.15, .05)
    m.box(-.45, 2.08, -.05, .45, 2.15, .05)
    with m.part('leaf', (-.45, 0, 0), rot=(0, -1.6, 0)):
        m.frame(-.445, .02, .445, 2.07, -.02, .02, .045)
        for i in range(1, 8): x = -.445 + i * .89 / 8; m.cyl(x, .05, 0, .011, 2.0, 8, caps='')
        for y in (.6, 1.5): m.box(-.42, y, -.025, .42, y + .05, .025)
        m.box(.26, .95, -.04, .44, 1.15, .04); m('brass#8a7040')
        with m.at(.34, 1.05, .04, rx=H): m.cyl(0, 0, 0, .02, .006, 10)


# ------------------------------------------------------------------ windows
def sash(m, x0, x1, y0, y1, z, cols, rows, glass=True):
    f = .045; m.frame(x0, y0, x1, y1, z - .018, z + .018, f)
    for i in range(1, cols): x = lerp(x0, x1, i / cols); m.box(x - .012, y0 + f, z - .012, x + .012, y1 - f, z + .012, b=0)
    for j in range(1, rows): y = lerp(y0, y1, j / rows); m.box(x0 + f, y - .012, z - .012, x1 - f, y + .012, z + .012, b=0)
    if glass:
        with m.use('glass#a8b8c0'): m.quad((x0 + f, y0 + f, z), (x1 - f, y0 + f, z), (x1 - f, y1 - f, z), (x0 + f, y1 - f, z), sub=0)


def windowframe(m, d=.15):
    m(wood(m, 'peel#8a8a78', 'paintwood#b8b0a0', 'wood#4a2c1a'))
    w = .55; c = .07
    m.box(-w, 0, 0, w, .04, d, b=.008)  # sill
    for s in (-1, 1): m.box(s * (w - c - .02), .04, 0, s * (w - .02), 1.6, d - .04)
    m.box(-w + .02 + c, 1.6 - c, 0, w - .02 - c, 1.6, d - .04, skip='lr')
    if m.grand: m.box(-w, 1.56, 0, w, 1.62, d, b=.01)
    x = w - c - .02; cols, rows = m.pick((2, 2), (2, 1), (3, 2))
    if m.v == 'night': m.pic('nightwin', 0, .8, .005, 2 * x, 1.5, 'f', 'litsoft')
    sash(m, -x, x, .78, 1.53, .03, cols, rows)
    with m.part('sash', (0, .04, .07), move=(0, .6, 0)): sash(m, -x, x, .04, .82, .07, cols, rows)
    return x


@prop(v=PPG + ('night',), pack='fit', kind='glass')
def window(m): windowframe(m)


@prop(v=PPG + ('night',), pack='fit', kind='wood')
def windowBlinds(m):
    x = windowframe(m, .15)
    m('*paintwood#c8bca0' if not m.grand else '*wood#6a4428'); z = .14
    m.box(-x, 1.47, z - .03, x, 1.53, z + .03)
    with m.part('blind', (0, 1.47, z), scale=(1, .12, 1)):
        n = 30 if m.hi else 16; y0 = .12
        for i in range(n):
            y = lerp(y0, 1.45, i / n); sag = (m.rng.uniform(-.01, .01) if m.poor else 0)
            with m.at(0, y, z, rx=.75, rz=sag): m.box(-x + .01, -.002, -.024, x - .01, .002, .024, b=0, sub=0)
        m.box(-x + .01, y0 - .03, z - .025, x - .01, y0 - .01, z + .025, b=0)
        with m.use('cloth#8a8070'):
            for s in (-.3, .3): m.box(s - .012, y0, z + .022, s + .012, 1.47, z + .026, b=0)
    m('cloth#c8c0a8'); m.rod((x - .06, 1.47, z + .03), (x - .06, .7, z + .03), .003, 4)


@prop(v=PPG, pack='fit', kind='cloth', contact=0)
def curtains(m):
    """`open` draws them apart."""
    m(m.pick('iron', 'wood#3a2418', 'brass#c8a050')); m.rod((-.86, 2.52, 0), (.86, 2.52, 0), .015, 8)
    for s in (-1, 1): m.ball(s * .87, 2.52, 0, .03, 8)
    fab = cloth(m, 'linen#a89c80', 'velvet#5a2a24', 'velvet#6a1420')
    for s in (-1, 1):
        with m.part('left' if s < 0 else 'right', (s * .85, 2.5, 0), scale=(.38, 1, 1.6)):
            m(fab); m.curtain(min(0, s * .86), max(0, s * .86), .01, 2.52, 0, 7, .06)
    if m.grand:
        m('*velvet#6a1420'); m.curtain(-.88, .88, 2.25, 2.58, .07, 12, .02)
        for i in range(6): m.pic('fringe', -.88 + (i + .5) * 1.76 / 6, 2.22, .09, 1.76 / 6, .08, 'f', 'cutout', c='#e0b060')
    m.meta['open'] = .7


@prop(v=PPG, pack='fit', kind='metal')
def radiator(m):
    m(m.pick('*paint#8a8478', '*paint#b0aa98', '*iron#6a6458')); n = 14 if m.hi else 9
    for i in range(n):
        x = lerp(-.39, .39, i / (n - 1))
        for z in ((-.055, .055) if m.hi else (0,)):
            m.box(x - .018, .1, z - (.04 if m.hi else .09), x + .018, .62, z + (.04 if m.hi else .09), b=.012 if m.hi else 0, sub=0)
        m.box(x - .02, .58, -.085, x + .02, .65, .085, b=.015, sub=0); m.box(x - .02, .08, -.085, x + .02, .15, .085, b=.015, sub=0)
        if i in (0, n - 1): m.taper(x, 0, 0, .04, .035, .1, .16, .14)
    for y in (.115, .615): m.rod((-.41, y, 0), (.41, y, 0), .025, 8)
    m('brass#a08040'); m.tube(bend([(.41, .115, 0), (.44, .115, 0), (.44, 0, 0)], .02), .014, 6); m.cyl(.44, .13, 0, .008, .06, 6); m.cyl(.44, .19, 0, .025, .012, 8)


@prop(v=PPG, pack='fit', kind='wood', contact=0)
def stairs(m):
    """Climbs from +Z toward -Z."""
    n = 16; rise, run = 3 / n, 4 / n; w = .56
    body = wood(m, 'worn#5e4a38', 'wood#5a3a24', 'polish#3a1c10')
    for i in range(n):
        z1 = 2 - i * run; y1 = (i + 1) * rise
        m(body); m.box(-w, y1 - .035, z1 - run, w, y1, z1 + (.0 if i == 0 else .025), b=.008)
        m(body if m.k != 1 else 'paintwood#b8b0a0'); m.box(-w, y1 - rise, z1 - .03, w, y1 - .035, z1 - .005, b=0)
        if m.k:
            m('*carpet#6a1e1e' if m.grand else '*carpet#4a4a3a'); m.box(-.36, y1, z1 - run, .36, y1 + .008, z1 + (.004 if i == 0 else .03), b=0, skip='d')
            m.box(-.36, y1 - rise, z1 - .006, .36, y1 - .03, z1, b=0, skip='b')
            if m.grand and m.hi and i: m('brass'); m.rod((-.38, y1 - rise + .015, z1 + .01), (.38, y1 - rise + .015, z1 + .01), .007, 5)
    m(body)
    for s in (-1, 1):
        m.extx([(2, 0), (2, .2), (-2 + .25, 3), (-2, 3), (-2, 2.6), (1.5, 0)], s * w, s * .6)
    m.poly([(-w, 0, 1.5), (w, 0, 1.5), (w, 2.6, -2), (-w, 2.6, -2)], (0, -1, -1))
    m.meta['ramp'] = [[0, 0, 2], [0, 3, -2]]


@prop(v=PPG, pack='fit', kind='wood', contact=0)
def railing(m):
    if m.poor:
        m('*iron#2e2e2e'); m.rod((-1, .97, 0), (1, .97, 0), .022, 8); m.box(-1, .1, -.01, 1, .13, .01, b=0)
        for i in range(17): x = lerp(-.98, .98, i / 16); m.cyl(x, 0 if i % 8 == 0 else .1, 0, .018 if i % 8 == 0 else .008, .97 if i % 8 == 0 else .87, 6, caps='')
        return
    m(wood(m)); m.box(-1, .93, -.04, 1, 1.0, .04, b=.015, seg=2); m.box(-1, 0, -.035, 1, .06, .035)
    for s in (-1, 1): m.cb(s * .96, 0, 0, .08, .93, .08)
    for i in range(1, 14):
        x = lerp(-.96, .96, i / 14)
        if m.grand: m('iron#2a2826'); m.cyl(x, .06, 0, .009, .87, 6, caps='')
        else: m.lathe([(.016, .06), (.016, .2), (.022, .3), (.012, .55), (.016, .8), (.016, .93)], 6, x)
    if m.grand:
        for i in range(6): m.pic('scroll', -.8 + i * .32, .5, 0, .3, .8, 'f', 'cutout')


@prop(v=PPG + ('iron',), pack='fit', kind='stone')
def pillar(m):
    if m.v == 'iron':
        m('*iron#2e3432'); m.cb(0, 0, 0, .5, .1, .5); m.lathe([(.22, .1), (.2, .3), (.14, .5), (.13, .9), (.16, .95), (.12, 1.0)], 16)
        m.lathe([(.12, 1.0), (.11, 3.1)], 32 if m.hi else 10, flute=16 if m.hi else 0, fd=.06)
        m.lathe([(.11, 3.1), (.15, 3.15), (.14, 3.2), (.26, 3.4)], 16); m.cb(0, 3.4, 0, .58, .1, .58); return
    if m.poor:
        m('*brick#b0a098'); m.cb(0, 0, 0, .56, 3.5, .56); m('stone#7a766e'); m.cb(0, 0, 0, .6, .3, .6); m.cb(0, 3.3, 0, .6, .2, .6); return
    if m.k == 1:
        m('*plaster#b8b0a0'); m.cb(0, .9, 0, .5, 2.4, .5); m.cb(0, 3.3, 0, .56, .1, .56); m.cb(0, 3.4, 0, .6, .1, .6)
        m('wood#4a2c1a'); m.cb(0, 0, 0, .56, 1.1, .56); m.cb(0, 1.1, 0, .6, .05, .6); m.cb(0, 0, 0, .6, .15, .6)
        for f in 'fblr':
            with m.face(f): m.panel(-.22, .22, .22, 1.02, .28, .05)
        return
    m('*marble#d8d2c4'); m.cb(0, 0, 0, .6, .15, .6); m.lathe([(.29, .15), (.3, .2), (.26, .25), (.27, .29), (.24, .33)], 28)
    m.lathe([(.24, .33), (.235, 1.5), (.21, 3.1)], 64 if m.hi else 16, flute=16 if m.hi else 0, fd=.05)
    m.lathe([(.21, 3.1), (.23, 3.13), (.22, 3.17), (.28, 3.35)], 28); m.cb(0, 3.35, 0, .6, .15, .6)
    m('gilt'); m.ring(0, 3.15, 0, .225, .015, 28, 5)


@prop(v=PPG, pack='fit', kind='metal', sfx='elevator')
def elevator(m):
    sur = m.pick('*iron#3a3a38', '*wood#4a2c1a', '*marble#3a403c'); met = m.pick('iron#4a4a48', 'brass#a88848', 'brass#d0a850')
    m(sur)
    for s in (-1, 1): m.box(s * .6, 0, -.15, s * .8, 2.4, .12)
    m.box(-.6, 2.05, -.15, .6, 2.4, .12, skip='lr')
    m(met)
    for s in (-1, 1): m.box(s * .6, 0, .12, s * .64, 2.09, .15)
    m.box(-.64, 2.05, .12, .64, 2.09, .15)
    m.ext(arc(0, 2.13, .22, 0, PI, 12, .22), .12, .135)
    u0, v0, u1, v1 = arect('lift'); pts = [(0, 2.14)] + arc(0, 2.14, .2, 0, PI, 16)
    with m.use('inlay'): m.add([(x, y, .137) for x, y in pts], [[0, i, i + 1] for i in range(1, 17)], (0, 0, 1), [((u0 + u1) / 2 + x / .2 * (u1 - u0) / 2 * .96, v0 + (y - 2.14) / .2 * (v1 - v0) * .95 + .002) for x, y in pts])
    m.box(.67, 1.1, .12, .75, 1.3, .135); m('glow#ffb060'); m.ball(.71, 1.2, .14, .015, 8)
    m('matte#0c0a08'); m.quad((-.6, 0, -.14), (.6, 0, -.14), (.6, 2.05, -.14), (-.6, 2.05, -.14))
    for s in (-1, 1):
        with m.part('gateL' if s < 0 else 'gateR', (s * .6, 0, 0), **({'scale': (.15, 1, 1)} if not m.grand else {'move': (s * .58, 0, 0)})):
            m(met); a, b = sorted((0, s * .6))
            if m.grand:
                m.box(a, 0, -.04, b, 2.05, 0); m.pic('deco', (a + b) / 2, 1.6, 0, .5, .14, 'f', 'inlay')
                for i in range(5): x = lerp(a + .1, b - .1, i / 4); m.box(x - .01, .2, 0, x + .01, 1.45, .012, b=0)
                m.disc('medallion', (a + b) / 2, 1.85, .002, .12, 'f', 'inlay', c='#ffd890')
            else:
                for i in range(7): x = lerp(a + .01, b - .01, i / 6); m.box(x - .008, .02, -.01, x + .008, 2.03, .01, b=0)
                for j in range(6 if m.hi else 3):
                    y = .1 + j * (1.9 / (6 if m.hi else 3)); hh = 1.9 / (6 if m.hi else 3)
                    for i in range(6):
                        x0, x1 = lerp(a, b, i / 6), lerp(a, b, (i + 1) / 6)
                        m.beam((x0, y, .012), (x1, y + hh, .012), .012, .006, up=(0, 0, 1), b=0, sub=0); m.beam((x1, y, .012), (x0, y + hh, .012), .012, .006, up=(0, 0, 1), b=0, sub=0)


@prop(v=('plain', 'poor'), pack='fit', kind='wood')
def phoneBooth(m):
    body = wood(m, 'paintwood#6a3a30', 'wood#5a3420', ''); m(body); w = .46
    for sx in (-1, 1):
        for sz in (-1, 1): m.cb(sx * (w - .04), 0, sz * (w - .04), .08, 2.05, .08)
    m.cb(0, 0, 0, .92, .05, .92); m.cb(0, 2.05, 0, .95, .2, .95); m.cb(0, 2.25, 0, .9, .05, .86)
    m.pic('s_phone', 0, 2.15, .475, .7, .16, 'f', 'lit')
    for f in 'blr':
        with m.face(f):
            m(body); m.box(-.38, .05, .41, .38, .8 if f != 'b' else 2.05, .44)
            if f != 'b':
                m.panel(-.36, .1, .36, .76, .44, .06)
                for y in (1.2, 1.62): m.box(-.38, y, .415, .38, y + .03, .435, b=0)
                m.box(-.015, .8, .415, .015, 2.05, .435, b=0)
                m('glass'); m.quad((-.38, .8, .425), (.38, .8, .425), (.38, 2.05, .425), (-.38, 2.05, .425), sub=0)
    with m.part('door', (-.38, 0, .43), rot=(0, -1.5, 0)):
        m(body); m.frame(-.38, .06, .38, 2.04, .41, .45, .07); m.box(-.31, .13, .42, .31, .6, .44); m.box(-.31, .6, .41, .31, .68, .45)
        for y in (1.1, 1.55): m.box(-.31, y, .42, .31, y + .03, .44, b=0)
        m('glass'); m.quad((-.31, .68, .43), (.31, .68, .43), (.31, 1.97, .43), (-.31, 1.97, .43), sub=0)
        m('brass'); m.box(.32, 1.0, .45, .34, 1.15, .475)
    m(body); m.box(-.38, .95, -.41, .38, .98, -.15)
    m('bakelite#151515'); m.box(-.13, 1.2, -.41, .13, 1.62, -.28, b=.015); m.box(-.1, 1.62, -.4, .1, 1.72, -.3, b=.01)
    m.disc('dial', .02, 1.42, -.279, .06); m('bakelite#151515'); m.box(-.19, 1.35, -.36, -.15, 1.58, -.31, b=.012)
    for y in (1.36, 1.56): m.ball(-.17, y, -.335, .035, 8)
    m('chrome'); m.wire([(-.17, 1.33, -.33), (-.2, 1.1, -.3), (-.1, 1.15, -.32), (-.08, 1.22, -.33)], .006, 4)
    m('glow'); m.cyl(0, 2.03, 0, .08, .02, 12)
    m.light((0, 1.9, 0), WARM, 4, 4)


@prop(v=('plain', 'poor', 'grand'), pack='fit', kind='glass', contact=0)
def beads(m):
    m('wood#3a2418'); m.box(-.5, 2.05, -.025, .5, 2.1, .025)
    c = m.pick('#c8b8a0', None, '#ffd890'); n = 8
    for i in range(n):
        x = -.5 + (i + .5) / n
        with m.part(f's{i}', (x, 2.05, 0), swing=(.025, 0, .006, 3 + (i % 3) * .7), always=1):
            L = 2.04 - (m.rng.uniform(0, .3) if m.poor and i else 0)
            for j in range(2):
                l = L / 2; m.pic('beads', x, 2.05 - (j + .5) * l, (i % 2) * .01, .125, l, 'f', 'cutout', c=c, sub=(0, max(0, 1 - l), 1, 1))
