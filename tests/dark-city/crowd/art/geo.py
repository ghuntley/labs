"""Mesh, image and ray helpers for the crowd baker."""
import os, sys, subprocess, tempfile
import numpy as np
from numba import njit, prange
from PIL import Image
from scipy import ndimage, sparse
from scipy.spatial import cKDTree

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.environ.get('DC_ROOT') or os.path.abspath(os.path.join(HERE, '../../../..'))
sys.path.insert(0, os.path.join(HERE, '../../tools'))
from pack import Pack  # noqa: E402

CAST = f'{ROOT}/games/dark-city/assets/cast'
OUT = os.environ.get('DC_OUT', f'{ROOT}/games/dark-city/assets/crowd')
WORK = os.environ.get('DC_WORK', '/tmp/crowd-work')
os.makedirs(WORK, exist_ok=True)


def norm(v):
    v = np.asarray(v, np.float64); return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def sstep(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def mix(a, b, t): return a + (b - a) * t
def lum(a): return a[..., 0] * .3 + a[..., 1] * .59 + a[..., 2] * .11
def to8(a): return (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)
def lin(c): c = np.asarray(c, np.float32); return np.where(c < .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def srgb(c): c = np.clip(np.asarray(c, np.float32), 0, 1); return np.where(c < .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055)


_img = {}
def image(path, mode='RGB'):
    k = (path, mode)
    if k not in _img: _img[k] = np.asarray(Image.open(path if path.startswith('/') else f'{CAST}/{path}').convert(mode), np.float32) / 255
    return _img[k]


def save(a, path, q=85, lossless=False):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    im = Image.fromarray(to8(a))
    if path.endswith('.webp'): im.save(path, 'WEBP', quality=q, method=6, lossless=lossless, exact=True, alpha_quality=90)
    else: im.save(path)
    return os.path.getsize(path)


def sample(img, uv):
    """Bilinear lookup, v down."""
    H, W = img.shape[:2]; x = np.clip(uv[..., 0] * W - .5, 0, W - 1.001); y = np.clip(uv[..., 1] * H - .5, 0, H - 1.001)
    x0, y0 = x.astype(int), y.astype(int); fx, fy = (x - x0).astype(np.float32), (y - y0).astype(np.float32)
    if img.ndim == 3: fx, fy = fx[..., None], fy[..., None]
    return (img[y0, x0] * (1 - fx) + img[y0, x0 + 1] * fx) * (1 - fy) + (img[y0 + 1, x0] * (1 - fx) + img[y0 + 1, x0 + 1] * fx) * fy


def down(a, k=2):
    H, W = a.shape[:2]; return a.reshape(H // k, k, W // k, k, *a.shape[2:]).mean((1, 3))


# ---------------------------------------------------------------- meshes
def fnormals(V, T): return norm(np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]))
def areas(V, T): return np.linalg.norm(np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]), axis=1) / 2


def normals(V, T):
    fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    return norm(np.stack([sum(np.bincount(T[:, i], fn[:, c], len(V)) for i in range(3)) for c in range(3)], 1))


def subset(T):
    u, inv = np.unique(T, return_inverse=True); return u, inv.reshape(-1, 3)


def weld(V, eps=2e-4):
    """Index of one representative for each cluster of coincident vertices."""
    q = np.round(V / eps).astype(np.int64)
    _, first, inv = np.unique(q, axis=0, return_index=True, return_inverse=True)
    return first[inv.ravel()]


def adjacency(T, n):
    e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]])
    A = sparse.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(n, n)).tocsr()
    return ((A + A.T) > 0).astype(float)


def smooth(x, A, it=1, k=.5):
    d = np.asarray(A.sum(1)).ravel(); M = sparse.diags(1 / np.maximum(d, 1)) @ A
    for _ in range(it):
        y = x * (1 - k) + (M @ x) * k; y[d == 0] = x[d == 0]; x = y
    return x


def components(T, n):
    from scipy.sparse.csgraph import connected_components
    return connected_components(adjacency(T, n), directed=False)[1]


