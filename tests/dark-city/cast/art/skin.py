"""Bare skin, gloves and stockings cut from the body itself, and shoes."""
import glob
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
from cut import *
from bake import folds
from mh import DATA, SYS, split, proxy
from body import NB
from raster import sample

_skin = {}
def stock(fr):
    n = {'m': 'young_caucasian_male', 'f': 'young_caucasian_female', 'k': 'young_caucasian_female'}[fr]
    if n not in _skin: _skin[n] = load(glob.glob(f'{SYS}/skins/{n}/*.png')[0], 2048)
    return _skin[n]


def regions(f):
    """Per-vertex coordinates on the body: along the arm, along the leg."""
    if hasattr(f, '_reg'): return f._reg
    v = f.F.v[:NB].copy(); v[:, 0] = np.abs(v[:, 0]); W = f.B.W[:NB]
    arm = wsum(W, ARMS + HANDS); legw = wsum(W, LEGS + FEET); hand = wsum(W, HANDS)
    s, _, _ = f.armL.coords(v); l, _, _ = f.legL.coords(v)
    ang = np.arctan2(v[:, 0], v[:, 2] - f.cz)
    f._reg = dict(arm=arm, leg=legw, hand=hand, s=s, l=l, v=v, x=v[:, 0], y=v[:, 1], z=v[:, 2], ang=ang, sx=f.F.v[:NB, 0], fr=np.cos(ang))
    return f._reg


def mesh_piece(g, V, N, T, UV, W, zone, mat, paint=None, size=None, **kw):
    lo, hi = UV.min(0), UV.max(0); uv = (UV - lo) / np.maximum(hi - lo, 1e-6)
    # metres per uv unit
    e = np.linalg.norm(V[T[:, 0]] - V[T[:, 1]], axis=1).sum() / max(np.linalg.norm(uv[T[:, 0]] - uv[T[:, 1]], axis=1).sum(), 1e-6)
    asp = (hi - lo) / (hi - lo).max()
    p = Piece(V, N, T, uv, W, zone, mat, None, 1., paint, tuple(np.maximum(asp * e * asp.max() * .8, .02)), **kw)
    p.extra['uv0'] = UV
    return g.add(p)


def skin_paint(fr, k=1.):
    tex = stock(fr); nails = load(f'{DATA}/textures/mpfb_fingernails.jpg', 1024, 'L')
    hide = sum(load(f'{DATA}/textures/mpfb_{n}.jpg', 512, 'L') for n in ('aureolae', 'genitals', 'crotch'))
    hide = np.clip(ndimage.gaussian_filter(ndimage.maximum_filter(hide, 15), 5) * 2, 0, 1)
    def paint(c):
        col = sample(tex, c.uv0); L = lum(col); m = np.median(L[c.cov]) if c.cov.any() else L.mean()
        k_ = k * (1 - sample(hide, c.uv0))
        c.shade *= np.clip(1 + (L / m - 1) * .6 * k_, .7, 1.2)
        red = (col[..., 0] - col[..., 1]) / (L + .05); rm = np.median(red[c.cov]) if c.cov.any() else 0
        c.z1 = np.clip((red - rm) * 3, 0, .6) * k_
        nl = sample(nails, c.uv0); c.shade *= 1 + .15 * nl; c.hgt += nl * .3
        c.hgt += (L - ndimage.gaussian_filter(L, 3)) * 4 * k_
    return paint


