"""Inside Eagle 5: a lived-in 1970s motorhome that happens to fly. Khaki vinyl, quilted padding, heavy drapes, velour."""
from craft import *

X, H, Z0, ZC, ZD = 1.65, 2.5, -5.3, 1.6, 4.85
WALL = M_('vinyl', '#948c72', .62, wear=0, grime=.12, tile=1.2)
WALL2 = M_('vinyl', '#877f66', .6, wear=0, grime=.12, tile=1.2)
CEIL = M_('vinyl', '#7a725c', .8, wear=0, grime=.1, tile=1.2)
PADM = M_('vinyl', '#978f75', .55, wear=0, grime=.1, tile=.8)
MOULD = paint('#968e78', .5, wear=.12, grime=.18)
MOULD2 = paint('#827a66', .5, wear=.12, grime=.2)
CREAM = paint('#b0a890', .42, wear=.15, grime=.2)
SHAG = soft('shag', '#66503a', tile=.9, grime=.25)
VEL = soft('velour', '#54402e', tile=.5, grime=.1)
CORD = soft('cord', '#82705a', tile=.3, grime=.1)
WOOD = woodm('#76604a', 'walnut', tile=1.2, grime=.15)
TRIM = woodm('#5c4a38', 'walnut', tile=1, grime=.15)
DASH = M_('vinyl', '#8e8270', .55, wear=.1, grime=.2, tile=.8)
ALU = steel('#a8a49a', .4)
DRAPE = soft('weave', '#a6a08a', tile=.5, grime=.05)
WARM = '#ffe2c0'
SEAM = paint('#686250', .8, wear=0, grime=0)


def chair(m):
    """Sculpted velour captain's chair: wraparound bolsters, channelled corduroy, a separate headrest."""
    m.lathe(GREY3, [(.26, 0), (.26, .02), (.2, .05), (.07, .07), (.06, .28), (.12, .3), (0, .3)], 18)
    m.box(BLACK, (0, .31, .02), (.4, .04, .4), .01)
    # seat
    def seat(P, N):
        P = P.copy(); P[:, 0] *= 1 - .08 * sstep(0, -.28, P[:, 2]); P[:, 1] += .02 * sstep(.1, .28, P[:, 2]); return P
    cush(m, VEL, (0, .385, .03), (.62, .13, .56), .05, f=seat, res=.1)
    for i in range(3): cush(m, CORD, (0, .452, -.1 + i * .14), (.34, .04, .135), .018, puff=.008, res=.1, seed=i)
    for s in (-1, 1):
        m.add(sweep([(s * .265, .44, -.22), (s * .275, .465, 0), (s * .28, .47, .2), (s * .27, .44, .31)], [(.05, .05), (.055, .06), (.055, .055), (.03, .03)], m.n(12, 6), 3 if m.hi else 1), VEL)
    # back
    with m.at((0, .42, -.25), (-9, 0, 0)):
        def back(P, N):
            P = P.copy(); t = P[:, 1] / .84 + .5
            P[:, 0] *= 1.04 - .14 * sstep(.5, 1, t); P[:, 2] += .05 * (P[:, 0] / .32) ** 2; return P
        cush(m, VEL, (0, .41, -.02), (.66, .84, .15), .065, f=back, res=.09)
        for i, (y, h) in enumerate(((.18, .22), (.42, .24), (.65, .2))):
            cush(m, CORD, (0, y, .07), (.37 - i * .015, h, .06), .028, puff=.012, res=.1, seed=i + 4)
        for s in (-1, 1):
            pts = [(s * .28, .02, .06), (s * .305, .22, .1), (s * .3, .46, .1), (s * .275, .68, .07), (s * .23, .8, .03)]
            m.add(sweep(pts, [(.065, .07), (.07, .1), (.068, .09), (.06, .065), (.04, .03)], m.n(12, 6), 3 if m.hi else 1, up=(0, 0, 1)), VEL)
            m.rod(CHROME, (s * .09, .8, -.02), (s * .09, .9, -.02), .008, n=6)
        cush(m, VEL, (0, .98, .0), (.42, .24, .16), .07, puff=.015, f=lambda P, N: P * np.column_stack([1 - .1 * (P[:, 1] / .1), np.ones(len(P)), np.ones(len(P))]))
        # rear shell seam
        if m.hi: m.add(pad(.4, .5, .01, .05, .005, 2), VEL.k(.85), mk.X((0, .4, -.085), (0, 180, 0)))
    # armrests
    for s in (-1, 1):
        m.cyl(BLACK, (s * .32, .62, -.2), .035, .05, 10, axis='x' if s > 0 else '-x')
        m.add(sweep([(s * .36, .62, -.22), (s * .365, .635, -.1), (s * .365, .64, .12), (s * .36, .625, .2)], [(.035, .035), (.045, .04), (.045, .038), (.03, .025)], m.n(12, 6), 3 if m.hi else 1, e=3), VEL)


def port(m, p, w, h, n, r=.12):
    """A deep-set rounded window with a rubber gasket."""
    with onwall(m, p, n):
        k = 5 if m.hi else 2
        o = rrect(w, h, r, k)
        a, b = w / 2 + .01, h / 2 + .01
        m.ring(WALL, [(-a, -b), (a, -b), (a, b), (-a, b)], o, .01, (0, 0, .0), caps=(False, True))
        reveal(m, MOULD2, o, .14, 0, .97)
        m.ring(MOULD, rrect(w + .1, h + .1, r + .05, k), o, .025, (0, 0, -.005), b=.01 if m.hi else 0)
        m.ring(BLACK, rrect(w + .005, h + .005, r, k), rrect(w - .03, h - .03, r - .01, k), .02, (0, 0, -.12))


def lining(m, x0, x1, y0, y1, holes=(), step=.8, mt=WALL):
    """Vinyl wall lining in local XY, split into seamed bays that avoid openings (x0, x1, y0, y1)."""
    cuts = sorted({x0, x1, *[c for h in holes for c in h[:2] if x0 < c < x1]})
    for a, b in zip(cuts, cuts[1:]):
        mid = (a + b) / 2; ys = [(y0, y1)]
        for h in holes:
            if h[0] <= mid <= h[1]: ys = [q for (c, d) in ys for q in ((c, min(d, h[2])), (max(c, h[3]), d)) if q[1] - q[0] > .05]
        n = max(1, round((b - a) / step))
        for c, d in ys:
            if m.hi: pads(m, mt, a, c, b, d, n, 1, .012, .015, .008, crown=.004, var=.025)
            else: m.rect(mt, ((a + b) / 2, (c + d) / 2, .01), b - a, d - c)


EAST = [(-1.2, -.1, 1.2, 1.7), (-4.3, -3.0, 1.2, 1.7), (2.75, 3.95, 1.12, 1.88)]
WEST = [(.15, 1.05, 0, 2.0), (-3.6, -2.2, 1.2, 1.7), (2.75, 3.95, 1.12, 1.88)]


