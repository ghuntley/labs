"""Exteriors of the late chapters."""
from lk import *
import lakit as LA

NAMES = ['impound', 'boulevard', 'radford', 'beach', 'roadside', 'cliff']


def ground(name, size, b, layers, seed, n=65, **k):
    k.setdefault('hills', 25); k.setdefault('grass', 0)
    s = land(name, size, b, layers, seed, n, 'summer', **k); s.shape(lambda x, z: 0 * x); return s


def palms(s, pts, h=(12, 18), seed=1):
    r = random.Random(seed)
    for i, (x, z) in enumerate(pts):
        palm_(s, x, s.h(x, z), z, r.uniform(*h), seed * 100 + i)
        s.post(x, z, .3)


def skyline(s, cx, cz, n=10, seed=2, lit=False):
    r = random.Random(seed)
    with cheap(s):
        for i in range(n):
            x, z, w, h = cx + r.uniform(-120, 120), cz + r.uniform(-60, 60), r.uniform(20, 40), r.uniform(50, 160)
            s.m('late_citywin' if lit else 'window', None if lit else '#5a6470'); s.cbox(x, -5, z, w, h, w, skip='d')


def shed(s, W, D, H, c='#c8c0b0', mat='late_stucco', doors=2, name=None, lit=False):
    """A low industrial or commercial block, front toward +Z."""
    r = own(s, W, D)
    with cheap(s):
        s.m(mat, c); s.box(-W / 2, -.5, -D / 2, W / 2, H, D / 2, skip='d')
        bx(s, 'paint', '#8a8478', -W / 2 - .05, H - .1, -D / 2 - .05, W / 2 + .05, H + .15, D / 2 + .05, skip='d')
        bx(s, 'paint', r.choice(['#7a4a3a', '#4a5a6a', '#6a6a60']), -W / 2 - .02, 0, D / 2 - .02, W / 2 + .02, .8, D / 2 + .02, skip='db')
        for i in range(doors):
            x = -W / 2 + W * (i + .5) / doors; w = min(3.6, W / doors - 1.5)
            s.m('iron', '#9a9a94'); wallq(s, x - w / 2, x + w / 2, 0, min(3.4, H - 1), D / 2 + .03)
            bx(s, 'metal', '#555555', x - w / 2 - .1, min(3.4, H - 1), D / 2, x + w / 2 + .1, min(3.4, H - 1) + .3, D / 2 + .25)
            for sg in (-1, 1): cy(s, 'paint', '#c8a020', x + sg * (w / 2 + .3), 0, D / 2 + .4, .08, 1.0, 6)
        for i in range(int(W / 8)): cb(s, 'metal', '#8a8a88', r.uniform(-W / 3, W / 3), H, r.uniform(-D / 3, D / 3), 1.6, 1.0, 1.2)
        if lit: cb(s, 'lamp', '#ffc080', 0, H - .8, D / 2 + .2, .5, .2, .3)
    if name: sign(s, name, 0, H - .7, D / 2 + .05, 0, min(W - 2, 9), .9, '#e8e0d0', '#7a2a20')
    s.solid(-W / 2, -D / 2, W / 2, D / 2, H)


def shop(s, W, D, H, name, c='#d8c8a8', band='#a83a2a', lit=False):
    """Strip storefront, front toward +Z."""
    with cheap(s):
        s.m('late_stucco', c); s.box(-W / 2, -.5, -D / 2, W / 2, H, D / 2, skip='d')
        s.m('lamp' if lit else 'window', '#c8a070' if lit else '#1c2228'); wallq(s, -W / 2 + .5, W / 2 - .5, .5, 2.8, D / 2 + .02)
        s.m('metal', '#8a8a88')
        n = max(2, int(W / 2.5))
        for i in range(n + 1): x = -W / 2 + .5 + (W - 1) * i / n; s.box(x - .05, .5, D / 2, x + .05, 2.8, D / 2 + .08, skip='b')
        s.box(-W / 2 + .5, 2.2, D / 2, W / 2 - .5, 2.28, D / 2 + .08, skip='b')
        bx(s, 'paint', band, -W / 2, 3.0, D / 2, W / 2, 3.15, D / 2 + 1.2)
        bx(s, 'paint', '#e8e0d0', -W / 2, 3.3, D / 2, W / 2, H - .2, D / 2 + .12, skip='b')
        bx(s, 'paint', band, -W / 2 - .05, H - .15, D / 2 - .2, W / 2 + .05, H + .1, D / 2 + .2)
    if name: sign(s, name, 0, (3.3 + H - .2) / 2, D / 2 + .14, 0, min(W - 1.5, 8), min(1.0, H - 3.6), '#e8e0d0', band)
    s.solid(-W / 2, -D / 2, W / 2, D / 2, H)


def home(s, W=11, D=9, c='#d8ccb4', rf='#6a5a50', lit=None, garage=True, door='#5a3a2a', detail=True):
    """A Valley ranch house, front toward +Z."""
    r = own(s, W, D); H = 2.8
    with cheap(s):
        s.m('late_stucco', c); s.box(-W / 2, -.5, -D / 2, W / 2, H, D / 2, skip='dt')
        # hipped roof
        o, rise = .5, 1.7; hw, hd = W / 2 + o, D / 2 + o; rx = max(.5, hw - hd)
        s.m('slate', rf)
        s.face([(-hw, H - .15, hd), (hw, H - .15, hd), (rx, H + rise, 0), (-rx, H + rise, 0)], (0, 1, 1)); s.face([(-hw, H - .15, -hd), (hw, H - .15, -hd), (rx, H + rise, 0), (-rx, H + rise, 0)], (0, 1, -1))
        s.face([(hw, H - .15, hd), (hw, H - .15, -hd), (rx, H + rise, 0)], (1, 1, 0)); s.face([(-hw, H - .15, hd), (-hw, H - .15, -hd), (-rx, H + rise, 0)], (-1, 1, 0))
        s.m('paint', '#d8d0c0'); flat(s, -hw, -hd, hw, hd, H - .15, True)
        z = D / 2
        def window(x, w, h=1.3, y=.9):
            on = lit if lit is not None else r.random() < .4
            s.m('lamp' if on else 'window', r.choice(['#c89050', '#b08050', '#8090b0']) if on else '#1c2228'); wallq(s, x - w / 2, x + w / 2, y, y + h, z + .02)
            s.m('paint', '#e8e4da')
            s.box(x - w / 2 - .08, y - .08, z, x + w / 2 + .08, y, z + .1, skip='b'); s.box(x - w / 2 - .08, y + h, z, x + w / 2 + .08, y + h + .08, z + .06, skip='b')
            for xx in (x - w / 2 - .04, x, x + w / 2 + .04): s.box(xx - .04, y, z, xx + .04, y + h, z + .06, skip='b')
            if detail: s.box(x - w / 2, y + h / 2 - .02, z, x + w / 2, y + h / 2 + .02, z + .04, skip='b')
        dx = W * .12 if garage else 0
        s.m('paint', door); s.box(dx - .5, 0, z, dx + .5, 2.1, z + .04, skip='b'); bx(s, 'paint', '#e8e4da', dx - .6, 2.1, z, dx + .6, 2.2, z + .07, skip='b')
        bx(s, 'late_walk', None, dx - 1, -.2, z, dx + 1, .15, z + 1.2, skip='d')
        cb(s, 'lamp', '#ffc080', dx + .8, 1.8, z + .08, .15, .25, .15)
        window(W / 2 - 1.9, 2.2)
        if garage:
            gx = -W / 2 + 2.2; bx(s, 'paint', '#cfc8b8', gx - 1.6, 0, z, gx + 1.6, 2.2, z + .04, skip='b')
            if detail:
                for k in range(1, 5): bx(s, 'paint', '#a8a294', gx - 1.6, k * .44, z, gx + 1.6, k * .44 + .03, z + .05, skip='b')
            s.m('late_walk'); flat(s, gx - 1.7, z, gx + 1.7, z + 9, .03)
        else: window(-W / 2 + 1.9, 2.2)
        if detail and r.random() < .5: cb(s, 'brick', None, W / 2 - .8, 0, -1, .9, H + 2.4, .7)
    s.solid(-W / 2, -D / 2, W / 2, D / 2, H + 1)


