"""Shared parts and palettes for furniture."""
from kit import *

# palettes by rank: poor, plain, grand
WOODS = ('worn#6e5440', 'wood#6a4428', 'polish#4a2416')
TRIMS = ('iron#3a3836', 'brass#b08c48', 'brass#d0a850')
CLOTHS = ('tweed#6a6252', 'velvet#5a3a2a', 'damask#7a2a24')
LEATHERS = ('leather#4e3a2a', 'leather#6a2e20', 'leather#3e1a14')
PAINTS = ('peel#8a9484', 'paintwood#b8b09a', 'paintwood#d8d0bc')
BOOKC = ['#5a1e1a', '#3b2416', '#1f3326', '#23304a', '#6b4a22', '#7a2f1c', '#2b2b2b', '#8a7448', '#4a1f2e']


def wood(m, *alt): return '*' + (m.pick(*alt) if alt else m.pick(*WOODS))
def trim(m): return m.pick(*TRIMS)
def cloth(m, *alt): return '*' + (m.pick(*alt) if alt else m.pick(*CLOTHS))
def darker(spec, k=.8):
    star = '*' if spec.startswith('*') else ''; n, _, c = spec.lstrip('*').partition('#')
    return (star + n, rgb('#' + c if c else DEFAULT[n]) * k)


def leg(m, x, z, h, r=.025, style=None, y=0):
    """A furniture leg from y up to y + h."""
    style = style or m.pick('square', 'taper', 'turned')
    if style == 'square': m.cb(x, y, z, r * 1.7, h, r * 1.7)
    elif style == 'taper':
        m.taper(x, y, z, r * 1.1, r * 1.8, h * .8); m.cb(x, y + h * .8, z, r * 1.8, h * .2, r * 1.8)
    elif style == 'turned':
        k = h * .82
        m.lathe([(r * .55, 0), (r * .7, k * .04), (r * .55, k * .1), (r * .95, k * .62), (r * .6, k * .72), (r * 1.05, k * .78), (r * .6, k * .84), (r * .9, k * .92), (r * .9, k)], 10, x, y, z)
        m.cb(x, y + k, z, r * 1.9, h - k, r * 1.9)
    elif style == 'flute':
        k = h * .82
        m.lathe([(r * .6, 0), (r * .75, k * .06), (r * .6, k * .1)], 10, x, y, z)
        m.lathe([(r * .62, k * .1), (r * .95, k * .9)], 24 if m.hi else 8, x, y, z, flute=8 if m.hi else 0, fd=.1)
        m.lathe([(r * .95, k * .9), (r * 1.1, k * .95), (r * .9, k)], 10, x, y, z)
        m.cb(x, y + k, z, r * 1.9, h - k, r * 1.9)
    elif style == 'cabriole':
        sx, sz = (1 if x >= 0 else -1), (1 if z >= 0 else -1); o = lambda a, t: (x + sx * a * r, y + h * t, z + sz * a * r)
        m.wire([o(.5, .03), o(.6, .08), o(0, .3), o(.5, .65), o(.9, .85), o(.3, 1)], [r * .8, r * .9, r * .7, r * 1., r * 1.4, r * 1.2], 8, 3)
    elif style == 'bun': m.lathe([(r * .7, 0), (r * 1.3, h * .3), (r * 1.35, h * .55), (r * .9, h * .85), (r, h)], 10, x, y, z)
    elif style == 'block': m.taper(x, y, z, r * 1.6, r * 2.4, h)
    elif style == 'tube': m.cyl(x, y, z, r * .5, h, 8, caps='')
    elif style == 'spire': m.cyl(x, y, z, r * .5, h, 8, r, caps='')


def legs4(m, w, d, h, r=.025, style=None, y=0, z=0):
    for sx in (-1, 1):
        for sz in (-1, 1): leg(m, sx * w / 2, z + sz * d / 2, h, r, style, y)


def pull(m, x, y, z, style=None, w=.09):
    """A drawer handle on a front facing +Z."""
    style = style or m.pick('knob', 'bar', 'bail')
    with m.use(trim(m) if style != 'wood' else darker(wood(m), .8)):
        if style in ('knob', 'wood'): m.knob(x, y, z, .014)
        elif style == 'bar':
            m.box(x - w / 2, y - .006, z + .016, x + w / 2, y + .006, z + .026, b=.002)
            if m.hi:
                for s in (-1, 1): m.box(x + s * w * .38 - .005, y - .005, z, x + s * w * .38 + .005, y + .005, z + .018, b=0, skip='fb')
        elif style == 'bail':
            m.box(x - w / 2 - .01, y - .015, z, x + w / 2 + .01, y + .02, z + .004, b=0, skip='b')
            if m.hi:
                m.tube([(x + w / 2 * math.cos(a), y - .03 * math.sin(a), z + .012) for a in np.linspace(0, PI, 7)], .004, 4)
                for s in (-1, 1): m.ball(x + s * w / 2, y, z + .01, .008, 6)
        elif style == 'cup':
            with m.at(x, y, z, rx=H): m.lathe([(.035, 0), (.03, .015), (0, .022)], 8, a0=0, a1=PI)


