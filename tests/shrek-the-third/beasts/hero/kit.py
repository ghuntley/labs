"""Core toolkit for building the cast: SDF clay, meshes, generators, skin weights, previews.
Game space throughout: x = character's left, y up, z forward, metres."""
import ctypes, os, math, hashlib, subprocess, json, copy
import numpy as np
from contextlib import contextmanager

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, '../../../..'))
GAME = os.path.join(REPO, 'games/shrek-the-third')
OUT = os.environ.get('CAST_OUT', os.path.join(GAME, 'assets/beasts'))
BEASTS = ('shrek', 'fiona', 'donkey', 'puss', 'gingy', 'pinocchio', 'pig', 'wolf', 'mouse', 'horse', 'dragon', 'dronkey', 'harold', 'frog', 'baby')


def out_dir(name):
    """Creatures ship in assets/beasts, people in assets/people."""
    if os.environ.get('CAST_OUT') or name.split('_')[0] in BEASTS: return OUT
    return os.path.join(GAME, 'assets/people')


WORK = os.environ.get('CAST_WORK', '/tmp/s3cast')
os.makedirs(WORK, exist_ok=True)


def _load():
    src = os.path.join(HERE, 'kernel.cpp')
    h = hashlib.md5(open(src, 'rb').read()).hexdigest()[:10]
    so = os.path.join(WORK, f'kernel-{h}.so')
    if not os.path.exists(so):
        tmp = so + f'.{os.getpid()}'
        subprocess.check_call(['g++', '-O3', '-march=native', '-fopenmp', '-shared', '-fPIC', src, '-o', tmp])
        os.replace(tmp, so)
    return ctypes.CDLL(so)


K = _load()
f32 = lambda a: np.ascontiguousarray(a, dtype=np.float32)
i32 = lambda a: np.ascontiguousarray(a, dtype=np.int32)
F = ctypes.c_float


def ptr(a):
    return None if a is None else a.ctypes.data_as(ctypes.c_void_p)


# ------------------------------------------------------------------ math
def A(*a):
    return np.array(a[0] if len(a) == 1 else a, dtype=np.float64)


def norm(v):
    v = np.asarray(v, float)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def lerp(a, b, t):
    return a + (b - a) * t


def sstep(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def gauss(d, r):
    return np.exp(-(d / r) ** 2)


def rotm(rx=0, ry=0, rz=0):
    """Rotation matrix from degrees, applied X then Y then Z."""
    x, y, z = np.radians([rx, ry, rz])
    cx, sx, cy, sy, cz, sz = math.cos(x), math.sin(x), math.cos(y), math.sin(y), math.cos(z), math.sin(z)
    X = np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])
    Y = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    Z = np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
    return Z @ Y @ X


def axis_angle(ax, ang):
    ax = norm(ax); x, y, z = ax; c, s = math.cos(ang), math.sin(ang); C = 1 - c
    return np.array([[c + x * x * C, x * y * C - z * s, x * z * C + y * s], [y * x * C + z * s, c + y * y * C, y * z * C - x * s], [z * x * C - y * s, z * y * C + x * s, c + z * z * C]])


def frame(fwd, up=(0, 1, 0)):
    """Matrix whose columns are (x, y, z) with z along fwd."""
    z = norm(fwd); up = np.asarray(up, float)
    if abs(np.dot(z, norm(up))) > 0.999: up = np.array([1., 0, 0]) if abs(z[0]) < 0.9 else np.array([0, 0, 1.])
    x = norm(np.cross(up, z)); y = np.cross(z, x)
    return np.stack([x, y, z], 1)


def frame_y(d, fwd=(0, 0, 1)):
    """Matrix whose y column is along d and z leans to fwd."""
    y = norm(d); f = np.asarray(fwd, float)
    if abs(np.dot(y, norm(f))) > 0.999: f = np.array([1., 0, 0])
    x = norm(np.cross(y, f)); z = np.cross(x, y)
    return np.stack([x, y, z], 1)


def spline(pts, n=8, closed=False):
    """Catmull-Rom through control points; n samples per span."""
    P = np.asarray(pts, float)
    if P.ndim == 1: return spline(P[:, None], n, closed)[:, 0]
    if closed: E = np.vstack([P[-1], P, P[0], P[1]]); m = len(P)
    else: E = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]]); m = len(P) - 1
    t = np.linspace(0, 1, n, endpoint=False)[:, None]
    out = []
    for i in range(m):
        a, b, c, d = E[i], E[i + 1], E[i + 2], E[i + 3]
        out.append(0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (-a + 3 * b - 3 * c + d) * t ** 3))
    out = np.vstack(out)
    return out if closed else np.vstack([out, P[-1]])


def resample(P, n):
    P = np.asarray(P, float)
    d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    s = np.linspace(0, d[-1], n)
    return np.stack([np.interp(s, d, P[:, i]) for i in range(P.shape[1])], 1)


def curve(pts, n):
    """Smooth curve through pts with exactly n samples."""
    return resample(spline(pts, 12), n)


def bez(p0, p1, p2, p3=None, n=12):
    t = np.linspace(0, 1, n)[:, None]
    p0, p1, p2 = map(A, (p0, p1, p2))
    if p3 is None: return (1 - t) ** 2 * p0 + 2 * (1 - t) * t * p1 + t ** 2 * p2
    p3 = A(p3)
    return (1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * p1 + 3 * (1 - t) * t ** 2 * p2 + t ** 3 * p3


def interp(keys, x):
    """Piecewise smooth interpolation through [(x, v), ...]."""
    k = np.array([a for a, _ in keys], float); v = np.array([b for _, b in keys], float)
    x = np.asarray(x, float)
    if v.ndim == 1: return np.interp(x, k, v)
    return np.stack([np.interp(x, k, v[:, i]) for i in range(v.shape[1])], -1)


def pchip(keys, x):
    from scipy.interpolate import PchipInterpolator
    k = np.array([a for a, _ in keys], float); v = np.array([b for _, b in keys], float)
    return PchipInterpolator(k, v, axis=0)(np.clip(x, k[0], k[-1]))


def rgb(c):
    """sRGB hex or tuple -> sRGB float array."""
    if isinstance(c, str):
        c = c.lstrip('#'); return np.array([int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)])
    return np.asarray(c, float)[:3]


def lin(c):
    c = np.asarray(rgb(c) if isinstance(c, str) else c, float)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def fbm(P, scale=1.0, oct=3, seed=0):
    P = f32(np.asarray(P) * scale + seed * 13.37); o = np.zeros(len(P), np.float32)
    K.noise3(ptr(P), len(P), 0, oct, ptr(o)); return o.astype(float)


def vnoise(P, scale=1.0, seed=0):
    P = f32(np.asarray(P) * scale + seed * 13.37); o = np.zeros(len(P), np.float32)
    K.noise3(ptr(P), len(P), 1, 1, ptr(o)); return o.astype(float)


