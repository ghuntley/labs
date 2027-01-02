"""The grounds on Druidia: a spired white temple, fountains, the launch ramp and the castle on its crag."""
from regal import *

WHITE = M_('paint', '#ece6da', .6, wear=.1, grime=.25, tile=4)
CREAM = stone('#e0d4bc', tile=4, grime=.25)
PAVE = M_('marble', '#cfc6b6', .45, tile=4, grime=.2)
PAVE2 = stone('#b8ae9c', 'cobble', tile=3, grime=.25)
SLATE = M_('roof', '#4a6a9a', .5, .1, tile=5, grime=.2, wear=0)
SLATE2 = M_('roof', '#3c5a8a', .5, .1, tile=8, grime=.2, wear=0)
CASTLE = stone('#e6dccb', tile=8, grime=.2)
WIN = glass('#1c2430', rough=.1)
HEDGE = leaf('#3f6a2c', tile=1.5)


def spire(m, p, r, h, mt=SLATE, n=8, finial=True):
    x, y, z = p
    m.lathe(mt, [(r * 1.15, 0), (r * .95, h * .08), (r * .5, h * .45), (r * .15, h * .85), (0, h)], n, p, sharp=20 if n <= 8 else 60)
    if finial:
        m.rod(GILT, (x, y + h * .95, z), (x, y + h * 1.12, z), max(.05, r * .04), n=5); m.ball(GILT, (x, y + h * 1.02, z), max(.12, r * .12), n=8)


def tower(m, p, r, h, roof=None, mt=CASTLE, rf=SLATE2, wins=3, n=16):
    x, y, z = p; roof = roof or r * 3
    m.cyl(mt, p, r, h, n, r2=r * .95, caps=False)
    m.lathe(mt.k(.92), [(r * .95, h - r * .5), (r * 1.15, h - r * .2), (r * 1.15, h), (0, h)], n, p)
    m.lathe(mt.k(.9), [(r * 1.02, h * .5), (r * 1.05, h * .5 + r * .1), (r, h * .5 + r * .2)], n, p)
    spire(m, (x, y + h, z), r * 1.1, roof, rf, n)
    for i in range(wins):
        for k in range(4):
            a = k * TAU / 4 + i * .7 + .4; d = np.array([math.cos(a), 0, math.sin(a)])
            c = np.array([x, y + h * (.35 + .55 * (i + .5) / wins), z]) + d * r * .985
            m.rect(WIN, c, r * .28, r * .6, d)


def hall(m, x0, z0, x1, z1, y, h, roof=8, mt=CASTLE, rf=SLATE2, rows=2):
    """A gabled block with rows of windows."""
    w, d = x1 - x0, z1 - z0; cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
    m.bx(mt, x0, y - 10, z0, x1, y + h, z1)
    m.bx(mt.k(.9), x0 - .4, y + h - .8, z0 - .4, x1 + .4, y + h, z1 + .4)
    along_x = w >= d
    with m.place((cx, y + h, cz), 0 if along_x else 90):
        L_, D_ = (w, d) if along_x else (d, w)
        m.profile(rf, [(-D_ / 2 - .8, -.3), (D_ / 2 + .8, -.3), (0, roof)], -L_ / 2 - .6, L_ / 2 + .6)
        m.box(GILT, (0, roof, 0), (L_ + 1.2, .3, .3))
        for s in (-1, 1): spire(m, (s * L_ / 2, roof - .5, 0), .5, 3, GILT, 6, False)
    for (a, b) in (((x0, z0), (x1, z0)), ((x1, z0), (x1, z1)), ((x1, z1), (x0, z1)), ((x0, z1), (x0, z0))):
        a, b = np.array(a, float), np.array(b, float); L_ = np.linalg.norm(b - a); dd = (b - a) / L_; nn = (dd[1], 0, -dd[0])
        k = max(1, int(L_ / 5))
        for i in range(k):
            for j in range(rows):
                c = a + dd * (i + .5) * L_ / k; yy = y + h * (j + .55) / rows
                m.rect(WIN, (c[0] + nn[0] * .05, yy, c[1] + nn[2] * .05), 1.6, min(4, h / rows * .6), nn)
                if m.hi: m.rect(mt.k(.8), (c[0] + nn[0] * .03, yy, c[1] + nn[2] * .03), 2.3, min(4, h / rows * .6) + .7, nn)


