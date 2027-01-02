"""Quadruped bodies: barrel, neck, legs, hooves, tails, long ears and equine heads."""
import math
import numpy as np
from char import *
from paints import *
from parts import *
from hair import *


def zloft(c, rows, **kw):
    """Loft along +Z. rows: (z, halfwidth, ytop, ybot[, e])."""
    secs = []
    for r in rows:
        z, w, yt, yb = r[:4]; cy = (yt + yb) / 2
        # local y -> +z, local +z -> -y  (rotation of +90 about x maps y to z and z to -y)
        secs.append((z, w, cy - yb, yt - cy, -cy, 0, r[4] if len(r) > 4 else 2.0))
    return c.loft(secs, rot=(90, 0, 0), **kw)


def aloft(c, o, d, rows, **kw):
    """Loft along direction d (in the YZ plane) from o. rows: (s, halfwidth, front, back[, e]); front is the side toward +Z/+Y (d x ... )."""
    d = norm(d); ang = math.degrees(math.atan2(d[2], d[1]))   # rotation about x taking +y to d
    secs = [(r[0], r[1], r[2], r[3], r[5] if len(r) > 5 else 0, 0, r[4] if len(r) > 4 else 2.0) for r in rows]
    return c.loft(secs, c=tuple(o), rot=(ang, 0, 0), **kw)


class Quad:
    def __init__(self, H, J):
        self.H = H; self.sk = Skel('quad', H / 1.45)
        for n, p in J.items(): self.sk.set(n, p)
        self.clay = Clay(); self.torso = Clay(); self.limbs = {}; self.helpers = []

    def __getitem__(self, n): return self.sk[n if n in self.sk.pos else n + '_l']

    def trunk(self, fn):
        for c in (self.clay, self.torso): fn(c)

    def blob(self, bone, c, r, rot=None, k=0.04):
        self.clay.ell(c, r, rot, k=k, tag=bone + '_l', sym=True)

    def seg(self, a, b, radii, k=0.03, flat=None, ext=0.0, off=(0, 0, 0), bulge=None, p0=None, p1=None):
        A_, B_ = (self[a] if p0 is None else A(p0)) + A(off), (self[b] if p1 is None else A(p1)) + A(off); radii = np.atleast_1d(np.asarray(radii, float))
        t = np.linspace(0, 1, len(radii)); P = A_ + (B_ - A_) * t[:, None]
        if bulge is not None: P = P + np.outer(np.sin(np.pi * t), bulge)
        tag = a + '_l'
        if flat is None: self.clay.tube(P, radii, n=3, k=k, tag=tag, sym=True)
        else:
            R = frame(B_ - A_, (0, 0, 1)); loc = (P - A_) @ R; loc[:, 0] /= flat[0]; loc[:, 1] /= flat[1]
            self.clay.tube(loc, radii, n=3, k=k, tag=tag, sym=True, scale=(flat[0], flat[1], 1), c=A_, rot=R)
        self.limbs[a] = (A_, B_, radii)

    def mesh(self, h=None, tris=9000, soft=None):
        h = h or self.H / 200
        m = self.clay.mesh(h, tris=tris).largest(); self.m = m
        self.weigh(m, soft); self._bvh = m.bvh(); return m

    def weigh(self, m, soft=None, it=10):
        sk = self.sk; soft = soft or self.H * 0.02
        names = ['hips', 'spine', 'chest', 'upperchest', 'neck', 'neck2', 'head']
        P = np.array([self[n] for n in names]); P = np.vstack([P, P[-1] + (P[-1] - P[-2]) * 0.6])
        # parameter along the spine polyline
        seg = np.diff(P, axis=0); L = np.linalg.norm(seg, axis=1); cum = np.concatenate([[0], np.cumsum(L)])
        best = np.full(len(m.v), 1e9); s = np.zeros(len(m.v))
        for i in range(len(seg)):
            t = ((m.v - P[i]) @ seg[i]) / L[i] ** 2; tc = np.clip(t, -1 if i == 0 else 0, 1)
            d = np.linalg.norm(m.v - (P[i] + tc[:, None] * seg[i]), axis=1); u = d < best; best[u] = d[u]; s[u] = cum[i] + tc[u] * L[i]
        cs = cum[:-1] + L * 0.5; cs[0] = 0; cs[-1] = cum[-2] + L[-1] * 0.3
        tmp = Mesh(m.v, m.f); sk.along(tmp, names, s, cs); W = tmp.w.astype(float)
        if self.clay.tags:
            D = self.clay.tagdist(m.v); tags = sorted(self.clay.tags, key=self.clay.tags.get)
            dt = self.torso.d(m.v)
            allD = np.hstack([dt[:, None], D]); E = np.exp(-(allD - allD.min(1, keepdims=True)) / soft); E /= E.sum(1, keepdims=True)
            W *= E[:, :1]
            for j, n in enumerate(tags): W[:, sk.idx[n]] += E[:, j + 1]
        if it: W = m.smoothed(it, 0.5, 0, None, W)
        m.w = (W / W.sum(1, keepdims=True)).astype(np.float32); return m

    def bind(self, m, it=3): return self.sk.transfer(m, self.m, it, self._bvh)

    def top(self, z, x=0.0):
        z = np.atleast_1d(np.asarray(z, float)); O = np.stack([np.full(len(z), x), np.full(len(z), 5.0), z], 1)
        return self.clay.hit(O, np.tile([0, -1., 0], (len(z), 1)), 6)


