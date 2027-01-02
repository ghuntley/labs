"""pot-factory: the great hall of the potion works. A cavern of rough masonry and heavy millwork,
lit by teal sconces, warm hanging lamps and the glow of the brews themselves."""
from craft import *
from wild import bole, limb, crook, branchwork

STONE = ('masonry', '#86847a'); TR = ('dressed', '#8c887c'); TR2 = ('dressed', '#6e6c64')
TIM = ('hewn', '#66503c'); TIM2 = ('hewn', '#7c6046'); DARKT = ('hewn', '#46382c'); PL = ('planks', '#8a6440')
WD = ('hewn', '#84664a'); STAVE = '#8c6848'
TEAL = '#58d8c4'; WARM = '#ffb868'; RGB = ('#ff3a28', '#38e060', '#7a50ff')
X, Z, H = 26, 44, 26


# ------------------------------------------------------------------ masonry
def wall_skin(m, w, h, holes=(), seg=2.0, bulge=.12, y0=0, calm=()):
    """A gently uneven wall face on z=0. holes: [(x0, y0, x1, y1)] left open."""
    xs = sorted(set([round(-w / 2 + w * i / round(w / seg), 3) for i in range(round(w / seg) + 1)] + [v for q in holes for v in (q[0], q[2])]))
    ys = sorted(set([round(y0 + (h - y0) * i / round((h - y0) / seg), 3) for i in range(round((h - y0) / seg) + 1)] + [v for q in holes for v in (q[1], q[3])]))
    o = m.r.uniform(0, 50)
    def dep(x, y):
        e = min([hypot(max(a - x, 0, x - c), max(b - y, 0, y - d)) for a, b, c, d in list(holes) + list(calm)] or [9])
        return bulge * max(0, noise.noise(V((x * .15 + o, y * .15, 3))) + .5) * min(1, e / 2.5) * min(1, (w / 2 - abs(x)) / 2)
    G = np.array([[(x, y, dep(x, y)) for x in xs] for y in ys])
    P = []
    for j in range(len(ys) - 1):
        for i in range(len(xs) - 1):
            cx, cy = (xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2
            if any(a < cx < c and b < cy < d for a, b, c, d in holes): continue
            P += [[G[j, i], G[j, i + 1], G[j + 1, i + 1]], [G[j, i], G[j + 1, i + 1], G[j + 1, i]]]
    P = np.array(P); N = np.broadcast_to([0, 0, 1.], P.shape)
    return m.emit(P, N)


def pier(m, x, w=3.2, d=1.6, h=H, top=.45):
    """A massive tapering buttress with concave flanks, standing against the wall."""
    m.use(*STONE); rows = 10; G = []
    prof = [(-1, -.2), (-1, .55), (-.82, .9), (-.5, 1), (.5, 1), (.82, .9), (1, .55), (1, -.2)]
    for i in range(rows + 1):
        t = (i / rows) ** 1.4; k = top + (1 - top) * (1 - t) ** 2.4
        G.append([(x + px * w / 2 * k, h * t, pz * d * k) for px, pz in prof])
    sc = MATS['masonry']['scale']; G = np.array(G)
    u = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(G[2], axis=0), axis=1))])
    UV = np.stack([np.broadcast_to(u / sc + x * .37, G.shape[:2]), G[..., 1] / sc], -1)
    m.grid(G, UV, sharp=50)


def arch_ring(m, x, y, r, w=.6, d=.3, n=11, kind='round', mat=TR, depth=0.0, spring=None):
    """Chunky, slightly uneven voussoirs. With `spring` the jambs run down to y - spring."""
    A = arch_pts(r, y, kind, n); Bq = arch_pts(r + w, y, kind, n)
    if kind not in ('round', 'seg', 'ell'): Bq = [(px * (r + w) / r, y + (py - y) * (r + w * .8) / r) for px, py in A]
    for i in range(len(A) - 1):
        key = i == (len(A) - 1) // 2; g = 1.25 if key else m.r.uniform(.92, 1.08)
        q = [A[i], (A[i][0] + (Bq[i][0] - A[i][0]) * g, A[i][1] + (Bq[i][1] - A[i][1]) * g), (A[i + 1][0] + (Bq[i + 1][0] - A[i + 1][0]) * g, A[i + 1][1] + (Bq[i + 1][1] - A[i + 1][1]) * g), A[i + 1]]
        c = np.mean(q, 0); q = [tuple(c + (np.array(p) - c) * .96) for p in q]
        dd = d * (1.3 if key else m.r.uniform(.85, 1.1))
        m.use(mat[0], mulc(mat[1], m.r.uniform(.85, 1.12)))
        m.extrude([(x + px, py) for px, py in q], dd + depth, z=(dd - depth) / 2, bev=.03 if y < 14 else 0, back=False)
    if spring:
        k = max(2, round(spring / .6))
        for s in (-1, 1):
            for i in range(k):
                ww = w * (1.25 if i % 2 else .95); m.use(mat[0], mulc(mat[1], m.r.uniform(.85, 1.12)))
                m.box(x + s * (r + ww / 2), y - spring + i * spring / k, (d - depth) / 2, ww, spring / k - .03, d * m.r.uniform(.9, 1.1) + depth, bev=.03, skip='z')


def sconce(m, x, y, z=0, live=0, k=1.0, c=TEAL):
    """An iron bracket holding a teal wisp."""
    with m.at(x, y, z):
        m.use(*IRON); m.box(0, -.35, .04, .22, .7, .08, bev=0)
        m.tube([(0, -.1, .05), (0, -.14, .3), (0, .05, .55)], .035, 4, cap=False)
        m.lathe([(.03, 0), (.16, .12), (.2, .22)], 0, .02, .55, 6)
        for i in range(3): a = i * 2.1; m.rod((cos(a) * .18, .22, .55 + sin(a) * .18), (cos(a) * .08, .62, .55 + sin(a) * .08), .015, 3, cap=False)
        m.use('glow', c); m.lathe([(0, .14), (.13, .28), (.1, .42), (0, .62)], 0, 0, .55, 8, sharp=90)
        halo(m, 0, .35, .6, c, 1.3 * k, .4)
        spill(m, 0, .4, 1.3, c, .85 * k, 7.5 * k)
        if live: m.light(0, .6, 1.8, c, live, 14, kind='magic', haze=.8, flicker=.06)


def hanging_lamp(m, x, y, z, top, live=0, s=1.0):
    """A broad iron shade on a chain."""
    with m.at(x, y, z):
        m.use(*IRON); m.rod((0, .5 * s, 0), (0, top - y, 0), .035, 4, cap=False)
        m.lathe([(1.1 * s, 0), (.9 * s, .15 * s), (.35 * s, .5 * s), (.12 * s, .7 * s), (0, .75 * s)], n=14, sharp=60)
        m.use(*BRASS); m.lathe([(0, .5 * s), (1.05 * s, .02)], n=14)
        m.use('glow', WARM); m.ball(0, .05, 0, .28 * s, 8, sc=(1, 1.2, 1))
        halo(m, 0, -.1, 0, WARM, 2.2 * s, .35)
        if live: m.light(0, -1, 0, '#ffc890', live, 30, kind='lamp', flicker=.03, tag='hall', target=(0, -y, 0), angle=.75, penumbra=.8, haze=.6)


# ------------------------------------------------------------------ vessels
def trestle(m, r, h, n=6, w=.4, mat=TIM):
    m.use(*mat); P = [(cos(k * 2 * pi / n + .5) * r, sin(k * 2 * pi / n + .5) * r) for k in range(n)]
    for k, (x, z) in enumerate(P):
        hewn(m, (x * 1.12, 0, z * 1.12), (x, h, z), w, wob=.02)
        x2, z2 = P[(k + 1) % n]
        hewn(m, (x * 1.08, h * .25, z * 1.08), (x2 * 1.02, h * .85, z2 * 1.02), w * .5, wob=0)
        hewn(m, (x * 1.09, h * .3, z * 1.09), (x2 * 1.09, h * .3, z2 * 1.09), w * .5, wob=0)
        m.use(*TR2); m.box(x * 1.12, 0, z * 1.12, w * 1.6, .3, w * 1.6, bev=0, skip='y'); m.use(*mat)


def side_keg(m, r, y, a, s=1.0):
    """A little barrel slung on an arm off the side of a great tun."""
    with m.at(ry=a):
        m.use(*TIM); hewn(m, (0, y, r - .3), (0, y, r + 1.5 * s), .3 * s, .35 * s, wob=0)
        hewn(m, (0, y - 1.0 * s, r - .2), (0, y - .1, r + .9 * s), .18 * s, wob=0)
        with m.at(0, y - .55 * s, r + 1.5 * s):
            keg(m, .55 * s, 1.3 * s, '#84604a', 12)
            m.use(*IRON); m.lathe([(.5 * s, 1.3 * s), (.2 * s, 1.6 * s), (.08 * s, 1.9 * s), (0, 1.9 * s)], n=10)
            m.use(*COP); m.tube(spline([(0, 1.8 * s, 0), (0, 2.4 * s, -.3 * s), (0, 2.5 * s, -1.0 * s), (0, 2.3 * s, -1.7 * s)], 3), .07 * s, 6, cap=False)


