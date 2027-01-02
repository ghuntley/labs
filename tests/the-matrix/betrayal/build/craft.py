"""Finer modelling on top of geo.Geo: rounded solids, lofts, sweeps, cloth, damage, and a bridge to Blender
for bevels, booleans, subdivision and anything easier to do with bmesh. Importing this adds methods to Geo.

    import craft
    G.rbox('wood', 0, 0, 0, 0.6, 0.4, 0.4, r=0.01)
    G.loft('gloss', [ring0, ring1, ring2], col='#101418')
    with craft.warp(G, craft.dent(0.004, 0.2)): ...
    obj = craft.to_blender(lambda g: g.box('paint', 0, 0, 0, 1, 1, 1)); craft.bevel(obj, 0.02, 3); craft.from_blender(G, obj)
"""
import math
from contextlib import contextmanager
import numpy as np
import geo, mats
from geo import Geo, Buf, hexc, rotm

TAU = math.tau


def method(f): setattr(Geo, f.__name__, f); return f
def unit(v): v = np.asarray(v, float); return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def grid_faces(nu, nv, wrap=False):
    """Triangles of a (nv+1) x (nu+1) grid of vertices."""
    i = np.arange((nu + 1) * (nv + 1)).reshape(nv + 1, nu + 1)
    a, b, c, d = i[:-1, :-1].ravel(), i[:-1, 1:].ravel(), i[1:, 1:].ravel(), i[1:, :-1].ravel()
    return np.concatenate([np.stack([a, b, c], 1), np.stack([a, c, d], 1)])


def grid_normals(V, closed=False):
    if closed:
        W = V[:, :-1]; du = np.roll(W, -1, 1) - np.roll(W, 1, 1); du = np.concatenate([du, du[:, :1]], 1)
    else: du = np.gradient(V, axis=1)
    dv = np.gradient(V, axis=0); N = np.cross(du, dv); l = np.linalg.norm(N, axis=-1, keepdims=True)
    N = N / np.maximum(l, 1e-12)
    # collapsed rows borrow from their neighbour
    for j in range(len(N)):
        bad = l[j, :, 0] < 1e-12
        if bad.any(): N[j][bad] = N[j + 1 if j + 1 < len(N) else j - 1][bad]
    return N


@method
def mesh(s, m, V, F, col=None, N=None, UV=None, sharp=None):
    """Add a triangle mesh. Missing normals are smoothed (or split past `sharp` degrees); missing UVs are box-projected in metres."""
    V = np.asarray(V, float); F = np.asarray(F, int)
    if not len(F): return
    if sharp is not None:
        V, N, F, src = split_normals(V, F, sharp)
        if UV is not None: UV = np.asarray(UV)[src]
        if isinstance(col, np.ndarray) and col.ndim == 2: col = col[src]
    if N is None:
        N = np.zeros_like(V); f = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
        for i in range(3): np.add.at(N, F[:, i], f)
        N = unit(N)
    if UV is None:
        ax = np.argmax(np.abs(N), 1); UV = np.where(ax[:, None] == 0, V[:, [2, 1]], np.where(ax[:, None] == 1, V[:, [0, 2]], V[:, [0, 1]]))
    s.add(m, V, N, UV, F, col)


def weld(V, tol=1e-5):
    _, idx, inv = np.unique(np.round(V / tol).astype(np.int64), axis=0, return_index=True, return_inverse=True); return idx, inv.ravel()


def split_normals(V, F, deg=40):
    """Per-corner normals smoothed across edges flatter than `deg`."""
    idx, inv = weld(V); W = inv[F]; P = V[idx]
    fn = np.cross(P[W[:, 1]] - P[W[:, 0]], P[W[:, 2]] - P[W[:, 0]])
    fu = unit(fn); cs = math.cos(math.radians(deg))
    around = [[] for _ in P]
    for f, t in enumerate(W):
        for v in t: around[v].append(f)
    outV, outN, outF, src, seen = [], [], np.zeros_like(F), [], {}
    for f, t in enumerate(W):
        for c, v in enumerate(t):
            n = sum((fn[g] for g in around[v] if fu[g] @ fu[f] > cs), np.zeros(3)); n = unit(n)
            k = (F[f, c], *np.round(n, 2))
            if k not in seen: seen[k] = len(outV); outV.append(V[F[f, c]]); outN.append(n); src.append(F[f, c])
            outF[f, c] = seen[k]
    return np.array(outV), np.array(outN), outF, np.array(src)


