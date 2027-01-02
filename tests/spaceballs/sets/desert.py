"""Dressing for the dunes of Vega: the hidden temple door, a campfire, a few half-buried stones, dry scrub and crash debris."""
from craft import *

SAND = M_('sand', '#c0a088', .95, wear=0, grime=0, tile=3)
DOOR = M_('plaster', '#b0a088', .85, wear=.1, grime=.5, tile=2.2)
DOOR2 = M_('plaster', '#a09078', .85, wear=.1, grime=.5, tile=2.2)
BAND = steel('#5a5048', .6, wear=.4, grime=.8)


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
        m.light((0, 1.5, -3), '#ff9040', 2.5, 6, ch=3, pri=5, live=True)
        # frame and leaves, in the slanted plane
        L_ = math.hypot(Hh, dz)
        with m.at((0, 0, 0), (-lean, 0, 0)):
            # a surround of dressed blocks, each a little out of true
            rr_ = random.Random(5)
            for s in (-1, 1):
                for j in range(3):
                    hh = L_ / 3; m.box(DOOR2.k(rr_.uniform(.97, 1.02)), (s * (W / 2 + .16), (j + .5) * hh, 0), (.32, hh - .006, .42), .03, seg=2)
            m.box(DOOR2, (0, L_ + .16, 0), (W + .64, .32, .44), .03, seg=2)
            m.box(DOOR2.k(.9), (0, -.1, 0), (W + .64, .2, .46), .03)
            for s, n in ((1, 'L'), (-1, 'R')):
                with m.part('hatch' + n, (s * W / 2, 0, 0), solo=True, nobake=1):
                    m.meta['hatchAxis'] = r3(m.wd((0, 1, 0)))
                    c = s * W / 4
                    m.box(DOOR, (c, L_ / 2, 0), (W / 2 - .02, L_ - .02, .12), .03, seg=2)
                    for j in range(2):
                        cy = L_ * (.27 + j * .46); m.box(DOOR2, (c, cy, .07), (W / 2 - .35, L_ * .36, .04), .02)
                        with m.at((c, cy, .06)): bezel(m, DOOR.k(.95), W / 2 - .33, L_ * .36 + .02, .06, .05, .02, b=.015)
                    for yy in (.08, .92):
                        m.box(BAND, (c + s * .15, L_ * yy, .07), (W / 2 - .3, .08, .02), .005)
                        m.cyl(BAND, (s * W / 2, L_ * yy - .08, .08), .035, .16, 8)
                        rivets(m, BAND, (c - .3, L_ * yy, .08), (c + .5 * s, L_ * yy, .08), 5, .014, (0, 0, 1))
                    m.cyl(BAND, (s * .16, L_ * .5 + .08, .06), .05, .02, 12, axis='z')
                    m.torus(BRASS, (s * .16, L_ * .5, .1), .09, .016, 16, 6, axis='z')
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


def log(m, L_, r, seed=0):
    """A fallen trunk lying along x, straightened and thickened so that its top sits at seat height."""
    import scan
    src = scan.load('dead_tree_trunk', 2400)[0]['P']
    xs = np.linspace(src[:, 0].min() + .25, src[:, 0].max() - .25, 12)
    cy, cz, rr = [], [], []
    for x in xs:
        q = src[np.abs(src[:, 0] - x) < .12]; lo, hi = q.min(0), q.max(0); cy.append((lo[1] + hi[1]) / 2); cz.append((lo[2] + hi[2]) / 2); rr.append((hi[1] - lo[1] + hi[2] - lo[2]) / 4)
    half = np.abs(src[:, 0]).max()
    def warp(P):
        x = P[:, 0]; k = r / (np.interp(x, xs, rr) * .5 + np.mean(rr) * .5)
        u = x / half; end = 1 - .35 * sstep(.8, 1., np.abs(u))
        return np.column_stack([u * L_ / 2, r * .9 + (P[:, 1] - np.interp(x, xs, cy)) * k * .95 * end, (P[:, 2] - np.interp(x, xs, cz)) * k * end])
    prop(m, 'dead_tree_trunk', (0, 0, 0), 180 * (seed % 2), tris=2400, res=512, warp=warp, sat=.6, tone='#8a7660')


def campfire(m):
    r = random.Random(2)
    with m.part('fire', (0, 0, 0), solo=True, nobake=1):
        prop(m, 'stone_fire_pit', (0, -.1, 0), 20, tris=2400, res=512, s=.9, sat=.8)
        m.cyl(paint('#1e1a18', .95, wear=0), (0, -.1, 0), .4, .1, 16)
        for i in range(16 if m.hi else 6):
            a = r.uniform(0, TAU); d = r.uniform(0, .28)
            m.add(g_rock(r.uniform(.025, .05), (1, .6, 1), i, 1), glow(r.choice(('#ff4a10', '#ff6a20', '#c02a08')), r.uniform(1.2, 2.6), chan=5, kind='pulse'), T(math.cos(a) * d, .01, math.sin(a) * d))
        for i in range(6):
            a = i / 6 * TAU + r.uniform(-.2, .2); c, s_ = math.cos(a), math.sin(a)
            # charred boughs leaning into the fire
            with m.at(M=look((c * .2, .2, s_ * .2), (-c * .75, .66, -s_ * .75))):
                prop(m, 'dry_branches_medium_01', (0, 0, 0), only='_b', origin='mid', tris=300, res=256, s=(1.1, 1.1, .62), gain=.22, sat=.6)
            m.rod(glow('#ff5a18', 1.5, chan=5, kind='pulse'), (c * .2, .2, s_ * .2), (c * .08, .32, s_ * .08), .022, .015, 5)
        m.lamp((0, .4, 0), '#ff9040', 1.1, 5, k=.3, soft=1)
        # a shared log for two and a stump for the chaperone
        with m.place((0, -.02, 2.2), 180), m.at((0, 0, -.06)): log(m, 2.4, .25, 1)
        prop(m, 'tree_stump_02', (4.05, -.06, -1.02), 100, tris=1400, res=256, s=(.85, 1.05, .85), sat=.6, tone='#86725c')
        # spare kindling
        for i in range(3): prop(m, 'dry_branches_medium_01', (1.6 + i * .12, i * .03 - .01, -.9), 60 + i * 12, only='_b' if i % 2 else '_c', tris=300, res=256, s=.7, sat=.6, tone='#7a6854')