def worley(P, scale=1.0, seed=0):
    P = f32(np.asarray(P) * scale + seed * 13.37); o = np.zeros((len(P), 3), np.float32)
    K.noise3(ptr(P), len(P), 2, 1, ptr(o)); return o.astype(float)


# ------------------------------------------------------------------ clay (SDF)
T_SPHERE, T_ELL, T_CONE, T_BOX, T_TORUS, T_CYL, T_PLANE, T_TUBE, T_LOFT, T_PUSH, T_POP, T_NOISE, T_OFFSET, T_SHELL, T_SUPER, T_FOLD, T_WARP, T_UNWARP, T_REF, T_BUMP = range(20)
MODES = {'add': 0, 'sub': 1, 'int': 2, 'paint': 3}


class Clay:
    """A sculpt made of blended signed-distance primitives."""

    def __init__(self, tags=None):
        self.ops = []; self.data = []; self.tags = tags if tags is not None else {}
        self._id = None; self.xf = np.eye(4); self.cur_tag = None; self.sym = False; self.k = 0.02
        self.lo = np.full(3, 1e9); self.hi = np.full(3, -1e9)

    def tag(self, t):
        if t is None: return -1
        if t not in self.tags: self.tags[t] = len(self.tags)
        return self.tags[t]

    @contextmanager
    def at(self, pos=(0, 0, 0), rot=None, scale=1.0):
        old = self.xf; M = np.eye(4)
        R = np.eye(3) if rot is None else (rotm(*rot) if np.ndim(rot) == 1 else np.asarray(rot))
        M[:3, :3] = R * scale; M[:3, 3] = pos
        self.xf = old @ M
        try: yield self
        finally: self.xf = old

    @contextmanager
    def mirror(self, on=True):
        old = self.sym; self.sym = on
        try: yield self
        finally: self.sym = old

    @contextmanager
    def using(self, tag=None, k=None):
        ot, ok = self.cur_tag, self.k
        if tag is not None: self.cur_tag = tag
        if k is not None: self.k = k
        try: yield self
        finally: self.cur_tag, self.k = ot, ok

    @contextmanager
    def group(self, mode='add', k=None, tag=None):
        self._raw(T_PUSH)
        try: yield self
        finally:
            o = self._raw(T_POP, mode, self.k if k is None else k, tag)

    def _raw(self, t, mode='add', k=0.0, tag=None, p=(), mirror=False):
        o = np.zeros(40, np.float32); o[0] = t; o[1] = MODES[mode]; o[2] = k; o[3] = self.tag(tag)
        o[4:16] = np.eye(4)[:3].ravel(); o[16] = 1; o[17] = mirror; o[18:21] = -1e9; o[21:24] = 1e9
        o[24:24 + len(p)] = p; self.ops.append(o); self._id = None; return o

    def _op(self, t, c, R, S, p, ext, mode, k, tag, sym, lo=None, hi=None):
        """ext: half extents in local (unscaled) units around c, or lo/hi in local coords."""
        k = self.k if k is None else k
        tag = self.cur_tag if tag is None else tag
        sym = self.sym if sym is None else sym
        if isinstance(tag, str) and sym and tag.endswith('_l'):
            # mirrored tagged shapes need distinct tags per side
            self._op(t, c, R, S, p, ext, mode, k, tag, False, lo, hi)
            old = self.xf; self.xf = np.diag([-1., 1, 1, 1]) @ old
            self._op(t, c, R, S, p, ext, mode, k, tag[:-2] + '_r', False, lo, hi); self.xf = old
            return self
        R = np.eye(3) if R is None else (rotm(*R) if np.ndim(R) == 1 else np.asarray(R, float))
        S = np.broadcast_to(np.asarray(S, float), (3,))
        M = np.eye(4); M[:3, :3] = R * S; M[:3, 3] = c
        W = self.xf @ M; inv = np.linalg.inv(W)
        sc = np.cbrt(abs(np.linalg.det(W[:3, :3])))
        if lo is None: lo, hi = -np.asarray(ext, float), np.asarray(ext, float)
        C = np.array([[x, y, z, 1] for x in (lo[0], hi[0]) for y in (lo[1], hi[1]) for z in (lo[2], hi[2])]) @ W.T
        bl, bh = C[:, :3].min(0), C[:, :3].max(0)
        o = self._raw(t, mode, k, tag if mode in ('add', 'paint') else None, p, sym)
        o[4:16] = inv[:3].ravel(); o[16] = sc; o[18:21] = bl - 1e-3; o[21:24] = bh + 1e-3
        if mode == 'add' and t not in (T_PLANE,):
            l2, h2 = bl.copy(), bh.copy()
            if sym: l2[0] = -max(abs(bl[0]), abs(bh[0])); h2[0] = -l2[0]
            self.lo = np.minimum(self.lo, l2 - k); self.hi = np.maximum(self.hi, h2 + k)
        return self

    def ball(self, c, r, k=None, mode='add', tag=None, sym=None):
        return self._op(T_SPHERE, c, None, 1, [r], [r] * 3, mode, k, tag, sym)

    def ell(self, c, r, rot=None, k=None, mode='add', tag=None, sym=None, e=None):
        if e: return self._op(T_SUPER, c, rot, 1, [*r, e], r, mode, k, tag, sym)
        return self._op(T_ELL, c, rot, 1, list(r), r, mode, k, tag, sym)

    def cone(self, a, b, r1, r2=None, k=None, mode='add', tag=None, sym=None, flat=None, up=(0, 1, 0)):
        """Round cone. flat=(sx, sy) squashes the cross-section; sy is along `up`."""
        a, b = A(a), A(b); r2 = r1 if r2 is None else r2
        if flat is None:
            m = max(r1, r2)
            return self._op(T_CONE, (0, 0, 0), None, 1, [*a, *b, r1, r2], None, mode, k, tag, sym, np.minimum(a, b) - m, np.maximum(a, b) + m)
        L = np.linalg.norm(b - a); R = frame(b - a, up); m = max(r1, r2)
        return self._op(T_CONE, a, R, (flat[0], flat[1], 1), [0, 0, 0, 0, 0, L, r1, r2], None, mode, k, tag, sym, A(-m, -m, -m), A(m, m, L + m))

    def box(self, c, half, r=0.005, rot=None, k=None, mode='add', tag=None, sym=None):
        return self._op(T_BOX, c, rot, 1, [*half, r], half, mode, k, tag, sym)

    def torus(self, c, R, r, rot=None, arc=0, scale=1, k=None, mode='add', tag=None, sym=None):
        return self._op(T_TORUS, c, rot, scale, [R, r, math.radians(arc)], [R + r, r, R + r], mode, k, tag, sym)

    def cyl(self, c, R, h, r=0.003, R2=None, rot=None, scale=1, k=None, mode='add', tag=None, sym=None):
        R2 = R if R2 is None else R2; m = max(R, R2)
        return self._op(T_CYL, c, rot, scale, [R, h, r, R2], [m, h, m], mode, k, tag, sym)

    def limb(self, a, b, R1, R2, r=0.005, **kw):
        a, b = A(a), A(b); return self.cyl((a + b) / 2, R1, np.linalg.norm(b - a) / 2, r, R2, rot=frame_y(b - a), **kw)

    def plane(self, c, n, k=None, mode='int', sym=None):
        """Keeps the side opposite n (with mode int)."""
        return self._op(T_PLANE, c, frame_y(n), 1, [], [1, 1, 1], mode, k, None, sym)

    def tube(self, pts, radii, n=4, k=None, mode='add', tag=None, sym=None, blend=0.0, scale=None, c=(0, 0, 0), rot=None):
        P = np.asarray(pts, float); r = np.broadcast_to(np.asarray(radii, float), (len(P),))
        Q = np.hstack([P, r[:, None]])
        if n > 1 and len(P) > 2: Q = spline(Q, n)
        Q[:, 3] = np.maximum(Q[:, 3], 1e-4)
        off = len(self.data); self.data.extend(Q.ravel().tolist())
        m = Q[:, 3].max()
        return self._op(T_TUBE, c, rot, 1 if scale is None else scale, [off, len(Q), blend], None, mode, k, tag, sym, Q[:, :3].min(0) - m, Q[:, :3].max(0) + m)

    def loft(self, secs, c=(0, 0, 0), rot=None, k=None, mode='add', tag=None, sym=None, res=64, scale=1):
        """secs: rows (y, rx, rzf[, rzb[, cz[, cx[, e]]]]) stacked along local y."""
        rows = []
        for s in secs:
            s = list(s); y, rx, rf = s[:3]
            rb = s[3] if len(s) > 3 else rf; cz = s[4] if len(s) > 4 else 0; cx = s[5] if len(s) > 5 else 0; e = s[6] if len(s) > 6 else 2
            rows.append([y, cx, cz, rx, rf, rb, e])
        rows = np.array(sorted(rows), float)
        from scipy.interpolate import PchipInterpolator
        ys = np.linspace(rows[0, 0], rows[-1, 0], res)
        D = PchipInterpolator(rows[:, 0], rows[:, 1:], axis=0)(ys)
        D[:, 2:5] = np.maximum(D[:, 2:5], 1e-4)
        rad = D[:, 2:5].mean(1); slope = np.abs(np.gradient(rad, ys)) + np.abs(np.gradient(D[:, 1], ys))
        corr = 1 / np.sqrt(1 + slope ** 2)
        from scipy.ndimage import minimum_filter1d, uniform_filter1d
        corr = uniform_filter1d(minimum_filter1d(corr, 5), 5)
        Q = np.hstack([ys[:, None], D, np.maximum(corr, 0.35)[:, None]])
        off = len(self.data); self.data.extend(Q.ravel().tolist())
        lo = A((D[:, 0] - D[:, 2]).min(), ys[0], (D[:, 1] - D[:, 4]).min()); hi = A((D[:, 0] + D[:, 2]).max(), ys[-1], (D[:, 1] + D[:, 3]).max())
        return self._op(T_LOFT, c, rot, scale, [off, res], None, mode, k, tag, sym, lo, hi)

    def ref(self, other, grow=0.0, k=None, mode='add', tag=None, c=(0, 0, 0), rot=None, scale=1):
        self._op(T_REF, c, rot, scale, [other.id, grow], None, mode, k, tag, False, other.lo - grow, other.hi - 0 + grow)
        self._keep = getattr(self, '_keep', []) + [other]; return self

    def noise(self, amp, freq, oct=3, seed=0): self._raw(T_NOISE, p=[amp, freq, oct, seed]); return self
    def grow(self, d): self._raw(T_OFFSET, p=[d]); self.lo -= max(d, 0); self.hi += max(d, 0); return self
    def shell(self, t): self._raw(T_SHELL, p=[t]); return self

    def bump(self, c, r, amt, sym=None):
        r = np.broadcast_to(np.asarray(r, float), (3,)); c = (self.xf @ np.array([*c, 1]))[:3]
        self._raw(T_BUMP, p=[*c, *r, amt], mirror=self.sym if sym is None else sym); return self

    def pull(self, c, r, d, sym=None):
        """Warp everything after this call (inside the current group): geometry near c moves by d."""
        r = np.broadcast_to(np.asarray(r, float), (3,))
        self._raw(T_WARP, p=[0, *c, *d, *r], mirror=self.sym if sym is None else sym); return self

    def folds(self, amp, freq, d=(0, 1, 0), warp=2.0, wfreq=8.0, phase=0.0, c=(0, 0, 0), r=(0, 0, 0), sharp=False):
        self._raw(T_FOLD, p=[amp, freq, *norm(d), warp, wfreq, phase, *c, *r, 1.0 if sharp else 0.0]); return self

    # ---- evaluation
    @property
    def id(self):
        if self._id is None:
            ops = f32(np.array(self.ops) if self.ops else np.zeros((0, 40))); d = f32(self.data or [0])
            self._id = K.scene_new(ptr(ops), len(ops), ptr(d), len(d))
        return self._id

    def d(self, P):
        P = f32(np.asarray(P).reshape(-1, 3)); o = np.zeros(len(P), np.float32); K.scene_eval(self.id, ptr(P), len(P), ptr(o)); return o.astype(float)

    def n(self, P, h=0.0007):
        P = f32(np.asarray(P).reshape(-1, 3)); o = np.zeros_like(P); K.scene_grad(self.id, ptr(P), len(P), F(h), ptr(o)); return o.astype(float)

    def project(self, P, iso=0.0, it=8, h=0.0007):
        P = f32(np.asarray(P).reshape(-1, 3)).copy(); K.scene_project(self.id, ptr(P), len(P), F(iso), it, F(h)); return P.astype(float)

    def cast(self, O, D, tmax=2.0, iso=0.0, mode=0):
        D = np.asarray(D, float).reshape(-1, 3); O = np.broadcast_to(np.asarray(O, float), D.shape)
        O, D = f32(O), f32(norm(D)); o = np.zeros(len(D), np.float32)
        K.scene_cast(self.id, ptr(O), ptr(D), len(D), F(tmax), F(iso), mode, ptr(o)); return o.astype(float)

    def hit(self, O, D, tmax=2.0, iso=0.0, mode=0):
        D = norm(np.asarray(D, float).reshape(-1, 3)); O = np.broadcast_to(np.asarray(O, float), D.shape)
        t = self.cast(O, D, tmax, iso, mode); return O + D * t[:, None]

    def surf(self, x, y, z0=1.0, iso=0.0):
        """Point on the front surface at (x, y)."""
        return self.hit([[x, y, z0]], [[0, 0, -1]], 2 * z0 + 1, iso)[0]

    def tagdist(self, P):
        P = f32(P); n = len(self.tags); o = np.zeros((len(P), n), np.float32); K.scene_tags(self.id, ptr(P), len(P), n, ptr(o)); return o.astype(float)

    def ao(self, P, N, r=0.05):
        P, N = f32(P), f32(N); o = np.zeros(len(P), np.float32); K.scene_ao(self.id, ptr(P), ptr(N), len(P), F(r), ptr(o)); return o.astype(float)

    def mesh(self, h=0.005, iso=0.0, lo=None, hi=None, tris=None, relax=2):
        lo = f32((self.lo if lo is None else np.asarray(lo)) - 3 * h - max(iso, 0)); hi = f32((self.hi if hi is None else np.asarray(hi)) + 3 * h + max(iso, 0))
        cnt = np.zeros(2, np.int32); K.scene_mesh(self.id, ptr(lo), ptr(hi), F(h), F(iso), ptr(cnt))
        V = np.zeros((cnt[0], 3), np.float32); Fc = np.zeros((cnt[1], 3), np.int32); K.mesh_out(ptr(V), ptr(Fc))
        m = Mesh(V, Fc).clean()
        if relax: m.v = self.project(m.smoothed(relax, 0.5), iso, 4, h * 0.3)
        if tris and len(m.f) > tris:
            m = m.simplify(tris); m.v = self.project(m.v, iso, 3, h * 0.3)
        m.n = self.n(m.v, max(h * 0.5, 0.0005))
        return m