def pennant(m, p, c='#b01c2c', s=1.):
    x, y, z = p
    m.rod(GILT, p, (x, y + 4 * s, z), .08 * s, n=4)
    f = lambda u, v: (x + u * 4 * s, y + (4 - .6 - (v - .5) * 1.2 * (1 - u * .8)) * s, z + math.sin(u * 6) * .3 * s * u)
    m.add(g_grid(patch(f, 6, 1)).two(), soft('cloth', c, tile=2))


def castle(m, cx, cz, y):
    with m.part('castle', noshadow=1), m.place((cx, y, cz), 150, 1.25):
        # curtain wall and crag footing
        m.cyl(stone('#9a9488', tile=10), (0, -30, 0), 50, 31, 20, r2=45)
        pts = [(math.cos(a) * 42, math.sin(a) * 36) for a in np.linspace(0, TAU, 11)[:-1] + .3]
        for i in range(10):
            a, b = np.array(pts[i]), np.array(pts[(i + 1) % 10])
            m.beam(CASTLE.k(.95), (a[0], 5, a[1]), (b[0], 5, b[1]), 3, 12)
            if m.hi:
                for k in range(8): q = a + (b - a) * (k + .5) / 8; m.box(CASTLE, (q[0], 11.7, q[1]), (1.6, 1.4, 3.2), rot=(0, -deg(math.atan2(b[1] - a[1], b[0] - a[0])), 0))
            if i % 2 == 0: tower(m, (a[0], 0, a[1]), 4, 16, 11, wins=1, n=12)
        hall(m, -24, -14, 22, 6, 0, 22, 13, rows=3)
        hall(m, -10, 4, 14, 22, 0, 16, 10, rows=2)
        hall(m, 14, -26, 30, -8, 0, 28, 12, rows=3)
        hall(m, -30, 0, -16, 18, 0, 14, 9, rows=2)
        tower(m, (0, 0, -6), 8, 46, 26, wins=4, n=20); pennant(m, (0, 74, -6), s=2)
        tower(m, (-22, 0, -12), 5.5, 36, 18, wins=3); pennant(m, (-22, 56, -12), '#2a4a9a', 1.5)
        tower(m, (24, 0, -24), 6, 42, 20, wins=3); pennant(m, (24, 64, -24), '#d8a030', 1.5)
        tower(m, (16, 0, 8), 4.5, 32, 15, wins=2)
        tower(m, (-8, 0, 20), 3.5, 24, 12, wins=2); tower(m, (12, 0, 22), 3.5, 24, 12, wins=2)
        tower(m, (-30, 0, 16), 3.5, 22, 11, wins=1)
        for (x, z, yy) in ((-24, 6, 18), (22, -8, 24), (-6, 0, 40), (6, 0, 40), (6, -12, 40), (-6, -12, 40)):
            m.cyl(CASTLE, (x, yy - 3, z), .3, 3, 10, r2=2); tower(m, (x, yy, z), 2, 7, 8, wins=1, n=10)
        # gatehouse
        m.bx(CASTLE, -6, 0, 30, 6, 16, 38); m.add(g_poly([(a, b, 38.05) for a, b in m.arch(6, 9, 'round')], (0, 0, 1)), dark('#2a2018'))
        for s in (-1, 1): tower(m, (s * 7, 0, 36), 3.5, 20, 10, wins=1, n=12)


