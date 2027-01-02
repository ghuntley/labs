"""Shared helpers for the cast build: the skeleton, mesh and image tools, and the container js/people/pack.js reads."""
import ctypes, io, json, os, struct, subprocess, zlib, atexit
import numpy as np
from PIL import Image
from scipy import ndimage, sparse
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.environ.get('CAST_SRC', '/tmp/cast')
GAME = os.path.normpath(os.path.join(HERE, '../../../games/the-hangover'))
OUT = os.environ.get('CAST_OUT', os.path.join(GAME, 'assets/people'))
WORK = f'{SRC}/work'
os.makedirs(WORK, exist_ok=True); os.makedirs(OUT, exist_ok=True)

# ------------------------------------------------------------------ skeleton
# T-pose, facing +Z, the figure's left is +X, Y up. Every rest rotation is identity.
BONES = ['hips', 'spine', 'chest', 'upperChest', 'neck', 'head']
PARENT = dict(zip(BONES, [None] + BONES[:-1]))
TRACKS = list(BONES)
for s in 'LR':
    for b, p in (('shoulder', 'upperChest'), ('upperArm', 'shoulder' + s), ('foreArm', 'upperArm' + s), ('hand', 'foreArm' + s)):
        BONES.append(b + s); PARENT[b + s] = p; TRACKS.append(b + s)
for s in 'LR':
    for b, p in (('thigh', 'hips'), ('shin', 'thigh' + s), ('foot', 'shin' + s), ('toe', 'foot' + s)):
        BONES.append(b + s); PARENT[b + s] = p; TRACKS.append(b + s)
FINGERS = ['thumb', 'index', 'middle', 'pinky']
for s in 'LR':
    for f in FINGERS:
        BONES += [f + s, f + '2' + s]; PARENT[f + s] = 'hand' + s; PARENT[f + '2' + s] = f + s
for b, p in (('eyeL', 'head'), ('eyeR', 'head'), ('twistL', 'foreArmL'), ('twistR', 'foreArmR'), ('hair', 'head'), ('belly', 'spine')):
    BONES.append(b); PARENT[b] = p
BI = {b: i for i, b in enumerate(BONES)}
NB = len(BONES)
PAR = [BI[PARENT[b]] if PARENT[b] else -1 for b in BONES]


def both(*n): return [x + s for x in n for s in 'LR']
HANDS = both('hand', *FINGERS, *[f + '2' for f in FINGERS])
ARMS = both('upperArm', 'foreArm', 'twist')
LEGS = both('thigh', 'shin')
FEET = both('foot', 'toe')
TORSO = ['hips', 'spine', 'chest', 'upperChest', 'shoulderL', 'shoulderR', 'belly']
def wsum(W, names): return W[..., [BI[n] for n in names]].sum(-1)
def rigid(n, bone, **mix):
    W = np.zeros((n, NB), np.float32)
    if bone: W[:, BI[bone]] = 1
    for b, w in mix.items(): W[:, BI[b]] = w
    return W


# ------------------------------------------------------------------ maths
def norm(v):
    v = np.asarray(v, float); return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)
def ss(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def mix(a, b, t): return a + (b - a) * t
def frame(d, ref):
    x = norm(d); y = norm(np.asarray(ref, float) - x * np.dot(ref, x)); return np.stack([x, y, np.cross(x, y)], 1)
def align(d0, r0, d1, r1): return frame(d1, r1) @ frame(d0, r0).T
def swing(a, b):
    a, b = norm(a), norm(b); v = np.cross(a, b); c = float(np.dot(a, b))
    if c < -0.9999: return rot(np.cross(a, [1, 0, 0] if abs(a[0]) < .9 else [0, 1, 0]), np.pi)
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + K + K @ K / (1 + c)
def rot(axis, a):
    x, y, z = norm(axis); c, s = np.cos(a), np.sin(a); C = 1 - c
    return np.array([[c + x*x*C, x*y*C - z*s, x*z*C + y*s], [y*x*C + z*s, c + y*y*C, y*z*C - x*s], [z*x*C - y*s, z*y*C + x*s, c + z*z*C]])
def spline(pts, n):
    p = np.asarray(pts, float); p = np.concatenate([2 * p[:1] - p[1:2], p, 2 * p[-1:] - p[-2:-1]])
    t = np.linspace(0, len(p) - 3, n); i = np.minimum(t.astype(int), len(p) - 4); u = (t - i)[:, None]
    a, b, c, d = p[i], p[i + 1], p[i + 2], p[i + 3]
    return .5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u ** 3)


