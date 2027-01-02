"""The bridge of Spaceball One, and its refit inside Mega Maid."""
from furn import *

WALL = wallm('#8e8a86', tile=3.2, grime=.3)
WALL2 = wallm('#76736f', tile=2.6, grime=.35)
RIB = paint('#6a6764', .5, wear=.5, grime=.35)
FLOOR = deckm('#55534f', rough=.3, metal=.15, tile=4, grime=.12)
FLOOR2 = deckm('#46443f', rough=.25, metal=.2, tile=4, grime=.12)
STRIP = lamp('#ffe8ec', 3.2, 1)
COOL = lamp('#e4e8ff', 2.6, 1)
RED = glow('#ff2a18', 4, chan=4)
SEAT = hide('#7a7c80')
ISLANDS = [(-3.9, -7.0), (3.9, -7.0), (-3.9, -0.6)]


def lightband(m, a, b, y, h=.32, seg=1.2, normal=(0, 0, 1), mt=STRIP):
    """The run of frosted light boxes that rings the hall."""
    a, b = np.asarray(a, float), np.asarray(b, float); L_ = np.linalg.norm(b - a); n = max(1, round(L_ / seg)); d = (b - a) / L_
    nn = np.asarray(normal, float)
    for i in range(n):
        c = a + d * (i + .5) * L_ / n
        m.rect(mt, np.array([c[0], y, c[1]]) + nn * .03, L_ / n - .08, h, nn)
    c = (a + b) / 2
    with m.at(M=look((c[0], y, c[1]), nn)):
        m.box(RIB, (0, h / 2 + .05, .06), (L_, .1, .14)); m.box(RIB, (0, -h / 2 - .05, .06), (L_, .1, .14))


def station(v):
    def f(m):
        console(m, 1.6, PALE, v)
        with m.at((0, 0, .95), (0, 180, 0)): stool(m, SEAT)
        if v == 1: mug(m, (.6, 1.25, -.25))
        if v == 2: papers(m, (-.5, 1.25, -.25), 2, 3, .05)
    return f


def rib(m, z, s, X=11.5, H=8.):
    """One great angled frame of the hall."""
    pts = [(s * (X + .2), -1.2), (s * (X - .5), -1.2), (s * (X - .5), 3.2), (s * 8.6, 6.2), (s * 5.5, H - .5), (s * 5.5, H + .2), (s * 9.2, 6.8), (s * (X + .2), 3.6)]
    m.ext(RIB, pts, .5, (0, 0, z), plane='xy', mid=True, b=.04)


def coffee_machine(m):
    """Mister Mocha, on a shelf at the origin."""
    body = gloss('#3a2a22', .3)
    m.box(body, (0, .03, 0), (.36, .06, .3), .01); m.box(body, (0, .28, -.1), (.34, .5, .1), .02); m.box(body, (0, .5, 0), (.36, .14, .3), .02)
    m.box(CHROME, (0, .5, .152), (.3, .08, .01)); m.label('mocha', (0, .5, .16), .28, .07)
    m.lathe(glass('#2a1408', rough=.05), [(0, .06), (.09, .06), (.11, .14), (.07, .24), (.08, .27)], 14, (0, 0, .04))
    m.torus(BLACK, (.12, .17, .04), .05, .012, 10, 4, axis='z')
    m.box(glow('#ff4020', 3, chan=5), (.12, .03, .155), (.03, .02, .01))
    for i in range(3): mug(m, (.3 + i * .1 - (0 if i < 2 else .15), 0 if i < 2 else 0, .02 if i < 2 else -.1))


