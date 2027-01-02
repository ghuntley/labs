"""Spaceball One: an absurdly long warship."""
from hullkit import *

JAM = Mat('paint', '#7a0a20', .22, wear=0, grime=0, kind='coat', tile=10)


def prow_sec(z, w, top, bot, mid=0.):
    """Faceted arrowhead section."""
    return [(0, top, z), (w * .55, lerp(mid, top, .62), z), (w, mid + (top - mid) * .12, z), (w, mid - (mid - bot) * .12, z),
            (w * .6, lerp(mid, bot, .7), z), (w * .25, bot, z), (-w * .25, bot, z), (-w * .6, lerp(mid, bot, .7), z),
            (-w, mid - (mid - bot) * .12, z), (-w, mid + (top - mid) * .12, z), (-w * .55, lerp(mid, top, .62), z)]


def face(m, A, B, i, j, inset=0.):
    """Frame on the quad between ring points i,j of rings A and B. Returns (ctx, w, d)."""
    a, b, c, d = map(np.asarray, (A[i], A[j], B[j], B[i]))
    ctr = (a + b + c + d) / 4; u = (b - a + c - d) / 2; v = (d - a + c - b) / 2
    n = unit(np.cross(u, v)); axis = (np.mean(A, 0) + np.mean(B, 0)) / 2
    if n @ (ctr - axis) < 0: n = -n
    return on(m, ctr - n * inset, n, v), np.linalg.norm(u), np.linalg.norm(v)


def prow(m, r):
    S_ = [prow_sec(800, 3, 7, -1, 3), prow_sec(770, 13, 15, -8, 3), prow_sec(700, 36, 32, -26, 2), prow_sec(620, 60, 48, -42, 0), prow_sec(560, 68, 52, -46, 0), prow_sec(540, 58, 44, -38, 0)]
    m.loft(H1, S_, flat=True)
    # nose prongs and sensor ball
    m.ball(P2, (0, 3, 798), 5, n=12)
    for s in (-1, 1): m.rod(P3, (s * 6, 3, 780), (s * 8, 3, 812), 1.5, .6, 6)
    for k in range(1, 4):
        A, B = S_[k], S_[k + 1]
        for i in range(11):
            j = (i + 1) % 11
            ctx, w, d = face(m, A, B, i, j)
            with ctx:
                if i in (2, 8):  # equatorial trench
                    m.box(GR2, (0, .3, 0), (w * .9, 1, d), skip='-y')
                    if m.hi: greebles(m, KIT, w * .8, d * .95, int(d / 2), 3, k * 10 + i, smin=1.5)
                    lights(m, (0, 2.5, -d / 2), (0, 2.5, d / 2), int(d / 6), 1., seed=k + i)
                elif i in (1, 9, 3, 7):
                    armour(m, H1 if k % 2 else H2, w * .8, d * .86, 1.6, .2)
                    if k >= 2:
                        sg = 1 if i < 5 else -1
                        with m.at((w * .12 * sg, 1.2, 0)):
                            m.box(GR, (0, .3, 0), (w * .5, 1, d * .7), skip='-y')
                            if m.hi: greebles(m, KIT, w * .48, d * .68, 50 if k == 3 else 30, 5, k * 7 + i, smin=1.6)
                        if i in (3, 7): dome(m, (-w * .25 * sg, 1, 0), min(w, d) * .1)
                elif i in (0, 10) and k >= 2:
                    armour(m, H2, w * .7, d * .7, 1.4, .25)
                    if m.hi: greebles(m, KIT, w * .3, d * .5, 14, 3, k + i * 3, smin=1.5)
                elif i in (4, 6) and k >= 2:
                    armour(m, H2, w * .75, d * .8, 1.5)
                    if m.hi:
                        for q in range(8): m.box(P3, (0, 2, -d * .3 + q * d * .08), (w * .5, 1.5, 1.5), skip='-y')
    # command blister on the brow
    with m.at((0, 43, 640)):
        m.taper(H2, (0, -6, 0), (26, 12, 34), (.7, .7))
        m.lathe(P1, [(11, 5), (11, 9), (8, 13), (0, 15)], 16)
        for i in range(7):
            with m.at(rot=(0, -75 + i * 25, 0)): m.box(glow('#a8d8ff', 3.5, chan=3), (0, 7.5, 11), (3.6, 2.4, .8))
        turret(m, (0, 14, -4), 3.5); mast(m, (6, 10, -10), 16, .7)
    m.mark('bridge', (0, 52, 650))
    for s in (-1, 1):
        turret(m, (s * 30, 30, 600), 5, s * 20); turret(m, (s * 18, 26, 690), 3.5)
        m.mark('gunL' if s > 0 else 'gunR', (s * 30, 34, 612))
        # cheek fins
        m.add(g_hull8([(s * 60, -8, 560), (s * 86, -12, 548), (s * 86, -12, 575), (s * 60, -8, 630), (s * 60, 6, 560), (s * 86, -7, 548), (s * 86, -7, 575), (s * 60, 6, 630)]), H2)


