# Geometry, sculpting and baking helpers for the cast. Game space: +y up, facing +z, the figure's left is +x.
import math, os
import numpy as np
from numba import njit
from scipy import ndimage
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation as Rot
from PIL import Image, ImageDraw, ImageFont


def norm(v):
    v = np.asarray(v, float); return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def sstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def hexc(h):
    if not isinstance(h, str): return np.asarray(h, np.float32)
    h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)


def mixc(a, b, m):
    m = np.asarray(m)[..., None]; return hexc(a) * (1 - m) + hexc(b) * m


def rx(d): return Rot.from_euler('x', d, degrees=True).as_matrix()
def ry(d): return Rot.from_euler('y', d, degrees=True).as_matrix()
def rz(d): return Rot.from_euler('z', d, degrees=True).as_matrix()
def V(*a): return np.array(a[0] if len(a) == 1 else a, float)


def aim(d, up=(0, 0, 1)):
    """Rotation taking +y onto d."""
    y = norm(d); u = np.asarray(up, float)
    if abs(y @ norm(u)) > .98: u = np.array([1., 0, 0]) if abs(y[0]) < .9 else np.array([0, 0, 1.])
    x = norm(np.cross(y, u)); z = np.cross(x, y)
    return np.stack([x, y, z], 1)


# ------------------------------------------------------------------ rasterising
@njit(cache=True)
def _raster(T, A, W, H, out, mask):
    c = A.shape[2]
    for i in range(T.shape[0]):
        ax, ay, bx, by, cx, cy = T[i, 0, 0], T[i, 0, 1], T[i, 1, 0], T[i, 1, 1], T[i, 2, 0], T[i, 2, 1]
        det = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(det) < 1e-12: continue
        x0 = max(int(math.floor(min(ax, bx, cx))), 0); x1 = min(int(math.ceil(max(ax, bx, cx))), W - 1)
        y0 = max(int(math.floor(min(ay, by, cy))), 0); y1 = min(int(math.ceil(max(ay, by, cy))), H - 1)
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                w0 = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / det
                w1 = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / det
                w2 = 1 - w0 - w1
                if w0 >= -.03 and w1 >= -.03 and w2 >= -.03:
                    for k in range(c): out[y, x, k] = w0 * A[i, 0, k] + w1 * A[i, 1, k] + w2 * A[i, 2, k]
                    mask[y, x] = True


def raster(UV, val, W, H=None):
    """Per-corner values (n*3 x c) into texture space, v up. Returns (image, mask)."""
    H = H or W
    val = np.asarray(val, np.float32)
    if val.ndim == 1: val = val[:, None]
    T = (np.stack([UV[:, 0] * W, (1 - UV[:, 1]) * H], 1) - .5).reshape(-1, 3, 2).astype(np.float64)
    out = np.zeros((H, W, val.shape[1]), np.float32); mask = np.zeros((H, W), np.bool_)
    _raster(T, np.ascontiguousarray(val.reshape(-1, 3, val.shape[1])), W, H, out, mask)
    return out, mask


def fill(a, m):
    if m.all() or not m.any(): return a
    ind = ndimage.distance_transform_edt(~m, return_distances=False, return_indices=True)
    return a[ind[0], ind[1]]


def resize(a, w, h=None):
    h = h or w
    if a.shape[0] == h and a.shape[1] == w: return a
    if a.ndim == 3: return np.stack([resize(a[..., i], w, h) for i in range(a.shape[2])], -1)
    return np.asarray(Image.fromarray(a.astype(np.float32), 'F').resize((w, h), Image.BILINEAR))


def noise(n, scale, seed=0, m=None):
    r = np.random.default_rng(seed).standard_normal((n, m or n))
    r = ndimage.gaussian_filter(r, scale, mode='wrap'); return ((r - r.mean()) / (r.std() + 1e-9)).astype(np.float32)


# ------------------------------------------------------------------ 3D noise
_LAT = {}
def _lattice(seed):
    if seed not in _LAT: _LAT[seed] = np.random.default_rng(seed + 100).uniform(-1, 1, (32, 32, 32)).astype(np.float32)
    return _LAT[seed]


