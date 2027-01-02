"""Garment mesh container and construction helpers."""
import copy
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
from .geo import *

# ------------------------------------------------------------------ mesh container
class G:
    """A garment under construction. T indexes V; UV is per corner [m,3,2]."""
    def __init__(self, V, T, UV=None, slot=None, W=None):
        self.V = np.asarray(V, float); self.T = np.asarray(T, np.int64)
        self.UV = np.zeros(self.T.shape + (2,)) if UV is None else np.asarray(UV, float)
        self.slot = np.zeros(len(self.T), np.int64) if slot is None else np.broadcast_to(slot, len(self.T)).astype(np.int64).copy()
        self.W = W; self.va = {}   # extra per-vertex attributes
        self.meta = {}

    def __len__(self): return len(self.V)
    @property
    def A(self): return adjacency(self.T, len(self.V))
    @property
    def N(self): return vnormals(self.V, self.T)
    def copy(self):
        g = G(self.V.copy(), self.T.copy(), self.UV.copy(), self.slot.copy(), None if self.W is None else self.W.copy())
        g.va = {k: v.copy() for k, v in self.va.items()}; g.meta = dict(self.meta); return g

    def sub(self, mask):
        T = self.T[mask]; u, inv = np.unique(T, return_inverse=True)
        g = G(self.V[u], inv.reshape(-1, 3), self.UV[mask], self.slot[mask], None if self.W is None else self.W[u])
        g.va = {k: v[u] for k, v in self.va.items()}; g.meta = dict(self.meta); return g

    def comps(self):
        _, inv = np.unique(np.round(self.V, 5), axis=0, return_inverse=True); inv = inv.ravel()
        return components(inv[self.T], inv.max() + 1)[inv][self.T[:, 0]]

    def __add__(self, o):
        if o is None: return self
        g = merge([self, o]); g.meta = {**o.meta, **self.meta}; return g

    def set(self, slot): self.slot[:] = slot; return self

    def flip(self): self.T = self.T[:, ::-1].copy(); self.UV = self.UV[:, ::-1].copy(); return self

    def weld(self, eps=1e-5):
        _, first, inv = np.unique(np.round(self.V / eps).astype(np.int64), axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
        self.V = self.V[first]; self.T = inv[self.T]
        if self.W is not None: self.W = self.W[first]
        self.va = {k: v[first] for k, v in self.va.items()}
        ok = (self.T[:, 0] != self.T[:, 1]) & (self.T[:, 1] != self.T[:, 2]) & (self.T[:, 0] != self.T[:, 2])
        self.T, self.UV, self.slot = self.T[ok], self.UV[ok], self.slot[ok]; return self

    def decimate(self, n, lock=None, flags=()):
        """Simplified copy that keeps UVs and slots."""
        if len(self.T) <= n: return self.copy()
        src, uv, TT = split_uv(self.T, self.UV)
        out_T, out_UV, out_S = [], [], []; tot = len(self.T)
        ext = max(np.ptp(uv, 0).max(), 1e-6)
        for s in np.unique(self.slot):
            k = self.slot == s; tgt = max(8, int(n * k.sum() / tot))
            t2 = simplify(self.V[src], TT[k], tgt, uv / ext, [0.5, 0.5], None if lock is None else lock[src], flags)
            out_T.append(src[t2]); out_UV.append(uv[t2]); out_S.append(np.full(len(t2), s))
        g = G(self.V, np.concatenate(out_T), np.concatenate(out_UV), np.concatenate(out_S), self.W); g.va = self.va; g.meta = self.meta
        return g.sub(np.ones(len(g.T), bool))

    def moved(self, d=(0, 0, 0), R=None, s=1.0):
        g = self.copy(); g.V = g.V * s
        if R is not None: g.V = g.V @ np.asarray(R).T
        g.V = g.V + d; return g

    def mirror(self):
        g = self.copy(); g.V[:, 0] *= -1; g.flip()
        if 'nrm' in g.va: g.va['nrm'][:, 0] *= -1
        return g


VA_DEFAULT = {'ao': 1.0, 'sim': -1.0}


def merge(gs):
    gs = [g for g in gs if g is not None and len(g.T)]
    if len(gs) == 1: return gs[0]
    off = np.cumsum([0] + [len(g.V) for g in gs])
    o = G(np.concatenate([g.V for g in gs]), np.concatenate([g.T + k for g, k in zip(gs, off)]), np.concatenate([g.UV for g in gs]), np.concatenate([g.slot for g in gs]))
    if all(g.W is not None for g in gs):
        nb = max(g.W.shape[1] for g in gs); o.W = np.concatenate([np.pad(g.W, ((0, 0), (0, nb - g.W.shape[1]))) for g in gs])
    keys = {}
    for g in gs:
        for k, v in g.va.items(): keys.setdefault(k, v)
    for k, ref in keys.items():
        o.va[k] = np.concatenate([g.va[k] if k in g.va else np.full((len(g.V),) + ref.shape[1:], VA_DEFAULT.get(k, 0), float) for g in gs])
    return o


# ------------------------------------------------------------------ cutting and thickening
def cut(g, f):
    """Keep the part of the mesh where per-vertex field f > 0, splitting triangles on the zero line."""
    V, T = g.V, g.T; f = np.where(np.abs(f) < 1e-7, 1e-7, f); ins = f > 0
    cnt = ins[T].sum(1)
    keepT, keepUV, keepS = [T[cnt == 3]], [g.UV[cnt == 3]], [g.slot[cnt == 3]]
    newV, src_e, cache = [], [], {}
    nT, nUV, nS = [], [], []
    def ev(a, b):
        key = (min(a, b), max(a, b))
        if key not in cache:
            t = f[a] / (f[a] - f[b]); cache[key] = len(V) + len(newV); newV.append(V[a] + (V[b] - V[a]) * t); src_e.append((a, b, t))
        return cache[key], f[a] / (f[a] - f[b])
    for ti in np.where((cnt == 1) | (cnt == 2))[0]:
        t = T[ti]; uv = g.UV[ti]; i3 = ins[t]
        # rotate so that the odd vertex is first
        odd = np.where(i3 == (cnt[ti] == 1))[0][0]; r = [(odd + j) % 3 for j in range(3)]
        a, b, c = t[r]; ua, ub, uc = uv[r]
        ab, s1 = ev(a, b); ac, s2 = ev(a, c); uab = ua + (ub - ua) * s1; uac = ua + (uc - ua) * s2
        if cnt[ti] == 1: nT.append([a, ab, ac]); nUV.append([ua, uab, uac]); nS.append(g.slot[ti])
        else:
            nT += [[ab, b, c], [ab, c, ac]]; nUV += [[uab, ub, uc], [uab, uc, uac]]; nS += [g.slot[ti]] * 2
    if nT:
        keepT.append(np.array(nT)); keepUV.append(np.array(nUV)); keepS.append(np.array(nS))
        e = np.array(src_e); ia, ib, tt = e[:, 0].astype(int), e[:, 1].astype(int), e[:, 2]
        ext = lambda A: np.concatenate([A, A[ia] + (A[ib] - A[ia]) * (tt if A.ndim == 1 else tt[:, None])])
        o = G(np.concatenate([V, newV]), np.concatenate(keepT), np.concatenate(keepUV), np.concatenate(keepS), None if g.W is None else ext(g.W))
        o.va = {k: ext(v) for k, v in g.va.items()}
    else:
        o = G(V, keepT[0], keepUV[0], keepS[0], g.W); o.va = dict(g.va)
    o.meta = dict(g.meta)
    return o.sub(np.ones(len(o.T), bool))


def subdivide(g):
    """Midpoint subdivision (1 -> 4)."""
    T = g.T; e = np.sort(np.stack([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]], 1).reshape(-1, 2), 1)
    u, inv = np.unique(e, axis=0, return_inverse=True); m = inv.reshape(-1, 3) + len(g.V)
    ext = lambda A: np.concatenate([A, (A[u[:, 0]] + A[u[:, 1]]) / 2])
    a, b, c = T.T; ab, bc, ca = m.T
    ua, ub, uc = g.UV[:, 0], g.UV[:, 1], g.UV[:, 2]; uab, ubc, uca = (ua + ub) / 2, (ub + uc) / 2, (uc + ua) / 2
    nT = np.concatenate([np.stack(x, 1) for x in ((a, ab, ca), (ab, b, bc), (ca, bc, c), (ab, bc, ca))])
    nU = np.concatenate([np.stack(x, 1) for x in ((ua, uab, uca), (uab, ub, ubc), (uca, ubc, uc), (uab, ubc, uca))])
    o = G(ext(g.V), nT, nU, np.tile(g.slot, 4), None if g.W is None else ext(g.W)); o.va = {k: ext(v) for k, v in g.va.items()}; o.meta = dict(g.meta)
    return o


