"""Mesh helpers for the scanned head: ordered loops, a triangle-id rasteriser, closest points and simplification.
Adapted from tests/the-matrix/cast/build/geo.py."""
import os, pickle, subprocess, tempfile
import numpy as np
from numba import njit, prange
from scipy import ndimage, sparse
from scipy.spatial import cKDTree
from common import HERE, WORK, norm, sstep, mix, normals, adjacency, smooth, components


def fnormals(V, T): return norm(np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]))


def msmooth(x, A, it=1, k=.5, mask=None):
    """Smoothing held back where mask is low."""
    if mask is None: return smooth(x, A, it, k)
    d = np.asarray(A.sum(1)).ravel(); M = sparse.diags(1 / np.maximum(d, 1)) @ A
    m = np.asarray(mask, float) * k * (d > 0)
    if x.ndim == 2: m = m[:, None]
    for _ in range(it): x = x + (M @ x - x) * m
    return x


def taubin(x, A, it=5, mask=None):
    d = np.asarray(A.sum(1)).ravel(); M = sparse.diags(1 / np.maximum(d, 1)) @ A
    m = (np.ones(len(x)) if mask is None else np.asarray(mask, float)) * (d > 0)
    if x.ndim == 2: m = m[:, None]
    for _ in range(it):
        x = x + (M @ x - x) * (.5 * m); x = x + (M @ x - x) * (-.53 * m)
    return x


def rings(T):
    """Ordered open boundaries."""
    E = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); key = np.sort(E, 1)
    _, inv, c = np.unique(key, axis=0, return_inverse=True, return_counts=True)
    nxt = dict(E[c[inv.ravel()] == 1].tolist()); out = []
    while nxt:
        a, b = nxt.popitem(); r = [a]
        while b in nxt: r.append(b); b = nxt.pop(b)
        out.append(np.array(r))
    return sorted(out, key=len, reverse=True)


def split_uv(F, FUV):
    """Per-corner uvs -> (source vertex, uv, triangles)."""
    q = np.round(FUV.reshape(-1, 2) * 200000).astype(np.int64)
    key = np.stack([F.ravel(), q[:, 0], q[:, 1]], 1)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    return F.ravel()[first], FUV.reshape(-1, 2)[first], inv.ravel().reshape(-1, 3)

@njit(cache=True)
def _raster(P, T, W, H, zbuf, tid, bary, cull):
    for t in range(T.shape[0]):
        i0, i1, i2 = T[t, 0], T[t, 1], T[t, 2]
        x0, y0, z0 = P[i0, 0], P[i0, 1], P[i0, 2]
        x1, y1, z1 = P[i1, 0], P[i1, 1], P[i1, 2]
        x2, y2, z2 = P[i2, 0], P[i2, 1], P[i2, 2]
        den = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2)
        if abs(den) < 1e-12: continue
        if cull and den > 0: continue
        xa = max(int(np.floor(min(x0, x1, x2))), 0); xb = min(int(np.ceil(max(x0, x1, x2))), W - 1)
        ya = max(int(np.floor(min(y0, y1, y2))), 0); yb = min(int(np.ceil(max(y0, y1, y2))), H - 1)
        inv = 1.0 / den
        for y in range(ya, yb + 1):
            py = y + 0.5
            for x in range(xa, xb + 1):
                px = x + 0.5
                w0 = ((y1 - y2) * (px - x2) + (x2 - x1) * (py - y2)) * inv
                w1 = ((y2 - y0) * (px - x2) + (x0 - x2) * (py - y2)) * inv
                w2 = 1.0 - w0 - w1
                if w0 < -1e-6 or w1 < -1e-6 or w2 < -1e-6: continue
                z = w0 * z0 + w1 * z1 + w2 * z2
                if z < zbuf[y, x]:
                    zbuf[y, x] = z; tid[y, x] = t
                    bary[y, x, 0] = w0; bary[y, x, 1] = w1; bary[y, x, 2] = w2


def raster_id(P, T, W, H, cull=False):
    P = np.asarray(P, np.float64)
    if P.shape[1] == 2: P = np.concatenate([P, np.zeros((len(P), 1))], 1)
    zb = np.full((H, W), np.inf); tid = np.full((H, W), -1, np.int64); b = np.zeros((H, W, 3))
    _raster(P, np.asarray(T, np.int64), W, H, zb, tid, b, cull)
    return tid, b, zb




