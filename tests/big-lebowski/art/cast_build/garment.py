"""Garment construction: mannequins, transferred MakeHuman clothes, procedural shells and parametric panels."""
import functools, copy
import numpy as np
from scipy import sparse, ndimage
from scipy.spatial import cKDTree
from geo import *
import mh, gnm, topo, shape, people
from body import body, corr
from rig import *


# ------------------------------------------------------------------ mannequin
class Form:
    """A reference body prepared for dressing."""
    def __init__(self, name):
        self.name = name; self.bd = people.get_body(name); b = self.b = body()
        self.V = self.bd['V']; self.J = self.bd['J']; self.h = self.bd['height']; self.s = self.h / 1.8
        ext = b.B.g('skin_exterior')
        self.T = b.skinT[ext[b.skinT].all(1)]
        self.N = vnormals(self.V, self.T)
        self.S = Surface(self.V, self.T)
        self.W = b.W; self.Wh = b.Wh
        # mannequin: smoothed, moderately dense skin without hands and face
        man = mannequin()
        self.mid = man['vid']; self.mT = man['T']; self.mUV = man['uv']
        self.mA = adjacency(self.mT, len(self.mid))
        self.mV = taubin(self.V[self.mid], self.mA, 12)
        self.mN = vnormals(self.mV, self.mT)
        self.mW = self.W[self.mid]
        self.mS = Surface(self.mV, self.mT)
        self.C = self.coords(self.mV, self.mW)
        self._mh = None
        self._neck()

    def _neck(self):
        """Neck frame: centre of the collar line, axis, half width and depth."""
        J = self.J; L = J['head'][1] - J['neck'][1]
        P = self.V[self.b.skin & (np.abs(self.V[:, 0]) < 0.15 * self.s) & (np.abs(self.V[:, 1] - J['neck'][1]) < 0.25)]
        self._neckP = P
        y = J['neck'][1] + 0.50 * L
        q = P[(np.abs(P[:, 1] - y) < 0.008) & (P[:, 2] < J['neck'][2] + 0.11 * self.s)]
        rx = min(np.percentile(np.abs(q[:, 0]), 99), 0.105 * self.s if self.name != 'child' else 0.05); zb = q[:, 2].min(); zf = np.percentile(q[:, 2], 99)
        self.nk = dict(c=np.array([0, J['neck'][1] + 0.30 * L, (zb + zf) / 2 - 0.006 * self.s]), rx=rx, rz=(zf - zb) / 2, up=norm([0, 1, 0.32]), L=L)

    def neck_coords(self, P):
        """(height above collar plane, angle, radial excess) for points."""
        n = self.nk; r = P - n['c']; h = r @ n['up']
        f = norm(np.array([0, 0, 1.]) - n['up'] * n['up'][2]); z = r @ f; x = r[:, 0]
        return h, np.arctan2(x, z), x, z

    def neck_radius(self, h, T):
        n = self.nk; hh, th, x, z = self.neck_coords(self._neckP)
        k = np.abs(hh - h) < 0.01; a = th[k]; r = np.hypot(x[k], z[k]); out = []
        for t in T:
            m = np.abs((a - t + np.pi) % (2 * np.pi) - np.pi) < 0.2
            out.append(np.percentile(r[m], 90) if m.sum() > 2 else n['rx'])
        return np.minimum(np.array(out), max(n['rx'], n['rz']) * 1.25)

    def y(self, v):
        """Height given on a 1.8 m reference, mapped through this body's joints."""
        J = self.J
        return np.interp(v, [0, 0.088, 0.50, 0.927, 1.451, 1.62, 1.8, 2.5], [0, J['footL'][1], J['shinL'][1], J['thighL'][1], J['upperArmL'][1], J['head'][1], self.h, self.h + 0.7])

    def coords(self, V, W):
        """Anatomical coordinates per point."""
        J = self.J; C = {}
        C['x'], C['y'], C['z'] = V[:, 0], V[:, 1], V[:, 2]; C['ax'] = np.abs(V[:, 0])
        C['arm'] = wsum(W, ARM['L'] + ARM['R'] + HAND['L'] + HAND['R'])
        C['hand'] = wsum(W, HAND['L'] + HAND['R'])
        C['leg'] = wsum(W, LEG['L'] + LEG['R'] + side('foot', 'toe'))
        C['torso'] = wsum(W, TORSO); C['neck'] = wsum(W, ['neck', 'head'])
        # along the arm: 0 shoulder, 1 elbow, 2 wrist
        ta = np.zeros(len(V)); tl = np.zeros(len(V)); aa = np.zeros(len(V)); al = np.zeros(len(V)); ra = np.zeros(len(V)); rl = np.zeros(len(V))
        for s, sg in (('L', 1), ('R', -1)):
            k = (V[:, 0] * sg) >= 0; P = V[k]
            for (a, b_, c), T_, A_, R_ in ((('upperArm', 'foreArm', 'hand'), ta, aa, ra), (('thigh', 'shin', 'foot'), tl, al, rl)):
                p0, p1, p2 = J[a + s], J[b_ + s], J[c + s]
                d0, d1 = p1 - p0, p2 - p1; l0, l1 = np.linalg.norm(d0), np.linalg.norm(d1); d0 /= l0; d1 /= l1
                t0 = (P - p0) @ d0 / l0; t1 = (P - p1) @ d1 / l1
                bis = norm(d0 + d1); second = (P - p1) @ bis > 0
                t = np.where(second, np.maximum(1 + t1, 1.0), t0)
                cen = np.where(second[:, None], p1 + np.outer(t1 * l1, d1), p0 + np.outer(t0 * l0, d0))
                r = P - cen; ax = np.where(second[:, None], d1, d0)
                f = norm(np.array([0, 0, 1.]) - ax * ax[:, 2:3]); u = np.cross(ax, f) * sg
                T_[k] = t; A_[k] = np.arctan2((r * u).sum(1), (r * f).sum(1)); R_[k] = np.linalg.norm(r, axis=1)
        C.update(ta=ta, tl=tl, aa=aa, al=al, ra=ra, rl=rl)
        C['th'] = np.arctan2(V[:, 0], V[:, 2] - J['spine'][2])  # 0 front, +pi/2 left
        return C

    def mhv(self):
        """MakeHuman proxy registered onto this body (decimetres)."""
        if self._mh is None:
            def make():
                b = self.b; fem = self.name.startswith('f')
                v = b.M.shape(mh.macro(0 if fem else 1)) * 0.1
                # registration expects GNM-posed legs; this body's legs are straightened, which the poser handles
                return b.register(v, self.V, self.J, self.bd['tips']) * 10
            self._mh = cached(f'mhv_{self.name}_{people.hash_s(repr(people.BODIES[self.name]))}', make)
        return self._mh

    def weights(self, P, k=6, smooth_it=0, A=None, helper=True):
        W = self.Wh if helper else self.W
        idx = self.mid
        if not hasattr(self, '_kt'): self._kt = cKDTree(self.V[idx])
        d, i = self._kt.query(P, k=k)
        w = 1 / (d + 0.004) ** 2; w /= w.sum(1, keepdims=True)
        out = (W[idx[i]] * w[..., None]).sum(1)
        if smooth_it and A is not None: out = smooth(out, A, smooth_it)
        return out

    def ring(self, y, n=48, zc=None, sel=None):
        """Radius profile of the torso/legs cross-section at height y."""
        zc = self.J['spine'][2] if zc is None else zc
        k = (np.abs(self.mV[:, 1] - y) < 0.02) & (self.C['arm'] < 0.3)
        if sel is not None: k &= sel
        P = self.mV[k]; th = np.arctan2(P[:, 0], P[:, 2] - zc); r = np.hypot(P[:, 0], P[:, 2] - zc)
        return th, r, P


