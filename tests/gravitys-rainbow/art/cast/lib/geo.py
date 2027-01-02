"""Mesh maths, rasterisation and a small software previewer shared by the cast build."""
import os, json, struct, zlib, gzip
import numpy as np
from numba import njit, prange
from scipy import sparse
from scipy.spatial import cKDTree
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.environ.get('CAST_SRC', '/tmp/src')
CACHE = os.environ.get('CAST_CACHE', '/tmp/gr/work/cast')
OUT = os.environ.get('CAST_OUT', os.path.abspath(os.path.join(HERE, '../../../../../games/gravitys-rainbow/assets/cast')))
os.makedirs(CACHE, exist_ok=True)
os.makedirs(OUT, exist_ok=True)


def norm(v):
    v = np.asarray(v, float)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def ss(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def lerp(a, b, t):
    return a + (b - a) * t


def frame(d, ref):
    x = norm(d); ref = np.asarray(ref, float)
    y = norm(ref - x * np.dot(ref, x)); z = np.cross(x, y)
    return np.stack([x, y, z], 1)


def align(d0, r0, d1, r1):
    return frame(d1, r1) @ frame(d0, r0).T


def swing(a, b):
    a, b = norm(a), norm(b); v = np.cross(a, b); c = np.dot(a, b)
    if c < -0.9999:
        ax = norm(np.cross(a, [1, 0, 0] if abs(a[0]) < 0.9 else [0, 1, 0])); return 2 * np.outer(ax, ax) - np.eye(3)
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + K + K @ K / (1 + c)


def rot(axis, ang):
    x, y, z = norm(axis); c, s = np.cos(ang), np.sin(ang); C = 1 - c
    return np.array([[c + x*x*C, x*y*C - z*s, x*z*C + y*s], [y*x*C + z*s, c + y*y*C, y*z*C - x*s], [z*x*C - y*s, z*y*C + x*s, c + z*z*C]])


def q2t(q):
    q = np.asarray(q)
    return np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]) if q.shape[1] == 4 else q


def vnormals(V, T):
    fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    n = np.zeros_like(V, dtype=float)
    for i in range(3):
        for k in range(3): n[:, k] += np.bincount(T[:, i], fn[:, k], len(V))
    return norm(n)


def fnormals(V, T):
    return norm(np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]))


def edges(F):
    k = F.shape[1]
    return np.concatenate([F[:, [i, (i + 1) % k]] for i in range(k)])


def adjacency(F, n):
    e = edges(F)
    A = sparse.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(n, n)).tocsr()
    return ((A + A.T) > 0).astype(float).tocsr()


def smoother(A):
    d = np.asarray(A.sum(1)).ravel()
    return (sparse.diags(1 / np.maximum(d, 1)) @ A).tocsr()


def smooth(x, A, it=1, k=0.5, mask=None):
    M = smoother(A); one = x.ndim == 1
    x = np.asarray(x, float).reshape(len(x), -1).copy()
    has = (np.asarray(A.sum(1)).ravel() > 0)[:, None]
    kk = (k if mask is None else k * np.asarray(mask)[:, None]) * has
    for _ in range(it): x = x * (1 - kk) + (M @ x) * kk
    return x[:, 0] if one else x


def taubin(x, A, it=5, mask=None, lam=0.5, mu=-0.53):
    M = smoother(A); x = np.asarray(x, float).copy()
    has = (np.asarray(A.sum(1)).ravel() > 0)[:, None].astype(float)
    if mask is not None: has = has * np.asarray(mask)[:, None]
    for _ in range(it):
        x = x + (M @ x - x) * lam * has
        x = x + (M @ x - x) * mu * has
    return x


def boundary_edges(F):
    e = edges(F); s = np.sort(e, 1)
    key = s[:, 0].astype(np.int64) * 10_000_000 + s[:, 1]
    _, inv, cnt = np.unique(key, return_inverse=True, return_counts=True)
    return e[cnt[inv] == 1]


def loops(F):
    """Ordered boundary loops."""
    be = boundary_edges(F); nxt = {}
    for a, b in be: nxt.setdefault(int(a), []).append(int(b))
    out = []
    while nxt:
        a = next(iter(nxt)); loop = [a]
        while a in nxt:
            b = nxt[a].pop()
            if not nxt[a]: del nxt[a]
            if b == loop[0]: break
            loop.append(b); a = b
        out.append(np.array(loop))
    return sorted(out, key=len, reverse=True)