# ------------------------------------------------------------------ mesh
class Mesh:
    """Triangle mesh with arbitrary per-vertex attributes in .a (dict of arrays)."""

    def __init__(self, v, f, n=None, **a):
        self.v = np.asarray(v, float).reshape(-1, 3); self.f = np.asarray(f, np.int64).reshape(-1, 3)
        self.n = None if n is None else np.asarray(n, float)
        self.a = {k: np.asarray(x) for k, x in a.items() if x is not None}
        self.w = None  # dense skin weights (nv, nb) or None
        self.meta = {}

    def __len__(self): return len(self.v)

    def copy(self):
        m = Mesh(self.v.copy(), self.f.copy(), None if self.n is None else self.n.copy(), **{k: x.copy() for k, x in self.a.items()})
        m.w = None if self.w is None else self.w.copy(); m.meta = dict(self.meta); return m

    def normals(self):
        v, f = self.v, self.f; fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
        n = np.zeros_like(v)
        for k in range(3): np.add.at(n, f[:, k], fn)
        self.n = norm(n); return self

    def fnormals(self):
        v, f = self.v, self.f; return np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])

    def centers(self): return self.v[self.f].mean(1)

    def take(self, idx, f):
        m = Mesh(self.v[idx], f, None if self.n is None else self.n[idx], **{k: x[idx] for k, x in self.a.items()})
        m.w = None if self.w is None else self.w[idx]; m.meta = dict(self.meta); return m

    def sub(self, fmask):
        f = self.f[fmask]; used, inv = np.unique(f, return_inverse=True)
        return self.take(used, inv.reshape(-1, 3))

    def clean(self):
        f = self.f; f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
        used, inv = np.unique(f, return_inverse=True); return self.take(used, inv.reshape(-1, 3))

    def largest(self, min_frac=0.02):
        from scipy.sparse import coo_matrix
        from scipy.sparse.csgraph import connected_components
        e = self.f[:, [0, 1, 1, 2]].reshape(-1, 2); n = len(self.v)
        _, lab = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(n, n)), directed=False)
        cnt = np.bincount(lab); keep = cnt[lab] >= cnt.max() * min_frac
        return self.sub(keep[self.f[:, 0]])

    def xform(self, M=None, t=(0, 0, 0), s=1.0, rot=None):
        if M is None:
            M = np.eye(4); R = np.eye(3) if rot is None else (rotm(*rot) if np.ndim(rot) == 1 else np.asarray(rot))
            M[:3, :3] = R * np.asarray(s, float); M[:3, 3] = t
        M = np.asarray(M, float)
        self.v = self.v @ M[:3, :3].T + M[:3, 3]
        if self.n is not None: self.n = norm(self.n @ np.linalg.inv(M[:3, :3]))
        if np.linalg.det(M[:3, :3]) < 0: self.f = self.f[:, ::-1].copy()
        return self

    def move(self, *t): return self.xform(t=t[0] if len(t) == 1 else t)

    def mirrored(self):
        m = self.copy(); m.v[:, 0] *= -1; m.f = m.f[:, ::-1].copy()
        if m.n is not None: m.n[:, 0] *= -1
        return m

    def flip(self):
        self.f = self.f[:, ::-1].copy()
        if self.n is not None: self.n = -self.n
        return self

    def smoothed(self, it=5, lam=0.5, mu=0.0, w=None, X=None):
        X = f32(self.v if X is None else X).copy(); dim = 1 if X.ndim == 1 else X.shape[1]
        f = i32(self.f); w = None if w is None else f32(w)
        K.smooth(ptr(X), len(X), dim, ptr(f), len(f), ptr(w), it, F(lam), F(mu)); return X.astype(float)

    def smooth(self, it=5, lam=0.5, mu=-0.53, w=None):
        self.v = self.smoothed(it, lam, mu, w); return self.normals()

    def simplify(self, tris, agg=7):
        import fast_simplification
        if len(self.f) <= tris: return self
        v, f = fast_simplification.simplify(f32(self.v), i32(self.f), target_count=int(tris), agg=agg)
        return Mesh(v, f).clean()

    def set(self, **kw):
        for k, x in kw.items(): self.a[k] = np.asarray(x, float)
        return self

    def fill(self, k, x):
        x = np.asarray(x, float); self.a[k] = np.tile(x, (len(self.v),) + (1,) * x.ndim) if x.ndim else np.full(len(self.v), float(x)); return self

    def boundary(self):
        e = np.sort(self.f[:, [0, 1, 1, 2, 2, 0]].reshape(-1, 2), 1)
        u, c = np.unique(e, axis=0, return_counts=True); return u[c == 1]

    def weld(self, tol=1e-6):
        q = np.round(self.v / tol).astype(np.int64); _, idx, inv = np.unique(q, axis=0, return_index=True, return_inverse=True)
        return self.take(idx, inv.ravel()[self.f]).clean()

    def bvh(self): return BVH(self)


