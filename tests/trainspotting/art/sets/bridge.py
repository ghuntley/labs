"""A Thames bridge at dawn, after Waterloo Bridge. Five shallow stone arches carry the road north along Z. The river
bends south downstream, so that the dome of St Paul's and the City close the view to the east; Westminster lies upstream.
The walk keeps to the east pavement (x = 9)."""
from _south_london import *
from shapes import skin

HALF = 125.0            # half the width of the river at the bridge
WY = -10.0              # water
ROAD, WALK = 7.0, 11.0  # kerb and parapet
SPAN, PIER = 50.0, 5.0
PORT = ('stone', '#c4bcae')
PORT2 = ('stone', '#a8a092')
GRANITE = ('stone', '#8a847a')
LEAD = ('metal', '#6e7478')
EXT = 420


def north(x):
    """z of the north bank: it swings south downstream."""
    x = np.asarray(x, float); return -HALF + 150 * sstep(120, 420, x)


def south(x):
    x = np.asarray(x, float); return HALF + 60 * sstep(120, 420, x)


def weathered(m, x0, y0, x1, y1, z=0, mat=PORT, step=3.0, k=.5, seed=0, foot=1.0):
    """A wall in the XY plane whose vertex colours carry soot streaks and a grimy foot."""
    M(m, mat); base = m.tint.copy()
    nx, ny = max(1, int((x1 - x0) / step)), max(1, int((y1 - y0) / step))
    X, Y = np.meshgrid(np.linspace(x0, x1, nx + 1), np.linspace(y0, y1, ny + 1))
    P = m.w(np.stack([X, Y, np.full_like(X, z)], -1))
    u = P[..., 0] + P[..., 2]
    st = fbm(u * .35, Y * .04, 1., 2, seed); bl = fbm(u * .08, Y * .08, 1., 2, seed + 3)
    d = (np.clip((st - .45) * 2.5, 0, 1) * .45 + (bl - .4) * .5 + (1 - sstep(y0, y0 + (y1 - y0) * .3, Y)) * .3 * foot + sstep(y1 - (y1 - y0) * .15, y1, Y) * .2) * k
    m.sheet(np.stack([X, Y, np.full_like(X, z)], -1), (0, 0, 1), c=base * (1 - np.clip(d, 0, .8))[..., None] * np.array([1, .99, .97]))


# ------------------------------------------------------------ the bridge itself
def soffit(t):
    """Height of the underside across one span, t in -1..1."""
    return -7.2 + 5.4 * (1 - np.abs(t) ** 2.2) ** .75


def spans(s):
    with fine(s, 0):
        for i in range(5):
            c = -100 + i * SPAN; a, b = c - SPAN / 2 + PIER / 2, c + SPAN / 2 - PIER / 2
            T = np.linspace(-1, 1, 25); Z = c + T * (b - a) / 2; Y = soffit(T)
            # underside
            s.m('concrete', '#8a847a'); G = np.array([[(x, y, z) for z, y in zip(Z, Y)] for x in (-WALK - .5, WALK + .5)])
            s.sheet(G, (0, -1, 0))
            for sg in (-1, 1):
                x = sg * (WALK + .5)
                M(s, PORT); base = s.tint.copy()
                rows = []
                for f in (0, .5, 1): rows.append([(x, y + (-.2 - y) * f, z) for z, y in zip(Z, Y)])
                G = np.array(rows); st = fbm(G[..., 2] * .5, G[..., 1] * .1, 1., 2, i)
                s.sheet(G, (sg, 0, 0), c=base * (1 - np.clip((st - .4) * 1.2, 0, .4) - (1 - np.array([[0], [.5], [1]])) * .15)[..., None])
                # a moulded archivolt
                M(s, PORT2); G2 = np.array([[(x + sg * .12, y + o, z) for z, y in zip(Z, Y)] for o in (0, .45)])
                s.sheet(G2, (sg, 0, 0)); s.sheet(np.array([[(x + sg * o, y + .45, z) for z, y in zip(Z, Y)] for o in (0, .12)]), (0, 1, 0))
        # piers with rounded cutwaters
        for i in range(6):
            z = -HALF + i * SPAN
            out = [(-WALK - 1, z - PIER / 2), (WALK + 1, z - PIER / 2)] + [(WALK + 1 + 3.2 * math.sin(a), z - PIER / 2 * math.cos(a)) for a in np.linspace(.4, PI - .4, 7)] + \
                  [(WALK + 1, z + PIER / 2), (-WALK - 1, z + PIER / 2)] + [(-WALK - 1 - 3.2 * math.sin(a), z + PIER / 2 * math.cos(a)) for a in np.linspace(.4, PI - .4, 7)]
            M(s, GRANITE); s.prism(out, WY - 4, WY + 1.6)
            M(s, PORT); s.prism(out, WY + 1.6, -6.6)
            s.m('mossstone'); s.prism([(x * 1.01, z + (q - z) * 1.04) for x, q in out], WY - 1, WY + .7, caps=False)
            M(s, PORT2); s.prism([(x * 1.02, z + (q - z) * 1.1) for x, q in out], -7.0, -6.6)
            M(s, PORT); s.box(-WALK - .5, -6.6, z - PIER / 2, WALK + .5, -.2, z + PIER / 2, skip='dt')
            for sg in (-1, 1):
                M(s, PORT2); s.box(sg * (WALK + .5), -6.6, z - 1.6, sg * (WALK + .8), -.4, z + 1.6, skip='d')
        # string course under the parapet
        for sg in (-1, 1):
            M(s, PORT2); s.box(sg * (WALK + .3), -.6, -HALF - 10, sg * (WALK + .85), -.15, HALF + 10)


