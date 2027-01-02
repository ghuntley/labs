# Landscape and garden helpers: layered terrain, hedges, boats, drawn pictures.
import math, random, hashlib, inspect
import numpy as np
from town import *
from town import api, LK, lc, two, vaultprof, PROF, facing, centre
from lib_nature import Cards, leafm, limb, fronds
from lib_late import crag
from gentex import pnoise, blur, sstep, mix, col


def drawn(name, f, aspect=1.0):
    """Register a picture drawn by f() -> dict(c=, o=, r=). Cached by its source."""
    try: src = inspect.getsource(f)
    except Exception: src = repr(f)
    n = f'{name}_{hashlib.md5(src.encode()).hexdigest()[:6]}'
    art.CAT[n] = (f, aspect); return n


def sm(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


@api
def layered(s, x0, z0, x1, z1, f, layers, n=64, nz=None, lmk=1.0, lit='lm', xs=None, zs=None):
    """Terrain split between materials. layers: [(mat, mask(x, z) -> 0..1), ..., (mat, None)].
    Each triangle goes to the first layer whose mask, jittered, exceeds one half."""
    nz = nz or n
    xs = np.linspace(x0, x1, n + 1) if xs is None else np.asarray(xs); zs = np.linspace(z1, z0, nz + 1) if zs is None else np.asarray(zs)[::-1]
    X, Z = np.meshgrid(xs, zs); Y = f(X, Z) + 0 * X
    m = grid(np.stack([X, Y, Z], -1), np.stack([X, -Z], -1))
    C = m.P[m.I].mean(1); left = np.ones(len(C), bool); j = (noise2(C[:, 0] * 1.3, C[:, 2] * 1.3, 77) - 0.5) * 1.2
    with s.mode(lmk=lmk):
        for mat, mask in layers:
            k = left & ((np.asarray(mask(C[:, 0], C[:, 2])) + j > 0.5) if mask is not None else True)
            left = left & ~k
            if k.any():
                u, inv = np.unique(m.I[k], return_inverse=True); s.add(M(mat), Mesh(m.P[u], m.N[u], m.UV[u], inv.reshape(-1, 3)), lit=lit)
    return m


def spread(c, half, far, n=60, m=30):
    """Sample positions dense within `half` of c and stretching out to `far`."""
    a = np.linspace(-half, half, n + 1); t = np.geomspace(1, far / half, m + 1)[1:] * half
    return c + np.r_[-t[::-1], a, t]


@api
def ribbon(s, mat, pts, w, f, lift=0.03, n=4, k=6, lit='lm', wob=0.15):
    """A strip laid over terrain along a path of (x, z)."""
    P = spline([(p[0], 0, p[1]) for p in pts], k)[:, [0, 2]]
    d = np.gradient(P, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True); nrm = np.c_[-d[:, 1], d[:, 0]]
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    ww = (w if np.isscalar(w) else np.interp(np.linspace(0, 1, len(P)), np.linspace(0, 1, len(w)), w)) * (1 + wob * (noise2(L * 0.4, L * 0, 9) - 0.5) * 3)
    ww = np.broadcast_to(ww, L.shape)
    u = np.linspace(-0.5, 0.5, n + 1)
    Q = P[:, None] + nrm[:, None] * (u[None, :, None] * ww[:, None, None])
    Y = f(Q[..., 0], Q[..., 1]) + lift - (np.abs(u) * 2) ** 4 * lift * 2.5
    G = np.stack([Q[..., 0], Y, Q[..., 1]], -1)
    m = grid(G, np.stack([G[..., 0], -G[..., 2]], -1))
    if m.N[:, 1].mean() < 0: m = m.flip()
    s.add(M(mat), m, lit=lit); return P


def pathdist(P, x, z):
    """Distance from points to a polyline."""
    x, z = np.broadcast_arrays(np.asarray(x, float), np.asarray(z, float)); best = np.full(x.shape, 1e9)
    for a, b in zip(P[:-1], P[1:]):
        d = b - a; t = np.clip(((x - a[0]) * d[0] + (z - a[1]) * d[1]) / max(d @ d, 1e-9), 0, 1)
        best = np.minimum(best, np.hypot(x - a[0] - t * d[0], z - a[1] - t * d[1]))
    return best


def curve(pts, k=6): return spline([(p[0], 0, p[1]) for p in pts], k)[:, [0, 2]]


_cards = {}
def flush(s):
    """Emit the leaf cards gathered by hedge() and friends."""
    for key, (mat, cs) in _cards.pop(id(s), {}).items(): cs.done(s, mat)


def cards(s, leaf='hedge', tint='#ffffff'):
    d = _cards.setdefault(id(s), {})
    if (leaf, tint) not in d: d[(leaf, tint)] = (leafm(leaf, tint), Cards(s.R))
    return d[(leaf, tint)][1]


@api
def hedgebox(s, x0, z0, x1, z1, h=2.0, y=0.0, dens=5.0, leaf='hedge', tint='#c8d8b8', core=None, size=0.75):
    """A clipped hedge filling the rectangle."""
    R = s.R; w, d = x1 - x0, z1 - z0; core = core or Mat('hedgecore')
    s.box(core, x0 + 0.1, y, z0 + 0.1, x1 - 0.1, y + h - 0.1, z1 - 0.1, 0.12, skip='y', lit='vl')
    cs = cards(s, leaf, tint); cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
    def put(px, py, pz, nx, ny, nz):
        p = A((px, py, pz)); n = A((nx, ny, nz)); c = p - n * 1.0 - A((0, 0.5, 0))
        cs.add(p + n * R.uniform(-0.02, 0.06), size * R.uniform(0.8, 1.2), c, face=norm(n + A([R.uniform(-0.45, 0.45) for _ in range(3)])), shade=0.6 + 0.4 * (py - y) / h)
    for _ in range(int(w * d * dens)): put(R.uniform(x0, x1), y + h - 0.08, R.uniform(z0, z1), 0, 1, 0)
    for _ in range(int(w * h * dens)):
        put(R.uniform(x0, x1), y + R.uniform(0.2, h), z0 + 0.08, 0, 0, -1); put(R.uniform(x0, x1), y + R.uniform(0.2, h), z1 - 0.08, 0, 0, 1)
    for _ in range(int(d * h * dens)):
        put(x0 + 0.08, y + R.uniform(0.2, h), R.uniform(z0, z1), -1, 0, 0); put(x1 - 0.08, y + R.uniform(0.2, h), R.uniform(z0, z1), 1, 0, 0)


@api
def topiary(s, x, y, z, r=0.5, sy=1.0, leaf='hedge', tint='#c8d8b8'):
    s.ball(Mat('hedgecore'), x, y, z, r * 0.85, 10, sy=sy); cs = cards(s, leaf, tint)
    for _ in range(int(30 + r * 40)):
        d = norm([s.R.gauss(0, 1) for _ in range(3)]); cs.add(A((x, y, z)) + d * r * 0.9 * A((1, sy, 1)), r * 0.9, (x, y - r * 0.3, z))


@api
def climber(s, x, y, w, h, leaf='bougain', n=40, tint='#ffffff', z=0.15):
    """Flowering creeper over the current wall."""
    cs = cards(s, leaf, tint); R = s.R
    for _ in range(n):
        a, b = R.gauss(0, w / 4), R.gauss(0, h / 4); p = s.w(x + a, y + b, z + R.uniform(0, 0.25)); o = s.wd(0, 0, 1)
        cs.add(p, R.uniform(0.6, 1.0), p - o - A((0, 0.3, 0)), face=norm(o + A([R.uniform(-0.5, 0.5) for _ in range(3)])))


@api
def stoneurn(s, x, z, y=0.0, k=1.0, mat=None, plant='kentia'):
    m = mat or Mat('render', '#d8ccb4')
    with s.at(x, y, z, sc=k):
        s.cb(m, 0, 0, 0, 0.7, 0.9, 0.7, 0.02); s.cb(m, 0, 0.9, 0, 0.82, 0.1, 0.82, 0.02); s.cb(m, 0, 0, 0, 0.8, 0.15, 0.8, 0.02)
        s.lathe(m, 0, 1.0, 0, [(0.2, 0), (0.2, 0.06), (0.1, 0.12), (0.09, 0.22), (0.3, 0.35), (0.42, 0.6), (0.4, 0.75), (0.46, 0.8), (0.46, 0.85), (0.38, 0.85), (0.36, 0.78)], 16)
        s.add(Mat('soil'), disc(0.37, 12), T(0, 1.79, 0))
        if plant: s.put(plant, 0, 1.78, 0, s.R.uniform(0, 6), 0.8)


@api
def boat(s, x, z, ry=0.0, L=5.0, y=0.0, c='#e8e4d8', trim='#2a5a8a', mast=0.0, roll=0.0, sail=False):
    """A wooden hull along local z, bow toward +z."""
    W = L * 0.17; D = L * 0.14
    with s.at(x, y, z, ry, rz=roll):
        t, a = np.meshgrid(np.linspace(0, 1, 13), np.linspace(-1, 1, 9), indexing='ij')
        wid = W * np.sin(np.clip(t * 0.85 + 0.15, 0, 1) * PI) ** 0.7 * (1 - t ** 6 * 0.9) + 0.01
        sheer = D * (0.55 + 0.35 * (2 * t - 0.8) ** 2); keel = -D * 0.45 * np.sin(t * PI) ** 0.5
        X = wid * np.sin(a * PI / 2); Y = keel + (sheer - keel) * (1 - np.cos(a * PI / 2)) ** 1.2; Z = (t - 0.5) * L
        G = np.stack([X, Y, Z], -1); m = grid(G)
        if m.N[:, 1].mean() > 0: m = m.flip()
        s.add(paint(c, 0.4), m, lit='vl'); s.add(Mat('planks', '#a08060'), m.flip(), lit='vl')
        for i in (0, -1): s.tube(paint(trim, 0.4), G[:, i], L * 0.012, 5)
        s.mesh(paint(c, 0.4), G[0], [list(range(9))]); s.mesh(paint(c, 0.4), G[0], [list(range(9))[::-1]])
        for q in (3, 6, 9): s.cb(wood('#8a6848'), 0, D * 0.25, G[q, 0, 2], wid[q, 0] * 1.8, 0.04, L * 0.06, 0)
        if mast:
            s.cyl(wood('#8a6848'), 0, 0, L * 0.1, L * 0.012, mast, 8, r2=L * 0.006)
            s.rod(wood('#8a6848'), (0, D + L * 0.1, L * 0.1), (0, D + L * 0.12, -L * 0.38), L * 0.008, 5)
            for p in ((0, D * 0.9, L * 0.48), (0, D * 0.7, -L * 0.48), (W, D * 0.6, 0), (-W, D * 0.6, 0)): s.rod(iron('#404040'), p, (0, mast * 0.95, L * 0.1), max(0.01, L * 0.0015), 3, caps=False)
            if sail:
                s.mesh(cloth('#f0ead8', 'canvascloth'), [(0, D + L * 0.12, L * 0.09), (0, mast * 0.95, L * 0.09), (L * 0.03, D + L * 0.14, -L * 0.36)], [(0, 1, 2)])
                s.mesh(cloth('#f0ead8', 'canvascloth'), [(0, D + L * 0.1, L * 0.46), (0, mast * 0.8, L * 0.14), (L * 0.03, D + L * 0.12, L * 0.14)], [(0, 1, 2)])
            else: s.rod(cloth('#c8b898', 'canvascloth'), (0, D + L * 0.13, L * 0.08), (0, D + L * 0.14, -L * 0.36), L * 0.02, 6, r2=L * 0.01)
            if L > 7: s.cb(paint('#e0d8c8', 0.4), 0, D * 0.4, -L * 0.05, W * 1.1, D * 0.6, L * 0.3, 0.05)


@api
def farhill(s, mat, cx, cz, rx, rz, h, y=0.0, n=24, seed=1, lit='far', uvs=1.0):
    """A distant hill. Returns its height function."""
    def f(X, Z):
        r = np.hypot((X - cx) / rx, (Z - cz) / rz); k = noise2(X / rx * 2.5 + seed, Z / rz * 2.5, seed, 5)
        ridge = 1 - np.abs(noise2(X / rx * 4, Z / rz * 4 + seed, seed + 1, 3) * 2 - 1)
        return y + h * np.clip(1 - r, 0, 1) ** 1.1 * (0.3 + 1.1 * k + 0.35 * ridge) - h * 0.05
    u, v = np.meshgrid(np.linspace(-1, 1, n + 1), np.linspace(1, -1, n + 1)); X, Z = cx + u * rx, cz + v * rz
    s.add(M(mat), grid(np.stack([X, f(X, Z), Z], -1), np.stack([X, -Z], -1) * uvs), lit=lit)
    return lambda x, z: float(f(np.asarray(x, float), np.asarray(z, float)))


@api
def towel(s, x, y, z, ry, c='#b04a3a', w=0.9, d=1.8):
    u, v = np.meshgrid(np.linspace(-w / 2, w / 2, 7), np.linspace(d / 2, -d / 2, 11))
    Y = 0.012 + np.maximum(0, noise2(u * 4 + x, v * 4 + z, 3) - 0.45) * 0.15
    s.add(cloth(c, 'stripes'), grid(np.stack([u, Y, v], -1)), xf(x, y, z, ry), lit='vl')


@api
def balus(s, mat, a, b, h=0.95, y=0.0, gap=0.32, cheap=False):
    """A stone balustrade, lighter than `balustrade`."""
    a, b = A(a), A(b); L = float(np.linalg.norm(b - a)); n = max(1, int(L / gap)); k = h / 0.95
    s.beam(mat, (a[0], y + h - 0.06, a[1]), (b[0], y + h - 0.06, b[1]), 0.26, 0.12, 0); s.beam(mat, (a[0], y + 0.07, a[1]), (b[0], y + 0.07, b[1]), 0.24, 0.14, 0)
    m = lathe([(0.06, 0), (0.1, 0.2 * k), (0.045, 0.5 * k), (0.07, h - 0.26)] if cheap else [(0.075, 0), (0.05, 0.08), (0.1, 0.25 * k), (0.05, 0.52 * k), (0.075, h - 0.26)], 5 if cheap else 7, angle=80)
    s.add(mat, join([m.xf(T(*(lambda p: (p[0], y + 0.14, p[1]))(a + (b - a) * (i + 0.5) / n))) for i in range(n)]), lit='vl')
    for i in range(int(L / 4) + 1):
        p = a + (b - a) * i / max(1, int(L / 4)); s.cb(mat, p[0], y, p[1], 0.32, h + 0.04, 0.32, 0)
