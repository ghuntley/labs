"""Small procedural geometry kit in game space (Y up)."""
import numpy as np


def norm(v):
    v = np.asarray(v, float); return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def grid(P, close_u=False, close_v=False, flip=False):
    """P[nu, nv, 3] -> verts, tris, uv."""
    P = np.asarray(P, float); nu, nv = P.shape[:2]
    u, w = np.meshgrid(np.linspace(0, 1, nu), np.linspace(0, 1, nv), indexing='ij')
    idx = np.arange(nu * nv).reshape(nu, nv)
    if close_u: idx = np.concatenate([idx, idx[:1]], 0)
    if close_v: idx = np.concatenate([idx, idx[:, :1]], 1)
    a, b, c, d = idx[:-1, :-1].ravel(), idx[1:, :-1].ravel(), idx[1:, 1:].ravel(), idx[:-1, 1:].ravel()
    t = np.concatenate([np.stack([a, b, c], 1), np.stack([a, c, d], 1)])
    if flip: t = t[:, ::-1]
    return P.reshape(-1, 3), t, np.stack([u.ravel(), w.ravel()], 1)


def outward(v, t, center=None):
    """Flip winding so faces point away from the centre."""
    c = v.mean(0) if center is None else np.asarray(center)
    fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    s = ((v[t].mean(1) - c) * fn).sum()
    return t[:, ::-1] if s < 0 else t


def frames(path, up=(0, 1, 0)):
    path = np.asarray(path, float)
    T = norm(np.gradient(path, axis=0))
    up = np.asarray(up, float)
    if abs(T[0] @ up) > 0.95: up = np.array([1., 0, 0]) if abs(T[0][0]) < 0.9 else np.array([0, 0, 1.])
    N = np.zeros_like(T); n = norm(up - T[0] * (up @ T[0]))
    for i in range(len(T)):
        n = norm(n - T[i] * (n @ T[i])); N[i] = n
    return T, N, np.cross(T, N)


def tube(path, radius, seg=8, caps=False, closed=False, up=(0, 1, 0), flat=1.0):
    path = np.asarray(path, float); r = np.broadcast_to(np.asarray(radius, float), (len(path),))
    if closed: path = np.concatenate([path, path[:1]]); r = np.concatenate([r, r[:1]])
    T, N, Bn = frames(path, up)
    if closed: T[0] = T[-1] = norm(path[1] - path[-2]); N[-1] = N[0]; Bn[-1] = Bn[0]
    a = np.linspace(0, 2 * np.pi, seg + 1)
    P = path[:, None] + (np.cos(a)[None, :, None] * N[:, None] * flat + np.sin(a)[None, :, None] * Bn[:, None]) * r[:, None, None]
    v, t, uv = grid(P, flip=True)
    if caps:
        vs, ts, us = [v], [t], [uv]; o = len(v)
        for i, sgn in ((0, -1), (len(path) - 1, 1)):
            ring = P[i, :-1]; vs.append(np.concatenate([path[i:i + 1], ring])); us.append(np.full((seg + 1, 2), 0.5))
            k = np.arange(seg); tri = np.stack([np.zeros(seg, int), 1 + k, 1 + (k + 1) % seg], 1)
            fn = np.cross(ring[1] - path[i], ring[2] - path[i])
            if fn @ (T[i] * sgn) < 0: tri = tri[:, ::-1]
            ts.append(tri + o); o += seg + 1
        v, t, uv = np.concatenate(vs), np.concatenate(ts), np.concatenate(us)
    return v, t, uv


def lathe(profile, seg=24, center=(0, 0, 0), sx=1.0, sz=1.0, mod=None):
    """profile: [(r, y), ...] bottom to top."""
    pr = np.asarray(profile, float); a = np.linspace(0, 2 * np.pi, seg + 1)
    A, R = np.meshgrid(a, pr[:, 0], indexing='ij'); _, Y = np.meshgrid(a, pr[:, 1], indexing='ij')
    if mod: R, Y = mod(A, R, Y)
    P = np.stack([np.sin(A) * R * sx, Y, np.cos(A) * R * sz], -1) + np.asarray(center)
    return grid(P)


def ellipsoid(c, r, nu=16, nv=10):
    a = np.linspace(0, 2 * np.pi, nu + 1); b = np.linspace(-np.pi / 2, np.pi / 2, nv + 1)
    A, Bq = np.meshgrid(a, b, indexing='ij')
    P = np.stack([np.cos(Bq) * np.sin(A), np.sin(Bq), np.cos(Bq) * np.cos(A)], -1) * np.asarray(r) + np.asarray(c)
    return grid(P)