@functools.lru_cache(None)
def mannequin():
    def make():
        b = body(); B = b.B; V = B.V
        hand = wsum(b.W, HAND['L'] + HAND['R'])
        H = gnm.head(); hv = np.full((b.n, 3), -9.0); hv[b.hm] = H.V
        keep = b.B.g('skin_exterior') & (hand < 0.5) & ((hv[:, 1] < 0.20 - np.maximum(hv[:, 2] - 0.03, 0) * 0.9) | (hv[:, 1] < -5))
        k = keep[b.skinT].all(1)
        T = b.skinT[k]; UV = b.skinUV[k]
        src, uv, TT = split_uv(T, UV)
        t2 = simplify(V[src], TT, 14000, uv, [0.2, 0.2], flags=['LockBorder'])
        # welded topology with per-corner uv
        vid, inv = np.unique(src[t2], return_inverse=True)
        return dict(vid=vid, T=inv.reshape(-1, 3), uv=uv[t2])
    return cached('mannequin2', make)


@functools.lru_cache(None)
def form(name): return Form(name)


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
    def copy(self): return copy.deepcopy(self)

    def sub(self, mask):
        T = self.T[mask]; u, inv = np.unique(T, return_inverse=True)
        g = G(self.V[u], inv.reshape(-1, 3), self.UV[mask], self.slot[mask], None if self.W is None else self.W[u])
        g.va = {k: v[u] for k, v in self.va.items()}; g.meta = dict(self.meta); return g

    def comps(self):
        _, inv = np.unique(np.round(self.V, 5), axis=0, return_inverse=True); inv = inv.ravel()
        return components(inv[self.T], inv.max() + 1)[inv][self.T[:, 0]]

    def __add__(self, o):
        if o is None: return self
        g = G(np.concatenate([self.V, o.V]), np.concatenate([self.T, o.T + len(self.V)]), np.concatenate([self.UV, o.UV]), np.concatenate([self.slot, o.slot]))
        if self.W is not None and o.W is not None: g.W = np.concatenate([self.W, o.W])
        for k in set(self.va) | set(o.va):
            ref = self.va.get(k, o.va.get(k)); fill = VA_DEFAULT.get(k, 0)
            a = self.va.get(k, np.full((len(self.V),) + ref.shape[1:], fill, float)); c = o.va.get(k, np.full((len(o.V),) + ref.shape[1:], fill, float))
            g.va[k] = np.concatenate([a, c])
        g.meta = {**o.meta, **self.meta}; return g

    def set(self, slot): self.slot[:] = slot; return self

    def flip(self): self.T = self.T[:, ::-1].copy(); self.UV = self.UV[:, ::-1].copy(); return self

    def weld(self, eps=1e-5):
        _, first, inv = np.unique(np.round(self.V / eps).astype(np.int64), axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
        self.V = self.V[first]; self.T = inv[self.T]
        if self.W is not None: self.W = self.W[first]
        self.va = {k: v[first] for k, v in self.va.items()}
        ok = (self.T[:, 0] != self.T[:, 1]) & (self.T[:, 1] != self.T[:, 2]) & (self.T[:, 0] != self.T[:, 2])
        self.T, self.UV, self.slot = self.T[ok], self.UV[ok], self.slot[ok]; return self

    def decimate(self, n, lock=None):
        if len(self.T) <= n: return self
        src, uv, TT = split_uv(self.T, self.UV)
        # keep slots apart
        out_T, out_UV, out_S = [], [], []
        tot = len(self.T)
        for s in np.unique(self.slot):
            k = self.slot == s; tgt = max(8, int(n * k.sum() / tot))
            t2 = simplify(self.V[src], TT[k], tgt, uv, [0.5, 0.5], None if lock is None else lock[src])
            out_T.append(src[t2]); out_UV.append(uv[t2]); out_S.append(np.full(len(t2), s))
        self.T = np.concatenate(out_T); self.UV = np.concatenate(out_UV); self.slot = np.concatenate(out_S)
        return self.sub(np.ones(len(self.T), bool))


VA_DEFAULT = {'cw': 0.0, 'fit': 1.0, 'ao': 1.0}


def merge(gs):
    gs = [g for g in gs if g is not None]
    out = gs[0]
    for g in gs[1:]: out = out + g
    return out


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


def hem(g, thick=0.004, lip=0.012, sel=None, slot=None):
    """Fold boundary edges inward to give cloth visible thickness."""
    be = boundary_edges(g.T)
    if sel is not None: be = be[sel[be].all(1)]
    if not len(be): return g
    N = g.N
    # inward tangent per boundary vertex
    cen = {}
    inward = np.zeros_like(g.V)
    fc = g.V[g.T].mean(1)
    emap = {}
    bset = set(map(tuple, be.tolist()))
    for ti, t in enumerate(g.T):
        for j in range(3):
            k = (int(t[j]), int(t[(j + 1) % 3]))
            if k in bset: emap[k] = (ti, j)
    for (a, b), (ti, j) in emap.items():
        d = fc[ti] - (g.V[a] + g.V[b]) / 2; inward[a] += d; inward[b] += d
    bv = np.unique(be); idx = {v: i for i, v in enumerate(bv)}
    inw = norm(inward[bv] - N[bv] * (inward[bv] * N[bv]).sum(1, keepdims=True))
    n0 = len(g.V); m = len(bv)
    r1 = g.V[bv] - N[bv] * thick * 0.6 - inw * thick * 0.3
    r2 = g.V[bv] - N[bv] * thick + inw * lip
    T, UV, S = [], [], []
    for (a, b), (ti, j) in emap.items():
        ia, ib = idx[a], idx[b]; ua, ub = g.UV[ti, j], g.UV[ti, (j + 1) % 3]
        A1, B1, A2, B2 = n0 + ia, n0 + ib, n0 + m + ia, n0 + m + ib
        T += [[b, a, A1], [b, A1, B1], [B1, A1, A2], [B1, A2, B2]]
        UV += [[ub, ua, ua], [ub, ua, ub], [ub, ua, ua], [ub, ua, ub]]
        S += [g.slot[ti] if slot is None else slot] * 4
    ext = lambda A: np.concatenate([A, A[bv], A[bv]])
    o = G(np.concatenate([g.V, r1, r2]), np.concatenate([g.T, T]), np.concatenate([g.UV, UV]), np.concatenate([g.slot, S]), None if g.W is None else ext(g.W))
    o.va = {k: ext(v) for k, v in g.va.items()}; o.meta = dict(g.meta); return o


def solidify(g, thick=0.004, inner_slot=None):
    """Full double-sided shell with closed rims."""
    N = g.N; n = len(g.V)
    inner = G(g.V - N * thick, g.T[:, ::-1] + 0, g.UV[:, ::-1], g.slot if inner_slot is None else inner_slot, g.W); inner.va = dict(g.va)
    be = boundary_edges(g.T)
    # uv lookup
    vuv = np.zeros((n, 2)); vuv[g.T.ravel()] = g.UV.reshape(-1, 2); vs = np.zeros(n, int); vs[g.T.ravel()] = np.repeat(g.slot, 3)
    o = g + inner
    if len(be):
        a, b = be[:, 0], be[:, 1]
        T = np.concatenate([np.stack([b, a, a + n], 1), np.stack([b, a + n, b + n], 1)])
        o.T = np.concatenate([o.T, T]); o.UV = np.concatenate([o.UV, vuv[T % n]]); o.slot = np.concatenate([o.slot, vs[T[:, 0] % n]])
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
    T = np.concatenate([np.stack([a, b, c], 1), np.stack([a, c, d], 1)])
    UV = np.concatenate([np.stack([ua, ub, uc], 1), np.stack([ua, uc, ud], 1)])
    g = G(V, T, UV, slot)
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


# ------------------------------------------------------------------ transferred MakeHuman clothes
@functools.lru_cache(None)
def mh_src(fem):
    b = body(); v = b.M.shape(mh.macro(0 if fem else 1))
    return v, Surface(v * 0.1, b.M.T)


def credit(name):
    """(name, author, license, source) from the pack manifest."""
    import json, glob
    d = os.path.dirname(mh.find(name)); pack = os.path.relpath(d, SRC).split(os.sep)[0]
    for f in glob.glob(f'{SRC}/{pack}/packs/*.json'):
        e = json.load(open(f)).get(name)
        if e:
            lic = e.get('license', '')
            assert lic in ('CC0', 'CC-BY'), (name, lic)
            own = mh.proxy(name)['meta'].get('license', '')
            import re; assert not re.search(r'gpl|\bnc\b|-nc|-sa\b|non.?commercial', own.lower()), (name, own)
            return (name, e.get('author', ''), lic, e.get('source', ''), pack)
    assert pack == 'makehuman_system_assets', name
    return (name, 'MakeHuman team', 'CC0', 'https://static.makehumancommunity.org/assets/assetpacks.html', pack)


def from_mh(F, name, gap=0.006, push=True, keep=None, ease=0.0, sub=None, pre=None):
    p = mh.proxy(name); mv = F.mhv()
    V = mh.fit(p, mv) * 0.1
    g = G(V, p['T'].copy(), p['TUV'].copy()).weld(1e-5)
    g.meta['src'] = name; g.meta['tex'] = p['tex']; g.meta['credit'] = credit(name)
    if pre is not None: g = pre(g) or g
    if keep is not None: g = g.sub(keep(g)); g.meta['cut'] = True
    el = np.linalg.norm(g.V[g.T[:, 0]] - g.V[g.T[:, 1]], axis=1).mean()
    if sub or (sub is None and el > 0.022 and len(g.T) < 5000):
        g = subdivide(g)
        bnd = np.ones(len(g.V)); bnd[np.unique(boundary_edges(g.T))] = 0
        g.V = taubin(g.V, g.A, 3, bnd)
    if push:
        v0, S0 = mh_src(F.name.startswith('f'))
        # clearance the author intended
        V0 = mh.fit(p, v0) * 0.1
        ti, bw, _ = S0.closest(V0); sd0 = ((V0 - S0.point(ti, bw)) * S0.interp(S0.N, ti, bw)).sum(1)
        want = np.clip(sd0[cKDTree(V).query(g.V)[1]], gap, max(gap, 0.012))
        g.V = coherent_out(g, F.S, want + ease)
        g.V = cover_out(g, F, gap * 0.7 + ease)
    g.W = F.weights(g.V, 8, 3, g.A)
    return g


def coherent_out(g, S, gap, it=4, radius=0.025):
    """Push a garment off the body with a spatially smooth field so overlapping layers keep their order."""
    V = g.V.copy(); gap = np.broadcast_to(gap, (len(V),))
    tree = cKDTree(V); k = min(24, len(V))
    d, nb = tree.query(V, k=k); w = np.exp(-(d / radius) ** 2); w /= w.sum(1, keepdims=True)
    A = g.A
    for _ in range(it):
        ti, bw, dist = S.closest(V); q = S.point(ti, bw); n = norm(S.interp(S.N, ti, bw))
        sd = ((V - q) * n).sum(1)
        need = np.where(dist < 0.08, np.maximum(gap - sd, 0), 0)
        D = n * need[:, None]
        # dilate then blur
        mag = np.linalg.norm(D, axis=1)
        pick = nb[np.arange(len(V)), np.argmax(mag[nb] * np.exp(-(d / radius) ** 2), 1)]
        Dm = D[pick] * np.exp(-(np.linalg.norm(g.V[pick] - g.V, axis=1) / (radius * 1.5)) ** 2)[:, None]
        Dm = np.where((mag >= np.linalg.norm(Dm, axis=1))[:, None], D, Dm)
        Ds = (Dm[nb] * w[..., None]).sum(1)
        V = V + Ds * 1.2
    return V


def cover_out(g, F, gap, it=2):
    """Reverse test: body points poking through garment faces push those faces out."""
    P = F.V[F.mid]; N = F.N[F.mid]; V = g.V.copy(); A = g.A
    be = np.unique(boundary_edges(g.T)); bt = cKDTree(g.V[be]) if len(be) else None
    for _ in range(it):
        S = Surface(V, g.T); ti, bw, d = S.closest(P)
        q = S.point(ti, bw); sd = ((q - P) * N).sum(1)
        lat = np.linalg.norm((q - P) - N * sd[:, None], axis=1)
        k = (d < 0.03) & (sd < gap) & (lat < 0.004)
        if bt is not None: k &= bt.query(q)[0] > 0.02
        D = np.zeros_like(V); M = np.zeros(len(V))
        need = (gap - sd)[k]
        for c in range(3):
            vi = g.T[ti[k], c]; o = np.argsort(need)
            vi, nn, NN = vi[o], need[o], N[k][o]
            better = nn > M[vi]
            M[vi[better]] = nn[better]; D[vi[better]] = NN[better] * nn[better, None]
        Ds = smooth(D, A, 2)
        V = V + np.where((M > np.linalg.norm(Ds, axis=1))[:, None], D, Ds)
    return V


def relax_out(g, S, gap, it=3, sm=2):
    V = g.V.copy(); A = g.A
    for _ in range(it):
        D = S.push_out(V, gap) - V
        Ds = smooth(D, A, sm)
        L0, L1 = np.linalg.norm(D, axis=1), np.linalg.norm(Ds, axis=1)
        V = V + np.where((L0 > L1)[:, None], D, Ds)
    return V


# ------------------------------------------------------------------ shells from the mannequin
def shell(F, field, ease=0.01, relax=10, drape=0.0, sub=0, loose=0.0, margin=0.08, fall=0.15, legs=0.0, leg_fall=0.06):
    """Garment shell over the mannequin where field(C) > 0.
    loose: 0..1 how far the cloth bridges hollows and ignores anatomy."""
    f = field(F.C) if callable(field) else field
    g = G(F.mV.copy(), F.mT.copy(), F.mUV.copy(), 0, F.Wh[F.mid].copy()); g.va['f'] = np.asarray(f, float)
    g = cut(g, g.va['f'] + margin)
    for _ in range(sub): g = subdivide(g)
    C = F.coords(g.V, canon_w(g.W))
    e = ease(C) if callable(ease) else np.full(len(g.V), float(ease))
    A = g.A; N = norm(smooth(vnormals(g.V, g.T), A, 8))
    V = g.V + N * e[:, None]
    g.V = V
    if drape: g.V = hang(g, F, drape, fall, e)
    if legs: g.V = leg_hang(g, F, legs, leg_fall)
    V = g.V
    it = int(relax + loose * 60)
    for k in range(max(1, it // 6)):
        V = smooth(V, A, 6, 0.6)
        V = F.mS.push_out(V, e * (0.85 if not loose else 0.7))
    g.V = smooth(V, A, 2, 0.5); g.va['ease'] = e
    g.V = F.S.push_out(g.V, np.minimum(e, 0.004) * 0.8)
    if callable(field):
        C2 = F.coords(g.V, canon_w(g.W)); g.va['f'] = np.asarray(field(C2), float)
    g = cut(g, g.va['f'])
    # drop crumbs
    lab = components(g.T, len(g.V))[g.T[:, 0]]; u, c = np.unique(lab, return_counts=True)
    if len(u) > 1: g = g.sub(np.isin(lab, u[c > 20]))
    g.V = smooth_boundary(g.V, g.T, 6)
    del g.va['f']
    return g


def canon_w(W):
    """Fold helper weights back onto canonical bones."""
    o = W[:, :NCANON].copy()
    for h, p, k, d, f in HELPERS:
        if k == 'half': o[:, BI[p]] += W[:, BI[h]] * 0.5; o[:, BI[d]] += W[:, BI[h]] * 0.5
        else: o[:, BI[p]] += W[:, BI[h]]
    return o


def smooth_boundary(V, T, it=5):
    V = V.copy()
    for l in loops(T):
        if len(l) < 6: continue
        P = V[l]
        for _ in range(it): P = 0.5 * P + 0.25 * (np.roll(P, 1, 0) + np.roll(P, -1, 0))
        V[l] = P
    return V


def envelope(F):
    """Convex-hull radius of the torso per height and angle."""
    if getattr(F, '_env', None) is not None: return F._env
    from scipy.spatial import ConvexHull
    zc = F.J['spine'][2]; nb = 72
    ys = np.linspace(F.y(0.70), F.J['upperArmL'][1] - 0.07 * F.s, 50)
    M = F.mV[(F.C['arm'] < 0.25) & (F.C['ax'] < 0.3 * F.s)]
    ang = np.linspace(-np.pi, np.pi, nb, endpoint=False); d = np.stack([np.sin(ang), np.cos(ang)], 1)
    R = np.zeros((len(ys), nb))
    for i, y in enumerate(ys):
        k = np.abs(M[:, 1] - y) < 0.02; Q = np.stack([M[k, 0], M[k, 2] - zc], 1)
        a = Q[ConvexHull(Q).vertices]; e = np.roll(a, -1, 0) - a
        den = d[:, None, 0] * e[None, :, 1] - d[:, None, 1] * e[None, :, 0]
        t = (a[None, :, 0] * e[None, :, 1] - a[None, :, 1] * e[None, :, 0]) / np.where(np.abs(den) < 1e-9, 1e-9, den)
        u = (a[None, :, 0] * d[:, None, 1] - a[None, :, 1] * d[:, None, 0]) / np.where(np.abs(den) < 1e-9, 1e-9, den)
        R[i] = np.where((u >= -1e-6) & (u <= 1 + 1e-6) & (t > 0), t, 0).max(1)
    F._env = (ys, ang, ndimage.gaussian_filter(R, (1, 1), mode=('nearest', 'wrap')), zc)
    return F._env


def hang(g, F, k=1.0, fall=0.15, e=0.0):
    """Cloth bridges hollows and falls from the widest point above."""
    C = F.coords(g.V, canon_w(g.W)); V = g.V
    ys, ang, R, zc = envelope(F)
    H = R.copy(); dy = ys[1] - ys[0]
    for i in range(len(ys) - 2, -1, -1): H[i] = np.maximum(R[i], H[i + 1] - fall * dy)
    H = ndimage.gaussian_filter(H, (1.5, 1.5), mode=('nearest', 'wrap'))
    th = np.arctan2(V[:, 0], V[:, 2] - zc); r = np.hypot(V[:, 0], V[:, 2] - zc)
    fy = (V[:, 1] - ys[0]) / dy; fb = (th + np.pi) / (2 * np.pi) * len(ang)
    tgt = ndimage.map_coordinates(np.concatenate([H, H[:, :1]], 1), [np.clip(fy, 0, len(ys) - 1), fb], order=1, mode='nearest') + e
    w = ss(len(ys) - 1, len(ys) - 7, fy) * ss(-3, 2, fy) * (1 - ss(0.05, 0.4, C['arm']))
    d = smooth(np.maximum(tgt - r, 0) * w * k, g.A, 3)
    return V + np.stack([np.sin(th), 0 * th, np.cos(th)], 1) * d[:, None]


def leg_hang(g, F, k=1.0, fall=0.05, start=0.3):
    """Straighten trouser legs below the thigh."""
    C = F.coords(g.V, canon_w(g.W)); V = g.V.copy(); out = V.copy()
    for s, sg in (('L', 1), ('R', -1)):
        a, c = F.J['thigh' + s], F.J['foot' + s]
        sel = np.where((V[:, 0] * sg > 0) & (C['tl'] > start))[0]
        cen = lambda y: a + (c - a) * ((a[1] - y) / (a[1] - c[1]))[:, None]
        r = V[sel] - cen(V[sel, 1]); r[:, 1] = 0; L = np.linalg.norm(r, axis=1); th = np.arctan2(r[:, 0], r[:, 2])
        nb = 24; bi = ((th + np.pi) / (2 * np.pi) * nb).astype(int) % nb; o = L.copy()
        for b in range(nb):
            idx = np.where(bi == b)[0]; idx = idx[np.argsort(-V[sel[idx], 1])]; cur = 0; ly = None
            for i in idx:
                y = V[sel[i], 1]
                if ly is not None: cur -= (ly - y) * fall
                cur = max(cur, L[i]); ly = y; o[i] = cur
        out[sel] += norm(r) * ((o - L) * k)[:, None]
    D = smooth(out - V, g.A, 4)
    return V + D


# ------------------------------------------------------------------ folds
def creases(U, V, circ, L, wk=1.0):
    """Sum of individual tapered folds in an unwrapped (u around, v along) frame, metres.
    L: rows of (u, v, angle, half length, half width, amplitude, bend)."""
    out = np.zeros(len(U))
    for u0, v0, a, hl, hw, amp, bend in L:
        hw = hw * wk
        dv = V - v0; reach = hl + hw * 3
        k = np.where(np.abs(dv) < reach)[0]
        if not len(k): continue
        du = (U[k] - u0 + circ / 2) % circ - circ / 2; dv = dv[k]
        c, s_ = np.cos(a), np.sin(a)
        t = (du * c + dv * s_) / hl; q = (-du * s_ + dv * c - bend * t * t * hl) / hw
        env = np.maximum(1 - t * t, 0) ** 1.5
        # soft swell on one side, tighter crease on the other
        out[k] += amp * env * (np.exp(-q * q) - 0.7 * np.exp(-((q - 1.5) / 0.55) ** 2))
    return out


def fold_field(P, C, F, amt=1.0, seed=0, scale=1.0, kind='cloth'):
    """Displacement (metres) of plausible cloth folds at points P with anatomical coords C.
    Each fold is placed on its own, so nothing repeats like corrugation."""
    rng = np.random.default_rng(seed); R = rng.uniform
    x, y = P[:, 0], P[:, 1]
    d = np.zeros(len(P)); wk = 1 / np.sqrt(max(scale, 0.3)) * 1.1
    arm, leg = ss(0.3, 0.7, C['arm']), ss(0.3, 0.7, C['leg']) * ss(0.05, 0.3, C['tl'])
    tor = np.clip(1 - arm - leg, 0, 1)
    def ring(n, v0, v1, circ, tilt, hl, hw, amp, around=None, spread=3.2):
        return [((R(0, circ) if around is None else around + R(-spread, spread)), R(v0, v1), R(-tilt, tilt) + (np.pi if rng.random() < 0.5 else 0),
                 R(*hl), R(*hw), amp * R(0.5, 1.2), R(-0.25, 0.25)) for _ in range(n)]
    for sg in (1, -1):
        side = (x * sg) >= 0
        # sleeve: u around (0 front), v down the arm
        ra = 0.05; ca = 2 * np.pi * ra; la = 0.28
        L = ring(6, 0.8 * la, 1.25 * la, ca, 0.6, (0.04, 0.08), (0.010, 0.016), 0.0045, 0.0, 0.11)
        L += ring(4, 1.6 * la, 1.95 * la, ca, 0.5, (0.04, 0.08), (0.009, 0.014), 0.004)
        L += ring(3, 1.25 * la, 1.6 * la, ca, 0.9, (0.04, 0.07), (0.012, 0.018), 0.0025)
        L += [(R(0, ca), R(0.05, 0.45) * la, R(0.7, 1.2) * rng.choice([-1, 1]), R(0.05, 0.09), R(0.012, 0.018), 0.003 * R(0.6, 1.2), R(-0.2, 0.2)) for _ in range(4)]
        k = np.where(side & (arm > 0.01))[0]
        if len(k): d[k] += arm[k] * creases(C['aa'][k] * ra, C['ta'][k] * la, ca, L, wk)
        # trouser leg
        rl = 0.075; cl = 2 * np.pi * rl; ll = 0.43
        L = ring(4, 0.9 * ll, 1.15 * ll, cl, 0.5, (0.05, 0.10), (0.012, 0.018), 0.0045, np.pi * rl, 0.14)
        L += ring(2, 0.85 * ll, 1.2 * ll, cl, 0.6, (0.05, 0.09), (0.014, 0.02), 0.003)
        L += ring(5, 1.72 * ll, 1.98 * ll, cl, 0.45, (0.05, 0.10), (0.011, 0.016), 0.005)
        L += [(R(0, cl), R(0.5, 1.6) * ll, np.pi / 2 + R(-0.3, 0.3), R(0.10, 0.2), R(0.02, 0.03), 0.003 * R(0.6, 1.2), R(-0.1, 0.1)) for _ in range(4)]
        L += [(R(-0.06, 0.04), R(0.12, 0.4) * ll, R(0.35, 0.7), R(0.05, 0.09), R(0.012, 0.018), 0.0035 * R(0.6, 1.2), R(-0.15, 0.15)) for _ in range(4)]
        L += [(np.pi * rl + R(-0.06, 0.06), R(0.15, 0.35) * ll, R(-0.3, 0.3), R(0.05, 0.09), R(0.012, 0.018), 0.0035, R(-0.2, 0.2)) for _ in range(3)]
        lw = ss(0.3, 0.7, C['leg'])
        k = np.where(side & (lw > 0.01))[0]
        if len(k): d[k] += lw[k] * creases(C['al'][k] * rl, C['tl'][k] * ll, cl, L, wk)
    # torso
    rt = 0.15; ct = 2 * np.pi * rt; wy, cy = F.y(1.08), F.y(1.36)
    L = ring(7, wy - 0.08, wy + 0.08, ct, 0.5, (0.06, 0.12), (0.012, 0.02), 0.0035)
    for sg in (1, -1):
        for fb in (0.0, np.pi * rt):
            for _ in range(3):  # pulls fanning down from each armpit
                u0 = fb + sg * (R(0.08, 0.2) if fb == 0 else -R(0.08, 0.2)); dirn = sg if fb == 0 else -sg
                L.append((u0, cy - R(0.04, 0.2), dirn * R(0.5, 1.0), R(0.07, 0.13), R(0.014, 0.022), 0.0035 * R(0.6, 1.2), R(-0.15, 0.15)))
    L += [(R(0, ct), R(F.y(0.85), wy + 0.05), np.pi / 2 + R(-0.25, 0.25), R(0.08, 0.16), R(0.022, 0.035), 0.0035 * R(0.5, 1.2), R(-0.1, 0.1)) for _ in range(9)]
    L += ring(4, wy + 0.1, cy, ct, 0.8, (0.06, 0.12), (0.016, 0.024), 0.002)
    k = np.where(tor > 0.01)[0]
    if len(k): d[k] += tor[k] * creases(C['th'][k] * rt, y[k], ct, L, wk)
    d += (fbm3(P, 6, 2, seed + 9) - 0.5) * 0.006
    return d * amt


def add_folds(g, F, amt=1.0, seed=0, scale=0.6, mask=None):
    C = F.coords(g.V, canon_w(g.W)); d = fold_field(g.V, C, F, amt, seed, scale)
    if mask is not None: d = d * mask
    g.V = g.V + g.N * d[:, None]
    g.V = F.mS.push_out(g.V, 0.003)
    return g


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


# ------------------------------------------------------------------ baking
class Bake:
    """Per-texel attributes of a garment for painting its maps."""
    def __init__(self, g, F, n=512):
        self.g, self.F, self.n = g, F, n
        src, uv, TT = split_uv(g.T, g.UV)
        self.m = UVMap(uv, TT, n); self.ST = g.T
        self.P = self.get(g.V); self.N = norm(self.get(g.N))
        self.slot = g.slot[self.m.tid]
        self._C = None
        self.h = np.zeros(len(self.P)); self.shade = np.ones(len(self.P)); self.mask = np.zeros(len(self.P))
        self.col = None; self.cov = None
        self.texel = uv_metres(g) / n

    def paint(self, c, k=1.0):
        """Lay full colour c (hex or [n,3] sRGB) over the garment with coverage k."""
        if self.col is None: self.col = np.full((len(self.P), 3), 0.5); self.cov = np.zeros(len(self.P))
        c = hexc(c) if isinstance(c, str) else np.asarray(c, float)
        k = np.broadcast_to(np.asarray(k, float), (len(self.P),))[:, None]
        c = np.broadcast_to(c, self.col.shape)
        w = np.where(self.cov[:, None] > 0, k, (k > 0) * 1.0)
        self.col = self.col * (1 - w) + c * w; self.cov = self.cov + (1 - self.cov) * k[:, 0]
        return self

    def get(self, a): return self.m.get(a, self.ST)
    @property
    def C(self):
        if self._C is None:
            Cv = self.F.coords(self.g.V, canon_w(self.g.W))
            self._C = {k: self.get(v) for k, v in Cv.items()}
            # angles: recompute to avoid blending across the wrap
            Cv2 = self.F.coords(self.P, np.zeros((len(self.P), NBONE)))
            for k in ('aa', 'al', 'th', 'ta', 'tl', 'ra', 'rl'): self._C[k] = Cv2[k]
        return self._C

    def folds(self, amt=1.0, seed=0, scale=1.3, where=None):
        d = fold_field(self.P, self.C, self.F, amt, seed, scale)
        self.h += d if where is None else d * where
        return self

    def seam(self, dist, width=0.0015, depth=0.0012, stitch=0.006, where=1.0, along=None):
        """Groove along dist==0 with optional topstitching either side."""
        a = np.abs(dist)
        groove = np.exp(-(a / width) ** 2) * where
        self.h -= groove * depth; self.h += np.exp(-((a - width * 3) / (width * 2.5)) ** 2) * depth * 0.35 * where
        self.shade *= 1 - 0.35 * groove
        if stitch:
            st = np.exp(-((a - stitch) / (width * 0.6)) ** 2) * where
            if along is not None: st = st * (np.sin(along * 2 * np.pi / 0.006) > -0.2)
            self.h -= st * depth * 0.4; self.shade *= 1 - 0.18 * st
        return self

    def edge_dist(self):
        be = boundary_edges(self.g.T)
        if not len(be): return np.ones(len(self.P))
        a, b = self.g.V[be[:, 0]], self.g.V[be[:, 1]]
        pts = np.concatenate([a + (b - a) * t for t in np.linspace(0, 1, 6)])
        return cKDTree(pts).query(self.P)[0]

    def img(self, v, fill=0.0): return self.m.img(v, fill)

    def maps(self, strength=1.0, cavity=0.5):
        """-> (normal+shade rgb, mask)."""
        n = self.n
        H = self.img(self.h)
        H = ndimage.gaussian_filter(H, 0.7)
        nrm = height_to_normal(H / self.texel, strength)
        edge = ndimage.gaussian_filter(ndimage.binary_erosion(self.m.cov, iterations=2).astype(float), 1.5)
        cav = H - ndimage.gaussian_filter(H, n / 60)
        sh = self.img(self.shade, 1.0) * np.clip(1 + cav / 0.004 * cavity * 0.5, 0.6, 1.25)
        nxy = 0.5 + (nrm[..., :2] - 0.5) * edge[..., None]
        return np.concatenate([nxy, sh[..., None]], -1), self.img(self.mask)


def save_map(name, nsh, mask=None, q=88):
    """nsh: [n,n,3] with nx, ny in 0..1 and shade around 1.0."""
    img = nsh.copy(); img[..., 2] = np.clip(img[..., 2] / 1.6, 0, 1)
    if mask is not None and np.max(mask) > 0.01: img = np.concatenate([img, np.repeat(np.clip(mask, 0, 1)[..., None], 3, -1)], 0)
    save_img(img, f'wear/{name}.webp', q)
    return f'wear/{name}.webp'


def save_cmap(name, col, cov, q=88):
    save_img(np.concatenate([col, np.repeat(np.clip(cov, 0, 1)[..., None], 3, -1)], 0), f'wear/{name}_c.webp', q)
    return f'wear/{name}_c.webp'


def lum(c): return c[..., 0] * 0.3 + c[..., 1] * 0.59 + c[..., 2] * 0.11


def mh_maps(g, n=512, mask_fn=None, contrast=1.0, nstrength=1.0, regions=None):
    """Convert a MakeHuman garment's textures into neutral shade + normal."""
    tex = g.meta['tex']
    src, uv, TT = split_uv(g.T, g.UV); m = UVMap(uv, TT, n)
    cov = ndimage.binary_dilation(m.cov, iterations=2)
    if 'diffuse' in tex:
        im = load_img(tex['diffuse'], 'RGBA', n); col = im[..., :3].astype(float)
    else: col = np.full((n, n, 3), 0.5)
    l = lum(col)
    mask = mask_fn(col) if mask_fn else np.zeros((n, n))
    # normalise luminance per region so that tinting works
    slot = np.zeros((n, n)); slot[m.cov] = g.slot[m.tid]; slot = dilate(slot, m.cov)
    shade = np.ones((n, n))
    for s in np.unique(g.slot):
        for mk in (mask > 0.5, mask <= 0.5):
            k = (slot == s) & mk & m.cov
            if k.sum() < 10: continue
            ref = np.percentile(l[k], 60)
            kk = (slot == s) & mk
            shade[kk] = 1 + (l[kk] / max(ref, 0.03) - 1) * contrast * (0.5 if ref < 0.08 else 1.0)
    shade = np.clip(shade, 0.3, 1.6)
    if 'normalmap' in tex:
        nr = load_img(tex['normalmap'], 'RGB', n).astype(float)
        nxy = 0.5 + (nr[..., :2] - 0.5) * nstrength
    elif 'bumpmap' in tex or 'bump' in tex:
        bm = load_img(tex.get('bumpmap') or tex['bump'], 'L', n).astype(float)
        nxy = height_to_normal(ndimage.gaussian_filter(bm, 0.8) * 6, nstrength)[..., :2]
    else:
        nxy = height_to_normal(ndimage.gaussian_filter(l, 1.0) * 4, 0.6 * nstrength)[..., :2]
    if 'aomap' in tex: shade *= 0.4 + 0.6 * load_img(tex['aomap'], 'L', n)
    out = np.concatenate([nxy, shade[..., None]], -1)
    return dilate(out, cov), dilate(mask, cov)


@functools.lru_cache(None)
def mh_head():
    """MakeHuman proxy (decimetres) registered so that its head matches the template head, in template head space."""
    def make():
        b = body(); B = b.B; H = gnm.head()
        k = np.where(H.g('hockey_mask'))[0]
        A, Bv = H.V[k], B.V[b.hm[k]]; ca, cb = A.mean(0), Bv.mean(0)
        s = np.sqrt(((Bv - cb) ** 2).sum() / ((A - ca) ** 2).sum()); off = cb - ca * s
        V = B.V.copy(); V[b.hm] = H.V * s + off
        J, tips = b.joints(B.J, B.V)
        v = b.M.shape(mh.macro(0.5)) * 0.1
        R = b.register(v, V, J, tips, stiff=(200, 80, 30, 10, 4, 2, 1))
        return (R - off) / s * 10
    return cached('mhhead1', make)


def mh_on_head(name):
    """A MakeHuman head accessory or hairstyle in template head space."""
    p = mh.proxy(name); V = mh.fit(p, mh_head()) * 0.1
    g = G(V, p['T'].copy(), p['TUV'].copy()).weld(1e-5)
    g.meta.update(src=name, tex=p['tex'], credit=credit(name)); return g