def _bedges(g, sel=None):
    """Boundary half-edges with their triangle and corner."""
    T = g.T; e = np.stack([T, np.roll(T, -1, 1)], 2).reshape(-1, 2); s_ = np.sort(e, 1)
    key = s_[:, 0] * 100_000_000 + s_[:, 1]; _, inv, cnt = np.unique(key, return_inverse=True, return_counts=True)
    k = np.where(cnt[inv] == 1)[0]
    if sel is not None: k = k[sel[e[k]].all(1)]
    return e[k], k // 3, k % 3


def inward(g):
    """Per boundary vertex, the direction into the surface."""
    e, ti, _ = _bedges(g); N = g.N; d = np.zeros_like(g.V)
    t = norm(np.cross(N[e[:, 0]], g.V[e[:, 1]] - g.V[e[:, 0]]))
    np.add.at(d, e[:, 0], t); np.add.at(d, e[:, 1], t)
    return norm(d)


def _extend(g, V, T, UV, S, src):
    o = G(np.concatenate([g.V, V]), np.concatenate([g.T, T]), np.concatenate([g.UV, UV]), np.concatenate([g.slot, S]), None if g.W is None else np.concatenate([g.W, g.W[src]]))
    o.va = {k: np.concatenate([v, v[src]]) for k, v in g.va.items()}; o.meta = dict(g.meta); return o


