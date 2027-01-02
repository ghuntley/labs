"""Loose props for act 2, registered as pot_<id>. Origin at the base centre, facing +Z."""
from arch import *
from furn import *
from flora import *
import craft as K

GOLD = ('gold', None); IRON = ('metal', '#4a4644'); CREAM = ('paint', '#ece4d4')


def figure(m, s, body, hair, dress=False, skin='#f0c8a8'):
    """A tiny figurine, 1 unit tall scaled by s."""
    with m.at(sc=s):
        m.use('paint', body)
        if dress: m.lathe([(.3, 0), (.22, .25), (.1, .55), (.12, .7), (.05, .78)], n=10, sharp=70)
        else:
            for k in (-1, 1): m.rod((k * .06, 0, 0), (k * .06, .45, 0), .045, 6)
            m.lathe([(.13, .4), (.11, .55), (.14, .72), (.05, .78)], n=10, sharp=70)
        for k in (-1, 1): m.rod((k * .13, .7, 0), (k * .2, .48, .08), .035, 5)
        m.use('matte', skin); m.ball(0, .87, 0, .11, 10)
        m.use('paint', hair); m.ball(0, .91, -.03, .115, 10, sc=(1, .9, 1))
        if dress: m.ball(0, .8, -.08, .1, 8, sc=(1, 1.6, .6))
        m.use('matte', '#201810')
        for k in (-1, 1): m.ball(k * .04, .88, .1, .015, 4)


def tome(m, w, h, d, c, cover):
    m.use('paint', c); m.box(0, 0, 0, w, h * .15, d, bev=.004); m.box(0, h * .85, 0, w, h * .15, d, bev=.004); m.box(-w / 2 + .008, 0, 0, .02, h, d, bev=.005)
    m.use('paper'); m.box(.008, h * .15, 0, w - .03, h * .7, d - .02, bev=0)
    m.decal(cover, 0, h + .002, 0, w - .01, d - .01, rx=-90)


def storybook(m, w, h, d, c, cover):
    """A bound storybook with rounded spine, raised bands and a tooled cover."""
    m.use('leather', c); m.box(0, 0, 0, w, h * .14, d, bev=.004); m.box(0, h * .86, 0, w, h * .14, d, bev=.004)
    m.lathe([(h / 2, -d / 2), (h / 2, d / 2)], -w / 2 + .01, h / 2, 0, 8, a0=180, a1=360, rx=90, sc=(.6, 1, 1))
    m.use('paper', '#d8c8a4'); m.box(.008, h * .14, 0, w - .03, h * .72, d - .024, bev=0)
    m.use('gold', '#c8a050')
    for k in (-.3, -.1, .1, .3): m.lathe([(h / 2 + .003, -.006), (h / 2 + .003, .006)], -w / 2 + .01, h / 2, k * d, 8, a0=180, a1=360, rx=90, sc=(.6, 1, 1))
    m.decal(cover, .005, h + .002, 0, w - .02, d - .01, rx=-90)


def curved(m, name, R, w, h, y=0, off=.03, mat='deco', tint=None):
    """Decal wrapped on a vertical cylinder whose surface passes through the origin."""
    u0, v0, u1, v1 = DECO[name]; m.use(mat, tint); G, UV = [], []
    for i in range(2):
        G.append([((R + off) * sin((j / 8 - .5) * w / R), y + h * i, (R + off) * cos((j / 8 - .5) * w / R) - R) for j in range(9)])
        UV.append([(u0 + (u1 - u0) * j / 8, v0 + (v1 - v0) * i) for j in range(9)])
    m.grid(G, UV)


