"""The princess's getaway car: a white luxury space sedan with twin thruster pods and gullwing doors."""
from shape import *

WHITE = gloss('#eceae6', .22, wear=.12, grime=.12)
WHITE2 = gloss('#dcdad6', .28, wear=.15, grime=.18)
CHROME = chrome('#e0e2e6', grime=.05)
GOLD = gold('#e0b050', .22, grime=.05)
GLASS = glass('#120e0c', rough=.08)
DARK = dark('#141416')
SEAM = dark('#3a3a3c')
GUN = steel('#4a4c52', .4)
STEEL = steel('#a8acb2', .3)
HIDE = Mat('leather', '#a8866a', .55, wear=0, grime=.1, tile=.6, kind='soft')
HIDE2 = Mat('leather', '#6a4c3a', .6, wear=0, grime=.1, tile=.6, kind='soft')
CARPET = cloth('#4a3a30')
BLUE = '#70b0ff'

# half width, belly, beltline along z
body = curve([(-2.62, .86, -.50, .10), (-2.5, .95, -.58, .16), (-2.0, 1.0, -.62, .18), (-1.0, 1.02, -.64, .18), (.6, 1.02, -.64, .17),
              (1.4, 1.0, -.62, .12), (2.1, .93, -.58, .0), (2.5, .80, -.52, -.12), (2.68, .62, -.44, -.2)])
# roof height and half width of the greenhouse
roof = curve([(-2.3, .2, .5), (-1.9, .42, .5), (-1.4, .64, .5), (-.9, .72, .52), (.3, .72, .52), (.6, .66, .54), (1.0, .46, .6), (1.45, .2, .66), (1.6, .1, .68)])


def side(z, t):
    """Point on the +x flank of the lower body. t 0 belly centre .. 1 shoulder."""
    w, y0, y1 = body(z); h = y1 - y0
    a, b = SEC(t)
    return np.array([a * w, y0 + b * h, z])


SEC = curve([(0, 0, 0), (.25, .72, 0), (.38, .9, .05), (.5, .975, .2), (.7, 1.0, .5), (.88, .99, .84), (1, .94, 1)])


def deck(z, u):
    """Top of the lower body from centre (u=0) to shoulder (u=1)."""
    w, y0, y1 = body(z); e = side(z, 1)
    return np.array([e[0] * u, y1 + .07 * (1 - u * u) + .03 * math.sin(u * math.pi) * smooth((z - 1.2) / .6), z])


def house(z, t):
    """Greenhouse skin from roof edge (t=0) down to the shoulder (t=1)."""
    y, w = roof(z); e = side(z, 1) - (.02, 0, 0)
    # a gentle arch
    a = t * math.pi / 2
    k = 1 - math.cos(a); j = math.sin(a)
    k = lerp(t, k, .7); j = lerp(t, j, .7)
    return np.array([lerp(w, e[0], j), lerp(max(y, e[1]), e[1], k), z])


def top(z, u):
    y, w = roof(z); return np.array([w * u, y + .035 * (1 - u * u), z])