def temple(m, F):
    """The wedding temple. Its doors face -z at z=F."""
    with m.place((0, 0, F), 180):
        # local +z points out over the lawn
        W_, D_, H_ = 11., 34., 11.
        m.bx(CREAM, -W_ - .5, 0, -D_ - .5, W_ + .5, .8, .3)
        m.bx(WHITE, -W_, 0, -D_, W_, H_, 0)
        m.bx(CREAM, -W_ - .4, H_ - .2, -D_ - .4, W_ + .4, H_ + .5, .4)
        m.box(GILT, (0, H_ - .5, .05), (W_ * 2 + .1, .2, .15))
        # steep roof
        m.ext(SLATE, [(-W_ - .8, H_ + .4), (W_ + .8, H_ + .4), (0, H_ + 10)], D_ + 1, (0, 0, -D_ - .5), plane='xy')
        m.ext(WHITE, [(-W_, H_ + .5), (W_, H_ + .5), (0, H_ + 9.2)], .3, (0, 0, 0), plane='xy')
        for s in (-1, 1): m.beam(GILT, (s * (W_ + .6), H_ + .5, .4), (0, H_ + 10, .4), .35, .35, up=(0, 0, 1))
        # great spire over the crossing, kept below the flight path
        with m.at((0, H_ + 4, -14)):
            m.cyl(WHITE, (0, 0, 0), 4.2, 9, 8); m.cyl(GILT, (0, 9, 0), 4.5, .5, 8)
            for i in range(8):
                a = i * TAU / 8 + TAU / 16; d = (math.cos(a), 0, -math.sin(a))
                m.rect(WIN, (d[0] * 3.92, 6.8, d[2] * 3.92), 1.2, 3, d)
            spire(m, (0, 9.5, 0), 4.2, 13, SLATE, 8)
        # front: fins, portal, rose
        for i in range(-5, 6):
            x = i * 2.1
            if abs(x) < 4: continue
            top = H_ + 9 * (1 - abs(x) / W_)
            m.box(CREAM, (x, top / 2, .25), (.4, top, .5), .04)
            if i < 5 and abs(x + 1.05) > 4.5: archwin(m, (x + 1.05, 2.2, 0), 1.2, 6.5, 'point', litm('stained', '#c8c8c8', .35, tile=1.5), CREAM, .12, 1, 4, GILT)
        m.ext(CREAM, m.arch(8, 11, 'point', 12), .8, plane='xy', b=.05)
        m.ext(GILT, m.arch(6.6, 9.8, 'point', 12), .9, plane='xy')
        m.ext(WHITE, m.arch(6.2, 9.5, 'point', 12), .95, plane='xy')
        m.add(g_poly([(x, y, .97) for x, y in m.arch(4.4, 7, 'point', 12)], (0, 0, 1)), OAK2)
        for s in (-1, 1):
            for j in range(3): m.framebox(GILT, (s * 1.1, 1.0 + j * 1.5, .97), 1.5, 1.1, .06, .04)
            m.rod(GILT, (s * .2, 1.2, 1.1), (s * .2, 2.0, 1.1), .04)
        m.box(OAK2.k(.6), (0, 3.4, .99), (.06, 6.8, .03))
        m.cyl(GILT, (0, 8.1, .95), .8, .08, 32, axis='z'); m.label('sun', (0, 8.1, 1.04), 1.55, 1.55)
        with m.at((0, 14.2, .3)):
            m.add(g_disc(2.3, 32).xf(RX(90) @ T(0, .03, 0)), litm('stained', '#d0d0d0', .4, tile=2.5))
            m.torus(CREAM, (0, 0, .1), 2.4, .25, 32, 6, axis='z')
            for i in range(8): a = i * TAU / 8; m.beam(GILT, (0, 0, .08), (math.cos(a) * 2.3, math.sin(a) * 2.3, .08), .1, .1, up=(0, 0, 1))
        # flanking turrets and side aisles
        for s in (-1, 1):
            tower(m, (s * 5.6, 0, .6), 1.4, 13, 7, WHITE, SLATE, 2, 12)
            tower(m, (s * (W_ + .5), 0, -.5), 2.2, 16, 10, WHITE, SLATE, 2, 12)
            pennant(m, (s * (W_ + .5), 26.5, -.5), '#b01c2c' if s > 0 else '#2a4a9a', .8)
            m.bx(WHITE, s * W_, 0, -D_ + 3, s * (W_ + 9), 7, -5)
            m.ext(SLATE, [(s * W_, 7), (s * (W_ + 9.6), 7), (s * W_, 11)], D_ - 7.4, (0, 0, -D_ + 2.7), plane='xy')
            for k in range(5):
                z = -8 - k * 5.2
                archwin(m, (s * (W_ + 9), 1.5, z), 1.8, 4.2, 'point', WIN, CREAM, .15, 2, 3, CREAM, (s, 0, 0))
                m.box(CREAM, (s * (W_ + 9.3), 3.5, z + 2.6), (.8, 7, .7)); spire(m, (s * (W_ + 9.3), 7, z + 2.6), .45, 2.5, CREAM, 4, False)
            for k in range(2): archwin(m, (s * (W_ + 3.5 + k * 3.2), 1.5, -5), 1.6, 4.2, 'point', WIN, CREAM, .15, 2, 3, CREAM)
            # low wings reaching out
            tower(m, (s * (W_ + 9), 0, -5), 1.8, 10, 6, WHITE, SLATE, 1, 10)
        m.bx(PAVE, -7, 0, 0, 7, .04, 3)


