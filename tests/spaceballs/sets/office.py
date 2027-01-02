"""President Skroob's office in Spaceball City: bays of grey panelling framed in prismatic light, a dark polished
floor with pale inlays, and a suite of black lacquer."""
from exec import *
from relief import coin

XW, ZW, H, C = 7., 6., 3.9, 2.2
FLOOR = M_('terrazzo', '#34363a', .24, wear=0, grime=.05, tile=2.4)
INLAY = M_('terrazzo', '#6e7074', .26, wear=0, grime=.05, tile=2.4)
INLAY2 = M_('terrazzo', '#26282c', .24, wear=0, grime=.05, tile=2.4)
CEIL = M_('satin', '#4a4e54', .8, wear=0, grime=.05, tile=2.5)
BACK = paint('#2a2c30', .6, wear=0, grime=.1)
COOL = '#e6e8f0'


def aircan(m, p, lying=False, yaw=0):
    with m.at(p, (90 if lying else 0, yaw, 0)):
        m.lathe(gloss('#2e6a44', .3, wear=0), [(0, 0), (.033, 0), (.036, .008), (.036, .15), (.03, .17), (.016, .182), (0, .183)], 14)
        m.cyl(paint('#d8d8d0', .4, wear=0), (0, .05, 0), (.0365), .06, 14, caps=False)
        m.cyl(paint('#d8d8d0', .4, wear=0), (0, .18, 0), .016, .03, 8)


def bigdesk(m):
    """Kidney-shaped lacquer desk on two drums. Sitter at -z."""
    n = 56 if m.hi else 24
    def outline(k=1.):
        pts = []
        for t in np.linspace(0, TAU, n, endpoint=False):
            x, z = math.cos(t), math.sin(t)
            x = math.copysign(abs(x) ** .7, x) * 1.6; z = math.copysign(abs(z) ** .8, z) * .62
            z += .18 * (x / 1.6) ** 2 * -1 + .08   # wraps toward the sitter
            pts.append((x * k, z * k))
        return pts
    rounded(m, LAC, outline(), .72, .8, .025, 3)
    m.prism(MIRROR, outline(1.004), .738, .752)
    m.prism(LAC2, outline(.97), .69, .72)
    # drum pedestals
    for s in (-1, 1):
        cx = s * 1.0
        if s < 0:
            # the secret drawer lives in this one (world +x)
            with m.at((cx, 0, -.02)):
                arc = lambda k: [(math.cos(t) * .45 * k, math.sin(t) * .5 * k) for t in np.linspace(-.75, math.pi + .75, 24 if m.hi else 12)]
                m.prism(LAC, arc(1), .04, .72); m.prism(LAC2, arc(.95), 0, .04)
                for y in (.12, .36): m.prism(MIRROR, arc(1.01), y, y + .025)
                m.box(LAC, (0, .27, -.36), (.66, .46, .2), .01); m.box(MIRROR, (0, .372, -.462), (.64, .025, .01))
                m.box(DARK, (0, .61, -.1), (.6, .2, .3))
                with m.part('drawer', (0, .6, -.45), solo=True, nobake=1):
                    m.box(LAC, (0, .61, -.46), (.62, .2, .04), .01); handle(m, MIRROR, (-.1, .61, -.48), (.1, .61, -.48), (0, 0, -1), .025, .008)
                    m.box(soft('velvet', '#4a1018'), (0, .53, -.22), (.54, .02, .46))
                    for q in (-1, 1): m.box(LAC2, (q * .27, .6, -.22), (.02, .14, .46))
                    m.box(LAC2, (0, .6, .01), (.54, .14, .02))
                    for i in range(5): aircan(m, (-.2 + i * .1, .58, -.42), True)
                    for i in range(4): aircan(m, (-.15 + i * .1, .58, -.21), True)
        else:
            drum(m, .5, .72, (cx, 0, -.02), bands=(.17, .5), s=(.9, 1, 1))
    mod = [(-.8, .4), (.8, .4), (.8, .5), *[(x, .5 + .12 * (1 - (x / .8) ** 2)) for x in np.linspace(.7, -.7, 9)], (-.8, .5)]
    m.prism(LAC, mod, .1, .72)
    m.prism(MIRROR, [(x, z + (.006 if z > .45 else 0)) for x, z in mod], .36, .385)
    y = .8
    m.box(M_('nappa', '#26282c', .5, wear=0, tile=.5), (0, y + .004, -.12), (.8, .008, .46), .003)
    prop(m, 'office_notepads', (.08, y + .009, -.14), 8, only='a4_a', res=256)
    prop(m, 'office_notepads', (-.16, y + .011, -.1), -12, only='a4_b', res=256)
    prop(m, 'stationery_supplies', (.2, y + .014, -.2), 60, only='pen_fancy', tris=200, res=128)
    prop(m, 'binder_notebook', (.42, y, -.3), 80, only='closed', tris=400, res=128, s=1.2)
    deskphone(m, (.72, y, -.18), 160)
    lettertray(m, (-1.0, y, -.02), 160, 1, key='secret')
    with m.place((-.55, y, .22), 175): keydeck(m, .5, .28, .09, seed=3)
    with m.place((.5, y, .3), 190): keydeck(m, .32, .2, .06, seed=5)
    arclamp(m, (1.15, y, .1), 215)
    penstand(m, (0, y, .3), 180)
    globe(m, (-1.3, y, .12), .08, M_('smudge', '#8a8e94', .35, .8, wear=0))
    spire(m, (1.3, y, -.12), .5, .07, n=3)