def merge(ms):
    ms = [m for m in ms if m is not None and len(m.f)]
    if not ms: return Mesh(np.zeros((0, 3)), np.zeros((0, 3)))
    off = np.cumsum([0] + [len(m.v) for m in ms])
    for m in ms:
        if m.n is None: m.normals()
    out = Mesh(np.vstack([m.v for m in ms]), np.vstack([m.f + o for m, o in zip(ms, off)]), np.vstack([m.n for m in ms]))
    keys = {}
    for m in ms:
        for k, x in m.a.items(): keys.setdefault(k, x)
    for k, x0 in keys.items():
        out.a[k] = np.concatenate([m.a[k] if k in m.a else np.zeros((len(m.v),) + x0.shape[1:], x0.dtype) for m in ms])
    if any(m.w is not None for m in ms):
        nb = max(m.w.shape[1] for m in ms if m.w is not None)
        out.w = np.vstack([np.pad(m.w, ((0, 0), (0, nb - m.w.shape[1]))) if m.w is not None else np.zeros((len(m.v), nb)) for m in ms])
    if len(ms) > 1 and all(m.meta.get('grid') and 'uv' in m.a for m in ms):
        # shelf-pack the islands so the merged layout has no overlaps
        def island(m):
            # pieces modelled at unit size and scaled afterwards would crowd out the rest
            q = m.a.get('kuv', m.a['uv']); e1, e2 = q[m.f[:, 1]] - q[m.f[:, 0]], q[m.f[:, 2]] - q[m.f[:, 0]]
            a2 = np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]).sum(); a3 = np.linalg.norm(m.fnormals(), axis=1).sum()
            if a2 < 1e-14 or a3 < 1e-14: return q
            r = math.sqrt(a3 / a2); return q * r if (r > 3 or r < 0.33) else q
        src = [island(m) for m in ms]; out.meta['grid'] = True; x = y = rowh = 0.0; off = 0; K_ = np.zeros((len(out.v), 2))
        ext = [(q.min(0), np.ptp(q, 0)) for q in src]; tot = sum(e[0] * e[1] for _, e in ext); gap = math.sqrt(tot) * 0.01 + 1e-4
        lim = max(max(e[0] for _, e in ext), math.sqrt(tot) * 1.3)
        for q, (lo, sz) in zip(src, ext):
            if x > 0 and x + sz[0] > lim: x = 0; y += rowh + gap; rowh = 0
            K_[off:off + len(q)] = q - lo + (x, y); x += sz[0] + gap; rowh = max(rowh, sz[1]); off += len(q)
        out.a['kuv'] = K_
    elif len(ms) == 1: out.meta = dict(ms[0].meta)
    if ms and 'mat' in ms[0].meta: out.meta.setdefault('mat', ms[0].meta['mat'])
    return out


