"""pot-garden: the palace terrace being dressed for the ball."""
import palace
from palace import *
from flora import *

ST = ('fine', '#cfc6b4'); TR = ('trim', '#d8d0c0'); GOLD = ('gold', None); RED = '#b01828'


def curule(m):
    """Gilt X-frame chair."""
    m.use(*GOLD)
    for s in (-1, 1):
        m.tube(spline([(-.25, 0, s * .2), (0, .22, s * .2), (.25, .45, s * .2), (.3, .7, s * .2)], 2), .025, 4, cap=False)
        m.tube(spline([(.25, 0, s * .2), (0, .22, s * .2), (-.25, .45, s * .2), (-.3, .7, s * .2)], 2), .025, 4, cap=False)
    for s in (-1, 1): m.rod((s * .3, .7, -.22), (s * .3, .7, .22), .025, 5)
    m.use('velvet', '#a08040'); m.cushion(0, .42, 0, .5, .1, .44, .3, 2)


def banquet(m, seed=0):
    m.use('marble', '#e8e0d0'); m.cyl(0, .76, 0, 1.1, .06, 24, bev=0)
    m.use(*GOLD); m.torus(0, .79, 0, 1.11, .035, 24, 3); m.lathe([(1.08, .66), (1.1, .77)], n=24)
    m.lathe([(.5, 0), (.45, .06), (.12, .2), (.08, .5), (.15, .6), (.3, .76)], n=12)
    for i in range(6):
        a = i * 60 + seed * 20
        with m.at(ry=a):
            plate(m, 0, .82, .82); m.use('cloth', RED); m.lathe([(.07, 0), (0, .18)], 0, .83, .82, 4, smooth=False)
            m.use(*GOLD); m.lathe([(.01, 0), (.01, .1), (.05, .2)], .2, .82, .62, 6)
            if (i + seed) % 5 != 4:
                with m.at(0, 0, 1.45, (i * 37 + seed * 11) % 30 - 15): curule(m)
    with m.at(0, .82, 0): bouquet(m, .55, ('#d02030', '#f0f0e8', '#e86080'), 9, '#d8b050')


def ribbon_tree(m, seed, R):
    broadleaf(m, seed, H=12, R=R, kind='oak' if seed % 2 else 'beech', spread=1.1, leaf=1.5, per=10, lean=0, split=.42)
    m.use(*GOLD)
    P = [(sin(i * .5) * R * (1.12 - i * .005), .8 + i * .05, cos(i * .5) * R * (1.12 - i * .005)) for i in range(64)]
    m.tube(P, .06, 4, cap=False)
    m.use(*TR); m.lathe([(1.5, 0), (1.5, .3), (1.3, .3), (1.3, .2)], n=20)
    m.use('dirt'); m.lathe([(1.3, .22), (0, .22)], n=20)


def hedge(m, x0, z0, x1, z1, h=2.2, cards=True):
    w, d = x1 - x0, z1 - z0; cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
    m.use('hedge', (.8, .9, .75)); m.box(cx, 0, cz, w, h, d, bev=.18, skip='y')
    if not cards: return
    m.use('leaf'); r = m.r; L = max(w, d); n = int(L * 2.2)
    for i in range(n):
        t = r.uniform(-.5, .5); s = r.choice((-1, 1)); y = r.uniform(.3, h)
        if w > d: p = V((cx + t * w, y, cz + s * d / 2)); ax = V((.45, 0, .1 * s)); nn = (0, .4, s)
        else: p = V((cx + s * w / 2, y, cz + t * d)); ax = V((.1 * s, 0, .45)); nn = (s, .4, 0)
        m.card(p, ax, (0, .45, 0), 'small', nfix=nn, shade=.6 + .4 * y / h)
        if i % 2: m.card((p.x if w > d else cx + r.uniform(-.3, .3), h + .03, cz + r.uniform(-.3, .3) if w > d else p.z), (.45, 0, 0), (0, .05, .45), 'small', nfix=(0, 1, 0), shade=1.05)