def hem(g, thick=0.004, lip=0.015, sel=None, slot=None, roll=0.5):
    """Turn boundary edges under to give cloth visible thickness. The new strip reuses nearby UVs."""
    e, ti, ci = _bedges(g, sel)
    if not len(e): return g
    N = g.N; inw = inward(g); bv, inv = np.unique(e, return_inverse=True); inv = inv.reshape(-1, 2)
    th = np.broadcast_to(np.asarray(thick, float), (len(g.V),))[bv][:, None]
    P, n, w = g.V[bv], N[bv], inw[bv]
    w = norm(smooth(inw, g.A, 2)[bv]) if lip > 0 else w
    inner_ = P - n * th + w * lip
    if lip > 0.012:
        # keep a deep facing under the cloth it lines
        S_ = Surface(g.V, g.T); tq, bw, _ = S_.closest(inner_)
        q = S_.point(tq, bw); qn = norm(S_.interp(N, tq, bw)); d = ((inner_ - q) * qn).sum(1, keepdims=True)
        inner_ = inner_ - qn * np.maximum(d + th, 0)
    rings = [P - n * th * 0.5 - w * th * roll * 0.6, P - n * th, inner_]
    n0, m = len(g.V), len(bv)
    ua, ub = g.UV[ti, ci], g.UV[ti, (ci + 1) % 3]; uc = g.UV[ti, (ci + 2) % 3]
    # step uv toward the inside of the source triangle
    duv = (uc - (ua + ub) / 2); L3 = np.linalg.norm(g.V[g.T[ti, (ci + 2) % 3]] - g.V[e].mean(1), axis=1) + 1e-9
    duv = duv / L3[:, None]
    steps = [0, 0.002, 0.004, 0.004 + min(lip, 0.01)]; shade = [0.3, 0.7, 1.0]
    if lip <= 0: rings = [P - n * th]; steps = [0, 0.003]; shade = [0.5]
    prev = e; T, UV = [], []; R = len(rings)
    for r in range(R):
        cur = inv + n0 + r * m
        a, b, A, B = prev[:, 0], prev[:, 1], cur[:, 0], cur[:, 1]
        pa, pb, qa, qb = ua + duv * steps[r], ub + duv * steps[r], ua + duv * steps[r + 1], ub + duv * steps[r + 1]
        T += [np.stack([b, a, A], 1), np.stack([b, A, B], 1)]; UV += [np.stack([pb, pa, qa], 1), np.stack([pb, qa, qb], 1)]
        prev = cur
    S = np.tile(g.slot[ti], 2 * R)
    if slot is not None and R == 3: S[4 * len(ti):] = slot   # the lining shows only underneath
    o = _extend(g, np.concatenate(rings), np.concatenate(T), np.concatenate(UV), S, np.tile(bv, R))
    o.va['inner'] = np.concatenate([g.va.get('inner', np.zeros(n0)), np.repeat(shade, m)])
    return o


def solidify(g, thick=0.004, inner_slot=None, rim_slot=None, bevel=0.0):
    """Closed slab: outer face, inner face offset inward, and a rim. Optional bevel rounds the rim."""
    N = g.N; n = len(g.V); th = np.broadcast_to(np.asarray(thick, float), (n,))[:, None]
    e, ti, ci = _bedges(g)
    Vin = g.V - N * th; Vout = g.V
    if bevel > 0 and len(e):
        inw = inward(g); bv = np.unique(e)
        Vout = g.V.copy(); Vout[bv] += inw[bv] * bevel; Vin = Vin.copy(); Vin[bv] += inw[bv] * bevel
    ua, ub = g.UV[ti, ci], g.UV[ti, (ci + 1) % 3]
    isl = g.slot if inner_slot is None else np.full(len(g.T), inner_slot)
    rs = g.slot[ti] if rim_slot is None else np.full(len(ti), rim_slot)
    Vs, src, T, UV, S = [Vout, Vin], [np.arange(n), np.arange(n)], [g.T, g.T[:, ::-1] + n], [g.UV, g.UV[:, ::-1]], [g.slot, isl]
    chain = [e]
    if bevel > 0 and len(e):
        bv, inv = np.unique(e, return_inverse=True); inv = inv.reshape(-1, 2)
        Vs += [g.V[bv] - N[bv] * min(bevel, th.min() / 2.5), g.V[bv] - N[bv] * (th[bv] - min(bevel, th.min() / 2.5))]; src += [bv, bv]
        chain += [inv + 2 * n, inv + 2 * n + len(bv)]
    chain.append(e + n)
    for p, q in zip(chain[:-1], chain[1:]):
        a, b, A, B = p[:, 0], p[:, 1], q[:, 0], q[:, 1]
        T += [np.stack([b, a, A], 1), np.stack([b, A, B], 1)]; UV += [np.stack([ub, ua, ua], 1), np.stack([ub, ua, ub], 1)]; S += [rs, rs]
    src = np.concatenate(src)
    o = G(np.concatenate(Vs), np.concatenate(T), np.concatenate(UV), np.concatenate(S), None if g.W is None else g.W[src])
    o.va = {k: v[src] for k, v in g.va.items()}; o.meta = dict(g.meta)
    o.va['inner'] = np.concatenate([np.zeros(n), np.ones(n), np.full(len(src) - 2 * n, 0.5)])
    return o


