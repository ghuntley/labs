"""Exteriors of the late chapters."""
from lk import *
import lakit as LA

NAMES = ['impound', 'boulevard', 'radford', 'beach', 'roadside', 'cliff']


def ground(name, size, b, layers, seed, n=65, **k):
    k.setdefault('grass', 0)
    s = land(name, size, b, layers, seed, n, 'summer', **k); s.shape(lambda x, z: 0 * x); return s


def palms(s, pts, h=(14, 22), seed=1, far=False, kind='fanpalm'):
    r = random.Random(seed)
    for x, z in pts: s.tree('farpalm' if far else kind, x, z, r.uniform(*h) / 20, solid=not far)


def board(s, name, x, z, ry, w=12, y=6): LA.billboard(s, x, z, ry, w, w / aspect(name), y, art='late_art', rect=arect(name))


def cobra(s, x, z, ry, light=True, c='#ffb060', h=8, p=None, rng=None):
    LA.lamppost(s, x, z, ry, h, light, c)
    if light and p: s.lights[-1].update(i=p, r=rng or 22)


def post_sign(s, name, x, z, ry, w=1.2, y=2.0):
    h = w / aspect(name)
    with s.at(x, s.h(x, z), z, ry=ry), cheap(s):
        s.m('metal', '#888888')
        for o in ((-.3, .3) if w > 1.5 else (0,)): s.cyl(o * w, 0, -.04, .035, y + h / 2, 6)
        s.box(-w / 2, y - h / 2, -.02, w / 2, y + h / 2, 0); art(s, name, 0, y, w, h, z=.005)


