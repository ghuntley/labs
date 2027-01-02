"""Patterns: bodices, sleeves, skirts, trouser legs, collars and the trimmings laid on them."""
import math
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
from cloth import *
from form import form, NA

TAU = 2 * np.pi
TRUNK = ['hips', 'spine', 'chest', 'upperChest', 'shoulderL', 'shoulderR']


def wrap(a): return (a + np.pi) % TAU - np.pi
def val(x, *a): return x(*a) if callable(x) else x


# ------------------------------------------------------------------ skinning
def trunk_w(f, p, arms=.5, neck=.5):
    """Weights for cloth over the trunk."""
    p = np.asarray(p).reshape(-1, 3); u = f.u
    W = f.weights(p, TRUNK + ['neck'], k=10)
    # cloth bridges the spine more softly than skin
    ys = np.array([f.J[b][1] for b in ('hips', 'spine', 'chest', 'upperChest', 'neck')])
    mids = np.array([ys[0] - .02 * u, (ys[1] + ys[2]) / 2, (ys[2] + ys[3]) / 2, ys[3] + (ys[4] - ys[3]) * .35])
    S = np.stack([np.interp(p[:, 1], mids, np.eye(4)[i]) for i in range(4)], 1)
    out = np.zeros_like(W); out[:, :4] = S
    sh = W[:, [BI['shoulderL'], BI['shoulderR']]] * .8
    nk = W[:, BI['neck']] * neck * sstep(f.neck - .06 * u, f.neck + .02 * u, p[:, 1])
    out *= (1 - sh.sum(1) - nk).clip(0)[:, None]; out[:, [BI['shoulderL'], BI['shoulderR']]] = sh; out[:, BI['neck']] = nk
    if arms:
        for s, sg in (('L', 1), ('R', -1)):
            d = np.linalg.norm((p - f.J['upperArm' + s]) * [1, 1.2, 1], axis=1)
            k = sstep(.13 * u, .03 * u, d) * arms * sstep(f.sh[0] * .6, f.sh[0], p[:, 0] * sg)
            out *= (1 - k)[:, None]; out[:, BI['upperArm' + s]] += k
    return out / out.sum(1, keepdims=True)


def hang_w(f, p, top=None, follow=1., split=0., stiff=0.):
    """Weights for cloth hanging from the hips, shared among the ring of panels.
    split > 0 parts the front so each side keeps to its own leg."""
    p = np.asarray(p).reshape(-1, 3); u = f.u; top = f.hip + .06 * u if top is None else top
    a = np.arctan2(p[:, 0], p[:, 2] - f.cz) % TAU
    x = a / TAU * PANELS
    if split:
        # push the two front edges wholly onto their own sides
        d = wrap(a); k = split * sstep(1.2, .2, np.abs(d))
        x = np.where(np.abs(d) < 1.2, mix(wrap(a) / TAU * PANELS, np.sign(d + 1e-9) * np.maximum(np.abs(d) / TAU * PANELS, 1.), k), x) % PANELS
    i0 = np.floor(x).astype(int) % PANELS; fr = x - np.floor(x); i1 = (i0 + 1) % PANELS
    k = sstep(top, top - .22 * u, p[:, 1]) * follow
    lo = sstep(f.knee + .1 * u, f.knee - .12 * u, p[:, 1]) * (1 - stiff)
    W = np.zeros((len(p), NB_)); W[:, 0] = 1 - k; r = np.arange(len(p))
    for i, w in ((i0, 1 - fr), (i1, fr)):
        np.add.at(W, (r, BI['c0'] + i * 2), k * w * (1 - lo)); np.add.at(W, (r, BI['c0'] + i * 2 + 1), k * w * lo)
    return W


def body_w(f, p, **kw):
    """Trunk above the hips, hanging panels below."""
    hk = {k: kw.pop(k) for k in ('top', 'follow', 'split', 'stiff') if k in kw}
    p = np.asarray(p).reshape(-1, 3); top = hk.get('top', f.hip + .06 * f.u)
    A = trunk_w(f, p, **kw); B = hang_w(f, p, **hk)
    k = sstep(top + .04 * f.u, top - .02 * f.u, p[:, 1])[:, None]
    return A * (1 - k) + B * k


def limb_w(f, limb, p, bones, root=None, rootk=.0):
    """Weights along a limb, blended across its middle joint."""
    p = np.asarray(p).reshape(-1, 3); s, _, _ = limb.coords(p)
    k = sstep(.82, 1.18, s); W = np.zeros((len(p), NB_)); W[:, BI[bones[0]]] = 1 - k; W[:, BI[bones[1]]] = k
    return W


# ------------------------------------------------------------------ bodice
def taut(P):
    """Upper chain of the convex hull of 2D points, from the first to the last."""
    a, b = P[0], P[-1]; mid = P[1:-1]; e = b - a; m = mid - a
    mid = mid[(e[0] * m[:, 1] - e[1] * m[:, 0]) > 1e-7]
    mid = mid[np.argsort(-np.arctan2(mid[:, 1] - a[1], mid[:, 0] - a[0]))]
    H = [a]
    for p in list(mid) + [b]:
        while len(H) >= 2:
            u, v = H[-1] - H[-2], p - H[-1]
            if u[0] * v[1] - u[1] * v[0] >= 0: H.pop()
            else: break
        H.append(p)
    return np.array(H)