def n3(p, f=1.0, seed=0, octaves=1):
    """Smooth value noise in about -1..1, `f` cells per metre."""
    p = np.asarray(p, float); sh = p.shape[:-1]; q = p.reshape(-1, 3)
    out = np.zeros(len(q)); amp, tot = 1., 0.
    for o in range(octaves):
        L = _lattice(seed + o * 7)
        c = (q * f * (2.03 ** o) + 11.3 * o).T
        out += amp * ndimage.map_coordinates(L, c, order=3 if o == 0 and len(q) < 400000 else 1, mode='grid-wrap'); tot += amp; amp *= .5
    return (out / tot * 1.8).reshape(sh)


def cells(p, f=10., seed=0):
    """Distance to the nearest jittered cell point (in cell units) and that cell's random value."""
    p = np.asarray(p, float); sh = p.shape[:-1]; q = p.reshape(-1, 3) * f
    lo, hi = np.floor(q.min(0)) - 1, np.ceil(q.max(0)) + 1
    g = np.stack(np.meshgrid(*[np.arange(lo[i], hi[i]) for i in range(3)], indexing='ij'), -1).reshape(-1, 3)
    r = np.random.default_rng(seed); g = g + r.random(g.shape); val = r.random(len(g))
    d, i = cKDTree(g).query(q)
    return d.reshape(sh), val[i].reshape(sh)


def bump(h, k=1.0):
    """Normal map xy from a height field (rows run down)."""
    gy, gx = np.gradient(h.astype(np.float32))
    n = norm(np.stack([-gx * k, gy * k, np.ones_like(gx)], -1))
    return (n[..., :2] * .5 + .5).astype(np.float32)


# ------------------------------------------------------------------ meshes as (V, F, UV)
def grid(G, flip=False, uv=None):
    """G[rows, cols, 3] -> V, F, UV. Faces look along du x dv."""
    G = np.asarray(G, float); R, C, _ = G.shape
    i, j = np.mgrid[0:R - 1, 0:C - 1]; a = (i * C + j).ravel(); b = a + 1; c = a + C + 1; d = a + C
    F = np.concatenate([np.stack([a, b, c], 1), np.stack([a, c, d], 1)])
    if flip: F = F[:, ::-1]
    if uv is None:
        v, u = np.mgrid[0:R, 0:C]; uv = np.stack([u / max(C - 1, 1), 1 - v / max(R - 1, 1)], -1)
    return G.reshape(-1, 3), F, np.asarray(uv, float).reshape(-1, 2)


def vnormals(P, F):
    n = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
    N = np.zeros_like(P)
    for k in range(3): np.add.at(N, F[:, k], n)
    return norm(N)


def weld(P, q=20000):
    _, idx, inv = np.unique(np.round(P * q).astype(np.int64), axis=0, return_index=True, return_inverse=True)
    return idx, inv.ravel()


def smooth_normals(P, F, q=20000):
    idx, inv = weld(P, q)
    return vnormals(P[idx], inv[F])[inv]


def outward(m, c=None):
    P, F, UV = m
    c = P.mean(0) if c is None else np.asarray(c)
    fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
    return (P, F[:, ::-1], UV) if ((P[F].mean(1) - c) * fn).sum() < 0 else m


def volume_out(m):
    """Orient a closed mesh outward by its signed volume."""
    P, F, UV = m; c = P.mean(0); a, b, d = P[F[:, 0]] - c, P[F[:, 1]] - c, P[F[:, 2]] - c
    return (P, F[:, ::-1], UV) if (a * np.cross(b, d)).sum() < 0 else m


def xf(m, at=(0, 0, 0), R=None, s=1.):
    P, F, UV = m; P = P * np.asarray(s, float)
    if R is not None: P = P @ np.asarray(R).T
    if np.prod(np.broadcast_to(s, 3)) < 0 or (R is not None and np.linalg.det(R) < 0): F = F[:, ::-1]
    return P + np.asarray(at, float), F, UV


def merge(ms):
    ms = [m for m in ms if m is not None and len(m[1])]
    o = np.cumsum([0] + [len(m[0]) for m in ms[:-1]])
    return np.concatenate([m[0] for m in ms]), np.concatenate([m[1] + k for m, k in zip(ms, o)]), np.concatenate([m[2] for m in ms])


def mirror(m): return xf(m, s=(-1, 1, 1))