def front_bay(m, maid):
    # faceted window wall
    P = [(-9.5, 12.5), (-6.5, 14.6), (-2.3, 15.6), (2.3, 15.6), (6.5, 14.6), (9.5, 12.5)]
    y0, y1 = 1.15, 6.0
    with m.shell():
        for i in range(5):
            a, b = np.array(P[i]), np.array(P[i + 1]); d = b - a; L_ = np.linalg.norm(d); n = np.array([d[1], -d[0]]) / L_   # inward
            lean = -n * .9
            A0, B0 = (a[0], y0, a[1]), (b[0], y0, b[1]); A1, B1 = (a[0] + lean[0], y1, a[1] + lean[1]), (b[0] + lean[0], y1, b[1] + lean[1])
            m.wall(WALL2, b, a, 0, y0)
            # header above the glass
            m.face(WALL, B1, A1, (a[0], 8.2, a[1]), (b[0], 8.2, b[1]))
            c = (a + b) / 2; yaw = deg(math.atan2(n[0], n[1]))
            with m.place((c[0], 0, c[1]), yaw):
                # sill console
                m.profile(GREY, [(0, 0), (.55, 0), (.7, .95), (.7, 1.05), (0, y0 + .1)], -L_ / 2, L_ / 2)
                up = unit((0, .2, -.7)); nn = (0, -up[2], up[1])
                keypad(m, (0, 1.158, .36), L_ - .6, .5, nn, up)
                m.rect(STRIP, (0, .08, .575), L_ - .2, .06)
                # window frame
                tilt = -deg(math.atan2(.9, y1 - y0)); hh = math.hypot(.9, y1 - y0)
                with m.at((0, (y0 + y1) / 2, -.45), (tilt, 0, 0)):
                    r = .5; w2, h2 = L_ / 2, hh / 2
                    outer = [(-w2 - .05, -h2 - .05), (w2 + .05, -h2 - .05), (w2 + .05, h2 + .05), (-w2 - .05, h2 + .05)]
                    inner = rrect(L_ - .5, hh - .4, r, 4)
                    m.ring(RIB, outer, inner, .5, (0, 0, -.25), b=.03)
                    m.ring(GREY3, rrect(L_ - .46, hh - .36, r, 4), rrect(L_ - .62, hh - .52, r * .9, 4), .6, (0, 0, -.3))
                if i != 2:
                    for k in range(int(L_ / .9)):
                        m.rect(STRIP, (-L_ / 2 + (k + .5) * L_ / int(L_ / .9), 6.75, .02 - .0), .8, .3)
                    m.box(RIB, (0, 6.75, -.5), (L_, .5, 1.0))
                    lamps(m, (-L_ / 2 + .4, 7.4, -.2), (L_ / 2 - .4, 7.4, -.2), 10, .08, ('#ff3020', '#ff6040', '#ffb040'), 2, i)
                    m.box(GREY3, (0, 7.4, -.5), (L_, .3, .58))
                else:
                    m.box(GREY3, (0, 6.75, -.45), (L_, 1.3, 1.0), .03)
                    m.screen('speedo', (0, 6.75, .07), 4.2, 1.0)
                    m.framebox(RIB, (0, 6.75, .05), 4.2, 1.0, .08, .1)
            m.beam(RIB, (a[0], 0, a[1]), (a[0], y0, a[1]), .4, .4)
            m.beam(RIB, A0, A1, .45, .5)
        m.beam(RIB, (P[-1][0], 0, P[-1][1]), (P[-1][0], y1, P[-1][1]), .4, .4)
        # floor and ceiling of the bay
        fl = [(x, z) for x, z in P] + [(9.5, 12), (-9.5, 12)]
        m.add(g_poly([(x, 0, z) for x, z in fl], (0, 1, 0)), FLOOR)
        m.add(g_poly([(x, 8.1, z) for x, z in fl], (0, -1, 0)), WALL2)
    m.light((-6, .4, 14), '#ffd8e0', .8, 4, (6, .4, 14.6))
    m.light((-5, 4, 14.5), '#8aa8ff', .9, 9, (5, 4, 14.5))
    # command rail between two pedestals
    for s in (-1, 1):
        with m.place((s * 2, 0, 13.3), 180):
            pedestal(m, GREY, .85, 1.2, .65)
            for i in range(6): m.rect(M_('greeble', '#808286', .5, .3, tile=.6), (-.3 + i * .12, .45, .235), .08, .6)
    m.rod(CHROME, (-1.6, 1.05, 13.1), (1.6, 1.05, 13.1), .045, n=10)
    m.rod(CHROME, (-1.6, .95, 13.25), (1.6, .95, 13.25), .025, n=8)


