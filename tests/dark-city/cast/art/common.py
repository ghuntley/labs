"""Paths, packing and small numeric helpers shared by the cast build."""
import io, os, sys, math
import numpy as np
from PIL import Image
from scipy import ndimage, sparse

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '../../../..'))
sys.path.insert(0, os.path.join(HERE, '../../tools'))
from pack import Pack  # noqa: E402

SRC = os.environ.get('DC_SRC', '/tmp/src')
WORK = os.environ.get('DC_WORK', '/tmp/work')
OUT = os.environ.get('DC_OUT', f'{ROOT}/games/dark-city/assets/cast')
os.makedirs(WORK, exist_ok=True); os.makedirs(OUT, exist_ok=True)
Image.MAX_IMAGE_PIXELS = None
from PIL import ImageFile
ImageFile.LOAD_TRUNCATED_IMAGES = True   # some community textures carry bad checksums


def sstep(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def mix(a, b, t): return a + (b - a) * t


def norm(v):
    v = np.asarray(v, float); return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def hexc(h): h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)
def lum(a): return a[..., 0] * .3 + a[..., 1] * .59 + a[..., 2] * .11
def to8(a): return (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)


def load(path, size=None, mode='RGB'):
    im = Image.open(path).convert(mode)
    if size:
        size = (size, size) if isinstance(size, int) else size
        if im.size != tuple(size): im = im.resize(size, Image.LANCZOS)
    return np.asarray(im, np.float32) / 255


def save(a, name, q=82, lossless=False):
    path = name if name.startswith('/') else f'{OUT}/{name}'
    os.makedirs(os.path.dirname(path), exist_ok=True)
    im = Image.fromarray(to8(a))
    if path.endswith('.webp'): im.save(path, 'WEBP', quality=q, method=5, lossless=lossless, exact=True)
    else: im.save(path)
    return os.path.getsize(path)


def resize(a, w, h=None):
    h = h or w
    if a.shape[0] == h and a.shape[1] == w: return a
    if a.ndim == 3: return np.stack([resize(a[..., i], w, h) for i in range(a.shape[2])], -1)
    return np.asarray(Image.fromarray(a.astype(np.float32), 'F').resize((w, h), Image.BILINEAR if w > a.shape[1] else Image.BOX))


def fill(a, m):
    """Bleed covered texels outward."""
    if m.all() or not m.any(): return a
    ind = ndimage.distance_transform_edt(~m, return_distances=False, return_indices=True)
    return a[ind[0], ind[1]]


def noise(n, scale, seed=0, m=None, wrap=True):
    r = np.random.default_rng(seed).standard_normal((n, m or n)).astype(np.float32)
    r = ndimage.gaussian_filter(r, scale, mode='wrap' if wrap else 'reflect'); return r / (r.std() + 1e-9)


def fbm(n, scale, seed=0, octaves=4, m=None, gain=.5):
    out = 0; amp = 1
    for o in range(octaves):
        s = np.asarray(scale, float) / 2 ** o
        out = out + noise(n, tuple(np.atleast_1d(s)) if s.ndim else float(s), seed * 31 + o, m) * amp; amp *= gain
    return out / (out.std() + 1e-9)


_N3 = np.random.default_rng(7).standard_normal((64, 64, 64)).astype(np.float32)


def noise3(p, seed=0):
    """Smooth 3D value noise, roughly unit variance, features one unit across."""
    q = np.asarray(p, float).reshape(-1, 3) + seed * 13.37
    r = ndimage.map_coordinates(_N3, q.T, order=3, mode='grid-wrap') * 1.6
    return r.reshape(np.shape(p)[:-1])


def fbm3(p, seed=0, octaves=3):
    out = 0; amp = 1; tot = 0
    for o in range(octaves): out = out + noise3(np.asarray(p) * 2.03 ** o, seed + o) * amp; tot += amp * amp; amp *= .5
    return out / math.sqrt(tot)


def bump(h, k=1.0, wrap=False):
    """Tangent-space normal xy (OpenGL, +y up the image) from a height map."""
    if wrap: gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / 2; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / 2
    else: gy, gx = np.gradient(h)
    n = np.stack([-gx * k, gy * k, np.ones_like(h)], -1)
    return norm(n)[..., :2]