class Bodice:
    """One sheet from the neckline over the shoulders to the hem.
    at(t, a): t 0..1 down the sheet, a the angle round the trunk (0 front, pi/2 the figure's left)."""
    def __init__(s, f, hem, ease=.012, drape=.6, flare=0., cinch=0., neck=(0., .008), pad=0., chest=0., belly=0., over=None,
                 hang=None, skirt=1., boxy=0., hipw=0., nY=12, seg=.04, smooth_=2., tuck=None):
        s.f = f; u = s.u = f.u; s.hem = hem; f.yoke(0., 0.)
        A = s.A = np.linspace(0, TAU, NA, endpoint=False); ca, sa = np.cos(A)[None], np.sin(A)[None]
        low = min(hem, f.y0 - .1 * u)
        ys = s.ys = np.linspace(f.y0, low - .08 * u, 90); Y = ys[:, None]
        raw = f.rad(Y, A[None])
        if over is not None: raw = np.maximum(raw, over.rad(Y, A[None]))
        H = raw.copy(); step = ys[0] - ys[1]; fall = ((1 - drape) * .9 + .02) * step
        for i in range(1, len(ys)): H[i] = np.maximum(raw[i], H[i - 1] - fall)
        hy = f.hip - .03 * u if hang is None else hang
        i0 = int(np.searchsorted(-ys, -hy))
        if i0 < len(ys) - 1 and skirt: H[i0:] = mix(H[i0:], np.maximum.accumulate(H[i0:], 0), skirt)
        H = ndimage.gaussian_filter(H, (3, 3), mode=('nearest', 'wrap'))
        if boxy:   # toward a rounded box
            rx = H[:, NA // 4:NA // 4 + 1]; rz = np.where(ca > 0, H[:, :1], H[:, NA // 2:NA // 2 + 1])
            H = mix(H, 1 / ((np.abs(sa) / rx) ** 3 + (np.abs(ca) / rz) ** 3) ** (1 / 3), boxy)
        H = H + val(ease, Y, A[None]) * u
        if cinch: H = H - cinch * u * np.exp(-((Y - f.waist - .02 * u) / (.08 * u)) ** 2) * (.5 + .5 * np.abs(sa))
        if belly: H = H + belly * u * np.exp(-((Y - f.waist + .03 * u) / (.14 * u)) ** 2) * np.maximum(ca, 0) ** 1.5
        if hipw: H = H + hipw * u * np.exp(-((Y - f.hip + .05 * u) / (.1 * u)) ** 2) * np.abs(sa)
        L = np.clip((f.waist - Y) / max(f.waist - hem, .05), 0, 1.3)
        H = H + val(flare, A[None]) * u * L ** 1.2
        H = np.maximum(H, raw + min(.006, .5 * np.min(val(ease, Y, A[None]))) * u)
        if tuck is not None:   # (outer bodice, height): below that height this cloth lies inside the outer
            o, ty = tuck; H = mix(H, np.minimum(H, o.rad(Y, A[None]) - .012 * u), sstep(ty + .03 * u, ty - .015 * u, Y))
        s.H = ndimage.gaussian_filter(H, (1.2, 1.5), mode=('nearest', 'wrap'))
        # yoke: in each half-plane, cloth drawn taut from the neckline over the shoulder to the chest
        lift, out = neck
        N0 = f.collar(A, val(lift, A) * u, val(out, A) * u)
        o = np.array([0, f.y0, f.cz]); D = np.stack([np.sin(A), 0 * A, np.cos(A)], 1)
        e0 = np.broadcast_to(val(ease, np.array([[f.y0]]), A[None]), (1, NA))[0] * u
        K = 24; w = np.linspace(0, 1, K); Yk = np.zeros((K, NA, 3))
        els = f.els[::2]; side = np.abs(sa[0]) ** 3
        for j in range(NA):
            q = N0[j] - o; n2 = np.array([q @ D[j], q[1]])
            r = f.yoke(els, A[j]) + e0[j] + chest * u * max(ca[0, j], 0) ** 2 * (1 - els / 1.4)
            pts = np.stack([np.cos(els) * r, np.sin(els) * r], 1)
            end = np.array([s.H[0, j], 0.])
            pts = pts + (end - pts[0]) * (1 - els / els[-1])[:, None] ** 3
            pts = pts[(pts[:, 1] < n2[1] - .01 * u) & (pts[:, 0] > n2[0])]
            if pad and abs(ca[0, j]) < .45:
                # a tailor's shoulder: carried out square toward the point of the shoulder
                X = f.sh[0] + (.005 + pad) * u + e0[j] * .5; dz = X * ca[0, j] / abs(sa[0, j]) - (f.sh[2] - f.cz)
                fall = max(0, abs(dz) - .035 * u)
                sp = np.array([X / abs(sa[0, j]) - fall * .8, f.sh[1] - f.y0 + .04 * u + e0[j] + pad * .6 * u - fall * 1.2])
                if fall < .06 * u: pts = np.concatenate([pts, [sp, sp + [.01 * u, -.035 * u]]])
            P2 = np.concatenate([[n2], pts, [end]])
            hull = taut(P2)
            L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(hull, axis=0), axis=1))])
            rr = np.interp(w * L[-1], L, hull[:, 0]); hh = np.interp(w * L[-1], L, hull[:, 1])
            Yk[:, j] = o + D[j] * rr[:, None] + [0, 1, 0] * hh[:, None]
        Yk2 = ndimage.gaussian_filter(Yk, (1.6, 2.5, 0), mode=('nearest', 'wrap', 'nearest'))
        Yk = mix(N0[None] + 0 * Yk, Yk2, sstep(0, .15, w)[:, None, None])
        yy = np.linspace(f.y0, ys[-1], 60)[1:]
        M = np.concatenate([Yk, f.at(yy[:, None], A[None], s.rad(yy[:, None], A[None]))])
        M[1:] = ndimage.gaussian_filter1d(M, smooth_ * .6, axis=0, mode='nearest')[1:]
        s.M = M; s.nY = nY; s.seg = seg * u
        s.arc = np.concatenate([np.zeros((1, NA)), np.cumsum(np.linalg.norm(np.diff(M, axis=0), axis=-1), 0)])
        s.K = K; s.mono = np.minimum.accumulate(M[..., 1] - np.arange(len(M))[:, None] * 1e-6, 0)

    def rad(s, y, a):
        y, a = np.broadcast_arrays(y, a)
        i = np.clip((s.ys[0] - y) / (s.ys[0] - s.ys[1]), 0, len(s.ys) - 1); j = (a % TAU) / TAU * NA
        return ndimage.map_coordinates(np.concatenate([s.H, s.H[:, :1]], 1), [np.ravel(i), np.ravel(j)], order=1, mode='nearest').reshape(np.shape(i))

    def _col(s, arc, a):
        """Point at arc length `arc` down meridian a."""
        arc, a = np.broadcast_arrays(np.asarray(arc, float), np.asarray(a, float))
        j = (a % TAU) / TAU * NA; j0 = np.floor(j).astype(int) % NA; fr = (j - np.floor(j))[..., None]; j1 = (j0 + 1) % NA
        def one(jj):
            out = np.empty(jj.shape + (3,))
            for c in np.unique(jj):
                m = jj == c; out[m] = np.stack([np.interp(arc[m], s.arc[:, c], s.M[:, c, k]) for k in range(3)], -1)
            return out
        return one(j0) * (1 - fr) + one(j1) * fr

    def arc_at(s, y, a):
        """Arc length where meridian a reaches height y."""
        y, a = np.broadcast_arrays(np.asarray(y, float), np.asarray(a, float))
        j = (a % TAU) / TAU * NA; j0 = np.floor(j).astype(int) % NA; fr = j - np.floor(j)
        def one(jj):
            out = np.empty(jj.shape)
            for c in np.unique(jj):
                m = jj == c; out[m] = np.interp(-y[m], -s.mono[:, c], s.arc[:, c])
            return out
        return one(j0) * (1 - fr) + one((j0 + 1) % NA) * fr

    def at(s, t, a, top=0., hem=None):
        """t from the neckline (or `top` metres below it) to the hem."""
        end = s.arc_at(s.hem if hem is None else hem, a)
        return s._col(top + (end - top) * t, a)

    def on(s, y, a, off=0.):
        """Point on the cloth at height y, pushed out by off."""
        y, a = np.broadcast_arrays(np.asarray(y, float), np.asarray(a, float))
        arc = s.arc_at(y, a); p = s._col(arc, a)
        if np.any(off):
            n = s.normal(arc, a); p = p + n * np.asarray(off)[..., None]
        return p

    def normal(s, arc, a):
        e = .01
        dv = s._col(arc + e, a) - s._col(arc - e, a); du = s._col(arc, a + .05) - s._col(arc, a - .05)
        return norm(np.cross(dv, du))

    def front(s, x, y, off=0., back=False):
        """Point on the front (or back) of the cloth seen straight on."""
        x, y = np.broadcast_arrays(np.asarray(x, float), np.asarray(y, float))
        a = np.arcsin(np.clip(x / .16, -.95, .95)) * np.ones_like(x)
        if back: a = np.pi - a
        for _ in range(6):
            p = s.on(y, a); r = np.maximum(np.hypot(p[..., 0], p[..., 2] - s.f.cz), .05)
            a = a + (x - p[..., 0]) / r * (-1 if back else 1) * .9
        return s.on(y, a, off)

    def sheet(s, cols=56, rows=None, gap=0., top=0., hem=None, a0=None, a1=None, off=0., warp_=None):
        """Grid over the bodice. gap(t) is the half-angle left open at the front."""
        hem = s.hem if hem is None else hem
        L = float(np.max(s.arc_at(val(hem, s.A) if callable(hem) else hem, s.A)))
        rows = rows or max(6, int(L / s.seg))
        t = np.linspace(0, 1, rows + 1)[:, None]; c = np.linspace(0, 1, cols + 1)[None]
        g = val(gap, t)
        lo = g if a0 is None else val(a0, t); hi = TAU - g if a1 is None else val(a1, t)
        a = lo + (hi - lo) * c; a = np.broadcast_to(a, (rows + 1, cols + 1))
        tp = val(top, a); end = s.arc_at(val(hem, a), a)
        arc = tp + (end - tp) * t
        G = s._col(arc, a)
        o = val(off, t, a)
        if np.any(o): G = G + gnorm(G, a0 is None and not np.any(g)) * np.asarray(o)[..., None]
        s.last = dict(t=np.broadcast_to(t, a.shape), a=a, arc=arc)
        return G


    def surf(s):
        """Dense samples of the cloth with normals, for fitting other pieces to it."""
        if not hasattr(s, '_surf'):
            G = np.concatenate([s.M, s.M[:, :1]], 1); N = gnorm(G, True)
            t = gtris(*G.shape[:2]); P, Q = dense(G.reshape(-1, 3), t, 2, [N.reshape(-1, 3)])
            s._surf = (cKDTree(P), P, norm(Q))
        return s._surf

    def onto(s, p, off=0.):
        """Nearest points of the cloth."""
        tree, P, N = s.surf(); sh = np.shape(p); q = np.reshape(p, (-1, 3))
        d, i = tree.query(q, k=6); w = 1 / (d + 1e-3); w /= w.sum(1, keepdims=True)
        c = (P[i] * w[..., None]).sum(1); n = norm((N[i] * w[..., None]).sum(1))
        c = q - n * ((q - c) * n).sum(1, keepdims=True)
        return (c + n * np.reshape(np.broadcast_to(off, sh[:-1]), (-1, 1))).reshape(sh), n.reshape(sh)

    def depth(s, p):
        """Signed distance outside the cloth."""
        tree, P, N = s.surf(); q = np.reshape(p, (-1, 3)); d, i = tree.query(q)
        return ((q - P[i]) * N[i]).sum(1).reshape(np.shape(p)[:-1])


