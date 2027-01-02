"""Equirectangular maps for the three worlds.
  python3 tests/spaceballs/fleet/planets.py
Writes assets/fleet/<world>.webp (colour) and <world>_m.webp (r height, g clouds or lights, b water or gloss).
"""
import os, sys
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '../../../games/spaceballs/assets/fleet'))
W, H = 2048, 1024


def sphere(w=W, h=H):
    lon = (np.arange(w) + .5) / w * 2 * np.pi; lat = (.5 - (np.arange(h) + .5) / h) * np.pi
    lo, la = np.meshgrid(lon, lat)
    return np.stack([np.cos(la) * np.cos(lo), np.sin(la), np.cos(la) * np.sin(lo)], -1).astype(np.float32), la


_perm = {}
def vnoise(P, seed):
    if seed not in _perm:
        r = np.random.default_rng(seed); g = r.normal(size=(4096, 3)).astype(np.float32); _perm[seed] = (g / np.linalg.norm(g, axis=1, keepdims=True), r.integers(0, 4096, 4096))
    G, T = _perm[seed]
    i = np.floor(P).astype(np.int32); f = P - i; u = f * f * f * (f * (f * 6 - 15) + 10)
    out = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                h = T[(T[(T[(i[..., 0] + dx) & 4095] + i[..., 1] + dy) & 4095] + i[..., 2] + dz) & 4095]
                g = G[h]; d = g[..., 0] * (f[..., 0] - dx) + g[..., 1] * (f[..., 1] - dy) + g[..., 2] * (f[..., 2] - dz)
                wgt = (u[..., 0] if dx else 1 - u[..., 0]) * (u[..., 1] if dy else 1 - u[..., 1]) * (u[..., 2] if dz else 1 - u[..., 2])
                out = out + d * wgt
    return out


ROT = np.array([[.36, .48, -.8], [-.8, .6, 0], [.48, .64, .6]], np.float32)
def fbm(P, f, seed, oct=6, gain=.5, ridged=False):
    t = 0; a = 1; s = 0; Q = P * f + seed * 3.7
    for i in range(oct):
        n = vnoise(Q, seed + i)
        if ridged: n = (1 - np.abs(n) * 2.2) ** 2 - .5
        t = t + n * a; s += a; a *= gain; Q = Q @ ROT * 2.03 + 11.3
    return t / s


def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def C(h): return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32)
def mix(a, b, t): t = np.asarray(t)[..., None] if np.ndim(t) else t; return a * (1 - t) + b * t


def warp(P, f, k, seed):
    return P + k * np.stack([fbm(P, f, seed + i * 10, 3) for i in range(3)], -1)


