"""Fittings of Spaceball City: panelled walls in chrome, glowing grids, transporter pads and executive furniture."""
from kit2 import *

LACQ = gloss('#141518', .18, wear=.15, grime=.1)
LACQ2 = gloss('#1e2024', .25, wear=.15, grime=.1)
PANEL = paint('#8c9096', .32, wear=.15, grime=.15, kind='coat')
PANEL2 = paint('#74787e', .35, wear=.15, grime=.15, kind='coat')
TRIM = chrome('#c8ccd2', .2)
GLOWG = litm('grid', '#d8e0ff', 1.15, tile=.3, chan=1)
AMBER = ('#ffb030', '#ffc860', '#ff9020', '#fff0c0')


def amber(e=1.8, **k): return keys(e, **k)('#ffc070')


def along(m, a, b):
    """with along(m, a, b) as L: a frame on the wall from a to b (x, z), +x along it and +z to the left of travel
    (inward for a clockwise room seen from above... the same side `wall` faces). Origin at the midpoint."""
    a, b = np.asarray(a, float), np.asarray(b, float); d = b - a; L_ = float(np.linalg.norm(d)); d /= L_; c = (a + b) / 2
    return m.at(M=look((c[0], 0, c[1]), (-d[1], 0, d[0]))), L_


def cladding(m, L_, y0, y1, mt=PANEL, cols=None, rows=1, t=.05, trim=TRIM, gap=.05):
    """Chrome-framed wall panels across a local span of length L_."""
    cols = cols or max(1, round(L_ / 1.4)); w = L_ / cols; h = (y1 - y0) / rows
    for i in range(cols):
        for j in range(rows):
            m.box(mt if (i + j) % 2 == 0 else mt.k(.95), (-L_ / 2 + (i + .5) * w, y0 + (j + .5) * h, t / 2), (w - gap, h - gap, t), .015, skip='-z')
    if trim is not None:
        for i in range(cols + 1): m.box(trim, (-L_ / 2 + i * w, (y0 + y1) / 2, t * .6), (.035, y1 - y0, t * 1.3), skip='-z')
        for j in range(rows + 1): m.box(trim, (0, y0 + j * h, t * .6), (L_, .035, t * 1.3), skip='-z')


def glowband(m, x0, x1, y0, y1, mt=GLOWG, z=.02, trim=TRIM):
    w, h = x1 - x0, y1 - y0; c = ((x0 + x1) / 2, (y0 + y1) / 2, z)
    m.rect(mt, c, w, h, uv=(0, 0, w / mt.tile, h / mt.tile))
    if trim is not None: m.framebox(trim, (c[0], c[1], z - .02), w, h, .04, .07)


def pad(m, r=.7, h=.22, ch=5, top=3.2, hang=True):
    """Transporter pad with its hanging emitter."""
    m.lathe(LACQ, [(r, 0), (r, h - .05)], 32)
    m.lathe(TRIM, [(r, h - .05), (r * 1.01, h - .04), (r * 1.01, h - .01), (r * .98, h), (r * .84, h), (r * .82, h - .02)], 32)
    m.add(g_disc(r * .83, 32), glow('#ffe8d8', 2.2, chan=ch), T(0, h - .015, 0))
    for k in (.3, .55): m.torus(TRIM, (0, h - .012, 0), r * k, .006, 24, 3)
    m.lamp((0, h + .1, 0), '#ffd8b0', r * 1.6, ch, k=.35, soft=1)
    if hang:
        m.lathe(LACQ, [(r * .8, top), (r * .9, top + .05), (r * .9, top + .3), (r * .7, top + .4), (.1, top + .42)], 32)
        m.torus(TRIM, (0, top + .06, 0), r * .9, .02, 32, 4)
        m.add(g_disc(r * .8, 32), glow('#ffe8d8', 2.2, chan=ch), T(0, top + .005, 0) @ RX(180))
        m.rod(TRIM, (0, top + .4, 0), (0, top + 6, 0), .04)


def flag(m, p, key='flag', c='#b8b4a8', h=2.6, yaw=0):
    """A ceremonial standard hanging from a crossbar."""
    with m.place(p, yaw):
        m.lathe(LACQ, [(.2, 0), (.2, .05), (.06, .12), (0, .13)], 14)
        m.rod(TRIM, (0, 0, 0), (0, h, 0), .018, n=6); m.lathe(BRASS, [(0, h), (.04, h + .05), (0, h + .22)], 8)
        m.rod(BRASS, (-.36, h - .12, .04), (.36, h - .12, .04), .012, n=5)
        mt = soft('cloth', c, tile=.4)
        f = lambda u, v: ((u - .5) * .64, h - .12 - v * 1.3 + (v > .99) * .12 * (1 - abs(u - .5) * 2), .06 + .018 * math.sin(u * 14) * v)
        g = skin(patch(f, 12 if m.hi else 4, 6 if m.hi else 2), out=(0, 0, 1))
        m.add(tint(g, lambda P, N: .8 + .2 * np.abs(N[:, 2])).two(), mt)
        for s in (-1, 1): m.box(BRASS, (s * .3, h - .75, .085), (.02, 1.25, .01))
        if key: m.label(key, (0, h - .7, .09), .46, .46)