def hoof(q, bone, r=0.06, h=0.08, seg=14):
    p = q[bone]; c = A(p[0], 0, p[2] + r * 0.15)
    prof = [(0.001, 0.0), (r * 0.95, 0.0), (r * 1.05, h * 0.08), (r * 0.98, h * 0.5), (r * 0.82, h * 0.95), (r * 0.6, h * 1.1), (0.001, h * 1.15)]
    m = lathe(prof, seg); m.v[:, 2] *= 1.12; m.v[:, 2] -= m.v[:, 1] * 0.25; m.normals(); m.move(c)
    q.sk.rigid(m, bone + '_l'); return m


def long_ear(base, d, L, w, face=(0.3, 0, 1), th=0.3, n=14, seg=12, bend=(0, 0, 0), shape=None, cup=0.6):
    """Leaf-shaped cupped ear. 'inner' marks the hollow side, 't' runs root to tip, 'x' across."""
    base, d = A(base), norm(d); t = np.linspace(0, 1, n)
    P = base - d * L * 0.06 + np.outer(t * L * 1.06, d) + np.outer(t ** 2, bend)
    T, B, N = frames_along(P, face)
    W = w * (pchip(shape, t) if shape else pchip([(0, 0.55), (0.15, 0.8), (0.45, 1.0), (0.75, 0.8), (0.93, 0.4), (1, 0.03)], t))
    a = np.linspace(0, 2 * np.pi, seg, endpoint=False); ca, sa = np.cos(a), np.sin(a)
    # crescent cross-section: outer back (sa<0) bulges, inner (sa>0) is hollow
    G = np.zeros((n, seg, 3))
    for i in range(n):
        ww = W[i]; depth = ww * cup * (1 - 0.6 * t[i]); thick = max(ww * th, w * 0.06)
        yy = np.where(sa > 0, (ca ** 2 - 0.6) * depth + thick * 0.25 * sa, (ca ** 2 - 0.6) * depth - thick * np.sqrt(np.maximum(1 - ca ** 2, 0)) - thick * 0.1)
        G[i] = P[i] + np.outer(ca * ww, B[i]) + np.outer(yy, N[i])
    m = grid(G, close_u=True)
    # check orientation on the back side
    k = int(seg * 0.75); i = n // 2
    if m.n[i * seg + k] @ N[i] > 0: m.flip()
    per = lambda X: np.concatenate([X.ravel(), X[:, 0]])
    m.a['t'] = per(np.repeat(t[:, None], seg, 1)); m.a['inner'] = per(np.repeat(((sa > 0.05) * 1.0)[None] * (1 - np.abs(ca)[None] ** 4), n, 0)); m.a['ex'] = per(np.repeat(np.abs(ca)[None], n, 0))
    return m, P


