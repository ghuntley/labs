"""A thick terry bathrobe: straight-hanging body, wide sleeves, rolled shawl collar, cuffs, pockets and a tied belt."""
import numpy as np
from lib import *
from human import *
from mesh import *


def _pack(grids, gap=.02):
    """Lays several (rows, cols, 3) grids into one mesh with shared, evenly scaled UVs. Each entry: (G, closed, centre)."""
    ext = []
    for G, closed, _ in grids:
        H = np.concatenate([G, G[:, :1]], 1) if closed else G
        ext.append((np.linalg.norm(np.diff(H, axis=1), axis=2).sum(1).max(), np.linalg.norm(np.diff(H, axis=0), axis=2).sum(0).max()))
    area_ = sum((w + gap) * (h + gap) for w, h in ext); side = max(max(max(e) for e in ext) + gap, np.sqrt(area_) * 1.25)
    while True:
        x = y = gap; rowh = 0; at = []
        for w, h in ext:
            if x + w + gap > side: x = gap; y += rowh + gap; rowh = 0
            at.append((x, y)); x += w + gap; rowh = max(rowh, h)
        if y + rowh + gap <= side: break
        side *= 1.1
    out = []
    for (G, closed, c), (w, h), (x, y) in zip(grids, ext, at):
        v, t, uv = grid(G, closed)
        if callable(c): t = c(v, t)
        elif c is not None: t = outward(v, t, np.asarray(c))
        out.append((v, t, (uv * [w, h] + [x, y]) / side))
    return merge(out)


def _away(axis):
    """Orients faces away from a per-vertex centre line."""
    def f(v, t):
        fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); c = axis(v)[t].mean(1)
        return t[:, ::-1] if (fn * (v[t].mean(1) - c)).sum() < 0 else t
    return f


def _roll(P, N, width, thick, n=8, lean=0.):
    """A padded band lying on a surface along P with normals N. Returns a grid."""
    d = norm(np.gradient(P, axis=0)); s = norm(np.cross(d, N)); N = norm(np.cross(s, d))
    a = np.linspace(0, 2 * np.pi, n, endpoint=False)
    cx, cy = np.cos(a), np.sin(a); cx = np.sign(cx) * np.abs(cx) ** .8; cy = np.where(cy < 0, cy * .3, cy)
    width = np.broadcast_to(width, (len(P),)); thick = np.broadcast_to(thick, (len(P),))
    return P[:, None] + s[:, None] * (cx[None, :, None] * width[:, None, None]) + N[:, None] * ((cy[None, :] + lean * cx[None, :])[..., None] * thick[:, None, None])