# ------------------------------------------------------------------ sleeves and legs
def sleeve(g, zone=0, mat='wool', ease=.012, end=1.97, start=-.1, taper=.0, loose=.5, puff=0., head=.0, n=16, rows=None,
           folds=0., seed=0, paint=None, thick=.004, inner=None, flare=0., on=None, gather=0., **kw):
    """Both sleeves. `loose` lets the cloth hang straight from the upper arm instead of hugging the forearm.
    `on` is the bodice the sleeve is set into."""
    f = g.f; u = f.u; L = f.armL; i0 = len(g.pieces)
    on = on or getattr(g, 'bodice', None)
    rows = rows or max(6, int((end - start) * 8))
    t = np.linspace(0, 1, rows + 1)[:, None]; s = start + (end - start) * t
    a = np.linspace(-np.pi * .5, np.pi * 1.5, n + 1)[None]   # seam underneath
    r = L.rad(np.clip(s, .25, 1.95), a)
    mean = L.rad(np.clip(s, .25, 1.95), np.linspace(0, TAU, 16, endpoint=False)[None]).mean(1, keepdims=True)
    r = mix(r, mean + 0 * r, .6)
    straight = np.maximum.accumulate(r, 0)
    r = mix(r, np.maximum(r, straight * (1 - .12 * t)), loose)
    r = r + val(ease, s) * u - taper * u * t + flare * u * sstep(.5, 1, t) ** 1.5
    r = r + puff * u * np.sin(np.clip(t * 1.05, 0, 1) * np.pi) ** .7
    if gather: r = r - gather * u * sstep(.8, 1, t)
    r = np.maximum(r, L.rad(np.clip(s, .25, 1.95), a) + .003 * u)
    r = r + head * u * np.exp(-((s - .15) / .15) ** 2) * np.maximum(np.sin(a), 0)
    if folds:
        ph = np.random.default_rng(seed).uniform(0, 6, 4)
        el = np.exp(-((s - 1.05) / .28) ** 2) + .6 * np.exp(-((s - end + .2) / .15) ** 2)
        r = r + folds * u * el * (np.sin(s * 26 + 1.5 * np.sin(a * 2 + ph[0]) + ph[1]) * .6 + np.sin(s * 17 - a * 3 + ph[2]) * .4)
    G = L.at(s, a, r)
    # the head of the sleeve: from a ring on the armhole, leaning with the side of the body, round into the tube
    k = sstep(.42, start, s)
    ring_c = f.sh + np.array([-.035, -.035, 0]) * u
    up = norm([.35, 1, 0]); fw = np.array([0, 0, 1.])
    R0 = ring_c + (np.cos(a)[..., None] * fw * .062 + np.sin(a)[..., None] * up * .085) * u * (1 + val(ease, .2) * 6)
    if on is not None:
        R0, _ = on.onto(R0[None], -.012 * u); R0 = R0[0]
    R0 = np.broadcast_to(R0, G.shape)
    # quadratic path bulging outward over the deltoid
    ctrl = mix(R0, G, .5) + (np.sin(a)[..., None].clip(0) * np.array([.5, .8, 0]) * (.03 + head) * u)
    kk = (1 - k)[..., None]
    bez = (1 - kk) ** 2 * R0 + 2 * kk * (1 - kk) * ctrl + kk ** 2 * G
    G = np.where((k > 0)[..., None], bez, G)
    G = gsmooth(G, 2, .4, True)
    Wt = limb_w(f, L, G, ('upperArmL', 'foreArmL')).reshape(G.shape[:2] + (NB_,))
    wk = (sstep(.35, start, s) * .8 + 0 * a)[..., None]
    root = trunk_w(f, G, arms=.5).reshape(Wt.shape)
    Wt = Wt * (1 - wk) + root * wk
    N = gnorm(G, True)
    flip = ((G - L.axis(s)) * N).sum() < 0
    if flip: N = -N
    if on is not None:
        _, bn = on.onto(G); d = on.depth(G)
        m = (sstep(.03 * u, 0, d) * sstep(.6, .2, s) * .7)[..., None]
        N = norm(mix(N, bn, m))
    p = g.shell(G, Wt, zone, mat, thick * u, inner, edges='b', closed=True, N=N, flip=False, paint=paint, **kw)
    if flip: p.t = p.t[:, ::-1]
    p.extra['s'] = np.broadcast_to(s, G.shape[:2]).ravel(); p.extra['a'] = np.broadcast_to(a, G.shape[:2]).ravel()
    p.rad = lambda ss, aa, r=r, s=s, a=a: ndimage.map_coordinates(r, np.broadcast_arrays((np.asarray(ss) - start) / (end - start) * rows, ((np.asarray(aa) + np.pi / 2) % TAU) / TAU * n), order=1, mode='nearest')
    g.mirror_from(i0)
    g.sleeve = p
    return p