def standlamp(m, p, h=1.7):
    x, y, z = p
    m.cyl(LACQ, p, .18, .04, 14); m.rod(TRIM, p, (x, y + h, z), .02)
    for i in range(5): m.box(lamp('#ffe8d0', 2, 3), (x, y + .5 + i * .2, z + .02), (.03, .12, .02))
    m.lathe(TRIM, [(.04, h - .05), (.22, h + .08), (.23, h + .1)], 16, p)
    m.add(g_disc(.21, 16), lamp('#fff0e0', 2.5, 3), T(x, y + h + .09, z))


def domelamp(m, p, s=1.):
    with m.at(p, s=s):
        m.ball(LACQ, (0, .13, 0), .14, (1, .95, 1), 14); m.cyl(TRIM, (0, .24, 0), .02, .14, 8)
        m.lathe(LACQ, [(.26, .36), (.2, .46), (.1, .53), (0, .55)], 18)
        m.add(g_disc(.25, 18), lamp('#ffe0b0', 2.5, 3), T(0, .365, 0) @ RX(180))


def spires(m, p, s=1.):
    """A cluster of crystal spires."""
    r = random.Random(4)
    with m.at(p, s=s):
        m.cyl(TRIM, (0, 0, 0), .16, .03, 12)
        for i in range(7):
            a = i * 2.4; d = 0 if i == 0 else .09; h = .5 if i == 0 else r.uniform(.15, .38)
            m.cyl(glass('#a8b8c8', emit=.15), (math.cos(a) * d, .03, math.sin(a) * d), .04, h, 4, r2=0)
    m.clutter += 1


def aircan(m, p, lying=False, yaw=0):
    with m.at(p, (90 if lying else 0, yaw, 0)):
        m.lathe(gloss('#2e7a48', .3), [(0, 0), (.035, 0), (.037, .01), (.037, .15), (.02, .18), (0, .185)], 10)
        m.cyl(paint('#e8e8e0', .4, wear=0), (0, .05, 0), .038, .06, 10, caps=False)
        m.cyl(TRIM, (0, .18, 0), .012, .02, 6)


def exec_chair(m):
    """High-backed black leather throne of an executive."""
    L = hide('#1c1c20', rough=.3, kind='coat')
    m.cyl(TRIM, (0, 0, 0), .3, .04, 16, r2=.25); m.cyl(TRIM, (0, 0, 0), .05, .32, 10)
    m.soft(L, (0, .39, .03), (.62, .16, .58), .06, puff=.015)
    with m.at((0, .4, -.28), (-10, 0, 0)):
        m.soft(L, (0, .55, -.02), (.7, 1.15, .16), .07)
        for i in range(6): m.soft(L, (0, .14 + i * .17, .07), (.46, .16, .08), .04, puff=.012)
        for s in (-1, 1):
            m.soft(L, (s * .32, .6, .06), (.16, 1.2, .26), .07, (0, -s * 15, 0))
            m.soft(L, (s * .3, 1.22, .04), (.14, .2, .2), .06, (0, 0, -s * 25))
    for s in (-1, 1):
        m.soft(L, (s * .37, .58, 0), (.14, .14, .56), .06); m.soft(L, (s * .36, .44, .05), (.1, .26, .4), .04)


def tubchair(m, mt=LACQ):
    """A glossy horned armchair."""
    m.lathe(mt, [(.3, 0), (.32, .3), (.36, .42), (0, .42)], 18)
    m.cyl(hide('#2a2a2e'), (0, .4, .03), .3, .08, 16, b=.03)
    def f(u, v):
        a = lerp(-2.0, 2.0, u); horn = .55 + .5 * math.exp(-((abs(a) - 1.0) ** 2) * 5)
        r = .36 + .12 * v * v
        return (math.sin(a) * r, .3 + v * horn, -math.cos(a) * r)
    m.add(slabg(patch(f, 20 if m.hi else 10, 6 if m.hi else 3), .06, c=(0, .6, 0)), mt)


def phone(m, p, yaw=0):
    with m.place(p, yaw):
        m.taper(LACQ2, (0, 0, 0), (.22, .07, .24), (.9, .7), (0, -.03))
        keypad(m, (0, .072, -.02), .1, .1, mt=amber(1.2))
        m.soft(LACQ, (0, .1, -.08), (.24, .05, .06), .02)
    m.clutter += 1


def tray(m, p, yaw=0, n=2):
    with m.place(p, yaw):
        for i in range(n):
            m.box(TRIM, (0, .01 + i * .08, 0), (.26, .01, .34)); m.box(paint('#e8e8e4', .8, wear=0), (0, .03 + i * .08, 0), (.22, .03, .3))
            for s in (-1, 1): m.box(TRIM, (s * .13, .03 + i * .08, 0), (.01, .05, .34))
    m.clutter += 1