def tangents(V, N, UV, T):
    """Per-vertex tangents along +u, with the sign that carries N x T onto +v."""
    a, b, c = V[T[:, 0]], V[T[:, 1]], V[T[:, 2]]
    e1, e2 = b - a, c - a; d1, d2 = UV[T[:, 1]] - UV[T[:, 0]], UV[T[:, 2]] - UV[T[:, 0]]
    r = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]; r = np.where(np.abs(r) < 1e-14, 1e-14, r)
    t = (e1 * d2[:, 1:2] - e2 * d1[:, 1:2]) / r[:, None]; bt = (e2 * d1[:, 0:1] - e1 * d2[:, 0:1]) / r[:, None]
    w = np.linalg.norm(np.cross(e1, e2), axis=1)[:, None]
    t, bt = norm(t) * w, norm(bt) * w
    acc = lambda x: np.stack([sum(np.bincount(T[:, i], x[:, k], len(V)) for i in range(3)) for k in range(3)], 1)
    tv, bv = acc(t), acc(bt)
    tv = tv - N * (tv * N).sum(1, keepdims=True)
    bad = np.linalg.norm(tv, axis=1) < 1e-12
    if bad.any(): tv[bad] = np.cross(N[bad], [0.3, 0.9, 0.2])
    tv = norm(tv)
    s = np.where((np.cross(N, tv) * bv).sum(1) < 0, -1., 1.)
    return np.concatenate([tv, s[:, None]], 1)


def perturb(N, Tg, xy):
    """Applies tangent-space xy, where +y runs toward -v (up the image)."""
    T = Tg[:, :3]; T = norm(T - N * (T * N).sum(1, keepdims=True)); B = np.cross(N, T) * Tg[:, 3:4]
    z = np.sqrt(np.maximum(.05, 1 - (xy ** 2).sum(1, keepdims=True)))
    return norm(T * xy[:, 0:1] - B * xy[:, 1:2] + N * z)


def unperturb(N, Tg, M):
    T = Tg[:, :3]; T = norm(T - N * (T * N).sum(1, keepdims=True)); B = np.cross(N, T) * Tg[:, 3:4]
    x, y, z = (M * T).sum(1), -(M * B).sum(1), (M * N).sum(1)
    v = norm(np.stack([x, y, np.maximum(z, .25)], 1)); return v[:, :2]


# ---------------------------------------------------------------- simplification (meshoptimizer)
def _opt(mode, V, T, target=0, attr=None, weights=None, flags=(), err=1.0, lock=None):
    V = np.asarray(V, np.float32); T = np.asarray(T, np.uint32)
    attr = np.zeros((len(V), 1), np.float32) if attr is None else np.asarray(attr, np.float32).reshape(len(V), -1)
    weights = weights or [0.] * attr.shape[1]
    lock = np.zeros(len(V), np.uint8) if lock is None else np.asarray(lock, np.uint8)
    with tempfile.TemporaryDirectory() as d:
        with open(d + '/i', 'wb') as f: f.write(V.tobytes()); f.write(T.tobytes()); f.write(attr.tobytes()); f.write(lock.tobytes())
        subprocess.run(['node', os.path.join(HERE, 'opt.mjs'), mode, d + '/i', d + '/o', str(len(V)), str(T.size), str(attr.shape[1]), str(int(target)), str(err), ','.join(flags) or '-', ','.join(map(str, weights))], check=True)
        return open(d + '/o', 'rb').read()


def simplify(V, T, target, attr=None, weights=None, flags=(), err=1.0, lock=None):
    if target >= len(T): return np.asarray(T, np.int64)
    return np.frombuffer(_opt('s', V, T, target, attr, weights, flags, err, lock), np.uint32).astype(np.int64).reshape(-1, 3)


def sloppy(V, T, target, err=1.0):
    return np.frombuffer(_opt('l', V, T, target, err=err), np.uint32).astype(np.int64).reshape(-1, 3)


# ---------------------------------------------------------------- rays
class Rays:
    def __init__(self, V, T):
        import trimesh
        from trimesh.ray.ray_pyembree import RayMeshIntersector
        self.V = np.asarray(V, np.float64); self.T = np.asarray(T, np.int64)
        self.m = trimesh.Trimesh(self.V, self.T, process=False); self.r = RayMeshIntersector(self.m)

    def hit(self, O, D):
        """First hit of each ray: triangle (-1 for none), distance, barycentrics."""
        O = np.asarray(O, np.float64); D = np.broadcast_to(np.asarray(D, np.float64), O.shape)
        tri = np.full(len(O), -1); dist = np.full(len(O), np.inf); bw = np.zeros((len(O), 3))
        if not len(O): return tri, dist, bw
        ti, ri, loc = self.r.intersects_id(O, D, multiple_hits=False, return_locations=True)
        tri[ri] = ti; dist[ri] = np.linalg.norm(loc - O[ri], axis=1)
        t = self.T[ti]; bw[ri] = bary(loc, self.V[t[:, 0]], self.V[t[:, 1]], self.V[t[:, 2]])
        return tri, dist, bw