def housing(m, w, h):
    """Angled cheeks and a duct to the ceiling, so a cabinet belongs to the room."""
    for s in (-1, 1):
        m.ext(RIB, [(s * w / 2, 0), (s * (w / 2 + .45), 0), (s * (w / 2 + .45), h * .45), (s * (w / 2 + .1), h + .25), (s * w / 2, h + .25)], 1.0, (0, 0, -.5), plane='xy', b=.03)
        m.rect(STRIP, (s * (w / 2 + .22), h * .22, .51), .08, h * .36)
    m.box(RIB, (0, h + .12, 0), (w + .3, .25, 1.05), .03)
    m.taper(WALL2, (0, h + .2, -.1), (w * .8, 5.5, .7), (.6, .8))
    for i in (-1, 0, 1): m.rod(steel('#77736f'), (i * .3, h + .2, .3), (i * .3, 8, .3), .06)


def island(m, v=0):
    """A back-to-back pair of consoles standing free on the deck."""
    for s in (-1, 1):
        with m.place((0, 0, s * .4), 0 if s > 0 else 180): console(m, 2.2, PALE, v + (s > 0), top=1.35)
    m.box(GREY3, (0, 1.5, 0), (2.2, .3, .3), .03)
    for s in (-1, 1): lamps(m, (-1, 1.5, s * .155), (1, 1.5, s * .155), 16, .06, seed=v * 5 + s, normal=(0, 0, s))
    m.box(STRIP, (0, 1.66, 0), (2.0, .03, .1))


def side_stations(m, L):
    # coffee
    with m.place((-5.5, 0, 11.3), 180):
        m.box(GREY, (0, 1.4, 0), (2.4, 2.8, .8), .03)
        m.box(PALE, (0, 2.55, .42), (2.3, .36, .05), .01); m.label('mrMocha', (0, 2.55, .45), 2.0, .26)
        crt(m, (0, 1.95, .4), 1.1, .62, 1, 4, d=.05)
        for s in (-1, 1): keypad(m, (s * .9, 1.95, .406), .3, .7, (0, 0, 1), (0, 1, 0))
        m.box(GREY3, (0, .97, .55), (1.4, .06, .4), .01)
        m.rect(DARK, (0, 1.3, .405), 1.3, .6)
        with m.at((0, 1.0, .56)): coffee_machine(m)
        keypad(m, (0, .6, .406), 1.8, .4, (0, 0, 1), (0, 1, 0))
        m.label('decaf', (-.85, 1.3, .41), .4, .3)
        housing(m, 2.4, 2.8)
    m.light((-5.5, 2.2, 10), '#ffc890', .7, 4)
    # radar and main viewer
    with m.place((5.5, 0, 11.3), 180):
        m.box(GREY, (0, 1.5, 0), (3.0, 3.0, .8), .03)
        m.box(PALE, (0, 2.8, .42), (2.9, .3, .05), .01); m.label('mrRadar', (0, 2.8, .45), 2.2, .22)
        m.framebox(GREY3, (0, 1.95, .4), 2.2, 1.3, .08, .08, b=.01); m.rect(DARK, (0, 1.95, .41), 2.2, 1.3)
        m.screen('main', (0, 1.95, .44), 2.2, 1.3)
        for s in (-1, 1):
            keypad(m, (s * 1.33, 1.95, .406), .2, 1.3, (0, 0, 1), (0, 1, 0))
        m.profile(GREY2, [(.4, .8), (.75, .85), (.75, .95), (.4, 1.15)], -1.4, 1.4)
        up = unit((0, .2, -.35)); keypad(m, (0, 1.056, .578), 2.6, .36, (0, -up[2], up[1]), up)
        m.rect(M_('vent', '#6a6c70', .5, .4, tile=.6), (0, .4, .406), 2.2, .5)
        housing(m, 3.0, 3.0)
        # jam oozing over the bezel
        with m.part('jam', (0, 2.62, .5), solo=True, noshadow=1):
            J = Mat('paint', '#8a0a24', .2, wear=0, grime=0, kind='coat'); r = random.Random(5)
            m.soft(J, (0, 2.6, .5), (2.3, .14, .08), .04)
            for i in range(16):
                x = -1.05 + i * .14 + r.uniform(-.04, .04); l = r.uniform(.15, .9) if abs(x) > .5 or i % 3 == 0 else r.uniform(.1, .35); q = r.uniform(.025, .05)
                m.tube(J, [(x, 2.6, .5), (x, 2.6 - l * .5, .5), (x + .01, 2.6 - l, .5)], [q * 1.3, q, q * .8], 6, flat=.5, up=(0, 0, 1))
                m.ball(J, (x + .01, 2.6 - l, .5), q * 1.3, (1, 1.3, .6), 8)
    m.light((5.5, 2.0, 10), '#70b0ff', .9, 4.5, ch=6)
    # corner fillers
    for s in (-1, 1):
        with m.place((s * 8.4, 0, 9.5), -90 * s):
            cabinet(m, 1.8, 2.6, .7, GREY2, 'mrSnack' if s > 0 else 'mrFiles', None, .9, .6, 1.7, 2 + s)
        with m.place((s * 7.6, 0, 11.6), 180 + s * 30):
            m.box(GREY2, (0, 1.2, 0), (1.0, 2.4, .6), .03); keypad(m, (0, 1.5, .306), .8, 1.2, (0, 0, 1), (0, 1, 0))


