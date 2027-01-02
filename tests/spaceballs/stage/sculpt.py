# Sculpting with signed distance fields: caverns, boulders, worn masonry and other organic forms.
# Fields are meshed by surface nets and reduced with meshoptimizer. Draw the result with a 'tri' material.
import os, math, pickle, hashlib, inspect
import numpy as np
import numba as nb
from common import WORK
import geo, baker
from geo import Mesh, norm, A, vnormals, boxuv

# ------------------------------------------------------------------ fast noise
@nb.njit(cache=True, inline='always')
def _h(i, j, k, s):
    h = (i * 374761393 + j * 668265263 + k * 1442695041 + s * 1013904223) & 0xffffffff
    h = ((h ^ (h >> 13)) * 1274126177) & 0xffffffff
    return ((h ^ (h >> 16)) & 0xffff) / 65535.0

@nb.njit(cache=True, inline='always')
def _vn(x, y, z, s):
    fx, fy, fz = math.floor(x), math.floor(y), math.floor(z); i, j, k = int(fx), int(fy), int(fz)
    u, v, w = x - fx, y - fy, z - fz; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w)
    a = _h(i, j, k, s); b = _h(i + 1, j, k, s); c = _h(i, j + 1, k, s); d = _h(i + 1, j + 1, k, s)
    e = _h(i, j, k + 1, s); f = _h(i + 1, j, k + 1, s); g = _h(i, j + 1, k + 1, s); h = _h(i + 1, j + 1, k + 1, s)
    lo = (a + (b - a) * u) + ((c + (d - c) * u) - (a + (b - a) * u)) * v
    hi = (e + (f - e) * u) + ((g + (h - g) * u) - (e + (f - e) * u)) * v
    return lo + (hi - lo) * w

@nb.njit(cache=True, parallel=True)
def _fbm(P, oct, s, ridge):
    o = np.empty(len(P))
    for n in nb.prange(len(P)):
        x, y, z = P[n, 0], P[n, 1], P[n, 2]; acc = 0.0; a = 1.0; tot = 0.0
        for k in range(oct):
            v = _vn(x, y, z, s + k) * 2 - 1
            if ridge: v = 1 - 2 * abs(v)
            acc += a * v; tot += a; a *= 0.5
            x, y, z = (0.8 * x - 0.6 * z) * 2.03 + 17.1, (0.8 * y + 0.6 * x) * 2.03 + 5.3, (0.6 * x + 0.8 * z) * 2.03 + 9.7
        o[n] = acc / tot
    return o

@nb.njit(cache=True, parallel=True)
def _cells(P, s):
    o = np.empty((len(P), 3))
    for n in nb.prange(len(P)):
        x, y, z = P[n, 0], P[n, 1], P[n, 2]; i, j, k = int(math.floor(x)), int(math.floor(y)), int(math.floor(z))
        d1 = 9.0; d2 = 9.0; idv = 0.0
        for a in range(-1, 2):
            for b in range(-1, 2):
                for c in range(-1, 2):
                    I, J, K = i + a, j + b, k + c
                    dx = I + _h(I, J, K, s) - x; dy = J + _h(I, J, K, s + 1) - y; dz = K + _h(I, J, K, s + 2) - z
                    d = dx * dx + dy * dy + dz * dz
                    if d < d1: d2 = d1; d1 = d; idv = _h(I, J, K, s + 3)
                    elif d < d2: d2 = d
        o[n, 0] = math.sqrt(d1); o[n, 1] = math.sqrt(d2); o[n, 2] = idv
    return o

def fbm(P, f=1.0, oct=4, seed=0):
    """Fractal noise, about -1..1 (mostly within 0.5)."""
    P = A(P); return _fbm(np.ascontiguousarray(P.reshape(-1, 3) * f), oct, seed, False).reshape(P.shape[:-1])
def ridge(P, f=1.0, oct=4, seed=0):
    P = A(P); return _fbm(np.ascontiguousarray(P.reshape(-1, 3) * f), oct, seed, True).reshape(P.shape[:-1])