def skirt_down(g, depth=0.006, sel=None, flare=0.0):
    """Walls dropping from the boundary toward the surface beneath (pockets, patches, plates)."""
    e, ti, ci = _bedges(g, sel)
    if not len(e): return g
    N = g.N; inw = inward(g); bv, inv = np.unique(e, return_inverse=True); inv = inv.reshape(-1, 2)
    d = np.broadcast_to(np.asarray(depth, float), (len(g.V),))[bv][:, None]
    V = g.V[bv] - N[bv] * d - inw[bv] * flare
    a, b = e[:, 0], e[:, 1]; A, B = inv[:, 0] + len(g.V), inv[:, 1] + len(g.V)
    ua, ub = g.UV[ti, ci], g.UV[ti, (ci + 1) % 3]
    o = _extend(g, V, np.concatenate([np.stack([b, a, A], 1), np.stack([b, A, B], 1)]), np.concatenate([np.stack([ub, ua, ua], 1), np.stack([ub, ua, ub], 1)]), np.tile(g.slot[ti], 2), bv)
    o.va['inner'] = np.concatenate([g.va.get('inner', np.zeros(len(g.V))), np.full(len(bv), 0.6)])
    return o


# ------------------------------------------------------------------ parametric surfaces
def grid(P, closed=False, uv=None, slot=0, flip=False, wrap_u=None):
    """P[rows, cols, 3] -> G. Faces wind so that normal ~ cross(col dir, row dir)... (c x r)."""
    R, C = P.shape[:2]
    if uv is None:
        du = np.concatenate([np.zeros((R, 1)), np.cumsum(np.linalg.norm(np.diff(P, axis=1), axis=2), 1)], 1)
        dv = np.concatenate([np.zeros((1, C)), np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=2), 0)], 0)
        uv = np.stack([du, dv], -1)
    V = P.reshape(-1, 3); idx = np.arange(R * C).reshape(R, C)
    cc = C if closed else C - 1
    i, j = np.meshgrid(np.arange(R - 1), np.arange(cc), indexing='ij'); i, j = i.ravel(), j.ravel(); j2 = (j + 1) % C
    a, b, c, d = idx[i, j], idx[i, j2], idx[i + 1, j2], idx[i + 1, j]
    ua, ub, uc, ud = uv[i, j], uv[i, j2].copy(), uv[i + 1, j2].copy(), uv[i + 1, j]
    if closed:
        w = j2 == 0; step = np.linalg.norm(P[i[w], 0] - P[i[w], -1], axis=1) if wrap_u is None else 0
        if wrap_u is None: ub[w, 0] = ua[w, 0] + step; uc[w, 0] = ud[w, 0] + step
        else: ub[w, 0] = wrap_u; uc[w, 0] = wrap_u
    # alternate diagonals so that simulated cloth has no directional bias
    alt = (i + j) % 2 == 1
    T1 = np.where(alt[:, None], np.stack([a, b, d], 1), np.stack([a, b, c], 1)); T2 = np.where(alt[:, None], np.stack([b, c, d], 1), np.stack([a, c, d], 1))
    U1 = np.where(alt[:, None, None], np.stack([ua, ub, ud], 1), np.stack([ua, ub, uc], 1)); U2 = np.where(alt[:, None, None], np.stack([ub, uc, ud], 1), np.stack([ua, uc, ud], 1))
    T = np.concatenate([T1, T2]); UV = np.concatenate([U1, U2])
    g = G(V, T, UV, slot)
    g.meta['shape'] = (R, C, closed)
    g.va['gu'] = np.tile(np.linspace(0, 1, C, endpoint=not closed), R); g.va['gv'] = np.repeat(np.linspace(0, 1, R), C)
    return g.flip() if flip else g


def orient(g, outward_from):
    """Flip faces if most point toward the given centre (point or per-vertex centres)."""
    c = np.asarray(outward_from, float); fc = g.V[g.T].mean(1)
    cc = c[g.T].mean(1) if c.ndim == 2 else c
    if ((fnormals(g.V, g.T) * (fc - cc)).sum(1) > 0).mean() < 0.5: g.flip()
    return g


def tube(path, r, n=8, closed=False, cap=True, flat=1.0, up=None, slot=0):
    path = np.asarray(path, float); K = len(path); r = np.broadcast_to(np.asarray(r, float), (K,))
    t = norm(np.gradient(path, axis=0)) if not closed else norm(np.roll(path, -1, 0) - np.roll(path, 1, 0))
    ref = np.array(up if up is not None else ([0, 1, 0] if abs(t[0, 1]) < 0.9 else [1, 0, 0]), float)
    a = norm(np.cross(t[0], ref)); A = [a]
    for i in range(1, K):
        a = A[-1] - t[i] * (A[-1] @ t[i]); A.append(norm(a) if up is None else norm(np.cross(t[i], ref)))
    A = np.array(A); B = np.cross(t, A)
    ang = np.linspace(0, 2 * np.pi, n, endpoint=False)
    P = path[:, None] + (np.cos(ang)[None, :, None] * A[:, None] + np.sin(ang)[None, :, None] * B[:, None] * flat) * r[:, None, None]
    if closed: P = np.concatenate([P, P[:1]]); cen = np.concatenate([path, path[:1]])
    else: cen = path
    g = grid(P, closed=True, slot=slot)
    orient(g, np.repeat(cen, n, 0))
    if cap and not closed:
        for end, sgn in ((0, -1), (K - 1, 1)):
            ring = np.arange(n) + end * n; ci = len(g.V)
            g.V = np.concatenate([g.V, path[end:end + 1]]); g.va = {k: np.concatenate([v, v[ring[:1]]]) for k, v in g.va.items()}
            T = np.stack([np.full(n, ci), ring, np.roll(ring, -1)], 1)
            if (fnormals(g.V, T) @ t[end]).mean() * sgn < 0: T = T[:, ::-1]
            g.T = np.concatenate([g.T, T]); g.UV = np.concatenate([g.UV, np.zeros((n, 3, 2)) + g.UV[0, 0]]); g.slot = np.concatenate([g.slot, np.full(n, slot)])
    return g