def shell_(m):
    with m.shell():
        hz0, hz1, tz0, tz1 = -1.05, -.15, .2, .6
        m.floor(SHAG, -X, Z0, X, hz0); m.floor(SHAG, -X, hz0, -.45, hz1); m.floor(SHAG, .45, hz0, X, hz1)
        m.floor(SHAG, -X, hz1, X, tz0); m.floor(SHAG, -X, tz0, -.2, tz1); m.floor(SHAG, .2, tz0, X, tz1)
        m.floor(SHAG, -X, tz1, X, ZC); m.floor(SHAG.k(.85), -X, ZC, X, ZD)
        m.ceil(CEIL.k(.6), -X, Z0, X, 4.6, H)
        m.wall(SEAM, (X, Z0), (X, 4.1), 0, H, [(a - Z0, b - Z0, c, d) for a, b, c, d in EAST])
        m.wall(SEAM, (-X, 4.1), (-X, Z0), 0, H, [(4.1 - b, 4.1 - a, c, d) for a, b, c, d in WEST])
        m.wall(SEAM, (-X, Z0), (X, Z0), 0, H, [(X - .6, X + .6, 1.1, 1.95)])
        # lining. On the east wall local x runs along +z; on the west along -z.
        with onwall(m, (X, 0, 0), (-1, 0, 0)): lining(m, Z0, 4.1, 0, H, [(a - .04, b + .04, c - .04, d + .04) for a, b, c, d in EAST])
        with onwall(m, (-X, 0, 0), (1, 0, 0)): lining(m, -4.1, -Z0, 0, H, [(-b - .04, -a + .04, c - .04, d + .04) for a, b, c, d in WEST])
        with onwall(m, (0, 0, Z0), (0, 0, 1)): lining(m, -X, X, 0, H, [(-.8, .8, .95, 2.1)])
        # ceiling panels
        with onwall(m, (0, H, 0), (0, -1, 0), (0, 0, 1)):
            # local y = +z
            if m.hi: pads(m, CEIL, -X + .2, Z0, X - .2, 4.0, 2, 10, .015, .02, .01, crown=.004)
            else: m.rect(CEIL, (0, (Z0 + 4) / 2, .01), 2 * X - .4, 4 - Z0)
        for s, hs in ((1, EAST), (-1, WEST)):
            for a, b, c, d in hs:
                if c > 0: port(m, (s * X, (c + d) / 2, (a + b) / 2), b - a, d - c, (-s, 0, 0))
            # coving along both eaves
            prof = [(0, 0), (.24, 0)] + [(.24 - .24 * math.sin(t), .24 - .24 * math.cos(t)) for t in np.linspace(0, math.pi / 2, 7 if m.hi else 3)[1:-1]] + [(0, .24)]
            # side = t x out must point down
            a, b = ((s * X, H, Z0), (s * X, H, 4.1))
            if np.cross(np.subtract(b, a), (-s, 0, 0))[1] > 0: a, b = b, a
            run(m, CEIL, a, b, prof, (-s, 0, 0))
            m.box(TRIM, (s * (X - .02), .05, (Z0 + 4.1) / 2), (.04, .1, 4.1 - Z0))
            # angled cheeks beside the windscreen
            p0, p1, q1 = np.array([s * X, 0, 4.1]), np.array([s * 1.35, 0, ZD]), np.array([s * 1.3, 0, 4.6])
            def Q(mt, a, b, c, d): m.add(facing(g_quad(a, b, c, d), (-s, 0, -.3)), mt)
            Q(WALL2, p0, p1, p1 + (0, 1.0, 0), p0 + (0, 1.0, 0))
            Q(WALL2, p0 + (0, 1.95, 0), q1 + (0, 1.95, 0), q1 + (0, H, 0), p0 + (0, H, 0))
            for a, b in ((p0 + (0, 1, 0), p0 + (0, 1.95, 0)), (p1 + (0, 1, 0), q1 + (0, 1.95, 0)), (p0 + (0, 1.0, 0), p1 + (0, 1.0, 0)), (p0 + (0, 1.95, 0), q1 + (0, 1.95, 0))):
                m.beam(MOULD2, a, b, .09, .09, .02)
        m.face(WALL2, (1.35, 0, ZD), (-1.35, 0, ZD), (-1.35, 1.0, ZD), (1.35, 1.0, ZD))
        m.face(WALL2, (1.3, 1.95, 4.6), (-1.3, 1.95, 4.6), (-1.3, H, 4.6), (1.3, H, 4.6))
        m.face(MOULD2, (.03, 1.0, ZD - .01), (-.03, 1.0, ZD - .01), (-.03, 1.95, 4.59), (.03, 1.95, 4.59))


def steer(m, p):
    """A dished two-spoke wheel with a padded boss, facing the driver at -z."""
    r = .19
    with m.at(p, (-32, 180, 0)):
        m.torus(rubber('#1e1a18', .55), (0, 0, 0), r, .017, 36, 8, axis='z')
        for s in (-1, 1):
            m.add(sweep([(s * .04, -.01, -.04), (s * .11, -.02, -.02), (s * r, -.03, 0)], [(.03, .008), (.02, .007), (.018, .008)], 8, 2, up=(0, 0, 1)), rubber('#24201c', .5))
        rb(m, rubber('#24201c', .5), (0, -.005, -.035), (.13, .09, .05), .02)
        m.cyl(CHROME, (0, -.005, -.012), .02, .006, 12, axis='z')
        m.lathe(rubber('#2a2622', .6), [(.03, -.2), (.04, -.14), (.035, -.06)], 12, axis='z')
        m.rod(BLACK, (.04, 0, -.14), (.16, .02, -.12), .006, n=5)