def deck(s, r):
    L = 300
    with fine(s, 0):
        s.m('asphalt', (.95, .95, .95)); F(s, -ROAD, -L, ROAD, L, 0, sub=0)
        for sg in (-1, 1):
            a, b = sorted((sg * ROAD, sg * (WALK + .5)))
            s.m('paving', (.95, .93, .9)); F(s, a, -L, b, L, .12)
            s.m('stone', '#a09a90'); s.box(a, -.2, -L, b, .12, L, skip='dt')
            s.floor(a, -L, b, L, .12)
            # kerbstones
            for z in np.arange(-HALF - 10, HALF + 10, 1.2):
                s.m('stone', shade('#a8a296', r.uniform(.85, 1.05))); s.box(sg * (ROAD - .01), .0, z + .02, sg * (ROAD + .3), .145, z + 1.18, skip='d')
            # parapet in bays, each with a recessed panel and its own coping
            x0, x1 = sorted((sg * WALK, sg * (WALK + .5)))
            M(s, PORT); s.box(x0, -.2, -HALF - 14, x1, 1.0, HALF + 14, skip='d')
            M(s, PORT2); s.box(x0 - .06, .12, -HALF - 14, x1 + .06, .32, HALF + 14, skip='d')
            for z in np.arange(-HALF - 14, HALF + 14, 2.5):
                s.m('stone', shade('#cfc8ba', r.uniform(.9, 1.03))); s.box(x0 - .08, 1.0, z + .015, x1 + .08, 1.16, z + 2.485, skip='d', bev=.03 if sg > 0 and -110 < z < 110 else -1)
                if sg > 0 and -115 < z < 115:
                    M(s, PORT2); s.box(x0 - .04, .32, z - .12, x0, 1.0, z + .12, skip='rd')
                    if r.random() < .45:
                        with s.at(x0, 0, z + 1.25, ry=-H90): decal(s, r.choice(('drip', 'damp', 'stain', 'crack', 'grime')), r.uniform(-.5, .5), .62, r.uniform(.8, 1.6), .6, .45, .02)
            s.solid(x0, -HALF - 14, x1, HALF + 14, 1.2)
            # pedestals over the piers
            for i in range(6):
                z = -HALF + i * SPAN
                M(s, PORT); B(s, sg * (WALK + .3), -.2, z, 1.0, 1.55, 2.2, skip='d'); M(s, PORT2); B(s, sg * (WALK + .3), 1.35, z, 1.15, .15, 2.35)
                standard(s, sg * (WALK + .3), 1.5, z, -sg)
            for i in range(5): standard(s, sg * (WALK + .25), 1.16, -100 + i * SPAN, -sg)
        s.floor(-ROAD, -L, ROAD, L, 0)
        # markings
        for x in (-.15, .15): paintline(s, x - .06, -L, x + .06, L, '#c8c8c0', .03)
        for x in (-3.5, 3.5):
            for z in np.arange(-L, L, 9): paintline(s, x - .07, z, x + .07, z + 3, '#c8c8c0', .03)
        for sg in (-1, 1): paintline(s, sg * (ROAD - .4) - .06, -HALF, sg * (ROAD - .4) + .06, HALF, '#b8b8b0', .03)
                with s.at(5.25, .035, 60, rx=-H90): text(s, 'SLOW', 0, 0, 0, 1.6, 2.6, 'matte', '#b8b8b0', bold=.05)
        with s.at(-5.25, .035, -70, ry=PI, rx=-H90): text(s, 'SLOW', 0, 0, 0, 1.6, 2.6, 'matte', '#b8b8b0', bold=.05)
        # lifebuoys on the parapet
        for z in (-50, 50):
            for sg in (-1, 1):
                with s.at(sg * (WALK - .06), .66, z + 3, ry=-sg * H90):
                    s.m('paint', '#e8e4dc'); s.box(-.4, -.36, -.06, .4, .36, 0, skip='b', bev=-1)
                    s.m('paint', '#d8501c'); ring3(s, 0, 0, .06, .27, .06, 16, 6)


def standard(s, x, y, z, toward):
    """A tall slim lamp column with a curved arm over the road."""
    s.m('metal', '#4a5052'); s.lathe([(.16, 0), (.14, .5), (.09, .7), (.06, 8.5)], 8, x, y, z)
    s.tube([(x, y + 8.4, z), (x + toward * .2, y + 9.0, z), (x + toward * .8, y + 9.3, z), (x + toward * 1.8, y + 9.35, z)], .05, 6)
    B(s, x + toward * 2.1, y + 9.25, z, .8, .14, .3, bev=-1)
    s.m('glow', '#8a5a28'); down(s, x + toward * 2.1 - .35, z - .12, x + toward * 2.1 + .35, z + .12, y + 9.22)
    s.effect('glow', x + toward * 2.1, y + 9.1, z, s=2.2, i=.3, c='#ffa850')


# ------------------------------------------------------------ boats
def hull(m, L, W, H, c, band='#1c2a50'):
    """A launch hull along Z, bow at +Z, waterline at 0."""
    def ring(t, y, k=1.):
        w = W / 2 * k * (1 if t < .6 else math.cos((t - .6) / .4 * H90) ** .8 + .02) * (.92 + .08 * min(1, t * 5))
        z = -L / 2 + t * L + (y / H) * .8 * max(0, t - .6) / .4
        return w, z
    T = np.linspace(0, 1, 14)
    def strake(y0, y1, k0, k1, col_):
        m.m('paint', col_)
        for sg in (-1, 1):
            G = np.array([[(sg * ring(t, y, k)[0], y + .25 * t ** 3, ring(t, y, k)[1]) for t in T] for y, k in ((y0, k0), (y1, k1))])
            m.sheet(G, (sg, 0, 0))
        (w0, z0), (w1, z1) = ring(0, y0, k0), ring(0, y1, k1)
        m.face([(-w0, y0, z0), (w0, y0, z0), (w1, y1, z1), (-w1, y1, z1)], (0, 0, -1))
    strake(-1, .3, .8, .97, '#3a1c18'); strake(.3, H * .75, .97, 1, c); strake(H * .75, H * .9, 1, 1.005, band); strake(H * .9, H, 1.005, 1.01, c)
    m.m('planks', '#7a6a58')
    G = np.array([[(sg * ring(t, H)[0], H + .25 * t ** 3 - .05, ring(t, H)[1]) for t in T] for sg in (-1, 1)]); m.sheet(G, (0, 1, 0))