def rbox(c, size, r=0.005, n=2, R=None, slot=0):
    """Rounded box."""
    size = np.asarray(size, float) / 2; r = min(r, size.min() * 0.99)
    # build from a subdivided cube projected onto the rounded shape
    ticks = lambda h: np.concatenate([-h + r * (1 - np.cos(np.linspace(0, np.pi / 2, n + 1))), h - r * (1 - np.sin(np.linspace(0, np.pi / 2, n + 1)))])
    tk = [ticks(h) for h in size]; parts = []
    for ax in range(3):
        for sg in (-1, 1):
            u, v = (ax + 1) % 3, (ax + 2) % 3
            A, B = np.meshgrid(tk[u], tk[v], indexing='ij'); P = np.zeros(A.shape + (3,)); P[..., ax] = sg * size[ax]; P[..., u] = A; P[..., v] = B
            inner = np.clip(P, -(size - r), size - r); P = inner + norm(P - inner) * r
            parts.append(orient(grid(P, slot=slot), np.zeros(3)))
    g = merge(parts).weld(1e-6)
    if R is not None: g.V = g.V @ np.asarray(R).T
    g.V = g.V + c; return g


def ellipsoid(c, rad, n=12, m=8, R=None, slot=0):
    th = np.linspace(0.02, np.pi - 0.02, m); ph = np.linspace(0, 2 * np.pi, n, endpoint=False)
    T_, P_ = np.meshgrid(th, ph, indexing='ij')
    P = np.stack([np.sin(T_) * np.cos(P_), np.cos(T_), np.sin(T_) * np.sin(P_)], -1) * rad
    g = orient(grid(P, closed=True, slot=slot), np.zeros(3))
    if R is not None: g.V = g.V @ np.asarray(R).T
    g.V = g.V + c; return g


def spline(pts, n=20):
    from scipy.interpolate import splprep, splev
    pts = np.asarray(pts, float); k = min(3, len(pts) - 1)
    tck, _ = splprep(pts.T, s=0, k=k); return np.array(splev(np.linspace(0, 1, n), tck)).T


def smooth_boundary(V, T, it=5):
    V = V.copy()
    for l in loops(T):
        if len(l) < 6: continue
        P = V[l]
        for _ in range(it): P = 0.5 * P + 0.25 * (np.roll(P, 1, 0) + np.roll(P, -1, 0))
        V[l] = P
    return V


# ------------------------------------------------------------------ UVs
def uv_islands(g):
    src, uv, TT = split_uv(g.T, g.UV)
    return components(TT, len(src))[TT[:, 0]]


def tri_area(P): return 0.5 * np.linalg.norm(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]), axis=-1) if P.shape[-1] == 3 else \
    0.5 * np.abs((P[:, 1, 0] - P[:, 0, 0]) * (P[:, 2, 1] - P[:, 0, 1]) - (P[:, 2, 0] - P[:, 0, 0]) * (P[:, 1, 1] - P[:, 0, 1]))


def pack_uv(g, pad=0.012, scale_by_slot=None):
    """Repack UV islands into the unit square with uniform texel density. Returns metres per uv unit."""
    isl = uv_islands(g); a3 = tri_area(g.V[g.T]); a2 = tri_area(g.UV)
    boxes = []
    UV = g.UV.copy()
    for i in np.unique(isl):
        k = isl == i; s2 = a2[k].sum(); s3 = a3[k].sum()
        sc = np.sqrt(s3 / s2) if s2 > 1e-12 else 0
        if scale_by_slot: sc *= scale_by_slot.get(int(g.slot[k][0]), 1.0)
        q = UV[k] * sc; lo = q.reshape(-1, 2).min(0); q -= lo; ext = np.maximum(q.reshape(-1, 2).max(0), 1e-3)
        UV[k] = q; boxes.append([i, k, ext])
    boxes.sort(key=lambda b: -b[2][1])
    total = sum(b[2][0] * b[2][1] for b in boxes)
    side = max(np.sqrt(total) * 1.05, max(max(b[2]) for b in boxes) * 1.02)
    while True:
        p = pad * side; x = y = rowh = p; x = p; place = []; ok = True
        for i, k, e in boxes:
            if x + e[0] + p > side: x = p; y += rowh + p; rowh = 0
            if y + e[1] + p > side: ok = False; break
            place.append((k, np.array([x, y]))); x += e[0] + p; rowh = max(rowh, e[1])
        if ok: break
        side *= 1.06
    for k, o in place: UV[k] = (UV[k] + o) / side
    g.UV = UV; g.meta['uvm'] = float(side)
    return g


