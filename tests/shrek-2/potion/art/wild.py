"""Woodland nature: furrowed trunks, branching crowns of leaf sprays, scanned stones and undergrowth."""
from flora import *
from scans import scan, dims, pieces

UP = V((0, 1, 0))


def dirv(a, e=0.0): return V((cos(a) * cos(e), sin(e), sin(a) * cos(e)))


def perp(d, roll=0.0):
    """A unit vector across d, level when roll is 0."""
    d = V(d).normalized(); s = d.cross(UP)
    if s.length < 1e-3: s = V((1, 0, 0))
    s.normalize()
    if roll: s = (s * cos(roll) + d.cross(s) * sin(roll)).normalized()
    return s


def along(pts, u):
    f = max(0, min(len(pts) - 1.0001, u * (len(pts) - 1))); i = int(f); return pts[i].lerp(pts[i + 1], f - i)


def tan_at(pts, u): return (along(pts, min(1, u + .05)) - along(pts, max(0, u - .05))).normalized()


# ------------------------------------------------------------------ wood
def bole(m, path, radii, n=16, seed=0, furrows=0, depth=.08, roots=0, reach=1.0, rootH=1.5, twist=0.0, rough=.06, shade=None, keep=None, cap=False, jag=0.0):
    """A trunk with furrows and buttress roots. keep(angle) -> 0..1 scales relief (to leave a smooth face)."""
    r = random.Random(seed)
    P = np.array([tuple(p) for p in path], float); L = len(P); R = np.array(radii, float)
    t = nrm(np.gradient(P, axis=0))
    nn = nrm(np.cross(t[0], np.array([1., 0, 0]) if abs(t[0, 1]) > .9 else np.array([0, 1., 0])))
    G = np.zeros((L, n + 1, 3)); C = np.ones((L, n + 1, 3)); o = V((seed * 3.1 % 40, seed * 1.3 % 40, 7))
    ang = 2 * pi * np.arange(n + 1) / n
    rts = [(2 * pi * (i + r.uniform(-.3, .3)) / max(roots, 1), r.uniform(.6, 1.25), r.uniform(.22, .4)) for i in range(roots)]
    ph = r.uniform(0, 6)
    dist = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    for i in range(L):
        nn = nrm(nn - t[i] * nn.dot(t[i])); bn = np.cross(t[i], nn); hgt = P[i, 1]
        for j in range(n):
            a = ang[j] + twist * dist[i]
            d = cos(a) * nn + sin(a) * bn
            k = rough * noise.noise(V(P[i] * .6 + d * 1.4) + o); c = 1.0
            if furrows:
                w = cos(ang[j] * furrows + ph + 1.2 * noise.noise(V((d[0] * 1.5, dist[i] * .25, d[2] * 1.5)) + o))
                g = (w * .5 + .5); k += depth * (g ** .7 - .6) * 2; c = .8 + .25 * g
            if rts and hgt < rootH * 3:
                fall = math.exp(-max(hgt, 0) / rootH)
                for ra, rs, rw in rts:
                    da = abs((ang[j] - ra + pi) % (2 * pi) - pi)
                    k += reach * rs * fall * math.exp(-(da / (rw * (1 + .3 * fall))) ** 2)
                k += reach * .25 * fall
            if keep: kk = keep(atan2(d[0], d[2]), hgt); k *= kk; c = 1 + (c - 1) * kk
            G[i, j] = P[i] + d * R[i] * (1 + k)
            s = (shade(hgt) if shade else 1.0) * c
            C[i, j] = (s, s, s)
        if jag and i == L - 1:
            for j in range(n): G[i, j, 1] += jag * (r.random() ** 1.5 - .3) + jag * .6 * sin(ang[j] * 2 + ph)
        G[i, n] = G[i, 0]; C[i, n] = C[i, 0]
    sc = MATS[m.mat]['scale']; circ = max(1, round(2 * pi * R[min(len(R) - 1, len(R) // 3)] / sc))
    U, Vv = np.meshgrid(np.arange(n + 1) / n * circ, dist / sc + seed * .37)
    m.grid(G, np.stack([U, Vv], -1), C, wrap=True, sharp=110)
    if cap:
        ring = G[-1, :n]; ctr = P[-1] - t[-1] * (R[-1] * .3 if jag else 0)
        tri = np.stack([np.broadcast_to(ctr, ring.shape), ring, np.roll(ring, -1, 0)], 1)
        m.emit(tri, np.broadcast_to(t[-1], tri.shape), C=np.full(tri.shape, .55))
    return G


def limb(m, pts, r0, r1, n=6, rough=0.0, collar=1.25, c0=.8, c1=1.0):
    L = len(pts); rad = [(r0 + (r1 - r0) * (i / (L - 1)) ** .8) * (1 + (collar - 1) * max(0, 1 - i / 2)) for i in range(L)]
    return m.tube(pts, rad, n=n, cap=False, rough=rough, cols=[c0 + (c1 - c0) * i / (L - 1) for i in range(L)])


def crook(r, p, d, L, segs=5, gnarl=.3, up=.15, sag=0.0):
    """A wandering path from p along d."""
    p, d = V(p), V(d).normalized(); pts = [p.copy()]
    for i in range(segs):
        u = i / segs
        d = (d + rvec(r, gnarl) + UP * (up - sag * sin(u * pi))).normalized(); p = p + d * (L / segs); pts.append(p.copy())
    return pts


def branchwork(m, r, p, d, L, R, depth, tips, kids=3, spread=.75, up=.12, gnarl=.3, n=6, segs=4, lo=False, start=.4, shrink=(.5, .7)):
    """Recursive limbs. tips collects (point, direction, radius)."""
    pts = crook(r, p, d, L, segs if depth else 2, gnarl, up)
    if not lo and depth > 0 and segs >= 3: pts = spline(pts, 2)
    limb(m, pts, R, R * (.3 if depth else .25), n=max(3, n), rough=.12 if R > .25 and not lo else 0)
    if depth == 0: tips.append((pts[-1], tan_at(pts, .95), R)); return pts
    tips.append((pts[-1], tan_at(pts, .95), R * .3))
    for k in range(kids):
        u = start + (1 - start - .08) * (k + r.uniform(.2, .8)) / kids
        at, td = along(pts, u), tan_at(pts, u)
        side = perp(td, k * 2.4 + r.uniform(-.5, .5))
        nd = (td * (1 - spread * .55) + side * spread + UP * .2).normalized()
        branchwork(m, r, at, nd, L * r.uniform(*shrink), R * (1 - .7 * u) * .75, depth - 1, tips, max(2, kids - 1), spread, up, gnarl, n - 2, max(2, segs - 1), lo, start, shrink)
    return pts


# ------------------------------------------------------------------ leaves
def spray(m, base, d, L, kind, roll=0.0, w=1.0, droop=.25, segs=2, nrmf=None, k0=.6, k1=1.1, fold=0.0, hue=None, flip=False):
    """A leaf spray growing from `base` along d, bending down by `droop`."""
    u0, v0, u1, v1 = (LEAF2 if m.mat == 'leaf2' else LEAF)[kind]
    if flip: u0, u1 = u1, u0
    d = V(d).normalized(); base = V(base); side = perp(d, roll); hw = L * .5 * w
    cols = (-1, 0, 1) if fold else (-1, 1)
    G, UV, C, N = [], [], [], []
    p = base.copy(); dd = d.copy()
    hc = hue or (1, 1, 1)
    for i in range(segs + 1):
        t = i / segs
        if i: dd = (d - UP * droop * 2 * t).normalized(); p = p + dd * (L / segs)
        upn = side.cross(dd).normalized()
        if upn.y < 0: upn = -upn
        k = k0 + (k1 - k0) * t; row, ru, rc, rn = [], [], [], []
        for c in cols:
            q = p + side * (hw * c) - upn * (fold * hw * abs(c))
            row.append(q[:]); ru.append((u0 + (u1 - u0) * (c * .5 + .5), v0 + (v1 - v0) * t)); rc.append((k * hc[0], k * hc[1], k * hc[2]))
            rn.append((nrmf(q) if nrmf else (upn + UP).normalized())[:])
        G.append(row); UV.append(ru); C.append(rc); N.append(rn)
    return m.grid(G, UV, C, vn=N)


def puff(m, c, s, kind, nrmf, k=1.0, face=None, r=None, hue=None, sq=1.0):
    """An upright mass card, so its painted top light stays on top."""
    u0, v0, u1, v1 = (LEAF2 if m.mat == 'leaf2' else LEAF)[kind]
    r = r or m.r
    if r.random() < .5: u0, u1 = u1, u0
    f = V(face) if face is not None else dirv(r.uniform(0, 6.3), r.uniform(-.2, .5))
    f = f.normalized(); ax = perp(f, r.uniform(-.35, .35)); ay = f.cross(ax).normalized()
    if ay.y < 0: ay = -ay
    c = V(c); hc = hue or (1, 1, 1); G, UV, C, N = [], [], [], []
    for j in (-1, 1):
        row, ru, rc, rn = [], [], [], []
        for i in (-1, 1):
            q = c + ax * (s * i) + ay * (s * sq * j); kk = k * (1.08 if j > 0 else .85)
            row.append(q[:]); ru.append((u0 if i < 0 else u1, v0 if j < 0 else v1)); rc.append((kk * hc[0], kk * hc[1], kk * hc[2])); rn.append(nrmf(q)[:])
        G.append(row); UV.append(ru); C.append(rc); N.append(rn)
    return m.grid(G, UV, C, vn=N)


SPRAY = {'oak': ('oakspray', 'oakmass'), 'beech': ('beechspray', 'beechmass'), 'elm': ('elmspray', 'beechmass'), 'shrub': ('shrub', 'beechmass'), 'fir': ('bough', 'firmass')}


class Crown:
    """Shading volume shared by every leaf of one tree."""
    def __init__(s, c, W, H, dark=.55):
        s.c, s.W, s.H, s.dark = V(c), W, H, dark

    def out(s, q):
        o = q - s.c; return V((o.x / s.W, o.y / s.H, o.z / s.W))

    def light(s, q):
        o = s.out(q); l = o.length
        shell = max(0, min(1, (l - .35) / .7)); top = max(0, min(1, o.y * .6 + .55))
        return s.dark + (1.2 - s.dark) * (.5 * shell + .5 * top)

    def nrm(s, lobe=None, mix=.45):
        def f(q):
            o = s.out(q).normalized()
            if lobe is not None: o = (o * (1 - mix) + (q - lobe).normalized() * mix)
            return (o + UP * .35).normalized()
        return f


def leafmass(m, r, cr, c, rad, n, kind='oak', size=None, lod=0, core=2, sq=.7, hue=None):
    """One lit mass of foliage: a dense heart and sprays reaching outward."""
    sp, ms = SPRAY[kind]; c = V(c); size = size or rad * 1.25
    f = cr.nrm(c - UP * rad * .3)
    h = hue or (r.uniform(.92, 1.1), 1, r.uniform(.85, 1.08))
    out = cr.out(c); out.y *= .5; out = out.normalized() if out.length > .05 else UP.copy()
    for i in range(core):
        q = c + rvec(r, rad * .25)
        face = (out + dirv(i * 2.1 + r.random(), .2) * .9 + UP * .2)
        puff(m, q, rad * (1.3 if lod else 1.1), ms, f, cr.light(q) * .9, face, r, h, .85)
    for i in range(n):
        u = (i + .5) / n; y = 1 - 1.5 * u; a = i * 2.4 + r.uniform(0, .8); rr = sqrt(max(0, 1 - y * y))
        d = V((cos(a) * rr, y * sq, sin(a) * rr))
        g = (d + out * .6 + UP * .15).normalized()
        if i % 2 and not lod:
            # every other spray lies across the surface of the mass, so it reads as a body from any side
            q = c + d * rad * r.uniform(.55, .8); t = (d.cross(rvec(r)) ).normalized(); g = (t + UP * .3 + out * .3).normalized()
            base = q - g * size * .5; roll = 1.2 * (1 if r.random() < .5 else -1) + r.uniform(-.4, .4)
        else:
            base = c + d * rad * r.uniform(.15, .5) - g * size * .25; roll = r.uniform(-1.1, 1.1)
        tipq = base + g * size
        spray(m, base, g, size * r.uniform(.8, 1.2), sp, roll, 1.0, r.uniform(.1, .35), 1 if lod or i % 2 else 2, f, cr.light(base) * .85, cr.light(tipq) * r.uniform(.92, 1.1), hue=h, flip=r.random() < .5)


# ------------------------------------------------------------------ trees
def oak(m, seed, H=13, R=.7, kind='oak', spread=1.1, limbs=5, split=.28, lod=0, bark='oakbark', btint=None, ltint=None, dens=1.0, lean=.06, gnarl=.28, tall=.3, leaf=None):
    """Broadleaf tree with a visible branching frame and separate masses of leaves."""
    r = random.Random(seed); m.use(bark, btint)
    W = H * .42 * spread; ch = H * tall; cy = H - ch - H * .06
    off = dirv(r.uniform(0, 6.3)) * H * lean
    top = V((0, H * split, 0)) + off
    ctrl = [V((0, -.8, 0)), V((0, 0, 0)), V((0, H * split * .3, 0)) + off * .2, V((0, H * split * .65, 0)) + off * .6 + rvec(r, R * .4), top, top + V((0, R * 1.2, 0))]
    thin = R < .3
    path = spline(ctrl, 2) if not lod and not thin else [ctrl[0], ctrl[2], ctrl[4], ctrl[5]]
    rad = [R * (1.08 - .3 * i / len(path)) for i in range(len(path))]; rad[-1] *= .7
    full = not lod and not thin
    bole(m, path, rad, n=18 if full else 6, seed=seed, furrows=6 if full else 0, depth=.07, roots=5 if full else 0, reach=.75, rootH=R * 1.3, twist=.08, rough=.08, shade=lambda y: .7 + .3 * min(1, max(0, y) / 2))
    cr = Crown(top * V((1, 0, 1)) + V((0, cy, 0)), W * 1.05, ch * 1.05)
    tips = []; a0 = r.uniform(0, 6.3)
    lobes = []
    for k in range(limbs):
        a = a0 + k * 2 * pi / limbs + r.uniform(-.35, .35); e = r.uniform(-.45, .15); q = r.uniform(.7, .9)
        lobes.append((cr.c + V((cos(a) * cos(e) * W, sin(e) * ch, sin(a) * cos(e) * W)) * q, 0))
    for k in range(3):
        a = a0 + k * 2.1 + .5; e = r.uniform(.55, .9)
        lobes.append((cr.c + V((cos(a) * cos(e) * W, sin(e) * ch, sin(a) * cos(e) * W)) * .85, 1))
    lobes.append((cr.c + V((r.uniform(-1, 1), ch * .8, r.uniform(-1, 1))), 2))
    masses = []
    for k, (t, lvl) in enumerate(lobes):
        o = top - V((0, r.uniform(0, R * 2) if lvl == 0 else 0, 0))
        d = t - o; L = d.length; flat = V((d.x, 0, d.z))
        if lvl == 0: mid = o + flat * .45 + V((0, d.y * .25 - .2, 0)) + rvec(r, .5)
        else: mid = o + d * .5 + rvec(r, .6)
        pts = spline([o, mid, t], 2) if not lod else [o, mid, t]
        rr = R * (.58 if lvl == 0 else .48)
        limb(m, pts, rr, rr * .3, n=7 if full else 4, rough=.1 if full else 0)
        masses.append((t, 1.0))
        if not lod and lvl < 2: masses.append((along(pts, .68) + UP * W * .12, .8))
        if not lod:
            for j in range(2):
                u = .5 + j * .25; at = along(pts, u); td = tan_at(pts, u)
                nd = (td + perp(td, (j * 2 - 1) * .5 + r.uniform(-.3, .3) + (pi if j else 0)) * .9 + UP * .35).normalized()
                sub = crook(r, at, nd, W * r.uniform(.3, .42), 3 if full else 2, gnarl, .1)
                limb(m, sub, rr * .45, rr * .12, n=4 if full else 3)
                masses.append((sub[-1], .72))
    m.use('leaf2', ltint)
    rad0 = W * .42; size = leaf or max(1.6, W * .42)
    for t, s in masses:
        if lod: leafmass(m, r, cr, t, rad0 * 1.2, 3, kind, size * 1.7, 1, core=3)
        else: leafmass(m, r, cr, t, rad0 * s, int(11 * dens * s + .5), kind, size * (.8 + .2 * s), core=3 if s == 1 else 2)
    # a shaded heart so the crown never looks hollow
    for i in range(4 if lod else 8):
        q = cr.c + dirv(i * 2.4, r.uniform(-.3, .6)) * V((W * .4, ch * .4, W * .4))
        puff(m, q, rad0 * 1.15, SPRAY[kind][1], cr.nrm(), .68, None, r)
    return cr


def conifer2(m, seed, H=40, R=1.1, start=.35, width=.18, bark='redbark', lod=0, ltint=None, btint=None, droop=.3, step=1.5, per=6, stubs=6, n=20, roots=6, clumpy=0.0, hang=.5):
    """Conifer with a furrowed, buttressed trunk and layered, drooping boughs."""
    r = random.Random(seed); m.use(bark, btint)
    ys = [-1, 0, .5, 1.2, 2.2, 3.5, 5.5] if not lod else [-1, 3]
    ys = [y for y in ys if y < H * .2] + [H * u for u in ((.22, .3, .4, .55, .7, .85, 1.0) if not lod else (.4, 1.0))]
    sway = V((r.uniform(-.5, .5), 0, r.uniform(-.5, .5))) * H / 30
    ax = lambda y: V((0, y, 0)) + sway * sin(max(0, y) / H * 3)
    radf = lambda y: R * max(0, 1 - max(0, y) / H) ** .75 + .04
    bole(m, [ax(y) for y in ys], [radf(y) for y in ys], n=n if not lod else 6, seed=seed, furrows=n // 3 if not lod else 0, depth=.07, roots=roots if not lod else 0, reach=.7, rootH=R * 1.4,
         rough=.05, twist=.01, shade=lambda y: .65 + .35 * min(1, max(0, y) / 3) - .25 * max(0, min(1, (y / H - start) * 4)))
    if not lod:
        for i in range(stubs):  # dead stubs below the crown
            y = H * r.uniform(max(.14, start * .6), start); a = r.uniform(0, 6.3); L = radf(y) + r.uniform(.4, 1.5) * H / 30
            pts = crook(r, ax(y), dirv(a, r.uniform(-.4, .1)), L, 3, .25, -.08)
            limb(m, pts, max(.05, R * .1), .03, n=4, c0=.7, c1=.85)
    W = H * width; y = H * start; i = 0; boughs = []
    while y < H - .4:
        u = (y - H * start) / (H * (1 - start))
        prof = (1 - u) ** .8 * (.7 + .3 * sin(min(1, u * 5) * 1.57))
        k = (per if u < .65 else max(3, per - 2)) if not lod else 4
        for j in range(k):
            if clumpy and not lod and r.random() < clumpy * (1 - u): continue
            L = (W * prof + .5) * r.uniform(.75, 1.15)
            boughs.append((y + r.uniform(-.4, .4) * step, i * 2.4 + j * 2 * pi / k + r.uniform(-.35, .35), L, u))
        y += step * (1 if not lod else 2.3) * (1 - .35 * u); i += 1
    for (y, a, L, u) in boughs:
        d = dirv(a); o = ax(y)
        dr = droop * (1 - u) + .05
        rise = .12 + .45 * u
        g = (d + UP * rise).normalized()
        ctr = o - UP * L * .9 - d * L * .4
        nf = lambda q, c=ctr: ((q - c).normalized() + UP * .3).normalized()
        k1 = (.85 + .3 * u) * r.uniform(.9, 1.1)
        if not lod and L > 3 and r.random() < .35:
            m.use(bark, btint)
            limb(m, [o, o + g * L * .45 - UP * dr * L * .3, o + g * L * .85 - UP * dr * L * .9], max(.06, L * .03), .02, n=4, c0=.6, c1=.7)
        m.use('leaf2', ltint)
        if lod:
            spray(m, o, g, L * 1.1, 'bough', r.uniform(-.4, .4), 1.5, dr, 1, nf, .5, k1)
            continue
        hue = (r.uniform(.92, 1.1), 1, r.uniform(.9, 1.1))
        if L > 4.5:  # long boughs are built from several sprays
            segs = 2 if L < 7 else 3
            for s in range(segs):
                f0 = s / segs * .8; p0 = o + g * L * f0 - UP * dr * L * f0 * f0 * 1.3
                sl = L / segs * 1.5
                for sg in ((-1, 1) if s < segs - 1 else (0,)):
                    gg = (dirv(a + sg * .55) + UP * (rise - dr * f0)).normalized()
                    spray(m, p0, gg, sl, 'bough', r.uniform(-.5, .5), 1.15, dr + .1, 2, nf, .45 + .3 * f0, k1 * (.8 + .25 * f0), hue=hue, flip=sg < 0)
        else:
            spray(m, o + d * radf(y) * .5, g, L * 1.05, 'bough', r.uniform(-.45, .45), 1.2, dr, 2, nf, .45, k1, fold=.25 if L > 2.2 else 0, hue=hue, flip=r.random() < .5)
        if L > 1.4 and r.random() < hang + .3:  # hanging skirts give the bough body from below
            p0 = o + g * L * .35 - UP * (dr * L * .2)
            spray(m, p0, (g - UP * .7).normalized(), min(L * .6, 3.2), 'bough', (1.3 if r.random() < .5 else -1.3), 1.1, .2, 1, nf, .5, k1 * .85, hue=hue)
        if L > 4.5:
            q = o + g * L * .5 - UP * dr * L * .4
            puff(m, q, min(L * .32, 2.4), 'firmass', nf, .6 + .2 * u, d + rvec(r, .5), r, hue, .7)
    m.use('leaf2', ltint)
    top = ax(H - H * .06)
    for a in (0, 1.57): spray(m, top, UP, H * .09, 'bough', a, .9, 0, 1, lambda q: (q - top + UP).normalized(), .8, 1.1)


def snag(m, seed, H=9, R=.6, limbs=4, bark='deadbark', btint=None, n=10, depth=2):
    """A leafless, twisted tree."""
    r = random.Random(seed); m.use(bark, btint); tips = []
    pts = crook(r, (0, -.5, 0), (r.uniform(-.2, .2), 1, r.uniform(-.2, .2)), H * .5, 4, .25, .3)
    path = spline(pts, 3)
    bole(m, path, [R * (1.1 - .4 * i / len(path)) for i in range(len(path))], n=n + 4, seed=seed, furrows=5, depth=.12, roots=5, reach=.8, rootH=R * 1.2, twist=.25, rough=.15)
    for k in range(limbs):
        u = .55 + .45 * k / max(1, limbs - 1); a = k * 2.4 + r.random()
        branchwork(m, r, along(path, u), dirv(a, r.uniform(.3, .9)), H * r.uniform(.4, .55), R * .55, depth, tips, 3, .8, .12, .45, n - 3, 5, start=.3)
    return tips


def broken_stump(m, seed, R=.55, H=1.4, bark='oakbark'):
    """A snapped trunk with splinters and bracket fungi."""
    r = random.Random(seed); m.use(bark)
    ys = [-.4, 0, .25, .6, H * .7, H]
    bole(m, [V((0, y, 0)) for y in ys], [R * 1.15, R * 1.1, R, R * .95, R * .92, R * .9], n=16, seed=seed, furrows=6, depth=.1, roots=5, reach=.8, rootH=.4, rough=.1, cap=True, jag=H * .35)
    for i in range(5):
        a = r.uniform(0, 6.3); o = dirv(a) * R * .75 + V((0, H * .85, 0))
        m.rod(o, o + V((r.uniform(-.1, .1), H * r.uniform(.25, .6), r.uniform(-.1, .1))), R * .16, n=4, r2=0, cap=False)
    fungi(m, r, R, H)


def fungi(m, r, R, H, n=3):
    for c in range(n):
        a = r.uniform(0, 6.3); y = r.uniform(.25, .8) * H
        for i in range(r.randint(2, 4)):
            aa = a + r.uniform(-.35, .35); s = r.uniform(.09, .17) * (R / .55) ** .5; p = dirv(aa) * R * .95 + V((0, y + i * .09, 0))
            m.use('matte', '#b89a70')
            with m.at(p.x, p.y, p.z, ry=math.degrees(atan2(cos(aa), sin(aa)))):
                m.lathe([(0, -.02), (s, 0), (s * .6, .045), (0, .06)], n=5, a0=-90, a1=90, sc=(1, 1, .8), cols=[.6, 1.3, .8, .5])


def toadstools(m, seed, n=7, cap='#c8b8a0', s=1.0, spread=.35):
    """Slender pale woodland mushrooms."""
    r = random.Random(seed)
    for i in range(n):
        x, z = r.uniform(-spread, spread) * s, r.uniform(-spread, spread) * s; h = r.uniform(.1, .24) * s; w = h * r.uniform(.22, .34)
        with m.at(x, -.01, z, rx=r.uniform(-10, 10), rz=r.uniform(-10, 10)):
            m.use('matte', '#d8ccb8'); m.lathe([(w * .22, 0), (w * .15, h)], n=3)
            m.use('matte', cap); m.lathe([(w * .15, h * .95), (w, h * .92), (w * .7, h * 1.12), (0, h * 1.3)], n=6, sharp=90, cols=[.5, .8, 1, 1.1])


# ------------------------------------------------------------------ undergrowth
def shrub(m, seed, R=1.0, kind='shrub', n=22, sq=.8, ltint=None, stems=4, lobes=3, size=None, bark=False):
    """A loose shrub of several rounded lobes."""
    r = random.Random(seed); c = V((0, R * sq * .7, 0)); cr = Crown(c - UP * R * .25, R * 1.15, R * sq * 1.15, .5)
    sp, ms = SPRAY[kind]; size = size or R * .95
    cs = [c + V((0, R * .15, 0))] + [c + dirv(i * 2.4 + r.random()) * R * .55 - UP * R * .2 for i in range(lobes - 1)]
    if bark:
        m.use('oakbark', .8)
        for i in range(stems):
            t = cs[i % len(cs)] + dirv(r.uniform(0, 6.3), .6) * R * .5
            limb(m, crook(r, dirv(i * 1.7) * .08, t, t.length, 2, .2, .1), .03 * R + .01, .008, n=3, c0=.6, c1=.7)
    m.use('leaf2', ltint)
    lr = R * (.62 if lobes > 1 else .8)
    for q in cs:
        f = cr.nrm(q - UP * R * .3, .4)
        for i in range(3): puff(m, q, lr * 1.05, ms, f, cr.light(q) * .8, dirv(i * 1.05 + r.random() * .5, .25 + .5 * (i == 2)), r)
    for i in range(n):
        q = cs[i % len(cs)]; f = cr.nrm(q - UP * R * .3, .4)
        u = (i + .5) / n; y = 1 - 1.3 * u; a = i * 2.4 + r.random(); rr = sqrt(max(0, 1 - y * y))
        d = V((cos(a) * rr, y, sin(a) * rr)); p = q + V((d.x, d.y * sq, d.z)) * lr * .8
        h = (r.uniform(.92, 1.1), 1, r.uniform(.88, 1.05)); s = size * r.uniform(.8, 1.1)
        if i % 3 == 0:
            g = (d + UP * .5).normalized(); base = p - g * s * .55; roll = r.uniform(-1.2, 1.2)
        else:
            t = d.cross(UP if abs(d.y) < .95 else V((1, 0, 0))).normalized() * (1 if i % 2 else -1)
            g = (t * .7 + UP * .6 + d * .35).normalized(); base = p - g * s * .5; roll = 1.4 + r.uniform(-.5, .5)
        if base.y < .02: base.y = .02
        spray(m, base, g, s, sp, roll, 1, .25, 1, f, cr.light(base) * .85, cr.light(base + g * s) * 1.05, hue=h, flip=i % 2 == 0)


def frond(m, base, a, L, rise, kind, w=.3, segs=4, k0=.45, k1=1.15, fall=1.0, fold=.2, roll=0.0):
    u0, v0, u1, v1 = LEAF2[kind]; d = dirv(a); side = perp(d + UP * .01, roll); base = V(base)
    cols = (-1, 0, 1) if fold else (-1, 1); G, UV, C, N = [], [], [], []
    for i in range(segs + 1):
        t = i / segs
        p = base + d * L * (t * (1.1 - rise * .45)) + UP * L * (rise * 1.5 * t - fall * rise * 1.15 * t * t)
        k = k0 + (k1 - k0) * t; row, ru, rc, rn = [], [], [], []
        for c in cols:
            row.append((p + side * (L * w * .5 * c) - UP * (fold * L * w * .5 * abs(c)))[:]); ru.append((u0 + (u1 - u0) * (c * .5 + .5), v0 + (v1 - v0) * t))
            rc.append((k, k, k)); rn.append((d * (.4 + .4 * t) + UP + side * c * .25).normalized()[:])
        G.append(row); UV.append(ru); C.append(rc); N.append(rn)
    m.grid(G, UV, C, vn=N)


def fern2(m, seed, R=1.2, n=10, ltint=None, segs=4, fold=0.0):
    r = random.Random(seed); m.use('leaf2', ltint)
    for i in range(n):
        inner = i % 3 == 0
        frond(m, (0, 0, 0), i * 2.4 + r.uniform(-.2, .2), R * r.uniform(.8, 1.15) * (.8 if inner else 1), r.uniform(1.0, 1.3) if inner else r.uniform(.65, .95), f'frond{i % 4}', .36, segs, fold=fold, roll=r.uniform(-.25, .25))


def dock(m, seed, R=.7, n=7, ltint=None):
    """Rosette of broad leaves."""
    r = random.Random(seed); m.use('leaf2', ltint)
    for i in range(n):
        inner = i % 3 == 0
        frond(m, (0, .02, 0), i * 2.4 + r.uniform(-.3, .3), R * r.uniform(.7, 1.1) * (.8 if inner else 1), r.uniform(1.2, 1.5) if inner else r.uniform(.9, 1.2), f'dock{i % 3}', .8, 3, .5, 1.1, .8 if inner else 1.0, .35 if i % 2 else 0, r.uniform(-.4, .4))


def tuft2(m, seed, kind, w=1.0, h=1.0, n=3, ltint=None, lo=.6, spread=0.0, lean=.2):
    r = random.Random(seed); m.use('leaf2', ltint)
    for i in range(n):
        a = i * pi / n + r.uniform(-.3, .3); ax = dirv(a) * w / 2; ln = dirv(a + 1.57) * r.uniform(-lean, lean) * h
        o = V((r.uniform(-spread, spread), -.04, r.uniform(-spread, spread))); k = r.uniform(.85, 1.15) if spread else 1
        ay = V((0, h / 2 * k, 0)) + ln
        m.card(o + ay, ax * k, ay, kind, shade=1.1, shade0=lo, nfix=(ln.x, 1, ln.z))


def mat_(m, seed, kind='sorrel', R=.8, n=1, lift=.06, ltint=None, dome=.08):
    """Low cover lying on the ground."""
    r = random.Random(seed); m.use('leaf2', ltint); u0, v0, u1, v1 = LEAF2[kind]
    for i in range(n):
        a = r.uniform(0, 6.3); c = dirv(r.uniform(0, 6.3)) * (R * .8 if i else 0); s = R * (r.uniform(.6, 1) if i else 1)
        ax, ay = dirv(a) * s, dirv(a + 1.5708) * s; k = r.uniform(.85, 1.1)
        if dome:
            G = [[(c + ax * x + ay * y + UP * (lift + (dome if x == 0 and y == 0 else 0) - (0 if x == 0 or y == 0 else lift * .6)))[:] for x in (-1, 0, 1)] for y in (-1, 0, 1)]
            UV = [[(u0 + (u1 - u0) * (x + 1) / 2, v0 + (v1 - v0) * (y + 1) / 2) for x in (-1, 0, 1)] for y in (-1, 0, 1)]
            m.grid(G, UV, [[(k, k, k)] * 3] * 3, vn=[[(0, 1, 0)] * 3] * 3)
        else:
            G = [[(c + ax * x + ay * y + UP * lift)[:] for x in (-1, 1)] for y in (-1, 1)]
            m.grid(G, [[(u0, v0), (u1, v0)], [(u0, v1), (u1, v1)]], [[(k, k, k)] * 2] * 2, vn=[[(0, 1, 0)] * 2] * 2)


def hummock(m, seed, R=2.0, H=.5, n=12, rings=4, sq=1.0):
    """A soft mound of moss whose rim sinks into the ground."""
    r = random.Random(seed); m.use('cushion'); o = V((seed * 1.7, 3, 1)); G, C, UV = [], [], []
    sc = MATS['cushion']['scale']
    for i in range(rings + 1):
        t = 1 - i / rings; row, rc, ru = [], [], []
        for j in range(n + 1):
            a = 2 * pi * (j % n) / n; d = V((cos(a), 0, sin(a)))
            e = 1 + .3 * noise.noise(d * 1.2 + o)
            p = d * R * t * e; p.z *= sq
            y = H * (1 - t * t) ** 1.3 * (1 + .35 * noise.noise(p * .8 + o)) - .12 * t ** 3
            row.append((p.x, y, p.z)); k = .8 + .3 * (1 - t) ** .6; rc.append((k, k, k * .95)); ru.append((p.x / sc, -p.z / sc))
        G.append(row); C.append(rc); UV.append(ru)
    m.grid(G, UV, C, wrap=True, sharp=120, flip=True)


# ------------------------------------------------------------------ stones and deadwood
BIG = [('rock_moss_set_01', i) for i in (2, 3, 5, 1, 4, 0)] + [('boulder_01', 0)]
MID = [('rock_moss_set_02', i) for i in range(7)]


def stone(m, i, x, y, z, w, h, d=None, ry=0, sink=.12, tint=None, tris=None, small=False, top=None, mat=None):
    """A scanned stone filling a w x h x d box above y."""
    src, pc = (MID if small else BIG)[i % (len(MID) if small else len(BIG))]
    w0, h0, d0 = dims(src, pc)
    if d is None: d = w * d0 / w0
    H = h / (1 - sink)
    warp = None
    if top is not None:
        def warp(P):
            P = P.copy(); e = P[..., 1] - top; P[..., 1] = np.where(e > 0, top + e * .12, P[..., 1]); return P
    return scan(m, src, x, y, z, ry, fit=(w, H, d), piece=pc, sink=sink, tint=tint, tris=tris, shade=.6, warp=warp, mat=mat)


def deadlog(m, x, y, z, L, R, ry=0, kind=0, tint=None, tris=None):
    """Fallen trunk lying along local Z."""
    if kind == 0: return scan(m, 'dead_tree_trunk', x, y, z, ry + 90, fit=(L, R * 2.3, R * 2.3), sink=.12, tint=tint, tris=tris, shade=.65)
    return scan(m, 'dead_tree_trunk_02', x, y - R * .5, z, ry + 90, fit=(L, R * 3.6, R * 3.6), sink=.1, tint=tint, tris=tris, shade=.65)


def fallen(m, seed, L=5, R=.45, n=14, bark='oakbark', stubs=3):
    """A thick fallen trunk along Z, hollow at one end and splintered at the other."""
    r = random.Random(seed); m.use(bark)
    path = spline([V((0, R * .85, -L / 2)), V((R * .15, R * .9, -L / 6)), V((-R * .12, R * .82, L / 6)), V((R * .1, R * .78, L / 2))], 3)
    rad = [R * (1.08 - .2 * i / (len(path) - 1)) for i in range(len(path))]
    G = bole(m, path, rad, n=n, seed=seed, furrows=n // 2, depth=.08, rough=.1, twist=.05)
    for e, ring, sg, rr in ((path[0], G[0, :n], -1, rad[0]), (path[-1], G[-1, :n], 1, rad[-1])):
        c = np.array(e[:]); ax = np.array([0, 0, sg * 1.])
        inner = c + (ring - c) * .72 + ax * .02; deep = c + (ring - c) * .5 - ax * rr * 1.2
        def band(A, Bq, k0, k1):
            A2, B2 = np.vstack([A, A[:1]]), np.vstack([Bq, Bq[:1]])
            g = np.stack([A2, B2]) if sg > 0 else np.stack([B2, A2])
            cc = np.array([[(k0,) * 3] * (n + 1), [(k1,) * 3] * (n + 1)])
            m.grid(g, None, cc if sg > 0 else cc[::-1], wrap=True, sharp=100)
        band(ring, inner, 1.3, 1.4); band(inner, deep, .7, .15)
        tri = np.stack([np.broadcast_to(deep.mean(0), deep.shape), deep, np.roll(deep, -1, 0)], 1)
        if sg < 0: tri = tri[:, ::-1]
        m.emit(tri, np.broadcast_to(ax, tri.shape), C=np.full(tri.shape, .12))
        if sg > 0:
            for i in range(5):
                o = V(ring[r.randrange(n)] * .85 + c * .15)
                m.rod(o - V((0, 0, .15)), o + V((r.uniform(-.08, .08), r.uniform(-.08, .08), r.uniform(.2, .6) * R * 2)), rr * .16, n=4, r2=0, cap=False)
    for i in range(stubs):
        p = along(path, r.uniform(.2, .8)); a = r.uniform(-1.3, 1.3); d = V((sin(a), cos(a), r.uniform(-.6, .6)))
        limb(m, crook(r, p, d, R + r.uniform(.3, .9), 2, .2, 0), R * .28, R * .1, n=5)


def oldstump(m, x, y, z, w, h, i=0, ry=0, tris=None):
    return scan(m, 'tree_stump_01' if i % 2 == 0 else 'tree_stump_02', x, y, z, ry, fit=(w, h, w), sink=.08, tris=tris, shade=.7)


def twigs(m, r, n=3, spread=.6, s=1.0):
    for i in range(n):
        scan(m, 'dry_branches_medium_01', r.uniform(-spread, spread), -.02, r.uniform(-spread, spread), r.uniform(0, 360), sc=s * r.uniform(.8, 1.3), piece=i, tris=120)


def willow2(m, seed, H=9, R=.7):
    r = random.Random(seed); tips = []; m.use('oakbark', (1.1, 1.05, 1))
    path = spline([(0, -.5, 0), (.2, 1.5, 0), (-.2, 3, .2), (.3, H * .5, 0)], 3)
    bole(m, path, [R * (1.1 - .4 * i / len(path)) for i in range(len(path))], n=16, seed=seed, furrows=6, depth=.1, roots=5, reach=.8, rootH=.8, twist=.15, rough=.12)
    for k in range(6):
        a = k * 1.05; branchwork(m, r, path[-1] - V((0, .5, 0)), (cos(a), 1.1, sin(a)), H * .42, R * .45, 1, tips, 3, .9, .05, .25, 7)
    cr = Crown((0, H * .65, 0), 5, 3.5, .5); m.use('leaf2')
    for t, d, _ in tips:
        out = V((t.x, 0, t.z)).normalized(); f = cr.nrm(t)
        puff(m, t + UP * .3, 1.7, 'beechmass', f, cr.light(t), out + UP * .5, r, (1.25, 1.1, .8))
        for i in range(5):
            p = t + rvec(r, 1.2) + out * .6 + V((0, .9, 0)); L = min(p.y - 1.0, r.uniform(3, 5.5))
            if L < 1: continue
            side = perp(out + rvec(r, .5)); k = cr.light(p)
            m.card(p - V((0, L / 2, 0)) + out * .4, side * 1.4, V((0, L / 2, 0)) - out * .4, 'willow2', center=cr.c - UP, shade=k, shade0=k * .9, n=2, bend=.1)


def cypress2(m, seed, H=9, R=1.0):
    r = random.Random(seed); m.use('oakbark'); m.cyl(0, -.2, 0, .18, 1.5, n=6, bev=0)
    prof = lambda u: R * sin(pi * min(1, u * .85 + .15) ** .8) ** .8 * (1 - u * .5)
    m.use('leaf2', (.85, .95, .9))
    for i in range(14):
        u = i / 14 * .9; y = 1.2 + (H - 1.2) * u; rr = prof(u)
        puff(m, (0, y, 0), rr * 1.0 + .2, 'firmass', lambda q, y=y: (q - V((0, y - .6, 0))).normalized(), .55, dirv(i * 1.3), r, sq=1.4)
    for i in range(80):
        u = (i / 80) ** 1.05 * .93; a = i * 2.4; d = dirv(a); y = .7 + (H - .8) * u; rr = prof(u)
        s = .9 + rr * .9; c = V((0, y - .3, 0))
        spray(m, d * rr * .55 + V((0, y, 0)), (UP + d * .35).normalized(), s, 'bough', 1.57 + r.uniform(-.8, .8), 1.0, 0, 1, lambda q, c=c: (q - c).normalized(), .55, .85 + .3 * u)
