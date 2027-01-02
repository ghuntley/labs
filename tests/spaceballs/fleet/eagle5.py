"""Eagle 5: a winged seventies motorhome."""
from mk import *

CREAM = Mat('siding', '#e2d4b4', .5, wear=.5, grime=.55, tile=1.1)
CAP = paint('#dccfb0', .42, wear=.6, grime=.55)
CAP2 = paint('#cfc09e', .5, wear=.6, grime=.6)
BROWN = Mat('siding', '#5a3620', .5, wear=.4, grime=.6, tile=1.1)
TAN = Mat('siding', '#a8743e', .5, wear=.4, grime=.6, tile=1.1)
RUSTY = Mat('siding', '#8a4a2a', .5, wear=.4, grime=.6, tile=1.1)
WING = Mat('hull', '#d4c8ac', .5, .1, wear=.7, grime=.6, tile=3.2)
WING2 = Mat('hull', '#a89a80', .55, .2, wear=.7, grime=.8, tile=2.4)
TRIM = steel('#b8bcc0', .3)
DARKM = steel('#3a3a3c', .5, grime=.7)
UNDER = Mat('greeble', '#4a4642', .6, .4, grime=.8, tile=2.5)
GLASS = glass('#080b10')
BLACK = rubber('#1a1a1a')
BLUE = glow('#6aa8ff', 5, chan=1)
HYPER = glow('#ffb060', 6, chan=2)
HEAD = glow('#fff0d0', 3, chan=3)
TAIL = glow('#ff2010', 2.5, chan=3)
AMBER = glow('#ff9010', 1.6, chan=3)
INSIDE = glow('#ffc890', .9, chan=4)
ORANGE = paint('#b8602c', .5, wear=.7, grime=.7)

W = 1.25; Y0 = -1.22; Y1 = 1.42; Z0 = -4.55; Z1 = 4.55; GY = -1.62


def section(w, y0, y1, rt=.28, rb=.1, n=4, crown=.05):
    """Cross-section of the coach: rounded roof corners, slight crown."""
    pts = []
    def arc(cx, cy, r, a0):
        for k in range(n + 1):
            a = math.radians(a0 + 90 * k / n); pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    arc(w - rb, y0 + rb, rb, -90); arc(w - rt, y1 - rt, rt, 0)
    for k in (1, 2, 3):
        u = 1 - k / 2; pts.append((u * (w - rt), y1 + crown * (1 - u * u)))
    arc(-w + rt, y1 - rt, rt, 90); arc(-w + rb, y0 + rb, rb, 180)
    return np.array(pts)


def ring(z, w=W, y0=Y0, y1=Y1, **k):
    s = section(w, y0, y1, **k); return np.column_stack([s, np.full(len(s), z)])


def stripes(m, x, z0, z1, side):
    """The brown seventies side stripes."""
    for (y, h, mt) in ((-.02, .16, BROWN), (-.17, .07, TAN), (-.27, .035, RUSTY), (.1, .03, TAN), (-1.08, .1, BROWN)):
        m.box(mt, (side * (x + .006), y, (z0 + z1) / 2), (.012, h, z1 - z0), skip='-x' if side > 0 else '+x')


def window(m, side, z, y, w, h, curtain=True):
    with m.at((side * W, y, z), (0, 90 * side, 0)):
        m.ext(BLACK, rrect(w + .1, h + .1, .1, 3 if m.hi else 1), .03, plane='xy', caps=(False, True))
        m.ext(GLASS, rrect(w, h, .07, 3 if m.hi else 1), .04, plane='xy', caps=(False, True))
        if m.hi:
            m.box(TRIM, (0, 0, .045), (.03, h, .015))
            if curtain:
                for s in (-1, 1):
                    m.box(Mat('cloth', '#3a2c20', .9, emit=.0, kind='soft', tile=.4), (s * w * .4, 0, .043), (w * .14, h * .86, .004))


def wheel(m, p, side):
    with m.at(p, (0, 0, -90 * side)):
        m.lathe(Mat('tyre', '#232323', .85, tile=.5, grime=.6), [(.24, -.13), (.38, -.14), (.42, -.09), (.42, .09), (.38, .14), (.24, .13)], 20)
        m.lathe(TRIM, [(.25, .12), (.2, .1), (.12, .13), (.06, .17), (0, .17)], 16)
        if m.hi:
            for i in range(6):
                a = i * TAU / 6; m.cyl(DARKM, (math.cos(a) * .15, .11, math.sin(a) * .15), .02, .03, 6)


