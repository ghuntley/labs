"""Dressing for the dunes of Vega: the hidden temple door, a campfire, outcrops, bones and crash debris."""
from kit2 import *

SAND = M_('sand', '#c49a70', .95, wear=0, grime=0, tile=3)
ROCK = M_('rock', '#c0a080', .9, wear=0, grime=.3, tile=4)
ROCK2 = M_('rock', '#b09070', .9, wear=0, grime=.3, tile=3)
DOOR = M_('concrete', '#b8ab98', .8, wear=.2, grime=.6, tile=2)
DOOR2 = M_('concrete', '#9a8e7c', .8, wear=.2, grime=.6, tile=2)
BONE = paint('#b8a888', .8, wear=0, grime=.8)


def strata(g, k=1.):
    return tint(g, lambda P, N: .8 + .2 * np.sin(P[:, 1] * 1.7 * k + P[:, 0] * .2))


def stack(r, h, seed, n=9):
    """A weathered pillar of layered sandstone."""
    rr_ = random.Random(seed); rad = [r * rr_.uniform(.8, 1.15) for _ in range(n)]; rings = []; y = -1.; k = 1.25
    steps = 7
    for i in range(steps + 1):
        t = i / steps; y = lerp(-1, h, t); k = (1.3 - .5 * t) * (1 + .12 * math.sin(i * 2.3 + seed)) * (rr_.uniform(.9, 1.08))
        if i == steps: k *= .7
        rings.append([(math.cos(j * TAU / n) * rad[j] * k + t * r * .2, y + rr_.uniform(-.05, .05) * h * .3, math.sin(j * TAU / n) * rad[j] * k * .8) for j in range(n)])
    return strata(g_loft(rings, flat=True), 1.5)


def outcrop(seed, r):
    def f(m):
        rr_ = random.Random(seed)
        m.add(stack(r * .8, r * 1.1, seed, 11 if m.hi else 7), ROCK)
        for i in range(4):
            a = rr_.uniform(0, TAU); s = r * rr_.uniform(.3, .55)
            if i < 2: m.add(stack(s, s * rr_.uniform(1, 1.8), seed * 10 + i, 8 if m.hi else 6), ROCK2, T(math.cos(a) * r * .8, 0, math.sin(a) * r * .7))
            else: m.add(g_rock(s, (1.3, .7, 1), seed * 10 + i, 2 if m.hi else 1, .3, -.5), ROCK2, T(math.cos(a) * r, 0, math.sin(a) * r * .9))
    return f


def mesa(m, x, z, r, h, seed):
    """A far butte."""
    rr_ = random.Random(seed); n = 14 if m.hi else 9
    rad = [r * rr_.uniform(.75, 1.2) for _ in range(n)]
    rings = []
    for y, k in ((-20, 1.5), (h * .25, 1.15), (h * .35, 1.0), (h * .7, .95), (h * .75, .9), (h, .86), (h * 1.02, .7)):
        rings.append([(x + math.cos(i * TAU / n) * rad[i] * k, y, z + math.sin(i * TAU / n) * rad[i] * k) for i in range(n)])
    m.add(strata(g_loft(rings, flat=True), .15), M_('rock', '#b08a68', .9, wear=0, grime=.2, tile=60))