def surgery(m, x, z):
    """The doctor's kit, wheeled in for the occasion. Built around a table facing -x."""
    with m.part('surgery', (x, 0, z), solo=True, nobake=1):
        with m.place((x, 0, z), -90):
            # local +z is the way the patient faces; local +x is world +z
            # overhead lamp on an articulated arm
            m.cyl(ENAMEL, (0, H - .08, -.3), .18, .08, 16); m.rod(ENAMEL, (0, H - .08, -.3), (0, 3.25, -.3), .04, n=10)
            m.rod(ENAMEL, (0, 3.25, -.3), (.3, 3.25, .5), .035, n=8); m.ball(ENAMEL, (.3, 3.25, .5), .06, n=10)
            m.rod(ENAMEL, (.3, 3.25, .5), (0, 3.05, .75), .03, n=8)
            m.tube(ENAMEL, [(.3 * 0, 3.05, .75), (0, 3.0, .75), (0, 2.95, .75)], .03, 6)
            with m.at((0, 2.72, .75), (-18, 0, 0)): oplamp(m)
            with m.place((-.3, 0, -1.85), 10): anaesthesia(m)
            with m.place((.75, 0, -1.75), -15): ivpole(m)
            with m.place((2.15, 0, .35), -60): mayostand(m, 2)
            with m.place((-1.35, 0, -1.75), 25):
                trolley(m)
                draped(m, SCRUB, .7, .42, .91, .06, 4)
                instruments(m, (-.12, .915, 0), 7, 8)
                prop(m, 'medical_tape', (.25, .915, -.1), tris=200, res=128)
                m.lathe(MIRROR, [(0, 0), (.06, 0), (.1, .06), (.095, .06), (.055, .008), (0, .008)], 14, (.24, .915, .1))
                for i in range(3): m.box(LINEN if i % 2 else SCRUB, (-.15, .29 + i * .06, 0), (.36, .055, .3), .02)
                prop(m, 'medical_box', (.2, .26, 0), 90, tris=500, res=256, s=.8)
            # spare gas on a hand cart
            with m.place((1.5, 0, -1.35), -40):
                gasbottle(m, (-.12, .06, 0)); gasbottle(m, (.12, .06, 0), '#3a5488')
                m.box(STEEL, (0, .04, 0), (.5, .03, .28)); m.tube(STEEL, [(-.25, .05, -.13), (-.25, 1.2, -.13), (.25, 1.2, -.13), (.25, .05, -.13)], .012, 5)
                m.box(BLACK, (0, .9, .11), (.5, .04, .01))
                for s in (-1, 1): m.cyl(BLACK, (s * .27 - .02, .1, -.15), .1, .04, 12, axis='x')
            with m.place((-2.3, 0, -1.2), 60):
                # kick bucket and stool
                m.lathe(MIRROR, [(0, .1), (.13, .1), (.17, .35), (.165, .35), (.125, .11), (0, .11)], 16)
                for i in range(3): castor(m, (math.cos(i * 2.1) * .12, 0, math.sin(i * 2.1) * .12), .03)
                m.cyl(STEEL, (0, .07, 0), .14, .03, 12)
            with m.at((-1.5, 0, -.6)):
                starfoot(m, .25); m.rod(MIRROR, (0, .12, 0), (0, .55, 0), .025); cush(m, M_('nappa', '#2c3a3c', .4, tile=.4), (0, .6, 0), (.36, .09, .36), .04, res=.2, f=lambda P, N: P * np.column_stack([1 - .2 * (P[:, 2] / .18) ** 2, P[:, 0] * 0 + 1, 1 - .2 * (P[:, 0] / .18) ** 2]))
            # putting green, for quiet moments
            m.box(soft('carpet', '#34443a', tile=.5), (0, .008, 2.6), (.7, .016, 2.0), skip='-y')
            m.ball(ENAMEL, (.05, .037, 2.15), .021, n=8); m.add(g_disc(.055, 14), DARK, T(0, .018, 3.3))
            m.rod(MIRROR, (0, .02, 3.3), (0, .6, 3.3), .005, n=4); m.add(g_poly([(0, .6, 3.3), (.16, .55, 3.3), (0, .5, 3.3)], (0, 0, 1)).two(), soft('cloth', '#a02828'))
            m.clutter += 10
    with m.part('slabbase', (x, 0, z), solo=True, nobake=1):
        with m.place((x, 0, z), -90):
            m.box(ENAMEL, (0, .1, -.25), (.7, .14, 1.1), .04, seg=2)
            for sx in (-1, 1):
                for sz in (-1, 1): castor(m, (sx * .28, 0, -.25 + sz * .45), .04)
            m.box(ENAMEL, (0, .45, -.3), (.3, .6, .36), .03, seg=2); m.box(MIRROR, (0, .85, -.3), (.22, .3, .26), .01)
            m.cyl(STEEL, (-.5, 1.0, -.12), .06, 1.0, 12, axis='x')
            for s in (-1, 1): m.beam(ENAMEL, (s * .12, .9, -.3), (s * .46, 1.0, -.12), .06, .1, .01)
            m.rod(MIRROR, (0, .3, -.05), (0, .8, -.15), .03); m.rod(ENAMEL, (0, .2, -.02), (0, .55, -.1), .045)
    with m.part('slab', (x, 1.05, z), solo=True, nobake=1):
        with m.place((x, 1.05, z), -90):
            hide_ = M_('nappa', '#33221a', .62, wear=.05, grime=.15, tile=.7)
            cush(m, hide_, (0, .1, 0), (.8, 2.1, .14), .055, puff=.01, res=.14, wrinkle=0, seed=7, e=3)
            if m.hi:
                # stitched welting round the face
                q = rrect(.74, 2.04, .05, 4, 0, .1); q = [(x, y, .062) for x, y in q]; m.tube(hide_.k(.8), q + q[:1], .006, 5, closed=True, caps=False)
            m.box(STEEL, (0, .1, -.09), (.72, 2.04, .04), .01)
            for s in (-1, 1): m.box(MIRROR, (s * .43, .1, -.06), (.012, 1.7, .03))
            m.box(STEEL, (0, -.92, .2), (.62, .03, .3), .008)
            for s in (-1, 1): m.beam(STEEL, (s * .25, -.93, -.06), (s * .25, -.93, .3), .03, .05)
            strap = M_('nappa', '#1c1614', .55, wear=.1, tile=.3)
            # one broad strap drawn across the waist
            yy, zf = .12, .318
            half = [(.43, -.05), (.42, .06), (.37, .09), (.24, .15), (.16, .225), (.1, zf - .02)]
            pts = [(-x, yy, z) for x, z in half] + [(0, yy, zf)] + [(x, yy, z) for x, z in half[::-1]]
            m.add(sweep(pts, [(.032, .005)] * len(pts), 8, 3 if m.hi else 1, up=(0, 0, 1), e=5), strap)
            m.box(STEEL, (.2, yy, .192), (.04, .076, .01), .003, rot=(0, 43, 0))