def both(m):
    return merge([m, m.mirrored()])


class BVH:
    def __init__(self, m):
        self.m = m; self.id = K.bvh_new(ptr(f32(m.v)), len(m.v), ptr(i32(m.f)), len(m.f))

    def __del__(self):
        try: K.bvh_free(self.id)
        except Exception: pass

    def cast(self, O, D, tmax=10.0):
        D = f32(norm(np.asarray(D, float).reshape(-1, 3))); O = f32(np.broadcast_to(np.asarray(O, float), D.shape)); n = len(D)
        t = np.zeros(n, np.float32); i = np.zeros(n, np.int32); uv = np.zeros((n, 2), np.float32)
        K.bvh_cast(self.id, ptr(O), ptr(D), n, F(tmax), ptr(t), ptr(i), ptr(uv)); return t.astype(float), i, uv.astype(float)

    def ao(self, P, N, rays=32, r=0.2, bias=0.002):
        P, N = f32(P), f32(N); o = np.zeros(len(P), np.float32); K.bvh_ao(self.id, ptr(P), ptr(N), len(P), rays, F(r), F(bias), ptr(o)); return o.astype(float)

    def closest(self, P):
        P = f32(np.asarray(P).reshape(-1, 3)); n = len(P); i = np.zeros(n, np.int32); uv = np.zeros((n, 2), np.float32); d = np.zeros(n, np.float32)
        K.bvh_closest(self.id, ptr(P), n, ptr(i), ptr(uv), ptr(d)); return i, uv.astype(float), d.astype(float)

    def sample(self, X, i, uv):
        f = self.m.f[i]; w = np.stack([1 - uv[:, 0] - uv[:, 1], uv[:, 0], uv[:, 1]], 1)
        return np.einsum('ij,ij...->i...', w, X[f])

    def transfer(self, X, P):
        i, uv, _ = self.closest(P); return self.sample(X, i, uv)


# ------------------------------------------------------------------ generators
def grid(G, close_u=False, close_v=False, uv=None, flip=False):
    """Mesh from a (rows, cols, 3) array. Front face is on the side of cross(col dir, row dir)."""
    G = np.asarray(G, float); R, C = G.shape[:2]
    idx = np.arange(R * C).reshape(R, C)
    step = np.linalg.norm(G[:, 0] - G[:, -1], axis=1)
    if uv is None:   # rectilinear layout in metres
        du = np.concatenate([[0], np.cumsum(np.maximum(np.linalg.norm(np.diff(G, axis=1), axis=2).mean(0), 1e-5))])
        dv = np.concatenate([[0], np.cumsum(np.maximum(np.linalg.norm(np.diff(G, axis=0), axis=2).mean(1), 1e-5))])
        uv = np.stack(np.meshgrid(du, dv), -1); step = np.full(R, max(step.mean(), 1e-5))
    uv = np.asarray(uv, float)
    V = G.reshape(-1, 3); U = uv.reshape(-1, 2)
    I = idx
    if close_u:
        # duplicate seam column for UVs
        seam = np.arange(R * C, R * C + R); V = np.vstack([V, G[:, 0]])
        U = np.vstack([U, np.stack([uv[:, -1, 0] + step, uv[:, 0, 1]], 1)]); I = np.hstack([idx, seam[:, None]])
    if close_v: I = np.vstack([I, I[:1]])
    a, b, c, d = I[:-1, :-1].ravel(), I[:-1, 1:].ravel(), I[1:, 1:].ravel(), I[1:, :-1].ravel()
    f = np.concatenate([np.stack([a, b, c], 1), np.stack([a, c, d], 1)])
    if flip: f = f[:, ::-1]
    m = Mesh(V, f, uv=U)
    m.a['g'] = np.stack(np.meshgrid(np.linspace(0, 1, C), np.linspace(0, 1, R)), -1).reshape(-1, 2)
    if close_u: m.a['g'] = np.vstack([m.a['g'], np.stack([np.ones(R), np.linspace(0, 1, R)], 1)])
    m.normals()
    if close_u: fix_seam(m, idx[:, 0], seam)
    m.meta['shape'] = (R, C); m.meta['grid'] = True
    return m