def spline(pts, n=16):
    p = np.asarray(pts, float)
    if len(p) == 2: return p[0] + (p[1] - p[0]) * np.linspace(0, 1, n)[:, None]
    p = np.concatenate([2 * p[:1] - p[1:2], p, 2 * p[-1:] - p[-2:-1]])
    t = np.linspace(0, len(p) - 3, n); i = np.minimum(t.astype(int), len(p) - 4); u = (t - i)[:, None]
    a, b, c, d = p[i], p[i + 1], p[i + 2], p[i + 3]
    return .5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u ** 3)


def frames(path, up=(0, 1, 0)):
    path = np.asarray(path, float); T = norm(np.gradient(path, axis=0)); up = np.asarray(up, float)
    if abs(T[0] @ norm(up)) > .95: up = np.array([0, 0, 1.]) if abs(T[0][2]) < .9 else np.array([1., 0, 0])
    N = np.zeros_like(T); n = norm(up - T[0] * (up @ T[0]))
    for i in range(len(T)):
        n = norm(n - T[i] * (n @ T[i])); N[i] = n
    return T, N, np.cross(T, N)


def sweep_grid(path, r, seg=10, flat=1.0, up=(0, 1, 0), power=2., shape=None, closed=False, a0=0., a1=2 * math.pi):
    """Rings along a path. r: radius along the side axis; `flat` scales the radius along `up`."""
    path = np.asarray(path, float); n = len(path)
    r = np.broadcast_to(np.asarray(r, float), (n,)); fl = np.broadcast_to(np.asarray(flat, float), (n,))
    T, N, B = frames(path, up)
    if closed:
        T[0] = T[-1] = norm(path[1] - path[-2]); N[0] = N[-1] = norm(N[0] - T[0] * (N[0] @ T[0])); B[0] = B[-1] = np.cross(T[0], N[0])
    a = np.linspace(a0, a1, seg + 1); c, s = np.cos(a), np.sin(a)
    if power != 2: c, s = np.sign(c) * np.abs(c) ** (2 / power), np.sign(s) * np.abs(s) ** (2 / power)
    k = np.ones((n, seg + 1))
    if shape is not None: k = k * shape(np.linspace(0, 1, n)[:, None], a[None, :])
    return path[:, None] + (c[None, :, None] * B[:, None] + s[None, :, None] * N[:, None] * fl[:, None, None]) * (r[:, None] * k)[..., None]


def tube(path, r, seg=10, flat=1.0, up=(0, 1, 0), cap=True, power=2., shape=None, closed=False, n=None):
    path = np.asarray(path, float)
    if n:
        r = np.broadcast_to(np.asarray(r, float), (len(path),)); fl = np.broadcast_to(np.asarray(flat, float), (len(path),))
        q = spline(np.concatenate([path, r[:, None], fl[:, None]], 1), n); path, r, fl = q[:, :3], np.maximum(q[:, 3], 1e-4), q[:, 4]; flat = fl
    if closed and np.linalg.norm(path[0] - path[-1]) > 1e-6:
        path = np.concatenate([path, path[:1]])
        if np.ndim(r): r = np.concatenate([r, r[:1]])
    G = sweep_grid(path, r, seg, flat, up, power, shape, closed)
    if cap and not closed:
        G = np.concatenate([np.broadcast_to(path[0], G[:1].shape), G, np.broadcast_to(path[-1], G[:1].shape)])
    m = grid(G)
    return volume_out(m) if cap and not closed else _tube_out(m, G, path)


def _tube_out(m, G, path):
    P, F, UV = m
    i = len(G) // 2; fn = np.cross(G[i - 1 if i else 0, 1] - G[i - 1 if i else 0, 0], G[min(i + 1, len(G) - 1), 1] - G[i - 1 if i else 0, 0])
    return (P, F[:, ::-1], UV) if fn @ (G[i, 0] - path[i]) < 0 else m


