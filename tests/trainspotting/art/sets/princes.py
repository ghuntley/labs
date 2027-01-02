"""Princes Street on a Saturday, running north (-Z) past the shops and down under the arches of Calton Road."""
from _north import *

F = 10.2      # building line
K = .6        # kerb on the shop side
K2 = -12.4    # kerb on the garden side
RAIL = -15.5
SOUTH = 330   # where the built street begins
NORTH = -14   # where Princes Street ends
CX, CW = 1.0, 4.8  # centre and half width of Calton Road

SHOPS = [('#1e3a6a', 'CHEMIST', '#f0f0f0', 'goods'), ('#8a1c1c', 'RECORDS', '#f0d040', 'video'), ('#2a2a2e', 'MODES', '#e8c8d8', 'fashion'),
         ('#c8a020', 'ELECTRICAL', '#1a1a1a', 'tv'), ('#1e4a34', 'TARTAN', '#e8d8a0', 'fashion'), ('#e0dcd0', 'SHOES', '#a02020', 'fashion'),
         ('#6a2a5a', 'CARDS', '#f0e0c0', 'goods'), ('#2a6a8a', 'TRAVEL', '#f0f0f0', 'goods'), ('#3a2a20', 'BOOKS', '#e8c880', 'goods'),
         ('#b85a1a', 'BURGERS', '#f8e8c0', 'cafe'), ('#1a1a1a', 'HI-FI', '#e04040', 'tv'), ('#4a6a2a', 'SPORT', '#f0f0e0', 'fashion')]


def front(s, z0):
    """Frame on the building line running from z0 toward +Z, facing the street."""
    return s.at(F, .12, z0, ry=W_)


def shops(k, n=None, h=3.8, **kw):
    def g(m, L):
        c = n or max(1, round(L / 9)); w = (L - .4) / c
        for i in range(c):
            bg, t, fg, kind = SHOPS[(k + i * 5) % len(SHOPS)]
            shopfront(m, .2 + i * w, .2 + (i + 1) * w - .1, bg, t, fg, kind, h, awning=bg if (k + i) % 4 == 1 else None, **kw)
            if (k + i) % 3 == 0: hanging(m, .4 + i * w, h + 1.3, t[:6], bg, fg)
            if kind == 'fashion' and (k + i) % 2: art(m, 'sale', .2 + i * w + w * .6, 1.6, .8, z=.06, tape=False)
    return g


def canopy(s, L, y=4.0, d=2.2, c='#d8d4c8'):
    s.m('concrete', c); s.box(0, y, 0, L, y + .35, d, skip='b', bev=-1)
    s.m('lamp', '#fff0d0')
    for x in np.arange(1.5, L - 1, 3): s.quad((x - .4, y - .01, .8), (x + .4, y - .01, .8), (x + .4, y - .01, 1.4), (x - .4, y - .01, 1.4), sub=0)


def grand(s, L, floors=5, mat=('sandstone', None), g=None, k=0, top='balustrade', holes=()):
    """A Victorian commercial block with pilasters and a dressed roofline."""
    gh, fh = 4.6, 3.8
    H = tenement(s, L, floors, 14, mat, g or shops(k, h=4.0), .25, fh, gh, ('stone', '#b0a490'), bay=3.2, holes=holes)
    s.m('stone', '#b0a490')
    nb = max(1, round(L / 3.2))
    for i in range(0, nb + 1, 2): bx(s, L * i / nb - .25, gh, 0, L * i / nb + .25, H - .3, .22, 'bd')
    bx(s, -.1, H - .5, 0, L + .1, H - .2, .55)
    if top == 'balustrade':
        bx(s, 0, H + .9, -.3, L, H + 1.05, .1, '')
        for x in np.arange(.2, L, .45): bx(s, x, H + .2, -.2, x + .16, H + .9, 0, 'btd')
    elif top == 'pediment':
        s.m(*mat); s.extrude([(L * .3, H), (L * .7, H), (L / 2, H + 3)], -.6, .2)
    elif top == 'dome':
        s.m(*mat); s.cyl(L / 2, H, -3, 3.2, 3, 12); s.m('metal', '#5a8a78'); s.lathe([(3.4, H + 3), (3.2, H + 4.5), (2.2, H + 6), (.6, H + 6.8), (0, H + 8.5)], 12, L / 2, 0, -3)
    elif top == 'turret':
        for x in (1.5, L - 1.5):
            s.m(*mat); s.cyl(x, gh + 2, -.5, 1.8, H - gh, 10); s.m('slate'); s.cyl(x, H + 2, -.5, 2.0, 5, 10, 0)
    # pediments over first floor windows
    s.m('stone', '#b0a490')
    for i in range(nb):
        x = L * (i + .5) / nb; s.extrude([(x - .85, gh + 3.0), (x + .85, gh + 3.0), (x, gh + 3.5)], 0, .18)


