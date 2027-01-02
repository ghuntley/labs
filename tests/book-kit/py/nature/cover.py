"""Land cover derived from relief: where forest, bare rock, dry ground and scree belong.

The result is stored in terrain packs as `cover` (forest, rock, alt, scree), so trees and ground materials
follow the landform the same way at every distance and on every tier.
"""
import numpy as np
from scipy import ndimage
from .common import smooth
from . import noise as N
from .terrain import grid, blur, norm01

KINDS = {
    # forest: base amount, steepest slope (deg), treeline; rock: slope range and ridge exposure
    'temperate': dict(forest=0.62, fslope=(34, 46), treeline=1300, rock=(36, 48), ridge=0.5, scree=0.6, meadow=0.35, scale=320),
    'desert': dict(forest=0.35, fslope=(28, 40), treeline=5000, rock=(33, 44), ridge=0.8, scree=0.9, meadow=0.0, scale=200),
    'coast': dict(forest=0.4, fslope=(32, 44), treeline=2000, rock=(36, 48), ridge=0.6, scree=0.5, meadow=0.2, scale=260),
}


def derive(t, kind='temperate', seed=1, center=(0, 0), north=(0, -1), **over):
    """-> dict of arrays forest, rock, alt, scree in 0..1. `north` is the local direction of north."""
    k = {**KINDS[kind], **over}
    h, c = t.height, t.cell
    X, Z = grid(h.shape[0], t.size); X = X + center[0]; Z = Z + center[1]
    m = lambda metres: max(0.7, metres / c)
    hs = blur(h, m(6))
    gz, gx = np.gradient(hs, c); sl = np.degrees(np.arctan(np.hypot(gx, gz)))
    # curvature at two scales: positive on ridges
    r1 = (h - blur(h, m(25))) / 25; r2 = (h - blur(h, m(120))) / 120
    rough = blur(np.abs(h - blur(h, m(8))) / 8, m(10))
    S = k['scale']
    wx = X + N.fbm(X / 500, Z / 500, seed + 1, 3) * 150; wz = Z + N.fbm(X / 500 + 7, Z / 500, seed + 2, 3) * 150
    n1 = N.fbm(wx / S, wz / S, seed + 3, 5); n2 = N.fbm(X / 70, Z / 70, seed + 4, 4); n3 = N.fbm(X / 1500, Z / 1500, seed + 5, 3)
    # slopes facing away from the sun hold more water
    g = np.hypot(gx, gz) + 1e-6
    shade = np.clip(-(gx * north[0] + gz * north[1]) / g, -1, 1) * smooth(5, 25, sl)
    moist = t.moisture; flow = blur(t.flow, m(10))

    rock = smooth(k['rock'][0], k['rock'][1], sl + n2 * 14 + n1 * 8)
    rock = np.maximum(rock, k['ridge'] * smooth(0.08, 0.3, r1 + n2 * 0.15) * smooth(12, 28, sl))
    rock = np.maximum(rock, k['ridge'] * smooth(0.06, 0.16, rough + n2 * 0.05) * smooth(15, 30, sl))
    # scree gathers below cliffs
    cliff = smooth(40, 55, sl)
    below = ndimage.maximum_filter(cliff, size=int(m(60)) | 1)
    apron = blur(below, m(50)) * smooth(-0.02, -0.12, r2)
    scree = k['scree'] * np.clip(smooth(0.1, 0.5, apron + n2 * 0.3) * smooth(14, 26, sl) + smooth(0.55, 0.85, flow) * smooth(8, 20, sl) * 0.6, 0, 1) * (1 - rock)

    v = k['forest'] + n1 * 0.9 + n2 * 0.25 + n3 * 0.4 + (moist - 0.5) * 0.5 + shade * 0.15 - r2 * 0.8
    v -= k['meadow'] * (1 - smooth(2, 10, sl)) * smooth(-0.1, 0.3, n1 * -1 + n3)
    forest = smooth(0.42, 0.58, v)
    forest *= 1 - smooth(k['fslope'][0], k['fslope'][1], sl + n2 * 12)
    forest *= 1 - smooth(k['treeline'] - 200, k['treeline'] + 100, h + n1 * 300 + n2 * 100)
    forest *= (1 - rock) * (1 - scree * 0.8)
    if t.water is not None: forest *= smooth(6, 20, h - t.water + n2 * 10)

    alt = smooth(0.35, 0.65, 0.5 + n1 * -0.5 + n2 * 0.5 + (0.5 - moist) * 0.8 - shade * 0.2 + r1 * 1.5)
    return dict(forest=forest, rock=rock, alt=alt, scree=scree, X=X, Z=Z, slope=sl)


def store(t, cv):
    t.cover = np.dstack([cv['forest'], cv['rock'], cv['alt'], cv['scree']])
    return t
