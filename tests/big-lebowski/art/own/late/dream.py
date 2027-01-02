"""The Gutterballs dream: separate islands in one black void, far apart along X.
corridor x=0, shoe wall x=200, staircase x=400, stage x=600, lane x=800, void x=1000."""
from lk import *

NAMES = ['gutterballs']
X = dict(hall=0, shoes=200, stair=400, stage=600, lane=800, void=1000)
# Each island is its own tagged part, so that only the one in use is drawn.
STAIR = dict(n=90, rise=.18, run=.42, w=5.0)
LANE = dict(len=360, half=2.2)
CELL = .4


def shoe(m, x, y, z, ry=0, c='#b8141a', k=1., mat='leather', trim='#e8e0d0', lo=False, sole=('rubber', '#d8d4cc')):
    """A bowling shoe, toe toward +Z."""
    # (z, half width, height)
    P = [(-.14, .012, .06), (-.132, .03, .095), (-.11, .038, .1), (-.07, .04, .085), (-.02, .042, .088), (.03, .048, .07), (.08, .048, .052), (.12, .04, .042), (.145, .022, .03), (.152, .006, .02)]
    if lo: P = [P[i] for i in (0, 1, 2, 4, 6, 8)]
    n = 6 if lo else 12
    def ring(z, w, h, y0=.02):
        return [(w * math.cos(a), y0 + h * max(0, math.sin(a)) ** .8, z) for a in np.linspace(0, PI, n + 1)]
    with m.at(x, y, z, ry=ry, sc=k):
        out = [(w + .004, z) for z, w, h in P] + [(-w - .004, z) for z, w, h in P[::-1]]
        m.m(*sole); m.prism(out, 0, .022, caps=not lo)
        out_f = lambda q: q - np.c_[np.zeros(len(q)), np.full(len(q), .02), np.clip(q[:, 2], -.1, .1)]
        G = np.array([ring(*p) for p in P])
        m.m(mat, c); m.sheet(G, out_f)
        if not lo:
            # saddle, laces and the dark opening
            m.m('leather', trim); m.sheet(np.array([ring(z, w + .002, h + .002) for z, w, h in [(-.03, .042, .088), (.0, .0445, .081), (.035, .048, .068)]]), out_f)
            m.m('matte', '#f4f0e8')
            for i in range(4):
                zz = -.02 + i * .018; hh = .02 + .088 - i * .0065
                m.rod((-.018, hh - .004, zz), (.018, hh - .004, zz + .008), .003, 4)
            m.m('matte', '#120c0a'); m.ball(0, .104, -.085, .028, 10, sy=.35, sz=1.4)
        else:
            m.m('matte', '#120c0a'); m.quad((-.022, .112, -.06), (.022, .112, -.06), (.022, .118, -.11), (-.022, .118, -.11))


def checker_disc(s, cx, cz, R, y=0, n=72, k=1.0):
    vs = [(cx, y, cz)] + [(cx + R * math.cos(2 * PI * i / n), y, cz + R * math.sin(2 * PI * i / n)) for i in range(n)]
    t = [[0, 1 + (i + 1) % n, 1 + i] for i in range(n)]
    c, sn = math.cos(PI / 4), math.sin(PI / 4)
    uv = [(((v[0] - cx) * c - (v[2] - cz) * sn) / k, ((v[0] - cx) * sn + (v[2] - cz) * c) / k) for v in vs]
    s.m('late_checker'); s.add(vs, t, np.tile([0, 1., 0], (n + 1, 1)), uv)


def cq(s, pts, k=1.0, diag=True, ox=0):
    c, sn = (math.cos(PI / 4), math.sin(PI / 4)) if diag else (1, 0)
    s.m('late_checker'); s.quad(*pts, uv=[(((p[0] - ox) * c - p[2] * sn) / k, ((p[0] - ox) * sn + p[2] * c + p[1]) / k) for p in pts], sub=0)