def components(F, n):
    A = adjacency(F, n)
    _, lab = sparse.csgraph.connected_components(A, directed=False)
    return lab


def submesh(F, n=None):
    """Returns (used vertex ids, remapped faces)."""
    u, inv = np.unique(F, return_inverse=True)
    return u, inv.reshape(F.shape)


def split_uv(F, FUV):
    """Per-corner UVs -> render vertices. Returns src, uv, faces."""
    q = np.round(np.asarray(FUV).reshape(-1, 2) * 1e5).astype(np.int64)
    key = np.stack([np.asarray(F).ravel().astype(np.int64), q[:, 0], q[:, 1]], 1)
    u, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    return u[:, 0], np.asarray(FUV).reshape(-1, 2)[first].astype(float), inv.reshape(np.shape(F))


def hexc(h):
    h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])


# ------------------------------------------------------------------ raster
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


def raster(P, T, W, H, cull=False):
    P = np.asarray(P, np.float64)
    if P.shape[1] == 2: P = np.concatenate([P, np.zeros((len(P), 1))], 1)
    zb = np.full((H, W), np.inf); tid = np.full((H, W), -1, np.int64); b = np.zeros((H, W, 3))
    _raster(P, np.asarray(T, np.int64), W, H, zb, tid, b, cull)
    return tid, b, zb


class UVMap:
    """Baked per-texel triangle ids and barycentrics for a UV layout (v up)."""
    def __init__(self, uv, T, W, H=None):
        H = H or W; self.W, self.H, self.T = W, H, np.asarray(T)
        P = np.stack([uv[:, 0] * W, (1 - uv[:, 1]) * H], 1)
        tid, b, _ = raster(P, T, W, H)
        self.cov = tid >= 0; self.tid = tid[self.cov]; self.b = b[self.cov]
        self.tri = self.T[self.tid]
        self._fill = None

    def get(self, attr, T=None):
        tri = self.tri if T is None else np.asarray(T)[self.tid]
        a = np.asarray(attr)
        if a.ndim == 1: return (a[tri] * self.b).sum(1)
        return (a[tri] * self.b[:, :, None]).sum(1)

    def img(self, vals, fill=0.0, dilate=True):
        vals = np.asarray(vals, float)
        out = np.full((self.H, self.W) + vals.shape[1:], fill, float)
        out[self.cov] = vals
        return self.dilate(out) if dilate else out

    def dilate(self, img):
        if self._fill is None: self._fill = ndimage.distance_transform_edt(~self.cov, return_indices=True)[1]
        return img[self._fill[0], self._fill[1]]

    def bake(self, attr, T=None):
        return self.img(self.get(attr, T))


def dilate(img, cov):
    _, (iy, ix) = ndimage.distance_transform_edt(~cov, return_indices=True)
    return img[iy, ix]


def sample(img, uv):
    """Bilinear sample of img at uv (v up)."""
    H, W = img.shape[:2]
    c = [(1 - uv[:, 1]) * H - 0.5, uv[:, 0] * W - 0.5]
    if img.ndim == 2: return ndimage.map_coordinates(img, c, order=1, mode='nearest')
    return np.stack([ndimage.map_coordinates(img[..., i], c, order=1, mode='nearest') for i in range(img.shape[2])], 1)


def load_img(p, mode='RGB', size=None):
    from PIL import Image
    Image.MAX_IMAGE_PIXELS = None
    try: im = Image.open(p).convert(mode)
    except OSError:  # some source PNGs carry chunks PIL rejects
        import cv2
        a = cv2.imread(p, cv2.IMREAD_UNCHANGED)
        if a.dtype != np.uint8: a = (a / 257).astype(np.uint8)
        if a.ndim == 3: a = cv2.cvtColor(a, cv2.COLOR_BGRA2RGBA if a.shape[2] == 4 else cv2.COLOR_BGR2RGB)
        im = Image.fromarray(a).convert(mode)
    if size: im = im.resize((size, size) if isinstance(size, int) else size, Image.LANCZOS)
    return np.asarray(im, np.float32) / 255


def save_img(a, path, q=88, size=None, lossless=False):
    from PIL import Image
    if not os.path.isabs(path): path = os.path.join(OUT, path)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    a = np.asarray(a)
    if a.dtype != np.uint8: a = (np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)
    im = Image.fromarray(a)
    if size: im = im.resize((size, size) if isinstance(size, int) else size, Image.LANCZOS)
    if path.endswith('.webp'): im.save(path, quality=q, method=6, lossless=lossless, exact=True)
    elif path.endswith('.jpg'): im.convert('RGB').save(path, quality=q)
    else: im.save(path)
    return os.path.getsize(path)