def launch(m, L=28, W=7, c='#e4e0d6', band='#1c3a6a', decks=2, seed=0):
    """A Thames pleasure boat."""
    r = random.Random(seed)
    with fine(m, 0):
        hull(m, L, W, 1.6, c, band)
        y = 1.6; l0, l1 = -L * .42, L * .28; w = W * .82
        for d in range(decks):
            m.m('paint', c); m.box(-w / 2, y, l0, w / 2, y + .8, l1, skip='d', bev=-1)
            m.m('window', '#20262c'); m.box(-w / 2 + .05, y + .8, l0 + .05, w / 2 - .05, y + 2.0, l1 - .05, skip='dt')
            m.m('paint', c); m.box(-w / 2 - .2, y + 2.0, l0 - .3, w / 2 + .2, y + 2.3, l1 + .3, bev=-1)
            for z in np.arange(l0, l1 + .1, 1.8):
                for sg in (-1, 1): m.box(sg * w / 2 - .06, y + .8, z - .08, sg * w / 2 + .06, y + 2.0, z + .08, skip='dt', bev=-1)
            for x in np.linspace(-w / 2, w / 2, 5): m.box(x - .08, y + .8, l1 - .08, x + .08, y + 2.0, l1 + .02, skip='dt', bev=-1); m.box(x - .08, y + .8, l0 - .02, x + .08, y + 2.0, l0 + .08, skip='dt', bev=-1)
            m.m('paint', band); m.box(-w / 2 - .22, y + 2.05, l0 - .32, w / 2 + .22, y + 2.2, l1 + .32, skip='dt', bev=-1)
            y += 2.3; l0 += L * .12; l1 -= L * .12; w *= .85
        # wheelhouse, funnel, rails
        m.m('paint', c); B(m, 0, y, l1 - 1, 2.6, 1.8, 2.4, skip='d', bev=-1); m.m('window', '#20262c'); B(m, 0, y + .8, l1 - 1, 2.66, .7, 2.46, skip='dt', bev=-1)
        m.m('paint', band); m.cyl(0, y, l0 + 4, .6, 2.2, 10); m.m('paint', '#151515'); m.cyl(0, y + 2.2, l0 + 4, .62, .5, 10)
        m.m('metal', '#888888'); m.cyl(0, y, l1 - 1, .06, 5, 5)
        railing(m, [(-W * .45, -L * .48), (-W * .45, L * .3), (0, L * .47), (W * .45, L * .3), (W * .45, -L * .48), (-W * .45, -L * .48)], 1.6, 1.0, 1.5, '#d8d8d0', False)
        m.m('paint', '#d8501c')
        for z in (-L * .3, 0, L * .2):
            for sg in (-1, 1):
                with m.at(sg * (W * .41 + .05), 2.05, z, ry=sg * H90): disc(m, 0, 0, 0, .3, 10, .16)


def barge(m, L=30, W=7, seed=0):
    r = random.Random(seed)
    with fine(m, 0):
        hull(m, L, W, 1.2, '#2a2c2a', '#6a2a1a')
        m.m('rust'); m.box(-W * .38, 1.1, -L * .4, W * .38, 1.8, L * .3, skip='d')
        m.m('matte', r.choice(('#6a5a48', '#4a4440', '#7a6a50'))); heap(m, 0, 1.7, -1, W * .36, 1.6, seed, 8, L / W * .9)


def pier(m, L=40, W=8):
    """A floating pontoon along X with a shelter."""
    with fine(m, 0):
        m.m('paint', '#2a3038'); m.box(-L / 2, -1, -W / 2, L / 2, 1.2, W / 2, skip='d', bev=-1)
        m.m('planks', '#6a6058'); F(m, -L / 2, -W / 2, L / 2, W / 2, 1.25)
        railing(m, [(-L / 2, -W / 2), (L / 2, -W / 2), (L / 2, W / 2), (-L / 2, W / 2), (-L / 2, -W / 2)], 1.25, 1.1, 1.2, '#d0d0c8', False)
        m.m('paint', '#d8d4c8'); m.box(-8, 1.25, -2.5, 8, 4, 1.5, skip='d', bev=-1); m.m('window', '#20262c'); m.box(-8.05, 2.2, -2.55, 8.05, 3.5, 1.55, skip='dt')
        m.m('paint', '#1c3a6a'); m.box(-9, 4, -3.2, 9, 4.4, 2.2, bev=-1)
        m.m('metal', '#3a3a3a')
        for x in (-L / 2 - 1, L / 2 + 1): m.cyl(x, -3, 0, .6, 9, 8)