def bathrobe(o, col='#e8e6e0', belt=None, trim=None, under='#c8ccd0', legs='#3a4258', below=.04, rumple=.5, stains=0):
    """below: how far under the knee the hem falls."""
    b = o.b; J = b.J; u = o.u; hy = J['hips'][1]; nk = J['neck']; sh = J['upperArmL']; el = J['foreArmL']; wr = J['handL']; kn = J['shinL'][1]
    C = hexc(col); belt = hexc(belt) if belt else C * .93; trim = hexc(trim) if trim else C * .97
    waist = hy + .1 * u; hem = kn - below * u; vee = waist + .17 * u; cz = o.cz
    cuff = wr[0] - .07 * u; thick = .026
    hd = getattr(o, 'head', None)
    if hd is not None: ncz, ntop, nr = hd.rc[2], hd.rc[1], .062 * u
    else: ncz, ntop, nr = nk[2] + .01 * u, nk[1] - .02 * u, .062 * u
    rng = np.random.default_rng(o.seed)

    # what shows at the neck and under the hem
    inner = o.shell('under', o.region(bottom=(vee - hy) / u - .06, neck=-.035), None, off=.005, loose=4, kind='knit', px=200, hem=False)
    inner.dye(under, contrast=.5, kind='knit'); inner.budget = 500
    inner.p.keep((inner.p.v[inner.p.t].mean(1)[:, 2] > cz - .02) & (np.abs(inner.p.v[inner.p.t].mean(1)[:, 0]) < .12 * u))
    lg = o.shell('legs', lambda P, W: (P[:, 1] < hy) & (P[:, 1] > hem + .07 * u) & (wsum(W, ARMS + HANDS) < .2), None, off=.004, loose=3, kind='cloth', px=160, hem=False, hide=False)
    lg.dye(legs, contrast=.5); lg.budget = 400

    # ---- upper body
    half = lambda y: np.clip((y - vee) / (ntop - .06 * u - vee), 0, 1.1) * .062 * u   # half width of the opening
    base = o.region(bottom=.04, sleeve=(cuff - sh[0]) / (wr[0] - sh[0]), neck=.0)
    reg = lambda P, W: base(P, W) & (P[:, 1] < ntop + .01 * u) & ~((P[:, 2] > ncz) & (P[:, 1] > vee + .01 * u) & (np.abs(P[:, 0]) < half(P[:, 1]) + .005 * u))

    def shape(w, o):
        w = w.copy(); ax = np.abs(w[:, 0]); arm = ss(sh[0] - .02 * u, sh[0] + .08 * u, ax) * (w[:, 1] > sh[1] - .2 * u)
        # sleeves: round tubes that widen toward the cuff
        t = np.clip((ax - sh[0]) / (cuff - sh[0]), 0, 1); dy, dz = w[:, 1] - sh[1], w[:, 2] - sh[2]; r = np.hypot(dy, dz) + 1e-6
        want = mix(.074, .064, t) * u + (.006 * np.sin(t * 17 + np.arctan2(dy, dz) * 2 + (w[:, 0] > 0)) + .004 * np.sin(t * 29 - np.arctan2(dy, dz))) * u * (.4 + rumple)
        k = mix(1, np.maximum(want, r) / r, arm); w[:, 1] = sh[1] + dy * k - .012 * u * t * arm; w[:, 2] = sh[2] + dz * k
        # a squarer trunk, gathered at the belt
        g = np.exp(-((w[:, 1] - waist) / (.07 * u)) ** 2) * (1 - arm)
        w[:, 0] *= 1 - .07 * g; w[:, 2] = cz + (w[:, 2] - cz) * (1 - .08 * g)
        return w
    top = o.shell('robe', reg, None, off=thick, loose=16, drape=.8, kind='knit', flare=shape, px=800, hem=False)
    top.dye(C, contrast=.5, kind='knit', rough=.95); top.budget = 2600

    # ---- lower body, hanging straight from the hips
    ti = o.B.groups['helper-tights']; body = b.v[ti][wsum(b.W[ti], ARMS + HANDS) < .3]
    tv = top.p.v[wsum(top.p.W, ARMS + HANDS) < .4]
    nb, rows = 56, 16; a = np.linspace(-np.pi, np.pi, nb, endpoint=False); D = np.stack([np.sin(a), 0 * a, np.cos(a)], 1)
    ys = np.linspace(waist + .01 * u, hem, rows)
    def ring(P, y, band=.03):
        m = np.abs(P[:, 1] - y) < band * u; q = P[m]; r = np.zeros(nb)
        if len(q):
            k = np.round((np.arctan2(q[:, 0], q[:, 2] - cz) + np.pi) / (2 * np.pi) * nb).astype(int) % nb; np.maximum.at(r, k, np.hypot(q[:, 0], q[:, 2] - cz))
        ok = r > 0
        return np.interp(np.arange(nb), np.where(ok)[0], r[ok], period=nb) if ok.sum() > 3 else np.full(nb, .15 * u)
    sm = lambda r, s=2.5: ndimage.gaussian_filter1d(ndimage.maximum_filter1d(r, 7, axis=-1, mode='wrap'), s, axis=-1, mode='wrap')
    prof = sm(np.array([ring(body, y) for y in ys])) + (thick + .012) * u
    r0 = sm(ring(tv, waist + .02 * u, .025), 2) - .004 * u
    env = np.maximum.accumulate(prof, 0)
    # below the seat the cloth falls as a soft rounded box
    tt = np.linspace(0, 1, rows)[:, None]
    R = mix(r0[None], np.maximum(env, r0[None]), ss(0, .3, tt)) + .018 * u * tt
    R = ndimage.gaussian_filter1d(R, 1.2, axis=0, mode='nearest'); R[0] = r0
    ph = rng.uniform(0, 6, 3)
    fold = (np.sin(a * 9 + ph[0]) * .5 + np.sin(a * 14 + ph[1]) * .3 + np.sin(a * 4 + ph[2]) * .4)[None] * .011 * u * (.35 + .65 * tt)
    # the wrapped front lies over the other side
    edge = -.38
    lap = (.008 * u * ss(edge - .06, edge + .02, a) * ss(1.2, .2, a))[None] * np.ones_like(tt)
    RR = R + fold + lap
    G = np.stack([D[None, :, 0] * RR, np.broadcast_to(ys[:, None], RR.shape) + fold * .4, cz + D[None, :, 2] * RR], -1)
    # a rolled hem and a lining
    lip = lambda k, dy: np.stack([D[:, 0] * (RR[-1] - k * u), G[-1, :, 1] + dy * u, cz + D[:, 2] * (RR[-1] - k * u)], 1)
    G2 = np.concatenate([G, lip(.004, -.008)[None], lip(.012, -.006)[None], lip(.016, .01)[None], lip(.02, .16)[None]])
    v, t, uv = grid(G2, True)
    fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); mid = v[t].mean(1) - [0, 0, cz]; mid[:, 1] = 0
    if (fn[:200] * mid[:200]).sum() < 0: t = t[:, ::-1]
    uv = uv * [.96, .6] + .02

    def hang(v):
        """Both legs share the cloth across the middle, so that a wide stance stretches it instead of splitting it."""
        W = np.zeros((len(v), NB), np.float32); down = ss(hy + .03 * u, hy - .3 * u, v[:, 1]); fr = ss(-.12 * u, .1 * u, v[:, 2] - cz)
        leg = down * mix(.6, .85, fr); left = ss(-.16 * u, .16 * u, v[:, 0]); low = ss(kn + .1 * u, kn - .15 * u, v[:, 1]) * .4
        W[:, 0] = 1 - leg; W[:, BI['thighL']] = leg * left * (1 - low); W[:, BI['thighR']] = leg * (1 - left) * (1 - low)
        W[:, BI['shinL']] = leg * left * low; W[:, BI['shinR']] = leg * (1 - left) * low
        return W
    skirt = o.sheet('skirt', v, t, hang(v), None, 'knit', 700, uv=uv); skirt.dye(C, contrast=.5, kind='knit', rough=.95)
    skirt.p.aux = np.clip((waist - v[:, 1]) / (waist - hem), 0, 1) * .25
    top.p.keep(top.p.v[top.p.t].mean(1)[:, 1] > waist - .03 * u)

    # ---- trimmings, laid on the robe
    tp = top.p; keep = (wsum(tp.W, ARMS + HANDS)[tp.t] < .5).all(1); bvh = BVH(tp.v, tp.t[keep])
    def onto(P, c):
        d = norm(P - c); dist, h, _ = bvh.cast(c + d * .6, -d, .6); r = np.where(h >= 0, .6 - dist, np.nan)
        ok = ~np.isnan(r); r = np.interp(np.arange(len(r)), np.where(ok)[0], r[ok]) if ok.any() else np.linalg.norm(P - c, axis=1)
        return c + d * ndimage.gaussian_filter1d(ndimage.maximum_filter1d(r, 3), 1.5)[:, None]

    # shawl collar: from the waist up one side of the opening, round the neck and down the other
    def side(sg):
        n1, n2 = 16, 10
        s1 = np.linspace(0, 1, n1); fy = mix(waist + .015 * u, ntop - .07 * u, s1)
        w1 = np.interp(s1, [0, .35, .7, 1], [.014, .028, .042, .044]) * u
        fx = np.where(fy < vee, mix(-.06 * u, 0, np.clip((fy - waist) / (vee - waist), 0, 1)), half(fy)) + w1 * .8
        F = np.stack([sg * fx, fy, np.full(n1, 1.)], 1); cf = np.stack([sg * fx, fy, np.full(n1, cz)], 1)
        pf = onto(F, cf); nf = np.tile([0, 0, 1.], (n1, 1))
        # round the neck, resting on the shoulders
        a0 = np.arctan2(pf[-1, 0] * sg, pf[-1, 2] - ncz); ang = np.linspace(a0, np.pi, n2 + 1)[1:]
        rad = mix(np.hypot(pf[-1, 0], pf[-1, 2] - ncz), nr + .045 * u, ss(0, .6, np.linspace(0, 1, n2 + 1)[1:]))
        x, z = sg * np.sin(ang) * rad, ncz + np.cos(ang) * rad
        dist, h, _ = bvh.cast(np.stack([x, np.full(n2, 2.), z], 1), np.array([0, -1., 0]), 2)
        y = np.where(h >= 0, 2 - dist, ntop - .03 * u); y = np.minimum(ndimage.gaussian_filter1d(y, 1, mode='nearest'), ntop + .01 * u)
        pb = np.stack([x, np.maximum(y, pf[-1, 1]), z], 1)
        k = ss(0, .7, np.linspace(0, 1, n2 + 1)[1:])[:, None]
        nb_ = norm(mix(np.array([0, 0, 1.]), norm(np.stack([sg * np.sin(ang) * .8, np.full(n2, .9), np.cos(ang) * .8], 1)), k))
        return np.concatenate([pf, pb]), np.concatenate([nf, nb_]), np.concatenate([w1, np.full(n2, .036 * u) + .008 * u * (1 - k[:, 0])])
    (pl, nl, wl), (pr, nr2, wr2) = side(1), side(-1)
    m = len(pl); cut = 6   # the under side stops where the other crosses it
    P = np.concatenate([pl, pr[-2:cut:-1], pr[cut:cut + 1]]); N = np.concatenate([nl, nr2[-2:cut:-1], nr2[cut:cut + 1]]); wid = np.concatenate([wl, wr2[-2:cut:-1], wr2[cut:cut + 1]])
    idx = np.r_[0:len(P):2, len(P) - 1]; idx = np.unique(idx); M = 48; f = np.linspace(0, len(P) - 1, M)
    P = spline(P[idx], M); N = norm(spline(N[idx], M)); wid = np.interp(f, np.arange(len(wid)), wid)
    s = np.where(f < m, f / (m - 1), 1 - (f - m + 1) / (m - 1)); lead = f < m
    th = np.interp(s, [0, .3, .6, 1], [.008, .016, .022, .026]) * u
    P = P + N * (.003 * u + .01 * u * lead * ss(.5, .25, s))[:, None]
    e = np.minimum(np.arange(M), np.arange(M)[::-1]); th = th * np.minimum(1, e / 3 + .3); wid = wid * np.minimum(1, e / 3 + .5)
    collar = _roll(P, N, wid, th, 10)
    ctree = cKDTree(P)
    grids = [(collar, True, _away(lambda v: P[ctree.query(v)[1]] - N[ctree.query(v)[1]] * .01))]

    # turned-back cuffs
    ca = np.linspace(0, 2 * np.pi, 20, endpoint=False)
    for sg in (1, -1):
        prof_c = [(-.07, .058), (-.066, .07), (-.055, .074), (-.012, .073), (.002, .069), (.006, .06), (-.01, .053), (-.08, .045)]
        grids.append((np.array([np.stack([np.full(20, sg * (cuff + dx * u)), sh[1] - .012 * u + np.cos(ca) * r * u, sh[2] + np.sin(ca) * r * u], 1) for dx, r in prof_c]), True,
                      _away(lambda v, sg=sg: np.stack([np.full(len(v), sg * (cuff - .04 * u)), np.full(len(v), sh[1] - .012 * u), np.full(len(v), sh[2])], 1))))
    # patch pockets
    def surf(y, aa, k=0.):
        y, aa = np.broadcast_arrays(y, aa); f = np.clip((ys[0] - y) / (ys[0] - ys[-1]) * (rows - 1), 0, rows - 1.001); i = f.astype(int); w = f - i
        g = ((aa + np.pi) / (2 * np.pi) * nb) % nb; j = g.astype(int) % nb; e = g - np.floor(g); j2 = (j + 1) % nb
        r = mix(mix(RR[i, j], RR[i, j2], e), mix(RR[i + 1, j], RR[i + 1, j2], e), w) + k
        return np.stack([np.sin(aa) * r, y, cz + np.cos(aa) * r], -1)
    for sg in (1, -1):
        py, pa = np.meshgrid(np.linspace(0, 1, 7), np.linspace(-1, 1, 7), indexing='ij')
        wdt = .36 * (1 - .25 * ss(.7, 1, py)); k = (.012 * (1 - np.abs(pa) ** 4) * (1 - ss(.8, 1, py) * .8) + .002) * u
        grids.append((surf(waist - (.1 + .17 * py) * u, sg * .72 + pa * wdt, k), False, [0, waist - .2 * u, cz]))
    v, t, uv = _pack(grids)
    W = np.zeros((len(v), NB), np.float32)
    low = v[:, 1] < waist - .02 * u; W[low] = hang(v[low])
    _, j = cKDTree(tp.v).query(v, k=6); Wt = tp.W[j].mean(1); W[~low] = Wt[~low]
    trims = o.sheet('trims', v, t, W.astype(np.float32), None, 'knit', 500, uv=uv); trims.dye(trim, contrast=.5, kind='knit', rough=.95)
    trims.p.aux = np.where(low, np.clip((waist - v[:, 1]) / (waist - hem), 0, 1) * .25, 0)

    # ---- belt, knot and tails
    ba = np.linspace(0, 2 * np.pi, 48, endpoint=False); br = np.interp(ba, a, np.maximum(r0, RR[1]), period=2 * np.pi)
    br = ndimage.gaussian_filter1d(ndimage.maximum_filter1d(br, 5, mode='wrap'), 2, mode='wrap')
    sec = [(-.026, -.01), (-.027, .006), (-.018, .014), (.018, .014), (.027, .006), (.026, -.01)]
    bg = np.array([np.stack([np.sin(ba) * (br + k * u), np.full(48, waist + dy * u - .012 * u * np.maximum(np.cos(ba), 0)), cz + np.cos(ba) * (br + k * u)], 1) for dy, k in sec])
    kx = -.3; kp = surf(np.array([waist - .03 * u]), np.array([kx]), .03 * u)[0]; kp[1] = waist - .012 * u
    parts = [(bg, True, [0, waist, cz])]
    for da, L, sw in ((-.16, .3, .02), (.12, .25, -.01)):
        f = np.linspace(0, 1, 10); aa = kx + da * f + sw * np.sin(f * 5); yy = kp[1] - f * L * u
        Q = surf(np.minimum(yy, ys[0]), aa, .022 * u); Q[:, 1] = yy; Nq = norm(np.stack([np.sin(aa), 0 * aa, np.cos(aa)], 1))
        tq = cKDTree(Q); parts.append((_roll(Q, Nq, .022 * u, .008 * u, 8), True, _away(lambda v, Q=Q, tq=tq, Nq=Nq: Q[tq.query(v)[1]] - Nq[tq.query(v)[1]] * .01)))
    th_, ph_ = np.meshgrid(np.linspace(.05, np.pi - .05, 7), np.linspace(0, 2 * np.pi, 10, endpoint=False), indexing='ij')
    parts.append((kp + np.stack([np.sin(th_) * np.sin(ph_) * .035, np.cos(th_) * .03, np.sin(th_) * np.cos(ph_) * .022], -1) * u, True, kp))
    v, t, uv = _pack(parts)
    W = hang(v); W[v[:, 1] > waist - .04 * u] = o.near_w(v[v[:, 1] > waist - .04 * u], ['hips', 'spine'])
    sash = o.sheet('sash', v, t, W.astype(np.float32), None, 'knit', 300, uv=uv); sash.dye(belt, contrast=.5, kind='knit', rough=.95)

    # ---- cloth
    for c, sc in ((top, 7), (skirt, 7), (trims, 5), (sash, 4)):
        c.weave('terry_cloth', sc, 1.1, .45)
        n = noise(c.S, 1.2, o.seed + sc); c.h += n * .25; c.p.col = np.clip(c.p.col * (1 + n[..., None] * .025), 0, 1)
    sa = np.arctan2(skirt.x, skirt.z - cz)
    skirt.seam(np.abs(sa - edge + .03) < .025, 1.2)
    skirt.p.col *= (1 - .12 * np.exp(-((sa - edge + .1) / .08) ** 2))[..., None]
    skirt.seam(np.abs(skirt.y - (hem + .035 * u)) < .002, .5)
    # gathers above and below the belt
    for c in (top, skirt):
        g = np.exp(-((c.y - waist) / (.09 * u)) ** 2) * c.torso; c.h += np.sin(c.around * 160 + noise(c.S, 20, 3) * 2) * g * .8
        c.p.col *= (1 - .1 * np.exp(-((c.y - waist) / (.05 * u)) ** 2) * c.torso)[..., None]
        c.creases(.6, o.seed, rumple); c.worn(.4, o.seed, None, stains if c is skirt else 0)
    trims.creases(.3, o.seed, rumple * .5)
    o.expose('legs')
    return top, skirt


def slippers(o, col='#e6e4de'):
    """Soft hotel slippers grown over the feet."""
    b = o.b; u = o.u; an = b.J['footL']
    c = o.shell('slippers', lambda P, W: (P[:, 1] < an[1] + .0 * u + .03 * u * ss(an[2], an[2] + .08 * u, P[:, 2]) - .01 * u) & (wsum(W, FEET + LEGS) > .5), None, off=.012, loose=10, kind='knit', px=200)
    c.dye(col, contrast=.5, kind='knit', rough=.95); c.p.v[:, 1] = np.maximum(c.p.v[:, 1], .002)
    c.paint(ss(.022 * u, .016 * u, c.y), hexc(col) * .7, 1); c.weave('terry_cloth', 4, 1., .4); c.budget = 700
    o.expose('feet'); return c