def lathe(prof, seg=24, at=(0, 0, 0), R=None, sx=1., sz=1., mod=None, a0=0., a1=2 * math.pi, n=None):
    """prof: [(r, y)] running from bottom to top. mod(angle, r, y, t) -> (r, y)."""
    pr = np.asarray(prof, float)
    if n: pr = spline(pr, n); pr[:, 0] = np.maximum(pr[:, 0], 0)
    a = np.linspace(a0, a1, seg + 1)
    A, Rr = np.meshgrid(a, pr[:, 0]); _, Y = np.meshgrid(a, pr[:, 1]); _, t = np.meshgrid(a, np.linspace(0, 1, len(pr)))
    if mod: Rr, Y = mod(A, Rr, Y, t)
    G = np.stack([np.sin(A) * Rr * sx, Y, np.cos(A) * Rr * sz], -1)
    m = grid(G, flip=pr[-1, 1] < pr[0, 1])
    return xf(m, at, R)


def ball(c, r, seg=16, rings=10, R=None, mod=None):
    r = np.broadcast_to(np.asarray(r, float), 3)
    b, a = np.meshgrid(np.linspace(-math.pi / 2, math.pi / 2, rings + 1), np.linspace(0, 2 * math.pi, seg + 1), indexing='ij')
    D = np.stack([np.cos(b) * np.sin(a), np.sin(b), np.cos(b) * np.cos(a)], -1)
    G = D * r
    if mod is not None: G = mod(G, D)
    return xf(grid(G), c, R)


def rbox(c, size, bev=.2, seg=4, R=None):
    """A box with rounded edges. size is full extents; bev is a share of the smallest half extent or metres if bev<0."""
    h = np.asarray(size, float) / 2; b = -bev if bev < 0 else bev * h.min(); b = min(b, h.min() * .999)
    inner = h - b
    # sample a rounded cube through a subdivided cube projected outward
    def axis(k):
        e = np.linspace(0, 1, seg + 1)
        ang = e * math.pi / 4
        o = np.tan(ang) * b
        return np.concatenate([-(inner[k] + o[::-1]), inner[k] + o]) if inner[k] > 1e-6 else np.concatenate([-o[::-1], o[1:]])
    ms = []
    ax = [axis(k) for k in range(3)]
    for k in range(3):
        u, v = (k + 1) % 3, (k + 2) % 3
        for sg in (1, -1):
            A, Bq = np.meshgrid(ax[u], ax[v], indexing='ij')
            G = np.zeros(A.shape + (3,)); G[..., k] = sg * h[k]; G[..., u] = A; G[..., v] = Bq
            core = np.clip(G, -inner, inner); G = core + norm(G - core) * b
            ms.append(outward(grid(G), (0, 0, 0)))
    return xf(merge(ms), c, R)


def cyl(a, b, r, r2=None, seg=16, bev=0., flat=1.):
    a, b = np.asarray(a, float), np.asarray(b, float); L = np.linalg.norm(b - a); r2 = r if r2 is None else r2
    if bev > 0: prof = [(0, 0), (r - bev, 0), (r, bev), (r2, L - bev), (r2 - bev, L), (0, L)]
    else: prof = [(0, 0), (r, 0), (r, 0), (r2, L), (r2, L), (0, L)]
    m = lathe(prof, seg, sz=flat)
    return xf(m, a, aim(b - a))


def torus(c, R, r, seg=24, k=8, rot=None, a0=0., a1=2 * math.pi, sx=1., sz=1.):
    """A ring lying in the xz plane."""
    a = np.linspace(a0, a1, seg + 1); full = a1 - a0 > 6.28
    path = np.stack([np.sin(a) * R * sx, np.zeros(seg + 1), np.cos(a) * R * sz], 1)
    return xf(tube(path, r, k, up=(0, 1, 0), closed=full, cap=not full), c, rot)


def slab(outline, depth, bev=0., at=(0, 0, 0), R=None):
    """An extruded outline in xy, centred on z."""
    o = np.asarray(outline, float)
    area = .5 * np.sum(o[:, 0] * np.roll(o[:, 1], -1) - np.roll(o[:, 0], -1) * o[:, 1])
    if area < 0: o = o[::-1]
    c = o.mean(0); n = len(o)
    ring = lambda z, s: np.concatenate([c + (o - c) * s, np.full((n, 1), z)], 1)
    ext = np.ptp(o, 0).max() / 2; h = depth / 2
    if bev > 0:
        s = 1 - bev / ext; rings = [ring(-h, s), ring(-h + bev, 1), ring(h - bev, 1), ring(h, s)]
    else: rings = [ring(-h, 1), ring(h, 1)]
    G = np.array([np.concatenate([q, q[:1]]) for q in rings])
    side = grid(G)
    tri = earclip(o)
    lo, hi = o.min(0), o.max(0); uv = (o - lo) / (hi - lo + 1e-9)
    return xf(merge([volume_out(side) if True else side, (rings[-1], tri, uv), (rings[0], tri[:, ::-1], uv)]), at, R)


