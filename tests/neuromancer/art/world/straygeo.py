# Small modelling helpers shared by the Straylight pieces and sets.
import math, random
import numpy as np
import scene
from scene import *
import baker, fetch, gltf, surf


def two(g, mat, m, M_=None): g.add(mat, m, M_); g.add(mat, m.flip(), M_)


def tint(m, c):
    m = m.copy(); c = A(c); m.C = np.tile(c, (len(m.P), 1)) if c.ndim == 1 else c; return m


def shade(m, f):
    """Per-vertex grey from f(P)."""
    m = m.copy(); v = np.asarray(f(m.P), float); m.C = np.repeat(v[:, None], 3, 1) if v.ndim == 1 else v; return m


def fit(m, r=(0, 0, 1, 1)):
    """Squeeze a mesh's UVs into the rectangle r."""
    m = m.copy(); lo, hi = m.UV.min(0), m.UV.max(0); t = (m.UV - lo) / np.maximum(hi - lo, 1e-9)
    m.UV = np.c_[r[0] + t[:, 0] * (r[2] - r[0]), r[1] + t[:, 1] * (r[3] - r[1])]; return m


def gem(r, n=8, h=1.0):
    """A cut stone, table up."""
    return lathe([(0, -r * 0.8 * h), (r, 0), (r * 0.6, r * 0.45 * h), (0, r * 0.45 * h)], n, angle=5)


def bead(r, n=6): return sphere(r, n, 3 if n <= 6 else n // 2)


def onto(p, n, spin=0.0):
    """Frame at p whose +y follows n."""
    n = norm(n); up = (0, 0, 1) if abs(n[1]) > 0.9 else (0, 1, 0)
    return align(p, A(p) + n, up) @ Rx(PI / 2) @ Ry(spin)


def gear(r, teeth=16, d=0.01, hole=0.3, spokes=0):
    """A cog in xy, extruded along z."""
    pts = []
    for i in range(teeth):
        for f, k in ((0.0, 0.86), (0.2, 1.0), (0.5, 1.0), (0.7, 0.86)):
            a = (i + f) * TAU / teeth; pts.append((math.cos(a) * r * k, math.sin(a) * r * k))
    holes = [circle(r * hole, 12)]
    for s in range(spokes):
        a = s * TAU / spokes; holes.append(circle(r * 0.16, 8, math.cos(a) * r * 0.58, math.sin(a) * r * 0.58))
    return extrude(pts, d, holes=holes, z0=-d / 2, angle=20)


def strand(path, r, n=5, step=None):
    """Beads strung along a path."""
    P = A(path); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    k = max(2, int(L[-1] / (step or r * 2.1))); t = np.linspace(0, L[-1], k)
    Q = np.stack([np.interp(t, L, P[:, i]) for i in range(3)], 1); b = bead(r, n)
    return join([b.xf(T(*q)) for q in Q])


def caster(m):
    return baker.Baker(m.P, np.zeros_like(m.P), np.zeros((len(m.P), 2)), m.I, np.zeros(len(m.I)), [baker.bmat(flags=baker.M_TWO)])


def hit(B, o, d, tf=100.0):
    """-> (point, normal) or None."""
    o, d = A(o), norm(d); r = B.cast([o], [d], tf)[0]
    if r[1] < 0: return None
    n = A(r[2:5]); n = -n if n @ d > 0 else n
    return o + d * r[0], n


def hits(B, O, D, tf=100.0):
    O = A(O).reshape(-1, 3); D = norm(np.broadcast_to(A(D), O.shape)); r = B.cast(O, D, tf)
    ok = r[:, 1] >= 0; N = A(r[:, 2:5]); N = np.where((N * D).sum(1, keepdims=True) > 0, -N, N)
    return O + D * r[:, :1], N, ok


def rawscan(src):
    """Full-detail scan centred on its base: (Mesh, maps)."""
    parts, mats = gltf.read(fetch.ph_model(src))
    off = np.cumsum([0] + [len(p['P']) for p in parts[:-1]])
    P = np.concatenate([p['P'] for p in parts]).astype(float); N = np.concatenate([p['N'] for p in parts]).astype(float)
    UV = np.concatenate([p['UV'] for p in parts]).astype(float); I = np.concatenate([p['I'] + o for p, o in zip(parts, off)])
    lo, hi = P.min(0), P.max(0); P = P - [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]
    return Mesh(P, N, UV, I), mats[parts[0]['mat']]


def sub(m, keep):
    """The triangles of m whose mask is set."""
    I = m.I[keep]; u, inv = np.unique(I, return_inverse=True)
    return Mesh(m.P[u], m.N[u], m.UV[u], inv.reshape(-1, 3), None if m.C is None else m.C[u])


def reduce(m, tris, err=0.02):
    if len(m.I) <= tris: return m
    idx, inv = weld(m.P, 1e-5); P = m.P[idx]; J = baker.simplify(P, inv[m.I], tris, err=err)
    u, k = np.unique(J, return_inverse=True); k = k.reshape(-1, 3); P = P[u]; N = vnormals(P, k)
    return Mesh(P, N, boxuv(P, N), k)


def stick(R, a, b, r, bend=0.06, n=6, k=5, taper=0.7, rough=0.25):
    """A crooked length of wood."""
    a, b = A(a), A(b); L = np.linalg.norm(b - a); t = np.linspace(0, 1, k)
    j = np.array([[R.uniform(-1, 1) for _ in range(3)] for _ in range(k)]) * bend * L * np.sin(t * PI)[:, None]
    P = a + (b - a) * t[:, None] + j
    rr = r * (1 - (1 - taper) * t) * np.array([1 + R.uniform(-rough, rough) for _ in range(k)])
    return tube(P, rr, n)


def lump(seed, n=10, m=6, amp=0.3, f=1.5):
    """A soft irregular blob of unit size."""
    g = sphere(1, n, m); idx, inv = weld(g.P, 1e-4); P = g.P[idx]
    d = 1 + (fbm(P * f + seed * 3.1, 3, seed) - 0.5) * 2 * amp
    Q = P * d[:, None]; I = inv[g.I]; N = vnormals(Q, I)
    return Mesh(Q, N, boxuv(Q, N), I)


def shard(seed, n=9, flat=0.5):
    """An angular chip of stone, unit size."""
    R = np.random.default_rng(seed); from scipy.spatial import ConvexHull
    P = norm(R.normal(size=(n, 3))) * R.uniform(0.7, 1.1, (n, 1)) * (1, flat, 0.8); h = ConvexHull(P); I = h.simplices.copy()
    c = P.mean(0); fn = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]); bad = (fn * (P[I[:, 0]] - c)).sum(1) < 0; I[bad] = I[bad][:, ::-1]
    return soup(P, I, 20)