class UVMap:
    """Triangle and barycentrics under every texel of a uv layout (v down)."""
    def __init__(self, uv, T, W, H=None):
        H = H or W; self.W, self.H, self.T = W, H, np.asarray(T)
        tid, b, _ = raster_id(uv * [W, H], T, W, H)
        self.cov = tid >= 0; self.tid = tid[self.cov]; self.b = b[self.cov].astype(np.float32); self.tri = self.T[self.tid]; self._fill = None

    def get(self, attr, T=None):
        tri = self.tri if T is None else np.asarray(T)[self.tid]; a = np.asarray(attr, np.float32)
        return (a[tri] * self.b).sum(1) if a.ndim == 1 else (a[tri] * self.b[:, :, None]).sum(1)

    def img(self, vals, fill=0., dilate=True):
        vals = np.asarray(vals, np.float32); out = np.full((self.H, self.W) + vals.shape[1:], fill, np.float32); out[self.cov] = vals
        return self.dilate(out) if dilate else out

    def dilate(self, img):
        if self._fill is None: self._fill = ndimage.distance_transform_edt(~self.cov, return_indices=True)[1]
        return img[self._fill[0], self._fill[1]]

    def bake(self, attr, T=None): return self.img(self.get(attr, T))


def basis(d):
    x = norm(d); ref = np.array([0, 1, 0.]) if abs(x[1]) < .9 else np.array([1, 0, 0.])
    y = norm(ref - x * (ref @ x)); return np.stack([x, y, np.cross(x, y)], 1)


def fib(n):
    i = np.arange(n) + .5; phi = np.arccos(1 - 2 * i / n); th = np.pi * (1 + 5 ** .5) * i
    return np.stack([np.cos(th) * np.sin(phi), np.sin(th) * np.sin(phi), np.cos(phi)], 1)


def visibility(P, N, V, T, D, res=512, bias=.0012):
    """For each direction, how far behind the nearest surface each point lies (0 when it sees out)."""
    c = (V.min(0) + V.max(0)) / 2; r = np.linalg.norm(V - c, axis=1).max() * 1.02
    for d in D:
        F = basis(d)
        def proj(X):
            q = (X - c) @ F; return np.stack([(q[:, 1] / r * .5 + .5) * res, (q[:, 2] / r * .5 + .5) * res, -q[:, 0]], 1)
        _, _, zb = raster_id(proj(V), T, res, res); q = proj(P + N * bias)
        yield d, q[:, 2] - zb[np.clip(q[:, 1].astype(int), 0, res - 1), np.clip(q[:, 0].astype(int), 0, res - 1)]


def ao(P, N, V, T, ndir=64, radius=.08, res=512, bias=.0012):
    occ = np.zeros(len(P)); tot = np.zeros(len(P))
    for d, depth in visibility(P, N, V, T, fib(ndir), res, bias):
        w = np.maximum(N @ d, 0); occ += np.where(depth > bias, 1 - sstep(radius * .5, radius * 1.5, depth) * .6, 0.) * w; tot += w
    return 1 - occ / np.maximum(tot, 1e-6)


@njit(cache=True)
def _closest(p, a, b, c):
    ab = b - a; ac = c - a; ap = p - a
    d1 = ab[0]*ap[0]+ab[1]*ap[1]+ab[2]*ap[2]; d2 = ac[0]*ap[0]+ac[1]*ap[1]+ac[2]*ap[2]
    if d1 <= 0 and d2 <= 0: return 1.0, 0.0, 0.0
    bp = p - b
    d3 = ab[0]*bp[0]+ab[1]*bp[1]+ab[2]*bp[2]; d4 = ac[0]*bp[0]+ac[1]*bp[1]+ac[2]*bp[2]
    if d3 >= 0 and d4 <= d3: return 0.0, 1.0, 0.0
    vc = d1*d4 - d3*d2
    if vc <= 0 and d1 >= 0 and d3 <= 0:
        v = d1 / (d1 - d3); return 1 - v, v, 0.0
    cp = p - c
    d5 = ab[0]*cp[0]+ab[1]*cp[1]+ab[2]*cp[2]; d6 = ac[0]*cp[0]+ac[1]*cp[1]+ac[2]*cp[2]
    if d6 >= 0 and d5 <= d6: return 0.0, 0.0, 1.0
    vb = d5*d2 - d1*d6
    if vb <= 0 and d2 >= 0 and d6 <= 0:
        w = d2 / (d2 - d6); return 1 - w, 0.0, w
    va = d3*d6 - d5*d4
    if va <= 0 and (d4 - d3) >= 0 and (d5 - d6) >= 0:
        w = (d4 - d3) / ((d4 - d3) + (d5 - d6)); return 0.0, 1 - w, w
    den = 1.0 / (va + vb + vc + 1e-30); v = vb * den; w = vc * den
    return 1 - v - w, v, w