def earclip(o):
    idx = list(range(len(o))); out = []
    cr = lambda a, b, c: (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    guard = 0
    while len(idx) > 3 and guard < 5000:
        guard += 1
        for i in range(len(idx)):
            a, b, c = idx[i - 1], idx[i], idx[(i + 1) % len(idx)]
            if cr(o[a], o[b], o[c]) <= 1e-12: continue
            if any(cr(o[a], o[b], o[p]) > 0 and cr(o[b], o[c], o[p]) > 0 and cr(o[c], o[a], o[p]) > 0 for p in idx if p not in (a, b, c)): continue
            out.append((a, b, c)); idx.pop(i); break
        else: break
    if len(idx) == 3: out.append(tuple(idx))
    elif len(idx) > 3: out += [(idx[0], idx[i], idx[i + 1]) for i in range(1, len(idx) - 1)]
    return np.array(out)


def sharp_normals(P, F, deg=50):
    """Per-corner normals, smoothed across edges gentler than `deg`."""
    idx, inv = weld(P); W = inv[F]
    fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); un = norm(fn)
    from scipy import sparse
    nv = len(idx); nf = len(F)
    A = sparse.coo_matrix((np.ones(nf * 3), (W.ravel(), np.repeat(np.arange(nf), 3))), (nv, nf)).tocsr()
    # corner -> neighbouring faces
    C = A[W.ravel()].tocoo()
    own = C.row // 3
    ok = (un[own] * un[C.col]).sum(1) > math.cos(math.radians(deg))
    out = np.zeros((nf * 3, 3)); np.add.at(out, C.row[ok], fn[C.col[ok]])
    return norm(out)


def subdivide(P, F, attrs=()):
    """Split every triangle in four. Returns P, F, attrs."""
    e = np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1)
    u, inv = np.unique(e, axis=0, return_inverse=True); inv = inv.ravel() + len(P); n = len(F)
    ab, bc, ca = inv[:n], inv[n:2 * n], inv[2 * n:]
    a, b, c = F[:, 0], F[:, 1], F[:, 2]
    F2 = np.concatenate([np.stack(t, 1) for t in ((a, ab, ca), (ab, b, bc), (ca, bc, c), (ab, bc, ca))])
    mid = lambda X: np.concatenate([X, (X[u[:, 0]] + X[u[:, 1]]) / 2])
    return mid(P), F2, [mid(X) for X in attrs]


def decimate(P, F, target):
    import fast_simplification
    if len(F) <= target: return P, F
    P2, F2 = fast_simplification.simplify(P.astype(np.float32), F.astype(np.int32), target_count=int(target))
    return P2.astype(float), F2.astype(np.int64)


def adjacency(n, F):
    from scipy import sparse
    e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]])
    A = sparse.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)).tocsr(); A.data[:] = 1
    return A


def relax(X, A, it=4, k=.5):
    deg = np.asarray(A.sum(1)).ravel()[:, None] + 1e-9
    for _ in range(it): X = X + ((A @ X) / deg - X) * k
    return X


def taubin(P, F, it=5):
    A = adjacency(len(P), F)
    for _ in range(it): P = relax(relax(P, A, 1, .5), A, 1, -.53)
    return P


# ------------------------------------------------------------------ sculpting with distance fields
def smin(a, b, k):
    if k <= 0: return np.minimum(a, b)
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)


