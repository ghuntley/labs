"""President Skroob's office in Spaceball City."""
from capital import *

X, Z, H, C = 7., 6., 4.4, 2.2
FLOOR = M_('deck', '#6e7074', .22, .1, tile=6, wear=.05, grime=.08)
FLOOR2 = M_('paint', '#2c2e32', .18, .05, tile=3, wear=0, grime=.08)
BACK = paint('#3a3c40', .6, wear=0, grime=.2)


def bigdesk(m):
    """Kidney-shaped lacquer desk. Sitter at -z."""
    def outline(k=1.):
        pts = []
        for t in np.linspace(0, TAU, 40 if m.hi else 20, endpoint=False):
            x, z = math.cos(t), math.sin(t)
            x = math.copysign(abs(x) ** .7, x) * 1.6; z = math.copysign(abs(z) ** .8, z) * .62
            z += .18 * (x / 1.6) ** 2 * -1 + .08   # wraps toward the sitter
            pts.append((x * k, z * k))
        return pts
    m.prism(LACQ, outline(), .72, .8, b=.02)
    m.prism(TRIM, outline(1.005), .735, .75)
    # drum pedestals
    for s in (-1, 1):
        cx = s * 1.0
        if s < 0:
            # the secret drawer lives in this one (world +x)
            with m.at((cx, 0, -.02)):
                m.prism(LACQ, [(math.cos(t) * .45, math.sin(t) * .5) for t in np.linspace(-.75, math.pi + .75, 16)], 0, .72)
                m.prism(TRIM, [(math.cos(t) * .455, math.sin(t) * .505) for t in np.linspace(-.75, math.pi + .75, 16)], .36, .39)
                m.box(LACQ, (0, .25, -.36), (.66, .5, .2), .01); m.box(TRIM, (0, .375, -.465), (.6, .03, .01))
                m.box(DARK, (0, .61, -.1), (.6, .2, .3))
                with m.part('drawer', (0, .6, -.45), solo=True):
                    m.box(LACQ2, (0, .61, -.46), (.62, .2, .04), .01); m.box(TRIM, (0, .61, -.49), (.2, .025, .03))
                    m.box(soft('velvet', '#5a1018'), (0, .53, -.22), (.54, .02, .46))
                    for q in (-1, 1): m.box(LACQ2, (q * .27, .6, -.22), (.02, .14, .46))
                    m.box(LACQ2, (0, .6, .01), (.54, .14, .02))
                    for i in range(5): aircan(m, (-.2 + i * .1, .58, -.4), True)
                    for i in range(4): aircan(m, (-.15 + i * .1, .58, -.2), True)
                    m.label('secret', (0, .545, -.1), .4, .12, (0, 1, 0), (0, 0, 1))
        else:
            with m.at((cx, 0, -.02), s=(.9, 1, 1)):
                m.cyl(LACQ, (0, 0, 0), .5, .72, 24); m.cyl(TRIM, (0, .36, 0), .505, .03, 24); m.cyl(TRIM, (0, .04, 0), .505, .03, 24)
    m.prism(LACQ, [(-.8, .4), (.8, .4), (.8, .5), (0, .62), (-.8, .5)], .1, .72)
    m.prism(TRIM, [(-.8, .4), (.8, .4), (.8, .51), (0, .63), (-.8, .51)], .36, .39)
    y = .8
    m.box(hide('#2a3038'), (0, y + .005, -.1), (.8, .01, .45))
    papers(m, (.05, y + .01, -.1), 3, 2, .08)
    phone(m, (.75, y, -.15), 150); tray(m, (-1.05, y, .05), 20); gooseneck(m, (1.2, y, .15), 200)
    spires(m, (-.55, y, .35), .8)
    # intercom and nameplate
    with m.place((.45, y, .3), 180):
        m.taper(LACQ2, (0, 0, 0), (.3, .06, .2), (1, .6), (0, -.04)); keypad(m, (0, .063, -.04), .24, .1, mt=amber())
    with m.place((0, y, .45)):
        m.profile(BRASS, [(-.04, 0), (.04, 0), (0, .1)], -.25, .25); m.label('plate', (0, .052, .024), .46, .08, (0, .37, .93), (0, .93, -.37))
    m.cyl(TRIM, (-.45, y, -.25), .04, .1, 10)
    for i in range(3): m.rod(BRASS, (-.45 + i * .015 - .015, y + .05, -.25), (-.47 + i * .03, y + .17, -.24), .006, n=4)
    # a framed snapshot of the president, by the president
    with m.at((.95, y, .3), (-12, 200, 0)):
        m.box(TRIM, (0, .11, 0), (.18, .22, .015)); m.label('snap', (0, .11, .01), .15, .19)


