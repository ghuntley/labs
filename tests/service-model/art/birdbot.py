"""Inspector Birdbot's overcoat, rakish hat and the machinery under his torn skin.
Worn over a suited human figure (humans.py) and fitted to its shape."""
from body import *
from mathutils.kdtree import KDTree
from wonk import ribbon
from tear import tear, centre

COAT, COAT2, HAT, BONE, DARK = '#7d684c', '#66543c', '#4a3a2c', '#d8d4c8', '#1a1a1c'


def smooth(a, k=2, wrap=False):
    for _ in range(k):
        for ax in (0, 1):
            if wrap and ax == 1: a = (np.roll(a, 1, 1) + 2 * a + np.roll(a, -1, 1)) / 4
            else:
                p = np.concatenate([a.take([0], ax), a, a.take([-1], ax)], ax)
                n = a.shape[ax]; a = (p.take(range(0, n), ax) + 2 * a + p.take(range(2, n + 2), ax)) / 4
    return a


def birdbot():
    D = np.load(os.path.join(WORK, 'birdbot.npz'))
    P, W, T, mi = D['P'].astype(float), D['W'], D['tri'], D['mi']
    J = {b: D['J'][i].copy() for i, b in enumerate(BONES)}
    m = Model('birdbot', J); m.extra.update(grime=.25, rust=0)
    bi = {b: i for i, b in enumerate(BONES)}
    def bvh(sel): return BVHTree.FromPolygons(P.tolist(), T[sel].tolist())
    arms = W[:, [bi[b + s] for b in ('ua', 'fa', 'hand', 'fing', 'fing2') for s in 'LR']].sum(1)
    cen = P[T].mean(1)
    trunkT = bvh((mi == 0) & (arms[T].mean(1) < .5))
    armT = bvh((mi == 0) & (cen[:, 0] > .12) & (cen[:, 1] > 1.25))
    headT = bvh(mi == 1)

    kd = KDTree(len(P))
    for i, p in enumerate(P): kd.insert(p, i)
    kd.balance()
    def skin(p):
        w = np.zeros(26)
        for _, i, d in kd.find_n(p, 8): w += W[i] / (d + .01)
        a, b = np.argsort(-w)[:2]
        return (BONES[a], BONES[b], float(w[a] / (w[a] + w[b] + 1e-9)))

    def reach(tree, o, d, far=.5):
        o, d = Vector(o), Vector(d)
        h = tree.ray_cast(o + d * far, -d, far)
        return far - h[3] if h[0] is not None else 0.0

    # ---- the body of the coat, measured off the suit beneath
    ys = np.linspace(.86, 1.53, 24); NA = 48; ang = np.arange(NA) / NA * 2 * math.pi
    R = np.zeros((len(ys), NA))
    for i, y in enumerate(ys):
        for j, a in enumerate(ang):
            d = (math.cos(a), 0, math.sin(a))
            r = max(reach(trunkT, (0, y + dy, 0), d, .3) for dy in (-.012, 0, .012))
            R[i, j] = min(r, .215 if y > 1.3 else .23)
    for i in range(len(ys)):  # fill gaps
        row = R[i]; ok = row > .02
        if ok.any() and not ok.all(): R[i] = np.interp(np.arange(NA), np.where(ok)[0], row[ok], period=NA)
    R = np.maximum(R, R[:, (NA // 2 - np.arange(NA)) % NA])  # symmetric
    R = np.maximum.reduce([R, np.roll(R, 1, 1), np.roll(R, -1, 1)])
    R = smooth(R, 3, True) + .02
    # cloth hangs from the chest rather than following the waist in
    for i in range(len(ys) - 2, -1, -1):
        if ys[i] < 1.3: R[i] = np.maximum(R[i], R[i + 1] - .0025)
    def rad(y, a):
        fi = np.clip((y - ys[0]) / (ys[-1] - ys[0]) * (len(ys) - 1), 0, len(ys) - 1.001); i = int(fi); u = fi - i
        fj = (a / (2 * math.pi) * NA) % NA; j = int(fj); v = fj - j
        r = lambda i: R[i, j % NA] * (1 - v) + R[i, (j + 1) % NA] * v
        return r(i) * (1 - u) + r(i + 1) * u
    HIP, HEM = .93, .36
    def opening(y):  # half angle of the gap at the front
        return math.radians(np.interp(y, [HEM, HIP, 1.15, 1.3, 1.45, 1.53], [24, 11, 10, 17, 30, 38]))
    def cp(y, a, off=0.0):
        if y >= HIP:
            r = rad(y, a)
            r += .003 * math.sin(a * 11 + y * 9) * math.exp(-((y - 1.08) / .1) ** 2)
        else:
            t = (HIP - y) / (HIP - HEM)
            r = rad(HIP, a) * (1 + .3 * t ** .9) + .012 * t * (math.sin(a * 10) + .5 * math.sin(a * 17 + 1))
        r += off
        return V(math.cos(a) * r, y, math.sin(a) * r)
    def csk(p):
        if p[1] > HIP + .04: return skin(p)
        t = np.clip((HIP - p[1]) / (HIP - HEM), 0, 1)
        return ('hips', 'thL' if p[0] > 0 else 'thR', 1 - min(1, t * 1.3) * min(1, abs(p[0]) / .1) * .7)
    rows = list(np.linspace(HEM, HIP, 12)) + list(np.linspace(HIP, 1.53, 22))[1:]
    NC = 56
    def ring(y, off=0.0):
        g = opening(y); return [cp(y, math.pi / 2 + g + (2 * math.pi - 2 * g) * j / NC, off) for j in range(NC + 1)]
    shade = lambda p, n: np.clip(col(COAT) * (.78 + .22 * np.clip((p[1] - HEM) / .3, 0, 1)) * (1 + .06 * math.sin(p[0] * 40 + p[1] * 23) * math.sin(p[2] * 37 - p[1] * 31)), 0, 1)
    m.add(grid([ring(y) for y in rows], False, flip=True), COAT, 'cloth', .8, skin=csk, two=True, sharp=80, paint=shade)
    m.add(grid([ring(HEM, .004), ring(HEM + .03, .004)], False, flip=True), COAT2, 'cloth', .8, skin=csk, sharp=80)

    def flap(sg, pts, off=.008, c=COAT2, nu=5, nv=10):
        """A panel lying on the coat. pts: (y, inner deg from front, outer deg from front)."""
        k = np.array(pts, float); G = []
        for y in np.linspace(k[0, 0], k[-1, 0], nv + 1):
            a0, a1 = np.interp(y, k[:, 0], k[:, 1]), np.interp(y, k[:, 0], k[:, 2]); row = []
            for i in range(nu + 1):
                u = i / nu; a = math.pi / 2 - sg * math.radians(a0 + (a1 - a0) * u)
                row.append(cp(y, a, off + .006 * math.sin(math.pi * u)))
            G.append(row)
        m.add(grid(G, False, flip=sg < 0), c, 'cloth', .8, skin=csk, two=True, sharp=70)
    for sg in (1, -1):
        flap(sg, [(1.16, 9, 10), (1.25, 13, 30), (1.36, 21, 46), (1.40, 24, 40), (1.42, 26, 50), (1.5, 34, 52)])  # notched lapel
        flap(sg, [(.9, 48, 78), (.95, 48, 78)], .007, nu=6, nv=2)  # pocket flap
        for y in (1.0, 1.1):
            a = math.pi / 2 - sg * math.radians(24); p = cp(y, a, .004)
            m.add(cap(p, .012, unit(p * [1, 0, 1]), .008, 10), '#2a2018', 'satin', skin=csk)
        # epaulette
        pts = [V(sg * .1, 1.535, -.02), V(sg * .16, 1.515, -.025), V(sg * .235, 1.495, -.025)]
        m.add(ribbon(pts, [V(sg * .3, 1, 0)] * 3, .045, .006), COAT2, 'cloth', skin=skin)
        m.add(cap(V(sg * .12, 1.537, -.02), .008, (0, 1, 0), .006, 8), '#2a2018', 'satin', bone='chest2')
    # storm flap across the back and a loose belt
    G = [[cp(y - .03 * math.cos((j / 20 - .5) * 3), math.radians(200 + 140 * j / 20), .01) for j in range(21)] for y in (1.33, 1.38, 1.43, 1.47)]
    m.add(grid(G, False, flip=True), COAT2, 'cloth', .8, skin=csk, two=True, sharp=70)
    m.add(grid([ring(1.03, .012), ring(1.075, .012)], False, flip=True), COAT2, 'cloth', .8, skin=csk, two=True)
    a = math.pi / 2 + opening(1.05); p = cp(1.05, a, .014)
    m.add(tube([p, p + V(-.01, -.1, .03), p + V(0, -.24, .04), p + V(.01, -.36, .05)], .02, 6, flat=.25, sub=3), COAT2, 'cloth', skin=csk)
    m.add(box(.05, .055, .012, p + V(.01, -.38, .052), .004, 1), '#8a7a58', 'metal', skin=csk)
    # turned-up collar
    G = []
    for t, dy, o in ((0, 1.49, .01), (.5, 1.55, .0), (1, 1.6, .0)):
        row = []
        for j in range(25):
            a = math.radians(135 + 270 * j / 24); back = math.sin(math.pi * j / 24)
            base = cp(1.5, a, .006); r0 = .088 + .012 * t + .01
            top = V(math.cos(a) * r0, 1.535 + .03 * back, math.sin(a) * (r0 + .005) - .01)
            row.append(base * (1 - t) + top * t if t < 1 else top)
        G.append(row)
    m.add(grid(G, False, flip=True), COAT2, 'cloth', .8, bone='chest2', two=True, sharp=70)

    # ---- sleeves
    ua, fa, ha = J['uaL'], J['faL'], J['handL']
    xs = np.linspace(.13, ha[0] - .015, 26); NS = 18; sa = np.arange(NS) / NS * 2 * math.pi
    S = np.zeros((len(xs), NS)); C = np.zeros((len(xs), 2))
    for i, x in enumerate(xs):
        sel = P[(np.abs(P[:, 0] - x) < .03) & (P[:, 1] > 1.3)]
        cy, cz = ((sel[:, 1].min() + sel[:, 1].max()) / 2, (sel[:, 2].min() + sel[:, 2].max()) / 2) if len(sel) and x > .28 else (1.405, -.02)
        C[i] = cy, cz
    for _ in range(6): C[1:-1] = (C[:-2] + 2 * C[1:-1] + C[2:]) / 4
    for i, x in enumerate(xs):
        for j, a in enumerate(sa):
            S[i, j] = min(.085, max(reach(armT, (x + dx, *C[i]), (0, math.cos(a), math.sin(a)), .2) for dx in (-.015, 0, .015)))
    S = np.maximum.reduce([S, np.roll(S, 1, 1), np.roll(S, -1, 1), np.vstack([S[1:], S[-1:]])])
    S = np.maximum(smooth(S, 3, True), .045) + .012
    def sleeve(i, off=0.0, k=1.0):
        x = xs[i]; fold = .003 * math.sin(x * 70) * math.exp(-((x - fa[0]) / .08) ** 2)
        return [V(x, C[i, 0] + math.cos(a) * (S[i, j] * k + off + fold * (1 + math.sin(a * 2))), C[i, 1] + math.sin(a) * (S[i, j] * k + off + fold)) for j, a in enumerate(sa)]
    G = [sleeve(0, 0, .6)] + [sleeve(i) for i in range(len(xs))]
    m.add(grid(G, True, True, False, flip=False), COAT, 'cloth', .8, skin=skin, both=True, two=True, sharp=80, paint=shade)
    m.add(grid([sleeve(21, .006), sleeve(22, .006)], True), COAT2, 'cloth', .8, skin=skin, both=True, two=True)

    # ---- fedora
    with m.on('head'), m.at((0, 1.732, .016), (5, 0, 7), (1.08, .95, 1.08)):
        def hp(a, r, y): return V(math.cos(a) * r * .86, y, math.sin(a) * r * 1.06)
        A = np.linspace(0, 2 * math.pi, 40, endpoint=False)
        crown = []
        for r, y in ((.108, -.005), (.108, .02), (.104, .06), (.097, .095), (.085, .112), (.06, .108), (.03, .094), (.002, .088)):
            row = []
            for a in A:
                front = max(0, math.sin(a)); pinch = .16 * (y / .1) * math.exp(-((abs(math.cos(a)) - .6) / .3) ** 2) * (math.sin(a) > 0)
                dent = .02 * max(0, 1 - abs(math.cos(a) * r) / .04) * (r < .09)
                row.append(hp(a, r * (1 - pinch), y - dent))
            crown.append(row)
        m.add(grid(crown, True, flip=True), HAT, 'cloth', .7, two=True, sharp=70)
        brim = []
        for r, y in ((.106, 0), (.13, -.002), (.155, -.004), (.172, -.002)):
            brim.append([hp(a, r, y + (r - .106) / .066 * (.014 * abs(math.cos(a)) - .016 * max(0, math.sin(a)) + .008 * max(0, -math.sin(a)))) for a in A])
        m.add(mod(grid(brim, True), ('solid', .005, 0)), HAT, 'cloth', .7, two=True, sharp=70)
        m.add(grid([[hp(a, .1105, .002) for a in A], [hp(a, .1095, .03) for a in A]], True, flip=True), '#1c1612', 'satin', two=True)
        m.add(rbox(.008, .022, .04, .004, (.096, .016, 0), 2), '#1c1612', 'satin')

    # ---- what shows through the tear
    HT = T[mi == 1]
    near = HT[(tear(P[HT]).max(1) > -.012) & (P[HT][..., 0].min(1) > .012)]
    used, inv = np.unique(near, return_inverse=True); inv = inv.reshape(-1, 3)
    N = D['N'][used].astype(float)
    m.add(Geo(P[used] - N * .03 - V(.006, 0, 0), inv.tolist()), DARK, 'rubber', skin=skin, two=True)
    def under(y, z, d=.012):
        h = headT.ray_cast(Vector((.3, y, z)), Vector((-1, 0, 0)), .4)
        return V(h[0]) - V(d, 0, 0) if h[0] is not None else None
    def path(pts, d=.012): return [q for q in (under(y, z, d) for y, z in pts) if q is not None]
    cz = centre
    def inside(y, o): return (y, float(cz(y)) + o)
    # a skull plate, cheekbone and jaw of white plastic
    G = []
    for y in np.linspace(1.6, 1.665, 8):
        G.append([under(y, float(cz(y)) + o, .022) for o in np.linspace(-.03, .03, 7)])
    if all(q is not None for r in G for q in r): m.add(grid(G, False), '#9a9488', 'plastic', .6, bone='head', two=True, sharp=80)
    m.add(tube(path([inside(1.652, o) for o in np.linspace(-.016, .016, 5)], .012), .005, 8, sub=2), BONE, 'plastic', bone='head')
    jaw = path([inside(1.598, .024), inside(1.6, .008), inside(1.606, -.008), inside(1.622, -.018), inside(1.645, -.014)], .011)
    m.add(tube(jaw, .0065, 8, .005, sub=3), BONE, 'plastic', bone='head')
    m.add(hinge(jaw[-1], .009, .01, (1, 0, 0), 12), '#9a9ea2', 'chrome', bone='head')
    for i in range(4):
        q = under(*inside(1.614, .02 - i * .0075), .013)
        if q is not None: m.add(box(.005, .008, .0055, q, .0012, 1), BONE, 'plastic', bone='head'); m.add(box(.005, .007, .0055, q - V(0, .0095, 0), .0012, 1), BONE, 'plastic', bone='head')
    # hydraulic ducts running down the neck
    for k, (o, c, kk, r) in enumerate(((-.012, '#b8bcc0', 'chrome', .004), (-.003, '#7a2a20', 'rubber', .0045), (.006, '#2a3a50', 'rubber', .0038), (.013, '#c8a050', 'metal', .003))):
        pts = path([inside(y, o * (.6 + .4 * math.sin(math.pi * (1.64 - y) / .11)) + .002 * math.sin(y * 80 + k)) for y in np.linspace(1.635, 1.535, 9)], .014 + .003 * (k % 2))
        if len(pts) > 2: m.add(tube(pts, r, 6, sub=3), c, kk, skin=skin)
    a, b = under(*inside(1.648, -.004), .009), under(*inside(1.61, .012), .009)
    if a is not None and b is not None:
        mid = (a + b) / 2; m.add(rod(a, mid, .005, n=8), '#8a8e92', 'metal', bone='head'); m.add(rod(mid, b, .003, n=6), '#d0d4d8', 'chrome', bone='head')
    m.opts = dict(lod=.35, ao_dist=.15)
    return m
