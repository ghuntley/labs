"""Distance-field sculpting. Game space: Y up, +Z forward, +X is the character's left."""
import ctypes, os, sys, math, subprocess, hashlib
sys.dont_write_bytecode = True
_pk = os.environ.get('CAST_PY', os.path.join(os.environ.get('CAST_WORK', '/tmp/cast'), 'bpy'))
if _pk not in sys.path: sys.path.append(_pk)
import numpy as np
from contextlib import contextmanager

HERE = os.path.dirname(os.path.abspath(__file__))
WORK = os.environ.get('CAST_WORK', '/tmp/cast')
os.makedirs(WORK, exist_ok=True)
_lib = None


def lib():
    global _lib
    if _lib is None:
        src = os.path.join(HERE, 'sdf.cpp')
        tag = hashlib.md5(open(src, 'rb').read()).hexdigest()[:10]
        so = os.path.join(WORK, f'libsdf-{tag}.so')
        if not os.path.exists(so):
            tmp = so + f'.{os.getpid()}'
            subprocess.run(['g++', '-O3', '-fopenmp', '-shared', '-fPIC', src, '-o', tmp], check=True)
            os.replace(tmp, so)
        _lib = ctypes.CDLL(so)
    return _lib


F = ctypes.c_float
def fp(a): return np.ascontiguousarray(a, np.float32)
def ip(a): return np.ascontiguousarray(a, np.int32)
def ptr(a): return a.ctypes.data_as(ctypes.c_void_p)
def A(v): return np.array(v, float)
def unit(v):
    v = np.asarray(v, float); return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)
def sstep(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def mix(a, b, t): return a + (b - a) * t


def hexc(c):
    if isinstance(c, str):
        c = c.lstrip('#'); c = ''.join(ch * 2 for ch in c) if len(c) == 3 else c; return np.array([int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)])
    return np.array(c, float)


def rot(rx=0, ry=0, rz=0):
    """Local to world, degrees, X then Y then Z."""
    x, y, z = map(math.radians, (rx, ry, rz))
    cx, sx, cy, sy, cz, sz = math.cos(x), math.sin(x), math.cos(y), math.sin(y), math.cos(z), math.sin(z)
    Rx = np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])
    Ry = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    Rz = np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
    return Rz @ Ry @ Rx


def axis_rot(ax, ang):
    x, y, z = unit(ax); c, s = math.cos(ang), math.sin(ang); C = 1 - c
    return np.array([[c + x * x * C, x * y * C - z * s, x * z * C + y * s], [y * x * C + z * s, c + y * y * C, y * z * C - x * s], [z * x * C - y * s, z * y * C + x * s, c + z * z * C]])


def frame(axis, hint=(0, 0, 1)):
    """Columns: local X, Y (along axis), Z (toward hint)."""
    y = unit(axis); h = unit(hint)
    if abs(y @ h) > 0.98: h = A([1, 0, 0]) if abs(y[0]) < 0.9 else A([0, 1, 0])
    x = unit(np.cross(y, h)); z = np.cross(x, y)
    return np.stack([x, y, z], 1)


def look(fwd, up=(0, 1, 0)):
    """Columns: local X, Y, Z with Z along fwd."""
    z = unit(fwd); u = unit(up)
    if abs(z @ u) > 0.98: u = A([0, 0, 1]) if abs(z[2]) < 0.9 else A([1, 0, 0])
    x = unit(np.cross(u, z)); y = np.cross(z, x)
    return np.stack([x, y, z], 1)


def spline(P, n=None, per=6, closed=False):
    """Catmull-Rom through rows of P (any width)."""
    P = np.asarray(P, float)
    if P.ndim == 1: return spline(P[:, None], n, per, closed)[:, 0]
    m = len(P)
    if m < 2: return P.copy()
    E = np.concatenate([P[-1:], P, P[:2]]) if closed else np.concatenate([2 * P[:1] - P[1:2], P, 2 * P[-1:] - P[-2:-1]])
    segs = m if closed else m - 1
    total = n if n else segs * per + (0 if closed else 1)
    u = np.linspace(0, segs, total, endpoint=not closed)
    i = np.minimum(u.astype(int), segs - 1); t = (u - i)[:, None]
    p0, p1, p2, p3 = E[i], E[i + 1], E[i + 2], E[i + 3]
    return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3)