def height_to_normal(h, strength=1.0, wrap=False):
    """Height image (rows go down) -> OpenGL tangent-space normal in 0..1."""
    mode = 'wrap' if wrap else 'nearest'
    dx = ndimage.sobel(h, 1, mode=mode) / 8; dy = ndimage.sobel(h, 0, mode=mode) / 8
    n = norm(np.stack([-dx * strength, dy * strength, np.ones_like(h)], -1))
    return n * 0.5 + 0.5


# ------------------------------------------------------------------ noise
_perm = np.random.default_rng(7).random((64, 64, 64)).astype(np.float32)


def noise3(P, f=1.0, seed=0):
    q = (np.asarray(P) * f + seed * 17.31).T
    return ndimage.map_coordinates(_perm, q, order=1, mode='grid-wrap').astype(float)


def fbm3(P, f=1.0, oct=4, seed=0):
    o = 0; a = 1; t = 0
    for i in range(oct):
        o = o + noise3(P, f, seed + i) * a; t += a; a *= 0.5; f *= 2.03
    return o / t


def fbm2(N, base=4, oct=5, seed=0, M=None):
    """Tileable 2D fbm in 0..1."""
    M = M or N; rng = np.random.default_rng(seed); out = np.zeros((M, N)); amp = 1; tot = 0
    for o in range(oct):
        f = base * 2 ** o
        g = rng.random((f, f))
        cy = np.arange(M) * f / M; cx = np.arange(N) * f / N
        out += ndimage.map_coordinates(g, np.meshgrid(cy, cx, indexing='ij'), order=3, mode='grid-wrap') * amp
        tot += amp; amp *= 0.5
    out /= tot; return (out - out.min()) / (out.max() - out.min() + 1e-9)


def worley2(N, cells=16, seed=0):
    rng = np.random.default_rng(seed); pts = rng.random((cells * cells, 2)) * N
    tiled = np.concatenate([pts + [i * N, j * N] for i in (-1, 0, 1) for j in (-1, 0, 1)])
    yy, xx = np.mgrid[0:N, 0:N]
    d, i = cKDTree(tiled).query(np.stack([xx.ravel(), yy.ravel()], 1), k=2)
    return d[:, 0].reshape(N, N) / (N / cells), d[:, 1].reshape(N, N) / (N / cells), (i[:, 0] % len(pts)).reshape(N, N)


# ------------------------------------------------------------------ ambient occlusion by depth maps
def ao_points(P, N, V, T, ndir=48, radius=0.1, res=512, bias=0.002):
    """Occlusion of points P with normals N by mesh (V,T), estimated from orthographic depth maps."""
    i = np.arange(ndir) + 0.5
    phi = np.arccos(1 - 2 * i / ndir); th = np.pi * (1 + 5 ** 0.5) * i
    D = np.stack([np.cos(th) * np.sin(phi), np.sin(th) * np.sin(phi), np.cos(phi)], 1)
    occ = np.zeros(len(P)); tot = np.zeros(len(P))
    c = (V.min(0) + V.max(0)) / 2; r = np.linalg.norm(V - c, axis=1).max() * 1.02
    for d in D:
        F = frame(d, [0, 1, 0] if abs(d[1]) < 0.9 else [1, 0, 0])
        def proj(X):
            q = (X - c) @ F
            return np.stack([(q[:, 1] / r * 0.5 + 0.5) * res, (q[:, 2] / r * 0.5 + 0.5) * res, -q[:, 0]], 1)
        _, _, zb = raster(proj(V), T, res, res)
        q = proj(P + N * bias)
        xi = np.clip(q[:, 0].astype(int), 0, res - 1); yi = np.clip(q[:, 1].astype(int), 0, res - 1)
        depth = q[:, 2] - zb[yi, xi]
        w = np.maximum(N @ d, 0)
        o = np.where(depth > bias, 1 - ss(radius * 0.5, radius * 1.5, depth) * 0.6, 0.0)
        occ += o * w; tot += w
    return 1 - occ / np.maximum(tot, 1e-6)


# ------------------------------------------------------------------ closest point on mesh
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
        self.FN = fnormals(self.V, self.T); self.N = vnormals(self.V, self.T)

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