def modest(f):
    """The body with intimate detail smoothed away."""
    if hasattr(f, '_modest'): return f._modest
    B = f.B; m = np.zeros(NB)
    for n in ('aureolae', 'crotch'):
        a = sample(load(f'{DATA}/textures/mpfb_{n}.jpg', 1024, 'L'), B.b.vt[B.TU.ravel()] * [1, -1] + [0, 1])
        np.maximum.at(m, B.T.ravel(), a)
    V = f.F.v[:NB].copy()
    d = cKDTree(V[m > .05]).query(V)[0] / f.u
    w = sstep(.05, .025, d)
    # take the simpler surface of the tights there
    P, N = dense(f.tv, f.tt, 6, [f.tn]); i = np.where(w > 0)[0]
    _, j = cKDTree(P).query(V[i], k=8); c = P[j].mean(1); n = norm(N[j].mean(1))
    tgt = V[i] - n * ((V[i] - c) * n).sum(1, keepdims=True)
    V[i] = mix(V[i], tgt, w[i, None])
    V = mix(V, smooth(V, B.adj, 20), w[:, None])
    f._modest = (V, w)
    return f._modest


def clip(V, T, d, *attrs):
    """Keeps the part of a mesh where d > 0, cutting cleanly along d = 0."""
    V = list(V); attrs = [list(a) for a in attrs]; out = []; made = {}
    def cut(i, j):
        k = (min(i, j), max(i, j))
        if k not in made:
            t = d[i] / (d[i] - d[j]); made[k] = len(V); V.append(V[i] + (V[j] - V[i]) * t)
            for a in attrs: a.append(a[i] + (a[j] - a[i]) * t)
        return made[k]
    ins = d > 0
    for tri in T[ins[T].any(1)]:
        poly = []
        for e in range(3):
            i, j = tri[e], tri[(e + 1) % 3]
            if ins[i]: poly.append(i)
            if ins[i] != ins[j]: poly.append(cut(i, j))
        for e in range(1, len(poly) - 1): out.append((poly[0], poly[e], poly[e + 1]))
    return (np.array(V), np.array(out, int).reshape(-1, 3)) + tuple(np.array(a) for a in attrs)


def fine(f):
    """The simplified body, subdivided once so that cut edges run smoothly."""
    if hasattr(f, '_fine'): return f._fine
    from types import SimpleNamespace
    B = f.B; q = np.array([[c[1] for c in fc] for fc in B.b.faces_of('helper-tights')])
    src, uv, t = split(f.tt, tris(q), B.b.vt)
    T = f.tt; n = len(f.tv)
    E = np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1); U, inv = np.unique(E, axis=0, return_inverse=True)
    m = (inv.ravel() + n).reshape(3, -1).T
    sub = lambda T, m: np.concatenate([np.stack([T[:, 0], m[:, 0], m[:, 2]], 1), np.stack([m[:, 0], T[:, 1], m[:, 1]], 1), np.stack([m[:, 2], m[:, 1], T[:, 2]], 1), m])
    ext = lambda X: np.concatenate([X, (X[U[:, 0]] + X[U[:, 1]]) / 2])
    T2 = sub(T, m); V = ext(f.tv); A = adjacency(T2, len(V))
    V = smooth(V, A, 2, .4)
    # the same split over uv seams
    E2 = np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1); U2, inv2 = np.unique(E2, axis=0, return_inverse=True)
    src2 = np.concatenate([src, inv.ravel()[np.unique(inv2.ravel(), return_index=True)[1]] + n])
    uv2 = np.concatenate([uv, (uv[U2[:, 0]] + uv[U2[:, 1]]) / 2]); t2 = sub(t, (inv2.ravel() + len(src)).reshape(3, -1).T)
    v = V.copy(); v[:, 0] = np.abs(v[:, 0])
    s, _, _ = f.armL.coords(v); l, _, _ = f.legL.coords(v); ang = np.arctan2(v[:, 0], v[:, 2] - f.cz)
    R = dict(arm=ext(f.arm), leg=ext(f.leg), s=s, l=l, v=v, x=v[:, 0], y=v[:, 1], z=v[:, 2], ang=ang, sx=V[:, 0], fr=np.cos(ang))
    f._fine = SimpleNamespace(v=V, t=T2, n=normals(V, T2), A=A, W=ext(f.tW), src=src2, uv=uv2, st=t2, R=R)
    return f._fine