def great_tun(m, d, r, h, i, c):
    """The towering brewing vessels: open staved tuns on trestles, some capped in copper."""
    b0 = 3.0; capped = i in (1, 3, 6); b1 = h - (2.2 if capped else .4)
    trestle(m, r * .85, b0 - .3)
    m.use(*TIM2); m.lathe([(0, b0 - .45), (r * 1.15, b0 - .45), (r * 1.18, b0 - .35), (r * 1.18, b0 - .05), (r * 1.12, b0), (0, b0)], n=24, sharp=40)
    for k in range(8):
        with m.at(ry=k * 45): m.box(0, b0 - .75, r * .7, .3, .32, r * 1.0, bev=0)
    R = tun(m, r, b0, b1, r * .93, 28, .12, [STAVE, '#84604a', '#94704e'][i % 3], (.06, .3, .62, .93), studs=10, depth=1.2, hw=.26, rows=5)
    if capped:
        m.use(*COP); rt = r * .95
        m.lathe([(rt, b1 - .1), (rt * 1.03, b1 + .1), (rt * .9, b1 + .7), (rt * .62, b1 + 1.4), (rt * .3, b1 + 1.9), (.36, b1 + 2.5), (.34, h + .6)], n=28, sharp=60, cols=[.7, 1, 1, 1.05, 1, .9, .8])
        hoop(m, rt * 1.02, b1 + .1, .2, .05, 28, BRASS, 20)
        m.use(*BRASS)
        for k in range(10):
            a = k * pi / 5; m.tube([(sin(a) * q * rt * 1.01, b1 + yy, cos(a) * q * rt * 1.01) for q, yy in ((1.03, .1), (.9, .7), (.62, 1.4), (.3, 1.9))], .035, 4, cap=False)
    else:
        pool(m, r * .86, b1 - .5, c, 24, 3)
        vapour(m, 0, b1, 0, c, 1.6, .16, 6, 6, 1.2, .08)
        spill(m, 0, b1 + 1.5, 0, c, 1.0, 8)
        # a stirring beam across the mouth
        m.use(*TIM); hewn(m, (-r, b1 + .1, 0), (r, b1 + .1, 0), .3, .3, wob=0); m.use(*WD); m.rod((.3, b1 - .8, 0), (.6, b1 + 2.2, .3), .09, 6)
    side_keg(m, r, b0 + 1.6, 62 if i % 2 else -62, 1.0)
    if i % 3 == 0: side_keg(m, r, b0 + 2.6, -70, .8)
    # tap, gauge and number
    with m.at(ry=-20 if i % 2 else 20):
        m.use(*BRASS); m.tube(spline([(0, b0 + .9, r - .1), (0, b0 + .9, r + .7), (0, b0 + .5, r + 1.0)], 3), .16, 8)
        m.cyl(0, b0 + .9, r + .05, .3, .15, 10, rx=90); valve(d, 0, b0 + 1.35, r + .5, .25, rx=-90)
        with m.at(0, 0, r + 1.0): keg(m, .5, 1.1)
    with m.at(ry=8 if i % 2 else -8):
        m.use(*BRASS); m.lathe([(.62, -.1), (.62, .12), (.5, .16)], 0, b0 + 3.2, r + .05, 18, rx=90)
        m.use('potion', c); m.lathe([(.5, .1), (.3, .18), (0, .2)], 0, b0 + 3.2, r + .05, 16, rx=90, sharp=80)
        for k in range(8): a = k * pi / 4; m.use(*BRASS); bolt(m, cos(a) * .56, b0 + 3.2 + sin(a) * .56, r + .2, .05)
        halo(m, 0, b0 + 3.2, r + .5, c, 1.3, .35); spill(m, 0, b0 + 3.0, r + 1.5, c, .7, 6)
        m.decal(('vat3', 'vat5', 'vat7', 'vat9')[i % 4], 0, b0 + 4.6 if b1 - b0 > 5.5 else b0 + 2.0, r + .16, 1.1)
    with d.at(ry=35 if i % 2 else -35): dial(d, 0, b0 + 2.4, r + .15, .35)
    # fire beneath
    m.use(*TR2); m.lathe([(1.3, 0), (1.25, .5), (1.0, .5), (1.0, .2)], n=12)
    m.use('glow', '#ff6a20'); m.lathe([(1.0, .3), (.5, .42), (0, .45)], n=10, cols=[.6, 1, 1.2])
    spill(m, 0, 1.0, 0, '#ff7030', 1.0, 5.5); halo(m, 0, .6, 0, '#ff7030', 1.8, .3)
    # ladder up the back
    with d.at(ry=150 if i % 2 else -150):
        with d.at(0, 0, r + 1.3): ladder(d, b0 + .6, .6, 14, TIM2)
    return capped


def vat(m, d, r, c, i):
    """A broad floor vat bound in iron, fed by a falling stream."""
    top = 1.75
    R = tun(m, r * .96, 0, top, r * 1.02, 32, .06, ['#7a5c44', '#70543e'][i % 2], (.15, .55, .88), thick=.28, depth=.6, studs=16, hw=.2, rows=3, bottom=False)
    m.use(*IRON); m.lathe([(r * 1.02 + .06, top - .08), (r * 1.02 + .06, top + .04), (r * 1.02 - .32, top + .04), (r * 1.02 - .32, top - .1)], n=36, sharp=40)
    pool(m, r * 1.02 - .3, top - .28, c, 32, 5)
    m.light(0, 3.6, 0, c, 40, 15, kind='magic', priority=1.4, haze=.7)
    spill(m, 0, 2.4, 0, c, 1.1, 10)
    vapour(m, 0, top, 0, c, 1.5, .13, 8, 5, r * .6, .1)
    # drips over the rim and splashes on the floor
    for k in range(3):
        a = m.r.uniform(20, 160)
        with d.at(ry=a): d.decal('drips', 0, top - .55, r * 1.02 + .12, 1.3, 1.0, tint=mulc(c, .5))
    # feed: a timber launder on a gallows
    px = -21 - m.world((0, 0, 0)).x; fx = -r * .35
    duct(m, [(px, 6.6, 0), (fx, 6.6, 0), (fx, 5.6, 0)], .32, COP, .8, 3, 12, BRASS)
    m.use(*BRASS); m.lathe([(.5, 5.25), (.55, 5.3), (.36, 5.7)], fx, 0, 0, 14)
    stream(m, [(fx, 5.4, 0), (fx, top - .35, 0)], .3, .38, c, 12)
    spill(m, fx, 4, 0, c, .8, 6)
    halo(m, fx, top, 0, c, 2.2, .35)
    vapour(m, fx, top - .2, 0, c, .07, 2.5, 14, 2.2, .9, .5, 'ember')
    # gallows for the stirrer
    m.use(*TIM)
    for s in (-1, 1):
        post_(m, r * .3, s * (r + .45), 0, 4.9, .36)
        brace(m, (r * .3, 3.4, s * (r + .45)), (r * .3, 4.5, s * (r - .9)), .22, .3, (r * .3, 4.5, s * (r + .45)))
        hewn(m, (r * .3 + 1.0, 0, s * (r + .45)), (r * .3, 2.4, s * (r + .45)), .2, wob=0)
        m.use(*TIM)
    hewn(m, (r * .3, 4.6, -r - .9), (r * .3, 4.6, r + .9), .34, .42)
    for s in (-1, 1): strap(m, (r * .3, 4.6, s * (r + .45)), (0, 0, 1), .36, .44, .5)
    # step and pails
    with d.at(ry=200 + i * 30):
        with d.at(0, 0, r + .7):
            m2 = d; m2.use(*TIM2); m2.box(0, .5, 0, 1.6, .08, .8, bev=.01); m2.box(0, .25, .55, 1.2, .06, .35, bev=0)
            m2.use(*TIM)
            for sx in (-.7, .7):
                for sz in (-.3, .3): m2.box(sx, 0, sz, .1, .5, .1, bev=0)
    put(d, 'pail', r * .2, 0, r + 1.0, i * 50, 1.3); put(d, 'washtub', -r * .5, 0, -r - .8, 0, 1.3)


def stirrer(sp, r):
    sp.use(*WD); sp.rod((0, 1.2, 0), (0, 5.2, 0), .11, 8)
    for k in range(4):
        with sp.at(ry=k * 90):
            sp.box(.75, 1.3, 0, 1.5, .4, .1, bev=0); sp.box(1.3, 1.2, 0, .12, .9, .3, bev=0); sp.beam((0, 2.4, 0), (1.3, 1.9, 0), .08, .08, bev=0)
    with sp.at(0, 3.9, 0, rx=90): cog(sp, .7, 12, .16, WD, 4, None, 16)


def cage(m, d, kind):
    """A gilded cage on a wheeled cart."""
    y0 = .75; w = 2.3
    m.use(*TIM2); m.box(0, y0 - .3, 0, w + .3, .3, w + .3, bev=.04)
    m.use(*TIM); m.box(0, y0 - .5, 0, w - .4, .2, w - .4, bev=0)
    for s in (-1, 1):
        for q in (-1, 1):
            m.use(*TIM2); m.cyl(s * (w / 2 + .2) - .06, .38, q * .8, .38, .12, 12, rz=-90, bev=0); m.use(*IRON); m.cyl(s * (w / 2 + .2) - .08, .38, q * .8, .1, .16, 6, rz=-90, bev=0)
    m.use(*TIM); m.beam((0, .5, w / 2), (0, .15, w / 2 + 1.3), .1, .1, bev=0); m.beam((-.4, .15, w / 2 + 1.3), (.4, .15, w / 2 + 1.3), .08, .08, bev=0)
    hgt = 2.5; hw = w / 2 - .05
    m.use('gold', '#c8a050')
    for s in (-1, 1):
        for i in range(1, 12):
            t = -hw + i * 2 * hw / 12
            m.rod((t, y0, s * hw), (t, y0 + hgt, s * hw), .018, 3, cap=False); m.rod((s * hw, y0, t), (s * hw, y0 + hgt, t), .018, 3, cap=False)
        for q in (-1, 1): m.box(s * hw, y0, q * hw, .08, hgt, .08, bev=0)
        for yy in (y0, y0 + hgt * .5, y0 + hgt - .06):
            m.box(0, yy, s * hw, w, .06, .06, bev=0); m.box(s * hw, yy, 0, .06, .06, w, bev=0)
    # hipped roof of bars under a cap
    for i in range(12):
        t = -hw + i * 2 * hw / 12
        for (ax, az) in ((t, -hw), (t, hw), (-hw, t), (hw, t)): m.rod((ax, y0 + hgt, az), (ax * .15, y0 + hgt + .8, az * .15), .016, 3, cap=False)
    m.lathe([(.5, y0 + hgt + .65), (.2, y0 + hgt + .9), (.05, y0 + hgt + 1.1), (0, y0 + hgt + 1.3)], n=4, phase=45, smooth=False)
    m.torus(0, y0 + hgt + 1.4, 0, .12, .025, 10, 4, rx=90)
    m.use('hay'); m.box(0, y0, 0, w - .1, .06, w - .1, bev=0, skip='y')
    if kind == 0:
        # a clutch of glowing embers in a nest: something fiery sleeps here
        m.use('hay', (.7, .6, .5)); m.torus(0, y0 + .15, 0, .5, .18, 12, 5)
        for k, (x, z) in enumerate(((0, 0), (.25, .15), (-.2, .2), (.05, -.25))):
            m.use('glow', '#ff9030'); m.ball(x, y0 + .3, z, .16, 8, sc=(1, 1.3, 1))
        halo(m, 0, y0 + .6, 0, '#ff9030', 2.0, .5); spill(m, 0, y0 + 1, 0, '#ff9030', 1.2, 7)
        vapour(m, 0, y0 + .4, 0, '#ffa040', .05, 3, 12, 2.2, .4, .4, 'ember')
        m.light(0, y0 + 1.2, 0, '#ffa040', 12, 8, kind='fire')
    else:
        m.use(*TIM); m.rod((-hw, y0 + 1.4, 0), (hw, y0 + 1.4, 0), .04, 5)
        for k in range(5):
            x = -.8 + k * .4; vapour(m, x, y0 + .6 + (k % 3) * .5, (k % 2 - .5) * .8, ['#ffe080', '#a0e0ff', '#ffa0e0'][k % 3], .09, 3, 3, 1.2, .3, .25, 'mote')
        halo(m, 0, y0 + 1.2, 0, '#ffd890', 1.8, .3); spill(m, 0, y0 + 1.2, 0, '#ffd890', .8, 6)