def command(m, L):
    mk_ = L['marks']
    for k in ('seat', 'seat2'):
        with m.onmark(mk_[k]):
            chair(m, hide('#3c3e42'), CHROME, .46, .6, .85, True, True)
            m.box(paint('#b02020', .5), (0, .56, .1), (.5, .02, .06))  # seat belt
    # emergency brake beside the first seat
    with m.place((-3.25, 0, 4.3), 90):
        m.profile(GREY3, [(-.25, 0), (.2, 0), (.2, .85), (.25, .9), (.25, .95), (-.1, 1.12), (-.25, 1.12)], -.25, .25, b=.015)
        up = unit((0, .17, -.35)); n = np.array([0, -up[2], up[1]]); c = np.array([0, 1.035, .075])
        m.label('estop', c + n * .008 + (0, 0, 0) - up * .06, .44, .24, n, up)
        m.cyl(CHROME, (-.14, 1.12, -.17), .06, .04, 10); m.ball(glow('#ff2010', 4, chan=4, kind='pulse'), (-.14, 1.16, -.17), .05, (1, 1.3, 1), 10, half=True)
        with m.part('brake', (.12, 1.12, -.17), solo=True):
            m.rod(CHROME, (.12, 1.1, -.17), (.12, 1.42, -.1), .018); m.ball(gloss('#d01818'), (.12, 1.44, -.1), .05, n=10)
    # cancellation panel
    with m.part('cancelBase', (2.6, 0, -2.1), solo=True), m.place((2.6, 0, -2.1), 0):
        m.profile(GREY, [(-.3, 0), (.25, 0), (.25, .85), (.32, .92), (.32, .98), (-.15, 1.2), (-.3, 1.2)], -.4, .4, b=.015)
        a, b = np.array([0, .98, .32]), np.array([0, 1.2, -.15]); up = unit(b - a); n = np.array([0, -up[2], up[1]]); c = (a + b) / 2; ln = np.linalg.norm(b - a)
        with m.at(M=look(c, n, up)):
            m.rect(DARK, (0, 0, .005), .7, ln - .06)
            m.label('cancelIn', (0, .12, .01), .6, .14)
            m.cyl(CHROME, (-.14, -.06, 0), .09, .03, 14, axis='z'); m.cyl(glow('#ff3020', 2.5, chan=2), (-.14, -.06, .03), .07, .04, 14, axis='z')
            m.label('ooo', (.2, -.06, .03), .24, .28)
            with m.part('cancel', (0, ln / 2 - .02, .02), solo=True):
                m.box(GREY2, (0, 0, .06), (.74, ln - .02, .1), .01)
                m.label('cancelOut', (0, 0, .115), .6, .3)
        m.rect(M_('vent', '#6a6c70', .5, .4, tile=.5), (0, .4, .256), .5, .4)