def hatch(m, x, z):
    """Slanted double doors in the face of a dune, opening toward -z."""
    with m.place((x, 0, z + 2.2), 180):
        # local +z faces out of the dune
        W, Hh, lean = 2.6, 2.5, 28
        dz = math.tan(math.radians(lean)) * Hh
        hw = W / 2 + .3; tl = math.tan(math.radians(lean)); back = -dz - .6
        def dune_y(px, pz):
            e = math.hypot(px / (13 + 2 * math.sin(pz * .4)), (pz + 5) / 10)
            return (4.3 + .5 * math.sin(px * .35 + 1)) * max(0, 1 - e * e) ** 1.3
        def surf(px, pz):
            # the face of the dune follows the slant of the door, easing out to either side
            cut = (-pz) / tl - .15
            k = smooth((abs(px) - hw) / 7)
            soft_ = (-pz + 4 * k) * lerp(1 / tl, .55, k) - .15
            return max(-.3, min(dune_y(px, pz), soft_ if pz > -7 else 99))
        xs = np.concatenate([np.linspace(-15, -hw, 24 if m.hi else 10), np.linspace(-hw, hw, 6)[1:], np.linspace(hw, 15, 24 if m.hi else 10)[1:]])
        zf = -Hh * tl
        zs = np.concatenate([np.linspace(5, .2, 12 if m.hi else 6), np.linspace(.2, zf, 6)[1:], np.linspace(zf, -15, 16 if m.hi else 8)[1:]])
        P = np.array([[(px, surf(px, pz) - .05, pz) for px in xs] for pz in zs])
        g = skin(P, out=(0, 1, 0)); C = g.P[g.I].mean(1)
        g.I = g.I[~((np.abs(C[:, 0]) < hw) & (C[:, 2] < .2) & (C[:, 2] > zf))]
        with m.part('mound', noshadow=1): m.add(g, SAND)
        # passage
        inside = M_('stone', '#6a5a48', .9, tile=2)
        D_ = 6.
        for s in (-1, 1):
            m.add(facing(g_poly([(s * W / 2, -.2, .2), (s * W / 2, Hh, -dz), (s * W / 2, Hh, -D_), (s * W / 2, -.2, -D_)], (s, 0, 0)), (-s, 0, 0)), inside)
        m.add(facing(g_quad((-W / 2, Hh, -dz), (W / 2, Hh, -dz), (W / 2, Hh, -D_), (-W / 2, Hh, -D_)), (0, -1, 0)), inside)
        m.rect(dark('#050403'), (0, Hh / 2, -D_), W, Hh + .4)
        m.floor(inside, -W / 2, -D_, W / 2, .2, .03)
        for s in (-1, 1):
            for zz in (-2.6, -4.6):
                m.rod(IRON, (s * (W / 2 - .02), 1.3, zz), (s * (W / 2 - .25), 1.6, zz), .03)
                m.ball(glow('#ff9030', 4, chan=3, kind='pulse'), (s * (W / 2 - .27), 1.72, zz), .08, (1, 1.6, 1), 8)
                m.lamp((s * (W / 2 - .27), 1.72, zz), '#ff9030', .7, 3, k=.8, soft=.8)
        m.light((0, 1.5, -3), '#ff9040', 2.5, 6, ch=3, pri=5)
        # frame and leaves, in the slanted plane
        L_ = math.hypot(Hh, dz)
        with m.at((0, 0, 0), (-lean, 0, 0)):
            for s in (-1, 1): m.box(DOOR2, (s * (W / 2 + .15), L_ / 2, 0), (.3, L_ + .3, .4), .04)
            m.box(DOOR2, (0, L_ + .15, 0), (W + .6, .3, .4), .04)
            for s, n in ((1, 'L'), (-1, 'R')):
                with m.part('hatch' + n, (s * W / 2, 0, 0), solo=True):
                    m.meta['hatchAxis'] = r3(m.wd((0, 1, 0)))
                    c = s * W / 4
                    m.box(DOOR, (c, L_ / 2, 0), (W / 2 - .02, L_ - .02, .12), .03)
                    for j in range(2): m.box(DOOR2, (c, L_ * (.27 + j * .46), .07), (W / 2 - .35, L_ * .36, .04), .02)
                    m.torus(BRASS, (s * .18, L_ * .5, .12), .1, .02, 12, 5, axis='z')
                    m.label('sigil' + n, (c, L_ * .73, .1), .8, .8)
                    if s > 0: m.label('nosol', (c, L_ * .27, .1), .8, .5)
                    else: m.label('mat', (c, L_ * .27, .1), .8, .5)
        # drift that hides it
        with m.part('drift', (0, 0, 0), solo=True, noshadow=1):
            def d(u, v):
                xx = lerp(-8, 8, u); e = (1 - (abs(u - .5) * 2) ** 2)
                pz = lerp(5 * (.4 + .6 * e), -5, v)
                edge = smooth(min(v * 5, (1 - v) * 5, e * 4))
                cover = max(surf(xx, pz), min(dune_y(xx, pz), (-pz + 1.2) * 1.1)) + .35
                return (xx, lerp(min(surf(xx, pz), max(surf(xx, pz), -.3)) - .25, cover, edge), pz)
            m.add(skin(patch(d, 24 if m.hi else 12, 16 if m.hi else 8), out=(0, .6, 1)), SAND)