def bay(m, r):
    """The chin under the prow, whose jaw drops open to take in prizes."""
    z0, z1 = 470, 600
    # fixed housing
    m.add(g_hull8([(-34, -62, z0), (34, -62, z0), (34, -62, z0 + 40), (-34, -62, z0 + 40), (-44, -20, z0 - 10), (44, -20, z0 - 10), (44, -20, z1 + 20), (-44, -20, z1 + 20)]), H2)
    for s in (-1, 1):
        m.add(g_hull8([(s * 30, -58, z0 + 40), (s * 38, -58, z0 + 40), (s * 36, -52, z1), (s * 30, -52, z1), (s * 30, -30, z0 + 40), (s * 44, -30, z0 + 40), (s * 42, -30, z1 + 10), (s * 30, -30, z1 + 10)]), H1)
        with on(m, (s * 40.5, -42, z0 + 80), (s, -.25, 0)):
            m.cyl(P3, (0, -1, 20), 7, 2.5, 16); m.cyl(HOLE, (0, 0, 20), 5, 1.8, 16)
            if m.hi: greebles(m, KIT, 14, 30, 14, 3, 40 + s, smin=1.5)
    # lit hangar inside
    m.box(HOLE, (0, -40, 555), (60, 2, 90))
    m.box(Mat('greeble', '#505860', .6, tile=20), (0, -50, z0 + 41), (60, 22, 1))
    for i in range(6): m.box(glow('#70b0ff', 4, chan=4), (0, -41.5, 520 + i * 14), (50, 1, 3))
    for s in (-1, 1):
        for i in range(8): m.box(glow('#70b0ff', 3, chan=4), (s * 29.5, -48, 515 + i * 11), (1, 6, 2))
    m.cyl(glow('#80c0ff', 6, chan=4), (0, -43, 560), 12, 2, 20)
    with m.part('jaw', (0, -60, z0 + 40), solo=True):
        m.add(g_hull8([(-30, -64, z0 + 40), (30, -64, z0 + 40), (28, -58, z1 + 4), (-28, -58, z1 + 4), (-31, -56, z0 + 40), (31, -56, z0 + 40), (30, -50, z1 + 8), (-30, -50, z1 + 8)]), H1)
        m.add(g_hull8([(-30, -58, z1), (30, -58, z1), (30, -58, z1 + 6), (-30, -58, z1 + 6), (-32, -38, z1 + 6), (32, -38, z1 + 6), (32, -38, z1 + 14), (-32, -38, z1 + 14)]), H2)
        with on(m, (0, -61, 556), (0, -1, .07)):
            armour(m, H2, 44, 70, 2)
            if m.hi: greebles(m, KIT, 20, 50, 20, 3, 77, smin=2)
        m.decal('bay', (0, -48, z1 + 10.6), 56, 6, (0, -.4, 1))
        for i in range(5): m.box(glow('#70b0ff', 3, chan=4), (0, -52.5 + i * .9, 520 + i * 16), (40, 1.2, 2))
    m.mark('bay', (0, -58, 590)); m.mark('beam', (0, -50, 600))


