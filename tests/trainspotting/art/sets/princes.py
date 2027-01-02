"""Princes Street on a Saturday, running north (-Z) past the shops and down under the arches of Calton Road."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'north'))
from _north import *
import build as NB
from build import Q, B, pic, picc, mould, inside, dummy, glazing, board, blade, shop, skinfront, farfront, AT

F = 10.2      # building line
K = .6        # kerb on the shop side
K2 = -12.4    # kerb on the garden side
RAIL = -15.5
SOUTH = 330   # where the built street begins
NORTH = -14   # where Princes Street ends
CX, CW = 1.0, 4.8  # centre and half width of Calton Road
GAIN = .5    # how bright the shops are against the daylight
MAS = ('n_masonry', None)

TRAD = ['tartan', 'books', 'jewels', 'menswear', 'woollen', 'newscafe', 'modes', 'cards', 'chemist']
MOD = ['chemist', 'records', 'electrical', 'shoes', 'travel', 'burgers', 'hifi', 'sport', 'society', 'variety', 'video2', 'modes', 'cards']
_used = {'trad': 0, 'mod': 0}


def front(s, z0):
    """Frame on the building line running from z0 toward +Z, facing the street."""
    return s.at(F, .12, z0, ry=W_)


def nextshop(style):
    L = TRAD if style == 'trad' else MOD; _used[style] += 1
    return L[(_used[style] * (4 if style == 'trad' else 5)) % len(L)]


def shops(style, mat, h=4.0, n=None, deep=True):
    def g(m, L, gh):
        r = own(m, L, 3); c = n or max(1, round(L / (8 if style == 'trad' else 10))); w = L / c
        NB.infill(m, L, h, gh, mat)
        for i in range(c):
            st = style if r.random() < .8 else ('mod' if style == 'trad' else 'trad'); k = nextshop(st)
            x0, x1 = i * w + .15, (i + 1) * w - .15
            m.m(*mat); B(m, i * w - .15 if i else 0, -.2, -.3, x0, h, .12, 'bd')
            if i == c - 1: B(m, x1, -.2, -.3, L, h, .12, 'bd')
            aw = AT.SIGNS[k][1] if st == 'trad' and r.random() < .3 else None
            shop(m, x0, x1, k, h, st, gain=GAIN * r.uniform(.85, 1.15), awning=aw, r=r, deep=deep)
            if k in AT.BLADES and r.random() < .55: blade(m, k, x0 + .3, gh + (1.6 if style == 'trad' else 2.6), .9, .5 if style == 'mod' else .35)
    return g


def overhang(s, L, y=4.1, d=2.0, c='#d0ccc0'):
    """The concrete canopy of a sixties block, with downlights in its soffit."""
    s.m('concrete', c); s.box(0, y, 0, L, y + .4, d, skip='b', bev=-1)
    s.m('metal', '#8a8c8e'); B(s, 0, y + .3, d, L, y + .42, d + .03, 'b')
    with s.at(0, y - .015, 0, rx=PI / 2):
        for x in np.arange(1.5, L - 1, 3): pic(s, AT.SHOPS, 'white', x - .5, .9, x + .5, 1.1, 0, tint=(.9, .85, .75))


def grand(s, L, floors=5, mat=('sandstone', None), g=None, top='balustrade', trim=('stone', '#a89c88'), style='ornate', deep=True):
    H = NB.block(s, L, floors, 14, mat, trim, 4.6, 3.8, 3.3, style, .1, 'office', ground=g or shops('trad', mat, 4.1, deep=deep), top=top if top in ('balustrade', 'pediment') else 'roof')
    if top == 'dome':
        s.m(*mat); s.cyl(L / 2, H, -4, 3.6, 3.4, 16); s.m(*trim); s.cyl(L / 2, H + 3.2, -4, 3.9, .4, 16)
        for i in range(12):
            a = i * PI / 6; s.cyl(L / 2 + 3.7 * math.cos(a), H + .5, -4 + 3.7 * math.sin(a), .18, 2.7, 6, caps=False)
        s.m('metal', '#5a8a78'); s.lathe([(3.7, H + 3.6), (3.6, H + 4.6), (3.1, H + 5.8), (2.2, H + 6.8), (1, H + 7.4), (.8, H + 7.5), (.8, H + 8.8), (1, H + 8.9), (0, H + 11)], 16, L / 2, 0, -4)
    elif top == 'turret':
        for x in (1.6, L - 1.6):
            s.m(*mat); s.lathe([(.3, 8.4), (1.9, 10), (1.9, H + 2.5)], 12, x, 0, -.6)
            s.m(*trim); s.cyl(x, H + 2.3, -.6, 2.1, .4, 12); s.cyl(x, 12.2, -.6, 2.0, .25, 12)
            s.m('slate'); s.lathe([(2.15, H + 2.7), (1.3, H + 4.5), (.5, H + 6.5), (0, H + 8.5)], 12, x, 0, -.6)
            for a in (-.9, 0, .9):
                for y in (10.6, 14.2, 18):
                    with s.at(x + 1.9 * math.sin(a), 0, -.6 + 1.9 * math.cos(a), ry=a): NB.sashwin(s, 0, y, .8, 1.5, -.03, cheap=True)
    return H


def display(m, p, q, room, c, y0=.5, y1=3.3, d=2.2, figs=(), r=None):
    """A department store window: a stage set back behind plate glass."""
    m.m('stone', '#2e2c2c'); B(m, p, 0, -.2, q, y0, .1, 'bd')
    m.m('gold', '#a88a50')
    for x in (p, q - .07): B(m, x, y0, -.05, x + .07, y1, .06, 'btd')
    B(m, p, y0, -.05, q, y0 + .07, .08, 'b'); B(m, p, y1 - .07, -.05, q, y1, .06, 'b')
    n = max(1, round((q - p) / 4.2))
    for i in range(n):
        a, b = p + (q - p) * i / n, p + (q - p) * (i + 1) / n
        inside(m, room, a, b, y0, y1, -.05, d, GAIN * 1.25, flip=i % 2 == 1)
        if i: m.m('gold', '#a88a50'); B(m, a - .05, y0, -.1, a + .05, y1, .06, 'btd')
        for j, f in enumerate(figs):
            dummy(m, f + i * 3, a + (b - a) * (j + .5) / len(figs), y0 + .02, -.7 - .5 * (j % 2), 1.8, (j - (len(figs) - 1) / 2) * -.3, GAIN * 1.3)
    glazing(m, p, y0, q, y1, 0)


def store(s, L, door_x):
    """The department store the lads come out of: deep display windows, one with a plastic couple at a picnic."""
    def g(m, L, gh):
        c = '#16382c'
        m.m('paint', c); B(m, 0, 3.3, -.3, L, 4.5, .3, 'b'); m.m('gold', '#b09050'); B(m, 0, 3.25, -.3, L, 3.33, .34, 'b'); mould(m, 0, L, NB.scaled(NB.CORNICE, 1, .4), 4.42)
        board(m, 'store', door_x - 4.2, door_x + 4.2, 3.4, 4.4, .32)
        for x in (4.5, L - 4.5): board(m, 'store', x - 3.2, x + 3.2, 3.5, 4.3, .32)
        # entrance: a lobby running back to glazed doors
        a, b, d = door_x - 1.8, door_x + 1.8, 2.4
        m.m('stone', '#8a8478'); ground(m, a, -d, b, .1, .015); m.m('matte', '#5a1a1a'); ground(m, a + .6, -d + .2, b - .6, -.2, .03)
        m.m('paint', '#cfc4b0'); m.quad((a, 3.3, -d), (b, 3.3, -d), (b, 3.3, 0), (a, 3.3, 0), sub=0)
        for x, sg in ((a, 1), (b, -1)):
            with m.at(x, 0, -d / 2, ry=sg * PI / 2):
                m.m('paint', c); B(m, -d / 2, 0, -.1, d / 2, .5, 0, 'bd'); inside(m, 'jewels', -d / 2, d / 2, .5, 3.3, -.05, .8, GAIN, n=3); glazing(m, -d / 2, .5, d / 2, 3.3, -.03)
        inside(m, 'store', a - 1.5, b + 1.5, .02, 3.6, -d - .05, 5, GAIN * 1.2)
        m.m('gold', '#a88a50')
        for i in range(5): x = a + i * .9; B(m, x - .05, 0, -d - .05, x + .05, 3.3, -d + .03, 'btd')
        B(m, a, 2.5, -d - .05, b, 2.62, -d + .03, 'b'); B(m, a, 1.0, -d, b, 1.05, -d + .08, 'b')
        glazing(m, a, 0, b, 3.3, -d)
        for x in (a, b): m.m('paint', c); B(m, x - .25, 0, -.2, x + .25, 3.3, .25, 'bd')
        # the picnic window and its neighbours
        p, q = door_x + 2.05, door_x + 7.6
        display(m, p, q, 'picnic', c, .45, 3.3, 2.0)
        picc(m, AT.BOARD, 'c_summer', q - .6, 2.5, .6, z=-.04)
        m.light((p + q) / 2, 2.8, 1.6, '#ffe0b0', 1.2, 8)
        m.m('paint', c); B(m, q, 0, -.2, q + .5, 3.3, .25, 'bd'); B(m, 0, 0, -.2, .5, 3.3, .25, 'bd'); B(m, L - .5, 0, -.2, L, 3.3, .25, 'bd')
        display(m, q + .5, L - .5, 'store', c, figs=(0, 4, 1))
        display(m, .5, a - .25, 'store', c, figs=(6, 2, 5))
    grand(s, L, 5, ('sandstone', (1.05, 1, .95)), g, top='dome')


def hotel(s, L):
    """A railway hotel with a clock tower, after the Balmoral."""
    mat = ('sandstone', '#a89c88'); trim = ('stone', '#a89c88')
    def g(m, L, gh):
        ops = [(2.5, .9, 2.8, 3.6, 'round'), (6.4, .9, 2.2, 3.6, 'round'), (10.2, .9, 2.6, 3.6, 'round'), (15, 0, 3.6, 4.1, 'rect'), (19.8, .9, 2.6, 3.6, 'round'), (23.6, .9, 2.2, 3.6, 'round'), (27.5, .9, 2.8, 3.6, 'round')]
        m.m(*mat); NB.storey(m, L, -.3, gh + .3, ops, .4)
        for x, y, w, h, k in ops:
            if k == 'round':
                inside(m, 'pub', x - w / 2, x + w / 2, y - .6, y + h, -.4, 3, GAIN * 1.6, n=3)
                m.m('paint', '#2a2622'); B(m, x - .05, y, -.4, x + .05, y + h, -.3); B(m, x - w / 2, y + h - w / 2, -.4, x + w / 2, y + h - w / 2 + .1, -.3)
                glazing(m, x - w / 2, y, x + w / 2, y + h, -.36); m.m(*trim); mould(m, x - w / 2 - .15, x + w / 2 + .15, NB.scaled(NB.SILL, 1.5), y)
        inside(m, 'pub', 13, 17, .02, 4.2, -1.6, 4, GAIN * 1.8, n=3)
        m.m(*mat); m.quad((13.2, 0, -.4), (13.2, 0, -1.6), (13.2, 4.1, -1.6), (13.2, 4.1, -.4)); m.quad((16.8, 0, -1.6), (16.8, 0, -.4), (16.8, 4.1, -.4), (16.8, 4.1, -1.6)); m.quad((13.2, 4.1, -1.6), (16.8, 4.1, -1.6), (16.8, 4.1, -.4), (13.2, 4.1, -.4))
        m.m('gold', '#a88a50')
        for x in (13.3, 14.4, 15.6, 16.7): B(m, x - .06, 0, -1.6, x + .06, 4.1, -1.5)
        B(m, 13.2, 2.8, -1.6, 16.8, 2.95, -1.5); glazing(m, 13.2, 0, 16.8, 4.1, -1.55)
        m.m(*trim)
        for x in (4.6, 8.2, 21.8, 25.4): B(m, x - .35, 0, 0, x + .35, gh, .3, 'bd')
        m.m('metal', '#2a3a34'); m.box(11.5, 4.2, 0, 18.5, 4.75, 3, bev=-1); board(m, 'hotel', 13, 17, 4.22, 4.73, 3.02)
        for x in (11.7, 18.3): m.cyl(x, 0, 2.8, .08, 4.2, 8); m.cyl(x, 0, 2.8, .14, .6, 8); m.post(x, 2.8, .12)
    H = NB.block(s, L, 6, 16, mat, trim, 5.2, 3.6, 3.0, 'ornate', .15, 'home', ground=g)
    s.m('slate'); s.extrude_x([(0, H), (-16, H), (-13.5, H + 4.5), (-2.5, H + 4.5)], 0, L)
    for i in range(9):  # dormers
        x = 2 + i * 3.2
        if x > L - 10: break
        s.m(*mat); B(s, x - .8, H + .8, -2, x + .8, H + 3.2, -.9, 'bd'); s.extrude([(x - .95, H + 3.2), (x + .95, H + 3.2), (x, H + 4.1)], -2.4, -.8)
        with s.at(0, 0, -.9): NB.sashwin(s, x, H + 1.2, .9, 1.6, -.03, cheap=True)
    with s.at(L - 5, 0, -4):
        s.m(*mat); s.cbox(0, H - 2, 0, 9, 22, 9, bev=-1); s.cbox(0, H + 20, 0, 7, 6, 7, bev=-1)
        s.m(*trim)
        for y in (H + 10.5, H + 19.6, H + 25.8): w = 9.6 if y < H + 20 else 7.6; s.cbox(0, y, 0, w, .5, w, bev=-1)
        s.m('slate'); s.lathe([(4.9, H + 26.2), (3.6, H + 29), (1.6, H + 32), (.7, H + 35)], 8); s.m('metal', '#5a8a78'); s.lathe([(.8, H + 35), (.8, H + 37), (1, H + 37.1), (0, H + 40)], 8)
        for k in range(4):
            with s.at(ry=k * PI / 2):
                s.m(*trim); s.extrude(arc(0, H + 14.5, 2.7, 0, 2 * PI, 20)[:-1], 4.4, 4.65)
                with s.use('n_signs'):
                    u0, v0, u1, v1 = AT.BOARD.rect('c_clock', .02, .02, .98, .98); P = arc(0, 0, 1, 0, 2 * PI, 20)[:-1]
                    s.poly([(a * 2.4, H + 14.5 + b * 2.4, 4.7) for a, b in P], [((u0 + u1) / 2 + a * (u1 - u0) / 2, (v0 + v1) / 2 + b * (v1 - v0) / 2) for a, b in P])
                skinfront(s, 'grand', -3.6, 3.6, H + 2, H + 10.4, 4.55, 3.6, 4.2)
                skinfront(s, 'grand', -2.6, 2.6, H + 20.4, H + 25.4, 3.55, 2.6, 5)
        for sx in (-1, 1):
            for sz in (-1, 1): s.m(*mat); s.cyl(sx * 4.3, H + 16, sz * 4.3, .9, 6, 8); s.m('slate'); s.cyl(sx * 4.3, H + 22, sz * 4.3, 1.1, 3.5, 8, 0)


def gallery(s, x, z):
    """A Greek temple gallery on the Mound."""
    with s.at(x, s.h(x, z), z, ry=E):
        mat = ('sandstone', '#b0a080')
        s.m(*mat); s.box(-22, -6, -30, 22, 1.5, 2, bev=-1); s.box(-20, 1.5, -28, 20, 11, -4, bev=-1)
        for i in range(12): pillar(s, -19 + i * 38 / 11, 0, 9.5, .55, mat, 1.5)
        s.m(*mat); s.box(-21, 11, -29, 21, 13, 1.2, bev=-1); s.extrude([(-8, 13), (8, 13), (0, 16.5)], -10, 1.2)


def footbridge(s, z, x0, x1, y=6.2):
    """An enclosed concrete walkway slung across the cutting."""
    c = '#a8a498'
    s.m('concrete', c); s.box(x0, y, z - 1.8, x1, y + .9, z + 1.8, bev=-1); s.box(x0, y + 3.1, z - 2, x1, y + 3.7, z + 2, bev=-1)
    s.box(x0, y - .3, z - 1.2, x1, y, z + 1.2, skip='t', bev=-1)
    for sg in (1, -1):
        with s.at(x0 if sg > 0 else x1, 0, z + sg * 1.7, ry=0 if sg > 0 else PI):
            L = x1 - x0; n = round(L / 1.6)
            for i in range(0, n, 10):
                k = min(10, n - i); pic(s, AT.FRONTS, 'modern', L * i / n, y + .9, L * (i + k) / n, y + 3.1, 0, (0, .75 + .43 / 4, k / 10, .75 + .97 / 4), 1.1)
            s.m('concrete', c)
            for x in np.arange(0, L, 4.8): B(s, x, y + .9, -.1, x + .3, y + 3.1, .15, 'btd')
            s.m('metal', '#55585a'); B(s, 0, y + 2.0, 0, L, y + 2.06, .05, 'b')
            for x in np.arange(3, L, 7): stain(s, 'drip', x, y + .45, 3, .9, .7, .12)


def masonry(s, L, H, y0=-.5, mat=MAS, dark=None, step=3.):
    """A broad wall with tone varying across it and grime at its foot."""
    X, Y = np.meshgrid(np.linspace(0, L, max(2, round(L / step) + 1)), np.r_[y0, np.linspace(.6, H, max(2, round(H / 2.5) + 1))])
    s.m(*mat); w = s.w((0, 0, 0)); f = .8 + .4 * fbm(X + w[0] + w[2], Y, .15, 3, 7)
    f = f * (.72 + .28 * sstep(0, 2.5, Y))
    if dark: f = f * dark(X, Y)
    k = TILE[mat[0]]; s.sheet(np.stack([X, Y, np.zeros_like(X)], -1), (0, 0, 1), np.stack([(X + w[0] + w[2]) / k, Y / k], -1), s.tint * f[..., None])


def retaining(s, x, z0, z1, H, sg, mat=MAS, bays=True, bills=True):
    """A high wall along Z facing sg."""
    L = abs(z1 - z0); r = own(s, x, z0)
    with s.at(x, 0, z1 if sg > 0 else z0, ry=E if sg > 0 else W_):
        masonry(s, L, H, mat=mat)
        s.m('stone', '#6a675f'); mould(s, 0, L, [(-.6, 0), (.2, 0), (.25, .1), (.25, .35), (-.6, .4)], H - .3)
        if not bays: s.solid(0, -3, L, .1, 8); return
        n = max(1, int(L / 6.5)); bw = L / n
        for i in range(n + 1):
            u = min(L - .5, max(.5, i * bw)); s.m(*mat); B(s, u - .5, -.5, 0, u + .5, H - .3, .45, 'bdt')
            s.m('stone', '#66635c'); B(s, u - .58, 4.2, 0, u + .58, 4.5, .52)
            if i == n: break
            c = (i + .5) * bw; aw = bw - 1.6
            # a blind arch between the piers
            A_ = arc(c, 4.5, aw / 2, 0, PI, 10); C_ = arc(c, 4.5, aw / 2 + .5, 0, PI, 10)
            s.m('stone', '#5e5b55'); s.sheet(np.array([[(a, b, .2) for a, b in A_], [(a, b, .2) for a, b in C_]]), (0, 0, 1))
            s.sheet(np.array([[(a, b, 0) for a, b in A_], [(a, b, .2) for a, b in A_]]), lambda q: np.array([c, 4.5, 0]) - q * [1, 1, 0] + q * [0, 0, 1])
            s.sheet(np.array([[(a, b, .2) for a, b in C_], [(a, b, 0) for a, b in C_]]), lambda q: (q - [c, 4.5, 0]) * [1, 1, 0])
            v = r.random()
            if bills and v < .3:
                for j in range(r.randint(2, 4)):
                    art(s, r.choice(['gig', 'rave', 'clubnight', 'band', 'boxing', 'rocker', 'action']), c - 1.6 + (j % 4) * .95 + r.uniform(-.1, .1), 1.5 + (j // 4) * 1.25 + r.uniform(-.1, .1), 1.15, z=.02 + j * .012, tilt=r.uniform(-.04, .04), tape=False)
                stain(s, 'torn', c + r.uniform(-1, 1), 1.6, 1.6, 1.6, .8, .12)
            elif v < .6: stain(s, r.choice(['tag', 'tag2']), c, 1.5, 2.2, None, .6, .03)
            stain(s, 'drip', c + r.uniform(-1, 1), 4.6, 2.5, 3, .7, .03); stain(s, 'grime', c, .7, aw, 1.2, .7, .03)
        s.solid(0, -3, L, .3, 8)


def tunnel(s, span, depth, H, spring, rise, width=80):
    """The great arch under the bridge: soot-dark inside, ribbed, with a ring of voussoirs at each mouth."""
    R = span / 2; n = 20; k = TILE['n_masonry']
    P = np.array([(R * math.cos(PI * i / n), spring + rise * math.sin(PI * i / n)) for i in range(n + 1)])
    zs = np.linspace(-depth / 2, depth / 2, 15); dk = 1 - .6 * sstep(0, 7, depth / 2 - abs(zs))
    s.m('n_masonry', (.8, .82, .85)); base = s.tint.copy()
    ys = np.linspace(-.5, spring, 5)
    for sx in (-1, 1):
        G = np.array([[(sx * R, y, z) for z in zs] for y in ys])
        s.sheet(G, (-sx, 0, 0), np.stack([G[..., 2] / k, G[..., 1] / k], -1), base * (dk[None, :, None] * (.75 + .25 * sstep(0, 2, G[..., 1]))[..., None]))
        s.solid(sx * R, -depth / 2, sx * width / 2, depth / 2, H)
    G = np.array([[(x, y, z) for z in zs] for x, y in P])
    uv = np.stack([G[..., 2] / k, np.broadcast_to((np.arange(n + 1) * PI * R / n / k)[:, None], G.shape[:2])], -1)
    s.sheet(G, lambda c: np.array([0, spring, 0]) - c * [1, 1, 0], uv, np.broadcast_to(base * dk[None, :, None] * .8, G.shape))
    # ribs and an impost along the springing
    for z in np.linspace(-depth / 2 + 3, depth / 2 - 3, 6):
        d = float(np.interp(z, zs, dk)); s.m('n_masonry', base * d * .9)
        I = np.c_[P[:, 0] * (R - .3) / R, spring + (P[:, 1] - spring) * (rise - .3) / rise]
        ring = lambda Q_, zz: np.c_[Q_, np.full(len(Q_), zz)]
        s.sheet(np.array([ring(I, z - .5), ring(I, z + .5)]), lambda c: np.array([0, spring, 0]) - c * [1, 1, 0])
        s.sheet(np.array([ring(P, z + .5), ring(I, z + .5)]), (0, 0, 1)); s.sheet(np.array([ring(P, z - .5), ring(I, z - .5)]), (0, 0, -1))
        for sx in (-1, 1): B(s, sx * R, -.5, z - .5, sx * (R - .25), spring, z + .5, 'td' + ('r' if sx > 0 else 'l'))
    for sx in (-1, 1):
        for za, zb in zip(zs, zs[1:]):
            s.m('n_masonry', base * float(np.interp((za + zb) / 2, zs, dk)) * 1.1); B(s, sx * R, spring - .35, za, sx * (R - .18), spring, zb, 'fb' + ('r' if sx > 0 else 'l'))
        # cable runs
        s.m('matte', '#0c0c0c')
        for y in (2.9, 3.05): s.rod((sx * (R - .3), y, -depth / 2), (sx * (R - .3), y, depth / 2), .03, 4, caps=False)
    s.m('n_masonry'); ground(s, -width / 2, -depth / 2, width / 2, depth / 2, H)
    for sg in (1, -1):
        z = sg * depth / 2; s.m('n_masonry', (.85, .85, .85))
        for (ax, ay), (bx_, by) in zip(P, P[1:]):
            q = [(bx_, by, z), (ax, ay, z), (ax, H, z), (bx_, H, z)]; s.face(q, (0, 0, sg), [(p[0] / k, p[1] / k) for p in q])
        with s.at(0, 0, z, ry=0 if sg > 0 else PI):
            for sx in (-1, 1):
                with s.at(R if sx > 0 else -width / 2, 0, 0): masonry(s, width / 2 - R, H, mat=('n_masonry', (.85, .85, .85)), step=6)
            for i in range(n):
                a0, a1 = PI * (i + .03) / n, PI * (i + .97) / n; o = 1.3 if i % 2 else 1.0
                s.m('stone', ('#625f5a', '#5a5854', '#68655e')[i % 3])
                s.extrude([(R * math.cos(a0), spring + rise * math.sin(a0)), ((R + o) * math.cos(a0), spring + (rise + o) * math.sin(a0)), ((R + o) * math.cos(a1), spring + (rise + o) * math.sin(a1)), (R * math.cos(a1), spring + rise * math.sin(a1))], 0, .2)
            s.m('stone', '#6a675f')
            for sx in (-1, 1):
                a, b = sorted((sx * R, sx * (R + 1.2))); B(s, a - .1, spring - .5, 0, b + .1, spring, .35)
                for j in range(int(spring / .7)): e = .3 if j % 2 else 0; B(s, a + (e if sx < 0 else 0), j * .7, 0, b - (e if sx > 0 else 0), j * .7 + .66, .18, 'b')
            mould(s, -width / 2, width / 2, NB.scaled(NB.CORNICE, 1.4, 1.4), H - .7, caps=False)
            s.m('n_masonry'); s.box(-width / 2, H, -.6, width / 2, H + 1.2, 0, bev=-1)
            s.m('stone', '#6a675f'); s.box(-width / 2, H + 1.2, -.7, width / 2, H + 1.4, .1, bev=-1)


def vent(s, x, y, w, h):
    """A louvred vent let into a wall opening."""
    a, b = x - w / 2, x + w / 2
    s.m('matte', '#141414'); Q(s, a, y, b, y + h, -.45); s.m('metal', '#34363a')
    for i in range(6): B(s, a, y + .06 + i * (h - .1) / 6, -.25, b, y + .1 + i * (h - .1) / 6, -.17, 'b')
    s.m('stone', '#76726a'); B(s, a - .15, y - .12, -.1, b + .15, y, .08); B(s, a - .15, y + h, 0, b + .15, y + h + .25, .05)


def steps(s):
    """A flight of stone steps climbing between walls toward -Z, with iron handrails."""
    n = 16; w = 3.2
    s.m('stone', '#7a746a')
    for i in range(n): s.box(-w / 2, -.2, -(i + 1) * .32, w / 2, (i + 1) * .17, -i * .32, skip='db', bev=-1)
    top = n * .17; run = n * .32; s.box(-w / 2, -.2, -run - 4, w / 2, top, -run, skip='d', bev=-1)
    s.m(*MAS)
    for sx in (-1, 1): s.box(sx * w / 2, -.5, -run - 4, sx * (w / 2 + .8), 7, 0, skip='d', bev=-1)
    s.box(-w / 2 - .8, -.5, -run - 5, w / 2 + .8, 7, -run - 4, skip='d', bev=-1)
    s.m('stone', '#6a675f')
    for sx in (-1, 1):
        for j in range(10): e = .25 if j % 2 else 0; a, b = sorted((sx * w / 2, sx * (w / 2 + .8 + e))); B(s, a, j * .7, 0, b, j * .7 + .66, .08, 'b')
    s.m('metal', '#1c1c1c')
    for sx in (-1, 1):
        x = sx * (w / 2 - .1); s.tube([(x, 1.0, .1), (x, 1.05, -.1), (x, top + 1.0, -run), (x, top + 1.0, -run - 1)], .025, 5)
        for i in (1, 8, 15): s.rod((x, i * .17, -i * .32), (x, i * .17 + 1.0, -i * .32), .02, 4, caps=False)
    s.rod((0, 1.0, 0), (0, top + 1, -run), .025, 5)
    for i in (0, 8, 16): s.rod((0, i * .17, -i * .32), (0, i * .17 + 1, -i * .32), .025, 4, caps=False)
    railing(s, [(-w / 2, -run - 3.8), (w / 2, -run - 3.8)], top, 1.6, .15)
    with s.at(w / 2 - .02, 0, -1.5, ry=W_):
        for j, a in enumerate(('gig', 'rave', 'clubnight')): art(s, a, j * .8 - .8, 2.0 + j * .5, 1.0, z=.02, tape=False)


def shelter2(s, L=4, ad='whisky'):
    """A glazed bus shelter, open toward +Z."""
    fr = ('metal', '#4a4e52'); s.m(*fr)
    for x in (-L / 2, 0, L / 2): s.cbox(x, 0, -.6, .08, 2.5, .08, bev=-1)
    s.cbox(L / 2, 0, .6, .08, 2.5, .08, bev=-1)
    s.extrude_x([(-.8, 2.5), (.8, 2.5), (.85, 2.58), (.4, 2.7), (-.4, 2.7), (-.85, 2.58)], -L / 2 - .15, L / 2 + .15)
    for y in (.25, 2.4): B(s, -L / 2, y, -.63, L / 2, y + .06, -.57, '')
    B(s, -L / 2, 1.2, -.62, L / 2, 1.3, -.58, '')
    glazing(s, -L / 2, .3, L / 2, 2.4, -.6)
    s.m(*fr); s.cbox(L / 2, .2, 0, .14, 2.15, 1.25, bev=-1)
    for sg in (-1, 1):
        with s.at(L / 2 + sg * .08, 0, 0, ry=sg * PI / 2):
            art(s, ad, 0, 1.27, 1.6, 1.12, z=.01, tape=False)
    s.m('paint', '#7a2a20'); s.cbox(-1, .62, -.42, 1.8, .06, .22, bev=-1)
    with s.at(-1, 0, -.58): SHL(s, 'timetable', .6, 1.6, .3)


def SHL(s, k, x, y, w): NB.SH.label(s, k, x, y, 0, w)


def newskiosk(s, c='#1e4a34'):
    s.m('paint', c); s.box(-1.1, 0, -.8, 1.1, 2.4, .8, skip='d'); s.box(-1.3, 2.4, -1, 1.3, 2.75, 1.3)
    board(s, 'kiosk', -1.25, 1.25, 2.42, 2.73, 1.32)
    pic(s, AT.SHOPS, 'news', -.95, 1.0, .95, 2.2, .82, (.25, .28, .75, .82), GAIN * 1.1)
    s.m('wood', '#7a5a40'); s.box(-1.1, .95, .8, 1.1, 1.0, 1.15, bev=-1)
    for i in range(4):
        with s.at(-.75 + i * .5, 1.02, .98, rx=-PI / 2): SHL(s, 'news', 0, 0, .3)
    for i, k in enumerate(('c_bill1', 'c_bill2')): picc(s, AT.BOARD, k, -.55 + i * 1.1, .52, .55, .72, .82)
    s.solid(-1.1, -.8, 1.1, 1.1, 2.5)


def signals(s, x, z, ry=0, y=0, go=False):
    with s.at(x, y, z, ry=ry):
        s.m('metal', '#3a3c3e'); s.cyl(0, 0, 0, .06, 3.3, 8); s.post(0, 0, .1)
        s.m('matte', '#d8d8d0'); s.box(-.27, 2.28, .02, .27, 3.34, .05, bev=-1); s.m('matte', '#151515'); Q(s, -.23, 2.32, .23, 3.3, .065)
        s.box(-.15, 2.38, .06, .15, 3.24, .28, bev=-1)
        for i, c in enumerate(('#20e080', '#ffa020', '#ff2010')):
            on = (i == 0) if go else (i == 2); yy = 2.53 + i * .28
            s.m('glow' if on else 'plastic', c if on else '#1a1a1a'); disc(s, 0, yy, .295, .1, 12)
            s.m('matte', '#151515'); s.box(-.12, yy + .11, .28, .12, yy + .13, .45, bev=-1)
        s.m('paint', '#c8a020'); s.box(-.1, 1.0, -.16, .1, 1.35, -.06, bev=-1)


def footway(s, x0, z0, x1, z1, along='z', kerbs=(), tint=.9, dark=None, wallx=None, only=False):
    """Raised paving with granite kerbs on the named sides."""
    x0, x1 = min(x0, x1), max(x0, x1); z0, z1 = min(z0, z1), max(z0, z1)
    def edge(X, Z):
        f = np.ones_like(X)
        if wallx is not None: f = f * (.7 + .3 * sstep(0, 2.5, abs(X - wallx)))
        return f * dark(X, Z) if dark else f
    if not only:
        NB.pave(s, x0, z0, x1, z1, .12, 'n_flags', tint, along, 3. if dark else 4., edge)
        s.floor(x0, z0, x1, z1, .12)
    s.m('stone', '#7e7a72')
    for k in kerbs:
        if k == 'w': s.box(x0 - .01, -.1, z0, x0 + .25, .135, z1, skip='d', bev=-1)
        if k == 'e': s.box(x1 - .25, -.1, z0, x1 + .01, .135, z1, skip='d', bev=-1)
        if k == 'n': s.box(x0, -.1, z0 - .01, x1, .135, z0 + .25, skip='d', bev=-1)
        if k == 's': s.box(x0, -.1, z1 - .25, x1, .135, z1 + .01, skip='d', bev=-1)


def build():
    s = land('princes', 640, (-15, -140, 20, SOUTH), ('road', 'grass', 'setts', 'path'), 1816, 129, 'summer', grass=0, hills=25)
    s.cz = 90; s.Z = s.Z + 90
    # the gardens fall away to the west; the Mound crosses them
    def shape(x, z):
        fall = sstep(-17, -60, x) * -14 * sstep(-20, 10, z)
        mound = np.exp(-((z - 20) / 14) ** 2) * sstep(-17, -40, x)
        rise = sstep(-110, -170, x) * 30
        return fall * (1 - mound) + rise * sstep(-40, 20, z)
    s.shape(shape)
    s.paint('grass', sstep(-16, -19, s.X) * sstep(-25, -5, s.Z))
    s.paint('path', (1 - sstep(1.5, 3.5, abs(s.X + 45 + 6 * np.sin(s.Z * .05)))) * sstep(0, 10, s.Z))
    r = s.rng; q = random.Random(77)

    # ---- ground
    footway(s, K, NORTH, F + 3, SOUTH + 40, kerbs='w', wallx=F)
    footway(s, RAIL - .5, NORTH, K2, SOUTH + 40, kerbs='e')
    dashes(s, -5.9, NORTH, SOUTH + 40)
    dashes(s, -2.9, NORTH, SOUTH + 40, '#c8c8c0', 2, 4); dashes(s, -8.9, NORTH, SOUTH + 40, '#c8c8c0', 2, 4)
    for o in (.25, .45): marking(s, K - o - .05, 20, K - o + .05, 100, '#c8a020')
    for zc in (40, 160, 250):  # crossings
        for x in np.arange(K2 + .5, K - .5, 1.1): marking(s, x, zc - 1.5, x + .55, zc + 1.5)
        signals(s, K + .4, zc + 2.2, 0, .12); signals(s, K2 - .4, zc - 2.2, PI, .12)
    for i in range(70):  # wear on the flags
        spill(s, q.choice(['gum', 'gum', 'stain', 'spill', 'damp']), q.uniform(1.5, 9.8), q.uniform(NORTH, SOUTH), q.uniform(1, 2.2), None, q.uniform(.4, .8), .125, q.uniform(0, 6))

    # ---- the shop side, from north to south
    z = NORTH
    def put(L, fn, *a, **k):
        nonlocal z
        with front(s, z): fn(s, L, *a, **k)
        z += L
    put(30, hotel)
    with front(s, NORTH):
        for i, c in enumerate(('#1e3a8a', '#a01c1c', '#1e5a3a', '#c8a020')):
            x = 9 + i * 4; s.m('metal', '#cccccc'); s.rod((x, 5.6, 0), (x, 8, 2.2), .04, 5)
            s.m('cloth', c); u, v = np.meshgrid(np.linspace(0, 1, 6), np.linspace(0, 1, 3))
            G = np.stack([x + .12 * np.sin(u * 7 + i) * u, 7.9 - u * .9 - v * .9 + u * .1, 2.1 + u * .9 - v * .8], -1); s.sheet(G, (1, 0, 0), both=True)
        s.m('matte', '#6a1414'); ground(s, 13.5, -1.5, 16.5, 3, .015)
        for x in (12.6, 17.4): s.prop('rosepot', x, 0, .8, 0, 1.5)
    def mod(L, c='#b0a898', band='#cfc8b8', fl=5, fins=False, deep=True):
        def g(m, L, gh): shops('mod', ('concrete', c), 4.1, deep=deep)(m, L, gh); overhang(m, L, 4.15, 1.9, band)
        put(L, lambda s, L: NB.slabblock(s, L, fl, 14, c, band, 4.6, 3.4, g, fins=fins))
    mod(28)                                      # 16..44
    put(10, grand, 4, ('n_masonry', 1.25), None, 'pediment', ('stone', '#8a8070'))   # 44..54
    def hide(s, L):                              # 54..66, doorway at z=60
        def g(m, L, gh):
            NB.infill(m, L, 3.7, gh, ('n_masonry', 1.1))
            m.m('n_masonry', 1.1); Q(m, 4.1, -.3, 4.7, 3.7); Q(m, 7.3, -.3, 7.9, 3.7); Q(m, 4.7, 3.2, 7.3, 3.7)
            recess(m, 6, 2.6, 1.6, 3.2, ('sandstone', 1.3), '#4a1c18')
            m.m('stone', '#8a8070')
            for k in (-1, 1): B(m, 6 + k * 1.55 - .25, 0, 0, 6 + k * 1.55 + .25, 3.4, .35, 'bd'); B(m, 6 + k * 1.55 - .3, 0, 0, 6 + k * 1.55 + .3, .5, .4, 'bd')
            B(m, 4.1, 3.2, 0, 7.9, 3.5, .45, 'b'); m.extrude([(4.1, 3.5), (7.9, 3.5), (6, 4.3)], 0, .4)
            shop(m, .2, 4.1, 'tobacco', 3.7, 'trad', door=3.2, gain=GAIN); shop(m, 7.9, 11.8, 'bank', 3.7, 'trad', door=8.8, gain=GAIN)
            m.m('n_masonry', 1.1); Q(m, 0, -.3, .2, 3.7); Q(m, 11.8, -.3, 12, 3.7)
        with s.at(0, 0, 1.0):  # this front stands proud, so the doorway is deep where it was planned
            NB.block(s, L, 5, 14, ('n_masonry', 1.1), ('stone', '#8a8070'), 4.4, 3.5, 3.0, 'rust', .1, 'office', ground=g, solid=False)
            s.solid(0, -14, 4.7, .1, 12); s.solid(4.7, -14, 7.3, -1.6, 12); s.solid(7.3, -14, L, .1, 12)
    put(12, hide)
    put(22, grand, 5, ('sandstone', None), None, 'turret')      # 66..88
    def scaff(s, L):
        mat = ('sandstone', None)
        NB.block(s, L, 5, 14, mat, ('stone', '#a89c88'), 4.2, 3.4, 3.3, 'plain', .1, 'office', ground=shops('trad', mat, 3.6))
        n0 = len(s.g.get('matte', [])); scaffold(s, L, 19, 1.2); del s.g['matte'][n0:]  # left open, so the stone shows through
        s.m('metal', '#8a8c8e')
        for x in np.arange(0, L - 2, 4.8): s.rod((x, 3.2, 1.25), (x + 4.8, 9.8, 1.25), .025, 4, caps=False); s.rod((x + 4.8, 9.8, 1.25), (x, 16.4, 1.25), .025, 4, caps=False)
        s.m('plywood', (.8, .75, .7)); s.box(0, 3.0, 0, L, 3.2, 1.5, bev=-1); B(s, 0, 3.2, 1.45, L, 4.0, 1.5, '')
    put(20, scaff)                               # 88..108
    put(32, store, 16)                           # 108..140, door at 124
    mod(26, '#a4a49e', '#c4c0b4', 6, True)
    put(24, grand, 5, ('sandstone', '#9a8c78'), None, 'balustrade')
    mod(24, '#bcb4a4', '#dcd8cc', 4)
    put(26, grand, 5, ('n_masonry', 1.3), None, 'pediment', ('stone', '#8e8474'))
    mod(30, '#aca494', '#ccc8bc', 5)
    put(28, grand, 5, ('sandstone', None), None, 'roof', style='rust')
    mod(30, '#9ca0a4', '#c0c4c8', 6, True)
    put(40, grand, 5, ('sandstone', None), None, 'roof', style='plain', deep=False)

    # ---- street furniture along the kerb, clear of the running line
    for i, zz in enumerate(range(0, SOUTH, 26)):
        if any(abs(zz + 8 - c) < 6 for c in (40, 160, 250)): zz += 8
        lamppost(s, K + .45, zz + 8, W_, 8, True, y=.12)
        lamppost(s, K2 - .45, zz + 20, E, 8, i % 2 == 0, y=.12)
        s.prop('litterbin', K + .5, .12, zz + 14, 0)
    for zz, ad in ((78, 'whisky'), (176, 'railway'), (270, 'castle')):
        with s.at(K + 1.0, .12, zz, ry=W_): shelter2(s, 4, ad)
        s.solid(K + 1.4, zz - 2, K + 1.7, zz + 2, 1.2)
        s.prop('busstop', K + .4, .12, zz - 4, W_, solid=False); s.post(K + .4, zz - 4, .1)
    s.prop('phonebox', K + .7, .12, 30, W_); s.prop('phonebox', K + .7, .12, 31.1, W_); s.prop('postbox', K + .6, .12, 100)
    with s.at(K2 - 1.6, .12, 96, ry=E): newskiosk(s)
    with s.at(K2 - 1.6, .12, 10, ry=E): newskiosk(s, '#5a1a1a')
    for zz in (20, 70, 120, 190, 230): s.prop('parkbench', RAIL + .8, .12, zz, E)
    for zz in (36, 112, 150): s.prop('flowerstall', 9.9, .12, zz, W_)
    # boards and bill stands against the shopfronts
    for i, zz in enumerate((24, 72, 146, 246)):
        s.prop('aboard', 9.5, .12, zz, W_ + q.uniform(-.4, .4), solid=False)
    # parked and waiting traffic on the far side
    for zz in (60, 185): s.prop('bus_s', -10.8, 0, zz, 0)
    s.prop('cab_s', -11.2, 0, 100, 0)
    for zz, c in ((24, 'hatch_s'), (135, 'saloon_s'), (205, 'estate_s'), (84, 'whitevan_s'), (235, 'hatch3_s')): s.prop(c, -11.2, 0, zz, 0)

    # ---- the gardens
    s.m('stone', '#8a8478'); s.box(RAIL - .5, -3, NORTH, RAIL, .5, SOUTH + 40, skip='d', bev=-1)
    railing(s, [(RAIL - .25, NORTH), (RAIL - .25, SOUTH + 40)], .5, 1.3, .3)
    s.solid(RAIL - 2, NORTH, RAIL, SOUTH + 40, 1.2)
    with s.at(-36, s.h(-36, 62), 62): monument(s, .85)
    gallery(s, -62, 20)
    woods(s, ['sycamore', 'beech', 'chestnut', 'oak'], 84, (-120, 0, -22, 390), lambda x, z: math.hypot(x + 36, z - 62) > 16 and abs(z - 20) > 26 and not (70 < z < 160), 9, (.8, 1.2))
    for i in range(40): s.tree('flowers', -20 - r.uniform(0, 6), r.uniform(5, 340), 1.6)
    # the castle on its rock, and the Old Town trailing off it
    with s.at(-165, 0, 110, ry=E + .2):
        crag(s, 82, 46, 48, 4, y0=-12); castle(s, 1.3, 46)
    for i in range(16):
        zz = 0 - i * 9 + 20; x = -170 + r.uniform(-10, 10) - i * 2
        farfront(s, x, zz - 40, 14, 12, r.uniform(16, 26), 'stone', 14 - i * .8, E, r.uniform(.7, 1.0), sides='sew')
    with s.at(-190, 20, -60): tower(s, 8, 30, ('sootstone', None), 30, 2, False)
    with s.at(-185, 18, -120): tower(s, 7, 26, ('sandstone', '#7a7064'), 0, 2, True)
    for i in range(60): s.tree('far', -130 - r.uniform(0, 40), r.uniform(-60, 280), r.uniform(1.2, 2), solid=False)

    # ---- down into Calton Road
    x0, x1 = CX - CW, CX + CW
    def diag(a, b, H):
        L = math.hypot(b[0] - a[0], b[1] - a[1]); ang = math.atan2(-(b[1] - a[1]), b[0] - a[0])
        with s.at(a[0], 0, a[1], ry=ang):
            masonry(s, L, H); s.m(*MAS); s.box(0, -.5, -2, L, H, -.01, skip='df', bev=-1); s.m('stone', '#6a675f'); mould(s, 0, L, [(-2, 0), (.2, 0), (.25, .1), (.25, .35), (-2, .4)], H - .3)
            s.solid(0, -2, L, 0, 8)
            return L
    # the east wall carries a flight of steps up to the bridge
    A0, A1 = np.array([x1, -36.]), np.array([F, NORTH]); dv = (A1 - A0) / np.linalg.norm(A1 - A0)
    diag(A0, A0 + dv * 8, 7); diag(A0 + dv * 11.2, A1, 7)
    mid = A0 + dv * 9.6
    with s.at(mid[0], .12, mid[1], ry=math.atan2(-dv[1], dv[0])): steps(s); s.solid(-1.6, -3, 1.6, 0, 8)
    diag((RAIL, NORTH), (x0, -36), 7)
    s.m('n_flags', .9); s.face([(K, .12, NORTH), (F, .12, NORTH), (x1, .12, -36), (x1 - 2.2, .12, -36)], (0, 1, 0))
    s.m('stone', '#7e7a72'); s.beam((K + .1, .06, NORTH), (x1 - 2.1, .06, -36), .25, .15)
    # steps down to the station, glimpsed on the west
    with s.at(-11, 0, -20, ry=E + .55):
        s.m(*MAS)
        with s.at(-3, 0, .6):
            wall(s, 6, 4.8, [dict(x=3, w=4, h=3.6, kind='round')], 1.6)
            s.box(0, 0, -1.6, 6, 4.8, 0, skip='df', bev=-1)
        s.m('matte', '#0c0c0c'); s.face([(px, py, -.9) for px, py in roundarch(4, 3.6, 8)], (0, 0, 1))
        s.m('stone', '#6a675f'); mould(s, -3.1, 3.1, NB.scaled(NB.CORNICE, .8), 4.7, .6)
        board(s, 'station', -2.2, 2.2, 3.85, 4.45, .63)
    with s.at(x1 - .02, 0, -39.25, ry=W_): board(s, 'calton', -1.1, 1.1, 3.05, 3.35, .03)
    retaining(s, x1, -62, -36, 9, -1); retaining(s, x0, -62, -36, 9, 1)
    footbridge(s, -48, x0 - 8, x1 + 8, 7.0)
    signals(s, x1 - .6, -44, 0, .12, True)
    with s.at(CX, 0, -76): tunnel(s, CW * 2, 28, 13, 3.8, 4.6)
    for zz in (-70, -82):
        s.m('lamp', '#ffb060'); s.cbox(CX, 8.1, zz, .5, .2, 1.2, bev=-1); s.light(CX, 6, zz, '#ffb060', 1.2, 12)
        s.effect('glow', CX, 7.9, zz, s=3, i=.4, c='#ffb060', night=1)
    # buildings riding on the bridge
    farfront(s, x1 + 12, -76, 22, 12, 11, 'stone', 13, W_, .9); farfront(s, x0 - 12, -76, 22, 12, 11, 'grand', 13, E, .9)
    retaining(s, x1, -103, -90, 10, -1, bills=False); retaining(s, x0, -103, -90, 10, 1, bills=False)
    gloom = lambda Z: 1 - .6 * sstep(0, 7, 14 - abs(Z + 76))
    # little of the sky reaches in under the bridge
    NB.shade(s, lambda v, n: np.where((abs(v[:, 0] - CX) < CW + .1) & (v[:, 1] < 9), 1 - .7 * sstep(0, 8, 14 - abs(v[:, 2] + 76)), 1.))
    for a, b, k in ((x1 - 1.8, x1, 'w'), (x0, x0 + 1.8, 'e')):
        footway(s, a, -62, b, -36, kerbs=k); footway(s, a, -90, b, -62, dark=lambda X, Z: gloom(Z)); footway(s, a, -103, b, -90, kerbs=k)
        for za in np.linspace(-90, -62, 15)[:-1]: footway(s, a, za, b, za + 2, kerbs=k, only=True)
    # kerbs inside the tunnel go dark with it
    s.g['stone'] = [(v, n, uv, c * np.where((abs(v[:, 0] - CX) < CW) & (v[:, 1] < .2), gloom(v[:, 2]), 1)[:, None], t) for v, n, uv, c, t in s.g['stone']]
    for k in ('matte',): s.g[k] = [(v, n, uv, c * np.where((abs(v[:, 0] - CX) < CW) & (v[:, 1] < .05), .6 + .4 * gloom(v[:, 2]), 1)[:, None], t) for v, n, uv, c, t in s.g[k]]
    u_, v_ = np.meshgrid([x0, x1], np.linspace(-90, -62, 15)); s.m('road', 1)
    s.sheet(np.stack([u_, np.full_like(u_, .02), v_], -1), (0, 1, 0), np.stack([u_ / 5, v_ / 5], -1), np.broadcast_to(gloom(v_)[..., None], (*u_.shape, 3)))
    s.m('n_flags', .9); s.face([(K2, .12, NORTH), (RAIL, .12, NORTH), (x0, .12, -36), (x0 + 1.8, .12, -36)], (0, 1, 0))
    s.floor(4.5, -24, F, NORTH, .12)
    for za, zb in ((-103, -90), *zip(np.linspace(-90, -62, 15), np.linspace(-90, -62, 15)[1:]), (-62, -36)):
        g_ = float(gloom((za + zb) / 2)); s.m('matte', col('#9a7c28') * g_)
        for o in (.2, .38):
            for xx in (x1 - 1.8 - o, x0 + 1.8 + o): ground(s, xx - .05, za, xx + .05, zb, .035)
    for zz in range(-102, -38, 6): s.m('matte', col('#a8a8a0') * float(gloom(zz + 1))); ground(s, CX - .06, zz, CX + .06, zz + 2, .035)

    # ---- the junction where the car comes from
    for x in np.arange(x0 + 2, x1 - 2, 1.0): marking(s, x, -105.2, x + .6, -105); marking(s, x + .3, -104.8, x + .9, -104.6)
    for sx in (-1, 1):
        a, b = sorted((CX + sx * CW, CX + sx * 90))
        footway(s, a, -106, b, -103, 'x', 'n'); footway(s, a, -117, b, -114, 'x', 's')
        with s.at(b, 0, -103, ry=PI):
            # the long blank wall behind the bonnet, with one low vent in it
            if sx < 0:
                vx = b + 13.2
                s.m(*MAS); wall(s, 24, 10, [dict(x=vx, y=1.1, w=1.7, h=.75)], .45, y0=-.5)
                vent(s, vx, 1.1, 1.7, .75)
                with s.at(24, 0, 0): masonry(s, b - a - 24, 10, step=6)
                NB.downpipe(s, vx + 5.5, 0, 9.7); NB.downpipe(s, 3.2, 0, 9.7)
                stain(s, 'grime', 12, .8, 20, 1.4, .6, .03); stain(s, 'drip', vx - 4, 7.5, 4, 4, .6, .03); stain(s, 'damp', vx + 3, 3.2, 3, 3, .45, .03)
                s.m('stone', '#6e6a62'); mould(s, 0, b - a, NB.STRING, 6.2)
            else: masonry(s, b - a, 10, step=6)
            s.m('stone', '#6e6a62'); mould(s, 0, b - a, [(-.6, 0), (.2, 0), (.25, .1), (.25, .35), (-.6, .4)], 9.7)
        s.solid(a, -103, b, -100, 8)
    for x in np.arange(-80, 80, 8): marking(s, x, -110.06, x + 3, -109.94)
    # beyond: the road runs on between low blocks toward a great slab of offices
    retaining(s, x1, -150, -129, 4, -1, bays=False); retaining(s, x0, -150, -129, 4, 1, bays=False)
    footway(s, x1 - 1.8, -150, x1, -117, kerbs='w'); footway(s, x0, -150, x0 + 1.8, -117, kerbs='e')
    def homes(m, L, gh, mat):
        nb = round(L / 3.2); ops = [(L * (i + .5) / nb, 1.0, 1.2, 2.1) for i in range(nb)]
        m.m(*mat); NB.storey(m, L, -.3, gh + .3, ops, .22)
        for x, y, w, h in ops: NB.sashwin(m, x, y, w, h, .22, bars=2); m.m('stone', '#7e766a'); mould(m, x - .72, x + .72, NB.SILL, y)
    with s.at(x1 + .5, 0, -117): NB.block(s, 24, 3, 12, ('sandstone', None), ('stone', '#8a8070'), 4, 3.3, 3.2, 'plain', .1, ground=lambda m, L, gh: homes(m, L, gh, ('sandstone', None)))
    with s.at(x0 - 40.5, 0, -117): NB.block(s, 40, 3, 12, ('sandstone', (.9, .9, .9)), ('stone', '#8a8070'), 4, 3.3, 3.2, 'plain', .1, ground=lambda m, L, gh: homes(m, L, gh, ('sandstone', (.9, .9, .9))))
    farfront(s, 60, -123, 40, 12, 14, 'stone', 0, 0, .9, sides='sw')
    # the offices: a pale slab with a taller core, and a low shed of pitched roofs before it
    with s.at(-55, 0, -185):
        for (a, b, h, d) in ((0, 45, 30, 0), (45, 70, 40, 6), (70, 115, 27, 0)):
            with s.at(a, 0, d):
                skinfront(s, 'modern', 0, b - a, 0, h, 0, 1.5, 3.3, (1.5, 1.6, 1.7), off=a)
                s.m('concrete', '#b8b8b4'); s.box(0, 0, -16, b - a, h, -.05, skip='df', bev=-1)
                for y in np.arange(0, h, 3.3 * 3): B(s, 0, y, 0, b - a, y + .5, .4)
    with s.at(-22, 0, -158):
        s.m('render', '#c4c4bc'); s.box(0, 0, -12, 44, 7, 0, skip='d', bev=-1)
        s.m('slate', '#5a5c60')
        for i in range(4): s.extrude([(i * 11, 7), (i * 11 + 11, 7), (i * 11 + 5.5, 10)], -12, 0)
        for i in range(11):
            x = 2 + i * 4; s.m('paint', '#5a3a2a' if i % 3 else '#3a4a5a'); Q(s, x - 1.4, 0, x + 1.4, 3.6, .03)
            pic(s, AT.FRONTS, 'w4', x - 1.3, 4.4, x + 1.3, 6.2, .03)
        s.m('concrete', '#8a8880'); B(s, 0, 3.8, 0, 44, 4.1, .6)
    farfront(s, 95, -110, 30, 14, 20, 'stone', 0, W_, sides='s'); farfront(s, -95, -110, 30, 14, 20, 'stone', 0, E, sides='s')
    farfront(s, -70, -160, 30, 14, 16, 'stone', 0, E * .5, sides='se'); farfront(s, 75, -165, 30, 14, 14, 'modern', 0, W_ * .5, sides='sw')
    for sx in (-1, 1): farfront(s, CX + sx * 30, -95, 20, 9, 7, 'stone', 10, PI, .9, sides='sew')
    s.prop('saloon_s', 12, 0, -152, PI * .5)
    lamppost(s, x1 + 1, -105, PI, 7, True, y=.12); lamppost(s, x0 - 1, -115, 0, 7, True, y=.12)
    signals(s, x1 + .6, -105, E, .12)

    # ---- closing the south end and filling in behind the shops
    for i in range(14): farfront(s, 45 + r.uniform(0, 30), -10 + i * 28, 24, 20, r.uniform(18, 28), ('stone', 'modern', 'grand')[i % 3], 0, W_, r.uniform(.8, 1.05), sides='snew')
    farfront(s, 5, 400, 36, 12, 20, 'grand', 0, PI, sides='s'); farfront(s, 40, 395, 30, 12, 24, 'modern', 0, PI, sides='sw'); farfront(s, -30, 405, 30, 12, 18, 'stone', 0, PI, sides='s')
    with s.at(-60, 0, 385): tower(s, 7, 28, ('sandstone', '#8a8070'), 26, 2, False)
    farfront(s, 32, -50, 30, 30, 22, 'stone', 0, 0, .9); farfront(s, -40, -50, 30, 20, 12, 'modern', 0, 0, .9)

    # posters pasted up outdoors weather quickly
    for k in ('posters', 'paintings'):
        s.g[k] = [(v, n, uv, c * np.where(v[:, 2:3] < -14, .55, .8), t) for v, n, uv, c, t in s.g.get(k, [])]

    # ---- routes and anchors
    bend = [[5, -8], [4.0, -20], [1.9, -32], [CX, -44]]
    s.paths['run'] = [[5, 120], *bend, [CX, -96], [0, -110]]
    s.paths['street'] = [[5, 120], [5, -8]]
    s.paths['long'] = [[5, 320], [5, -8]]
    s.paths['arches'] = [[5, 30], *bend, [CX, -96], [0, -108]]
    s.paths['road'] = [[-2.6, 360], [-2.6, -14]]
    A(s, 'doorway', 9.9, 60, ry=W_)
    A(s, 'window', 8.2, 129, ry=E); A(s, 'south', 5, 320, ry=N); A(s, 'south2', 6.5, 317, ry=N)
    A(s, 'busker', 9.3, 200, ry=W_); A(s, 'steps', 5, -6, ry=N); A(s, 'arch', CX, -60, ry=N); A(s, 'tunnel', CX, -80, ry=N)
    A(s, 'stall1', 8.3, 112, ry=E); A(s, 'stall2', 8.3, 150, ry=E); A(s, 'kiosk', -11.8, 96, ry=W_)
    A(s, 'castle', -165, 110, y=62)
    s.meta['neglect'] = .4
    return planned(s)