def cloth_sheet(w, d, f, nx=16, nz=16, uv=(0, 0, 1, 1)):
    """A sheet over x, z whose height is f(x, z)."""
    u, v = np.meshgrid(np.linspace(0, 1, nx + 1), np.linspace(0, 1, nz + 1)); x = (u - 0.5) * w; z = (0.5 - v) * d
    return grid(np.stack([x, f(x, z) + 0 * x, z], -1), np.stack([uv[0] + u * (uv[2] - uv[0]), uv[1] + v * (uv[3] - uv[1])], -1))


def hanging(w, h, seed=0, folds=5, depth=0.05, nx=None, ny=8, uv=(0, 0, 1, 1), sag=0.0, ragged=0.0, flare=0.0):
    """Cloth in xy hanging from y=0 down to -h."""
    m = drape(w, h, folds, depth, nx=nx or folds * 5, ny=ny, seed=seed, flare=flare).copy()
    t = np.clip(m.P[:, 0] / (w * (1 + flare * (1 - m.P[:, 1] / h))) + 0.5, 0, 1); v = m.P[:, 1] / h
    m.UV = np.c_[uv[0] + t * (uv[2] - uv[0]), uv[1] + v * (uv[3] - uv[1])]
    y = m.P[:, 1] - h - sag * 4 * t * (1 - t) * (0.4 + 0.6 * v)
    if ragged: y = y + ragged * (1 - v) * (noise2(t * 9, t * 0 + seed, seed, 2) - 0.3)
    m.P[:, 1] = y; return m


def leafcard(base, d, L, w, uv, rise=0.8, droop=0.8, segs=4, fold=0.15, twist=0.0):
    """A curved leaf from base heading along horizontal d."""
    d = norm(A((d[0], 0, d[2]))); sd = A((-d[2], 0, d[0])); t = np.linspace(0, 1, segs + 1)[:, None]; s = np.array([-1, 0, 1])[None, :]
    c = A(base) + d * (t * L) + A((0, 1, 0)) * (L * (rise * t - droop * t * t))
    P = c[:, None] + sd * (s[..., None] * w / 2) + A((0, 1, 0)) * (np.abs(s)[..., None] * w * fold + s[..., None] * twist * w * t[..., None])
    UV = np.stack(np.broadcast_arrays(uv[0] + (s * 0.5 + 0.5) * (uv[2] - uv[0]), uv[1] + t * (uv[3] - uv[1])), -1)
    m = grid(P, UV); m.N = np.tile(norm(d * 0.6 + (0, 1, 0)), (len(m.P), 1)); m.C = np.repeat((0.5 + 0.5 * t.repeat(3, 1).ravel())[:, None], 3, 1)
    return m


def card(c, n, up, w, h, uv=(0, 0, 1, 1), nrm=None, sh=1.0):
    n = norm(n); u = norm(np.cross(up, n)); v = np.cross(n, u); c = A(c)
    q = quad(c - u * w / 2 - v * h / 2, u * w, v * h, uv=uv)
    if nrm is not None: q.N = np.tile(norm(nrm), (4, 1))
    q.C = np.tile([sh] * 3 if np.isscalar(sh) else sh, (4, 1)); return q