_rng_cache = {}
def noise3(p, seed=0):
    """Smooth value noise in about -1..1 at points p (..., 3)."""
    if seed not in _rng_cache: _rng_cache[seed] = np.random.default_rng(seed).uniform(-1, 1, (32, 32, 32))
    p = np.asarray(p, float); sh = p.shape[:-1]
    return ndimage.map_coordinates(_rng_cache[seed], p.reshape(-1, 3).T + 7.3, order=3, mode='grid-wrap').reshape(sh) * 1.4
def fbm3(p, seed=0, oct=3):
    return sum(noise3(np.asarray(p) * 2.03 ** i, seed + i) * .5 ** i for i in range(oct)) / (1.2 if oct > 1 else 1)
def noise(h, scale, seed=0, w=None):
    r = ndimage.gaussian_filter(np.random.default_rng(seed).standard_normal((h, w or h)).astype(np.float32), scale, mode='wrap')
    return r / (r.std() + 1e-9)


# ------------------------------------------------------------------ fast paths
_lib = None
def lib():
    global _lib
    if _lib is None:
        so = f'{WORK}/fast.so'; c = f'{HERE}/fast.c'
        if not os.path.exists(so) or os.path.getmtime(so) < os.path.getmtime(c):
            tmp = f'{so}.{os.getpid()}'
            if subprocess.run(['gcc', '-O3', '-shared', '-fPIC', '-fopenmp', '-o', tmp, c, '-lm'], capture_output=True).returncode: subprocess.run(['cc', '-O3', '-shared', '-fPIC', '-o', tmp, c, '-lm'], check=True)
            os.replace(tmp, so)
        _lib = ctypes.CDLL(so); _lib.bvh_new.restype = ctypes.c_void_p
        for f in ('bvh_free', 'cast', 'occlude'): getattr(_lib, f).argtypes = None
    return _lib
def ptr(a): return ctypes.c_void_p(a.ctypes.data)
F32 = lambda a: np.ascontiguousarray(a, np.float32)


class Hits:
    """What covers each pixel: triangle and barycentric weights."""
    def __init__(s, xy, tri, W, H, z=None, tol=.7):
        xy = F32(xy); s.tri = np.ascontiguousarray(tri, np.int32); s.W, s.H = W, H
        s.id = np.empty((H, W), np.int32); s.b = np.zeros((H, W, 3), np.float32); s.z = np.empty((H, W), np.float32)
        zz = F32(z) if z is not None else None
        lib().raster(W, H, len(s.tri), ptr(xy), ptr(zz) if zz is not None else None, ptr(s.tri), ptr(s.id), ptr(s.b), ptr(s.z), ctypes.c_float(tol))
        s.cov = s.id >= 0; s.T = s.tri[s.id[s.cov]]; s.B = s.b[s.cov]
    def get(s, vals, fill=True):
        vals = np.asarray(vals, np.float32); one = vals.ndim == 1
        if one: vals = vals[:, None]
        out = np.zeros((s.H, s.W, vals.shape[1]), np.float32)
        out[s.cov] = sum(vals[s.T[:, k]] * s.B[:, k:k + 1] for k in range(3))
        if fill and s.cov.any():
            if not hasattr(s, 'near'): s.near = ndimage.distance_transform_edt(~s.cov, return_distances=False, return_indices=True)
            out = out[s.near[0], s.near[1]]
        return out[..., 0] if one else out
def uvhits(uv, tri, W, H=None, tol=.7):
    H = H or W
    return Hits(np.stack([uv[:, 0] * W, (1 - uv[:, 1]) * H], 1), tri, W, H, tol=tol)


class BVH:
    def __init__(s, v, t):
        s.v, s.t = np.asarray(v, float), np.asarray(t); T = F32(s.v[s.t]); s.p = ctypes.c_void_p(lib().bvh_new(len(T), ptr(T)))
    def __del__(s):
        if getattr(s, 'p', None): lib().bvh_free(s.p)
    def cast(s, o, d, tmax=10.):
        o, d = F32(o).reshape(-1, 3), F32(np.broadcast_to(d, np.shape(o))).reshape(-1, 3); n = len(o)
        t = np.empty(n, np.float32); h = np.empty(n, np.int32); uv = np.zeros((n, 2), np.float32)
        lib().cast(s.p, n, ptr(o), ptr(d), ctypes.c_float(tmax), ptr(t), ptr(h), ptr(uv)); return t, h, uv
    def ao(s, P, N, rays=24, dist=.15, bias=.003):
        P, N = F32(P), F32(N); out = np.empty(len(P), np.float32)
        lib().occlude(s.p, len(P), ptr(P), ptr(N), rays, ctypes.c_float(dist), ctypes.c_float(bias), ptr(out)); return out
    def at(s, vals, h, uv):
        T = s.t[np.maximum(h, 0)]; u, v = uv[:, 0:1], uv[:, 1:2]
        return vals[T[:, 0]] * (1 - u - v) + vals[T[:, 1]] * u + vals[T[:, 2]] * v