def store(s, L, door_x):
    """The department store the lads come out of: a deep display window with a plastic family at a picnic."""
    def g(m, L):
        c = '#16382c'
        m.m('paint', c); bx(m, 0, 3.3, 0, L, 4.5, .3); m.m('gold', '#b09050'); bx(m, 0, 3.25, 0, L, 3.32, .34); bx(m, 0, 4.45, 0, L, 4.52, .34)
        sign(m, 'MACALLAN & ROSS', door_x, 3.9, .32, 0, 8, 1.0, c, '#e8c878')
        for x in np.arange(0, L + .1, L / 6):
            if abs(x - door_x) > 1.6: m.m('paint', c); bx(m, x - .25, 0, 0, x + .25, 3.3, .25, 'bd')
        # entrance
        recess(m, door_x, 3.0, 1.6, 3.3, ('stone', '#c8c0b0'), '#2a1a10')
        m.m('gold', '#b09050')
        for k in (-1, 1): bx(m, door_x + k * 1.5 - .08, 0, -.05, door_x + k * 1.5 + .08, 3.3, .3)
        # picnic window, built out in a shallow bay
        a, b = door_x + 2.0, door_x + 8.0
        m.m('matte', '#7aa0c8'); flat(m, a, .5, b, 3.3, .03); m.m('matte', '#5a8a4a'); m.face([(a, .5, .04), (b, .5, .04), (b, 1.3, .04), ((a + b) / 2, 1.7, .04), (a, 1.2, .04)], (0, 0, 1))
        m.m('matte', '#f0d060'); disc(m, b - 1, 2.7, .05, .35)
        m.m('paint', c); bx(m, a, 0, 0, b, .5, 1.0, 'bd'); bx(m, a, 3.2, 0, b, 3.3, 1.0, 'b')
        for x in (a, b): bx(m, x - .06, .5, 0, x + .06, 3.3, 1.0)
        for i in range(8):
            for j in range(2): m.m('matte', '#c02020' if (i + j) % 2 else '#f0f0e8'); ground(m, a + 1 + i * .5, .1 + j * .4, a + 1.5 + i * .5, .5 + j * .4, .51)
        with m.at(a + 1.6, .5, .45, ry=.5): mannequin(m, '#c8a040', '#3a4a6a', True)
        with m.at(a + 4.4, .5, .45, ry=-.5): mannequin(m, '#c85a7a', '#e8e0d0', True)
        with m.at(a + 3.3, .5, .3, sc=.7): mannequin(m, '#3a7ac8', '#c8b080', True)
        m.m('wood', '#a07a40'); rc(m, a + 2.6, .5, .6, .5, .3, .35, .03); m.tube([(a + 2.4, .8, .6), (a + 2.6, 1.05, .6), (a + 2.8, .8, .6)], .015, 4)
        m.m('matte', '#f0ece0'); flat(m, a + 4.9, 2.2, a + 5.9, 2.9, .1); m.m('matte', '#a02020'); letters(m, 'SUMMER', a + 5.4, 2.6, .15, .11); letters(m, 'SALE', a + 5.4, 2.35, .15, .11)
        m.m('clear'); m.quad((a, .5, .98), (b, .5, .98), (b, 3.2, .98), (a, 3.2, .98), sub=0)
        m.solid(a, 0, b, 1.0, 1.2); m.light((a + b) / 2, 2.8, 1.6, '#ffe0b0', 1.2, 8)
        for p, q in ((.3, door_x - 1.7), (b + .3, L - .3)):
            if q - p > 2:
                m.m('paint', c); bx(m, p, 0, 0, q, .5, .12, 'bd'); m.m('matte', '#cfc4b0'); flat(m, p, .5, q, 3.3, .03)
                m.m('paint', c); bx(m, p, 0, 0, q, .5, .7, 'bd'); bx(m, p, 3.2, 0, q, 3.3, .7, 'b')
                for x in (p, q): bx(m, x - .06, .5, 0, x + .06, 3.3, .7)
                for i in range(int((q - p) / 1.6)):
                    with m.at(p + .9 + i * 1.6, .5, .35, ry=m.rng.uniform(-.5, .5)): mannequin(m, m.rng.choice(['#8a2a2a', '#2a3a5a', '#c8a060', '#3a5a4a']), '#2a2a30')
                m.m('clear'); m.quad((p, .5, .68), (q, .5, .68), (q, 3.2, .68), (p, 3.2, .68), sub=0); m.solid(p, 0, q, .7, 1.2)
    grand(s, L, 5, ('sandstone', (1.05, 1, .95)), g, top='dome', holes=[(door_x, 3.0, 3.3)])