def rockwall(s, x0, x1, y0, y1, z, amp=1.2, step=.6, seed=3, c='#8a8c90', out=1):
    """A craggy wall in the XY plane of the current frame."""
    nx, ny = int((x1 - x0) / step) + 1, int((y1 - y0) / step) + 1
    U, Vv = np.meshgrid(np.linspace(x0, x1, nx), np.linspace(y0, y1, ny))
    d = (fbm(U, Vv, .35, 4, seed) - .5) * 2 * amp + (fbm(U * 1.7, Vv * .6, 1.1, 2, seed + 9) - .5) * amp * .6
    G = np.stack([U, Vv, z + d * out], -1)
    s.m('late_rock', c); s.sheet(G, (0, 0, out))


def shoewall(s, x):
    lean, rows, half = .42, 96, 15.2
    H = rows * CELL
    wid = lambda y: half * (1 - y / H) + .25
    nz0, nz1, ny = -4.0, 4.0, 14 * CELL   # the near patch with real cubbies
    D = .34
    def T(a0, b0, a1, b1, y0, y1):
        k = 1.6; s.m('late_shoewall')
        s.quad((a0, y0, 0), (b0, y0, 0), (b1, y1, 0), (a1, y1, 0), [(a0 / k, y0 / k), (b0 / k, y0 / k), (b1 / k, y1 / k), (a1 / k, y1 / k)])
    with s.at(x, 0, 0, rx=-lean):
        T(-wid(0), nz0, -wid(ny), nz0, 0, ny); T(nz1, wid(0), nz1, wid(ny), 0, ny)
        for i in range(14, rows, 6):
            y0, y1 = i * CELL, min(rows, i + 6) * CELL; T(-wid(y0), wid(y0), -wid(y1), wid(y1), y0, y1)
        # the dark body behind
        s.m('matte', '#050506'); s.quad((-wid(0), 0, -D - .05), (wid(0), 0, -D - .05), (wid(H), H, -D - .05), (-wid(H), H, -D - .05))
        for sg in (-1, 1):
            s.m('glow', '#8a8c94'); s.beam((sg * wid(0), 0, .02), (sg * wid(H), H, .02), .14, .1, up=(0, 0, 1))
            s.m('matte', '#08080a'); s.face([(sg * wid(0), 0, 0), (sg * wid(H), H, 0), (sg * wid(H), H, -3), (sg * wid(0), 0, -3)], (sg, 0, 0))
        # real cubbies
        s.m('matte', '#060608'); wallq(s, nz0, nz1, 0, ny, -D)
        pair = Mesh(); pair.chamfer = 0; hero = Mesh(); hero.chamfer = 0
        for o in (-.08, .08):
            shoe(pair, o, 0, 0, PI, '#e02028', 1.15, 'gloss', lo=True, sole=('dimglow', '#8a8884')); shoe(hero, o, 0, 0, PI, '#e02028', 1.15, 'gloss', sole=('dimglow', '#8a8884'))
        for j in range(14):
            y = j * CELL
            bx(s, 'matte', '#2c2c30', nz0, y, -D, nz1, y + .04, 0, skip='b')
            for i in range(20):
                cx = nz0 + (i + .5) * CELL
                for o in (-.08, .08): s.m('dimglow', '#8a8884'); wallq(s, cx + o - .042, cx + o + .042, y + .006, y + .034, .002)
                if j < 2: continue
                with s.at(cx, y + .04, -.16): s.merge(hero if abs(cx) < 1.7 and j < 8 else pair)
        for i in range(21):
            cx = nz0 + i * CELL; bx(s, 'matte', '#34343a', cx - .012, 0, -D, cx + .012, ny, 0, skip='b')
        # uprights every few bays
        for i in range(-4, 5):
            cx = i * 4.0 + 2.0; top = H * (1 - abs(cx) / half)
            if top > 1: bx(s, 'matte', '#5a5a60', cx - .025, 0, -.01, cx + .025, top, .02, skip='b')
    return H * math.cos(lean), -H * math.sin(lean)