@method
def rbox(s, m, x, y, z, w, h, d, col=None, r=0.01, n=2, skip='', centre=False):
    """Box with truly rounded edges and flat faces. Stands on y unless `centre`. `n` segments per edge."""
    r = min(r, w / 2.001, h / 2.001, d / 2.001); half = np.array([w, h, d]) / 2; inner = half - r; c = np.array([x, y if centre else y + h / 2, z])
    ang = [math.tan(math.pi / 4 * (1 - i / n)) for i in range(n + 1)]
    steps = [(-1, a) for a in ang] + [(1, a) for a in ang[::-1]]
    S = np.array([t[0] for t in steps], float); A = np.array([t[1] for t in steps]); k = len(steps)
    names = {(0, -1): 'w', (0, 1): 'e', (1, -1): 'b', (1, 1): 't', (2, -1): 'n', (2, 1): 's'}
    for ax in range(3):
        o = [(1, 2), (2, 0), (0, 1)][ax]
        for sd in (-1, 1):
            if names[(ax, sd)] in skip: continue
            D = np.zeros((k, k, 3)); B = np.zeros((k, k, 3))
            D[..., ax] = sd; B[..., ax] = sd * inner[ax]
            D[..., o[0]] = (S * A)[None, :]; B[..., o[0]] = (S * inner[o[0]])[None, :]
            D[..., o[1]] = (S * A)[:, None]; B[..., o[1]] = (S * inner[o[1]])[:, None]
            D = unit(D); V = B + D * r; F = grid_faces(k - 1, k - 1)
            s.add(m, V + c, D, V[..., o], F if sd > 0 else F[:, ::-1], col)


@method
def loft(s, m, rings, col=None, closed=True, caps=False, flip=False, uv=None, double=False):
    """Skin a list of rings (each an equal-length list of points). Rings run counter-clockwise seen from the last one."""
    V = np.asarray(rings, float)
    if closed: V = np.concatenate([V, V[:, :1]], 1)
    nv, nu = V.shape[0] - 1, V.shape[1] - 1
    N = grid_normals(V, closed); F = grid_faces(nu, nv)
    if uv is None:
        u = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(V, axis=1), axis=2).mean(0))]); v = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(V, axis=0), axis=2).mean(1))])
    else: u, v = np.linspace(0, uv[0], nu + 1), np.linspace(0, uv[1], nv + 1)
    UV = np.stack(np.meshgrid(u, v), -1)
    if flip: N = -N; F = F[:, ::-1]
    s.add(m, V, N, UV, F, col)
    if double: s.add(m, V, -N, UV, F[:, ::-1], col)
    if caps and closed:
        for j, sg in ((0, -1), (nv, 1)):
            R = V[j, :-1]; c = R.mean(0); n = unit(np.cross(R - c, np.roll(R, -1, 0) - c).sum(0)) * sg * (-1 if flip else 1)
            i = np.arange(len(R)); T = np.stack([np.zeros_like(i), i + 1, (i + 1) % len(R) + 1], 1)
            if (sg < 0) != flip: T = T[:, ::-1]
            P = np.concatenate([[c], R]); s.add(m, P, np.tile(n, (len(P), 1)), P[:, [0, 2]] + P[:, [1, 1]] * 0.5, T, col)


def rrect(w, h, r, n=4, cx=0.0, cy=0.0):
    """Rounded rectangle outline, counter-clockwise."""
    r = min(r, w / 2, h / 2); out = []
    for (sx, sy), a0 in (((1, 1), 0), ((-1, 1), 90), ((-1, -1), 180), ((1, -1), 270)):
        for i in range(n + 1):
            a = math.radians(a0 + 90 * i / n); out.append((cx + sx * (w / 2 - r) + math.cos(a) * r, cy + sy * (h / 2 - r) + math.sin(a) * r))
    return np.array(out)


def circle(r, n=16, ry=None, p=2.0, a0=0.0):
    """Circle, ellipse or superellipse (p > 2 squares it off)."""
    a = a0 + np.arange(n) / n * TAU; c, s_ = np.cos(a), np.sin(a); e = 2 / p
    return np.stack([np.sign(c) * np.abs(c) ** e * r, np.sign(s_) * np.abs(s_) ** e * (ry or r)], 1)