def band(g, s0, s1, add, zone, mat, sl=None, n=16, prof=None, **kw):
    """A band round both sleeves: cuff, strap, armband."""
    f = g.f; u = f.u; L = f.armL; i0 = len(g.pieces); sl = sl or g.sleeve
    prof = prof or [(0, -.5), (.04, .9), (.15, 1), (.85, 1), (.96, .9), (1, -.5)]
    s = np.array([s0 + (s1 - s0) * q for q, _ in prof])[:, None]; a = np.linspace(-np.pi / 2, np.pi * 1.5, n + 1)[None]
    rr = sl.rad(s, a) + np.array([h for _, h in prof])[:, None] * add * u
    G = L.at(s, a, rr)
    p = g.grid(G, limb_w(f, L, G, ('upperArmL', 'foreArmL')), zone, mat, True, out=L.axis(s), **kw)
    g.mirror_from(i0); return p


def leg(g, zone=0, mat='wool', ease=.012, end=2.0, start=.05, loose=.8, width=0., taper=0., n=16, rows=None, folds=0., seed=0, paint=None,
        thick=.004, crease=0., top=None, blouse=0., wfn_=None, **kw):
    """Both trouser legs. `top` is the bodice (seat) they grow out of."""
    f = g.f; u = f.u; L = f.legL; i0 = len(g.pieces)
    rows = rows or max(6, int((end - start) * 9))
    t = np.linspace(0, 1, rows + 1)[:, None]; s = start + (end - start) * t
    a = np.linspace(-np.pi * .5, np.pi * 1.5, n + 1)[None]   # inseam
    sc = np.clip(s, .35, 1.9)
    r = L.rad(sc, a); mean = L.rad(sc, np.linspace(0, TAU, 16, endpoint=False)[None]).mean(1, keepdims=True)
    r = mix(r, mean + 0 * r, .5)
    straight = np.maximum.accumulate(r, 0)
    r = mix(r, np.maximum(r, straight * (1 - .3 * sstep(.3, 1.3, s))), loose)
    r = r + val(ease, s) * u + width * u * sstep(.3, 1.2, s) - taper * u * sstep(.8, 2, s)
    if blouse: r = r + blouse * u * np.exp(-((s - end + .12) / .1) ** 2)
    r = np.maximum(r, L.rad(sc, a) + .004 * u)
    if crease: r = r * (1 + crease * (np.abs(np.cos(a)) ** 6 - .3))
    if folds:
        ph = np.random.default_rng(seed).uniform(0, 6, 4)
        el = np.exp(-((s - 1.02) / .18) ** 2) * .7 + np.exp(-((s - end + .12) / .12) ** 2) + .5 * np.exp(-((s - .4) / .12) ** 2)
        r = r + folds * u * el * (np.sin(s * 34 + 1.5 * np.sin(a * 2 + ph[0]) + ph[1]) * .6 + np.sin(s * 23 - a * 3 + ph[2]) * .4)
    G = L.at(s, a, r, 1.)
    # legs hang plumb below the knee
    if top is not None:
        # the outer half of each leg continues the seat; above the crotch it slips inside
        c, nn = top.onto(G, 0); outer = sstep(-.6, .2, np.sin(a))[..., None]
        k = sstep(.62, .36, s)[..., None] * outer
        G = mix(G, c + nn * .0015 * u, k)
        G = G - nn * (.012 * u * sstep(.36, .2, s))[..., None] * outer
        G = gsmooth(G, 3, .4, True)
    G[..., 0] = np.maximum(G[..., 0], .002 * u + .004 * u * sstep(.3, .8, s))
    W = limb_w(f, L, G, ('thighL', 'shinL')).reshape(G.shape[:2] + (NB_,))
    k = (sstep(.4, .0, s) * .7 + 0 * a)[..., None]
    W = W * (1 - k) + onehot('hips') * k
    W = W if wfn_ is None else mix(W, wfn_(G.reshape(-1, 3)).reshape(W.shape), (sstep(.6, .3, s) + 0 * a)[..., None])
    p = g.shell(G, W, zone, mat, thick * u, None, edges='b', closed=True, out=L.axis(s), paint=paint, **kw)
    if top is not None:
        m = (sstep(.6, .4, s) * sstep(-.6, .2, np.sin(a)))[..., None]; p.n = norm(mix(p.N, nn, m)).reshape(-1, 3)
    p.extra['s'] = np.broadcast_to(s, G.shape[:2]).ravel(); p.extra['a'] = np.broadcast_to(a, G.shape[:2]).ravel()
    p.rad = lambda ss, aa, r=r: ndimage.map_coordinates(r, np.broadcast_arrays((np.asarray(ss) - start) / (end - start) * rows, ((np.asarray(aa) + np.pi / 2) % TAU) / TAU * n), order=1, mode='nearest')
    g.mirror_from(i0); g.leg = p
    return p


