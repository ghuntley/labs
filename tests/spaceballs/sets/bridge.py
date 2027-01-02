"""The bridge of Spaceball One, and its refit inside Mega Maid."""
from deck import *

WALL = wallm('#807a72', tile=3.2, grime=.25)
WALL2 = wallm('#6e6860', tile=2.6, grime=.3)
BACK = paint('#4a4845', .6, wear=0, grime=.3)
RIB = paint('#7a746c', .5, wear=.3, grime=.3)
FLOOR = deckm('#55504a', rough=.5, metal=0, tile=4, grime=.1, wear=0)
FLOOR2 = deckm('#4c4842', rough=.5, metal=0, tile=4, grime=.1, wear=0)
GRATE = M_('walkway', '#5a5650', .5, .3, tile=1.5, wear=.1, grime=.2)
STRIP = lamp('#ffe4e0', 2.6, 1)
RED = glow('#ff2a18', 4, chan=4)
ISLANDS = [(-3.9, -7.0), (3.9, -7.0), (-3.9, -0.6)]
KEY = '#ffe8d4'


def station(v):
    def f(m):
        desk2(m, 1.62, SHELLC, v)
        with m.at((0, 0, .95), (0, 180, 0)): swivel(m)
        if v == 1: mug(m, (.6, 1.3, -.27), '#c8c4bc')
        if v == 2: papers(m, (-.5, 1.3, -.27), 2, 3, .04)
    return f


def rib(m, z, s, X=11.5, H=8.):
    """One great angled frame of the hall, with a stepped flange."""
    pts = [(s * (X + .2), -1.2), (s * (X - .5), -1.2), (s * (X - .5), 3.2), (s * 8.6, 6.2), (s * 5.5, H - .5), (s * 5.5, H + .2), (s * 9.2, 6.8), (s * (X + .2), 3.6)]
    m.ext(RIB, pts, .5, (0, 0, z), plane='xy', mid=True, b=.04)
    inner = [(s * (X - .5), -1.2), (s * (X - .62), -1.2), (s * (X - .62), 3.15), (s * 8.52, 6.1), (s * 5.5, H - .62), (s * 5.5, H - .5), (s * 8.6, 6.2), (s * (X - .5), 3.2)]
    m.ext(RIB.k(.8), inner, .26, (0, 0, z), plane='xy', mid=True)


def portal(m, z, span=8.6, top=6.6, y0=-1.2):
    """The great rounded arch that frames each end of the hall."""
    n = 10 if m.hi else 5
    def path(o):
        # inner edge, from the left foot over to the right
        R_ = 3.2 - o; cx, cy = span - 3.2, top - 3.2
        L = [(-span + o, y0)] + [(-cx - R_ * math.cos(t), cy + R_ * math.sin(t)) for t in np.linspace(0, math.pi / 2, n)]
        return L + [(-x, y) for x, y in L[::-1]]
    I, O = path(0), path(-.7)
    ring = O + I[::-1]
    m.ext(RIB.k(1.08), ring, .7, (0, 0, z), plane='xy', mid=True, b=.05)
    # spandrels up into the roof, pierced
    for s in (-1, 1):
        sp = [(s * (span + .6), top - 3.0)] + [(s * (span - 3.2 + 3.7 * math.cos(t)), top - 3.2 + 3.7 * math.sin(t)) for t in np.linspace(.1, math.pi / 2, 6)] + [(s * (span - 3.2), 8.1), (s * 6.2, 8.1), (s * (span + .6), 5.6)]
        m.ext(RIB, sp, .4, (0, 0, z), plane='xy', mid=True)
        m.ext(TRIMG, [(s * (span - .1), top - .9), (s * (span - .1), top - .1), (s * (span - 1.1), top + .5)], .44, (0, 0, z), plane='xy', mid=True)
    m.box(RIB, (0, (top + .6 + 8.1) / 2, z), (2 * (span - 3.2) + .2, 8.1 - top - .6, .4))
    # a reveal line on both faces
    for f in (-1, 1):
        P = [(x, y, z + f * .355) for x, y in path(-.3)]
        m.tube(TRIMG, P, .025, 4, caps=False)


