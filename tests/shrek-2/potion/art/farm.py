"""pot-farm: the glade and the old barn."""
from rural import *


def rose(m):
    m.use('matte', '#3e6a2a'); m.tube(spline([(0, 0, 0), (.02, .2, 0), (-.01, .4, .01), (0, .55, 0)], 3), .012, 5)
    for i, y in enumerate((.15, .27, .38)):
        with m.at(0, y, 0, i * 130): m.ball(.07, .02, 0, .06, 8, sc=(1, .15, .5))
    with m.at(0, .55, 0, sc=1.3):
        for ring, (n, rr, tilt, c) in enumerate(((7, .07, 60, '#c0102a'), (6, .055, 40, '#d01830'), (5, .04, 22, '#b80e26'), (3, .02, 8, '#980a1e'))):
            m.use('matte', c)
            for i in range(n):
                with m.at(0, ring * .012, 0, i * 360 / n + ring * 30):
                    with m.at(0, 0, rr * .4, rx=tilt): m.ball(0, .05, 0, .055 - ring * .008, 8, sc=(1, 1, .3))


def build(B):
    L = B.layout('farm'); r = random.Random(17)
    m = B.mesh('main', ao=1.8, rays=8)
    # glade
    x, z, ln, lr = L.LOG
    with m.at(x, 0, z, math.degrees(L.LOG_YAW)): log(m, 5, ln, lr, n=14)
    with m.at(x + .8, 0, z + 1.0): mushrooms(m, 3, 6, '#c89a60', 1.5)
    x, z, rr, h = L.SLAB; m.use('rock', 1.05)
    m.rock(x, h * .3, z, rr * 1.1, (1.15, .32, .95), sub=3, seed=4, top=h * .72, amp=.15, cuts=3)
    m.rock(x + 2.4, 0, z - 1.2, .9, (1.3, .4, 1), sub=2, seed=8, top=.2)
    for i, (x, z, rr, h) in enumerate(L.ROCKS):
        y = L.h(x, z); m.use('rock', (.95 + r.random() * .15,) * 3)
        m.rock(x, y + h * .25, z, rr * 1.05, (1.2, h / rr * 1.0, 1.0), sub=3 if i < 6 else 2, seed=i * 3.7 + 1, ry=r.uniform(0, 360), flat=-h * .5, amp=.22, cuts=4)
        for k in range(2):
            a = r.uniform(0, 6.3); s = rr * r.uniform(.25, .45)
            m.rock(x + cos(a) * rr * 1.2, y + s * .1, z + sin(a) * rr * 1.2, s, (1.3, .7, 1), sub=1, seed=i * 10 + k)
    m.use('rock', 1.0)
    for x, z, s in ((-3, 6.5, 1.0), (5.5, 3, 1.2), (-1, -5, 1.3), (6, -6, .9), (-6, -6, 1.1), (2, 8, .8)):
        m.rock(x, -.12, z, s, (1.4, .3, 1), sub=2, top=.2, seed=x * 7 + z, ry=r.uniform(0, 360))
    with m.at(-12.8, 0, 5): stump(m, 6, .7, .9)
    # rocky outcrops ringing the glade
    for i in range(8):
        a = i / 8 * 2 * pi + r.uniform(-.2, .2); d = r.uniform(20, 27); x, z = cos(a) * d, sin(a) * d
        if min(hypot(x - tx, z - tz) for tx, tz in L.TRACK) < 8 or (x > 0 and z < -8 and x < 12): continue
        s = r.uniform(2, 3.2); m.use('rock', .85); m.rock(x, L.h(x, z), z, s, (1.7, .6, 1.1), sub=2, seed=i, ry=r.uniform(0, 360), cuts=4)

    # barn
    b = L.BARN; w, d, h = b['w'], b['d'], b['h']
    wins = [('s', -4.2, 1.6, 1.0, 1.3), ('s', 4.2, 1.6, 1.0, 1.3), ('e', -3, 2.2, 1.0, 1.2), ('e', 3, 2.2, 1.0, 1.2), ('w', 0, 2.2, 1.0, 1.2)]
    with m.at(b['x'], 0, b['z']):
        barn_shell(m, w, d, h, 3.6, 4.0, .5, 5, wins)
        m.use('matte', '#15120f'); m.box(0, 0, 0, w - 1.2, h - .2, d - 1.2, bev=0)
        fz = d / 2
        with m.at(-5, 0, fz + .8): barrel(m)
        with m.at(-4.1, 0, fz + .6): barrel(m, .35, .9)
        for i in range(3):
            with m.at(3.2 + i * .5, 0, fz + .4, rx=-10): sheaf(m)
        with m.at(w / 2 + 2.5, 0, 2, 80): cart(m)
        with m.at(-w / 2 - 4, 0, -2): hayrick(m, 2, 3.6)
        with m.at(w / 2 + 4, 0, -4): hayrick(m, 1.7, 3)
        with m.at(5, 0, fz + 1.2, 10): haystack(m, 2.2, 1.0, 1.2, 3)
    barn_doors(B, 'barn_door', 3.6, 4.0, 100)
    g = B.part('glowpanes', ao=0, ground=None, noshadow=True)
    S = sides(-w / 2, -d / 2, w / 2, d / 2, inward=False)
    for s, x, y, a, c in wins:
        with on(g, S[s]): g.use('glow', '#c0a0ff'); g.box(x, y, -.2, a, c, .05, bev=0)
    g.use('glow', '#c0a0ff'); g.extrude(hole(0, 0, 3.6, 4.0), .05, z=d / 2 - .3); g.box(0, h + .5, d / 2 + .2, .12, 1.5, .05, bev=0); g.box(0, h + .25, d / 2 + .2, 1.7, .08, .05, bev=0)
    fence(m, [(-7, -55), (-16, -52), (-22, -44)], 1.1, 2.4, TIM, L.h); fence(m, [(7.5, -54), (16, -53), (22, -50)], 1.1, 2.4, TIM, L.h)
    fence(m, [(-1, -30), (-3, -38), (-6, -46)], 1.0, 2.6, TIM, L.h)

    # mushroom that becomes a rose
    root = B.prop('mushroom', ao=0)
    sh = B.sub(root, 'shroom', (0, 0, 0), 0)
    sh.use('matte', '#e8dcc0'); sh.lathe([(.06, 0), (.045, .1), (.04, .24)], n=10); sh.lathe([(.04, .23), (.15, .22)], n=14)
    sh.use('gloss', '#b8865a'); sh.lathe([(.15, .22), (.16, .25), (.12, .31), (.06, .345), (0, .35)], n=14, sharp=90)
    rose(B.sub(root, 'rose', (0, 0, 0), 0))