# ------------------------------------------------------------------ putting a bodice on
def pleats(n=9, amp=.012, y0=None, seed=0, sharp=1.):
    """Hanging folds for the skirt of a garment: an offset for Bodice.sheet."""
    rng = np.random.default_rng(seed); ph = rng.uniform(0, TAU, 4)
    def fn(b):
        top = b.f.hip if y0 is None else y0
        def off(t, a):
            y = b._col(b.arc_at(b.hem, a) * t, a)[..., 1]
            k = np.clip((top - y) / max(top - b.hem, .1), 0, 1) ** 1.2
            w = np.sin(a * n + ph[0] + .8 * np.sin(a * 2 + ph[1])) * .6 + np.sin(a * (n * 2 + 1) + ph[2]) * .25 + np.sin(a * 3 + ph[3]) * .3
            w = np.sign(w) * np.abs(w) ** sharp
            return w * amp * b.u * k
        return off
    return fn


def dress(g, b, zone=0, mat='wool', gap=0., top=0., hem=None, cols=44, rows=None, folds=None, W=None, paint=None, edges=None, thick=.005,
          inner=None, imat=None, a0=None, a1=None, off=0., main=True, **kw):
    """Cuts the sheet of a bodice and adds it to the garment."""
    f = g.f
    o = folds(b) if folds else off
    if folds and np.any(off): o = lambda t, a, o1=folds(b): o1(t, a) + val(off, t, a)
    G = b.sheet(cols, rows, gap, top, hem, a0, a1, o)
    closed = a0 is None and not np.any(val(gap, .5)) and not callable(gap)
    W = W or (lambda p: body_w(f, p))
    if edges is None: edges = 'b' if closed else 'blr'
    if edges: p = g.shell(G, W, zone, mat, thick * f.u, inner, imat, edges=edges, closed=closed, paint=paint, **kw)
    else: p = g.grid(G, W, zone, mat, closed, paint=paint, **kw)
    p.extra['t'] = b.last['t'].ravel(); p.extra['a'] = b.last['a'].ravel(); p.extra['arc'] = np.broadcast_to(b.last['arc'], G.shape[:2]).ravel()
    if main: g.bodice = b; g.body = p; g.W = W
    return p