def uv_metres(g):
    return float(np.sqrt(tri_area(g.V[g.T]).sum() / max(tri_area(g.UV).sum(), 1e-9)))


def auto_uv(g):
    import xatlas
    vm, idx, uv = xatlas.parametrize(g.V.astype(np.float32), g.T.astype(np.uint32))
    g.UV = uv[idx].astype(float); return g




def loop_near(g, p):
    ls = loops(g.T); return min(ls, key=lambda l: np.linalg.norm(g.V[l].mean(0) - p))


def resample(P, n, closed=True):
    Q = np.concatenate([P, P[:1]]) if closed else P
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1))]
    t = np.linspace(0, s[-1], n, endpoint=not closed)
    return np.stack([np.interp(t, s, Q[:, i]) for i in range(3)], 1)




# ------------------------------------------------------------------ remeshing and unwrapping
def area(g): return float(tri_area(g.V[g.T]).sum())


def largest(g, keep=1, min_tris=0):
    lab = components(g.T, len(g.V))[g.T[:, 0]]; u, c = np.unique(lab, return_counts=True)
    o = np.argsort(-c); sel = u[o[:keep]] if not min_tris else u[c >= min_tris]
    return g.sub(np.isin(lab, sel))


def remesh(V, T, edge=0.012, n=None):
    """Uniform triangle remesh."""
    import pyvista as pv, pyacvd
    V = np.asarray(V, float); T = np.asarray(T, np.int64)
    A = tri_area(V[T]).sum()
    n = n or int(A / (edge * edge * 0.866))
    m = pv.PolyData(V, np.c_[np.full(len(T), 3), T].ravel())
    cur = np.sqrt(A / len(T) / 0.433)
    cl = pyacvd.Clustering(m)
    if cur > edge * 0.6: cl.subdivide(int(np.ceil(np.log2(cur / (edge * 0.5)))) if cur > edge else 1)
    cl.cluster(max(n, 20)); r = cl.create_mesh()
    V2 = np.array(r.points, float); T2 = np.array(r.faces).reshape(-1, 4)[:, 1:].astype(np.int64)
    N1 = vnormals(V, T); i = cKDTree(V).query(V2[T2[:, 0]])[1]
    if (fnormals(V2, T2) * N1[i]).sum() < 0: T2 = T2[:, ::-1].copy()
    return V2, T2