def tank(m, d, c, i):
    """A square glazed mixing tank in a timber frame."""
    w = 2.0; y0, y1 = .35, 1.7; hw = w / 2
    m.use(*TIM); m.box(0, 0, 0, w + .2, y0, w + .2, bev=.03, skip='y')
    for sx in (-1, 1):
        for sz in (-1, 1): post_(m, sx * hw, sz * hw, 0, y1 + .2, .2, wob=0)
    for s in (-1, 1):
        hewn(m, (-hw - .1, y1, s * hw), (hw + .1, y1, s * hw), .16, .16, wob=0); hewn(m, (s * hw, y1, -hw - .1), (s * hw, y1, hw + .1), .16, .16, wob=0)
    lvl = 1.25
    m.use('potion', mulc(c, .4)); paint(m.box(0, y0, 0, w - .12, lvl - y0, w - .12, bev=0, skip='yY', seg=.45), lambda P, N: .35 + 1.0 * np.clip((P[..., 1] - y0) / (lvl - y0), 0, 1) ** 2)
    m.use('brew', c); q = hw - .06
    m.grid([[(-q, lvl, q), (q, lvl, q)], [(-q, lvl, -q), (q, lvl, -q)]], [[(.15, .85), (.85, .85)], [(.15, .15), (.85, .15)]], smooth=False)
    m.use('glass', '#c8d8d8'); m.box(0, y0, 0, w - .04, y1 - y0, w - .04, bev=0, skip='yY')
    m.use(*WD); m.rod((.3, .8, .2), (-.5, 2.8, -.3), .05, 6); m.box(.3, .9, .2, .3, .5, .05, bev=0, rz=22)
    vapour(m, 0, lvl, 0, c, .8, .16, 6, 2.6, .6, .14)
    spill(m, 0, 1.6, 0, c, 1.1, 6.5); halo(m, 0, 1.6, 0, c, 1.8, .2)


def tub(m, d, r, c):
    tun(m, r, 0, 1.3, r * 1.06, 24, .03, STAVE, (.15, .8), depth=.5, studs=12, rows=2, bottom=False)
    pool(m, r * .98, 1.1, c, 20, 3)
    m.use(*TIM)
    for s in (-1, 1): post_(m, s * (r + .2), 0, 0, 3.5, .28, wob=0); brace(m, (s * (r + .2), 2.5, 0), (s * (r - .6), 3.3, 0), .16, .3, (s * (r + .2), 3.3, 0))
    hewn(m, (-r - .6, 3.35, 0), (r + .6, 3.35, 0), .28, .32, wob=0)
    m.use(*WD); m.rod((.3, .8, 0), (-.2, 4.0, .2), .07, 6)
    with m.at(.6, 2.2, .5):
        m.use(*COP); m.lathe([(0, 0), (.35, .08), (.45, .4), (.2, .8), (.08, 1.0), (.08, 1.2)], n=14, sharp=60)
        m.use(*BRASS); m.rod((0, 0, 0), (0, -.3, 0), .05, 6)
        stream(m, [(0, -.3, 0), (0, -1.15, 0)], .05, .07, c, 6)
    m.use(*TIM); hewn(m, (.6, 3.35, 0), (.6, 3.35, .7), .15, .15, wob=0)
    m.light(0, 2.6, 0, c, 14, 8, kind='magic'); spill(m, 0, 1.8, 0, c, 1.0, 6.5)
    vapour(m, 0, 1.2, 0, c, .9, .14, 6, 3, .8, .12)


def conveyor(m, d, x, z0, z1, y=1.05, w=1.2):
    """A long slatted bottling line on a framed timber bed."""
    L = z1 - z0; zc = (z0 + z1) / 2
    m.use(*DARKT); m.box(x, .15, zc, w - .2, y - .35, L, bev=0, skip='y')
    m.use('hewn', '#76604a'); m.box(x, y - .12, zc, w - .1, .12, L, bev=0, skip='y', grain=0)
    n = int(L / 2.5)
    for i in range(n + 1):
        z = z0 + L * i / n
        for s in (-1, 1):
            m.use(*TIM); m.box(x + s * (w / 2 - .05), 0, z, .18, y + .05, .24, bev=.02, skip='y')
            d.use(*IRON); bolt(d, x + s * (w / 2 + .04), y - .2, z, .05, (s, 0, 0))
        if i < n:
            for s in (-1, 1):
                m.use('hewn', mulc('#76604a', m.r.uniform(.8, 1.1))); m.box(x + s * (w / 2 - .1), .25, z + L / n / 2, .06, y - .55, L / n - .3, bev=0, grain=2)
                if i % 4 == 0 and s > 0:
                    with d.at(x + s * (w / 2 - .04), .55, z + L / n / 2, 90): cog(d, .3, 10, .08, IRON, 4, None, 12)
    for s in (-1, 1):
        m.use(*TIM2); m.box(x + s * (w / 2 - .02), y - .25, zc, .12, .2, L, bev=0)
        m.use(*IRON); m.box(x + s * (w / 2 - .02), y + .12, zc, .05, .05, L, bev=0)
    # kerb of pale setts along the aisle side
    m.use('dressed', '#8a7c64')
    for i in range(int(L / 1.0)): m.box(x + w / 2 + .35, 0, z0 + .5 + i, .4, .03, .96, bev=0, skip='y')


def filler(m, d, x, z, flip):
    """The bottling tower at each end of the line, with three glowing risers."""
    with m.at(x, 0, z, 180 if flip else 0), d.at(x, 0, z, 180 if flip else 0):
        m.use('staves', '#7a5c44'); m.box(0, 0, 0, 2.2, 2.8, 2.0, bev=0, skip='y')
        m.use(*TIM)
        for sx in (-1, 1):
            for sz in (-1, 1): post_(m, sx * 1.1, sz * 1.0, 0, 7.2 if sz < 0 else 3.0, .28, wob=0)
            hewn(m, (sx * 1.1, 2.9, -1.2), (sx * 1.1, 2.9, 1.2), .25, .25, wob=0)
        for yy in (2.9, 5.0, 7.1): hewn(m, (-1.4, yy, -1.0), (1.4, yy, -1.0), .25, .3, wob=0)
        m.use(*DARKT); m.box(0, 3.0, -1.1, 2.2, 4.1, .1, bev=0); m.box(0, 1.0, 1.01, 1.3, .9, .02, bev=0)
        m.use('matte', '#0c0a08'); m.box(0, 1.05, 1.03, 1.1, .75, .01, bev=0)
        for k, c in enumerate(RGB):
            xx = (k - 1) * .55
            m.use('flow', c); m.tube([(xx, 3.0, -.8), (xx, 7.0, -.8)], .14, 8, cap=False)
            m.use(*BRASS)
            for yy in (3.1, 5.0, 6.9): collar(m, (xx, yy, -.8), (0, 1, 0), .15, 8)
            duct(m, [(xx, 3.3, -.8), (xx, 3.3, .6), (xx, 2.4, .6)], .07, COP, .2, 0, 6)
        spill(m, 0, 5, .5, '#c080ff', .9, 7)
        halo(m, -.55, 5, -.6, RGB[0], 1.2, .25); halo(m, .55, 5, -.6, RGB[2], 1.2, .25); halo(m, 0, 5.6, -.6, RGB[1], 1.2, .25)
        m.use(*COP); m.lathe([(0, 2.9), (.7, 3.0), (.85, 3.5), (.6, 4.1), (.2, 4.4), (.2, 4.8)], 0, 0, .1, 16, sharp=60)
        dial(d, 1.12, 2.0, 0, .3, 90); dial(d, -1.12, 2.0, 0, .3, -90)
        signboard(d, 'warn0' if not flip else 'bottling', 1.12, 1.1, 0, .9 if not flip else 1.4, ry=90)


def ramp(m, x, y, z0, z1, rise, w=4):
    """Plank ramp climbing from (z0,y) to (z1,y+rise)."""
    m.use(*DARKT); m.beam((x, y - .14, z0), (x, y + rise - .14, z1), w, .16, bev=0)
    n = int(abs(z1 - z0) / .5)
    for i in range(n):
        t0, t1 = i / n, (i + .94) / n; m.use('hewn', mulc('#806850', m.r.uniform(.82, 1.15)))
        za, zb = z0 + (z1 - z0) * t0, z0 + (z1 - z0) * t1; ya, yb = y + rise * t0, y + rise * t1
        m.grid([[(x - w / 2, ya, za), (x + w / 2, ya, za)], [(x - w / 2, yb, zb), (x + w / 2, yb, zb)]], smooth=False, grain=0)
        if i % 2: m.use(*TIM); m.box(x, (ya + yb) / 2 - .03, (za + zb) / 2, w - .3, .07, .1, bev=0, skip='y')
    for s in (-1, 1):
        m.use(*TIM); hewn(m, (x + s * w / 2, y - .2, z0), (x + s * w / 2, y + rise - .2, z1), .3, .55, wob=0)
        for t in (.35, .7, .98):
            zz = z0 + (z1 - z0) * t; m.use(*TIM); post_(m, x + s * (w / 2 - .2), zz, 0, y + rise * t - .3, .36, wob=0)
        hewn(m, (x + s * (w / 2 - .2), .3, z0 + (z1 - z0) * .7), (x + s * (w / 2 - .2), y + rise * .9 - .6, z0 + (z1 - z0) * .98), .2, wob=0)
        rail2(m, (x + s * w / 2, y, z0), (x + s * w / 2, y + rise, z1), 1.0, 2.5, .14, TIM2)