class GuideChart(Chart):
    """Chart backed by a sampled grid of surface points G[b, a] (a from -pi to pi, last column repeats the first)."""

    def __init__(self, clay, G, R, length=None):
        self.clay, self.R, self.spread, self.tmax = clay, R, 0.0, R * 5
        self.G = G = np.asarray(G, float); self.nb, self.na = G.shape[0] - 1, G.shape[1] - 1
        if length is None: length = float(np.linalg.norm(np.diff(G[:, self.na // 2], axis=0), axis=1).sum())
        self.b0, self.b1 = 0.0, length; self.amax = math.pi * R; self._tree = None; self.front_tilt = None

    def hit(self, a, b, clay=None):
        a, b = np.broadcast_arrays(np.asarray(a, float), np.asarray(b, float))
        u = ((a / self.amax + 1) * 0.5 % 1.0) * self.na; u = np.where(a >= self.amax - 1e-12, self.na, u)
        v = np.clip((b - self.b0) / (self.b1 - self.b0), 0, 1) * self.nb
        i = np.minimum(u.astype(int), self.na - 1); j = np.minimum(v.astype(int), self.nb - 1); fu = (u - i)[..., None]; fv = (v - j)[..., None]
        G = self.G
        return (G[j, i] * (1 - fu) + G[j, i + 1] * fu) * (1 - fv) + (G[j + 1, i] * (1 - fu) + G[j + 1, i + 1] * fu) * fv

    def ray(self, a, b):
        p = self.hit(a, b); return p, self.clay.n(p.reshape(-1, 3), 0.002).reshape(p.shape)

    def level(self, line, span=0.25):
        """Shift rows so that the half line (centre to corner) lies on one row."""
        ab = self.inv(line); b0 = ab[0, 1]; L = self.b1
        aa = np.linspace(0, self.amax, self.na // 2 + 1)
        sh = np.interp(aa, ab[:, 0], ab[:, 1] - b0) * (1 - sstep(ab[-1, 0], ab[-1, 0] + self.amax * 0.5, aa))
        sh = np.concatenate([sh[:0:-1], sh])
        bb = np.linspace(0, L, self.nb + 1)[:, None]
        w = 1 - sstep(0, span * L, np.abs(bb - b0))
        A_, _ = np.meshgrid(np.linspace(-self.amax, self.amax, self.na + 1), bb[:, 0])
        self.G = self.hit(A_, bb + sh[None] * w); self._tree = None


def loft_chart(clay, rows, R, nb=200, na=192, tmax=1.5, top=None, relax=0):
    """Chart for arbitrary heads from explicit rows. Each row: (s, front, side, back[, core_f, core_b]) with s in 0..1;
    front/side/back are points near the surface on the left half. Rays leave the core segment through a smooth
    curve joining the three points, and columns are spaced by arc length."""
    from scipy.interpolate import PchipInterpolator
    S = np.array([r[0] for r in rows], float)
    def col(i, dflt=None):
        return np.array([A(r[i]) if len(r) > i and r[i] is not None else dflt(r) for r in rows])
    Fm, Sm, Bm = col(1), col(2), col(3)
    mid = lambda r: (A(r[1]) + A(r[3])) / 2 * A(0, 1, 1)
    Cf = col(4, lambda r: lerp(mid(r), A(r[1]) * A(0, 1, 1), 0.6)); Cb = col(5, lambda r: lerp(mid(r), A(r[3]) * A(0, 1, 1), 0.6))
    q = np.linspace(S[0], S[-1], nb + 1)
    I = lambda X: PchipInterpolator(S, X, axis=0)(q)
    Fm, Sm, Bm, Cf, Cb = map(I, (Fm, Sm, Bm, Cf, Cb))
    M = 160; u = np.linspace(0, 1, M + 1)
    # superelliptic-ish path through F, S, B
    ang = u * np.pi; ca, sa = np.cos(ang), np.sin(ang)
    G = np.zeros((nb + 1, na + 1, 3)); half = na // 2
    O_all, D_all = [], []
    for j in range(nb + 1):
        f, sd, b = Fm[j], Sm[j], Bm[j]
        axis_pt = f + (b - f) * np.clip(((sd - f) * A(0, 1, 1)) @ ((b - f) * A(0, 1, 1)) / max(((b - f) ** 2).sum(), 1e-12), 0.05, 0.95)
        axis_pt = axis_pt * A(0, 1, 1)
        wf = np.where(ca > 0, ca, 0)[:, None]; wb = np.where(ca < 0, -ca, 0)[:, None]
        # blend: centre of the row under the side point
        e = 0.8
        wf2 = np.abs(wf) ** e; wb2 = np.abs(wb) ** e; ws = np.abs(sa)[:, None] ** e
        T = axis_pt + (f - axis_pt) * wf2 + (b - axis_pt) * wb2 + (sd - axis_pt) * ws
        seg = Cb[j] - Cf[j]; L2 = max(seg @ seg, 1e-12)
        t = np.clip(((T - Cf[j]) @ seg) / L2, 0, 1); O = Cf[j] + t[:, None] * seg
        O_all.append(O); D_all.append(norm(T - O))
    O_all = np.array(O_all); D_all = np.array(D_all)
    t = clay.cast(O_all.reshape(-1, 3), D_all.reshape(-1, 3), tmax, mode=1).reshape(nb + 1, M + 1)
    bad = t < 0
    if bad.any(): print('loft_chart: missed rays', bad.sum(), np.unique(np.where(bad)[0])[:10])
    t[bad] = R * 0.3
    H = O_all + D_all * t[..., None]
    for j in range(nb + 1):
        L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(H[j], axis=0), axis=1))])
        if L[-1] < 1e-6: P = np.repeat(H[j, :1], half + 1, 0)
        else:
            # mix arc length with the raw parameter for stability
            par = lerp(u, L / L[-1], 0.85); P = np.stack([np.interp(np.linspace(0, 1, half + 1), par, H[j, :, c]) for c in range(3)], 1)
        G[j, half:] = P; G[j, :half] = P[:0:-1] * A(-1, 1, 1)
    if top is not None: G[-1] = A(top)
    return GuideChart(clay, G, R)


class Axis:
    """Frame along a muzzle: at(s, f, x) with s metres down the muzzle and f metres out of the bridge."""
    def __init__(self, deg, o=(0, 0, 0)):
        a = math.radians(deg); self.deg = deg; self.o = A(o)
        self.d = A(0, -math.sin(a), math.cos(a)); self.f = A(0, math.cos(a), math.sin(a))
        self.R = np.stack([A(1, 0, 0), self.f, self.d], 1)        # columns: x, f, d
        self.Ry = np.stack([A(1, 0, 0), self.d, self.f], 1)       # for lofts along d with front = f
        if np.linalg.det(self.Ry) < 0: self.Ry[:, 0] *= -1
    def __call__(self, s, f=0.0, x=0.0): return self.o + self.d * s + self.f * f + A(x, 0, 0)
    def S(self, P): return (np.asarray(P) - self.o) @ self.d
    def F(self, P): return (np.asarray(P) - self.o) @ self.f
    def loft(self, c, rows, e=2.2, **kw):
        """rows: (s, halfwidth, front, back[, e]) with front/back as signed f coordinates."""
        return c.loft([(r[0], r[1], (r[2] - r[3]) / 2, (r[2] - r[3]) / 2, (r[2] + r[3]) / 2, 0, r[4] if len(r) > 4 else e) for r in rows], c=tuple(self.o), rot=self.Ry, **kw)
    def ell(self, c, s, f, x, r, tilt=0.0, **kw):
        """r: (half x, half f, half s)."""
        R = self.R @ rotm(tilt, 0, 0) if tilt else self.R
        return c.ell(self(s, f, x), r, R, **kw)


def equine_chart(c, at, L, mf, dep, fr, neck, crown, R=0.13, eye_y=0.0, back=0.16, nk=(0.62, 0.45), W=0.15):
    """Rows for an equine head with a neck stub. at: Axis; L: s of the muzzle tip; mf: f of the mouth line;
    dep: f of the jaw underside; fr: f of the bridge; neck: (top centre, bottom centre); crown: top point."""
    n0, n1 = A(neck[0]), A(neck[1]); nd = norm(n1 - n0); nf = norm(np.cross(A(1, 0, 0), -nd)); crown = A(crown)
    def nrow(s, t, r=0.25):
        o = lerp(n0, n1, t); return (s, o + nf * r, o + A(r, 0, 0), o - nf * r, o + nf * 0.03, o - nf * 0.03)
    # back points travel from the nape up to the crown
    nb_ = lerp(n0, n1, nk[1]) - nf * 0.25; cb = lerp(n0, n1, nk[1]) - nf * 0.03
    ctop = crown - A(0, 0.07, 0)
    def B(t):   # t 0..1 from nape to crown, bulging backward
        p = lerp(nb_, crown - A(0, -0.05, 0.10), t); return p - A(0, 0, 0.06 * math.sin(math.pi * t))
    def C(t): return lerp(cb, ctop - A(0, 0.02, 0.03), t)
    mid = (fr + dep) / 2; k = L / 0.43; X = W * 1.2
    rows = [nrow(0.00, nk[0]), nrow(0.08, nk[1]),
            (0.16, at(L * 0.42, dep - 0.05), at(L * 0.15, dep + 0.02, X), B(0.15), at(L * 0.30, dep + 0.07), C(0.15)),
            (0.24, at(L * 0.70, dep - 0.03), at(L * 0.40, dep + 0.05, X), B(0.28), at(L * 0.60, dep + 0.08), C(0.28)),
            (0.31, at(L * 0.95, lerp(dep, mf, 0.45)), at(L * 0.56, lerp(dep, mf, 0.7), X), B(0.38), at(L * 0.77, lerp(dep, mf, 0.7)), C(0.38)),
            (0.38, at(L * 1.08, mf), at(L * 0.60, mf, X), B(0.46), at(L * 0.80, mf), C(0.46)),
            (0.46, at(L * 1.08, lerp(mf, fr, 0.5)), at(L * 0.58, lerp(mf, fr, 0.28), X), B(0.54), at(L * 0.80, lerp(mf, fr, 0.35)), C(0.54)),
            (0.54, at(L * 0.84, fr + 0.04), at(L * 0.50, lerp(mf, fr, 0.42), X), B(0.62), at(L * 0.72, lerp(mf, fr, 0.55)), C(0.62)),
            (0.62, at(L * 0.56, fr + 0.04), at(L * 0.37, lerp(mf, fr, 0.45), X), B(0.70), at(L * 0.50, lerp(mf, fr, 0.5)), C(0.70)),
            (0.70, A(0, eye_y - 0.075 * k, 0.22), A(X, eye_y - 0.08 * k, 0.03), B(0.78), A(0, eye_y - 0.09 * k, 0.06), C(0.78)),
            (0.78, A(0, eye_y, 0.22), A(X, eye_y - 0.005, 0.0), B(0.86), A(0, eye_y - 0.01, 0.02), C(0.86)),
            (0.86, A(0, eye_y + 0.07 * k, 0.20), A(X, eye_y + 0.06 * k, -0.02), B(0.93), lerp(A(0, eye_y + 0.03, 0.0), ctop, 0.3), C(0.93)),
            (0.93, crown + A(0, 0.05, 0.09), crown + A(0.12, 0.03, 0), crown + A(0, 0.04, -0.08), ctop + A(0, 0, 0.01), ctop - A(0, 0, 0.02)),
            (1.00, crown + A(0, 0.1, 0.001), crown + A(0.001, 0.1, 0), crown + A(0, 0.1, -0.001), ctop, ctop - A(0, 0, 0.0001))]
    return loft_chart(c, rows, R)


def ring_chart(c, rows, R=0.13, **kw):
    """loft_chart from simpler rows: (s, (fy, fz), (sx, sy, sz), (by, bz)[, inset]). Core points sit inset from front and back."""
    out = []
    for r in rows:
        s, F, S, B = r[:4]; ins = r[4] if len(r) > 4 else 0.22
        F = A(0, *F); B = A(0, *B); S = A(S)
        cf = A(r[5]) if len(r) > 5 else lerp(F, B, ins); cb = A(r[6]) if len(r) > 6 else lerp(B, F, ins)
        if len(r) <= 5 and np.linalg.norm(F - B) > 0.02:
            mid = (F + B) / 2; O = np.array([cf, mid, cb]); D_ = norm(np.array([F, S, B]) - O)
            t = c.cast(O, D_, 2.0, mode=1)
            if (t > 0).all():
                F, S, B = O + D_ * t[:, None]; cf, cb = lerp(F, B, ins), lerp(B, F, ins)
        out.append((s, F, S, B, cf, cb))
    return loft_chart(c, out, R, **kw)


def zipper(P, Q):
    """Triangles joining two closed loops given as point arrays. Returns faces indexing concat([P, Q])."""
    n, m = len(P), len(Q)
    def turn(X, c, ax):
        return (np.cross(X - c, np.roll(X, -1, 0) - c) @ ax).sum()
    c = P.mean(0); ax = norm(Q.mean(0) - c)
    qi = np.arange(m)
    if turn(P, c, ax) * turn(Q, c, ax) < 0: qi = qi[::-1]
    k = np.argmin(np.linalg.norm(Q[qi] - P[0], axis=1)); qi = np.roll(qi, -k)
    def par(X):
        d = np.linalg.norm(np.roll(X, -1, 0) - X, axis=1); return np.concatenate([[0], np.cumsum(d)]) / d.sum()
    tp, tq = par(P), par(Q[qi]); F = []; i = j = 0
    while i < n or j < m:
        a, b = i % n, n + qi[j % m]
        if j >= m or (i < n and tp[i + 1] <= tq[j + 1]): F.append((a, (i + 1) % n, b)); i += 1
        else: F.append((a, n + qi[(j + 1) % m], b)); j += 1
    return np.array(F)


def join_neck(q, fp, nw, gap=0.05, rows=4, clay=None, reach=None, blend=0.12, axis=None, proj=True):
    """Cut the body mesh across the neck and bridge it to the head's open ring. Normals near the seam come from
    the shared clay so the join is invisible. Returns the joined body mesh."""
    clay = clay or q.clay
    P, N, W = fp.neck_ring(nw)
    cP = P.mean(0)
    if axis is None:
        axis = np.linalg.svd(P - cP)[2][2]
        if axis @ (fp.W(fp.h.m.v.mean(0)) - cP) < 0: axis = -axis
    else: axis = norm(axis)
    cut = cP - axis * gap
    body = q.m.copy(); rel = body.v - cut; h = rel @ axis
    rad = np.linalg.norm(rel - np.outer(h, axis), axis=1)
    s = -h if reach is None else np.where(rad > reach, 1.0, -h)
    body = clip(body, s).largest(0.2)
    L = min(loops(body), key=lambda l: np.linalg.norm(body.v[l].mean(0) - cut))
    Q = body.v[L]; cQ = Q.mean(0); F3 = frame(axis)
    ang = lambda X, c: np.arctan2((X - c) @ F3[:, 1], (X - c) @ F3[:, 0])
    aP, aQ = ang(P, cP), ang(Q, cQ); o = np.argsort(aQ)
    aa = np.concatenate([aQ[o] - 2 * np.pi, aQ[o], aQ[o] + 2 * np.pi]); QQ = np.vstack([Q[o]] * 3)
    T = np.stack([np.interp(aP, aa, QQ[:, i]) for i in range(3)], 1)
    rings = [P] + [(clay.project(lerp(P, T, r / (rows + 1)), it=6, h=0.002) if proj else lerp(P, T, r / (rows + 1))) for r in range(1, rows + 1)]
    k = len(P); V = np.vstack(rings); F = []
    for r in range(rows): F += ring_mesh([np.arange(k) + r * k, np.arange(k) + (r + 1) * k])
    nb = len(body.v)
    Z = zipper(rings[-1], Q); Z = np.where(Z < k, Z + nb + rows * k, L[np.maximum(Z - k, 0)])
    F = np.vstack([np.array(F) + nb, Z]); allV = np.vstack([body.v, V])
    fn = np.cross(allV[F[:, 1]] - allV[F[:, 0]], allV[F[:, 2]] - allV[F[:, 0]]); cen = allV[F].mean(1) - (cP + cQ) / 2
    if (fn * cen).sum() < 0: F = F[:, ::-1]
    out = Mesh(allV, np.vstack([body.f, F]))
    w = np.zeros(len(allV)); w[nb + k:] = 1; w[L] = 0.5
    for _ in range(4):
        S = out.smoothed(2, 0.5, 0, w); act = w > 0
        if proj: S[act] = clay.project(S[act], it=3, h=0.002)
        out.v = S
    out.normals(); out.n = clay.n(out.v, 0.004)
    # head normals near the seam follow the same field
    for part in fp.parts:
        m = part[0]
        if 'lp' in m.a and m.meta.get('keepuv'):
            Pw = fp.W(m.v); f = sstep(blend, 0.0, (Pw - cP) @ axis) * (m.a['bag'] == 0)
            sel = f > 0
            if sel.any(): m.n[sel] = norm(lerp(m.n[sel], clay.n(Pw[sel], 0.004) @ fp.R, f[sel][:, None]))
    tmp = Mesh(V, np.zeros((0, 3))); q.weigh(tmp, it=0)
    t = sstep(0, 1, np.repeat(np.arange(rows + 1) / (rows + 1), k))[:, None]
    out.meta['joined'] = True; q.seam_y = float(P[:, 1].min())
    out.w = np.vstack([q.sk.fit(body.w), np.tile(q.sk.fit(W), (rows + 1, 1)) * (1 - t) + q.sk.fit(tmp.w) * t]).astype(np.float32)
    return out


def fur_uv(P):
    """Shared detail coordinates for coats, continuous across the neck seam. Strands run down and back."""
    P = np.asarray(P); return np.stack([P[:, 2] * 0.8 + np.abs(P[:, 0]) * 0.6 + P[:, 1] * 0.3, -P[:, 1] + np.abs(P[:, 0]) * 0.8 - P[:, 2] * 0.3], 1)


def skin_part(fp):
    return next(p for p in fp.parts if p[2] == 'skin')


def quad_sockets(q, fp, top, s1=0.05, s2=-0.30):
    sk = q.sk
    for n, b, z in (('saddle', 'spine', s1), ('saddle2', 'hips', s2), ('back', 'spine', (s1 + s2) / 2)):
        p = q.top(z)[0]; sk.sock(n, b, p - A(0, 0.01, 0))
    m = fp.W(fp.h.mouth_c)
    for n in ('mouth', 'hand_l', 'hand_r'): sk.sock(n, 'head', m)
    sk.sock('head', 'head', top)


def spring_follow(sk, bones, pts, kind, prefix, **kw):
    """Spring chain riding on an animated chain: each link follows its animated bone. Returns helper names."""
    fol = [[[b, 1.0]] for b in bones]
    ch = sk.chain(prefix, sk.parent[bones[0]], pts, k='spring', s=kind, **kw)
    for i, (n, f) in enumerate(zip(ch, fol)): sk.helpers[n] = dict(sk.helpers[n], **{('track' if i else 'follow'): f})
    return ch


def bind_path(sk, m, bones, pts, root=None):
    """Weights along a polyline through the joints `pts` (len(bones)+1 points)."""
    from scipy.spatial import cKDTree
    pts = np.asarray(pts, float); Q = resample(pts, 200); _, i = cKDTree(Q).query(m.v); t = i / 199
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]); L /= L[-1]
    mids = list((L[:-1] + L[1:]) / 2)
    if root: sk.along(m, [root] + list(bones), t, [0.0] + mids)
    else: sk.along(m, list(bones), t, mids)
    return m