def spline(pts, n=16):
    p = np.asarray(pts, float); p = np.concatenate([2 * p[:1] - p[1:2], p, 2 * p[-1:] - p[-2:-1]])
    out = []
    for s in np.linspace(0, len(p) - 3, n):
        i = min(int(s), len(p) - 4); u = s - i; a, b, c, d = p[i:i + 4]
        out.append(0.5 * ((2 * b) + (-a + c) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (-a + 3 * b - 3 * c + d) * u ** 3))
    return np.array(out)


def merge(parts):
    vs, ts, us, o = [], [], [], 0
    for v, t, u in parts: vs.append(v); ts.append(t + o); us.append(u); o += len(v)
    return np.concatenate(vs), np.concatenate(ts), np.concatenate(us)


def seam_normals(v, t):
    """Smooth normals welded across coincident vertices."""
    key = np.round(v * 20000).astype(np.int64)
    _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel()
    fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    n = np.zeros((inv.max() + 1, 3))
    for i in range(3): np.add.at(n, inv[t[:, i]], fn)
    return norm(n[inv])


def noise3(p, seed=0, octaves=3):
    """Cheap smooth value-ish noise from summed sines."""
    rng = np.random.default_rng(seed); p = np.asarray(p, float); out = np.zeros(p.shape[:-1]); amp = 1; tot = 0
    for o in range(octaves):
        for _ in range(4):
            d = norm(rng.normal(size=3)) * (2 ** o); out += amp * np.sin(p @ d * 3.1 + rng.random() * 6.28) / 2; tot += amp / 2
        amp *= 0.5
    return out / tot * 2.2


def hexc(h):
    h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])


def rbox(c, half, r=0.02, n=3, R=None):
    """Rounded box. Each face is its own patch so edges stay crisp."""
    c = np.asarray(c, float); half = np.broadcast_to(np.asarray(half, float), 3).copy(); r = min(r, half.min() * 0.99)
    inner = half - r; parts = []
    def axis(h, i):
        e = np.tan(np.linspace(0, np.pi / 4, n + 1)) * r
        return np.concatenate([-(i + e[::-1]), (i + e)]) if i > 1e-6 else np.concatenate([-e[:0:-1], e])
    for ax in range(3):
        u, w = (ax + 1) % 3, (ax + 2) % 3
        A, Bq = np.meshgrid(axis(half[u], inner[u]), axis(half[w], inner[w]), indexing='ij')
        for sg in (1, -1):
            P = np.zeros(A.shape + (3,)); P[..., ax] = sg * half[ax]; P[..., u] = A; P[..., w] = Bq
            Q = np.clip(P, -inner, inner); P = Q + norm(P - Q) * r
            v, t, uv = grid(P, flip=sg < 0); parts.append((v, t, uv))
    v, t, uv = merge(parts)
    if R is not None: v = v @ np.asarray(R).T
    return v + c, t, uv


def xf(g, R=None, at=(0, 0, 0), s=1.0):
    v, t, uv = g; v = np.asarray(v) * s
    if R is not None: v = v @ np.asarray(R).T
    return v + np.asarray(at), t, uv


def capsule(a, b, ra, rb=None, seg=12, rings=3, flat=1.0, up=(0, 1, 0)):
    """A rounded limb from a to b."""
    a = np.asarray(a, float); b = np.asarray(b, float); rb = ra if rb is None else rb
    d = b - a; L = np.linalg.norm(d); d = d / L
    th = np.linspace(-np.pi / 2, 0, rings + 1)
    pts = [a + d * ra * np.sin(q) for q in th] + [b + d * rb * np.sin(-q) for q in th[::-1]]
    rad = [max(ra * np.cos(q), 1e-4) for q in th] + [max(rb * np.cos(q), 1e-4) for q in th[::-1]]
    return tube(pts, rad, seg, up=up, flat=flat)


def torus(c, R, r, seg=24, k=8, sx=1.0, sz=1.0, flat=1.0):
    a = np.linspace(0, 2 * np.pi, seg, endpoint=False)
    return tube(np.stack([np.sin(a) * R * sx, a * 0, np.cos(a) * R * sz], 1) + np.asarray(c), r, k, closed=True, flat=flat)
