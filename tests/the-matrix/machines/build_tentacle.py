"""Tiling skin for segmented tentacles and hoses, baked from a sculpted run of links.
u runs once around, v along four links. The normal map's blue channel holds the glow in the gaps.
python3 tests/the-matrix/machines/build_tentacle.py"""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); sys.dont_write_bytecode = True
import numpy as np
from kit import *
import bake, surf
from bake import F

R0 = 0.2          # radius the links are modelled at
PITCH = 0.2       # one link is as long as the radius
LINKS = 4


def link_a(k, z, i):
    """Armoured collar: a crisp disc with a chamfered rim over a dark, narrower core."""
    r, p = R0, PITCH
    prof = [(0.62, 0.0), (0.62, 0.12), (0.88, 0.16), (1.0, 0.26), (1.0, 0.46), (0.95, 0.5), (0.95, 0.58), (0.98, 0.62), (0.98, 0.7), (0.88, 0.8), (0.62, 0.84)]
    k.lathe('seg' if i % 2 else 'shell', [(a * r, z + b * p) for a, b in prof], axis=(0, 0, 1), n=48, hard=45, rnd=0.004)
    for j in range(4):
        with k.at(roll=j * TAU / 4 + (i % 2) * TAU / 8):
            k.box('iron', (r * 0.99, 0, z + p * 0.48), (0.02, 0.05, p * 0.36), b=0.005)
            k.cyl('steel', (r * 0.7, 0.05, z - 0.02), (r * 0.7, 0.05, z + p + 0.02), 0.01, n=6, caps=False)
    for j in range(3):
        with k.at(roll=j * TAU / 3 + 0.5):
            # a thin slit of light sunk in the gap between collars
            k.glow(g_box(0.02, 0.07, p * 0.07).xf(T(r * 0.7, 0, z + p * 0.98)))


def link_b(k, z, i):
    """Vertebra: overlapping scales over a ribbed hose."""
    r, p = R0, PITCH
    k.lathe('rubber', [(r * (0.72 + 0.05 * math.sin(t * TAU * 3)), z + t * p) for t in np.linspace(0, 1, 13)], axis=(0, 0, 1), n=32, hard=None, rnd=0)
    for j in range(3):
        a0 = j * TAU / 3 + (i % 2) * TAU / 6
        S_ = Surf(lambda u, v: np.stack(np.broadcast_arrays(np.cos(u) * r * 0.8, np.sin(u) * r * 0.8, z + v * p), -1))
        k.plate('seg' if (i + j) % 2 else 'shell2', S_, a0 + 0.08, a0 + TAU / 3 - 0.08, 0.0, 1.05, th=0.025, nu=8, nv=4, shape=taper(1, 0.6),
                lift=lambda s, t: 0.03 * t, field=fields(seams(2, 1, 0.006, 0.005), rivets(0.06, 0.008, 0.005, 0.02, 'b')))
    k.glow(g_lathe([(r * 0.8, z - p * 0.03), (r * 0.8, z + p * 0.05)], 32).xf(onto((0, 0, 0), (0, 0, 1))))


def link_c(k, z, i):
    """Corrugated feed hose with a clamp every fourth link."""
    r, p = R0, PITCH
    k.lathe('hose', [(r * (0.9 + 0.1 * math.cos(t * TAU * 2)), z + t * p) for t in np.linspace(0, 1, 17)], axis=(0, 0, 1), n=32, hard=None, rnd=0)
    if i == 0:
        k.lathe('iron', [(r * 0.95, z + 0.02), (r * 1.08, z + 0.04), (r * 1.08, z + 0.14), (r * 0.95, z + 0.16)], axis=(0, 0, 1), n=32)
        k.box('steel', (r * 1.1, 0, z + 0.09), (0.04, 0.08, 0.1), b=0.008)


def build(fn, W, H, mats, seed, **kw):
    k = Kit('tent', seed=seed, unit=0.004, res=0.002)
    for i in range(-1, LINKS + 1): fn(k, i * PITCH, i % LINKS)
    k.lathe('rubber', [(R0 * 0.6, -PITCH), (R0 * 0.6, PITCH * (LINKS + 1))], axis=(0, 0, 1), n=32, hard=None)
    s = bake.Soup()
    names = list(mats)
    for p in k.parts:
        m = p.hi if p.kind == 'surf' else p.lo
        s.add(m, mat=names.index(p.mat) if p.kind == 'surf' else -1, seed=p.seed)
    s.done(); sc = bake.Scene(s.v, s.f)
    u, v = np.meshgrid((np.arange(W) + 0.5) / W, (np.arange(H) + 0.5) / H)
    a = u.ravel() * TAU; z = v.ravel() * PITCH * LINKS
    D = np.c_[np.cos(a), np.sin(a), 0 * a]; O = D * R0 * 2 + np.c_[0 * a, 0 * a, z]
    t, b, d = sc.cast(O, -D, R0 * 2); t = np.maximum(t, 0)
    P = O - D * d[:, None]; N = norm(bake.gather(s.n, s.f, t, b))
    N = np.where((N * D).sum(1)[:, None] < 0, -N, N)
    mat = s.attr['mat'][t]; glow = (mat < 0).astype(F)
    O2 = sc.occlude(P, N, (0.12, 0.025), 32, 0.001)
    C = sc.curvature(P, N, None, 0.008, 12); C2 = sc.curvature(P, N, None, 0.025, 8)
    # seamless noise: sample on a torus
    ph = v.ravel() * TAU; Q = np.c_[(0.4 + 0.2 * np.cos(a)) * np.cos(ph), (0.4 + 0.2 * np.cos(a)) * np.sin(ph), 0.2 * np.sin(a)]
    G = dict(P=Q.astype(F), N=N.astype(F), mat=np.maximum(mat, 0), seed=s.attr['seed'][t].astype(F), ao=O2[:, 0], cav=O2[:, 1], curv=C, curv2=C2, texel=TAU * R0 / W, names=names, mats=mats)
    Rr = surf.shade(G, 0.25, seed=seed, streak=0, **kw)
    # tangent frame: +u around, +v along z; green points against v
    Tu = np.c_[-np.sin(a), np.cos(a), 0 * a]
    tn = np.c_[(N * Tu).sum(1), -N[:, 2]]
    img = lambda x: np.asarray(x, F).reshape(H, W, -1)
    col = Rr['col'].copy(); col[glow > 0] = 0.05
    return img(surf.srgb(col)), img(np.c_[Rr['ao'], Rr['rough'], Rr['metal']]), img(np.c_[tn * 0.5 + 0.5, glow])


if __name__ == '__main__':
    mats = dict(surf.MACHINE); mats['seg'] = surf.M('#36393e', 0.34, 1.0, 0.6, '#989ca2', oil=0.7, var=0.12)
    mats['shell'] = surf.M('#303338', 0.38, 1.0, 0.55, '#90949a', oil=0.7, var=0.12)
    mats['hose'] = surf.M('#4a4038', 0.5, 0.0, 0.6, '#7a6e60', oil=0.6, kind='rubber', grime=1.4, var=0.1)
    W, H = 512, 512
    only = sys.argv[1:]
    for i, (nm, f, sz) in enumerate((('tent_a', link_a, 512), ('tent_b', link_b, 512), ('hose', link_c, 256))):
        if only and nm not in only: continue
        c, o, n = build(f, W, H, mats, 10 + i)
        bake.save(f'{bake.OUT}/{nm}_c.webp', c, 88, sz); bake.save(f'{bake.OUT}/{nm}_o.webp', o, 86, sz); bake.save(f'{bake.OUT}/{nm}_n.webp', n, 92, sz)