def noticeboard(m):
    """The temple's notice board, facing +z."""
    FR = woodm('#7a4a2a', rough=.5)
    for s in (-1, 1): m.box(FR, (s * 1.5, 1.4, 0), (.16, 2.8, .16), .02); m.ball(GILT, (s * 1.5, 2.9, 0), .1, n=8)
    out = [(-1.5, .7), (1.5, .7), (1.5, 2.75), (.9, 2.75), (0, 3.35), (-.9, 2.75), (-1.5, 2.75)]
    m.ext(FR, out, .12, plane='xy', mid=True, b=.02)
    m.ext(paint('#3a4048', .6, wear=.1), [(-1.4, 2.2), (1.4, 2.2), (1.4, 2.68), (.87, 2.68), (0, 3.25), (-.87, 2.68), (-1.4, 2.68)], .02, (0, 0, .06), plane='xy')
    m.label('board', (0, 2.42, .085), 2.6, .42)
    with m.at((0, 2.9, .09), s=(1.8, 1, 1)): m.label('sun', (0, 0, 0), .5, .5)
    m.box(dark('#15171a'), (0, 1.48, .065), (2.8, 1.4, .02))
    m.screen('sign', (0, 1.48, .08), 2.76, 1.36)
    m.box(FR, (0, 2.2, .07), (3.0, .06, .06))


def ramp(m):
    """Launch cradle. The car sits at the origin facing +z."""
    BODY = paint('#d8d8d4', .4, wear=.4, grime=.4); DK = M_('tread', '#5a5e64', .45, .5, tile=1)
    m.box(BODY, (0, .03, 0), (4.6, .06, 9), .02)
    m.label('hazard', (0, .065, 4.3), 4.4, .25, (0, 1, 0), (0, 0, 1)); m.label('hazard', (0, .065, -4.3), 4.4, .25, (0, 1, 0), (0, 0, 1))
    # the deck pivots about its middle, as the car does
    with m.part('ramp', (0, .1, 0), solo=True):
        m.box(DK, (0, .1, .2), (3.4, .08, 6.2), .02)
        for s in (-1, 1):
            m.box(BODY, (s * 1.75, .15, .2), (.15, .2, 6.2), .03)
            for i in range(6): m.box(glow('#ffb030', 2.5, chan=5, kind='blink'), (s * 1.75, .26, -2.6 + i * 1.1), (.08, .03, .2))
        m.label('launch', (0, .145, 3.0), 2.4, .45, (0, 1, 0), (0, 0, 1))
    with m.part('lift', (0, 0, 0), solo=True):
        for s in (-1, 1):
            for z in (-1.5, 1.5): m.cyl(CHROME, (s * 1.2, -1.2, z), .1, 1.3, 8)
        m.box(BODY, (0, -1.0, 0), (2.8, 1.0, 4))
    # gantry on the far side
    with m.at((-3.5, 0, 0)):
        m.box(BODY, (0, .6, 0), (.6, 1.2, 8), .05)
        for z in (-3, 0, 3):
            m.taper(BODY, (0, 1.2, z), (.5, 2.6, .6), (.4, .5), (.3, 0)); m.ball(glow('#ff4020', 3, chan=5, kind='blink'), (.3, 3.9, z), .12, n=8)
        m.label('rampl', (.31, .65, 0), 4, .6, (1, 0, 0))
        m.cyl(steel('#b0b4b8'), (0, 0, 4.6), .3, 1.4, 12); m.cyl(steel('#b0b4b8'), (0, 0, -4.6), .3, 1.4, 12)