def fix_seam(m, a, b):
    n = norm(m.n[a] + m.n[b]); m.n[a] = n; m.n[b] = n


def frames_along(P, up=(0, 1, 0), closed=False):
    P = np.asarray(P, float)
    if closed: T = norm(np.roll(P, -1, 0) - np.roll(P, 1, 0))
    else: T = norm(np.gradient(P, axis=0))
    up = np.asarray(up, float)
    N = np.zeros_like(P)
    if up.ndim == 2:
        N = norm(up - T * (up * T).sum(1, keepdims=True))
    else:
        u = up if abs(np.dot(norm(up), T[0])) < 0.95 else (np.array([1., 0, 0]) if abs(T[0][0]) < 0.9 else np.array([0, 0, 1.]))
        n = norm(u - T[0] * np.dot(u, T[0]))
        for i in range(len(P)):
            n = n - T[i] * np.dot(n, T[i]); n = norm(n); N[i] = n
    B = np.cross(N, T)  # x
    return T, B, N


def sweep(P, r, seg=10, up=(0, 1, 0), cap=(True, True), closed=False, prof=None, twist=0.0, capn=3, flat=1.0):
    """Tube along path P. r: scalar, (n,), or (n,2) radii (side, up). prof: (seg,2) custom profile."""
    P = np.asarray(P, float); n = len(P)
    r = np.asarray(r, float)
    if r.ndim == 0: r = np.full(n, float(r))
    if r.ndim == 1: r = np.stack([r, r * flat], 1)
    T, B, N = frames_along(P, up, closed)
    if prof is None:
        a = np.linspace(0, 2 * np.pi, seg, endpoint=False); prof = np.stack([np.cos(a), np.sin(a)], 1)
    prof = np.asarray(prof, float); seg = len(prof)
    tw = np.broadcast_to(np.asarray(twist, float), (n,)) if np.ndim(twist) else np.linspace(0, twist, n)
    def ring(i, c, s):
        ct, st = math.cos(tw[i]), math.sin(tw[i])
        q = prof @ np.array([[ct, st], [-st, ct]])
        return c + (q[:, :1] * r[i, 0] * s) * B[i] + (q[:, 1:] * r[i, 1] * s) * N[i]
    rows = []; tt = []
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    if cap[0] and not closed and r[0].max() > 1e-6:
        for k in range(capn, 0, -1):
            a = k / capn * np.pi / 2; rows.append(ring(0, P[0] - T[0] * math.sin(a) * r[0].mean(), max(math.cos(a), 0.02))); tt.append(0)
    for i in range(n): rows.append(ring(i, P[i], 1)); tt.append(L[i] / max(L[-1], 1e-9))
    if cap[1] and not closed and r[-1].max() > 1e-6:
        for k in range(1, capn + 1):
            a = k / capn * np.pi / 2; rows.append(ring(n - 1, P[n - 1] + T[n - 1] * math.sin(a) * r[-1].mean(), max(math.cos(a), 0.02))); tt.append(1)
    G = np.array(rows)
    m = grid(G, close_u=True, close_v=closed)
    # grid front = cross(col,row) = cross(d(prof), T). col goes B->N, cross(B,N)=T ; cross(N, T)=B  => outward
    t = np.repeat(np.array(tt, float)[:, None], seg, 1).ravel(); m.a['t'] = np.concatenate([t, tt])
    return m


def lathe(prof, seg=24, c=(0, 0, 0), rot=None, s=1.0, arc=None):
    """Revolve (r, y) profile around Y. Profile running bottom->top faces outward."""
    prof = np.asarray(prof, float)
    if arc is None: a = np.linspace(0, 2 * np.pi, seg, endpoint=False)
    else: a = np.linspace(arc[0], arc[1], seg)
    G = np.stack([np.sin(a)[None] * prof[:, :1], np.broadcast_to(prof[:, 1:], (len(prof), seg)), np.cos(a)[None] * prof[:, :1]], -1)
    m = grid(G, close_u=arc is None)
    return m.xform(t=c, rot=rot, s=s)


def sphere(c=(0, 0, 0), r=1.0, seg=16, rings=10, rot=None):
    a = np.linspace(-np.pi / 2, np.pi / 2, rings + 1)
    prof = np.stack([np.maximum(np.cos(a), 1e-3), np.sin(a)], 1)
    m = lathe(prof, seg)
    m.n = norm(m.v)
    return m.xform(t=c, s=r, rot=rot)


def rbox(c, half, r=0.005, seg=2, rot=None):
    """Rounded box."""
    half = np.asarray(half, float); r = min(r, half.min() * 0.99)
    inner = half - r
    # build from a subdivided cube projected
    def ticks(h, i):
        e = [i + r * math.tan(k / seg * math.pi / 4) for k in range(seg + 1)]
        return np.array([-x for x in e[::-1]] + e)
    T = [ticks(half[i], inner[i]) for i in range(3)]
    ms = []
    for ax in range(3):
        for sg in (-1, 1):
            u, v = (ax + 1) % 3, (ax + 2) % 3
            G = np.zeros((len(T[v]), len(T[u]), 3)); G[..., ax] = sg * (inner[ax] + r)
            G[..., u] = T[u][None]; G[..., v] = T[v][:, None]
            ms.append(grid(G, flip=sg < 0))
    m = merge(ms); q = np.clip(m.v, -inner, inner); d = norm(m.v - q); m.v = q + d * r; m.n = d
    m.a = {'uv': m.v[:, [0, 1]] + m.v[:, [2, 2]] * 0.5}
    return m.xform(t=c, rot=rot)