def bary(p, a, b, c):
    v0, v1, v2 = b - a, c - a, p - a
    d00 = (v0 * v0).sum(1); d01 = (v0 * v1).sum(1); d11 = (v1 * v1).sum(1); d20 = (v2 * v0).sum(1); d21 = (v2 * v1).sum(1)
    den = d00 * d11 - d01 * d01; den = np.where(np.abs(den) < 1e-30, 1e-30, den)
    v = (d11 * d20 - d01 * d21) / den; w = (d00 * d21 - d01 * d20) / den
    r = np.clip(np.stack([1 - v - w, v, w], 1), 0, 1); return r / np.maximum(r.sum(1, keepdims=True), 1e-9)


def fib(n):
    i = np.arange(n) + .5; phi = np.arccos(1 - 2 * i / n); th = np.pi * (1 + 5 ** .5) * i
    return np.stack([np.cos(th) * np.sin(phi), np.cos(phi), np.sin(th) * np.sin(phi)], 1)


def occlusion(rays, P, N, n=32, reach=.3, bias=.004, seed=1, floor=None):
    """Share of the hemisphere over each point that is open, cosine weighted."""
    rng = np.random.default_rng(seed); P = np.asarray(P, float); N = np.asarray(N, float)
    ref = np.where(np.abs(N[:, 1:2]) < .9, [[0, 1., 0]], [[1., 0, 0]])
    t = norm(np.cross(N, ref)); b = np.cross(N, t); rot = rng.random(len(P)) * 6.283
    occ = np.zeros(len(P)); O = P + N * bias
    for i in range(n):
        u = (i + rng.random(len(P))) / n; a = rot + i * 2.39996; r = np.sqrt(u)
        D = t * (np.cos(a) * r)[:, None] + b * (np.sin(a) * r)[:, None] + N * np.sqrt(1 - u)[:, None]
        _, d, _ = rays.hit(O, D)
        if floor is not None:
            with np.errstate(divide='ignore', invalid='ignore'): g = np.where(D[:, 1] < -1e-3, (floor - O[:, 1]) / D[:, 1], np.inf)
            d = np.minimum(d, np.maximum(g, 0))
        occ += np.where(d < reach, 1 - (np.minimum(d, reach) / reach) ** 2, 0)
    return 1 - occ / n


# ---------------------------------------------------------------- closest points
@njit(cache=True, error_model='numpy')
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
    if vb >= 0 and d2 >= 0 and d6 <= 0:
        w = d2 / (d2 - d6); return 1 - w, 0.0, w
    va = d3*d6 - d5*d4
    if va <= 0 and (d4 - d3) >= 0 and (d5 - d6) >= 0:
        w = (d4 - d3) / ((d4 - d3) + (d5 - d6)); return 0.0, 1 - w, w
    den = 1.0 / (va + vb + vc + 1e-30); v = vb * den; w = vc * den
    return 1 - v - w, v, w


@njit(cache=True, parallel=True, error_model='numpy')
def _closest_many(Q, V, T, cand, FN, QN, pen):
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
            if pen > 0:
                dt = FN[t, 0]*QN[i, 0]+FN[t, 1]*QN[i, 1]+FN[t, 2]*QN[i, 2]
                s = d + pen * (1 - dt)
            if s < best:
                best = s; ti[i] = t; bw[i, 0] = w0; bw[i, 1] = w1; bw[i, 2] = w2; dist[i] = d
    return ti, bw, dist


class Near:
    def __init__(self, V, T):
        self.V = np.asarray(V, float); self.T = np.asarray(T, np.int64); self.FN = fnormals(self.V, self.T)
        # large triangles get several probes
        A, B, C = (self.V[self.T[:, i]] for i in range(3))
        pts = [(A + B + C) / 3]; ids = [np.arange(len(self.T))]
        big = np.where(np.maximum.reduce([np.linalg.norm(B - A, axis=1), np.linalg.norm(C - B, axis=1), np.linalg.norm(A - C, axis=1)]) > .03)[0]
        for w in ((.7, .15, .15), (.15, .7, .15), (.15, .15, .7)):
            pts.append(A[big] * w[0] + B[big] * w[1] + C[big] * w[2]); ids.append(big)
        self.ids = np.concatenate(ids); self.tree = cKDTree(np.concatenate(pts))

    def closest(self, Q, QN=None, k=12, pen=.01):
        Q = np.asarray(Q, float); _, c = self.tree.query(Q, k=min(k, len(self.ids)), workers=-1)
        return _closest_many(Q, self.V, self.T, self.ids[c].reshape(len(Q), -1), self.FN, np.zeros_like(Q) if QN is None else np.asarray(QN, float), 0. if QN is None else pen)