def radar(m, r):
    base = (0, 40, 500)
    m.taper(H2, (0, 28, 500), (40, 14, 40), (.7, .7))
    m.cyl(P3, base, 10, 6, 16)
    if m.hi:
        with m.at((0, 42, 500)): greebles(m, KIT, 26, 26, 16, 4, 5, smin=1.5)
    with m.part('radar', (0, 46, 500), solo=True):
        m.cyl(P2, (0, 46, 500), 7, 5, 16)
        for s in (-1, 1): m.beam(P2, (s * 6, 50, 500), (s * 6, 66, 498), 3, 5)
        m.rod(P3, (-8, 66, 498), (8, 66, 498), 3)
        with m.part('dish', (0, 66, 498), solo=True):
            with m.at((0, 66, 500), (62, 0, 0)):
                R_ = 24; prof = [(R_ * t, 9 * t * t) for t in np.linspace(0, 1, 7)]
                m.lathe(P1('#b8bcc2'), [(a, b) for a, b in prof[::-1]], n=32)          # concave face
                m.lathe(H2, [(0, -3), (8, -2), (R_ * .6, 2), (R_, 8.4), (R_, 9)], n=32)
                m.cyl(P3, (0, -6, 0), 6, 5, 12)
                if m.hi:
                    for i in range(16):
                        with m.at(rot=(0, i * 22.5, 0)):
                            m.beam(P2, (3, .4, 0), (R_ - .5, 9, 0), .5, .5)
                            if i % 2 == 0: m.beam(P3, (6, -2, 0), (R_ - 2, 7.5, 0), .8, 1.2)
                m.rod(P2, (0, 0, 0), (0, 30, 0), .7, .4, 6)
                for y, q in ((14, 3.5), (22, 2.5), (30, 1.5)): m.torus(P2, (0, y, 0), q, .4, 16, 4); m.cyl(P3, (0, y - .5, 0), 1, 1.5, 8)
                for i in range(3):
                    a = i * TAU / 3; m.rod(P3, (math.cos(a) * 16, 4, math.sin(a) * 16), (0, 14, 0), .3, n=4)
                with m.part('jam', (0, 2, 0), solo=True):
                    rr_ = random.Random(3)
                    lobes = [(rr_.uniform(0, TAU), rr_.uniform(3, 8), rr_.uniform(.15, .5)) for _ in range(11)]
                    def edge(a): return 12 + sum(l * math.exp(-((math.atan2(math.sin(a - c), math.cos(a - c))) / w) ** 2) for c, l, w in lobes)
                    def surf(x, z): q = min(math.hypot(x, z) / R_, 1); return 9 * q * q
                    def splat(u, v):
                        a = u * TAU; rad = min(edge(a), 23.5) * v
                        x, z = math.cos(a) * rad + 1.5, math.sin(a) * rad + 2
                        return (x, surf(x, z) + .7 + (1 - v ** 3) * 1.6 + .5 * nz((x, 0, z), .25), z)
                    nu, nv = m.n(64, 20), m.n(7, 3)
                    G_ = np.array([[splat(i / nu, j / nv) for i in range(nu + 1)] for j in range(nv + 1)])
                    g = g_grid(G_, wrapu=True)
                    if g.N[:, 1].mean() < 0: g = g.flip()
                    m.add(g, JAM)
                    for i in range(22 if m.hi else 6):
                        a = rr_.uniform(0, TAU); d = rr_.uniform(4, 22); x, z = math.cos(a) * d, math.sin(a) * d
                        q = rr_.uniform(.6, 2.2) if d > 12 else rr_.uniform(2, 3.5)
                        m.ball(JAM, (x, surf(x, z) + (1.6 if d < 12 else .4), z), q, (1.3, .45, 1), 8, rot=(0, rr_.uniform(0, 180), 0))
                    # shards of the jar
                    for i in range(5):
                        a = rr_.uniform(0, TAU); m.box(glass('#8090a0'), (math.cos(a) * 8, 4, math.sin(a) * 8), (3, .4, 2), rot=(rr_.uniform(0, 90), rr_.uniform(0, 90), 0))
                    m.add(g_cyl(3, 1, 14), gold(), X((-10, 4.2, -5), (20, 0, 15)))
    m.mark('radar', (0, 70, 508))