def spline(pts, n):
    p = np.asarray(pts, float); p = np.concatenate([2 * p[:1] - p[1:2], p, 2 * p[-1:] - p[-2:-1]])
    t = np.linspace(0, len(p) - 3, n); i = np.minimum(t.astype(int), len(p) - 4); u = (t - i)[:, None]
    a, b, c, d = p[i], p[i + 1], p[i + 2], p[i + 3]
    return .5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u ** 3)


def adjacency(f, n):
    e = np.concatenate([f[:, [i, (i + 1) % f.shape[1]]] for i in range(f.shape[1])])
    e = e[(e < n).all(1)]
    A = sparse.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(n, n)).tocsr()
    return ((A + A.T) > 0).astype(float)


def smooth(x, A, it=1, k=0.5):
    d = np.asarray(A.sum(1)).ravel(); M = sparse.diags(1 / np.maximum(d, 1)) @ A
    keep = (d == 0)
    for _ in range(it):
        y = x * (1 - k) + (M @ x) * k
        if keep.any(): y[keep] = x[keep]
        x = y
    return x


def tris(q): return np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]) if q.shape[1] == 4 else q


def normals(v, t):
    fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); n = np.zeros_like(v, dtype=float)
    for i in range(3):
        for c in range(3): n[:, c] += np.bincount(t[:, i], fn[:, c], len(v))
    return norm(n)


def top4(W):
    W = np.maximum(W, 0); W = W / np.maximum(W.sum(1, keepdims=True), 1e-9)
    top = np.argsort(-W, 1)[:, :4]; tw = np.take_along_axis(W, top, 1); tw /= np.maximum(tw.sum(1, keepdims=True), 1e-9)
    q = np.round(tw * 255).astype(int); q[:, 0] += 255 - q.sum(1); top[q == 0] = 0
    return top, q


def delta(a):
    """Column-major first differences compress far better under gzip."""
    a = np.asarray(a).astype(np.int64).reshape(len(a), -1)
    return np.diff(a, axis=0, prepend=0).T.astype(np.int16)


def qpos(pk, key, v, s=1 / 12000):
    pk.add(key, delta(np.round(np.asarray(v) / s)))


def components(T, n=None):
    """Connected-component label per vertex."""
    from scipy.sparse.csgraph import connected_components
    n = n or T.max() + 1
    return connected_components(adjacency(T, n), directed=False)[1]


def edges(T):
    e = np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1)
    u, c = np.unique(e, axis=0, return_counts=True); return u, c


def loops(T):
    """Groups of vertices on each open boundary."""
    u, c = edges(T); E = u[c == 1]
    if not len(E): return []
    lab = components(np.concatenate([E, E[:, :1]], 1))
    return [np.unique(E[lab[E[:, 0]] == l]) for l in np.unique(lab[E[:, 0]])]


def subset(T):
    u, inv = np.unique(T, return_inverse=True); return u, inv.reshape(-1, 3)


def decimate(v, t, target, lock=None, move=False, border=False):
    """Fewer triangles over a subset of the same vertices. With move=True also returns where those vertices should sit."""
    import fast_simplification
    if len(t) <= target: return (t, v) if move else t
    used, tt = subset(t)
    _, _, col = fast_simplification.simplify(v[used].astype(np.float32), tt.astype(np.int32), 1 - target / len(t), return_collapses=True, preserve_border=border)
    sv, st, idx = fast_simplification.replay_simplification(v[used].astype(np.float32), tt.astype(np.int32), col)
    # representative original vertex for each survivor
    rep = np.full(len(sv), -1); d = np.linalg.norm(v[used] - sv[idx], axis=1)
    if lock is not None: d = d - lock[used] * 10
    o = np.argsort(-d); rep[idx[o]] = used[o]
    out = rep[st]
    ok = (out[:, 0] != out[:, 1]) & (out[:, 1] != out[:, 2]) & (out[:, 0] != out[:, 2])
    if not move: return out[ok]
    w = v.copy(); free = np.ones(len(sv), bool) if lock is None else lock[rep] == 0
    w[rep[free]] = sv[free]
    return out[ok], w


def areas(v, t): return np.linalg.norm(np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]), axis=1) / 2