class Sculpt:
    """Clay built from blended primitives. Each carries a bone for skinning and a tag for painting."""
    def __init__(s): s.ops = []

    def _add(s, f, lo, hi, k, bone, sub=False, tag=None, op=None):
        s.ops.append(dict(f=f, lo=np.asarray(lo, float), hi=np.asarray(hi, float), k=k, bone=bone, sub=sub, tag=tag, op=op)); return s

    def ball(s, c, r, k=.03, bone=None, rot=None, sub=False, tag=None):
        c = np.asarray(c, float); r = np.broadcast_to(np.asarray(r, float), 3).copy(); R = np.eye(3) if rot is None else np.asarray(rot)
        def f(p):
            q = (p - c) @ R
            k0 = np.linalg.norm(q / r, axis=-1); k1 = np.linalg.norm(q / (r * r), axis=-1)
            return k0 * (k0 - 1) / np.maximum(k1, 1e-9)
        e = np.abs(R) @ r; return s._add(f, c - e, c + e, k, bone, sub, tag)

    def limb(s, a, b, ra, rb, k=.03, bone=None, sub=False, tag=None, squash=None):
        a = np.asarray(a, float); b = np.asarray(b, float); ba = b - a; L2 = max(ba @ ba, 1e-12)
        sq = None if squash is None else np.asarray(squash, float)
        def f(p):
            q = p - a; h = np.clip((q @ ba) / L2, 0, 1); d = q - h[..., None] * ba
            if sq is not None: d = d / sq
            return np.linalg.norm(d, axis=-1) - (ra + (rb - ra) * h)
        e = max(ra, rb) * (1 if sq is None else sq.max()); return s._add(f, np.minimum(a, b) - e, np.maximum(a, b) + e, k, bone, sub, tag)

    def box(s, c, half, rnd=.01, k=.02, bone=None, rot=None, sub=False, tag=None):
        c = np.asarray(c, float); h = np.asarray(half, float); R = np.eye(3) if rot is None else np.asarray(rot)
        def f(p):
            q = np.abs((p - c) @ R) - (h - rnd)
            return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(-1), 0) - rnd
        e = np.abs(R) @ h; return s._add(f, c - e, c + e, k, bone, sub, tag)

    def chain(s, pts, radii, k=.02, bones=None, tag=None, sub=False, n=None, squash=None):
        pts = np.asarray(pts, float); radii = np.broadcast_to(np.asarray(radii, float), (len(pts),))
        if n:
            q = spline(np.concatenate([pts, radii[:, None]], 1), n); idx = np.minimum((np.linspace(0, len(pts) - 1, n)).astype(int), len(pts) - 2)
            pts, radii = q[:, :3], np.maximum(q[:, 3], 1e-4)
        else: idx = np.arange(len(pts))
        for i in range(len(pts) - 1):
            b = bones[min(idx[i], len(bones) - 1)] if isinstance(bones, (list, tuple)) else bones
            s.limb(pts[i], pts[i + 1], radii[i], radii[i + 1], k, b, sub, tag, squash)
        return s

    def fn(s, f, lo, hi, k=.02, bone=None, sub=False, tag=None, op=None): return s._add(f, lo, hi, k, bone, sub, tag, op)

    def cut(s, f, k=.01):
        """Keep only what lies inside f(p) < 0."""
        return s._add(f, [-9, -9, -9], [9, 9, 9], k, None, True, None, 'and')

    def both(s, fn):
        for sg, sd in ((1, 'L'), (-1, 'R')): fn(sg, sd)
        return s

    def _apply(s, d, e, o):
        if o['op'] == 'and': return -smin(-d, -e, o['k'])
        return -smin(-d, e, o['k']) if o['sub'] else smin(d, e, o['k'])

    def field(s, p):
        p = np.asarray(p, float); d = np.full(p.shape[:-1], 1e3)
        for o in s.ops: d = s._apply(d, o['f'](p), o)
        return d

    def grad(s, p, e=.002):
        return norm(np.stack([s.field(p + d) - s.field(p - d) for d in np.eye(3) * e], -1))

    def mesh(s, cell, target=None, disp=None, amp=0., smooth=2, pad=None):
        from skimage import measure
        pad = pad if pad is not None else cell * 4 + amp
        solid = [o for o in s.ops if not o['sub']]
        lo = np.min([o['lo'] for o in solid], 0) - pad; hi = np.max([o['hi'] for o in solid], 0) + pad
        n = np.ceil((hi - lo) / cell).astype(int) + 1
        ax = [lo[i] + np.arange(n[i]) * cell for i in range(3)]
        D = np.full(n, 1e3, np.float32)
        for o in s.ops:
            m = o['k'] * 1.5 + cell * 4 + amp + .01
            i0 = np.clip(((o['lo'] - m - lo) / cell).astype(int), 0, n); i1 = np.clip(((o['hi'] + m - lo) / cell).astype(int) + 1, 0, n)
            if (i1 <= i0).any(): continue
            sl = tuple(slice(a, b) for a, b in zip(i0, i1))
            P = np.stack(np.meshgrid(*[ax[i][sl[i]] for i in range(3)], indexing='ij'), -1)
            D[sl] = s._apply(D[sl], o['f'](P).astype(np.float32), o)
        if disp is not None:
            near = np.abs(D) < cell * 4 + amp
            D[near] -= disp(lo + np.argwhere(near) * cell)
        D[0], D[-1], D[:, 0], D[:, -1], D[:, :, 0], D[:, :, -1] = 1, 1, 1, 1, 1, 1
        v, t, _, _ = measure.marching_cubes(D, 0.0, spacing=(cell,) * 3)
        v = v + lo; t = t.astype(np.int64)
        v, t, _ = volume_out((v, t, None))
        s.D, s.lo, s.cell = D, lo, cell
        if target: v, t = decimate(v, t, target)
        if smooth: v = taubin(v, t, smooth)
        return v, t

    def sample(s, p):
        return ndimage.map_coordinates(s.D, ((np.asarray(p) - s.lo) / s.cell).reshape(-1, 3).T, order=1, mode='nearest', cval=1).reshape(np.shape(p)[:-1])

    def ao(s, p, n, reach=.08, steps=5):
        o = np.zeros(len(p))
        for i in range(1, steps + 1):
            d = reach * i / steps; o += np.maximum(d - s.sample(p + n * d), 0) / d / i
        return np.clip(1 - o / 2.2, 0, 1)

    def _soft(s, v, soft, ops):
        D = np.stack([o['f'](v) for o in ops], 1)
        return np.exp(-(D - D.min(1, keepdims=True)) / soft)

    def weights(s, v, index, nb, soft=.03):
        ops = [o for o in s.ops if o['bone'] is not None and not o['sub']]
        E = s._soft(v, soft, ops); W = np.zeros((len(v), nb))
        for j, o in enumerate(ops): W[:, index[o['bone']]] = np.maximum(W[:, index[o['bone']]], E[:, j])
        return W / (W.sum(1, keepdims=True) + 1e-9)

    def tagw(s, v, tag, soft=.01):
        ops = [o for o in s.ops if not o['sub']]
        m = np.array([o['tag'] == tag for o in ops])
        if not m.any(): return np.zeros(len(v))
        A = np.min([o['f'](v) for o, k in zip(ops, m) if k], 0)
        if m.all(): return np.ones(len(v))
        Bq = np.min([o['f'](v) for o, k in zip(ops, m) if not k], 0)
        return sstep(soft, -soft, A - Bq)

    def surf(s, o, d, far=2.):
        """First point where a ray from o along d meets the surface."""
        o = np.asarray(o, float); d = norm(d); t = 0.
        for _ in range(200):
            e = float(s.field(o + d * t))
            if e < 1e-4: break
            t += max(e * .8, 5e-4)
            if t > far: break
        return o + d * t


