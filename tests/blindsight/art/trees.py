"""Trees and undergrowth: recursive branching dressed with the cards rendered by foliage.py."""
import math
import numpy as np
from geo import norm, hexc

T = dict(oak=0, maple=1, grass=2, fern=3)
UP = np.array([0, 1., 0])


def tile_uv(i):
    if isinstance(i, str): i = T[i]
    u, v = (i % 2) / 2, 1 - (i // 2 + 1) / 2
    return (u + 0.005, v + 0.005, u + 0.495, v + 0.495)


class Cards:
    def __init__(s): s.V, s.T, s.U, s.N, s.C = [], [], [], [], []
    def add(s, V, tile, N, C, flip=False):
        u0, v0, u1, v1 = tile_uv(tile)
        if flip: u0, u1 = u1, u0
        k = len(s.V); s.V += list(V); s.T += [[k, k + 1, k + 2], [k, k + 2, k + 3]]; s.U += [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]
        s.N += list(np.broadcast_to(N, (4, 3))); s.C += list(np.broadcast_to(C, (4, 3)))
    def strip(s, rows, tile, N, C):
        """rows: [(left, right)] from root to tip."""
        u0, v0, u1, v1 = tile_uv(tile); k = len(s.V); n = len(rows)
        for i, (a, b) in enumerate(rows):
            v = v0 + (v1 - v0) * i / (n - 1); s.V += [a, b]; s.U += [[u0, v], [u1, v]]; s.N += [N[i], N[i]]; s.C += [C[i], C[i]]
            if i: j = k + i * 2; s.T += [[j - 2, j - 1, j + 1], [j - 2, j + 1, j]]
    def emit(s, m):
        if s.V: m.raw((np.array(s.V), np.array(s.T), np.array(s.U)), 'leaf', uv='keep', nrm=np.array(s.N), cols=np.clip(np.array(s.C), 0, 1))


def grow(r, p, d, L, n=5, pull=0.2, wob=0.12):
    pts = [np.asarray(p, float)]; d = norm(np.asarray(d, float))
    for _ in range(n):
        d = norm(d + UP * pull / n * 2 + r.normal(0, wob, 3)); pts.append(pts[-1] + d * L / n)
    return np.array(pts)


def along(pts, t):
    x = min(t, 0.999) * (len(pts) - 1); i = int(x); return pts[i] + (pts[i + 1] - pts[i]) * (x - i), norm(pts[i + 1] - pts[i])


def clump(c, r, p, out, size, tile, shade, col, k=2):
    """Crossed cards of leaves around p, lit as part of one rounded crown."""
    for j in range(k):
        f = norm(out * 0.8 + r.normal(0, 0.9, 3)); a = norm(np.cross(f, r.normal(0, 1, 3))); b = np.cross(f, a); s = size * r.uniform(0.8, 1.2) / 2
        q = p + r.normal(0, s * 0.25, 3); V = [q - a * s - b * s, q + a * s - b * s, q + a * s + b * s, q - a * s + b * s]
        N = [norm(out + (v - q) / s * 0.45 + UP * 0.35) for v in V]
        g = shade * r.uniform(0.85, 1.1); c.add(V, tile, N, np.asarray(col) * g * r.uniform(0.95, 1.05, 3), r.random() < 0.5)


def broadleaf(m, h, spread, tile, seed, n=120, size=2.0, bark='#c8b8a8', col=(1, 1, 1), limbs=7, fork=0.3, pull=0.5, mat='bark', girth=0.035, droop=0.0, lod=1.0, bare=False):
    r = np.random.default_rng(seed); tr = h * girth; c = Cards()
    trunk = grow(r, (0, -0.5, 0), (r.normal(0, .05), 1, r.normal(0, .05)), h * 0.72, 7, 0.3, 0.06)
    rad = np.array([1.7, 1.1, 0.95, 0.85, 0.7, 0.55, 0.35, 0.12]) * tr
    if lod == 1: m.tube(trunk, rad, mat, bark, 18, caps=False, n=14)
    else: m.tube(trunk, rad, mat, bark, 6, caps=False)
    if lod == 1:
        for i in range(5):  # root flare
            a = i * 1.26 + r.uniform(0, .5); d = np.array([math.cos(a), 0, math.sin(a)])
            m.tube([d * tr * 0.3 + UP * tr * 1.6, d * tr * 1.3 + UP * tr * 0.3, d * tr * 2.6 - UP * 0.2], [tr * .5, tr * .35, tr * .1], mat, bark, 8, caps=False, n=5)
        q = np.random.default_rng(seed + 500)
        for i in range(3):  # burls and the stubs of lost limbs break the line of the trunk
            p, _ = along(trunk, q.uniform(0.12, 0.3)); a = q.uniform(0, 6.28); d = np.array([math.cos(a), 0.35, math.sin(a)])
            if i == 0: m.tube([p + d * tr * 0.5, p + d * tr * 1.5 + UP * tr * 0.3], [tr * .28, tr * .16], mat, bark, 7)
            else: m.ball(p + d * tr * 0.85, (tr * .32, tr * .42, tr * .32), mat, bark, 10, bump=0.2, seed=seed + i)
    centre = np.array([0, h * (fork + 1) / 2 + h * 0.05, 0]); ext = np.array([spread * 1.15, h * (1 - fork) / 2, spread * 1.15])
    spots = []
    for i in range(limbs):
        t = fork / 0.72 + (0.95 - fork / 0.72) * (i + r.random() * 0.6) / limbs
        p, _ = along(trunk, t); a = i * 2.4 + r.uniform(-.4, .4); u = i / limbs
        L = spread * (1.25 - 0.55 * u) * r.uniform(0.85, 1.15)
        limb = grow(r, p, (math.cos(a), 0.45 + 0.9 * u, math.sin(a)), L, 5, pull - droop, 0.1); w = tr * (0.5 - 0.25 * u)
        m.tube(limb, np.linspace(w, w * 0.15, 6), mat, bark, 9 if lod == 1 else 4, caps=False)
        spots.append((limb[-1], 1.0))
        for j in range(4 if lod == 1 else 2):
            q, e = along(limb, 0.35 + 0.17 * j * (1 if lod == 1 else 2)); sd = norm(np.cross(e, UP)) * (1 if j % 2 else -1)
            tw = grow(r, q, e + sd * 0.9 + UP * r.uniform(0, .6), L * r.uniform(0.4, 0.6), 3, pull * 0.6 - droop, 0.15)
            if lod == 1 or bare: m.tube(tw, np.linspace(w * 0.4, w * 0.08, 4), mat, bark, 4, caps=False)
            spots += [(tw[-1], 1.0), (tw[2], 0.8)]
            if bare:
                for _k in range(2):
                    q2, e2 = along(tw, r.uniform(.5, 1)); m.tube(grow(r, q2, e2 + r.normal(0, .6, 3), L * .3, 2, .4, .2), [w * .15, w * .1, w * .04], mat, bark, 3, caps=False)
    spots.append((trunk[-1] + UP * 0.5, 1.0))
    if bare:
        for p, _ in spots:
            o = norm((p - centre) * [1, 0.5, 1] + UP * 0.6); b = norm(o + UP * 0.5); a = norm(np.cross(b, r.normal(0, 1, 3))); s = size * r.uniform(.8, 1.2)
            q = p - b * s * 0.3; c.add([q - a * s / 2, q + a * s / 2, q + a * s / 2 + b * s, q - a * s / 2 + b * s], tile, norm(o + UP), np.asarray(col))
    else:
        per = max(1, round(n / len(spots)))
        for p, k in spots:
            o = (p - centre) / ext; depth = np.linalg.norm(o); out = norm(o + 1e-6)
            shade = np.clip(0.45 + 0.55 * depth + 0.15 * o[1], 0.4, 1.05)
            clump(c, r, p, out, size * (0.85 + 0.15 * k), tile, shade, col, per)
    c.emit(m); m.bake = dict(rays=6)
    return spots


def crown(m, c0, rad, tile, n, size, seed, col=(1, 1, 1)):
    r = np.random.default_rng(seed); c = Cards(); c0 = np.asarray(c0, float); rad = np.asarray(rad, float)
    for _ in range(n):
        d = norm(r.normal(size=3)); d[1] = d[1] * 0.8 + 0.2; d = norm(d); k = r.uniform(0.6, 1.0)
        clump(c, r, c0 + d * rad * k, d, size, tile, np.clip(0.3 + 0.6 * k + 0.2 * d[1], .4, 1.05), col, 1)
    c.emit(m)


def tuft(m, tile, n=3, s=0.8, col=(1, 1, 1), lean=0.15, at=None):
    c = Cards(); col = hexc(col) if isinstance(col, str) else np.asarray(col, float)
    for i in range(n):
        a = i * math.pi / n; d = np.array([math.cos(a), 0, math.sin(a)]) * s / 2; o = np.array([-d[2], 0, d[0]]) * lean * (1 if i % 2 else -1)
        b = np.asarray(at if at is not None else (0, 0, 0), float)
        c.add([b - d, b + d, b + d + UP * s + o, b - d + UP * s + o], tile, norm([0, 1, 0.05]), [col * .7, col * .7, col, col], i % 2 == 1)
    c.emit(m)
    if at is None: m.bake = dict(ground=False)


def shrub(m, tile, seed, rad=(1.0, 0.8, 1.0), n=26, size=1.1, col=(1, 1, 1)):
    r = np.random.default_rng(seed)
    for i in range(5):
        a = i * 1.3; m.tube([(0, -0.1, 0), (math.cos(a) * rad[0] * .5, rad[1] * 1.1, math.sin(a) * rad[2] * .5)], [0.04, 0.01], 'bark', '#b0a090', 3, caps=False)
    crown(m, (0, rad[1] * 0.85, 0), rad, tile, n, size, seed, col); m.bake = dict(rays=4)