def spline(pts, n=8, closed=False):
    """Catmull-Rom curve through points, `n` samples per span."""
    P = np.asarray(pts, float)
    Q = np.concatenate([P[-1:], P, P[:2]]) if closed else np.concatenate([(2 * P[0] - P[1])[None], P, (2 * P[-1] - P[-2])[None]])
    t = np.linspace(0, 1, n, endpoint=False)[:, None]; out = []
    for i in range(len(Q) - 3):
        a, b, c, d = Q[i:i + 4]; out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    if not closed: out.append(P[-1:])
    return np.concatenate(out)


def fillet(pts, r=0.05, n=4):
    """Round the corners of a polyline (bent pipe, rails)."""
    P = np.asarray(pts, float); out = [P[0]]
    for i in range(1, len(P) - 1):
        a, b = P[i - 1] - P[i], P[i + 1] - P[i]; la, lb = np.linalg.norm(a), np.linalg.norm(b); k = min(r, la / 2, lb / 2)
        A, B = P[i] + a / la * k, P[i] + b / lb * k
        for t in np.linspace(0, 1, n + 1): out.append((1 - t) ** 2 * A + 2 * t * (1 - t) * P[i] + t * t * B)
    out.append(P[-1]); return np.array(out)


def sag(a, b, drop, n=12):
    a, b = np.asarray(a, float), np.asarray(b, float); t = np.linspace(0, 1, n + 1)[:, None]
    return a + (b - a) * t - np.array([0, drop, 0]) * 4 * t * (1 - t)


@method
def sweep(s, m, prof, path, col=None, up=(0, 1, 0), closed=True, caps=True, scale=None, loop=False):
    """Sweep a 2D profile [(right, up)...] (counter-clockwise) along a path. `scale` per path point or a function of t."""
    P = np.asarray(path, float); pr = np.asarray(prof, float)
    if loop: P = np.concatenate([P, P[:1]])
    T = unit(np.gradient(P, axis=0))
    if loop: T[0] = T[-1] = unit(P[1] - P[-2])
    U = np.asarray(up, float)
    if abs(T[0] @ U) > 0.95: U = np.array([1.0, 0, 0]) if abs(T[0][0]) < 0.9 else np.array([0, 0, 1.0])
    R = unit(np.cross(U, T[0])); rings = []
    for i in range(len(P)):
        R = unit(R - T[i] * (R @ T[i])); B = np.cross(T[i], R)
        k = 1 if scale is None else scale(i / (len(P) - 1)) if callable(scale) else scale[i]
        q = pr * np.asarray(k); rings.append(P[i] + q[:, :1] * R + q[:, 1:] * B)
    s.loft(m, rings, col, closed=closed, caps=caps and not loop)


@method
def extrude(s, m, poly, depth, col=None, bev=0.0, n=2, caps=True):
    """Extrude a 2D outline [(x,y)...] from z=0 to z=depth with rounded rims."""
    P = np.asarray(poly, float)
    if 0.5 * np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1]) < 0: P = P[::-1]
    e = unit(np.roll(P, -1, 0) - P); en = np.stack([e[:, 1], -e[:, 0]], 1); vn = unit(en + np.roll(en, 1, 0)); vn = vn / np.maximum((vn * en).sum(1, keepdims=True), 0.5)
    bev = min(bev, depth / 2)
    if bev > 0:
        st = [(bev * (1 - math.sin(a)), bev * (1 - math.cos(a))) for a in np.linspace(0, math.pi / 2, n + 1)]
        st = st + [(i, depth - z) for i, z in st[::-1]]
    else: st = [(0, 0), (0, depth)]
    rings = [np.column_stack([P - vn * i, np.full(len(P), z)]) for i, z in st]
    # split hard corners of the outline
    hard = np.where((en * np.roll(en, 1, 0)).sum(1) < 0.75)[0]
    R = np.array(rings)
    if len(hard):
        for a, b in zip(hard, np.roll(hard, -1)):
            idx = np.arange(a, (b if b > a else b + len(P)) + 1) % len(P); s.loft(m, R[:, idx], col, closed=False)
    else: s.loft(m, R, col)
    if caps:
        Q = P - vn * bev; T = np.array(geo.earclip(Q))
        for z, sg in ((0, -1), (depth, 1)):
            V = np.column_stack([Q, np.full(len(Q), z)]); f = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])[:, 2] * sg
            s.add(m, V, np.tile([0, 0, sg], (len(V), 1)), Q, np.where(f[:, None] < 0, T[:, ::-1], T), col)