def hotel(s, L):
    """A railway hotel with a clock tower, after the Balmoral."""
    mat = ('sandstone', '#a89c88')
    def g(m, L):
        for i in range(int(L / 5)):
            x = 2.5 + i * 5; m.m('lamp', '#e0a060'); m.face([(x + px, .8 + py, .03) for px, py in roundarch(2.6, 3.6, 8)], (0, 0, 1))
            m.m('paint', '#2a2a2a'); bx(m, x - .05, .8, 0, x + .05, 4.3, .08); bx(m, x - 1.3, 3.0, 0, x + 1.3, 3.1, .08)
            m.m('stone', '#a89c88'); bx(m, x + 2.2, 0, 0, x + 2.8, 5, .4, 'bd')
        m.m('metal', '#2a3a34'); m.box(L / 2 - 4, 4.2, 0, L / 2 + 4, 4.5, 3, bev=-1)
        for x in (L / 2 - 3.8, L / 2 + 3.8): m.cyl(x, 0, 2.8, .08, 4.2, 6); m.post(x, 2.8, .12)
    H = tenement(s, L, 6, 16, mat, g, .3, 3.6, 5.2, ('stone', '#a89c88'), bay=3.0)
    s.m('slate'); s.extrude_x([(0, H), (-16, H), (-13, H + 4), (-3, H + 4)], 0, L)
    with s.at(L - 5, 0, -4):
        s.m(*mat); s.cbox(0, H - 2, 0, 9, 22, 9, bev=-1); s.cbox(0, H + 20, 0, 7, 6, 7, bev=-1)
        s.m('slate'); s.cyl(0, H + 26, 0, 4.6, 9, 4, .6); s.m('metal', '#5a8a78'); s.cyl(0, H + 35, 0, .8, 3, 8, 0)
        for k in range(4):
            with s.at(ry=k * PI / 2):
                s.m('lamp', '#f0e8d0'); disc(s, 0, H + 14, 4.55, 2.2, 20); s.m('matte', '#111111'); flat(s, -.1, H + 14, .1, H + 15.8, 4.6); flat(s, 0, H + 13.9, 1.3, H + 14.1, 4.6)
                s.m('window', '#1c2228')
                for x in (-2, 2): flat(s, x - .7, H + 3, x + .7, H + 9, 4.55)
        for sx in (-1, 1):
            for sz in (-1, 1): s.m(*mat); s.cyl(sx * 4.3, H + 16, sz * 4.3, .9, 6, 8); s.m('slate'); s.cyl(sx * 4.3, H + 22, sz * 4.3, 1.1, 3.5, 8, 0)