def eagle(m):
    n = 4 if m.hi else 2
    # ---- main coach
    zb, zf = Z0 + .35, Z1 - .75
    m.loft(CREAM, [ring(zb, n=n), ring(zf, n=n)], caps=False)
    # roof skin
    m.box(CAP, (0, Y1 + .03, (zb + zf) / 2), (W * 2 - .7, .06, zf - zb), .02)
    # front cap: raked nose
    def fsec(z_of, w, y0, y1, rt=.28):
        s = section(w, y0, y1, rt=rt, n=n); return np.column_stack([s, [z_of(y) for _, y in s]])
    rake = lambda y: Z1 - max(0, y - .05) * .32 - max(0, -.9 - y) * .3
    m.loft(CAP, [fsec(lambda y: zf, W, Y0, Y1), fsec(lambda y: rake(y) - .22, W, Y0, Y1), fsec(lambda y: rake(y) - .08, W - .04, Y0 + .02, Y1 - .04),
                 fsec(lambda y: rake(y), W - .12, Y0 + .08, Y1 - .12, .22)], sharp=50)
    # rear cap
    m.loft(CAP, [ring(Z0 + .08, W - .1, Y0 + .06, Y1 - .1, n=n), ring(Z0 + .16, W - .03, Y0 + .02, Y1 - .03, n=n), ring(zb, n=n)], sharp=50)

    # windscreen
    ang = -math.degrees(math.atan(.32))
    with m.at((0, .62, rake(.62) + .005), (ang, 0, 0)):
        m.ext(BLACK, rrect(2.2, .86, .12, n), .02, plane='xy', caps=(False, True))
        for s in (-1, 1):
            m.ext(GLASS, rrect(1.02, .76, .08, n, s * .54), .03, plane='xy', caps=(False, True))
            if m.hi: m.beam(BLACK, (s * .5 - .3, -.36, .05), (s * .5 + .15, -.05, .05), .02, .015)
    for i in range(5): m.box(AMBER, ((i - 2) * .28 if i in (1, 2, 3) else (i - 2) * .48, 1.2, rake(1.2) + .01), (.1, .05, .05))
    # front stripes, grille, lamps, bumper
    for (y, h, mt) in ((-.02, .16, BROWN), (-.17, .07, TAN), (.1, .03, TAN)):
        m.box(mt(layer='paint'), (0, y, Z1 + .004), (W * 2 - .26, h, .012))
        for s in (-1, 1): m.beam(mt(layer='paint'), (s * (W - .13), y, Z1), (s * W, y, Z1 - .22), .012, h)
    m.ext(TRIM, rrect(1.3, .42, .06, 2), .03, (0, -.62, Z1), plane='xy', caps=(False, True))
    m.panel(Mat('vent', '#55585c', .4, .8, tile=.3), (0, -.62, Z1 + .035), 1.2, .34)
    for s in (-1, 1):
        for j in (0, 1):
            m.box(TRIM, (s * .88, -.5 - j * .22, Z1 + .01), (.3, .19, .04), .01)
            m.box(HEAD, (s * .88, -.5 - j * .22, Z1 + .03), (.24, .14, .02))
        m.lamp((s * .88, -.6, Z1 + .1), '#fff0d0', .4, 3, (0, 0, 1), k=.35, soft=.6)
    m.box(TRIM, (0, -1.0, Z1 + .02), (W * 2 - .05, .22, .3), .05)
    m.box(BLACK, (0, -1.0, Z1 + .17), (1.2, .06, .02))
    for s in (-1, 1): m.box(AMBER, (s * .85, -1.0, Z1 + .175), (.2, .08, .02))
    m.decal('plate', (0, -1.0, Z1 + .185), .36, .17)
    # mirrors
    for s in m.mirror():
        if m.hi:
            m.pipe(TRIM, [(W - .02, 1.0, zf + .1), (W + .3, 1.0, zf + .2), (W + .3, .3, zf + .25), (W - .02, .25, zf + .15)], .015, n=5)
        m.box(TRIM, (W + .3, .72, zf + .22), (.16, .34, .05), .02)
        m.cyl(TRIM, (W + .3, .42, zf + .22), .07, .04, 10, axis='z')

    # ---- sides
    for s in (-1, 1):
        stripes(m, W, zb, zf, s)
        window(m, s, 3.35, .62, .75, .72, False)
        # drip rail and corner trims
        m.box(TRIM, (s * (W + .01), Y1 - .3, (zb + zf) / 2), (.03, .04, zf - zb))
        m.box(TRIM, (s * (W + .005), -.05, zb), (.03, 2.3, .05)); m.box(TRIM, (s * (W + .005), -.05, zf), (.03, 2.3, .05))
        if m.hi:
            for z, w in ((-3.4, .9), (-.9, 1.1), (.6, 1.0), (1.7, .7)):
                if s < 0 and abs(z - .6) < .6: continue
                with m.at((s * W, -.72, z), (0, 90 * s, 0)):
                    m.ext(DARKM, rrect(w, .46, .04, 1), .008, plane='xy', caps=(False, True))
                    m.ext(CAP2, rrect(w - .04, .42, .03, 1), .016, plane='xy', caps=(False, True))
                    m.box(TRIM, (0, .12, .02), (.12, .03, .02))
            for z in (-3.9, 3.6): m.box(AMBER if z > 0 else TAIL, (s * (W + .01), -1.0, z), (.03, .06, .12))
            m.box(Mat('vent', '#cfc6b0', .5, tile=.25), (s * (W + .015), -.6, -1.75 if s > 0 else 1.9), (.03, .4, .45))
    # left side (+x)
    window(m, 1, 1.9, .62, 1.5, .7); window(m, 1, -.2, .62, 1.3, .7); window(m, 1, -3.2, .7, 1.1, .5)
    m.decal('name', (W + .02, -.42, 2.6), 1.1, .16, (1, 0, 0))
    # right side (-x)
    window(m, -1, 1.75, .62, 1.0, .7); window(m, -1, -1.2, .62, 1.5, .7); window(m, -1, -3.3, .7, .9, .5)
    m.decal('name', (-W - .02, -.42, -1.0), 1.1, .16, (-1, 0, 0))
    # awning roll
    m.cyl(CAP2, (-W - .09, 1.1, -2.6), .08, 2.6, 10, axis='z')

    # ---- entry door on the right, placed to match the cabin
    dz = .55
    with m.at((-W, -.08, dz), (0, -90, 0)):
        m.ext(BLACK, rrect(.86, 2.0, .1, 2), .02, plane='xy', caps=(False, True))
        m.ext(Mat('wood', '#8a6a48', .7, emit=.25, tile=1), rrect(.76, 1.9, .08, 2), .025, plane='xy', caps=(False, True))
        m.panel(INSIDE(emit=.12), (0, .1, .03), .6, 1.6)
        m.box(dark('#2a1c12'), (.12, .0, .034), (.3, 1.5, .004)); m.box(Mat('wood', '#5a3a20', .7, emit=.1), (-.18, -.3, .036), (.22, .8, .004))
        for i in range(3): m.box(dark('#3a2a1a'), (0, -.8 + i * .12, .035), (.7, .04, .01))
    # hinge at the front edge
    with m.part('door', (-W - .03, -.08, dz + .39)):
        with m.at((-W - .03, -.08, dz), (0, -90, 0)):
            m.ext(CAP, rrect(.78, 1.92, .08, 2), .05, plane='xy', b=.01)
            for (y, h, mt) in ((.06, .16, BROWN), (-.09, .07, TAN), (-.19, .035, RUSTY), (.18, .03, TAN)):
                m.box(mt(layer='paint'), (0, y, .052), (.76, h, .006))
            m.ext(BLACK, rrect(.52, .5, .08, 2, 0, .6), .06, plane='xy', caps=(False, True))
            m.ext(GLASS, rrect(.44, .42, .06, 2, 0, .6), .065, plane='xy', caps=(False, True))
            m.box(TRIM, (-.3, -.05, .08), (.04, .16, .05))
            m.decal('badge', (0, -.45, .06), .62, .62)
    m.mark('door', (-W - .05, -.6, dz))
    if m.hi: m.pipe(TRIM, [(-W, .5, dz - .55), (-W - .08, .45, dz - .55), (-W - .08, -.3, dz - .55), (-W, -.35, dz - .55)], .015, n=5)
    with m.part('step', (-W + .2, Y0 - .02, dz), solo=True):
        for i in range(2): m.box(DARKM, (-W - .05 - i * .22, Y0 - .15 - i * .2, dz), (.26, .03, .7))
        for s in (-1, 1): m.beam(DARKM, (-W + .15, Y0, dz + s * .35), (-W - .38, Y0 - .37, dz + s * .35), .03, .06)

    # ---- rear
    zr = Z0 + .08
    for s in (-1, 1):
        m.box(CAP, (s * (W - .2), .1, zr - .02), (.34, 2.4, .22), .08, seg=2)
        m.box(BLACK, (s * (W - .2), -.42, zr - .13), (.28, .24, .03))
        m.box(TAIL, (s * (W - .2), -.42, zr - .145), (.23, .19, .02))
        m.box(glow('#ffffff', .8, chan=3), (s * (W - .27), -.42, zr - .157), (.06, .1, .01))
        m.lamp((s * (W - .2), -.42, zr - .2), '#ff2010', .35, 3, (0, 0, -1), k=.6)
    m.box(CAP, (0, 1.2, zr - .02), (W * 2 - .3, .3, .2), .06)
    for i in (-1, 0, 1): m.box(TAIL, (i * .3, 1.22, zr - .125), (.12, .05, .02))
    m.ext(BLACK, rrect(1.7, .78, .12, n), .03, (0, .62, zr), plane='xy', rot=(0, 180, 0), caps=(False, True))
    m.ext(GLASS, rrect(1.6, .68, .1, n), .04, (0, .62, zr), plane='xy', rot=(0, 180, 0), caps=(False, True))
    m.decal('married', (0, .62, zr - .05), 1.5, .62, (0, 0, -1), g='married')
    m.box(TRIM, (0, -1.02, zr - .05), (W * 2 - .1, .24, .3), .05)
    m.box(DARKM, (0, -1.02, zr - .2), (1.7, .14, .02))
    m.decal('sticker', (-.5, -1.02, zr - .215), .62, .15, (0, 0, -1))
    m.decal('plate', (.75, -1.02, zr - .215), .32, .15, (0, 0, -1))
    for (y, h, mt) in ((-.02, .16, BROWN), (-.17, .07, TAN)):
        m.box(mt(layer='paint'), (0, y, zr - .004), (1.7, h, .012))
    # hyper jet bay behind the spare wheel
    m.box(dark('#0a0a0a'), (0, -.52, zr - .005), (1.5, .62, .02))
    with m.part('hyper', (0, -.52, zr), solo=True):
        m.box(DARKM, (0, -.52, zr + .1), (1.44, .58, .5), .03)
        for s in (-1, 1):
            with m.at((s * .37, -.52, zr - .1)):
                m.lathe(steel('#8a8e94', .35), [(.2, -.1), (.24, 0), (.3, .3), (.31, .34), (.27, .34), (.2, .1)], 20, axis='-z')
                m.cyl(HYPER, (0, 0, -.12), .21, .02, 16, axis='-z')
                if m.hi:
                    for i in range(8):
                        with m.at(rot=(0, 0, i * 45)): m.box(DARKM, (0, .27, -.2), (.03, .05, .25), rot=(-12, 0, 0))
            m.lamp((s * .37, -.52, zr - .5), '#ffb060', .8, 2, (0, 0, -1), k=1.2)
            m.lamp((s * .37, -.52, zr - .45), '#ffa040', .4, 2, (0, 0, -1), len=6, k=1.2)
        m.mark('hyperL', (.37, -.52, zr - .5)); m.mark('hyperR', (-.37, -.52, zr - .5))
    with m.part('cover', (0, -.84, zr - .04), solo=True):
        m.box(CAP2, (0, -.52, zr - .04), (1.52, .62, .04), .01)
        m.box(BROWN(layer='paint'), (0, -.62, zr - .062), (1.5, .14, .006))
        m.lathe(CAP, [(0, 0), (.34, 0), (.38, .05), (.38, .18), (.33, .24), (0, .25)], 24, (0, -.5, zr - .06), axis='-z')
        m.torus(TAN(layer='paint'), (0, -.5, zr - .305), .29, .015, 24, 4, axis='z')
        m.decal('spare', (0, -.5, zr - .315), .48, .29, (0, 0, -1))

    # ---- roof
    m.box(paint('#d8d4c8', .5, grime=.7), (0, Y1 + .2, 1.2), (.8, .3, 1.0), .08, seg=2)
    m.panel(Mat('vent', '#777777', .5, tile=.25), (0, Y1 + .2, 1.705), .6, .16)
    m.box(paint('#b0a898', .5, grime=.7), (.3, Y1 + .1, -2.6), (.6, .12, .6), .03)
    m.rod(TRIM, (-.8, Y1 - .05, 3.2), (-.8, Y1 + .9, 3.1), .012, .006, 5)
    m.ball(glow('#ff3020', 3, kind='blink'), (-.8, Y1 + .9, 3.1), .03, n=6)
    if m.hi:
        m.cyl(TRIM, (.5, Y1 + .05, 2.8), .03, .25, 6); m.box(TRIM, (.5, Y1 + .3, 2.8), (.7, .02, .02)); m.box(TRIM, (.5, Y1 + .3, 2.8), (.02, .02, .5))
        for i in range(4): m.box(TRIM, (.5, Y1 + .3, 2.6 + i * .13), (.5 - i * .08, .015, .015))
        m.cyl(DARKM, (-.5, Y1 + .04, -.4), .05, .15, 8)

    # ---- wings and pods
    PX, PY, PZ = 2.75, .72, -1.9
    for s in m.mirror():
        def foil(x, y, z0, z1, t):
            c = z1 - z0
            return [(x, y, z1), (x, y + t * .5, z1 - c * .15), (x, y + t * .5, z0 + c * .3), (x, y + t * .15, z0), (x, y - t * .15, z0), (x, y - t * .5, z0 + c * .3), (x, y - t * .5, z1 - c * .15)]
        # upper and lower spars make the triangle seen from behind
        m.loft(WING, [foil(W - .15, 1.12, -3.9, -.3, .16), foil(PX, PY + .12, -3.5, -.6, .14)], sharp=30)
        m.loft(WING2, [foil(W - .05, -.25, -3.6, -.9, .14), foil(PX, PY - .14, -3.4, -.9, .12)], sharp=30)
        m.loft(WING, [foil(PX, PY + .05, -3.4, -.7, .16), foil(4.2, PY + .3, -3.5, -1.7, .1), foil(5.6, PY + .62, -3.7, -2.9, .06)], sharp=30)
        m.box(WING2, (W + .05, .45, -2.2), (.16, 1.5, 2.6), .05)
        if m.hi:
            with m.at((W + .13, .5, -2.2), (0, 0, -90)): greebles(m, [DARKM, WING2, TRIM], 1.0, 2.0, 16, .15, 5)
            # flaps and panel strips on the outer wing
            for i, (x0, x1) in enumerate(((3.3, 4.1), (4.25, 5.2))):
                f = lambda x: (PY + .05 + (x - PX) / (5.6 - PX) * .57, -3.4 - (x - PX) / (5.6 - PX) * .3)
                (ya, za), (yb, zb_) = f(x0), f(x1)
                m.beam(WING2, (x0, ya, za - .12), (x1, yb, zb_ - .1), .3, .05)
            m.beam(RUSTY(layer='paint'), (3.3, PY + .24, -1.5), (5.3, PY + .6, -2.95), .12, .03)
            m.rod(DARKM, (W, .2, -.5), (PX - .2, PY - .05, -.8), .05)
            m.rod(TRIM, (W, .9, -4.0), (PX - .2, PY, -3.6), .03)
        m.ball(glow('#ff2010' if s > 0 else '#20ff40', 4, kind='blink'), (5.6, PY + .62, -3.2), .06, n=8)
        m.lamp((5.62, PY + .62, -3.2), '#ff2010' if s > 0 else '#20ff40', .3, 0, blink=.8)
        # engine pod: rounded box intake
        def pr(z, w, h, e=3.2): q = superellipse(w, h, e, m.n(20, 10), PX, PY); return np.column_stack([q, np.full(len(q), z)])
        m.loft(WING, [pr(-3.75, .36, .3, 2.4), pr(-3.3, .46, .38), pr(-1.2, .48, .4), pr(-.45, .46, .38)], caps=False)
        m.loft(ORANGE, [pr(-.45, .46, .38), pr(-.3, .47, .39), pr(-.22, .43, .35), pr(-.26, .37, .29)], caps=False)
        m.loft(dark('#101010'), [pr(-.26, .37, .29), pr(-.7, .33, .26)], caps=False)
        m.add(g_poly(pr(-.62, .34, .265), (0, 0, 1)), Mat('vent', '#4a4a4a', .5, .7, tile=.3))
        if m.hi:
            m.box(WING2, (PX, PY + .41, -2.0), (.4, .08, 1.6), .03)
            for i in range(5): m.box(DARKM, (PX + .48, PY, -2.6 + i * .16), (.03, .3, .07))
        m.loft(BROWN(layer='paint'), [pr(-1.15, .487, .407), pr(-1.0, .485, .405)], caps=False)
        # nozzle
        m.lathe(steel('#77797c', .4, grime=.8), [(.36, 0), (.34, .15), (.3, .45), (.26, .45), (.22, .2)], 20, (PX, PY, -3.72), axis='-z')
        m.cyl(BLUE, (PX, PY, -3.95), .23, .02, 16, axis='-z')
        if m.hi:
            for i in range(10):
                with m.at((PX, PY, -3.9), (0, 0, i * 36)): m.box(DARKM, (0, .32, -.05), (.04, .04, .3), rot=(-8, 0, 0))
        m.lamp((PX, PY, -4.3), '#5a9cff', 1.15, 1, (0, 0, -1), k=1.3)
        m.lamp((PX, PY, -4.2), '#4a8cff', .38, 1, (0, 0, -1), len=3.2, k=1)
    m.mark('jetL', (PX, PY, -4.25)); m.mark('jetR', (-PX, PY, -4.25))
    m.mark('gun', (0, Y0 - .1, 3.6)); m.mark('gunL', (PX, PY, -.2)); m.mark('gunR', (-PX, PY, -.2))

    # ---- underside
    hz = -.5
    m.box(UNDER, (0, Y0 - .01, (Z0 + .3 + hz - .5) / 2), (2.2, .04, hz - .5 - Z0 - .3))
    m.box(UNDER, (0, Y0 - .01, (hz + .5 + Z1 - .3) / 2), (2.2, .04, Z1 - .3 - hz - .5))
    for s in (-1, 1):
        m.box(UNDER, (s * .8, Y0 - .01, hz), (.6, .04, 1.0))
        m.box(DARKM, (s * .62, Y0 - .12, 0), (.1, .18, 8.2))
    m.box(dark('#0c0a08'), (0, Y0 + .0, hz), (1.0, .01, 1.0))
    m.panel(INSIDE, (0, Y0 - .008, hz), .8, .8, (0, -1, 0), (0, 0, 1))
    if m.hi:
        with m.at((0, Y0 - .03, -2.8), (180, 0, 0)): greebles(m, [DARKM, steel('#6a6a6a')], 1.8, 2.4, 18, .2, 9)
        with m.at((0, Y0 - .03, 1.6), (180, 0, 0)): greebles(m, [DARKM, steel('#6a6a6a')], 1.8, 2.4, 18, .2, 10)
        m.cyl(steel('#8a8a88'), (.9, Y0 - .15, -1.6), .13, 1.2, 10, axis='z')
        m.pipe(DARKM, [(.4, Y0 - .15, 3), (.4, Y0 - .2, 2.5), (.75, Y0 - .2, 2.2), (.75, Y0 - .2, -4.3), (.9, Y0 - .25, -4.6)], .04, n=6)
    # jam cannon under the nose
    m.cyl(DARKM, (0, Y0 - .12, 3.4), .1, .9, 10, axis='z'); m.cyl(paint('#a01830', .4), (0, Y0 - .12, 3.3), .14, .3, 10, axis='z')
    with m.part('hatch', (0, Y0 - .04, hz - .5), solo=True):
        m.box(WING2, (0, Y0 - .05, hz), (1.02, .05, 1.02), .01)
        m.box(paint('#c8a020', .5), (0, Y0 - .08, hz), (.7, .01, .1))
    m.mark('hatch', (0, Y0 - .05, hz))
    # telescoping ladder, three sections
    for i in range(3):
        with m.part(f'ladder{i}', (0, Y0, hz + .2), solo=True):
            w = .26 - i * .025; L_ = 1.5
            for s in (-1, 1): m.box(TRIM, (s * w, Y0 - L_ / 2, hz + .2 + i * .03), (.035, L_, .05))
            for j in range(5): m.rod(TRIM, (-w, Y0 - .15 - j * .3, hz + .2 + i * .03), (w, Y0 - .15 - j * .3, hz + .2 + i * .03), .016, n=5, caps=False)
    m.mark('ladderEnd', (0, Y0 - 4.4, hz + .2)); m.mark('ladder', (0, Y0, hz + .2))

    # ---- running gear
    for z in (3.0, -2.6):
        for s in (-1, 1):
            with m.at((s * W, Y0 + .02, z), (0, 90 * s, 0)):
                m.ext(dark('#0e0e0e'), [(-.55, -.02), (.55, -.02), (.42, .42), (-.42, .42)], .02, plane='xy', caps=(False, True))
                m.tube(CAP2, [(-.58, 0, .03), (-.44, .45, .03), (.44, .45, .03), (.58, 0, .03)], .035, 5)
    with m.part('gear', (0, GY + .42, 0), solo=True):
        for z in (3.0, -2.6):
            m.rod(DARKM, (-1, GY + .42, z), (1, GY + .42, z), .06)
            for s in (-1, 1):
                wheel(m, (s * 1.08, GY + .42, z), s)
                if z < 0: wheel(m, (s * .8, GY + .42, z), s)
                m.rod(DARKM, (s * .7, GY + .42, z), (s * .62, Y0, z + .2), .05)

    # ---- wedding dressing
    with m.part('wedding', (0, 0, 0), solo=True):
        r = random.Random(4)
        for i in range(7):
            x0 = (i - 3) * .3; L_ = r.uniform(.8, 1.8); y = -1.1 - r.uniform(0, .25)
            end = (x0 * 1.3, y, zr - .2 - L_)
            m.rod(paint('#eeeeee'), (x0, -1.05, zr - .2), end, .006, n=3, caps=False)
            for j in range(2):
                c = np.array(end) + (r.uniform(-.08, .08), r.uniform(-.06, .06), -j * .16)
                with m.at(c, (r.uniform(0, 180), r.uniform(0, 180), 0)):
                    m.cyl(steel(r.choice(['#c0c0c0', '#c04030', '#d0a030', '#b0b8c0']), .35), (0, 0, 0), .05, .14, 8)
        # ribbons and a bow on the nose
        WH = cloth('#f4f0ea'); PK = cloth('#e88aa0')
        for s in (-1, 1):
            m.ball(WH, (s * .16, -.3, Z1 + .08), .14, (1.2, .7, .4), 10)
            m.beam(PK, (s * .05, -.32, Z1 + .06), (s * 1.1, -.1, Z1 + .03), .06, .01)
            for i in range(6):
                m.ball(WH if i % 2 else PK, (s * (W + .05), 1.08, 3.2 - i * 1.3), .07, (0.6, 1, 1.3), 8)
        m.ball(PK, (0, -.3, Z1 + .1), .07, n=8)

    # ---- battle damage
    with m.part('scorch', (0, 0, 0), solo=True, noshadow=1):
        m.decal('scorch', (W + .03, .1, -2.9), 1.6, 1.6, (1, 0, 0))
        m.decal('scorch', (-W - .03, -.3, -2.6), 1.8, 1.8, (-1, 0, 0))
        m.decal('scorch2', (-W - .03, .3, 2.6), 1.2, 1.2, (-1, 0, 0))
        m.decal('scorch2', (.4, -.5, Z1 + .05), 1.0, 1.0)
        for s in (-1, 1):
            m.add(g_hull8([(s * 1.3, .3, 1), (s * 1.3, .7, 1.1), (s * 1.3, .6, 1.5), (s * 1.3, .25, 1.4), (s * 1.45, .35, 1.05), (s * 1.5, .75, 1.2), (s * 1.33, .6, 1.5), (s * 1.33, .25, 1.4)]), DARKM)
    m.mark('smoke', (1.3, .6, -3.0)); m.mark('nose', (0, 0, Z1 + .15)); m.mark('tail', (0, 0, Z0 - .2)); m.mark('cab', (0, .6, 3.9)); m.mark('roof', (0, Y1 + .1, 0))


def grime(P, N, C):
    # road dirt toward the sills
    k = np.clip((P[:, 1] - Y0) / 1.0, 0, 1)
    C[:, :3] *= (np.array([.8, .75, .68]) * (1 - k[:, None]) + k[:, None])
    return C


def build():
    def f(m):
        m.minfeat = .12
        eagle(m)
        for g, mt in m.parts['body'].items:
            if mt.layer in ('siding',) or mt is CAP or mt is CAP2: grime(g.P, g.N, g.C)
    export(f, 'eagle5', reach=1.2)