def solidify(m, t, rim=True):
    """Give a surface thickness (inward)."""
    if m.n is None: m.normals()
    w = m.weld(1e-5) if 'uv' not in m.a else None
    inner = m.copy(); tt = np.asarray(t, float); inner.v = m.v - m.n * (tt[:, None] if tt.ndim else tt); inner.flip()
    parts = [m, inner]
    if rim:
        # boundary on welded topology
        q = np.round(m.v / 1e-5).astype(np.int64); _, first, inv = np.unique(q, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
        E = m.f[:, [0, 1, 1, 2, 2, 0]].reshape(-1, 2); key = np.sort(inv[E], 1)
        _, ix, cnt = np.unique(key, axis=0, return_index=True, return_counts=True)
        E = E[ix[cnt == 1]]
        if len(E):
            n0 = len(m.v); f = np.concatenate([np.stack([E[:, 1], E[:, 0], E[:, 0] + n0], 1), np.stack([E[:, 1], E[:, 0] + n0, E[:, 1] + n0], 1)])
            both_ = merge([m, inner]); r = both_.copy(); r.f = f; r = r.clean(); r.normals(); parts.append(r)
    return merge(parts)


def clip(m, s, keep_positive=True):
    """Cut a mesh along the zero set of per-vertex scalar s, keeping s>0. Returns the clipped mesh."""
    s = np.asarray(s, float) * (1 if keep_positive else -1)
    s = np.where(np.abs(s) < 1e-9, 1e-9, s)
    ins = s > 0; fi = ins[m.f]; cnt = fi.sum(1)
    keep = m.f[cnt == 3]; cut = m.f[(cnt == 1) | (cnt == 2)]
    if not len(cut): return m.sub(cnt == 3)
    cache = {}; ea, eb, et = [], [], []
    nv = len(m.v)
    def ev(a, b):
        k = (a, b) if a < b else (b, a)
        if k not in cache:
            cache[k] = nv + len(ea); ea.append(k[0]); eb.append(k[1]); et.append(s[k[0]] / (s[k[0]] - s[k[1]]))
        return cache[k]
    nf = []
    for tri in cut:
        i = [bool(ins[x]) for x in tri]; c = sum(i)
        # rotate so tri[0] is the lone vertex
        lone = i.index(True) if c == 1 else i.index(False)
        a, b, d = tri[lone], tri[(lone + 1) % 3], tri[(lone + 2) % 3]
        ab, ad = ev(a, b), ev(a, d)
        if c == 1: nf.append((a, ab, ad))
        else: nf += [(ab, b, d), (ab, d, ad)]
    ea, eb, et = np.array(ea), np.array(eb), np.array(et)
    def ext(X):
        if X is None: return None
        t = et.reshape((-1,) + (1,) * (X.ndim - 1))
        return np.concatenate([X, X[ea] * (1 - t) + X[eb] * t])
    o = Mesh(ext(m.v), np.vstack([keep, np.array(nf)]), None if m.n is None else norm(ext(m.n)), **{k: ext(x) for k, x in m.a.items()})
    o.w = ext(m.w); o.meta = dict(m.meta)
    return o.clean()


def loops(m):
    """Ordered boundary loops of vertex indices."""
    E = m.f[:, [0, 1, 1, 2, 2, 0]].reshape(-1, 2)
    key = np.sort(E, 1); _, ix, cnt = np.unique(key, axis=0, return_index=True, return_counts=True)
    E = E[ix[cnt == 1]]; nxt = {}
    for a, b in E: nxt.setdefault(int(a), []).append(int(b))
    out = []
    while nxt:
        a = next(iter(nxt)); L = [a]
        while True:
            l = nxt.get(a)
            if not l: break
            b = l.pop()
            if not l: del nxt[a]
            if b == L[0]: break
            L.append(b); a = b
        if len(L) > 2: out.append(np.array(L))
    return out


def subdivide(m, it=1):
    """Midpoint subdivision (for adding resolution before displacement)."""
    for _ in range(it):
        E = np.sort(m.f[:, [0, 1, 1, 2, 2, 0]].reshape(-1, 2), 1); u, inv = np.unique(E, axis=0, return_inverse=True)
        mid = inv.reshape(-1, 3) + len(m.v); a, b, c = m.f.T; ab, bc, ca = mid.T
        f = np.concatenate([np.stack(x, 1) for x in ((a, ab, ca), (ab, b, bc), (ca, bc, c), (ab, bc, ca))])
        ext = lambda X: None if X is None else np.concatenate([X, (X[u[:, 0]] + X[u[:, 1]]) / 2])
        o = Mesh(ext(m.v), f, None if m.n is None else norm(ext(m.n)), **{k: ext(x) for k, x in m.a.items()}); o.w = ext(m.w); o.meta = m.meta; m = o
    return m


# ------------------------------------------------------------------ preview
def look_at(eye, at, fov=30, aspect=1.0, near=0.01, far=50):
    eye, at = A(eye), A(at); f = norm(at - eye); r = norm(np.cross(f, [0, 1, 0])); u = np.cross(r, f)
    V = np.eye(4); V[0, :3] = r; V[1, :3] = u; V[2, :3] = -f; V[:3, 3] = -V[:3, :3] @ eye
    t = 1 / math.tan(math.radians(fov) / 2); P = np.zeros((4, 4)); P[0, 0] = t / aspect; P[1, 1] = t; P[2, 2] = (far + near) / (near - far); P[2, 3] = 2 * far * near / (near - far); P[3, 2] = -1
    return P @ V


def render(ms, eye, at, fov=30, W=512, H=512, ss=2):
    from PIL import Image
    m = merge(ms) if isinstance(ms, (list, tuple)) else ms
    if m.n is None: m.normals()
    C = m.a.get('col', np.full((len(m.v), 3), 0.6))
    if 'ao' in m.a: C = C * (0.35 + 0.65 * m.a['ao'][:, None])
    w, h = W * ss, H * ss
    img = np.zeros((h, w, 3), np.float32); img[:] = np.linspace(0.32, 0.18, h)[:, None, None]
    zb = np.full((h, w), 9, np.float32)
    M = look_at(eye, at, fov, W / H)
    f = norm(A(at) - A(eye)); r = norm(np.cross(f, [0, 1, 0]))
    L = norm(-f + r * -0.8 + A(0, 0.9, 0)); L2 = norm(-f * 0.3 + r + A(0, 0.2, 0))
    K.preview(ptr(f32(m.v)), ptr(f32(m.n)), ptr(f32(C)), len(m.v), ptr(i32(m.f)), len(m.f), ptr(f32(M.T)), ptr(f32([eye, L, L2])), w, h, ptr(img), ptr(zb))
    return Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8)).resize((W, H), Image.LANCZOS)


def views(ms, path, at=None, dist=None, yaws=(0, 35, 90, 180), size=420, fov=25, pitch=0.05, ref=None):
    from PIL import Image
    m = merge(ms) if isinstance(ms, (list, tuple)) else ms
    lo, hi = m.v.min(0), m.v.max(0)
    at = (lo + hi) / 2 if at is None else A(at)
    if dist is None: dist = max(hi[1] - lo[1], (hi[0] - lo[0]) * 0.8, hi[2] - lo[2]) * 0.62 / math.tan(math.radians(fov) / 2)
    ims = []
    for y in yaws:
        a = math.radians(y); e = at + dist * norm(A(math.sin(a), pitch, math.cos(a)))
        ims.append(render(m, e, at, fov, size, size))
    if ref:
        for r in ([ref] if isinstance(ref, str) else ref):
            im = Image.open(r).convert('RGB'); ims.append(im.resize((int(im.width * size / im.height), size)))
    out = Image.new('RGB', (sum(i.width for i in ims), size)); x = 0
    for i in ims: out.paste(i, (x, 0)); x += i.width
    out.save(path, quality=90); return path