# ------------------------------------------------------------ the city
def cathedral(m, k=1.):
    """St Paul's, west front toward +Z."""
    ST = ('stone', '#c8c0b0'); DK = ('stone', '#9a9488')
    with fine(m, 0), m.at(sc=k):
        # nave and transepts in two storeys
        for (w, d, z) in ((36, 130, 0), (74, 34, 0)):
            M(m, ST); m.box(-w / 2, -4, -d / 2 + z, w / 2, 30, d / 2 + z, skip='d')
            M(m, DK)
            for y in (15, 28): m.box(-w / 2 - .8, y, -d / 2 - .8, w / 2 + .8, y + 1.4, d / 2 + .8)
            M(m, ST); m.box(-w / 2, 30, -d / 2, w / 2, 32, d / 2, skip='d')
        M(m, LEAD); m.extrude([(-12, 30), (12, 30), (0, 38)], -60, 60)
        for f in range(4):
            with m.at(ry=f * H90):
                d, half = (18, 65) if f % 2 else (17, 37)
                for x in np.arange(-half + 5, half - 4, 8):
                    if abs(x) < 20: continue
                    M(m, DK); m.box(x + 3.4, 0, d, x + 4.6, 28, d + .7, skip='bd')
                    m.m('window', '#2a2a2a'); fill(m, dict(x=x, y=4, w=3, h=8, kind='round'), d + .1); fill(m, dict(x=x, y=19, w=3, h=6, kind='round'), d + .1)
        # drum and peristyle
        M(m, ST); m.cyl(0, 30, 0, 21, 6, 32, caps=False); m.cyl(0, 36, 0, 21.5, 1, 32)
        m.m('stone', '#6a665e'); m.cyl(0, 37, 0, 17, 14, 32, caps=False)
        M(m, ST)
        for i in range(32):
            a = i / 32 * 2 * PI; m.cyl(19.6 * math.cos(a), 37, 19.6 * math.sin(a), .75, 13, 6, caps=False)
            if i % 4 == 0:
                with m.at(ry=-a - PI / 32 + H90): m.box(-2, 37, 17, 2, 50, 19.8, skip='bd')
        m.cyl(0, 50, 0, 20.6, 2.4, 32); M(m, DK); m.cyl(0, 52.4, 0, 21.2, .8, 32); M(m, ST); m.cyl(0, 53.2, 0, 20.4, 1.6, 32, caps=False)
        m.cyl(0, 53, 0, 17, 9, 32, caps=False)
        m.m('window', '#2a2a2a')
        for i in range(16):
            with m.at(ry=i / 16 * 2 * PI): Q(m, -1.2, 56, 1.2, 60, 17.1)
        M(m, DK); m.cyl(0, 61.5, 0, 17.8, 1.2, 32)
        prof = [(17 * math.cos(a) ** .85, 62.5 + 24 * math.sin(a)) for a in np.linspace(0, 1.36, 10)]
        M(m, LEAD); m.lathe(prof, 32)
        m.m('metal', '#8a9094')
        for i in range(24):
            a = i / 24 * 2 * PI; m.tube([((r_ + .15) * math.cos(a), y, (r_ + .15) * math.sin(a)) for r_, y in prof], .3, 3)
        # lantern
        M(m, ST); m.cyl(0, 85, 0, 4.6, 2, 12); m.cyl(0, 87, 0, 3.4, 8, 12, caps=False)
        for i in range(8): a = i / 8 * 2 * PI; m.cyl(4 * math.cos(a), 87, 4 * math.sin(a), .4, 8, 5, caps=False)
        m.cyl(0, 95, 0, 4.6, 1, 12); m.lathe([(3.4, 96), (2.6, 99), (1.2, 101.5), (.6, 103)], 12)
        m.m('gold', '#c8a040'); m.ball(0, 104, 0, 1.4, 10); m.box(-.35, 105, -.35, .35, 110, .35); m.box(-1.8, 107.6, -.35, 1.8, 108.3, .35)
        # west towers
        for sx in (-1, 1):
            with m.at(sx * 15, 0, 60):
                M(m, ST); m.box(-5.5, 30, -5.5, 5.5, 44, 5.5, skip='d'); M(m, DK); m.box(-6.2, 44, -6.2, 6.2, 45.5, 6.2)
                m.m('stone', '#6a665e'); m.cyl(0, 45.5, 0, 3.4, 9, 12, caps=False)
                M(m, ST)
                for i in range(10): a = i / 10 * 2 * PI; m.cyl(4.4 * math.cos(a), 45.5, 4.4 * math.sin(a), .45, 9, 5, caps=False)
                m.cyl(0, 54.5, 0, 5.2, 1.5, 12); m.lathe([(4, 56), (3.6, 60), (2, 63), (1.2, 66), (.3, 69)], 12)
                m.m('gold', '#c8a040'); m.ball(0, 69.5, 0, .8, 6)
        M(m, ST); m.extrude([(-10, 30), (10, 30), (0, 37)], 64, 68)
        for x in np.linspace(-9, 9, 6): m.cyl(x, 0, 67.5, .8, 28, 6, caps=False)


def steeple(m, h=22, w=6, kind=0):
    """A Wren steeple."""
    ST = ('stone', '#b8b0a0')
    with fine(m, 0):
        M(m, ST); m.box(-w / 2, -3, -w / 2, w / 2, h, w / 2, skip='d')
        m.m('window', '#2a2a2a')
        for f in range(4):
            with m.at(ry=f * H90): Q(m, -.9, h - 7, .9, h - 2, w / 2 + .1)
        M(m, ST); y = h
        for i, k in enumerate((.8, .6, .42)):
            hh = 6 - i
            if kind: m.cyl(0, y, 0, w * k / 2, hh, 8)
            else: m.box(-w * k / 2, y, -w * k / 2, w * k / 2, y + hh, w * k / 2, skip='d')
            y += hh
        M(m, LEAD if kind else ST); m.cyl(0, y, 0, w * .22, 9, 8, 0)


