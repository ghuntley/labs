"""Trees, bushes, rocks and ground plants."""
from kit import *


def trunk(m, path, radii, n=12, flare=0.0, lobes=5, rough=.08, seed=0, cols=None, cap=False, twist=0.0):
    """Organic trunk with buttress roots. path bottom to top."""
    P = np.array([tuple(p) for p in path], float); L = len(P); R = np.array(radii, float)
    t = nrm(np.gradient(P, axis=0))
    up = np.array([1., 0, 0]) if abs(t[0, 1]) > .9 else np.array([0, 1., 0])
    nn = nrm(np.cross(t[0], up)); G = np.zeros((L, n + 1, 3)); o = V((seed * 3.1, seed * 1.3, 0))
    ang = 2 * pi * np.arange(n + 1) / n
    for i in range(L):
        nn = nrm(nn - t[i] * nn.dot(t[i])); bn = np.cross(t[i], nn)
        hgt = P[i, 1] - P[0, 1]
        for j in range(n + 1):
            a = ang[j % n] + twist * hgt
            d = cos(a) * nn + sin(a) * bn
            k = 1 + rough * noise.noise(V(P[i] * .7 + d * 1.5) + o)
            if flare: k += flare * math.exp(-max(hgt - .4, 0) / (R[1] * 1.6 + .3)) * (.35 + .9 * max(0, cos(a * lobes + seed)) ** 2)
            G[i, j] = P[i] + d * R[i] * k
    sc = MATS[m.mat]['scale']; circ = max(1, round(2 * pi * R[len(R) // 3] / sc))
    vv = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]) / sc
    U, Vv = np.meshgrid(np.arange(n + 1) / n * circ, vv + seed * .37)
    C = None if cols is None else np.broadcast_to(np.array([lin(c) for c in cols])[:, None], G.shape)
    m.grid(G, np.stack([U, Vv], -1), C, wrap=True, sharp=100)
    if cap:
        ring = G[-1, :n]; tri = np.stack([np.broadcast_to(P[-1], ring.shape), ring, np.roll(ring, -1, 0)], 1)
        m.emit(tri, np.broadcast_to(t[-1], tri.shape))


def rvec(r, s=1.0): return V((r.uniform(-s, s), r.uniform(-s, s), r.uniform(-s, s)))


def clump(m, c, rad, count, size, kind, center, r, sq=.75, dark=.45, tint=None):
    """A cloud of leaf cards around c."""
    c, center = V(c), V(center)
    for i in range(count):
        # shell distribution
        u = (i + .5) / count; y = 1 - 1.7 * u; a = i * 2.4 + r.uniform(0, 1); rr = sqrt(max(0, 1 - y * y))
        d = V((cos(a) * rr, y, sin(a) * rr)); p = c + V((d.x, d.y * sq, d.z)) * rad * r.uniform(.55, 1.0)
        n = (d + rvec(r, .7)).normalized(); ax = n.cross(rvec(r)).normalized(); ay = n.cross(ax)
        s = size * r.uniform(.75, 1.25)
        out = (p - center); h = max(0, min(1, .5 + .5 * (d.y * .6 + out.normalized().y * .6)))
        k = dark + (1.15 - dark) * h
        k *= r.uniform(.88, 1.1)
        # mix local and global centre for soft volume
        m.card(p, ax * s, ay * s, kind, center=c.lerp(center, .5) - V((0, rad * .4, 0)), shade=k)


def grow(m, r, p, d, L, R, depth, tips, spread=.8, kids=3, up=.25, n=7, gnarl=.25):
    p, d = V(p), V(d).normalized(); segs = 4 if depth > 0 else 2
    pts = [p]; q = p.copy(); dd = d.copy()
    for i in range(segs):
        dd = (dd + rvec(r, gnarl) + V((0, up * .5, 0))).normalized(); q = q + dd * (L / segs); pts.append(q.copy())
    radii = [R * (1 - .6 * i / segs) for i in range(segs + 1)]
    m.tube(pts, radii, n=max(3, n), cap=False)
    if depth == 0: tips.append(q); return
    for k in range(kids):
        u = .45 + .55 * (k + r.random() * .6) / kids; f = min(segs - .01, u * segs); i = int(f); at = pts[i].lerp(pts[i + 1], f - i)
        a = k * 2.4 + r.uniform(0, 1.5); side = V((cos(a), 0, sin(a)))
        nd = (dd * (1 - spread * .5) + side * spread + V((0, .15, 0))).normalized()
        grow(m, r, at, nd, L * r.uniform(.55, .75), R * (1 - .6 * u) * .7, depth - 1, tips, spread, max(2, kids - 1 + (k == 0)), up, n - 2, gnarl)


def broadleaf(m, seed, H=11, R=.55, kind='oak', spread=.8, crown=1.0, leaf=1.5, per=9, bark='bark', btint=None, ltint=None, lod=0, lean=.08, limbs=5, sq=.7, split=.3):
    r = random.Random(seed); tips = []
    m.use(bark, btint)
    base = V((0, -.6, 0)); top = V((r.uniform(-1, 1) * H * lean, H * split, r.uniform(-1, 1) * H * lean))
    mid = base.lerp(top, .5) + V((r.uniform(-.3, .3), 0, r.uniform(-.3, .3)))
    path = spline([base, base.lerp(top, .15), mid, top + V((0, R, 0))], 3 if not lod else 1)
    trunk(m, path, [R * (1.05 - .35 * i / len(path)) for i in range(len(path))], n=12 if not lod else 6, flare=.9 if not lod else .4, seed=seed, rough=.12)
    W = H * .36 * spread * crown; c = V((top.x, H * .62, top.z)); ch = H * .27
    # crown lobes on an ellipsoid shell
    lobes = []
    for k in range(limbs + 3):
        if k < limbs: a = k * 2 * pi / limbs + r.uniform(-.3, .3); e = r.uniform(-.45, .2)
        else: a = k * 2.1; e = r.uniform(.6, 1.2) if k > limbs else 1.5
        d = V((cos(a) * cos(e), sin(e), sin(a) * cos(e))); q = r.uniform(.75, 1.0)
        lobes.append(c + V((d.x * W, d.y * ch, d.z * W)) * q)
    for k, t in enumerate(lobes):
        o = top - V((0, r.uniform(0, 1.2) if k < limbs else 0, 0)); mid = o.lerp(t, .5) + V((0, -.3 if k < limbs else .2, 0)) + rvec(r, .5)
        mid = o + (mid - o) * V((1.15, .8, 1.15)) if k < limbs else mid
        pts = spline([o, mid, t], 3 if not lod else 1); rr = R * (.55 if k < limbs else .45)
        m.tube(pts, [rr * (1 - .8 * i / len(pts)) for i in range(len(pts))], n=6 if not lod else 4, cap=False)
        if not lod:
            for j in range(2):
                p = pts[3 + j]; grow(m, r, p, (t - o).normalized() + rvec(r, .8), W * .4, rr * .4, 0, tips, spread, 2, .3, 4)
    m.use('leaf', ltint)
    lr = W * .62
    for t in lobes: clump(m, t, lr, per * 2 if not lod else 7, leaf * (1.9 if lod else 1.15), kind, c - V((0, ch * .5, 0)), r, sq + .1)
    if not lod:
        for t in tips[::2]: clump(m, t, lr * .5, 4, leaf, kind, c - V((0, ch * .5, 0)), r, sq)
    return lobes


def conifer(m, seed, H=30, R=1.1, start=.35, width=.2, kind='pine', bark='redbark', lod=0, ltint=None, btint=None, droop=.35, step=1.3):
    r = random.Random(seed); m.use(bark, btint)
    n = 14 if not lod else 5; rings = [0, .03, .07, .12, .2, .3, .45, .6, .8, 1.0] if not lod else [0, .1, .4, 1]
    sway = V((r.uniform(-.4, .4), 0, r.uniform(-.4, .4)))
    path = [V((0, -.8 + (H + .8) * u, 0)) + sway * sin(u * 3) for u in rings]
    trunk(m, path, [R * (1 - u) ** .8 + .05 for u in rings], n=n, flare=.8 if not lod else 0, lobes=6, seed=seed, rough=.07)
    if not lod:  # a few dead stubs
        for i in range(5):
            y = H * r.uniform(.15, start); a = r.uniform(0, 6.3); d = V((cos(a), r.uniform(-.2, .3), sin(a)))
            m.tube([V((0, y, 0)), V((0, y, 0)) + d * (R + r.uniform(.6, 1.8))], [R * .12, .03], n=4, cap=False)
    y = H * start; i = 0; W = H * width
    boughs = []
    while y < H - .3:
        u = (y - H * start) / (H * (1 - start)); L = (W * (1 - u) ** .85 * (.75 + .25 * sin(min(1, u * 4) * 1.57)) + .6) * r.uniform(.8, 1.15)
        k = (7 if u < .6 else 5) if not lod else 5
        for j in range(k):
            a = i * 2.4 + j * 2 * pi / k + r.uniform(-.3, .3); boughs.append((y + r.uniform(-.3, .3), a, L * r.uniform(.8, 1.1), u))
        y += step * (1 if not lod else 2.2) * (1 - .4 * u); i += 1
    for (y, a, L, u) in boughs:
        d = V((cos(a), 0, sin(a))); side = V((-d.z, 0, d.x)); o = V((0, y, 0)) + sway * sin(y / H * 3)
        dr = droop * (1 - u) - .25 * u
        if not lod and L > 3.5 and r.random() < .35:
            m.use(bark, btint); m.tube([o, o + d * L * .5 - V((0, dr * L * .4, 0)), o + d * L * .85 - V((0, dr * L * .8, 0))], [max(.06, L * .035), .05, .02], n=4, cap=False)
        m.use('leaf', ltint)
        segs = 1 if lod or L < 3 else 2
        for s in range(segs):
            f0 = s / segs; f1 = (s + 1) / segs + (.15 if segs > 1 else 0)
            p0 = o + d * L * f0 - V((0, dr * L * f0 ** 1.5, 0)); p1 = o + d * L * f1 - V((0, dr * L * f1 ** 1.5, 0))
            ay = (p1 - p0) * .5; c = (p0 + p1) * .5; w = max(.8, min(L * .5, 3.4)) * (1.4 if lod else 1)
            k = .5 + .5 * (f1) * (.7 + .3 * u) + .1
            tilt = r.uniform(-.5, .5)
            ax = (side + V((0, tilt, 0))).normalized() * w
            ctr = o - V((0, L * .8, 0)) - d * L * .3
            m.card(c, ax, ay * 1.1, kind, center=ctr, shade=min(1.15, k + .15), shade0=k * .6, bend=-.25 if not lod else 0, n=2 if not lod else 1)
            if not lod and L > 1.5:
                ax2 = (side * .45 + V((0, 1, 0))).normalized() * w * .7
                m.card(c - V((0, w * .2, 0)), ax2, ay, kind, center=ctr, shade=k, shade0=k * .55)
    m.use('leaf', ltint)
    for a in (0, 1.57):
        m.card(V((0, H - .5, 0)) + sway * sin(3), V((cos(a), 0, sin(a))) * .8, V((0, 1.4, 0)), kind, center=(0, H - 3, 0), shade=1.0)


def bush(m, seed, R=1.0, kind='small', n=16, sq=.75, ltint=None, core=True):
    r = random.Random(seed); c = V((0, R * sq * .7, 0))
    if core:
        m.use('hedge', (.45, .5, .4)); m.blob(0, c.y, 0, R * .62, (1, sq, 1), sub=1, amp=.2)
    m.use('leaf', ltint)
    for i in range(n):
        u = (i + .5) / n; y = 1 - 1.25 * u; a = i * 2.4; rr = sqrt(max(0, 1 - y * y)); d = V((cos(a) * rr, y, sin(a) * rr))
        p = c + V((d.x, d.y * sq, d.z)) * R * r.uniform(.6, .85); nn = (d + rvec(r, .6)).normalized(); ax = nn.cross(rvec(r)).normalized()
        s = R * r.uniform(.6, .8) * (16 / n) ** .4
        m.card(p, ax * s, nn.cross(ax) * s, kind, center=c - V((0, R * .5, 0)), shade=.5 + .6 * max(0, y * .5 + .5))


def fern(m, seed, R=1.0, n=7, kind='fern', ltint=None):
    r = random.Random(seed); m.use('leaf', ltint)
    for i in range(n):
        a = i * 2 * pi / n + r.uniform(-.3, .3); d = V((cos(a), 0, sin(a))); side = V((-d.z, 0, d.x)); L = R * r.uniform(.75, 1.15); rise = r.uniform(.6, 1.1)
        u0, v0, u1, v1 = LEAF[kind]; G, UV, C, N = [], [], [], []
        for k in range(5):
            t = k / 4; p = d * L * t + V((0, L * (rise * 1.3 * t - rise * 1.05 * t * t) + .02, 0)); w = L * .5
            G.append([(p - side * w)[:], (p + side * w)[:]]); UV.append([(u0, v0 + (v1 - v0) * t), (u1, v0 + (v1 - v0) * t)])
            s = .45 + .65 * t; C.append([(s,) * 3] * 2); nn = (d * .5 + V((0, 1, 0))).normalized(); N.append([nn[:]] * 2)
        m.grid(G, UV, C, vn=N)


def tuft(m, seed, kind='grass', w=1.0, h=.8, n=3, ltint=None, lo=.7, spread=0.0):
    r = random.Random(seed); m.use('leaf', ltint)
    for i in range(n):
        a = i * pi / n * (2 if spread else 1) + r.uniform(-.3, .3); ax = V((cos(a), 0, sin(a))) * w / 2; lean = V((-sin(a), 0, cos(a))) * r.uniform(-.25, .25) * h
        o = V((r.uniform(-spread, spread), 0, r.uniform(-spread, spread))); k = r.uniform(.8, 1.15) if spread else 1
        ay = V((0, h / 2 * k, 0)) + lean
        m.card(o + ay + V((0, -.04, 0)), ax, ay, kind, shade=1.1, shade0=lo, nfix=(lean.x * .5, 1, lean.z * .5))


def boulder(m, seed, r=1.0, sc=(1.2, .8, 1), sub=3, tint=None):
    m.use('rock', tint); m.rock(0, r * sc[1] * .35, 0, r, sc, sub=sub, seed=seed, flat=-r * sc[1] * .6)


def log(m, seed, L=5, R=.4, n=10, broken=True):
    """Fallen log along Z, resting on y=0."""
    r = random.Random(seed); m.use('bark')
    path = [V((sin(i * 1.3 + seed) * R * .15, R * .85, -L / 2 + L * i / 6)) for i in range(7)]
    trunk(m, path, [R * (1.1 - .25 * i / 6) for i in range(7)], n=n, rough=.15, seed=seed)
    for e, sg in ((path[0], -1), (path[-1], 1)):
        rr = R * (1.1 if sg < 0 else .85)
        m.use('wood', '#8a6a48'); m.lathe([(rr * .95, 0), (0, .02)], n=n, m=look(e, e + V((0, 0, sg))))
        if broken and sg > 0:
            m.use('wood', '#7a5c40')
            for i in range(6):
                a = r.uniform(0, 6.3); o = e + V((cos(a), sin(a), 0)) * rr * .7
                m.rod(o - V((0, 0, .1)), o + V((r.uniform(-.1, .1), r.uniform(-.1, .1), r.uniform(.2, .7))), rr * .22, n=4, r2=0)
    m.use('bark')
    for i in range(3):
        z = r.uniform(-L / 3, L / 3); a = r.uniform(-1.2, 1.2); d = V((sin(a), cos(a), r.uniform(-.5, .5)))
        m.tube([V((0, R, z)), V((0, R, z)) + d * (R + r.uniform(.3, .8))], [R * .25, R * .12], n=5)


def stump(m, seed, R=.6, H=.8):
    m.use('bark'); path = [V((0, y, 0)) for y in (-.3, 0, .2, H * .6, H)]
    trunk(m, path, [R * 1.2, R * 1.15, R, R * .95, R * .92], n=12, flare=.8, seed=seed, rough=.1)
    m.use('wood', '#9a7a55'); m.lathe([(R * .93, H), (R * .5, H + .02), (0, H)], n=12)


def mushrooms(m, seed, n=5, cap='#b8452a', s=1.0):
    r = random.Random(seed)
    for i in range(n):
        x, z = r.uniform(-.25, .25) * s, r.uniform(-.25, .25) * s; h = r.uniform(.08, .2) * s; w = h * r.uniform(.5, .8)
        with m.at(x, -.01, z, rx=r.uniform(-12, 12), rz=r.uniform(-12, 12)):
            m.use('matte', '#e8dcc0'); m.lathe([(w * .3, 0), (w * .22, h * .6), (w * .25, h)], n=6)
            m.lathe([(w * .25, h * .95), (w, h * .9)], n=8)
            m.use('gloss', cap); m.lathe([(w, h * .9), (w * .95, h * 1.1), (w * .6, h * 1.4), (0, h * 1.5)], n=8, sharp=90)


def willow(m, seed, H=9, R=.7):
    r = random.Random(seed); tips = []; m.use('bark', (.9, .85, .8))
    path = spline([(0, -.5, 0), (.2, 1.5, 0), (-.2, 3, .2), (.3, H * .5, 0)], 3)
    trunk(m, path, [R * (1.1 - .4 * i / len(path)) for i in range(len(path))], n=12, flare=.8, seed=seed, rough=.15)
    for k in range(6):
        a = k * 1.05; grow(m, r, path[-1] - V((0, .5, 0)), (cos(a), 1.1, sin(a)), H * .4, R * .45, 1, tips, .9, 3, .1, 6)
    c = V((0, H * .6, 0)); m.use('leaf')
    for t in tips:
        for i in range(7):
            out = V((t.x, 0, t.z)).normalized(); p = t + rvec(r, 1.3) + out * .5 + V((0, .8, 0))
            L = min(p.y - 1.2, r.uniform(3, 5.5)); side = V((-out.z, 0, out.x)); side = (side + rvec(r, .6)).normalized()
            m.card(p - V((0, L / 2, 0)) + out * .4, side * 1.3, V((0, L / 2, 0)) - out * .4, 'willow', center=c, shade=.75, shade0=1.0, n=2, bend=.1)
    m.use('leaf', (1.5, 1.05, .5))
    for t in tips[::2]: clump(m, t + V((0, .6, 0)), 1.6, 5, 1.4, 'small', c, r, .5, .6)


def cypress(m, seed, H=9, R=1.0):
    r = random.Random(seed); m.use('bark'); m.cyl(0, -.2, 0, .18, 1.5, n=6, bev=0)
    prof = lambda u: R * sin(pi * min(1, u * .85 + .15) ** .8) ** .8 * (1 - u * .5)
    m.use('hedge', (.4, .5, .4)); m.lathe([(prof(u / 8) * .7, .8 + (H - .8) * u / 8) for u in range(9)], n=8, wob=.1)
    m.use('leaf', (.85, .95, .85))
    for i in range(70):
        u = r.random() ** 1.1 * .95; a = r.uniform(0, 6.3); d = V((cos(a), 0, sin(a))); y = .8 + (H - .8) * u; rr = prof(u)
        side = V((-d.z, 0, d.x)); s = .5 + rr * .6
        m.card(d * rr * .8 + V((0, y + s * .5, 0)), (side + d * r.uniform(-.6, .6)).normalized() * s * .7, (V((0, 1, 0)) + d * .25).normalized() * s, 'cypress', center=(0, y - .5, 0), shade=.6 + .5 * u + r.uniform(0, .2))


def lollipop(m, seed, H=7, R=2.0):
    """Clipped standard tree."""
    r = random.Random(seed); m.use('bark', (1.1, 1.05, 1))
    trunk(m, [V((0, -.2, 0)), V((.05, H * .3, 0)), V((0, H - R, 0))], [.2, .15, .12], n=8, flare=.5, seed=seed)
    with m.at(0, H - R * 1.6, 0): bush(m, seed, R, 'small', 46, .95)