def cab(m, L):
    m.proto('chair', chair)
    for k in ('pilot', 'copilot'):
        x, _, z, yaw = L['marks'][k]; m.put('chair', (x, 0, z), deg(yaw)); m.blob(x, z, .45, .45, .5)
    # the dash is struck, as on a sound stage, when the lens looks back through the windscreen
    with m.part('dash', (0, 0, 0), fixed=1):
        # dashboard: a deep moulded shelf in warm grey
        prof = roundpoly([(4.15, 0), (ZD, 0), (ZD, 1.0), (4.3, 1.04), (4.0, 1.03), (3.92, .97), (3.92, .62), (4.15, .56)], [0, 0, 0, .2, .06, .04, .03, 0], 3 if m.hi else 1)
        m.profile(DASH, prof, .25, 1.5, b=.015); m.profile(DASH, prof, -1.5, -.95, b=.015); m.profile(DASH, prof, -.49, -.25, b=.015)
        m.profile(DASH, roundpoly([(4.15, .84), (ZD, .84), (ZD, 1.0), (4.3, 1.04), (4.0, 1.03), (3.92, .97), (3.92, .84)], [0, 0, 0, .2, .06, .04, 0], 3 if m.hi else 1), -.95, -.49)
        m.profile(DASH, [(4.15, 0), (ZD, 0), (ZD, .84), (4.15, .84)], -.95, -.49)
        m.profile(DASH, [(4.15, 0), (4.2, 0), (4.2, .6), (3.92, .62), (3.92, .6), (4.15, .56)], -.95, -.49)
        m.bx(DARK, -.95, .6, 4.14, -.49, .84, 4.2); m.bx(MOULD2, -.95, .595, 3.93, -.49, .605, 4.15)
        m.bx(MOULD2, -.955, .6, 3.92, -.945, .84, 4.15)
        m.bx(MOULD2, -.495, .6, 3.92, -.485, .84, 4.15)
        for s in (-1, 1): m.bx(MOULD2, min(s * 1.5, s * 1.66), 0, 4.1, max(s * 1.5, s * 1.66), 1.0, 4.3)
        with m.part('glovebox', (-.72, .61, 3.92), solo=True, nobake=1):
            rb(m, DASH.k(1.05), (-.72, .725, 3.925), (.44, .22, .02), .008); m.box(CHROME, (-.72, .79, 3.91), (.08, .03, .015), .005)
            m.label('glove', (-.72, .7, 3.912), .3, .06, (0, 0, -1))
        with m.part('flask', (-.72, .605, 4.03), solo=True, nobake=1):
            m.lathe(glow('#ffc040', 3, chan=6), [(0, 0), (.045, 0), (.05, .1), (.025, .14), (.025, .17), (0, .17)], 12, (-.72, .605, 4.03))
            m.cyl(BLACK, (-.72, .77, 4.03), .03, .03, 10); m.lamp((-.72, .7, 3.98), '#ffb030', .25, 6, k=.8, soft=1)
        papers(m, (-.85, .61, 4.04), 2, 4, .02)
        # instrument hood
        hood = roundpoly([(4.4, 1.0), (4.3, 1.17), (4.02, 1.19), (3.98, 1.16), (3.98, 1.0)], .03, 3 if m.hi else 1)
        m.profile(DASH, hood, .44, .92, b=.02)
        with onwall(m, (.68, 1.09, 3.978), (0, 0, -1)):
            m.rect(DARK, (0, 0, .002), .42, .12); bezel(m, MOULD2, .42, .12, .015, .02, .015)
            m.screen('auto', (0, .025, .006), .34, .055)
            for i in range(8): led(m, (-.17 + i * .048, -.035, .003), WARMLEDS[i % 3], .007, i % 3 != 1, sq=True)
        for i, dx in enumerate((-.2, -.07, .07, .2)): gauge(m, (.68 + dx, .9, 3.918), .045, i, (0, 0, -1))
        with m.at((.68, .86, 3.56), (-32, 180, 0)): m.lathe(rubber('#2a2622', .6), [(.05, -.5), (.04, -.15)], 12, axis='z')
        ledpanel(m, (1.22, .86, 3.918), .36, .16, (0, 0, -1), seed=3, pitch=.04)
        ledpanel(m, (-1.22, .86, 3.918), .36, .16, (0, 0, -1), seed=5, pitch=.04)
        with onwall(m, (-.72, .91, 3.918), (0, 0, -1)):
            m.rect(MOULD2, (0, 0, .004), .44, .1)
            if m.hi:
                for i in range(7):
                    x = -.19 + i * .063
                    if i % 4 == 0: knob(m, (x, 0, .004), .018)
                    elif i % 4 == 1: rocker(m, (x, 0, .004), .018, .035, on=i % 3 == 0, c='#ff5030')
                    else: toggle(m, (x, 0, .004), 1 if i % 2 else -1, .8)
        # centre console with a raised scope hood and twin chrome grips
        cprof = roundpoly([(3.2, 0), (4.4, 0), (4.4, 1.0), (4.25, 1.2), (4.08, 1.2), (4.04, 1.06), (3.85, .72), (3.3, .7), (3.2, .62)], [0, 0, 0, .05, .04, .02, .04, .05, .03], 3 if m.hi else 1)
        m.profile(MOULD, cprof, -.21, .21, b=.02)
        with onwall(m, (0, 1.125, 4.055), (0, .25, -1)):
            m.rect(DARK, (0, 0, .004), .2, .1); bezel(m, MOULD2, .2, .1, .015, .03, .02)
            m.label('crt1', (0, 0, .008), .18, .09, v=1)
            for s in (-1, 1):
                for j in range(2): led(m, (s * .16, -.025 + j * .05, .0), '#ff4020' if j else '#ffb030', .01, True)
        up = unit((0, .34, .19)); n = np.array((0, up[2], -up[1]))
        c = np.array([0, .89, 3.945])
        with onwall(m, c, n, up):
            m.rect(DARK, (0, .04, .004), .3, .2); bezel(m, MOULD2, .3, .2, .02, .025, .02)
            m.screen('nav', (0, .04, .01), .28, .18)
            if m.hi:
                for i in range(6): rocker(m, (-.125 + i * .05, -.12, 0), .022, .04, on=i in (1, 4), c='#ff4020' if i % 2 else '#e8e0d0')
        m.rect(paint('#6e6656', .5, wear=.1), (0, .712, 3.58), .36, .5, (0, 1, 0), (0, 0, 1))
        with onwall(m, (0, .712, 3.76), (0, 1, 0), (0, 0, 1)):
            if m.hi:
                for i in range(7): toggle(m, (-.15 + i * .05, 0, 0), 1 if i % 3 else -1, .8)
        m.label('switches', (0, .716, 3.68), .3, .05, (0, 1, 0), (0, 0, 1))
        m.box(DARK, (0, .715, 3.45), (.04, .01, .2))
        m.label('secret', (.12, .716, 3.45), .18, .06, (0, 1, 0), (1, 0, 0))
        with m.part('lever', (0, .7, 3.45), solo=True, nobake=1):
            m.rod(CHROME, (0, .7, 3.45), (0, .93, 3.45), .011)
            m.lathe(CHROME, [(0, -.07), (.018, -.07), (.024, -.05), (.02, -.025), (.025, 0), (.02, .025), (.024, .05), (.018, .07), (0, .07)], 12, (0, .94, 3.45), axis='x')
            m.ball(gloss('#c01810'), (0, .975, 3.45), .014, n=8)
        for i in range(3): m.rod(CHROME, (-.14 + i * .035, .71, 3.36), (-.14 + i * .035, .8, 3.38), .005, n=5); m.ball(BLACK, (-.14 + i * .035, .81, 3.38), .014, n=8)
        # clutter on the dash, kept out of the sightline
        prop(m, 'binoculars', (-1.15, 1.035, 4.3), 200, tris=700, res=128, drop='strap')
        mug(m, (1.3, 1.035, 4.25), '#a89878')
        papers(m, (-.5, 1.04, 4.45), 2, 7, .08)
        m.cyl(BLACK, (-.95, 1.035, 4.3), .04, .02, 10)
        with m.part('bobble', (-.95, 1.055, 4.3), solo=True, nobake=1):
            m.lathe(paint('#a88868'), [(0, 0), (.03, 0), (.025, .06), (.015, .075), (0, .075)], 10, (-.95, 1.055, 4.3)); m.ball(paint('#c09a78', .6), (-.95, 1.165, 4.3), .042, n=12)
            for s in (-1, 1): m.ball(paint('#8a6848', .8), (-.95 + s * .035, 1.2, 4.3), .02, (1, 1.5, .5), 8)
    steer(m, (.68, .86, 3.56))
    # overhead console with the television, faired into the roof
    with m.at((0, 2.12, 4.25), (14, 180, 0)):
        rb(m, MOULD, (0, .05, -.2), (.98, .64, .4), .05, seg=3)
        m.ring(MOULD.k(1.08), rrect(.92, .58, .07), rrect(.62, .42, .05, cx=-.08), .05, (0, 0, -.01))
        with m.at((-.08, 0, 0)):
            reveal(m, BLACK, rrect(.62, .42, .05), .04, .04)
            m.rect(DARK, (0, 0, .005), .64, .44); m.screen('main', (0, 0, .012), .62, .42)
        ledpanel(m, (.36, .0, .035), .1, .36, seed=11, pitch=.04, mix=False)
        for s in (-1, 1):
            rb(m, MOULD, (s * .98, .14, -.2), (1.0, .3, .42), .04)
            ledpanel(m, (s * .85, .14, .01), .5, .16, seed=20 + s, pitch=.04)
            with m.at((s * 1.28, .14, .01)): louvre(m, MOULD2, .18, .14, 6)
        m.box(MOULD, (0, .55, -.25), (3.0, .4, .5))
    with m.part('dice', (.6, 1.98, 4.3), solo=True, nobake=1):
        for s, l in ((-1, .2), (1, .25)):
            m.rod(paint('#cccccc'), (.6, 1.98, 4.3), (.6 + s * .04, 1.98 - l, 4.3), .003, n=3)
            cush(m, soft('shag', '#8a2028', tile=.15), (.6 + s * .04, 1.98 - l - .03, 4.3), (.065, .065, .065), .015, (10, 30 * s, 10), .003)
    # targeting scope
    m.box(GREY3, (-1.0, H - .04, 3.6), (.3, .08, .3), .01)
    with m.part('scope', (-1.0, 1.36, 3.6), solo=True, nobake=1):
        x, y, z = -1.0, 1.36, 3.6
        m.cyl(BLACK, (x, y + .08, z), .04, 1.4, 12)
        rb(m, rubber('#202024', .5), (x, y + .01, z), (.3, .17, .16), .03)
        rb(m, BLACK, (x, y - .01, z - .1), (.21, .1, .07), .025)
        m.rect(glow('#40ff80', 2, chan=5), (x, y - .01, z - .137), .16, .06, (0, 0, -1))
        for s in (-1, 1): m.pipe(BLACK, [(x + s * .14, y, z), (x + s * .24, y - .02, z - .03), (x + s * .25, y - .14, z - .05)], .016)
        m.ball(glow('#ff2010', 3, chan=5), (x + .08, y + .06, z - .08), .012, n=6)
    # cab sides: quilted lower panels, a padded rail, switch strips
    for s in (-1, 1):
        with onwall(m, (s * X, 0, 3.2), (-s, 0, 0)):
            pads(m, PADM, -.9, .15, .8, .7, 3, 1, .02, .04, z=.01)
            roll(m, VEL, (-.05, .78, .07), (1.5, .08, .12), .035, res=.5)
            with m.at((.25 * s, .825, .07), (-90, 0, 0)):
                m.rect(DARK, (0, 0, 0), .4, .07)
                if m.hi:
                    for i in range(8): led(m, (-.17 + i * .048, 0, 0), WARMLEDS[i % 4], .01, i % 3 > 0, sq=True)
            # quilted pillar behind the window
            pads(m, PADM, *sorted((-.55 * s, -.85 * s)), .95, 2.2, 1, 5, .025, .05, z=.01)
        m.beam(MOULD2, (s * (X + .04), 1.1, 3.3), (s * (X + .04), 1.9, 3.42), .05, .05)
    # light in the cab
    m.light((0, 1.45, 4.55), '#8aa8ff', .35, 3.5, ch=7, pri=2, dir=(0, -.2, -1), cone=150, size=.5, name='windscreen')
    m.light((0, 1.85, 3.95), '#a8c0e8', .35, 2.5, ch=3, name='tv')
    for s in (-1, 1):
        downlight(m, (s * .7, H - .015, 2.75), .055)
        m.light((s * .7, 2.35, 2.8), WARM, 1.5, 4, fall=.5, dir=(0, -1, .25), cone=130, size=.08, real=3.5 if s > 0 else 0, range=6, pri=3, name='cabL' if s > 0 else 'cabR')
    m.light((-.9, 2.1, 3.9), WARM, .45, 3.2, fall=.4, real=2.5, range=5, pri=2, name='cabkey')


