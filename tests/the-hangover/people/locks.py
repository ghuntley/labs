"""Long hair. Strands are combed over the skull from a part, leave it around the ears and nape, and fall
under their own weight over the chest and back. The same paths carry cards and real strands."""
import numpy as np
from lib import *
from human import layout
import strands as S
from groom import V3, along, soften, clump, roots


class Torso:
    """The front and back of the dressed trunk, as depth over a grid across and down the body."""
    NX, NY = 48, 64
    def __init__(s, h, cloth=.022):
        b = h.b; k = s.k = h.k
        BT = h.B.T[layout()['body']]; C = b.v[BT].mean(1)
        s.y0, s.y1 = b.J['chest'][1] - .25 * k, h.chin[1] + .03 * k; s.X = .3 * k; s.cz = h.rc[2]
        BT = BT[(C[:, 1] > s.y0 - .05) & (np.abs(C[:, 0]) < s.X)]
        ti, w = scatter(b.v, BT, 80000, 4); P = interp(b.v, BT, ti, w)
        i = np.clip(((P[:, 1] - s.y0) / (s.y1 - s.y0) * (s.NY - 1)).round().astype(int), 0, s.NY - 1); j = np.clip(((P[:, 0] / s.X * .5 + .5) * (s.NX - 1)).round().astype(int), 0, s.NX - 1)
        s.D = []
        for sg in (1, -1):
            D = np.full((s.NY, s.NX), -1.); np.maximum.at(D, (i, j), (P[:, 2] - s.cz) * sg)
            D = ndimage.maximum_filter(D, (3, 3)); D = np.where(D < -.5, -.2, D)
            s.D.append(ndimage.gaussian_filter(D, 1.2) + cloth * k)
    def depth(s, x, y, sg):
        """How far in front of (sg 1) or behind (sg -1) the axis the surface lies."""
        i = np.clip((y - s.y0) / (s.y1 - s.y0), 0, 1) * (s.NY - 1); j = np.clip(x / s.X * .5 + .5, 0, 1) * (s.NX - 1)
        return ndimage.map_coordinates(s.D[0 if sg > 0 else 1], [np.ravel(i), np.ravel(j)], order=1, mode='nearest').reshape(np.shape(i))


