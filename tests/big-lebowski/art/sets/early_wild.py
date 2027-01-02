"""The tumbleweed's road to the sea: scrub hills above the basin (`desert`), then a night boulevard
that runs out onto the sand (`early_shore`). Both courses run toward -Z."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../own/early'))
from furn import *
import lakit as LA

SETS = {}


def course(s, P, half, r, kinds, every=(14, 22), start=30, stop=30, picks=12):
    """Lays obstacles and gusts along a course. Obstacles: [d, off, kind, radius, height]; gusts: [d, off]."""
    P = np.asarray(P, float); D = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; L = D[-1]
    obs, gusts = [], []
    d, side = start, 1
    while d < L - stop:
        k, rad, h = r.choice(kinds)
        if k in ('log', 'kerb'): obs.append([round(d, 1), round(r.uniform(-1, 1), 1), k, rad, h])
        else:
            side = -side if r.random() < .75 else side
            obs.append([round(d, 1), round(side * r.uniform(.8, half - 1.2), 1), k, rad, h])
        d += r.uniform(*every)
    for i in range(picks):
        d = start - 10 + (L - start - stop + 10) * (i + .5) / picks
        off = math.sin(i * 1.3) * (half - 2)
        for o in obs:
            if abs(o[0] - d) < 6 and o[2] not in ('log', 'kerb') and abs(o[1] - off) < 2.5: off = -math.copysign(half - 2, o[1])
        gusts.append([round(d, 1), round(off, 1)])
    s.paths['run'] = [[round(float(a), 2), round(float(b), 2)] for a, b in P]
    s.extra['run'] = dict(half=half, obs=obs, gusts=gusts)
    return D


@reg
def desert():
    SIZE = 320
    s = land('desert', SIZE, (-60, -150, 60, 150), ('chaparral', 'path', 'drygrass', 'sand'), 21, 129, grass=1, grassH=.9, grassCol=[.3, .24, .15], gtint=[1.15, 1.1, 1.05], view='hills', viewDir=[0, -1], viewY=0, viewDrop=140, viewFog=1.4, nodress=1)
    r = s.rng
    cx = lambda z: 14 * np.sin(z / 48.) + 6 * np.sin(z / 21. + 1)
    # down a hidden gully, up over a saddle that reveals the city, then down to the overlook and the cliff
    PZ = [170, 150, 60, 30, 0, -12, -60, -122, -135, -165]; PY = [64, 58, 40, 38, 44, 44, 26, 8, 4, -40]
    def base(z):
        z = np.asarray(z, float); out = np.zeros_like(z)
        for k in (-8, -4, 0, 4, 8): out = out + np.interp(-(z + k), [-q for q in PZ], PY)
        return out / 5
    def H(x, z):
        o = np.abs(x - cx(z)); n = fbm(x, z, .02, 4, 3) - .5; n2 = fbm(x, z, .09, 3, 8) - .5
        side = sstep(6, 50, o); gully = sstep(-40, 20, z)
        ridge = side * (8 + 18 * n + 22 * gully) * (1 - sstep(-100, -140, z)) + side * 5
        cut = np.abs(fbm(x, z, .05, 3, 12) - .5) * 2  # runnels worn into the banks
        ridge = ridge + 30 * sstep(145, 160, z) + 12 * sstep(120, 160, z) * side
        return base(z) + ridge - cut * 9 * side + n2 * (.5 + 4 * side) + 1.0 * sstep(5.5, 11, o + n2 * 4)
    s.shape(H)
    o = np.abs(s.X - cx(s.Z))
    s.paint('drygrass', .9 * sstep(.35, .6, fbm(s.X, s.Z, .05, 3, 9)))
    s.paint('path', .75 * (1 - sstep(1.0, 4.5, o + (fbm(s.X, s.Z, .2, 2, 1) - .5) * 7)))
    s.paint('sand', .45 * (1 - sstep(0, 6, o)) * sstep(.35, .6, fbm(s.X, s.Z, .1, 2, 4)))
    zs = np.arange(140, -121, -5.); P = np.c_[cx(zs), zs]
    course(s, P, 5.0, r, [('rock', .9, 1.0), ('rock', .9, 1.0), ('bush', .8, 1.0), ('log', 1.4, .35), ('yucca', .6, 1.5)], (16, 24), 35, 40, 12)
    # planting
    def near(x, z): return abs(x - float(cx(z)))
    n = 0
    while n < 2200:
        z = r.uniform(-150, 158); off = (r.random() ** 2.2) * 90 + 6.2; x = float(cx(z)) + off * r.choice((-1, 1))
        if abs(x) > 158: continue
        k = r.random(); kind = 'scrub' if k < .9 else 'yucca' if k < .96 else 'agave'
        t = r.uniform(.8, 1.25)
        s.tree(kind, x, z, r.uniform(.6, 1.5) if kind == 'scrub' else r.uniform(.8, 1.3), solid=False, col=[round(t * 1.1, 2), round(t, 2), round(t * .85, 2)] if kind == 'scrub' else None); n += 1
    # low brush crowding the edges of the wash
    for i in range(700):
        z = r.uniform(-125, 155); off = r.uniform(5.6, 14); x = float(cx(z)) + off * r.choice((-1, 1)); t = r.uniform(.9, 1.4)
        s.tree('scrub', x, z, r.uniform(.3, .7) if off < 7 else r.uniform(.5, 1.1), solid=False, col=[round(t * 1.2, 2), round(t, 2), round(t * .75, 2)])
    for i in range(260):
        z = r.uniform(-118, 150); x = float(cx(z)) + r.uniform(-6, 6)
        s.tree('scrub', x, z, r.uniform(.12, .24), solid=False, col=[1.4, 1.15, .8])
    for i in range(500):
        x, z = r.uniform(-158, 158), r.uniform(-150, 158)
        if near(x, z) > 60: s.tree('scrub', x, z, r.uniform(1.4, 2.6), solid=False)
    for i in range(26):
        z = r.uniform(-110, 150); x = float(cx(z)) + r.uniform(7, 30) * r.choice((-1, 1))
        s.put(r.choice(['early_boulder', 'early_boulder2']), x, z, r.uniform(0, 6), r.uniform(.7, 1.6), dy=-.15, solid=False)
    for i in range(40):
        z = r.uniform(-110, 150); x = float(cx(z)) + r.uniform(12, 45) * r.choice((-1, 1))
        s.put(r.choice(['early_boulder', 'early_boulder2']), x, z, r.uniform(0, 6), r.uniform(1.5, 3.5), dy=-.5, solid=False)
    for i in range(70):
        z = r.uniform(-115, 145); x = float(cx(z)) + r.uniform(3.5, 8) * r.choice((-1, 1))
        s.put('early_rocks', x, z, r.uniform(0, 6), r.uniform(1, 2), dy=-.03, solid=False)
    for z, off in ((110, 14), (60, -16), (-20, 18), (-60, -16), (-100, 13)):
        s.tree('joshua', float(cx(z)) + off, z, r.uniform(.9, 1.2), solid=False)
    # an old ranch fence and a power line crossing the slope
    for i in range(22):
        z = -10 - i * 5; x = float(cx(z)) - 9; y = s.h(x, z)
        s.m('wood', '#6a5a48'); s.rod((x, y - .3, z), (x + r.uniform(-.1, .1), y + 1.1, z), .07, 5)
        if i:
            s.m('metal', '#555555')
            for hh in (.5, .95): s.rod((px, py + hh, pz), (x, y + hh, z), .008, 3, caps=False)
        px, py, pz = x, y, z
    # the overlook: a low stone wall and a coin telescope
    ex = float(cx(-120))
    for i in range(14):
        a = -1.2 + i * (2.4 / 13)
        if abs(a) < .25: continue
        x, z = ex + math.sin(a) * 9, -118 - math.cos(a) * 9
        with s.on(x, z, -a): s.m('drystone', '#8a7a68'); s.box(-.9, -.5, -.3, .9, .6, .3, skip='d')
    with s.on(ex + 4, -124, PI):
        s.m('metal', '#3a5a6a'); s.cyl(0, 0, 0, .08, 1.1, 8); soft(s, -.2, 1.1, -.25, .2, 1.4, .25, .06)
    A(s, 'start', float(cx(140)), 140, ry=N); A(s, 'edge', ex, -120, ry=N)
    y0 = s.h(float(cx(140)), 140); y1 = s.h(ex, -120)
    cam(s, 'open', (float(cx(140)) + 1.5, y0 + .6, 136), (float(cx(140)), y0 + .5, 140), 50)
    cam(s, 'vista', (ex, y1 + 6, -112), (ex, y1 - 40, -500), 55)
    s.extra['run']['crest'] = 155
    return s


# ------------------------------------------------------------------ boulevard to the beach
def carwash(s):
    """A hand car wash: a lit canopy over a tunnel, with a tall sign."""
    with s.use('stucco', '#e0d8c8'):
        bx(s, -5, 0, -8, -4.4, 4, 8); bx(s, 4.4, 0, -8, 5, 4, 8); bx(s, -5.4, 4, -8.4, 5.4, 5, 8.4)
    with s.use('paint', '#2a6ab0'): bx(s, -5.45, 4.3, -8.45, 5.45, 4.7, 8.45)
    with s.use('glow', '#e8f4ff'):
        for z in range(-6, 8, 3): qb(s, -3.5, 3.95, z - .2, 3.5, 4, z + .2)
    with s.use('tile', '#c8d8e0'):
        for sx in (-1, 1): s.face([(sx * 4.38, 0, -8), (sx * 4.38, 0, 8), (sx * 4.38, 3, 8), (sx * 4.38, 3, -8)], (-sx, 0, 0))
    for i, z in enumerate((-4, 0, 4)):
        for sx in (-1, 1):
            with s.use('cloth', ['#c03030', '#3060c0', '#e0b020'][i]): s.cyl(sx * 2.6, .3, z, .7, 2.6, 10)
    with s.use('concrete', '#8a8a88'): qb(s, -6, -.1, -10, 6, .04, 10, 'd')
    s.light(0, 3.5, 0, '#d8ecff', 2.5, 18)
    with s.at(7, 0, 9):
        with s.use('metal', '#888888'): s.cyl(0, 0, 0, .2, 7, 8)
        with s.use('paint', '#f0ece0'): bx(s, -2.6, 6, -.25, 2.6, 9, .25)
        for ry, z in ((0, .27), (PI, -.27)): LA.lettering(s, 'SUDS CITY\nHAND WASH', 0, 7.5, z, ry, 5, 2.8, '#f4f0e4', '#c02020', 'shop', True)
    s.solid(-5, -8, 5, 8, 5)


def lifeguard(s, c='#6aa8c8'):
    with s.use('wood', '#8a7a68'):
        for sx in (-1, 1):
            for sz in (-1, 1): s.rod((sx * 1.2, -.5, sz * 1.2), (sx * 1.1, 2, sz * 1.1), .1, 6)
        bx(s, -1.6, 2, -1.6, 1.6, 2.15, 2.2)
        s.beam((0, 2.05, 2.2), (0, -.1, 7), 1.2, .1)
    with s.use('paint', c): bx(s, -1.3, 2.15, -1.3, 1.3, 4.3, 1.3)
    with s.use('window', '#1a2028'): qb(s, -1.0, 3.1, 1.3, 1.0, 3.9, 1.32); qb(s, 1.3, 3.1, -1, 1.32, 3.9, 1); qb(s, -1.32, 3.1, -1, -1.3, 3.9, 1)
    with s.use('paint', '#f0f0e8'): s.extrude([(-1.8, 4.25), (1.8, 4.25), (0, 5.0)], -1.7, 2.3)


@reg
def early_shore():
    SIZE = 384
    END, SHORE = -95., -150.   # where the street stops; the waterline
    s = land('early_shore', SIZE, (-30, -175, 30, 185), ('tarmac', 'sand', 'soil', 'drygrass'), 33, 129, grass=0, view='beach', viewDir=[0, -1], shore=SHORE, viewY=0, neglect=.6, seaDir=[0, -1])
    r = s.rng
    def H(x, z):
        fall = -np.maximum(0, (END - 8) - z) * .055
        dune = (fbm(x, z, .08, 3, 2) - .5) * .5 * sstep(END - 8, END - 20, z) * (1 - sstep(SHORE + 15, SHORE, z))
        return np.maximum(fall + dune, -8)
    s.shape(H)
    SEA = (SHORE - (END - 8)) * .055
    s.paint('sand', sstep(END - 4, END - 8, s.Z))
    s.water.append(dict(r=[-192, -192, 192, SHORE + 12], y=round(SEA, 2), c='#1c3a44', wave=.35, sea=1))
    Z0 = 190.; W = 16
    X1, X2 = 90., -10.   # cross streets
    gaps = [(Z0 - c - 7, Z0 - c + 7, 0) for c in (X1, X2)]
    LA.street(s, [(0, Z0), (0, END)], W, 4, 4, 'road', gaps=gaps, cross=[Z0 - c + e for c in (X1, X2) for e in (-10, 10)], park=False)
    for c in (X1, X2):
        for sx in (-1, 1): LA.street(s, [(sx * W / 2, c), (sx * 190, c)], 14, 3, 2, None)
    # promenade at the end of the street
    s.m('sidewalk', '#b8b0a4'); s.box(-190, -.2, END - 6, 190, .14, END, skip='d'); s.floor(-190, END - 6, 190, END, .14)
    s.m('concrete', '#a8a49c')
    for sx in (-1, 1): s.box(sx * 7, 0, END - 6.4, sx * 190, .7, END - 6, skip='d')
    for x in (-6, -3, 3, 6):
        s.m('concrete', '#b0aca4'); s.cyl(x, .1, END - .3, .18, .8, 10)
    # buildings down both sides
    names = ['LIQUOR', 'DONUTS', 'MOTEL', 'VIDEO', 'TACOS', 'PAWN', 'LAUNDRY', 'BURGERS', 'SURF SHOP', 'BAIL BONDS', 'PIZZA', 'DELI', 'COCKTAILS', 'THRIFT']
    k = 0
    for sx in (-1, 1):
        z = 185.
        while z > END + 14:
            w = r.uniform(12, 20); c = z - w / 2
            hit = [q for q in (X1, X2) if abs(c - q) < w / 2 + 11]
            if hit: z = hit[0] - 12; continue
            if c - w / 2 < END + 4: break
            ry = -sx * PI / 2; k += 1
            if sx > 0 and 100 < c < 135:
                with s.on(sx * 26, c, ry): carwash(s)
            elif r.random() < .2:
                with s.on(sx * (12.5 + 8), c, ry): LA.apartments(s, w - 1, 14, r.choice([3, 4]), seed=k, lit=.6)
            elif r.random() < .15:
                with s.on(sx * (12.5 + 10), c, ry): LA.warehouse(s, w - 1, 18, 7, seed=k, lit=.5, docks=1)
            else:
                with s.on(sx * (12.3 + 7), c, ry): LA.storefront(s, w - .5, 14, r.uniform(4.5, 7), name=names[k % len(names)], style=r.choice(['old', 'old', 'strip']), seed=k, lit=.85, neon=r.random() < .5)
            z -= w
        for c in (X1, X2):
            for i in range(4):
                for e in (-1, 1):
                    with s.on(sx * (40 + i * 18), c + e * 17, PI if e > 0 else 0): LA.storefront(s, 16, 12, 5, seed=100 + i + int(c), lit=.7, lod=1)
    for i, z in enumerate(range(175, int(END), -28)):
        sx = 1 if i % 2 else -1
        if min(abs(z - X1), abs(z - X2)) < 12: continue
        LA.lamppost(s, sx * 8.6, z, -sx * PI / 2, 8.5, True, '#ffb060', dy=.14)
        LA.lamppost(s, -sx * 8.6, z - 12, sx * PI / 2, 8.5, False, '#ffb060', dy=.14) if min(abs(z - 12 - X1), abs(z - 12 - X2)) > 12 else None
    for c in (X1, X2):
        LA.signal(s, -8.8, c - 8, 0, 7, 'green'); LA.signal(s, 8.8, c + 8, PI, 7, 'red')
        LA.streetsign(s, 8.8, c - 8, 0, 'Ocean Park Bl', 'Lincoln Bl' if c > 0 else 'Main St')
    LA.wires(s, [(-11.5, z) for z in range(185, int(END), -38)], 11)
    for z in range(170, int(END) + 5, -19):
        if min(abs(z - X1), abs(z - X2)) < 13: continue
        for sx in (-1, 1): s.tree('fanpalm', sx * 11.3, z + sx * 4, r.uniform(.9, 1.25), .14, False)
    LA.billboard(s, -30, 40, .5, 14, 4.5, 9, text='SUNSET MOTEL\nCOLOR TV  POOL')
    LA.billboard(s, 32, -50, -.5, 14, 4.5, 9, text='BOWL TONIGHT\nOPEN 24 HRS')
    LA.newsbox(s, 9, 60, -PI / 2); LA.mailbox(s, -9, 30, PI / 2, 'drop'); LA.hydrant(s, 8.6, -40); LA.bench_stop(s, -10.5, 130, PI / 2, 'CALL\n555-0199')
    for x in range(-180, 181, 14):
        if abs(x) > 10: s.tree('fanpalm', x + r.uniform(-2, 2), END - 3, r.uniform(.9, 1.3), .14, False)
    for x in (-24, 24, -60, 60): LA.lamppost(s, x, END - 2, PI, 4.2, abs(x) < 30, '#ffc080', style='globe', dy=.14)
    for sx in (-1, 1):
        for i in range(5):
            with s.on(sx * (45 + i * 22), END + 14, PI): LA.apartments(s, 18, 14, 3 + i % 3, seed=300 + i + sx, lit=.6, lod=1)
    # on the sand
    with s.on(-22, -125, PI): lifeguard(s)
    with s.on(30, -128, PI + .3): lifeguard(s, '#d8a0a0')
    for i in range(10):
        x = r.uniform(9, 40) * r.choice((-1, 1)); z = r.uniform(-140, -108)
        with s.on(x, z, r.uniform(0, 3)):
            s.m('bark', '#8a8070'); s.rod((-1, .1, 0), (1, .12, .2), .12, 6, .08)
    for x, z in ((-9, -108), (10, -112)):
        with s.on(x, z): s.m('metal', '#3a6a8a'); s.cyl(0, -.1, 0, .35, 1.0, 12)
    P = np.c_[np.zeros(60), np.linspace(170, SHORE - 4, 60)]
    D = course(s, P, 5.5, r, [('cone', .4, .7), ('cone', .4, .7), ('can', .6, .9), ('barrier', .9, .85), ('kerb', 1.6, .55), ('crate', .5, .6)], (13, 19), 25, 75, 12)
    # keep the crossings clear for traffic
    run = s.extra['run']; run['obs'] = [o for o in run['obs'] if min(abs(170 - o[0] - c) for c in (X1, X2)) > 12]
    run['cross'] = [170 - X1, 170 - X2]; run['sand'] = 170 - END + 6; run['surf'] = 170 - SHORE
    A(s, 'start', 0, 170, ry=N); A(s, 'sand', 0, END - 10, ry=N); A(s, 'surf', 0, SHORE + 4, ry=N)
    cam(s, 'street', (3, .8, 160), (0, 2, 60), 55)
    cam(s, 'beach', (8, s.h(8, -135) + 1.2, -135), (-20, 0, -165), 50)
    return s