def drawer(m, x0, y0, x1, y1, z, d=.02, style=None, n=None, name=None, depth=.35):
    """Drawer front. With a name it slides out."""
    def front():
        m.box(x0 + .003, y0 + .003, z - d, x1 - .003, y1 - .003, z)
        if m.grand and m.hi: m.frame(x0 + .02, y0 + .02, x1 - .02, y1 - .02, z, z + .005, .012, skip='b', b=.002)
        k = n or (2 if x1 - x0 > .6 else 1)
        for i in range(k): pull(m, lerp(x0, x1, (i + .5) / k), (y0 + y1) / 2, z, style)
    if not name: return front()
    with m.part(name, (0, 0, z), move=(0, 0, depth * .7)):
        front()
        with m.use('oak#8a6a48'):
            a, b, c, e = x0 + .015, x1 - .015, y0 + .015, y1 - .03; zb = z - d - depth
            m.box(a, c, zb, b, c + .01, z - d, b=0); m.box(a, c, zb, a + .012, e, z - d, b=0); m.box(b - .012, c, zb, b, e, z - d, b=0); m.box(a, c, zb, b, e, zb + .012, b=0)


def cupboard(m, x0, y0, x1, y1, z, hinge='l', name=None, d=.022, glass=False, swing=1.7, style=None):
    """A panelled door hinged on side `hinge`."""
    w = min(.07, (x1 - x0) * .2)
    def leaf():
        a, b, c, e = x0 + .003, x1 - .003, y0 + .003, y1 - .003
        if glass:
            m.frame(a, c, b, e, z - d, z, w)
            with m.use('glass'): m.quad((a + w, c + w, z - d / 2), (b - w, c + w, z - d / 2), (b - w, e - w, z - d / 2), (a + w, e - w, z - d / 2), sub=0)
            if m.hi:
                mx, my = (a + b) / 2, (c + e) / 2
                m.box(mx - .008, c + w, z - d * .8, mx + .008, e - w, z - d * .2, b=0)
                for f in ((.5,) if e - c < .8 else (.33, .66)): yy = lerp(c, e, f); m.box(a + w, yy - .008, z - d * .8, b - w, yy + .008, z - d * .2, b=0)
        else:
            m.box(a, c, z - d, b, e, z - d * .5, b=0)
            m.panel(a, c, b, e, z - d * .5, w, d * .5)
        hx = b - w / 2 if hinge == 'l' else a + w / 2
        pull(m, hx, (c + e) / 2 if e - c < 1 else min(c + (e - c) / 2, 1.05), z, style or 'knob')
    if not name: return leaf()
    px = x0 if hinge == 'l' else x1
    with m.part(name, (px, y0, z), rot=(0, -swing if hinge == 'l' else swing, 0)): leaf()


def carcass(m, w, y0, y1, d, t=.02, z=0, shelves=(), back=True):
    """An open-fronted case."""
    x0, x1, z0, z1 = -w / 2, w / 2, z - d / 2, z + d / 2
    m.box(x0, y0, z0, x0 + t, y1, z1); m.box(x1 - t, y0, z0, x1, y1, z1)
    m.box(x0 + t, y0, z0, x1 - t, y0 + t, z1, skip='lr'); m.box(x0 + t, y1 - t, z0, x1 - t, y1, z1, skip='lr')
    for y in shelves: m.box(x0 + t, y - t, z0 + .01, x1 - t, y, z1 - .01, skip='lr')
    if back:
        with m.tone(.75): m.box(x0 + t, y0 + t, z0, x1 - t, y1 - t, z0 + .01, b=0, skip='lrtd')


def cornice(m, w, d, y, h=.06, o=.03, z=0):
    """A stepped crown moulding round the top of a case."""
    if m.poor: return m.cb(0, y, z, w + o, h * .5, d + o)
    m.cb(0, y, z, w + o * .6, h * .35, d + o * .6)
    if m.grand:
        with m.use('*carved' if m.tint else 'carved', m.c): m.cb(0, y + h * .35, z, w + o * 1.2, h * .35, d + o * 1.2, b=0)
    else: m.cb(0, y + h * .35, z, w + o * 1.2, h * .35, d + o * 1.2)
    m.cb(0, y + h * .7, z, w + o * 2, h * .3, d + o * 2)