def pod(m):
    """One thruster pod on the +x side."""
    cx, cy, r, z0, z1 = .66, .30, .34, -2.72, -1.25
    with m.at((cx, cy, z0), (90, 0, 0)):
        L_ = z1 - z0
        prof = [(r * .62, .02), (r * .7, -.03), (r * .86, -.04), (r * .97, .02), (r, .12), (r, L_ - .12), (r * .97, -.02 + L_), (r * .86, L_ + .04), (r * .7, L_ + .03), (r * .62, L_ - .02)]
        m.lathe(WHITE, prof, n=32, sharp=60)
        # perforated rings and cores at both ends
        for end, sgn in ((0, -1), (L_, 1)):
            with m.at((0, end, 0), (180 if sgn < 0 else 0, 0, 0)):
                m.lathe(GUN, [(r * .64, .0), (r * .6, -.12), (r * .5, -.2)], n=24)
                m.cyl(DARK, (0, -.2, 0), r * .55, .01, 20)
                nh = 16 if m.hi else 0
                for i in range(nh):
                    a = i * TAU / nh
                    m.cyl(DARK, (math.cos(a) * r * .8, .03, math.sin(a) * r * .8), .022, .016, 6)
                if sgn < 0:
                    for i in range(3):
                        a = i * TAU / 3 + .5; o = (math.cos(a) * .1, -.2, math.sin(a) * .1)
                        m.lathe(GUN, [(.07, 0), (.085, .12), (.1, .26), (.088, .26), (.06, .1)], 14, o)
                        m.cyl(glow(BLUE, 5, chan=1), (o[0], -.08, o[2]), .068, .01, 12)
                else:
                    m.lathe(WHITE2, [(.09, -.2), (.09, -.08), (.06, -.02), (0, .01)], 16)
                    if m.hi:
                        for i in range(18):
                            with m.at(rot=(0, i * 20, 0)): m.box(STEEL, (.14, -.12, 0), (.11, .01, .04), rot=(40, 0, 0))
        if m.hi:
            for y in (.45, 1.0): m.torus(SEAM, (0, y, 0), r, .006, 32, 4)
            m.torus(CHROME, (0, .14, 0), r, .012, 32, 5)
    m.lamp((cx, cy, z0 - .15), BLUE, .7, 1, (0, 0, -1), k=.9)
    m.lamp((cx, cy, z0 - .05), BLUE, .26, 1, (0, 0, -1), len=3.0, k=1)