DW = .9  # half width of the doorway


def partition(m):
    for s in (-1, 1):
        a, b = sorted((s * DW, s * X))
        m.bx(WALL2, a, 0, ZC - .06, b, H, ZC + .06)
        for f in (1, -1):
            with onwall(m, (s * (DW + X) / 2, 0, ZC + f * .06), (0, 0, f)):
                w = (X - DW) / 2; inner = -s * f  # local x direction toward the doorway
                if f > 0:
                    # the instrument pier behind each pilot
                    pads(m, WALL, -w, 0, w, H, 1, 1, .01, .015)
                    pads(m, PADM, *sorted((-inner * .14, -inner * w)), .1, 2.25, 1, 8, .025, .05, z=.01)
                    cx = inner * .12
                    plate_(m, MOULD, .44, 1.5, .02, .03, .01, cx, 1.45, .008)
                    ledpanel(m, (cx, 1.98, .03), .32, .12, seed=40 + s, mix=False, pitch=.04, sq=True, lit=.8)
                    ledpanel(m, (cx + inner * .1, 1.55, .03), .1, .42, seed=50 + s, mix=False, pitch=.045, lit=.7)
                    ledpanel(m, (cx - inner * .08, 1.6, .03), .18, .24, seed=60 + s, pitch=.04)
                    ledpanel(m, (cx - inner * .08, 1.36, .03), .18, .08, seed=70 + s, pitch=.04, mix=False, sq=True)
                    with m.at((cx, 1.0, .03)): louvre(m, MOULD2, .26, .2, 7)
                else:
                    pads(m, PADM, -w + .04, .1, w - .04, 2.2, 1, 3, .015, .03)
        # jamb
        m.box(MOULD, (s * DW, 1.06, ZC), (.05, 2.12, .16), .012)
        with m.part('curtainL' if s > 0 else 'curtainR', (s * DW, 0, ZC), solo=True, nobake=1):
            curtain(m, DRAPE, (s * (DW + .03), ZC + .12), (s * (DW - .46), ZC + .12), .03, 2.14, 7, .05, 3 + s)
    # pelmet over the doorway
    m.bx(WALL2, -DW, 2.12, ZC - .06, DW, H, ZC + .06)
    rb(m, MOULD, (0, 2.24, ZC + .11), (2 * DW + .3, .26, .22), .03)
    m.box(TRIM, (0, 2.115, ZC + .11), (2 * DW + .3, .02, .23))
    m.label('home', (0, 2.24, ZC + .223), .7, .1)
    m.label('mind', (0, 2.3, ZC - .065), .8, .14, (0, 0, -1))