@method
def frame2d(s, m, outer, inner, depth, col=None):
    """A flat ring between two outlines of equal length (window frames, bezels), from z=0 to z=depth."""
    O, I = np.asarray(outer, float), np.asarray(inner, float); Z = lambda P, z: np.column_stack([P, np.full(len(P), z)])
    s.loft(m, [Z(O, 0), Z(O, depth)], col); s.loft(m, [Z(O, depth), Z(I, depth)], col); s.loft(m, [Z(I, depth), Z(I, 0)], col)


@method
def turn(s, m, x, y, z, prof, col=None, n=24, smooth=4, **kw):
    """Lathe through a smoothed profile."""
    P = spline(prof, smooth); P[:, 0] = np.maximum(P[:, 0], 0); s.lathe(m, x, y, z, P, col, n=n, sharp=70, **kw)


@method
def surf(s, m, f, nu, nv, col=None, uv=None, double=False, flip=False):
    """Vectorised sheet: f(U, V) -> (X, Y, Z) arrays. `col` may be a function of (U, V) returning (..., 3)."""
    U, Vv = np.meshgrid(np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv + 1)); P = np.stack(np.broadcast_arrays(*f(U, Vv)), -1).astype(float)
    c = np.asarray(col(U, Vv)).reshape(-1, 3) if callable(col) else col
    s.loft(m, P, c, closed=False, uv=uv, double=double, flip=flip)


# ---------------------------------------------------------------- noise and deformation
def _hash(i, seed):
    h = (i[..., 0] * 374761393 + i[..., 1] * 668265263 + i[..., 2] * 2147483647 + seed * 1442695041) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF; return ((h ^ (h >> 16)) & 0xFFFF) / 32767.5 - 1


def noise3(P, seed=0):
    """Smooth value noise in -1..1 at points P."""
    P = np.asarray(P, float); i = np.floor(P).astype(np.int64); t = P - i; t = t * t * (3 - 2 * t); out = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                w = (t[..., 0] if a else 1 - t[..., 0]) * (t[..., 1] if b else 1 - t[..., 1]) * (t[..., 2] if c else 1 - t[..., 2])
                out = out + w * _hash(i + [a, b, c], seed)
    return out


def fbm(P, seed=0, oct=3): return sum(noise3(np.asarray(P) * 2 ** o, seed + o) / 2 ** o for o in range(oct)) / 1.75


@contextmanager
def capture(G):
    """Collect what is built inside, in the current frame. Yields a dict filled on exit: key -> {v,n,uv,c,f}."""
    g0, t0, M0, T0 = G.groups, G.tier_, G.M, G.T; G.groups = {}; G.tier_ = ''; G.M = np.eye(3); G.T = np.zeros(3); out = {}
    try: yield out
    finally:
        got = G.groups; G.groups, G.tier_, G.M, G.T = g0, t0, M0, T0
        for ms in got.values():
            for k, b in ms.items():
                if b.k: out[k] = dict(v=np.concatenate(b.v), n=np.concatenate(b.n), uv=np.concatenate(b.uv), c=np.concatenate(b.c), f=np.concatenate(b.f))


def emit(G, parts):
    """Add captured parts in the current frame."""
    for k, p in parts.items():
        if not len(p['f']): continue
        b = G.buf(k); W = p['v'] @ G.M.T + G.T; N = unit(p['n'] @ G.M.T); F = p['f'][:, ::-1] if np.linalg.det(G.M) < 0 else p['f']
        b.v.append(W); b.n.append(N); b.uv.append(p['uv']); b.c.append(p['c'] if G.tint_ is None else p['c'] * G.tint_); b.f.append(F + b.k); b.k += len(W)