# ---------------------------------------------------------------- raster
@njit(cache=True)
def _raster(P, T, W, H, zbuf, tid, bw, grow):
    for t in range(T.shape[0]):
        i0, i1, i2 = T[t, 0], T[t, 1], T[t, 2]
        x0, y0, z0 = P[i0, 0], P[i0, 1], P[i0, 2]; x1, y1, z1 = P[i1, 0], P[i1, 1], P[i1, 2]; x2, y2, z2 = P[i2, 0], P[i2, 1], P[i2, 2]
        den = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2)
        if abs(den) < 1e-12: continue
        g = int(grow) + 1
        xa = max(int(np.floor(min(x0, x1, x2))) - g, 0); xb = min(int(np.ceil(max(x0, x1, x2))) + g, W - 1)
        ya = max(int(np.floor(min(y0, y1, y2))) - g, 0); yb = min(int(np.ceil(max(y0, y1, y2))) + g, H - 1)
        inv = 1.0 / den
        l0 = np.sqrt((x1 - x2) ** 2 + (y1 - y2) ** 2); l1 = np.sqrt((x2 - x0) ** 2 + (y2 - y0) ** 2); l2 = np.sqrt((x0 - x1) ** 2 + (y0 - y1) ** 2)
        for y in range(ya, yb + 1):
            py = y + 0.5
            for x in range(xa, xb + 1):
                px = x + 0.5
                w0 = ((y1 - y2) * (px - x2) + (x2 - x1) * (py - y2)) * inv
                w1 = ((y2 - y0) * (px - x2) + (x0 - x2) * (py - y2)) * inv
                w2 = 1.0 - w0 - w1
                z = w0 * z0 + w1 * z1 + w2 * z2
                if w0 < -1e-6 or w1 < -1e-6 or w2 < -1e-6:
                    if grow <= 0: continue
                    out = max(-w0 * abs(den) / l0, -w1 * abs(den) / l1, -w2 * abs(den) / l2)
                    if out > grow: continue
                    z = 1e6 + out
                    w0 = max(w0, 0.); w1 = max(w1, 0.); w2 = max(w2, 0.); s = w0 + w1 + w2; w0 /= s; w1 /= s; w2 /= s
                if z < zbuf[y, x]:
                    zbuf[y, x] = z; tid[y, x] = t; bw[y, x, 0] = w0; bw[y, x, 1] = w1; bw[y, x, 2] = w2


def raster(P, T, W, H, grow=0.):
    """Smaller depth wins. Returns triangle ids and barycentrics."""
    P = np.asarray(P, np.float64)
    if P.shape[1] == 2: P = np.concatenate([P, np.zeros((len(P), 1))], 1)
    zb = np.full((H, W), np.inf); tid = np.full((H, W), -1, np.int64); b = np.zeros((H, W, 3))
    _raster(np.ascontiguousarray(P), np.ascontiguousarray(T, np.int64), W, H, zb, tid, b, float(grow))
    return tid, b, zb


def interp(A, T, ti, bw):
    A = np.asarray(A); t = T[ti]
    return (A[t] * bw).sum(1) if A.ndim == 1 else (A[t] * bw[:, :, None]).sum(1)


def delta(a):
    a = np.asarray(a).astype(np.int64).reshape(len(a), -1)
    return np.diff(a, axis=0, prepend=0).T.astype(np.int16)


_N3 = np.random.default_rng(7).standard_normal((48, 48, 48)).astype(np.float32)
def noise3(p, seed=0):
    """Smooth noise through space, features one unit across, roughly unit variance."""
    q = np.asarray(p, np.float32).reshape(-1, 3) + seed * 13.37
    return (ndimage.map_coordinates(_N3, q.T, order=1, mode='grid-wrap') * 1.9).reshape(np.shape(p)[:-1])