# ------------------------------------------------------------------ impound
def impound():
    s = ground('impound', 260, (-30, -40, 30, 40), ('tarmac', 'gravel', 'soil', 'road'), 21, neglect=.8, sun=[32, 235], view='la', viewDir=[.3, -1])
    r = random.Random(5)
    s.paint(1, sstep(.55, .7, fbm(s.X, s.Z, .05, 3, 2)) * .7)
    # the aisle runs along Z at x=0; rows of cars either side
    hero = (5.5, -8)
    near = []
    for side in (-1, 1):
        for row in range(8):
            x = side * (6.5 + row * 5.6 + (row // 2) * 5)
            for k in range(-32, 14):
                z = k * 2.7 + r.uniform(-.15, .15)
                if abs(x - hero[0]) < 4 and abs(z - hero[1]) < 5: continue
                if side < 0 and row == 0 and 8 < z < 14: continue
                if side > 0 and row == 0 and 2 < z < 7: continue
                if r.random() < .08: continue
                ry = (E if (row + (side > 0)) % 2 else W_) + r.uniform(-.06, .06)
                if (row == 0 and -24 < z < (14 if side > 0 else 2)) or (row == 1 and -16 < z < 0 and side > 0): near.append((x, z, ry))
                else: lowcar(s, x, z, ry, r.choice(CARCOLS), r.randrange(4) if r.random() < .9 else 3, squash=.55 if r.random() < .04 else 1)
    s.solid(-40, -60, -4.3, 60, 1.3)
    # colliders with pockets on the east side
    s.solid(4.3, -60, 40, -13.2, 1.3); s.solid(4.3, -2.8, 40, 1.8, 1.3); s.solid(4.3, 7.2, 40, 60, 1.3); s.solid(9.5, -60, 40, 60, 1.3)
    for i, (x, z, ry) in enumerate(near): s.put(['sedan_s', 'sedan2_s', 'sedan_s', 'sedan2_s', 'taxi_s', 'sedan_s', 'beetle_s', 'sedan2_s', 'wvan_s'][i % 9], x, z, ry, solid=False, tint=r.choice([None, None, [.7, .75, .9], [1.1, .8, .7], [.6, .6, .6], [.9, 1.0, .8]]) if i % 9 not in (4, 6) else None)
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
    LA.chainlink(s, [(-110, 40), (-14, 40)], 2.6, barbed=True); LA.chainlink(s, [(4.3, 40), (110, 40)], 2.6, barbed=True); LA.chainlink(s, [(-110, -92), (110, -92)], 2.6, False, barbed=True)
    for i, x in enumerate((-80, -25, 30, 85)):
        with s.at(x, 0, -112): LA.warehouse(s, 50, 24, r.uniform(9, 13), r.choice(['#d8d4c8', '#c8c0b0', '#b8b4ac']), mat='concrete', docks=5, saw=i % 2 == 0, name='HARBOR FREIGHT STORAGE' if i == 1 else None, tank=i == 2)
    for i, z in enumerate((-60, -10, 40)):
        with s.at(-112, 0, z, ry=E): LA.warehouse(s, 44, 20, r.uniform(8, 11), '#b8b0a0', mat='cinder', docks=3)
        with s.at(112, 0, z - 10, ry=W_): LA.warehouse(s, 44, 20, r.uniform(8, 12), docks=3)
    for z in (-70, -30, 10):
        for x in (-30, 32): cobra(s, x, z, E if x < 0 else W_, False, h=11)
    LA.wires(s, [(-120 + i * 40, -96) for i in range(7)], 13)
    palms(s, [(-100 + i * 23 + r.uniform(-5, 5), -98) for i in range(10)] + [(98, -80 + i * 30) for i in range(5)] + [(-98, -70 + i * 30) for i in range(4)], (16, 24), 4)
    for i in range(12): s.tree(r.choice(['eucalyptus', 'ficus']), r.uniform(-120, 120), r.uniform(60, 110), r.uniform(1, 1.4), solid=False)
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
def boxtruck(s, x, z, ry, c='#3a5a8a', box='#d8d4c8', name=None):
    with s.at(x, 0, z, ry=ry), cheap(s):
        s.m('carpaint', c); s.extrude_x([(1.8, .5), (3.9, .5), (3.95, 1.3), (3.3, 1.5), (2.95, 2.3), (1.8, 2.3)], -1.05, 1.05)
        s.m('window', '#1c2228'); s.face([(-.95, 1.55, 3.3), (.95, 1.55, 3.3), (.95, 2.2, 3.02), (-.95, 2.2, 3.02)], (0, .4, 1))
        for sg in (-1, 1): s.face([(sg * 1.06, 1.55, 2.1), (sg * 1.06, 1.55, 3.15), (sg * 1.06, 2.15, 2.9), (sg * 1.06, 2.15, 2.1)], (sg, 0, 0))
        cb(s, 'chrome', '#b0b0b0', 0, .45, 3.95, 2.2, .25, .15); cb(s, 'metal', '#222222', 0, .5, -.3, 1.6, .4, 5)
        cb(s, 'enamel', box, 0, .9, -.6, 2.4, 2.6, 4.6); cb(s, 'metal', '#888888', 0, 3.5, -.6, 2.44, .05, 4.64)
        cb(s, 'shutter', '#b8b8b0', 0, 1.0, -2.91, 2.1, 2.3, .02)
        s.m('rubber', '#141414')
        for zz in (-1.9, 3.0): s.rod((-1.1, .45, zz), (1.1, .45, zz), .45, 10)
        if name:
            for sg in (-1, 1): LA.lettering(s, name, sg * 1.215, 2.3, -.6, sg * PI / 2, 4, 1.4, box, c, 'shop', False)


def parkcar(s, x, z, ry, r, real=False):
    if real: s.put(r.choice(['sedan_s', 'sedan2_s']), x, z, ry, dy=.04, solid=False, tint=r.choice([None, [.7, .75, .9], [1.1, .8, .7], [.6, .6, .6], [.9, 1.0, .8]]))
    else: lowcar(s, x, z, ry, r.choice(CARCOLS), r.randrange(4), .04)


def boulevard():
    """Drive north (-Z) from z=330. Boulevard to z=-60, then a side street to the crash at z=-250."""
    s = ground('boulevard', 800, (-14, -300, 14, 350), ('concrete', 'tarmac', 'lawn', 'drygrass'), 22, 129, roadw=18, neglect=.6, sun=[40, 140], view='la', viewDir=[.35, -1], town=1)
    r = random.Random(8)
    X, Z = s.X, s.Z
    s.paint(2, sstep(14, 20, np.abs(X)) * (1 - sstep(-80, -60, Z)) * .9)
    s.paint(3, sstep(40, 60, np.abs(X)) * .6)
    # the wide boulevard, then the narrower side street
    LA.street(s, [(0, 400), (0, -67)], 18, 3.5, 4, None, gaps=[(243, 257, 0), (453, 467, 0)], cross=[240, 260, 450], red=[(225, 243, 1), (432, 453, 1)], step=12, park=True)
    LA.street(s, [(0, -67), (0, -400)], 14, 2.2, 2, None, verge=1.6, centre='dash', step=10, drives=[(100, 1, 5), (150, -1, 5), (190, 1, 6)])
    for z in (150, -60):
        for sg in (-1, 1):
            LA.street(s, [(sg * 9, z), (sg * 260, z)], 14, 3, 2, None, cross=[3], step=12)
        s.m('tarmac'); flat(s, -9.2, z - 7.2, 9.2, z + 7.2, .065)
    s.paths['road'] = [[0, 340 - i * 10] for i in range(62)]
    for a, b, hw in [(157, 400, 9), (-53, 143, 9), (-400, -67, 7)]:
        for sg in (-1, 1): s.solid(min(sg * (hw + .6), sg * (hw + 2)), a, max(sg * (hw + .6), sg * (hw + 2)), b, 1)
    names = ['LIQUOR', 'DONUTS', 'VIDEO RENTAL', 'LAUNDROMAT', 'CHECKS CASHED', 'TACOS', 'PAWN & LOAN', 'NAILS', 'SMOG CHECK', 'THRIFT', 'BURGERS', 'PIZZA', 'KARATE', 'DELI', 'SHOE REPAIR', 'TRAVEL', 'CLEANERS', 'BAIL BONDS']
    ni = 0
    def nm(k=1):
        nonlocal ni; out = [names[(ni + j) % len(names)] for j in range(k)]; ni += k; return out if k > 1 else out[0]
    # boulevard frontage
    for sg in (-1, 1):
        for z1, z0 in ((395, 161), (139, -49)):
            z = z1
            while z - 12 > z0:
                w = min(r.uniform(14, 24), z - z0); zc = z - w / 2; k = r.random(); ry = -sg * PI / 2
                if k < .4:
                    with s.at(sg * 19, 0, zc, ry=ry): LA.storefront(s, w - .6, 12, r.uniform(4.6, 5.6), name=nm(2 if w > 17 else 1), lod=0, solid=False)
                elif k < .62 and w > 17:  # mini-mall behind its own car park
                    with s.at(sg * 30, 0, zc, ry=ry): LA.storefront(s, w - 1, 12, 5, name=nm(3), style='strip', lod=0, solid=False)
                    s.m('tarmac'); flat(s, min(sg * 12.6, sg * 24), zc - w / 2, max(sg * 12.6, sg * 24), zc + w / 2, .05)
                    for j in range(int(w / 3) - 1):
                        if r.random() < .6: parkcar(s, sg * 20.5, zc - w / 2 + 2.5 + j * 3, ry + PI, r)
                    with s.at(sg * 13.5, 0, zc + w / 2 - 1.5):  # pylon sign
                        cy(s, 'metal', '#555555', 0, 0, 0, .15, 6, 6); cb(s, 'paint', r.choice(LA.ACCENT), 0, 6, 0, .5, 2.4, 2.2, bev=-1)
                        LA.lettering(s, r.choice(['PLAZA', 'MART', 'DELI', '99¢']), sg * .26, 7.2, 0, sg * PI / 2, 2.1, 1.2, '#f0e8d0', '#a02a20')
                        LA.lettering(s, 'OPEN', -sg * .26, 7.2, 0, -sg * PI / 2, 2.1, 1.2, '#f0e8d0', '#a02a20')
                elif k < .85:
                    with s.at(sg * 21, 0, zc, ry=ry): LA.apartments(s, w - 2, 13, r.choice([2, 3, 3, 4]), lod=0, cars=0, solid=False)
                    for j in range(3): s.tree(r.choice(['palm', 'oleander', 'birdofparadise']), sg * 13.6, zc - w / 3 + j * w / 3, r.uniform(.8, 1.1), solid=False)
                else:
                    with s.at(sg * 20, 0, zc, ry=ry): LA.bungalow(s, 11, 9, style=r.choice(['spanish', 'craftsman']), lod=0, solid=False)
                    s.tree('ficus', sg * 14, zc + 5, .8, solid=False)
                z -= w
        # a second rank behind
        for z in range(-40, 400, 34):
            if abs(z - 150) < 25: continue
            with s.at(sg * r.uniform(50, 62), 0, z + r.uniform(-5, 5), ry=-sg * PI / 2): LA.apartments(s, 22, 16, r.choice([3, 4, 5]), lod=1, solid=False)
        palms(s, [(sg * 10, z + sg * 6) for z in range(-36, 400, 24) if abs(z - 150) > 14], (15, 22), 10 + sg)
        for z in range(-20, 400, 48): cobra(s, sg * 9.6, z + sg * 12, -sg * PI / 2, False, h=9)
        # cars at the kerb
        z = 392
        while z > -45:
            if abs(z - 150) > 16 and abs(z + 60) > 16 and r.random() < .62: parkcar(s, sg * 7.7, z, PI if sg > 0 else 0, r, r.random() < .12)
            z -= r.uniform(6.5, 9)
        for z in (300, 60): LA.bench_stop(s, sg * 11.6, z + sg * 20, -sg * PI / 2, 'DOUBLE STACK\nBURGER')
        for z in (210, 20): LA.newsbox(s, sg * 10, z + sg * 9, -sg * PI / 2)
    LA.wires(s, [(-12.2, z) for z in range(395, -60, -42)], 12)
    board(s, 'billboard', 22, 172, -.5, 14, 9); board(s, 'billboard2', -22, -36, .5, 14, 9)
    LA.billboard(s, 30, 250, -.6, 14, 4.5, 10); LA.billboard(s, -30, 60, .6, 14, 4.5, 10)
    for z in (150, -60):
        LA.signal(s, -9.8, z - 8, 0, 8); LA.signal(s, 9.8, z + 8, PI, 8)
        LA.streetsign(s, 10, z + 9.5, 0, 'WESTERN AV', 'FOUNTAIN AV' if z > 0 else 'RADFORD AV')
        # frontage down the cross streets
        for sg in (-1, 1):
            for e in (-1, 1):
                for i in range(4):
                    with s.at(sg * (48 + i * 22), 0, z + e * 18, ry=PI if e > 0 else 0):
                        if i % 2: LA.apartments(s, 18, 12, 3, lod=1, solid=False)
                        else: LA.bungalow(s, 12, 9, style='ranch', lod=1, solid=False)
    # side street: small works, block walls, trees and houses
    works = ['VALLEY AUTO BODY', 'ACME UPHOLSTERY', 'MACHINE WORKS', 'MUFFLER KING', 'TILE SUPPLY']
    for sg in (-1, 1):
        z = -76; i = 0
        while z > -390:
            w = r.uniform(16, 24); zc = z - w / 2; ry = -sg * PI / 2; k = r.random(); lod = 0 if zc > -300 else 1
            if sg > 0 and -275 < zc < -225:  # the yard behind the crash
                with s.at(26, 0, zc, ry=ry): LA.warehouse(s, w - 2, 16, 7, '#c8b8a0', mat='concrete', docks=2, name='VALLEY AUTO BODY', lod=0, solid=False)
                LA.chainlink(s, [(11.6, z - 1), (11.6, z - w + 1)], 2.0, False)
                s.m('tarmac'); flat(s, 11, z - w, 18, z, .04)
            elif k < .4:
                with s.at(sg * 23, 0, zc, ry=ry): LA.warehouse(s, w - 3, 16, r.uniform(5.5, 8), r.choice(['#c8c0b0', '#b0a898', '#a8b0b0', '#c8b098']), mat=r.choice(['concrete', 'cinder']), docks=r.choice([1, 2]), name=works[i % 5] if lod == 0 and i % 2 == 0 else None, lod=lod, solid=False)
                s.m('concrete', '#a8a498'); flat(s, min(sg * 11, sg * 15), zc - w / 2, max(sg * 11, sg * 15), zc + w / 2, .04)
            elif k < .55:
                LA.blockwall(s, [(sg * 11.6, z), (sg * 11.6, z - w)], 1.9, r.choice(['#b8b0a0', '#c8b8a8', '#a8a8a0']))
                for j in range(2): s.tree(r.choice(['ficus', 'eucalyptus', 'pine']), sg * 16, zc + j * 8 - 4, r.uniform(.8, 1.1), solid=False)
            else:
                with s.at(sg * 20.5, 0, zc, ry=ry): LA.bungalow(s, 12, 9, style=r.choice(['ranch', 'spanish', 'craftsman']), lod=lod, drive=5, solid=False)
                if r.random() < .5: LA.picket(s, [(sg * 11.4, z - 1), (sg * 11.4, z - w * .5)], .9, solid=False)
                s.tree(r.choice(['oleander', 'bougainvillea', 'bush']), sg * 15, zc - 4, .9, solid=False)
            if r.random() < .75 and not (sg > 0 and -262 < zc < -238): s.tree(r.choice(['ficus', 'ficus', 'jacaranda', 'sycamore']), sg * 8, zc + r.uniform(-5, 5), r.uniform(.7, 1.0), solid=False)
            z -= w; i += 1
    LA.wires(s, [(10.9, z) for z in range(-75, -400, -40)], 11)
    for z in (-120, -200, -290): cobra(s, -7.6, z, E, False)
    # parked along the side street, clear of the swerving car
    boxtruck(s, -5.6, -212, 0, name='ACME\nMOVING')
    boxtruck(s, 5.7, -285, PI, '#8a2a20', '#e0d8c0')
    for i, z in enumerate((-160, -176, -192, -262, -275, -310, -330)): parkcar(s, -5.9, z, 0, r, -290 < z < -170)
    for i, z in enumerate((-168, -200, -300, -318)): parkcar(s, 5.9, z, PI, r, z < -190)
    LA.streetsign(s, 8, -69, 0, 'RADFORD AV', 'WESTERN AV')
    model(s, 'late_trashbag', 6.6, .05, -255); model(s, 'late_trashbag', 6.4, .05, -255.8, 2); model(s, 'late_trashcan', 8.2, .14, -256)
    for i in range(50): s.decal(r.choice(['crack', 'crack2', 'repair', 'oil']), r.uniform(-6, 6), .07, r.uniform(-300, -70), 3, 3, .9, True)
    for i in range(30): s.decal(r.choice(['crack', 'repair', 'oil']), r.uniform(-8, 8), .07, r.uniform(-50, 340), 3, 3, .8, True)
    # the rest of the basin
    palms(s, [(r.choice([-1, 1]) * r.uniform(36, 160), r.uniform(-390, 390)) for _ in range(70)], (15, 24), 7, far=True)
    for i in range(40):
        sg = r.choice([-1, 1]); x, z = sg * r.uniform(80, 300), r.uniform(-380, 380)
        if abs(z - 150) < 30 or abs(z + 60) < 30: continue
        with s.at(x, 0, z, ry=r.choice([0, PI / 2, PI, -PI / 2])):
            if r.random() < .15: LA.highrise(s, 26, 26, r.uniform(30, 60))
            else: LA.apartments(s, 24, 18, r.choice([3, 4, 6]), lod=1, solid=False)
    for i in range(50): s.tree('far', r.choice([-1, 1]) * r.uniform(35, 200), r.uniform(-390, -80), r.uniform(1, 1.6), solid=False)
    with s.at(0, 0, -398): LA.warehouse(s, 60, 4, 9, '#c8c0b0', mat='concrete', lod=1, solid=False)
    A(s, 'start', 2, 330, ry=N); A(s, 'turn', 2, -70, ry=N); A(s, 'bin', 5.6, -252, ry=PI + .5); A(s, 'crash', 4.6, -248.6, ry=PI - .45)
    A(s, 'out', 2.4, -247.5, ry=.3); A(s, 'look', 2.0, -244, ry=0)
    s.extra['drive'] = dict(z0=330, turn=-60, end=-200, half=5.2)
    cam(s, 'crash', (-3.5, 1.5, -232), (4.5, .9, -249), 38)
    return s


# ------------------------------------------------------------------ radford
def hero_house(s):
    W, D, H, c = 12, 9, 3.0, '#d8d0bc'
    wx, dx = -2.2, 1.6
    ops = [dict(x=W / 2 + wx, y=.9, w=3.0, h=1.5), dict(x=W / 2 + dx, y=.3, w=1.05, h=2.1), dict(x=W / 2 + 4.3, y=1.1, w=1.4, h=1.2)]
    with s.at(-W / 2, 0, 0):
        s.m('stucco', c); wall(s, W, H, ops, .2, y0=-.3)
        o = ops[2]; LA.glaze(s, o['x'], o['y'], o['w'], o['h'], -.1, True, 1, c=col('#ffc890') * .9)
        for o in ops:
            x, y, w, h = o['x'], o['y'], o['w'], o['h']; s.m('paint', '#f0ece0')
            s.box(x - w / 2 - .1, y + h, 0, x + w / 2 + .1, y + h + .1, .05, skip='b'); s.box(x - w / 2 - .1, y, 0, x - w / 2, y + h, .05, skip='b'); s.box(x + w / 2, y, 0, x + w / 2 + .1, y + h, .05, skip='b')
            if y > .5: s.box(x - w / 2 - .14, y - .08, -.05, x + w / 2 + .14, y, .12, skip='b')
        o = ops[0]; s.m('clear'); fill(s, o, -.1)
        s.m('paint', '#f0ece0')
        for k in (-.75, .75): s.box(o['x'] + k - .025, o['y'], -.12, o['x'] + k + .025, o['y'] + o['h'], -.08)
        # diamond security grille over the side lights, leaving the middle clear
        s.m('metal', '#1c1c1c'); x0, y0, y1 = o['x'] - o['w'] / 2, o['y'], o['y'] + o['h']
        for a0 in (x0, x0 + 2.25):
            for i in range(-4, 6):
                for d in (-1, 1):
                    pts = []
                    for t in np.linspace(0, 1, 25):
                        yy = y0 + (y1 - y0) * t; xx = a0 + i * .3 + d * (yy - y0) * .6
                        if a0 <= xx <= a0 + .75: pts.append((xx, yy, .06))
                    if len(pts) > 1: s.rod(pts[0], pts[-1], .008, 3, caps=False)
            for yy in (y0 + .02, y1 - .02): s.box(a0, yy - .015, .05, a0 + .75, yy + .015, .07, bev=-1)
        s.m('brick', '#8a6a58')
        for p, q in ((0, ops[0]['x'] - 1.6), (ops[0]['x'] + 1.6, ops[1]['x'] - .65), (ops[1]['x'] + .65, W)): s.box(p, -.3, 0, q, .7, .05, skip='bd')
        s.box(ops[0]['x'] - 1.6, -.3, 0, ops[0]['x'] + 1.6, .7, .05, skip='bd')
    with cheap(s):
        s.m('stucco', c); s.box(-W / 2, -.3, -D, W / 2, H, -.2, skip='dft')
        # the lit room behind the glass
        x0, x1, z0 = -4.6, 2.6, -4.0
        s.m('dimglow', '#6a5a44'); wallq(s, x0, x1, .3, H, z0)
        s.m('dimglow', '#4a3e30'); s.face([(x0, .3, z0), (x0, .3, -.2), (x0, H, -.2), (x0, H, z0)], (1, 0, 0)); s.face([(x1, .3, z0), (x1, .3, -.2), (x1, H, -.2), (x1, H, z0)], (-1, 0, 0))
        s.m('dimglow', '#3a3026'); flat(s, x0, z0, x1, -.2, .3); s.m('dimglow', '#5a4c3c'); flat(s, x0, z0, x1, -.2, H - .02, True)
        s.m('dimglow', '#3a3028'); s.face([(x0, .3, -.2), (x1, .3, -.2), (x1, .9, -.2), (x0, .9, -.2)], (0, 0, -1))
        art(s, 'sunset', wx - .9, 1.8, 1.0, z=z0 + .02)
        drape(s, wx - 1.9, wx - 1.1, .3, 2.7, 'linen', '#d8ccb0', -.35, .14, .04, True); drape(s, wx + 1.1, wx + 1.9, .3, 2.7, 'linen', '#d8ccb0', -.35, .14, .04, True)
        s.m('dimglow', '#c8a070'); s.lathe([(.25, 1.5), (.15, 1.8)], 12, wx + 1.0, 0, -3.2); cy(s, 'gold', '#a08040', wx + 1.0, .3, -3.2, .015, 1.3, 5)
        # door leaf swung inward
        with s.at(dx - .52, .3, -.2, ry=1.3): bx(s, 'paint', '#6a4a30', 0, 0, -.04, 1.0, 2.1, 0)
        # porch
        bx(s, 'sidewalk', None, dx - 1.6, -.2, 0, dx + 1.6, .3, 1.8, skip='d'); bx(s, 'sidewalk', None, dx - 1, -.2, 1.8, dx + 1, .15, 2.2, skip='d')
        for sg in (-1, 1):
            cb(s, 'paint', '#f0ece0', dx + sg * 1.45, .3, 1.65, .14, 2.4, .14)
            s.m('metal', '#1a1a1a'); s.rod((dx + sg * 1.45, 1.2, .1), (dx + sg * 1.45, 1.2, 1.6), .02, 4)
            for k in range(7): s.rod((dx + sg * 1.45, .3, .2 + k * .22), (dx + sg * 1.45, 1.2, .2 + k * .22), .01, 3, caps=False)
        s.m('shingles', '#6a5c50'); s.face([(dx - 1.9, 2.7, 2.1), (dx + 1.9, 2.7, 2.1), (dx, 3.5, 2.1)], (0, 0, 1))
        for sg in (-1, 1): s.face([(dx + sg * 1.9, 2.7, 2.1), (dx + sg * 1.9, 2.7, 0), (dx, 3.5, 0), (dx, 3.5, 2.1)], (sg, 1, 0))
        s.m('paint', '#d8d0c0'); flat(s, dx - 1.9, 0, dx + 1.9, 2.1, 2.7, True)
        cb(s, 'lamp', '#ffc080', dx + .85, 1.9, .1, .16, .28, .16)
        # roof
        o, rise = .6, 1.9; hw = W / 2 + o
        s.m('shingles', '#6a5c50')
        s.face([(-hw, H - .15, o), (hw, H - .15, o), (hw, H + rise, -D / 2), (-hw, H + rise, -D / 2)], (0, 1, 1)); s.face([(-hw, H - .15, -D - o), (hw, H - .15, -D - o), (hw, H + rise, -D / 2), (-hw, H + rise, -D / 2)], (0, 1, -1))
        s.m('stucco', c)
        for sg in (-1, 1): s.face([(sg * W / 2, H, 0), (sg * W / 2, H, -D), (sg * W / 2, H + rise, -D / 2)], (sg, 0, 0))
        s.m('paint', '#d8d0c0'); flat(s, -hw, -D - o, hw, o, H - .15, True)
        cb(s, 'brick', None, -W / 2 - .3, 0, -4, .8, H + 2.6, 1.2)
        s.m('sidewalk'); flat(s, dx - .6, 2.2, dx + .6, 7.3, .03)
    s.light(dx + .85, 2.2, .9, '#ffb870', .6, 9); s.light(wx, 2.2, -2.2, '#ffc890', 1.2, 7); s.light(wx, 1.6, 1.0, '#ffb870', .5, 6)
    s.floor(dx - 1.6, 0, dx + 1.6, 1.8, .3); s.floor(dx - 1, 1.8, dx + 1, 2.2, .15)
    s.solid(-W / 2, -D, W / 2, 0, 4)
    s.meta.setdefault('nograss', []).append([dx - .6, 0, dx + .6, 7.3])


def radford():
    s = ground('radford', 300, (-40, -16, 40, 16), ('lawn', 'tarmac', 'sidewalk', 'soil'), 23, 129, grass=.6, neglect=.3, view='valley', viewDir=[0, -1])
    r = random.Random(11)
    LA.street(s, [(-150, 0), (150, 0)], 11, 1.5, 2, 'road', verge=1.4, centre=None, step=10)
    s.meta['nograss'] = [[-150, -5.5, 150, 5.5]] + [[-150, min(sg * 7.05, sg * 8.6), 150, max(sg * 7.05, sg * 8.6)] for sg in (-1, 1)]
    with s.at(0, 0, -16): hero_house(s)
    for i, x in enumerate(range(-120, 130, 20)):
        for sg in (-1, 1):
            if sg < 0 and x == 0: continue
            near = abs(x) <= 40; own_ = x == 20 and sg > 0
            with s.at(x + (0 if own_ else r.uniform(-1, 1)), 0, sg * 21, ry=0 if sg < 0 else PI):
                st = 'ranch' if own_ else r.choice(['ranch', 'ranch', 'spanish', 'craftsman'])
                LA.bungalow(s, r.uniform(11, 13), 9, style=st, lit=True if own_ else .5, lod=0 if near else 1, drive=7.8, **(dict(doorx=0, garage=False, light=True) if own_ else {}))
            if r.random() < .8: s.tree(r.choice(['ficus', 'ficus', 'jacaranda', 'pine']), x + 9 + r.uniform(-1, 1), sg * r.uniform(11, 14), r.uniform(.75, 1.05))
            if abs(x) <= 60 and r.random() < .5: s.tree('ficus', x - 6, sg * 6.4, .6, .13)
            if near:
                for k in range(4): s.tree(r.choice(['bush', 'oleander', 'birdofparadise', 'bush']), x - 5 + k * 3 + r.uniform(-.5, .5), sg * 15.8, r.uniform(.5, .75))
                if not own_: LA.picket(s, [(x + 10, sg * 17), (x + 10, sg * 30)], 1.8, '#7a6450', mat='planks', gap=.15, w=.15)
        for sg in (-1, 1):  # the next street over
            with s.at(x + 8, 0, sg * 62, ry=PI if sg < 0 else 0): LA.bungalow(s, 12, 9, style='ranch', lod=1, solid=False)
            s.tree(r.choice(['eucalyptus', 'pine', 'ficus']), x + r.uniform(-8, 8), sg * r.uniform(36, 48), r.uniform(.8, 1.2), solid=False)
    s.tree('ficus', -8.5, -11.5, .95); s.tree('ficus', 9.5, -12.5, .9)
    for x in (-5, -3.6, 4.2, 5.4): s.tree('bush', x, -15.3, .6)
    for x in (-4.4, 4.8): s.tree('flowers', x, -14.8, 1)
    model(s, 'late_gnome', -4.5, 0, -11.5, .5, 1.2)
    LA.mailbox(s, 3.6, -6.4, PI)
    model(s, 'late_hydrant', -12, .13, -6.3); model(s, 'late_trashcan', 24, 0, -9.2); model(s, 'late_trashbag', 24.8, 0, -9.3)
    LA.streetsign(s, -30, -6.3, .3, 'RADFORD AV', 'TIARA ST')
    cobra(s, -9, -6.1, 0, True, '#ffe0c0', 8, 2.6, 26); cobra(s, 16, 6.1, PI, True, '#ffd8b0', 8, 2.4, 26)
    for x in (-60, -100, 60, 100): cobra(s, x, -6.1 if x % 80 else 6.1, 0 if x % 80 else PI, abs(x) < 70)
    s.light(0, 6, 3, '#c8d4f0', 1.2, 22); s.light(9, 6, 3, '#c8d4f0', 1.0, 18)  # hard cool fill over the action
    s.light(20, 2.4, 15, '#ffb870', 1.0, 10)
    LA.wires(s, [(x, 9.2) for x in range(-140, 150, 40)], 10, drops=[(x, 3, 17) for x in (-40, 0, 40)])
    for i, x in enumerate((-34, -22, 30, 44, 58, -55, 26)):
        sg = 1 if i % 2 else -1
        if abs(x) < 40: s.put(['sedan_s', 'sedan2_s'][i % 2], x, sg * 4.3, E if sg > 0 else W_, dy=.04)
        else: lowcar(s, x, sg * 4.3, E, CARCOLS[i], i, .04)
    palms(s, [(r.uniform(-140, 140), r.choice([-1, 1]) * r.uniform(32, 70)) for _ in range(24)], (15, 22), 3)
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
    s.effect('torch', x, y + h + .15, z); s.effect('glow', x, y + h + .3, z, s=1.6, i=.5, c='#ff9030')
    if light: s.light(x, y + h + .5, z, '#ff9040', 1.3, 12, 'fire')


def festoon(s, a, b, sag=.8, n=14, cols=('#8a4a1c', '#8a6a30', '#8a3014')):
    """A string of paper lanterns slung between two points."""
    a, b = V(a), V(b); P = [a + (b - a) * t - (0, 4 * sag * t * (1 - t), 0) for t in np.linspace(0, 1, n + 1)]
    with cheap(s):
        s.m('matte', '#151515'); s.tube(P, .012, 3)
        for i, p in enumerate(P[1:-1]): s.m('glow', cols[i % len(cols)]); s.ball(p[0], p[1] - .1, p[2], .06 if i % 3 else .1, 6, 1.15)


def mast(s, x, z, h=4.2):
    y = s.h(x, z)
    with cheap(s): cy(s, 'late_bamboo', '#8a6a40', x, y - .3, z, .07, h + .3, 6)
    return (x, y + h - .1, z)


def brazier(s, x, z, light=False):
    y = s.h(x, z)
    with cheap(s):
        s.m('metal', '#1c1a18')
        for i in range(3): a = i * 2.09; s.rod((x + .4 * math.cos(a), y, z + .4 * math.sin(a)), (x + .15 * math.cos(a), y + .9, z + .15 * math.sin(a)), .025, 4)
        s.lathe([(0, .8), (.25, .85), (.45, 1.05), (.42, 1.06), (.2, .9)], 10, x, y, z); cy(s, 'glow', '#c04010', x, y + .98, z, .36, .03, 8)
    s.effect('fire', x, y + 1.0, z, s=1.1); s.post(x, z, .45, 1.1)
    if light: s.light(x, y + 1.8, z, '#ff8a38', 1.6, 13, 'fire')


def lowtable(s, x, z, ry=0):
    with s.at(x, s.h(x, z), z, ry=ry), cheap(s):
        s.m('rug'); s.quad((-1.6, .03, 1.2), (1.6, .03, 1.2), (1.6, .03, -1.2), (-1.6, .03, -1.2), [(0, 0), (1, 0), (1, 1), (0, 1)])
        table_(s, 1.2, .7, .35, ('wood', '#6a4a30'), ('wood', '#5a3a28'))
        for i, (px, pz) in enumerate(((-1.1, 0), (1.1, 0), (0, .85), (0, -.85))):
            with s.at(px, .03, pz, ry=i * .7): s.m('velvet', ['#a0602a', '#6a2a4a', '#2a5a5a', '#8a2a20'][i]); soft(s, 0, 0, 0, .6, .2, .6, .08, 1)
        bottles_(s, -.4, .1, .35, 0, .2); cy(s, 'glow', '#c88040', .35, .35, .1, .05, .12, 6)
    s.solid(x - .6, z - .4, x + .6, z + .4, .4)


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
    s = land('beach', 320, (-32, -14, 32, 26), ('sand', 'late_rock', 'chaparral', 'gravel'), 24, 129, 'summer', seaDir=[0, -1], hills=60, grass=0, neglect=.2, view='beach', viewY=1.2, shore=-22, pier=-1)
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
        for i in range(14): a = i * PI / 7; stack(s, 1.5 * math.cos(a), -.05, 1.5 * math.sin(a), .3, .25, .3, i, ry=a, n=7, rows=3, mat='late_rock', tint=None)
        s.m('bark', '#3a2a20')
        for i in range(8): a = i * PI / 4; s.rod((1.0 * math.cos(a), 0, 1.0 * math.sin(a)), (.1 * math.cos(a + 1), 1.7, .1 * math.sin(a + 1)), .1, 6, .06)
        cy(s, 'glow', '#c04010', 0, 0, 0, .9, .08, 10)
    s.post(fx, fz, 1.8, 1.2)
    s.effect('bonfire', fx, y0 + .2, fz, s=2.6); s.effect('glow', fx, y0 + 1.5, fz, s=9, i=.35, c='#ff8030')
    s.light(fx, y0 + 2.5, fz, '#ff8030', 4.0, 30, 'fire'); s.light(fx + 3, y0 + 3, fz - 3, '#ff9040', 1.5, 18, 'fire')
    for i, (x, z) in enumerate([(-16, 0), (-12, -4), (-2, -3), (6, -2), (12, -1), (16, 10), (10, 16), (-1, 19), (-12, 17), (-18, 10), (-6, 1.5), (20, -3), (24, 6), (26, -2), (-22, 4), (-24, 14), (20, 14), (8, 22), (-8, 22), (-20, -5)]): tiki(s, x, z, i % 3 == 0)
    for i in range(14): tiki(s, -60 + i * 3.2 + r.uniform(-1, 1), r.uniform(-8, 14), False) 
    brazier(s, 7.5, 4.5, True); brazier(s, -14, 6, True); brazier(s, 1, 16.5)
    lowtable(s, -16, 14, .6); lowtable(s, 4, 19, -.2); lowtable(s, 9, 13.5, .4); lowtable(s, -20, 9, 1.2)
    M = [mast(s, *p) for p in ((-20, 12), (-11, 20), (0, 22), (9, 21), (18, 13), (13, 5), (-19, 2), (-11, -1))]
    for i, j in ((0, 1), (1, 2), (2, 3), (3, 4), (4, 5), (0, 6), (6, 7), (1, 3)): festoon(s, M[i], M[j], .9, 16)
    festoon(s, M[5], M[3], 1.0, 18)
    # surfboards stood in the sand
    for i in range(5):
        with s.at(17 + i * .7, y0 - .3, 17 + (i % 2) * .4, ry=.3 + i * .2, rx=-.12), cheap(s):
            s.m('gloss', ['#e8d8b0', '#c84a30', '#3a8a9a', '#e0b040', '#e8e8e0'][i]); s.ball(0, 1.2, 0, .28, 10, 4.4, .12)
    canopy(s, -16, 14, .6); canopy(s, 4, 19, -.2, 6, 4, '#a07a3a'); canopy(s, 15, 15, -.7, 4, 4, '#5a2a4a')
    # bar
    with s.at(11, y0, 8, ry=-1.9), fine(s):
        bx(s, 'late_bamboo', None, -1.5, 0, -.3, 1.5, 1.05, .3); bx(s, 'wood', '#6a4a30', -1.6, 1.05, -.4, 1.6, 1.1, .4)
        for sx in (-1.5, 1.5): cy(s, 'late_bamboo', None, sx, 0, -.3, .05, 2.5, 6)
        s.m('thatch'); s.extrude_x([(-1, 2.3), (1, 2.3), (0, 3.0)], -1.9, 1.9)
        bottles_(s, -1.3, 1.3, 1.1, -.15, .2); s.solid(-1.5, -.3, 1.5, .3, 1.1)
        s.light(0, 2.1, .3, '#ffa050', .8, 8)
    s.light(2, y0 + 3.5, 1.5, '#ffa860', 1.4, 12)  # over the blanket toss
    s.light(-1, y0 + 3, 7, '#ffa860', .8, 10)
    for i, (x, z, a) in enumerate([(-10, 4, .5), (-2.5, 13.5, 2.2), (-10.5, 11, 1.2)]):
        with s.at(x, y0 + .2, z, ry=a), cheap(s): s.m('bark', '#7a6a58'); s.rod((-1.2, 0, 0), (1.2, 0, 0), .22, 8)
    # rocks and the house on the bluff
    for i, x in enumerate(range(-70, 80, 16)):
        if 12 < x < 36: continue
        z = next(zz for zz in range(10, 80) if s.h(x, zz) > 6)
        crag(s, 4, x, 0, z - 1, PI + r.uniform(-.2, .2), (1.1, r.uniform(2.2, 3.2), 1.6), flip=bool(i % 2))
    for i in range(12):
        x = r.uniform(-60, 60); z = r.uniform(25, 31) if abs(x) < 36 else r.uniform(-15, 25)
        if abs(x - 22) < 6: continue
        k = r.uniform(1, 2.4); crag(s, 3, x, s.h(x, z) - .4 * k, z, r.uniform(0, 6), k)
    for i in range(8): stack(s, -60 - i * 6 + r.uniform(-3, 3), -2, -30 - i * 5, r.uniform(3, 7), r.uniform(3, 6), r.uniform(5, 12), 50 + i, n=12, rows=7, mat='late_rock', tint=None)
    for x, z in ((-26, 20), (-23, 24), (28, 20), (-4, 26), (12, 25), (-30, 8)): s.tree('palm', x, z, r.uniform(.9, 1.3), solid=False)
    hx, hz = 30, 62; hy = s.h(hx, hz)
    with s.at(hx, hy - 1, hz, ry=PI + .3), cheap(s):
        cb(s, 'late_concrete', '#a8a094', 0, -6, 0, 26, 10, 12); cb(s, 'late_concrete', '#b8b0a4', 4, 4, -2, 16, 4, 10); cb(s, 'late_concrete', '#a8a094', 0, 4, 1, 28, .5, 15)
        for i in range(12): LA.glaze(s, -11 + i * 2, 1, 2, 2.8, 6.02, i % 5 != 3, 12 + i % 4, c=col('#ffc080'))
        for i in range(7): LA.glaze(s, -2 + i * 2, 4.8, 2, 2.8, 3.02, True, 12 + i % 4, c=col('#ffc080') * .8)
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
    cam(s, 'wide', (12, 3.2, -8), (-5, 2.4, 10), 50)
    cam(s, 'toss', (2.3, 1.25, 4.4), (2, 6, 4), 70)
    cam(s, 'host', (5, 2.4, 5.5), (-3, 2.3, 10), 40)
    return s


# ------------------------------------------------------------------ roadside
def roadside():
    s = ground('roadside', 500, (-40, -16, 40, 14), ('tarmac', 'drygrass', 'chaparral', 'gravel'), 25, 129, neglect=.6, view='la', viewDir=[1, -.3], roadw=20)
    r = random.Random(6)
    s.paint(1, sstep(12, 16, np.abs(s.Z))); s.paint(2, sstep(.5, .65, fbm(s.X, s.Z, .05, 3, 4)) * sstep(14, 18, np.abs(s.Z)))
    LA.street(s, [(-250, 0), (250, 0)], 20, 0, 4, 'road', step=12)
    for o in (-7.6, 7.6): stripe(s, -250, o - .07, 250, o + .07, y=.055)
    s.m('gravel', '#8a8478'); flat(s, -250, 10, 250, 13.5, .03); flat(s, -250, -13.5, 250, -10, .03)
    for i, x in enumerate(range(-220, 240, 40)):
        sg = 1 if i % 2 else -1; cobra(s, x + 10, sg * 13.2 if sg > 0 else -11, PI if sg > 0 else 0, abs(x) < 80, '#ffa040', 9, 3.0, 30)
    s.light(0, 7, 9, '#ffb060', 1.4, 22)
    post_sign(s, 'malibu', 12, 11.5, -PI / 2 + .5, 2.6, 2.4)
    LA.bench_stop(s, -14, 12.5, PI, 'INJURED?\nCALL\n555-OUCH'); s.light(-13, 1.6, 11.5, '#c8d8ff', .6, 7)
    with s.at(-6.5, 0, 13), cheap(s): cy(s, 'metal', '#3a4a3a', 0, 0, 0, .3, .9, 10)
    model(s, 'late_trashbag', -5.8, .03, 13.2); model(s, 'late_utilbox', 27, 0, 13.2, PI)
    LA.guardrail(s, [(x, 13.8) for x in range(30, 120, 6)])
    LA.roadsign(s, 70, 12.5, -PI / 2, 'SANTA MONICA  9\nLOS ANGELES  24', 4.5, 2, 2.2)
    names = ['SURF MOTEL', 'BAIT & TACKLE', 'LIQUOR', 'GAS · FOOD', 'SEA BREEZE INN', 'DONUTS', 'TACOS']
    for i, x in enumerate(range(-200, 220, 42)):
        xx = x + r.uniform(-6, 6)
        with s.at(xx, 0, -34 - r.uniform(0, 6)):
            if i % 3 == 2: LA.apartments(s, 20, 12, 2, lit=.6, lod=0 if abs(x) < 60 else 1, cars=0, name='Sea Breeze', solid=False)
            else: LA.storefront(s, r.uniform(14, 22), 12, 5, name=names[i % 7], lit=r.random() < .8, lod=0 if abs(x) < 70 else 1, signs=True, solid=False)
        if abs(x) < 100:
            s.light(xx, 3, -24, '#ffc890', 1.2, 18)
            bays = LA.lot(s, xx - 10, -27, xx + 10, -15, 1, stops=False)
            for bx_, bz, ry in bays:
                if r.random() < .3: parkcar(s, bx_, bz, ry, r, abs(x) < 30)
    with s.at(-40, 0, -14.3), cheap(s):
        cy(s, 'metal', '#555555', 0, 0, 0, .2, 8, 8); cb(s, 'paint', '#1a2a4a', 0, 8, 0, 5, 2, .4)
    LA.lettering(s, 'VACANCY', -40, 9, -14.08, 0, 4.6, 1.6, '#1a2a4a', '#ff5040', 'neon'); s.effect('glow', -40, 9, -13.8, s=8, i=.4, c='#ff4030', night=1)
    board(s, 'billboard2', 45, -18, -.3, 14, 8)
    LA.billboard(s, 110, 22, -1.1, 14, 4.5, 8); LA.billboard(s, -120, 22, 1.1, 14, 4.5, 8)
    LA.wires(s, [(x, 15.5) for x in range(-240, 250, 40)], 12)
    palms(s, [(r.uniform(-220, 220), r.choice([-1, 1]) * r.uniform(18, 45) if r.random() < .5 else r.uniform(17, 40)) for _ in range(30)], (14, 22), 5)
    palms(s, [(r.uniform(-240, 240), -r.uniform(50, 150)) for _ in range(30)], (15, 24), 6, far=True)
    for i in range(60): s.tree(r.choice(['scrub', 'scrub', 'oleander', 'agave']), r.uniform(-150, 150), r.uniform(16, 40), r.uniform(.8, 1.4), solid=False)
    for i in range(20): s.tree('eucalyptus', r.uniform(-200, 200), r.uniform(40, 80), r.uniform(1, 1.4), solid=False)
    for i in range(16):
        with s.at(r.uniform(-230, 230), 0, -r.uniform(70, 200), ry=r.choice([0, PI / 2])): LA.apartments(s, 24, 16, r.choice([3, 4, 5]), lod=1, solid=False)
    for i in range(50):  # far lights strung along the coast
        s.effect('glow', r.uniform(-600, 600), r.uniform(2, 30), r.uniform(-500, -260), s=r.uniform(4, 9), i=.5, c=r.choice(['#ffa040', '#ffd090', '#c0d0ff']), night=1)
    A(s, 'taxi', 0, 8.6, ry=E); A(s, 'start', -.5, 11, ry=E); A(s, 'drop', .5, 10.8, ry=2.6); A(s, 'cabbie', 1.2, 10.2, .5, 10.8)
    A(s, 'sign', 10.2, 10.8, 12, 11.5); A(s, 'stop', -13.5, 10.8, ry=0); A(s, 'onward', 22, 11.2, ry=E)
    cam(s, 'road', (-8, 1.2, 12.5), (20, 1.0, 6), 45)
    cam(s, 'low', (6, .5, 9.8), (-20, .8, 5.5), 40)
    return s


# ------------------------------------------------------------------ cliff
def resample(P, step):
    P = np.asarray(P, float); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    t = np.linspace(0, d[-1], max(2, int(d[-1] / step) + 1)); return np.c_[np.interp(t, d, P[:, 0]), np.interp(t, d, P[:, 1])], t


def inside(x, z, poly):
    """Even-odd test of points against a polygon."""
    x, z = np.broadcast_arrays(np.asarray(x, float), np.asarray(z, float)); out = np.zeros(x.shape, bool)
    for (ax, az), (bx_, bz) in zip(poly, np.roll(poly, -1, 0)):
        if az == bz: continue
        out ^= ((az > z) != (bz > z)) & (x < ax + (z - az) * (bx_ - ax) / (bz - az))
    return out


def cliff():
    """A gravel ledge on a rocky headland. The sea lies north (-Z); a bank of rock rises behind the speakers."""
    TOP = 22.
    s = land('cliff', 256, (-20, -22, 12, 30), ('chaparral', 'late_trail', 'lawn', 'drygrass'), 26, 257, 'summer', seaDir=[0, -1], hills=18, grass=.7, grassH=1.3,
             grassCol=[.3, .26, .13], sun=[40, 250], neglect=.1, nodress=1)
    r = random.Random(12)
    # the brink, walked with the sea on the right (west to east would put it left, so walk east to west)
    brink = [(150, 40), (110, 30), (80, 34), (60, 22), (44, 14), (34, 2), (26, -4), (18, -6), (12, -12), (8, -17), (5, -20.5), (2, -20.2), (-1, -19.6), (-4, -20.4), (-7, -21.5),
             (-10, -19), (-12.5, -14), (-13, -8), (-14.5, -2), (-17, 4), (-22, 9), (-30, 12), (-42, 10), (-55, 18), (-70, 30), (-90, 34), (-115, 46), (-150, 60)]
    B = spline(brink, 6)
    poly = np.vstack([B, [(-200, 60), (-200, 300), (200, 300), (200, 40)]])
    path = [(-4, 60), (-6, 40), (-7.5, 26), (-8.5, 14), (-8.6, 4), (-8.2, -4), (-6.8, -9.5), (-4, -12.6), (-1, -14.2), (0, -15.5)]
    P = spline(path, 8)
    L0 = (0, -15.2)  # middle of the ledge

    def top(x, z):
        x, z = np.asarray(x, float), np.asarray(z, float)
        # the hill climbs inland; a shoulder of rock stands behind the ledge
        hill = np.maximum(0, z - 8) * .13 + np.maximum(0, z - 40) * .1
        bank = 2.3 * sstep(-9.6, -8.2, z + .4 * np.sin(x * .7)) * sstep(-5.4, -4.2, x + .3 * np.sin(z)) * (1 - sstep(9, 18, x))
        bank = bank * (1 - .6 * sstep(2, 14, z))
        rough = (fbm(x, z, .12, 3, 7) - .5) * 1.6
        return TOP + hill + bank + rough

    def pathh(x, z): return TOP + np.maximum(0, np.asarray(z, float) - 2) * .13

    X, Z = s.X, s.Z
    dist = pdist(X, Z, B[::2]); E_ = np.where(inside(X, Z, poly), dist, -dist)
    pd = pdist(X, Z, P[::2]); ld = np.hypot((X - L0[0]) / 1.15, Z - L0[1])
    H = top(X, Z)
    kp = 1 - sstep(1.3, 3.6, pd); H = H * (1 - kp) + pathh(X, Z) * kp
    kl = 1 - sstep(4.6, 6.0, ld); H = H * (1 - kl) + TOP * kl
    H = H - (1 - sstep(0, 3, E_)) * .5 * (1 - kl)
    # below the brink the ground falls away behind the rock face, then shelves out under the surf
    fall = sstep(-3.2, -.6, E_)
    shelf = -np.clip((-E_ - 7) * .09, 0, 8) + .3 * (fbm(X, Z, .1, 2, 3) - .5) + .6
    s.Hm = np.where(E_ > -.6, H, shelf + (H - shelf) * fall ** 2); s.ground = s.h

    nz = fbm(X, Z, .25, 3, 9) - .5
    s.paint(3, sstep(.45, .62, fbm(X, Z, .09, 3, 4)) * .9)
    s.paint(3, (1 - sstep(2, 5, pd)) * .6)
    s.paint(2, sstep(.5, .66, fbm(X, Z, .14, 3, 11)) * .7 * sstep(1, 3, E_))
    s.paint(2, (1 - sstep(3, 9, E_ + nz * 4)) * sstep(0, 2, E_) * .45)
    s.paint(1, np.maximum(1 - sstep(.9, 1.7, pd + nz * 1.2), 1 - sstep(3.6, 4.8, ld + nz * 1.5)))
    s.water.append(dict(r=[-1400, -1400, 1400, 400], y=0, sea=1, wave=.7, c='#1a6a84', flow=[0, 1]))

    # walkable ground: the coarse collision field is too blunt near the edge
    s.floor(-4.5, -19.5, 4.5, -11, TOP)
    Q, _ = resample(P, 2.5)
    for (ax, az), (bx_, bz) in zip(Q, Q[1:]):
        if az > 34 or az < -12.5: continue
        L = math.hypot(bx_ - ax, bz - az)
        with s.at((ax + bx_) / 2, 0, (az + bz) / 2, ry=face_to(ax, az, bx_, bz)):
            s.floor(-1.6, -L / 2 - .3, 1.6, L / 2 + .3, float(pathh(ax, az)), float(pathh(bx_, bz)))
            for sg in (-1, 1): s.solid(sg * 1.9, -L / 2 - .4, sg * 2.6, L / 2 + .4, 1)
    ring = [(-7.6, -12.2), (-5.2, -14.6), (-3.6, -17.6), (-1.5, -18.6), (1.5, -18.8), (2.6, -17.5), (2.8, -14.5), (2.4, -12.2), (0, -11.8), (-2.6, -11.6), (-4.8, -9.4)]
    for (ax, az), (bx_, bz) in zip(ring, ring[1:]):
        L = math.hypot(bx_ - ax, bz - az)
        with s.at((ax + bx_) / 2, 0, (az + bz) / 2, ry=face_to(ax, az, bx_, bz)): s.solid(-.3, -L / 2 - .3, .3, L / 2 + .3, 1)

    # the cliff itself
    near_ = lambda p: math.hypot(p[0], p[1] + 10) < 45
    Bf, _ = resample(B, 1.0); Bc, _ = resample(B, 4.0)
    idx = [i for i, p in enumerate(Bf) if near_(p)]; i0, i1 = idx[0], idx[-1]
    def wall_(Q, rows, amp, seed, tile=1.):
        Q = Q[(np.abs(Q[:, 0]) < 127)]
        T = nrm(np.gradient(Q, axis=0)); Nn = np.c_[-T[:, 1], T[:, 0]]
        tp = np.array([s.h(*(p - n * 1.2)) for p, n in zip(Q, Nn)]) + .05
        cragwall(s, Q - Nn * .5, tp, -1.5, lean=6.5, rows=rows, amp=amp, seed=seed, lip=1.4, tile=tile)
    wall_(Bf[i0:i1 + 1], 26, 1.5, 3)
    d0 = np.argmin(np.linalg.norm(Bc - Bf[i0], axis=1)); d1 = np.argmin(np.linalg.norm(Bc - Bf[i1], axis=1))
    wall_(Bc[:d0 + 2], 10, 2.2, 5, 1.6); wall_(Bc[d1 - 1:], 10, 2.2, 6, 1.6)

    g = lambda x, z: s.h(x, z)
    def stone(x, z, sc=1, ry=None, sink=.25, sy=1.):
        crag(s, 3, x, g(x, z) - sink * sc, z, r.uniform(0, 6.28) if ry is None else ry, (sc, sc * sy, sc))

    # the bank behind the speakers: one long ridge of rock, broken up with nearer faces
    crag(s, 4, 3.0, TOP - .7, -9.0, PI + .05, (.85, .5, .7))
    crag(s, 1, -1.8, TOP - .6, -9.6, PI + .15, (.8, .85, .7), wrap=.5)
    crag(s, 2, 2.6, TOP - .5, -10.4, PI - .2, (1.4, 1.2, 1.1), flip=True, wrap=.6)
    crag(s, 1, -5.6, TOP - .5, -6.5, -PI / 2 - .5, (.8, .85, .7), flip=True, wrap=.5)
    for i, (x, z, k) in enumerate([(-5.3, -3.6, 1.3), (-5.0, -0.6, 1.6), (-5.4, 2.6, 1.2), (-4.9, 5.4, 1.5)]): crag(s, 3, x, TOP - .6, z, i * 1.9, (k, k * 1.05, k))
    # the tall crag east of the ledge
    outcrop(s, 4.3, TOP, -18.0, 3.8, -1.1, 4)
    crag(s, 1, 5.4, TOP - .7, -14.0, -1.0, (.9, 1.0, .8), wrap=.6)
    crag(s, 3, 7.2, TOP - 4, -15.5, 1.0, (2.6, 3.6, 3.2))
    crag(s, 4, 9.5, TOP - 7, -16, PI / 2 + .6, (.6, 1.4, 1.0))
    stone(3.5, -14.6, .5, 1.0)
    # low rocks west of the ledge
    stone(-3.9, -18.6, .8, .6, .3, .8); stone(-5.6, -18.0, 1.0, 2.0, .3, .85); stone(-7.4, -16.4, .8, 4.0, .3, .7)
    stone(-2.6, -19.6, .45, 5.0, .4, .7)
    for i, x in enumerate((-1.4, -.2, 1.0, 2.2)): crag(s, 3, x, TOP - .75, -19.9 - .2 * (i % 2), i * 1.7, (.75, .55, .6))
    crag(s, 3, -8.4, TOP - 1.0, -19.6, 2.6, (1.2, 1.3, 1.2))
    # the great rock beside the path
    outcrop(s, -5.0, g(-6.8, 9) - .2, 9.0, 3.8, -1.0, 7)
    for x, z, k in [(-11.2, 10, .7), (-11.6, 3, .9), (-11.3, -3, .6), (-11.0, -8.5, .8), (-10.8, 17, .8), (-5.6, 16, .7), (-5.2, 21, .9), (-10.6, 23, .6), (-9.8, -13.5, .7)]: stone(x, z, k, sy=.75)
    for x, z, k in [(1, -3, .8), (6, -5, 1.0), (8, 3, .9), (-1, 5, .7), (12, 0, 1.2), (4, 12, .8)]: stone(x, z, k, sy=.7)
    # slabs on the brink further off, and stacks in the surf
    for i in range(0, len(Bf), 14):
        p = Bf[i]
        if 8 < math.hypot(p[0], p[1] + 12) < 48:
            T = Bf[min(i + 1, len(Bf) - 1)] - Bf[max(i - 1, 0)]; Nn = np.array([-T[1], T[0]]) / np.linalg.norm(T)
            q = p + Nn * 3.2; crag(s, 4, q[0], r.uniform(0, 5), q[1], math.atan2(Nn[0], Nn[1]), (.9, 2.2, 1.4), flip=bool(i % 28), wrap=.3)
    for i, (x, z, a, h) in enumerate([(-24, -30, 4, 9), (-30, -24, 2.5, 5), (22, -30, 3, 6), (48, -14, 6, 16), (-60, -8, 7, 14), (8, -34, 2, 2.5), (-12, -36, 2.5, 3)]):
        stack(s, x, -2, z, a, a * .8, h + 2, 20 + i, ry=i, n=14, rows=8, taper=.4)
    for i in range(16):
        p = Bf[r.randrange(len(Bf))]
        if abs(p[0]) < 120: stack(s, p[0] + r.uniform(-4, 4), -1.5, p[1] - r.uniform(8, 16), r.uniform(1.5, 4), r.uniform(1.5, 3.5), r.uniform(2, 5), 40 + i, n=10, rows=5)
    # a far headland reaching out to the west
    for i in range(7): stack(s, -150 - i * 45, -5, 40 - i * 38, 40, 30, 40 - i * 3, 60 + i, n=14, rows=6, taper=.3, amp=.2, tile=4)

    # grass and scrub
    def clear(x, z, m=1.6):
        return float(pdist(x, z, P[::3])) > m and math.hypot((x - L0[0]) / 1.15, z - L0[1]) > 3.6 + m * .6 and s.h(x, z) > TOP - 1.5
    pts, pts2 = [], []
    while len(pts) < 700:
        x, z = r.uniform(-22, 18), r.uniform(-22, 34)
        if not clear(x, z, 1.2): continue
        (pts if float(fbm(x, z, .09, 3, 4)) > .45 or r.random() < .4 else pts2).append((x, g(x, z), z))
    tufts(s, pts, .5, ('#b8a078', '#a89468', '#c0ac84', '#98906a'), 6, 1, (.1, .35), .014)
    tufts(s, pts2, .35, ('#6e7a40', '#80804c', '#5e6c38'), 6, 2, (.1, .3), .016)
    ok = lambda x, z: clear(x, z, 2.6) and not (-4 < x < 5 and -12 < z < -5)
    s.scatter('scrub', 60, (-50, -22, 50, 80), ok, (.5, 1.1), 3, False)
    s.scatter('iceplant', 80, (-20, -22, 20, 40), lambda x, z: clear(x, z, 1.8), (.7, 1.3), 1.5, False)
    for x, z, k in [(-2.5, -6.8, .9), (3.0, -7.0, .7), (-11.8, 6, .7), (9, -4, 1.0), (-16, 12, 1.1), (-6.5, -19.5, .6)]: s.tree('scrub', x, z, k, solid=False)
    s.tree('hawthorn', -24, 22, 1.1, solid=False); s.tree('hawthorn', -30, 26, 1.3, solid=False)
    with s.on(-6.2, 24, .3), cheap(s):  # a weathered marker post
        cb(s, 'wood', '#6a5a48', 0, -.3, 0, .14, 1.4, .14); cb(s, 'wood', '#7a6a58', 0, .8, .08, .6, .25, .04)

    A(s, 'start', -7.6, 25, ry=N); A(s, 'walter0', -7.9, 22.5, ry=N); A(s, 'bend', -8.5, 2, ry=N); A(s, 'arrive', -1.6, -13.6, ry=N)
    A(s, 'walter', .35, -17.0, ry=N - .12); A(s, 'dude', -.75, -15.5, -.2, -22)
    A(s, 'face2', -.62, -16.1, .62, -16.3); A(s, 'face1', .62, -16.3, -.62, -16.1); A(s, 'hug', 0, -16.2, ry=0); A(s, 'can', -1.5, -15.0, ry=.4)
    c = lambda n, e, a, fov, **k: cam(s, n, (e[0], TOP + e[1], e[2]), (a[0], TOP + a[1], a[2]), fov, **k)
    cam(s, 'path', (-8.0, g(-8, 20) + 1.7, 20), (-8.2, g(-8.4, 6) + .6, 6), 45)
    cam(s, 'headland', (-22, TOP + 13, 14), (-3, TOP - 3, -15), 40)
    c('low', (.9, 1.0, -19.5), (0, 1.5, -16.6), 38, dof=.3)
    c('walter', (.6, 1.45, -19.4), (.25, 1.6, -17.0), 27, dof=.4)
    c('dude', (-.72, 1.5, -17.6), (-.75, 1.55, -15.5), 30, dof=.5)
    c('behind', (.7, 2.05, -15.4), (.75, 1.05, -19.5), 42, dof=.3)
    c('scatter', (-2.9, 1.5, -17.9), (-.1, 1.45, -16.3), 42, dof=.2)
    c('two', (-.4, 1.15, -12.0), (.25, 1.15, -16.2), 40, dof=.2)
    c('wide', (-.7, 1.3, -11.4), (.2, 1.15, -16.2), 46, dof=0)
    return s