def quad_ears(q, lk, m, P, mat, kind='longEar', **kw):
    """Long ears on ear/ear2 with spring followers. m, P: left ear in world space."""
    sk = q.sk; pts = resample(P, 5)[[0, 2, 4]]
    sk.set('ear_l', pts[0]); sk.set('ear2_l', pts[1])
    for s, sf in ((1, '_l'), (-1, '_r')):
        X = A(s, 1, 1); g = m.copy() if s > 0 else m.mirrored()
        ch = spring_follow(sk, ['ear' + sf, 'ear2' + sf], pts * X, kind, 'earx' + sf + '_', ear=s, col=0, **kw)
        bind_path(sk, g, ch, pts * X, root='head')
        lk.add(g, mat, name='ear')


def quad_tail(q, lk, parts, P, kind='tail', **kw):
    """parts: [(mesh, mat, group)] along path P (world)."""
    sk = q.sk; pts = resample(P, 4)
    for i in range(3): sk.set(f'tail{i + 1}', pts[i])
    ch = spring_follow(sk, ['tail1', 'tail2', 'tail3'], pts, kind, 'tailx', col=0, **kw)
    for m, mat, g in parts:
        bind_path(sk, m, ch, pts, root='hips'); lk.add(m, mat, group=g, name='tail')
    return ch