def module(m, r, z0, z1, w, h, kind, y=0, idx=0):
    L_ = z1 - z0; zc = (z0 + z1) / 2
    if kind == 'drum':
        R_ = min(w, h * 1.25)
        m.lathe(H1, [(R_ * .8, 0), (R_, 8), (R_, L_ - 8), (R_ * .8, L_)], 28, (0, y, z0), axis='z', caps=True)
        for q in range(int(L_ // 30)):
            m.cyl(P2, (0, y, z0 + 14 + q * 30), R_ * 1.04, 4, 28, axis='z', caps=False)
        for a in range(6):
            ang = a * 60 + 30; n = (math.cos(math.radians(ang)), math.sin(math.radians(ang)), 0)
            with on(m, (n[0] * R_ * .97, y + n[1] * R_ * .97, zc), n):
                if a % 2: dress(m, R_ * .6, L_ - 24, r, 22, .7)
                else:
                    m.box(H2, (0, 3, 0), (R_ * .5, 8, L_ * .7), 1.5, skip='-y')
                    lights(m, (R_ * .25, 4, -L_ * .3), (R_ * .25, 4, L_ * .3), 10, 1.2, seed=idx * 9 + a)
        for s in (-1, 1):
            m.box(H2, (s * (R_ + 6), y - 6, zc), (22, h * .9, L_ * .6), 2)
            with on(m, (s * (R_ + 17), y - 6, zc), (s, 0, 0)): dress(m, h * .8, L_ * .55, r, 18, .9)
        return
    c = {'box': .25, 'slab': .15, 'keep': .45, 'deck': .35}[kind]
    pts = octo(w, h, c, c * .8, y, tw=.85 if kind == 'keep' else 1, bw=.8 if kind in ('keep', 'deck') else 1)
    core = WIN if kind == 'slab' else (H1 if idx % 2 else H2)
    block(m, core, z0, z1, pts, 5)
    A, B = sec(z0 + 6, pts), sec(z1 - 6, pts)
    for i in range(8):
        ctx, fw, fd = face(m, A, B, i, (i + 1) % 8, .2)
        with ctx:
            big = i % 2 == 0
            if not big:
                if fw > 8: dress(m, fw * .9, fd, r, max(12, min(20, fw)), .6, ['trench', 'pipes', 'ribs', 'city'])
                continue
            # split the face into bays: armour, machinery, lit decks
            nb = max(1, round(fd / 55)); bl = fd / nb
            for b in range(nb):
                with m.at((0, 0, -fd / 2 + (b + .5) * bl)):
                    q = r.random()
                    if i == 0: q = .5 + q * .5   # belly is all machinery
                    if q < .38:
                        armour(m, r.choice([H1, H2, H1]), fw * .92, bl * .92, r.uniform(2, 5), r.uniform(.1, .3))
                        if r.random() < .6: armour(m, H2, fw * .5, bl * .5, 7, .2, p=(r.uniform(-.1, .1) * fw, 0, 0))
                        if m.hi and r.random() < .7:
                            with m.at((fw * .25, 3, bl * .2)): greebles(m, KIT, fw * .25, bl * .3, 12, 3, r.randrange(999), smin=1.5)
                    elif q < .55 and i != 0:
                        m.box(WIN, (0, 2.5, 0), (fw * .8, 5, bl * .85), skip='-y')
                        for s in (-1, 1): m.box(P2, (s * fw * .42, 3.5, 0), (3, 7, bl * .9), skip='-y')
                    elif q < .68:
                        m.box(GR2, (0, .5, 0), (fw * .9, 1, bl * .9), skip='-y')
                        n = int(bl // 7) if m.hi else 3
                        for t in range(n): m.box(P2, (0, 3, -bl * .42 + t * bl * .84 / max(1, n - 1)), (fw * .85, 6, 2.5), skip='-y')
                    else:
                        m.box(GR, (0, .4, 0), (fw * .96, 1, bl * .96), skip='-y')
                        dress(m, fw * .94, bl * .94, r, 22, .85, hk=1.3 if i == 4 else 1)


def collar(m, r, z, w, h, y=0):
    """Narrow machinery-choked joint between modules."""
    pts = octo(w, h, .4, y=y)
    m.loft(GR2, [sec(z - 14, pts), sec(z + 14, pts)], flat=True, caps=False)
    A, B = sec(z - 12, pts), sec(z + 12, pts)
    for i in (0, 2, 4, 6):
        ctx, fw, fd = face(m, A, B, i, i + 1)
        with ctx: dress(m, fw, fd, r, 20, 1, ['city', 'city2', 'pipes', 'stack', 'tanks'], 1.6)


def flank(m, r, s, x, y, z0, z1, h, out, mt=H1):
    """A long sponson hung on the flank, with a raked nose."""
    L_ = z1 - z0
    c = [(s * x, y - h, z0), (s * (x + out), y - h * .7, z0 + 8), (s * (x + out), y - h * .7, z1 - 25), (s * x, y - h, z1),
         (s * x, y + h, z0), (s * (x + out), y + h * .6, z0 + 8), (s * (x + out), y + h * .6, z1 - 30), (s * x, y + h, z1)]
    m.add(g_bevel(g_hull8(c), 1.5) if m.hi else g_hull8(c), mt)
    zc = (z0 + z1) / 2 - 8
    with on(m, (s * (x + out), y - h * .05, zc), (s, 0, 0)):
        m.box(GR2, (0, .3, 0), (h * .5, 1, L_ - 50), skip='-y')
        dress(m, h * .5, L_ - 50, r, max(10, h * .5), .9, ['trench', 'pipes', 'city2'])
        lights(m, (h * .4 * s, .8, -L_ / 2 + 30), (h * .4 * s, .8, L_ / 2 - 30), int(L_ / 8), 1.1, seed=int(z0))
    with m.at((s * (x + out * .45), y + h * .8, zc)): dress(m, out * .7, L_ - 50, r, max(10, out * .7), .7)


def spine(m, r):
    # A continuous inner keel ties the modules into one hull.
    m.loft(GR2, [sec(-620, octo(60, 38, .4)), sec(0, octo(50, 32, .4)), sec(470, octo(52, 34, .4))], flat=True, caps=False)
    plan = [  # z0, z1, half width, half height, kind, y
        (372, 470, 66, 44, 'keep', -4),
        (250, 366, 56, 32, 'deck', -6),
        (170, 244, 74, 52, 'box', -2),
        (20, 164, 58, 36, 'slab', 0),
        (-110, 14, 60, 42, 'drum', 0),
        (-200, -116, 80, 56, 'keep', 4),
        (-400, -206, 66, 40, 'deck', 2),
        (-470, -406, 86, 58, 'box', 6),
        (-604, -476, 76, 48, 'slab', 6),
    ]
    for i, (z0, z1, w, h, kind, y) in enumerate(plan):
        L_ = z1 - z0; zc = (z0 + z1) / 2
        collar(m, r, z0 - 3, w * .82, h * .82, y)
        module(m, r, z0, z1, w, h, kind, y, i)
        top = y + (min(w, h * 1.25) if kind == 'drum' else h)
        if i == 0:
            for s in (-1, 1): flank(m, r, s, w - 6, y - 14, z0 + 5, z1 - 10, 14, 16, H2)
            m.taper(H2, (0, y - h + 2, zc), (w * .8, 20, L_ * .8), (.8, .9), rot=(180, 0, 0))
        elif kind == 'deck':
            for s in (-1, 1):
                flank(m, r, s, w - 4, y - 6, z0 + 10, z1 - 5, h * .6, 20)
                for q in range(int(L_ // 60)): turret(m, (s * w * .5, top, z0 + 30 + q * 60), 6, s * 25)
                m.lamp((s * (w + 17), y, z1 - 30), '#ff3020' if s > 0 else '#40ff60', 5, 0, blink=.5, min=.002)
            # dorsal ridge
            m.add(g_hull8([(-14, top - 2, z0 + 10), (14, top - 2, z0 + 10), (14, top - 2, z1 - 10), (-14, top - 2, z1 - 10), (-8, top + 10, z0 + 20), (8, top + 10, z0 + 20), (8, top + 10, z1 - 40), (-8, top + 10, z1 - 40)]), H2)
            with m.at((0, top + 10, zc - 10)): dress(m, 14, L_ - 70, r, 14, .9, ['pipes', 'trench', 'city3'])
        elif kind in ('keep', 'box'):
            m.taper(H1, (0, top - 2, zc), (w * 1.1, 14, L_ * .8), (.8, .85), b=1.5)
            m.taper(WIN, (w * .08, top + 12, zc - 6), (w * .6, 12, L_ * .5), (.85, .85))
            m.taper(H2, (-w * .05, top + 24, zc - 10), (w * .35, 8, L_ * .3), (.8, .8))
            with m.at((-w * .05, top + 32, zc - 10)):
                dress(m, w * .26, L_ * .22, r, 12, 1, ['domes', 'stack', 'city']); mast(m, (4, 0, 0), 12, .8)
            for s in (-1, 1):
                # buttress towers
                for q in (-1, 1):
                    zz = zc + q * L_ * .28
                    m.add(g_hull8([(s * (w - 5), y - h - 8, zz - 12), (s * (w + 14), y - h + 6, zz - 9), (s * (w + 14), y - h + 6, zz + 9), (s * (w - 5), y - h - 8, zz + 12),
                                   (s * (w - 5), y + h + 6, zz - 12), (s * (w + 14), y + h - 12, zz - 9), (s * (w + 14), y + h - 12, zz + 9), (s * (w - 5), y + h + 6, zz + 12)]), H1)
                    with on(m, (s * (w + 14), y - 3, zz), (s, 0, 0)):
                        for t in range(4): m.box(P3, ((t - 1.5) * h * .35, 1, 0), (h * .25, 2, 10), skip='-y')
                with on(m, (s * w, y, zc), (s, 0, 0)):
                    m.cyl(P2, (0, 0, 0), min(14, L_ * .14), 8, 16); m.ball(P1, (0, 8, 0), min(12, L_ * .12), (1, .6, 1), 16, half=True)
            m.taper(H2, (0, y - h + 2, zc), (w * .8, 16, L_ * .7), (.7, .8), rot=(180, 0, 0))
        elif kind == 'slab':
            for q in range(3): dome(m, ((q - 1) * w * .45, top, z0 + L_ * (.25 + .25 * q)), 10 + (q % 2) * 5)
            for s in (-1, 1):
                for q in range(3): m.cyl(P2 if q % 2 else P1, (s * (w + 5 + (q % 2) * 3), y - 12 + q * 10, z0 - 10), 4, L_ + 20, 10, axis='z')
                for q in range(4): m.box(H3, (s * (w + 5), y - 2, z0 + 15 + q * (L_ - 30) / 3), (14, 36, 5))
            m.add(g_hull8([(-20, y - h, z0 + 10), (20, y - h, z0 + 10), (20, y - h, z1 - 10), (-20, y - h, z1 - 10), (-8, y - h - 22, z0 + 30), (8, y - h - 22, z0 + 30), (8, y - h - 22, z1 - 50), (-8, y - h - 22, z1 - 50)]), H2)
    # the great dorsal fin amidships, swept like a cathedral roof
    for s in (-1, 1):
        m.add(g_hull8([(s * 20, 40, -400), (s * 70, 30, -400), (s * 70, 30, -300), (s * 20, 40, -250), (s * 16, 78, -395), (s * 34, 74, -395), (s * 34, 70, -350), (s * 16, 76, -330)]), H1)
        with on(m, (s * 52, 52, -360), (s * 1, .9, 0)):
            armour(m, H2, 30, 50, 2); 
            if m.hi: greebles(m, KIT, 16, 30, 16, 3, 90 + s, smin=2)


def stern(m, r):
    z0, z1 = -770, -606
    collar(m, r, -612, 70, 46, 6)
    pts = octo(96, 50, .35, .3, 0)
    m.loft(H1, [sec(z0, pts, .96), sec(z0 + 10, pts), sec(z1 - 30, pts), sec(z1, pts, .85)], flat=True)
    A, B = sec(z0 + 12, pts), sec(z1 - 32, pts)
    for i in range(8):
        ctx, fw, fd = face(m, A, B, i, (i + 1) % 8, .2)
        with ctx:
            if i == 4: continue
            dress(m, fw * .95, fd, r, 22, .8)
    # aft command tower: the broad terraced block over the engines
    m.stack.append(m.stack[-1] @ T(0, 48, 0) @ S(1, .62, 1) @ T(0, -48, 0))
    m.taper(H1, (0, 48, -690), (150, 22, 120), (.85, .85))
    m.taper(H2, (0, 70, -700), (110, 16, 80), (.8, .8))
    m.box(WIN, (0, 92, -705), (120, 14, 30), 2)
    m.taper(H1, (0, 99, -705), (124, 8, 34), (.9, .7))
    for i in range(14): m.box(P2, (-63 + i * 9.7, 60, -632), (2.5, 24, 6), rot=(-22, 0, 0))
    for s in (-1, 1):
        dome(m, (s * 45, 107, -705), 9); mast(m, (s * 20, 107, -708), 12, .8)
    lights(m, (-58, 93, -689.5), (58, 93, -689.5), 24, 1.6, seed=3, gap=.1)
    m.stack.pop()
    with m.at((0, 50, -628)): dress(m, 120, 16, r, 16, .9)
    # engine face
    m.box(GR2, (0, 4, z0 - 1), (180, 76, 4))
    for i, x in enumerate((-58, 0, 58)):
        m.lathe(H2, [(30, 0), (31, 10), (28, 16)], 8, (x, 6, z0 + 2), axis='-z', a0=22.5, sharp=20)
        engine(m, (x, 6, z0 - 34), 25, 30)
        m.mark(['engineR', 'engine', 'engineL'][i], (x, 6, z0 - 36))
    for s in (-1, 1):
        for q in (-1, 1):
            m.cyl(P3, (s * 29, 6 + q * 30, z0), 6, 12, 10, axis='-z'); m.cyl(glow('#6aa0ff', 4, chan=1), (s * 29, 6 + q * 30, z0 - 12), 4.5, .5, 10, axis='-z')
    # the bumper and its sticker
    m.box(P2, (0, -50, z0 - 22), (170, 22, 14), 3)
    for x in (-60, -20, 20, 60): m.box(P3, (x, -46, z0 - 8), (10, 10, 24))
    m.box(Mat('paint', '#d8d6d0', .5, emit=.25, grime=.5, tile=20), (0, -50, z0 - 29.2), (150, 17, .6))
    m.decal('brake', (0, -50, z0 - 29.8), 148, 16, (0, 0, -1), glow=.55)
    m.mark('tail', (0, 0, z0 - 36)); m.mark('sticker', (0, -50, z0 - 30))


def ship(m):
    r = random.Random(1987)
    m.minfeat = 6
    # the head of the ship is built small and scaled up about the nose
    K = T(0, 0, 800) @ S(1.3, 1.25, 1.3) @ T(0, 0, -800)
    with m.at(M=K):
        with m.part('fore', (0, 0, 600)): prow(m, r); bay(m, r)
        with m.at(M=T(0, 30, 500) @ S(.8) @ T(0, -30, -500)): radar(m, r)
    spine(m, r)
    with m.part('aft', (0, 0, -700)): stern(m, r)
    m.mark('nose', (0, 3, 805))


def build(): export(ship, 'spaceball1', reach=45, lib=LIB)