def campfire(m):
    r = random.Random(2)
    with m.part('fire', (0, 0, 0), solo=True):
        for i in range(6):
            a = i / 6 * TAU; m.add(g_rock(r.uniform(.13, .19), (1.2, .8, 1), i, 1), ROCK2, X((math.cos(a) * .6, .06, math.sin(a) * .6), (0, i * 50, 0)))
        m.cyl(paint('#2a2624', .95, wear=0), (0, 0, 0), .55, .03, 14)
        m.ball(glow('#ff4a10', 3, chan=5, kind='pulse'), (0, .04, 0), .3, (1, .25, 1), 10)
        for i in range(5):
            a = i / 5 * TAU; m.rod(M_('bark', '#4a3428', .9, tile=.5), (math.cos(a) * .42, .05, math.sin(a) * .42), (math.cos(a) * .05, .5, math.sin(a) * .05), .06, .04, 6)
        m.lamp((0, .5, 0), '#ff8030', 1.6, 5, k=.5, soft=1)
        # a shared log for two and a stump for the chaperone
        bark = M_('bark', '#8a6c50', .9, tile=.8); cut = woodm('#b08a60', 'wood', rough=.8)
        for (x, z, yaw, L) in ((0, 2.2, math.pi, 2.3), (4, -1, -1.3, 1.1)):
            with m.place((x, 0, z), deg(yaw)):
                m.cyl(bark, (-L / 2, .22, -.06), .23, L, 12, axis='x', caps=False)
                m.cyl(cut, (L / 2 - .01, .22, -.06), .21, .02, 12, axis='x'); m.cyl(cut, (-L / 2 - .01, .22, -.06), .21, .02, 12, axis='x')
                m.rod(bark, (L * .3, .3, -.2), (L * .38, .45, -.4), .06, .035, 6)


def bones(m):
    """The ribcage of something large that did not find water."""
    m.add(limb([(0, .3, -5), (.3, 1.2, -2), (0, 1.6, 1), (-.2, 1.0, 4)], [.3, .4, .4, .3], 8, 3), BONE)
    for i in range(7):
        z = -3 + i * 1.; s = 1 - abs(i - 3) * .12; y = 1.3 + .3 * s - .3
        for d in (-1, 1):
            if (i + d) % 5 == 0: continue
            m.add(limb([(0, y, z), (d * 1.6 * s, y + 1.6 * s, z + .2), (d * 2.8 * s, y + .6, z + .4), (d * 3.0 * s, -.5, z + .5)], [.16, .15, .12, .08], 6, 3), BONE)
    m.add(blob(1.1, (.9, .7, 1.5), 12), BONE, T(-.3, .6, 5.6))
    for d in (-1, 1):
        m.ball(dark('#1a1410'), (-.3 + d * .6, .9, 6.2), .3, n=8)
        m.add(limb([(-.3 + d * .7, 1.1, 5), (-.3 + d * 1.8, 2.2, 4.6), (-.3 + d * 2.2, 3.4, 5.4)], [.25, .16, .03], 6, 3), BONE)


def scrub(m):
    r = random.Random(4); mt = M_('bark', '#7a6448', .9, tile=.5)
    for i in range(9 if m.hi else 5):
        a = r.uniform(0, TAU); l = r.uniform(.4, .9); d = np.array([math.cos(a), 0, math.sin(a)])
        p1 = d * l * .4 + (0, l * .6, 0); m.rod(mt, (0, -.1, 0), p1, .025, .015, 4, caps=False)
        m.rod(mt, p1, p1 + d * l * .5 + (0, l * .3, 0), .015, .005, 3, caps=False)
        if m.hi: m.rod(mt, p1, p1 + np.array([-d[2], .8, d[0]]) * l * .4, .012, .005, 3, caps=False)