_simp = None
def simplify(v, t, target, attr=None, w=None, lock=None, err=.05, flags=(), sloppy=False):
    """Fewer triangles over the same vertices."""
    global _simp
    if len(t) <= target: return t
    if _simp is None:
        _simp = subprocess.Popen(['node', f'{HERE}/simplify.mjs'], stdin=subprocess.PIPE, stdout=subprocess.PIPE)
        atexit.register(lambda: _simp.stdin.close())
    if attr is None: attr, w = np.zeros((len(v), 1)), [0]
    lock = np.zeros(len(v), np.uint8) if lock is None else lock.astype(np.uint8)
    h = json.dumps(dict(nv=len(v), na=attr.shape[1], ni=t.size, w=[float(x) for x in w], target=int(target) * 3, err=err, flags=list(flags), sloppy=sloppy)).encode()
    _simp.stdin.write(struct.pack('<I', len(h)) + h + F32(v).tobytes() + F32(attr).tobytes() + lock.tobytes() + np.asarray(t, np.uint32).tobytes()); _simp.stdin.flush()
    n = struct.unpack('<I', _simp.stdout.read(4))[0]
    return np.frombuffer(_simp.stdout.read(n * 4), np.uint32).reshape(-1, 3).astype(np.int64)


# ------------------------------------------------------------------ meshes
def vnorm(v, t):
    fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); n = np.zeros_like(v, dtype=float)
    for i in range(3): np.add.at(n, t[:, i], fn)
    return norm(n)
def weld(v, q=20000):
    _, idx, inv = np.unique(np.round(np.asarray(v) * q).astype(np.int64), axis=0, return_index=True, return_inverse=True); return idx, inv.ravel()
def seamnorm(v, t):
    idx, inv = weld(v); return vnorm(v[idx], inv[t])[inv]
def edges(t): return np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]])
def adjacency(n, t):
    e = edges(t) if t.shape[1] == 3 else t
    A = sparse.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)).tocsr(); A = ((A + A.T) > 0).astype(float); return A
def relax(x, A, it=5, k=.5, fixed=None):
    d = np.asarray(A.sum(1)).ravel(); M = sparse.diags(1 / np.maximum(d, 1)) @ A
    one = x.ndim == 1; x = x[:, None].astype(float) if one else x.astype(float)
    kk = np.where(d > 0, 1., 0)[:, None] * (np.asarray(k)[..., None] if np.ndim(k) else k)
    if fixed is not None: kk = kk * (~fixed)[:, None]
    for _ in range(it): x = x + (M @ x - x) * kk
    return x[:, 0] if one else x
def border(t):
    e = edges(t); ue, inv, c = np.unique(np.sort(e, 1), axis=0, return_inverse=True, return_counts=True)
    return e[c[inv.ravel()] == 1]
def islands(n, t):
    return connected_components(adjacency(n, t), directed=False)[1]
def sub(t):
    u, inv = np.unique(t, return_inverse=True); return u, inv.reshape(-1, 3)
def tris(q): return np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]) if q.shape[1] == 4 else q
def area(v, t): return np.linalg.norm(np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]), axis=1) / 2
def scatter(v, t, n, seed=0):
    """n random points on a surface: (triangle, barycentrics)."""
    r = np.random.default_rng(seed); a = area(v, t); i = r.choice(len(t), n, p=a / a.sum())
    u = r.random((n, 2)); f = u.sum(1) > 1; u[f] = 1 - u[f]
    return i, np.stack([1 - u.sum(1), u[:, 0], u[:, 1]], 1)
def interp(vals, t, i, b): return sum(vals[t[i, k]] * (b[:, k:k + 1] if vals.ndim > 1 else b[:, k]) for k in range(3))