def block(m, L, H, D=16, seed=0, mat=None, lod=1, roof=None):
    """A riverside office block or warehouse along +X, facing +Z."""
    r = random.Random(seed)
    mat = mat or r.choice((('stone', '#b8b0a0'), ('stone', '#a8a090'), ('stockbrick', None), ('brick', (.8, .75, .7)), ('concrete', '#9a968e'), ('stone', '#c4bcaa')))
    with fine(m, 0):
        mass(m, L, D, H, mat, True)
        if lod < 2: weathered(m, 0, 0, L, H, .04, mat, 5, .7, seed)
        trim = ('stone', '#c0b8a8') if mat[0] != 'concrete' else ('concrete', '#aaa69e')
        M(m, trim); m.box(-.3, H - .8, 0, L + .3, H, .7, skip='b'); m.box(0, H, -.4, L, H + 1.0, 0, skip='d')
        fh = 3.6; n = max(2, int(L / 3.6)); bw = L / n
        style = r.random()
        for f in range(int((H - 1) / fh)):
            y = f * fh + 1.0
            if style < .35 or lod > 1:
                m.m('window', '#262c32'); Q(m, .8, y, L - .8, y + 1.8, .12)
                if lod < 2:
                    M(m, trim)
                    for i in range(1, n): Q(m, i * bw - .25, y, i * bw + .25, y + 1.8, .2)
            else:
                m.m('window', '#262c32')
                for i in range(n): Q(m, i * bw + bw * .25, y, i * bw + bw * .75, y + 2.0, .12)
                if lod < 1: M(m, trim); m.box(0, y - .5, 0, L, y - .25, .3, skip='b')
            for _ in range(2):
                if r.random() < .15:
                    i = r.randrange(n); m.m('glow', r.choice(('#6a4a28', '#5a4a34', '#4a5058'))); Q(m, i * bw + bw * .28, y + .1, i * bw + bw * .72, y + 1.7, .25)
        if lod < 1:
            M(m, trim)
            for i in range(0, n + 1, 3): m.box(i * bw - .4, 0, 0, i * bw + .4, H, .5, skip='bd')
        roof = roof or r.choice(('mansard', 'flat', 'step', 'flat'))
        if roof == 'mansard':
            m.m('slate', (.8, .85, .9)); m.face([(0, H, -.4), (L, H, -.4), (L - 1.5, H + 4, -2.5), (1.5, H + 4, -2.5)], (0, 1, 1)); F(m, 1.5, -D + 2, L - 1.5, -2.5, H + 4)
            for sx, o in ((0, 1), (L, -1)): m.face([(sx, H, -.4), (sx + o * 1.5, H + 4, -2.5), (sx + o * 1.5, H + 4, -D + 2), (sx, H, -D)], (-o, 1, 0))
            m.m('window', '#262c32')
            for i in range(0, n, 2): Q(m, i * bw + 1, H + 1.2, i * bw + 2.4, H + 3, -1.0)
        elif roof == 'step':
            M(m, mat); m.box(L * .15, H, -D + 3, L * .85, H + 4, -3, skip='d'); m.box(L * .35, H + 4, -D + 5, L * .65, H + 7, -5, skip='d')
        else:
            M(m, mat); m.box(L * .3, H, -D * .7, L * .5, H + 3.5, -D * .4, skip='d')
            if mat[0] in ('brick', 'stockbrick'):
                for x in (2, L - 2): stack(m, x, H, -D / 2, mat, 4, 3, 2)


def offices(m, w, h, seed=0, c='#8a8a86'):
    """A plain sixties tower."""
    r = random.Random(seed); d = w * r.uniform(.6, 1)
    with fine(m, 0):
        m.m('concrete', c); m.box(-w / 2, -3, -d / 2, w / 2, h, d / 2, skip='d'); m.box(-w / 4, h, -d / 4, w / 4, h + 5, d / 4, skip='d')
        if r.random() < .5: m.m('metal', '#555555'); m.cyl(0, h + 5, 0, .4, 12, 4, .1)
        for f in range(4):
            L, o = (w, d / 2) if f % 2 == 0 else (d, w / 2)
            with m.at(ry=f * H90):
                m.m('window', '#2a3036')
                for y in np.arange(4, h - 3, 3.6): Q(m, -L / 2 + .8, y, L / 2 - .8, y + 1.8, o + .15)
                for _ in range(int(h / 20)):
                    m.m('glow', '#5a4430'); x = r.uniform(-L / 2 + 1, L / 2 - 4); y = 4 + 3.6 * r.randrange(max(1, int((h - 8) / 3.6))); Q(m, x, y + .1, x + 2.5, y + 1.7, o + .3)


def crane(m, h=50, jib=40):
    with fine(m, 0):
        m.m('paint', '#b89a40')
        for a in (-1, 1):
            for b in (-1, 1): B(m, a, 0, b, .3, h, .3, skip='dt', bev=-1)
        for y in np.arange(0, h - 3, 4): m.beam((-1, y, 1), (1, y + 4, 1), .2); m.beam((1, y, -1), (1, y + 4, 1), .2)
        B(m, jib * .3, h, 0, jib, 1.6, 1.4, bev=-1); B(m, 0, h, 0, 1.6, 8, 1.6, bev=-1)
        m.rod((0, h + 8, 0), (jib * .6, h + 1.6, 0), .12, 3, caps=False); m.rod((0, h + 8, 0), (-jib * .2, h + 1.6, 0), .12, 3, caps=False)
        m.m('concrete', '#777777'); B(m, -jib * .17, h - 3, 0, 3, 3, 2.5)