def lscm(V, T, up=None):
    """Least squares conformal flattening. Returns uv in metres, with `up` (3D direction) along +v."""
    from scipy.sparse.linalg import spsolve
    n = len(V); p0, p1, p2 = V[T[:, 0]], V[T[:, 1]], V[T[:, 2]]
    e1, e2 = p1 - p0, p2 - p0; l1 = np.linalg.norm(e1, axis=1) + 1e-12; x = e1 / l1[:, None]
    nn = np.cross(e1, e2); ar = np.linalg.norm(nn, axis=1); y = np.cross(nn / (ar[:, None] + 1e-20), x)
    q = np.stack([np.zeros((len(T), 2)), np.stack([l1, 0 * l1], 1), np.stack([(e2 * x).sum(1), (e2 * y).sum(1)], 1)], 1)
    w = 1 / np.sqrt(np.maximum(ar, 1e-12))
    Wr = (np.roll(q[:, :, 0], -2, 1) - np.roll(q[:, :, 0], -1, 1)) * w[:, None]
    Wi = (np.roll(q[:, :, 1], -2, 1) - np.roll(q[:, :, 1], -1, 1)) * w[:, None]
    m = len(T); r = np.repeat(np.arange(m), 3); c = T.ravel()
    M = sparse.coo_matrix((np.concatenate([Wr.ravel(), -Wi.ravel(), Wi.ravel(), Wr.ravel()]),
                           (np.concatenate([r, r, r + m, r + m]), np.concatenate([c, c + n, c, c + n]))), shape=(2 * m, 2 * n)).tocsc()
    # initial guess by PCA projection
    C = V - V.mean(0); _, _, vt = np.linalg.svd(C[::max(1, n // 2000)], full_matrices=False)
    P0 = C @ vt[:2].T
    a = int(np.argmax(P0[:, 0])); b = int(np.argmin(P0[:, 0]))
    cr = (P0[T[:, 1], 0] - P0[T[:, 0], 0]) * (P0[T[:, 2], 1] - P0[T[:, 0], 1]) - (P0[T[:, 1], 1] - P0[T[:, 0], 1]) * (P0[T[:, 2], 0] - P0[T[:, 0], 0])
    if cr.sum() < 0: P0[:, 1] *= -1
    fixed = np.array([a, b, a + n, b + n]); val = np.array([P0[a, 0], P0[b, 0], P0[a, 1], P0[b, 1]])
    free = np.setdiff1d(np.arange(2 * n), fixed)
    rhs = -M[:, fixed] @ val; Mf = M[:, free]
    sol = spsolve((Mf.T @ Mf + sparse.eye(len(free)) * 1e-10).tocsc(), Mf.T @ rhs)
    z = np.zeros(2 * n); z[fixed] = val; z[free] = sol; uv = np.stack([z[:n], z[n:]], 1)
    if not np.isfinite(uv).all(): uv = P0
    a3 = ar.sum() / 2; a2 = tri_area(uv[T]).sum(); uv = uv * np.sqrt(a3 / max(a2, 1e-12))
    if up is not None:
        # rotate so that `up` maps to +v
        d = (C @ np.asarray(up, float)); g = np.linalg.lstsq(uv - uv.mean(0), d - d.mean(), rcond=None)[0]
        if np.linalg.norm(g) > 1e-6:
            ang = np.arctan2(g[0], g[1]); cs, sn = np.cos(ang), np.sin(ang)
            uv = uv @ np.array([[cs, sn], [-sn, cs]])
    return uv - uv.min(0)


def _tidy_labels(g, label, small=24):
    """Hands stray fragments of a panel to the neighbour they touch most."""
    label = label.copy(); T = g.T
    E = np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1); F = np.tile(np.arange(len(T)), 3)
    key = E[:, 0].astype(np.int64) * len(g.V) + E[:, 1]; o = np.argsort(key); key, F = key[o], F[o]
    same = key[1:] == key[:-1]; a, b = F[:-1][same], F[1:][same]
    for _ in range(3):
        m = label[a] == label[b]
        _, comp = sparse.csgraph.connected_components(sparse.coo_matrix((np.ones(m.sum()), (a[m], b[m])), shape=(len(T), len(T))), directed=False)
        size = np.bincount(comp); moved = False
        for c in np.where(size < small)[0]:
            x = (comp[a] == c) & (comp[b] != c); y = (comp[b] == c) & (comp[a] != c)
            nb = np.concatenate([label[b[x]], label[a[y]]])
            if len(nb): label[comp == c] = np.bincount(nb).argmax(); moved = True
        if not moved: break
    return label


def unwrap(g, label, up=None):
    """Assign each triangle to a panel and flatten every panel. up: direction or {label: dir}."""
    label = _tidy_labels(g, np.asarray(label)); UV = np.zeros(g.T.shape + (2,)); n = 0
    for l in np.unique(label):
        k = np.where(label == l)[0]
        comp = components(g.T[k], len(g.V))[g.T[k, 0]]
        for c in np.unique(comp):
            kk = k[comp == c]; u, inv = submesh(g.T[kk])
            d = up.get(l, [0, 1, 0]) if isinstance(up, dict) else (up if up is not None else [0, 1, 0])
            if len(kk) < 2: uv = g.V[u][:, :2] - g.V[u][:, :2].min(0)
            else: uv = lscm(g.V[u], inv, d)
            UV[kk] = uv[inv] + [(n % 8) * 4.0, (n // 8) * 4.0]; n += 1
    g.UV = UV; return g


def split_along(g, f, eps=0.08):
    """Insert edges where the per-vertex field f crosses zero, keeping both sides."""
    f = np.asarray(f, float).copy(); T = g.T
    # snap near-zero vertices onto the line to avoid slivers
    E = edges(T); el = np.zeros(len(f)); cnt = np.zeros(len(f))
    d = np.abs(f[E[:, 0]] - f[E[:, 1]]); np.add.at(el, E[:, 0], d); np.add.at(cnt, E[:, 0], 1)
    tol = eps * el / np.maximum(cnt, 1)
    f[np.abs(f) <= tol] = 0
    sg = np.sign(f); st = sg[T]
    cross = (st.max(1) > 0) & (st.min(1) < 0)
    if not cross.any(): return g, f
    cache = {}; src = []
    def ev(a, b):
        k = (a, b) if a < b else (b, a)
        if k not in cache:
            t = f[k[0]] / (f[k[0]] - f[k[1]]); cache[k] = len(g.V) + len(src); src.append((k[0], k[1], t))
        return cache[k]
    nT, nU, nS = [], [], []
    for ti in np.where(cross)[0]:
        t = T[ti]; uv = g.UV[ti]; poly = []
        for i in range(3):
            a, b = t[i], t[(i + 1) % 3]; poly.append((a, uv[i], sg[a]))
            if sg[a] * sg[b] < 0:
                w = f[a] / (f[a] - f[b]); poly.append((ev(a, b), uv[i] + (uv[(i + 1) % 3] - uv[i]) * w, 0))
        for side in (1, -1):
            q = [p for p in poly if p[2] * side >= 0]
            for i in range(1, len(q) - 1):
                nT.append([q[0][0], q[i][0], q[i + 1][0]]); nU.append([q[0][1], q[i][1], q[i + 1][1]]); nS.append(g.slot[ti])
    e = np.array(src); ia, ib, tt = e[:, 0].astype(int), e[:, 1].astype(int), e[:, 2]
    ext = lambda A: np.concatenate([A, A[ia] + (A[ib] - A[ia]) * (tt if A.ndim == 1 else tt[:, None])])
    o = G(ext(g.V), np.concatenate([T[~cross], nT]), np.concatenate([g.UV[~cross], nU]), np.concatenate([g.slot[~cross], nS]), None if g.W is None else ext(g.W))
    o.va = {k: ext(v) for k, v in g.va.items()}; o.meta = dict(g.meta)
    return o, np.concatenate([f, np.zeros(len(src))])


def atlas(g, res=1024, pad=6, scale=None):
    """Pack UV islands (given in metres) into 0..1. scale: optional per-triangle density multiplier."""
    import xatlas
    src, uv, TT = split_uv(g.T, g.UV)
    isl = components(TT, len(src))[TT[:, 0]]
    uv = uv.copy()
    a3 = tri_area(g.V[g.T]); a2 = tri_area(g.UV)
    _, inv = np.unique(isl, return_inverse=True)
    s3 = np.bincount(inv, a3); s2 = np.bincount(inv, a2)
    k = np.sqrt(s3 / np.maximum(s2, 1e-14)); k[s2 < 1e-12] = 0
    if scale is not None: k *= np.bincount(inv, scale) / np.bincount(inv)
    kv = np.ones(len(src)); kv[TT.ravel()] = np.repeat(k[inv], 3)
    uv = uv * kv[:, None]
    # degenerate islands get a tiny footprint
    bad = kv == 0
    if bad.any(): uv[bad] = (g.V[src[bad]][:, :2] % 0.01)
    # keep every island apart in the input, whatever its scale
    vi = np.zeros(len(src), int); vi[TT.ravel()] = np.repeat(inv, 3)
    ni = len(s3); lo = np.full((ni, 2), np.inf); np.minimum.at(lo, vi, uv); uv = uv - lo[vi]
    hi = np.zeros((ni, 2)); np.maximum.at(hi, vi, uv)
    off = np.zeros((ni, 2)); x = y = rh = 0.0; row = max(np.sqrt((hi + 0.05).prod(1).sum()) * 1.5, hi[:, 0].max() + 0.1)
    for i in range(ni):
        if x > row: x = 0.0; y += rh; rh = 0.0
        off[i] = x, y; x += hi[i, 0] + 0.05; rh = max(rh, hi[i, 1] + 0.05)
    uv = uv + off[vi]
    A = xatlas.Atlas(); A.add_uv_mesh(uv.astype(np.float32), TT.astype(np.uint32))
    po = xatlas.PackOptions(); po.resolution = res; po.padding = pad; po.bilinear = True; po.rotate_charts = False; po.rotate_charts_to_axis = False
    A.generate(pack_options=po)
    vm, idx, out = A.get_mesh(0)
    out = np.asarray(out, float)
    # xatlas normalises by atlas width/height separately; restore isotropy
    w, h = A.width, A.height; m = max(w, h)
    out = out * [w / m, h / m]
    src_uv = uv[TT]; dst = out[np.asarray(idx)]
    # Packing only scales and shifts each island. Recover that transform and apply it to every corner,
    # so that slivers the packer dropped or misplaced stay inside their island.
    d_s = src_uv[:, 1:] - src_uv[:, :1]; d_d = dst[:, 1:] - dst[:, :1]
    num = (d_s * d_d).sum((1, 2)); den = (d_s ** 2).sum((1, 2))
    good = (den > 1e-12) & (tri_area(dst) > 1e-12)
    sc = np.bincount(inv[good], num[good], ni) / np.maximum(np.bincount(inv[good], den[good], ni), 1e-30)
    sc_all = np.median(sc[sc > 0]) if (sc > 0).any() else 1.0
    lost = sc <= 0; sc[lost] = sc_all
    tr = (dst - src_uv * sc[inv][:, None, None]).mean(1)
    T_ = np.zeros((ni, 2))
    order = np.argsort(tri_area(src_uv)); T_[inv[order]] = tr[order]
    if lost.any():
        # islands too small to pack borrow the centre of the nearest packed one
        ok = np.where(~lost)[0]; cen = np.zeros((ni, 3)); np.add.at(cen, inv, g.V[g.T].mean(1)); cen /= np.bincount(inv, minlength=ni)[:, None]
        if len(ok):
            from scipy.spatial import cKDTree as _K
            j = ok[_K(cen[ok]).query(cen[lost])[1]]
            c2 = np.zeros((ni, 2)); np.add.at(c2, inv, (src_uv * sc[inv][:, None, None] + T_[inv][:, None]).mean(1)); c2 /= np.bincount(inv, minlength=ni)[:, None]
            sc[lost] = 1e-6; T_[lost] = c2[j] - (off[lost] + hi[lost] / 2) * 1e-6
    g.UV = src_uv * sc[inv][:, None, None] + T_[inv][:, None]
    err = np.abs(g.UV - dst).max((1, 2)); g.meta['xf_err'] = (err * res)[good & (tri_area(src_uv) * sc_all ** 2 * res ** 2 > 4)]
    # affine map from input to atlas per island: atlas = input * A + B
    A_ = np.where(k > 0, k, 0) * sc
    g.meta['xf'] = (inv, A_, T_ + (off - lo) * sc[:, None])
    g.meta['uvm'] = uv_metres(g)
    return g