def wfn(g): return getattr(g, 'W', None) or (lambda p: body_w(g.f, p))


def opening(b, pts, hem=None):
    """gap(t) for a front opening given as [(height, half width in metres), ...]."""
    ys, ws = zip(*sorted(pts)); ys = np.array(ys); ws = np.array(ws) * b.u
    hem = b.hem if hem is None else hem
    ts = np.linspace(0, 1, 80); g_ = np.zeros(80)
    for _ in range(4):
        L = b.arc_at(hem, g_); p = b._col(ts * L, g_)
        w = np.interp(p[:, 1], ys, ws); r = np.maximum(np.hypot(p[:, 0], p[:, 2] - b.f.cz), .05)
        g_ = np.clip(g_ + (w - p[:, 0]) / r, -1.2, 1.3) if _ else np.arcsin(np.clip(w / r, -.95, .95))
        g_ = np.where(w <= 0, np.minimum(g_, 0) if (ws < 0).any() else 0, g_)
    g_ = ndimage.gaussian_filter1d(g_, 1., mode='nearest')
    return lambda t: np.interp(t, ts, g_)


def patch(g, b, P2, zone=0, mat='wool', off=.004, thick=.003, back=False, W=None, paint=None, lift=None, roll=0., edges='tblr', mirror=False, **kw):
    """A panel laid on the front of a bodice. P2: (R, C, 2) grid of x, y. lift(t, c) raises it further."""
    f = g.f; u = f.u; P2 = np.asarray(P2, float); R, C, _ = P2.shape
    t = np.linspace(0, 1, R)[:, None]; c = np.linspace(0, 1, C)[None]
    o = off * u + (lift(t, c) * u if lift else 0) + 0 * t * c
    if roll: o = o + roll * u * np.sin(np.pi * np.clip(c * 1.6, 0, 1) * .5 + .0) * (1 - c) * 1.5
    G = b.front(P2[..., 0], P2[..., 1], 0, back)
    G, N = b.onto(G, 0); G = G + N * o[..., None]
    i0 = len(g.pieces)
    ctr = G.mean((0, 1)) - N.mean((0, 1)) * .2
    p = g.shell(G, W or wfn(g), zone, mat, thick * u, None, None, edges=edges, out=ctr, paint=paint, lip=.004, **kw) if edges else g.grid(G, W or wfn(g), zone, mat, out=ctr, paint=paint, **kw)
    if mirror: g.mirror_from(i0)
    return p


def quad(a, b, c, d, R=6, C=4):
    """Grid between four corners: top-left, top-right, bottom-right, bottom-left."""
    a, b, c, d = map(np.asarray, (a, b, c, d)); t = np.linspace(0, 1, R)[:, None, None]; s = np.linspace(0, 1, C)[None, :, None]
    return mix(mix(a, b, s), mix(d, c, s), t)


def strip(inner, outer, C=5):
    """Grid spanning two edge curves."""
    s = np.linspace(0, 1, C)[None, :, None]; return mix(np.asarray(inner)[:, None], np.asarray(outer)[:, None], s)


def wrapon(g, b, y0, y1, a0, a1, zone=0, mat='wool', off=.004, thick=.003, R=4, C=None, W=None, paint=None, edges='tblr', prof=None, **kw):
    """A band or panel following the bodice between two heights and two angles."""
    u = g.f.u; closed = abs((a1 - a0) - TAU) < 1e-6
    C = C or max(4, int(abs(a1 - a0) / TAU * 44))
    t = np.linspace(0, 1, R + 1)[:, None]; a = np.linspace(a0, a1, C + 1)[None]
    y = mix(val(y0, a), val(y1, a), t)
    o = off * u * (np.interp(t, *zip(*prof)) if prof else 1) + 0 * a
    G = b.on(y, a + 0 * t, 0); G, N = b.onto(G); G = G + N * o[..., None]
    if closed: edges = edges.replace('l', '').replace('r', '')
    kw.setdefault('dens', .8)
    if edges: return g.shell(G, W or wfn(g), zone, mat, thick * u, edges=edges, closed=closed, paint=paint, lip=.004, **kw)
    return g.grid(G, W or wfn(g), zone, mat, closed, paint=paint, **kw)


def belt(g, b, y, h=.045, zone=2, mat='leather', buckle=3, thick=.006, a0=0., a1=TAU, **kw):
    u = g.f.u; h = h * u
    p = wrapon(g, b, y + h / 2, y - h / 2, a0, a1, zone, mat, thick, R=4, prof=[(0, .3), (.12, 1), (.88, 1), (1, .3)], edges='', **kw)
    if buckle is not None:
        c, n = b.onto(b.front(0, y), thick * u + .002); w = wfn(g)(c[None])[0]
        e1 = norm(np.cross([0, 1, 0], n)); e2 = np.cross(n, e1); bw, bh = h * .5, h * .5
        ring = [c + e1 * x * bw + e2 * yy * bh for x, yy in ((-1, -1), (0, -1), (1, -1), (1, 0), (1, 1), (0, 1), (-1, 1), (-1, 0))]
        g.tube(ring, min(.0035 * u, h * .07), w, buckle, 'metal', 6, closed=True, up=n)
        g.tube([c - e1 * bw, c + e1 * bw * .3], .002 * u, w, buckle, 'metal', 5)
    return p