def gutterballs():
    s = Set('gutterballs', 17); s.sub = 0; s.chamfer = 0
    s.meta.update(bounds=[-50, -500, 1300, 320], H=60, bare=1, neglect=0)
    # ---- stone corridor
    x = X['hall']
    with s.part('hall'):
        s.m('late_rock', '#6a6a6c'); flat(s, x - 5, -60, x + 8, 14)
        with s.at(x - 3.2, 0, -22, ry=PI / 2): rockwall(s, -38, 38, -.5, 16, 0, 1.0, .7, 3, '#8c8a88')
        with s.at(x + 3.4, 0, -40, ry=-PI / 2): rockwall(s, -20, 20, -.5, 16, 0, 1.0, .8, 5, '#7c7a78')
        bx(s, 'late_concrete', '#77777a', x + .6, -.2, 2, x + 12, 16, 3.5)
        s.m('dimglow', '#55585e'); wallq(s, x - 6, x + 6, 0, 18, -60)
    s.solid(x - 4, -60, x - 2.4, 14); s.solid(x + 2.6, -60, x + 4, -20); s.solid(x + .6, 2, x + 12, 3.5)
    A(s, 'start', x + .2, -34, ry=0); A(s, 'hallend', x - .6, -16, ry=0)
    cam(s, 'hall', (x - 1.6, 1.3, 12), (x + .2, 3.0, -30), 30)
    # ---- the wall of shoes
    x = X['shoes']
    with s.part('shoes'):
        top, tz = shoewall(s, x)
        bx(s, 'gloss', '#c8c6c0', x - 8, .95, 1.7, x + 8, 1.02, 2.3); bx(s, 'matte', '#141418', x - 8, 0, 1.8, x + 8, .95, 2.2)
        bx(s, 'dimglow', '#6a6a70', x - 8, .93, 2.2, x + 8, .95, 2.28)
        s.m('matte', '#0c0c10'); flat(s, x - 30, -4, x + 30, 60)
    s.extra['moon'] = [x, top, tz]
    # a crag behind the customer, seen only in the reverse
    with s.part('crag'):
        with s.at(x, 0, 9, ry=PI): rockwall(s, -10, 10, -.5, 8, 0, 1.2, .4, 11, '#9a9ca0')
        s.m('late_rock', '#5a5a5e'); flat(s, x - 10, 3, x + 10, 11, .01)
    A(s, 'clerk', x, 1.05, ry=0); A(s, 'guest', x + .3, 3.1, ry=N)
    cam(s, 'pyramid', (x, 2, 46), (x, 18, -8), 50)
    cam(s, 'clerk', (x - .25, 1.6, 3.3), (x, 1.52, 1.05), 36)
    cam(s, 'counter', (x + 1.8, 1.8, 6.5), (x, 1.6, 1.2), 45)
    # ---- staircase
    x = X['stair']; n, rise, run, w = STAIR['n'], STAIR['rise'], STAIR['run'], STAIR['w']
    with s.part('stair'):
        for i in range(n):
            y, z = i * rise, -i * run
            # one row of squares to a step, folded down over the riser
            u0, u1, v = -w / 2 / .84, w / 2 / .84, i * .5
            s.m('late_checker')
            s.quad((x - w / 2, y + rise, z), (x + w / 2, y + rise, z), (x + w / 2, y + rise, z - run), (x - w / 2, y + rise, z - run), uv=[(u0, v + .01), (u1, v + .01), (u1, v + .49), (u0, v + .49)], sub=0)
            s.quad((x - w / 2, y, z), (x + w / 2, y, z), (x + w / 2, y + rise, z), (x - w / 2, y + rise, z), uv=[(u0, v + .2), (u1, v + .2), (u1, v + .01), (u0, v + .01)], sub=0)
            for sg in (-1, 1):
                bx(s, 'glow', '#c8c8d0', x + sg * w / 2, y - .1, z - run, x + sg * (w / 2 + .3), y + rise + .05, z, skip='db')
                s.m('matte', '#050506'); s.face([(x + sg * (w / 2 + .3), y - .1, z), (x + sg * (w / 2 + .3), y - .1, z - run), (x + sg * (w / 2 + .3), y - 1.2, z - run), (x + sg * (w / 2 + .3), y - 1.2, z)], (sg, 0, 0))
        cq(s, [(x - w / 2, 0, 10), (x + w / 2, 0, 10), (x + w / 2, 0, 0), (x - w / 2, 0, 0)], .84, False, ox=x)
        # the stair goes on for ever beyond reach
        y, z = n * rise, -n * run
        for i in range(40):
            L = 5; y1, z1 = y + L * rise / run, z - L; w0 = w / 2 * (1 - i / 42); w1 = w / 2 * (1 - (i + 1) / 42)
            cq(s, [(x - w0, y, z), (x + w0, y, z), (x + w1, y1, z1), (x - w1, y1, z1)], .84, False, ox=x)
            for sg in (-1, 1): s.m('glow', '#c8c8d0'); s.beam((x + sg * (w0 + .15), y + .05, z), (x + sg * (w1 + .15), y1 + .05, z1), .3)
            y, z = y1, z1
    s.floor(x - w / 2, 0, x + w / 2, -n * run, 0, n * rise)
    A(s, 'stair0', x, -18, ry=0, y=18 / run * rise); A(s, 'stair1', x, -2, ry=0, y=2 / run * rise)
    s.extra['stair'] = dict(x=x, **STAIR)
    # ---- stage: a broad floor that fades into the dark
    x = X['stage']; R = 30
    with s.part('stage'): checker_disc(s, x, 0, R)
    with s.part('throne'):
        for i in range(3):
            s.m('gloss', '#d8d4cc' if i % 2 == 0 else '#141418'); s.cyl(x, i * .2, -9.5, 3.0 - i * .6, .2, 40)
            s.m('glow', '#a08a60'); s.lathe([(3.01 - i * .6, i * .2 + .17), (3.01 - i * .6, i * .2 + .2)], 40, x, 0, -9.5)
        with s.at(x, .6, -10.1):
            s.m('gold', '#c8a040'); s.cbox(0, 0, 0, 1.0, .42, .8)
            arch = [(-.62, 0), (.62, 0)] + [(.62 * math.cos(a), 1.6 + 1.9 * math.sin(a) ** 1.2) for a in np.linspace(0, PI, 17)]
            s.extrude(arch, -.52, -.36)
            for sg in (-1, 1):
                s.cbox(sg * .56, 0, 0, .12, .72, .8); s.ball(sg * .56, .78, .36, .08, 10)
            for i in range(9):
                a = PI * (.1 + .8 * i / 8); s.rod((.6 * math.cos(a), 1.6 + 1.85 * math.sin(a), -.44), (.95 * math.cos(a), 1.6 + 2.4 * math.sin(a), -.44), .05, 6, .005)
            s.m('velvet', '#6a0c1c'); s.cbox(0, .42, .04, .92, .08, .72)
            s.extrude([(-.48, .5), (.48, .5)] + [(.48 * math.cos(a), 1.6 + 1.6 * math.sin(a) ** 1.2) for a in np.linspace(0, PI, 17)], -.36, -.3)
        # the great golden doorway
        with s.at(x, 0, -14):
            def ogive(wd, ht, k=16): return [(wd * math.cos(a) * (1 - .25 * math.sin(a)), ht * math.sin(a) ** .9) for a in np.linspace(0, PI, 2 * k + 1)]
            s.m('gold', '#c09a48'); s.extrude(ogive(2.6, 12), -.3, 0)
            s.m('dimglow', '#6a4a20'); s.extrude(ogive(2.0, 10.8), 0, .02)
            s.m('gold', '#d8b060')
            for k in range(5):
                o = ogive(2.6 + k * .0, 12); s.beam((0, 0, .05), ((k - 2) * .8, 9.5 - abs(k - 2) * 1.2, .05), .08, .06)
            for k in range(1, 4):
                s.m('gold', '#a8843c'); s.extrude(ogive(2.6 + k * .7, 12 + k * .9), -.3 - k * .3, -.3 * k)
                s.m('dimglow', '#5a4020'); s.tube([(px, py, -.3 * k + .02) for px, py in ogive(2.6 + k * .7, 12 + k * .9)], .05, 5)
    A(s, 'stage', x, 2, ry=N); A(s, 'throne', x, -9.9, ry=0, y=.6); A(s, 'queen', x, -5.5, ry=0); A(s, 'pair1', x - .5, 0, ry=E); A(s, 'pair2', x + .5, 0, ry=W_)
    A(s, 'bowl', x, 4, ry=N)
    s.extra['stage'] = dict(x=x, z=0, r=R)
    cam(s, 'stage', (x, 3.5, 17), (x, 1.5, -4), 50)
    cam(s, 'top', (x, 16, .5), (x, 0, 0), 55)
    # ---- lane, running toward -Z: a checkerboard run that gives way to maple
    x = X['lane']; L, h = LANE['len'], LANE['half']
    with s.part('lane'):
        cq(s, [(x - 12, 0, 40), (x + 12, 0, 40), (x + 12, 0, -6), (x - 12, 0, -6)], ox=x)
        for z in range(-6, -L - 40, -20):
            z1 = z - 20
            Q = [(x - h, 0, z), (x + h, 0, z), (x + h, 0, z1), (x - h, 0, z1)]
            maple = z <= -166
            if maple: s.m('late_maple'); k = 1.8; s.quad(*Q, [((p[0] - x) / k, p[2] / k) for p in Q])
            else: cq(s, Q, 1.1, ox=x)
            for sg in (-1, 1):
                a, b = sorted((x + sg * (h + .75), x + sg * (h + 5)))
                if maple: cq(s, [(a, 0, z), (b, 0, z), (b, 0, z1), (a, 0, z1)], ox=x)
                else: s.m('velvet', '#3a0810'); flat(s, a, z1, b, z)
                g0, g1 = x + sg * h, x + sg * (h + .6)
                s.m('gloss', '#1a1210'); s.sheet([[(g0 + (g1 - g0) * u, -.14 * math.sin(u * PI), zz) for u in np.linspace(0, 1, 7)] for zz in (z, z1)], (0, 1, 0))
                bx(s, 'glow', '#e0c8a0', x + sg * (h + .6), -.05, z1, x + sg * (h + .75), .03, z, skip='dfb')
            if maple and z % 40 == -26:
                for i in range(-3, 4):
                    ax, az = x + i * .55, z - 8 - abs(i) * 1.2
                    s.m('gloss', '#3a1a10'); s.tri((ax + .12, .004, az), (ax, .004, az - .7), (ax - .12, .004, az))
        bx(s, 'gloss', '#5a0c10', x - h, 0, -6.08, x + h, .005, -6)
    A(s, 'lane0', x, 0, ry=N); A(s, 'pins', x, -L, ry=0)
    s.extra['lane'] = dict(x=x, **LANE)
    # ---- the void of the chase
    x = X['void']
    with s.part('void'): s.m('matte', '#1c1c22'); flat(s, x - 40, -60, x + 40, 320, -.02)
    s.m('matte', '#000000'); flat(s, 0, 0, .1, .1, -50)
    A(s, 'void0', x, 0, ry=N); A(s, 'foe1', x, -5, ry=0); A(s, 'foe2', x - 1.8, -6, x, 0); A(s, 'foe3', x + 1.8, -6, x, 0)
    s.extra['void'] = dict(x=x)
    s.extra['isles'] = X
    return s
