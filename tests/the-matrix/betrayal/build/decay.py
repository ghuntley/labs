"""Ruin and building-site clutter shared by the areas: heaps of rubble, broken lath, hanging cables,
holes torn in plaster and dust sheets. Builders read G.q, so call them inside craft.lods."""
import math
import numpy as np
import craft
from craft import spline, circle, fbm, noise3, rrect
from geo import hexc

TAU = math.tau


def lump(G, m, r, col=None, sy=0.6, seed=0):
    """One of a few shared rubble shapes."""
    k = seed % 6
    def make():
        g = np.random.default_rng(100 + k); i = np.arange(12) + 0.5; ph = np.arccos(1 - 2 * i / 12); th = i * 2.4 + g.random() * 6
        D = np.stack([np.cos(th) * np.sin(ph), np.cos(ph), np.sin(th) * np.sin(ph)], 1) * (0.7 + 0.5 * g.random((12, 1)))
        V, F = craft.hull(D * [1, 1, 0.7 + 0.4 * g.random()])
        V2, N, F2, _ = craft.split_normals(V, F, 25); return V2, N, F2
    V, N, F = craft.once(('lump', k), make)
    G.add(m, V * [r, r * sy, r], craft.unit(N / [1, sy, 1]), V[:, [0, 2]] * r + V[:, [1, 1]] * r * 0.5 + k, F, col)


def lath(G, a, b, w=0.035, t=0.008, m='timber', col=None, broken=True):
    """A strip of lath from a to b, splintered at the far end."""
    a, b = np.array(a, float), np.array(b, float); d = b - a; L = np.linalg.norm(d)
    if L < 1e-3: return
    z = d / L; up = np.array([0, 1.0, 0]) if abs(z[1]) < 0.9 else np.array([1.0, 0, 0])
    x = craft.unit(np.cross(up, z)); y = np.cross(z, x)
    with G.frame(np.stack([x, y, z], 1), a):
        if broken and G.hi:
            e = [L * G.r(0.84, 0.97) for _ in range(3)]
            G.prism(m, [(-w / 2, 0), (-w / 2, e[0]), (-w * 0.2, L), (0, e[1] * 0.97), (w * 0.25, L * 0.98), (w / 2, e[2]), (w / 2, 0)], -t / 2, t / 2, col)
        else: G.ext(m, -w / 2, -t / 2, 0, w / 2, t / 2, L, col)