def scaffold(m, x0, z0, x1, z1, y, step=5, along='x', deck=True):
    if deck: m.use('hewn', '#806850'); plank_deck(m, x0, z0, x1, z1, y, .5, .2, along)
    else: m.use(*DARKT); m.span(x0, y - .25, z0, x1, y, z1, bev=0)
    nx, nz = max(1, round((x1 - x0) / step)), max(1, round((z1 - z0) / step))
    Xs = [x0 + .25 + (x1 - x0 - .5) * i / nx for i in range(nx + 1)]; Zs = [z0 + .25 + (z1 - z0 - .5) * j / nz for j in range(nz + 1)]
    m.use(*TIM)
    def bay(a, b):
        a, b = V(a), V(b); up = V((0, 1, 0)); mid = a.lerp(b, .5)
        hewn(m, a + up * .4, b + up * (y - .9), .22, .22, wob=0); hewn(m, a + up * (y - .9), b + up * .4, .22, .22, wob=0)
        if y > 4: hewn(m, a + up * y * .5, b + up * y * .5, .25, .3, wob=0)
    for i, x in enumerate(Xs):
        for j, z in enumerate(Zs):
            if 0 < i < nx and 0 < j < nz: continue
            post_(m, x, z, 0, y - .2, .48, wob=.02)
            strap(m, (x, y * .5, z), (0, 1, 0), .48, .48, .3)
            if i in (0, nx) and j < nz: bay((x, 0, z), (x, 0, Zs[j + 1]))
            if j in (0, nz) and i < nx: bay((x, 0, z), (Xs[i + 1], 0, z))
    for x in (x0 + .25, x1 - .25): hewn(m, (x, y - .5, z0), (x, y - .5, z1), .4, .55, wob=0)
    for z in (z0 + .25, z1 - .25): hewn(m, (x0, y - .5, z), (x1, y - .5, z), .4, .55, wob=0)
    # joist ends
    for z in np.arange(z0 + 1, z1 - .5, 1.5):
        for x, s in ((x0, -1), (x1, 1)): m.box(x + s * .05, y - .45, z, .5, .22, .2, bev=0)
    m.use('staves', '#3e2c20'); m.span(x0 + .7, 0, z0 + .7, x1 - .7, y - .3, z1 - .7, bev=0, skip='yY')


def stores(m, x, z, sx, sy, sz, kind, r):
    """A purposeful stack filling a footprint."""
    put = lambda *a, **k: globals()['put'](*a, keep=1, **k)
    if kind == 'kegs':
        nx, nz = max(1, round(sx / .95)), max(1, round(sz / .95))
        for i in range(nx):
            for j in range(nz):
                px, pz = x - sx / 2 + sx * (i + .5) / nx, z - sz / 2 + sz * (j + .5) / nz
                put(m, r.choice(('keg', 'barrel', 'keg')), px, 0, pz, r.uniform(0, 360), round(r.uniform(.95, 1.1), 2))
                if sy > 1.5 and (i + j) % 3 == 0: put(m, 'keg_s', px, 1.0, pz, r.uniform(0, 360), 1.2)
    elif kind == 'sacks':
        nx, nz = max(1, round(sx / 1.2)), max(1, round(sz / 1.2))
        for i in range(nx):
            for j in range(nz):
                px, pz = x - sx / 2 + sx * (i + .5) / nx, z - sz / 2 + sz * (j + .5) / nz
                put(m, 'pallet', px, 0, pz, 0, .85); put(m, 'sacks', px, .11, pz, r.choice((0, 90, 180)) + r.uniform(-8, 8), 1.05)
                if sy > 1.5 and (i + j) % 2: put(m, 'sacks', px, .9, pz, 45, .9)
    else:
        nx, nz, ny = max(1, round(sx / 1.15)), max(1, round(sz / 1.15)), max(1, round(sy / 1.1))
        q = [round(sx / nx, 2), round(sy / ny, 2), round(sz / nz, 2)]
        for i in range(nx):
            for j in range(nz):
                for k in range(ny):
                    if k and k == ny - 1 and (i + j) % 2:
                        if r.random() < .5: put(m, r.choice(('bottles', 'crock0', 'crate_c')), x - sx / 2 + q[0] * (i + .5), q[1] * k, z - sz / 2 + q[2] * (j + .5), r.uniform(0, 360), 1.1)
                        continue
                    if 0 < i < nx - 1 and 0 < j < nz - 1 and k < ny - 1: continue
                    put(m, 'crate_lo', x - sx / 2 + q[0] * (i + .5), q[1] * k, z - sz / 2 + q[2] * (j + .5), r.choice((0, 180)) + r.uniform(-4, 4), q, c=r.choice(('#ffffff', '#e0d0c0', '#c8b8a8', '#f0e0c8')))


def cluster(m, x, z, r, n=5, rad=1.2, y=0, kinds=('keg', 'barrel', 'crate_lo', 'sack', 'crate_b', 'crock0', 'sack_lie', 'keg_s', 'longbox')):
    """Loose goods gathered around a spot without overlapping."""
    placed = []
    for _ in range(n * 6):
        if len(placed) >= n: break
        a = r.uniform(0, 6.3); dd = rad * sqrt(r.random()); px, pz = x + cos(a) * dd, z + sin(a) * dd
        if any(hypot(px - u, pz - v) < .95 for u, v in placed): continue
        if abs(px) > X - .6 or abs(pz) > Z - .6: continue
        placed.append((px, pz)); k = r.choice(kinds)
        put(m, k, px, y, pz, r.uniform(0, 360), round(r.uniform(.95, 1.2), 2))
        if k == 'crate_lo' and r.random() < .6:
            m.inst[-1][6]['keep'] = 1; put(m, r.choice(('crate_c', 'bottles', 'crock2', 'basket')), px, 1.08, pz, r.uniform(0, 360), 1.0)


def risers(m, x, y0, y1, z=.25, gap=.5):
    """Three glowing feed pipes in a timber chase on the wall."""
    m.use(*DARKT); m.box(x, y0, .06, gap * 3 + .5, y1 - y0, .12, bev=0, skip='z')
    m.use(*TIM)
    for s in (-1, 1): post_(m, x + s * (gap * 1.5 + .3), .2, y0, y1, .25, wob=0)
    for yy in np.arange(y0 + .4, y1, 3.2): hewn(m, (x - gap * 1.5 - .4, yy, .12), (x + gap * 1.5 + .4, yy, .12), .2, .25, wob=0)
    for k, c in enumerate(RGB):
        xx = x + (k - 1) * gap
        m.use('flow', c); m.tube([(xx, y0, z + .1), (xx, y1, z + .1)], .15, 8, cap=False)
        m.use(*BRASS)
        for yy in np.arange(y0 + .4, y1, 3.2): collar(m, (xx, yy, z + .1), (0, 1, 0), .16, 6)
        spill(m, xx, y0 + 1, 1.5, c, .45, 5, to=(xx, y1 - 1, 1.5))


def great_tree(m):
    """The ancient trunk that grows through the north wall around the Potion Room door."""
    r = random.Random(7); m.use('oakbark', (1.05, 1.0, .95))
    P = spline([(0, 5.0, -1.6), (.3, 8, -1.3), (-.4, 13, -1.5), (.5, 19, -1.6), (0, 30, -1.8)], 6)
    n = len(P); bole(m, P, [3.6 - 1.5 * (i / (n - 1)) ** .7 for i in range(n)], 32, 5, furrows=11, depth=.1, twist=.04, rough=.08)
    for s in (-1, 1):
        for k, (ex, ez, w0) in enumerate(((7.0, 1.0, 1.8), (5.2, 2.6, 1.25), (10.5, .3, 1.1), (4.0, 1.2, .9))):
            Q = spline([(s * (1.0 + k * .4), 8.5 - k * .6, -1.0), (s * (3.0 + k * .35), 5.6 - k * .7, .1), (s * (3.6 + k * .45), 2.6 - k * .4, .5 + k * .25), (s * (ex * .82), .5, ez * .8), (s * ex, -.8, ez)], 5)
            L = len(Q); bole(m, Q, [w0 * (1 - .72 * i / (L - 1)) for i in range(L)], 10, 10 + k + s, furrows=5, depth=.1, twist=.08, rough=.1)
            for j in range(2):
                p = Q[8 + j * 5]; tips = []
                limb(m, spline([p, p + V((s * 1.5, -p.y * .5, .6 + j * .5)), p + V((s * (2.5 + j), -p.y - .3, 1.0 + j))], 4), w0 * .3, .08, 6, .1)
        for k, (a, b) in enumerate(((12, 19), (17, 23))):
            Q = spline([(s * 1, a, -1.0), (s * 5, a + 3, .6), (s * 10, b, 2.2), (s * 16, b + 3, 4.5)], 4)
            limb(m, Q, 1.3, .3, 10, .15)
            for j in (5, 8):
                tips = []; branchwork(m, r, Q[j], V((s * .6, .3 if j == 5 else -.2, .8)), 5, .45, 1, tips, 3, n=6)