def palace(m, L=110, H=20):
    """Somerset House: a long classical front on a rusticated arcade."""
    r = random.Random(4); ST = ('stone', '#c0b6a2')
    with fine(m, 0):
        mass(m, L, 24, H + 6, ST, True)
        weathered(m, 0, 0, L, H + 6, .05, ST, 4, .7, 9)
        n = int(L / 4.4); bw = L / n
        for i in range(n):
            x = (i + .5) * bw
            m.m('matte', '#3a3630'); fill(m, dict(x=x, y=0, w=2.6, h=4.6, kind='round'), .15)
            m.m('window', '#262c32'); fill(m, dict(x=x, y=8.5, w=1.7, h=4.2, kind='round'), .15); Q(m, x - .85, 15, x + .85, 17.6, .15); Q(m, x - .7, 21.5, x + .7, 23.5, .15)
            M(m, PORT2); m.box(x - 1.2, 14.6, 0, x + 1.2, 15, .4, skip='b')
            if i % 2 == 0 or abs(x - L / 2) < 14: M(m, ST); m.cyl(i * bw, 7, .7, .45, 12.5, 8, caps=False)
        M(m, PORT2); m.box(-.3, 6, 0, L + .3, 7, 1.2, skip='b'); m.box(-.4, 19.5, 0, L + .4, 20.8, 1.3, skip='b'); m.box(0, H + 6, -.4, L, H + 7.2, .2, skip='d')
        M(m, ST); m.box(L / 2 - 12, H + 6, -10, L / 2 + 12, H + 12, 1, skip='d'); m.extrude([(L / 2 - 12, H + 12), (L / 2 + 12, H + 12), (L / 2, H + 16)], -2, 1.2)
        m.cyl(L / 2, H + 12, -12, 7, 6, 16, caps=False); M(m, ('metal', '#6a8078')); m.lathe([(7.4, H + 18), (6.6, H + 22), (4, H + 25), (1, H + 26.5), (.6, H + 30), (0, H + 31)], 16)
        for x in (8, L - 8): M(m, ST); m.box(x - 8, 0, 0, x + 8, H + 10, 2.5, skip='bd'); m.extrude([(x - 8.3, H + 10), (x + 8.3, H + 10), (x, H + 13.5)], 0, 2.8)
        m.m('slate', (.8, .85, .9)); m.face([(0, H + 6, -1), (L, H + 6, -1), (L, H + 10, -12), (0, H + 10, -12)], (0, 1, 1))


def brutal(m, L=70, H=26):
    """Terraced concrete arts centre on the south bank."""
    with fine(m, 0):
        for i in range(4):
            y = i * H / 4; inset = i * 5; l0 = i * 6
            m.m('concrete', shade('#8e8a82', 1 - i * .03)); m.box(l0, y + 3.5, -40, L - l0, y + H / 4, -inset, skip='d')
            m.m('window', '#20262c'); m.box(l0 + 1.5, y, -39, L - l0 - 1.5, y + 3.5, -inset - 2, skip='dt')
            m.m('concrete', '#7e7a72')
            for x in np.arange(l0 + 2, L - l0 - 1, 8): m.box(x - .5, y, -inset - 2, x + .5, y + 3.5, -inset - .5, skip='dt')
            m.box(l0, y + H / 4, -inset - .3, L - l0, y + H / 4 + 1.1, -inset, skip='d')
            m.m('glow', '#5a4028')
            for x in np.arange(l0 + 5, L - l0 - 6, 16): Q(m, x, y + .6, x + 5, y + 3, -inset - 1.9)
        m.m('concrete', '#84807a'); m.box(L * .4, H, -34, L * .6, H + 14, -20, skip='d')


def hall(m, L=60):
    """A concert hall with a shallow copper vault."""
    with fine(m, 0):
        M(m, ('stone', '#b4ac9c')); m.box(0, -2, -40, L, 16, 0, skip='d')
        m.m('window', '#262c32'); Q(m, 4, 3, L - 4, 13, .15)
        M(m, ('stone', '#c4bcae'))
        for x in np.arange(4, L - 3, 4): m.box(x - .3, 3, 0, x + .3, 13, .6, skip='b')
        m.box(-1, 5, 0, L + 1, 5.6, 4)
        m.m('metal', '#6a8078'); m.extrude([(L / 2 + (L / 2 - 6) * math.cos(a), 16 + 9 * math.sin(a)) for a in np.linspace(0, PI, 13)], -36, -4)


def farbridge(m, z0, z1, n=5, mat=('paint', '#7a3a30'), y=-3):
    """Another bridge downstream, running along Z."""
    with fine(m, 0):
        M(m, mat); m.box(-8, y - 1.5, z0, 8, y + 1.2, z1)
        sp = (z1 - z0) / n
        for i in range(n):
            a = z0 + i * sp
            T = np.linspace(-1, 1, 13); Z = a + sp / 2 + T * sp / 2; Y = WY + 1.5 + (y - 1.5 - WY - 1.5) * (1 - T ** 2)
            for sg in (-1, 1):
                M(m, mat); m.sheet(np.array([[(sg * 8, yy, z) for z, yy in zip(Z, Y)], [(sg * 8, y - 1.4, z) for z in Z]]), (sg, 0, 0))
            m.sheet(np.array([[(x, yy, z) for z, yy in zip(Z, Y)] for x in (-8, 8)]), (0, -1, 0))
            M(m, GRANITE); m.box(-10, WY - 3, a - 2, 10, y - 1, a + 2, skip='d')
        m.m('metal', '#444444')
        for z in np.arange(z0 + 10, z1, 30): m.cyl(7.5, y + 1, z, .15, 8, 4, caps=False)


def embank(s, f, sg, x0, x1, step=20):
    """Granite river wall along bank f(x). sg = +1 when the water lies toward +Z."""
    X = np.arange(x0, x1 + 1, step)
    with fine(s, 0):
        for a, b in zip(X, X[1:]):
            za, zb = float(f(a)), float(f(b))
            s.m('mossstone'); s.face([(a, WY - 3, za), (b, WY - 3, zb), (b, WY + 1.5, zb), (a, WY + 1.5, za)], (0, 0, sg))
            M(s, GRANITE); s.face([(a, WY + 1.5, za), (b, WY + 1.5, zb), (b, -4, zb), (a, -4, za)], (0, 0, sg))
            M(s, PORT2); s.beam((a, -3.6, za - sg * .3), (b, -3.6, zb - sg * .3), .7, 1.0)
            s.m('slab', '#8a867e'); s.face([(a, -4, za), (b, -4, zb), (b, -4, -sg * 400), (a, -4, -sg * 400)], (0, 1, 0))