def long(h, col, length=.28, part=.025, wave=.012, wavelen=.11, full=1., front=.5, n=420, mess=.6, lift=1., tuck=0., real=True, count=7000, curl=0., grey=0., low=.004, layer=.2, sweep=0., flare=.08):
    """Shoulder-length or longer hair from a side part. `length` is how far below the chin the ends reach, in head units.
    `front` is the share of the side locks that fall in front of the shoulders. `tuck` sweeps hair back off the face."""
    k = h.k; rng = np.random.default_rng(h.seed + 21); body = Torso(h)
    line = S.hairline(.002, low=low, seed=h.seed, burn=-.01)
    def thick(q, az, e):
        sd = np.abs(np.sin(az)); big = ss(.02, -.04, (q[..., 0] - part) * np.sign(part or 1))
        return (.014 + .012 * lift * ss(-.03, .07, q[..., 1]) * (.8 + .4 * big) + .012 * sd * ss(.07, -.03, q[..., 1]) + .006 * ss(.0, .06, q[..., 2]) * lift * (.6 + .6 * big)
                - .006 * np.exp(-((q[..., 0] - part) / .015) ** 2) * ss(-.03, .03, q[..., 2])) * full
    def flow(q, t):
        x, y, z = q[:, 0], q[:, 1], q[:, 2]; s = np.tanh((x - part) / .008); fr = ss(-.05, .03, z)
        # the heavier side sweeps forward across the corner of the forehead
        sw = sweep * (s * np.sign(part or 1) < 0) * ss(.02, .07, z)
        comb = V3(s * (1. + .5 * sw), -.8 + .2 * sw + 0 * x, .05 + .45 * sw - .6 * tuck + 0 * x)
        back = V3(x * 4, -1 + 0 * x, -.5 + 0 * x)
        return mix(back, comb, fr[:, None])
    g = S.Groom(h, line, thick, flow, lambda q, e: .14, None, h.seed, hang=1., taper=-flare, lump=.25, drop=.2, rise=.015)
    # below the hairline the curtain keeps its body
    def th(q, az, m):
        e = np.maximum(line(q), .05 * ss(.6, 1.1, np.abs(az)) * ss(.06, .02, q[..., 1]))
        return np.maximum(thick(q, az, e) * (.3 + .7 * ss(-.005, .025, e)) * (1 + .25 * fbm3(q * 14, h.seed + 3, 2)), .002)
    g.vol.shape(th, hang=1., taper=-flare, smooth=2.5); g.group(64, mess)
    g.bake(col=col, length=1., soft=.01, shade=.8, taper=0.)
    v = g.vol
    real = real and h.opt.get('real', True)
    G = 800 if real else n
    az, m = roots(v, G, lambda q: g.where(q) * (.6 + .4 * ss(-.05, .05, q[:, 2])), h.seed + 5); G = len(az)
    q0 = v.rel(v.at(az, m, 0)); gi = g.clumps(q0)
    # hair rooted higher lies on top
    depth = np.clip(ss(-.08, .09, q0[:, 1]) * .65 + rng.uniform(0, .4, G) + g.cd[gi], .05, 1.05)
    J = g.cj[gi] * .5 + rng.normal(0, .03, (G, 3))
    leave = -.07; edge = 1. + .35 * tuck
    def steer(q, t):
        d = flow(q, t) + J
        # keep clear of the face
        a = np.arctan2(q[:, 0], q[:, 2]); s = np.where(q[:, 0] > part * ss(.0, .08, q[:, 1]), 1., -1.)
        face = ss(edge + .3, edge - .1, np.abs(a)) * ss(.07, .025, q[:, 1])
        return d + V3(s * np.cos(a) * 3.5, .3 * face, -s * np.sin(a) * 3.5) * face[:, None]
    P1 = v.trace(az, m, np.full(G, .3 * k), steer, depth * .3, depth, seg=30, rise=.25, stop=lambda q: q[:, 1] < leave, stiff=.5)
    P1 = S.even(P1, 14)
    E = P1[:, -1]; a0 = np.abs(np.arctan2(E[:, 0], E[:, 2] - v.c[2])); sgx = np.sign(E[:, 0] + 1e-6)
    nc = len(g.C); cnt = np.maximum(np.bincount(gi, minlength=nc), 1)
    ea = np.bincount(gi, a0, nc) / cnt
    u = np.clip((a0 - edge) / (np.pi - edge), 0, 1); eu = np.clip((ea - edge) / (np.pi - edge), 0, 1)
    # the foremost share of locks on each side comes forward
    rank = np.argsort(np.argsort(eu + rng.normal(0, .04, nc))) / nc
    fwd = (rank < front * .6)[gi]; lim = max(np.quantile(eu, min(front * .6, .99)), .05) if front else 0.
    shy = h.b.J['upperArmL'][1]
    # where across the body each lock comes to rest
    spread = .17 * k
    xf = sgx * (.075 + .09 * np.clip(u / max(lim, .1), 0, 1) + .006 * g.ce[gi]) * k
    xb = sgx * spread * np.clip(1 - (u - lim) / (1 - lim), 0, 1) ** .8 * (1 + .04 * g.ce[gi])
    x1 = np.where(fwd, xf, xb)
    end = h.chin[1] - length * k * (1 - layer * (1 - u)) * (1 + .05 * g.cl[gi] + rng.normal(0, .02, G))
    M = 28; t = np.linspace(0, 1, M)[None]
    Y = E[:, 1:2] + (end - E[:, 1])[:, None] * t
    go = ss(E[:, 1:2], shy - .06 * k, Y)
    X = E[:, :1] + (x1 - E[:, 0])[:, None] * go
    X = X * (1 - .08 * ss(.6, 1, t))
    off = (.004 + .036 * full * depth)[:, None] * k
    Z = np.zeros_like(Y); dy = np.abs(np.diff(Y, axis=1))
    for sg, sel in ((1, fwd), (-1, ~fwd)):
        if not sel.any(): continue
        z0 = (E[sel, 2] - body.cz) * sg
        need = body.depth(X[sel], Y[sel], sg) + off[sel]
        # beside the neck nothing pushes
        need = np.where(Y[sel] > shy + .12 * k, -1, need)
        D = np.zeros_like(need); D[:, 0] = z0; d_ = dy[sel]
        for i in range(1, M): D[:, i] = np.maximum(need[:, i], D[:, i - 1] - d_[:, i - 1] * (.25 if sg > 0 else .2))
        # lean out ahead of the shoulder
        for i in range(M - 2, 0, -1): D[:, i] = np.maximum(D[:, i], D[:, i + 1] - d_[:, i] * 1.3)
        D = np.maximum(ndimage.gaussian_filter1d(D, 1.5, axis=1, mode='nearest'), need)
        D = mix(z0[:, None], D, ss(0, .12, t)); Z[sel] = body.cz + D * sg
    P2 = np.stack([X, Y, Z], -1)
    P = np.concatenate([P1, P2[:, 1:]], 1); P = S.even(soften(P, 6), 36)
    P = clump(P, gi * 2 + fwd, .4)
    L = along(P); t = np.linspace(0, 1, P.shape[1])[None]
    ctr = np.array([0, 0, v.c[2]])
    # outward: from the head's axis above, from the trunk's middle below
    low_ = ss(h.chin[1], shy, P[..., 1])[..., None]
    rad = norm(mix((P - ctr) * [1, 0, 1], np.stack([P[..., 0] * .5, 0 * P[..., 0], np.where(fwd, .1, -.1)[:, None] + 0 * P[..., 0]], -1), low_))
    d = norm(np.gradient(P, axis=1)); Sd = norm(np.cross(d, rad))
    # neighbouring locks wave roughly together
    ph = (h.top - P[..., 1]) / (wavelen * k) * 6.283 + (a0[:, None] * 2 + np.sin(g.cp[gi])[:, None] * .9) + rng.normal(0, .25, (G, 1))
    amp = (wave * k * g.ca[gi])[:, None] * ss(.08 * k, .2 * k, L)
    P = P + Sd * (np.sin(ph) * amp)[..., None] + rad * ((np.cos(ph) * .5 + .4) * amp * .7)[..., None]
    if curl: P = P - rad * (curl * k * ss(.75, 1, t) ** 2)[..., None]
    P = soften(P, 1)
    a2, m2, _ = v.coord(P)
    Nn = norm(mix(norm(rad + [0, .3, 0]), v.normal(a2, m2), ss(-.1, .0, v.rel(P)[..., 1])[..., None]))
    tone = np.clip(g.ct[gi] * .7 + rng.random(G) * .3, 0, 1)
    dep = np.clip(depth, 0, 1)
    C = S.Cards(h.seed); order = np.argsort(dep); sel = order[np.linspace(0, G - 1, min(n, G)).astype(int)]
    seg = 13 if length > .18 else 10; Pc = S.even(P[sel], seg); Nc = norm(S.even(Nn[sel], seg)); tt = np.linspace(0, 1, seg)
    for i, j in enumerate(sel):
        dp = dep[j]
        cs = ['dense', 'dense2'] if dp < .55 else ['lock', 'lock3', 'wave', 'dense2', 'dense'] if dp < .85 else ['lock2', 'wave2' if wave > .008 else 'lock', 'lock', 'lock3']
        wd = (.064 - .026 * dp) * k * rng.uniform(.85, 1.2)
        C.add(Pc[i], Nc[i], wd, cs[rng.integers(len(cs))], (.4 + .6 * dp) * (.75 + .25 * ss(0, .3, tt)), 1., .6, (.4, .2), rng.normal(0, .25), .6,
              mid=i % 2 == 0, far=i % 5 == 0 and dp < .8, arch=.15 if i % 4 == 0 and dp > .4 else 0, tone=float(tone[j]), under=dp < .7 and i % 2 == 0)
    g.C_ = C
    p = C.part('hair'); p.W = weights(h, p.v); h.haircol = hexc(col).astype(np.float32); h.cards.append(p); h.groom = g
    if real:
        import fibres
        Pf = S.even(P, 18); Nf = norm(S.even(Nn, 18))
        fibres.add(h, 'hair', Pf, Nf, .5 + .5 * dep, tone, np.clip(fibres.spacing(Pf) * 1.8, .004, .016), None, n=count, width=.0013 * k, clump=.35, frizz=.0012 * k, vary=.12, sway=.8, flat=.6, grey=grey, taper=.4,
                   hang=2, hy0=h.chin[1] + .01 * k, hy1=shy - .02 * k)
    return p