def car(m):
    q = 1 if m.hi else .5
    N = lambda k: max(2, int(k * q))
    ZB, ZD0, ZD1, ZF = -1.35, -.45, .75, 1.5   # cabin rear, door rear, door front, cowl

    def flank(z0, z1, t0=0, t1=1, n=8, nt=10): return patch(lambda z, t: side(z, t), N(n), N(nt), (z0, z1), (t0, t1))

    for s in m.mirror():
        # lower body
        m.add(skin(flank(-2.62, ZD0, n=10), c=(0, -.2, -1.5)), WHITE)
        m.add(skin(flank(ZD1, 2.68, n=14), c=(0, -.2, 1.5)), WHITE)
        m.add(skin(flank(ZD0, ZD1, 0, .52, 4, 6), c=(0, -.2, 0)), WHITE)
        m.add(skin(patch(lambda u, z: deck(z, u), N(8), N(12), (0, 1), (ZF - .1, 2.68)), (0, 1, 0)), WHITE)
        m.add(skin(patch(lambda u, z: deck(z, u), N(6), N(8), (0, 1), (-2.62, ZB)), (0, 1, 0)), WHITE)
        # sill
        a = side(ZD0, .52); m.box(CHROME, (a[0] - .08, a[1], (ZD0 + ZD1) / 2), (.14, .03, ZD1 - ZD0))
        m.add(sweep([side(z, .4) + (-.03, -.02, 0) for z in (-2.0, -1.5, 1.5, 2.0)], [(.03, .02), (.08, .05), (.08, .05), (.03, .02)], 8, 3, e=3), WHITE2)
        # sculpted haunches over the hover pads
        for z in (1.75, -1.85):
            m.add(sweep([side(z + dz, .62) - (.12, 0, 0) for dz in (-.6, -.3, .3, .6)], [(.05, .03), (.17, .16), (.17, .16), (.05, .03)], m.n(12, 6), 3), WHITE)
        if m.hi:
            v = side(1.0, .72)
            with m.at(v - (.0, 0, 0), (0, 90, 0)): louvers(m, CHROME, DARK, .22, .16, 4, .02)
        if m.hi: m.tube(CHROME, [side(z, .5) + (.01, 0, 0) for z in np.linspace(-2.4, 2.4, 16)], .012, 5)

        # greenhouse: rear quarter with a window, fixed A pillar zone
        def win(z0, z1, t0=.1, t1=.9, inset=.06, n=5):
            # frame around a pane
            P = lambda a, b, c, d, nu=n, nv=4: patch(lambda z, t: house(z, t), N(nu), N(nv), (a, b), (c, d))
            o = (.8, .6, 0)
            for (a, b, c, d) in ((z0, z1, 0, t0), (z0, z1, t1, 1), (z0, z0 + inset, t0, t1), (z1 - inset, z1, t0, t1)):
                m.add(slabg(P(a, b, c, d, 3, 3), .03, o), WHITE)
            g = skin(P(z0 + inset, z1 - inset, t0, t1), o); g.P = g.P - g.N * .012
            m.add(g, GLASS)
        win(ZB, ZD0, .12, .88, .08)
        # rear fairing behind the quarter window
        m.add(skin(patch(lambda z, t: house(z, t), N(8), N(6), (-2.3, ZB)), (.8, .6, 0)), WHITE)
        # windscreen half, sweeping forward at the centre
        def ws(u, t):
            z0 = ZD1; z1 = ZF + .4 * (1 - u) ** 1.2
            z = lerp(z0, z1, t)
            inner = np.array([.16 + .02 * t, lerp(roof(z0)[0] + .02, deck(z1, .2)[1] + .01, t), z])
            outer = house(z, t ** 1.3)
            p = inner * (1 - u) + outer * u
            p[1] = lerp(inner[1], outer[1], u ** 2.2) + .03 * math.sin(u * math.pi)
            return p
        W_ = patch(ws, N(8), N(10))
        m.add(skin(W_, (.4, 1, .5)), GLASS)
        m.tube(WHITE, W_[:, -1], .035, 6)
        m.tube(WHITE, W_[-1], .03, 6)
        m.tube(WHITE, W_[0], .04, 6)
        # A pillar
        m.tube(WHITE, [house(ZD1 + .02, t) - (.02, .01, 0) for t in np.linspace(0, 1, 8)], .035, 6)
        m.tube(WHITE, [house(ZD0 - .01, t) - (.02, .01, 0) for t in np.linspace(0, 1, 8)], .03, 6)
        # fill under the A pillar
        m.add(skin(patch(lambda z, t: (side(z, 1) - (.02, .01, 0)) * (1 - t) + deck(z, .2) * t, 4, 2, (ZD1, ZF + .4)), (0, 1, 0)), WHITE2)

        # gullwing door
        hinge = house(.15, 0)
        with m.part('doorL' if s > 0 else 'doorR', tuple(hinge), solo=True):
            P = lambda a, b, c, d, nu=4, nv=4: patch(lambda z, t: house(z, t) - (.012, .008, 0), N(nu), N(nv), (a, b), (c, d))
            o = (.8, .6, 0); a0, a1 = ZD0 + .03, ZD1 - .03
            for (a, b, c, d) in ((a0, a1, 0, .12), (a0, a1, .9, 1), (a0, a0 + .07, .12, .9), (a1 - .07, a1, .12, .9)):
                m.add(slabg(P(a, b, c, d, 3, 3), .04, o), WHITE)
            g = skin(P(a0 + .07, a1 - .07, .12, .9, 5, 5), o); g.P = g.P - g.N * .015; m.add(g, GLASS)
            out, inn, rim = shell(flank(a0, a1, .54, 1, 5, 6), .07, (1, 0, 0))
            m.add(out, WHITE); m.add(inn, HIDE); m.add(rim, WHITE2)
            e = side(.15, .75); m.box(HIDE2, (e[0] - .1, e[1] - .05, .15), (.08, .06, .6), .02)
            h = side(-.2, .9); m.box(CHROME, (h[0] + .01, h[1], h[2]), (.03, .03, .16), .01)
        # crest decal goes on outside the mirror so text reads right
        # bonnet louvres and blister
        d = deck(2.25, .62)
        with m.at(d + (0, .0, 0), (-72, 0, 0)): louvers(m, WHITE2, DARK, .42, .26, 6, .03)
        b = deck(1.95, .72); m.ball(WHITE, b - (0, .02, 0), .16, (1, .45, 1.3), 16, half=True)
        # headlamp
        l = side(2.5, .82)
        with m.at(l + (-.1, -.02, .06), (0, 25, 0)):
            m.ext(CHROME, rrect(.42, .13, .06, 3), .08, (0, 0, -.04), plane='xy')
            m.ext(glow('#fff4e0', 3, chan=3), rrect(.36, .08, .04, 3), .09, (0, 0, -.04), plane='xy', caps=(False, True))
        m.lamp(l + (-.08, -.02, .16), '#fff0d8', .3, 3, (0, 0, 1), k=.4, soft=.6)
        # tail lamp
        m.box(glow('#ff3020', 2.5, chan=3), (.3, -.05, -2.64), (.06, .14, .03))
        pod(m)
        # hover pads
        for z in (1.7, -1.7):
            m.cyl(GUN, (.6, -.7, z), .2, .12, 16, r2=.24)
            m.cyl(glow(BLUE, 2.5, chan=1), (.6, -.705, z), .15, .01, 14)
        # seats
        cushion(m, HIDE, (.42, -.36, .05), (.52, .14, .52), .05)
        cushion(m, HIDE, (.42, -.02, -.22), (.5, .66, .14), .06, (-14, 0, 0))
        cushion(m, HIDE, (.42, .38, -.32), (.28, .18, .12), .05)
        cushion(m, HIDE, (.4, -.36, -.85), (.6, .14, .5), .05)
        cushion(m, HIDE, (.4, -.02, -1.15), (.6, .64, .14), .06, (-16, 0, 0))
        # inner cabin walls
        m.box(HIDE2, (.9, -.2, -.9), (.06, .7, .9)); m.box(HIDE2, (.9, -.2, 1.1), (.06, .7, .7))

    for s in (1, -1):
        c = side(.2, .76)
        with m.part('doorL' if s > 0 else 'doorR'):
            m.decal('crest', (s * (c[0] + .012), c[1], c[2]), .2, .2, (s, 0, 0))
            h = side(.45, .6); m.decal('script', (s * (h[0] + .02), h[1] + .01, .2), .5, .1, (s, -.25, 0))

    # end caps
    for z, n in ((2.68, 1), (-2.62, -1)):
        ring = [side(z, t) for t in np.linspace(0, 1, 10)] + [deck(z, u) for u in np.linspace(.9, 0, 5)]
        ring = np.array(ring + [p * (-1, 1, 1) for p in ring[-2:0:-1]])
        m.add(g_poly(ring, (0, 0, n)), WHITE)
    # nose grille with a gilded crest
    with m.at((0, -.32, 2.66)):
        m.ext(CHROME, rrect(.62, .24, .05, 3), .06, plane='xy', b=.01)
        with m.at((0, 0, .062)): louvers(m, CHROME, DARK, .54, .18, 5, .02)
        m.box(CHROME, (0, 0, .08), (.03, .2, .02))
    m.tube(CHROME, [side(z, .5) * (s, 1, 1) + (0, 0, .03) for s, zz in ((-1, np.linspace(2.2, 2.68, 6)), (1, np.linspace(2.68, 2.2, 6))) for z in zz], .035, 8)
    # bonnet ornament: a little crown in a ring
    o = deck(2.45, 0)
    m.rod(GOLD, o, o + (0, .06, 0), .012, n=6)
    m.torus(GOLD, o + (0, .12, 0), .06, .008, 16, 5, axis='z')
    m.ext(GOLD, [(-.035, -.02), (.035, -.02), (.04, .03), (.018, .005), (0, .04), (-.018, .005), (-.04, .03)], .012, o + (0, .115, 0), plane='xy', mid=True)

    # centre spine down the windscreen
    def spine(z):
        t = clamp((z - ZD1) / (ZF + .4 - ZD1))
        return lerp(roof(ZD1)[0] + .02, deck(ZF + .4, .2)[1] + .01, t)
    sp = [np.array([(-.2, spine(z) - .05, z), (-.17, spine(z) + .03, z), (.17, spine(z) + .03, z), (.2, spine(z) - .05, z)]) for z in np.linspace(ZD1 - .05, ZF + .45, N(10))]
    m.loft(WHITE, sp, sharp=40)
    with m.at((0, spine(.95) + .035, .95), (-66, 0, 0)): louvers(m, WHITE2, DARK, .28, .3, 6, .03)
    if m.hi: seam(m, CHROME, [(0, spine(z) + .035, z) for z in np.linspace(1.15, 1.9, 6)], .012)

    # roof with a sunroof opening
    R0, R1, RW = -.75, .15, .36
    def roofp(z0, z1, u0, u1, n=4):
        return patch(lambda u, z: top(z, u), N(6), N(n), (u0, u1), (z0, z1))
    m.add(slabg(roofp(R1, ZD1 + .02, -1, 1), .04, (0, 1, 0)), WHITE)
    m.add(slabg(roofp(ZB, R0, -1, 1), .04, (0, 1, 0)), WHITE)
    k = RW / .52
    m.add(slabg(roofp(R0, R1, k, 1), .04, (0, 1, 0)), WHITE); m.add(slabg(roofp(R0, R1, -1, -k), .04, (0, 1, 0)), WHITE)
    m.add(skin(patch(lambda u, z: top(z, u), N(6), N(8), (-1, 1), (-2.3, ZB)), (0, 1, 0)), WHITE)
    with m.part('roof', (0, .74, (R0 + R1) / 2), solo=True):
        m.add(slabg(roofp(R0 + .01, R1 - .01, -k + .02, k - .02), .03, (0, 1, 0)), WHITE2)
        m.ball(WHITE, top((R0 + R1) / 2, 0) - (0, .01, 0), .24, (1, .22, 1.3), 20, half=True)
    # dorsal dome and tail fin between the pods
    m.add(sweep([(0, .62, -1.0), (0, .66, -1.3), (0, .55, -1.8), (0, .3, -2.4)], [(.05, .03), (.3, .2), (.28, .2), (.2, .1)], m.n(16, 8), 4), WHITE)
    m.add(sweep([(0, .6, -1.7), (0, .42, -2.2), (0, .25, -2.6)], [(.12, .16), (.14, .14), (.16, .06)], 8, 3, e=4), WHITE2)

    # tail machinery
    with m.at((0, -.22, -2.62)):
        m.box(WHITE2, (0, 0, 0), (.62, .5, .06), .02)
        m.lathe(GUN, [(.12, 0), (.12, .12), (.08, .2), (.05, .28), (0, .3)], 16, (0, .05, 0), axis='-z')
        for s in (-1, 1):
            m.cyl(STEEL, (s * .2, .05, 0), .05, .1, 10, axis='-z')
            if m.hi: m.pipe(STEEL, [(s * .2, .05, -.08), (s * .2, -.12, -.1), (s * .08, -.12, -.1)], .02, n=5)
        nozzle(m, (0, -.2, -.12), .08, .12, STEEL, '#ffb070', 1, .5, 5, 12)
    m.decal('plate', (0, -.02, -2.665), .3, .13, (0, 0, -1))

    # cabin
    m.box(CARPET, (0, -.5, .05), (1.8, .05, 2.8))
    m.box(HIDE2, (0, -.15, ZB), (1.8, .75, .06)); m.box(HIDE2, (0, -.15, ZF), (1.7, .75, .06))
    cushion(m, HIDE2, (0, .08, 1.05), (1.7, .24, .5), .08)
    m.box(glow('#ffb060', 1.2, chan=4), (.4, .2, .86), (.4, .03, .12), rot=(30, 0, 0))
    m.box(glow('#80c0ff', 1.0, chan=4), (-.3, .2, .86), (.3, .03, .1), rot=(30, 0, 0))
    with m.at((.42, .2, .62), (65, 0, 0)):
        m.torus(HIDE, (0, 0, 0), .17, .02, 20, 6); m.box(CHROME, (0, 0, 0), (.32, .02, .04))
    m.box(HIDE2, (0, -.3, .2), (.2, .3, 1.2), .04)
    m.box(glow('#ffe0c0', 1.5, chan=4), (0, .66, .45), (.3, .02, .2))
    m.add(skin(patch(lambda u, z: (u * .5, roof(z)[0] - .06, z), 2, 4, (-1, 1), (ZB, R0)), (0, -1, 0)), HIDE)
    # underside
    if m.hi:
        with m.at((0, -.63, 0), (180, 0, 0)): greebles(m, [GUN, STEEL], 1.0, 2.6, 16, .06, 3)

    m.mark('roof', (0, .75, (R0 + R1) / 2)); m.mark('door', (1.02, 0, .15)); m.mark('doorR', (-1.02, 0, .15))
    m.mark('nose', (0, -.3, 2.72)); m.mark('tail', (0, 0, -2.75)); m.mark('jetL', (.66, .3, -2.85)); m.mark('jetR', (-.66, .3, -2.85))
    m.mark('driver', (.42, -.5, .05)); m.mark('passenger', (-.42, -.5, .05))


def build():
    def f(m):
        m.minfeat = .08; car(m)
    export(f, 'mercedes', reach=.6)