def locker(m, w, h, d, mt, n=None, y=0, top=None, knobm=None, drawers=False):
    """Cabinetry with framed doors, reveals and pulls. Back at z=0."""
    n = n or max(1, round(w / .5)); knobm = knobm or paint('#3a3028', .4)
    m.box(mt.k(.55), (0, y + h / 2, d / 2 - .015), (w, h, d - .03), skip='-z')
    cw = w / n
    for i in range(n):
        x = -w / 2 + (i + .5) * cw; rows = [(y, h * .76), (y + h * .76, h * .24)] if drawers else [(y, h)]
        for j, (yy, hh) in enumerate(rows):
            with m.at((x, yy + hh / 2, d - .03)):
                dw, dh = cw - .012, hh - .012
                m.box(mt, (0, 0, .012), (dw, dh, .024), .006, skip='-z')
                if m.hi and dh > .25:
                    m.ring(mt.k(1.04), rrect(dw - .01, dh - .01, .01, 1), rrect(dw - .13, dh - .13, .01, 1), .01, (0, 0, .022), b=.004, caps=(False, True))
                if drawers and j == 1: handle(m, knobm, (-.07, 0, .03), (.07, 0, .03))
                else:
                    hx = (dw / 2 - .045) * (1 if i % 2 == 0 else -1); hy = (dh / 2 - .14) * (1 if y < .5 else -1)
                    handle(m, knobm, (hx, hy - .06, .03), (hx, hy + .06, .03))
    if top:
        rb(m, top, (0, y + h + .02, d / 2 + .015), (w + .02, .04, d + .05), .012)
        m.box(ALU, (0, y + h + .02, d + .041), (w, .012, .004))


def overhead(m, w, y=1.95, d=.36, mt=None, n=None):
    """Overhead lockers with a sloped valance and a light beneath."""
    mt = mt or CREAM
    locker(m, w, H - y - .02, d, mt, n, y)
    m.profile(mt.k(.9), [(d - .04, y), (d + .01, y), (d + .01, y - .06), (d - .02, y - .07)], -w / 2, w / 2)
    m.rect(lamp(WARM, 2.2), (0, y - .004, d * .55), w - .3, .05, (0, -1, 0), (0, 0, 1))