def surgery(m, x, z):
    """The doctor's kit, wheeled in for the occasion. Built around a table facing -x."""
    WH = paint('#d8dcd8', .4, wear=.2, grime=.2); TEAL = soft('cloth', '#4a8a80')
    with m.part('surgery', (x, 0, z), solo=True):
        with m.place((x, 0, z), -90):
            # local +z is the way the patient faces
            m.add(g_disc(1.5, 32), M_('tiles', '#8c9490', .4, tile=1.5), T(0, .012, 0))
            # overhead lamp
            m.rod(TRIM, (0, 3.0, 0), (0, H, 0), .04); m.rod(TRIM, (0, 3.0, 0), (0, 2.85, .5), .03)
            with m.at((0, 2.8, .55), (20, 0, 0)):
                m.lathe(WH, [(.5, 0), (.45, .12), (.15, .22), (0, .24)], 20)
                m.add(g_disc(.46, 20), glow('#f0f8ff', 3, chan=6), T(0, .01, 0) @ RX(180))
                m.cyl(TRIM, (0, -.12, 0), .03, .13, 8)
            # instrument trolley
            with m.place((1.9, 0, -1.0), -20):
                for q in (-1, 1):
                    for r_ in (-1, 1): m.rod(TRIM, (q * .4, 0, r_ * .25), (q * .4, .95, r_ * .25), .015, n=5)
                for yy in (.3, .92): m.box(TRIM, (0, yy, 0), (.85, .03, .55))
                m.box(TEAL, (0, .94, 0), (.7, .01, .45))
                for i in range(6): m.box(TRIM, (-.25 + i * .1, .955, 0), (.02, .015, .16 + (i % 3) * .05))
                m.box(TRIM, (.2, .96, .1), (.3, .02, .1)); m.box(woodm('#6a4020'), (-.02, .965, .1), (.14, .04, .04))   # an alarming saw
                m.lathe(TRIM, [(0, 0), (.08, 0), (.14, .08)], 12, (-.2, .315, 0)); m.soft(WH, (.2, .38, 0), (.3, .12, .3), .03)
            # drip stand and monitor
            with m.at((-.9, 0, -1.6)):
                m.rod(TRIM, (0, 0, 0), (0, 2.0, 0), .015, n=5); m.rod(TRIM, (-.2, 2, 0), (.2, 2, 0), .012, n=4)
                for i in range(4): m.rod(TRIM, (0, .1, 0), (math.cos(i * 1.57) * .3, 0, math.sin(i * 1.57) * .3), .015, n=4)
                m.soft(glass('#c8e0e8', emit=.2), (.18, 1.8, 0), (.14, .22, .05), .02)
                m.cable(WH, (.18, 1.7, 0), (.3, 1.0, .3), .2, .006)
            with m.place((.6, 0, -2.0), -10):
                m.box(WH, (0, .5, 0), (.5, 1.0, .4), .02); m.box(WH, (0, 1.25, 0), (.6, .5, .4), .03)
                m.label('ecg', (0, 1.27, .205), .48, .36)
                for i, c in enumerate(('#3a8a50', '#3a5a9a')): m.lathe(gloss(c), [(0, 0), (.1, 0), (.1, .9), (.04, 1.05), (.03, 1.15), (0, 1.15)], 10, (.4 + i * .24, 0, 0))
            # privacy screen
            for i in range(3):
                with m.place((-1.6 - i * .7, 0, -2.2 + (i % 2) * .1), 15 if i % 2 else -15):
                    m.box(TEAL, (0, 1.1, 0), (.7, 1.4, .02)); m.framebox(TRIM, (0, 1.1, -.015), .72, 1.42, .025, .03)
                    for q in (-1, 1): m.rod(TRIM, (q * .37, 0, 0), (q * .37, .4, 0), .012, n=4)
            # easel with the evidence
            with m.place((2.6, 0, 1.5), -20):
                for q in (-1, 1): m.rod(woodm(), (q * .35, 0, .1), (q * .05, 2.0, -.1), .02, n=5)
                m.rod(woodm(), (0, 0, -.6), (0, 1.9, -.1), .02, n=5)
                with m.at((0, 1.45, .02), (-6, 0, 0)):
                    m.box(WH, (0, 0, 0), (.8, 1.0, .03)); m.label('noses', (0, 0, .02), .76, .96)
            # putting green, for quiet moments
            m.box(soft('carpet', '#3a7a3a'), (-.9, .01, 2.1), (1.8, .02, .6), skip='-y')
            m.ball(WH, (-.3, .04, 2.1), .022, n=6); m.add(g_disc(.06, 12), DARK, T(-1.5, .022, 2.1))
            m.clutter += 8
    with m.part('slabbase', (x, 0, z), solo=True):
        with m.place((x, 0, z), -90):
            m.cyl(WH, (0, 0, 0), .45, .08, 20, r2=.4); m.cyl(TRIM, (0, .08, 0), .1, .9, 12)
            m.box(WH, (0, .98, -.15), (.5, .14, .2), .02)
    with m.part('slab', (x, 1.05, z), solo=True):
        with m.place((x, 1.05, z), -90):
            m.soft(hide('#4a2c20', rough=.4), (0, .1, 0), (.8, 2.1, .14), .05)
            m.box(TRIM, (0, .1, -.09), (.7, 2.0, .05))
            m.box(TRIM, (0, -.9, .2), (.6, .04, .3))
            for yy in (-.5, .0, .5):
                for q in (-1, 1): m.box(hide('#1a1410'), (q * .36, yy, .08), (.12, .08, .03)); m.box(BRASS, (q * .3, yy, .1), (.05, .09, .01))