def rental(m):
    with m.place((-8.5, 0, -13), 90):
        w, h, d = 4.2, 3.0, .7
        m.box(GREY, (0, h / 2, -.3), (w, h, .1)); m.box(GREY, (0, .4, 0), (w, .8, d), .02); m.box(GREY, (0, h - .25, 0), (w, .5, d), .02)
        for s in (-1, 0, 1): m.box(GREY, (s * (w / 2 - .06), 1.6, 0), (.12, 1.8, d))
        m.label('mrRental', (0, h - .25, d / 2 + .01), 2.4, .3)
        T_ = full('tapes', rough=.5, tile=.7)
        for s in (-1, 1):
            cx = s * w / 4
            m.rect(T_, (cx, 2.15, .1), 1.9, .7, uv=(s * .3, 0, s * .3 + 2.7, 1))
            m.rect(T_, (cx, 1.15, .1), 1.9, .7, uv=(s * .7, 0, s * .7 + 2.7, 1))
            m.box(GREY3, (cx, 1.52, .1), (1.95, .04, .4))
            for i in range(6):
                k = i + (6 if s > 0 else 0)
                with m.at((cx - .78 + i * .31, 1.67, .2), (-10, 0, 0)):
                    m.box(BLACK, (0, 0, 0), (.17, .27, .04)); m.label('tape', (0, 0, .025), .16, .26, v=k)
            m.rect(lamp('#fff0d0', 2, 1), (cx, 2.49, .2), 1.8, .1, (0, -1, 0), (0, 0, 1))
            with m.part('rental' + ('L' if s > 0 else 'R'), (cx, 2.5, .3), solo=True):
                m.box(M_('ribs', '#8a8c90', .5, .3, tile=.8), (cx, 1.65, .3), (1.98, 1.7, .04))
                m.box(GREY3, (cx, .83, .32), (1.98, .06, .06))
        keypad(m, (0, .45, d / 2 + .006), 3.6, .4, (0, 0, 1), (0, 1, 0))
    m.light((-7.6, 2.3, -13), '#ffe8c8', .9, 4.5)
    # the viewing set beside it
    with m.place((-8.5, 0, -16.4), 90):
        cabinet(m, 1.9, 2.7, .7, GREY, 'mrVideo', 'tv', 1.4, .95, 1.75)
        m.box(BLACK, (0, 1.12, .4), (.6, .1, .3)); m.rect(glow('#40ff80', 2, chan=2), (.15, 1.12, .555), .15, .03)


def timpani(m):
    with m.part('drums', (-5.4, 0, -10), solo=True):
        for dz, r in ((-.5, .42), (.5, .36)):
            with m.at((-5.4, 0, -10 + dz)):
                cu = Mat('brushed', '#c87840', .3, 1, wear=.1, grime=.1)
                m.lathe(cu, [(r * math.sin(t), .95 - r * .9 * math.cos(t)) for t in np.linspace(.05, math.pi / 2, 8)], 20)
                m.cyl(soft('leather', '#e8dcc0'), (0, .95, 0), r, .02, 20); m.torus(CHROME, (0, .96, 0), r, .02, 20, 5)
                for i in range(3):
                    a = i * TAU / 3; m.rod(CHROME, (math.cos(a) * r * .8, .8, math.sin(a) * r * .8), (math.cos(a) * r, 0, math.sin(a) * r), .02)
        with m.place((-6.4, 0, -10), 90): stool(m, hide('#222222'), back=False)