def fitted(g, field, zone=0, mat='cotton', grow=.006, smooth_=6, tris_=4000, paint=None, edge=True, thick=.003, W=None, **kw):
    """Cloth following the body wherever field(R) > 0, with cleanly cut edges."""
    f = g.f; M = fine(f); R = M.R; V0 = M.v; A = M.A
    d = smooth(np.asarray(field(R), float)[:, None], A, 2)[:, 0]
    n = norm(smooth(M.n, A, 6)); h = np.broadcast_to(val(grow, R), (len(V0),)) * f.u; lo = h * .7
    for _ in range(smooth_ * 2):   # relax outward only, bridging hollows as cloth does
        S = smooth(V0 + n * h[:, None], A, 2); h = np.clip(((S - V0) * n).sum(1), lo, lo + .025 * f.u)
    V = V0 + n * h[:, None]; N = normals(V, M.t)
    src = M.src
    Wt = M.W[src] if W is None else W(V[src])
    V2, t2, N2, uv2, W2, s2, d2 = clip(V[src], M.st, d[src], N[src], M.uv, Wt, R['s'][src], d[src])
    N2 = norm(N2); out = []
    lab = components(t2); tl = lab[t2[:, 0]]
    for l in np.unique(tl):
        tt = t2[tl == l]
        if len(tt) < 8: continue
        u_, t3 = subset(tt); lock = np.zeros(len(u_))
        for lp in loops(t3): lock[lp] = 1
        t3, Vs = decimate(V2[u_], t3, max(40, int(tris_ * len(tt) / len(t2))), lock, True, True); u2, t3 = subset(t3); u_ = u_[u2]
        p = mesh_piece(g, Vs[u2], N2[u_], t3, uv2[u_], W2[u_], zone, mat, paint, **kw); p.extra['s'] = s2[u_]; p.extra['edge'] = d2[u_]; out.append(p)
    if edge:
        # a turned hem along every cut
        _, wi, inv = np.unique(np.round(V2 * 20000).astype(int), axis=0, return_index=True, return_inverse=True); WT = inv.ravel()[t2]
        E = np.concatenate([WT[:, [0, 1]], WT[:, [1, 2]], WT[:, [2, 0]]]); key = np.sort(E, 1)
        _, ix, cnt = np.unique(key, axis=0, return_index=True, return_counts=True); E = E[ix[cnt == 1]]
        if len(E):
            a, b = wi[E[:, 0]], wi[E[:, 1]]; n = len(E); th = thick * f.u
            Q = np.concatenate([V2[a], V2[b], V2[a] - N2[a] * th * 1.5, V2[b] - N2[b] * th * 1.5]); i = np.arange(n)
            nn = norm(np.cross(V2[b] - V2[a], N2[a]))
            q = Piece(Q, np.tile(nn, (4, 1)), np.concatenate([np.stack([i, i + 2 * n, i + n], 1), np.stack([i + n, i + 2 * n, i + 3 * n], 1)]), np.zeros((4 * n, 2)),
                      np.concatenate([W2[a], W2[b], W2[a], W2[b]]), zone, mat, ao=.8, tag='edge'); q.occ = False
            fn_ = np.cross(Q[q.t[:, 1]] - Q[q.t[:, 0]], Q[q.t[:, 2]] - Q[q.t[:, 0]])
            if (fn_ * q.n[q.t[:, 0]]).sum() < 0: q.t = q.t[:, ::-1]
            g.add(q)
    return out