def pool(m, x, z, w, d, jets):
    t = .4
    for s in (-1, 1):
        m.box(CREAM, (x + s * (w / 2 + t / 2), .25, z), (t, .5, d + 2 * t), .04); m.box(CREAM, (x, .25, z + s * (d / 2 + t / 2)), (w, .5, t), .04)
    m.floor(M_('tiles', '#3a7a80', .4, tile=3), x - w / 2, z - d / 2, x + w / 2, z + d / 2, .05)
    m.floor(PAVE, x - w / 2 - 2, z - d / 2 - 2, x + w / 2 + 2, z + d / 2 + 2, .02)
    n = max(2, int(d / 5))
    for i in range(n):
        zz = z - d / 2 + (i + .5) * d / n; big = i == n // 2
        m.lathe(marble(), [(.5, 0), (.3, .5), (.9, .8), (1.0, .95), (.2, .95), (.15, 1.5), (.5, 1.7), (.55, 1.8), (0, 1.8)] if big else [(.3, 0), (.2, .5), (0, .55)], 14, (x, 0, zz))
        jets.append([x, 1.8 if big else .5, zz, 9 if big else 5])
        if big:
            for k in range(6): a = k * TAU / 6; jets.append([x + math.cos(a) * 2.6, .4, zz + math.sin(a) * 2.6, 3])


def pine(m):
    r = random.Random(3); m.cyl(M_('bark', '#5a4434', .9), (0, -1, 0), .35, 4, 6, caps=False)
    L1 = leaf('#2c4a2a', tile=3)
    k = 5 if m.hi else 3
    for i in range(k):
        t = i / k; y = 2 + t * 9; rr_ = 3.2 * (1 - t * .75)
        g = g_lathe([(rr_ * .3, y + .3), (rr_, y), (rr_ * .1, y + 12 / k * 1.7)], 9 if m.hi else 6, sharp=70)
        g = g.warp(lambda P: P * np.column_stack([1 + .15 * np.sin(np.arctan2(P[:, 2], P[:, 0]) * 5 + i), np.ones(len(P)), 1 + .15 * np.cos(np.arctan2(P[:, 2], P[:, 0]) * 4 + i)]))
        m.add(tint(g, lambda P, N: .6 + .4 * np.clip((P[:, 1] - y) / 3, 0, 1)), L1)


def broadleaf(m, h, r, seed, c):
    """A fuller broadleaf crown built from many small clumps."""
    rr_ = random.Random(seed); bark = M_('bark', '#6a5440', .9, tile=1.5, wear=0); th = h * .4
    m.add(limb([(0, -.5, 0), (.15, th * .5, 0), (0, th + r * .5, .1)], [h * .05, h * .032, h * .02], 8, 3), bark)
    ctr = np.array([0, th + r * .75, 0]); k = 14 if m.hi else 7
    for i in range(4):
        a = i * 1.7 + seed; m.rod(bark, (0, th * .85, 0), ctr + (math.cos(a) * r * .5, 0, math.sin(a) * r * .5), h * .018, h * .008, 5, caps=False)
    for i in range(k):
        e = 1 - 1.5 * (i + .5) / k; q = math.sqrt(max(0, 1 - e * e)); a = i * 2.4 + seed
        d = np.array([math.cos(a) * q, e * .8, math.sin(a) * q]) * r * rr_.uniform(.55, .8)
        s = r * rr_.uniform(.36, .5) * (1 if m.hi else 1.3)
        g = blob(s, (1, .8, 1), 8 if m.hi else 6, lambda P, N: P * (1 + .3 * np.sin(N[:, :1] * 6 + i) * np.sin(N[:, 2:] * 5 + i * 2)))
        base = .55 + .45 * clamp(e * .6 + .5)
        m.add(tint(g, lambda P, N: base * (.75 + .25 * np.clip(N[:, 1] + .5, 0, 1))), leaf(c, tile=1.6).k(rr_.uniform(.85, 1.15)), T(ctr + d))


def farpine(m):
    m.add(tint(g_lathe([(4, -2), (2.6, 6), (0, 16)], 6, sharp=80), lambda P, N: .55 + .45 * np.clip(P[:, 1] / 14, 0, 1)), leaf('#2e4a2c', tile=8))


def lamppost(m):
    m.lathe(IRON, [(.25, 0), (.2, .3), (.08, .6), (.06, 3.2), (.15, 3.3)], 8)
    m.ball(glow('#fff0d0', 1.2), (0, 3.55, 0), .25, n=10); m.cyl(GILT, (0, 3.75, 0), .2, .3, 8, r2=0)