def tuft(P, w, n=9, spread=1.0, seed=0, up=(0, 0, -1), th=0.6, cards=0, prof=None):
    """A bundle of locks around a path. Returns (locks, cards)."""
    rng = np.random.default_rng(seed); P = np.asarray(P, float); T, B, N = frames_along(P, up); t = np.linspace(0, 1, len(P))[:, None]
    L, C = [], []
    for i in range(n + cards):
        a = i * 2.4 + rng.uniform(0, 1); o = B * math.cos(a) + N * math.sin(a); r = w * spread * rng.uniform(0.3, 1.0)
        env = np.sin(np.pi * np.clip(t * 0.9 + 0.05, 0, 1)) ** 0.7
        Q = P + o * r * (0.3 + env) + rng.normal(0, w * 0.15, 3) * t
        if i < n: L.append(lock(Q, w * 0.55, w * 0.55 * th, up=o, taper=(0.5, 1.0, 0.05), seed=rng.random(), prof=prof))
        else: C.append(card(Q + o * w * 0.3, w * 0.6, up=o, seed=rng.random()))
    return groom_merge(L), (cards_merge(C) if C else None)


def crest(clay, pts, d, n=20):
    """Points and normals on the clay hit by rays travelling along d toward pts."""
    P = curve(pts, n); d = norm(d); D_ = np.tile(d, (n, 1)); Q = clay.hit(P - d * 1.0, D_, 2.0)
    return Q, clay.n(Q, 0.004)