def wreckage(m, x, z, H):
    r = random.Random(9)
    with m.part('wreck', (x, 0, z), solo=True):
        for i in range(16):
            px, pz = x - r.uniform(8, 55), z + r.choice((-1, 1)) * r.uniform(3.5, 8)
            y = H(px, pz); mt = r.choice([paint('#d8ccb0', .5, wear=.7, grime=.7), paint('#6a4028', .5, wear=.7), steel('#8a8a88', .5)])
            s = r.uniform(.2, .7)
            m.box(mt, (px, y + .05, pz), (s, .04, s * .7), rot=(r.uniform(-30, 30), r.uniform(0, 360), r.uniform(-30, 30)))
        m.torus(rubber('#1c1c1c'), (x - 14, H(x - 14, z - 6) + .1, z - 6), .35, .13, 14, 6)
        with m.place((x - 22, H(x - 22, z + 7), z + 7), 70):
            m.box(paint('#d8ccb0', .5, wear=.7, grime=.7), (0, .3, 0), (1.2, .7, .05), rot=(-20, 0, 8)); m.label('lost', (0, .32, .04), 1.0, .5, (0, .34, .94), (0, .94, -.34))
        m.clutter += 16


def build():
    D = js('data/desert.js', '{D:D.DUNES,R:D.ROCKS}')
    H = Heights('data/desert.js', 'dune', -130, -110, 130, 170, 2.)
    T_ = Heights('data/desert.js', 'trailDist', -130, -110, 130, 170, 4.)
    C_ = Heights('data/desert.js', 'clearing', -130, -110, 130, 170, 4.)
    def f(m):
        m.minfeat = .3
        tx, tz = D['D']['temple']; lx, lz = D['D']['landing']
        hatch(m, tx, tz); campfire(m); wreckage(m, lx, lz, H)
        for i in range(3): m.proto(f'out{i}', outcrop(i + 3, 6))
        for i, (x, z, r) in enumerate(D['R']): m.put(f'out{i % 3}', (x, H(x, z) - .5, z), i * 77, r / 6)
        m.proto('rock', lambda q: q.add(g_rock(1, (1.3, .7, 1), 5, 2 if q.hi else 1), ROCK2))
        m.proto('rock2', lambda q: q.add(g_rock(1, (1, 1.1, .8), 8, 2 if q.hi else 1), ROCK))
        m.proto('scrub', scrub)
        r = random.Random(21); n = 0
        while n < 110:
            x, z = r.uniform(-125, 125), r.uniform(-105, 165)
            if T_(x, z) < 12 or C_(x, z) < .5 or (x < -40 and abs(z + 30) < 14): continue
            n += 1; y = H(x, z)
            if r.random() < .55: m.put(r.choice(('rock', 'rock2')), (x, y - .1, z), r.uniform(0, 360), r.uniform(.25, 1.3) ** 1.5, r.uniform(.8, 1.1))
            else: m.put('scrub', (x, y, z), r.uniform(0, 360), r.uniform(.8, 1.8))
        m.clutter += n
        with m.place((-48, H(-48, 22) - .8, 22), 40): bones(m)
        # a lonely signpost
        with m.place((24, H(24, 8), 8), -120):
            m.box(woodm('#7a5a3a'), (0, 1, 0), (.12, 2.6, .12), rot=(0, 0, 4))
            m.box(woodm('#8a6a48'), (0, 2.0, .08), (1.5, .4, .05), rot=(0, 0, 5)); m.label('post1', (0, 2.0, .11), 1.4, .34, (0, 0, 1), (-.087, 1, 0))
            m.box(woodm('#8a6a48'), (.1, 1.5, .08), (1.3, .35, .05), rot=(0, 0, -6)); m.label('post2', (.1, 1.5, .11), 1.2, .3, (0, 0, 1), (.1, 1, 0))
        for i in range(6):
            a = -2.5 + i * 1.0 + r.uniform(-.15, .15); d = r.uniform(520, 800)
            with m.part('far', noshadow=1): mesa(m, math.cos(a) * d, 20 + math.sin(a) * d, r.uniform(50, 110), r.uniform(70, 150), i)
    export_set(f, 'desert', reach=2., ground=False)