def button(g, b, x, y, r=.011, zone=3, mat='gloss', off=.002, back=False):
    u = g.f.u; c, n = b.onto(b.front(x, y, 0, back), off * u)
    return g.stud(c, n, r * u, wfn(g)(c[None])[0], zone, mat)


def buttons(g, b, xs, ys, **kw):
    for x in xs:
        for y in ys: button(g, b, x * g.f.u, y, **kw)


# ------------------------------------------------------------------ collars and lapels
def collar(g, b, zone=0, mat='wool', stand=.03, fall=.05, spread=.012, a0=.5, a1=None, C=24, W=None, paint=None, point=0., thick=.004, up=False, flare=0., tip=0., lift=0., to=None, **kw):
    """A collar round the neck from angle a0 to its mirror. up=True stands it without a fall.
    `to` = (inner, outer) points in 3D that the left front end must meet (the gorge of a lapel)."""
    f = g.f; u = f.u; a1 = TAU - a0 if a1 is None else a1
    c = np.linspace(0, 1, C + 1)[None]; a = a0 + (a1 - a0) * c
    base = b._col(np.zeros_like(a), a) + [0, lift * u, 0]
    ctr = f.nc; rad = norm((base - ctr) * [1, 0, 1])
    endk = sstep(.22, 0, np.minimum(c, 1 - c))
    st = val(stand, c) * u + 0 * c; fl = val(fall, c) * u + 0 * c
    axis = norm(f.nax * [0, 1, .5])
    if up:
        t = np.linspace(0, 1, 6)[:, None, None]
        G = base - axis * .01 * u + axis * (st[..., None] + .01 * u) * t + rad * (flare * u * t ** 1.5 + .004 * u * np.sin(t * np.pi))
        G = G[::-1]
    else:
        st = st * (1 - .6 * endk) if to is not None else st
        top = base + axis * st[..., None] + rad * .003 * u
        # the fall lies back down over the shoulders: walk out along the cloth
        arc = (fl + spread * u) * (1 + point * 12 * endk)
        aa = a + (np.where(c < .5, -1, 1)) * tip * 8 * endk
        out = b._col(arc + 0 * a, aa); out, n2 = b.onto(out, .007 * u)
        if to is not None:
            k = sstep(.3, 0, np.minimum(c, 1 - c))[..., None]; sg = np.where(c < .5, 1, -1)[..., None] * [1, 1, 1] * [1, 0, 0] + [0, 1, 1]
            ti, to_ = np.asarray(to[0]) * sg, np.asarray(to[1]) * sg
            base = mix(base, ti, k); top = mix(top, ti + [0, .004 * u, .002 * u], k); out = mix(out, to_, k)
            out, n2 = b.onto(out, .007 * u)
        mid = mix(top, out, .5) + n2 * .006 * u + rad * .004 * u
        mid2, _ = b.onto(mid, .008 * u); mid = np.where((b.depth(mid) < .008 * u)[..., None], mid2, mid)
        roll = top + rad * .007 * u
        G = np.concatenate([out, mix(out, mid, .5), mid, mix(mid, roll, .6), roll + axis * .002 * u, top + axis * .004 * u - rad * .001 * u,
                            mix(top, base, .5) - rad * .003 * u, base - rad * .003 * u - axis * .012 * u])
    G = gsmooth(G, 1, .3, axes=(1,))
    W = W or (lambda p: trunk_w(f, p, arms=0, neck=.3))
    return g.shell(G, W, zone, mat, thick * u, edges='tblr' if up else 'tlr', out=ctr - [0, .12 * u, 0] if not up else ctr, paint=paint, lip=.01 if not up else .03, **kw)