def fur_mat(col, paint=(), p1=1.0, rough=0.8, **kw):
    return M('fur', col, rough, list(paint), p1=p1, **kw)


def strands(d=(0, 1, 0), f=220, amt=0.10, h=0.0006, stretch=0.12):
    """Directional streaking for fur."""
    d = norm(d)
    def fn(t):
        a = t.P @ d; Q = t.P - np.outer(a, d) * (1 - stretch)
        n = fbm(Q, f, 2, 21); t.mul(1 + amt * n); t.h = t.h + n * h
    return fn


def nostril(c, p, d, L=0.03, w=0.012, depth=0.02, curl=0.5):
    """Carve a comma-shaped nostril near p, running along d. Returns a mask function f(Q)->0..1."""
    p = c.project([A(p)], it=20)[0]; n = c.n(p[None], 0.004)[0]; d = norm(A(d) - n * (A(d) @ n)); b = np.cross(n, d)
    t = np.linspace(-1, 1, 7); P = p + np.outer(t * L, d) + np.outer((t ** 2 - 0.4) * L * curl, b)
    P = c.project(P, it=10); r = w * np.interp(t, [-1, -0.5, 0.3, 1], [1.0, 1.15, 0.8, 0.4])
    c.tube(P + n * (w * 1.1 - depth), r, k=w * 0.8, mode='sub')
    from scipy.spatial import cKDTree
    Q = resample(P, 30); rr = np.interp(np.linspace(0, 6, 30), np.arange(7), r); tree = cKDTree(Q)
    def mask(X, k=1.0):
        dist, i = tree.query(X); return sstep(rr[i] * 1.5 * k, rr[i] * 0.7 * k, dist)
    mask.p, mask.n = p, n
    return mask


def muzzle_smile(r, lift=0.035, back=0.03, out=0.012, rad=0.11):
    """Extra pull of the mouth corners for long muzzles."""
    V = r.V; up, fw = r.h.mouth_up, -r.h.mouth_in; a = r.m.a
    deep = 1 - sstep(1, 4, a['bag'])
    for s, sf in ((1, 'L'), (-1, 'R')):
        c = r.corner * A(s, 1, 1); w = falloff(V, c, rad) * deep
        w = np.sqrt(w) * sstep(0.0, 0.5, V[:, 0] * s / abs(c[0]))
        r.add('smile' + sf, np.outer(w, up * lift - fw * back + A(s * out, 0, 0)))
        r.add('frown' + sf, np.outer(w, -up * lift * 0.6 + fw * back * 0.2))
        r.add('wide', np.outer(w, -fw * back * 0.6 + A(s * out, 0, 0)))