def grid(G, closed=False, flip=False):
    """Rows x cols x 3 -> vertices, triangles, uv."""
    G = np.asarray(G, float)
    if closed: G = np.concatenate([G, G[:, :1]], 1)
    r, c, _ = G.shape; i = np.arange(r * c).reshape(r, c)
    a, b, cc, d = i[:-1, :-1].ravel(), i[:-1, 1:].ravel(), i[1:, 1:].ravel(), i[1:, :-1].ravel()
    t = np.concatenate([np.stack([a, d, cc], 1), np.stack([a, cc, b], 1)])
    if flip: t = t[:, ::-1]
    uv = np.stack(np.meshgrid(np.arange(c) / (c - 1), 1 - np.arange(r) / (r - 1)), -1).reshape(-1, 2)
    return G.reshape(-1, 3), t, uv
def outward(v, t, c):
    fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    return t[:, ::-1] if (fn * (v[t].mean(1) - c)).sum() < 0 else t
def tube(P, rad, n=10, flat=1., up=(0, 1, 0), cap=True, closed=False):
    P = np.asarray(P, float); rad = np.broadcast_to(np.asarray(rad, float), (len(P),)).copy()
    if closed: P = np.concatenate([P, P[:1]]); rad = np.concatenate([rad, rad[:1]])
    d = norm(np.gradient(P, axis=0))
    if closed: d[0] = d[-1] = norm(P[1] - P[-2])
    u = np.cross(d[0], up)
    if np.linalg.norm(u) < .1: u = np.cross(d[0], (1, 0, 0))
    a = np.linspace(0, 2 * np.pi, n, endpoint=False); G = []
    for i, p in enumerate(P):
        u = norm(u - d[i] * (u @ d[i])); w = np.cross(d[i], u)
        G.append(p + (np.cos(a)[:, None] * u + np.sin(a)[:, None] * w * flat) * rad[i])
    G = np.array(G)
    if cap and not closed: G = np.concatenate([np.repeat(P[:1], n, 0)[None], G, np.repeat(P[-1:], n, 0)[None]])
    v, t, uv = grid(G, True, flip=True)
    fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); mid = np.repeat(G.mean(1), n + 1, 0)
    if (fn * (v[t].mean(1) - mid[t[:, 0]])).sum() < 0: t = t[:, ::-1]
    return v, t, uv
def blob(c, r, n=16, m=10, sq=1., R=None):
    th = np.linspace(0, np.pi, m)[:, None]; ph = np.linspace(0, 2 * np.pi, n, endpoint=False)[None]
    f = lambda x: np.sign(x) * np.abs(x) ** sq
    G = np.stack(np.broadcast_arrays(f(np.sin(th)) * f(np.sin(ph)) * r[0], f(np.cos(th)) * r[1], f(np.sin(th)) * f(np.cos(ph)) * r[2]), -1)
    if R is not None: G = G @ np.asarray(R).T
    v, t, uv = grid(G + np.asarray(c, float), True); return v, outward(v, t, np.asarray(c, float)), uv
def merge(parts):
    V, T, U, o = [], [], [], 0
    for v, t, uv in parts: V.append(v); T.append(t + o); U.append(uv); o += len(v)
    return np.concatenate(V), np.concatenate(T), np.concatenate(U)


# ------------------------------------------------------------------ images
def hexc(h):
    if not isinstance(h, str): return np.asarray(h, np.float32)
    h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)
def lum(a): return a[..., 0] * .3 + a[..., 1] * .59 + a[..., 2] * .11
def u8(a): return (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)
def toimg(a): return Image.fromarray(u8(a))
_imgs = {}
def load(path, size=None, mode='RGBA'):
    k = (path, size, mode)
    if k not in _imgs:
        im = Image.open(path).convert(mode)
        if size:
            size = (size, size) if isinstance(size, int) else size
            if im.size != size: im = im.resize(size, Image.LANCZOS)
        if len(_imgs) > 24: _imgs.pop(next(iter(_imgs)))
        _imgs[k] = np.asarray(im, np.float32) / 255
    return _imgs[k].copy()
def resize(a, w, h=None):
    h = h or w; a = np.asarray(a, np.float32)
    if a.shape[:2] == (h, w): return a
    if a.ndim == 3: return np.stack([resize(a[..., i], w, h) for i in range(a.shape[2])], -1)
    return np.asarray(Image.fromarray(a, 'F').resize((w, h), Image.BILINEAR if w > a.shape[1] else Image.BOX))
def fill(a, m):
    if not m.any(): return a
    i = ndimage.distance_transform_edt(~m, return_distances=False, return_indices=True); return a[i[0], i[1]]
def blur(a, s):
    return ndimage.gaussian_filter(np.asarray(a, np.float32), (s, s, 0) if np.ndim(a) == 3 else s)