@contextmanager
def warp(G, f, shade=None):
    """Deform everything built inside: f(V, N) -> V'. `shade(V, N, C)` -> C' recolours it. Normals follow the deformation."""
    with capture(G) as parts: yield
    for p in parts.values():
        V, N = p['v'], p['n']; e = 0.004
        t = unit(np.cross(N, np.where(np.abs(N[:, 1:2]) < 0.9, [[0, 1, 0]], [[1, 0, 0]]))); b = np.cross(N, t)
        V2 = f(V, N); n2 = unit(np.cross(f(V + t * e, N) - V2, f(V + b * e, N) - V2))
        p['v'] = V2; p['n'] = np.where(np.linalg.norm(n2, axis=1, keepdims=True) > 0.5, n2, N)
        if shade: p['c'] = np.clip(shade(V2, p['n'], p['c']), 0, 1)
    emit(G, parts)


@contextmanager
def paint(G, shade):
    """Recolour everything built inside: shade(V, N, C) -> C, in the current frame."""
    with capture(G) as parts: yield
    for p in parts.values(): p['c'] = np.clip(shade(p['v'], p['n'], p['c']), 0, 1)
    emit(G, parts)


def dent(amp=0.005, size=0.3, seed=0):
    """Warp function: gentle unevenness."""
    return lambda V, N: V + amp * np.stack([fbm(V / size, seed + 7 * i, 2) for i in range(3)], 1) * 1.6


def grime(y0=0.0, y1=0.6, k=0.4, col=(0.5, 0.45, 0.4), size=0.4, seed=0):
    """Shade function: dirt rising from y0 to y1."""
    def f(V, N, C):
        t = np.clip((y1 - V[:, 1]) / (y1 - y0) + 0.4 * fbm(V / size, seed), 0, 1)[:, None] * k
        return C * (1 - t) + C * np.array(col) * t
    return f


def mottle(k=0.15, size=0.5, seed=0): return lambda V, N, C: C * (1 + k * fbm(V / size, seed))[:, None]


# ---------------------------------------------------------------- soft and broken things
@method
def cushion(s, m, x, y, z, w, h, d, col=None, n=8, pinch=0.5, wrinkle=0.01, seed=0):
    """A stuffed cushion lying flat, standing on y."""
    def f(u, v, sg):
        a, b = u * 2 - 1, v * 2 - 1; e = np.maximum(0, (1 - np.abs(a) ** 3) * (1 - np.abs(b) ** 3)) ** 0.5
        X, Z = a * w / 2 * (1 - 0.08 * pinch * (1 - b * b)), b * d / 2 * (1 - 0.08 * pinch * (1 - a * a))
        Y = h / 2 + sg * h / 2 * e + wrinkle * e * fbm(np.stack([X * 9, Z * 9, X * 0 + sg], -1), seed)
        return x + X, y + Y, z + Z
    s.surf(m, lambda u, v: f(u, 1 - v, 1), n, n, col); s.surf(m, lambda u, v: f(u, v, -1), n, n, col)


@method
def drape(s, m, w, path, col=None, folds=6, depth=0.03, nu=None, nv=16, seed=0, double=False, spread=0.0):
    """Cloth of width `w` (along X) following a side path [(z, y)...] with soft folds: throws, towels, hanging coats.
    Its face looks up while the path runs toward +Z and toward +Z while it runs down."""
    P = spline(path, 6); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    t = np.linspace(0, L[-1], nv + 1); Q = np.stack([np.interp(t, L, P[:, 0]), np.interp(t, L, P[:, 1])], 1); T = unit(np.gradient(Q, axis=0)); Nn = np.stack([-T[:, 1], T[:, 0]], 1)   # left of travel in (z, y): up for a path running toward +Z
    def f(u, v):
        j = np.round(v * nv).astype(int); q, n = Q[j], Nn[j]
        ph = u * folds * TAU + 1.5 * noise3(np.stack([u * 3, v * 2, u * 0], -1), seed)
        o = depth * (0.3 + 0.7 * v) * (np.sin(ph) + 0.4 * np.sin(ph * 2.3 + seed))
        return (u - 0.5) * w * (1 + spread * v), q[..., 1] + n[..., 1] * o, q[..., 0] + n[..., 0] * o
    s.surf(m, f, nu or folds * 5, nv, col, double=double, flip=True)