def galley(m):
    with m.place((X - .012, 0, -.55), -90):
        # local x runs toward +z
        m.box(TRIM.k(.6), (0, .05, .25), (2.3, .1, .5))
        with m.at((-.35, 0, 0)): locker(m, 1.6, .78, .58, CREAM, 3, .1, drawers=True)
        TOP = paint('#8a7458', .35, wear=.15, grime=.2)
        rb(m, TOP, (0, .9, .3), (2.32, .04, .63), .012); m.box(ALU, (0, .9, .616), (2.3, .012, .004))
        m.rect(M_('tiles', '#a89878', .3, tile=.5, grime=.2), (0, 1.04, .004), 2.3, .24)
        # sink, sunk into the top
        with m.at((-.15, .921, .3), (-90, 0, 0)):
            bezel(m, ALU, .44, .32, .03, .008, .05)
            m.rect(steel('#6a6a68', .35), (0, 0, .002), .44, .32)
            m.rect(steel('#4a4a48', .4), (0, 0, .004), .36, .24)
        m.pipe(CHROME, [(-.15, .92, .1), (-.15, 1.14, .1), (-.15, 1.16, .24), (-.15, 1.1, .26)], .012, .04)
        for s in (-1, 1): m.cyl(CHROME, (-.15 + s * .09, .92, .1), .02, .05, 8)
        plate(m, (-.2, .925, .32), .1, '#c8c0b0', 3); mug(m, (-.02, .925, .34), '#a86a38')
        # cooker
        with m.at((.8, 0, 0)):
            rb(m, CREAM, (0, .49, .29), (.68, .78, .58), .015)
            m.box(BLACK, (0, .925, .3), (.6, .012, .46), .005)
            for dx in (-.14, .14):
                for dz in (-.11, .11):
                    m.cyl(IRON, (dx, .93, .3 + dz), .075, .01, 16)
                    if m.hi:
                        for a in range(4): m.box(BLACK, (dx, .95, .3 + dz), (.2, .012, .012), rot=(0, a * 45, 0))
            prop(m, 'vintage_electric_kettle', (-.14, .955, .2), 30, tris=1400, res=256, s=.85)
            prop(m, 'pot_enamel_01', (.14, .955, .4), 10, tris=1000, res=128, sat=.6)
            with m.at((0, 0, .58)):
                plate_(m, ALU, .62, .1, .01, .01, 0, 0, .81)
                for i in range(5): knob(m, (-.22 + i * .11, .81, .01), .02)
                plate_(m, CREAM.k(.95), .6, .52, .02, .02, 0, 0, .45)
                with m.at((0, .43, .02)): bezel(m, ALU, .4, .26, .02, .012, .03); m.rect(glass('#100c08'), (0, 0, .004), .4, .26)
                handle(m, CHROME, (-.24, .66, .02), (.24, .66, .02), d=.045, r=.01)
        # tea towel over the rail
        Q = simcloth(sheet(.24, .5, 10, (0, .02, 0), 0, .005, 2), [g_cyl(.012, .6, 8).xf(T(-.3, 0, 0) @ RZ(-90))], frames=40, key='towel')
        m.add(clothg(Q, .24, .5, 1 if m.hi else 2), soft('weave', '#a89880', tile=.3), T(.85, .66, .645))
        # counter clutter
        with m.at((-.85, .92, .25)):
            m.lathe(gloss('#3a5478', .35), [(0, 0), (.11, 0), (.11, .2), (0, .2)], 20); m.lathe(CHROME, [(.115, .19), (.116, .225), (.1, .23), (0, .23)], 20)
            m.label('biscuits', (0, .1, .113), .15, .11)
        carton(m, (-.58, .92, .14), (.2, .3, .08), '#b08a30', 'cereal', 15)
        for i, c in enumerate(('#7a1424', '#8a1a34', '#a04a14')): jar(m, (.22 + (i % 2) * .1, .92 + (i // 2) * .14, .12 + (i % 2) * .02), c)
        prop(m, 'long_life_food', (.36, .92, .36), 20, only='beans', tris=300, res=256, sat=.7)
        prop(m, 'long_life_food', (.25, .92, .42), 70, only='tomatoes', tris=300, res=256, sat=.7)
        prop(m, 'long_life_food', (-.62, .92, .4), 200, only='milk', tris=120, res=256, sat=.7)
        prop(m, 'wooden_cutting_board', (-1.0, 1.1, .03), rot=(-80, 0, 0), tris=300, res=128, s=.8, origin='mid')
        mug(m, (.05, .92, .52), '#c8c0b0')
        overhead(m, 2.3, 1.88, .36, CREAM, 4)
        with onwall(m, (-.1, 1.45, 0), (0, 0, 1)):
            m.rod(ALU, (-.65, .32, .06), (.65, .32, .06), .008, n=5)
            for s in (-1, 1): curtain(m, DRAPE, (s * .62, .07), (s * .36, .07), -.3, .32, 4, .02, 8 + s, tie=(.4, .5))
        m.label('dishes', (.85, 1.45, .005), .3, .22); m.label('note', (-.95, 1.5, .005), .14, .18, v=1); m.label('note', (-.93, 1.3, .006), .12, .12, v=2)
        m.light((-.9, 1.8, .25), WARM, 1.0, 2.6, (.9, 1.8, .25), fall=.8, dir=(0, -1, .3), cone=150, size=.05, name='galley', pri=2)
    # fridge
    with m.place((X - .012, 0, .95), -90):
        FR = paint('#a89878', .35, wear=.15, grime=.2, kind='coat')
        rb(m, FR.k(.8), (0, .95, .29), (.66, 1.9, .58), .03)
        for y, h in ((.7, 1.26), (1.62, .54)):
            rb(m, FR, (0, y, .6), (.65, h, .06), .025, seg=3)
            hy = y + (h / 2 - .2 if h > 1 else -h / 2 + .15)
            handle(m, CHROME, (.26, hy - .1, .63), (.26, hy + .1, .63), d=.04, r=.012)
        m.label('iou', (-.08, 1.62, .633), .24, .28); m.label('photo', (-.1, 1.1, .633), .2, .15, ); m.label('note', (.05, .85, .633), .13, .16, v=0)
        m.cyl(gloss('#a02020'), (-.08, 1.76, .63), .018, .015, 10, axis='z')
        locker(m, .68, .5, .5, CREAM, 1, 1.96)


def settee(m, w, mt, n, seed=0):
    """Built-in quilted settee, back at z=0, seat at sitting height."""
    d = .64
    m.box(WOOD.k(.8), (0, .16, d / 2 - .03), (w, .32, d - .06), .01, skip='-z-y')
    cw = w / n
    for i in range(n):
        x = -w / 2 + (i + .5) * cw
        with m.at((x, .16, d - .06)):
            plate_(m, WOOD, cw - .08, .2, .012, .015); handle(m, BRASS, (-.08, 0, .012), (.08, 0, .012), d=.02)
        cush(m, mt, (x, .385, d / 2 + .01), (cw - .01, .15, d - .02), .05, puff=.015, res=.25, wrinkle=.005, seed=seed + i)
        # channelled back
        k = 3
        for j in range(k):
            roll(m, mt.k(.95), (x + (j - 1) * cw / k, .76, .1), (cw / k, .62, .15), .06, (-8, 0, 0), .015, .3, seed + i * 3 + j)


def drapes(m, w, h, seed=0, share=.3, mt=DRAPE):
    """Heavy curtains either side of a window centred on the local origin."""
    y1 = h / 2 + .14
    m.rod(ALU, (-w / 2 - .3, y1, .1), (w / 2 + .3, y1, .1), .012, n=6)
    for s in (-1, 1): curtain(m, mt, (s * (w / 2 + .28), .11), (s * (w / 2 - w * share), .11), -h / 2 - .14, y1, None, .035, seed + s)


def lounge(m, L):
    UP = soft('velour', '#786a56', tile=.6, grime=.15)
    with m.place((-X + .012, 0, -2.9), 90):
        settee(m, 2.8, UP, 4, 1)
        with m.at((0, 1.45, 0)): drapes(m, 1.4, .5, 20, .25)
        prop(m, 'throw_pillows_01', (1.12, .44, .3), -25, only='01$', tris=700, res=256, sat=.45, gain=.8, s=.9)
        throw(m, soft('cord', '#5e5a3a', tile=.3), (.75, .64, .27), .38, (-15, -15, -6), 2)
        overhead(m, 2.8, 1.98, .36, WOOD, 4)
        m.light((-1.1, 1.9, .3), WARM, .8, 2.6, (1.1, 1.9, .3), fall=.8, dir=(0, -1, .4), cone=150, size=.05, name='bunkW')
        # a blanket thrown over the end
        cols = [g_box(1.2, .46, .62).xf(T(0, .23, .32)), g_box(1.2, .6, .16).xf(T(0, .76, .1)), ground(2)]
        Q = simcloth(sheet(.7, .9, 18, (0, .62, .42), 15, .03, 5), cols, frames=45, key='blanket')
        m.add(clothg(Q, .7, .9, 1 if m.hi else 2), soft('weave', '#6a3a2a', tile=.4), T(-.95, 0, 0))
    with m.place((X - .012, 0, -3.65), -90):
        settee(m, 2.4, UP, 3, 7)
        with m.at((0, 1.45, 0)): drapes(m, 1.3, .5, 30, .25)
        prop(m, 'throw_pillows_01', (-.9, .44, .3), 20, only='02$', tris=700, res=256, sat=.45, gain=.8, s=.9)
        throw(m, soft('velour', '#7a3424', tile=.4), (.95, .64, .27), .38, (-15, -20, 6), 3)
        overhead(m, 2.4, 1.98, .36, WOOD, 4)
        m.light((-.9, 1.9, .3), WARM, .8, 2.6, (.9, 1.9, .3), fall=.8, dir=(0, -1, .4), cone=150, size=.05, name='bunkE')
    # between galley and bunk
    with onwall(m, (X - .012, 0, -2.08), (-1, 0, 0)):
        pads(m, PADM, -.34, .12, .34, 1.0, 1, 2, .02, .04)
        prop(m, 'dartboard', (0, 1.6, 0), origin='wall', tris=500, res=256, sat=.6, s=.9)
    # workbench opposite the galley
    with m.place((-X + .012, 0, -.8), 90):
        locker(m, 1.2, .82, .48, WOOD, 2, 0, paint('#7a6448', .4, wear=.15), BRASS, True)
        prop(m, 'metal_toolbox', (.3, .86, .25), -8, tris=1400, res=256, sat=.6)
        prop(m, 'retro_multimeter', (-.05, .86, .18), 15, tris=600, res=128, drop='cables')
        for i in range(3): jar(m, (-.45 + i * .1, .86, .12 + (i % 2) * .05), '#7a1424')
        carton(m, (-.3, .86, .33), (.2, .26, .09), '#3a5070', 'chow', -10)
        m.label('jamnote', (-.3, 1.35, .005), .3, .21)
        prop(m, 'wall_clock', (.25, 1.75, 0), origin='wall', tris=500, res=256)
        extinguisher(m, (.48, 1.3, 0))
        overhead(m, 1.2, 2.02, .34, WOOD, 2)
    # entry door
    with onwall(m, (-X, 0, .6), (1, 0, 0)):
        with m.at((0, 1.0, 0)):
            reveal(m, MOULD2, rrect(.9, 2.0, .02, 1), .12)
            bezel(m, MOULD, .9, 2.0, .06, .04, .04, b=.012)
        m.box(ALU, (0, .01, -.05), (.9, .03, .2))
        with m.at((.56, 1.3, .012)):
            plate_(m, ALU, .07, .16, .01); led(m, (0, .04, .01), '#ff3020', .012, True, sq=True); led(m, (0, -.03, .01), '#ffb030', .012, True, sq=True)
    with m.part('door', (-X - .04, 0, 1.05), solo=True, nobake=1):
        with onwall(m, (-X - .04, 0, .6), (1, 0, 0)):
            m.ring(MOULD, rrect(.88, 1.98, .04, cy=1.0), rrect(.36, .4, .1, cy=1.5), .05, (0, 0, -.03))
            with m.at((0, 1.5, .02)): bezel(m, ALU, .36, .4, .04, .02, .1); reveal(m, BLACK, rrect(.36, .4, .1), .06)
            pads(m, PADM, -.36, .12, .36, 1.0, 2, 3, .02, .04, z=.02)
            handle(m, CHROME, (.36, 1.05, .02), (.36, 1.2, .02), d=.04, r=.012)
            m.label('airlock', (0, 1.12, .025), .44, .1)
    # coats beside the door
    hung(m, soft('weave', '#2c3244', tile=.4), (-X + .012, 1.9, 1.32), (1, 0, 0), .9, .4, 1)
    
    rear(m)
    # ceiling: a dropped spine with downlights
    with m.shell():
        sp = [(-.42, H), (.42, H), (.34, H - .07), (-.34, H - .07)]
        m.ext(CEIL, sp, ZC - Z0 - .1, (0, 0, Z0), plane='xy')
    for i, z in enumerate((.7, -1.3, -3.3)):
        for s in (-1, 1): downlight(m, (s * .18, H - .07, z), .05)
        m.light((0, 2.3, z), WARM, 1.5, 4.2, fall=.5, dir=(0, -1, 0), cone=140, size=.15, real=4, range=7, pri=3, name=f'spine{i}')
    with onwall(m, (0, H - .07, -2.3), (0, -1, 0), (0, 0, 1)): louvre(m, MOULD2, .4, .4, 10)
    for s, z in ((-1, -2.9), (1, -3.65)): m.light((s * 1.5, 1.45, z), '#8aa8ff', .3, 2.8, ch=7, dir=(-s, -.2, 0), cone=150, size=.4)


def rear(m):
    with onwall(m, (0, 0, Z0), (0, 0, 1)):
        # arched, quilted surround to the rear window
        outer = np.array(m.arch(1.6, 1.15, 'round', 16, .95)); inner = np.array(m.arch(1.1, .78, 'round', 16, 1.12))
        m.ext(WALL, [(-.82, .9), (.82, .9), (.82, 2.12), (-.82, 2.12)], .012, plane='xy', holes=[inner.tolist()], caps=(False, True))
        reveal(m, MOULD2, inner, .15, .01)
        O, I_ = resample(np.vstack([outer, outer[:1]]), 200), resample(np.vstack([inner, inner[:1]]), 200)
        n = 16 if m.hi else 1
        if m.hi:
            for i in range(n):
                a, b = int(i * 199 / n), int((i + 1) * 199 / n)
                def f(u, v):
                    t = a + (b - a) * u; j = min(int(t), 198); fr = t - j
                    p0 = I_[j] * (1 - fr) + I_[j + 1] * fr; p1 = O[j] * (1 - fr) + O[j + 1] * fr; p = p0 * (1 - v) + p1 * v
                    k = math.sin(math.pi * u) ** .5 * math.sin(math.pi * v) ** .5
                    return (p[0], p[1], .012 + .035 * k)
                g = skin(patch(f, 5, 5), out=(0, 0, 1))
                m.add(shadeby(g, .82 + .18 * np.clip((g.P[:, 2] - .012) / .035, 0, 1)), PADM)
        else: m.ring(PADM, outer, inner, .04)
        for s in (-1, 1): curtain(m, soft('weave', '#a89c84', tile=.4), (s * .56, -.05), (s * .12, -.05), 1.1, 1.92, 6, .02, 44 + s)
        # pegboard and tools on the west side
        with m.at((-1.22, 1.55, 0)):
            plate_(m, paint('#a89c84', .7, wear=0), .72, .95, .02, .01); m.label('peg', (0, 0, .022), .7, .93)
            for i in range(3): prop(m, 'combination_wrench', (-.2, .36 - i * .07, .035), rot=(90, 0, 90), origin='mid', tris=200, res=128, s=.9 - i * .12)
            prop(m, 'adjustable_wrench', (.18, .3, .04), origin='mid', tris=300, res=128)
            prop(m, 'pliers', (.05, .05, .04), origin='mid', tris=300, res=128, sat=.6)
            prop(m, 'cross_pein_hammer', (-.22, -.1, .04), origin='mid', tris=300, res=128)
            for i, k in enumerate(('_a', '_b')): prop(m, 'screwdrivers_02', (.2 + i * .06, -.05, .04), rot=(90, 0, 0), only=k, origin='mid', tris=150, res=128)
            coil(m, (.12, -.2, .02), (0, 0, 1), .09)
        # speaker grille and a hanging jacket on the east
        with m.at((1.25, 1.75, .012)):
            m.lathe(ALU, [(.14, 0), (.14, .02), (.12, .03), (0, .035)], 20, axis='z')
            if m.hi:
                for i in range(-4, 5): m.box(DARK, (0, i * .024, .034), (2 * math.sqrt(max(0, .11 ** 2 - (i * .024) ** 2)), .01, .004))
        hung(m, soft('cloth', '#7a8494', tile=.4), (1.25, 1.58, .012), (0, 0, 1), .7, .42, 5)
    with m.place((0, 0, Z0 + .012), 0):
        locker(m, 3.26, .78, .4, WOOD, 6, 0, paint('#7a6448', .4, wear=.15), BRASS)
        prop(m, 'boombox', (-.1, .82, .2), 5, tris=1200, res=256, s=.85, cut=False)
        prop(m, 'vintage_radio_transceiver', (.62, .82, .2), -15, tris=900, res=256, drop='antenna|cable')
        prop(m, 'plastic_thermos', (-.62, .82, .22), 30, tris=500, res=128, sat=.7)
        for i in range(5): book(m, (-1.2 + (i % 2) * .02, .82 + i * .04, .2), ['#5a2420', '#2a4058', '#8a7030'][i % 3], i * 13)
        prop(m, 'wooden_bowl_01', (1.15, .82, .2), tris=500, res=128, s=.8)
        for i in range(3): prop(m, 'food_apple_01', (1.11 + i * .05, .85 + (i == 2) * .04, .18 + (i % 2) * .05), i * 70, tris=150, res=128, sat=.7)
    # dog bowl
    m.lathe(CHROME, [(.15, 0), (.15, .01), (.115, .08), (.105, .08), (.09, .03), (0, .03)], 20, (-.75, 0, -4.68))
    m.cyl(soft('shag', '#6a4020', tile=.2), (-.75, .03, -4.68), .095, .03, 12)
    # laundry basket
    prop(m, 'wicker_basket_02', (.78, 0, -4.66), 20, only='base', tris=1400, res=256, s=1.9)
    for i, c in enumerate(('#8a3a2c', '#b8b0a0')): rag(m, soft('cloth', c, tile=.3), (.78, .3 + i * .04, -4.66), .4, i, i * 80)


def fittings(m):
    # belly hatch
    z = -.6
    with m.shell():
        for s in (-1, 1):
            m.box(GREY3, (s * .47, -.3, z), (.04, .6, .98)); m.box(GREY3, (0, -.3, z + s * .47), (.98, .6, .04))
    m.ext(ALU, rrect(1.04, 1.04, .08), .015, (0, 0, z), plane='top', holes=[rrect(.9, .9, .04)])
    for s in (-1, 1): m.rod(CHROME, (s * .2, -.6, z + .42), (s * .2, -.05, z + .42), .015)
    for i in range(2): m.rod(CHROME, (-.2, -.2 - i * .25, z + .42), (.2, -.2 - i * .25, z + .42), .015)
    with m.part('hatch', (.45, 0, z), solo=True, nobake=1):
        m.box(M_('tread', '#6e685e', .5, .5, tile=.5), (0, -.015, z), (.89, .04, .89), .005)
        m.torus(CHROME, (-.3, .01, z), .05, .01, 10, 4)
        m.label('hatchl', (0, .008, z), .4, .2, (0, 1, 0), (0, 0, 1))
    # reserve tank
    z = .4
    m.ext(ALU, rrect(.5, .5, .06), .012, (0, 0, z), plane='top', holes=[rrect(.4, .4, .03)])
    m.ext(paint('#6a6a50', .6), rrect(.4, .4, .03), .01, (0, -.12, z), plane='top', holes=[ngon(.11, 16)])
    for s in (-1, 1): m.box(GREY3, (s * .205, -.06, z), (.01, .12, .4)); m.box(GREY3, (0, -.06, z + s * .205), (.4, .12, .01))
    m.add(g_cyl(.11, .3, 16, caps=False).flip(), IRON, T(0, -.42, z))
    m.cyl(glow('#ffb030', 4, chan=6), (0, -.3, z), .11, .01, 16)
    m.lamp((0, .05, z), '#ffb030', .45, 6, k=.6, soft=1)
    m.light((0, .4, z), '#ffb030', 1.2, 3.5, ch=6, pri=4)
    with m.part('tank', (0, 0, z + .2), solo=True, nobake=1):
        m.box(paint('#7a7458', .5, wear=.5), (0, -.005, z), (.39, .025, .39), .005)
        m.torus(CHROME, (0, .012, z - .12), .03, .007, 8, 4)
        m.label('tankl', (0, .01, z + .03), .3, .16, (0, 1, 0), (0, 0, 1))



def mess(m):
    r = random.Random(11)
    with m.part('mess', (0, 0, -2), solo=True, nobake=1):
        cols = [soft('cloth', c, tile=.3) for c in ('#b8b2a4', '#7a3028', '#3c4a64', '#a89878', '#5a6038')]
        for i, (x, z) in enumerate(((-.72, -1.7), (.7, -2.05), (-.62, -3.9), (.72, -4.25), (-.85, -.3))):
            rag(m, cols[i], (x, 0, z), .5, i % 3, r.uniform(0, 360))
        for i in range(8):
            x, z = r.choice((-1, 1)) * r.uniform(.55, .95), r.uniform(-4.4, 1.2)
            if i % 3 == 0: prop(m, 'long_life_food', (x, .045, z), rot=(0, r.uniform(0, 360), 90), origin='mid', only='beans', tris=300, res=256, sat=.7)
            elif i % 3 == 1: m.add(g_flat(*(lambda g: (g.P, g.I))(blob(.04, n=7, f=lambda P, N: P * (1 + .35 * wobble(N, 4, i))[:, None]))), paint('#c8c4b8', .9, wear=0), T(x, .035, z))
            else: papers(m, (x, .0, z), 2, i, .1)
        with m.place((.72, 0, -2.55), 20):
            m.slab(paint('#a88c68', .8, wear=0), (0, 0, 0), (.4, .05, .4)); m.label('pizza', (0, .052, 0), .36, .36, (0, 1, 0), (0, 0, 1))
        with m.place((-.7, .03, -2.3), 40):
            m.cyl(paint('#c8bca0', .5), (-.1, 0, 0), .018, .2, 8, axis='x')
            for s in (-1, 1):
                for t in (-1, 1): m.ball(paint('#c8bca0', .5), (s * .1, 0, t * .018), .025, n=8)
        m.ball(soft('shag', '#a8b040', tile=.1), (.6, .035, .9), .035, n=10)
        rag(m, cols[2], (-1.3, .45, -1.95), .5, 1, 30)


def build():
    L = layout('rv')
    def f(m):
        m.minfeat = .05
        shell_(m); cab(m, L); partition(m); galley(m); lounge(m, L); fittings(m); mess(m)
        for x, z in ((.3, -1.8), (-.4, -3.3), (.5, .9), (-.3, 2.4)): m.stain('stain', (x, 0, z), .8, a=.25)
        m.clutter += 10
    export_set(f, 'rv', reach=1.0, cell=.3, strength=.85, compact=.0006)
