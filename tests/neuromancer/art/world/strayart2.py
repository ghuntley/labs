# More pictures and scanned surfaces for Villa Straylight and the beach.
import math, random, functools
import numpy as np, cv2
from common import *
import surf, art, tex, fetch
import strayart as sa
from strayart import made, sheet, relief, img, M, lit, dec, sub
from art import rs, lum, nrm, nz, arr, canvas, rgb8
from gentex import h2n, pnoise, blur, sstep, mix, col, uv as guv

# scanned CC0 surfaces
tex.T('sl_fleece', 'ph:curly_teddy_natural', 0.5, n=0.8, mode='cloth', res=512, k=1.3)
tex.T('sl_vault', 'ph:plastered_wall_03', 3.0, n=0.7, con=0.8, r=(0.4, 0.65), d=0.006)


@made('sl_curio2', sheet='curio2')
def _curio2(): return relief(rs(sheet('curio2'), 1024, 1024), 5, 0.5)


@made('sl_hifi', 2.0, sheet='hifi')
def _hifi(): return relief(rs(sheet('hifi'), 1024, 512), 5, 0.45)


@functools.lru_cache(4)
def _maps(name): return surf.maps(img(name))['c']


def depth(name, r, nx, ny, k=1.0):
    """Coarse relief [ny+1][nx+1] (row 0 at the bottom) guessed from a picture of objects on a dark ground."""
    c = _maps(name); H, W = c.shape[:2]
    a = c[int((1 - r[3]) * H):int((1 - r[1]) * H), int(r[0] * W):int(r[2] * W)]
    l = lum(a); bg = cv2.GaussianBlur(cv2.erode(l, np.ones((41, 41), np.uint8)), (0, 0), 20)
    m = sstep(0.04, 0.16, l - bg).astype(np.float32)
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
    d = cv2.distanceTransform((m > 0.5).astype(np.uint8), cv2.DIST_L2, 5); d = np.sqrt(np.clip(d / 30, 0, 1))
    d = cv2.GaussianBlur(d.astype(np.float32), (0, 0), 5)
    return (cv2.resize(d, (nx + 1, ny + 1), interpolation=cv2.INTER_AREA)[::-1] * k).astype(float)


@made('sl_screens')
def _screens():
    """Four dim pictures on old monitors: a trace, test bars, a corridor camera, snow."""
    S = 512; h = 256; out = np.zeros((S, S, 3), np.float32); y, x = (np.mgrid[0:h, 0:h] / h).astype(np.float32); R = np.random.default_rng(4)
    vig = sstep(0.75, 0.3, np.hypot(x - 0.5, y - 0.5)); scan = 0.75 + 0.25 * np.sin(y * 400)
    def put(k, c): out[(k // 2) * h:(k // 2 + 1) * h, (k % 2) * h:(k % 2 + 1) * h] = c * (vig * scan)[..., None]
    t = (x * 3) % 1; w = 0.5 - 0.3 * np.exp(-((t - 0.5) / 0.015) ** 2) + 0.1 * np.exp(-((t - 0.54) / 0.015) ** 2) - 0.06 * np.exp(-((t - 0.72) / 0.05) ** 2)
    g = ((x * 10) % 1 < 0.04) | ((y * 8) % 1 < 0.05)
    put(0, col('#50ff90') * (np.exp(-((y - w) / 0.012) ** 2) + 0.08 * g + 0.04)[..., None])
    bars = np.array([col(c) for c in ('#a0a0a0', '#a0a020', '#20a0a0', '#20a020', '#a020a0', '#a02020', '#2020a0')])
    b = bars[np.minimum((x * 7).astype(int), 6)] * 0.7; b = np.where((y > 0.7)[..., None], (np.floor(x * 5) / 5 * 0.6)[..., None] * np.ones(3), b); put(1, b)
    u, v = x - 0.5, y - 0.45; r = np.maximum(np.abs(u), np.abs(v) * 1.2) + 1e-3
    cor = (0.15 + 0.5 * r) * (0.8 + 0.2 * np.sin(3 / r)) + 0.5 * np.exp(-((u - 0.1) ** 2 + (v + 0.1) ** 2) / 0.004)
    cor = cor * (0.8 + 0.4 * pnoise(h, 16, 3, 3)); put(2, cor[..., None] * col('#a0b8d0'))
    n = R.random((h, h)).astype(np.float32); n = cv2.blur(n, (5, 1)) * (0.6 + 0.4 * np.sin(y * 9)); put(3, (n * 0.8)[..., None] * col('#b0c0d0'))
    return dict(c=out, r=0.3, q=75)