def gallery(s, x, z):
    """A Greek temple gallery on the Mound."""
    with s.at(x, s.h(x, z), z, ry=E):
        mat = ('sandstone', '#b0a080')
        s.m(*mat); s.box(-22, -6, -30, 22, 1.5, 2, bev=-1); s.box(-20, 1.5, -28, 20, 11, -4, bev=-1)
        for i in range(12): pillar(s, -19 + i * 38 / 11, 0, 9.5, .55, mat, 1.5)
        s.m(*mat); s.box(-21, 11, -29, 21, 13, 1.2, bev=-1); s.extrude([(-8, 13), (8, 13), (0, 16.5)], -10, 1.2)


def footbridge(s, z, x0, x1, y=5.5):
    s.m('concrete', '#b8b4aa'); s.box(x0, y, z - 1.8, x1, y + .8, z + 1.8, bev=-1); s.box(x0, y + 3.0, z - 2, x1, y + 3.6, z + 2, bev=-1)
    s.m('window', '#3a444c'); s.box(x0, y + .8, z - 1.7, x1, y + 3.0, z + 1.7, skip='td', bev=-1)
    s.m('concrete', '#b8b4aa')
    for x in np.arange(x0, x1, 3.5): s.box(x, y + .8, z - 1.8, x + .3, y + 3.0, z + 1.8, skip='td', bev=-1)
    for x in np.arange(x0, x1, 1.2): s.box(x, y + 1.9, z - 1.75, x + 1.2, y + 1.97, z + 1.75, skip='lr', bev=-1)


def retaining(s, x, z0, z1, H, sg, mat=('tenement', (.8, .78, .75))):
    """A high wall along Z facing sg."""
    L = abs(z1 - z0)
    with s.at(x, 0, z1 if sg > 0 else z0, ry=E if sg > 0 else W_):
        s.m(*mat); s.quad((0, -.5, 0), (L, -.5, 0), (L, H, 0), (0, H, 0), sub=4)
        s.m('stone', '#6e685e'); bx(s, 0, H - .3, -.6, L, H + .1, .25, '')
        for i in range(int(L / 6) + 1):
            u = min(L - .5, i * 6 + .5); s.m(*mat); bx(s, u - .5, -.5, 0, u + .5, H - .3, .5, 'bd')
            if i < int(L / 6):
                s.m('sootstone', (.7, .7, .7)); s.face([(u + 3 + px, py, .03) for px, py in roundarch(3.6, 6, 8)], (0, 0, 1))
                r = s.rng.random()
                if r < .3: stain(s, s.rng.choice(['tag', 'tag2', 'graffiti2']), u + 3, 1.6, 2.2, None, .6, .04)
                elif r < .55: stain(s, s.rng.choice(['flypost', 'torn']), u + 3, 1.7, 1.4, 1.4, .8, .04)
        s.solid(0, -3, L, .3, 8)