def bare(g, sel, zone=5, mat='skin', tris_=1500, grow=0., paint=None, hide_head=True, smooth_=0, tuck=None, border=False, **kw):
    """The part of the body where sel(regions) holds. tuck(R) sinks skin that lies under cloth."""
    from face import kit
    f = g.f; B = f.B; R = regions(f); m = sel(R)
    keep = m[B.T].all(1); H = kit().H
    V = modest(f)[0].copy()
    if tuck is not None: V = V - f.F.n * (tuck(R) * f.u)[:, None]
    keep &= ~(H.sel['face'] | H.sel['mouth'] | H.sockets)
    if (keep & H.sel['neck']).sum() > H.sel['neck'].sum() * .8 and hide_head:
        g.meta['neck'] = 1; keep |= H.sel['neck']; border = True   # this skin supplies the whole neck; the head's own is left off
    elif hide_head: keep &= ~H.sel['neck']
    T, TU = B.T[keep], B.TU[keep]
    if grow or smooth_:
        used = np.unique(T); n = f.F.n
        V = V + n * (val(grow, R) * np.ones(NB))[:, None] * f.u if np.ndim(val(grow, R)) else V + n * grow * f.u
        if smooth_:
            S = smooth(V, B.adj, smooth_); V[used] = S[used]
    N = normals(V, B.T)
    src, uv, t = split(T, TU, B.b.vt)
    lab = components(t); tl = lab[t[:, 0]]; out = []
    paint = paint or (skin_paint(f.name) if mat == 'skin' else None)
    # share the triangles by area, so that hands and feet do not starve the trunk
    ar = areas(V[src], t); share = np.sqrt(np.bincount(tl, ar) / ar.sum() * np.bincount(tl) / len(t)); share /= share.sum()
    for l in np.unique(tl):
        tt = t[tl == l]
        if len(tt) < 8: continue
        target = max(40, int(tris_ * share[l]))
        lock = np.zeros(len(src))
        for lp in loops(tt): lock[lp] = 1
        Vs = V[src]; tt, Vs = decimate(Vs, tt, target, lock, True, border)
        u_, t2 = subset(tt)
        p = mesh_piece(g, Vs[u_], N[src[u_]], t2, uv[u_], B.W[src[u_]], zone, mat, paint, **kw)
        p.extra['s'] = R['s'][src[u_]]; p.src = src[u_]; out.append(p)
    return out


def hands(g, zone=5, mat='skin', start=1.75, n=900, **kw):
    return bare(g, lambda R: (R['arm'] > .5) & (R['s'] > start), zone, mat, n, **kw)


# ------------------------------------------------------------------ shoes
def shoe(g, kind='oxford', zone=0, mat='leather', sole=1, top=None, sock=2):
    if kind in ('oxford', 'boot'): return oxford(g, kind, zone, mat, top, sock)
    return last(g, kind, zone, mat, sole, top)


def oxford(g, kind, zone, mat, top, sock):
    """The MakeHuman lace-up, its photograph reduced to shading."""
    f = g.f; u = f.u; p = proxy('shoes01'); v, W = f.F.wear(p); v = v.copy(); v[:, 1] -= v[:, 1].min()
    tex = load(p['tex']['diffuseTexture'], 1024); lab = components(p['T']); N = normals(v, p['T'])
    i0 = len(g.pieces)
    for l in np.unique(lab):
        T = p['T'][(lab[p['T'][:, 0]] == l)]; U = p['U'][(lab[p['T'][:, 0]] == l)]
        if v[T[:, 0], 0].mean() < 0: continue
        issock = v[T][..., 1].max() > .16 * u
        if issock and (kind == 'boot' or sock is None): continue
        src, uv, t = split(T, U, p['vt'])
        if not issock:
            lock = np.zeros(len(src))
            for lp in loops(t): lock[lp] = 1
            t = decimate(v[src], t, 700, lock); uu, t = subset(t); src, uv = src[uu], uv[uu]
        def paint(c, issock=issock):
            L = lum(sample(tex, c.uv0)); m = np.median(L[c.cov])
            c.shade *= np.clip((L / m) ** .8, .35, 1.7); c.hgt += (L - ndimage.gaussian_filter(L, 4)) / m * 1.5
        mesh_piece(g, v[src], N[src], t, uv, W[src], sock if issock else zone, 'knit' if issock else mat, paint, dens=.5 if issock else 1.)
    if kind == 'boot':
        L = f.legL; top = top or .36; s0 = float(L.u(L.a[1] - top * u)); ss = np.linspace(s0, 2.05, 9)[:, None]
        aa = np.linspace(-np.pi / 2, np.pi * 1.5, 17)[None]
        r = np.maximum(L.rad(np.clip(ss, .3, 1.9), aa) + .01 * u, .046 * u) * (1 - .25 * sstep(1.85, 2.05, ss))
        Q = L.at(ss, aa, r); Q[-1, :, 1] -= .03 * u
        def wts(Q):
            w = limb_w(f, L, Q, ('thighL', 'shinL')); k = sstep(f.ankle + .08 * u, f.ankle, Q[:, 1])[:, None]; return w * (1 - k) + onehot('footL') * k
        def bp(c): folds(c, c.Y, c.x, sstep(.25 * u, .1 * u, c.Y), 2., .03, 2); c.seam((c.u - .25) * c.size[0], 1)
        g.shell(Q, wts, zone, mat, .005 * u, edges='t', closed=True, out=L.axis(ss), paint=bp, dens=.7)
    g.mirror_from(i0)