def build(B):
    r = random.Random(3)
    P = lambda n, ao=.3, **k: B.model(n, ao, **k)

    # ---------------- bedroom
    tome(P('diary', 0), .25, .06, .3, '#6a3a8a', 'diary')
    for i, c in enumerate(('#2a4478', '#7a2428', '#2a5a3a', '#7a3a6a')): storybook(P(f'storybook{i}', 0), .4, .08, .5, c, f'bk{i}')

    c = P('clock', .2, ground=None)  # castle cuckoo clock on a wall
    c.use('paint', '#d8c098'); c.box(0, 0, .05, .6, .42, .24, bev=.01); c.box(0, .4, .03, .3, .35, .2, bev=.01); c.box(0, -.03, .1, .66, .05, .34, bev=.01)
    for i in range(9): c.box(-.3 + i * .075, .02, .26, .04, .04, .03, bev=0)
    for s in (-1, 1):
        c.use('paint', '#d8c098'); c.cyl(s * .27, 0, .08, .08, .55, 10); c.use('paint', '#a03a30'); c.lathe([(.11, .55), (0, .8)], s * .27, 0, .08, 10)
    c.lathe([(.24, .75), (0, 1.0)], 0, 0, .03, 4, phase=45, smooth=False)
    c.decal('clock', 0, .58, .135, .26, .26)
    for x in (-.13, .13): c.use('paint', '#3a2418'); c.extrude(hole(x, .05, .13, .26), .01, z=.172)
    h = B.sub(c, 'hand', (0, .58, .14), 0); h.use('paint', '#201810'); h.box(0, 0, 0, .012, .1, .006, bev=0)
    for n, x, col, hair, dr in (('a', -.13, '#3a5ac0', '#302018', False), ('b', .13, '#e080a0', '#e0b040', True)):
        f = B.sub(c, n, (x, .06, .2), 0); figure(f, .2, col, hair, dr)

    p = P('poster', 0, ground=None); p.use('paper'); p.box(0, 0, 0, .92, .01, 1.22, bev=0); p.decal('poster', 0, -.002, 0, .9, 1.2, rx=90, ry=180)

    t = P('toys', .1)
    with t.at(-.12, 0, 0, 70):  # knight
        figure(t, .32, '#b8bcc4', '#b8bcc4'); t.use('paint', '#c02a30'); t.ball(0, .33, 0, .025, 6, sc=(.6, 1.4, 1.4))
        t.use('metal', '#d0d0d8'); t.rod((.06, .16, .02), (.06, .1, .3), .008, 4)
        t.use('paint', '#3a5ac0'); t.cyl(-.08, .15, .03, .05, .01, 8, rz=90)
    with t.at(.2, .04, .02, -80, rx=-90):  # fallen ogre
        t.use('matte', '#7a9a40'); t.ball(0, .12, 0, .07, 10, sc=(1, 1.2, .9)); t.ball(0, .24, 0, .045, 10)
        for s in (-1, 1): t.rod((s * .03, .26, 0), (s * .07, .29, 0), .01, 5, r2=.018); t.rod((s * .03, 0, 0), (s * .03, .08, 0), .022, 6)
        t.use('paint', '#6a4a2a'); t.ball(0, .11, 0, .073, 10, sc=(1, .8, .92))

    d = P('doll', 0); figure(d, .38, '#f0a0c8', '#d86a90', True); d.use(*GOLD); d.cyl(0, .365, 0, .025, .025, 8)

    b = P('musicbox', .15)
    b.use(*CREAM); b.box(0, .02, 0, .5, .03, .36, bev=.008)
    for s in (-1, 1): b.box(s * .24, .02, 0, .02, .2, .36, bev=.005); b.box(0, .02, s * .17, .5, .2, .02, bev=.005)
    b.use('velvet', '#8a2040'); b.box(0, .05, 0, .46, .05, .32, bev=0)
    for i in range(7):
        b.use('paint', '#e07090' if i % 2 else '#5a9a50'); b.ball(-.2 + i * .066, .12 + (i % 2) * .03, .182, .018, 6, sc=(1, 1, .3))
    b.use(*GOLD)
    for s in (-1, 1):
        for q in (-1, 1): b.ball(s * .22, .015, q * .15, .02, 6)
    b.box(0, .17, .185, .04, .05, .01, bev=0)
    lid = B.sub(b, 'lid', (0, .22, -.18), 0); lid.use(*CREAM)
    lid.extrude([(.36 * (1 - cos(pi * i / 10)) / 2, .1 * sin(pi * i / 10)) for i in range(11)], .5, ry=-90, smooth=True)
    lid.use(*GOLD)
    for x in (-.18, .18): lid.tube([(x, .102 * sin(pi * i / 10), .36 * (1 - cos(pi * i / 10)) / 2) for i in range(11)], .008, 4, cap=False)
    lid.use('velvet', '#8a2040'); lid.box(0, -.004, .18, .44, .004, .3, bev=0)
    bk = B.sub(b, 'book', (0, .1, 0), 0)
    with bk.at(ry=90): tome(bk, .22, .05, .28, '#6a3a8a', 'diary')

    s = P('woodsword', 0)
    with s.at(0, .02, 0, 30, rx=-90):
        s.use('wood', '#c09a68'); s.extrude([(-.035, .2), (.035, .2), (.03, .7), (0, .78), (-.03, .7)], .02, bev=.005)
        s.use('wood', '#7a4a2a'); s.box(0, .17, 0, .22, .04, .04, bev=.008); s.cyl(0, .02, 0, .02, .16, 8); s.ball(0, .02, 0, .03, 8)

    q = P('squeaky', 0)  # rubber duck
    q.use('gloss', '#f0c830'); q.ball(0, .1, 0, .13, 12, sc=(1, .8, 1.25)); q.ball(0, .24, .08, .08, 12)
    q.use('gloss', '#f07020'); q.ball(0, .23, .17, .04, 8, sc=(1.2, .5, 1.2))
    q.use('gloss', '#101010')
    for k in (-1, 1): q.ball(k * .045, .27, .14, .012, 6)
    k = P('creak', 0)
    for i in range(3):
        k.use('wood', ('#b08a60', '#a07a50', '#b89468')[i]); k.cbox(r.uniform(-.03, .03), .03 + (i % 2) * .015, -.17 + i * .17, .9 - i * .05, .035, .15, bev=.008, rz=(4, -5, 3)[i], ry=i * 3 - 3)
    k.use(*IRON)
    for x in (-.38, .38): k.cyl(x, .05, 0, .012, .02, 5, bev=0)

    # ---------------- forest
    tp = P('topiary', .6)
    tp.use('hedge')
    tp.lathe([(0, 0), (.8, 0), (.75, .5), (.5, 1.1), (.38, 1.4), (.42, 1.7), (.2, 1.95)], n=14, sharp=80, wob=.06)
    tp.ball(0, 2.15, 0, .3, 12); tp.lathe([(.42, 2.2), (.4, 2.4), (.2, 2.6), (0, 2.65)], 0, 0, -.05, 12, sharp=80)
    tp.ball(0, 2.12, .3, .08, 8)
    for s_ in (-1, 1): tp.tube(spline([(s_ * .35, 1.75, 0), (s_ * .6, 1.45, .15), (s_ * .2, 1.35, .45)], 3), .13, 8)
    tp.use('leaf')
    for i in range(60):
        y = r.uniform(.2, 2.5); a = r.uniform(0, 6.3); rr = .75 - .35 * min(y, 1.3) / 1.3 if y < 1.9 else .3
        dd = V((cos(a), 0, sin(a))); tp.card(dd * rr + V((0, y, 0)), V((-dd.z, 0, dd.x)) * .25, (0, .25, 0), 'small', center=(0, y - .2, 0), shade=.6 + y * .2)

    ct = P('clawtree', .8); ct.use('bark', '#4e443c')
    path = spline([(0, -.5, 0), (.1, 1, 0), (-.15, 2, .1), (0, 3, .2)], 3)
    trunk(ct, path, [.42 - .12 * i / len(path) for i in range(len(path))], n=12, flare=.8, rough=.2, seed=3, twist=.3)
    ct.ball(0, 3.1, .2, .38, 10, sc=(1.3, 1, .8))
    for i in range(4):
        a = (i - 1.5) * .45; o = V((sin(a) * .35, 3.3, .2)); dd = V((sin(a), 0, .3))
        pts = spline([o, o + dd * .6 + V((0, .8, 0)), o + dd * .9 + V((0, 1.5, .4)), o + dd * .8 + V((0, 1.6, 1.0)), o + dd * .7 + V((0, 1.2, 1.2))], 3)
        ct.tube(pts, [.14 * (1 - j / len(pts)) + .01 for j in range(len(pts))], 6, cap=False, rough=.15)
    pts = spline([(.4, 3, .2), (1, 3.2, .5), (1.1, 3.7, .9)], 3); ct.tube(pts, [.13 * (1 - j / 7) + .01 for j in range(7)], 6, cap=False)
    curved(ct, 'claws', .42, .5, .7, 1.2, .1)

    sg = P('sign', .3); sg.use('timber', '#6a5440'); sg.box(0, -.3, 0, .14, 2.1, .14, bev=.02)
    sg.use('wood', '#7a5a3a'); sg.extrude([(-.55, 1.3), (.4, 1.3), (.65, 1.5), (.4, 1.7), (-.55, 1.7)], .06, z=.1, bev=.01)
    sg.decal('hunt', .05, 1.5, .135, 1.2, .4)

    cv = P('carving', 0, ground=None); curved(cv, 'carving', 1.75, .6, .8, -.2, .1)

    fb = P('furball', 0); fb.use('cloth', '#b06a30'); fb.blob(0, .05, 0, .07, (1.3, .8, 1), 2, .35, 3)
    for i in range(14):
        a = r.uniform(0, 6.3); fb.rod((0, .05, 0), (cos(a) * .11, r.uniform(.02, .12), sin(a) * .09), .006, 3, r2=0, cap=False)

    on_ = P('onion', 0); on_.use('gloss', '#d8a860')
    on_.lathe([(0, 0), (.08, .02), (.14, .09), (.13, .16), (.06, .23), (.02, .28), (0, .3)], n=14, sharp=80)
    on_.use('matte', '#6a9a40')
    for i in range(3): on_.tube(spline([(0, .27, 0), (.03 * i - .03, .4, 0), (.1 * i - .1, .5, .03)], 3), [.012, .012, .01, .01, .008, .006, .002], 4, cap=False)

    br = P('branch', 0); br.use('bark'); br.tube([(-1.25, .15, 0), (-.4, .2, .05), (.4, .15, -.05), (1.25, .2, 0)], [.14, .12, .09, .04], 7, rough=.15)
    for i in range(4): x = -.6 + i * .5; br.tube([(x, .18, 0), (x + .4, .35, (.4 if i % 2 else -.4))], [.05, .015], 5, cap=False)
    br.use('leaf')
    for i in range(6): br.card((.2 + i * .2, .3, r.uniform(-.3, .3)), (.4, .1, 0), (0, .2, .4), 'oak', nfix=(0, 1, 0))

    # ---------------- garden and roadside
    rr_ = P('rugroll', 0, ground=None); rr_.use('carpet', '#ffffff'); rr_.cyl(-.6, .12, 0, .12, 1.2, 14, rz=-90, bev=.02)
    rr_.use(*GOLD)
    for x in (-.45, .45): rr_.lathe([(.125, 0), (.125, .04)], x, .12, 0, 14, rz=-90)

    co = P('coach', .6)
    WD = ('wood', '#8a6440'); DK = ('wood', '#4a3020')
    prof = [(-1.3, .9), (1.3, .9), (1.5, 1.6), (1.55, 2.7), (-1.55, 2.7), (-1.5, 1.6)]
    co.use('planks', '#9a7448'); co.extrude(prof, 1.8, ry=90, bev=.04)
    co.use(*DK); co.box(0, 2.7, 0, 2.0, .12, 3.3, bev=.04); co.cushion(0, 2.78, 0, 1.8, .2, 3.0, .2, 3)
    co.use('leather', '#6a3a24'); co.box(0, 2.95, -.5, 1.0, .4, .7, bev=.04); co.use(*GOLD); co.box(0, 2.95, -.5, 1.02, .41, .06, bev=0)
    for s_ in (-1, 1):
        with co.at(s_ * .9, 0, 0, 90 * s_):
            co.use('matte', '#1a1410'); co.box(0, 1.75, 0, .9, .7, .03, bev=0)
            co.use(*DK); frame(co, [(-.45, 1.75), (.45, 1.75), (.45, 2.45), (-.45, 2.45)], .08, .06)
            frame(co, [(-.6, 1.0), (.6, 1.0), (.6, 2.6), (-.6, 2.6)], .05, .04)
            co.use('velvet', '#8a1c24')
            for k in (-1, 1): co.drape(k * .33, 2.45, .03, .25, .7, 3, .02, rows=3)
            co.use(*GOLD); co.ball(.5, 1.6, .06, .04, 6)
            for k in (-1, 1):
                co.use('matte', '#1a1410'); co.extrude([(k * 1.05 + .2 * cos(a) * (1 + .2 * cos(4 * a)), 2.1 + .2 * sin(a) * (1 + .2 * cos(4 * a))) for a in np.linspace(0, 2 * pi, 25)[:-1]], .03)
                co.use(*GOLD); co.torus(k * 1.05, 2.1, .02, .27, .025, 16, 4, rx=90)
            co.use(*GOLD); co.box(0, 1.2, .02, 2.6, .04, .03, bev=0); co.box(0, 2.62, .02, 3.0, .05, .03, bev=0)
            co.use(*IRON); co.box(0, .6, .15, .5, .04, .3, bev=0)
    co.use(*DK); co.box(0, .75, 0, .3, .15, 4.2); co.box(0, 1.5, 1.9, 1.5, .1, .6); co.box(0, 1.6, 1.62, 1.5, .5, .08); co.box(0, 1.0, 2.4, 1.4, .06, .4, rx=-20)
    co.use('velvet', '#8a1c24'); co.cushion(0, 1.6, 1.9, 1.4, .1, .55, .2, 2)
    co.use(*IRON)
    for z in (-1.3, 1.3):
        co.rod((-1.05, .7 if z < 0 else .55, z), (1.05, .7 if z < 0 else .55, z), .05, 6)
        for s_ in (-1, 1): co.tube(spline([(s_ * .6, .7, z - .6), (s_ * .6, .95, z), (s_ * .6, .7, z + .6)], 3), .04, 5)
    co.use(*DK); co.rod((0, .8, 2.0), (0, 1.1, 5.2), .05, 6); co.rod((-.8, 1.0, 3.0), (.8, 1.0, 3.0), .04, 6)
    for s_ in (-1, 1):
        with co.at(s_ * .95, 2.2, 1.65): lantern(co, .8)
    for n, x, z, R_ in (('w0', -1.05, -1.3, .7), ('w1', 1.05, -1.3, .7), ('w2', -1.05, 1.3, .55), ('w3', 1.05, 1.3, .55)):
        w = B.sub(co, n, (x, R_, z), 0)
        with w.at(ry=90): wheel(w, R_, .1, 12, DK)

    rw = P('ruinwall', .6); rw.use('rubble', '#8e8a80'); rw.box(0, -.5, 0, 6, 1.3, .7, bev=.05)
    rw.use('rock', 1.0)
    for i in range(12): rw.rock(-2.8 + i * .5, .85 + r.uniform(-.05, .2), r.uniform(-.1, .1), .38, (1.2, .8, 1.1), sub=1, seed=i)
    rw.use('leaf')
    for i in range(6): rw.card((r.uniform(-2.5, 2.5), .6, .4 if i % 2 else -.4), (.6, 0, 0), (0, .6, 0), 'ivy', nfix=(0, .5, 1 if i % 2 else -1))
    ra = P('ruinarch', .8); ra.use('wall', '#8e8a80')
    for s_ in (-1, 1):
        hh = 3.2 if s_ < 0 else 2.2
        for i in range(int(hh / .55) + 1): ra.box(s_ * 1.6 + r.uniform(-.04, .04), -.4 + i * .55, 0, .85, .54, .95, bev=.05, ry=r.uniform(-4, 4))
    A = arch_pts(1.2, 3.4, 'round', 9); C_ = arch_pts(2.0, 3.4, 'round', 9)
    for i in range(6): ra.extrude([A[i], C_[i], C_[i + 1], A[i + 1]], .9, bev=.04)
    ra.use('rock')
    for i in range(5): ra.rock(r.uniform(-.5, 2.5), .1, r.uniform(.6, 1.4), r.uniform(.25, .45), (1.2, .8, 1), sub=1, seed=i + 20)
    ra.use('leaf')
    for i in range(8): ra.card((-1.6 + r.uniform(-.3, 1.5), r.uniform(.5, 4.5), .55), (.6, 0, 0), (0, .7, 0), 'ivy', nfix=(0, .4, 1))

    pl = P('pail', 0)
    with pl.at(sc=1.15): bucket(pl, .2, .35, handle=False)
    pl.use('gloss', '#3a5a70'); pl.lathe([(.215, .33), (0, .33)], n=20)

    # ---------------- heist
    ca = P('cart', .4); ca.use('cloth', '#8a8a78')
    ca.box(0, .35, 0, 1.15, .05, 1.7, bev=0)
    def canvas(L, x, z, ry):
        # slack canvas bellied between the frame posts
        G, C = [], []
        for i in range(6):
            t = i / 5; row, rc = [], []
            for j in range(11):
                u = j / 10; bel = sin(pi * u) * sin(pi * min(1, t * 1.1)) * .05 + .012 * sin(u * 19 + t * 3)
                row.append(((u - .5) * L, .36 + t * .7, bel)); k = .7 + .3 * t + bel * 2; rc.append((k, k, k))
            G.append(row); C.append(rc)
        ca.grid(G, None, C, xf=M(x, 0, z, ry), sharp=100)
    for s_ in (-1, 1): canvas(1.72, s_ * .58, 0, 90 * s_); canvas(1.18, 0, s_ * .85, 0 if s_ > 0 else 180)
    ca.use('cloth', '#6e6e5e')
    for s_ in (-1, 1): ca.box(s_ * .6, 1.0, 0, .06, .1, 1.76, bev=.02); ca.box(0, 1.0, s_ * .87, 1.24, .1, .06, bev=.02)
    ca.use('metal', '#6a6a68')
    for s_ in (-1, 1):
        for q in (-1, 1):
            ca.rod((s_ * .6, .2, q * .87), (s_ * .6, 1.1, q * .87), .025, 8)
            ca.cyl(s_ * .5 - .04, .12, q * .7, .12, .08, 14, rz=-90, bev=.015); ca.box(s_ * .5, .12, q * .7, .12, .14, .06, bev=0)
        ca.rod((s_ * .6, .3, -.87), (s_ * .6, .3, .87), .025, 6); ca.rod((-.6, .3, s_ * .87), (.6, .3, s_ * .87), .025, 6)
        ca.tube(spline([(s_ * .5, 1.0, -.87), (s_ * .5, 1.15, -1.1), (s_ * .5, 1.1, -1.2)], 3), .02, 6)
    ca.use('hewn', '#7a5a3c'); ca.rod((-.5, 1.1, -1.2), (.5, 1.1, -1.2), .03, 8)
    ca.use('matte', '#15120f'); ca.box(0, .5, .905, .6, .4, .01, bev=0)
    fl = B.sub(ca, 'flap', (0, .5, .915), 0); fl.use('cloth', '#7a7a68'); fl.box(0, 0, 0, .62, .42, .02, bev=0)
    ld = B.sub(ca, 'lid', (0, 1.08, 0), 0); ld.use('cloth', '#9a9a88'); ld.cushion(0, -.05, 0, 1.2, .14, 1.75, .2, 4)
    with ld.at(0, .06, 0, 90): K.crate2(ld, 1.0, .16, .6, '#7a5c40', seed=2, lid=False)
    for i in range(6): K.flask(ld, -.15 + (i % 2) * .3, .12, -.32 + (i // 2) * .32, .3, POTC[i], i, 10)

    # hero bottle and a plain jar; 'potion' part is tinted at runtime
    bt = P('potion', 0, ground=None)
    bt.use('potion', '#ffffff'); bt.lathe([(0, 0), (.07, 0), (.095, .015), (.104, .04), (.105, .2), (.098, .225), (0, .225)], n=24, sharp=70)
    bt.use('glass'); bt.lathe([(.105, .2), (.1, .235), (.085, .265), (.06, .285), (.042, .305), (.04, .36), (.05, .365), (.05, .38), (.04, .382)], n=24, sharp=70)
    bt.use('matte', '#a07848'); bt.lathe([(.034, .35), (.04, .41), (.036, .42), (0, .42)], n=12)
    bt.use(*GOLD); bt.torus(0, .325, 0, .042, .007, 16, 4); bt.torus(0, .34, 0, .042, .005, 16, 4)
    jr = P('jar', 0, ground=None); jr.use('potion', '#ffffff'); jr.lathe([(0, 0), (.11, 0), (.135, .02), (.14, .06), (.14, .26), (0, .26)], n=16, sharp=70)
    jr.use('glass'); jr.lathe([(.14, .26), (.135, .31), (.1, .35), (.1, .37)], n=16, sharp=70)
    jr.use('matte', '#8a6040'); jr.cyl(0, .35, 0, .105, .07, 12, bev=.01)
    jr.use('paper', '#d8c8a0'); jr.lathe([(.143, .09), (.143, .2)], n=8, a0=-50, a1=50)

    pn = P('pane', 0, ground=None); pn.use('wood', '#5a3a24')
    for s_ in (-1, 1): pn.box(s_ * .55, 0, 0, .05, .8, .05, bev=0); pn.box(0, .4 + s_ * .4 - .025, 0, 1.15, .05, .05, bev=0)

    ht = P('hat', 0); ht.use('cloth', '#2a2420'); ht.lathe([(0, .02), (.2, .0), (.21, .02), (.11, .04), (.1, .16), (.06, .2), (0, .19)], n=16, sharp=60, wob=.05)
    ht.use('leather', '#6a3a20'); ht.lathe([(.113, .04), (.11, .07)], n=16)
    ht.use('matte', '#f0c040'); ht.tube(spline([(.08, .08, .05), (.15, .2, -.05), (.12, .26, -.22), (.05, .22, -.32)], 3), [.008] + [.022] * 7 + [.012, .004], 6, flat=1.8)

    bm = P('beam', .3); bm.use('hewn', '#7a5c40'); K.hewn(bm, (-2, .43, 0), (2, .43, 0), .46, .46, wob=.02, bev=.05)
    bm.use(*IRON)
    for x in (-1.8, 0, 1.8): bm.box(x, 0, 0, .2, .7, .52, bev=.02)
    for s_ in (-1, 1):
        for x in (-.9, .9): bm.decal('stripes', x, .43, s_ * .245, 1.5, .3, ry=0 if s_ > 0 else 180)
    vt = P('vent', 0); vt.use(*IRON); vt.box(0, 0, 0, 4, .05, 1.2, bev=.01)
    vt.use('glow', '#ff6020')
    for i in range(10): vt.box(-1.7 + i * .378, .05, 0, .15, .01, .9, bev=0)
    for s_ in (-1, 1):
        K.duct(vt, [(s_ * 2.15, -.3, 0), (s_ * 2.15, .8, 0), (s_ * 1.9, .8, 0)], .13, K.COP, .15, 0, 10)
        vt.use(*K.BRASS); K.collar(vt, (s_ * 2.15, .3, 0), (0, 1, 0), .14, 10)
        K.valve(vt, s_ * 2.15, .5, .22, .16)

    tr = P('trolley', 0, ground=None)
    with tr.at(0, .1, 0, 90): wheel(tr, .22, .08, 6, IRON, None)
    tr.use(*IRON)
    for s_ in (-1, 1): tr.box(s_ * .1, -.3, 0, .03, .5, .12, bev=0)

    for i in range(3):
        hg = P(f'hanging{i}', 0, ground=None)
        with hg.at(0, 1.2, 0):
            if i == 0: K.crate2(hg, 1.5, col='#80644a', mark='st1', seed=7)
            elif i == 1:
                for k in range(3):
                    with hg.at(cos(k * 2.1) * .42, 0, sin(k * 2.1) * .42): K.keg(hg, .4, 1.1)
                hg.use('hewn', '#6a5040'); hg.cyl(0, -.1, 0, .95, .1, 14)
                K.hoop(hg, .86, .6, .06, .02, 14, ('rope', None))
            else:
                with hg.at(0, -.5, 0): K.hanging_sack(hg, 1.5, '#8a7c68', 0)
        top = 1.2 + (1.5, 1.1, 2.5)[i]
        hg.use('rope')
        if i < 2:
            for k in range(4): a = k * pi / 2 + .78; hg.rod((cos(a) * .8, top - .1, sin(a) * .8), (0, top + .8, 0), .025, 4, cap=False)
            hg.rod((0, top + .8, 0), (0, 16, 0), .03, 4, cap=False)
        else: hg.rod((0, top - .3, 0), (0, 16, 0), .035, 4, cap=False)

    gm = P('gem', 0, ground=None); gm.use('potion', '#ffffff'); gm.lathe([(0, 0), (.22, .3), (.14, .45), (0, .45)], n=8, smooth=False)

    ms = P('mess', .3)
    with ms.at(-.2, .3, -.2, 30, rx=84): K.keg(ms, .3, .7)
    with ms.at(.5, 0, .3, 20): K.crate2(ms, .45, col='#80644a', seed=3, lid=False)
    for i in range(8): ms.use('hewn', mulc('#80644a', r.uniform(.7, 1.1))); ms.box(r.uniform(-.7, .7), .01, r.uniform(-.7, .7), r.uniform(.4, .8), .04, .12, bev=0, ry=r.uniform(0, 180), rz=r.uniform(-8, 8))
    for i in range(5):
        with ms.at(r.uniform(-.6, .6), .07, r.uniform(-.6, .6), r.uniform(0, 360), rx=85): K.flask(ms, 0, 0, 0, .28, POTC[i], i, 8, glass=False)
    K.flat(ms, 'spill0', 0, .03, 0, 2.4, 2.2, 30, (.35, .12, .6)); K.flat(ms, 'feathers', .2, .04, .1, 1.8, 1.8, 0, .8)

    cb = P('clipboard', 0); cb.use('wood', '#6a4a30')
    for i in range(3): a = i * 2.1; cb.rod((cos(a) * .3, 0, sin(a) * .3), (0, 1.0, 0), .02, 5)
    with cb.at(0, .85, .05, rx=-15):
        cb.box(0, 0, 0, .45, .55, .02, bev=.005); cb.decal('paper', 0, .26, .013, .38, .46); cb.use(*IRON); cb.box(0, .48, .02, .15, .06, .03, bev=0)

    # ---------------- palace furniture
    ac = P('armchair', .4); armchair(ac, ('velvet', '#8a2a3a'), ('wood', '#6a4428'), .95, 1.25, GOLD)
    st = P('sidetable', .3); round_table(st, .35, .6, ('wood', '#6a4428'), ('marble', None))
    st.use('gloss', '#f4f0f4'); st.lathe([(.05, 0), (.1, .07), (.07, .14), (.02, .16), (0, .18)], 0, .6, 0, 12)
    st.tube([(.08, .66, 0), (.15, .72, 0)], .015, 5)
    for s_ in (-1, 1): st.lathe([(.025, 0), (.04, .06), (0, .01)], s_ * .2, .6, .1, 8)
    sd = P('stand', .3); cabinet(sd, .8, .8, .55, CREAM, drawers=2)

    dr = P('dresser', .4); cabinet(dr, 1.2, 1.0, .55, CREAM, drawers=3, top=('marble', None))
    for s_ in (-1, 1):
        for q in (-1, 1): dr.use(*GOLD); leg(dr, s_ * .5, q * .2, .12, .04)
    with dr.at(.3, 1.0, 0): bouquet(dr, .4)
    dw = B.sub(dr, 'jaw', (0, .62, .28), 0); dw.use(*CREAM); dw.box(0, 0, -.2, 1.05, .22, .45, bev=.01); dw.use(*GOLD)
    for s_ in (-.25, .25): dw.ball(s_, .11, .05, .03, 6)

    wr = P('wardrobe', .5); wr.use('wood', '#8a6a50'); wr.box(0, .1, -.05, 1.3, 2.0, .55, bev=.02); wr.box(0, 2.1, 0, 1.45, .15, .7, bev=.03); wr.box(0, 0, 0, 1.35, .12, .65, bev=.02)
    wr.extrude([(-.5, 2.25), (.5, 2.25), (0, 2.5)], .1, z=.28, bev=.02)
    wr.use('matte', '#1a1410'); wr.box(0, .2, .225, 1.15, 1.8, .01, bev=0)
    for n, s_ in (('l', -1), ('r', 1)):
        dd = B.sub(wr, n, (s_ * .62, .15, .26), 0); dd.use('wood', '#9a7a5c'); dd.box(-s_ * .31, 0, 0, .61, 1.9, .05, bev=.01)
        panel(dd, -s_ * .31, .15, .45, .7, .02, .05, .025); panel(dd, -s_ * .31, 1.0, .45, .75, .02, .05, .025)
        dd.use(*GOLD); dd.ball(-s_ * .55, .95, .06, .03, 6)

    lp = P('lamp', 0); lp.use(*GOLD); lp.lathe([(.25, 0), (.22, .05), (.04, .15), (.03, 1.4), (.05, 1.45)], n=12)
    sh_ = B.sub(lp, 'jaw', (0, 1.4, 0), 0); sh_.use('lamp', '#e8b8c8'); sh_.lathe([(.32, -.05), (.18, .35), (.17, .35), (.31, -.05)], n=16)
    sh_.use(*GOLD); sh_.torus(0, -.05, 0, .32, .015, 16, 4); sh_.ball(0, .38, 0, .04, 6)
