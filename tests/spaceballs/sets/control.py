"""Central Control in Spaceball City."""
from capital import *

X, Z, H = 10., 9., 6.4
FLOOR = M_('deck', '#8e9094', .28, .05, tile=6, wear=.1, grime=.12)
CLAD = paint('#9a9ea4', .35, wear=.2, grime=.2, kind='coat')
BODY = paint('#a8acb0', .45, wear=.3, grime=.25)
BODY2 = paint('#8a8e94', .5, wear=.3, grime=.3)
WHITE = gloss('#d8d8d4', .3)


def station(v):
    def f(m):
        console(m, 1.52, BODY, v, top=1.3)
        # swap in warmer lamps along the brow
        lamps(m, (-.65, 1.26, -.06), (.65, 1.26, -.06), 12, .04, AMBER, 2, v)
        with m.at((0, 0, .95), (0, 180, 0)):
            chair(m, hide('#c8c8c4', rough=.4), TRIM, .46, .5, .7, False)
        if v == 0: mug(m, (.55, 1.3, -.25), '#c0c0c0')
        if v == 1: papers(m, (-.4, 1.3, -.25), 2, 5, .05)
    return f


def rack(v):
    """A tall mainframe cabinet with amber lamps."""
    def f(m):
        w, h, d = 1.5, 2.7, .7
        m.box(BODY2, (0, h / 2, 0), (w, h, d), .02)
        z = d / 2 + .005
        if v == 0:
            for j in range(4):
                m.rect(DARK, (0, 1.0 + j * .42, z), w - .2, .34)
                for q in range(2): lamps(m, (-.6, .93 + j * .42 + q * .14, z + .005), (.6, .93 + j * .42 + q * .14, z + .005), 14, .05, AMBER, 2, j * 7 + q)
        elif v == 1:
            m.rect(DARK, (0, 1.9, z), w - .2, 1.0)
            for q in (-1, 1):
                m.cyl(TRIM, (q * .33, 1.95, z), .27, .04, 18, axis='z'); m.cyl(DARK, (q * .33, 1.95, z + .04), .18, .01, 12, axis='z'); m.cyl(TRIM, (q * .33, 1.95, z + .04), .06, .02, 8, axis='z')
            keypad(m, (0, 1.1, z), w - .3, .4, (0, 0, 1), (0, 1, 0), amber())
        elif v == 2:
            crt(m, (0, 1.9, z), .9, .65, 2, d=.04)
            for q in range(3): gauge(m, (-.4 + q * .4, 1.25, z), .13, q)
            keypad(m, (0, .95, z), w - .3, .2, (0, 0, 1), (0, 1, 0), amber())
        else:
            keypad(m, (0, 1.7, z), w - .25, 1.5, (0, 0, 1), (0, 1, 0), amber(1.5, tile=1.0))
        m.rect(M_('vent', '#70747a', .5, .4, tile=.6), (0, .4, z), w - .4, .5)
        m.box(GREY3, (0, h + .05, 0), (w, .1, d - .1))
    return f