def wire(m, eye, at, fov=30, W=700, H=700, path='/tmp/s3p/wire.jpg'):
    from PIL import ImageDraw
    im = render(m, eye, at, fov, W, H); d = ImageDraw.Draw(im)
    M = look_at(eye, at, fov, W / H); P = np.hstack([m.v, np.ones((len(m.v), 1))]) @ M.T
    S = np.stack([(P[:, 0] / P[:, 3] * 0.5 + 0.5) * W, (0.5 - P[:, 1] / P[:, 3] * 0.5) * H], 1)
    fn = m.fnormals(); vis = (fn * (A(eye) - m.centers())).sum(1) > 0
    for t in m.f[vis]: d.line([tuple(S[t[0]]), tuple(S[t[1]]), tuple(S[t[2]]), tuple(S[t[0]])], fill=(20, 20, 20), width=1)
    im.save(path); return im


def adjacency(m, extra_diag=False):
    from scipy.sparse import coo_matrix
    e = m.f[:, [0, 1, 1, 2, 2, 0]].reshape(-1, 2); n = len(m.v)
    G = coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(n, n)).tocsr(); G = ((G + G.T) > 0).astype(float)
    return G


def harmonic(m, fixed, val, X=None):
    """Solve Laplace equation on the mesh: values at `fixed` vertices are pinned to val."""
    from scipy.sparse import diags
    from scipy.sparse.linalg import spsolve
    G = adjacency(m); L = diags(np.asarray(G.sum(1)).ravel()) - G
    fixed = np.asarray(fixed, bool); val = np.asarray(val, float)
    free = ~fixed; out = val.copy()
    if free.any():
        Lf = L[free][:, free] + diags(np.full(free.sum(), 1e-8)); b = -L[free][:, fixed] @ val[fixed]
        out[free] = spsolve(Lf.tocsc(), b)
    return out


def rot_about(P, c, ax, ang):
    """Rotate points about axis through c by per-point angle."""
    ax = norm(ax); q = P - c; ang = np.broadcast_to(ang, (len(P),))[:, None]
    co, si = np.cos(ang), np.sin(ang)
    return c + q * co + np.cross(ax, q) * si + np.outer(q @ ax, ax) * (1 - co)




def edge_dist(m, seeds=None, maxd=1.0):
    """Geodesic-ish distance from boundary vertices (or given seed indices)."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import dijkstra
    e = m.f[:, [0, 1, 1, 2, 2, 0]].reshape(-1, 2); n = len(m.v)
    w = np.linalg.norm(m.v[e[:, 0]] - m.v[e[:, 1]], axis=1) + 1e-9
    G = coo_matrix((w, (e[:, 0], e[:, 1])), shape=(n, n)).tocsr()
    if seeds is None: seeds = np.unique(m.boundary())
    if not len(seeds): return np.full(n, maxd)
    d = dijkstra(G, directed=False, indices=seeds, min_only=True, limit=maxd)
    return np.minimum(d, maxd)


def frames_from(P, N):
    T = norm(np.gradient(P, axis=0)); B = norm(np.cross(N, T)); return T, B, np.cross(T, B)


def orient_out(m, center=None):
    """Flip winding if most faces point toward the centroid (or `center`)."""
    c = m.v.mean(0) if center is None else np.asarray(center)
    if ((m.centers() - c) * m.fnormals()).sum() < 0: m.flip()
    return m


def push_out(clay, P, gap=0.005, it=6):
    """Move points that are inside (or nearer than gap) out of the clay."""
    P = np.array(P, float).reshape(-1, 3); gap = np.broadcast_to(gap, (len(P),))
    for _ in range(it):
        d = clay.d(P) - gap; ins = d < 0
        if not ins.any(): break
        P[ins] -= clay.n(P[ins], 0.002) * d[ins][:, None]
    return P


def silhouette(rows, e=2.0):
    """rows of (y, halfwidth, zfront, zback[, e]) -> loft sections."""
    out = []
    for r in rows:
        y, w, zf, zb = r[:4]; cz = (zf + zb) / 2; out.append((y, w, zf - cz, cz - zb, cz, 0, r[4] if len(r) > 4 else e))
    return out


class Soup:
    """Incremental quad/tri mesh builder."""
    def __init__(self): self.v = []; self.f = []; self.at = {}
    def add(self, P, **at):
        P = np.asarray(P, float).reshape(-1, 3); i0 = len(self.v); self.v += P.tolist()
        for k, x in at.items():
            x = np.asarray(x, float); x = np.broadcast_to(x, (len(P),) + x.shape[1:]) if x.ndim and len(x) == len(P) else np.broadcast_to(x, (len(P),) + x.shape)
            self.at.setdefault(k, []).append((i0, x))
        return np.arange(i0, i0 + len(P))
    def P(self, i=None):
        V = np.array(self.v); return V if i is None else V[i]
    def strip(self, A_, B_, closed=True, flip=False):
        """Quads between rows A_ and B_; front side = cross(A_[i+1]-A_[i], B_[i]-A_[i])."""
        n = len(A_); m = n if closed else n - 1
        for i in range(m):
            j = (i + 1) % n; q = [(A_[i], A_[j], B_[j]), (A_[i], B_[j], B_[i])]
            self.f += [t[::-1] for t in q] if flip else q
    def fan(self, A_, c, flip=False):
        for i in range(len(A_)):
            t = (A_[i], A_[(i + 1) % len(A_)], c); self.f.append(t[::-1] if flip else t)
    def mesh(self):
        m = Mesh(np.array(self.v), np.array(self.f))
        for k, l in self.at.items():
            X = np.zeros((len(self.v),) + l[0][1].shape[1:])
            for i, x in l: X[i:i + len(x)] = x
            m.a[k] = X
        return m.normals()


class Strokes:
    """Collects tapered strokes and rasterises them into an (H, W, 4) image of coverage, id, depth and along."""
    def __init__(self): self.seg = []

    def add(self, P, w, a=1.0, id=0.5, depth=0.5):
        P = np.asarray(P, float); n = len(P); f = lambda v: np.broadcast_to(np.asarray(v, float), (n,))
        w, a = f(w), f(a); t = np.linspace(0, 1, n)
        S = np.zeros((n - 1, 12)); S[:, 0:2] = P[:-1]; S[:, 2] = w[:-1]; S[:, 3:5] = P[1:]; S[:, 5] = w[1:]; S[:, 6] = a[:-1]; S[:, 7] = a[1:]
        S[:, 8] = id; S[:, 9] = depth; S[:, 10] = t[:-1]; S[:, 11] = t[1:]; self.seg.append(S); return self

    def draw(self, W, H, wrap=False):
        out = np.zeros((H, W, 4), np.float32)
        if self.seg:
            S = f32(np.vstack(self.seg)); K.strokes(ptr(S), len(S), int(W), int(H), int(wrap), ptr(out))
        return out.astype(float)