def walls(m, ring, names):
    for i in range(8):
        a, b = ring[i], ring[(i + 1) % 8]; n = names[i]
        fr, Ln = along(m, a, b)
        with fr, m.shell():
            h2 = Ln / 2
            top = H - .42
            # frieze of light all round, and a pier of light at each corner
            litband(m, -h2 + .02, top + .06, h2 - .02, H - .08, e=1.5, mull=1.0)
            m.box(SATIN3, (0, top + .02, .06), (Ln, .05, .12), skip='-z')
            litpier(m, -h2 + .3, .0, top, .5, .14, 1.7)
            x0, x1 = -h2 + .6, h2 - .06
            def run_(u0, u1, k=1, **kw):
                w = (u1 - u0) / k
                litband(m, u0 + .03, .1, u1 - .03, .42, e=1.4)
                m.box(SATIN3, ((u0 + u1) / 2, .04, .05), (u1 - u0, .08, .1), skip='-z-y')
                for j in range(k):
                    with m.at((u0 + (j + .5) * w, 0, 0)): bay(m, w - .02, .46, top - .02, **kw)
            if n == 'e':
                # local x == world z
                run_(x0, -3.62, t=.12); run_(-1.18, x1, 2)
                m.box(SATIN, (-2.4, (2.95 + top) / 2, .06), (2.44, top - 2.95, .12), .01, skip='-z')
                with m.at((-2.4, 3.2, .12)):
                    m.rect(LAC2, (0, 0, .004), 1.2, .3)
                    r = random.Random(4)
                    for q in range(12 if m.hi else 0):
                        for j in range(2): led(m, (-.5 + q * .09, -.06 + j * .12, .004), r.choice(('#ffb040', '#f0f0e0', '#ff5030')), .025, r.random() < .5, sq=True, e=1.8)
            elif n == 'w':
                # local x == -world z; the screen sits at world z = -1.2
                sx, sw, sh, sy = 1.2, 3.6, 2.1, 2.0
                litband(m, x0 + .03, .1, x1 - .03, .42, e=1.4); m.box(SATIN3, ((x0 + x1) / 2, .04, .05), (x1 - x0, .08, .1), skip='-z-y')
                with m.at((sx, 0, 0)):
                    fw = sw + .7; y0, y1 = .46, top - .02
                    for s in (-1, 1): m.box(SATIN, (s * (sw / 2 + .175), (y0 + y1) / 2, .1), (.35, y1 - y0, .2), .012, skip='-z')
                    m.box(SATIN, (0, (y0 + sy - sh / 2) / 2, .1), (sw, sy - sh / 2 - y0, .2), .012, skip='-z')
                    m.box(SATIN, (0, (y1 + sy + sh / 2) / 2, .1), (sw, y1 - sy - sh / 2, .2), .012, skip='-z')
                    with m.at((0, sy, 0)):
                        reveal(m, SATIN3, rrect(sw + .02, sh + .02, 0), .16, .2)
                        bezel(m, ALU, sw + .02, sh + .02, .03, .015, 0, .2, b=0)
                    m.rect(DARK, (0, sy, .05), sw, sh); m.screen('main', (0, sy, .07), sw, sh)
                run_(x0, sx - sw / 2 - .9, t=.15)
                litpier(m, sx - sw / 2 - .62, .46, top, .42, .14, 1.6)
                run_(sx + sw / 2 + .37, x1, t=.12)
                with m.at(((x0 + sx - sw / 2 - .9) / 2, 1.5, .06)):
                    m.box(LAC2, (0, 0, .03), (.7, 1.0, .06), .01); keys2(m, (0, 0, .064), .6, .9, (0, 0, 1), (0, 1, 0), 1.2, .6)
            elif n == 'n':
                run_(x0, -1.75, t=.2); run_(-1.75, 1.75, t=.25); run_(1.75, x1, t=.2)
                coin(m, (0, 2.22, .06), .96, (0, 0, 1), 'IN SKROOB WE TRUST', 'PRESIDENT FOR LIFE', 'skroob', col='#9a9a98', metal=.7, rimc='#a89878', res=768)
                for q in (-1, 1):
                    cx = q * ((1.75 + (x1 if q > 0 else -x0)) / 2)
                    with m.at((cx, 2.0, .06)):
                        m.box(SATIN2, (0, 0, .02), (1.3, 1.9, .04), .01, skip='-z')
                        slats(m, 1.1, 1.7, .04, SATIN2.k(.9), .05)
            elif n == 's':
                run_(x0, x1, 3)
                with m.at((1.6, 2.0, .06)):
                    m.box(LAC, (0, 0, .04), (2.3, 1.5, .08), .015, skip='-z'); monitor(m, 2.1, 1.3, live='map', d=.1, frame=ALU, t=.03)
                    m.screens[-1]['p'] = r3(m.w((0, 0, .09)))
                with m.at((-1.75, 2.1, .06)):
                    m.box(LAC2, (0, 0, .03), (1.6, .8, .06), .01, skip='-z'); keys2(m, (0, 0, .064), 1.5, .7, (0, 0, 1), (0, 1, 0), 1.2, .8)
            else:
                run_(x0, x1, t=.18)
                mid = (x0 + x1) / 2
                if n == 'nw':
                    for q in (-1, 1): m.rect(glow('#e4eaff', 1.6, chan=5), (mid + q * .7, 1.9, .066), .05, 2.0)
                if n == 'sw':
                    with m.at((mid, 1.9, .06)): slats(m, 1.2, 1.8, 0, SATIN2, .06)


