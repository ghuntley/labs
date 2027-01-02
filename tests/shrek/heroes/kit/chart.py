"""A low-distortion 2D chart of the left half of a face, flattened from the real surface.
The midline lies on x = 0 with +y running up the face."""
import numpy as np, math
from scipy import sparse
from scipy.sparse.linalg import spsolve, lsqr
from scipy.sparse.csgraph import dijkstra, connected_components
from scipy.spatial import cKDTree
from sdf import A, unit, sstep
import geo


def clip_half(v, f, eps=1e-7):
    """Keep the x >= 0 side of a mesh, cutting triangles on the plane."""
    v = v.copy(); v[np.abs(v[:, 0]) < eps, 0] = 0
    side = np.sign(v[:, 0]); out_v = list(map(tuple, v)); cache = {}; F = []
    s3 = side[f]
    F = [tuple(t) for t in f[(s3 >= 0).all(1) & (s3 > 0).any(1)]]
    for t in f[(s3 > 0).any(1) & (s3 < 0).any(1)]:
        poly = []
        for i in range(3):
            a, b = int(t[i]), int(t[(i + 1) % 3])
            if side[a] >= 0: poly.append(a)
            if side[a] * side[b] < 0:
                k = (min(a, b), max(a, b))
                if k not in cache:
                    w = v[a, 0] / (v[a, 0] - v[b, 0]); p = v[a] + (v[b] - v[a]) * w; p[0] = 0
                    cache[k] = len(out_v); out_v.append(tuple(p))
                poly.append(cache[k])
        for i in range(1, len(poly) - 1): F.append((poly[0], poly[i], poly[i + 1]))
    V = np.array(out_v); F = np.array(F, np.int64)
    used, inv = np.unique(F, return_inverse=True)
    return V[used], inv.reshape(-1, 3)


def graph(v, f):
    e = np.unique(geo.edges_of(f), axis=0); w = np.linalg.norm(v[e[:, 0]] - v[e[:, 1]], axis=1) + 1e-12
    return sparse.coo_matrix((w, (e[:, 0], e[:, 1])), (len(v), len(v))).tocsr()


def lscm(v, f, pin_u, scale_hint=None):
    """Least squares conformal map. pin_u: {i: (u or None, v or None)}."""
    n = len(v); p0, p1, p2 = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]
    e1, e2 = p1 - p0, p2 - p0; l1 = np.linalg.norm(e1, axis=1) + 1e-15; x = e1 / l1[:, None]
    nn = np.cross(e1, e2); ar = np.linalg.norm(nn, axis=1); y = unit(np.cross(nn, e1))
    q = np.zeros((len(f), 3, 2)); q[:, 1, 0] = l1; q[:, 2, 0] = (e2 * x).sum(1); q[:, 2, 1] = (e2 * y).sum(1)
    return _lscm_solve(n, f, q, ar, pin_u)


def _lscm_solve(n, f, q, ar, pins):
    s = 1 / np.sqrt(np.maximum(ar, 1e-18))
    W = np.stack([q[:, 2] - q[:, 1], q[:, 0] - q[:, 2], q[:, 1] - q[:, 0]], 1) * s[:, None, None]
    m = len(f); r = np.repeat(np.arange(m), 3); c = f.ravel()
    wr, wi = W[..., 0].ravel(), W[..., 1].ravel()
    rows = np.concatenate([r, r, r + m, r + m]); cols = np.concatenate([c, c + n, c, c + n]); vals = np.concatenate([wr, -wi, wi, wr])
    M = sparse.coo_matrix((vals, (rows, cols)), (2 * m, 2 * n)).tocsc()
    fixed = np.zeros(2 * n, bool); val = np.zeros(2 * n)
    for i, (a, b) in pins.items():
        if a is not None: fixed[i] = True; val[i] = a
        if b is not None: fixed[i + n] = True; val[i + n] = b
    Mf = M[:, ~fixed]; rhs = -M[:, fixed] @ val[fixed]
    sol = spsolve((Mf.T @ Mf).tocsc(), Mf.T @ rhs)
    val[~fixed] = sol
    return np.stack([val[:n], val[n:]], 1)