def fountain(m, R):
    m.use(*TR)
    m.lathe([(R + .3, 0), (R + .3, .15), (R, .15), (R, .65), (R + .12, .7), (R + .12, .85), (R - .25, .85), (R - .25, .3), (0, .3)], n=40)
    m.lathe([(.9, .3), (.6, .8), (.35, 1.2), (.4, 1.6), (1.6, 2.0), (1.7, 2.2), (1.5, 2.2), (1.4, 2.05), (.4, 2.05), (.25, 2.5), (.3, 2.9), (.9, 3.2), (.95, 3.35), (.8, 3.35), (.2, 3.25), (.12, 3.8), (.2, 4.0), (0, 4.3)], n=28, sharp=50)
    m.rec('water', kind='fountain', pos=(0, .7, 0), radius=R - .25)
    m.rec('water', kind='fountain', pos=(0, 2.15, 0), radius=1.5, reflect=False)
    m.use('glass', '#d0ecff')
    for i in range(12):
        a = i * pi / 6; d = V((cos(a), 0, sin(a)))
        m.tube([d * 1.68 + V((0, 2.2, 0)), d * 1.95 + V((0, 1.9, 0)), d * 2.1 + V((0, 1.3, 0)), d * 2.15 + V((0, .7, 0))], [.03, .03, .04, .05], 4, cap=False)
        if i % 2 == 0: m.tube([d * .93 + V((0, 3.35, 0)), d * 1.1 + V((0, 3.1, 0)), d * 1.2 + V((0, 2.15, 0))], .025, 4, cap=False)


def cake(m):
    cloth_table(m, 1.1, .8, ('linen', '#f4f0ea'), .75)
    y = .81
    for i, rr in enumerate((.8, .62, .46, .32, .2)):
        m.use('icing', '#f8f0e8'); m.cyl(0, y, 0, rr, .32, 24, bev=.03)
        m.use('icing', '#e890b0'); m.torus(0, y + .03, 0, rr, .03, 24, 4)
        for k in range(10 - i):
            a = k * 2 * pi / (10 - i); m.use('matte', '#d02040'); m.ball(cos(a) * rr, y + .3, sin(a) * rr, .04, 5)
        y += .32
    m.use(*GOLD); m.lathe([(.08, 0), (.1, .12), (0, .2)], 0, y, 0, 8)


def lamppost(m, h=4.2):
    m.use('metal', '#2e3034'); m.lathe([(.2, 0), (.18, .3), (.08, .6), (.06, h), (.1, h + .05)], n=8)
    for s in (-1, 1):
        m.use('metal', '#2e3034'); m.tube(spline([(0, h - .6, 0), (s * .3, h - .5, 0), (s * .5, h - .3, 0)], 3), .03, 4, cap=False)
        with m.at(s * .5, h - .3, 0): lantern(m, 1.2, '#ffd090')
    with m.at(0, h, 0): lantern(m, 1.3, '#ffd090')