def cells(P, f=1.0, seed=0):
    """Cellular noise: distance to nearest, second nearest and a random value per cell."""
    P = A(P); return _cells(np.ascontiguousarray(P.reshape(-1, 3) * f), seed).reshape(P.shape)

def rockn(P, f=0.4, seed=0):
    """Hewn rock: broad swells, chipped facets and strata. About -1..1."""
    P = A(P); q = P * f
    w = q + np.stack([fbm(q, 0.7, 2, seed + 11), fbm(q, 0.7, 2, seed + 12), fbm(q, 0.7, 2, seed + 13)], -1) * 0.6
    c = cells(w * np.array([1.6, 2.4, 1.6]), 1.0, seed)
    facet = (c[..., 2] - 0.5) * 0.9 - np.clip(1 - (c[..., 1] - c[..., 0]) * 5, 0, 1) * 0.35
    return fbm(w, 0.8, 4, seed) * 1.5 + facet * 0.6 + (ridge(w, 2.5, 3, seed + 5) - 0.4) * 0.5

# ------------------------------------------------------------------ fields
class F:
    """A distance function f(P[n,3]) -> d, negative inside."""
    def __init__(s, f): s.f = f
    def __call__(s, P): return s.f(P)
    def __or__(s, o): return F(lambda P: np.minimum(s.f(P), o.f(P)))
    def __sub__(s, o): return F(lambda P: np.maximum(s.f(P), -o.f(P)))
    def __and__(s, o): return F(lambda P: np.maximum(s.f(P), o.f(P)))
    def __neg__(s): return F(lambda P: -s.f(P))
    def u(s, o, k=0.1): return F(lambda P: smin(s.f(P), o.f(P), k))
    def cut(s, o, k=0.05): return F(lambda P: smax(s.f(P), -o.f(P), k))
    def grow(s, d): return F(lambda P: s.f(P) - d)
    def sym(s): return F(lambda P: s.f(np.c_[np.abs(P[:, 0]), P[:, 1:]]))
    def move(s, *t): t = A(t[0] if len(t) == 1 else t); return F(lambda P: s.f(P - t))
    def xf(s, M):
        I = np.linalg.inv(M); k = abs(np.linalg.det(M[:3, :3])) ** (1 / 3); return F(lambda P: s.f(geo.tp(I, P)) * k)
    def rough(s, amp, f=2.0, seed=0, oct=3): return F(lambda P: s.f(P) + fbm(P, f, oct, seed) * amp * 2)