def build():
    L = layout('office'); mk_ = L['marks']
    def f(m):
        m.minfeat = .06
        ring = [(-XW + C, -ZW), (XW - C, -ZW), (XW, -ZW + C), (XW, ZW - C), (XW - C, ZW), (-XW + C, ZW), (-XW, ZW - C), (-XW, -ZW + C)]
        names = ['s', 'se', 'e', 'ne', 'n', 'nw', 'w', 'sw']
        sc = lambda k, y=0: [(x * k, y, z * k) for x, z in ring]
        with m.shell():
            m.floor(INLAY, -XW, -ZW, XW, ZW, 0, cell=.7)
            m.ceil(CEIL, -XW, -ZW, XW, ZW, H, cell=1.2)
            # great inlaid circles
            nd = m.n(72, 32)
            m.add(g_disc(3.3, nd), INLAY2, T(0, .004, -1.6)); m.add(g_disc(1.1, nd), INLAY, T(.9, .008, -1.2)); m.add(g_disc(.5, nd), FLOOR, T(-1.3, .008, -2.6))
            m.add(g_poly(sc(.995, .002), (0, 1, 0), [sc(.9, .002)]), FLOOR)
            # stepped ceiling with a hidden cove of light
            o = lambda k: [(x * k, z * k) for x, z in ring]
            m.prism(CEIL.k(1.2), o(.99), H - .3, H, holes=[o(.72)])
            m.prism(CEIL.k(1.4), o(.73), H - .32, H - .26, holes=[o(.68)])
            m.add(g_poly(sc(.7, H - .01), (0, -1, 0), [sc(.64, H - .01)]), lamp('#e4eaff', 1.6, 1))
            m.prism(CEIL.k(1.1), o(.6), H - .12, H, b=.02)
            for i in range(8):
                a, b = np.array(ring[i]), np.array(ring[(i + 1) % 8])
                holes = [(-3.4 - a[1], -1.4 - a[1], 0, 2.8)] if names[i] == 'e' else []
                m.wall(BACK, a, b, 0, H, holes)
            for x, z in ((-1.6, 2.4), (1.6, 2.4), (-1.8, -1.5), (1.8, -1.5), (0, .4), (0, -3.0)): downlight(m, (x, H - .12, z), .08, '#f0f2ff', 3, 1, ALU, .2)
        walls(m, ring, names)
        # door: slatted leaves in a deep surround
        with m.place((XW, 0, -2.4), -90):
            for s in (-1, 1): m.box(SATIN2, (s * 1.1, 1.45, .02), (.2, 2.9, .34), .015)
            m.box(SATIN2, (0, 2.9, .02), (2.4, .2, .34), .015)
            for s in (-1, 1): m.box(ALU, (s * 1.0, 1.4, .19), (.03, 2.8, .02))
            for s, nm in ((1, 'L'), (-1, 'R')):
                with m.part('door' + nm, (0, 0, 0), solo=True, nobake=1):
                    m.box(SATIN2, (s * .5, 1.4, 0), (1.0, 2.8, .1), .01)
                    for fz in (1, -1):
                        with m.at((s * .5, 1.4, fz * .05), (0, 0 if fz > 0 else 180, 0)):
                            slats(m, .8, 2.5, 0, SATIN.k(.95), .06)
                            m.framebox(SATIN, (0, 0, 0), .8, 2.5, .08, .02)
            with m.shell():
                m.room(-1.2, -4, 1.2, 0, 2.9, FLOOR, SATIN3, SATIN3, {'n': [(-1.2, 1.2, 0, 2.9)]})
                for q in (-1, 1):
                    with m.at((q * 1.2, 0, -2), (0, -q * 90, 0)):
                        litband(m, -1.8, 2.4, 1.8, 2.7, e=1., ch=7); bay(m, 3.6, .3, 2.3, SATIN2, t=.15, d=.08, inset=.04, split=1)
                with m.at((0, 0, -4)): bay(m, 2.2, .2, 2.7, SATIN2, t=.15, d=.08, inset=.04)
            m.light((0, 2.4, -2), COOL, .8, 6, ch=7)
            with m.at((1.38, 1.3, .12)): m.box(LAC2, (0, 0, .01), (.14, .22, .02)); keys2(m, (0, 0, .024), .1, .18, (0, 0, 1), (0, 1, 0), 1.4, .4)
        # desk group
        with m.place((0, 0, 2.65), 180): bigdesk(m)
        m.blob(0, 2.65, 1.9, .9, .5)
        with m.onmark(mk_['chair']):
            with m.part('chair', (0, 0, 0), solo=True, nobake=1): execchair(m)
        # credenza
        with m.place((0, 0, 5.55), 180):
            o2 = rrect(3.5, .6, .28, 6)
            rounded(m, LAC, o2, .08, .85, .02); m.prism(LAC2, rrect(3.4, .5, .24, 4), 0, .08)
            for y in (.2, .7): m.prism(MIRROR, rrect(3.508, .608, .284, 6), y, y + .022)
            with m.at((0, 1.06, -.08)):
                m.box(SATIN, (0, 0, 0), (1.1, .42, .3), .02); keys2(m, (0, 0, .154), 1.0, .34, (0, 0, 1), (0, 1, 0), 1.3, .7)
            cap_.domelamp(m, (1.25, .85, 0)); cap_.domelamp(m, (-1.25, .85, 0))
            prop(m, 'book_encyclopedia_set_01', (.82, .85, .05), 0, only='book0[1-6]', tris=500, res=256, sat=.4)
        standard(m, (2.2, 0, 5.55), 2.8, 10, '#5e626a'); standard(m, (-2.2, 0, 5.55), 2.8, 170, '#2c2e34')
        # tall sculptures flanking the desk wall
        for q in (-1, 1):
            drum(m, .3, .5, (q * 3.6, 0, 5.45), bands=(.8,)); spire(m, (q * 3.6, .5, 5.45), 1.9 + q * .1, .24, yaw=q * 40)
        torchere(m, (-6.55, 0, 1.6)); torchere(m, (-3.5, 0, -5.55)); torchere(m, (.4, 0, -5.6))
        # a pair of horned chairs and a low table in the south-west corner
        with m.place((-5.3, 0, -4.1), 60): hornchair(m)
        with m.place((-4.4, 0, -5.2), 20): hornchair(m)
        drum(m, .3, .46, (-4.7, 0, -3.9), bands=(.85,)); spire(m, (-4.7, .46, -3.9), .7, .1)
        with m.at((4.4, 0, -5.3)):
            drum(m, .32, .9, bands=(.1, .9))
            prop(m, 'bronze_whale_statue', (0, .9, 0), -60, h=.9, tris=2400, res=256, tone='#a8acb0', sat=0, metal=1.)
        # transporter
        px, _, pz, _ = mk_['podIn']
        with m.at((px, 0, pz)): beampad(m, .75, .2, 5, 2.95, H - .3)
        m.light((px, 1.6, pz), '#e8ecff', 1.2, 5, ch=5, pri=3)
        # lounge on the south wall
        with m.place((-1.6, 0, -5.35), 0): lowsofa(m, 2.9)
        with m.place((2.6, 0, -5.6), 0):
            rounded(m, LAC, rrect(2.4, .5, .2, 5), .08, .85, .02); m.prism(LAC2, rrect(2.3, .4, .16, 4), 0, .08); m.prism(MIRROR, rrect(2.408, .508, .204, 5), .6, .622)
            prop(m, 'ceramic_vase_03', (-.7, .85, 0), 20, h=.5, tris=500, res=128, tone='#2a2c30', sat=0)
            globe(m, (.1, .85, 0), .16); spire(m, (.75, .85, 0), .8, .1, yaw=70)
        # sideboard with a suspicious stock of canned air
        with m.place((6.6, 0, .4), -90):
            rounded(m, LAC, rrect(1.8, .55, .15, 4), .08, 1.0, .02); m.prism(LAC2, rrect(1.7, .45, .12, 3), 0, .08); m.prism(MIRROR, rrect(1.808, .558, .154, 4), .5, .522)
            for i, k in enumerate(('bordeaux', 'alsace', 'burgundy')): prop(m, 'wine_bottles_01', (-.65 + i * .13, 1.0, -.1 + (i % 2) * .06), i * 70, only=k, tris=300, res=256)
            for i in range(3): m.lathe(glass('#8090a0', .1), [(0, 0), (.035, 0), (.04, .1), (.036, .1), (.03, .015), (0, .015)], 12, (.1 + i * .12, 1.0, .1))
            aircan(m, (.55, 1.0, -.1)); aircan(m, (.64, 1.0, .03), yaw=50)
            with m.at((0, 2.0, -.33)):
                m.box(LAC, (0, 0, .03), (1.3, .9, .06), .01); m.screen('air', (0, 0, .065), 1.2, .8)
        surgery(m, mk_['table'][0], mk_['table'][2])
        tx, tz = mk_['table'][0], mk_['table'][2]
        m.light((tx - .9, 2.6, tz), '#fff2e6', .8, 5, ch=6, pri=2, dir=(.4, -1, 0), cone=110, name='surgery')
        # light: pools from the ceiling over the places people stand, and a cool wash off the lit frieze
        m.light((0, 3.5, 1.8), '#f2f4ff', 1.5, 7, real=10, range=11, pri=3, dir=(0, -1, .35), cone=120, size=.5, name='desk', shadow=True)
        m.light((0, 3.5, -2.0), '#eef2ff', 1.2, 7, real=8, range=11, pri=3, dir=(0, -1, 0), cone=130, size=.6, name='floor')
        m.light((3.4, 3.4, 2.2), '#f4f2f0', .7, 6, real=4, range=9, dir=(.2, -1, 0), cone=130, size=.5)
        m.light((-3.6, 3.4, -1.0), '#eef2ff', .9, 6, real=6, range=9, dir=(0, -1, 0), cone=130, size=.5, name='watch')
        m.light((4.8, 3.3, -2.4), '#eef2ff', .7, 5, dir=(0, -1, 0), cone=140)
        for i in (0, 2, 4, 6):
            a, b = np.array(ring[i]), np.array(ring[(i + 1) % 8]); d = unit(b - a); nn = np.array([-d[1], d[0]])
            p0, p1 = a + nn * .7 + d * .8, b + nn * .7 - d * .8
            m.light((p0[0], H - .5, p0[1]), COOL, .55, 4.5, (p1[0], H - .5, p1[1]), pri=1)
        for i in (1, 3, 5, 7):
            a, b = np.array(ring[i]), np.array(ring[(i + 1) % 8]); d = unit(b - a); q = (a + b) / 2 + np.array([-d[1], d[0]]) * .8
            m.light((q[0], 2.6, q[1]), COOL, .4, 3.5)
        m.light((-6.2, 2.0, -1.2), '#90a8e0', .9, 5, ch=3, pri=2)
        m.light((0, 3.3, 4.6), '#fff4e8', .35, 3.5, dir=(0, -.7, .7), cone=80, name='coin')
        m.light((0, 3.3, 0), '#ff2010', 2.0, 12, ch=4, pri=3)
        m.clutter += 10
    export_set(f, 'office', reach=1.2, cell=.7, compact=.0006)