def rear(m, maid):
    """Back wall, blast door, corridor and the upper gallery."""
    Z = -22
    with m.shell():
        holes = [(-1.6, 1.6, 0, 2.75)]
        for s_ in (-1, 1): m.ext(WALL, [(s_ * 1.6, 2.75), (s_ * 1.6, 2.75 - .576), (s_ * (1.6 - .576), 2.75)], .05, (0, 0, Z - .05), plane='xy')
        if maid: holes += [(x - .8, x + .8, 3, 5.5) for x in (-6, -2, 2, 6)]
        m.wall(WALL, (-11.5, Z), (11.5, Z), 0, 8.2, [(a + 11.5, b + 11.5, c, d) for a, b, c, d in holes])
        # corridor behind the door
        m.room(-2, -28, 2, Z, 3.0, FLOOR2, WALL2, WALL2, {'n': [(-2, 2, 0, 3)]})
        m.rect(litm('grid', '#c8dcff', 2.2, tile=1.2, chan=1), (0, 1.6, -27.95), 2.6, 2.0)
        for s in (-1, 1): m.rect(COOL, (s * 1.98, 1.5, -25), 4, .15, (-s, 0, 0))
    m.light((0, 1.8, -25), '#b0c8ff', 1.6, 7, ch=7)
    with m.place((0, 0, Z), 0):
        blastdoor(m, 'door', 3.2, 2.75, M_('ribs', '#6a6c70', .5, .4, tile=1.2), RIB, .5, 'chamfer')
        for s in (-1, 1):
            m.rect(M_('vent', '#707378', .5, .4, tile=1.0), (s * 3.2, 1.3, .02), 1.6, 2.2)
            m.framebox(RIB, (s * 3.2, 1.3, 0), 1.6, 2.2, .1, .1)
            keypad(m, (s * 2.15, 1.4, .02), .2, .4, (0, 0, 1), (0, 1, 0))
    # gallery
    m.bx(FLOOR2, -9.5, 2.8, Z, 9.5, 3.0, -17, .02)
    m.box(RIB, (0, 2.85, -16.98), (19, .3, .12))
    m.rect(STRIP, (-1, 2.78, -17.3), 16, .12, (0, -1, 0), (0, 0, 1))
    railing(m, (-9, 3, -17.05), (7, 3, -17.05), 1.05, steel('#9a9ea4', .4), 2)
    for x in (-6.5, -2.4, 2.4, 6.5): m.box(RIB, (x, 1.4, -17.3), (.3, 2.8, .3), .03)
    with m.place((8, 0, -10), 180): stairs(m, 1.9, 3.0, 7.0, M_('tread', '#707378', .45, .5, tile=1), 15)
    m.light((-7, 2.5, -18), '#fff0f0', .8, 5, (7, 2.5, -18))
    m.light((-7, 6.5, -19.5), '#e0e8ff', 1.0, 7, (7, 6.5, -19.5))
    if maid:
        m.label('area', (0, 2.85, -16.9), 2.4, .26)
        for i, x in enumerate((-6, -2, 2, 6)):
            with m.place((x, 3, Z), 0): pod_bay(m, i + 1)
        for x in (-8, -4, 0, 4, 8): m.rect(M_('vent', '#707378', .5, .4, tile=.8), (x, 4.2, Z + .02), 1.0, 1.0)
    else:
        for i, x in enumerate((-6, -2, 2, 6)):
            with m.place((x, 3, Z + .4), 0): cabinet(m, 2.4, 2.6, .7, GREY2, ['mrNav', 'mrZoo', 'mrCircus', 'mrMall'][i], None, 1.3, .8, 1.6, i + 1)
        lightband(m, (-9, Z), (9, Z), 6.4)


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
    with m.part(f'pod{i}', (0, 0, -1.2), solo=True):
        with m.at():
            # capsule interior seen through the hatch
            m.add(g_cyl(1.15, 2.2, 16, caps=False).flip(), paint('#b8bcc0', .5), T(0, 1.2, -.15) @ RX(-90))
            m.add(g_disc(1.15, 16), paint('#a0a4a8', .5), T(0, 1.2, -2.3) @ RX(90))
            m.floor(FLOOR2, -.9, -2.3, .9, -.1, .01)
            with m.at((0, 0, -1.5)): chair(m, hide('#8a2a20'), CHROME, .46, .55, .8, True, True)
            keypad(m, (0, 1.9, -2.28), .8, .4, (0, 0, 1), (0, 1, 0))
            m.rect(lamp('#ffe8d0', 2.5, 1), (0, 2.3, -1.2), .5, 1.0, (0, -1, 0), (0, 0, 1))
    with m.part(f'hatch{i}', (0, 0, -.12), solo=True):
        m.ext(GREY, m.arch(1.56, 2.45, 'round', 10), .1, plane='xy', b=.02)
        m.cyl(CHROME, (0, 1.6, .1), .28, .03, 16, axis='z'); m.cyl(glass('#101820'), (0, 1.6, .12), .22, .03, 16, axis='z')
        m.torus(paint('#c08020'), (0, 1.0, .14), .18, .025, 12, 5, axis='z')