def smin(a, b, k):
    if k <= 0: return np.minimum(a, b)
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)
def smax(a, b, k): return -smin(-a, -b, k)
def ln(v): return np.sqrt((v * v).sum(-1))
def sstep(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def union(*fs, k=0.0):
    def f(P):
        d = fs[0].f(P)
        for q in fs[1:]: d = smin(d, q.f(P), k)
        return d
    return F(f)
def ball(c, r): c = A(c); return F(lambda P: ln(P - c) - r)
def ell(c, r, M=None):
    c, r = A(c), A(r)
    def f(P):
        q = P - c
        if M is not None: q = q @ M[:3, :3]
        k0 = ln(q / r); k1 = ln(q / (r * r)); return k0 * (k0 - 1) / np.maximum(k1, 1e-9)
    return F(f)
def caps(a, b, r0, r1=None):
    a, b = A(a), A(b); r1 = r0 if r1 is None else r1; ba = b - a; L2 = max(ba @ ba, 1e-12)
    def f(P):
        q = P - a; t = np.clip(q @ ba / L2, 0, 1); return ln(q - t[:, None] * ba) - (r0 + (r1 - r0) * t)
    return F(f)
def chain(pts, radii, k=0.0): return union(*[caps(pts[i], pts[i + 1], radii[i], radii[i + 1]) for i in range(len(pts) - 1)], k=k)
def boxd(q, h, r=0.0):
    q = np.abs(q) - A(h) + r; return ln(np.maximum(q, 0)) + np.minimum(q.max(-1), 0) - r
def box(c, h, r=0.0, M=None):
    c = A(c)
    return F(lambda P: boxd((P - c) if M is None else (P - c) @ M[:3, :3], h, r))
def cyld(q, r, h, rr=0.0):
    d0 = np.hypot(q[..., 0], q[..., 2]) - r + rr; d1 = np.abs(q[..., 1]) - h + rr
    return np.minimum(np.maximum(d0, d1), 0) + np.hypot(np.maximum(d0, 0), np.maximum(d1, 0)) - rr
def cyl(c, r, h, rr=0.0, M=None):
    c = A(c); return F(lambda P: cyld((P - c) if M is None else (P - c) @ M[:3, :3], r, h, rr))
def tor(c, R, r, M=None):
    c = A(c)
    def f(P):
        q = P - c
        if M is not None: q = q @ M[:3, :3]
        return np.hypot(np.hypot(q[:, 0], q[:, 2]) - R, q[:, 1]) - r
    return F(f)

def grad(f, P, e):
    g = np.zeros_like(P)
    for i in range(3):
        o = np.zeros(3); o[i] = e; g[:, i] = f(P + o) - f(P - o)
    return g / (2 * e)

def ev(f, P, n=300000): return np.concatenate([np.asarray(f(P[i:i + n]), float) for i in range(0, len(P), n)]) if len(P) else np.zeros(0)

# ------------------------------------------------------------------ meshing
def nets(f, lo, hi, h, band=None):
    """Surface nets over [lo, hi] with cell size h. Returns (P, I) facing outward."""
    lo, hi = A(lo), A(hi); N = np.ceil((hi - lo) / h).astype(int) + 1
    ax = [lo[i] + np.arange(N[i]) * h for i in range(3)]
    if band and np.prod(N) > 400000:
        # evaluate coarsely, then refine only near the surface
        c = 4; Nc = (N - 1) // c + 2; H = h * c
        G = np.stack(np.meshgrid(*[lo[i] + np.arange(Nc[i]) * H for i in range(3)], indexing='ij'), -1).reshape(-1, 3)
        Dc = ev(f, G).reshape(Nc)
        from scipy import ndimage
        D = np.stack(np.meshgrid(*[np.arange(N[i]) / c for i in range(3)], indexing='ij'))
        D = ndimage.map_coordinates(Dc, D, order=1, mode='nearest')
        near = np.argwhere(np.abs(D) < band)
        D[near[:, 0], near[:, 1], near[:, 2]] = ev(f, lo + near * h)
    else:
        D = ev(f, np.stack(np.meshgrid(*ax, indexing='ij'), -1).reshape(-1, 3)).reshape(N)
    C = N - 1; nc = int(np.prod(C)); acc = np.zeros((nc, 3)); cnt = np.zeros(nc); quads = []
    st = np.array([C[1] * C[2], C[2], 1])
    for a in range(3):
        b, c = (a + 1) % 3, (a + 2) % 3
        s0 = [slice(None)] * 3; s1 = [slice(None)] * 3; s0[a] = slice(0, -1); s1[a] = slice(1, None)
        d0, d1 = D[tuple(s0)], D[tuple(s1)]; cross = (d0 < 0) != (d1 < 0); E = np.argwhere(cross)
        if not len(E): continue
        v0, v1 = d0[cross], d1[cross]; t = v0 / (v0 - v1); pos = lo + E * h; pos[:, a] += t * h
        for i in (0, -1):
            for j in (0, -1):
                q = E.copy(); q[:, b] += i; q[:, c] += j; ok = ((q >= 0) & (q < C)).all(1); k = q[ok] @ st
                cnt += np.bincount(k, minlength=nc)
                for m in range(3): acc[:, m] += np.bincount(k, pos[ok, m], minlength=nc)
        ok = (E[:, b] > 0) & (E[:, c] > 0) & (E[:, b] < C[b]) & (E[:, c] < C[c]); E2 = E[ok]; flip = v0[ok] > 0
        base = E2 @ st; Q = np.stack([base - st[b] - st[c], base - st[c], base, base - st[b]], 1); Q[flip] = Q[flip][:, ::-1]; quads.append(Q)
    Q = np.concatenate(quads); used, inv = np.unique(Q, return_inverse=True)
    P = acc[used] / cnt[used][:, None]; Q = inv.reshape(-1, 4)
    for _ in range(2):
        g = grad(f, P, h * 0.25); d = ev(f, P); P = P - g * np.clip(d / np.maximum((g * g).sum(1), 1e-4), -h, h)[:, None]
    return P, np.concatenate([Q[:, [0, 1, 2]], Q[:, [0, 2, 3]]]).astype(np.int32)

def reduce(P, I, tris, err=0.05, lock=False):
    if tris and len(I) > tris: I = baker.simplify(P, I, tris, None, None, err, 1 if lock else 0)
    u, inv = np.unique(I, return_inverse=True); return P[u], inv.reshape(-1, 3).astype(np.int32)

def mesh(f, lo, hi, h=None, n=64, tris=None, keep=None, band=None, col=None, err=0.05, cav=0.0, cavr=None, smooth=True):
    """Mesh a field. keep(centroids) -> mask of triangles to retain. col(P, N) -> rgb or grey multipliers.
    cav darkens creases."""
    lo, hi = A(lo), A(hi); h = h or (hi - lo).max() / n
    P, I = nets(f, lo, hi, h, band)
    if keep is not None: I = I[keep(P[I].mean(1))]
    P, I = reduce(P, I, tris, err)
    N = norm(grad(f, P, h * 0.6)) if smooth else vnormals(P, I)
    vn = vnormals(P, I); bad = (N * vn).sum(1) < 0.3; N[bad] = vn[bad]
    C = None
    if col is not None:
        C = np.asarray(col(P, N), float)
        if C.ndim == 1: C = np.repeat(C[:, None], 3, 1)
    if cav:
        r = cavr or h * 6; o = np.zeros(len(P))
        for k in (0.3, 0.6, 1.0): o += np.clip(1 - ev(f, P + N * r * k) / (r * k), 0, 1) / 3
        C = (np.ones((len(P), 3)) if C is None else C) * (1 - cav * o)[:, None]
    return Mesh(P, N, P[:, :2] + P[:, 2:] * 0.37, I, C)

def cached(name, fn, *deps):
    """Cache a sculpted mesh (or anything picklable) under the source of fn and deps."""
    src = inspect.getsource(fn) + repr(deps) + open(__file__).read()
    d = f'{WORK}/sculpt'; os.makedirs(d, exist_ok=True); f = f'{d}/{name}.{hashlib.md5(src.encode()).hexdigest()[:12]}.pkl'
    if os.path.exists(f): return pickle.load(open(f, 'rb'))
    r = fn(); pickle.dump(r, open(f + '.tmp', 'wb')); os.replace(f + '.tmp', f); return r

def onto(f, pts, d, far=6.0, steps=60):
    """March from each point along d to the surface."""
    P = np.atleast_2d(A(pts)); D = np.broadcast_to(norm(A(d)), P.shape); t = np.zeros(len(P))
    for _ in range(steps): t = np.minimum(t + np.maximum(ev(f, P + D * t[:, None]) * 0.7, 0), far)
    return P + D * t[:, None]

def split(m, mask):
    def part(I):
        u, inv = np.unique(I, return_inverse=True); return Mesh(m.P[u], m.N[u], m.UV[u], inv.reshape(-1, 3), None if m.C is None else m.C[u])
    return part(m.I[mask]), part(m.I[~mask])

def boulder(seed, r=1.0, sq=(1, 0.75, 0.9), tris=600, n=40, cuts=7):
    """A fractured boulder of about radius r, sitting a little into the ground."""
    R = np.random.default_rng(seed); sq = A(sq) * r
    pl = [(norm(R.normal(size=3) * (1, 0.7, 1)), R.uniform(0.62, 0.85)) for _ in range(cuts)]
    def f(P):
        q = P / sq; d = ln(q) - 1.05
        for nn, c in pl: d = smax(d, q @ nn - c, 0.12)
        return (d + rockn(q + seed * 3.1, 1.1, seed) * 0.16) * sq.min()
    e = sq * 1.3
    return mesh(F(f), -e, e, n=n, tris=tris, cav=0.5).xf(geo.T(0, sq[1] * 0.45, 0))

def hewn(w, h, d, seed=0, r=0.04, amp=0.02, tris=500, n=28, chips=3, f=3.0):
    """A hand-cut block centred on the origin, with worn edges and chipped corners."""
    R = np.random.default_rng(seed); H = A((w, h, d)) / 2
    ch = []
    for _ in range(chips):
        s = R.choice([-1, 1], 3); nn = norm(s + R.normal(size=3) * 0.3); ch.append((nn, (H * s) @ nn - R.uniform(0.03, 0.12) * min(1.5, H.min() * 4)))
    def fn(P):
        q = boxd(P, H, r)
        for nn, c in ch: q = smax(q, P @ nn - c, 0.02)
        return q + fbm(P + seed * 7.3, f, 3, seed) * amp * 2
    e = H + amp * 2 + 0.03
    return mesh(F(fn), -e, e, n=n, tris=tris, cav=0.3)

def scanned(src, tris=1500, size=1.0, only=None, sink=0.0, ry=0.0):
    """The shape of a CC0 scanned model, reduced and scaled so that its widest side is `size`. For 'tri' materials."""
    def make():
        import fetch, gltf, re
        parts, _ = gltf.read(fetch.ph_model(src))
        if only: parts = [p for p in parts if re.search(only, p['name']) or re.search(only, p['top'] or '')]
        off = np.cumsum([0] + [len(p['P']) for p in parts[:-1]])
        P = np.concatenate([p['P'] for p in parts]).astype(float); I = np.concatenate([p['I'] + o for p, o in zip(parts, off)])
        P = geo.tp(geo.Ry(math.radians(ry)), P)
        idx, inv = geo.weld(P, 1e-4 * np.ptp(P, 0).max()); P, I = P[idx], inv[I].astype(np.int32)
        I = I[(I[:, 0] != I[:, 1]) & (I[:, 1] != I[:, 2]) & (I[:, 0] != I[:, 2])]
        P, I = reduce(P, I, tris, 0.2)
        lo, hi = P.min(0), P.max(0); k = size / max(hi[0] - lo[0], hi[2] - lo[2])
        P = (P - [(lo[0] + hi[0]) / 2, lo[1] + (hi[1] - lo[1]) * sink, (lo[2] + hi[2]) / 2]) * k
        return Mesh(P, vnormals(P, I), P[:, :2], I)
    USED.add('ph:' + src)
    return cached('scan_' + src, make, src, tris, size, only, sink, ry)
USED = set()

def worn(m, amp=0.01, f=6.0, seed=0, sub=0.0):
    """Knock the machined perfection off a mesh: displace along welded normals."""
    m = m.copy()
    if sub: C = m.C; m = geo.subdivide(m, sub); m.C = None
    idx, inv = geo.weld(m.P, 1e-4); P = m.P[idx]; N = vnormals(P, inv[m.I])
    d = fbm(P + seed * 3.7, f, 3, seed) * amp * 2
    m.P = m.P + (N * d[:, None])[inv]
    N2 = vnormals(m.P[idx], inv[m.I])[inv]
    m.N = norm(m.N * 0.5 + N2 * 0.5) if True else N2
    return m

def relief(H, w, h, depth, tris=3000, mask=None, skirt=0.0):
    """A carved panel in the xy plane facing +z, from a height image (rows run down). UVs 0..1."""
    H = np.asarray(H, float); nv, nu = H.shape
    u, v = np.meshgrid(np.linspace(0, 1, nu), np.linspace(1, 0, nv))
    P = np.stack([(u - 0.5) * w, (v - 0.5) * h, H * depth], -1).reshape(-1, 3); UV = np.stack([u, v], -1).reshape(-1, 2)
    I = geo.grid_idx(nu, nv)[:, ::-1]
    if mask is not None: I = I[np.asarray(mask).ravel()[I].all(1)]
    N = vnormals(P, I)
    if len(I) > tris: I = baker.simplify(P, I, tris, N, [0.3, 0.3, 0.3], 0.05, 1)
    k, inv = np.unique(I, return_inverse=True)
    return Mesh(P[k], N[k], UV[k], inv.reshape(-1, 3))