def resample(P, n, closed=False):
    P = np.asarray(P, float)
    Q = np.concatenate([P, P[:1]]) if closed else P
    d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(Q[:, :3], axis=0), axis=1))])
    u = np.linspace(0, d[-1], n, endpoint=not closed)
    return np.stack([np.interp(u, d, Q[:, k]) for k in range(Q.shape[1])], 1)


def noise(p, oct=3):
    p = fp(p).reshape(-1, 3); o = np.zeros(len(p), np.float32); lib().noise(ptr(p), len(p), oct, ptr(o)); return o.astype(float)


def cells(p):
    p = fp(p).reshape(-1, 3); o = np.zeros((len(p), 3), np.float32); lib().cells(ptr(p), len(p), ptr(o)); return o.astype(float)


T = dict(ell=0, cone=1, box=2, cyl=3, torus=4, poly=5, plane=6, loft=7, begin=8, end=9, grid=10, push=11)
O = dict(add=0, sub=1, int=2, tag=3)
REC = 40
MIRROR = np.diag([-1., 1, 1])


def mesh_grid(m, h, pad=None):
    import geo
    v, f = np.asarray(m.v, float), np.asarray(m.f)
    L = geo.loops(f)
    if L:
        extra_v, extra_f = [], []
        for l in L:
            if len(l) < 3: continue
            c = len(v) + len(extra_v); extra_v.append(v[l].mean(0))
            extra_f.append(np.stack([np.roll(l, -1), l, np.full(len(l), c)], 1))
        if extra_v: v = np.concatenate([v, extra_v]); f = np.concatenate([f, *extra_f])
    pad = h * 6 if pad is None else pad
    lo = v.min(0) - pad; n = np.ceil((v.max(0) + pad - lo) / h).astype(int) + 1
    G = np.zeros(n, np.float32); P = fp(v); I = ip(f)
    lib().meshgrid(ptr(P), ptr(P), ptr(I), len(I), F(lo[0]), F(lo[1]), F(lo[2]), F(h), *map(int, n), ptr(G))
    return lo, G