def build(B):
    L = B.layout('factory'); WY, DY, BY = L.WALK_Y, L.DECK_Y, L.BELT_Y
    r = random.Random(11)
    m = B.mesh('main', ao=2.5, ground=0, rays=8, flat=['dressed', 'roundel', 'gold', 'copper', 'deco2', 'matte', 'masonry']); sh = B.mesh('shell', ao=3, rays=6, noshadow=True)
    hi = B.mesh('roof', ao=0, ground=None, noEdges=True, noshadow=True)
    d = B.mesh('detail', ao=1.0, ground=0, rays=6, detail=2, noshadow=True, noocc=True)

    # ---------------- floor
    sh.use('setts', '#7c7c7c'); fl = floor(sh, -X, -Z, X, Z, 0, 3)
    paint(fl, lambda P, N: .72 + .28 * np.clip(np.minimum(X - np.abs(P[..., 0]), Z - np.abs(P[..., 2])) / 8, 0, 1) * (.9 + .2 * np.sin(P[..., 0] * .31 + P[..., 2] * .17) * np.sin(P[..., 2] * .23)))
    RX, RZ, RR = 1.5, -17, 7.0
    m.flags = NO_AO | NO_OCC
    # the smooth walkway and its slate borders
    for a, b in ((-Z, RZ - RR + .5), (RZ + RR - .5, Z)):
        n = max(1, round((b - a) / 2.4))
        for i in range(n):
            za, zb = a + (b - a) * i / n, a + (b - a) * (i + 1) / n
            m.use('dressed', mulc('#8e9098', r.uniform(.93, 1.05))); m.span(-1.7, 0, za + .02, 1.7, .012, zb - .02, bev=0, skip='y')
            for s in (-1, 1):
                for k in range(2):
                    zc = za + (zb - za) * k / 2; m.use('dressed', mulc('#5c5c62', r.uniform(.9, 1.1))); m.span(s * 1.74, 0, zc + .02, s * 2.9, .012, zc + (zb - za) / 2 - .02, bev=0, skip='y')
    m.use('roundel', 1.25)
    n = 48; G = [[(RX + RR * (i / 6) * cos(j / n * 2 * pi), .02, RZ + RR * (i / 6) * sin(j / n * 2 * pi)) for j in range(n + 1)] for i in range(7)]
    m.grid(G, [[(.5 + .495 * (i / 6) * cos(j / n * 2 * pi), .5 + .495 * (i / 6) * sin(j / n * 2 * pi)) for j in range(n + 1)] for i in range(7)], vn=np.broadcast_to([0, 1., 0], (7, n + 1, 3)))
    # a worn ochre guide line beside the line
    for i in range(60):
        z = -6 + i * .75
        if r.random() < .25: continue
        m.use('dressed', mulc('#8a7448', r.uniform(.7, 1))); m.span(4.3, 0, z, 4.44, .01, z + .7, bev=0, skip='yxXzZ')
    m.flags = 0
    for x, z in ((-3.6, 20), (3.6, 4), (-3.6, -2), (6, 30), (-10, -18), (12, 8)):
        m.use('matte', '#141210'); m.box(x, 0, z, 1.0, .014, 1.0, bev=0, skip='yxXzZ'); flat(m, 'grate', x, .02, z, 1.1, 1.1)

    # ---------------- walls
    S = sides(-X, -Z, X, Z)
    ew = [(z, 15, 3, 7) for z in (-27.5, -5.5, 16.5)]
    sw_ = (10, 7, 7, 9)  # south wall: local x = -world x
    rect = lambda w: (w[0] - w[2] / 2, w[1], w[0] + w[2] / 2, w[1] + w[3])
    for k, f in S.items():
        wins = ew if k == 'e' else [sw_] if k == 's' else []
        with on(sh, f):
            sh.use(*STONE); calm = {'w': [(-38, 7, -34, 12)], 'n': [(-13, 7, -9, 12), (-3, 0, 3, 6)]}.get(k, [])
            ch = wall_skin(sh, f[4], H, [rect(w) for w in wins], 2.5, .18, calm=calm)
            paint(ch, lambda P, N: .7 + .3 * np.clip(P[..., 1] / 3, 0, 1))
            for w in wins:  # fill the spandrels and line the reveal
                O = hole(*w); x0, y0, x1, y1 = rect(w)
                sh.extrude([(x0, y0 - .01), (x1, y0 - .01), (x1, y1), (x0, y1)], 1.2, z=-.6, holes=[O], back=False)
        with on(m, f):
            hw = f[4] / 2
            gaps = [(-4, 4)] if k == 'n' else []
            m.use(*TR2); runs(m, [(0, 0), (.35, 0), (.35, .9), (.2, 1.1), (0, 1.1)], -hw, hw, 0, gaps)
            # a course of pale glazed tiles
            m.use('dressed', '#9a9e94'); runs(m, [(0, 0), (.2, 0), (.22, .1), (.22, 1.5), (.3, 1.6), (.3, 1.75), (0, 1.8)], -hw, hw, 9.6 if k != 'w' else 12.4, [(5.5, 14.5)] if k == 's' else [(-5, 5)] if k == 'n' else [])
            m.use(*TR2)
            for xx in np.arange(-hw + .6, hw, 1.6):
                if (k == 's' and 5.5 < xx < 14.5) or (k == 'n' and abs(xx) < 5): continue
                m.box(xx, (9.6 if k != 'w' else 12.4) + .1, .225, .04, 1.4, .02, bev=0, skip='zyY')
    for w in ew:
        with on(m, S['e']):
            O = hole(*w); arch_ring(m, w[0], w[1] + w[3] - w[2] / 2, w[2] / 2, .5, .3, 9, spring=w[3] - w[2] / 2)
            m.use(*TR); m.box(w[0], w[1] - .3, .1, w[2] + 1.4, .3, .6, bev=.03)
            pane(m, O, -.9, 'lattice', 'decolit', (.3, .32, .3))
        m.rec('volumes', kind='shaft', pos=(X, 18.5, w[0]), to=(X - 13, -2, w[0] - 7.8), radius=1.6, radius2=3.0, density=.3, tag='sun')
    with on(m, S['s']):
        O = hole(*sw_); arch_ring(m, 10, 16 - 3.5, 3.5, .8, .4, 13, spring=5.5)
        m.use(*TR); m.box(10, 6.6, .1, 9, .4, .8, bev=.04)
        pane(m, O, -.8, mat='glass'); m.use(*IRON)
        for i in range(1, 5): bx = 6.5 + 7 * i / 5; m.box(bx, 7, -.8, .1, 5.5 + sqrt(max(0, 12.25 - (bx - 10) ** 2)), .1, bev=0)
        for j in range(1, 5): m.box(10, 7 + j * 1.4, -.8, 7, .1, .1, bev=0)
    # piers
    for px, pz in L.PIERS:
        k = 'e' if px == 26 else 'w' if px == -26 else 'n' if pz == -44 else 's'
        with on(m, S[k]): pier(m, along(S[k], px, pz), 4.2, 1.5)

    # blind arcading high on the west and north walls
    def arcade(k, xs, y=15.5, w=6, h=7):
        with on(m, S[k]):
            for x in xs:
                O = hole(x, y, w, h, 'round', 10)
                m.use('masonry', '#4e4c48'); m.extrude(O, .3, z=.1, back=False)
                m.use(*STONE); frame(m, O, .7, .7, 0, True)
                arch_ring(m, x, y + h - w / 2, w / 2, .55, .85, 9)
    arcade('w', [-27.5, -5.5, 16.5], 15.5, 7, 8)
    arcade('n', [-20, 14], 15, 7, 8)

    # timber framing on the walls
    for k in ('w', 'e'):
        with on(m, S[k]):
            m.use(*TIM); yb = 14.6 if k == 'w' else 12.0
            hewn(m, (-44, yb, .45), (44, yb, .45), .6, .7, wob=0)
            for x in range(-33, 40, 11):
                if k == 'e' and any(abs(x - p[1]) < 3 for p in L.PIERS if p[0] == 26): continue
                lx = along(S[k], 0, x); m.use(*TIM)
                post_(m, lx, .5, 0 if k == 'e' else 0, 22.5, .8, h=.7, wob=.03, seg=6)
                for s in (-1, 1): brace(m, (lx, yb - 3.2, .5), (lx + s * 3, yb - .3, .5), .4, .3, (lx, yb - .3, .5))
                strap(m, (lx, yb - 3.4, .5), (0, 1, 0), .8, .7, .3, up=(0, 0, 1))

    # ---------------- roof
    hi.use('hewn', '#3a2c22')
    for s in (-1, 1): hi.grid([[(s * X, H, -Z), (s * X, H, Z)], [(0, H + 9, -Z), (0, H + 9, Z)]], smooth=False, flip=s < 0)
    sh.use(*STONE)
    for s in (-1, 1): sh.extrude([(-X, H), (X, H), (0, H + 9)], 1, z=s * (Z + .5))
    for z in range(-33, 40, 11):
        hi.use(*DARKT)
        hewn(hi, (-26, 22.5, z), (26, 22.5, z), .8, 1.0, wob=0)
        for s in (-1, 1):
            hewn(hi, (s * 26, 25.5, z), (0, 34.5, z), .7, .8, wob=0)
            brace(hi, (s * 25.3, 15.5, z), (s * 17, 22.2, z), .6, .35, (s * 25.3, 22.2, z), 7)
            hewn(hi, (s * 13, 22.5, z), (s * 13, 30, z), .5, wob=0); hewn(hi, (s * 13, 23, z), (s * 5, 32.5, z), .4, wob=0); hewn(hi, (s * 20, 23, z), (s * 20, 27.5, z), .4, wob=0)
        hewn(hi, (0, 22.5, z), (0, 34.5, z), .6, wob=0); hewn(hi, (-13, 28, z), (13, 28, z), .5, wob=0)
    for x in (-20, -13, -6, 6, 13, 20): hewn(hi, (x, H + 9 * (1 - abs(x) / 26) - .6, -44), (x, H + 9 * (1 - abs(x) / 26) - .6, 44), .5, wob=0)
    for x in (-13, 13): hewn(hi, (x, 23.3, -44), (x, 23.3, 44), .6, wob=0)
    for z in np.arange(-42, 44, 2.75):
        for s in (-1, 1): hi.beam((s * 26, 25.8, z), (0, 34.8, z), .25, .3, bev=0)

    # hanging lamps over the work floor, clear of the pulley line
    for i, (x, y, z) in enumerate(((-9, 10.5, 22), (9.5, 10.5, 11), (-9, 10.5, 0), (10, 11, -11), (-9, 10.5, -22), (6, 11, 33), (-13, 12, 33), (20, 13, -33))):
        hanging_lamp(m, x, y, z, 23, 150 if i < 6 or i == 7 else 0, 1.2)
        spill(m, x, 2.5, z, WARM, .55, 11, soft=1)
    # netted sacks and hoisted loads
    sk = B.part('hangsack', ao=0, ground=None, noshadow=True); hanging_sack(sk, 1.2, '#7a6e5c', 16)
    for x, y, z in ((-15, 9, 36), (-15.5, 8, -5), (-9.5, 9.5, -16), (11.5, 9, 5), (21, 10.5, 9), (12, 9, 30), (-16, 9, -21), (21, 9.5, 28)):
        m.put('hangsack', x, y, z, r.uniform(0, 360), round(r.uniform(1, 1.4), 2))
        z0_ = math.floor(z / 11) * 11; hi.use(*DARKT); hewn(hi, (x, 22.6, z0_), (x, 22.6, z0_ + 11), .4, wob=0)
    # overhead drive shafts along the west machinery
    hi.use(*IRON); hi.rod((-15.5, 15, -36), (-15.5, 15, 36), .15, 8)
    for z in range(-33, 40, 11):
        hi.use(*DARKT); hewn(hi, (-15.5, 15, z), (-15.5, 22.5, z), .3, wob=0)
        hi.use(*TIM2); hi.cyl(-15.5, 15, z + 3, .9, .5, 16, rx=90, bev=.03)

    m.rec('volumes', kind='cone', pos=(15, 6 + 6.2, -32), to=(15, 6 + 16, -32), radius=2.8, radius2=4.5, color='#c060ff', density=.35, intensity=.7, tag='brew')

    # ---------------- catwalk
    m.use('hewn', '#7a6450'); plank_deck(m, -26, -44, -22, 38.2, WY, .45, .15, 'x'); plank_deck(m, -22, -44, -8, -40, WY, .45, .15, 'z')
    m.use(*TIM); hewn(m, (-22.2, WY - .5, -40), (-22.2, WY - .5, 38.2), .4, .6, wob=0); hewn(m, (-22, WY - .5, -40.2), (-8, WY - .5, -40.2), .4, .6, wob=0)
    hewn(m, (-25.7, WY - .5, -44), (-25.7, WY - .5, 38.2), .4, .6, wob=0)
    zs = list(range(-38, 40, 6))
    for i, z in enumerate(zs):
        m.use(*TIM); hewn(m, (-26, WY - .4, z), (-21.6, WY - .4, z), .35, .45, wob=0); post_(m, -22.3, z, 0, WY - .7, .5, wob=.02)
        brace(m, (-22.3, WY - 3.2, z), (-24.8, WY - .6, z), .3, .3, (-22.3, WY - .6, z))
        for s in (-1, 1):
            if -40 < z + s * 2 < 38: brace(m, (-22.3, WY - 2.8, z), (-22.3, WY - .8, z + s * 2.2), .28, .3, (-22.3, WY - .8, z))
        strap(m, (-22.3, WY - 3.4, z), (0, 1, 0), .5, .5, .25)
        m.use(*TR2); m.box(-22.3, 0, z, .8, .5, .8, bev=.04, skip='y')
    for x in (-18, -13, -8.3):
        m.use(*TIM); post_(m, x, -40.3, 0, WY - .7, .5, wob=.02); brace(m, (x, WY - 3.2, -40.3), (x, WY - .6, -42.8), .3, .3, (x, WY - .6, -40.3))
        hewn(m, (x, WY - .4, -44), (x, WY - .4, -39.7), .35, .45, wob=0)
    for a, b in (((-22.1, WY, 38), (-22.1, WY, -40.1)), ((-22.1, WY, -40.1), (-8.1, WY, -40.1)), ((-8.1, WY, -40.1), (-8.1, WY, -44)), ((-26, WY, 38.1), (-22.1, WY, 38.1))):
        rail2(m, a, b, 1.1, 2.4, .13, TIM2, 2)
    with m.at(-26, WY + 1.3, -19, 90):
        signboard(m, 'notices0', -.6, 1.0, .15, 2.4); signboard(m, 'counter', 1.5, 1.2, .15, 1.2)
    # odds and ends against the catwalk wall
    for z, k in ((31, 'keg_s'), (30.2, 'sack'), (12.5, 'crate_c'), (4, 'coil'), (-9, 'crock2'), (-9.8, 'crock0'), (-27, 'crate_c'), (-28, 'pail'), (20.5, 'longbox')):
        put(d, k, -25.45, WY, z, 90 if k == 'longbox' else r.uniform(0, 360), 1.0, noshadow=1)
    with d.at(-26, WY + 1.6, 8, 90): signboard(d, 'warn1', 0, .3, .15, 1.1)
    with d.at(-26, WY + 1.6, -31, 90): signboard(d, 'brewing', 0, .5, .15, 1.8)

    # ---------------- doors
    def door(name, x, y, z, ry, w, h, glow, mat, kind='round'):
        with m.at(x, y, z, ry):
            D = hole(0, 0, w, h, kind); pane(m, D, .02, mat='lamp', tint=glow)
            rise = max(p[1] for p in arch_pts(w / 2, 0, kind))
            with m.at(z=.3):
                m.use(*TR2); wall(m, w + 1.2, h + .5, .3, [D], back=False)
                arch_ring(m, 0, h - rise, w / 2, .5, .2, 9, kind, TR, spring=h - rise)
        doors(B, name, w, h, w > 2.5, -95, kind=kind, style='plank', t=.12, mat=mat)
    door('staff_door', -26, WY, 36, 90, 2, 3, '#a08870', ('planks', '#9a4034'))
    door('study_door', -11, WY, -44, 0, 2.2, 3.2, '#ff60c0', ('planks', '#7a4a6a'))
    door('vault_door', 0, 0, -44, 0, 3.2, 4.2, '#5040a0', ('planks', '#7a5230'))
    m.light(-11, WY + 2, -42.5, '#ff60c0', 16, 10, kind='magic'); spill(m, -11, WY + 2, -42.5, '#ff60c0', 1.0, 6)
    with m.at(-11, WY, -44): signboard(m, 'brewing', 2.5, 2.2, .2, 1.2)
    with m.at(0, 0, -44):
        great_tree(m)
        # the glowing sign, arched over the door
        m.use('hewn', '#2a1a24'); m.extrude([(-2.3, 4.75), (2.3, 4.75), (2.3, 5.5), (1.6, 5.95), (0, 6.1), (-1.6, 5.95), (-2.3, 5.5)], .3, z=2.3, bev=.04)
        m.decal('neonroom', 0, 5.35, 2.47, 4.2, 1.0, mat='decolit')
        m.use(*IRON)
        for s in (-1, 1): m.rod((s * 1.5, 5.4, 2.2), (s * 1.5, 6.5, .5), .05, 5)
        m.light(0, 4.5, 4, '#ff70e0', 26, 13, kind='magic', priority=1.5)
        spill(m, 0, 5, 4, '#ff60d0', 1.0, 9); halo(m, 0, 5.35, 2.8, '#ff60d0', 3.2, .25)
        sconce(m, -13.5, 4.2, .1, 40, 1.3); sconce(m, 6.8, 5.5, 1.2, 40, 1.2)
        # notice boards and the time clock beside the door
        signboard(m, 'notices1', -11.5, 2.0, .2, 2.2); signboard(m, 'punch', -9.6, 1.8, .2, 1.0); signboard(m, 'staffboard', -15.2, 2.4, .2, 1.6)

    # teal sconces
    with on(m, S['w']):
        for i, z in enumerate(range(-38, 40, 11)):
            lx = along(S['w'], 0, z + 2.5 if z < 30 else 33.5)
            sconce(m, lx, WY + 2.6, .15, 10 if i % 3 == 0 else 0, .8)
            sconce(m, lx, 3.6, .15, 22 if i % 3 == 1 else 0, 1.0)
    with on(m, S['e']):
        for i, z in enumerate((-38, -28, -15, -1, 7.5, 16.5, 30, 37)):
            sconce(m, along(S['e'], 0, z), 10.5 if z < -22 else 5.8, .15, 26 if i % 3 == 1 else 0, 1.2 if z < 28 else .8)
    with on(m, S['s']):
        for x in (-12, 0, 22): sconce(m, along(S['s'], x, 44), 6.5, .15, 22 if x == 0 else 0, 1.2)
    with on(m, S['n']):
        sconce(m, -21, 11, .15, 0, 1); sconce(m, -6.5, 11.5, .15, 0, .8)

    # ---------------- machinery
    for i, (x, z, rr, c) in enumerate(L.VATS):
        with m.at(x, 0, z), d.at(x, 0, z): vat(m, d, rr, c, i)
        stirrer(B.spinner(f'stir{i}', (x + rr * .3, 0, z), 'y', .8 + i * .2), rr)
    for i, (x, z, rr, h) in enumerate(L.STILLS):
        ry = 90 if x < 0 else -90; c = L.VATS[i % 4][3]
        with m.at(x, 0, z, ry), d.at(x, 0, z, ry): capped = great_tun(m, d, rr, h, i, c)
        if x < 0 and z < -30: duct(m, [(x - rr + .2, 5.5, z), (-21, 5.5, z), (-21, 6.6, z)], .28, COP, .5, 3, 10, BRASS)
        elif x < 0:
            if capped: duct(m, [(x, h + .4, z), (x, h + 1.8, z), (-21.2, h + 1.8, z - 1), (-21.2, 6.6, z - 1)], .3, COP, 1.0, 3, 10, BRASS)
            else: duct(m, [(x - rr + .3, h - 1.5, z - 1), (-21.2, h - 1.5, z - 1), (-21.2, 6.6, z - 1)], .3, COP, .6, 3, 10, BRASS)
        else:
            if capped: duct(m, [(x, h + .4, z), (x, h + 1.5, z), (25.2, h + 1.5, z - 4), (25.2, 3, z - 4)], .3, COP, 1.0, 3, 10, BRASS)
            else: duct(m, [(x + rr - .3, h - 2, z), (25.2, h - 2, z), (25.2, 3, z)], .3, COP, .6, 3, 10, BRASS)
        if i % 2 == 0 and x < 0:
            g = B.spinner(f'sw{i}', (x, 4.6, z + rr + 1.0), 'z', .6 if i % 4 else -.6); cog(g, 1.9, 18, .35, WD, 6)
            m.use(*IRON); m.rod((x, 4.6, z + rr - .2), (x, 4.6, z + rr + 1.6), .15, 8)
            m.use(*TIM); post_(m, x, z + rr + 1.6, 0, 5.0, .4, wob=0)
            for s in (-1, 1): hewn(m, (x + s * 1.4, 0, z + rr + 1.6), (x, 3.2, z + rr + 1.6), .25, wob=0)
    duct(m, [(-21, 6.6, -40), (-21, 6.6, 38)], .4, ('metal', '#5a5650'), 1, 6, 10)
    duct(m, [(-21.3, 5.6, -40), (-21.3, 5.6, 38)], .16, COP, 1, 8, 6)
    duct(m, [(25.0, 3, -20), (25.0, 3, 40)], .4, ('metal', '#5a5650'), 1, 6, 10); duct(m, [(25.2, 4.2, -20), (25.2, 4.2, 40)], .22, COP, 1, 6, 8)
    with on(m, S['w']):
        for z in (14, -8, -30): risers(m, along(S['w'], 0, z), 0, 7.4)
    with on(m, S['e']):
        risers(m, along(S['e'], 0, -17.5), 0, 9.4); risers(m, along(S['e'], 0, 41.5), 0, 9.4)
    with on(m, S['s']): risers(m, along(S['s'], -5, 44), 0, 9.4)

    cx0, cz0, cx1, cz1 = L.CONVEYOR; cxm = (cx0 + cx1) / 2; conveyor(m, d, cxm, cz0, cz1, 1.05)
    filler(m, d, cxm, cz0 - 1.1, False); filler(m, d, cxm, cz1 + 1.1, True)
    duct(m, [(cxm, 7.2, cz0 - 2.1), (cxm, 8.0, cz0 - 2.1), (-21, 8.0, cz0 - 2.1), (-21, 6.6, cz0 - 2.1)], .22, COP, .6, 4, 8, BRASS)
    duct(m, [(cxm, 7.2, cz1 + 2.1), (cxm, 8.0, cz1 + 2.1), (-21, 8.0, cz1 + 2.1), (-21, 6.6, cz1 + 2.1)], .22, COP, .6, 4, 8, BRASS)
    for k, kind in enumerate((3, 0, 1)):
        b = B.part(f'vial{k}', ao=0, ground=None, noshadow=True); flask(b, 0, 0, 0, (.36, .46, .5)[k], '#ffffff', kind, 8)
    for i, (x, z) in enumerate(L.CAGES):
        with m.at(x, 0, z), d.at(x, 0, z): cage(m, d, i)

    # ---------------- course
    bx0, bx1, bz0, bz1 = L.BELT['x0'], L.BELT['x1'], L.BELT['z0'], L.BELT['z1']
    ramp(m, 16, 0, 24, 14, BY); ramp(m, 16, BY, -12, -22, DY - BY); scaffold(m, 14.2, -22, 17.8, -12, BY - .2, 5, deck=False)
    scaffold(m, bx0, bz0, bx1, bz1, BY - .05, 6.5, deck=False)
    m.use('hewn', '#2e241e'); m.span(bx0 + .2, BY - .06, bz0, bx1 - .2, BY, bz1, bev=0, skip='y')
    m.use(*TIM)
    for x in (bx0, bx1): hewn(m, (x, BY - .08, bz0), (x, BY - .08, bz1), .26, .46, wob=0)
    m.use(*IRON)
    for z in np.arange(bz0 + 1, bz1, 2):
        for x, s in ((bx0 - .13, -1), (bx1 + .13, 1)): m.cyl(x, BY - .1, z, .16, .08, 10, rz=-90 * s, bev=0)
    rail2(m, (bx0, BY, bz1), (bx0, BY, bz0), 1.0, 3.25, .13, TIM2); rail2(m, (bx1, BY, bz1), (bx1, BY, bz0), 1.0, 3.25, .13, TIM2)
    sl = B.part('slat', ao=0, ground=None, noshadow=True); sl.use('hewn', '#8a6440'); sl.box(0, 0, 0, 3.5, .03, .52, bev=.01, skip='y')
    G = [((12.9, 4.6, 7.5), 3.0, .5), ((12.9, 8.75, 4.3), 2.0, -.75), ((19.3, 5, -3), 3.2, -.4), ((12.9, 5, -15), 2.6, .6), ((12.9, 8.75, -17.6), 1.8, -.87)]
    for i, (p, R_, w) in enumerate(G):
        g = B.spinner(f'gear{i}', p, 'z', w, 90); cog(g, R_, int(R_ * 8), .45, WD if i % 2 == 0 else ('hewn', '#6e4a30'), 6 if R_ > 2.2 else 5)
        o = -.7 if p[0] < 16 else .7
        m.use(*IRON); m.rod((p[0] - .9, p[1], p[2]), (p[0] + .9, p[1], p[2]), .22, 10)
        m.use(*TIM); post_(m, p[0] + o, p[2], 0, p[1] + .6, .55, wob=0)
        if i % 2 == 0 or i == 3:
            for s in (-1, 1): hewn(m, (p[0] + o, 0, p[2] + s * 2.2), (p[0] + o, p[1] - 1.2, p[2]), .35, wob=0)
    for (za, zb, yy) in ((7.5, 4.3, 9.4), (-15, -17.6, 9.4)):
        m.use(*TIM); hewn(m, (12.2, yy, za + .5), (12.2, yy, zb - .5), .45, .5, wob=0); post_(m, 12.2, za, 5, yy, .5, wob=0)
    for i, (wz, sp_) in enumerate(((17, .5), (-4, -.5))):
        wx = 23 if i == 0 else 23.2
        ww = B.spinner(f'wheel{i}', (wx, 5, wz), 'z', sp_, 90); millwheel(ww, 4.5, 1.6, 10, WD, 24)
        m.use(*TIM)
        for x in (wx - 1.3, wx + 1.3):
            hewn(m, (x, 0, wz - 3.2), (x, 5.4, wz), .5, wob=0); hewn(m, (x, 0, wz + 3.2), (x, 5.4, wz), .5, wob=0); hewn(m, (x, 2.2, wz - 2), (x, 2.2, wz + 2), .35, wob=0)
        m.use(*STONE); m.box(wx, 0, wz, 3.2, .9, 10.4, bev=.05, skip='y')
        c = '#40c0e0' if i == 0 else '#60e080'
        m.use('brew', c); m.grid([[(wx - 1.3, .92, wz + 4.9), (wx + 1.3, .92, wz + 4.9)], [(wx - 1.3, .92, wz - 4.9), (wx + 1.3, .92, wz - 4.9)]], [[(.3, .9), (.7, .9)], [(.3, .1), (.7, .1)]], smooth=False)
        # flume
        m.use(*TIM2); m.box(wx, 11.6, wz - 7, 1.4, .2, 6.5, bev=0)
        for s in (-1, 1): m.box(wx + s * .7, 11.6, wz - 7, .15, .9, 6.5, bev=0)
        m.box(wx + 1.5, 11.6, wz - 10, 3.5, .9, 1.5, bev=0)
        for zz in (wz - 5, wz - 9.5): m.use(*TIM); hewn(m, (26, 8.5, zz), (wx - .5, 11.6, zz), .3, wob=0)
        m.use('flow', mulc(c, .45)); m.grid([[(wx - .6, 12.2, wz - 10), (wx + .6, 12.2, wz - 10)], [(wx - .6, 12.2, wz - 3.8), (wx + .6, 12.2, wz - 3.8)], [(wx - .55, 11.6, wz - 2.8), (wx + .55, 11.6, wz - 2.8)], [(wx - .5, 9.6, wz - 2.2), (wx + .5, 9.6, wz - 2.2)], [(wx - .5, 6, wz - 1.5), (wx + .5, 6, wz - 1.5)]],
                                 [[(0, v), (1, v)] for v in (0, 6, 7.2, 9.4, 13)], flip=True)
        ch = m.chunks[-1]; m.chunks.append(Chunk(ch.P[:, ::-1], -ch.N[:, ::-1], ch.UV[:, ::-1], ch.C[:, ::-1], ch.mat, ch.flags))
        spill(m, wx - 2, 3, wz, c, 1.0, 9); spill(m, wx - 1, 10, wz - 2, c, .7, 7)

    # ---------------- deck and cauldron
    x0, z0, x1, z1 = L.DECK; scaffold(m, x0, z0, x1, z1, DY, 5.5)
    for a, b in (((8.1, z1 - .1), (14, z1 - .1)), ((18, z1 - .1), (24.9, z1 - .1)), ((8.1, z0 + .1), (8.1, z1 - .1)), ((8.1, z0 + .1), (24.9, z0 + .1)), ((24.9, z0 + .1), (24.9, z1 - .1))):
        rail2(m, (a[0], DY, a[1]), (b[0], DY, b[1]), 1.1, 2.4, .14, TIM2, 2)
    with m.at(8, 0, -32, -90): signboard(m, 'warn2', 6, 3.6, .1, 1.6)
    cx, _, cz, cr = L.CAULDRON
    root = B.prop('cauldron', ao=0)
    root.use(*TR2); root.lathe([(3.0, 0), (2.9, .35), (2.3, .35), (2.3, .15)], n=28); root.use('glow', '#ff6020'); root.lathe([(2.3, .25), (1, .35), (0, .38)], n=16, cols=[.6, 1, 1.2])
    root.use(*TIM)
    for s in (-1, 1):
        hewn(root, (s * 3.9, 0, -2.0), (s * 3.9, 3.5, 0), .5, wob=0); hewn(root, (s * 3.9, 0, 2.0), (s * 3.9, 3.5, 0), .5, wob=0); hewn(root, (s * 3.9, 1.2, -1.4), (s * 3.9, 1.2, 1.4), .35, wob=0)
    root.use(*IRON)
    for s in (-1, 1): root.rod((s * 3.0, 3.2, 0), (s * 4.3, 3.2, 0), .3, 12); root.cyl(s * 3.6, 3.2, 0, .55, .6, 14, rz=-90 * s)
    pot = B.sub(root, 'pot', (0, 3.2, 0), 1.0)
    with pot.at(0, -2.7, 0):
        R = tun(pot, 2.8, 0, 5.8, 3.3, 36, .15, '#8a6648', (.08, .3, .55, .8), thick=.3, depth=1.5, studs=18, hw=.3, rows=6, bottom=False)
        pot.use('hewn', '#5a3c26'); pot.lathe([(0, -.3), (1.8, -.25), (2.8, 0)], n=32, sharp=60)
        pot.use(*IRON); pot.lathe([(2.6, -.12), (2.92, .05), (2.95, .3)], n=40); pot.lathe([(3.38, 5.6), (3.4, 5.92), (2.96, 5.92), (2.96, 5.7)], n=40, sharp=40)
        for i in range(8):
            a = i * pi / 4 + .4
            pot.tube([(sin(a) * (R(t) + .03), 5.8 * t, cos(a) * (R(t) + .03)) for t in np.linspace(.02, .98, 6)], .07, 4, cap=False)
        pot.use(*COP); pot.rod((0, 1.2, -2.9), (0, 1.2, -3.8), .25, 10); pot.rod((-.8, 1.2, -3.8), (.8, 1.2, -3.8), .12, 8)
    liq = B.sub(root, 'brew', (0, 3.2, 0), 0); pool(liq, 3.02, 2.7, '#b040ff', 32, 6)
    pour = B.sub(root, 'pour', (0, 0, 0), 0); pour.use('flow', '#c040ff')
    path = spline([(0, 1.4, 3.2), (0, 1.1, 5.5), (0, .3, 7.4), (0, -2.5, 8.8), (0, -6.2, 9.6)], 5)
    G_, UV = [], []
    for i, p in enumerate(path):
        t = i / (len(path) - 1); w = 2.0 + 2.5 * t
        G_.append([(p.x + (j / 8 - .5) * 2 * w, p.y + .4 * cos((j / 8 - .5) * pi), p.z + .5 * cos((j / 8 - .5) * pi)) for j in range(9)]); UV.append([(j / 8, t * 12) for j in range(9)])
    pour.grid(G_, UV, flip=True)
    pour.grid([[(x * .8, y + .5 + .3 * sin(i * 1.3 + j), z + .6) for j, (x, y, z) in enumerate(row)] for i, row in enumerate(G_)], [[(u, v + 3) for u, v in row] for row in UV], flip=True)
    m.light(cx, DY + 8.5, cz, '#c060ff', 90, 28, kind='magic', priority=2, tag='brew')
    spill(m, cx, DY + 8, cz, '#b050ff', 1.4, 14); spill(m, cx, DY + 1, cz, '#ff6020', .8, 6)
    vapour(m, cx, DY + 6.3, cz, '#c060ff', 2.0, .16, 8, 7, 2, .1, **{'not': 'wrecked'})
    # hoist and cable
    A, Zp = V(L.LINE[0]), V(L.LINE[1])
    hi.use(*IRON); hi.rod(A, Zp, .05, 5, cap=False)
    m.use(*TIM); post_(m, A.x + .8, A.z - 1.6, DY, A.y + 1.5, .6, wob=0); hewn(m, (A.x + .9, A.y + 1, A.z - 1.9), (A.x - .2, A.y + 1, A.z + .4), .45, wob=0)
    brace(m, (A.x + .8, A.y - 1.5, A.z - 1.6), (A.x, A.y + .9, A.z), .28, .3, (A.x + .8, A.y + .9, A.z - 1.6))
    m.use(*IRON); m.rod(A, A + V((0, 1, 0)), .06, 5); m.rod((10.5, DY + 3.5, -26), (10.5, A.y + 1, -26.3), .03, 4, cap=False)
    with m.at(A.x, A.y + .3, A.z, 74): wheel(m, .4, .15, 6, IRON, None)
    m.use(*IRON); m.rod(Zp, (Zp.x, 16, Zp.z), .06, 5)
    # gantry behind the cauldron
    gz = -40.6; m.use(*TIM)
    for gx in (cx - 3, cx + 3.5): post_(m, gx, gz, DY, DY + 12, .6, wob=0)
    hewn(m, (cx - 4, DY + 11.5, gz), (25.8, DY + 11.5, gz), .5, .6, wob=0)
    for gx, sg in ((cx - 3, 1), (cx + 3.5, -1), (cx + 3.5, 1)): brace(m, (gx, DY + 8.5, gz), (gx + sg * 3, DY + 11.3, gz), .35, .3, (gx, DY + 11.3, gz))
    hewn(m, (cx + 1, DY + 11.5, gz), (cx + 1, DY + 11.5, cz - 3), .4, .5, wob=0)
    duct(m, [(25.8, DY + 10.6, gz + .6), (cx + 1, DY + 10.6, gz + .6), (cx + 1, DY + 10.6, cz - 3.5), (cx + 1, DY + 8.8, cz - 2.2)], .35, COP, .8, 3, 10, BRASS)
    links(d, (cx - 1.5, DY + 11.2, gz), (cx - 1.5, DY + 6, gz), .16)

    # ---------------- stores and clutter
    for x, z, sx, sy, sz in L.CRATES: stores(m, x, z, sx, sy, sz, 'crates', r)
    for x, z, sx, sy, sz, kind in L.STORES: stores(m, x, z, sx, sy, sz, kind, r)
    for x, z in ((-24.3, 30), (-24.3, 19), (-24.3, -3), (-24.3, -24), (-24, 41.5), (-9, 42.6), (24.3, 23), (24.3, -20), (-21, -42.5), (19.5, 42.6), (12.5, -20.5), (24.5, 8.5), (-23.5, 1)):
        cluster(m, x, z, r, 4, 1.3)
    cluster(m, 23.4, -40.4, r, 3, .8, DY); cluster(m, 9.6, -40.8, r, 3, .8, DY)
    for x, z, k in ((24.2, -36, 'keg'), (24.2, -35, 'keg_s'), (24.3, -23.2, 'coil'), (8.9, -36.5, 'crate_lo'), (8.9, -37.6, 'sack'), (16, -41.2, 'longbox'), (23.9, -30.5, 'pail')): put(m, k, x, DY, z, r.uniform(0, 360) if k != 'longbox' else 0, 1.0, keep=1)
    for i in range(6): m.stain('splat', r.uniform(10, 23), DY + .02, r.uniform(-40, -24), r.uniform(1.5, 3), color='#7040a0', opacity=.3)
    # workbenches under the catwalk
    for i, z in enumerate((25, 7, -17, -35)):
        with m.at(-24.9, 0, z, 90), d.at(-24.9, 0, z, 90):
            worktable(m, 3, 1, .95)
            for k in range(7): vial(m, -1.2 + k * .4, .95, r.uniform(-.2, .2), r.uniform(.3, .45), r.choice(POTC), k)
            for y in (1.9, 2.8):
                with m.at(0, 0, -.85): shelf(m, 3, .45, y, TIM2); flat_books(m, -1.4, 1.4, y, 0, .7, ('glassrow0', 'glassrow1'))
            put(d, 'stool', .6, 0, .9, 20); put(d, 'stockpot', -1.1, .95, -.2, 0); put(d, 'basket', .5, .34, 0, 10, 1.2)
            for k in range(3): cardx(d, f'herbs{(i + k) % 3}', -1 + k, 4.6, -.6, .5, 1.0, k * 40)
    for x in (-12, 11.5):
        with m.at(x, 0, 43.3, 180):
            def fill(i, y, gap, x=x):
                flat_books(m, -2.9, 2.9, y, .1, gap * .85, ('jars0', 'jars1') if i % 2 else ('glassrow0', 'glassrow1'))
            rack(m, 6, 5, .9, 5, TIM, fill)
            signboard(m, 'stores', 0, 5.6, .3, 2.0)
    # the nook: a janitor's corner
    with m.at(10.98, 1.3, 33.2, -90): signboard(m, 'staffboard', 0, .6, 0, 1.3)
    with m.at(10.98, 1.2, 31, -90): signboard(m, 'warn0', 0, .1, 0, .9)
    with m.at(25.9, 0, 30.5, -90):
        D = hole(0, 0, 2, 3, 'seg'); m.use('staves', '#8a3a30'); m.extrude(D, .1, z=.25)
        m.use(*TR2); frame(m, D, .3, .35, 0, True); m.decal('janitor', 0, 2.2, .31, .9)
    with m.at(13.02, 0, 33.2, 90):  # uniforms on pegs
        m.use(*TIM2); m.box(0, 2.0, .03, 2.0, .2, .08, bev=.01)
        for i in range(3):
            xx = -.65 + i * .65; m.use('cloth', '#d8d8d0')
            m.lathe([(.26, 0), (.27, .3), (.22, .8), (.24, 1.0), (.1, 1.12)], xx, .85, .14, 10, sc=(1, 1, .45), sharp=80, wob=.08, cols=[.7, .9, 1, 1, .9])
            for s in (-1, 1): m.tube([(xx + s * .2, 1.85, .14), (xx + s * .3, 1.5, .16), (xx + s * .3, 1.15, .18)], [.08, .07, .06], 6)
            m.ball(xx, 2.05, .16, .17, 10, sc=(1, 1.1, .8)); m.use('gloss', '#30405a'); m.box(xx, 2.02, .29, .18, .08, .04, bev=0)
    put(d, 'broom', 13.3, 0, 31.2, 90); put(d, 'pail', 13.5, 0, 30.6); put(d, 'steps', 18.2, 0, 29.5, 200); put(d, 'keg', 21.8, 0, 34.5, 10); put(d, 'sack', 21.9, 0, 39, 50); put(d, 'handcart', 18, 0, 41.5, 80)
    put(d, 'handcart', -11, 0, 30.5, 160); put(d, 'bottles', -11, .62, 30.5, 160, 1.2); put(d, 'planks', -22.5, 0, -12, 90)

    for i in range(36):
        x, z = r.uniform(-20, 12), r.uniform(-40, 40)
        m.stain(r.choice(('stain', 'grime', 'cracks')), x, .02, z, r.uniform(2.5, 5), opacity=.5)
    for x, z, rr, c in L.VATS:
        for i in range(3): a = r.uniform(-1.2, 1.2); m.stain('splat', x + cos(a) * (rr + 1), .02, z + sin(a) * (rr + 1), r.uniform(1.2, 2.2), color=c, opacity=.3)
    for i in range(14):
        z = r.uniform(-40, 40); s = r.choice((-1, 1)); m.stain('drips', s * 25.75, r.uniform(4, 9), z, r.uniform(3, 5), normal=(-s, 0, 0), opacity=.4)

    # ---------------- work islands east of the aisle
    for x, z, rr, c in L.TUBS:
        with m.at(x, 0, z), d.at(x, 0, z): tub(m, d, rr, c)
    for i, (x, z, c) in enumerate(L.TANKS):
        with m.at(x, 0, z, (i - 1) * 8), d.at(x, 0, z): tank(m, d, c, i)
    for bi, (x, z, ry) in enumerate(L.BENCHES):
        with m.at(x, 0, z, ry), d.at(x, 0, z, ry):
            worktable(m, 3.2, 1.2, .97)
            m.use(*TIM)
            for s in (-1, 1): post_(m, s * 1.45, -.5, .9, 2.6, .12, wob=0)
            hewn(m, (-1.6, 2.6, -.5), (1.6, 2.6, -.5), .1, .12, wob=0)
            m.use(*TIM2); m.box(0, 1.7, -.45, 3.0, .06, .35, bev=0)
            for k in range(8): flask(m, -1.3 + k * .37, 1.76, -.45, r.uniform(.28, .42), POTC[(k + bi * 3) % 8], k + bi, 8, glass=False)
            for k in range(5): flask(m, -1.2 + k * .3 + (1.0 if k > 2 else 0), .97, r.uniform(0, .3), r.uniform(.3, .45), POTC[(k * 3 + bi) % 8], k, 8, label=k % 2 == 0)
            # a small alembic
            m.use(*COP); m.lathe([(0, 0), (.2, .05), (.25, .25), (.1, .45), (.05, .6)], .1, .97, -.1, 12, sharp=60)
            m.tube(spline([(.1, 1.55, -.1), (.3, 1.7, -.1), (.6, 1.4, 0)], 3), .025, 5, cap=False)
            put(m, 'bottles', -.8, .34, 0, 5, 1.0); put(m, 'crate_c', .7, .34, 0, -8, .7)
            with m.at(0, 2.0, -.5): lantern(m, 1.1, WARM, 0, .1)
            halo(m, 0, 2.2, -.5, WARM, 1.2, .4); spill(m, 0, 2.2, .3, WARM, .8, 5)
            put(d, 'stool', -1.0, 0, 1.0, 30); cardx(d, 'herbs1', 1.1, 2.55, -.5, .35, .7); cardx(d, 'herbs0', -1.1, 2.55, -.5, .35, .7)

    # dust drifting in the light
    for z in (-25, 0, 25): vapour(m, 0, 5, z, '#ffe0b0', .035, 1.2, 40, 8, 12, .02, 'mote')

    # ---------------- aftermath
    w = B.mesh('wreck', ao=0, only='wrecked', noshadow=True, noocc=True)
    for i in range(34): w.stain('splat', r.uniform(-5, 7.5), .03, r.uniform(-38, 0), r.uniform(2, 6), color='#9050b8', opacity=.55, only='wrecked')
    for i in range(70): flat(w, 'feathers', r.uniform(-5, 7), .035 + i * .0002, r.uniform(-32, 2), r.uniform(1.2, 2.4), ry=r.uniform(0, 360), tint=r.uniform(.6, .9))
    for i in range(90): flat(w, 'feather', r.uniform(-4, 5), .05, r.uniform(-16, -4), .1, .25, r.uniform(0, 360), .8)
    for i in range(26):
        x, z = r.uniform(-5, 7), r.uniform(-34, -14); w.use('hewn', mulc('#7a5a3a', r.uniform(.7, 1.1)))
        w.box(x, .02, z, r.uniform(.6, 1.8), .06, .2, bev=0, ry=r.uniform(0, 180), rz=r.uniform(-4, 4))
    for x, z, k in ((-4.3, -15, 'keg_lie'), (5.2, -12, 'crate_c'), (4.8, -6, 'sack_lie'), (-4.5, -6.5, 'keg_s'), (5.5, -24, 'keg_lie'), (-4, -27, 'pail')):
        put(w, k, x, 0, z, r.uniform(0, 360), 1.1, only='wrecked')

    for mesh in (m, d, hi): remap(mesh, {'wood': 'hewn', 'boards': 'hewn', 'paint': 'metal', 'trim': 'dressed', 'paper': ('matte', 1), 'bark': 'hewn', 'gloss': 'matte', 'hay': 'matte'})