def cobra(s, x, z, ry, light=True, c='#ffb060', h=8, p=2.2, rng=22):
    with s.at(x, s.h(x, z), z, ry=ry), cheap(s):
        s.m('metal', '#7a7a78'); s.cyl(0, 0, 0, .13, h, 8, .07); s.tube([(0, h - .3, 0), (0, h + .2, .6), (0, h + .3, 2.4)], .05, 5)
        s.cbox(0, h + .2, 2.6, .35, .15, .8); s.m('lamp', c); s.cbox(0, h + .14, 2.6, .28, .07, .6)
        s.effect('glow', 0, h + .05, 2.6, s=5, i=.7, night=1, c=c)
        if light: s.light(0, h - 1.0, 2.6, c, p, rng)
    s.post(x, z, .2)


def poles(s, pts, h=11):
    with cheap(s):
        tops = []
        for i, (x, z) in enumerate(pts):
            a, b = pts[max(0, i - 1)], pts[min(len(pts) - 1, i + 1)]; ry = face_to(a[0], a[1], b[0], b[1]); y = s.h(x, z)
            with s.at(x, y, z, ry=ry):
                s.m('wood', '#5a4a3a'); s.cyl(0, -.5, 0, .16, h + .5, 7, .11); s.cbox(0, h - 1, 0, 2.6, .12, .12); s.cbox(0, h - 2, 0, 1.8, .1, .1)
                if i % 3 == 1: cy(s, 'metal', '#7a7c7c', .4, h - 4, 0, .3, .9, 8)
                tops.append([s.w((o, h - e, 0)) for o, e in ((-1.2, .9), (0, .9), (1.2, .9), (.8, 1.9))])
            s.post(x, z, .2)
        s.m('matte', '#151515')
        for A_, B_ in zip(tops, tops[1:]):
            for a, b in zip(A_, B_): s.tube([a + (b - a) * t - V(0, 3.0 * t * (1 - t), 0) for t in np.linspace(0, 1, 7)], .018, 3)


def mesh_fence(s, pts, h=2.4, solid=True):
    with cheap(s):
        for (ax, az), (bx_, bz) in zip(pts, pts[1:]):
            L = math.hypot(bx_ - ax, bz - az)
            with s.at(ax, s.gy(ax, az), az, ry=face_to(ax, az, bx_, bz)):
                s.m('metal', '#8a8c8c')
                for z in np.linspace(0, L, max(2, int(L / 3) + 1)): s.cyl(0, 0, z, .035, h + .3, 5, caps=False)
                s.rod((0, h, 0), (0, h, L), .025, 4, caps=False)
                for k in range(3): s.rod((.1 * k, h + .1 + .12 * k, 0), (.1 * k, h + .1 + .12 * k, L), .008, 3, caps=False)
                s.m('metal', '#6a6c6c')
                n = int(L / .5)
                for i in range(n):  # a coarse diamond weave
                    z = i * .5
                    for k in range(int(h / .6)):
                        y = k * .6; s.quad((0, y, z), (0, y + .02, z), (0, y + .62, z + .5), (0, y + .6, z + .5)); s.quad((0, y, z), (0, y + .02, z), (0, y + .62, z + .5), (0, y + .6, z + .5), flip=True)
                if solid: s.solid(-.05, 0, .05, L, 1.2)


def board(s, name, x, z, ry, w=12, y=6):
    h = w / aspect(name)
    with s.at(x, s.h(x, z), z, ry=ry), cheap(s):
        s.m('metal', '#4a4a4a'); s.cyl(0, 0, -.4, .35, y + h / 2, 8); s.box(-w / 2 - .15, y - .15, -.3, w / 2 + .15, y + h + .15, 0)
        s.box(-w / 2, y - .6, 0, w / 2, y - .55, .8); art(s, name, 0, y + h / 2, w, h, z=.02)
    s.post(x, z, .4)


def post_sign(s, name, x, z, ry, w=1.2, y=2.0):
    h = w / aspect(name)
    with s.at(x, s.h(x, z), z, ry=ry), cheap(s):
        s.m('metal', '#888888')
        for o in ((-.3, .3) if w > 1.5 else (0,)): s.cyl(o * w, 0, -.04, .035, y + h / 2, 6)
        s.box(-w / 2, y - h / 2, -.02, w / 2, y + h / 2, 0); art(s, name, 0, y, w, h, z=.005)