@njit(cache=True, parallel=True)
def _closest_many(Q, V, T, cand, FN, QN, use_n):
    n = Q.shape[0]; ti = np.zeros(n, np.int64); bw = np.zeros((n, 3)); dist = np.zeros(n)
    for i in prange(n):
        best = 1e30; p = Q[i]
        for k in range(cand.shape[1]):
            t = cand[i, k]
            a = V[T[t, 0]]; b = V[T[t, 1]]; c = V[T[t, 2]]
            w0, w1, w2 = _closest(p, a, b, c)
            dx = a[0]*w0+b[0]*w1+c[0]*w2-p[0]; dy = a[1]*w0+b[1]*w1+c[1]*w2-p[1]; dz = a[2]*w0+b[2]*w1+c[2]*w2-p[2]
            d = (dx*dx+dy*dy+dz*dz) ** 0.5
            s = d
            if use_n:
                dt = FN[t, 0]*QN[i, 0]+FN[t, 1]*QN[i, 1]+FN[t, 2]*QN[i, 2]
                if dt < 0.2: s = d + 0.02 * (0.2 - dt) + 0.005
            if s < best:
                best = s; ti[i] = t; bw[i, 0] = w0; bw[i, 1] = w1; bw[i, 2] = w2; dist[i] = d
    return ti, bw, dist


class Surface:
    def __init__(self, V, T):
        self.V = np.asarray(V, float); self.T = np.asarray(T, np.int64)
        self.C = self.V[self.T].mean(1); self.tree = cKDTree(self.C)
        self.FN = fnormals(self.V, self.T); self.N = normals(self.V, self.T)

    def closest(self, Q, QN=None, k=16):
        Q = np.asarray(Q, float)
        _, cand = self.tree.query(Q, k=min(k, len(self.T)))
        cand = cand.reshape(len(Q), -1).astype(np.int64)
        qn = np.asarray(QN, float) if QN is not None else np.zeros_like(Q)
        return _closest_many(Q, self.V, self.T, cand, self.FN, qn, QN is not None)

    def interp(self, attr, ti, bw, T=None):
        tri = (self.T if T is None else T)[ti]; a = np.asarray(attr)
        if a.ndim == 1: return (a[tri] * bw).sum(1)
        return (a[tri] * bw[:, :, None]).sum(1)

    def point(self, ti, bw): return self.interp(self.V, ti, bw)

    def push_out(self, Q, gap):
        """Push points that lie inside (or closer than gap) out along the surface normal."""
        ti, bw, _ = self.closest(Q)
        p = self.point(ti, bw); n = norm(self.interp(self.N, ti, bw))
        d = ((Q - p) * n).sum(1)
        g = np.broadcast_to(gap, d.shape)
        return Q + n * np.maximum(g - d, 0)[:, None]




def simplify(V, T, target, attr=None, weights=None, lock=None, flags=(), err=1.0):
    """Fewer triangles over the same vertices (meshoptimizer)."""
    if target >= len(T): return np.asarray(T)
    if attr is None: attr = np.zeros((len(V), 1)); weights = [0.0]
    attr = np.asarray(attr, np.float32).reshape(len(V), -1)
    lock = np.zeros(len(V), np.uint8) if lock is None else np.asarray(lock, np.uint8)
    with tempfile.TemporaryDirectory() as d:
        with open(d + '/i', 'wb') as f:
            f.write(np.asarray(V, np.float32).tobytes()); f.write(np.asarray(T, np.uint32).tobytes()); f.write(attr.tobytes()); f.write(lock.tobytes())
        subprocess.run(['node', os.path.join(HERE, 'simplify.mjs'), d + '/i', d + '/o', str(len(V)), str(np.size(T)), str(attr.shape[1]),
                        str(int(target)), str(err), ','.join(flags) or '-', ','.join(map(str, weights))], check=True)
        return np.fromfile(d + '/o', np.uint32).astype(np.int64).reshape(-1, 3)


def cached(name, fn):
    os.makedirs(f'{WORK}/cache', exist_ok=True); p = f'{WORK}/cache/{name}.pkl'
    if os.path.exists(p): return pickle.load(open(p, 'rb'))
    r = fn(); pickle.dump(r, open(p + f'.{os.getpid()}', 'wb')); os.replace(p + f'.{os.getpid()}', p); return r