def hall(m, maid):
    X, H, Z0, Z1 = 11.5, 8.0, -22, 12.5
    with m.shell():
        # main deck and sunken pits
        m.floor(FLOOR, -8, -9, 8, 8, 0, cell=.7)
        m.floor(FLOOR, -X, Z0, X, -9, 0); m.floor(FLOOR, -X, 8, X, 12, 0)
        m.floor(FLOOR2, -2.2, -21.5, 2.2, 12.5, .006, cell=1)
        for s in (-1, 1):
            m.box(RIB, (s * 2.25, .01, -4.5), (.08, .02, 34), skip='-y')
            x0, x1 = sorted((s * 8, s * X))
            m.floor(M_('grate', '#55585c', .5, .5, tile=1.5), x0, -9, x1, 8, -1.2)
            if s > 0: m.wall(WALL2, (8, -9), (8, 8), -1.2, 0); m.wall(WALL2, (8, 8), (X, 8), -1.2, 0); m.wall(WALL2, (X, -9), (8, -9), -1.2, 0)
            else: m.wall(WALL2, (-8, 8), (-8, -9), -1.2, 0); m.wall(WALL2, (-X, 8), (-8, 8), -1.2, 0); m.wall(WALL2, (-8, -9), (-X, -9), -1.2, 0)
            # outer wall, sloped shoulder, ceiling
            def Q(p, q, r_, t, mt):
                if s > 0: m.face(mt, p, q, r_, t, cell=1.2)
                else: m.face(mt, q, p, t, r_, cell=1.2)
            Q((s * X, -1.2, Z0), (s * X, -1.2, Z1), (s * X, 3.6, Z1), (s * X, 3.6, Z0), WALL)
            Q((s * X, 3.6, Z0), (s * X, 3.6, Z1), (s * 6, H, Z1), (s * 6, H, Z0), WALL2)
            m.add(g_poly([(s * 9.5, 0, Z1), (s * X, 0, Z1), (s * X, 3.6, Z1), (s * 9.5, 5.2, Z1)], (0, 0, -1)), WALL)
            m.add(g_poly([(s * 9.5, 5.2, Z1), (s * 6, H, Z1), (s * 6, 8.2, Z1), (s * 9.5, 8.2, Z1)], (0, 0, -1)), WALL)
            for z in range(-20, 12, 4): rib(m, z, s)
            lightband(m, (s * X, Z0 + .5), (s * X, Z1 - .5), 3.2, .36, 1.3, (-s, 0, 0))
            lightband(m, (s * 9.6, Z0 + .5), (s * 9.6, Z1 - .5), 5.0, .3, 1.3, (-s, 0, 0))
            m.box(RIB, (s * 10.0, 5.0, -4.75), (.8, .5, 34))
            # upper gallery walkway along the shoulder
            m.box(RIB, (s * 10.6, 4.0, -.5), (1.2, .15, 17))
            railing(m, (s * 10.05, 4.05, -9), (s * 10.05, 4.05, 8), .9, steel('#80848a'), 2.1)
            for k, z in enumerate(range(-18, 10, 4)):
                with m.place((s * (X - .02), 0, z), -90 * s):
                    y = .6 if -9 < z < 8 else 1.3
                    if k % 3 == 0: crt(m, (0, y + .6, 0), 1.6, 1.0, k + (s > 0), d=.06); keypad(m, (0, y - .3, .01), 2.4, .5, (0, 0, 1), (0, 1, 0))
                    elif k % 3 == 1:
                        for j in (-1, 0, 1): keypad(m, (j * 1.0, y + .3, .01), .8, 1.6, (0, 0, 1), (0, 1, 0))
                    else:
                        m.rect(M_('greeble', '#6a6d72', .55, .4, tile=2), (0, y + .2, .01), 3, 2.2)
                        pipes(m, (-1.7, y - .6, .15), (1.7, y - .6, .15), 3, .07, seed=k)
                # shoulder panels
                nn = unit((-s * 4.4, -5.5, 0)); c = np.array([s * 8.75, 5.8, z])
                if maid: m.rect(litm('grid', '#a8d0ff', 1.6, tile=2.4, chan=1), c + nn * .03, 3.0, 3.4, nn, (s * -5.5, 4.4, 0))
                elif k % 2: m.rect(M_('vent', '#606368', .6, .3, tile=1.2), c + nn * .03, 2.6, 2.0, nn, (s * -5.5, 4.4, 0))
                else: lamps(m, c + nn * .03 + (0, 0, -1.4), c + nn * .03 + (0, 0, 1.4), 12, .1, ('#ff3020', '#ff5030', '#ffb040', '#e0e8ff'), 2, k * 3 + s, nn)
        m.ceil(WALL2, -6, Z0, 6, Z1, H, cell=1.5)
        for z in range(-20, 12, 4): m.box(RIB, (0, H - .25, z), (11.4, .5, .5), .03)
        for z in range(-18, 12, 4):
            if maid:
                m.rect(litm('grid', '#b0d4ff', 1.8, tile=3, chan=1), (0, H - .03, z), 9, 3.2, (0, -1, 0), (0, 0, 1))
            else:
                for s in (-1, 1): m.rect(COOL, (s * 3.5, H - .03, z), .5, 3.0, (0, -1, 0), (0, 0, 1))
                m.rect(M_('greeble', '#55585c', .6, .4, tile=3), (0, H - .03, z), 4, 3.2, (0, -1, 0), (0, 0, 1))
        for s in (-1, 1):
            pipes(m, (s * 5.2, H - .7, Z0), (s * 5.2, H - .7, Z1), 3, .1, side=(-s, 0, 0), seed=s + 5)
            for z in (-14, -2, 10):
                m.cyl(GREY3, (s * 5.6, 6.9, z), .15, .2, 8); m.ball(RED, (s * 5.6, 6.9, z), .16, n=10)
                m.lamp((s * 5.6, 6.8, z), '#ff2010', 1.6, 4, k=.8, soft=.7)
    for s in (-1, 1):
        m.light((s * 10.5, 3.2, -20), '#ffe4e8', 1.6, 8, (s * 10.5, 3.2, 11), pri=2)
        m.light((s * 3.5, 7.2, -16), '#e8e4f0', .8, 11, (s * 3.5, 7.2, 10), pri=2)
        m.light((s * 6.6, 1.3, -7), '#ffb070', .5, 2.5, (s * 6.6, 1.3, 6), ch=2)
        m.light((s * 5, 5, -10), '#ff2010', 2.5, 14, ch=4, pri=3); m.light((s * 5, 5, 6), '#ff2010', 2.5, 14, ch=4, pri=3)
    for z, i in ((8, 16), (-2, 10), (-13, 10)): m.light((0, 5.5, z), '#f0ecec', .9, 9, real=i, range=16)