def arap(v, f, uv, pin_u, it=8):
    """As-rigid-as-possible relaxation; vertices in pin_u keep u = 0."""
    n = len(v); p = v[f]
    e1, e2 = p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]; l1 = np.linalg.norm(e1, axis=1) + 1e-15; x = e1 / l1[:, None]
    y = unit(np.cross(np.cross(e1, e2), e1))
    q = np.zeros((len(f), 3, 2)); q[:, 1, 0] = l1; q[:, 2, 0] = (e2 * x).sum(1); q[:, 2, 1] = (e2 * y).sum(1)
    I, J, Q = [], [], []
    cot = []
    for k in range(3):
        a, b, c = k, (k + 1) % 3, (k + 2) % 3
        d1, d2 = q[:, a] - q[:, c], q[:, b] - q[:, c]
        ct = (d1 * d2).sum(1) / np.maximum(np.abs(d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]), 1e-15)
        I.append(f[:, a]); J.append(f[:, b]); Q.append(q[:, a] - q[:, b]); cot.append(np.clip(ct, 0.05, 10))
    I, J, Q, cot = map(np.concatenate, (I, J, Q, cot))
    L = sparse.coo_matrix((np.concatenate([cot, cot, -cot, -cot]), (np.concatenate([I, J, I, J]), np.concatenate([I, J, J, I]))), (n, n)).tocsc()
    from scipy.sparse.linalg import factorized
    free = np.ones(n, bool); free[list(pin_u)] = False
    fu = factorized(L[free][:, free].tocsc())
    L2 = (L + sparse.eye(n) * 1e-9 * L.diagonal().mean()).tocsc(); fv = factorized(L2)
    uv = uv.copy(); m = len(f)
    for _ in range(it):
        d = uv[I] - uv[J]
        # per-triangle covariance
        S = np.zeros((m, 2, 2))
        for k in range(3):
            sl = slice(k * m, (k + 1) * m)
            S += cot[sl, None, None] * d[sl][:, :, None] * Q[sl][:, None, :]
        a_ = S[:, 0, 0] + S[:, 1, 1]; b_ = S[:, 1, 0] - S[:, 0, 1]; l = np.hypot(a_, b_) + 1e-20; c_, s_ = a_ / l, b_ / l
        c3, s3 = np.tile(c_, 3), np.tile(s_, 3)
        R = np.stack([c3 * Q[:, 0] - s3 * Q[:, 1], s3 * Q[:, 0] + c3 * Q[:, 1]], 1) * cot[:, None]
        b = np.zeros((n, 2))
        for k in range(2): b[:, k] = np.bincount(I, R[:, k], n) - np.bincount(J, R[:, k], n)
        uv[free, 0] = fu(b[free, 0]); uv[~free, 0] = 0
        uv[:, 1] = fv(b[:, 1])
    return uv


def free_map(v, f, M, seg, seam):
    """Conformal layout with a free, curved midline, for long snouts. The front of the mouth seam sits at the
    origin and the seam runs along +u."""
    tree = cKDTree(v); S = np.asarray(seam, float)
    k0 = int(np.argmin(np.linalg.norm(v[M] - S[0], axis=1))); i0 = int(M[k0]); i1 = int(tree.query(S[-1])[1])
    L = np.linalg.norm(v[i1] - v[i0])
    uv = lscm(v, f, {i0: (0.0, 0.0), i1: (float(L), 0.0)})
    # true scale
    e = np.unique(geo.edges_of(f), axis=0)
    uv *= np.linalg.norm(v[e[:, 0]] - v[e[:, 1]], axis=1).sum() / np.linalg.norm(uv[e[:, 0]] - uv[e[:, 1]], axis=1).sum()
    # relax freely
    uv = arap(v, f, uv, [], 10)
    uv -= uv[i0]
    d = uv[i1]; ang = -math.atan2(d[1], d[0]); c, s = math.cos(ang), math.sin(ang)
    uv = uv @ np.array([[c, s], [-s, c]])
    if uv[M[-1], 1] < uv[M[0], 1]: uv[:, 1] *= -1
    return uv