def weights(h, V):
    """Long hair rides the head down to the jaw and the chest below the shoulders."""
    k = h.k; low = ss(h.chin[1] + .01 * k, h.b.J['upperArmL'][1] - .02 * k, V[:, 1])
    W = rigid(len(V), 'head') * (1 - low)[:, None]; W[:, BI['upperChest']] += low; return W


def tied(h, col, bun=(0, .03, -.13), r=.04, n=420, full=1., loose=0, real=True, count=7000, part=None, grey=0., sleek=1.):
    """Hair drawn back from the face into a knot at `bun` (relative to the volume's centre)."""
    k = h.k; rng = np.random.default_rng(h.seed + 31)
    line = S.hairline(0., low=.004, seed=h.seed, burn=-.012)
    knot = np.array(bun); bare = not r; r = r or .03
    def thick(q, az, e): return .007 * full + 0 * q[..., 1]
    def flow(q, t):
        d = knot - q; return norm(d) + V3(0 * q[:, 0], .5 * ss(-.05, .05, q[:, 2]), 0 * q[:, 0])
    g = S.Groom(h, line, thick, flow, lambda q, e: .2, None, h.seed, lump=.05, drop=.16, rise=.015).group(80, .2)
    g.bake(col=col, length=.8, soft=.008, shade=.85, taper=.3)
    v = g.vol; G = 700; az, m = roots(v, G, g.where, h.seed + 7); G = len(az); q0 = v.rel(v.at(az, m, 0)); gi = g.clumps(q0)
    depth = rng.uniform(.3, 1, G); J = rng.normal(0, .05, (G, 3)) + g.cj[gi]
    K = v.c + knot * k
    P = v.trace(az, m, np.full(G, .3 * k), lambda q, t: flow(q, t) + J, depth * .3, depth, seg=30, rise=.2, stop=lambda q: np.linalg.norm(q - knot, axis=1) < r * .7, stiff=.5)
    P = S.even(soften(P, 2), 14)
    a2, m2, _ = v.coord(P); N = v.normal(a2, m2)
    # the knot: loops wound about an axis
    ax = norm(knot * [1, .6, 1]); u = norm(np.cross(ax, [1, 0, 0])); w = np.cross(ax, u); c = K + ax * r * .55 * k
    B = 160; t = np.linspace(0, 1, 14)[None]; ph = rng.uniform(0, 6.28, (B, 1)); turns = rng.uniform(.6, 1.2, (B, 1))
    lat = rng.uniform(-.9, .9, (B, 1)) + .5 * np.sin(t * 3 + ph); rr = r * k * rng.uniform(.75, 1.05, (B, 1))
    an = ph + t * turns * 6.283; cl = np.cos(lat)
    D = (np.cos(an)[..., None] * u + np.sin(an)[..., None] * w) * cl[..., None] + np.sin(lat)[..., None] * ax
    Q = c + D * rr[..., None] * np.array([1.1, 1., 1.])
    if bare: Q, D, rr, B = Q[:0], D[:0], rr[:0], 0
    allP = np.concatenate([P, Q]); allN = np.concatenate([N, D]); dep = np.r_[depth, np.clip((rr[:, 0] / (r * k) - .7) / .35, .3, 1)]
    tone = np.r_[g.ct[gi], rng.random(B)]
    C = S.Cards(h.seed); order = np.argsort(dep); pick = order[np.linspace(0, len(dep) - 1, min(n, len(dep))).astype(int)]
    Pc = S.even(allP[pick], 10); Nc = norm(S.even(allN[pick], 10)); tt = np.linspace(0, 1, 10)
    for i, j in enumerate(pick):
        isk = j >= G; cs = ['lock', 'lock3', 'dense2'] if not isk else ['lock', 'dense2', 'sweep']
        C.add(Pc[i], Nc[i], (.022 if isk else .03) * k, cs[rng.integers(3)], .4 + .6 * dep[j] * (.8 + .2 * tt), 1., 0, (.4, .2), rng.normal(0, .15), .7, mid=i % 2 == 0, far=i % 5 == 0, tone=float(tone[j]), under=dep[j] < .6 and i % 2 == 0)
    if not bare:   # a core inside the knot
        gv, gt, guv = blob(c, (r * .85 * k, r * .8 * k, r * .8 * k), 14, 10)
        import hair as HR
        from mesh import Part
        gr, hh = HR.locks(128, h.seed, .6)
        core = Part('bun', gv, gt, guv, rigid(len(gv), 'head'), None, np.clip(hexc(col) * (.5 + .8 * gr)[..., None], 0, 1), 'hair', bump(hh, 2.), .6, px=128); h.add(core)
    g.C_ = C; p = C.part('hair'); h.haircol = hexc(col).astype(np.float32); h.cards.append(p); h.groom = g; h.knot = c
    if real and h.opt.get('real', True):
        import fibres
        fibres.add(h, 'hair', allP, allN, .4 + .6 * dep, tone, np.full(len(dep), .006 * k), n=count, width=.0007 * k, clump=.4, frizz=.0004 * k / sleek, vary=.05, sway=0, flat=.4, grey=grey)
    return p