def top(m, w, d, y, t=.03, z=0, x=0):
    """A table top whose upper face is at y."""
    m.box(x - w / 2, y - t, z - d / 2, x + w / 2, y, z + d / 2, b=min(.012, t * .4), seg=2 if not m.poor else 1)
    if m.grand: m.box(x - w / 2 + .015, y - t - .012, z - d / 2 + .015, x + w / 2 - .015, y - t, z + d / 2 - .015, b=.004, skip='t')


def plinth(m, w, d, h, z=0):
    if m.grand:
        legs4(m, w - .1, d - .1, h, .035, 'bun', z=z)
    elif m.poor: m.cb(0, 0, z - .01, w - .03, h, d - .04, skip='d')
    else:
        m.cb(0, 0, z, w, h, d, skip='d')
        with m.use('matte#120e0a'): m.box(-w / 2 + .08, 0, z + d / 2, w / 2 - .08, h * .55, z + d / 2 + .002, b=0, skip='bd')


def book(m, x, y, z, w, h, d, c=None, ry=0, rz=0, gilt=True, cover=None):
    """A closed book lying flat, spine toward -X. w across, d along the spine, h thick."""
    c = c or m.rng.choice(BOOKC); t = max(.002, h * .1)
    with m.at(x, y, z, ry=ry, rz=rz):
        with m.use('leather', c):
            m.box(-w / 2, 0, -d / 2, w / 2, t, d / 2, b=0); m.box(-w / 2, h - t, -d / 2, w / 2, h, d / 2, b=0); m.box(-w / 2 - t, 0, -d / 2, -w / 2 + t * .5, h, d / 2, b=t * .8 if m.hi else 0)
        with m.use('pages'): m.box(-w / 2 + t * .5, t, -d / 2 + .004, w / 2 - .004, h - t, d / 2 - .004, b=0, skip='tdl')
        if gilt and m.hi:
            with m.use('brass#b08c46'):
                for f in (-.35, -.3, .3, .35): m.box(-w / 2 - t - .0006, t, f * d, -w / 2 - t + .001, h - t, f * d + .003, b=0, skip='r')
        if cover: m.pic(cover, 0, h, 0, w * .96, d * .96, 't', 'inlay')


def bookrow(m, x0, x1, y, z, h=.24, d=.16, fill=1., real=6):
    """Books standing on a shelf with their spines at z."""
    tile = 'books2' if m.poor else 'books'; x = x0; R = m.rng
    while x < x1 - .03:
        L = min(R.uniform(.15, .4), x1 - x)
        if R.random() > fill: x += L * .6; continue
        hh = h * R.uniform(.82, 1); u = R.uniform(0, max(0, 1 - L / (hh * 4))); du = min(1, L / (hh * 4))
        zz = z - R.uniform(0, .02)
        m.pic(tile, x + L / 2, y + hh / 2, zz, L, hh, 'f', 'relief', (u, 0, u + du, 1))
        with m.use('pages#8a8068'): m.quad((x, y + hh * .8, zz), (x + L, y + hh * .8, zz), (x + L, y + hh * .8, zz - d), (x, y + hh * .8, zz - d), sub=0, edges=False)
        with m.use('leather', R.choice(BOOKC)):
            m.quad((x, y, zz - d), (x, y, zz), (x, y + hh * .8, zz), (x, y + hh * .8, zz - d), sub=0, edges=False)
            m.quad((x + L, y, zz), (x + L, y, zz - d), (x + L, y + hh * .8, zz - d), (x + L, y + hh * .8, zz), sub=0, edges=False)
        x += L
        if m.hi and real and x < x1 - .12 and R.random() < .5:
            for _ in range(R.randint(1, 3)):
                bw, bh = R.uniform(.025, .05), h * R.uniform(.75, 1)
                with m.use('leather', R.choice(BOOKC)): m.box(x, y, z - d, x + bw, y + bh, z + .01, skip='bd', b=.004)
                if not m.poor:
                    with m.use('brass#b08c46'):
                        for f in (.15, .8): m.quad((x + .004, y + bh * f, z + .011), (x + bw - .004, y + bh * f, z + .011), (x + bw - .004, y + bh * f + .006, z + .011), (x + .004, y + bh * f + .006, z + .011), sub=0, edges=False)
                x += bw + .001


def finial(m, x, y, z, r=.03):
    m.lathe([(r * .6, 0), (r * .4, r * .5), (r, r * 1.3), (r * .8, r * 2), (r * .2, r * 2.5), (0, r * 3.2)], 8, x, y, z)


def scrollwork(m, x, y, z, R, r=.006, d=1, turns=1.8, a0=0):
    """A flat wrought scroll in the XY plane."""
    p = spiral(R, turns, 18, a0, d, R * .15, x, y); m.tube(np.c_[p, np.full(len(p), z)], r, 5)