def build(B):
    L = B.layout('garden'); TY, TZ = L.TERRACE['y'], L.TERRACE['z']; r = random.Random(14)
    palace.STONE = ST; palace.TRIM = TR
    m = B.mesh('main', ao=1.8, rays=8); sh = B.mesh('shell', ao=2, rays=6); far = B.mesh('far', ao=0, ground=None, static=False, noshadow=True, noEdges=True)

    # ---------------- ground
    sh.use('paving', '#a8948a'); floor(sh, -24, -30, 27.5, 28, 0, 4)
    fx, fz, fr = L.FOUNTAIN
    m.flags = NO_AO | NO_OCC; m.use('trim', '#cfc6b8')
    for rr, w in ((fr + 1.0, .5), (8, .7), (9.1, .2), (15, .8)): m.lathe([(rr + w, .012), (rr, .012)], fx, 0, fz, 72)
    for i in range(8):
        with m.at(fx, 0, fz, i * 45 + 22.5): m.span(-.25, 0, fr + 1.5, .25, .012, 15, bev=0, skip='yxXzZ')
    for s in (-1, 1): m.span(s * 3.6, 0, -19, s * 4.2, .014, fz - 15.3, bev=0, skip='yxXzZ')
    m.lathe([(20.6, .012), (20, .012)], 0, 0, -24, 48, -70, 70)
    m.span(-24, 0, 27.4, 27.5, .014, 28, bev=0, skip='yxXzZ'); m.span(-24, 0, -30, -23.4, .014, 28, bev=0, skip='yxXzZ')
    m.flags = 0
    sh.use('grass', '#5a7a2a'); floor(sh, -120, -30, -24, 140, -.01, 20); floor(sh, -24, 28, 27.5, 140, -.01, 20)
    sh.use(*ST); sh.span(27, -40, -60, 27.6, 0, 140, bev=0)

    # ---------------- palace front
    with m.at(0, 0, -30):
        facade(m, 80, 24, 16, 4, door=6, depth=14)
    # clock tower over the entrance
    with m.at(0, 0, -29.2):
        D = hole(0, TY, 3.6, 5.2, 'round')
        m.use(*ST); m.box(0, 0, -4, 11, 32, 8, bev=0, skip='y')
        m.use(*TR); frame(m, D, .5, .4, open_bottom=True, steps=2); frame(m, grow_poly(D, .6), .25, .25, open_bottom=True)
        for s in (-1, 1):
            with m.at(s * 1.8, TY, .08): door_leaf(m, 1.8, 5.2, .12, 'round', ('wood', '#6a3a24'), GOLD, 'panel', -s, 3.6)
            column(m, s * 3.4, TY, .5, 6, .35, 12, GOLD, TR)
            m.use(*TR); m.box(s * 5.3, 0, .2, .9, 32, .8, bev=.05)
            hanging(m, 'banner0', s * 3.6, 15.5, 1.8, 5, .5)
        m.use(*TR); run(m, prof_cornice(.8, .8), -5.8, 5.8, 8.6); run(m, prof_band(.5, .4), -5.6, 5.6, 17); run(m, prof_cornice(1.2, .9), -5.8, 5.8, 31)
        for x in (-2.6, 0, 2.6): blind_window(m, x, 11.6, 1.5, 4.6, kind='round')
        m.use('cloth', RED); m.box(0, 9.7, .9, 12.4, 1.8, .06, bev=0); m.decal('congrats', 0, 10.6, .95, 12, 1.6, tint=1.1)
        m.use(*GOLD); m.cyl(0, 23, -.1, 3.9, .4, 32, rx=90); m.decal('clock', 0, 23, .32, 7.2, 7.2)
        m.use(*ST); m.lathe([(5.2, 0), (5.2, 8)], 0, 32, -4, 8, phase=22.5, smooth=False)
        for i in range(8):
            with m.at(0, 33.5, -4, i * 45): m.decal('win', 0, 2.5, 4.85, 1.8, 5, tint=(.25, .28, .35))
        m.use(*palace.ROOF); spire(m, 0, 40, -4, 5.6, 16, 8)
    for s in (-1, 1):
        tower(m, s * 41, -20, -34, 5, 52, ST, palace.ROOF, 16, 16, 6)
        tower(m, s * 20, 20, -40, 3, 14, ST, palace.ROOF, 12, 12, 4)
        for x in (10, 20, 30):
            with m.at(s * x, 0, -29.4): hanging(m, 'banner0' if x != 20 else 'banner1', 0, 11.5, 2, 5.5, .4)
    keep(far, -10, 0, -75, 1.3)
    with far.at(-60, 0, -10, 90): facade(far, 60, 20, 10, 3, cheap=True, depth=14)
    tower(far, -62, 0, 22, 5, 30, ST, palace.ROOF, 14, 12, 4)

    # ---------------- terrace and steps
    sh.use(*ST); sh.span(-16.3, 0, -30, 16.3, TY - .1, TZ, bev=0, skip='yz')
    sh.use('mosaic', '#d8d0c4'); floor(sh, -16.3, -30, 16.3, TZ, TY, 3)
    m.use(*TR); m.span(-16.4, TY - .25, -30, 16.4, TY - .005, TZ + .1, bev=.03)
    with m.at(0, 0, TZ):
        for i in range(-5, 6):
            if abs(i) > 1: panel(m, i * 3, .4, 2.2, 1.5, .05, .1)
    m.use(*TR); stairs(m, 0, 0, -19, 8, TY, 5, 13, 180)
    for s in (-1, 1):
        m.use(*TR); m.extrude([(0, 0), (5.2, 0), (5.2, TY + .1), (0, .3)], .5, m=M(s * 4.25, 0, -18.8, 90))
        balustrade(m, (s * 4.25, .3, -19), (s * 4.25, TY, -24), .95, .34, .26, 0, post=False)
        balustrade(m, (s * 4.25, TY, -24.15), (s * 16.15, TY, -24.15), 1.0, .36, .26, 4)
        balustrade(m, (s * 16.15, TY, -24.15), (s * 16.15, TY, -30), 1.0, .36, .26, 3)
        m.box(s * 4.25, 0, -18.9, .7, 1.5, .7, bev=.03)
        with m.at(s * 4.25, 1.5, -18.9): urn(m, .9, TR)
        for x in (8.2, 12.2, 16.15):
            with m.at(s * x, TY + 1.13, -24.15): urn(m, .7, TR)
        m.use(*TR)
    # red carpet down the steps
    m.use('carpet', '#a01c22'); m.span(-1.3, TY, -29.2, 1.3, TY + .02, -24, bev=0)
    for i in range(13):
        top = TY / 13 * (i + 1); z = -19 - 5 / 13 * i
        m.span(-1.3, top - TY / 13, z + .03, 1.3, top + .015, z - 5 / 13 + .03, bev=0, skip='yz')
    m.span(-1.3, 0, -19, 1.3, .02, -15.5, bev=0)

    # ---------------- balustrade over the valley
    m.use(*TR); balustrade(m, (27.25, 0, -30), (27.25, 0, 32), 1.05, .4, .28, 6.2)
    for z in range(-24, 32, 12):
        with m.at(26.6, 0, z + .2, 90): lamppost(m)
    for z in (-18, -6, 6, 18, 30):
        with m.at(26.4, 0, z): urn(m, 1.1, TR)

    # ---------------- furnishings
    with m.at(fx, 0, fz): fountain(m, fr)
    for k in range(2): banquet(B.part(f'table{k}', ao=.5), k)
    for i, (x, z) in enumerate(L.TABLES): m.put(f'table{i % 2}', x, 0, z, i * 47)
    for k in range(2): ribbon_tree(B.part(f'tree{k}', ao=1.5), 40 + k, .65)
    for i, (x, z, rr) in enumerate(L.TREES): m.put(f'tree{i % 2}', x, 0, z, i * 70, round(rr / .65, 2))
    for h in L.HEDGES: hedge(m, *h)
    hedge(m, -31.5, -30, -30.2, 33, 2.6, False); hedge(m, -31, 31, 27, 32.3, 1.3)
    hedge(m, -30.2, -30, -29, -8, 2.2); hedge(m, -30.2, 14, -29, 31, 2.2)
    with m.at(-28.4, 0, -5, 90): bench(m, 1.6, TR)
    with m.at(-28.3, 0, 0): stack(m, 0, 0, 0, 4, PASTEL)
    with m.at(*L.CAKE[:1], 0, L.CAKE[1]): cake(m)
    bx, bz, bl, bd = L.BUFFET
    with m.at(bx, 0, bz, -90):
        m.use('linen', '#f4f0ea'); m.box(0, .1, 0, bl, .85, bd, bev=.03); m.use('cloth', RED); m.box(0, .7, 0, bl + .03, .2, bd + .03, bev=0)
        for i in range(5):
            x = -2 + i
            if i % 2: fruit(m, x, .95, 0)
            else:
                m.use('metal', '#c8c8c8'); m.lathe([(.3, 0), (.32, .03), (.25, .05), (.22, .2), (.1, .3), (0, .32)], x, .95, 0, 14, sharp=60)
            goblet(m, x + .45, .95, .3); bottle(m, x + .45, .95, -.3, .35, '#5a1a2a', 1, 8, 'gloss')
    # lanterns strung between trees and spare carpet rolls
    T = L.TREES
    for a, b in ((0, 2), (2, 6), (6, 4), (4, 5), (5, 7), (7, 3), (3, 1)):
        A, C = V((T[a][0], 4.6, T[a][1])), V((T[b][0], 4.6, T[b][1])); rope(m, A, C, 1.0, .015)
        for i in range(1, 8):
            t = i / 8; p = A.lerp(C, t) - V((0, 4 * t * (1 - t), 0)); m.use('lamp', ('#ffd8a0', '#ffb0b0', '#fff0c0')[i % 3]); m.ball(p.x, p.y - .2, p.z, .16, 8, sc=(1, 1.2, 1))
    for i in range(5):
        m.use('carpet', ('#a01c22', '#c02a20', '#8a1030')[i % 3]); m.cyl(-9 + (i % 3) * .45 + (i // 3) * .22, .2 + (i // 3) * .36, -23.6, .2, 2.2, 10, rx=90)
    with m.at(24.5, 0, 1.5, -90): ladder(m, 3.6)
    with m.at(24.8, 0, -1.2, 20): crate(m, .8, mark=False)
    with m.at(-24.5, 0, -24, 30): cart(m)
    for x, z, rr in L.TREES:
        for i in range(2): m.stain('leaves', x + r.uniform(-3, 3), 0, z + r.uniform(-3, 3), r.uniform(2, 3.5), opacity=.6)

    # ---------------- the valley
    far.use('grass', '#4e6a34'); floor(far, 27, -600, 900, 600, -30, 300)
    town(far, 60, 0, 60, 320, 110, -30, 20, 160, seed=6)