def build():
    s = land('princes', 640, (-15, -140, 20, SOUTH), ('asphalt', 'grass', 'setts', 'path'), 1816, 129, 'summer', grass=0, hills=25)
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
    r = s.rng

    # ---- ground
    kerb(s, K, NORTH, F + 2, SOUTH + 40)
    kerb(s, RAIL - .5, NORTH, K2, SOUTH + 40)
    s.m('stone', '#8a8884'); s.box(K - .01, -.1, NORTH, K + .25, .125, SOUTH + 40, skip='d', bev=-1); s.box(K2 - .25, -.1, NORTH, K2 + .01, .125, SOUTH + 40, skip='d', bev=-1)
    dashes(s, -5.9, NORTH, SOUTH + 40)
    dashes(s, -2.9, NORTH, SOUTH + 40, '#c8c8c0', 2, 4); dashes(s, -8.9, NORTH, SOUTH + 40, '#c8c8c0', 2, 4)
    for o in (.25, .45): marking(s, K - o - .05, 20, K - o + .05, 100, '#c8a020')
    for zc in (40, 160, 250):  # crossings
        for x in np.arange(K2 + .5, K - .5, 1.1): marking(s, x, zc - 1.5, x + .55, zc + 1.5)
        trafficlight(s, K + .4, zc + 2.2, 0, .12); trafficlight(s, K2 - .4, zc - 2.2, PI, .12)

    # ---- the shop side, from north to south
    z = NORTH
    def put(L, fn, *a, **k):
        nonlocal z
        with front(s, z): fn(s, L, *a, **k)
        z += L
    put(30, hotel)
    with front(s, NORTH):
        for i, c in enumerate(('#1e3a8a', '#a01c1c', '#1e5a3a', '#c8a020')):
            x = 12 + i * 4; s.m('metal', '#cccccc'); s.rod((x, 5.6, 0), (x, 8, 2.2), .04, 5)
            s.m('cloth', c); q = [(x, 8, 2.2), (x, 7.1, 1.4), (x + .1, 6.2, 1.9), (x + .1, 7.0, 2.7)]; s.face(q, (1, 0, 0)); s.face(q, (-1, 0, 0))
        s.m('matte', '#6a1414'); ground(s, 13.5, 0, 16.5, 3, .01)
        for x in (12.8, 17.2): s.prop('rosepot', x, 0, .8, 0, 1.5)
    def mod(L, k, c='#b8b0a0', band='#d8d0c0', fl=5):
        def g(m, L): shops(k, h=4.0)(m, L); canopy(m, L, 4.15, 1.8, band)
        put(L, lambda s, L: modern(s, L, fl, 14, c, band, 4.6, 3.4, g))
    mod(28, 0)                                   # 16..44
    put(10, grand, 4, ('sootstone', None), None, 3, 'pediment')   # 44..54
    def hide(s, L):                              # 54..66, doorway at z=60
        def g(m, L):
            recess(m, 6, 2.6, 1.6, 3.2, ('sootstone', None), '#3a1414')
            m.m('stone', '#8a8070')
            for k in (-1, 1): bx(m, 6 + k * 1.55 - .25, 0, 0, 6 + k * 1.55 + .25, 3.4, .35, 'bd')
            bx(m, 4.1, 3.2, 0, 7.9, 3.5, .45); m.extrude([(4.1, 3.5), (7.9, 3.5), (6, 4.3)], 0, .4)
            shopfront(m, .2, 4.1, '#4a1a1a', 'TOBACCO', '#e8d8a0', 'goods', 3.6); shopfront(m, 7.9, 11.8, '#1e2a4a', 'BANK', '#e8e8e8', 'dark', 3.6)
        with s.at(0, 0, 1.0):  # this front stands proud, so the doorway is deep where it was planned
            tenement(s, L, 5, 14, ('sootstone', None), g, .25, 3.5, 4.4, ('stone', '#8a8070'), holes=[(6, 2.6, 3.2)])
    put(12, hide)
    put(22, grand, 5, ('sandstone', None), None, 6, 'turret')      # 66..88
    def scaff(s, L):
        tenement(s, L, 5, 14, ('sandstone', None), shops(2, h=3.4), .2, 3.4, 4.2)
        scaffold(s, L, 19, 1.2)
    put(20, scaff)                               # 88..108
    put(32, store, 16)                           # 108..140, door at 124
    mod(26, 7, '#a8a8a4', '#c8c4b8', 6)
    put(24, grand, 5, ('sandstone', '#9a8c78'), None, 9, 'balustrade')
    mod(24, 4, '#c0b8a8', '#e0dcd0', 4)
    put(26, grand, 5, ('sootstone', (1.3, 1.3, 1.3)), None, 5, 'pediment')
    mod(30, 10, '#b0a898', '#d0ccc0', 5)
    put(28, lambda s, L: tenement(s, L, 5, 14, ('sandstone', None), shops(8), .25, 3.6, 4.4))
    mod(30, 3, '#a0a4a8', '#c4c8cc', 6)
    put(40, lambda s, L: tenement(s, L, 5, 14, ('sandstone', None), shops(1), .25, 3.6, 4.4, cheap=True))

    # ---- street furniture along the kerb, clear of the running line
    for i, zz in enumerate(range(0, SOUTH, 26)):
        if any(abs(zz + 8 - c) < 6 for c in (40, 160, 250)): zz += 8
        lamppost(s, K + .45, zz + 8, W_, 8, True, y=.12)
        lamppost(s, K2 - .45, zz + 20, E, 8, i % 2 == 0, y=.12)
        s.prop('bin', K + .5, .12, zz + 14, 0)
    for zz, ad in ((78, 'whisky'), (176, 'railway'), (270, 'castle')):
        with s.at(K + 1.0, .12, zz, ry=W_): shelter(s, 4, ad)
        s.cols.pop(); s.cols.pop(); s.solid(K + 1.4, zz - 2, K + 1.7, zz + 2, 1.2)
        with s.at(K + .4, .12, zz - 4, ry=W_): busstop(s)
    s.prop('phonebox', K + .7, .12, 30, W_); s.prop('phonebox', K + .7, .12, 31.1, W_); s.prop('postbox', K + .6, .12, 100)
    with s.at(K2 - 1.6, .12, 96, ry=E): kiosk(s)
    with s.at(K2 - 1.6, .12, 10, ry=E): kiosk(s, '#6a1a1a')
    for zz in (20, 50, 70, 120, 140, 190, 230, 290): s.prop('parkbench', RAIL + .8, .12, zz, E)
    for zz in (36, 112, 150): s.prop('flowerstall', 9.9, .12, zz, W_)
    # parked and waiting traffic on the far side
    s.prop('n_bus', -10.8, 0, 60, 0); s.prop('n_bus', -10.8, 0, 185, 0); s.prop('n_bus', -10.8, 0, -2, 0); s.prop('n_bus', -10.8, 0, 290, 0)
    for i, zz in enumerate((100, 106, 112)): s.prop('n_cab_s', -11.2, 0, zz, 0)
    for zz, c in ((24, 'n_hatch2_s'), (135, 'n_saloon_s'), (205, 'n_estate_s'), (84, 'van_s'), (235, 'n_hatch_s'), (320, 'car2_s')): s.prop(c, -11.2, 0, zz, 0)

    # ---- the gardens
    s.m('stone', '#8a8478'); s.box(RAIL - .5, -3, NORTH, RAIL, .5, SOUTH + 40, skip='d', bev=-1)
    railing(s, [(RAIL - .25, NORTH), (RAIL - .25, SOUTH + 40)], .5, 1.3, .3)
    s.solid(RAIL - 2, NORTH, RAIL, SOUTH + 40, 1.2)
    with s.at(-36, s.h(-36, 62), 62): monument(s, .85)
    gallery(s, -62, 20)
    woods(s, ['sycamore', 'beech', 'chestnut', 'ash', 'oak'], 95, (-120, 0, -22, 390), lambda x, z: math.hypot(x + 36, z - 62) > 16 and abs(z - 20) > 26 and not (70 < z < 160), 9, (.8, 1.2))
    for i in range(40): s.tree('flowers', -20 - r.uniform(0, 6), r.uniform(5, 340), 1.6)
    # the castle on its rock, and the Old Town trailing off it
    with s.at(-165, 0, 110, ry=E + .2):
        crag(s, 82, 46, 48, 4, y0=-12); castle(s, 1.3, 46)
    for i in range(16):
        zz = 0 - i * 9 + 20; x = -170 + r.uniform(-10, 10) - i * 2
        farblock(s, x, zz - 40, 14, 12, r.uniform(14, 24), r.choice(['#6e665c', '#7a7064', '#5e5850']), 18 - i * .8, .2, E, 'sootstone', '#4a4c52')
    with s.at(-190, 20, -60): tower(s, 8, 30, ('sootstone', None), 30, 2, False)
    with s.at(-185, 18, -120): tower(s, 7, 26, ('sandstone', '#7a7064'), 0, 2, True)
    for i in range(60): s.tree('far', -130 - r.uniform(0, 40), r.uniform(-60, 280), r.uniform(1.2, 2), solid=False)

    # ---- down into Calton Road
    x0, x1 = CX - CW, CX + CW
    # the road narrows between walls
    s.m('tenement', (.8, .78, .75))
    def diag(a, b, H):
        L = math.hypot(b[0] - a[0], b[1] - a[1]); ang = math.atan2(-(b[1] - a[1]), b[0] - a[0])
        with s.at(a[0], 0, a[1], ry=ang):
            s.m('tenement', (.8, .78, .75)); s.box(0, -.5, -2, L, H, 0, skip='d'); s.m('stone', '#6e685e'); s.box(0, H - .3, -2, L, H + .1, .25, bev=-1)
            s.solid(0, -2, L, 0, 8)
    diag((x1, -36), (F, NORTH), 7); diag((RAIL, NORTH), (x0, -36), 7)
    s.m('slab', .8); s.face([(K, .12, NORTH), (F, .12, NORTH), (x1, .12, -36), (x1 - 2.2, .12, -36)], (0, 1, 0))
    # steps down to the station, glimpsed on the west
    with s.at(-11, 0, -20, ry=E + .55):
        s.m('stone', '#8a8478'); s.box(-3, 0, -1, 3, 4.5, .6, skip='d'); s.m('matte', '#0c0c0c'); s.face([(px, py, .62) for px, py in roundarch(4, 3.6, 8)], (0, 0, 1))
        sign(s, 'WAVERLEY STATION', 0, 4.05, .64, 0, 4.4, .6, '#1a2a5a', '#f0f0f0')
    with s.at(x1 - .02, 0, -40, ry=W_): sign(s, 'CALTON ROAD', 0, 3.2, .55, 0, 2.4, .45, '#e8e4d8', '#111111')
    retaining(s, x1, -62, -36, 9, -1); retaining(s, x0, -62, -36, 9, 1)
    footbridge(s, -48, x0 - 6, x1 + 6)
    trafficlight(s, x1 - .6, -44, 0, .12, True)
    with s.at(CX, 0, -76): archway(s, CW * 2, 28, 13, 4.4, 80, ('sootstone', None), 3.6, .3)
    for zz in (-68, -76, -84):
        s.m('lamp', '#ffb060'); s.cbox(CX, 7.8, zz, .5, .2, 1.2, bev=-1); s.light(CX, 6, zz, '#ffb060', 1.6, 14)
        s.effect('glow', CX, 7.6, zz, s=3, i=.5, c='#ffb060', night=1)
    for sx in (-1, 1):
        with s.at(CX + sx * CW, 0, -76, ry=-sx * PI / 2):
            for i, u in enumerate((-9, 6)): stain(s, ('tag', 'tag2', 'torn', 'graffiti')[(i + sx + 1) % 4], u, 1.6, 2, None, .5, .02)
            stain(s, 'grime', 0, .7, 8, 1.2, .8, .02)
    # buildings riding on the bridge
    with s.at(x1 + 4, 13, -88, ry=W_): tenement(s, 24, 3, 12, ('sandstone', None), None, .25, cheap=True)
    with s.at(x0 - 4, 13, -64, ry=E): tenement(s, 24, 3, 12, ('sootstone', None), None, .25, cheap=True)
    s.cols = [c for c in s.cols if not (-90 < c[2] < -62 and c[6] == 12)]
    retaining(s, x1, -103, -90, 10, -1); retaining(s, x0, -103, -90, 10, 1)
    kerb(s, x1 - 1.8, -104, x1, -36); kerb(s, x0, -104, x0 + 1.8, -36)
    u_, v_ = np.meshgrid([x0, x1], np.linspace(-90, -62, 9)); s.m('asphalt', .8)
    s.sheet(np.stack([u_, np.full_like(u_, .006), v_], -1), (0, 1, 0), c=np.broadcast_to((.8 - .45 * sstep(0, 8, 14 - abs(v_ + 76)))[..., None], (*u_.shape, 3)))
    s.m('slab', .8); s.face([(K2, .12, NORTH), (RAIL, .12, NORTH), (x0, .12, -36), (x0 + 1.8, .12, -36)], (0, 1, 0))
    s.floor(4.5, -24, F, NORTH, .12)
    for o in (.2, .38): marking(s, x1 - 1.8 - o - .05, -103, x1 - 1.8 - o + .05, -36, '#c8a020'); marking(s, x0 + 1.8 + o - .05, -103, x0 + 1.8 + o + .05, -36, '#c8a020')
    dashes(s, CX, -102, -38, on=2, off=4)

    # ---- the junction where the car comes from
    for x in np.arange(x0 + 2, x1 - 2, 1.0): marking(s, x, -105.2, x + .6, -105); marking(s, x + .3, -104.8, x + .9, -104.6)
    for sx in (-1, 1):
        a, b = sorted((CX + sx * CW, CX + sx * 90))
        kerb(s, a, -106, b, -103); kerb(s, a, -117, b, -114)
        s.m('tenement', (.8, .78, .75)); s.box(a, -.5, -103, b, 10, -100, skip='d'); s.solid(a, -103, b, -100, 8)
    for x in np.arange(-80, 80, 8): marking(s, x, -110.06, x + 3, -109.94)
    # beyond: the road runs on between low blocks toward a great slab of offices
    retaining(s, x1, -150, -129, 5, -1, ('sootstone', None)); retaining(s, x0, -150, -129, 5, 1, ('sootstone', None))
    kerb(s, x1 - 1.8, -150, x1, -117); kerb(s, x0, -150, x0 + 1.8, -117)
    with s.at(x1 + .5, 0, -117): tenement(s, 40, 4, 12, ('sootstone', None), None, .25)
    with s.at(x0 - 40.5, 0, -117): tenement(s, 40, 4, 12, ('sandstone', (.8, .8, .8)), None, .25)
    with s.at(-60, 0, -175): modern(s, 120, 9, 16, '#a8a8a4', '#c8c8c4', 5, 3.4, None, .3)
    with s.at(-20, 0, -160):
        s.m('concrete', '#9a9890'); s.box(0, 0, -10, 44, 8, 0, skip='d', bev=-1)
        for i in range(4): s.extrude([(i * 11, 8), (i * 11 + 11, 8), (i * 11 + 5.5, 11)], -10, 0)
        for i in range(10): owin(s, 2.5 + i * 4.3, 2, 2.6, 3.5, .3, cheap=True)
    farblock(s, 95, -110, 14, 30, 20, '#6e665c', 0, .2, 0, 'tenement'); farblock(s, -95, -110, 14, 30, 20, '#6e665c', 0, .2, 0, 'tenement')
    for sx in (-1, 1):
        with s.at(CX + (20 if sx > 0 else -40), 10, -99.5): tenement(s, 20, 2, 9, ('tenement', None), None, .2, cheap=True)
    s.cols = [c for c in s.cols if not (-100 < c[2] < -88 and abs(c[1] - CX) > 15 and c[6] == 12)]
    s.prop('n_hatch2_s', -24, 0, -112.5, E); s.prop('n_estate_s', 40, 0, -107.5, W_)
    lamppost(s, x1 + 1, -105, PI, 7, True, y=.12); lamppost(s, x0 - 1, -115, 0, 7, True, y=.12)
    trafficlight(s, x1 + .6, -105, E, .12)

    # ---- closing the south end and filling in behind the shops
    for i in range(14): farblock(s, 40 + r.uniform(0, 30), -10 + i * 28, 20, 20, r.uniform(16, 26), '#7a7268', 0, .15, 0, 'concrete')
    with s.at(-10, 0, 400, ry=PI): tenement(s, 30, 5, 12, ('sandstone', None), None, .25, cheap=True)
    with s.at(30, 0, 400, ry=PI): tenement(s, 30, 5, 12, ('sootstone', None), None, .25, cheap=True)
    with s.at(-60, 0, 385): tower(s, 7, 28, ('sandstone', '#8a8070'), 26, 2, False)
    farblock(s, 30, -60, 30, 40, 22, '#8a847a', 0, .2); farblock(s, -40, -55, 30, 20, 8, '#6a6a68', 0, .1)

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
