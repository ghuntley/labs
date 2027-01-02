"""Signed distance fields, ray casting and ambient occlusion."""
import numpy as np
from numba import njit, prange
from scipy import ndimage
from scipy.spatial import cKDTree
from .geo import norm, vnormals, fnormals, ss


def sample_surface(V, T, n=None, spacing=None, seed=0):
    """Random points on a mesh. Returns (P, tri, bary)."""
    rng = np.random.default_rng(seed)
    a, b, c = V[T[:, 0]], V[T[:, 1]], V[T[:, 2]]
    area = 0.5 * np.linalg.norm(np.cross(b - a, c - a), axis=1)
    if n is None: n = int(area.sum() / spacing ** 2)
    cnt = area / max(area.sum(), 1e-12) * n
    k = np.floor(cnt + rng.random(len(T))).astype(int)
    ti = np.repeat(np.arange(len(T)), k)
    r1, r2 = np.sqrt(rng.random(len(ti))), rng.random(len(ti))
    bw = np.stack([1 - r1, r1 * (1 - r2), r1 * r2], 1)
    return (V[T[ti]] * bw[..., None]).sum(1), ti, bw


class Rays:
    """Embree ray queries against a triangle mesh."""
    def __init__(self, V, T):
        import trimesh
        from trimesh.ray.ray_pyembree import RayMeshIntersector
        self.V, self.T = np.asarray(V, float), np.asarray(T, np.int64)
        self.mesh = trimesh.Trimesh(self.V, self.T, process=False)
        self.r = RayMeshIntersector(self.mesh)
        self.FN = fnormals(self.V, self.T)

    def hit(self, O, D):
        """First hit. Returns (dist, tri, point); dist = inf and tri = -1 on a miss."""
        O = np.asarray(O, float); D = np.broadcast_to(np.asarray(D, float), O.shape)
        loc, ri, ti = self.r.intersects_location(O, D, multiple_hits=False)
        d = np.full(len(O), np.inf); t = np.full(len(O), -1); p = np.zeros_like(O)
        d[ri] = np.linalg.norm(loc - O[ri], axis=1); t[ri] = ti; p[ri] = loc
        return d, t, p

    def any(self, O, D):
        return self.r.intersects_any(np.asarray(O, float), np.broadcast_to(np.asarray(D, float), np.shape(O)))

    def far(self, O, D, reach=1.0):
        """Outermost hit within `reach` along D, found by casting back from O + D*reach."""
        O = np.asarray(O, float); D = np.broadcast_to(np.asarray(D, float), O.shape)
        d, t, p = self.hit(O + D * reach, -D)
        d = reach - d; d[d < 0] = np.inf; t[~np.isfinite(d)] = -1
        return d, t, p


def hemi_dirs(n):
    i = np.arange(n) + 0.5; r = np.sqrt(i / n); th = i * 2.399963
    return np.stack([r * np.cos(th), r * np.sin(th), np.sqrt(1 - r * r)], 1)