def save(name, col, m, q=82):
    Image.fromarray((np.clip(col, 0, 1) * 255).astype(np.uint8)).save(f'{OUT}/{name}.webp', quality=q, method=6)
    im = Image.fromarray((np.clip(m, 0, 1) * 255).astype(np.uint8))
    if name == 'spaceballWorld': im = im.resize((1024, 512), Image.LANCZOS)
    im.save(f'{OUT}/{name}_m.webp', quality=75, method=6)
    print(name, os.path.getsize(f'{OUT}/{name}.webp') // 1024, os.path.getsize(f'{OUT}/{name}_m.webp') // 1024)


def clouds(P, la, seed, cover=.0):
    Q = warp(P, 2., .55, seed)
    S = Q * np.array([1, 1.7, 1], np.float32)
    c = fbm(S, 3, seed + 50, 8, .58)
    fine = fbm(Q, 16, seed + 90, 5, .65)
    wisp = fbm(S, 9, seed + 120, 5, .6, True)
    band = .04 * np.cos(la * 6)
    v = c + band + fine * .45 + wisp * .12 - cover
    return ss(.03, .3, v) * (.6 + .4 * ss(-.2, .2, fine))


def druidia():
    P, la = sphere()
    Q = warp(P, 1.5, .7, 1)
    e = fbm(Q, 1.6, 5, 9, .52)
    sea = np.percentile(e, 66)
    land = e - sea
    ridge = fbm(Q, 5, 9, 6, .5, True)
    h = np.clip(land * 4, 0, 1) * .6 + np.clip(ridge + .3, 0, 1) * ss(0, .15, land) * .5
    depth = np.clip(-land * 7 + fbm(P, 6, 13, 3) * .6, 0, 1)
    water = mix(C('#4a9aa8'), C('#2a64a0'), ss(0, .18, depth)); water = mix(water, C('#163c80'), ss(.15, .9, depth))
    water = water * (.9 + .2 * (fbm(P, 8, 3, 4)[..., None] + .5))
    wet = fbm(Q, 3, 21, 5) + .25 * np.cos(la * 2) - .15 * np.cos(la * 6)
    alat = np.abs(la) / (np.pi / 2)
    g = mix(C('#a08a60'), C('#4a6a34'), ss(-.12, .05, wet)); g = mix(g, C('#2c4a2a'), ss(.05, .25, wet))
    g = mix(g, C('#6a6458'), ss(.45, .7, alat)); g = mix(g, C('#7a6a58'), ss(.35, .7, h))
    g = g * (.75 + .5 * (fbm(P, 30, 8, 4)[..., None] + .5))
    ice = ss(.86, .92, alat + fbm(P, 6, 4, 4) * .2) + ss(.85, 1., h) * .8
    col = mix(water, g, ss(-.004, .004, land)); col = mix(col, C('#e8eef4'), np.clip(ice, 0, 1))
    cl = clouds(P, la, 100, -.03)
    save('druidia', col, np.stack([h, cl, (1 - ss(-.004, .004, land)) * (1 - np.clip(ice, 0, 1))], -1))


def vega():
    P, la = sphere(1536, 768)
    Q = warp(P, 2, .4, 40)
    e = fbm(Q, 1.8, 41, 8, .55); r = fbm(Q, 5, 44, 6, .5, True) * .6
    # dune seas
    dunes = .5 + .5 * np.sin((Q[..., 0] * 90 + Q[..., 2] * 40) + fbm(P, 8, 45, 3) * 30)
    sea = ss(.0, .12, -e)
    h = np.clip(.5 + e * 1.5 + r * .4 * (1 - sea), 0, 1) + dunes * .04 * sea
    # craters
    rng = np.random.default_rng(3)
    for _ in range(60):
        c = rng.normal(size=3); c /= np.linalg.norm(c); R = rng.uniform(.02, .12) ** 1.2 * 1.5
        d = np.linalg.norm(P - c, axis=-1) / R
        h = h - .12 * ss(1, .6, d) * R * 8 + .08 * np.exp(-((d - 1) / .15) ** 2) * R * 8
    col = mix(C('#5a4034'), C('#a88462'), ss(.35, .65, h)); col = mix(col, C('#c8a47c'), sea * .8)
    col = mix(col, C('#4e3a32'), ss(.02, .2, fbm(Q, 2.5, 47, 5)) * .7)
    col = col * (.85 + .3 * (fbm(P, 25, 48, 3)[..., None] + .5)) * (1 - .08 * dunes[..., None] * sea[..., None])
    haze = clouds(P, la, 300, .1) * .5
    save('vega', col, np.stack([h, haze, h * 0], -1))


def spaceball():
    w, hh = 1536, 768
    P, la = sphere(w, hh)
    Q = warp(P, 2, .6, 60)
    e = fbm(Q, 2.5, 61, 7)
    rng = np.random.default_rng(8)
    # a paved world: districts, ring roads, sprawl
    y, x = np.mgrid[0:hh, 0:w].astype(np.float32)
    sprawl = ss(-.15, .1, e)
    grid = ((np.abs(((x / 48) % 1) - .5) > .485) | (np.abs(((y / 48) % 1) - .5) > .485)).astype(np.float32)
    fine = rng.random((hh // 2, w // 2)).astype(np.float32); fine = np.kron(fine, np.ones((2, 2), np.float32))
    blocks = rng.random((hh // 8, w // 8)).astype(np.float32); blocks = np.kron(blocks, np.ones((8, 8), np.float32))
    dens = ss(-.2, .25, fbm(P, 12, 66, 4)); blocks = blocks * .5 + dens * .5
    rings = np.zeros((hh, w), np.float32); hubs = np.zeros((hh, w), np.float32)
    for _ in range(26):
        cx, cy, R = rng.uniform(0, w), rng.uniform(hh * .2, hh * .8), rng.uniform(20, 70)
        dx = (x - cx + w / 2) % w - w / 2; d = np.hypot(dx * .8, y - cy)
        rings = np.maximum(rings, ((np.abs((d / (R / 4)) % 1 - .5) > .42) & (d < R)).astype(np.float32))
        hubs = np.maximum(hubs, ss(R * 1.6, R * .3, d))
    city = np.clip(sprawl * .7 + hubs, 0, 1)
    rock = mix(C('#2a2a30'), C('#4a4648'), ss(-.3, .3, e))
    pave = mix(C('#3c4048'), C('#6a6e78'), blocks * .6 + fine * .4)
    col = mix(rock, pave, city * .8); col = mix(col, C('#7a7e88'), (grid * city * .3 + rings * .4).clip(0, 1))
    lights = ((fine > .85) * city * blocks * (.3 + hubs) + rings * .35 + grid * city * .12).clip(0, 1)
    h = (city * (.3 + blocks * .4 + fine * .3) + (1 - city) * (.5 + e)).clip(0, 1)
    save('spaceballWorld', col, np.stack([h, lights, city], -1))


def run(n): globals()[n]()


if __name__ == '__main__':
    from multiprocessing import Pool
    with Pool(3) as p: p.map(run, sys.argv[1:] or ['druidia', 'vega', 'spaceball'])