def last(g, kind='pump', zone=0, mat='leather', sole=1, top=None):
    """A pair of shoes built on a last. kind: oxford, pump, boot, heel."""
    f = g.f; u = f.u; B = f.B; i0 = len(g.pieces)
    W = B.W[:NB]; m = (wsum(W, ['footL', 'toeL']) > .5) | ((f.F.v[:NB, 0] > 0) & (f.F.v[:NB, 1] < f.ankle + .02 * u))
    P = f.F.v[:NB][m]; ank = f.J['footL']
    z0, z1 = P[:, 2].min() - .006 * u, P[:, 2].max() + (.022 if kind != 'pump' else .03) * u
    heel = {'oxford': .022, 'boot': .028, 'pump': .035, 'heel': .05, 'flat': .012}[kind] * u
    cx = lambda z: np.interp(z, [z0, ank[2], z1], [ank[0], ank[0], P[P[:, 2] > z1 - .08 * u, 0].mean()])
    n = 16; t = np.linspace(0, 1, n)
    # half width and height of the upper along the foot
    wid = np.interp(t, [0, .04, .15, .35, .62, .8, .93, 1], [.012, .028, .034, .036, .047, .045, .032, .012]) * u
    wid = np.interp(t, [0, .04, .15, .35, .62, .8, .93, 1], [.014, .03, .036, .036, .05, .048, .036, .014]) * u
    hgt = np.interp(t, [0, .05, .2, .38, .55, .75, .92, 1], [.05, .068, .085, .088, .062, .045, .036, .022]) * u
    hgt = np.interp(t, [0, .05, .2, .4, .55, .7, .9, 1], [.05, .062, .06, .05, .058, .05, .036, .02]) * u
    lift = heel * (1 - sstep(.25, .68, t))
    th = (.012 if kind in ('oxford', 'boot') else .007) * u
    z = mix(z0, z1, t); x = cx(z)
    def wts(Q):
        Q = Q.reshape(-1, 3); k = sstep(f.J['toeL'][2] - .03 * u, f.J['toeL'][2] + .02 * u, Q[:, 2])
        w = np.zeros((len(Q), NB_)); w[:, BI['footL']] = 1 - k; w[:, BI['toeL']] = k
        up = sstep(f.ankle + .02 * u, f.ankle + .1 * u, Q[:, 1]); w *= (1 - up)[:, None]; w[:, BI['shinL']] = up
        return w
    a = np.linspace(-np.pi / 2, np.pi / 2, 11)
    # upper: rows along the foot, columns over it
    G = np.stack([x[:, None] + wid[:, None] * np.sin(a)[None] * (1 + .08 * np.cos(a))[None],
                  (lift + th)[:, None] + hgt[:, None] * np.cos(a)[None] ** .8 - .002, np.repeat(z[:, None], len(a), 1)], -1)
    def paint(c):
        # the opening over the instep shows stocking
        m = c.inside((np.hypot((c.u - .5) / .3, (c.v - .36) / .24) - 1) * .03); c.z1 = m; c.hgt -= m * 2; c.shade *= 1 - .3 * c.line((np.hypot((c.u - .5) / .3, (c.v - .36) / .24) - 1) * .03, .004)
        if kind in ('oxford', 'boot'):
            c.seam((c.u - .5) * 0 + (c.v - .74) * .28, 1., along=c.x)
            lace = (np.abs(c.u - .5) < .09) & (c.v > .4) & (c.v < .62)
            c.hgt += lace * np.sin(c.v * 160) * 1.2; c.shade *= 1 - .3 * lace * (np.sin(c.v * 160) > 0)
            c.seam((c.u - .5 - .1) * .2 * ((c.v > .38) & (c.v < .64)) + 1 * ((c.v <= .38) | (c.v >= .64)), .8)
        c.wear += sstep(.8, 1, c.v) * .6
    ctr = np.stack([x, lift + th, z], 1)[:, None]
    p = g.grid(G, wts, zone, mat, out=ctr - [0, .02, 0], paint=paint)
    # close the ends
    for i, sg in ((0, -1), (-1, 1)):
        E = np.stack([G[i], np.repeat(ctr[i] + [0, hgt[i] * .3, sg * .004 * u], len(a), 0)])
        g.grid(E, wts, zone, mat, out=ctr[i] + [0, 0, -sg * .05], tag='edge')
    # sole and heel
    outline = np.concatenate([np.stack([x + wid * 1.06, z], 1), np.stack([x - wid * 1.06, z], 1)[::-1]])
    L2 = np.concatenate([lift, lift[::-1]])
    ring = lambda y: np.stack([outline[:, 0], y, outline[:, 1]], 1)
    S = np.stack([ring(L2 + th), ring(L2), ring(L2) * [.0, 1, 0] + ring(L2 * 0 + 0) * 0 + np.stack([np.full(2 * n, x.mean()), L2, outline[:, 1]], 1)])
    S = np.concatenate([S, S[:, :1]], 1)
    g.grid(S, wts, sole, 'leather', True, out=np.array([x.mean(), th + heel + .03, z.mean()]), dens=.4)
    if heel > .015 * u:
        k = t < (.3 if kind in ('oxford', 'boot') else .24); hz = z[k]; hw = wid[k] * (1 if kind in ('oxford', 'boot') else .8); hx = x[k]
        o = np.concatenate([np.stack([hx + hw, hz], 1), np.stack([hx - hw, hz], 1)[::-1]]); c0 = o.mean(0)
        taper = .95 if kind in ('oxford', 'boot') else .45
        r3 = lambda y, s: np.stack([c0[0] + (o[:, 0] - c0[0]) * s, np.full(len(o), y), c0[1] + (o[:, 1] - c0[1]) * s], 1)
        Hh = np.stack([r3(heel + .004, 1), r3(0, taper), r3(0, .01)]); Hh = np.concatenate([Hh, Hh[:, :1]], 1)
        g.grid(Hh, wts, sole, 'leather', True, out=np.array([c0[0], heel * .7, c0[1]]), dens=.4)
    # ankle / shaft
    top = top or 0
    if top:
        L = f.legL; s0 = float(L.u(L.a[1] - top * u)); ss = np.linspace(s0, 2.02, 8 if kind == 'boot' else 3)[:, None]
        aa = np.linspace(-np.pi / 2, np.pi * 1.5, 17)[None]
        r = L.rad(np.clip(ss, .3, 1.9), aa) + (.008 if kind == 'boot' else .0) * u
        r = np.maximum(r, .04 * u)
        Q = L.at(ss, aa, r)
        Q[-1, :, 1] = np.minimum(Q[-1, :, 1], (heel + .05 * u))
        g.shell(Q, wts, zone if kind == 'boot' else 2, mat if kind == 'boot' else 'knit', .004 * u, edges='t', closed=True, out=L.axis(ss), dens=.7)
    g.mirror_from(i0)