def unwrap(P, F, res=512):
    import xatlas
    at = xatlas.Atlas(); at.add_mesh(P.astype(np.float32), F.astype(np.uint32))
    co = xatlas.ChartOptions(); co.max_iterations = 2
    po = xatlas.PackOptions(); po.resolution = res; po.padding = 4; po.bilinear = True
    at.generate(co, po)
    vm, F2, uv = at[0]
    return vm.astype(np.int64), F2.astype(np.int64), uv.astype(float)


def bake(P, F, UV, N, res, paint, extra=None):
    """Paint a texture in object space. paint(p, n, *extra) -> dict(col, h, gloss). Returns col, nrm, gloss."""
    cols = [P, N] + ([extra] if extra is not None else [])
    A = np.concatenate(cols, 1)[F.ravel()]
    img, m = raster(UV[F.ravel()], A, res)
    q = img[m].astype(float); p, n = q[:, :3], norm(q[:, 3:6])
    out = paint(p, n, q[:, 6:]) if extra is not None else paint(p, n)
    col = np.zeros((res, res, 3), np.float32); col[m] = out['col']
    h = np.zeros((res, res), np.float32); h[m] = out.get('h', 0)
    gl = np.zeros((res, res), np.float32); gl[m] = out.get('gloss', .4)
    col, h, gl = fill(col, m), fill(h, m), fill(gl, m)
    # metres per texel, to turn heights in metres into slopes
    e = np.linalg.norm(P[F[:, 0]] - P[F[:, 1]], axis=1).sum() / (np.linalg.norm(UV[F[:, 0]] - UV[F[:, 1]], axis=1).sum() * res + 1e-9)
    return col, bump(ndimage.gaussian_filter(h, .6), 1 / e), gl