# ------------------------------------------------------------------ preview
def render(meshes, yaw=0.0, pitch=0.0, center=None, extent=None, W=512, H=512, bg=0.12, persp=0.0):
    """meshes: list of dicts V,T,[C|col],[uv,tex]. Orthographic-ish preview."""
    if isinstance(meshes, dict): meshes = [meshes]
    allv = np.concatenate([m['V'] for m in meshes])
    if center is None: center = (allv.min(0) + allv.max(0)) / 2
    center = np.asarray(center, float)
    if extent is None: extent = np.ptp(allv, 0).max() * 1.08
    R = rot([1, 0, 0], pitch) @ rot([0, 1, 0], -yaw)
    zb = np.full((H, W), np.inf); img = np.full((H, W, 3), bg)
    L1 = norm([0.5, 0.6, 0.65]); L2 = norm([-0.7, 0.1, 0.4]); L3 = norm([-0.3, 0.4, -0.8])
    for m in meshes:
        V = (m['V'] - center) @ R.T; T = np.asarray(m['T'], np.int64)
        N = (m['N'] if 'N' in m else vnormals(m['V'], T)) @ R.T
        s = H / extent
        k = 1 / (1 - V[:, 2] * persp) if persp else 1.0
        P = np.stack([V[:, 0] * s * k + W / 2, -V[:, 1] * s * k + H / 2, -V[:, 2]], 1)
        tid = np.full((H, W), -1, np.int64); b = np.zeros((H, W, 3))
        _raster(P, T, W, H, zb, tid, b, False)
        cov = tid >= 0
        if not cov.any(): continue
        tri = T[tid[cov]]; bw = b[cov][:, :, None]
        n = norm((N[tri] * bw).sum(1))
        n[n[:, 2] < -0.2] *= -1
        if 'tex' in m:
            uv = (m['uv'][tri] * bw).sum(1); col = sample(m['tex'], uv)[:, :3]
        elif 'C' in m: col = (m['C'][tri] * bw).sum(1)
        else: col = np.broadcast_to(np.asarray(m.get('col', (0.7, 0.68, 0.66))), n.shape)
        d1 = np.maximum(n @ L1, 0); d2 = np.maximum(n @ L2, 0); d3 = np.maximum(n @ L3, 0)
        h = norm(L1 + [0, 0, 1]); sp = np.maximum(n @ h, 0) ** 30 * m.get('spec', 0.12)
        lin = col ** 2.2
        o = lin * (0.18 + 1.1 * d1[:, None] + 0.35 * d2[:, None] + 0.5 * d3[:, None]) + sp[:, None]
        img[cov] = np.clip(o, 0, 1) ** (1 / 2.2)
    return img


def sheet(imgs, cols, labels=None):
    import cv2
    ims = [(np.clip(i, 0, 1) * 255).astype(np.uint8).copy() for i in imgs]
    if labels:
        for im, l in zip(ims, labels):
            cv2.putText(im, str(l), (5, 16), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (0, 0, 0), 3)
            cv2.putText(im, str(l), (5, 16), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (255, 255, 0), 1)
    while len(ims) % cols: ims.append(np.zeros_like(ims[0]))
    return np.vstack([np.hstack(ims[i:i + cols]) for i in range(0, len(ims), cols)])