def blob(r, n=14, jit=0.3, seed=0, sx=1.0, sy=1.0):
    """Irregular closed outline."""
    g = np.random.default_rng(seed); a = np.arange(n) / n * TAU; k = 1 + jit * (g.random(n) * 2 - 1) * 0.6 + jit * 0.6 * np.sin(a * 2 + g.random() * 6) + jit * 0.4 * np.sin(a * 3 + g.random() * 6)
    return np.stack([np.cos(a) * r * k * sx, np.sin(a) * r * k * sy], 1)


@method
def shard(s, m, x, y, z, r, t=0.01, col=None, n=5, seed=None, edge=None):
    """A flat broken chip lying on y."""
    g = np.random.default_rng(seed if seed is not None else s.rng.randrange(1 << 30)); a = np.sort(g.random(n)) * TAU; k = r * (0.5 + 0.7 * g.random(n))
    P = np.stack([x + np.cos(a) * k, z + np.sin(a) * k], 1); s.prism(m, P, y, y + t, col)


@method
def chunk(s, m, x, y, z, r, col=None, sy=0.7, n=7, seed=None, flat=True):
    """A faceted lump of rubble."""
    g = np.random.default_rng(seed if seed is not None else s.rng.randrange(1 << 30))
    i = np.arange(n * 2) + 0.5; ph = np.arccos(1 - 2 * i / (n * 2)); th = i * 2.4 + g.random() * 6
    D = np.stack([np.cos(th) * np.sin(ph), np.cos(ph), np.sin(th) * np.sin(ph)], 1) * (0.7 + 0.5 * g.random((n * 2, 1)))
    D = D * [r, r * sy, r * (0.7 + 0.5 * g.random())]
    V, F = hull(D)
    s.mesh(m, V + [x, y - V[:, 1].min() * 0.8, z], F, col, sharp=20 if flat else None)


def hull(P):
    """Convex hull of a few points."""
    try:
        import bmesh
    except ImportError: raise RuntimeError('hull needs Blender')
    bm = bmesh.new(); vs = [bm.verts.new(p) for p in np.asarray(P).tolist()]
    r = bmesh.ops.convex_hull(bm, input=vs); bmesh.ops.delete(bm, geom=[v for v in r['geom_interior'] + r['geom_unused'] if isinstance(v, bmesh.types.BMVert)], context='VERTS')
    bmesh.ops.triangulate(bm, faces=bm.faces[:]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.verts.index_update(); V = np.array([v.co[:] for v in bm.verts]); F = np.array([[v.index for v in f.verts] for f in bm.faces]); bm.free(); return V, F


# ---------------------------------------------------------------- Blender bridge
# Objects in the bridge keep game axes (Y up), so coordinates read the same on both sides.
def to_blender(build, name='craft', tol=1e-5):
    """Run build(g) on a scratch Geo and return a welded Blender object with one material slot per surface."""
    import bpy, bmesh
    g = Geo(7)
    with capture(g) as parts: build(g)
    me = bpy.data.meshes.new(name); bm = bmesh.new(); uvl = bm.loops.layers.uv.new('UVMap'); cl = bm.loops.layers.float_color.new('Col')
    for i, (k, p) in enumerate(parts.items()):
        mat = bpy.data.materials.get('K:' + k) or bpy.data.materials.new('K:' + k); me.materials.append(mat)
        vs = [bm.verts.new(v) for v in p['v'].tolist()]
        for t in p['f'].tolist():
            try: f = bm.faces.new([vs[j] for j in t])
            except ValueError: continue
            f.material_index = i; f.smooth = True
            for l, j in zip(f.loops, t): l[uvl].uv = p['uv'][j]; l[cl] = (*p['c'][j], 1)
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=tol); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o


def from_bm(bm, m, col=None, name='craft'):
    """A Blender object from a bmesh (game axes), wearing builder material `m`."""
    import bpy
    t = mats.T[m]; me = bpy.data.meshes.new(name); bm.to_mesh(me); me.materials.append(bpy.data.materials.get('K:' + mats.key(m)) or bpy.data.materials.new('K:' + mats.key(m)))
    c = np.array(hexc(col)) * (np.array(hexc(t['tint'])) if t['k'] != 'e' else 1)
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); o['col'] = list(map(float, c)); o['uvs'] = t['size'] or 1.0; return o