# ------------------------------------------------------------------ lettering and drawing
FONTS = {'sans': '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 'serif': '/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf',
         'plain': '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 'italic': '/usr/share/fonts/truetype/croscore/Tinos-BoldItalic.ttf',
         'mono': '/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf'}
_G = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games'))
for k, p in (('round', 'farty-bird/assets/lilita.ttf'), ('deco', 'golem-duel/assets/fonts/cinzel.ttf'), ('script', 'ghost-driver/assets/knewave.ttf'), ('cond', 'golem-duel/assets/fonts/barlow.ttf')):
    if os.path.exists(f'{_G}/{p}'): FONTS[k] = f'{_G}/{p}'


def font(kind, px): return ImageFont.truetype(FONTS.get(kind, FONTS['sans']), max(4, int(px)))


def text_mask(txt, w, h, kind='sans', fillk=.9):
    im = Image.new('L', (w, h), 0); d = ImageDraw.Draw(im)
    px = h * fillk; f = font(kind, px)
    bb = d.multiline_textbbox((0, 0), txt, font=f, align='center')
    k = min(w * fillk / max(bb[2] - bb[0], 1), h * fillk / max(bb[3] - bb[1], 1), 1.5)
    f = font(kind, px * k); bb = d.multiline_textbbox((0, 0), txt, font=f, align='center')
    d.multiline_text(((w - bb[2] - bb[0]) / 2, (h - bb[3] - bb[1]) / 2), txt, font=f, fill=255, align='center')
    return np.asarray(im, np.float32) / 255


def project(img, x, y, cx, cy, w, h, rot=0.):
    """Sample an image laid over the rectangle centred at (cx, cy) in the plane (x, y). Outside is 0."""
    u, v = x - cx, y - cy
    if rot: c, s = math.cos(rot), math.sin(rot); u, v = u * c + v * s, -u * s + v * c
    u = u / w + .5; v = .5 - v / h
    H, W = img.shape[:2]; co = [v * H - .5, u * W - .5]
    if img.ndim == 2: return ndimage.map_coordinates(img, co, order=1, cval=0)
    return np.stack([ndimage.map_coordinates(img[..., i], co, order=1, cval=0) for i in range(img.shape[2])], -1)


class Canvas:
    """A small RGBA drawing surface for decals and labels."""
    def __init__(s, w, h, bg=(0, 0, 0, 0)):
        s.w, s.h = w, h; s.im = Image.new('RGBA', (w, h), s.c(bg)); s.d = ImageDraw.Draw(s.im)
    @staticmethod
    def c(c, a=255):
        if isinstance(c, tuple) and len(c) == 4: return c
        return tuple(int(v * 255) for v in hexc(c)) + (a,)
    def rect(s, x0, y0, x1, y1, c, r=0, line=None, w=1):
        s.d.rounded_rectangle([x0, y0, x1, y1], r, fill=s.c(c) if c is not None else None, outline=s.c(line) if line else None, width=w); return s
    def oval(s, x0, y0, x1, y1, c, line=None, w=1):
        s.d.ellipse([x0, y0, x1, y1], fill=s.c(c) if c is not None else None, outline=s.c(line) if line else None, width=w); return s
    def poly(s, pts, c): s.d.polygon([tuple(p) for p in pts], fill=s.c(c)); return s
    def line(s, pts, c, w=2): s.d.line([tuple(p) for p in pts], fill=s.c(c), width=w, joint='curve'); return s
    def text(s, txt, x0, y0, x1, y1, c, kind='sans'):
        m = text_mask(txt, int(x1 - x0), int(y1 - y0), kind)
        s.im.paste(Image.new('RGBA', (m.shape[1], m.shape[0]), s.c(c)), (int(x0), int(y0)), Image.fromarray((m * 255).astype(np.uint8))); return s
    def arr(s): return np.asarray(s.im, np.float32) / 255