def build():
    D = js('data/control.js', '{L:D.control,B:D.BANKS}')
    L, B = D['L'], D['B']; mk_ = L['marks']
    def f(m):
        m.minfeat = .1
        m.room(-X, -Z, X, Z, H, FLOOR, paint('#50545a', .6, wear=0), paint('#6a6e74', .7, wear=0), {'s': [(-1.3, 1.3, 0, 3.0)]})
        with m.shell():
            # central walkway inlay
            m.floor(M_('deck', '#6c7076', .25, .1, tile=4, wear=.1, grime=.1), -2.2, -Z, 2.2, 8, .006)
            for s in (-1, 1): m.box(TRIM, (s * 2.22, .008, -.5), (.05, .012, 17), skip='-y')
            # cladding
            for a, b in (((-X, -Z), (-1.5, -Z)), ((1.5, -Z), (X, -Z)), ((X, -Z), (X, Z)), ((X, Z), (-X, Z)), ((-X, Z), (-X, -Z))):
                fr, Ln = along(m, a, b)
                with fr:
                    cladding(m, Ln, 0, 5.2, CLAD, max(1, round(Ln / 2.2)), 2, .06)
                    glowband(m, -Ln / 2 + .1, Ln / 2 - .1, 5.35, 5.95, litm('grid', '#e0e6ff', 1.0, tile=.6, chan=1))
            m.box(CLAD, (0, 4.2, -Z + .03), (3, 2.2, .06))
            # ceiling beams and light troughs
            for z in range(-8, 9, 4):
                m.box(BODY2, (0, H - .25, z), (20, .5, .5), .03)
            for z in range(-6, 7, 4):
                for x in (-6, 0, 6):
                    m.rect(lamp('#eef2ff', 1.6, 1), (x, H - .03, z), 4.2, 1.4, (0, -1, 0), (0, 0, 1))
                    m.framebox(TRIM, (x, H, z), 4.2, 1.4, .08, .1, (0, -1, 0), (0, 0, 1))
            for s in (-1, 1):
                for z in range(-8, 9, 4):
                    m.ext(BODY2, [(s * X, 4.2), (s * X, H), (s * (X - 1.6), H), (s * (X - 1.6), H - .5), (s * (X - .4), 5.0), (s * (X - .4), 4.2)], .5, (0, 0, z), plane='xy', mid=True)
        # main viewer
        with m.place((0, 0, Z - .06), 180):
            m.box(BODY2, (0, 2.75, .15), (7.4, 5.5, .3), .04)
            m.box(BODY, (0, 3.4, .32), (6.6, 3.9, .1), .03)
            m.framebox(GREY3, (0, 3.4, .36), 5.4, 3.2, .14, .12, b=.02)
            m.rect(DARK, (0, 3.4, .38), 5.4, 3.2); m.screen('main', (0, 3.4, .41), 5.4, 3.2)
            for s in (-1, 1):
                for j in range(12): m.rect(glow(AMBER[(j + s) % 4], 2.2, chan=2, kind='blink' if j % 4 == 0 else 'flat'), (s * 3.07, 2.0 + j * .25, .375), .22, .12)
            m.box(PALE, (0, 5.0, .38), (5.6, .5, .06)); m.label('title', (0, 5.0, .415), 5.2, .4)
            m.profile(BODY, [(.3, 0), (1.0, 0), (1.0, .8), (1.1, .9), (1.1, 1.0), (.4, 1.3), (.3, 1.3)], -3.6, 3.6, b=.02)
            up = unit((0, .3, -.7)); n = np.array([0, -up[2], up[1]])
            for i in range(5): keypad(m, np.array([-2.8 + i * 1.4, 1.15, .75]) + n * .008, 1.25, .66, n, up, amber())
            for i in range(6): m.rect(M_('vent', '#70747a', .5, .4, tile=.6), (-3 + i * 1.2, .4, 1.006), .9, .5)
        m.light((0, 3.2, 7.2), '#ffb070', 1.0, 7, ch=3, pri=2)
        # flanking live displays
        for s, k in ((-1, 'side0'), (1, 'side1')):
            with m.place((s * 7.0, 0, Z - .06), 180):
                m.box(BODY2, (0, 2.4, .2), (4.4, 4.8, .4), .03)
                m.framebox(GREY3, (0, 3.3, .4), 3.4, 2.0, .1, .1); m.rect(DARK, (0, 3.3, .41), 3.4, 2.0); m.screen(k, (0, 3.3, .44), 3.4, 2.0)
                m.rect(DARK, (0, 1.3, .405), 3.8, 1.4)
                for j in range(7): lamps(m, (-1.8, .75 + j * .18, .41), (1.8, .75 + j * .18, .41), 30, .07, AMBER, 2, j + s * 20)
        # console banks
        for v in range(3): m.proto(f'st{v}', station(v))
        for i, (x, z, w) in enumerate(B):
            for k in range(3): m.put(f'st{(i + k) % 3}', (x + (k - 1) * 1.6, 0, z), 180)
            for s in (-1, 1): m.box(BODY2, (x + s * 2.43, .6, z + .1), (.08, 1.2, .7), .02)
            m.label('bank', (x, .8, z + .41), 1.3, .36, v=i)
            m.light((x - 2, 1.5, z - .5), '#ffb060', .45, 2.6, (x + 2, 1.5, z - .5), ch=2)
        # mainframes along the walls
        for v in range(4): m.proto(f'rk{v}', rack(v))
        for s in (-1, 1):
            for i in range(10):
                z = -7.2 + i * 1.6
                if s < 0 and z < -4: continue
                m.put(f'rk{(i * 3 + (s > 0)) % 4}', (s * (X - .42), 0, z), -90 * s)
            pipes(m, (s * (X - .2), 3.3, -Z + .5), (s * (X - .2), 3.3, Z - .5), 3, .07, seed=s + 3, mats=[TRIM, BODY2, paint('#8a6a40')])
            for i, z in enumerate((-6, -2, 2, 6)):
                with m.place((s * (X - .06), 0, z), -90 * s):
                    if i % 2 == (s > 0):
                        m.box(GREY3, (0, 4.5, .03), (3.0, 1.0, .06)); m.label('notice', (0, 4.5, .065), 2.9, .9, v=(i // 2) + (3 if s > 0 else 0))
                    else:
                        for q in (-1, 0, 1): crt(m, (q * 1.05, 4.5, 0), .9, .62, i + q + 2, d=.08)
        for i in range(4): m.put(f'rk{(i + 1) % 4}', (3.6 + i * 1.6, 0, -Z + .42), 0)
        m.box(GREY3, (6, 4.2, -Z + .09), (4.7, 1.35, .06)); m.label('safety', (6, 4.2, -Z + .125), 4.5, 1.2)
        m.label('crest', (-3.6, 4.3, -Z + .08), 1.4, 1.4)
        with m.place((-4.4, 0, -Z + .06), 0):
            m.box(BODY2, (0, 1.5, .12), (2.0, 3.0, .24), .03); m.rect(DARK, (0, 1.9, .245), 1.7, 1.6)
            for j in range(8): lamps(m, (-.8, 1.2 + j * .2, .25), (.8, 1.2 + j * .2, .25), 14, .07, AMBER, 2, 50 + j)
        # door
        with m.place((0, 0, -Z), 0):
            slider(m, 'door', 2.6, 3.0, BODY2); corridor(m, 3.0, 3.1, 5)
            m.box(PALE, (0, 3.7, .1), (2.8, .5, .08)); m.label('doorl', (0, 3.7, .145), 2.6, .4)
        # sentry robots
        m.proto('bot', robot)
        for x, z, yaw in ((-4.25, 8.3, 180), (4.25, 8.3, 180), (-2.2, -8.4, 0), (2.2, -8.4, 0)): m.put('bot', (x, 0, z), yaw)
        # transporter bay
        px, py, pz, _ = mk_['podIn']
        with m.at((px, 0, pz)):
            pad(m, .9, .25, 5, 3.4)
            m.add(g_disc(1.7, 40, 1.55), paint('#c8a020', .6), T(0, .01, 0))
            # gantry
            for a in (200, 270, 340):
                t = math.radians(a); q = (math.cos(t) * 1.9, 0, math.sin(t) * 1.9)
                m.box(BODY2, (q[0], 2.0, q[2]), (.25, 4.0, .25), .03); m.beam(BODY2, (q[0], 4.0, q[2]), (0, 4.0, 0), .2, .25)
                m.box(glow('#ffc080', 2.5, chan=5), (q[0] * .92, 1.8, q[2] * .92), (.06, 2.4, .06))
            m.torus(TRIM, (0, 3.95, 0), 1.3, .06, 32, 6)
        m.light((px, 1.8, pz), '#ffc080', 2.4, 6, ch=5, pri=3)
        with m.place((-7.6, 0, -Z + .06), 0):
            m.box(BODY2, (0, 2.0, .15), (3.6, 4.0, .3), .03)
            m.rect(litm('grid', '#ffc890', .5, tile=.5, chan=5), (0, 1.8, .31), 2.6, 2.6)
            m.label('podl', (0, 3.55, .31), 3.2, .6)
        with m.place((-X + .06, 0, -6.4), 90):
            m.box(BODY2, (0, 1.6, .15), (3.0, 3.2, .3), .03); keypad(m, (0, 1.8, .31), 2.6, 1.8, (0, 0, 1), (0, 1, 0), amber(1.5, tile=1.0))
            m.label('manual', (0, 3.9, .01), 2.6, 1.0)
        # Snotty's station, with a glowing table top
        sx, _, sz, _ = mk_['snotty']
        with m.place((sx, 0, sz + .9), 180):
            m.profile(BODY, [(-.35, 0), (.25, 0), (.25, .8), (.35, .9), (.35, 1.0), (-.2, 1.12), (-.35, 1.12)], -.8, .8, b=.02)
            up = unit((0, .12, -.55)); n = np.array([0, -up[2], up[1]]); c = np.array([0, 1.06, .075]) + n * .008
            m.rect(glow('#ffe8b0', 1.8, chan=5), c, .6, .42, n, up)
            for s in (-1, 1): keypad(m, c + (s * .55, 0, 0), .35, .45, n, up, amber())
            for i in range(3):
                m.rod(TRIM, (-.6 + i * .1, 1.08, .0), (-.6 + i * .1, 1.25, .06), .012, n=5); m.ball(gloss('#c01818'), (-.6 + i * .1, 1.26, .06), .03, n=6)
            m.label('snotty', (0, .5, -.356), 1.2, .4, (0, 0, -1))
        # light
        for x in (-5, 5):
            m.light((x, 5.6, -6), '#eef2ff', 1.0, 10, (x, 5.6, 6), pri=3)
            m.light((x * 1.9, 5.5, -8), '#dfe6ff', .8, 6, (x * 1.9, 5.5, 8), pri=1)
        m.light((-8, 5.5, 8.4), '#dfe6ff', .8, 6, (8, 5.5, 8.4)); m.light((-8, 5.5, -8.4), '#dfe6ff', .8, 6, (8, 5.5, -8.4))
        for z in (5, -1, -6): m.light((0, 4.5, z), '#f4f4ff', .6, 8, real=14, range=14, pri=3)
        for s in (-1, 1):
            m.light((s * 5, 4, 0), '#ff2010', 2.5, 14, ch=4, pri=3)
            for z in (-6, 2):
                m.cyl(GREY3, (s * 9.6, 4.0, z), .15, .15, 8); m.ball(glow('#ff2a18', 4, chan=4), (s * 9.6, 4.15, z), .15, n=10); m.lamp((s * 9.5, 4.2, z), '#ff2010', 1.4, 4, k=.8, soft=.7)
        r = random.Random(8)
        for i in range(8): m.stain(r.choice(['scuff', 'grime']), (r.uniform(-8, 8), 0, r.uniform(-7, 7)), r.uniform(1.5, 2.5), a=.15)
        m.label('crestf', (0, .012, 4.2), 2.6, 2.6, (0, 1, 0), (0, 0, 1))
        m.clutter += 12
    export_set(f, 'control', reach=1.4, cell=1.0)