# ------------------------------------------------------------------ impound
def impound():
    s = ground('impound', 260, (-30, -40, 30, 40), ('asphalt', 'gravel', 'soil', 'road'), 21, neglect=.8, sun=[32, 235])
    r = random.Random(5)
    s.paint(1, sstep(.55, .7, fbm(s.X, s.Z, .05, 3, 2)) * .7)
    # the aisle runs along Z at x=0; rows of cars either side
    hero = (5.5, -8)
    near = []
    for side in (-1, 1):
        for row in range(9):
            x = side * (6.5 + row * 5.6 + (row // 2) * 5)
            for k in range(-34, 34):
                z = k * 2.7 + r.uniform(-.15, .15)
                if abs(x - hero[0]) < 4 and abs(z - hero[1]) < 5: continue
                if side < 0 and row == 0 and 8 < z < 14: continue
                if side > 0 and row == 0 and 2 < z < 7: continue
                if r.random() < .08: continue
                ry = (E if (row + (side > 0)) % 2 else W_) + r.uniform(-.06, .06)
                if row == 0 and -30 < z < 34 and r.random() < .6: near.append((x, z, ry))
                else: lowcar(s, x, z, ry, r.choice(CARCOLS), r.randrange(4) if r.random() < .9 else 3, squash=.55 if r.random() < .04 else 1)
    s.solid(-40, -60, -4.3, 60, 1.3)
    # colliders with pockets on the east side
    s.solid(4.3, -60, 40, -13.2, 1.3); s.solid(4.3, -2.8, 40, 1.8, 1.3); s.solid(4.3, 7.2, 40, 60, 1.3); s.solid(9.5, -60, 40, 60, 1.3)
    for i, (x, z, ry) in enumerate(near): s.put(['sedan_s', 'sedan2_s', 'car2_s', 'car3_s', 'van_s'][i % 5], x, z, ry, solid=False)
    # discoveries
    lowcar(s, 7, 4.5, W_ + .2, '#7a8a3a', 1, squash=.4); s.solid(4.8, 3.4, 9.2, 5.6, .6)
    s.put('tyre', 5.2, 6.6, .4, solid=False)
    with s.at(-3.6, 0, 11, ry=E), cheap(s):
        for i in range(3): s.prop('cone', i * .8 - .8, 0, 0, solid=False)
        s.prop('barrier', 0, 0, -.6, solid=False)
    model(s, 'late_covered', -6.5, 0, 11, E)
    # office trailer and gate at the south end
    with s.at(0, 0, 44), cheap(s):
        bx(s, 'siding', '#c8c0a8', -14, .4, -3, -4, 3.4, 3); bx(s, 'metal', '#555555', -14, 0, -2.8, -4, .4, 2.8)
        with s.at(0, 0, -3, ry=PI):
            s.m('window', '#1c2228'); wallq(s, 6, 8.5, 1.5, 2.6, .02); wallq(s, 11, 13, 1.5, 2.6, .02); bx(s, 'paint', '#5a6a7a', 9.3, .4, 0, 10.3, 2.5, .05)
            art(s, 'tow', 9.8, 3.0, 1.6, .8, z=.06); bx(s, 'wood', '#6a5a48', 9, 0, 0, 10.6, .4, 1)
    s.solid(-14, 41, -4, 47)
    post_sign(s, 'tow', 3.2, 36, PI, 2.4, 2.2)
    mesh_fence(s, [(-110, 40), (-14, 40)]); mesh_fence(s, [(4.3, 40), (110, 40)]); mesh_fence(s, [(-110, -100), (110, -100)])
    with s.at(0, 0, -118): shed(s, 160, 20, 11, '#d8d4c8', doors=8)
    with s.at(-125, 0, 0, ry=E): shed(s, 120, 20, 9, '#b8b0a0', 'late_block', 5)
    with s.at(125, 0, -20, ry=W_): shed(s, 100, 20, 12, '#c8b8a0', doors=4)
    for z in (-70, -30, 10): 
        for x in (-30, 32): cobra(s, x, z, E if x < 0 else W_, False, h=11)
    poles(s, [(-120 + i * 40, -104) for i in range(7)], 13)
    palms(s, [(-100 + i * 23 + r.uniform(-5, 5), -106) for i in range(10)] + [(112, -80 + i * 30) for i in range(6)], (14, 22), 4)
    # a forklift far down the aisle
    with s.at(-1.5, 0, -70), cheap(s):
        cb(s, 'paint', '#d8a020', 0, .3, 0, 1.2, 1.0, 2); cb(s, 'metal', '#222222', 0, 0, 1.1, 1, 3, .1); cb(s, 'metal', '#222222', 0, 2.2, 0, 1.1, .06, 1.2)
    for i in range(10): s.decal(r.choice(['oil', 'crack', 'crack2', 'repair']), r.uniform(-3, 3), .0, r.uniform(-30, 35), 2.5, 2.5, .8, True)
    model(s, 'late_trashcan', -3.8, 0, 38); model(s, 'late_trashbag', -3.6, 0, 37)
    A(s, 'start', .6, 26, ry=N); A(s, 'cop', -.6, 24.5, ry=N); A(s, 'walk1', 0, 8, ry=N); A(s, 'walk2', 1, -6, ry=E)
    A(s, 'car', hero[0] + 1.2, hero[1], ry=W_ - .25)
    A(s, 'carside', 6.2, hero[1] + 2.0, 6.6, hero[1]); A(s, 'copside', 4.6, hero[1] + 2.3, 6.6, hero[1]); A(s, 'copdoor', 6.9, hero[1] - 1.9, 6.6, hero[1])
    A(s, 'find1', 4.0, 4.5, ry=E); A(s, 'find2', -3.0, 11, ry=W_)
    cam(s, 'high', (-14, 11, 14), (4, 0, -8), 50)
    cam(s, 'aisle', (1.5, 1.6, -2), (0, 1.3, 20), 40)
    return s


# ------------------------------------------------------------------ boulevard
def boulevard():
    """Drive north (-Z) from z=330. Boulevard to z=-60, then a side street to the crash at z=-250."""
    s = ground('boulevard', 760, (-14, -300, 14, 350), ('grass', 'asphalt', 'late_walk', 'soil'), 22, 129, roadw=14, neglect=.6, sun=[38, 150], hills=40)
    r = random.Random(8)
    s.paint(1, 1 - sstep(7, 9, np.abs(s.X)))
    s.m('asphalt'); flat(s, -7, -380, 7, 380, .02)
    for z in (150, -60):
        s.m('asphalt'); flat(s, -200, z - 7, 200, z + 7, .025)
    segs = [(157, 380), (-53, 143), (-380, -67)]
    for a, b in segs:
        for sg in (-1, 1):
            kerb(s, min(sg * 7, sg * 10), a, max(sg * 7, sg * 10), b)
            s.solid(min(sg * 7.6, sg * 9), a, max(sg * 7.6, sg * 9), b, 1)
        if b > -60:
            for o in (-.15, .15): stripe(s, o - .06, a, o + .06, b, '#d8a820')
            for o in (-3.6, 3.6): stripe(s, o - .06, a, o + .06, b, dash=3, gap=6)
    s.paths['road'] = [[0, 340 - i * 10] for i in range(62)]
    names = ['LIQUOR', 'DONUTS 24 HRS', 'VIDEO PALACE', 'LAUNDROMAT', 'CHECKS CASHED', 'TACOS EL REY', 'PAWN & LOAN', 'NAILS', 'SMOG CHECK', 'THRIFT']
    bands = ['#a83a2a', '#2a5a8a', '#c88a20', '#3a7a5a', '#7a3a6a']
    # boulevard: shops and apartments
    for sg in (-1, 1):
        z = 370; i = 0
        while z > -50:
            w = r.uniform(12, 20); zc = z - w / 2
            if abs(zc - 150) < 12 + w / 2 or zc - w / 2 < -52: z -= 8; continue
            with s.at(sg * 20, 0, zc, ry=-sg * PI / 2):
                k = r.random()
                if k < .55: shop(s, w - 1, 12, r.uniform(4.6, 5.5), names[(i + (sg > 0) * 3) % 10], r.choice(LA.STUCCO), r.choice(bands))
                elif k < .8: LA.apartments(s, w - 2, 12, r.choice([2, 3]))
                else:
                    with s.at(0, 0, -2): home(s, min(w - 2, 13), 9, r.choice(LA.STUCCO), detail=False, lit=False)
            s.m('late_walk', '#a8a498'); flat(s, min(sg * 10, sg * 14), zc - w / 2, max(sg * 10, sg * 14), zc + w / 2, .03)
            z -= w; i += 1
        palms(s, [(sg * 8.6, z) for z in range(-40, 370, 22) if abs(z - 150) > 12], (13, 19), 10 + sg)
        for z in range(-30, 370, 60): cobra(s, sg * 7.5, z + sg * 15, -sg * PI / 2, False)
    board(s, 'billboard', 16, 175, -.5); board(s, 'billboard2', -16, -35, .5)
    # traffic lights
    for z in (150, -60):
        for sg in (-1, 1):
            with s.at(sg * 7.6, 0, z + sg * 8, ry=-sg * PI / 2), cheap(s):
                s.m('metal', '#6a6c6c'); s.cyl(0, 0, 0, .15, 6.5, 8); s.rod((0, 6.2, 0), (0, 6.2, 6), .08, 6)
                for o in (3, 5.5): cb(s, 'paint', '#2a2a2a', 0, 5.2, o, .35, 1.0, .35); cb(s, 'glow', '#20c060', 0, 5.3, o, .37, .2, .2)
    # side street: sheds, walls, trees, a few houses
    for sg in (-1, 1):
        z = -75
        while z > -370:
            w = r.uniform(16, 26); zc = z - w / 2
            with s.at(sg * 24, 0, zc, ry=-sg * PI / 2):
                if r.random() < .65: shed(s, w - 3, 16, r.uniform(5, 8), r.choice(['#c8c0b0', '#b0a898', '#a8b0b0', '#c8b098']), r.choice(['late_stucco', 'late_block']), 2, r.choice([None, 'VALLEY AUTO BODY', 'ACME UPHOLSTERY', None, 'MACHINE WORKS']))
                else: home(s, 12, 9, r.choice(LA.STUCCO), detail=False, lit=False)
            if r.random() < .7: s.tree(r.choice(['ficus', 'eucalyptus', 'sycamore']), sg * 12.5, zc + r.uniform(-5, 5), r.uniform(.9, 1.3), solid=False)
            z -= w
        for z in range(-360, -80, 14):
            if r.random() < .5 and not (sg > 0 and -270 < z < -225): s.tree('bush', sg * 11, z, r.uniform(.8, 1.4))
    poles(s, [(9.5, z) for z in range(-70, -380, -40)])
    for z in (-120, -200, -280): cobra(s, -7.5, z, E, False)
    # parked truck and cars on the side street
    with s.at(-5.6, 0, -215), cheap(s):
        cb(s, 'carpaint', '#3a5a8a', 0, .5, 2.6, 2.2, 1.9, 1.8); cb(s, 'window', '#1c2228', 0, 1.6, 3.0, 2.22, .6, 1.02); cb(s, 'paint', '#d8d4c8', 0, .8, -.6, 2.4, 2.6, 4.4)
        for z in (-2, 2.6): cb(s, 'rubber', '#141414', 0, 0, z, 2.3, .9, .9)
    for i, z in enumerate((-110, -150, -300, -320)): lowcar(s, -5.8, z, 0, CARCOLS[i * 3], i)
    for i, z in enumerate((-130, -175)): lowcar(s, 5.8, z, PI, CARCOLS[i * 4 + 2], i + 1)
    post_sign(s, 'radford', 8, -68, 0, 1.4, 2.8)
    for i in range(40): s.decal(r.choice(['crack', 'crack2', 'repair', 'oil']), r.uniform(-6, 6), .02, r.uniform(-300, -70), 3, 3, .9, True)
    far_blocks(s, 60, 120, 330, 16, 3); skyline(s, 250, -600)
    palms(s, [(r.choice([-1, 1]) * r.uniform(40, 90), r.uniform(-380, 380)) for _ in range(40)], (14, 22), 7)
    A(s, 'start', 2, 330, ry=N); A(s, 'turn', 2, -70, ry=N); A(s, 'bin', 5.6, -252, ry=PI + .5); A(s, 'crash', 4.6, -248.6, ry=PI - .45)
    A(s, 'out', 2.4, -247.5, ry=.3); A(s, 'look', 2.0, -244, ry=0)
    s.extra['drive'] = dict(z0=330, turn=-60, end=-200, half=5.2)
    cam(s, 'crash', (-3.5, 1.5, -228), (4.5, .9, -249), 38)
    return s


# ------------------------------------------------------------------ radford
def hero_house(s):
    W, D, H, c = 12, 9, 3.0, '#d8d0bc'
    wx, dx = -2.2, 1.6
    ops = [dict(x=W / 2 + wx, y=.9, w=3.0, h=1.5), dict(x=W / 2 + dx, y=.3, w=1.05, h=2.1), dict(x=W / 2 + 4.3, y=1.1, w=1.4, h=1.2)]
    with s.at(-W / 2, 0, 0):
        s.m('late_stucco', c); wall(s, W, H, ops, .2, y0=-.3)
        o = ops[2]; s.m('lamp', '#b08050'); fill(s, o, -.1)
        for o in ops:
            x, y, w, h = o['x'], o['y'], o['w'], o['h']; s.m('paint', '#f0ece0')
            s.box(x - w / 2 - .1, y + h, 0, x + w / 2 + .1, y + h + .1, .05, skip='b'); s.box(x - w / 2 - .1, y, 0, x - w / 2, y + h, .05, skip='b'); s.box(x + w / 2, y, 0, x + w / 2 + .1, y + h, .05, skip='b')
            if y > .5: s.box(x - w / 2 - .14, y - .08, -.05, x + w / 2 + .14, y, .12, skip='b')
        o = ops[0]; s.m('clear'); fill(s, o, -.1)
        s.m('paint', '#f0ece0')
        for k in (-.75, .75): s.box(o['x'] + k - .025, o['y'], -.12, o['x'] + k + .025, o['y'] + o['h'], -.08)
    with cheap(s):
        s.m('late_stucco', c); s.box(-W / 2, -.3, -D, W / 2, H, -.2, skip='dft')
        # the lit room behind the glass
        x0, x1, z0 = -4.6, 2.6, -4.0
        s.m('dimglow', '#6a5a44'); wallq(s, x0, x1, .3, H, z0)
        s.m('dimglow', '#4a3e30'); s.face([(x0, .3, z0), (x0, .3, -.2), (x0, H, -.2), (x0, H, z0)], (1, 0, 0)); s.face([(x1, .3, z0), (x1, .3, -.2), (x1, H, -.2), (x1, H, z0)], (-1, 0, 0))
        s.m('dimglow', '#3a3026'); flat(s, x0, z0, x1, -.2, .3); s.m('dimglow', '#5a4c3c'); flat(s, x0, z0, x1, -.2, H - .02, True)
        s.m('dimglow', '#3a3028'); s.face([(x0, .3, -.2), (x1, .3, -.2), (x1, .9, -.2), (x0, .9, -.2)], (0, 0, -1))
        art(s, 'sunset', wx - .3, 1.8, 1.2, z=z0 + .02)
        drape(s, wx - 1.9, wx - 1.1, .3, 2.7, 'linen', '#d8ccb0', -.35, .14, .04, True); drape(s, wx + 1.1, wx + 1.9, .3, 2.7, 'linen', '#d8ccb0', -.35, .14, .04, True)
        s.m('dimglow', '#c8a070'); s.lathe([(.25, 1.5), (.15, 1.8)], 12, wx + .9, 0, -2.5)
        # door leaf swung inward
        with s.at(dx - .52, .3, -.2, ry=1.3): bx(s, 'paint', '#6a4a30', 0, 0, -.04, 1.0, 2.1, 0)
        # porch
        bx(s, 'late_walk', None, dx - 1.6, -.2, 0, dx + 1.6, .3, 1.8, skip='d'); bx(s, 'late_walk', None, dx - 1, -.2, 1.8, dx + 1, .15, 2.2, skip='d')
        for sg in (-1, 1):
            cb(s, 'paint', '#f0ece0', dx + sg * 1.45, .3, 1.65, .14, 2.4, .14)
            s.m('metal', '#1a1a1a'); s.rod((dx + sg * 1.45, 1.2, .1), (dx + sg * 1.45, 1.2, 1.6), .02, 4)
            for k in range(7): s.rod((dx + sg * 1.45, .3, .2 + k * .22), (dx + sg * 1.45, 1.2, .2 + k * .22), .01, 3, caps=False)
        s.m('slate', '#5a5048'); s.face([(dx - 1.9, 2.7, 2.1), (dx + 1.9, 2.7, 2.1), (dx, 3.5, 2.1)], (0, 0, 1))
        for sg in (-1, 1): s.face([(dx + sg * 1.9, 2.7, 2.1), (dx + sg * 1.9, 2.7, 0), (dx, 3.5, 0), (dx, 3.5, 2.1)], (sg, 1, 0))
        s.m('paint', '#d8d0c0'); flat(s, dx - 1.9, 0, dx + 1.9, 2.1, 2.7, True)
        cb(s, 'lamp', '#ffc080', dx + .85, 1.9, .1, .16, .28, .16)
        # roof
        o, rise = .6, 1.9; hw = W / 2 + o
        s.m('slate', '#5a5048')
        s.face([(-hw, H - .15, o), (hw, H - .15, o), (hw, H + rise, -D / 2), (-hw, H + rise, -D / 2)], (0, 1, 1)); s.face([(-hw, H - .15, -D - o), (hw, H - .15, -D - o), (hw, H + rise, -D / 2), (-hw, H + rise, -D / 2)], (0, 1, -1))
        s.m('late_stucco', c)
        for sg in (-1, 1): s.face([(sg * W / 2, H, 0), (sg * W / 2, H, -D), (sg * W / 2, H + rise, -D / 2)], (sg, 0, 0))
        s.m('paint', '#d8d0c0'); flat(s, -hw, -D - o, hw, o, H - .15, True)
        cb(s, 'brick', None, -W / 2 - .3, 0, -4, .8, H + 2.6, 1.2)
        s.m('late_walk'); flat(s, dx - .6, 2.2, dx + .6, 9, .03)
    s.light(dx + .85, 2.0, .6, '#ffb870', 1.0, 9); s.light(wx, 2.2, -2.2, '#ffc890', 1.2, 7); s.light(wx, 1.6, 1.0, '#ffb870', .5, 6)
    s.floor(dx - 1.6, 0, dx + 1.6, 1.8, .3); s.floor(dx - 1, 1.8, dx + 1, 2.2, .15)
    s.solid(-W / 2, -D, W / 2, 0, 4)
    s.meta.setdefault('nograss', []).append([dx - .6, 0, dx + .6, 9])


def radford():
    s = ground('radford', 300, (-40, -16, 40, 16), ('grass', 'asphalt', 'late_walk', 'soil'), 23, 129, grass=.6, neglect=.3, hills=30)
    r = random.Random(11)
    s.paint(1, 1 - sstep(5, 6.5, np.abs(s.Z)))
    s.m('asphalt'); flat(s, -150, -5.5, 150, 5.5, .02); s.meta['nograss'] = [[-150, -5.5, 150, 5.5]]
    for sg in (-1, 1): kerb(s, -150, min(sg * 7, sg * 8.6), 150, max(sg * 7, sg * 8.6)); kerb(s, -150, min(sg * 5.5, sg * 5.7), 150, max(sg * 5.5, sg * 5.7))
    s.paths['road'] = [[-140 + i * 10, 0] for i in range(29)]
    with s.at(0, 0, -16): hero_house(s)
    for i, x in enumerate(range(-120, 130, 20)):
        for sg in (-1, 1):
            if sg < 0 and x == 0: continue
            near = abs(x) <= 40
            with s.at(x + r.uniform(-1, 1), 0, sg * 21, ry=0 if sg < 0 else PI):
                if near or r.random() < .5: home(s, r.uniform(11, 13), 9, r.choice(LA.STUCCO), r.choice(['#5a5048', '#6a5a50', '#4a4a50']), lit=(True if (x == 20 and sg > 0) else None), detail=near)
                else: LA.bungalow(s, 11, 9, style=r.choice(['ranch', 'spanish', 'craftsman']))
            if r.random() < .7: s.tree(r.choice(['ficus', 'sycamore', 'jacaranda']), x + 8 + r.uniform(-2, 2), sg * 12, r.uniform(.8, 1.2))
            if near:
                for k in range(4): s.tree(r.choice(['bush', 'oleander', 'birdofparadise']), x - 5 + k * 3 + r.uniform(-.5, .5), sg * 15.6, r.uniform(.6, .9))
    s.tree('sycamore', -7.5, -11, 1.1); s.tree('ficus', 9, -12, 1.0)
    for x in (-5, -3.6, 4.2, 5.4): s.tree('bush', x, -15.3, .7)
    for x in (-4.4, 4.8): s.tree('flowers', x, -14.8, 1)
    model(s, 'late_gnome', -4.5, 0, -11.5, .5, 1.2)
    with s.at(3.6, 0, -6.4), cheap(s):  # mailbox
        cb(s, 'wood', '#5a4a3a', 0, 0, 0, .1, 1.0, .1); cb(s, 'metal', '#2a2a2a', 0, 1.0, 0, .2, .22, .5); cb(s, 'paint', '#c02020', .11, 1.1, 0, .01, .2, .04)
    model(s, 'late_hydrant', -12, 0, -6.3); model(s, 'late_trashcan', 24, 0, -9.2); model(s, 'late_trashbag', 24.8, 0, -9.3)
    post_sign(s, 'radford', -30, -6.3, .3, 1.5, 2.8)
    cobra(s, -9, -6.2, 0, True, '#ffd8a8', 8, 2.6, 26); cobra(s, 14, 6.2, PI, True, '#ffc890', 8, 2.4, 26)
    for x in (-60, -100, 60, 100): cobra(s, x, -6.2 if x % 80 else 6.2, 0 if x % 80 else PI, abs(x) < 70)
    s.light(2, 5, 0, '#a8b8e0', .8, 20)  # moonlight fill over the action
    s.light(21, 2.2, 15.5, '#ffb870', 1.0, 10)
    poles(s, [(x, 9.2) for x in range(-140, 150, 40)])
    for i, x in enumerate((-34, -22, 30, 44, 58, -55)):
        sg = 1 if i % 2 else -1
        if abs(x) < 40: s.put(['sedan_s', 'sedan2_s', 'car2_s'][i % 3], x, sg * 4.3, E if sg > 0 else W_)
        else: lowcar(s, x, sg * 4.3, E, CARCOLS[i], i)
    palms(s, [(r.uniform(-140, 140), r.choice([-1, 1]) * r.uniform(35, 60)) for _ in range(24)], (13, 20), 3)
    # the Corvette sits at the north kerb, nose west; the Torino behind it to the east
    A(s, 'vette', -2.5, -4.3, ry=W_); A(s, 'car', 9, -4.3, ry=W_); A(s, 'arrive', 70, -2.5, ry=W_)
    A(s, 'start', 8, -6.4, ry=W_); A(s, 'walter0', 6.6, -6.6, ry=W_); A(s, 'curb', 1.5, -7.8, ry=N); A(s, 'curb2', 2.6, -7.6, ry=N)
    A(s, 'door', 1.6, -14.8, ry=N, y=.3); A(s, 'door2', 2.6, -13.4, 1.6, -16); A(s, 'pilar', 1.6, -16.6, ry=0, y=.3)
    A(s, 'window', -2.2, -17.0, ry=0, y=.3); A(s, 'gnome', -4.0, -10.2, -4.5, -11.5); A(s, 'donny', 9.5, -2.6, ry=N)
    A(s, 'lawn', 1.0, -10.5, -2.5, -4.3); A(s, 'watch', 3.5, -8.0, -2.5, -4.3)
    A(s, 'owner', 20, 15.5, ry=N); A(s, 'owner2', 3, 1.5, -2.5, -4.3)
    cam(s, 'side', (-2.5, 1.3, 6.5), (-2.5, 1.3, -8), 40)
    cam(s, 'house', (1.0, 1.5, -5.5), (0, 1.6, -16), 50)
    cam(s, 'window', (-2.0, 1.7, -11.5), (-2.2, 1.75, -17), 32)
    cam(s, 'street', (-16, 1.4, -1), (10, 1.0, -3.5), 40)
    cam(s, 'wide', (14, 5, 10), (0, 1, -8), 50)
    return s


# ------------------------------------------------------------------ beach
def tiki(s, x, z, light=False, h=1.9):
    y = s.h(x, z)
    with cheap(s):
        s.m('late_bamboo', '#8a6a40'); s.cyl(x, y - .3, z, .03, h + .3, 6); s.cyl(x, y + h - .1, z, .05, .25, 8, .08)
    s.effect('torch', x, y + h + .15, z)
    if light: s.light(x, y + h + .5, z, '#ff9040', 1.0, 10, 'fire')


def canopy(s, x, z, ry, w=5, d=4, c='#8a3a2a'):
    with s.at(x, s.h(x, z), z, ry=ry), cheap(s):
        for sx in (-1, 1):
            for sz in (-1, 1): s.m('wood', '#6a5038'); s.cyl(sx * w / 2, -.3, sz * d / 2, .06, 3.0, 6); s.post(sx * w / 2, sz * d / 2, .1)
        G = [[(-w / 2 + w * i / 8, 2.7 - .35 * math.sin(PI * i / 8) * math.sin(PI * j / 6), -d / 2 + d * j / 6) for i in range(9)] for j in range(7)]
        s.m('cloth', c); s.sheet(G, (0, 1, 0), both=True)
        for i in range(10): s.m('cloth', c); xx = -w / 2 + w * i / 10; s.face([(xx, 2.7, d / 2), (xx + w / 10, 2.7, d / 2), (xx + w / 20, 2.4, d / 2)], (0, 0, 1)); s.face([(xx, 2.7, d / 2), (xx + w / 10, 2.7, d / 2), (xx + w / 20, 2.4, d / 2)], (0, 0, -1))
        s.m('rug'); s.quad((-w / 2 + .5, .04, d / 2 - .4), (w / 2 - .5, .04, d / 2 - .4), (w / 2 - .5, .04, -d / 2 + .4), (-w / 2 + .5, .04, -d / 2 + .4), [(0, 0), (1, 0), (1, 1), (0, 1)])
        for i in range(5):
            with s.at(-w / 2 + 1 + i * .75, .04, -d / 2 + .8, ry=i): s.m('velvet', ['#a0602a', '#6a2a4a', '#2a5a5a'][i % 3]); soft(s, 0, 0, 0, .6, .25, .6, .1, 1)
        for i in range(6): s.m('glow', ['#c06020', '#c09030', '#c03030'][i % 3]); s.ball(-w / 2 + .4 + i * (w - .8) / 5, 2.3, d / 2, .1, 8)


def beach():
    s = land('beach', 320, (-32, -14, 32, 26), ('sand', 'late_rock', 'late_dry', 'gravel'), 24, 129, 'summer', seaDir=[0, -1], hills=60, grass=0, neglect=.2)
    r = random.Random(4)
    def shape(x, z):
        base = np.clip((z + 22) * .06, -6, 1.2)
        edge = 34 + 6 * np.sin(x * .05) + (fbm(x, z, .05, 3, 1) - .5) * 10 - np.maximum(0, np.abs(x) - 50) * .5
        return base + sstep(edge, edge + 14, z) * (26 + 8 * fbm(x, z, .03, 3, 2)) + (fbm(x, z, .2, 2, 3) - .5) * .25
    s.shape(shape); s.flatten(0, 6, 0, 1.0, 10, rect=(30, 14))
    s.paint(1, sstep(3, 8, s.Hm)); s.paint(2, sstep(24, 28, s.Hm))
    s.water.append(dict(r=[-900, -900, 900, -10], y=0, sea=1, wave=.5, c='#1a3040', flow=[0, 1]))
    y0 = 1.0
    # bonfire
    fx, fz = -6, 8
    with s.at(fx, y0, fz), cheap(s):
        for i in range(12): a = i * PI / 6; rock(s, 1.5 * math.cos(a), .05, 1.5 * math.sin(a), .3, .7, i, n=6)
        s.m('bark', '#3a2a20')
        for i in range(8): a = i * PI / 4; s.rod((1.0 * math.cos(a), 0, 1.0 * math.sin(a)), (.1 * math.cos(a + 1), 1.7, .1 * math.sin(a + 1)), .1, 6, .06)
        cy(s, 'glow', '#c04010', 0, 0, 0, .9, .08, 10)
    s.post(fx, fz, 1.8, 1.2)
    s.effect('bonfire', fx, y0 + .2, fz, s=2.6); s.effect('glow', fx, y0 + 1.5, fz, s=9, i=.35, c='#ff8030')
    s.light(fx, y0 + 2.5, fz, '#ff8030', 4.0, 30, 'fire'); s.light(fx + 3, y0 + 3, fz - 3, '#ff9040', 1.5, 18, 'fire')
    for i, (x, z) in enumerate([(-16, 0), (-12, -4), (-2, -3), (6, -2), (12, 2), (16, 10), (10, 16), (0, 18), (-12, 17), (-18, 10), (4, 6), (20, -3), (24, 6)]): tiki(s, x, z, i % 3 == 0)
    canopy(s, -16, 14, .6); canopy(s, 4, 19, -.2, 6, 4, '#a07a3a'); canopy(s, 15, 15, -.7, 4, 4, '#5a2a4a')
    # bar
    with s.at(11, y0, 8, ry=-1.9), fine(s):
        bx(s, 'late_bamboo', None, -1.5, 0, -.3, 1.5, 1.05, .3); bx(s, 'wood', '#6a4a30', -1.6, 1.05, -.4, 1.6, 1.1, .4)
        for sx in (-1.5, 1.5): cy(s, 'late_bamboo', None, sx, 0, -.3, .05, 2.5, 6)
        s.m('thatch'); s.extrude_x([(-1, 2.3), (1, 2.3), (0, 3.0)], -1.9, 1.9)
        bottles_(s, -1.3, 1.3, 1.1, -.15, .2); s.solid(-1.5, -.3, 1.5, .3, 1.1)
        s.light(0, 2.1, .3, '#ffa050', .8, 8)
    for i, (x, z, a) in enumerate([(-10, 4, .5), (-1.5, 12, 2.2), (-10.5, 11, 1.2)]):
        with s.at(x, y0 + .2, z, ry=a), cheap(s): s.m('bark', '#7a6a58'); s.rod((-1.2, 0, 0), (1.2, 0, 0), .22, 8)
    # rocks and the house on the bluff
    for i in range(26):
        x = r.uniform(-90, 90); z = r.uniform(28, 40) if abs(x) < 45 else r.uniform(-20, 30)
        if abs(x) < 45 and abs(x - 22) < 6: continue
        rock(s, x, s.h(x, z), z, r.uniform(1.5, 5), .8, i, n=9)
    for i in range(8): rock(s, -60 - i * 6 + r.uniform(-3, 3), 0, -30 - i * 5, r.uniform(3, 7), .9, 50 + i)
    hx, hz = 30, 62; hy = s.h(hx, hz)
    with s.at(hx, hy - 1, hz, ry=PI + .3), cheap(s):
        cb(s, 'late_concrete', '#a8a094', 0, -6, 0, 26, 10, 12); cb(s, 'late_concrete', '#b8b0a4', 4, 4, -2, 16, 4, 10); cb(s, 'late_concrete', '#a8a094', 0, 4, 1, 28, .5, 15)
        s.m('lamp', '#c89050'); wallq(s, -12, 12, 1, 3.8, 6.02); wallq(s, -3, 11, 4.8, 7.6, 3.02)
        s.m('metal', '#222222')
        for i in range(13): s.box(-12 + i * 2 - .06, 1, 6, -12 + i * 2 + .06, 3.8, 6.1)
    with cheap(s):  # stair down the bluff
        for i in range(30):
            t = i / 29; x, z = 22 + t * 6, 27 + t * 22; cb(s, 'planks', '#6a5a48', x, s.h(x, z) - .5, z, 1.6, .7, .9)
    palms(s, [(10, 58), (48, 60), (55, 70), (-20, 60), (-40, 64)], (12, 18), 9)
    for i in range(30): s.tree('scrub', r.uniform(-100, 100), r.uniform(50, 90), r.uniform(1, 2), solid=False)
    A(s, 'toss', 2, 4, ry=0); A(s, 'start', 22, 2, ry=W_); A(s, 'g1', 14, 0, 16, 2); A(s, 'g2', 9.6, 7.6, 8, 7)
    A(s, 'fire', -3.2, 6.5, fx, fz); A(s, 'host', -1, 9, 6, 6); A(s, 'hostfrom', -9, 13, -1, 9); A(s, 'meet', .6, 8.4, -1, 9)
    for i, (x, z) in enumerate([(-9.5, 6), (-8.5, 11.5), (-3, 11), (-4, 4.6), (-13, 8), (6, 13), (7.5, 12), (-14, 3), (0, 14.5), (13, 12)]): A(s, f'x{i}', x, z, fx if i < 5 or i == 7 else 4, fz if i < 5 or i == 7 else 12)
    cam(s, 'wide', (26, 3.2, -8), (-4, 2.5, 9), 50)
    cam(s, 'toss', (2.3, 1.25, 4.4), (2, 6, 4), 70)
    cam(s, 'host', (5, 2.4, 5.5), (-3, 2.3, 10), 40)
    return s


# ------------------------------------------------------------------ roadside
def roadside():
    s = ground('roadside', 500, (-40, -16, 40, 14), ('asphalt', 'late_dry', 'soil', 'late_walk'), 25, 65, neglect=.6, hills=50)
    r = random.Random(6)
    s.paint(1, sstep(11, 14, np.abs(s.Z))); s.paint(2, sstep(.5, .65, fbm(s.X, s.Z, .05, 3, 4)) * sstep(12, 16, np.abs(s.Z)))
    s.m('asphalt'); flat(s, -250, -10, 250, 10, .02)
    for o in (-.15, .15): stripe(s, -250, o - .06, 250, o + .06, '#d8a820')
    for o in (-3.8, 3.8): stripe(s, -250, o - .06, 250, o + .06, dash=3, gap=7)
    for o in (-7.6, 7.6): stripe(s, -250, o - .07, 250, o + .07)
    s.m('gravel'); flat(s, -250, 10, 250, 13, .03); flat(s, -250, -13, 250, -10, .03)
    s.paths['road'] = [[-240 + i * 10, 0] for i in range(49)]
    for i, x in enumerate(range(-220, 240, 40)):
        sg = 1 if i % 2 else -1; cobra(s, x + 10, sg * 11, PI if sg > 0 else 0, abs(x) < 80, '#ffa040', 9, 3.0, 30)
    s.light(0, 7, 9, '#ffb060', 1.6, 22)
    post_sign(s, 'malibu', 12, 11.5, -PI / 2 + .5, 2.6, 2.4)
    with s.at(-14, 0, 12.5, ry=PI), cheap(s):  # bus stop
        for sx in (-1.5, 1.5): cb(s, 'metal', '#555555', sx, 0, -.6, .08, 2.5, .08)
        cb(s, 'metal', '#555555', 0, 2.5, 0, 3.4, .08, 1.6); s.m('clear'); wallq(s, -1.5, 1.5, .3, 2.4, -.6)
        cb(s, 'wood', '#6a5a48', 0, .42, -.3, 2.6, .06, .4); cb(s, 'lamp', '#c8d0e0', 1.6, .4, 0, .1, 1.8, 1.2)
        with s.at(1.66, 0, 0, ry=E): art(s, 'poster_flex', 0, 1.3, 1.0)
        s.solid(-1.6, -.7, 1.7, .2, 1.2)
    with s.at(-6, 0, 12), cheap(s): cy(s, 'metal', '#3a4a3a', 0, 0, 0, .3, .9, 10)
    model(s, 'late_trashbag', -5.2, 0, 12.3); model(s, 'late_utilbox', 24, 0, 12.5, PI)
    LA.guardrail(s, [(x, 13.5) for x in range(30, 120, 6)])
    names = ['MOTEL SURF', 'BAIT & TACKLE', 'LIQUOR', 'GAS · FOOD', 'SEA BREEZE INN']
    for i, x in enumerate(range(-200, 220, 45)):
        with s.at(x + r.uniform(-8, 8), 0, -32 - r.uniform(0, 10)):
            if i % 3 == 2: LA.apartments(s, 18, 12, 2)
            else: shop(s, r.uniform(14, 22), 12, 5, names[i % 5], r.choice(LA.STUCCO), r.choice(['#a83a2a', '#2a5a8a', '#3a7a5a']), lit=r.random() < .7)
        if abs(x) < 100: s.light(x, 3, -22, '#ffc890', 1.0, 16)
    with s.at(-40, 0, -18), cheap(s):
        cy(s, 'metal', '#555555', 0, 0, 0, .2, 8, 8); cb(s, 'paint', '#1a2a4a', 0, 8, 0, 5, 2, .4)
    sign(s, 'VACANCY', -40, 9, -17.75, 0, 4.6, 1.6, '#1a2a4a', '#ff5040'); s.effect('glow', -40, 9, -17.5, s=8, i=.4, c='#ff4030', night=1)
    board(s, 'billboard2', 45, -20, -.3, 14, 7)
    poles(s, [(x, 15) for x in range(-240, 250, 40)], 12)
    palms(s, [(r.uniform(-220, 220), r.choice([-1, 1]) * r.uniform(18, 45)) for _ in range(36)], (12, 20), 5)
    for i in range(50): s.tree(r.choice(['scrub', 'bush', 'oleander']), r.uniform(-150, 150), r.uniform(16, 40), r.uniform(.8, 1.6), solid=False)
    for i in range(20): s.tree('eucalyptus', r.uniform(-200, 200), r.uniform(40, 80), r.uniform(1, 1.5), solid=False)
    far_blocks(s, 40, 150, 300, 14, 8, (PI, 2 * PI)); skyline(s, 500, -300, 12, 3, True)
    for i in range(60):  # far lights strung along the coast
        s.effect('glow', r.uniform(-600, 600), r.uniform(2, 30), r.uniform(-500, -250), s=r.uniform(4, 9), i=.5, c=r.choice(['#ffa040', '#ffd090', '#c0d0ff']), night=1)
    A(s, 'taxi', 0, 8.6, ry=E); A(s, 'start', -.5, 11, ry=E); A(s, 'drop', .5, 10.8, ry=2.6); A(s, 'cabbie', 1.2, 10.2, .5, 10.8)
    A(s, 'sign', 10.2, 10.8, 12, 11.5); A(s, 'stop', -13.5, 10.8, ry=0); A(s, 'onward', 22, 11.2, ry=E)
    cam(s, 'road', (-8, 1.2, 12.5), (20, 1.0, 6), 45)
    cam(s, 'low', (6, .5, 9.8), (-20, .8, 5.5), 40)
    return s


# ------------------------------------------------------------------ cliff
def tuft(m, x, y, z, h=.6, c='#b8a070', n=7, r=None):
    r = r or m.rng; vs, ts = [], []
    for i in range(n):
        a = r.uniform(0, 6.28); d = r.uniform(.05, .25) * h; L = h * r.uniform(.6, 1.2); w = .025 * h + .01
        bx_, bz = x + math.cos(a) * d, z + math.sin(a) * d; px, pz = -math.sin(a) * w, math.cos(a) * w
        o = len(vs); vs += [(bx_ - px, y - .05, bz - pz), (bx_ + px, y - .05, bz + pz), (bx_ + math.cos(a) * L * .4 + .1 * L, y + L, bz + math.sin(a) * L * .4)]
        ts += [[o, o + 1, o + 2], [o, o + 2, o + 1]]
    m.m('matte', c); m.add(vs, ts, np.tile([0, 1., 0], (len(vs), 1)))


def cliff():
    TOP = 28
    s = land('cliff', 360, (-16, -22, 16, 40), ('late_dry', 'path', 'late_rock', 'grass'), 26, 193, 'summer', seaDir=[0, -1], hills=80, grass=.5, grassH=1.3, gtint=[1.15, 1.0, .8], sun=[42, 130], neglect=.2)
    r = random.Random(12)
    def edge(x, z):
        # signed distance inland from the brink: a tongue of land reaching north
        nz = (fbm(x, z, .06, 3, 5) - .5) * 8
        half = 7 + np.maximum(0, z + 10) * .55 + np.maximum(0, z - 30) * 3
        return np.minimum(half - np.abs(x - 2 * np.sin(z * .08)), z + 26) + nz * sstep(-24, 0, z) * .8 + nz * .3
    def shape(x, z):
        e = edge(x, z); top = TOP + np.maximum(0, z) * .08 + (fbm(x, z, .08, 3, 7) - .5) * 1.2
        return -6 + (top + 6) * sstep(-9, 1, e) ** 1.3
    s.shape(shape)
    E_ = edge(s.X, s.Z)
    s.flatten(0, -17, 5, TOP, 5); s.Hm = np.where(E_ < -1, np.minimum(s.Hm, shape(s.X, s.Z)), s.Hm)
    s.paint(2, 1 - sstep(-1, 2.5, E_)); s.paint(3, sstep(.5, .62, fbm(s.X, s.Z, .07, 3, 9)) * sstep(1, 5, E_) * .9)
    path = [(6, 60), (4, 36), (-2, 20), (2, 6), (0, -8), (0, -17)]
    s.track(path, 1.8, 1, name='path', flat=.5); s.paint(1, 1 - sstep(2.5, 4.5, np.hypot(s.X, s.Z + 17)))
    s.water.append(dict(r=[-1200, -1200, 1200, 400], y=0, sea=1, wave=.6, c='#1c5a78', flow=[0, 1]))
    # walkable corridor
    P = spline(path, 6)
    for (ax, az), (bx_, bz) in zip(P[::3], P[3::3]):
        if az > 45 or az < -12: continue
        L = math.hypot(bx_ - ax, bz - az)
        with s.at((ax + bx_) / 2, 0, (az + bz) / 2, ry=face_to(ax, az, bx_, bz)):
            for sg in (-1, 1): s.solid(sg * 3.2, -L / 2 - .5, sg * 4, L / 2 + .5, 1)
    for i in range(14):
        a = PI * .15 + i / 13 * PI * 1.7; a = a + PI / 2
        x, z = 5.2 * math.cos(a), -17 + 5.2 * math.sin(a)
        s.post(x, z, 1.3, 1)
    # boulders round the brink and down the faces
    for i, (x, z, k) in enumerate([(5.5, -20, 2.2), (7, -15, 2.6), (-6.5, -18, 1.8), (-5, -23, 1.5), (3, -24.5, 1.6), (8, -6, 2.0), (-8, 0, 2.2), (9, 14, 2.5)]):
        rock(s, x, s.h(x, z) + .2, z, k, .9, i, n=12)
    for i in range(70):
        x, z = r.uniform(-120, 120), r.uniform(-40, 120); e = float(edge(np.array(x), np.array(z)))
        if -12 < e < 0: rock(s, x, s.h(x, z), z, r.uniform(3, 8), 1.1, 100 + i, 'late_cliffrock', n=9)
    for i in range(10): rock(s, r.uniform(-60, 60), -1, r.uniform(-70, -35), r.uniform(2, 6), .8, 300 + i, n=8)
    # a sea stack and the far coast
    rock(s, -70, 5, -60, 14, 1.3, 7, 'late_cliffrock', n=14); rock(s, 90, 2, -90, 10, 1.0, 8, 'late_cliffrock', n=12)
    # dry grass, scrub and ice plant
    pd = lambda x, z: min(math.hypot(x - a, z - b) for a, b in P[::2])
    with cheap(s):
        n = 0
        while n < 900:
            x, z = r.uniform(-30, 30), r.uniform(-26, 50)
            if float(edge(np.array(x), np.array(z))) < 1.5 or pd(x, z) < 1.3 or math.hypot(x, z + 17) < 3.6: continue
            tuft(s, x, s.h(x, z), z, r.uniform(.4, .9), r.choice(['#b8a070', '#a89060', '#c8b080', '#8a8a50']), 7, r); n += 1
    ok = lambda x, z: float(edge(np.array(x), np.array(z))) > 3 and pd(x, z) > 3 and math.hypot(x, z + 17) > 6
    s.scatter('scrub', 70, (-60, -25, 60, 120), ok, (.6, 1.3), 3, False); s.scatter('iceplant', 60, (-30, -25, 30, 60), ok, (.8, 1.5), 1.5, False)
    s.scatter('agave', 10, (-30, -20, 30, 60), ok, (.8, 1.2), 5, False)
    s.tree('cypress', -16, 22, 1.1); s.tree('cypress', 22, 40, 1.3); s.tree('pine', -30, 60, 1.2)
    with s.on(-3.2, 8, .4), cheap(s):  # a weathered marker post
        cb(s, 'wood', '#6a5a48', 0, -.3, 0, .14, 1.5, .14); cb(s, 'wood', '#7a6a58', 0, .8, .08, .7, .3, .04)
    A(s, 'start', 3.6, 34, ry=N); A(s, 'walter0', 3.0, 32, ry=N); A(s, 'bend', 1.5, 4, ry=N)
    A(s, 'walter', .3, -19.5, ry=N); A(s, 'dude', -.9, -17.6, .3, -21); A(s, 'can', 1.2, -18.6, ry=0)
    A(s, 'face1', -.5, -18.2, .6, -18.6); A(s, 'face2', .6, -18.6, -.5, -18.2); A(s, 'hug', .05, -18.4, ry=0)
    g = lambda x, y, z: (x, s.h(x, z) + y, z)
    cam(s, 'path', g(5, 2.2, 40), g(0, 0, -20), 50)
    cam(s, 'headland', (-48, TOP + 12, 30), (0, TOP - 6, -14), 45)
    cam(s, 'low', (.9, TOP + .7, -22.3), (0, TOP + 1.5, -18.8), 45)
    cam(s, 'walter', (-.6, TOP + 1.5, -21.6), (.3, TOP + 1.6, -19.5), 38, dof=.5)
    cam(s, 'dude', (.2, TOP + 1.6, -19.6), (-.9, TOP + 1.6, -17.6), 34, dof=.6)
    cam(s, 'behind', (-2.5, TOP + 1.9, -13.5), (0, TOP + 1.2, -22), 50)
    cam(s, 'two', (3.6, TOP + 1.5, -17.0), (0, TOP + 1.3, -18.4), 42)
    cam(s, 'wide', (-14, TOP + 2.5, -8), (0, TOP + .8, -18.5), 40)
    return s