def gooseneck(m, p, yaw=0):
    with m.place(p, yaw):
        m.cyl(TRIM, (0, 0, 0), .09, .03, 12)
        m.tube(TRIM, spline([(0, 0, 0), (0, .35, -.05), (0, .5, .1), (0, .45, .3)], 4), .012, 5)
        m.lathe(TRIM, [(.12, 0), (.08, .05), (0, .07)], 14, (0, .4, .32))
        m.add(g_disc(.11, 14), lamp('#fff0dc', 3, 3), T(0, .402, .32) @ RX(180))


def corridor(m, w, h, d=4., fl=None, wl=None):
    """A lit passage behind a doorway, running toward -z."""
    fl = fl or deckm('#6a6c70'); wl = wl or wallm('#8a8c90')
    with m.shell():
        m.room(-w / 2, -d, w / 2, 0, h, fl, wl, wl, {'n': [(-w / 2, w / 2, 0, h)]})
        for s in (-1, 1): m.rect(lamp('#dfe6ff', 1.8, 7), (s * (w / 2 - .02), h * .62, -d / 2), d - .6, .14, (-s, 0, 0))
        m.rect(litm('grid', '#c8d8ff', 1.6, tile=.6, chan=7), (0, h * .5, -d + .03), w * .7, h * .6)
    m.light((0, h * .6, -d * .5), '#c8d8ff', 1.4, d + 3, ch=7)


def slider(m, name, w=2., h=2.8, mt=PANEL2, frame=TRIM):
    """A two-leaf sliding door in local XY. Leaves name+'L' (+x) and name+'R'."""
    for s in (-1, 1): m.box(frame, (s * (w / 2 + .08), h / 2, 0), (.16, h, .3), .02)
    m.box(frame, (0, h + .08, 0), (w + .32, .16, .3), .02)
    for s, n in ((1, 'L'), (-1, 'R')):
        with m.part(name + n, (0, 0, 0), solo=True):
            m.box(mt, (s * w / 4, h / 2, 0), (w / 2, h, .1), .015)
            for f in (1, -1):
                m.box(TRIM, (s * w / 4, 1.1, f * .055), (w / 2 - .1, .05, .02))
                m.box(TRIM, (s * .05, h / 2, f * .055), (.03, h - .1, .02))
                m.rect(M_('ribs', '#80848a', .4, .5, tile=.5), (s * w / 4, 1.9, f * .056), w / 2 - .4, .9, (0, 0, f))


def robot(m):
    """A black sentry robot standing at ease."""
    K = gloss('#121316', .2)
    for s in (-1, 1):
        m.soft(K, (s * .14, .05, .05), (.14, .1, .28), .03)
        m.add(limb([(s * .14, .1, 0), (s * .15, .5, .02), (s * .13, .95, 0)], [.05, .07, .09], 8, 2), K)
        m.ball(TRIM, (s * .15, .52, .03), .065, n=8)
        m.ball(K, (s * .3, 1.45, 0), .11, (1.2, .9, 1), 10)
        m.add(limb([(s * .32, 1.42, 0), (s * .36, 1.15, 0), (s * .36, .9, .08)], [.06, .05, .045], 8, 2), K)
        m.ball(K, (s * .36, .85, .09), .05, n=6)
    m.add(g_loft([[(x, y, z) for x, z in superellipse(w, d, 2.6, 12)] for y, w, d in ((.9, .17, .11), (1.05, .14, .1), (1.2, .18, .12), (1.4, .26, .15), (1.52, .2, .12), (1.56, .07, .07))]), K)
    for i in range(4): m.box(TRIM, (0, 1.1 + i * .08, .13 + i * .005), (.16, .02, .02))
    m.ball(K, (0, 1.72, 0), .15, (.9, 1.1, 1), 14)
    m.box(glow('#ff3020', 3, chan=2, kind='pulse'), (0, 1.73, .14), (.16, .03, .03))


def medallion(m, p, r, normal=(0, 0, 1), mt=None, key='coin'):
    """A giant coin. Its face is drawn by the set's art."""
    mt = mt or steel('#b8bcc0', .35, wear=.2, grime=.3)
    with onwall(m, p, normal):
        m.lathe(mt, [(r, 0), (r, r * .07), (r * .97, r * .1), (r * .94, r * .09), (r * .93, r * .05), (0, r * .05)], 56, axis='z')
        if m.hi:
            for i in range(72):
                a = i / 72 * TAU; m.box(mt.k(.8), (math.cos(a) * r, math.sin(a) * r, r * .035), (r * .02, r * .025, r * .07), rot=(0, 0, deg(a)), skip='-z')
        if key: m.label(key, (0, 0, r * .055), r * 1.86, r * 1.86)