def gazebo(m):
    m.cyl(CREAM, (0, 0, 0), 3.4, .4, 8)
    for i in range(8):
        a = i * TAU / 8; m.cyl(WHITE, (math.cos(a) * 2.9, .4, math.sin(a) * 2.9), .15, 3.2, 8)
    m.cyl(WHITE, (0, 3.6, 0), 3.4, .4, 8); m.lathe(SLATE, [(3.6, 4), (2.6, 5), (1, 6), (0, 6.6)], 16); m.ball(GILT, (0, 6.7, 0), .2, n=8)


def build():
    D = js('data/grounds.js', '({...D.LAND, trees:D.TREES})')
    H = Heights('data/grounds.js', 'hills', -700, -700, 700, 800, 10.)
    def f(m):
        m.minfeat = .3
        F = D['front']; jets = []
        temple(m, F)
        cx, cz, cy = D['castle']; castle(m, cx, cz, cy)
        # paths
        with m.part('paths', noshadow=1):
            m.floor(PAVE, -3.5, -40, 3.5, F, .02, cell=4)
            m.floor(PAVE, -40, -1.5, 40, 1.5, .025, cell=4)
            m.floor(PAVE, -24, F - 8, 24, F, .03, cell=4)
            m.floor(PAVE, 3.5, -16, 16, -1.5, .022, cell=4)
            px, pz, pr = D['pad']
            m.add(g_disc(pr, 40), M_('concrete', '#b8b0a4', .7, tile=5), T(px, .03, pz)); m.add(g_disc(pr + .5, 40, pr), CREAM, T(px, .035, pz))
            m.floor(PAVE, px, pz - 1.5, -3.5, pz + 1.5, .022)
        m.label('padl', (px, .04, pz), pr * 1.7, pr * 1.7, (0, 1, 0), (1, 0, 0))
        for i in range(12):
            a = i * TAU / 12; m.cyl(glow('#ffd080', 2), (px + math.cos(a) * (pr + .25), .03, pz + math.sin(a) * (pr + .25)), .12, .06, 6)
        for p in D['pools']: pool(m, *p, jets)
        m.meta['jets'] = jets
        sx, sz = D['sign']
        with m.place((sx, 0, sz), 180):
            noticeboard(m)
        m.proto('rose', lambda q: bush(q, .7, 2, '#3f6a2c', ('#e04060', '#f4f0ec', '#f0a0b0')))
        m.proto('bush', lambda q: bush(q, 1.0, 5, '#3a6228'))
        for s in (-1, 1): m.put('rose', (sx + s * 2.3, 0, sz + .3), s * 50)
        rx, rz = D['ramp']
        with m.place((rx, 0, rz), 180): ramp(m)
        # wedding dressing
        with m.part('wedding', solo=True):
            carpet(m, -1.6, 6, 1.6, F, RUN('#8a1c26'), y=.045)
            for i in range(4):
                z = 9 + i * 3.6; stanchion(m, (-4.2, 0, z))
                if i < 3 and i != 1: rope(m, (-4.2, .9, z), (-4.2, .9, z + 3.6), .3)
            # floral arch over the doors
            for i in range(13):
                a = i / 12 * math.pi; flowers(m, (math.cos(a) * 3.0, 4.5 + math.sin(a) * 3.2, F - 1.2), .4, BLOOMS, 8, i)
            for s in (-1, 1):
                for k in range(6): flowers(m, (s * 3.0, .5 + k * .75, F - 1.2), .38, BLOOMS, 7, k + 20)
                with m.at((s * 8, 0, F - 1.5)): plinth(m, (0, 0, 0), 1, .6); urn(m, (0, 1, 0), 1.3); flowers(m, (0, 2.3, 0), .55, BLOOMS, 30, s + 4, spikes=6)
            # bunting between the lamp posts
            for s in (-1, 1):
                for z in (2, 11):
                    a, b = np.array([s * 13, 3.3, z]), np.array([s * 13, 3.3, z + 9])
                    m.cable(WHITE, a, b, .7, .015)
                    for i in range(14):
                        t = (i + .5) / 14; q = a + (b - a) * t - (0, .7 * 4 * t * (1 - t), 0)
                        m.add(g_poly([q - (0, 0, .25), q + (0, 0, .25), q - (0, .5, 0)], (1, 0, 0)).two(), soft('cloth', ['#f4f0ec', '#e88aa4', '#e8c060'][i % 3]))
        # garden
        m.proto('post', lamppost)
        m.proto('cyp', lambda q: tree(q, 9, 1.1, 2, '#2f5228', 'cypress'))
        for s in (-1, 1):
            for i in range(3): m.put('post', (s * 13, 0, 2 + i * 9))
            for i in range(5): m.put('cyp', (s * 42, 0, -30 + i * 14), i * 40, 1 + (i % 2) * .2)
            # parterre hedges
            for (hx, hz, hw, hd) in ((s * 30, -8, 12, 1), (s * 36, -14, 1, 12), (s * 24, -34, 14, 1) if s > 0 else (s * 36, 6, 1, 20), (s * 8, -30, 1, 14) if s < 0 else (s * 22, -22, 1, 10)):
                m.box(HEDGE, (hx, .45, hz), (hw, .9, hd), .2, seg=2)
                for k in range(int(max(hw, hd) / 3)):
                    o = (k + .5) * 3 - max(hw, hd) / 2
                    m.put('rose', (hx + (o if hw > hd else 1.3), 0, hz + (o if hd > hw else 1.3)), k * 70, .9)
        with m.at((-32, 0, -26)): gazebo(m)
        # beds of colour along the walk and around the lawn
        m.proto('bed', lambda q: [flowers(q, (i * .9 - 1.8, .25, (i % 2) * .3), .4, [('#e04060', '#f08aa0'), ('#f0c040', '#f8e8a0'), ('#f4f0ec', '#c8a8e0')][i % 3], 5, i, (1.2, .7, 1)) for i in range(5)])
        for s in (-1, 1):
            for z in (-36, -28, -6, 5):
                if s > 0 and -18 < z < 0: continue
                if s < 0 and z == -6: continue
                m.put('bed', (s * 5.2, 0, z), 90)
            for x in (10, 16, 21): m.put('bed', (s * x, 0, F - 1.2 if x < 12 else F - 6.5), 0)
        for (x, z) in ((-20, -32), (21, -14), (-30, -12), (-14, -34)):
            for k in range(3): m.put('bed', (x + math.cos(k * 2.1) * 1.2, 0, z + math.sin(k * 2.1) * 1.2), -deg(k * 2.1) + 90)
        m.proto('oak', lambda q: broadleaf(q, 12, 4.5, 1, '#4a7028'))
        m.proto('oak2', lambda q: broadleaf(q, 10, 4, 7, '#5a7a30'))
        m.proto('pine', pine); m.proto('farpine', farpine)
        for (x, z) in D['trees']: m.put('oak', (x, 0, z), x * 7)
        r = random.Random(12)
        for i in range(50):
            a = r.uniform(0, TAU); d = r.uniform(58, 130); x, z = math.cos(a) * d, 10 + math.sin(a) * d
            if abs(x) < 30 and z > 20 and z < 90: continue
            if abs(x - 10) < 22 and z < -30: continue
            m.put(r.choice(('oak', 'oak2', 'pine', 'pine')), (x, H(x, z) - .3, z), r.uniform(0, 360), r.uniform(.8, 1.5))
        for i in range(30):
            a = r.uniform(0, TAU); d = r.uniform(46, 70); x, z = math.cos(a) * d, 10 + math.sin(a) * d
            if abs(x) < 26 and z > 20: continue
            m.put('bush', (x, H(x, z) - .2, z), r.uniform(0, 360), r.uniform(1, 2.2))
        # forest on the hills
        with m.part('forest', noshadow=1):
            n = 0
            while n < (1000 if m.hi else 400):
                x, z = r.uniform(-650, 650), r.uniform(-650, 750); d = math.hypot(x, z - 10)
                if d < 120 or math.hypot(x - cx, z - cz) < 75: continue
                if nz((x, 0, z), .01, 4) < -.12: continue
                y = H(x, z)
                if y > 220: continue
                m.put('farpine', (x, y - 1, z), r.uniform(0, 360), r.uniform(1.0, 2.0), r.uniform(.75, 1.15)); n += 1
        m.clutter += 60
    export_set(f, 'grounds', reach=3., cell=4, ground=True, strength=.6)