def build_bridge(maid=False):
    L = layout('bridge')
    def f(m):
        m.minfeat = .12
        hall(m, maid); front_bay(m, maid); side_stations(m, L); command(m, L); rental(m); rear(m, maid); timpani(m)
        for v in range(3): m.proto(f'st{v}', station(v))
        m.proto('pit', lambda q: console(q, 1.6, GREY, 3))
        # crew rows
        k = 0
        for s in (-1, 1):
            off = -1 if s > 0 else 0
            for i in range(9):
                z = -6 + off + i * 1.7
                if z > 6.6: break
                m.put(f'st{(k * 7 + i) % 3}', (s * 7.15, 0, z), -90 * s); k += 1
            for i in range(9): m.put('pit', (s * 10.2, -1.2, -8 + i * 1.85), -90 * s)
            railing(m, (s * 8.05, 0, -9), (s * 8.05, 0, 8), 1.0, steel('#8a8e94'), 2.4)
            m.label('hazard', (s * 7.9, .012, -.5), 17, .15, (0, 1, 0), (s, 0, 0))
        # free-standing islands break up the deck
        m.proto('island', lambda q: island(q, 1)); m.proto('island2', lambda q: island(q, 3))
        for i, (x, z) in enumerate(ISLANDS): m.put('island2' if i % 2 else 'island', (x, 0, z), 90)
        for s in (-1, 1):
            m.rect(lamp('#ffd0d8', 1.6, 1), (s * 2.32, .012, -4.5), 34, .04, (0, 1, 0), (s, 0, 0))
        # signage
        m.label('motto', (0, 7.2, -21.95), 7, .7)
        m.label('crest', (-7.5, 1.5, -21.95), 1.6, 1.6); m.label('safety', (6.2, 1.5, -21.95), 1.6, 1.1)
        m.label('deck', (0, .02, -12), 2.6, 2.6, (0, 1, 0), (0, 0, 1))
        r = random.Random(3)
        for i in range(14): m.stain(r.choice(['scuff', 'grime', 'stain']), (r.uniform(-6, 6), 0, r.uniform(-16, 12)), r.uniform(1.5, 3), a=.2)
        m.clutter += 20
    export_set(f, 'bridgemaid' if maid else 'bridge', reach=1.6, cell=1.0)


def build_bridgemaid(): build_bridge(True)