# ------------------------------------------------------------------ container
class Pack:
    """zlib( 'GRC1' | u32 json length | json | blobs ). Read by js/cast/pack.js."""
    DT = {'f4': 'f32', 'i2': 'i16', 'u2': 'u16', 'u1': 'u8', 'i1': 'i8', 'u4': 'u32', 'i4': 'i32'}

    def __init__(self, **meta):
        self.meta = meta; self.blobs = []; self.off = 0; self.mo = []

    def mesh(self, a, dt, k=1, index=False):
        """Store through the meshoptimizer codec (encoded in one batch at save). k*itemsize must be a multiple of 4."""
        a = np.ascontiguousarray(a, dtype=np.dtype(dt).newbyteorder('<'))
        stride = a.dtype.itemsize * k; assert stride % 4 == 0 or index
        r = [self.DT[np.dtype(dt).str[1:]], -1 - len(self.mo), a.size, -k, 0]
        self.mo.append((r, a.tobytes(), a.size // k, stride, 'TRIANGLES' if index else 'ATTRIBUTES'))
        return r

    def add(self, a, dt, delta=0):
        """delta=k: store differences along rows of k components, zigzag coded, as byte planes."""
        a = np.ascontiguousarray(a, dtype=np.dtype(dt).newbyteorder('<'))
        flat = a.ravel(); r = [self.DT[np.dtype(dt).str[1:]], self.off, a.size]
        if delta:
            isz = a.dtype.itemsize; it = {1: np.int8, 2: np.int16, 4: np.int32}[isz]; ut = {1: np.uint8, 2: np.uint16, 4: np.uint32}[isz]
            q = flat.astype(np.int64).reshape(-1, delta).copy(); q[1:] = q[1:] - q[:-1]
            bits = isz * 8; q = ((q + (1 << (bits - 1))) % (1 << bits)) - (1 << (bits - 1))
            zz = ((q << 1) ^ (q >> (bits - 1))) & ((1 << bits) - 1)
            zz = zz.astype(np.dtype(ut).newbyteorder('<'))
            by = zz.view(np.uint8).reshape(len(zz), delta, isz).transpose(2, 1, 0)
            b = np.ascontiguousarray(by).tobytes(); r.append(delta)
        else: b = flat.tobytes()
        pad = (-len(b)) % 4; self.blobs.append(b + b'\0' * pad); self.off += len(b) + pad
        return r

    def save(self, path):
        if not os.path.isabs(path): path = os.path.join(OUT, path)
        if self.mo:
            import subprocess, tempfile
            with tempfile.TemporaryDirectory() as d:
                man = []
                for i, (r, b, cnt, st, mode) in enumerate(self.mo):
                    open(f'{d}/{i}', 'wb').write(b); man.append([str(i), cnt, st, mode])
                json.dump(man, open(f'{d}/m.json', 'w'))
                subprocess.run(['node', os.path.join(HERE, 'encode.mjs'), d], check=True)
                for i, (r, *_r) in enumerate(self.mo):
                    z = open(f'{d}/{i}.z', 'rb').read(); r[1] = self.off; r[4] = len(z) if _r[3] == 'ATTRIBUTES' else -len(z)
                    pad = (-len(z)) % 4; self.blobs.append(z + b'\0' * pad); self.off += len(z) + pad
            self.mo = []
        os.makedirs(os.path.dirname(path), exist_ok=True)
        h = json.dumps(self.meta, separators=(',', ':'), default=lambda o: o.tolist() if hasattr(o, 'tolist') else float(o)).encode()
        h += b' ' * ((-len(h)) % 4)
        raw = b'GRC1' + struct.pack('<I', len(h)) + h + b''.join(self.blobs)
        z = zlib.compress(raw, 9)
        open(path, 'wb').write(z)
        print(f'{os.path.relpath(path, OUT)}: {len(raw)/1e3:.0f} kB raw, {len(z)/1e3:.0f} kB')
        return len(z)


def r4(a, n=4):
    return np.round(np.asarray(a, float), n).tolist()


def simplify(V, T, target, attr=None, weights=None, lock=None, flags=(), err=1.0):
    """Index-only simplification that keeps original vertices (meshoptimizer)."""
    import subprocess, tempfile
    if target >= len(T): return np.asarray(T)
    if attr is None: attr = np.zeros((len(V), 1)); weights = [0.0]
    attr = np.asarray(attr, np.float32).reshape(len(V), -1)
    lock = np.zeros(len(V), np.uint8) if lock is None else np.asarray(lock, np.uint8)
    with tempfile.TemporaryDirectory() as d:
        with open(d + '/i', 'wb') as f:
            f.write(np.asarray(V, np.float32).tobytes()); f.write(np.asarray(T, np.uint32).tobytes())
            f.write(attr.tobytes()); f.write(lock.tobytes())
        subprocess.run(['node', os.path.join(HERE, 'simplify.mjs'), d + '/i', d + '/o', str(len(V)), str(np.size(T)), str(attr.shape[1]),
                        str(int(target)), str(err), ','.join(flags) or '-', ','.join(map(str, weights))], check=True)
        return np.fromfile(d + '/o', np.uint32).astype(np.int64).reshape(-1, 3)


def cached(name, fn):
    import pickle
    p = os.path.join(CACHE, name + '.pkl')
    if os.path.exists(p) and not os.environ.get('FRESH'): return pickle.load(open(p, 'rb'))
    r = fn(); pickle.dump(r, open(p, 'wb')); return r