def build():
    L = layout('office'); mk_ = L['marks']
    def f(m):
        m.minfeat = .08
        ring = [(-X + C, -Z), (X - C, -Z), (X, -Z + C), (X, Z - C), (X - C, Z), (-X + C, Z), (-X, Z - C), (-X, -Z + C)]
        names = ['s', 'se', 'e', 'ne', 'n', 'nw', 'w', 'sw']
        with m.shell():
            m.floor(FLOOR, -X, -Z, X, Z, 0, cell=.7)
            m.ceil(paint('#5a5c60', .7, wear=0), -X, -Z, X, Z, H, cell=1.2)
            # inlaid floor: a pale ring and a dark heart
            m.add(g_disc(2.4, 56), M_('paint', '#8e9094', .2, .05, wear=0, grime=.05), T(0, .006, -1.8))
            m.add(g_disc(2.5, 56, 2.4), TRIM, T(0, .008, -1.8)); m.add(g_disc(2.75, 56, 2.5), FLOOR2, T(0, .006, -1.8))
            m.add(g_poly([(x * .93, .004, z * .93) for x, z in ring], (0, 1, 0), [[(x * .86, .004, z * .86) for x, z in ring]]), FLOOR2)
            # ceiling coffer
            m.prism(PANEL2, [(x * .98, z * .98) for x, z in ring], H - .35, H, holes=[[(x * .62, z * .62) for x, z in ring]])
            m.prism(TRIM, [(x * .63, z * .63) for x, z in ring], H - .38, H - .3, holes=[[(x * .615, z * .615) for x, z in ring]])
            m.add(g_poly([(x * .6, H - .02, z * .6) for x, z in ring], (0, -1, 0), [[(x * .52, H - .02, z * .52) for x, z in ring]]), lamp('#dfe6ff', 1.4, 1))
            m.add(g_poly([(x * .52, H - .1, z * .52) for x, z in ring], (0, -1, 0)), M_('coffer', '#6a6c72', .5, .3, tile=2.4))
            m.prism(TRIM, [(x * .525, z * .525) for x, z in ring], H - .12, H, holes=[[(x * .515, z * .515) for x, z in ring]])
            for i in range(8):
                a, b = np.array(ring[i]), np.array(ring[(i + 1) % 8]); n = names[i]
                holes = []
                if n == 'e': holes = [(-3.4 - a[1], -1.4 - a[1], 0, 2.8)]
                m.wall(BACK, a, b, 0, H, holes)
        for i in range(8):
            a, b = ring[i], ring[(i + 1) % 8]; n = names[i]
            fr, Ln = along(m, a, b)
            with fr:
                h2 = Ln / 2
                # glowing pilasters at every corner and a glowing frieze
                glowband(m, -h2 + .08, -h2 + .5, .1, H - .45)
                glowband(m, .58 - h2, h2 - .08, H - .85, H - .45)
                x0, x1 = -h2 + .58, h2 - .08; mid = (x0 + x1) / 2; w = x1 - x0
                with m.shell(), m.at((mid, 0, 0)):
                    if n == 'e':
                        dx = -2.4 - mid   # local x == world z here
                        for (u0, u1) in ((-w / 2, dx - 1.2), (dx + 1.2, w / 2)):
                            with m.at(((u0 + u1) / 2, 0, 0)): cladding(m, u1 - u0, .5, H - .95, rows=2); glowband(m, -(u1 - u0) / 2, (u1 - u0) / 2, .1, .42)
                        m.box(PANEL2, (dx, 3.2, .03), (2.4, .5, .06)); m.label('exitl', (dx, 3.2, .07), 1.8, .3)
                    else:
                        glowband(m, -w / 2, w / 2, .1, .42)
                        cladding(m, w, .5, H - .95, rows=2 if n not in ('w', 'n') else 1, cols=None if n != 'n' else 3)
                    if n == 'w':
                        sx = 1.2 - mid   # local x == -world z
                        m.box(PANEL2, (sx, 2.2, .1), (4.3, 2.75, .12), .03)
                        m.framebox(TRIM, (sx, 2.2, .14), 3.6, 2.1, .08, .08, b=.01)
                        m.rect(DARK, (sx, 2.2, .17), 3.6, 2.1); m.screen('main', (sx, 2.2, .19), 3.6, 2.1)
                        for q in (-1, 1):
                            for j in range(10): m.rect(glow(AMBER[j % 4], 2, chan=2, kind='blink' if j % 3 == 0 else 'flat'), (sx + q * 2.02, 1.3 + j * .2, .165), .06, .1)
                        m.label('tvl', (sx, .98, .165), 1.6, .14)
                        keypad(m, (sx - 2.9, 1.5, .07), .5, .9, (0, 0, 1), (0, 1, 0), amber())
                        m.framebox(TRIM, (sx - 2.9, 1.5, .05), .5, .9, .04, .05)
                    if n == 'n':
                        medallion(m, (-mid, 2.45, .05), 1.0)
                        for q in (-1, 1):
                            m.box(LACQ, (-mid + q * 3.3, 2.1, .08), (1.3, 1.9, .06), .02); m.framebox(TRIM, (-mid + q * 3.3, 2.1, .08), 1.3, 1.9, .04, .05)
                            m.label('decree' if q > 0 else 'airbill', (-mid + q * 3.3, 2.1, .115), 1.2, 1.8)
                    if n == 's':
                        m.box(LACQ, (1.6 - mid, 2.1, .08), (3.0, 1.9, .06), .02); m.framebox(TRIM, (1.6 - mid, 2.1, .08), 3.0, 1.9, .06, .06)
                        m.screen('map', (1.6 - mid, 2.1, .12), 3.0, 1.9)
                        picture(m, 'boss', (-2.6 - mid, 2.2, .05), 1.1, 1.4, frame=TRIM)
                        for q in (-1, 1): picture(m, 'award', (-2.6 - mid + q * 1.3, 2.2, .05), .6, .8, frame=TRIM, t=.04, v=q + 1)
                    if n == 'se': m.label('motto', (0, 2.2, .06), 2.2, 1.6)
                    if n == 'sw':
                        m.box(LACQ, (0, 2.1, .08), (1.8, 1.4, .06)); m.label('poll', (0, 2.1, .115), 1.7, 1.3)
                    if n == 'ne':
                        m.rect(M_('vent', '#70747a', .4, .5, tile=.8), (0, 2.9, .06), 1.8, .6); m.framebox(TRIM, (0, 2.9, .05), 1.8, .6, .05, .05)
                        lamps(m, (-.8, 2.4, .06), (.8, 2.4, .06), 10, .07, AMBER, 2, 3)
                    if n == 'nw':
                        m.label('podl', (0, 2.9, .06), 1.9, .5)
                        for q in (-1, 1): m.rect(glow('#ffc890', 2.5, chan=5), (q * .9, 1.6, .065), .08, 1.8)
                c = (np.array(a) + np.array(b)) / 2; d = unit(np.array(b) - np.array(a)); nn = np.array([-d[1], d[0]])
            p0 = np.array(a) + nn * .6 + d * .5; p1 = np.array(b) + nn * .6 - d * .5
            if len(n) == 1: m.light((p0[0], 3.6, p0[1]), '#dfe6ff', .9, 6, (p1[0], 3.6, p1[1]), pri=1)
            else: q = c + nn * .7; m.light((q[0], 2.2, q[1]), '#dfe6ff', .6, 4)
        # door
        with m.place((X, 0, -2.4), -90):
            slider(m, 'door', 2.0, 2.8); corridor(m, 2.4, 2.9, 4)
            keypad(m, (1.35, 1.3, .08), .16, .26, (0, 0, 1), (0, 1, 0), amber())
        # desk group
        with m.place((0, 0, 2.65), 180): bigdesk(m)
        m.blob(0, 2.65, 1.9, .9, .5)
        with m.onmark(mk_['chair']):
            with m.part('chair', (0, 0, 0), solo=True): exec_chair(m)
        # credenza
        with m.place((0, 0, 5.6), 180):
            m.prism(LACQ, rrect(3.6, .6, .28, 5), 0, .85, b=.02); m.prism(TRIM, rrect(3.61, .61, .285, 5), .55, .58); m.prism(TRIM, rrect(3.61, .61, .285, 5), .1, .13)
            domelamp(m, (1.3, .85, 0)); domelamp(m, (-1.3, .85, 0))
            m.box(GREY, (0, 1.05, -.1), (.9, .4, .25), .02); keypad(m, (0, 1.05, .03), .8, .3, (0, 0, 1), (0, 1, 0), amber())
            # a model of Spaceball One, far too long for its stand
            with m.at((.75, .85, .1)):
                m.rod(TRIM, (0, 0, 0), (0, .15, 0), .01); m.box(GREY2, (0, .18, 0), (.9, .06, .08)); m.taper(GREY2, (-.5, .15, 0), (.1, .06, .08), (.5, .5))
        flag(m, (2.2, 0, 5.6), 'flag', yaw=180); flag(m, (-2.2, 0, 5.6), 'flag2', '#2a2c34', yaw=180)
        standlamp(m, (-6.4, 0, 1.9)); standlamp(m, (-3.6, 0, -5.5)); standlamp(m, (.4, 0, -5.6))
        # a pair of horned chairs and a low table in the south-west corner
        with m.place((-5.3, 0, -4.1), 60): tubchair(m)
        with m.place((-4.4, 0, -5.2), 20): tubchair(m)
        with m.at((-4.7, 0, -3.9)):
            m.cyl(LACQ, (0, 0, 0), .3, .45, 20); m.cyl(TRIM, (0, .45, 0), .32, .03, 20); spires(m, (0, .48, 0), .9)
        # an abstract sculpture the president paid far too much for
        with m.at((4.4, 0, -5.3)):
            m.box(LACQ, (0, .5, 0), (.6, 1.0, .6), .02); m.label('artl', (0, .7, .305), .4, .16)
            m.torus(TRIM, (0, 1.45, 0), .38, .05, 28, 8, axis='z'); m.ball(gloss('#a01818'), (0, 1.45, 0), .16, n=14)
            with m.at((0, 1.45, 0), (60, 30, 0)): m.torus(BRASS, (0, 0, 0), .3, .03, 24, 6)

        # transporter
        px, _, pz, _ = mk_['podIn']
        with m.at((px, 0, pz)): pad(m, .75, .2, 5, 3.1)
        m.light((px, 1.6, pz), '#ffc890', 2.2, 5, ch=5, pri=3)
        # lounge on the south wall
        with m.place((-1.6, 0, -5.4), 0): sofa(m, 3.0, hide('#23252a', rough=.35, kind='coat'), LACQ)
        with m.place((2.6, 0, -5.65), 0):
            m.box(LACQ, (0, .45, 0), (2.4, .9, .5), .02); m.box(TRIM, (0, .6, .255), (2.3, .03, .01))
            # trophy shelf: cups awarded to himself
            for i in range(4):
                s = .8 + (i % 2) * .5
                m.lathe(BRASS, [(0, 0), (.07 * s, 0), (.07 * s, .05), (.02, .1), (.02, .2 * s), (.1 * s, .3 * s), (.11 * s, .42 * s), (0, .4 * s)], 12, (-.8 + i * .53, .9, 0))
            m.clutter += 4
        # bar with a suspicious stock of canned air
        with m.place((6.65, 0, .4), -90):
            m.box(LACQ, (0, .5, 0), (1.8, 1.0, .55), .02); m.box(TRIM, (0, 1.01, 0), (1.85, .03, .6)); m.box(TRIM, (0, .5, .28), (1.7, .03, .01))
            m.label('barl', (0, .75, .28), 1.0, .22)
            for i in range(5): bottle(m, (-.7 + i * .14, 1.03, -.12), ['#6a3a10', '#2a5a3a', '#8a8a90', '#5a1020', '#a08030'][i], .3 + (i % 2) * .06)
            for i in range(3): m.lathe(glass('#b0c0c8', emit=.1), [(0, 0), (.035, 0), (.04, .1), (0, .02)], 8, (.2 + i * .12, 1.03, .1))
            aircan(m, (.65, 1.03, -.1)); aircan(m, (.72, 1.03, .05))
            m.box(LACQ, (0, 2.1, -.25), (1.6, 1.1, .05)); m.screen('air', (0, 2.1, -.22), 1.5, 1.0)
        surgery(m, mk_['table'][0], mk_['table'][2])
        m.light((mk_['table'][0] - .5, 2.6, mk_['table'][2]), '#f0f8ff', 1.8, 5, ch=6, pri=2)
        # light
        m.light((0, 3.6, 2.2), '#fff4ec', 1.0, 7, real=12, range=12, pri=3)
        m.light((0, 3.6, -2.5), '#eef2ff', .9, 7, real=10, range=12, pri=3)
        m.light((4, 3.2, 2.5), '#eef2ff', .6, 6, real=8, range=10)
        m.light((-5.8, 2.2, -1.2), '#80a8ff', 1.0, 5, ch=3, pri=2)
        m.light((0, 1.5, 5.0), '#ffd8a8', .7, 3.5)
        m.light((0, 3.5, 0), '#ff2010', 2.5, 12, ch=4, pri=3)
        m.label('crestf', (0, .012, -1.8), 3.0, 3.0, (0, 1, 0), (0, 0, 1))
        m.clutter += 10
    export_set(f, 'office', reach=1.2, cell=.7)
