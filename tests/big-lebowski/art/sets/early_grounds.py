"""The grounds of Lebowski manor: a balustraded terrace and pool garden to the north, the circular drive and fountain to the south."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../own/early'))
from furn import *
import lakit as LA

SETS = {}
LIME = ('stone', '#d8ccb4'); WALL = ('stucco', '#ddd2bc'); PAVE = ('slab', '#e0d6c2')


def baluster(m, x, y, z, h=.62, r=.09):
    m.lathe([(r * .8, 0), (r * .8, h * .08), (r * .55, h * .14), (r, h * .38), (r * .85, h * .55), (r * .45, h * .78), (r * .6, h * .9), (r * .8, h * .94), (r * .8, h)], 8, x, y, z)


def balustrade(s, pts, y=0, h=.95, pier=3.2, solid=True, urns=False):
    P = [np.array(p, float) for p in pts]
    acc = 0; k = 0
    for i, (a, b) in enumerate(zip(P, P[1:])):
        L = np.linalg.norm(b - a); ry = math.atan2(b[0] - a[0], b[1] - a[1])
        with s.at(a[0], y, a[1], ry=ry):
            s.m(*LIME)
            s.box(-.16, -.05, -.02, .16, .14, L + .02, skip='d', bev=-1); s.box(-.17, h - .13, -.02, .17, h, L + .02, bev=-1); s.box(-.13, h - .19, 0, .13, h - .13, L, bev=-1)
            n = max(1, round(L / .3))
            for j in range(n): baluster(s, 0, .14, (j + .5) * L / n, h - .33)
            if solid: s.solid(-.15, 0, .15, L, h)
            t = 0
            while t < L - .5:
                if acc <= 0 or (i == 0 and t == 0):
                    s.m(*LIME); s.cbox(0, -.05, t, .46, h + .12, .46, skip='d'); s.cbox(0, h + .07, t, .56, .08, .56)
                    if urns and k % 2 == 0:
                        with s.at(0, h + .15, t): urn(s, .8)
                    acc = pier; k += 1
                t += .5; acc -= .5
    x, z = P[-1]; s.m(*LIME); s.cbox(x, y - .05, z, .46, h + .12, .46, skip='d'); s.cbox(x, y + h + .07, z, .56, .08, .56)


def urn(m, sc=1., green=True):
    with m.at(sc=sc):
        with m.use(*LIME): m.lathe([(0, 0), (.18, 0), (.18, .06), (.09, .12), (.08, .2), (.25, .32), (.34, .52), (.32, .6), (.38, .66), (.38, .7), (.3, .7), (0, .64)], 14)
        if green:
            for i in range(9):
                a = i * 2.4; leafcard(m, 'fern' if i % 2 else 'shrub', (0, .62, 0), (math.cos(a) * .8, .9, math.sin(a) * .8), .6, .45, bend=.4, ctr=(0, .5, 0))
            for i in range(3):
                a = i * 1.05; leafcard(m, 'flowers', (0, .65, 0), (0, 1, .01), .6, .6, side=(math.cos(a), 0, math.sin(a)), bend=0, n=1)


def topiary(m, x, z, h=1.6, y=0):
    """A clipped ball on a stem in a planter."""
    with m.at(x, y, z):
        with m.use(*LIME): m.cbox(0, 0, 0, .7, .6, .7, skip='d'); m.cbox(0, .6, 0, .8, .08, .8)
        with m.use('bark', '#5a4a3a'): m.cyl(0, .6, 0, .04, h - .6, 6)
    m.tree('bush', x, z, .42, y + h - .45, False)


def tallwin(m, x, y, w, h, kind='round', on=None, cell=None):
    r = m.rng; on = r.random() < .55 if on is None else on
    o = dict(x=x, y=y, w=w, h=h, kind=kind)
    LA.glaze(m, x, y, w, h, .02, on, r.randrange(4) if cell is None else cell, r, kind=kind)
    head = arch.opening(kind, w, h); sp = head[0][1]
    with m.use('paint', '#e8e2d4'):
        cols = max(2, round(w / .45))
        for i in range(1, cols):
            xx = -w / 2 + w * i / cols; top = np.interp(xx, [p[0] for p in head[::-1]], [p[1] for p in head[::-1]])
            LA._bar(m, (x + xx, y, .04), (x + xx, y + top, .04), .06 if abs(xx) < .01 else .035, False)
        for j in range(1, int(sp / .5) + 1): LA._bar(m, (x - w / 2, y + j * .5, .04), (x + w / 2, y + j * .5, .04), .035, False)
        for q in (-1, 1): m.box(x + q * w / 2 - .05, y, 0, x + q * w / 2 + .05, y + sp, .07, skip='b', bev=-1)
    with m.use(*LIME):
        for q in (-1, 1): m.box(x + q * (w / 2 + .05), y, 0, x + q * (w / 2 + .25), y + sp, .12, skip='b')
        if kind == 'rect': m.box(x - w / 2 - .3, y + h, 0, x + w / 2 + .3, y + h + .25, .16, skip='b'); m.box(x - w / 2 - .4, y + h + .25, 0, x + w / 2 + .4, y + h + .35, .26, skip='b')
        else:
            m.tube([(x + px * (1 + .3 / w), y + py + .12 * (py - sp) / (h - sp), .06) for px, py in head], .13, 6)
            m.box(x - .14, y + h - .1, 0, x + .14, y + h + .35, .22, skip='b')
        if y > .5: m.box(x - w / 2 - .35, y - .15, 0, x + w / 2 + .35, y, .22, skip='b')


def cornice(m, L, y, k=1.):
    with m.use(*LIME):
        m.box(-.1, y - .7 * k, 0, L + .1, y - .6 * k, .1, skip='b'); m.box(-.15, y - .3 * k, 0, L + .15, y - .15 * k, .25 * k, skip='b'); m.box(-.4 * k, y - .15 * k, 0, L + .4 * k, y + .05, .45 * k, skip='b')
        for i in range(int(L / .6)): m.box(i * .6 + .2, y - .5 * k, 0, i * .6 + .4, y - .3 * k, .22 * k, skip='bt', bev=-1)


def block(s, W, D, H, bays, door=None, sides='ns'):
    """One range of the house, centred, front to +Z."""
    with s.use(*WALL): s.box(-W / 2, -2, -D / 2, W / 2, H, D / 2, skip='td')
    for k, L in faces(s, W, D):
        cornice(s, L, H)
        with s.use(*LIME):
            s.box(-.1, -2, 0, L + .1, .7, .12, skip='bd'); s.box(-.1, 4.4, 0, L + .1, 4.6, .1, skip='b')
            for i in range(int(H / .8)):  # quoins
                w = .9 if i % 2 else .6
                s.box(-.05, .7 + i * .8, 0, w, 1.45 + i * .8, .06, skip='b', bev=-1); s.box(L - w, .7 + i * .8, 0, L + .05, 1.45 + i * .8, .06, skip='b', bev=-1)
        n = bays if k in 'ns' else max(1, int(L / 5))
        for i in range(n):
            x = L * (i + .5) / n
            if door and k in door and abs(x - L / 2) < 1: continue
            if k in sides or k in 'ew':
                tallwin(s, x, .7 if k in sides else 1.2, 1.7, 3.3 if k in sides else 2.8)
                if H > 8: tallwin(s, x, 5.4, 1.5, 2.3, 'rect')
    LA.hiproof(s, W, D, H + .05, .32, .5, ('claytile', None))
    s.solid(-W / 2, -D / 2, W / 2, D / 2, H)


def greatdoor(s, x, w=2.2, h=3.6):
    o = dict(x=x, y=0, w=w, h=h, kind='round')
    with s.use('wood', '#4a2a1a'): arch.fill(s, o, .03)
    with s.use('wood', '#5a3422'):
        for q in (-1, 1):
            for a, b in ((.3, 1.2), (1.4, 2.4)): s.box(x + q * .15, a, .03, x + q * (w / 2 - .15), b, .07, skip='b')
    with s.use('gold', '#c8a048'):
        for q in (-1, 1): s.ball(x + q * .12, 1.2, .12, .05, 8)
    LA.glaze(s, x, h - w / 2 + .05, w * .9, w / 2 - .15, .05, True, 1, kind='round')
    with s.use(*LIME):
        for q in (-1, 1): s.box(x + q * w / 2, 0, 0, x + q * (w / 2 + .4), h - w / 2, .25, skip='bd')
        s.tube([(x + px * 1.18, py + .2 * (py - (h - w / 2)) / (w / 2), .12) for px, py in arch.opening('round', w, h)], .22, 6)
    for q in (-1, 1): LA._sconce(s, x + q * (w / 2 + .9), 2.4, '#ffc890', q > 0)


def pavilion(s, W=9, D=5, H=4.2):
    """The pool house, front to +Z."""
    with s.use(*WALL): s.box(-W / 2, -1, -D / 2, W / 2, H, D / 2, skip='d')
    for k, L in faces(s, W, D):
        cornice(s, L, H, .8)
        with s.use(*WALL): s.box(0, H, -.3, L, H + .6, 0)
        with s.use(*LIME): s.box(-.05, H + .6, -.35, L + .05, H + .7, .05)
        if k == 's':
            for i in range(3): tallwin(s, L * (i + .5) / 3, .05, 1.8, 3.3, 'round', i == 1)
            for i in range(4):
                with s.use(*LIME): s.box(L * i / 3 - .25, 0, 0, L * i / 3 + .25, H - .6, .2, skip='bd')
    s.solid(-W / 2, -D / 2, W / 2, D / 2, H)


def parasol(s, c='#e8e0c8', c2='#3a6a8a'):
    with s.use('paint', '#e8e4dc'): s.cyl(0, 0, 0, .025, 2.6, 6); s.cyl(0, 0, 0, .25, .08, 10)
    n = 8
    for i in range(n):
        a, b = i * 2 * PI / n, (i + 1) * 2 * PI / n
        with s.use('linen', c if i % 2 else c2):
            P = [(0, 2.65, 0), (1.5 * math.cos(a), 2.15, 1.5 * math.sin(a)), (1.5 * math.cos(b), 2.15, 1.5 * math.sin(b))]
            s.face(P, (0, 1, 0)); s.face(P, (0, -1, 0))
            Q = [P[1], P[2], (P[2][0], 2.0, P[2][2]), (P[1][0], 2.0, P[1][2])]; o = (math.cos((a + b) / 2), 0, math.sin((a + b) / 2))
            s.face(Q, o); s.face(Q, (-o[0], 0, -o[2]))


def glasstable(s, r=.32, h=.55):
    with s.use('paint', '#ece8e0'):
        for i in range(3): a = i * 2.094; s.tube([(r * .9 * math.cos(a), 0, r * .9 * math.sin(a)), (r * .5 * math.cos(a), h * .5, r * .5 * math.sin(a)), (r * .9 * math.cos(a), h, r * .9 * math.sin(a))], .012, 4)
        ring(s, 0, h, 0, r, .012, 16, 4)
    with s.use('clear'): s.cyl(0, h, 0, r, .01, 16)


def chaise(s, c='#f2eee6'):
    """Wrought-framed pool chaise; hips at the origin, feet to +Z."""
    lounger(s, c, '#ece8e0')
    with s.use('paint', '#ece8e0'):
        for q in (-1, 1): s.tube(spline([(q * .36, .24, .5), (q * .37, .5, .4), (q * .37, .55, .1), (q * .36, .45, -.3)], 4), .015, 5)
        s.tube(spline([(-.32, .85, -.62), (0, .98, -.7), (.32, .85, -.62)], 4), .015, 5)
    with s.use('linen', '#e4dccb'): PR.pillowform(s, 0, .62, -.36, .5, .14, .35, rx=.9, seed=3)


def pave(s, x0, z0, x1, z1, mat=PAVE, y=.03, depth=.6):
    s.m(*mat); s.box(x0, y - depth, z0, x1, y, z1, skip='d', bev=-1)
    s.meta.setdefault('nograss', []).append([x0, z0, x1, z1])


def annulus(s, cx, cz, r0, r1, y, n=48, a0=0, a1=2 * PI):
    G = [[(cx + r * math.cos(a), y, cz + r * math.sin(a)) for a in np.linspace(a0, a1, n + 1)] for r in (r0, r1)]
    s.sheet(G, (0, 1, 0))


@reg
def grounds():
    s = land('grounds', 256, (-34, -46, 34, 78), ('lawn', 'gravel', 'soil', 'drygrass'), 8, 129, grass=.7, grassH=.5, view='estate', viewDir=[0, -1], neglect=.1, sun=[40, 300])
    r = s.rng
    # the garden sits on a shelf; beyond the balustrade the lawn falls away
    PX0, PZ0, PX1, PZ1 = 9., -32., 16., -14.   # the pool
    GX0, GZ0, GX1 = -14., -38., 22.            # the paved garden
    def shape(x, z):
        out = np.maximum(np.maximum(GX0 - x, x - GX1), GZ0 - z)
        drop = -2.2 * sstep(0, 9, out) * (1 - sstep(-6, 6, z))
        far = sstep(60, 120, np.hypot(x, z - 10)) * (fbm(x, z, .02, 3, 4) * 14) * (1 - sstep(100, 128, np.maximum(abs(x), abs(z))))
        hole = ((x > PX0 - 1) & (x < PX1 + 1) & (z > PZ0 - 1) & (z < PZ1 + 1)) * -3.
        return drop + far + hole
    s.shape(shape)

    # ------------------------------------------------------------ the house
    HZ = 6.  # centre of the main range; garden front at z = 0, drive front at z = 12
    with s.at(0, 0, HZ): block(s, 30, 12, 9, 7, door='ns')
    for q in (-1, 1):
        with s.at(q * 20, 0, HZ + 1.5): block(s, 10, 15, 8.4, 2)
        with s.at(q * 9, 9, HZ): s.m(*WALL); s.cbox(0, 0, 0, 1.4, 4.2, 1.0); s.m(*LIME); s.cbox(0, 4.2, 0, 1.7, .25, 1.3)
    # entrance front with a columned portico
    with s.at(-15, 0, 12):
        greatdoor(s, 15)
    with s.at(0, 0, 12):
        s.m(*PAVE); s.box(-5, -.5, 0, 5, .3, 3.4, skip='d'); s.box(-5.3, -.5, 3.4, 5.3, .15, 3.8, skip='d')
        s.floor(-5, 0, 5, 3.4, .3); s.floor(-5.3, 3.4, 5.3, 3.8, .15)
        for x in (-4.4, -1.9, 1.9, 4.4): column(s, x, 2.9, 7.6, .36, LIME, .3)
        s.m(*LIME); s.box(-5, 7.9, 0, 5, 8.8, 3.4); s.box(-5.3, 8.8, 0, 5.3, 9.1, 3.7)
        s.extrude([(-5.3, 9.1), (5.3, 9.1), (0, 11.2)], 0, 3.6)
        s.m(*WALL); s.extrude([(-4.2, 9.3), (4.2, 9.3), (0, 10.9)], 3.6, 3.63)
        s.prop('early_lion', 0, 9.45, 3.75, 0, 2.2)
        s.m('lamp', '#ffd8a0'); s.ball(0, 6.6, 1.6, .3, 10, sy=1.3); s.m('metal', '#222222'); s.rod((0, 6.9, 1.6), (0, 7.9, 1.6), .02, 4)
        s.light(0, 5.5, 2.5, '#ffc890', 1.6, 16); s.effect('glow', 0, 6.6, 1.6, s=3, i=.5, night=1)
        for q in (-1, 1):
            with s.at(q * 6.2, 0, 3.2): s.m(*LIME); s.cbox(0, 0, 0, .8, 1.0, .8); s.post(0, 0, .5, 1.5)
            with s.at(q * 6.2, 1.0, 3.2): urn(s, 1.3)
    for x in (-12, -7.5, 7.5, 12):
        s.light(x, .6, 14.5, '#ffc890', .8, 12)
    # garden front: a colonnade over the terrace
    with s.at(15, 0, 0, ry=PI):
        tallwin(s, 15, .03, 2.4, 3.6, 'round', True, 0)
    for x in (-12, -8, -4, 4, 8, 12): column(s, x, -4.2, 4.4, .28, LIME)
    s.m(*LIME); s.box(-12.6, 4.4, -4.7, 12.6, 5.0, 0); s.box(-12.8, 5.0, -4.9, 12.8, 5.15, 0)
    balustrade(s, [(-12.5, -.2), (-12.5, -4.6), (12.5, -4.6), (12.5, -.2)], 5.15, .8, 4, False)
    for x in (-2.2, 2.2, -10, 10): topiary(s, x, -.8); s.post(x, -.8, .4, 1)

    # ------------------------------------------------------------ terrace and pool garden
    pave(s, GX0, GZ0, PX0, 0); pave(s, PX1, GZ0, GX1, 0); pave(s, PX0, GZ0, PX1, PZ0); pave(s, PX0, PZ1, PX1, 0)
    # inlaid borders
    s.m('stone', '#b8a88c')
    for (a, b, c, d) in ((-1.6, -30, -1.3, -5), (1.3, -30, 1.6, -5), (GX0 + 1, -6, GX1 - 1, -5.7)): s.quad((a, .036, d), (c, .036, d), (c, .036, b), (a, .036, b))
    # the pool basin
    WY = -.18
    with s.use('tile', '#3f8fa8'):
        s.face([(PX0, -2.4, PZ0), (PX1, -2.4, PZ0), (PX1, -1.2, PZ1), (PX0, -1.2, PZ1)], (0, 1, 0))
        s.face([(PX0, -2.4, PZ0), (PX1, -2.4, PZ0), (PX1, 0, PZ0), (PX0, 0, PZ0)], (0, 0, 1)); s.face([(PX0, -1.2, PZ1), (PX1, -1.2, PZ1), (PX1, 0, PZ1), (PX0, 0, PZ1)], (0, 0, -1))
        s.face([(PX0, -2.4, PZ0), (PX0, -1.2, PZ1), (PX0, 0, PZ1), (PX0, 0, PZ0)], (1, 0, 0)); s.face([(PX1, -2.4, PZ0), (PX1, -1.2, PZ1), (PX1, 0, PZ1), (PX1, 0, PZ0)], (-1, 0, 0))
        for i in range(3): s.box(PX0, -1.4, PZ1 - .4 * (3 - i), PX0 + 2.2, -1.0 + i * .3, PZ1)
    with s.use('tile', '#1e3a6a'):
        for (a, b, c, d, o) in ((PX0, PZ0 + .005, PX1, PZ0 + .005, (0, 0, 1)), (PX0, PZ1 - .005, PX1, PZ1 - .005, (0, 0, -1)), (PX0 + .005, PZ0, PX0 + .005, PZ1, (1, 0, 0)), (PX1 - .005, PZ0, PX1 - .005, PZ1, (-1, 0, 0))):
            s.face([(a, -.35, b), (c, -.35, d), (c, 0, d), (a, 0, b)], o)
    s.m(*LIME); c = .45
    for a in ((PX0 - c, PZ0 - c, PX1 + c, PZ0 + .06), (PX0 - c, PZ1 - .06, PX1 + c, PZ1 + c), (PX0 - c, PZ0, PX0 + .06, PZ1), (PX1 - .06, PZ0, PX1 + c, PZ1)): s.rbox(a[0], 0, a[1], a[2], .09, a[3], .03)
    s.solid(PX0, PZ0, PX1, PZ1, .5)
    s.m('chrome', '#c0c0c0')
    for dz in (0, .5): s.tube(spline([(PX1 + .3, 0, -29 + dz), (PX1 + .3, .8, -29 + dz), (PX1 - .1, .85, -29 + dz), (PX1 - .15, -.8, -29 + dz)], 5), .022, 6)
    with s.at(12.5, 0, PZ0):  # diving board
        s.m(*LIME); s.cbox(0, 0, -.8, .7, .5, .8); s.m('paint', '#e8e8e4'); s.box(-.25, .5, -1.3, .25, .56, 1.8)
    s.extra['pool'] = dict(r=[PX0, PZ0, PX1, PZ1], y=WY, d=[2.4, 1.2])
    for z in (-28, -18): s.effect('glow', 12.5, .2, z, s=7, i=.25, c='#40c0e0', night=1)
    s.light(12.5, 1.0, -23, '#60c8e8', .8, 14)

    # balustrade round the shelf, with a bowed bay behind the loungers
    bay = [(3.0 - 4.2 * math.sin(t), -23 + 6 * math.cos(t)) for t in np.linspace(0, PI, 13)]
    balustrade(s, [(GX0, 0), (GX0, GZ0), (GX1, GZ0), (GX1, 0)], 0, .95, 4, True, True)
    s.m('early_limestone', '#cfc4ac')
    for (a, b, c, d) in ((GX0 - .2, GZ0 - .2, GX0 + .1, 0), (GX1 - .1, GZ0 - .2, GX1 + .2, 0), (GX0, GZ0 - .2, GX1, GZ0 + .1)): s.box(a, -3, b, c, 0, d, skip='d')
    balustrade(s, bay, 0, .95, 3.6, True)
    # a raised bed fills the outside of the bay
    with s.use('soil', '#5a4636'):
        s.face([(-4, .3, -16.5), (3, .3, -16.5), *[(x, .3, z) for x, z in bay], (3, .3, -29.5), (-4, .3, -29.5)], (0, 1, 0))
    s.m(*LIME)
    for (a, b, c, d) in ((-4.2, -29.7, -3.9, -16.3), (-4.2, -16.6, 3, -16.3), (-4.2, -29.7, 3, -29.4)): s.box(a, 0, b, c, .5, d, skip='d')
    s.solid(-4.2, -29.7, -1.3, -16.3, .5); s.solid(-1.3, -18.2, 2.6, -16.3, .5); s.solid(-1.3, -29.7, 2.6, -27.8, .5)
    for i in range(16):
        z = -29 + i * .8; s.tree(r.choice(['flowers', 'bush', 'flowers', 'birdofparadise']), -2.7 + r.uniform(-.7, .6), z, r.uniform(.7, 1.1), .3)
    for z in (-17.3, -28.7): s.tree('flowers', 0, z, 1.2, .3); s.tree('agave', 1.3, z, .8, .3)
    s.tree('jacaranda', -2.8, -25, .7, .3)

    # loungers
    LX, LZ = 4.6, -22.5
    with s.at(LX, .03, LZ, ry=E): chaise(s); s.solid(-.35, -.7, .35, 1.1, .4)
    for z in (LZ - 3.2, LZ + 3.6):
        with s.at(LX, .03, z, ry=E): chaise(s, '#e8e2d0'); s.solid(-.35, -.7, .35, 1.1, .4)
    with s.at(LX, .38, LZ + 3.6, ry=E), s.use('early_terry', '#e8c040'): soft(s, -.3, 0, .1, .3, .03, 1.0, .01, 1)
    TX, TZ = LX - .1, LZ - 1.0
    with s.at(TX, .03, TZ):
        glasstable(s); s.post(0, 0, .3, .5)
        with s.use('gloss', '#30c060'): s.cyl(.1, .56, .1, .02, .05, 8)
        with s.use('gloss', '#e04080'): s.cyl(.15, .56, .02, .02, .05, 8)
        with s.use('plastic', '#f0f0f0'): s.cyl(-.15, .56, -.05, .035, .16, 8)
        flatpic(s, 'misc', 2, -.05, .565, .15, .2, .26, .4)
        with s.use('plastic', '#e8c020'): soft(s, -.2, .56, -.25, .05, .64, -.12, .02, 1)  # a yellow telephone
        with s.use('plastic', '#e8c020'): soft(s, -.22, .64, -.22, .07, .68, -.16, .02, 1)
    with s.at(LX - .6, .03, LZ + 5.4): parasol(s)
    with s.at(19, .03, -12):
        glasstable(s, .6, .74); parasol(s, '#f0ece0', '#c8b890'); s.post(0, 0, .6, .8)
        for i in range(4):
            a = i * PI / 2 + .4
            with s.at(1.0 * math.sin(a), 0, 1.0 * math.cos(a), ry=a + PI): woodchair(s, '#ece8e0', ('linen', '#c8b890'), 'paint')
    with s.at(12.5, 0, -35.4): pavilion(s, 12, 4.4)
    with s.at(19.5, .03, -24, ry=W_): chaise(s)
    with s.at(19.5, .03, -27, ry=W_): chaise(s)
    for x, z in ((7.6, -12.6), (17.4, -12.6), (5.6, -33.4), (19.6, -33.4)):
        with s.at(x, .03, z): urn(s, 1.4); s.post(0, 0, .45, 1)
    # formal beds on the west side of the walk
    for z in (-11, -22, -32):
        with s.at(-9, .03, z):
            s.m(*LIME); s.box(-3, 0, -3, 3, .35, 3, skip='d'); s.m('soil', '#5a4636'); s.quad((-2.8, .36, 2.8), (2.8, .36, 2.8), (2.8, .36, -2.8), (-2.8, .36, -2.8))
            s.solid(-3, -3, 3, 3, .4)
        for i in range(14): s.tree(r.choice(['flowers', 'flowers', 'bush']), -9 + r.uniform(-2.4, 2.4), z + r.uniform(-2.4, 2.4), r.uniform(.8, 1.3), .38)
        s.tree(['datepalm', 'cypress', 'palm'][(-z) % 3], -9, z, .8, .38)
    with s.at(-2, .03, -35):
        s.m(*LIME); s.cbox(0, 0, 0, .9, 1.3, .9); s.cbox(0, 1.3, 0, 1.05, .1, 1.05); s.prop('bust', 0, 1.4, 0, 0, 1.8); s.post(0, 0, .6, 2)
    for x, z in ((-4.5, -8), (-2.6, -8), (20.5, -20), (20.5, -34), (-12.5, -27), (2.6, -8)): topiary(s, x, z, 1.7, .03); s.post(x, z, .4, 1)
    # lawn panels set into the paving
    for (a, b, c, d) in ((4, -11.5, 15, -7.5), (-5, -14.5, -2.6, -10), (17.5, -22, 21, -15)):
        s.m('lawn'); s.quad((a, .05, d), (c, .05, d), (c, .05, b), (a, .05, b))
        s.m(*LIME)
        for q in ((a - .15, b - .15, c + .15, b), (a - .15, d, c + .15, d + .15), (a - .15, b, a, d), (c, b, c + .15, d)): s.box(q[0], 0, q[1], q[2], .12, q[3], skip='d', bev=-1)
        for i in range(int((c - a) * 1.2)): s.tree('flowers', r.uniform(a + .3, c - .3), r.choice((b + .4, d - .4)), 1.0, .05)
    s.prop('parkbench', -12.8, .03, -16.5, E)

    # ------------------------------------------------------------ the drive and fountain
    CX, CZ, RR = 6., 31., 11.   # the circle
    s.m('cobble', '#8a8074'); annulus(s, CX, CZ, RR - 3.2, RR + 3.2, .04, 64)
    s.m('cobble', '#8a8074'); s.quad((-9, .035, 24), (9, .035, 24), (9, .035, 15.8), (-9, .035, 15.8))
    s.ribbon([(CX, CZ + RR), (CX - 2, 60), (CX - 4, 80), (CX - 4, 128)], 6.4, 'cobble', .045, '#8a8074')
    s.meta['nograss'] += [[-9, 15.8, 9, 24], [CX - 7.5, CZ + RR, CX + 3.5, 128]]
    d = np.hypot(s.X - CX, s.Z - CZ); s.paint('gravel', 1 - sstep(1.5, 3, np.abs(d - RR))); s.paint('gravel', 1 - sstep(3, 4, pdist(s.X, s.Z, [(CX, CZ + RR), (CX - 2, 60), (CX - 4, 80), (CX - 4, 128)])))
    FR = 4.6
    with s.at(CX, 0, CZ):
        s.m(*LIME); s.lathe([(FR + .3, 0), (FR + .3, .45), (FR + .4, .5), (FR + .4, .6), (FR - .05, .6), (FR, .5), (FR, .1), (0, .1)], 48)
        s.lathe([(1.0, .1), (.9, .5), (.5, .8), (.4, 1.5), (1.6, 1.9), (1.8, 2.15), (1.65, 2.15), (.4, 2.0)], 24)
        s.lathe([(.35, 2.0), (.25, 2.8), (.9, 3.1), (1.0, 3.3), (.9, 3.3), (.2, 3.2)], 18); s.lathe([(.2, 3.2), (.12, 3.7), (.25, 3.9), (0, 4.3)], 10)
        for i in range(4):
            a = i * PI / 2 + PI / 4; s.prop('early_lion', .62 * math.sin(a), .75, .62 * math.cos(a), a, 1.3)
        s.m('cobble', '#9a9084'); annulus(s, 0, 0, FR + .3, RR - 3.1, .05, 48)
        s.m(*LIME); s.lathe([(RR - 3.2, 0), (RR - 3.2, .14), (RR - 3.5, .14), (RR - 3.5, 0)], 48)
        s.post(0, 0, FR + .35, .6)
    s.meta['nograss'].append([CX - 8, CZ - 8, CX + 8, CZ + 8])
    for i in range(20):
        a = i * 2 * PI / 20
        if abs(math.remainder(a - (PI + .5), 2 * PI)) < .55: continue
        s.tree('flowers' if i % 2 else 'bush', CX + 6.4 * math.cos(a), CZ + 6.4 * math.sin(a), .9 if i % 2 else .6, .05)
    s.extra['fountain'] = dict(c=[CX, CZ], r=FR, y=.42, tiers=[[1.7, 2.1], [.95, 3.27]], top=4.3)
    s.light(CX, 2.5, CZ - 5.5, '#b8d0ff', 1.4, 16); s.effect('glow', CX, 2.5, CZ, s=8, i=.25, c='#90b8ff', night=1)
    arc_ = [[CX + RR * math.cos(a), CZ + RR * math.sin(a)] for a in np.linspace(PI / 2 + .1, PI + .25, 10)]
    (ex, ez), (px, pz) = arc_[-1], arc_[-2]; dry = face_to(px, pz, ex, ez); ex, ez = ex + 3 * math.sin(dry), ez + 3 * math.cos(dry); arc_.append([ex, ez])
    # the roadster in the fountain, nose in, tail over the rim toward where visitors pull up
    ca = face_to(CX, CZ, ex, ez)
    wx, wz = CX + (FR - .6) * math.sin(ca), CZ + (FR - .6) * math.cos(ca)
    s.prop('roadster_wreck_s', wx, .45, wz, ca + PI + .5, 1, solid=False, tag='crash', rx=.2, rz=.1)
    with s.part('crash'):
        s.m(*LIME)
        for i in range(14):
            a = ca + r.uniform(-.5, .5); dd = FR + r.uniform(.5, 3)
            with s.at(CX + dd * math.sin(a), .05, CZ + dd * math.cos(a), ry=r.uniform(0, 3), rx=r.uniform(-.3, .3)): s.cbox(0, 0, 0, r.uniform(.2, .6), r.uniform(.15, .35), r.uniform(.2, .4))
        s.m('matte', '#1a1816')
        for q in (-.7, .7):
            G = [[(CX + (FR + 1 + t * 16) * math.sin(.25 * (1 - t)) + q + o, .065, CZ + (FR + 1 + t * 16) * math.cos(.25 * (1 - t))) for o in (-.1, .1)] for t in np.linspace(0, 1, 12)]
            s.sheet(G, (0, 1, 0))
        s.effect('smoke', wx, 1.2, wz, s=.5, t='crash')

    # gates and the avenue
    GZ = 76; gx = CX - 3.6
    for q in (-1, 1):
        with s.at(gx + q * 4.4, 0, GZ):
            s.m('early_limestone', '#cfc4ac'); s.cbox(0, -.5, 0, 1.3, 4.3, 1.3); s.m(*LIME); s.cbox(0, 3.8, 0, 1.6, .25, 1.6); s.ball(0, 4.4, 0, .4, 12); s.solid(-.65, -.65, .65, .65)
            with s.at(-q * .7, 0, 0, ry=q * 1.3): railing(s, [(0, 0), (-q * 3.6, 0)], 0, 2.6, .18)
        LA.blockwall(s, [(gx + q * 5, GZ), (gx + q * 60, GZ)], 2.6, '#d0c4ac', mat='stucco')
    for z in range(48, 76, 7):
        x = CX - (z - 42) * .1
        for q in (-1, 1): s.tree('cypress', x + q * 6, z, r.uniform(1.0, 1.2))
        if z in (48, 62): LA.lamppost(s, x + 4.2, z + 3, 0, 3.6, z == 48, '#ffc890', style='globe')
    for a in (0, 2.0, 4.0, 5.9):
        LA.lamppost(s, CX + (RR + 4.3) * math.cos(a), CZ + (RR + 4.3) * math.sin(a), 0, 3.6, a in (4.0, 2.0), '#ffc890', style='globe')
    # planting before the house
    for q in (-1, 1):
        for x in np.arange(8, 25, 1.6):
            z = 13.2 if x < 15 else 16.2
            s.tree(r.choice(['bush', 'bush', 'flowers', 'birdofparadise']), q * x, z + r.uniform(0, .5), r.uniform(.8, 1.2))
        hedge(s, (q * 28, 18), (q * 28, 44), 1.2)
        s.tree('datepalm', q * 16 if q < 0 else 24, 26 if q < 0 else 20, 1.1)
        s.tree('cypress', q * 26.5, 17, 1.1)
    s.tree('oak', -18, 40, 1.2); s.tree('jacaranda', -14, 52, 1.0); s.tree('ficus', 22, 54, 1.1); s.tree('datepalm', -20, 22, .9)
    # trees crowding round the garden
    for i in range(70):
        x, z = 4 + r.uniform(-45, 45), r.uniform(-70, 5)
        if GX0 - 3 < x < GX1 + 3 and z > GZ0 - 3: continue
        if abs(x) < 28 and z > -2: continue
        s.tree(r.choice(['oak', 'ficus', 'sycamore', 'pine', 'eucalyptus', 'datepalm', 'cypress', 'jacaranda', 'fanpalm']), x, z, r.uniform(.8, 1.3))
    for i in range(50):
        side = i % 3
        x, z = ((GX0 - r.uniform(1.5, 5), r.uniform(GZ0, 0)) if side == 0 else (GX1 + r.uniform(1.5, 5), r.uniform(GZ0, 0)) if side == 1 else (r.uniform(GX0, GX1), GZ0 - r.uniform(1.5, 6)))
        s.tree(r.choice(['bush', 'oleander', 'bougainvillea', 'birdofparadise', 'bush']), x, z, r.uniform(1.2, 1.8))
    woods(s, ['oak', 'ficus', 'pine', 'eucalyptus', 'sycamore', 'datepalm'], 60, (-110, 10, 110, 120), ok=lambda x, z: abs(x - 4) > 32 or (z > 82 and abs(x - 2) > 10), mind=9, sc=(.9, 1.4))
    s.paint('soil', .7 * sstep(.55, .7, fbm(s.X, s.Z, .08, 3, 1)) * sstep(30, 40, np.abs(s.X)))

    # ------------------------------------------------------------ routes, anchors, cameras
    s.paths['road'] = [[round(a, 1), round(b, 1)] for a, b in [[CX - 4, 100], [CX - 4, 80], [CX - 2, 60], [CX - .5, 48]] + arc_]
    s.paths['walk'] = [[0, -2], [0, -9], [1.5, -13.5], [6.8, -15.5], [6.8, -21]]
    dx, dz = arc_[-1]; lx, lz = math.cos(dry) * 1.8, -math.sin(dry) * 1.8
    A_ = dict(ANCHORS['grounds'])
    A_.update(start=(0, -2.2, N), walk=(.6, -12.5, N), walk2=to(1.8, -13.6, .6, -12.5), walk3=(-.6, -8.5, N),
              lounge=(LX, LZ, E), loungeside=(LX + 1.75, LZ + .2, W_), loungeside2=to(LX + 1.1, LZ + 1.5, LX, LZ),
              float=(12.3, LZ - 1.5, W_ + .4, WY - .3),
              front=(0, 16.8, S_), drive=(dx, dz, dry), driveside=(dx + lx, dz + lz, dry - PI / 2), driveside2=(dx - lx, dz - lz, dry + PI / 2),
              fountain=(CX, CZ, N, 0), gate=(gx, GZ - 3, N),
              drink=(TX + .12, TZ - .0, 0., .6), deep=(12.5, -30, 0., -2.2), edge=(PX0 - .6, -26, E), statue=(-2, -33.3, N), board=(10.5, PZ0 - .7, S_),
              house=(0, -1.0, S_), wreck=to(CX + (FR + 3.2) * math.sin(ca - .3), CZ + (FR + 3.2) * math.cos(ca - .3), wx, wz), steps=(0, 14.2, S_, .3))
    contract(s, A_)
    cam(s, 'pool', (1.5, 3.2, -11.5), (10, .3, -24), 58)
    cam(s, 'front', (-8, 2.4, 27), (2, 3.4, 14), 60)
    cam(s, 'fountain', (dx - 1, 2.0, dz - 5), (CX, 1.4, CZ), 55)
    cam(s, 'terrace', (.8, 1.5, -11), (0, 1.5, -2), 50)
    cam(s, 'lounge', (LX + 3.4, 1.6, LZ - 2.6), (LX + .7, .9, LZ), 48)
    cam(s, 'float', (PX0 - .3, 2.6, LZ + 1.5), (12.3, 0, LZ - 1.5), 45)
    dress_with(s, 'acts/early/gfx/grounds.js')
    return fold(s)