def occlusion(rays, P, N, n=32, radius=0.25, bias=0.002, seed=0, chunk=200000):
    """Ambient visibility 0..1 of points, cosine weighted, with distance falloff."""
    P = np.asarray(P, float); N = norm(N)
    D0 = hemi_dirs(n); rng = np.random.default_rng(seed)
    out = np.zeros(len(P))
    step = max(1, chunk // n)
    for s in range(0, len(P), step):
        p, nn = P[s:s + step], N[s:s + step]
        ref = np.where(np.abs(nn[:, 1:2]) < 0.9, [[0, 1, 0.]], [[1, 0, 0.]])
        t = norm(np.cross(ref, nn)); b = np.cross(nn, t)
        ang = rng.random(len(p)) * 6.283; c, sn = np.cos(ang)[:, None], np.sin(ang)[:, None]
        dx = D0[None, :, 0] * c - D0[None, :, 1] * sn; dy = D0[None, :, 0] * sn + D0[None, :, 1] * c
        D = dx[..., None] * t[:, None] + dy[..., None] * b[:, None] + D0[None, :, 2:] * nn[:, None]
        O = np.repeat(p + nn * bias, n, 0)
        d, _, _ = rays.hit(O, D.reshape(-1, 3))
        o = 1 - ss(radius * 0.3, radius, d.reshape(-1, n))
        out[s:s + step] = 1 - o.mean(1)
    return out


# ------------------------------------------------------------------ SDF
@njit(cache=True, fastmath=True, inline='always')
def _tri(G, o, inv, x, y, z):
    fx = (x - o[0]) * inv; fy = (y - o[1]) * inv; fz = (z - o[2]) * inv
    nx, ny, nz = G.shape[0] - 1, G.shape[1] - 1, G.shape[2] - 1
    ex = 0.0
    if fx < 0: ex += -fx; fx = 0.0
    elif fx > nx - 1e-3: ex += fx - nx; fx = nx - 1e-3
    if fy < 0: ex += -fy; fy = 0.0
    elif fy > ny - 1e-3: ex += fy - ny; fy = ny - 1e-3
    if fz < 0: ex += -fz; fz = 0.0
    elif fz > nz - 1e-3: ex += fz - nz; fz = nz - 1e-3
    i = int(fx); j = int(fy); k = int(fz); u = fx - i; v = fy - j; w = fz - k
    c00 = G[i, j, k] * (1 - u) + G[i + 1, j, k] * u; c10 = G[i, j + 1, k] * (1 - u) + G[i + 1, j + 1, k] * u
    c01 = G[i, j, k + 1] * (1 - u) + G[i + 1, j, k + 1] * u; c11 = G[i, j + 1, k + 1] * (1 - u) + G[i + 1, j + 1, k + 1] * u
    return (c00 * (1 - v) + c10 * v) * (1 - w) + (c01 * (1 - v) + c11 * v) * w + max(ex, 0.0) / inv


@njit(cache=True, fastmath=True, inline='always')
def _grad(G, o, inv, x, y, z):
    e = 0.75 / inv
    gx = _tri(G, o, inv, x + e, y, z) - _tri(G, o, inv, x - e, y, z)
    gy = _tri(G, o, inv, x, y + e, z) - _tri(G, o, inv, x, y - e, z)
    gz = _tri(G, o, inv, x, y, z + e) - _tri(G, o, inv, x, y, z - e)
    l = np.sqrt(gx * gx + gy * gy + gz * gz) + 1e-12
    return gx / l, gy / l, gz / l


@njit(cache=True, parallel=True)
def _dist(G, o, inv, P):
    out = np.empty(len(P))
    for i in prange(len(P)): out[i] = _tri(G, o, inv, P[i, 0], P[i, 1], P[i, 2])
    return out


@njit(cache=True, parallel=True)
def _grads(G, o, inv, P):
    out = np.empty((len(P), 3))
    for i in prange(len(P)):
        a, b, c = _grad(G, o, inv, P[i, 0], P[i, 1], P[i, 2]); out[i, 0] = a; out[i, 1] = b; out[i, 2] = c
    return out


@njit(cache=True, parallel=True)
def _march(G, o, inv, O, D, iso, tmax, outward):
    """Distance along each ray to the iso surface. outward: start inside and leave."""
    out = np.full(len(O), np.inf); h = 1.0 / inv
    for i in prange(len(O)):
        t = 0.0; prev = 0.0; pt = 0.0
        for _ in range(400):
            d = _tri(G, o, inv, O[i, 0] + D[i, 0] * t, O[i, 1] + D[i, 1] * t, O[i, 2] + D[i, 2] * t) - iso[i]
            if outward: d = -d
            if d <= 0:
                out[i] = pt + (t - pt) * (prev / (prev - d)) if prev > 0 else t
                break
            prev = d; pt = t; t += max(d * 0.8, h * 0.3)
            if t > tmax: break
    return out


class SDF:
    def __init__(self, G, origin, h):
        self.G = np.ascontiguousarray(G, np.float32); self.o = np.asarray(origin, float); self.h = float(h); self.inv = 1 / self.h

    @staticmethod
    def from_mesh(V, T, h=0.006, pad=0.08, bounds=None, closed=True):
        V = np.asarray(V, float); T = np.asarray(T, np.int64)
        used = V[np.unique(T)]
        lo, hi = (used.min(0) - pad, used.max(0) + pad) if bounds is None else (np.asarray(bounds[0], float), np.asarray(bounds[1], float))
        n = np.ceil((hi - lo) / h).astype(int) + 1
        P, ti, bw = sample_surface(V, T, spacing=h * 0.35)
        N = vnormals(V, T); PN = norm((N[T[ti]] * bw[..., None]).sum(1))
        ijk = np.clip(np.round((P - lo) / h).astype(int), 0, n - 1)
        occ = np.zeros(n, bool); occ[ijk[:, 0], ijk[:, 1], ijk[:, 2]] = True
        occ = ndimage.binary_closing(occ, iterations=1) | occ
        # coarse distance everywhere, exact in a band
        if closed:
            inside = ndimage.binary_fill_holes(occ)
            if (inside.sum() < occ.sum() * 1.5): inside = _inside_rays(V, T, lo, h, n) | occ
            shell = occ & ~ndimage.binary_erosion(inside)
            far = (ndimage.distance_transform_edt(~inside) - ndimage.distance_transform_edt(inside)) * h
        else:
            inside = occ; far = ndimage.distance_transform_edt(~occ) * h
        band = np.abs(far) < h * 4
        bi = np.argwhere(band); Q = lo + bi * h
        tree = cKDTree(P); d, k = tree.query(Q, k=4, workers=-1)
        rel = Q[:, None] - P[k]; sd = (rel * PN[k]).sum(-1)
        w = 1 / (d + h * 0.1); w /= w.sum(1, keepdims=True)
        s = (sd * w).sum(1)
        # near the surface use the plane distance, further out the euclidean one
        e = d[:, 0]
        val = np.where(e < h * 0.6, s, np.sign(s + 1e-12) * np.maximum(e, np.abs(s) * 0.0 + e * 0.98))
        if closed:
            deep = np.abs(far[band]) > h * 2.5
            val = np.where(deep, np.sign(far[band]) * e, val)
        else: val = e
        G = far.astype(np.float32); G[band] = val
        return SDF(G, lo, h)

    def d(self, P):
        P = np.asarray(P, float); return _dist(self.G, self.o, self.inv, P.reshape(-1, 3)).reshape(P.shape[:-1])

    def n(self, P):
        P = np.asarray(P, float); return _grads(self.G, self.o, self.inv, P.reshape(-1, 3)).reshape(P.shape)

    def push(self, P, gap=0.0, it=2):
        P = np.array(P, float); sh = P.shape; Q = P.reshape(-1, 3)
        g = np.broadcast_to(np.asarray(gap, float), sh[:-1]).reshape(-1)
        for _ in range(it):
            d = self.d(Q); m = d < g
            if not m.any(): break
            Q[m] += self.n(Q[m]) * (g[m] - d[m])[:, None]
        return P

    def project(self, P, gap=0.0, it=4):
        P = np.array(P, float); sh = P.shape; Q = P.reshape(-1, 3)
        g = np.broadcast_to(np.asarray(gap, float), sh[:-1]).reshape(-1)
        for _ in range(it): Q += self.n(Q) * np.clip(g - self.d(Q), -0.05, 0.05)[:, None]
        return P

    def cast(self, O, D, iso=0.0, tmax=1.0, outward=False):
        O = np.asarray(O, float); sh = np.broadcast_shapes(O.shape, np.shape(D))
        O = np.ascontiguousarray(np.broadcast_to(O, sh)).reshape(-1, 3); D = np.ascontiguousarray(np.broadcast_to(D, sh), float).reshape(-1, 3)
        iso = np.ascontiguousarray(np.broadcast_to(np.asarray(iso, float), sh[:-1])).reshape(-1)
        return _march(self.G, self.o, self.inv, O, D, iso, float(tmax), outward).reshape(sh[:-1])

    def grid(self):
        ax = [self.o[i] + np.arange(self.G.shape[i]) * self.h for i in range(3)]
        return np.meshgrid(*ax, indexing='ij', sparse=True)

    def like(self, G): return SDF(G, self.o, self.h)
    def union(self, other): return self.like(np.minimum(self.G, other.G))
    def offset(self, r): return self.like(self.G - r)
    def blur(self, s): return self.like(ndimage.gaussian_filter(self.G, s / self.h))

    def close(self, r):
        """Morphological closing: fills creases narrower than about 2r."""
        dil = self.G < r
        inner = ndimage.distance_transform_edt(dil) * self.h
        outer = ndimage.distance_transform_edt(~dil) * self.h
        G = np.where(dil, r - inner, r + outer).astype(np.float32)
        G = ndimage.gaussian_filter(G, 1.0)
        return self.like(np.minimum(G, self.G))

    def mesh(self, iso=0.0):
        from skimage import measure
        v, f, _, _ = measure.marching_cubes(self.G, iso, spacing=(self.h,) * 3)
        v = v + self.o; f = f.astype(np.int64)
        if (fnormals(v, f[:2000]) * self.n(v[f[:2000, 0]])).sum() < 0: f = f[:, ::-1].copy()
        return v, f


def _inside_rays(V, T, lo, h, n):
    """Inside test by ray parity along x, for meshes flood fill cannot close."""
    R = Rays(V, T); j, k = np.meshgrid(np.arange(n[1]), np.arange(n[2]), indexing='ij')
    O = np.stack([np.full(j.size, lo[0] - 0.01), lo[1] + j.ravel() * h + 1e-5, lo[2] + k.ravel() * h + 1.3e-5], 1)
    loc, ri, _ = R.r.intersects_location(O, np.tile([1., 0, 0], (len(O), 1)), multiple_hits=True)
    cnt = np.zeros((n[0] + 1, n[1] * n[2]), np.int32)
    np.add.at(cnt, (np.clip(np.ceil((loc[:, 0] - lo[0]) / h).astype(int), 0, n[0]), ri), 1)
    return (np.cumsum(cnt, 0)[:n[0]] % 2 == 1).reshape(n)