def along_bank(s, f, sg, x0, x1, back, seed, lod=1, hmin=14, hmax=28, skip=()):
    r = random.Random(seed); x = x0
    while x < x1:
        L = r.uniform(22, 44)
        if any(a - L < x < b for a, b in skip): x += 10; continue
        za, zb = float(f(x)), float(f(x + L)); ang = math.atan2(-(zb - za), L)
        with s.at(x, -4, za - sg * back, ry=ang):
            if sg > 0: block(s, L - 1, r.uniform(hmin, hmax), 18, r.randrange(999), lod=lod)
            else:
                with s.at(L, 0, 0, ry=PI): block(s, L - 1, r.uniform(hmin, hmax), 18, r.randrange(999), lod=lod)
        x += L


def build():
    s = city('bridge', 640, (-WALK, -HALF - 8, WALK, HALF + 8), 211, ('asphalt', 'slab', 'gravel', 'mud'), n=129, neglect=.3, hills=0, season='summer', street=0, sun=[20, 128])
    r = random.Random(20)
    s.shape(lambda x, z: np.where((z > north(x) + 4) & (z < south(x) - 4), WY - 6, -4.3))
    s.water.append(dict(r=[-1400, -HALF - 2, 1400, HALF + 64], y=WY, c='#3a4038', flow=[.6, .05], wave=.07))

    spans(s); deck(s, r)

    # ---- approaches: the road carries on above the embankments
    with fine(s, 0):
        for sg in (-1, 1):
            z0, z1 = sorted((sg * (HALF - 2), sg * 300))
            M(s, GRANITE); s.box(-WALK - .5, -5, z0, WALK + .5, -.2, z1, skip='dt')
            for k in (-1, 1):
                M(s, PORT); a, b = sorted((sg * (HALF + 14), sg * 300)); s.box(k * WALK, 0, a, k * (WALK + .5), 1.0, b, skip='d')
                # abutment pavilions
                x = k * (WALK + 2.5); z = sg * (HALF + 6)
                M(s, PORT); B(s, x, -5, z, 4, 8.5, 8, skip='d'); M(s, PORT2); B(s, x, 3.5, z, 4.5, .5, 8.5); M(s, PORT); B(s, x, 4, z, 3, .8, 6.5, skip='d')
                with s.at(x - k * 2.0, 0, z, ry=-k * H90):
                    s.m('metal', '#5a4a30'); Q(s, -1.3, 1.3, 1.3, 2.3, .06)
                    if sg > 0 and k > 0: text(s, 'WATERLOO BRIDGE', 0, 1.8, .1, .22, 2.3, 'matte', '#d8c080', bold=.04)
    embank(s, north, 1, -400, 400); embank(s, south, -1, -400, 400)

    # ---- north bank
    with s.at(-150, -4, -HALF - 22): palace(s, 120, 20)
    along_bank(s, north, 1, 30, 400, 24, 3, 0, 16, 28)
    along_bank(s, north, 1, -400, -160, 24, 4, 1, 16, 28)
    along_bank(s, north, 1, -400, 400, 70, 5, 2, 20, 36, skip=((250, 380),))
    for x in np.arange(-200, 200, 24):
        if abs(x) > 24: s.tree('sycamore', x + r.uniform(-2, 2), float(north(x)) - 9, r.uniform(.8, 1.05), -4, False)
    for x in np.arange(-200, 200, 40):
        if abs(x) > 20:
            with s.at(x, -4, float(north(x)) - 1.5), fine(s, 0):
                s.m('metal', '#1c2420'); s.cyl(0, 0, 0, .12, 4.5, 6, .08); s.m('glow', '#8a6a40'); s.ball(0, 4.8, 0, .3, 6)
    # buildings closing the road to the north
    with s.at(-14, -4, -175, ry=H90): block(s, 110, 30, 18, 61, ('stone', '#b8b0a0'), 0, 'mansard')
    with s.at(14, -4, -285, ry=-H90): block(s, 110, 28, 18, 62, ('stone', '#a8a090'), 0, 'step')
    with s.at(-70, -4, -300): block(s, 140, 34, 20, 63, ('stone', '#b8b0a0'), 1, 'step')
    with s.at(-40, -4, -250): steeple(s, 30, 7, 1)

    # ---- south bank
    with s.at(30, -4, HALF + 30), s.at(80, 0, 0, ry=PI): brutal(s, 80, 26)
    with s.at(-40, -4, HALF + 30), s.at(0, 0, 0, ry=PI): hall(s, 70)
    along_bank(s, south, -1, 120, 400, 26, 6, 1, 14, 26)
    along_bank(s, south, -1, -400, -120, 26, 7, 1, 14, 26)
    along_bank(s, south, -1, -400, 400, 80, 8, 2, 18, 34)
    for x in np.arange(-200, 200, 26):
        if abs(x) > 24: s.tree('sycamore', x + r.uniform(-2, 2), float(south(x)) + 10, r.uniform(.8, 1.05), -4, False)
    with s.at(14, -4, 180, ry=-H90): block(s, 110, 26, 18, 71, ('concrete', '#9a968e'), 0, 'flat')
    with s.at(-14, -4, 290, ry=H90): block(s, 110, 26, 18, 72, ('brick', (.8, .75, .7)), 0, 'flat')
    with s.at(70, -4, 300, ry=PI): block(s, 140, 30, 20, 73, ('concrete', '#8e8a84'), 1, 'flat')
    with s.at(-70, -4, 250): offices(s, 24, 80, 3, '#b0aca4')
    with s.at(90, -4, 260): offices(s, 26, 60, 4)

    # ---- the City downstream, closing the bend
    with fine(s, 0):
        # land across the end of the reach
        M(s, GRANITE); s.box(400, WY - 3, -200, 402, -4, 260, skip='d'); s.m('slab', '#8a867e'); F(s, 400, -300, 560, 300, -4)
    with s.at(490, -2, -45, ry=-H90 - .6): cathedral(s, .8)
    with s.at(405, -4, -150, ry=-H90):
        x = 0
        while x < 400:
            L = r.uniform(25, 45)
            with s.at(x, 0, 0): block(s, L - 1, r.uniform(10, 16), 16, r.randrange(999), lod=2)
            x += L
    for i, (x, z, w, h) in enumerate(((530, 60, 20, 58), (545, 100, 24, 72), (515, 180, 24, 50), (540, -170, 26, 52), (520, -220, 30, 66), (380, -230, 24, 55), (300, -250, 26, 62))):
        with s.at(x, -4, z, ry=i * .4): offices(s, w, h, 10 + i, r.choice(('#7a7a78', '#8a8680', '#6e7276')))
    for i, (x, z) in enumerate(((440, 25), (450, -125), (330, -150), (220, -170), (470, 140))):
        with s.at(x, -4, z): steeple(s, 24 + i * 2, 6, i % 2)
    with s.at(500, -4, 250, ry=.6): crane(s, 70, 45)
    with s.at(360, -4, -160, ry=2.2): crane(s, 60, 40)
    with s.at(260, 0, 0): farbridge(s, float(north(260)) - 5, float(south(260)) + 5, 5, y=-5)

    # ---- Westminster upstream
    with fine(s, 0):
        M(s, GRANITE); s.box(-402, WY - 3, -200, -400, -4, 260, skip='d'); s.m('slab', '#8a867e'); F(s, -560, -300, -400, 300, -4)
    with s.at(-430, -4, -20): clocktower(s, .85)
    with s.at(-425, -4, -30, ry=H90): parliament(s, 130, 20)
    with s.at(-405, -4, 200, ry=H90):
        x = 0
        while x < 400:
            L = r.uniform(25, 45)
            if not (210 < x + L and x < 370):
                with s.at(x, 0, 0): block(s, L - 1, r.uniform(14, 24), 16, r.randrange(999), lod=2)
            x += L
    with s.at(-260, 0, 0): farbridge(s, -HALF - 5, HALF + 5, 7, ('paint', '#5a6a60'), -2)
    for i, (x, z) in enumerate(((-480, 60), (-470, 120), (-300, 260), (-250, -260))):
        with s.at(x, -4, z): offices(s, 26, 55 + i * 8, 30 + i)

    # ---- on the water
    with s.at(55, WY, 8, ry=-H90 - .55): launch(s, 26, 7, '#e4e0d6', '#1c3a6a', 1, 1)
    with s.at(62, WY, 15, ry=-H90 - .55): launch(s, 24, 6.5, '#dcd8cc', '#7a1c1c', 1, 2)
    with s.at(120, WY, -24, ry=-H90 + .6): launch(s, 30, 7.5, '#e8e4da', '#1c4a3a', 1, 3)
    with s.at(128, WY, -16, ry=-H90 + .6): launch(s, 24, 6.5, '#d8d4c8', '#1c3a6a', 1, 4)
    with s.at(190, WY, -55, ry=H90 + .3): barge(s, 30, 7, 5)
    with s.at(60, WY, -HALF + 14): pier(s, 44, 8)
    with s.at(60, WY, -HALF + 23, ry=H90): launch(s, 34, 8, '#e8e4da', '#1c3a6a', 2, 6)
    with s.at(60, 0, -HALF + 5), fine(s, 0):
        s.m('metal', '#6a6e70'); s.beam((0, -4, -6), (0, WY + 1.3, 6), 2.4, .3)
    with s.at(-70, WY, -70, ry=H90): launch(s, 28, 7, '#e0dcd0', '#7a1c1c', 2, 7)
    with s.at(-90, WY, 70, ry=H90 - .1): barge(s, 32, 7, 8); 
    with s.at(-95, WY, 78, ry=H90 - .1): barge(s, 28, 7, 9)
    with s.at(-60, WY, HALF - 16, ry=PI): pier(s, 36, 7)
    # mooring buoys
    with fine(s, 0):
        for x, z in ((38, -1), (80, 26), (102, -34), (146, -6), (-50, -70)):
            s.m('paint', '#8a2a1a'); s.lathe([(.6, WY - .5), (.6, WY + .3), (.3, WY + .6), (0, WY + .65)], 10, x, 0, z)

    # ---- a few things on the pavement
    for z in (-112, 112): bin_(s, WALK - .45, z, .12, '#1c2420')
    bin_(s, -WALK + .45, -30, .12, '#1c2420')
    for i in range(10): s.prop('s_pigeon', WALK + .25, 1.16, r.choice((-40, 30, 70)) + r.uniform(-1.5, 1.5), r.uniform(0, 6.28), 1.25, solid=False)
    s.prop('newspaper', 10.4, .12, 44, .7, solid=False); s.prop('shakecup', 10.6, .12, -12, 0, solid=False)
    for i in range(18): stain(s, r.choice(('gum', 'leaves', 'spill', 'damp')), r.uniform(7.6, 10.6), r.uniform(-110, 110), r.uniform(.8, 1.6), None, .4, .14)

    X = 9.0
    anc(s, 'start', X, 100, N, .12); anc(s, 'end', X, -100, N, .12); anc(s, 'door', X, 104, S_, .12)
    anc(s, 'mid', X, 0, N, .12); anc(s, 'mid2', X, -1.5, S_, .12); anc(s, 'rail', WALK - .55, 10, E, .12)
    ringa(s, 's', 6, 0, 0, 3, y=0)
    s.paths['walk'] = [[X, 100], [X, -100]]; s.paths['road'] = [[-1.75, 200], [-1.75, -200]]; s.paths['road2'] = [[1.75, -200], [1.75, 200]]
    return done(s, ('end',))