class Sculpt:
    """An ordered list of blended primitives. `U` is roughly the size of the object."""

    def __init__(self, U=1.0, k=None, tags=None):
        self.U = U; self.prims = []; self.data = []
        self.tags = tags if tags is not None else []
        self.k = U * 0.03 if k is None else k; self.tag = -1
        self.xf = [(np.eye(3), np.zeros(3), 1.0)]
        self._id = None; self._n = -1

    # ------------------------------------------------------------ state
    def tagid(self, t):
        if t is None: return self.tag
        if isinstance(t, (int, np.integer)): return int(t)
        if t not in self.tags: self.tags.append(t)
        return self.tags.index(t)

    def use(self, tag=None, k=None):
        if tag is not None: self.tag = self.tagid(tag)
        if k is not None: self.k = k
        return self

    @contextmanager
    def at(self, pos=(0, 0, 0), R=None, s=1.0):
        R0, t0, s0 = self.xf[-1]; R = self._R(R)
        self.xf.append((R0 @ R, t0 + R0 @ (A(pos) * s0), s0 * s))
        try: yield self
        finally: self.xf.pop()

    @contextmanager
    def mirrored(self):
        R0, t0, s0 = self.xf[-1]
        self.xf.append((R0 @ MIRROR, t0, s0))
        try: yield self
        finally: self.xf.pop()

    def sym(self, fn):
        """Run fn(side) for the left (+1) and, mirrored, the right (-1)."""
        fn(1)
        with self.mirrored(): fn(-1)
        return self

    def W(self, p):
        R0, t0, s0 = self.xf[-1]; return t0 + (np.asarray(p, float) * s0) @ R0.T

    @property
    def s(self): return self.xf[-1][2]

    def _R(self, r): return np.eye(3) if r is None else (rot(*r) if isinstance(r, (tuple, list)) else np.asarray(r, float))

    def _push(self, typ, c, R, a, ext=None, op='add', k=None, tag=None, lohi=None):
        R0, t0, s0 = self.xf[-1]
        c = t0 + R0 @ (A(c) * s0); Rw = R0 @ R
        a = list(a) + [0] * (12 - len(a))
        if lohi is None:
            e = np.abs(Rw) @ A(ext); lo, hi = c - e, c + e
        else: lo, hi = lohi
        kk = (self.k if k is None else k) * s0
        rec = [T[typ], O[op], self.tagid(tag), 0, kk, 0, *c, *Rw.T.flatten(), *a, *lo, *hi, 0, 0, 0, 0]
        self.prims.append(rec); return self

    # ------------------------------------------------------------ primitives
    def ell(self, c, r, R=None, back=None, low=None, e=2.0, taper=0.0, tz=0.5, **kw):
        """Ellipsoid. back/low: separate radii behind and below; e>2 squares it; taper widens (+) or narrows the top."""
        r = A([r] * 3 if np.isscalar(r) else r) * self.s
        b = r[2] if back is None else back * self.s; l = r[1] if low is None else low * self.s
        g = 1 + abs(taper)
        return self._push('ell', c, self._R(R), [*r, b, e, taper, l, tz], [r[0] * g, max(r[1], l), max(r[2], b) * g], **kw)

    def cone(self, a, b, r1, r2=None, sq=(1, 1), hint=(0, 0, 1), bulge=0, pos=1.0, **kw):
        a, b = A(a), A(b); r2 = r1 if r2 is None else r2; s = self.s
        d = b - a; L = max(np.linalg.norm(d), 1e-6)
        if np.isscalar(sq): sq = (1, sq)
        rm = (max(r1, r2) + max(bulge, 0)) * max(1, *sq) * s
        wa, wb = self.W(a), self.W(b)
        return self._push('cone', a, frame(d if np.linalg.norm(d) > 1e-9 else (0, 1, 0), hint), [L * s, r1 * s, r2 * s, sq[0], sq[1], bulge * s, pos],
                          lohi=(np.minimum(wa, wb) - rm, np.maximum(wa, wb) + rm), **kw)

    def tube(self, pts, radii, per=4, inner=0.0, **kw):
        """Smooth chain of cones through pts."""
        P = A(pts); r = np.broadcast_to(A(radii), len(P))
        Q = spline(np.concatenate([P, r[:, None]], 1), per=per)
        k = kw.pop('k', None)
        with self.group(op=kw.pop('op', 'add'), k=k):
            for i in range(len(Q) - 1): self.cone(Q[i, :3], Q[i + 1, :3], max(Q[i, 3], 1e-5), max(Q[i + 1, 3], 1e-5), k=inner, **kw)
        return self

    def loft(self, secs, side=(1, 0, 0), per=4, cap=(1.0, 1.0), e=2.0, front=None, **kw):
        """Sweep elliptical sections along a path. secs rows: (x,y,z, rx, rz[, rzb[, e]]).
        rx lies along `side`; rz points toward `front` (default +Z, or +Y for paths running along Z)."""
        rows = []
        for q in secs:
            q = list(q)
            if len(q) == 4: q.append(q[3])
            if len(q) == 5: q.append(q[4])
            if len(q) == 6: q.append(e)
            rows.append(q)
        Q = spline(rows, per=per) if per > 1 and len(rows) > 2 else A(rows)
        C = self.W(Q[:, :3]); R0 = self.xf[-1][0]; s = self.s
        Tg = unit(np.gradient(C, axis=0))
        sd = R0 @ A(side)
        off = len(self.data); rm = 0
        T0 = Tg[len(Tg) // 2]; X0 = unit(sd - T0 * (sd @ T0)); Z0 = np.cross(X0, T0)
        fr = R0 @ A(front if front is not None else ((0, 0, 1) if abs(Z0 @ (R0 @ A([0, 0, 1]))) > 0.5 else (0, 1, 0)))
        sg = 1 if Z0 @ fr >= 0 else -1
        for i, q in enumerate(Q):
            X = unit(sd - Tg[i] * (sd @ Tg[i])); Z = np.cross(X, Tg[i]) * sg
            rr = np.maximum(q[3:6], 1e-5) * s; rm = max(rm, rr.max())
            self.data += [*C[i], *X, *Z, *rr, q[6]]
        if np.isscalar(cap): cap = (cap, cap)
        pad = rm * max(1, *cap)
        return self._push('loft', (0, 0, 0), np.eye(3), [off, len(Q), cap[0], cap[1]], lohi=(C.min(0) - pad, C.max(0) + pad), **kw)

    def box(self, c, half, r=0.0, R=None, **kw):
        h = A(half) * self.s
        return self._push('box', c, self._R(R), [*h, min(r * self.s, h.min())], h, **kw)

    def cyl(self, a, b, r, r2=None, rnd=0.0, **kw):
        a, b = A(a), A(b); r2 = r if r2 is None else r2; s = self.s; d = b - a; L = np.linalg.norm(d)
        return self._push('cyl', (a + b) / 2, frame(d), [r * s, L / 2 * s, rnd * s, r2 * s], [max(r, r2) * s, L / 2 * s, max(r, r2) * s], **kw)

    def torus(self, c, R1, r2, R=None, flat=1.0, oval=1.0, **kw):
        s = self.s
        return self._push('torus', c, self._R(R), [R1 * s, r2 * s, flat, oval], [(R1 + r2) * s, r2 * s / min(flat, 1), (R1 + r2) * s / min(oval, 1)], **kw)

    def poly(self, c, pts, th, bevel=0.0, pillow=0.0, bend=0.0, R=None, **kw):
        s = self.s; pts = A(pts) * s; off = len(self.data); self.data += list(pts.flatten())
        e = np.abs(pts).max(0)
        return self._push('poly', c, self._R(R), [off, len(pts), th * s, bevel * s, pillow * s, bend / s], [e[0] + bevel * s, e[1] + bevel * s, th * s + bevel * s + abs(bend / s) * e[0] ** 2], **kw)

    def grid(self, lo, h, G, **kw):
        """Sampled distance field G[nx, ny, nz] with its first sample at lo."""
        G = np.asarray(G, np.float32); off = len(self.data); self.data += G.ravel().tolist()
        ext = (np.array(G.shape) - 1) * h
        return self._push('grid', lo, np.eye(3), [off, h * self.s, *G.shape], lohi=(self.W(lo), self.W(A(lo) + ext)), **kw)

    def push(self, c, r, amt, R=None, soft=False):
        """Brush the existing surface outward (amt > 0) or inward inside an ellipsoid."""
        r = A([r] * 3 if np.isscalar(r) else r) * self.s
        return self._push('push', c, self._R(R), [*r, amt * self.s, 1.0 if soft else 0.0], r, op='sub', k=0)

    def from_mesh(self, m, h, pad=None, blur=0.0, **kw):
        """Add the volume enclosed by a mesh (open borders are capped)."""
        lo, G = mesh_grid(m, h, pad)
        if blur:
            from scipy import ndimage
            G = ndimage.gaussian_filter(G, blur / h)
        return self.grid(lo, h, G, **kw)

    def cut(self, c, n, **kw):
        """Keep the side opposite n."""
        kw.setdefault('op', 'int')
        return self._push('plane', c, frame(n), [], [self.U * 20] * 3, **kw)

    @contextmanager
    def group(self, op='add', k=None, shell=0, inset=0, grow=0, amp=0, freq=10, kind=0, stretch=(1, 1, 1)):
        i0 = len(self.prims); s = self.s
        self.prims.append([T['begin'], O[op]] + [0] * (REC - 2))
        yield self
        if len(self.prims) == i0 + 1: self.prims.pop(); return
        lo, hi, kmax = self._bounds(i0 + 1, len(self.prims))
        pad = (abs(grow) + shell + abs(inset) + amp * 2) * s + kmax + self.U * 0.005
        lo, hi = lo - pad, hi + pad
        kk = (self.k if k is None else k) * s
        self.prims[i0][3] = len(self.prims); self.prims[i0][30:36] = [*lo, *hi]
        a = [shell * s, inset * s, grow * s, amp * s, freq / s, kind, *stretch, 0, 0, 0]
        self.prims.append([T['end'], O[op], -1, 0, kk, 0] + [0] * 12 + a + [*lo, *hi, 0, 0, 0, 0])

    def _bounds(self, i0, i1):
        lo, hi, kmax = np.full(3, 1e9), np.full(3, -1e9), 0.0
        i = i0
        while i < i1:
            p = self.prims[i]
            if p[0] != T['plane']:
                if p[1] == 0:
                    lo = np.minimum(lo, p[30:33]); hi = np.maximum(hi, p[33:36]); kmax = max(kmax, p[4] if p[0] != 8 else self.prims[int(p[3])][4])
                elif p[1] == 2:
                    lo = np.maximum(lo, p[30:33]); hi = np.minimum(hi, p[33:36])
            i = int(p[3]) + 1 if p[0] == T['begin'] else i + 1
        return lo, hi, kmax

    def include(self, other, only=None, tag=None):
        """Copy another sculpt (or only its solid primitives carrying the given tags)."""
        off = len(self.prims); doff = len(self.data); self.data += other.data
        remap = {i: self.tagid(t) for i, t in enumerate(other.tags)}
        keep = None if only is None else {other.tags.index(t) for t in only if t in other.tags}
        for p in other.prims:
            if keep is not None and (p[0] >= 8 or p[1] != 0 or p[2] not in keep): continue
            p = list(p)
            if p[0] in (T['poly'], T['loft'], T['grid']): p[18] += doff
            if p[0] == T['begin']: p[3] += off
            p[2] = self.tagid(tag) if tag is not None else remap.get(int(p[2]), -1)
            self.prims.append(p)
        return self

    @contextmanager
    def layer(self, src, grow, only=None, thick=0, k=None, op='add', tag=None, **nz):
        """A shell over another sculpt; carve its outline inside the block."""
        with self.group(op, k=k):
            with self.group(grow=0 if thick else grow, shell=thick, inset=(thick - grow) if thick else 0, **nz):
                self.include(src, only, tag)
            yield self

    # ------------------------------------------------------------ evaluation
    @property
    def id(self):
        if self._id is None or self._n != len(self.prims):
            if self._id is not None: lib().scene_free(self._id)
            pr = fp(self.prims).reshape(-1, REC); da = fp(self.data or [0])
            self._id = lib().scene_new(ptr(pr), len(pr), ptr(da), len(da), F(self.U)); self._n = len(self.prims)
        return self._id

    def __del__(self):
        try:
            if self._id is not None and _lib is not None: _lib.scene_free(self._id)
        except Exception: pass

    def bounds(self, pad=None):
        lo, hi, km = self._bounds(0, len(self.prims)); pad = (self.U * 0.02 + km * 0.5) if pad is None else pad
        return lo - pad, hi + pad

    def d(self, p, lim=None):
        p = fp(p); sh = p.shape[:-1]; p = p.reshape(-1, 3); o = np.zeros(len(p), np.float32)
        lib().eval(self.id, ptr(p), len(p), F(lim or self.U), ptr(o)); return o.reshape(sh).astype(float)

    def n(self, p, e=None):
        p = fp(p); sh = p.shape; p = p.reshape(-1, 3); o = np.zeros_like(p)
        lib().normals(self.id, ptr(p), len(p), F(e or self.U * 0.002), ptr(o)); return o.reshape(sh).astype(float)

    def proj(self, p, off=0.0, it=8, step=None):
        p = fp(p).copy(); sh = p.shape; q = p.reshape(-1, 3)
        lib().project(self.id, ptr(q), len(q), F(off), F(self.U * 0.002), it, F(step or self.U * 0.05)); return q.reshape(sh).astype(float)

    def ray(self, o, d, far=None, mode=0):
        """Distance to the surface along each ray, -1 on a miss. mode 0 inward, 1 outward from inside, 2 outermost."""
        o, d = np.broadcast_arrays(np.asarray(o, float), unit(d)); sh = o.shape[:-1]
        o = fp(o).reshape(-1, 3); d = fp(d).reshape(-1, 3); r = np.zeros(len(o), np.float32)
        far = far or self.U * 2
        lib().rays(self.id, ptr(o), ptr(d), len(o), F(far), F(self.U * 0.002), mode, ptr(r)); return r.reshape(sh).astype(float)

    def hit(self, o, d, far=None, mode=0):
        o = np.asarray(o, float); d = unit(d); t = self.ray(o, d, far, mode)
        return o + d * np.asarray(np.maximum(t, 0))[..., None]

    def front(self, x, y, z0=None):
        """Surface point seen from the front at (x, y)."""
        z0 = self.U * 1.5 if z0 is None else z0
        x, y = np.broadcast_arrays(np.asarray(x, float), np.asarray(y, float))
        return self.hit(np.stack([x, y, np.full_like(x, z0)], -1), (0, 0, -1), far=z0 * 2 + self.U)

    def weights(self, p, soft=None):
        p = fp(p).reshape(-1, 3); nt = len(self.tags); o = np.zeros((len(p), nt), np.float32)
        if nt: lib().tags(self.id, ptr(p), len(p), nt, F(soft or self.U * 0.02), ptr(o))
        return o.astype(float)

    def mask(self, p, *names, soft=None):
        w = self.weights(p, soft); return sum((w[:, self.tags.index(n)] for n in names if n in self.tags), np.zeros(len(w)))

    def ao(self, p, n, R=None):
        p = fp(p).reshape(-1, 3); n = fp(n).reshape(-1, 3); o = np.zeros(len(p), np.float32)
        lib().ao(self.id, ptr(p), ptr(n), len(p), F(R or self.U * 0.15), F(self.U * 0.002), ptr(o)); return o.astype(float)

    def curv(self, p, n, r=None):
        p = fp(p).reshape(-1, 3); n = fp(n).reshape(-1, 3); o = np.zeros(len(p), np.float32)
        lib().curv(self.id, ptr(p), ptr(n), len(p), F(r or self.U * 0.01), ptr(o)); return o.astype(float)

    def thick(self, p, n, far=None):
        p = fp(p).reshape(-1, 3); n = fp(n).reshape(-1, 3); o = np.zeros(len(p), np.float32)
        lib().thickness(self.id, ptr(p), ptr(n), len(p), F(far or self.U * 0.2), ptr(o)); return o.astype(float)

    def raw(self, h, bounds=None):
        lo, hi = bounds if bounds is not None else self.bounds()
        lo = A(lo) - 2 * h; hi = A(hi) + 2 * h
        n = np.ceil((hi - lo) / h).astype(int) + 1
        assert n.prod() < 160e6, f'grid too large {n}'
        c = np.zeros(2, np.int32)
        lib().mesh(self.id, F(lo[0]), F(lo[1]), F(lo[2]), F(h), *map(int, n), ptr(c))
        v = np.zeros((c[0], 3), np.float32); f = np.zeros((c[1], 3), np.int32)
        lib().mesh_get(ptr(v), ptr(f))
        return v.astype(float), f.astype(np.int64)

    def mesh(self, h, tris=None, bounds=None, **kw):
        import geo
        v, f = self.raw(h, bounds)
        m = geo.Mesh(v, f).clean()
        if len(m.f):
            c = m.v[m.f[::max(1, len(m.f) // 400)]].mean(1); fn = m.fnormals()[::max(1, len(m.f) // 400)]
            if (np.einsum('ij,ij->i', fn, self.n(c)) > 0).mean() < 0.5: m.f = m.f[:, ::-1].copy()
        if tris and len(m.f) > tris: m = m.decimate(tris, **kw)
        return m

    def preview(self, eye, at, fov=0.35, size=(512, 512), cols=None):
        img = np.zeros((size[1], size[0], 3), np.float32)
        cc = fp([hexc(cols.get(t, '#a09890')) ** 2.2 for t in self.tags]) if cols else fp([0, 0, 0])
        lib().preview(self.id, ptr(img), size[0], size[1], ptr(fp([*eye, *at, fov])), ptr(cc), len(self.tags) if cols else 0)
        return img

    def sheet(self, path, at, dist, views=((0, 5), (40, 8), (90, 5), (180, 8)), fov=0.35, size=400, cols=None):
        import geo
        ims = []
        for yaw, pitch in views:
            y, p = math.radians(yaw), math.radians(pitch)
            eye = A(at) + dist * A([math.sin(y) * math.cos(p), math.sin(p), math.cos(y) * math.cos(p)])
            ims.append(self.preview(eye, at, fov, (size, size), cols))
        geo.save(path, np.concatenate(ims, 1))