class Chart:
    """base: half mesh (x >= 0). seeds: 3D points the chart must cover. margin: geodesic reach round them."""

    def __init__(self, sc, base_v, base_f, seeds, margin, up=(0, 1, 0), select=None, limit=None, free=None):
        self.sc = sc; v, f = base_v, base_f
        G = graph(v, f); tree = cKDTree(v)
        src = np.unique(tree.query(np.asarray(seeds))[1])
        d = dijkstra(G, False, src, min_only=True, limit=margin * 1.5)
        inside = d < margin
        if select is not None: inside |= select(v)
        if limit is not None: inside &= limit(v)
        fm = inside[f].all(1)
        fm = self._tidy(v, f, fm)
        self.rest_f = f[~fm]; self.base_v = v
        used, inv = np.unique(f[fm], return_inverse=True)
        self.idx = used; self.v = v[used]; self.f = inv.reshape(-1, 3)
        L = geo.loops(self.f)[0]
        mid = np.abs(self.v[L, 0]) < 1e-9
        # rotate loop to start at the beginning of the midline run
        k = len(L); start = next(i for i in range(k) if mid[i] and not mid[i - 1])
        L = np.roll(L, -start); mid = np.roll(mid, -start)
        run = np.argmin(mid) if not mid.all() else k
        M = L[:run]
        seg = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(self.v[M], axis=0), axis=1))])
        upv = unit(up)
        if (self.v[M[-1]] - self.v[M[0]]) @ upv < 0: seg = seg[-1] - seg; M = M[::-1]; seg = seg[::-1]
        outer = L[run:]
        top, bot = M[-1], M[0]
        chain = np.concatenate([[L[run - 1]], outer, [L[0]]])
        if chain[0] != top: chain = chain[::-1]
        self.mid, self.outer = M, chain          # mid bottom->top, outer top->bottom
        self.free = free is not None
        if self.free:
            self.flipped = False; self.uv = free_map(self.v, self.f, M, seg, free); self._prep()
            self.curve = self.uv[M]; self.arc = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(self.curve, axis=0), axis=1))])
            return
        pins = {int(i): (0.0, None) for i in M}; pins[int(bot)] = (0.0, 0.0); pins[int(top)] = (0.0, float(seg[-1]))
        uv = lscm(self.v, self.f, pins)
        if uv[:, 0].mean() < 0:
            pins[int(top)] = (0.0, -float(seg[-1])); uv = lscm(self.v, self.f, pins); self.flipped = True
        else: self.flipped = False
        uv = arap(self.v, self.f, uv, M, 10)
        if self.flipped: uv[:, 1] *= -1
        uv[:, 0] = np.maximum(uv[:, 0], 0); uv[M, 0] = 0
        self.uv = uv
        self._prep()

    def _tidy(self, v, f, fm):
        # adjacency of faces over edges
        e = geo.edges_of(f); fid = np.tile(np.arange(len(f)), 3)
        key = e[:, 0] * len(v) + e[:, 1]; o = np.argsort(key); ks = key[o]; same = ks[1:] == ks[:-1]
        a, b = fid[o[:-1][same]], fid[o[1:][same]]
        Adj = sparse.coo_matrix((np.ones(2 * len(a)), (np.concatenate([a, b]), np.concatenate([b, a]))), (len(f), len(f))).tocsr()
        deg = np.asarray(Adj.sum(1)).ravel()
        for _ in range(6):
            cnt = Adj @ fm.astype(float)
            fm = np.where(fm, ~((cnt < 2) & (deg == 3)), cnt >= 2 + (_ > 2))
        def largest(mask):
            sub = Adj[mask][:, mask]; n, lab = connected_components(sub, directed=False)
            if n <= 1: return mask
            big = np.bincount(lab).argmax(); out = mask.copy(); out[np.where(mask)[0][lab != big]] = False; return out
        fm = largest(fm)
        # fill holes: outside components that don't touch... keep only the largest outside component, plus any touching an open border
        rest = ~fm
        if rest.any():
            sub = Adj[rest][:, rest]; n, lab = connected_components(sub, directed=False)
            if n > 1:
                cnt = np.bincount(lab); ri = np.where(rest)[0]
                for c in range(n):
                    if c != cnt.argmax() and cnt[c] < cnt.max() * 0.5: fm[ri[lab == c]] = True
        # remove pinch vertices on the border
        for _ in range(10):
            be = geo.boundary(f[fm]); cnt = np.bincount(be[:, 0], minlength=len(v)); bad = np.where(cnt > 1)[0]
            if not len(bad): break
            fm = fm | np.isin(f, bad).any(1)
        return fm

    def along(self, s):
        """Point on the curved midline at arc length s."""
        s = np.asarray(s, float); return np.stack([np.interp(s, self.arc, self.curve[:, 0]), np.interp(s, self.arc, self.curve[:, 1])], -1)

    def arc_of(self, p3):
        d = np.linalg.norm(self.v[self.mid] - p3, axis=1); return float(self.arc[np.argmin(d)])

    def _prep(self):
        self.c2 = self.uv[self.f].mean(1); self.t2 = cKDTree(self.c2)
        self.c3 = self.v[self.f].mean(1); self.t3 = cKDTree(self.c3)

    @staticmethod
    def _bary2(p, a, b, c):
        v0, v1, v2 = b - a, c - a, p - a
        d00 = (v0 * v0).sum(1); d01 = (v0 * v1).sum(1); d11 = (v1 * v1).sum(1); d20 = (v2 * v0).sum(1); d21 = (v2 * v1).sum(1)
        den = d00 * d11 - d01 * d01; den = np.where(np.abs(den) < 1e-30, 1e-30, den)
        v = (d11 * d20 - d01 * d21) / den; w = (d00 * d21 - d01 * d20) / den
        return np.stack([1 - v - w, v, w], 1)

    def _map(self, P, S, D, tree):
        k = min(12, len(self.f)); _, cand = tree.query(P, k=k)
        best = np.full(len(P), -1e18); out = np.zeros((len(P), D.shape[1]))
        for j in range(k):
            t = self.f[cand[:, j]]; B = self._bary2(P, S[t[:, 0]], S[t[:, 1]], S[t[:, 2]])
            sc = B.min(1); upd = sc > best
            Bc = np.clip(B, 0, 1); Bc /= Bc.sum(1, keepdims=True) + 1e-20
            val = (D[t] * Bc[..., None]).sum(1)
            out[upd] = val[upd]; best[upd] = sc[upd]
        return out

    def to3(self, x, exact=True):
        x = np.asarray(x, float); sh = x.shape[:-1]
        if x.size == 0: return np.zeros((*sh, 3))
        P = self._map(x.reshape(-1, 2), self.uv, self.v, self.t2)
        if exact: P = self.sc.proj(P, it=4, step=self.sc.U * 0.02)
        return P.reshape(*sh, 3)

    def to2(self, p):
        p = np.asarray(p, float); sh = p.shape[:-1]
        return self._map(p.reshape(-1, 3), self.v, self.uv, self.t3).reshape(*sh, 2)