def heap(G, w, h, d, m='hotel_rubble', chip='rubble', n=40, bricks=0.1, laths=4, seed=0, col=None):
    """A mound of fallen plaster with loose chips, bricks and lath."""
    k = G.q(14, 7)
    def top(x, z):
        q = np.sqrt((x / (w / 2)) ** 2 + (z / (d / 2)) ** 2)
        return np.maximum(0, 1 - q ** 1.6) * h * (1 + 0.5 * fbm(np.stack(np.broadcast_arrays(x * 3, z * 3, x * 0 + seed), -1), seed))
    G.surf(m, lambda u, v: ((u - .5) * w, top((u - .5) * w, (.5 - v) * d) - 0.01, (.5 - v) * d), k, k, col)
    for i in range(G.q(n, n // 3)):
        a, q = G.r(0, TAU), G.r() ** 0.7 * 1.1; x, z = math.cos(a) * q * w / 2, math.sin(a) * q * d / 2; y = float(top(np.array(x), np.array(z)))
        with G.at(x, y, z, ry=G.r(0, 6), rx=G.r(-.5, .5), rz=G.r(-.5, .5)):
            if G.r() < bricks: G.box('brick', 0, -0.02, 0, G.r(0.1, 0.21), 0.065, 0.1, G.r(0.6, 0.95), bev=0.006)
            else: lump(G, chip, G.r(0.025, 0.09) * (0.7 + h), G.r(0.6, 1.0), G.r(0.3, 0.7), i)
    for i in range(G.q(laths, max(1, laths // 2))):
        a = G.r(0, TAU); L = G.r(0.4, 0.9) * min(1.2, w); x, z = G.r(-.2, .2) * w, G.r(-.2, .2) * d
        lath(G, (x - math.cos(a) * L / 2, 0.02, z - math.sin(a) * L / 2), (x + math.cos(a) * L / 2, h * G.r(0.6, 1.3), z + math.sin(a) * L / 2), col=G.r(0.6, 1))


def coil(G, r=0.22, turns=5, col='#b8481e', th=0.011, seed=0, lead=None, m='satin'):
    """A loose coil of cable lying on the floor, with an optional lead running off through `lead` points."""
    n = G.q(18, 9) * turns; t = np.linspace(0, turns * TAU, n); g = np.random.default_rng(seed); p = g.random(4) * 6
    R = r * (1 + 0.18 * np.sin(t * 0.7 + p[0]) + 0.08 * np.sin(t * 1.9 + p[1]))
    P = np.stack([np.cos(t) * R + 0.05 * np.sin(t * 0.4 + p[2]), th + 0.006 * t / 3 + 0.012 * np.abs(np.sin(t * 1.3 + p[3])), np.sin(t) * R * 0.85], 1)
    if lead is not None: P = np.concatenate([P, spline([P[-1], *lead], G.q(8, 4))[1:]])
    G.tube(m, P, th, col, n=G.q(6, 4), cap=False)


def cord(G, pts, th=0.01, col='#2a2a2a', m='satin', wob=0.0, seed=0):
    P = spline(pts, G.q(8, 4))
    if wob: P = P + wob * np.stack([noise3(P * 4 + i * 9, seed) for i in range(3)], 1)
    G.tube(m, P, th, col, n=G.q(6, 4), cap=False)


def hang(G, a, b, drop, th=0.01, col='#2a2a2a'):
    G.tube('satin', craft.sag(a, b, drop, G.q(14, 7)), th, col, n=G.q(5, 4), cap=False)


def torn(G, w, h, back='lath', lip='plaster_dirty', col=None, seed=0, depth=0.025, studs=True, strips=6):
    """A ragged hole in plaster on the wall plane, showing lath behind. The lip stands proud of the wall."""
    g = np.random.default_rng(seed); n = G.q(28, 14)
    a = np.arange(n) / n * TAU
    k = 1 + 0.22 * np.sin(a * 2 + g.random() * 6) + 0.12 * np.sin(a * 5 + g.random() * 6) + (g.random(n) - 0.5) * 0.22
    I = np.stack([np.cos(a) * w / 2 * k, np.sin(a) * h / 2 * k], 1)
    O = I * (1.12 + 0.1 * g.random((n, 1))) + np.stack([np.cos(a), np.sin(a)], 1) * 0.03
    Z = lambda P, z: np.column_stack([P, np.full(n, z)])
    c = np.zeros(3) + [0, 0, 0.004]; i = np.arange(n)
    V = np.concatenate([[c], Z(I, 0.004)]); G.add(back, V, np.tile([0, 0, 1.0], (n + 1, 1)), V[:, :2], np.stack([np.zeros(n, int), i + 1, (i + 1) % n + 1], 1), 0.75 if back == 'lath' or back == 'void' else 1.0)
    M = I * 0.6 + O * 0.4
    G.loft(lip, [Z(O, 0.0), Z(M, depth)], col); G.loft(lip, [Z(M, depth), Z(I, depth * 0.8)], col); G.loft(lip, [Z(I, depth * 0.8), Z(I, 0.004)], 0.6)
    if studs:
        for x in np.arange(-w / 2 + 0.2, w / 2 - 0.1, 0.4):
            G.box('timber', x, -h * 0.3, 0.008, 0.045, h * 0.6, 0.008, 0.6, skip='n')
    for j in range(G.q(strips, strips // 2)):
        q = I[g.integers(n)]; e = q * g.uniform(0.5, 0.8)
        lath(G, (q[0], q[1], 0.012), (e[0] + g.uniform(-.1, .1), e[1] - 0.05, g.uniform(0.02, 0.12)), col=g.uniform(0.6, 1))


def sheet(G, w, h, d, col='#a8a090', seed=0, m='cloth2', pool=0.12):
    """A dust sheet thrown over furniture: soft shoulders, deep uneven folds and a pooled hem."""
    nu, nv = G.q(64, 28), G.q(16, 8)
    def f(u, v):
        a = (1 - u) * TAU; ca, sa = np.cos(a), np.sin(a)
        k = (np.abs(ca) ** 5 + np.abs(sa) ** 5) ** -0.2
        t = np.clip(v / 0.72, 0, 1); s2 = np.clip((v - 0.72) / 0.28, 0, 1)
        P3 = np.stack([ca * 2.2, v * 1.5, sa * 2.2], -1)
        fold = (np.sin(a * 13 + seed + 2.5 * noise3(P3, int(seed * 10))) * 0.5 + noise3(P3 * 2.3, 7) * 0.8) * (1 - t) ** 1.3
        s = (1.0 + 0.05 * (1 - t) + pool * np.maximum(0, 0.15 - t) / 0.15) * (1 + 0.07 * fold)
        s = s * (1 - 0.1 * (1 - np.cos(s2 * 1.57))) * np.where(s2 > 0.5, 1 - (s2 - 0.5) * 2, 1) 
        y = t * h * 0.9 + h * 0.1 * np.sin(np.minimum(s2, 0.5) * math.pi) - 0.03 * h * np.maximum(0, s2 - 0.5) * 2
        y = y + 0.015 * noise3(P3 * 3, 3) * (v > 0.02)
        return ca * k * s * w / 2 * 0.95, np.maximum(y, 0.005), sa * k * s * d / 2 * 0.95
    base = np.array(hexc(col))
    def shade(u, v):
        return base * (0.72 + 0.28 * np.clip(v * 2.5, 0, 1))[..., None] * (1 + 0.08 * noise3(np.stack([u * 9, v * 4, u * 0], -1), 5))[..., None]
    G.surf(m, f, nu, nv, shade, uv=(2 * (w + d), h))


def crumple(G, w, d, h, col='#8a8474', seed=0, m='cloth2'):
    """Cloth dropped in a heap."""
    n = G.q(16, 8)
    def f(u, v):
        x, z = (u - .5) * w, (.5 - v) * d; q = np.clip(1 - ((x / (w / 2)) ** 2 + (z / (d / 2)) ** 2), 0, 1)
        P3 = np.stack([x * 5, z * 5, x * 0 + seed], -1); r = 0.5 - np.abs(noise3(P3, seed)) + 0.4 * (0.5 - np.abs(noise3(P3 * 2.1, seed + 3)))
        return x * (0.8 + 0.2 * q), 0.006 + h * q ** 0.7 * np.clip(0.4 + r, 0, 1.4), z * (0.8 + 0.2 * q)
    G.surf(m, f, n, n, col)


def peel(G, w, L, col='#8a7c64', seed=0, m='curtain'):
    """A strip of wallpaper hanging away from the wall at the origin."""
    def f(u, v):
        return (u - .5) * w * (1 - 0.3 * v), -v * L + 0.05 * np.sin(u * 9 + seed) * v, 0.01 + L * 0.35 * v ** 2 + 0.03 * np.sin(u * 5 + seed) * v
    G.surf(m, f, G.q(6, 3), G.q(10, 5), col, uv=(w, L))