def mod(o, kind, **kw):
    md = o.modifiers.new(kind, kind)
    for k, v in kw.items(): setattr(md, k, v)
    return o


def bevel(o, w=0.005, seg=2, angle=40, harden=True): return mod(o, 'BEVEL', width=w, segments=seg, limit_method='ANGLE', angle_limit=math.radians(angle), harden_normals=harden, miter_outer='MITER_ARC')
def subsurf(o, n=2): return mod(o, 'SUBSURF', levels=n, render_levels=n)
def solidify(o, t=0.01, off=-1): return mod(o, 'SOLIDIFY', thickness=t, offset=off)
def decimate(o, ratio): return mod(o, 'DECIMATE', ratio=ratio)
def boolean(o, cutter, op='DIFFERENCE'):
    cutter.hide_render = True; cutter.hide_set(True); return mod(o, 'BOOLEAN', object=cutter, operation=op, solver='EXACT')


def evaluated(o, sharp=40):
    """Evaluated mesh of an object as captured parts."""
    import bpy
    dg = bpy.context.evaluated_depsgraph_get(); dg.update(); e = o.evaluated_get(dg); me = e.to_mesh()
    if not me.has_custom_normals:
        me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool)); me.set_sharp_from_angle(angle=math.radians(sharp))
    me.calc_loop_triangles(); nt = len(me.loop_triangles)
    tl = np.zeros(nt * 3, np.int32); me.loop_triangles.foreach_get('loops', tl); tv = np.zeros(nt * 3, np.int32); me.loop_triangles.foreach_get('vertices', tv)
    mi = np.zeros(nt, np.int32); me.loop_triangles.foreach_get('material_index', mi)
    co = np.zeros(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3).astype(float)
    nl = len(me.loops); no = np.zeros(nl * 3, np.float32); me.corner_normals.foreach_get('vector', no); no = no.reshape(-1, 3).astype(float)
    M = np.array(o.matrix_world); co = co @ M[:3, :3].T + M[:3, 3]; no = unit(no @ M[:3, :3].T)
    V, N = co[tv], no[tl]
    if me.uv_layers: uv = np.zeros(nl * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', uv); UV = uv.reshape(-1, 2)[tl].astype(float)
    else:
        fn = np.repeat(np.cross(V[1::3] - V[0::3], V[2::3] - V[0::3]), 3, 0); ax = np.argmax(np.abs(fn), 1)
        UV = np.where(ax[:, None] == 0, V[:, [2, 1]], np.where(ax[:, None] == 1, V[:, [0, 2]], V[:, [0, 1]])) / o.get('uvs', 1.0)
    ca = me.color_attributes.get('Col')
    if ca and ca.domain == 'CORNER': c = np.zeros(nl * 4, np.float32); ca.data.foreach_get('color', c); Cc = c.reshape(-1, 4)[tl, :3].astype(float)
    else: Cc = np.tile(np.array(o.get('col', [1, 1, 1])), (len(V), 1))
    out = {}
    for i, slot in enumerate(me.materials):
        sel = np.repeat(mi == i, 3)
        if not sel.any() or slot is None: continue
        A = np.concatenate([V[sel], N[sel], UV[sel], Cc[sel]], 1); _, idx, inv = np.unique(np.round(A, 5), axis=0, return_index=True, return_inverse=True); A = A[idx]
        out[slot.name[2:]] = dict(v=A[:, :3], n=A[:, 3:6], uv=A[:, 6:8], c=A[:, 8:11], f=inv.reshape(-1, 3))
    e.to_mesh_clear(); return out


def discard(*objs):
    import bpy
    for o in objs:
        me = o.data; bpy.data.objects.remove(o); bpy.data.meshes.remove(me)


def from_blender(G, o, sharp=40, keep=False):
    """Add an object's evaluated mesh to G and discard it. Returns the parts, which `emit` can place again."""
    parts = evaluated(o, sharp)
    if G is not None: emit(G, parts)
    if not keep: discard(o)
    return parts


_memo = {}
def once(key, make):
    """Build a costly prop once: parts = craft.once('chair', lambda: ...); craft.emit(G, parts)."""
    if key not in _memo: _memo[key] = make()
    return _memo[key]


def proto(build, seed=3):
    """Capture a builder's output for reuse with `emit`."""
    g = Geo(seed)
    with capture(g) as parts: build(g)
    return parts


def instance(G, key, make, col=None):
    """Place one more copy of a shared mesh in the current frame. `make(g)` builds it once, in its own space.
    Saves file size for many copies of a heavy prop; each `key` costs a draw call per material, so use it
    for dozens of copies. `col` tints this copy."""
    import json
    I = G.__dict__.setdefault('inst', {}); grp = G.group + '@' + G.tier_ if G.tier_ else G.group
    name = f'i_{key}'
    if name not in I:
        g = Geo(11); make(g)
        for sub, ms in g.groups.items(): G.groups[name + ('@' + sub.partition('@')[2] if '@' in sub else '')] = ms
        I[name] = {}
    c = np.array(hexc(col)) * (1 if G.tint_ is None else G.tint_)
    I[name].setdefault(grp, []).append([round(float(v), 4) for v in (*G.M.T.ravel(), *G.T, *c)])
    if len(I) == 1 and sum(map(len, I[name].values())) == 1: G.done.append(lambda S: _instances(G, S))


def _instances(G, S):
    import json
    for name, by in G.inst.items():
        G.meta[name] = {'inst': json.dumps(by, separators=(',', ':'))}


def lods(G, build):
    """Run build(hi) once for each class of device. Inside, G.q(hi, lo) picks a value and G.hi tells which."""
    if G.tier_: build(G.tier_ == 'hi'); return
    st = G.rng.getstate()
    for t in ('hi', 'lo'):
        G.rng.setstate(st)
        with G.tier(t): build(t == 'hi')


Geo.hi = property(lambda s: s.tier_ != 'lo')
Geo.q = lambda s, a, b: b if s.tier_ == 'lo' else a
Geo.seg = lambda s, n: max(5, round(n * (0.4 if s.tier_ == 'lo' else 0.75)))


def lod_item(*names):
    """Register a layout item builder that is run for both classes of device."""
    from props import P
    def deco(f):
        for n in names: P[n] = lambda G, w, h, d, o: lods(G, lambda hi: f(G, w, h, d, o))
        return f
    return deco


@method
def bx(s, m, x, y, z, w, h, d, col=None, r=0.006, skip=''):
    """Rounded box on high tiers, chamfered elsewhere."""
    if s.tier_ == 'lo': s.box(m, x, y, z, w, h, d, col, bev=r if r >= 0.02 else 0, skip=skip)
    elif r < 0.012 or max(w, h, d) < 0.12: s.box(m, x, y, z, w, h, d, col, bev=r, skip=skip)
    else: s.rbox(m, x, y, z, w, h, d, col, r=r, n=2, skip=skip)


@method
def card(s, m, uv, x, y, z, w, h, col=None):
    """Upright picture from a sheet, centred at x, y, facing +Z."""
    s.panel(m, x, y, z, w, h, col, uv)


@method
def wrap(s, m, uv, x, y, z, r, h, col=None, n=16, a0=0.0, a1=TAU, r2=None):
    """A picture from a sheet wrapped round a cylinder."""
    r2 = r if r2 is None else r2; a = np.linspace(a0, a1, n + 1); c, sn = np.sin(a), np.cos(a)
    V = np.concatenate([np.stack([x + c * r, np.full(n + 1, y), z + sn * r], 1), np.stack([x + c * r2, np.full(n + 1, y + h), z + sn * r2], 1)])
    N = np.tile(np.stack([c, np.zeros(n + 1), sn], 1), (2, 1)); u = np.linspace(uv[0], uv[2], n + 1)
    s.add(m, V, N, np.concatenate([np.stack([u, np.full(n + 1, uv[1])], 1), np.stack([u, np.full(n + 1, uv[3])], 1)]), grid_faces(n, 1), col)


@method
def carton(s, m, uv, x, y, z, w, h, d, side='paper', col=None, scol=None):
    """A printed box: picture front and back."""
    s.box(side, x, y, z, w, h, d, scol, skip='ns')
    s.panel(m, x, y + h / 2, z + d / 2, w, h, col, uv)
    with s.at(x, 0, z, ry=math.pi): s.panel(m, 0, y + h / 2, d / 2, w, h, col, uv)