def scrub(seed):
    """A clump of dry desert brush."""
    def f(m):
        r = random.Random(seed)
        for i in range(2): prop(m, 'wild_rooibos_bush', (i * .2 - .1, -.03, i * .1), r.uniform(0, 360), only='_b' if seed % 2 else '_c', leaves=True, tris=450, res=256, s=1.4 - i * .3, sat=.5, tone='#9a845e', lo=.4)
    return f


def wreckage(m, x, z, H):
    r = random.Random(9)
    with m.part('wreck', (x, 0, z), solo=True, nobake=1):
        for i in range(12):
            px, pz = x - r.uniform(8, 55), z + r.choice((-1, 1)) * r.uniform(3.5, 8)
            y = H(px, pz); mt = r.choice([paint('#c8bca0', .5, wear=.7, grime=.7), paint('#6a4028', .5, wear=.7), steel('#8a8a88', .5)])
            s = r.uniform(.2, .6); bend = r.uniform(.1, .4)
            g = slabg(patch(lambda u, v: ((u - .5) * s, bend * s * (u - .5) ** 2 * 4, (v - .5) * s * .7 * (1 - .3 * u)), 4, 2), .02, out=(0, 1, 0))
            m.add(g, mt, X((px, y + .03, pz), (r.uniform(-30, 30), r.uniform(0, 360), r.uniform(-30, 30))))
        prop(m, 'old_tyre', (x - 14, H(x - 14, z - 6) + .06, z - 6), rot=(80, 30, 0), origin='mid', tris=700, res=256, s=1.2)
        with m.place((x - 22, H(x - 22, z + 7), z + 7), 70):
            m.box(paint('#c8bca0', .5, wear=.7, grime=.7), (0, .3, 0), (1.2, .7, .05), rot=(-20, 0, 8)); m.label('lost', (0, .32, .04), 1.0, .5, (0, .34, .94), (0, .94, -.34))
        m.clutter += 12


def outcrop(seed):
    """A low cluster of half-buried boulders, about six metres across."""
    def f(m):
        r = random.Random(seed)
        prop(m, 'namaqualand_boulder_03', (0, -1.2, 0), r.uniform(0, 360), fit=7, tris=1800, res=512, lo=.2, sat=.8, gain=1.3, tint='#ffe8d0')
        for i in range(3):
            a = i * 2.1 + r.random(); s = r.uniform(2, 3.5)
            prop(m, 'namaqualand_boulder_05', (math.cos(a) * 4, -.4, math.sin(a) * 3.5), r.uniform(0, 360), fit=s, tris=600, res=256, lo=.2, sat=.8, gain=1.3, tint='#ffe8d0')
    return f


def build():
    D = js('data/desert.js', '{D:D.DUNES,R:D.ROCKS}')
    H = Heights('data/desert.js', 'dune', -130, -110, 130, 170, 2.)
    T_ = Heights('data/desert.js', 'trailDist', -130, -110, 130, 170, 4.)
    C_ = Heights('data/desert.js', 'clearing', -130, -110, 130, 170, 4.)
    def f(m):
        m.minfeat = .3
        tx, tz = D['D']['temple']; lx, lz = D['D']['landing']
        hatch(m, tx, tz); campfire(m); wreckage(m, lx, lz, H)
        for i in range(2): m.proto(f'out{i}', outcrop(i + 3))
        for i, (x, z, r) in enumerate(D['R']): m.put(f'out{i % 2}', (x, H(x, z) - .3, z), i * 77, r / 6)
        m.proto('rock', lambda q: prop(q, 'namaqualand_boulder_05', (0, -.12, 0), fit=1.2, tris=600, res=256, sat=.8, gain=1.3, tint='#ffe8d0'))
        m.proto('rock2', lambda q: prop(q, 'namaqualand_stones_01', (0, -.1, 0), only='_b', fit=1.0, tris=300, res=256, sat=.8, gain=1.3, tint='#ffe8d0'))
        for i in range(2): m.proto(f'scrub{i}', scrub(i + 4))
        r = random.Random(21); n = 0
        while n < 10:
            # scatter in loose clusters in the hollows
            x, z = r.uniform(-120, 120), r.uniform(-100, 160)
            if T_(x, z) < 16 or C_(x, z) < .6 or (x < -40 and abs(z + 30) < 16) or H(x, z) > 2.5: continue
            n += 1; stony = r.random() < .4
            for j in range(r.randint(3, 5)):
                px, pz = x + r.gauss(0, 3), z + r.gauss(0, 3); y = H(px, pz)
                if stony and j < 3: m.put(r.choice(('rock', 'rock2')), (px, y - .05, pz), r.uniform(0, 360), r.uniform(.4, 1.3))
                else: m.put(f'scrub{j % 2}', (px, y, pz), r.uniform(0, 360), r.uniform(.8, 1.6), r.uniform(.85, 1.1))
                m.clutter += 1
    export_set(f, 'desert', reach=2., ground=False, compact=.002)