def mblur(a, m, s):
    """Blur only what the mask holds, spreading it outward."""
    m = np.asarray(m, np.float32); w = blur(m, s)
    return blur(a * (m[..., None] if a.ndim == 3 else m), s) / np.maximum(w[..., None] if a.ndim == 3 else w, 1e-4)
def over(a, c, m):
    m = np.asarray(m, np.float32)[..., None]; return a * (1 - m) + np.asarray(c, np.float32) * m
def bump(h, k=1.):
    """Tangent-space xy of a height field (image rows run down)."""
    gy, gx = np.gradient(np.asarray(h, np.float32)); return np.stack([-gx * k, gy * k], -1)
def sample(img, uv):
    """Bilinear lookup of an image at uv (..., 2), v up."""
    H, W = img.shape[:2]; y = (1 - uv[..., 1]) * H - .5; x = uv[..., 0] * W - .5
    if img.ndim == 2: return ndimage.map_coordinates(img, [y, x], order=1, mode='nearest')
    return np.stack([ndimage.map_coordinates(img[..., c], [y, x], order=1, mode='nearest') for c in range(img.shape[2])], -1)
def save(a, name, q=82, lossless=False):
    path = name if name.startswith('/') else f'{OUT}/{name}'; os.makedirs(os.path.dirname(path), exist_ok=True)
    im = toimg(a)
    if path.endswith('.webp'): im.save(path, 'WEBP', quality=q, method=5, lossless=lossless, exact=True, alpha_quality=90)
    else: im.save(path)
    return os.path.getsize(path)


# ------------------------------------------------------------------ container
class Pack:
    """zlib('HGP1', u32 length, json, pad, views). Views are [type, offset, count, delta stride, codec].
    Codecs: 1 = zigzag deltas, one plane per component, low bytes before high; 2 = indices as distance below the next unused one."""
    T = {'f4': 'f32', 'i2': 'i16', 'u2': 'u16', 'u1': 'u8', 'i1': 'i8', 'u4': 'u32'}
    def __init__(s, **meta): s.meta, s.views, s.buf = meta, {}, bytearray()
    def _put(s, name, entry, data):
        s.buf += b'\0' * (-len(s.buf) % 4); entry[1] = len(s.buf); s.views[name] = entry; s.buf += data
    def add(s, name, a, dt, delta=0):
        a = np.ascontiguousarray(a).astype('<' + dt)
        if delta:
            r = a.reshape(-1, delta).astype(np.int64); d = np.diff(r, axis=0, prepend=0)
            a = (d & ((1 << (8 * a.dtype.itemsize)) - 1)).astype(a.dtype.str.replace('i', 'u')).view(a.dtype)
        s._put(name, [s.T[dt], 0, a.size] + ([delta] if delta else []), a.tobytes())
    def pack(s, name, a, dt, stride=1, codec=1):
        a = np.asarray(a).astype(np.int64).reshape(-1, stride); bits = 8 * np.dtype(dt).itemsize
        if codec == 2:
            f = a.ravel(); hi = np.maximum.accumulate(np.concatenate([[0], f[:-1] + 1])); d = (hi - f)[:, None]
        else:
            d = np.diff(a, axis=0, prepend=0); d = ((d + (1 << (bits - 1))) & ((1 << bits) - 1)) - (1 << (bits - 1)); d = (d << 1) ^ (d >> 63)
        size = np.dtype(dt).itemsize; by = np.ascontiguousarray(d.T.astype('<u%d' % size)).view('u1').reshape(-1, size)
        s._put(name, [s.T[dt], 0, a.size, stride, codec], b''.join(by[:, i].tobytes() for i in range(size)))
    def save(s, name):
        j = json.dumps({**s.meta, 'v': s.views}, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
        raw = b'HGP1' + struct.pack('<I', len(j)) + j + bytes(s.buf); z = zlib.compress(raw, 9)
        path = f'{OUT}/{name}'; os.makedirs(os.path.dirname(path), exist_ok=True); open(path, 'wb').write(z); return len(z)
def r4(v): return [round(float(x), 4) for x in np.ravel(v)]


def draw_strands(P, W, H, col=None, a=None, wrap=(0, 0)):
    """Composites strands (n, k, 5: x, y, radius, value, alpha) back to front. Returns premultiplied value and coverage."""
    P = F32(P); col = np.zeros((H, W), np.float32) if col is None else F32(col.copy()); a = np.zeros((H, W), np.float32) if a is None else F32(a.copy())
    if len(P): lib().strands(W, H, len(P), P.shape[1], ptr(P), ptr(col), ptr(a), wrap[0], wrap[1])
    return col, a