def coffee_machine(m):
    """Mister Mocha, on a shelf at the origin."""
    body = gloss('#2e2420', .3)
    rb(m, body, (0, .03, 0), (.36, .06, .3), .012); rb(m, body, (0, .28, -.1), (.34, .5, .1), .02); rb(m, body, (0, .5, 0), (.36, .14, .3), .025)
    m.box(CHROME, (0, .5, .152), (.3, .08, .01)); m.label('mocha', (0, .5, .16), .28, .07)
    m.cyl(IRON, (0, .06, .04), .1, .01, 16)
    m.lathe(glass('#2a1408', rough=.05), [(0, .07), (.08, .07), (.105, .11), (.11, .15), (.09, .21), (.07, .24), (.08, .27)], 18, (0, 0, .04))
    m.cyl(BLACK, (0, .22, .04), .078, .03, 16); m.cyl(BLACK, (0, .27, .04), .07, .015, 16)
    m.pipe(BLACK, [(.07, .24, .04), (.15, .23, .04), (.15, .13, .04), (.11, .12, .04)], .012)
    m.box(glow('#ff4020', 3, chan=5), (.12, .03, .152), (.03, .02, .01))
    for i in range(3): mug(m, (.3 + (i % 2) * .1, 0, .04 - (i // 2) * .12), '#d0ccc4')


def front_bay(m, maid):
    P = [(-9.5, 12.5), (-6.5, 14.6), (-2.3, 15.6), (2.3, 15.6), (6.5, 14.6), (9.5, 12.5)]
    y0, y1 = 1.15, 6.0
    with m.shell():
        for i in range(5):
            a, b = np.array(P[i]), np.array(P[i + 1]); d = b - a; L_ = np.linalg.norm(d); n = np.array([d[1], -d[0]]) / L_
            lean = -n * .9
            A0, A1 = (a[0], y0, a[1]), (a[0] + lean[0], y1, a[1] + lean[1]); B1 = (b[0] + lean[0], y1, b[1] + lean[1])
            m.wall(WALL2, b, a, 0, y0)
            m.face(WALL, B1, A1, (a[0], 8.2, a[1]), (b[0], 8.2, b[1]))
            c = (a + b) / 2; yaw = deg(math.atan2(n[0], n[1]))
            with m.place((c[0], 0, c[1]), yaw):
                # sill: a stepped plinth with a lit kick recess
                m.profile(HULLG2, [(0, .22), (.6, .22), (.72, .3), (.72, 1.0), (.66, 1.08), (0, y0 + .12)], -L_ / 2, L_ / 2)
                m.box(TRIMG, (0, .11, .2), (L_, .22, .4))
                k = max(2, int(L_ / .8))
                for j in range(k):
                    x = -L_ / 2 + (j + .5) * L_ / k
                    m.rect(STRIP, (x, .13, .41), L_ / k - .14, .08)
                    m.box(HULLG, (x, .64, .725), (L_ / k - .08, .56, .03), .01, skip='-z')
                    if j % 2: m.rect(M_('vent', '#5e5c5a', .6, .2, tile=.4, wear=0), (x, .64, .745), L_ / k - .3, .3)
                    else: m.box(TRIMG, (x + .2, .7, .745), (.03, .14, .02), skip='-z')
                cc, nn, up, ln = slope((.66, 1.08), (0, y0 + .12))
                keys2(m, cc + nn * .006, L_ - .8, ln - .2, nn, up, 1.2)
                tilt = -deg(math.atan2(.9, y1 - y0)); hh = math.hypot(.9, y1 - y0)
                with m.at((0, (y0 + y1) / 2, -.45), (tilt, 0, 0)):
                    r = .55; w2, h2 = L_ / 2, hh / 2; q = 6 if m.hi else 3
                    outer = [(-w2 - .05, -h2 - .05), (w2 + .05, -h2 - .05), (w2 + .05, h2 + .05), (-w2 - .05, h2 + .05)]
                    m.ring(RIB, outer, rrect(L_ - .5, hh - .4, r, q), .5, (0, 0, -.25))
                    m.ring(RIB.k(1.12), rrect(L_ - .2, hh - .1, r + .15, q), rrect(L_ - .5, hh - .4, r, q), .08, (0, 0, .25), b=.03 if m.hi else 0, caps=(False, True))
                    m.ring(TRIMG, rrect(L_ - .46, hh - .36, r, q), rrect(L_ - .66, hh - .56, r * .85, q), .5, (0, 0, -.3))
                # header
                m.profile(RIB, [(-1.0, 6.0), (.1, 6.25), (.1, 6.3), (-.2, 8.2), (-1.0, 8.2)], -L_ / 2 - .1, L_ / 2 + .1)
                if i != 2:
                    with m.at((0, 6.62, .06), (-8, 0, 0)): lightboxes(m, L_ - .5, .42, None, e=2.6)
                    with m.at((0, 7.45, -.08), (-8, 0, 0)): schematic_lines(m, L_ - .6, .8, i, n=12)
                else:
                    m.box(TRIMG, (0, 6.75, -.45), (L_, 1.3, 1.0), .03)
                    m.screen('speedo', (0, 6.75, .07), 4.2, 1.0)
                    with m.at((0, 6.75, .05)): bezel(m, RIB, 4.2, 1.0, .1, .1, .03)
                    with m.at((0, 7.75, -.1), (-8, 0, 0)): schematic_lines(m, L_ - .6, .5, 9, n=10)
            m.beam(RIB, (a[0], 0, a[1]), (a[0], y0, a[1]), .4, .4)
            m.beam(RIB, A0, A1, .45, .5, .04)
        m.beam(RIB, (P[-1][0], 0, P[-1][1]), (P[-1][0], y1, P[-1][1]), .4, .4)
        fl = [(x, z) for x, z in P] + [(9.5, 12), (-9.5, 12)]
        m.add(g_poly([(x, 0, z) for x, z in fl], (0, 1, 0)), FLOOR)
        m.add(g_poly([(x, 8.1, z) for x, z in fl], (0, -1, 0)), WALL2)
    m.light((-6, .3, 13.6), '#ffd8d8', .9, 4, (6, .3, 13.6), fall=.6, size=.2, name='kick')
    m.light((-6, 6.4, 13.8), '#ffe4e0', 1.4, 10, (6, 6.4, 13.8), dir=(0, -.6, -1), cone=150, size=.3, pri=2, name='header')
    m.light((0, 3.5, 14.8), '#90a0c8', .35, 8, dir=(0, -.2, -1), cone=150, size=2, name='window')
    # command rail between two pylons
    for s in (-1, 1):
        with m.place((s * 2, 0, 13.3), 180): pylon(m, .95, 1.4, .75, HULLG, 3 + s)
    m.rod(CHROME, (-1.55, 1.05, 13.1), (1.55, 1.05, 13.1), .04, n=12)
    for s in (-1, 1):
        # slotted gate leaves under the rail
        x0, x1 = sorted((s * 1.0, s * 1.55))
        holes = [rrect(.3, .16, .05, 2, (x0 + x1) / 2, .35 + j * .24) for j in range(3)]
        m.ext(HULLG, [(x0, .2), (x1, .2), (x1, 1.02), (x0, 1.02)], .05, (0, 0, 13.1), plane='xy', mid=True, holes=holes, b=.01)


def housing(m, w, h):
    """Angled cheeks and a duct to the ceiling, so a cabinet belongs to the room."""
    for s in (-1, 1):
        m.ext(RIB, [(s * w / 2, 0), (s * (w / 2 + .45), 0), (s * (w / 2 + .45), h * .45), (s * (w / 2 + .1), h + .25), (s * w / 2, h + .25)], 1.0, (0, 0, -.5), plane='xy', b=.03)
        m.box(TRIMG, (s * (w / 2 + .22), h * .22, .5), (.14, h * .38, .02), skip='-z')
        m.rect(lamp('#ffe4e0', 1.6, 1), (s * (w / 2 + .22), h * .22, .515), .06, h * .34)
    m.box(RIB, (0, h + .12, 0), (w + .3, .25, 1.05), .03)
    m.rect(M_('vent', '#5e5c5a', .6, .2, tile=.4, wear=0), (0, h + .12, .53), w * .7, .14)
    m.taper(WALL2, (0, h + .2, -.1), (w * .7, 5.5, .7), (.6, .8))
    for i in (-1, 0, 1):
        m.rod(steel('#77736f', .45), (i * .3, h + .2, .32), (i * .3, 8, .32), .06)
        for y in (h + 1, h + 2.5, h + 4): m.cyl(TRIMG, (i * .3, y, .32), .08, .08, 8)


def island(m, v=0):
    for s in (-1, 1):
        with m.place((0, 0, s * .4), 0 if s > 0 else 180): desk2(m, 2.2, SHELLC, v + (s > 0), top=1.35)
    m.box(HULLG2, (0, 1.52, 0), (2.1, .34, .4), .03)
    for s in (-1, 1):
        with m.at((0, 1.52, s * .2), (0, 0 if s > 0 else 180, 0)): schematic_lines(m, 1.9, .22, v + s, n=8, t=.02, e=1.6)


def side_stations(m, L):
    with m.place((-5.5, 0, 11.3), 180):
        w, h, z = 2.4, 2.8, .4
        m.box(HULLG.k(.8), (0, h / 2, -.05), (w, h, .7), .02, skip='-y')
        # face built around the screen and the serving recess
        m.box(HULLG, (0, 2.58, z - .05), (w, .44, .1), .015, skip='-z')
        m.box(TRIMG, (0, 2.37, z + .002), (w - .1, .012, .004), skip='-z')
        m.label('mrMocha', (0, 2.58, z + .006), 1.9, .26)
        m.box(HULLG, (0, .48, z - .05), (w, .96, .1), .015, skip='-z')
        m.box(HULLG, (0, 1.62, z - .05), (w, .08, .1), skip='-z')
        for s in (-1, 1): m.box(HULLG, (s * .93, 1.66, z - .05), (.54, 1.4, .1), skip='-z')
        with m.at((0, 2.01, z - .1)): monitor(m, 1.2, .6, 0, 4, .07, t=.06)
        for s in (-1, 1):
            ledpanel(m, (s * .94, 2.0, z), .3, .56, seed=5 + s, pal=AMBER, face=TRIMG, rim=HULLG2, pitch=.07, sq=True, lit=.45)
        # serving recess
        m.rect(TRIMG, (0, 1.27, z - .095), 1.32, .62)
        m.rect(lamp('#ffd8a8', 1.8, 1), (0, 1.575, z - .04), 1.1, .06, (0, -1, 0), (0, 0, 1))
        m.box(HULLG3, (0, .97, .52), (1.44, .06, .46), .015)
        with m.at((0, 1.0, .56)): coffee_machine(m)
        ledpanel(m, (.94, 1.28, z), .3, .44, seed=8, pal=AMBER, face=TRIMG, rim=HULLG2, pitch=.07)
        m.label('decaf', (-.94, 1.3, z + .006), .3, .22)
        with m.at((0, .66, z)):
            bezel(m, HULLG2, 1.9, .36, .03, .03, .01, b=0); keys2(m, (0, 0, .006), 1.9, .36, (0, 0, 1), (0, 1, 0))
        for i in (-1, 0, 1): m.box(HULLG.k(.92), (i * .75, .24, z + .01), (.66, .3, .02), .008, skip='-z')
        housing(m, 2.4, 2.8)
    m.light((-5.5, 2.6, 9.6), KEY, 1.0, 5, fall=.3, dir=(0, -.6, 1), cone=120, size=.3, name='coffee', pri=1)
    m.light((-5.5, 1.5, 10.6), '#ffc890', .5, 2, fall=1)
    with m.place((5.5, 0, 11.3), 180):
        rack(m, 3.0, 3.05, .9, HULLG, 'mrRadar', 'main', 2.2, 1.3, 1.95, 4, desk=True)
        housing(m, 3.0, 3.05)
        # jam oozing over the bezel
        with m.part('jam', (0, 2.62, .5), solo=True, noshadow=1, nobake=1):
            J = Mat('paint', '#8a0a24', .2, wear=0, grime=0, kind='coat'); r = random.Random(5)
            m.soft(J, (0, 2.6, .5), (2.3, .14, .08), .04)
            for i in range(16):
                x = -1.05 + i * .14 + r.uniform(-.04, .04); l = r.uniform(.15, .9) if abs(x) > .5 or i % 3 == 0 else r.uniform(.1, .35); q = r.uniform(.025, .05)
                m.tube(J, [(x, 2.6, .5), (x, 2.6 - l * .5, .5), (x + .01, 2.6 - l, .5)], [q * 1.3, q, q * .8], 6, flat=.5, up=(0, 0, 1))
                m.ball(J, (x + .01, 2.6 - l, .5), q * 1.3, (1, 1.3, .6), 8)
    m.light((5.5, 2.0, 10), '#70b0ff', .9, 4.5, ch=6, name='radar')
    m.light((5.5, 3.4, 9.4), KEY, .8, 5, fall=.3, dir=(0, -.7, 1), cone=120, size=.3)
    for s in (-1, 1):
        with m.place((s * 8.4, 0, 9.5), -90 * s):
            rack(m, 1.8, 2.6, .7, HULLG2, 'mrSnack' if s > 0 else 'mrFiles', None, .9, .6, 1.7, 2 + s)
        with m.place((s * 7.6, 0, 11.6), 180 + s * 30):
            m.box(HULLG2, (0, 1.2, 0), (1.0, 2.4, .6), .03)
            with m.at((0, 1.5, .3)): bezel(m, HULLG3, .76, 1.1, .04, .04, .02, b=0); keys2(m, (0, 0, .006), .76, 1.1, (0, 0, 1), (0, 1, 0))


def helmseat(m):
    """High-backed command chair with a harness."""
    seat = M_('hide', '#3e3d3c', .5, wear=.15, grime=.15, tile=.5)
    m.lathe(HULLG3, [(.3, 0), (.3, .03), (.12, .08), (.08, .3), (.2, .34)], 16)
    cush(m, seat, (0, .4, .03), (.6, .13, .56), .05, puff=.012, res=.12)
    with m.at((0, .42, -.26), (-8, 0, 0)):
        cush(m, seat, (0, .42, 0), (.6, .86, .14), .06, res=.12, f=lambda P, N: P * np.column_stack([1 - .2 * sstep(.1, .43, P[:, 1]), np.ones(len(P)), np.ones(len(P))]))
        for i in range(4): roll(m, seat.k(1.2), (0, .14 + i * .17, .075), (.36, .16, .05), .02)
        for s in (-1, 1):
            m.add(sweep([(s * .27, .05, .05), (s * .28, .4, .08), (s * .23, .78, .04)], [(.06, .08), (.06, .09), (.04, .05)], m.n(10, 6), 2, up=(0, 0, 1)), seat)
            m.box(soft('weave', '#8a2420', tile=.2), (s * .12, .5, .105), (.06, .6, .012))
        cush(m, seat, (0, .98, 0), (.36, .22, .14), .06, res=.12)
        m.box(HULLG3, (0, .42, -.08), (.5, .8, .04), .015)
    for s in (-1, 1):
        roll(m, seat, (s * .34, .65, 0), (.09, .08, .42), .03); m.box(HULLG3, (s * .33, .52, .05), (.04, .22, .2))
    m.box(soft('weave', '#8a2420', tile=.2), (0, .475, .05), (.5, .012, .06)); m.box(CHROME, (0, .485, .05), (.08, .015, .08))


def command(m, L):
    mk_ = L['marks']
    m.proto('helm', helmseat)
    for k in ('seat', 'seat2'):
        x, _, z, yaw = mk_[k]; m.put('helm', (x, 0, z), deg(yaw))
    # emergency brake beside the first seat
    with m.place((-3.25, 0, 4.3), 90):
        m.profile(HULLG3, [(-.25, 0), (.2, 0), (.2, .85), (.25, .9), (.25, .95), (-.1, 1.12), (-.25, 1.12)], -.25, .25, b=.015)
        up = unit((0, .17, -.35)); n = np.array([0, -up[2], up[1]]); c = np.array([0, 1.035, .075])
        m.label('estop', c + n * .008 + (0, 0, 0) - up * .06, .44, .24, n, up)
        m.cyl(CHROME, (-.14, 1.12, -.17), .06, .04, 10); m.ball(glow('#ff2010', 4, chan=4, kind='pulse'), (-.14, 1.16, -.17), .05, (1, 1.3, 1), 10, half=True)
        with m.part('brake', (.12, 1.12, -.17), solo=True, nobake=1):
            m.rod(CHROME, (.12, 1.1, -.17), (.12, 1.42, -.1), .018); m.ball(gloss('#d01818'), (.12, 1.44, -.1), .05, n=10)
    # cancellation panel
    with m.part('cancelBase', (2.6, 0, -2.1), solo=True, nobake=1), m.place((2.6, 0, -2.1), 0):
        m.profile(HULLG, [(-.3, 0), (.25, 0), (.25, .85), (.32, .92), (.32, .98), (-.15, 1.2), (-.3, 1.2)], -.4, .4, b=.015)
        a, b = np.array([0, .98, .32]), np.array([0, 1.2, -.15]); up = unit(b - a); n = np.array([0, -up[2], up[1]]); c = (a + b) / 2; ln = np.linalg.norm(b - a)
        with m.at(M=look(c, n, up)):
            m.rect(DARK, (0, 0, .005), .7, ln - .06)
            m.label('cancelIn', (0, .12, .01), .6, .14)
            m.cyl(CHROME, (-.14, -.06, 0), .09, .03, 14, axis='z'); m.cyl(glow('#ff3020', 2.5, chan=2), (-.14, -.06, .03), .07, .04, 14, axis='z')
            m.label('ooo', (.2, -.06, .03), .24, .28)
            with m.part('cancel', (0, ln / 2 - .02, .02), solo=True, nobake=1):
                m.box(HULLG2, (0, 0, .06), (.74, ln - .02, .1), .01)
                m.label('cancelOut', (0, 0, .115), .6, .3)
        m.rect(M_('vent', '#6a6c70', .5, .4, tile=.5), (0, .4, .256), .5, .4)


def rental(m):
    with m.place((-8.5, 0, -13), 90):
        w, h, d = 4.2, 3.0, .7
        m.box(HULLG, (0, h / 2, -.3), (w, h, .1)); m.box(HULLG, (0, .4, 0), (w, .8, d), .02); m.box(HULLG, (0, h - .25, 0), (w, .5, d), .02)
        for s in (-1, 0, 1): m.box(HULLG, (s * (w / 2 - .06), 1.6, 0), (.12, 1.8, d))
        m.label('mrRental', (0, h - .25, d / 2 + .01), 2.4, .3)
        T_ = full('tapes', rough=.5, tile=.7)('#c0bcb4')
        for s in (-1, 1):
            cx = s * w / 4
            m.rect(T_, (cx, 2.15, .1), 1.9, .7, uv=(s * .3, 0, s * .3 + 2.7, 1))
            m.rect(T_, (cx, 1.15, .1), 1.9, .7, uv=(s * .7, 0, s * .7 + 2.7, 1))
            m.box(HULLG3, (cx, 1.52, .1), (1.95, .04, .4))
            for i in range(6):
                k = i + (6 if s > 0 else 0)
                with m.at((cx - .78 + i * .31, 1.67, .2), (-10, 0, 0)):
                    m.box(BLACK, (0, 0, 0), (.17, .27, .04)); m.label('tape', (0, 0, .025), .16, .26, v=k)
            m.rect(lamp('#fff0d0', 2, 1), (cx, 2.49, .2), 1.8, .1, (0, -1, 0), (0, 0, 1))
            with m.part('rental' + ('L' if s > 0 else 'R'), (cx, 2.5, .3), solo=True, nobake=1):
                m.box(M_('ribs', '#8a8c90', .5, .3, tile=.8), (cx, 1.65, .3), (1.98, 1.7, .04))
                m.box(HULLG3, (cx, .83, .32), (1.98, .06, .06))
        keys2(m, (0, .45, d / 2 + .006), 3.6, .4, (0, 0, 1), (0, 1, 0))
    m.light((-7.6, 2.3, -14.5), '#ffe8c8', 1.1, 5, (-7.6, 2.3, -11.5), fall=.4, size=.3, name='rental', pri=1, real=5, range=8)
    # the viewing set beside it
    with m.place((-8.5, 0, -16.4), 90):
        rack(m, 1.9, 2.7, .7, HULLG, 'mrVideo', 'tv', 1.3, .95, 1.8, 2)
        m.box(HULLG3, (0, 1.17, .5), (.8, .04, .32), .01)
        rb(m, BLACK, (0, 1.24, .52), (.6, .1, .28), .01); m.rect(glow('#40ff80', 2, chan=2), (.15, 1.24, .665), .15, .03)
        m.rect(TRIMG, (-.1, 1.24, .665), .24, .03)
    # a run of bulkhead ties the two cabinets to the wall
    with m.place((-9.0, 0, -14.2), 90):
        m.box(BACK, (0, 1.9, -.1), (7.8, 3.8, .2))
        with m.at((0, 3.45, 0)): lightboxes(m, 7.2, .36)
        for x in (-3.85, 3.85): m.box(RIB, (x, 1.9, .15), (.2, 3.8, .5), .02)
        bulkhead(m, 7.6, 3.1, 77)


def timpani(m):
    with m.part('drums', (-5.4, 0, -10), solo=True, nobake=1):
        for dz, r in ((-.5, .42), (.5, .36)):
            with m.at((-5.4, 0, -10 + dz)):
                cu = Mat('brushed', '#c87840', .3, 1, wear=.1, grime=.1)
                m.lathe(cu, [(r * math.sin(t), .95 - r * .9 * math.cos(t)) for t in np.linspace(.05, math.pi / 2, 8)], 20)
                m.cyl(soft('leather', '#e8dcc0'), (0, .95, 0), r, .02, 20); m.torus(CHROME, (0, .96, 0), r, .02, 20, 5)
                for i in range(3):
                    a = i * TAU / 3; m.rod(CHROME, (math.cos(a) * r * .8, .8, math.sin(a) * r * .8), (math.cos(a) * r, 0, math.sin(a) * r), .02)


def rear(m, maid):
    """Back wall, blast door, corridor and the upper gallery."""
    Z = -22
    with m.shell():
        holes = [(-1.6, 1.6, 0, 2.75)]
        for s_ in (-1, 1): m.ext(WALL, [(s_ * 1.6, 2.75), (s_ * 1.6, 2.75 - .576), (s_ * (1.6 - .576), 2.75)], .05, (0, 0, Z - .05), plane='xy')
        if maid: holes += [(x - .8, x + .8, 3, 5.5) for x in (-6, -2, 2, 6)]
        m.wall(WALL, (-11.5, Z), (11.5, Z), 0, 8.2, [(a + 11.5, b + 11.5, c, d) for a, b, c, d in holes])
        m.room(-2, -28, 2, Z, 3.0, FLOOR2, WALL2, WALL2, {'n': [(-2, 2, 0, 3)]})
        # the wall of lit squares behind the door
        m.rect(DARK, (0, 1.5, -27.97), 3.6, 2.9)
        for i in range(8):
            for j in range(7):
                m.rect(lamp('#d8e4ff', 2.4, 7), (-1.47 + i * .42, .3 + j * .4, -27.94), .32, .3)
        for s in (-1, 1):
            for k in range(3):
                m.box(RIB, (s * 1.9, 1.5, -23 - k * 1.8), (.2, 3, .3))
                m.rect(lamp('#c8d8ff', 2, 7), (s * 1.79, 1.5, -23 - k * 1.8), .08, 2.4, (-s, 0, 0))
    m.light((0, 1.8, -25), '#b0c8ff', 1.8, 8, ch=7, live=True, name='corridor')
    with m.place((0, 0, Z), 0):
        blastdoor(m, 'door', 3.2, 2.75, M_('ribs', '#5e5c5a', .5, .3, tile=1.2), RIB, .5, 'chamfer')
        for s in (-1, 1):
            with m.at((s * 3.3, 1.3, 0)):
                m.box(HULLG3, (0, 0, .03), (1.9, 2.5, .06), .02, skip='-z')
                m.rect(M_('vent', '#5e5c5a', .6, .2, tile=.8, wear=0), (0, 0, .065), 1.6, 2.2)
                bezel(m, RIB, 1.6, 2.2, .08, .1, .02, .05)
            with m.at((s * 2.15, 1.4, 0)):
                plate_(m, HULLG, .26, .5, .03); keys2(m, (0, 0, .035), .2, .42, (0, 0, 1), (0, 1, 0))
            with m.at((s * 7.0, 0, 0)): bulkhead(m, 5.0, 2.7, 20 + s, HULLG2)
    # gallery
    m.bx(FLOOR2, -9.5, 2.8, Z, 9.5, 3.0, -17, .02)
    m.box(RIB, (0, 2.88, -16.98), (19, .34, .14), .02)
    with onwall(m, (-1, 2.8, -17.5), (0, -1, 0), (0, 0, 1)): lightboxes(m, 15.6, .4, e=1.8, d=.04)
    rail2(m, (-9, 3, -17.05), (7, 3, -17.05), 1.05, posts=2)
    for x in (-6.5, -4.6, 4.6, 6.5):
        m.box(RIB, (x, 1.4, -17.3), (.3, 2.8, .3), .03)
        m.ext(RIB, [(x - .15, 2.2), (x - .7, 2.8), (x + .7, 2.8), (x + .15, 2.2)], .24, (0, 0, -17.3), plane='xy', mid=True)
    with m.place((8, 0, -10), 180): stairs(m, 1.9, 3.0, 7.0, M_('tread', '#6a6864', .45, .4, tile=1), 15, rail=steel('#8e8c88', .4))
    m.light((-7, 2.5, -18), '#fff0ec', 1.3, 7, (7, 2.5, -18), fall=.2, dir=(0, -1, -.3), cone=160, size=.3, name='undergallery')
    m.light((0, 2.6, -19.6), KEY, 1.0, 7, fall=.15, dir=(0, -.5, -1), cone=150, size=.5, real=5, range=9, pri=2, name='door')
    with onwall(m, (0, 2.8, -20.2), (0, -1, 0), (0, 0, 1)): lightboxes(m, 5, .5, e=2.0, d=.04)
    for s in (-1, 1):
        with m.at((s * 3.3, 2.66, Z)): lightboxes(m, 1.8, .14, 3, e=2.2, d=.05)
    m.light((-7, 6.5, -19.5), KEY, 1.0, 8, (7, 6.5, -19.5), dir=(0, -1, 0), cone=150, size=.5)
    if maid:
        m.label('area', (0, 2.88, -16.9), 2.4, .26)
        for i, x in enumerate((-6, -2, 2, 6)):
            with m.place((x, 3, Z), 0): pod_bay(m, i + 1)
        for x in (-8, -4, 0, 4, 8):
            with m.at((x, 4.2, Z)): m.rect(M_('vent', '#5e5c5a', .6, .2, tile=.6, wear=0), (0, 0, .02), 1.0, 1.0); bezel(m, RIB, 1.0, 1.0, .06, .08, .02, b=0)
    else:
        for i, x in enumerate((-6, -2, 2, 6)):
            with m.place((x, 3, Z + .4), 0): rack(m, 2.4, 2.6, .7, HULLG2, ['mrNav', 'mrZoo', 'mrCircus', 'mrMall'][i], None, 1.3, .8, 1.6, i + 1)
        for x in (-8.4, -4, 0, 4, 8.4):
            with m.at((x, 3, Z)): bulkhead(m, 1.4, 2.8, int(x) + 50, HULLG2)
        with m.at((0, 6.3, Z)): lightboxes(m, 17, .4)


def pod_bay(m, i):
    inner = m.arch(1.5, 2.4, 'round', 10); outer = m.arch(2.0, 2.65, 'round', 10)
    m.ext(RIB, outer, .3, (0, 0, -.1), plane='xy', holes=[m.arch(1.5, 2.4, 'round', 10, .02)], b=.03)
    # fill the corners of the wall cut
    m.ext(WALL, [(-.85, 0), (.85, 0), (.85, 2.55), (-.85, 2.55)], .05, (0, 0, -.05), plane='xy', holes=[m.arch(1.5, 2.4, 'round', 10, .02)])
    m.label('pod', (0, 2.9, .03), 1.0, .28, v=i)
    m.ball(glow('#ff3020', 3, chan=4, kind='blink'), (1.15, 1.6, .05), .06, n=8)
    # launch tube
    with m.shell():
        m.add(g_cyl(1.3, 6, 16, caps=False).flip(), M_('ribs', '#50545a', .6, .3, tile=1.5), T(0, 1.2, -.1) @ RX(-90))
        m.add(g_disc(1.3, 16), glow('#101830', .5), T(0, 1.2, -6) @ RX(90))
        m.floor(FLOOR2, -.8, -2.5, .8, 0)
    with m.part(f'pod{i}', (0, 0, -1.2), solo=True, nobake=1):
        with m.at():
            # capsule interior seen through the hatch
            m.add(g_cyl(1.15, 2.2, 16, caps=False).flip(), paint('#b8bcc0', .5), T(0, 1.2, -.15) @ RX(-90))
            m.add(g_disc(1.15, 16), paint('#a0a4a8', .5), T(0, 1.2, -2.3) @ RX(90))
            m.floor(FLOOR2, -.9, -2.3, .9, -.1, .01)
            with m.at((0, 0, -1.5)): chair(m, hide('#8a2a20'), CHROME, .46, .55, .8, True, True)
            keys2(m, (0, 1.9, -2.28), .8, .4, (0, 0, 1), (0, 1, 0))
            m.rect(lamp('#ffe8d0', 2.5, 1), (0, 2.3, -1.2), .5, 1.0, (0, -1, 0), (0, 0, 1))
    with m.part(f'hatch{i}', (0, 0, -.12), solo=True, nobake=1):
        m.ext(HULLG, m.arch(1.56, 2.45, 'round', 10), .1, plane='xy', b=.02)
        m.cyl(CHROME, (0, 1.6, .1), .28, .03, 16, axis='z'); m.cyl(glass('#101820'), (0, 1.6, .12), .22, .03, 16, axis='z')
        m.torus(paint('#c08020'), (0, 1.0, .14), .18, .025, 12, 5, axis='z')


def skylight(m, w, h, c='#c4dcf4', e=1.4):
    """A broad frosted skylight split by one mullion, in local XY."""
    for s in (-1, 1): m.rect(lamp(c, e * (1 if s > 0 else .9), 1), (0, s * h / 4, .01), w - .1, h / 2 - .1)
    m.framebox(TRIMG, (0, 0, 0), w, h, .12, .15); m.box(TRIMG, (0, 0, .05), (w, .1, .1), skip='-z')


def hall(m, maid):
    X, H, Z0, Z1 = 11.5, 8.0, -22, 12.5
    with m.shell():
        m.floor(FLOOR, -8, -9, 8, 8, 0, cell=.8)
        m.floor(FLOOR, -X, Z0, X, -9, 0); m.floor(FLOOR, -X, 8, X, 12, 0)
        # the grated walkway down the spine
        m.floor(GRATE, -2.2, -16.5, 2.2, 12.0, .008, cell=2)
        for s in (-1, 1):
            m.box(RIB.k(.8), (s * 2.26, .012, -2.25), (.12, .024, 28.7), skip='-y')
            x0, x1 = sorted((s * 8, s * X))
            m.floor(GRATE.k(.8), x0, -9, x1, 8, -1.2)
            if s > 0: m.wall(WALL2, (8, -9), (8, 8), -1.2, 0); m.wall(WALL2, (8, 8), (X, 8), -1.2, 0); m.wall(WALL2, (X, -9), (8, -9), -1.2, 0)
            else: m.wall(WALL2, (-8, 8), (-8, -9), -1.2, 0); m.wall(WALL2, (-X, 8), (-8, 8), -1.2, 0); m.wall(WALL2, (-8, -9), (-X, -9), -1.2, 0)
            def Q(p, q, r_, t, mt):
                if s > 0: m.face(mt, p, q, r_, t, cell=1.5)
                else: m.face(mt, q, p, t, r_, cell=1.5)
            Q((s * X, -1.2, Z0), (s * X, -1.2, Z1), (s * X, 3.6, Z1), (s * X, 3.6, Z0), BACK)
            Q((s * X, 3.6, Z0), (s * X, 3.6, Z1), (s * 6, H, Z1), (s * 6, H, Z0), WALL2)
            m.add(g_poly([(s * 9.5, 0, Z1), (s * X, 0, Z1), (s * X, 3.6, Z1), (s * 9.5, 5.2, Z1)], (0, 0, -1)), WALL)
            m.add(g_poly([(s * 9.5, 5.2, Z1), (s * 6, H, Z1), (s * 6, 8.2, Z1), (s * 9.5, 8.2, Z1)], (0, 0, -1)), WALL)
            for z in range(-20, 12, 4): rib(m, z, s)
            # upper gallery along the shoulder
            m.box(RIB, (s * 10.6, 4.0, -.5), (1.6, .16, 17))
            m.box(RIB.k(.85), (s * 9.82, 3.95, -.5), (.1, .3, 17))
            rail2(m, (s * 9.9, 4.08, -9), (s * 9.9, 4.08, 8), 1.0, posts=2.1)
            for k, z in enumerate(range(-18, 12, 4)):
                with m.place((s * (X - .02), 0, z), -90 * s):
                    pit = -9 < z < 8; y = -1.2 if pit else 0
                    with m.at((0, 3.15 if pit else 2.9, 0)): lightboxes(m, 3.3, .4, 4, e=2.4)
                    top = 2.85 if pit else 2.6
                    kind = (k + (s > 0)) % 3
                    if kind == 0:
                        bulkhead(m, 3.4, top - y, k * 2 + s + 9, HULLG2, y)
                        with m.at((0, y + (1.9 if pit else 1.5), .05)): monitor(m, 1.5, .9, k + (s > 0), d=.1, t=.08, frame=HULLG3)
                    elif kind == 1:
                        bulkhead(m, 3.4, top - y, k * 2 + s + 9, HULLG2, y, False)
                        for j in (-1, 0, 1):
                            with m.at((j * 1.05, y + (1.9 if pit else 1.4), .05)):
                                bezel(m, HULLG3, .8, 1.5, .05, .06, .02, b=0); keys2(m, (0, 0, .01), .8, 1.5, (0, 0, 1), (0, 1, 0), 1.2, 1.0)
                    else: bulkhead(m, 3.4, top - y, k * 2 + s + 9, HULLG2, y)
                nn = unit((-s * 4.4, -5.5, 0)); upv = (s * -5.5, 4.4, 0)
                if maid:
                    with onwall(m, np.array([s * 8.4, 6.08, z]) + nn * .02, nn, upv): skylight(m, 2.8, 3.0)
                elif pit:
                    with onwall(m, np.array([s * 8.3, 6.16, z]) + nn * .02, nn, upv):
                        m.box(HULLG3, (0, 0, .05), (3.0, 2.6, .1), skip='-z')
                        if k % 2: m.rect(M_('vent', '#55534f', .6, .2, tile=1.0, wear=0), (0, 0, .105), 2.6, 2.2)
                        else:
                            with m.at((0, 0, .1)): schematic_lines(m, 2.6, 1.2, k + s * 7, n=10, t=.04, e=1.6)
                else:
                    with onwall(m, np.array([s * 8.75, 5.8, z]) + nn * .02, nn, upv):
                        m.box(HULLG3, (0, 0, .05), (3.0, 3.6, .1), skip='-z')
                        m.rect(M_('vent', '#55534f', .6, .2, tile=1.0, wear=0), (0, .6, .105), 2.6, 1.8)
                        with m.at((0, -1.1, .1)): lightboxes(m, 2.6, .36, 3, e=1.8)
        m.ceil(WALL2, -6, Z0, 6, Z1, H, cell=2)
        for z in range(-20, 12, 4): m.box(RIB, (0, H - .25, z), (11.4, .5, .5), .03)
        for z in range(-18, 12, 4):
            with onwall(m, (0, H - .02, z), (0, -1, 0), (0, 0, 1)):
                if maid:
                    for i in (-1, 0, 1):
                        with m.at((i * 3.4, 0, 0)): skylight(m, 2.6, 2.8, e=1.2)
                else:
                    for s in (-1, 1):
                        with m.at((s * 3.4, 0, 0), (0, 0, 90)): lightboxes(m, 2.8, .5, 3, '#fff0ea', 2.0)
                    m.box(HULLG3, (0, 0, .06), (4.4, 3.2, .12), skip='-z')
                    m.rect(M_('greeble', '#55534f', .6, .3, tile=2.5), (0, 0, .125), 4.0, 2.8)
        for s in (-1, 1):
            pipes(m, (s * 5.2, H - .75, Z0), (s * 5.2, H - .75, Z1), 3, .1, side=(-s, 0, 0), seed=s + 5, mats=[steel('#77746f', .45), HULLG3, HULLG2])
            for z in (-14, -2, 10):
                m.cyl(HULLG3, (s * 5.6, 6.9, z), .15, .2, 10); m.ball(RED, (s * 5.6, 6.9, z), .16, n=10)
                m.lamp((s * 5.6, 6.8, z), '#ff2010', 1.2, 4, k=.6, soft=.7)
        if not maid:
            portal(m, 8.0); portal(m, -9.6)
    for s in (-1, 1):
        m.light((s * 10.6, 3.1, -20), '#ffe0d4', 1.5, 9, (s * 10.6, 3.1, 11), fall=.15, dir=(-s, -.5, 0), cone=160, size=.3, pri=2, name='bandL' if s > 0 else 'bandR')
        m.light((s * 3.4, 7.4, -16), '#d0dcf0' if maid else KEY, 1.2 if maid else 1.6, 13, (s * 3.4, 7.4, 10), fall=.06, dir=(0, -1, 0), cone=130, size=.6, pri=2)
        m.light((s * 6.5, 1.3, -7), '#ffb070', .45, 2.5, (s * 6.5, 1.3, 6), ch=2, fall=1)
        m.light((s * 5, 5, -10), '#ff3020', .8, 12, ch=4, pri=3); m.light((s * 5, 5, 6), '#ff3020', .8, 12, ch=4, pri=3)
    for z, i in ((8, 14), (-2, 9), (-13, 9)): m.light((0, 5.5, z), KEY, .8, 10, fall=.08, dir=(0, -1, 0), cone=120, size=1, real=i, range=16, name=f'key{z}', pri=2)


def build_bridge(maid=False):
    L = layout('bridge')
    def f(m):
        m.minfeat = .12
        hall(m, maid); front_bay(m, maid); side_stations(m, L); command(m, L); rental(m); rear(m, maid); timpani(m)
        for v in range(3): m.proto(f'st{v}', station(v))
        m.proto('pit', lambda q: desk2(q, 1.6, HULLG, 3, screen=False))
        k = 0
        for s in (-1, 1):
            off = -1 if s > 0 else 0
            for i in range(9):
                z = -6 + off + i * 1.7
                if z > 6.6: break
                m.put(f'st{(k * 7 + i) % 3}', (s * 7.15, 0, z), -90 * s); k += 1
            for i in range(9): m.put('pit', (s * 10.2, -1.2, -8 + i * 1.85), -90 * s)
            rail2(m, (s * 8.05, 0, -9), (s * 8.05, 0, 7.6 if not maid else 8), 1.0, posts=2.4, n=1)
        m.proto('island', lambda q: island(q, 1)); m.proto('island2', lambda q: island(q, 3))
        for i, (x, z) in enumerate(ISLANDS): m.put('island2' if i % 2 else 'island', (x, 0, z), 90)
        m.label('motto', (0, 7.2, -21.95), 7, .6)
        m.label('crest', (-7.0, 1.5, -21.88), 1.3, 1.3); m.label('safety', (7.0, 1.6, -21.88), 1.0, .7)
        r = random.Random(3)
        for i in range(12): m.stain(r.choice(['scuff', 'grime', 'stain']), (r.choice((-1, 1)) * r.uniform(2.8, 6), 0, r.uniform(-16, 12)), r.uniform(1.5, 3), a=.18)
        m.clutter += 20
    export_set(f, 'bridgemaid' if maid else 'bridge', reach=2.0, cell=1.2, strength=.85, compact=.001)


def build_bridgemaid(): build_bridge(True)