def shirt_collar(g, b, zone=0, mat='cotton', stand=.024, fall=.034, point=.03, gap=.06, spread=.5, C=28, W=None, paint=None, soft=0., kind='point'):
    """A turned-down shirt collar: a band hugging the neck and a leaf folded over it, drawn out to points at the front.
    gap opens the fronts (radians); soft lets it lie flatter and looser."""
    f = g.f; u = f.u; W = W or (lambda p: trunk_w(f, p, arms=0, neck=.3))
    axis = norm(f.nax * [0, 1, .7])
    C = max(C, 40)
    c = np.linspace(0, 1, C + 1)[None]; c = c - .5 * np.sin(c * TAU) / TAU   # closer samples toward the points
    e = np.minimum(c, 1 - c) * 2   # 0 at the front ends, 1 at the back
    sg = np.where(c < .5, 1., -1.)
    shut = gap < .1
    st = stand * u * (1 - .3 * sstep(.5, 0, e)) * (1 - .4 * soft)
    lean = lambda h: (.003 - .1 * np.maximum(h, 0) / u) * u   # the band leans in toward the neck as it rises
    # band, seen from inside and out
    gb = -.04 if shut else gap
    a = gb + (TAU - 2 * gb) * c
    t = np.linspace(0, 1, 4)[:, None]; h = mix(st, -.014 * u, t)
    B = f.collar(a + 0 * t, h, lean(h) + .002 * u)
    g.grid(B, W, zone, mat, out=f.nc, dens=.4)
    g.grid(f.collar(a + 0 * t, h, lean(h) + .0012 * u), W, zone, mat, out=f.nc, flip=True, dens=.4, ao=.85).occ = False
    # leaf
    a0 = .05 if shut else gap + .08
    a = a0 + (TAU - 2 * a0) * c
    if kind == 'round':
        pk = .55 * np.sin(np.clip(1 - e / .4, 0, 1) * np.pi * .85) ** .8; ao = a + sg * spread * .3 * pk
    else:
        pk = np.clip(1 - e / .34, 0, 1) ** 1.1; ao = a + sg * spread * .8 * pk
    L = fall * u + point * u * pk
    top = f.collar(a, st + .002 * u, lean(st) + .003 * u)
    # find where the leaf's edge comes to rest on the shoulders
    out = b._col(np.maximum(L - st * .6, .012 * u) + .004 * u + 0 * a, ao)
    out, n2 = b.onto(out, (.005 + .003 * soft) * u + .003 * u * pk)
    rad = norm((top - f.nc) * [1, 0, 1])
    roll = top + rad * .005 * u - axis * .002 * u
    mid = mix(roll, out, .4) + rad * .006 * u + n2 * .002 * u
    m2, _ = b.onto(mid, .007 * u); mid = np.where((b.depth(mid) < .007 * u)[..., None], m2, mid)
    # a quadratic sweep from the roll down to the edge
    w = np.linspace(1, 0, 6)[:, None, None]
    G = (1 - w) ** 2 * roll + 2 * w * (1 - w) * (mid + (mid - mix(roll, out, .5)) * .6) + w ** 2 * out
    for i in range(3):
        q, _ = b.onto(G[i], .004 * u); G[i] = np.where((b.depth(G[i]) < .004 * u)[..., None], q, G[i])
    G = np.concatenate([G, top + axis * .0025 * u + rad * .002 * u, top - rad * .0015 * u - axis * .002 * u])
    G = gsmooth(G, 2, .3, axes=(1,), fix=np.broadcast_to(e < .005, G.shape[:2]))
    return g.shell(G, W, zone, mat, .002 * u, edges='tlr', out=f.nc - [0, .12 * u, 0], paint=paint, lip=.006)


def lapels(g, b, y0, y1, w0=.0, w1=.06, width=.075, zone=0, mat='wool', kind='notch', thick=.004, paint=None, roll=.007, **kw):
    """Turned-back fronts. The roll line runs from (w0, y0) at the top button up to (w1, y1) at the gorge."""
    u = g.f.u; n = 12; t = np.linspace(0, 1, n)   # 0 at the gorge, 1 at the button
    inner = np.stack([mix(w1, w0, t) * u, mix(y1, y0, t)], 1)
    d = norm(inner[-1] - inner[0]); perp = np.array([-d[1], d[0]])
    if perp[0] < 0: perp = -perp
    if kind == 'shawl': prof = np.interp(t, [0, .3, .7, 1], [.7, 1, .6, .02]); rise = [.02, .004, 0]
    elif kind == 'peak': prof = np.interp(t, [0, .06, .5, 1], [1.1, 1.05, .65, .02]); rise = [.04, .012, 0]
    elif kind == 'wide': prof = np.interp(t, [0, .12, .55, 1], [.85, 1.1, .75, .02]); rise = [-.005, 0, 0]
    else: prof = np.interp(t, [0, .1, .5, 1], [.72, 1, .65, .02]); rise = [-.018, -.004, 0]
    outer = inner + perp * (prof * width * u)[:, None]
    outer[:, 1] += np.interp(t, [0, .25, 1], rise) * u
    P2 = strip(inner, outer, 5)
    p = patch(g, b, P2, zone, mat, .004, thick, paint=paint, lift=lambda t, c: roll * (1 - c) ** 2 * (1 - .7 * t) + .002 * c * (1 - t), mirror=True, edges='trl', **kw)
    g.gorge = (p.G[0, 0].copy(), p.G[0, -1].copy() if kind == 'shawl' else mix(p.G[0, 0], p.G[0, -1], .8 if kind != 'peak' else .7))
    return p


def ribbon(g, path, w, zone=0, mat='wool', W=None, nrm=None, thick=.003, paint=None, **kw):
    """A flat strap along a path, lying against the surface whose normal is nrm."""
    path = np.asarray(path, float); d = norm(np.gradient(path, axis=0)); nrm = np.broadcast_to(nrm, path.shape)
    side = norm(np.cross(d, nrm)); w = np.broadcast_to(w, (len(path),))[:, None, None] * g.f.u
    s = np.linspace(-.5, .5, 3)[None, :, None]
    G = path[:, None] + side[:, None] * s * w + nrm[:, None] * (1 - 4 * s ** 2) * .0015
    return g.shell(G, W or wfn(g), zone, mat, thick * g.f.u, edges='lr', out=path[:, None] - nrm[:, None] * .1, paint=paint, lip=.003, **kw)


def over_shoulder(b, x, y0, y1, off=.004, n=24, x1=None):
    """Path from the front at height y0, over the shoulder at x, down the back to y1."""
    x1 = x if x1 is None else x1
    fr = b.front(np.full(8, x), np.linspace(y0, b.f.y0 + .1 * b.u, 8)); bk = b.front(np.full(8, x1), np.linspace(b.f.y0 + .1 * b.u, y1, 8), 0, True)
    c = np.array([x, b.f.y0, b.f.cz]); an = np.linspace(.6, np.pi - .6, 9)
    mid = np.stack([np.linspace(x, x1, 9), c[1] + np.sin(an) * .2 * b.u, c[2] + np.cos(an) * .2 * b.u], 1)
    P = spline(np.concatenate([fr, mid[1:-1], bk]), n)
    for _ in range(3):
        P, N = b.onto(P, off * b.u); P[1:-1] = (P[:-2] + 2 * P[1:-1] + P[2:]) / 4
    return b.onto(P, off * b.u)
